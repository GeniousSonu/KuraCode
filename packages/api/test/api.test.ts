import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { createHash } from "node:crypto";
import type { Server } from "node:http";
import { readFileSync } from "node:fs";
import pg from "pg";
import { createApiServer } from "../src/server.ts";
import { mintTokensForTests } from "../src/device-auth.ts";
import { resetMemoryStoreForTests } from "../src/sync.ts";
import { resetDbForTests } from "../src/db.ts";

const b64url = (s: string) => Buffer.from(s).toString("base64url");
const challengeFor = (verifier: string) => createHash("sha256").update(verifier).digest("base64url");
const alice = { id: "user-alice", email: "alice@example.com", name: "Alice", provider: "google" };
const bob = { id: "user-bob", email: "bob@example.com", name: "Bob", provider: "github" };

// The suite runs against the in-memory store, and again against real Postgres when
// TEST_DATABASE_URL points at a disposable database (it is wiped), e.g.
//   docker run --rm -e POSTGRES_PASSWORD=test -p 55432:5432 postgres:16-alpine
//   TEST_DATABASE_URL=postgresql://postgres:test@localhost:55432/postgres pnpm --filter @kuracode/api test
const MODES = ["memory", ...(process.env.TEST_DATABASE_URL ? ["postgres"] : [])] as const;
const MIGRATIONS = ["20261105000001_initial_schema.sql", "20261214000001_sync_v2.sql"].map((f) =>
  readFileSync(new URL(`../../../supabase/migrations/${f}`, import.meta.url), "utf8")
);

describe.each(MODES)("@kuracode/api [%s]", (mode) => {
  let server: Server;
  let db: pg.Client | null = null;
  let BASE = "";

  const call = async (path: string, opts: { method?: string; token?: string; body?: unknown; headers?: Record<string, string> } = {}) => {
    const res = await fetch(`${BASE}${path}`, {
      method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
      headers: {
        ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
        ...opts.headers,
      },
      body: opts.body === undefined ? undefined : typeof opts.body === "string" ? opts.body : JSON.stringify(opts.body),
    });
    const text = await res.text();
    return { status: res.status, headers: res.headers, body: text ? JSON.parse(text) : null };
  };

  beforeAll(async () => {
    delete process.env.SUPABASE_DB_PASSWORD;
    if (mode === "postgres") {
      process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
      db = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL });
      await db.connect();
      await db.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
      for (const sql of MIGRATIONS) await db.query(sql);
    } else {
      delete process.env.DATABASE_URL;
    }
    await resetDbForTests();
    server = createApiServer();
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const addr = server.address();
    BASE = `http://localhost:${typeof addr === "object" && addr ? addr.port : 0}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await db?.end();
    delete process.env.DATABASE_URL;
    await resetDbForTests();
  });

  beforeEach(async () => {
    resetMemoryStoreForTests();
    await db?.query("TRUNCATE snippets, workspaces, devices, device_auth_sessions CASCADE");
  });

  describe("health", () => {
    it("GET /healthz is live and uncached", async () => {
      const res = await call("/healthz");
      expect(res.status).toBe(200);
      expect(res.body.status).toBe("ok");
      expect(res.headers.get("cache-control")).toContain("no-store");
    });

    it("GET /readyz reports 503 when Supabase Auth is unreachable", async () => {
      process.env.SUPABASE_URL = "http://127.0.0.1:59999";
      const res = await call("/readyz");
      delete process.env.SUPABASE_URL;
      expect(res.status).toBe(503);
      expect(res.body.auth.status).toBe("unhealthy");
    });

    it("GET /readyz lists capabilities without leaking secrets", async () => {
      process.env.DISABLE_DB_CLOUD = "true";
      const res = await call("/readyz");
      delete process.env.DISABLE_DB_CLOUD;
      expect(res.status).toBe(200);
      expect(res.body.capabilities["db.cloud"]).toBeDefined();
      expect(JSON.stringify(res.body)).not.toMatch(/SECRET|API_KEY/);
    });
  });

  describe("authentication cannot be forged", () => {
    const forged = [
      ["legacy mock token", "mock_user-alice_token"],
      ["legacy web token", "web_user-alice_token"],
      ["legacy test token", "test_user-alice"],
      ["unsigned JWT", `${b64url('{"alg":"none"}')}.${b64url('{"sub":"user-alice","exp":9999999999}')}.`],
      ["JWT with a made-up signature", `kura_at_${b64url('{"alg":"HS256"}')}.${b64url('{"sub":"user-alice","exp":9999999999}')}.${b64url("nope")}`],
      ["Supabase-shaped JWT without Supabase verification", `${b64url('{"alg":"HS256"}')}.${b64url('{"sub":"user-alice","email":"a@b.c"}')}.sig`],
    ];
    for (const [label, token] of forged) {
      it(`rejects a ${label}`, async () => {
        expect((await call("/api/auth/me", { token })).status).toBe(401);
        expect((await call("/api/sync/pull", { token })).status).toBe(401);
      });
    }

    it("rejects a refresh token presented as an access token", async () => {
      const { refreshToken } = mintTokensForTests(alice);
      expect((await call("/api/auth/me", { token: refreshToken })).status).toBe(401);
    });

    it("accepts a server-minted access token", async () => {
      const { accessToken } = mintTokensForTests(alice, "dev_alice");
      const res = await call("/api/auth/me", { token: accessToken });
      expect(res.status).toBe(200);
      expect(res.body.user.id).toBe("user-alice");
      expect(res.body.deviceId).toBe("dev_alice");
      expect(res.body.entitlements.maxSyncedSnippets).toBe(500);
    });
  });

  describe("RFC 8628 device-code flow", () => {
    const verifier = "test-code-verifier-with-plenty-of-entropy-0123456789abcdef";

    const start = async () => {
      const res = await call("/api/auth/device/code", { body: { codeChallenge: challengeFor(verifier), clientName: "Microsoft Edge" } });
      expect(res.status).toBe(200);
      return res.body as { deviceSessionId: string; userCode: string; verificationUrl: string };
    };

    it("rejects a weak PKCE challenge", async () => {
      expect((await call("/api/auth/device/code", { body: { codeChallenge: "short" } })).status).toBe(400);
    });

    it("approval requires a verified session; the identity in the body is ignored", async () => {
      const { userCode, deviceSessionId } = await start();
      const forgedUser = { id: "victim", email: "victim@example.com" };
      expect((await call("/api/auth/device/approve", { body: { userCode, approve: true, user: forgedUser } })).status).toBe(401);

      const { accessToken } = mintTokensForTests(alice);
      const ok = await call("/api/auth/device/approve", { token: accessToken, body: { userCode, approve: true, user: forgedUser } });
      expect(ok.status).toBe(200);

      const tokens = await call("/api/auth/device/token", { body: { deviceSessionId, codeVerifier: verifier } });
      expect(tokens.body.session.user.id).toBe("user-alice");
    });

    it("runs request -> pending -> approve -> PKCE exchange -> single use -> bounded retry", async () => {
      const { deviceSessionId, userCode, verificationUrl } = await start();
      expect(userCode).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
      expect(verificationUrl).toContain(userCode);

      expect((await call("/api/auth/device/token", { body: { deviceSessionId, codeVerifier: verifier } })).status).toBe(202);

      const inspect = await call(`/api/auth/device/session?code=${userCode.toLowerCase()}`);
      expect(inspect.body).toMatchObject({ valid: true, clientName: "Microsoft Edge" });

      const { accessToken: webToken } = mintTokensForTests(alice);
      expect((await call("/api/auth/device/approve", { token: webToken, body: { userCode, approve: true } })).status).toBe(200);
      // A code can only be decided once.
      expect((await call("/api/auth/device/approve", { token: webToken, body: { userCode, approve: false } })).status).toBe(409);

      expect((await call("/api/auth/device/token", { body: { deviceSessionId, codeVerifier: "wrong-verifier" } })).status).toBe(400);

      const ok = await call("/api/auth/device/token", { body: { deviceSessionId, codeVerifier: verifier } });
      expect(ok.status).toBe(200);
      expect(ok.body.session.accessToken).toMatch(/^kura_at_/);
      expect(ok.body.session.refreshToken).toMatch(/^kura_rt_/);
      expect(ok.body.session.entitlements.plan).toBe("free");

      // The minted token works against the API.
      expect((await call("/api/auth/me", { token: ok.body.session.accessToken })).body.user.email).toBe("alice@example.com");

      expect((await call("/api/auth/device/token", { body: { deviceSessionId, codeVerifier: verifier } })).status).toBe(400);
      const retry = await call("/api/auth/device/token", { body: { deviceSessionId, codeVerifier: verifier, isRetry: true } });
      expect(retry.status).toBe(200);
      const badRetry = await call("/api/auth/device/token", { body: { deviceSessionId, codeVerifier: "wrong", isRetry: true } });
      expect(badRetry.status).toBe(400);
    });

    it("locks a session after repeated wrong verifiers", async () => {
      const { deviceSessionId, userCode } = await start();
      const { accessToken } = mintTokensForTests(alice);
      await call("/api/auth/device/approve", { token: accessToken, body: { userCode, approve: true } });
      for (let i = 0; i < 5; i++) await call("/api/auth/device/token", { body: { deviceSessionId, codeVerifier: `bad-${i}` } });
      expect((await call("/api/auth/device/token", { body: { deviceSessionId, codeVerifier: verifier } })).status).toBe(429);
    });

    it("a denied request never yields tokens", async () => {
      const { deviceSessionId, userCode } = await start();
      const { accessToken } = mintTokensForTests(alice);
      await call("/api/auth/device/approve", { token: accessToken, body: { userCode, approve: false } });
      const res = await call("/api/auth/device/token", { body: { deviceSessionId, codeVerifier: verifier } });
      expect(res.body.status).toBe("denied");
    });
  });

  describe("refresh and revoke", () => {
    it("rotates tokens, and a revoked device cannot refresh", async () => {
      const { accessToken, refreshToken } = mintTokensForTests(alice, "dev_laptop");
      const refreshed = await call("/api/auth/refresh", { body: { refreshToken } });
      expect(refreshed.status).toBe(200);
      expect(refreshed.body.accessToken).toMatch(/^kura_at_/);
      expect((await call("/api/auth/me", { token: refreshed.body.accessToken })).body.deviceId).toBe("dev_laptop");

      expect((await call("/api/auth/refresh", { body: { refreshToken: accessToken } })).status).toBe(401);
      expect((await call("/api/auth/revoke", { body: {} })).status).toBe(401);
      expect((await call("/api/auth/revoke", { token: accessToken, body: {} })).status).toBe(200);
      expect((await call("/api/auth/refresh", { body: { refreshToken } })).status).toBe(401);
    });
  });

  describe("sync", () => {
    const aliceToken = () => mintTokensForTests(alice).accessToken;
    const bobToken = () => mintTokensForTests(bob).accessToken;
    const snippet = (over: Record<string, unknown> = {}) => ({
      id: "3f1c9e2a-0000-4000-8000-000000000001",
      title: "Debounce",
      code: "const d = (f, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; };",
      language: "javascript",
      tags: ["utils", "timing"],
      context: { domain: "developer.mozilla.org", sourceUrl: "https://developer.mozilla.org/x", pageTitle: "MDN" },
      origin: "code_block",
      createdAt: 1_700_000_000_000,
      updatedAt: 1_700_000_000_000,
      ...over,
    });

    it("round-trips tags and page context, scoped to the owner", async () => {
      const push = await call("/api/sync/push", { token: aliceToken(), body: { snippets: [snippet()] } });
      expect(push.body.accepted).toBe(1);

      const pull = await call("/api/sync/pull", { token: aliceToken() });
      const s = pull.body.snippets.find((x: any) => x.id === snippet().id);
      expect(s).toMatchObject({ tags: ["utils", "timing"], domain: "developer.mozilla.org", sourceUrl: "https://developer.mozilla.org/x", updatedAt: 1_700_000_000_000 });
      expect(s.workspaceId).toBe(pull.body.personalWorkspaceId);

      const bobPull = await call("/api/sync/pull", { token: bobToken() });
      expect(bobPull.body.snippets).toHaveLength(0);
      // Bob only ever sees his own personal workspace, never Alice's.
      expect(bobPull.body.workspaces.map((w: any) => w.ownerId)).toEqual(["user-bob"]);
    });

    it("another user cannot overwrite a snippet by reusing its id", async () => {
      await call("/api/sync/push", { token: aliceToken(), body: { snippets: [snippet()] } });
      const attack = await call("/api/sync/push", { token: bobToken(), body: { snippets: [snippet({ code: "pwned", updatedAt: Date.now() })] } });
      expect(attack.body.accepted).toBe(0);
      const pull = await call("/api/sync/pull", { token: aliceToken() });
      expect(pull.body.snippets[0].code).not.toBe("pwned");
    });

    it("last writer wins: a stale edit cannot overwrite a newer one", async () => {
      await call("/api/sync/push", { token: aliceToken(), body: { snippets: [snippet({ title: "new", updatedAt: 2_000 })] } });
      const stale = await call("/api/sync/push", { token: aliceToken(), body: { snippets: [snippet({ title: "old", updatedAt: 1_000 })] } });
      expect(stale.body.accepted).toBe(0);
      const pull = await call("/api/sync/pull", { token: aliceToken() });
      expect(pull.body.snippets[0].title).toBe("new");
    });

    it("pull is incremental via the returned cursor", async () => {
      await call("/api/sync/push", { token: aliceToken(), body: { snippets: [snippet()] } });
      const first = await call("/api/sync/pull", { token: aliceToken() });
      const again = await call(`/api/sync/pull?cursor=${first.body.cursor}`, { token: aliceToken() });
      expect(again.body.snippets).toHaveLength(0);
      await call("/api/sync/push", { token: aliceToken(), body: { snippets: [snippet({ title: "edited", updatedAt: 1_800_000_000_000 })] } });
      const delta = await call(`/api/sync/pull?cursor=${first.body.cursor}`, { token: aliceToken() });
      expect(delta.body.snippets.map((s: any) => s.title)).toEqual(["edited"]);
    });

    it("permanent delete clears content and cannot be resurrected by a stale device", async () => {
      await call("/api/sync/push", { token: aliceToken(), body: { snippets: [snippet()] } });
      await call("/api/sync/push", { token: aliceToken(), body: { snippets: [{ id: snippet().id, purged: true, updatedAt: 1_800_000_000_000 }] } });
      const revive = await call("/api/sync/push", { token: aliceToken(), body: { snippets: [snippet({ updatedAt: 1_900_000_000_000 })] } });
      expect(revive.body.accepted).toBe(0);
      const s = (await call("/api/sync/pull", { token: aliceToken() })).body.snippets[0];
      expect(s).toMatchObject({ purged: true, code: "", title: "", tags: [] });
    });

    it("workspaces: created, snippets placed in them, foreign/personal ids refused", async () => {
      const ws = { id: "ws_team_1", name: "Team", createdAt: 1_000, updatedAt: 1_000 };
      await call("/api/sync/push", { token: aliceToken(), body: { workspaces: [ws], snippets: [snippet({ workspaceId: "ws_team_1" })] } });
      // Bob cannot rename Alice's workspace or file snippets into it.
      await call("/api/sync/push", { token: bobToken(), body: { workspaces: [{ ...ws, name: "Hijacked", updatedAt: 9_000 }], snippets: [snippet({ id: "bob-1", workspaceId: "ws_team_1" })] } });
      // Clients can't mint "personal" workspaces.
      await call("/api/sync/push", { token: aliceToken(), body: { workspaces: [{ id: "ws_personal_deadbeef", name: "X" }] } });

      const alicePull = (await call("/api/sync/pull", { token: aliceToken() })).body;
      expect(alicePull.workspaces.find((w: any) => w.id === "ws_team_1").name).toBe("Team");
      expect(alicePull.workspaces.some((w: any) => w.id === "ws_personal_deadbeef")).toBe(false);
      expect(alicePull.snippets[0].workspaceId).toBe("ws_team_1");

      const bobPull = (await call("/api/sync/pull", { token: bobToken() })).body;
      expect(bobPull.snippets.find((s: any) => s.id === "bob-1").workspaceId).toBe(bobPull.personalWorkspaceId);
    });

    it("rejects oversized and malformed requests", async () => {
      const many = Array.from({ length: 501 }, (_, i) => snippet({ id: `s-${i}` }));
      expect((await call("/api/sync/push", { token: aliceToken(), body: { snippets: many } })).status).toBe(413);
      expect((await call("/api/sync/push", { token: aliceToken(), body: "{not json" })).status).toBe(400);
      const huge = await call("/api/sync/push", { token: aliceToken(), body: { snippets: [snippet({ code: "x".repeat(300 * 1024) })] } });
      expect(huge.body.rejected).toEqual([{ id: snippet().id, reason: "code_too_large" }]);
    });

    it("diagnostics are content-free counts", async () => {
      await call("/api/sync/push", { token: aliceToken(), body: { snippets: [snippet()] } });
      const res = await call("/api/sync/diagnostics", { token: aliceToken() });
      expect(res.body).toMatchObject({ activeSnippets: 1, trashedSnippets: 0 });
      expect(JSON.stringify(res.body)).not.toContain("Debounce");
    });
  });

  it("stub endpoints that faked success are gone", async () => {
    for (const path of ["/api/share/claim", "/api/auth/magiclink", "/api/invite/accept", "/api/code/verify", "/api/contact"]) {
      expect((await call(path, { body: { code: "1234", email: "a@b.c", token: "t" } })).status).toBe(404);
    }
  });

  it("handles CORS preflight (OPTIONS) and validates extension origins (Firefox moz-extension & Chrome)", async () => {
    // 1. Firefox extension preflight on device code endpoint
    const mozOrigin = "moz-extension://76c49c7a-562b-4265-a0f1-4dfecbf81e58";
    const mozRes = await fetch(`${BASE}/api/auth/device/code`, {
      method: "OPTIONS",
      headers: {
        Origin: mozOrigin,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "Content-Type, X-KuraCode-Version",
      },
    });
    expect(mozRes.status).toBe(204);
    expect(mozRes.headers.get("access-control-allow-origin")).toBe(mozOrigin);
    expect(mozRes.headers.get("vary")).toBe("Origin");
    expect(mozRes.headers.get("access-control-allow-methods")).toContain("POST");
    expect(mozRes.headers.get("access-control-allow-headers")).toContain("Content-Type");
    expect(mozRes.headers.get("access-control-allow-credentials")).toBeNull(); // Cookie-free

    // 2. Chrome extension preflight on device code endpoint
    const chromeOrigin = "chrome-extension://kmbodbaepkmhfeohkbfbkpmnnjfkknmg";
    const chromeRes = await fetch(`${BASE}/api/auth/device/code`, {
      method: "OPTIONS",
      headers: {
        Origin: chromeOrigin,
        "Access-Control-Request-Method": "POST",
      },
    });
    expect(chromeRes.status).toBe(204);
    expect(chromeRes.headers.get("access-control-allow-origin")).toBe(chromeOrigin);
    expect(chromeRes.headers.get("access-control-allow-credentials")).toBeNull();

    // 3. Unauthorized evil origin rejected from device endpoint preflight
    const evilOrigin = "https://malicious-site.example.com";
    const evilRes = await fetch(`${BASE}/api/auth/device/code`, {
      method: "OPTIONS",
      headers: {
        Origin: evilOrigin,
        "Access-Control-Request-Method": "POST",
      },
    });
    expect(evilRes.status).toBe(403);
    expect(evilRes.headers.get("access-control-allow-origin")).toBeNull();

    // 4. Extension origins MUST be rejected from first-party authenticated routes (like /approve)
    const mozApproveRes = await fetch(`${BASE}/api/auth/device/approve`, {
      method: "OPTIONS",
      headers: {
        Origin: mozOrigin,
        "Access-Control-Request-Method": "POST",
      },
    });
    expect(mozApproveRes.status).toBe(403);
    expect(mozApproveRes.headers.get("access-control-allow-origin")).toBeNull();

    // 5. First-party web app allowed on /approve
    const firstPartyOrigin = "https://app.genioussonu.me";
    const firstPartyRes = await fetch(`${BASE}/api/auth/device/approve`, {
      method: "OPTIONS",
      headers: {
        Origin: firstPartyOrigin,
        "Access-Control-Request-Method": "POST",
      },
    });
    expect(firstPartyRes.status).toBe(204);
    expect(firstPartyRes.headers.get("access-control-allow-origin")).toBe(firstPartyOrigin);

    // 6. Extension origins on /readyz and /api/capabilities
    const readyzRes = await fetch(`${BASE}/readyz`, {
      headers: { Origin: mozOrigin },
    });
    expect([200, 503]).toContain(readyzRes.status);
    expect(readyzRes.headers.get("access-control-allow-origin")).toBe(mozOrigin);

    const capsRes = await fetch(`${BASE}/api/capabilities`, {
      headers: { Origin: chromeOrigin },
    });
    expect(capsRes.status).toBe(200);
    expect(capsRes.headers.get("access-control-allow-origin")).toBe(chromeOrigin);
  });

});
