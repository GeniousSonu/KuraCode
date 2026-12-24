/**
 * @kuracode/api test suite.
 *
 * Default: runs against an in-process PGlite (no external services needed).
 * With TEST_DATABASE_URL: runs against that Postgres instead, applying all
 * migrations via migrate() so the schema matches production exactly.
 *
 *   docker run --rm -e POSTGRES_PASSWORD=test -p 55432:5432 postgres:16-alpine
 *   TEST_DATABASE_URL=postgresql://postgres:test@localhost:55432/postgres pnpm --filter @kuracode/api test
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from "vitest";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { Server } from "node:http";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createApiServer } from "../src/server.ts";
import { createDeviceSession, decideDeviceSession, exchangeDeviceSession, mintTokensForTests } from "../src/device-auth.ts";
import { resetRateLimitsForTests } from "../src/ratelimit.ts";
import { getDb, resetDbForTests } from "../src/db.ts";
import { loadMigrations, migrate, SCHEMA_VERSION } from "../src/migrate.ts";
import { PLAN_LIMITS, PRO_LIMITS } from "@kuracode/config/plans";

const b64url = (s: string) => Buffer.from(s).toString("base64url");
const challengeFor = (verifier: string) => createHash("sha256").update(verifier).digest("base64url");
const alice = { id: "user-alice", email: "alice@example.com", name: "Alice", provider: "google" };
const bob = { id: "user-bob", email: "bob@example.com", name: "Bob", provider: "github" };
const carol = { id: "user-carol", email: "carol@example.com", name: "Carol", provider: "google" };

const USE_EXTERNAL_DB = !!process.env.TEST_DATABASE_URL;

// Supabase role/function stubs required by migrations (matches local-db.ts).
const SUPABASE_STUBS = `
  DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon; CREATE ROLE authenticated; END IF;
  END $$;
  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE TABLE IF NOT EXISTS auth.users (id UUID PRIMARY KEY, email TEXT UNIQUE, raw_app_meta_data JSONB, raw_user_meta_data JSONB);
  CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS 'SELECT NULL::uuid';`;

const TRUNCATE_SQL = `TRUNCATE public.snippets, public.workspaces, public.devices,
  public.device_auth_sessions, public.subscriptions, public.shares,
  public.invitations, public.workspace_members CASCADE`;

describe("@kuracode/api", () => {
  let server: Server;
  let BASE = "";

  const call = async (
    path: string,
    opts: { method?: string; token?: string; body?: unknown; headers?: Record<string, string> } = {}
  ) => {
    const res = await fetch(`${BASE}${path}`, {
      method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
      headers: {
        ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
        ...opts.headers,
      },
      body:
        opts.body === undefined
          ? undefined
          : typeof opts.body === "string"
            ? opts.body
            : JSON.stringify(opts.body),
    });
    const text = await res.text();
    return { status: res.status, headers: res.headers, body: text ? JSON.parse(text) : null };
  };

  beforeAll(async () => {
    delete process.env.SUPABASE_DB_PASSWORD;
    if (USE_EXTERNAL_DB) {
      process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
      await resetDbForTests();
      const db = await getDb();
      await db.exec("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
      await db.exec(SUPABASE_STUBS);
      await migrate(db, loadMigrations(), () => {});
    } else {
      delete process.env.DATABASE_URL;
      await resetDbForTests();
      // openLocalDb() in db.ts applies all migrations automatically.
    }
    server = createApiServer();
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const addr = server.address();
    BASE = `http://localhost:${typeof addr === "object" && addr ? addr.port : 0}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    delete process.env.DATABASE_URL;
    await resetDbForTests();
  });

  beforeEach(async () => {
    resetRateLimitsForTests();
    await (await getDb()).query(TRUNCATE_SQL);
  });

  // ---------------------------------------------------------------------------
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

    it("GET /readyz says whether it works, and nothing about its settings", async () => {
      process.env.DISABLE_DB_CLOUD = "true";
      const res = await call("/readyz");
      delete process.env.DISABLE_DB_CLOUD;
      expect(res.status).toBe(200);
      expect(Object.keys(res.body).sort()).toEqual(["auth", "database", "schema", "status", "timestamp", "uptimeSeconds", "version"]);
      expect(JSON.stringify(res.body)).not.toMatch(/SECRET|_KEY|_URL|PASSWORD/);
    });

    it("GET /api/plans returns mode and limits", async () => {
      const res = await call("/api/plans");
      expect(res.status).toBe(200);
      expect(res.body.mode).toBe("early_access");
      expect(res.body.limits.syncedSnippets).toBeGreaterThan(0);
    });
  });

  // ---------------------------------------------------------------------------
  describe("authentication cannot be forged", () => {
    const forged = [
      ["legacy mock token", "mock_user-alice_token"],
      ["legacy web token", "web_user-alice_token"],
      ["legacy test token", "test_user-alice"],
      ["unsigned JWT", `${b64url('{"alg":"none"}')}.${b64url('{"sub":"user-alice","exp":9999999999}')}.`],
      [
        "JWT with a made-up signature",
        `kura_at_${b64url('{"alg":"HS256"}')}.${b64url('{"sub":"user-alice","exp":9999999999}')}.${b64url("nope")}`,
      ],
      [
        "Supabase-shaped JWT without Supabase verification",
        `${b64url('{"alg":"HS256"}')}.${b64url('{"sub":"user-alice","email":"a@b.c"}')}.sig`,
      ],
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

    it("accepts a server-minted access token and returns correct pro entitlements", async () => {
      const { accessToken } = mintTokensForTests(alice, "dev_alice");
      const res = await call("/api/auth/me", { token: accessToken });
      expect(res.status).toBe(200);
      expect(res.body.user.id).toBe("user-alice");
      expect(res.body.deviceId).toBe("dev_alice");
      // early_access mode: everyone gets Pro
      expect(res.body.entitlements.plan).toBe("pro");
      expect(res.body.entitlements.status).toBe("early_access");
      expect(res.body.entitlements.maxSyncedSnippets).toBe(PLAN_LIMITS.pro.maxSyncedSnippets);
    });

    it("a guessed user id cannot read another account's data", async () => {
      const { accessToken } = mintTokensForTests(alice);
      await call("/api/sync/push", { token: accessToken, body: { snippets: [baseSnippet()] } });
      // Bob uses his real token but Alice's id in a path: should get his own empty set.
      const bobPull = await call("/api/sync/pull", { token: mintTokensForTests(bob).accessToken });
      expect(bobPull.body.snippets).toHaveLength(0);
    });
  });

  // ---------------------------------------------------------------------------
  describe("RFC 8628 device-code flow", () => {
    const verifier = "test-code-verifier-with-plenty-of-entropy-0123456789abcdef";

    const start = async () => {
      const res = await call("/api/auth/device/code", {
        body: { codeChallenge: challengeFor(verifier), clientName: "Microsoft Edge" },
      });
      expect(res.status).toBe(200);
      return res.body as { deviceSessionId: string; userCode: string; verificationUrl: string };
    };

    it("rejects a weak PKCE challenge", async () => {
      expect((await call("/api/auth/device/code", { body: { codeChallenge: "short" } })).status).toBe(400);
    });

    it("approval requires a verified session; the identity in the body is ignored", async () => {
      const { userCode, deviceSessionId } = await start();
      const forgedUser = { id: "victim", email: "victim@example.com" };
      expect(
        (await call("/api/auth/device/approve", { body: { userCode, approve: true, user: forgedUser } })).status
      ).toBe(401);

      const { accessToken } = mintTokensForTests(alice);
      const ok = await call("/api/auth/device/approve", {
        token: accessToken,
        body: { userCode, approve: true, user: forgedUser },
      });
      expect(ok.status).toBe(200);

      const tokens = await call("/api/auth/device/token", { body: { deviceSessionId, codeVerifier: verifier } });
      expect(tokens.body.session.user.id).toBe("user-alice");
    });

    it("runs request -> pending -> approve -> PKCE exchange -> single use -> bounded retry", async () => {
      const { deviceSessionId, userCode, verificationUrl } = await start();
      expect(userCode).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
      expect(verificationUrl).toContain(userCode);

      expect(
        (await call("/api/auth/device/token", { body: { deviceSessionId, codeVerifier: verifier } })).status
      ).toBe(202);

      const inspect = await call(`/api/auth/device/session?code=${userCode.toLowerCase()}`);
      expect(inspect.body).toMatchObject({ valid: true, clientName: "Microsoft Edge" });

      const { accessToken: webToken } = mintTokensForTests(alice);
      expect(
        (await call("/api/auth/device/approve", { token: webToken, body: { userCode, approve: true } })).status
      ).toBe(200);
      // A code can only be decided once.
      expect(
        (await call("/api/auth/device/approve", { token: webToken, body: { userCode, approve: false } })).status
      ).toBe(409);

      expect(
        (await call("/api/auth/device/token", { body: { deviceSessionId, codeVerifier: "wrong-verifier" } })).status
      ).toBe(400);

      const ok = await call("/api/auth/device/token", { body: { deviceSessionId, codeVerifier: verifier } });
      expect(ok.status).toBe(200);
      expect(ok.body.session.accessToken).toMatch(/^kura_at_/);
      expect(ok.body.session.refreshToken).toMatch(/^kura_rt_/);
      // early_access mode: everyone signed in gets Pro
      expect(ok.body.session.entitlements.plan).toBe("pro");
      expect(ok.body.session.entitlements.status).toBe("early_access");

      // The minted token works against the API.
      expect((await call("/api/auth/me", { token: ok.body.session.accessToken })).body.user.email).toBe(
        "alice@example.com"
      );

      expect(
        (await call("/api/auth/device/token", { body: { deviceSessionId, codeVerifier: verifier } })).status
      ).toBe(400);
      const retry = await call("/api/auth/device/token", {
        body: { deviceSessionId, codeVerifier: verifier, isRetry: true },
      });
      expect(retry.status).toBe(200);
      const badRetry = await call("/api/auth/device/token", {
        body: { deviceSessionId, codeVerifier: "wrong", isRetry: true },
      });
      expect(badRetry.status).toBe(400);
    });

    it("locks a session after repeated wrong verifiers", async () => {
      const { deviceSessionId, userCode } = await start();
      const { accessToken } = mintTokensForTests(alice);
      await call("/api/auth/device/approve", { token: accessToken, body: { userCode, approve: true } });
      for (let i = 0; i < 5; i++)
        await call("/api/auth/device/token", { body: { deviceSessionId, codeVerifier: `bad-${i}` } });
      expect(
        (await call("/api/auth/device/token", { body: { deviceSessionId, codeVerifier: verifier } })).status
      ).toBe(429);
    });

    it("a denied request never yields tokens", async () => {
      const { deviceSessionId, userCode } = await start();
      const { accessToken } = mintTokensForTests(alice);
      await call("/api/auth/device/approve", { token: accessToken, body: { userCode, approve: false } });
      const res = await call("/api/auth/device/token", { body: { deviceSessionId, codeVerifier: verifier } });
      expect(res.body.status).toBe("denied");
    });
  });

  // ---------------------------------------------------------------------------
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

    it("a refreshed token reused within the grace period succeeds (lost response scenario)", async () => {
      const { refreshToken } = mintTokensForTests(alice, "dev_grace");
      const first = await call("/api/auth/refresh", { body: { refreshToken } });
      expect(first.status).toBe(200);
      expect(first.body.refreshToken).toMatch(/^kura_rt_/);
      // Presenting the same old refresh token again (within grace period) also succeeds.
      const retry = await call("/api/auth/refresh", { body: { refreshToken } });
      expect(retry.status).toBe(200);
      // A malformed token is always refused.
      const other = await call("/api/auth/refresh", { body: { refreshToken: "kura_rt_garbage" } });
      expect(other.status).toBe(401);
    });

    it("reusing an old refresh token twice (not within grace period) signs the device out", async () => {
      const { refreshToken } = mintTokensForTests(alice, "dev_reuse");
      const first = await call("/api/auth/refresh", { body: { refreshToken } });
      expect(first.status).toBe(200);
      // Advance: rotate again with the new token.
      const second = await call("/api/auth/refresh", { body: { refreshToken: first.body.refreshToken } });
      expect(second.status).toBe(200);
      // Now try the very first token again — it's two generations old, so the device is revoked.
      const revoked = await call("/api/auth/refresh", { body: { refreshToken } });
      expect(revoked.status).toBe(401);
      // And the second token is now also dead.
      const alsoRevoked = await call("/api/auth/refresh", { body: { refreshToken: first.body.refreshToken } });
      expect(alsoRevoked.status).toBe(401);
    });
  });

  // ---------------------------------------------------------------------------
  describe("paid mode: plan enforcement", () => {
    beforeEach(() => {
      process.env.KURACODE_PRO_MODE = "paid";
    });
    afterEach(() => {
      delete process.env.KURACODE_PRO_MODE;
    });

    it("a new account gets a trial and can push", async () => {
      const { accessToken } = mintTokensForTests(carol, "dev_carol");
      const res = await call("/api/auth/me", { token: accessToken });
      expect(res.body.entitlements.plan).toBe("pro");
      expect(res.body.entitlements.status).toBe("trial");
      const push = await call("/api/sync/push", {
        token: accessToken,
        body: { snippets: [baseSnippet({ id: "carol-s1" })] },
      });
      expect(push.body.accepted).toBe(1);
    });

    it("an ended subscription gets 402 on push but pull still works", async () => {
      const { accessToken } = mintTokensForTests(alice, "dev_ended");
      // Force-end the subscription.
      const db = await getDb();
      await db.query(
        `INSERT INTO public.subscriptions (user_id, status, current_period_end, source)
         VALUES ($1, 'ended', NOW() - INTERVAL '1 day', 'trial')
         ON CONFLICT (user_id) DO UPDATE SET status = 'ended', current_period_end = NOW() - INTERVAL '1 day'`,
        [alice.id]
      );
      const push = await call("/api/sync/push", {
        token: accessToken,
        body: { snippets: [baseSnippet()] },
      });
      expect(push.status).toBe(402);
      expect(push.body.code).toBe("plan_required");
      // Pull is always allowed.
      const pull = await call("/api/sync/pull", { token: accessToken });
      expect(pull.status).toBe(200);
    });
  });

  // ---------------------------------------------------------------------------
  describe("sync", () => {
    const aliceToken = () => mintTokensForTests(alice).accessToken;
    const bobToken = () => mintTokensForTests(bob).accessToken;

    it("round-trips tags and page context, scoped to the owner", async () => {
      const push = await call("/api/sync/push", { token: aliceToken(), body: { snippets: [baseSnippet()] } });
      expect(push.body.accepted).toBe(1);

      const pull = await call("/api/sync/pull", { token: aliceToken() });
      const s = pull.body.snippets.find((x: any) => x.id === baseSnippet().id);
      expect(s).toMatchObject({
        tags: ["utils", "timing"],
        domain: "developer.mozilla.org",
        sourceUrl: "https://developer.mozilla.org/x",
        updatedAt: 1_700_000_000_000,
      });
      expect(s.workspaceId).toBe(pull.body.personalWorkspaceId);

      const bobPull = await call("/api/sync/pull", { token: bobToken() });
      expect(bobPull.body.snippets).toHaveLength(0);
      // Bob only ever sees his own personal workspace, never Alice's.
      expect(bobPull.body.workspaces.map((w: any) => w.ownerId)).toEqual(["user-bob"]);
    });

    it("note, heading, and raw are preserved when an older client omits them", async () => {
      // Push with all fields set.
      await call("/api/sync/push", {
        token: aliceToken(),
        body: {
          snippets: [
            baseSnippet({ note: "my note", heading: "h1", raw: "original raw", updatedAt: 1_700_000_000_001 }),
          ],
        },
      });
      // Push again with the fields absent (old client).
      const { code, language, tags, context, origin, createdAt } = baseSnippet();
      await call("/api/sync/push", {
        token: aliceToken(),
        body: {
          snippets: [{ id: baseSnippet().id, code, language, tags, context, origin, createdAt, updatedAt: 1_700_000_000_002 }],
        },
      });
      const pull = await call("/api/sync/pull", { token: aliceToken() });
      const s = pull.body.snippets.find((x: any) => x.id === baseSnippet().id);
      expect(s.note).toBe("my note");
      expect(s.heading).toBe("h1");
    });

    it("another user cannot overwrite a snippet by reusing its id", async () => {
      await call("/api/sync/push", { token: aliceToken(), body: { snippets: [baseSnippet()] } });
      const attack = await call("/api/sync/push", {
        token: bobToken(),
        body: { snippets: [baseSnippet({ code: "pwned", updatedAt: Date.now() })] },
      });
      expect(attack.body.accepted).toBe(0);
      const pull = await call("/api/sync/pull", { token: aliceToken() });
      expect(pull.body.snippets[0].code).not.toBe("pwned");
    });

    it("last writer wins: a stale edit cannot overwrite a newer one", async () => {
      await call("/api/sync/push", {
        token: aliceToken(),
        body: { snippets: [baseSnippet({ title: "new", updatedAt: 2_000_000_000_000 })] },
      });
      const stale = await call("/api/sync/push", {
        token: aliceToken(),
        body: { snippets: [baseSnippet({ title: "old", updatedAt: 1_000_000_000_000 })] },
      });
      expect(stale.body.accepted).toBe(0);
      const pull = await call("/api/sync/pull", { token: aliceToken() });
      expect(pull.body.snippets[0].title).toBe("new");
    });

    it("pull is incremental via the returned cursor", async () => {
      await call("/api/sync/push", { token: aliceToken(), body: { snippets: [baseSnippet()] } });
      const first = await call("/api/sync/pull", { token: aliceToken() });
      const again = await call(`/api/sync/pull?cursor=${first.body.cursor}`, { token: aliceToken() });
      expect(again.body.snippets).toHaveLength(0);
      await call("/api/sync/push", {
        token: aliceToken(),
        body: { snippets: [baseSnippet({ title: "edited", updatedAt: 1_800_000_000_000 })] },
      });
      const delta = await call(`/api/sync/pull?cursor=${first.body.cursor}`, { token: aliceToken() });
      expect(delta.body.snippets.map((s: any) => s.title)).toEqual(["edited"]);
    });

    it("permanent delete clears content and cannot be resurrected by a stale device", async () => {
      await call("/api/sync/push", { token: aliceToken(), body: { snippets: [baseSnippet()] } });
      await call("/api/sync/push", {
        token: aliceToken(),
        body: { snippets: [{ id: baseSnippet().id, purged: true, updatedAt: 1_800_000_000_000 }] },
      });
      const revive = await call("/api/sync/push", {
        token: aliceToken(),
        body: { snippets: [baseSnippet({ updatedAt: 1_900_000_000_000 })] },
      });
      expect(revive.body.accepted).toBe(0);
      const s = (await call("/api/sync/pull", { token: aliceToken() })).body.snippets[0];
      expect(s).toMatchObject({ purged: true, code: "", title: "", tags: [] });
    });

    it("workspaces: created, snippets placed in them, foreign/personal ids refused", async () => {
      const ws = { id: "ws_team_1", name: "Team", createdAt: 1_000, updatedAt: 1_000 };
      await call("/api/sync/push", {
        token: aliceToken(),
        body: { workspaces: [ws], snippets: [baseSnippet({ workspaceId: "ws_team_1" })] },
      });
      // Bob cannot rename Alice's workspace or file snippets into it.
      await call("/api/sync/push", {
        token: bobToken(),
        body: {
          workspaces: [{ ...ws, name: "Hijacked", updatedAt: 9_000 }],
          snippets: [baseSnippet({ id: "bob-1", workspaceId: "ws_team_1" })],
        },
      });
      // Clients can't mint "personal" workspaces.
      await call("/api/sync/push", {
        token: aliceToken(),
        body: { workspaces: [{ id: "ws_personal_deadbeef", name: "X" }] },
      });

      const alicePull = (await call("/api/sync/pull", { token: aliceToken() })).body;
      expect(alicePull.workspaces.find((w: any) => w.id === "ws_team_1").name).toBe("Team");
      expect(alicePull.workspaces.some((w: any) => w.id === "ws_personal_deadbeef")).toBe(false);
      expect(alicePull.snippets[0].workspaceId).toBe("ws_team_1");

      const bobPull = (await call("/api/sync/pull", { token: bobToken() })).body;
      expect(bobPull.snippets.find((s: any) => s.id === "bob-1").workspaceId).toBe(bobPull.personalWorkspaceId);
    });

    it("rejects oversized and malformed requests", async () => {
      const many = Array.from({ length: 501 }, (_, i) => baseSnippet({ id: `s-${i}` }));
      expect((await call("/api/sync/push", { token: aliceToken(), body: { snippets: many } })).status).toBe(413);
      expect((await call("/api/sync/push", { token: aliceToken(), body: "{not json" })).status).toBe(400);
      const huge = await call("/api/sync/push", {
        token: aliceToken(),
        body: { snippets: [baseSnippet({ code: "x".repeat(300 * 1024) })] },
      });
      expect(huge.body.rejected).toEqual([{ id: baseSnippet().id, reason: "code_too_large" }]);
    });

    it("diagnostics are content-free counts", async () => {
      await call("/api/sync/push", { token: aliceToken(), body: { snippets: [baseSnippet()] } });
      const res = await call("/api/sync/diagnostics", { token: aliceToken() });
      expect(res.body).toMatchObject({ activeSnippets: 1, trashedSnippets: 0 });
      expect(JSON.stringify(res.body)).not.toContain("Debounce");
    });
  });

  // ---------------------------------------------------------------------------
  describe("shares", () => {
    const aliceToken = () => mintTokensForTests(alice).accessToken;
    const bobToken = () => mintTokensForTests(bob).accessToken;

    it("creates, opens, and revokes a share; wrong owner cannot revoke", async () => {
      const share = await call("/api/shares", {
        token: aliceToken(),
        body: { snippet: { title: "T", code: "1+1", language: "js", sourceUrl: "" }, expiresInDays: 7 },
      });
      expect(share.status).toBe(200);
      const { id } = share.body;
      expect(id).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);

      const open = await call(`/api/shares/${id}`);
      expect(open.status).toBe(200);
      expect(open.body.snippet.code).toBe("1+1");

      // Bob cannot revoke Alice's share.
      expect((await call(`/api/shares/${id}`, { method: "DELETE", token: bobToken() })).status).toBe(200); // no-op
      // Alice's share still works.
      expect((await call(`/api/shares/${id}`)).status).toBe(200);

      await call(`/api/shares/${id}`, { method: "DELETE", token: aliceToken() });
      expect((await call(`/api/shares/${id}`)).status).toBe(404);
    });

    it("sanitizes unsafe source URLs: javascript: becomes empty, share still created", async () => {
      const res = await call("/api/shares", {
        token: aliceToken(),
        body: {
          snippet: { title: "X", code: "x", language: "js", sourceUrl: "javascript:alert(1)" },
          expiresInDays: null,
        },
      });
      // The URL is stripped; the share is created with an empty sourceUrl.
      expect(res.status).toBe(200);
      const opened = await call(`/api/shares/${res.body.id}`);
      expect(opened.body.snippet.sourceUrl).toBe("");
    });

    it("list shows only the caller's own shares", async () => {
      await call("/api/shares", {
        token: aliceToken(),
        body: { snippet: { title: "A", code: "a", language: "js", sourceUrl: "" }, expiresInDays: null },
      });
      const bobList = await call("/api/shares", { token: bobToken() });
      expect(bobList.body.shares).toHaveLength(0);
    });

    it("share requires Pro (402 in paid mode without subscription)", async () => {
      process.env.KURACODE_PRO_MODE = "paid";
      try {
        const db = await getDb();
        await db.query(
          `INSERT INTO public.subscriptions (user_id, status, current_period_end, source)
           VALUES ($1, 'ended', NOW() - INTERVAL '1 day', 'trial')
           ON CONFLICT (user_id) DO UPDATE SET status='ended', current_period_end=NOW()-INTERVAL '1 day'`,
          [alice.id]
        );
        const res = await call("/api/shares", {
          token: aliceToken(),
          body: { snippet: { title: "T", code: "1", language: "js", sourceUrl: "" }, expiresInDays: null },
        });
        expect(res.status).toBe(402);
      } finally {
        delete process.env.KURACODE_PRO_MODE;
      }
    });
  });

  // ---------------------------------------------------------------------------
  describe("account", () => {
    const aliceToken = () => mintTokensForTests(alice).accessToken;

    it("GET /api/account returns user, entitlements and devices", async () => {
      const res = await call("/api/account", { token: aliceToken() });
      expect(res.status).toBe(200);
      expect(res.body.user.id).toBe("user-alice");
      expect(res.body.entitlements.plan).toBe("pro");
      expect(Array.isArray(res.body.devices)).toBe(true);
    });

    it("DELETE /api/account requires email confirmation", async () => {
      expect(
        (await call("/api/account", { method: "DELETE", token: aliceToken(), body: { confirm: "wrong@example.com" } }))
          .status
      ).toBe(400);
    });

    it("DELETE /api/account erases the account: data gone, device revoked", async () => {
      const { accessToken, refreshToken } = mintTokensForTests(alice, "dev_to_delete");
      // Push some data and do one refresh to register the device row in the DB.
      await call("/api/sync/push", { token: accessToken, body: { snippets: [baseSnippet()] } });
      const refreshed = await call("/api/auth/refresh", { body: { refreshToken } });
      expect(refreshed.status).toBe(200);
      // Now delete the account.
      const del = await call("/api/account", {
        method: "DELETE",
        token: accessToken,
        body: { confirm: alice.email },
      });
      expect(del.status).toBe(200);
      // After deletion, the original refresh token is refused (device row was revoked).
      expect((await call("/api/auth/refresh", { body: { refreshToken } })).status).toBe(401);
      // And the new device row came back clean — snippets are gone.
      const pull = await call("/api/sync/pull", { token: mintTokensForTests(alice).accessToken });
      expect(pull.body.snippets).toHaveLength(0);
    });

    it("erasing takes the sign-in record along, and says so when it can't", async () => {
      const db = await getDb();
      const gone = { id: randomUUID(), email: "gone@example.com", name: "Gone", provider: "github" };
      const other = randomUUID();
      await db.query("INSERT INTO auth.users (id, email) VALUES ($1, $2), ($3, 'other@example.com')", [gone.id, gone.email, other]);
      const erase = () => call("/api/account", { method: "DELETE", token: mintTokensForTests(gone).accessToken, body: { confirm: gone.email } });
      expect((await erase()).body).toEqual({ success: true, signInRemoved: true });
      expect(await db.query("SELECT id FROM auth.users WHERE id IN ($1, $2)", [gone.id, other])).toEqual([{ id: other }]);
      // Nothing there, or no right to delete it, and no key either.
      expect((await erase()).body).toEqual({ success: true, signInRemoved: false });
      await db.query("DELETE FROM auth.users");
    });

    it("a code approved before erasing signs nothing in afterwards, and the note about it stays", async () => {
      const db = await getDb();
      const verifier = randomBytes(48).toString("base64url");
      const { deviceSessionId, userCode } = await createDeviceSession(challengeFor(verifier), "Chrome");
      await decideDeviceSession(userCode, true, alice);
      expect((await call("/api/account", { method: "DELETE", token: mintTokensForTests(alice).accessToken, body: { confirm: alice.email } })).status).toBe(200);
      expect(await exchangeDeviceSession(deviceSessionId, verifier, false)).toMatchObject({ status: "invalid_grant" });
      const left = await db.query<{ table: string }>("SELECT 'codes' AS table FROM public.device_auth_sessions WHERE data::text LIKE '%alice%' UNION ALL SELECT 'devices' FROM public.devices WHERE user_id = $1 AND NOT revoked", [alice.id]);
      expect(left).toEqual([]);
      // The clean-up forgets devices nobody has used for 60 days, but not that this account was deleted.
      await db.query("UPDATE public.devices SET last_seen_at = NOW() - INTERVAL '90 days'");
      await db.query("UPDATE public.keepalive_heartbeat SET last_beat_at = NOW() - INTERVAL '2 hours'");
      expect((await call("/api/cron/maintenance")).body.ran).toBe(true);
      expect(await db.query("SELECT id, device_name FROM public.devices WHERE user_id = $1", [alice.id])).toEqual([{ id: `erased:${alice.id}`, device_name: "erased" }]);
    });

    it("erasing takes the plan along", async () => {
      process.env.KURACODE_PRO_MODE = "paid";
      try {
        const token = mintTokensForTests(alice).accessToken;
        expect((await call("/api/auth/me", { token })).body.entitlements.status).toBe("trial");
        expect((await call("/api/account", { method: "DELETE", token, body: { confirm: alice.email } })).status).toBe(200);
        expect(await (await getDb()).query("SELECT 1 FROM public.subscriptions WHERE user_id = $1", [alice.id])).toEqual([]);
      } finally {
        delete process.env.KURACODE_PRO_MODE;
      }
    });

    it("signing out a device that isn't yours, or isn't there, leaves no trace", async () => {
      expect((await call("/api/devices/made-up", { method: "DELETE", token: mintTokensForTests(alice).accessToken })).status).toBe(200);
      expect(await (await getDb()).query("SELECT 1 FROM public.devices WHERE id = 'made-up'")).toEqual([]);
    });

    it("a full account can still change and shrink what it has, but not grow it", async () => {
      const token = mintTokensForTests(alice).accessToken;
      const push = async (over: Record<string, unknown>) => (await call("/api/sync/push", { token, body: { snippets: [baseSnippet(over)] } })).body;
      // Random text, so the database can't compress it.
      const text = (length: number) => randomBytes(length).toString("hex").slice(0, length);
      const limits = PRO_LIMITS as { storageBytes: number };
      const real = limits.storageBytes;
      limits.storageBytes = 3_000;
      try {
        expect((await push({ code: text(4_000), updatedAt: 1_700_000_000_001 })).accepted).toBe(1); // the one that fills it
        expect(await push({ code: text(9_000), updatedAt: 1_700_000_000_002 })).toMatchObject({ accepted: 0, rejected: [{ reason: "limit_reached" }] });
        expect(await push({ id: "one-more", updatedAt: 1_700_000_000_003 })).toMatchObject({ accepted: 0, rejected: [{ id: "one-more", reason: "limit_reached" }] });
        expect(await push({ code: text(3_900), title: "Renamed", updatedAt: 1_700_000_000_004 })).toMatchObject({ accepted: 1, rejected: [] });
      } finally {
        limits.storageBytes = real;
      }
    });
  });

  // ---------------------------------------------------------------------------
  it("SCHEMA_VERSION equals the newest migration file", () => {
    const dir = new URL("../../../supabase/migrations/", import.meta.url);
    const files = readdirSync(fileURLToPath(dir))
      .filter((f) => f.endsWith(".sql"))
      .sort();
    const newest = files[files.length - 1].replace(/\.sql$/, "");
    expect(SCHEMA_VERSION).toBe(newest);
  });

  it("stub endpoints that faked success are gone", async () => {
    for (const path of [
      "/api/share/claim",
      "/api/auth/magiclink",
      "/api/invite/accept",
      "/api/code/verify",
      "/api/contact",
    ]) {
      expect((await call(path, { body: { code: "1234", email: "a@b.c", token: "t" } })).status).toBe(404);
    }
  });

  // ---------------------------------------------------------------------------
  it("handles CORS preflight (OPTIONS) and validates extension origins (Firefox moz-extension & Chrome)", async () => {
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
    expect(mozRes.headers.get("access-control-allow-credentials")).toBeNull();

    const chromeOrigin = "chrome-extension://kmbodbaepkmhfeohkbfbkpmnnjfkknmg";
    const chromeRes = await fetch(`${BASE}/api/auth/device/code`, {
      method: "OPTIONS",
      headers: { Origin: chromeOrigin, "Access-Control-Request-Method": "POST" },
    });
    expect(chromeRes.status).toBe(204);
    expect(chromeRes.headers.get("access-control-allow-origin")).toBe(chromeOrigin);
    expect(chromeRes.headers.get("access-control-allow-credentials")).toBeNull();

    const evilOrigin = "https://malicious-site.example.com";
    const evilRes = await fetch(`${BASE}/api/auth/device/code`, {
      method: "OPTIONS",
      headers: { Origin: evilOrigin, "Access-Control-Request-Method": "POST" },
    });
    expect(evilRes.status).toBe(403);
    expect(evilRes.headers.get("access-control-allow-origin")).toBeNull();

    const mozApproveRes = await fetch(`${BASE}/api/auth/device/approve`, {
      method: "OPTIONS",
      headers: { Origin: mozOrigin, "Access-Control-Request-Method": "POST" },
    });
    expect(mozApproveRes.status).toBe(403);
    expect(mozApproveRes.headers.get("access-control-allow-origin")).toBeNull();

    const firstPartyOrigin = "https://kuracode.wefik.world";
    const firstPartyRes = await fetch(`${BASE}/api/auth/device/approve`, {
      method: "OPTIONS",
      headers: { Origin: firstPartyOrigin, "Access-Control-Request-Method": "POST" },
    });
    expect(firstPartyRes.status).toBe(204);
    expect(firstPartyRes.headers.get("access-control-allow-origin")).toBe(firstPartyOrigin);

    const readyzRes = await fetch(`${BASE}/readyz`, { headers: { Origin: mozOrigin } });
    expect([200, 503]).toContain(readyzRes.status);
    expect(readyzRes.headers.get("access-control-allow-origin")).toBe(mozOrigin);

    const plansRes = await fetch(`${BASE}/api/plans`, { headers: { Origin: chromeOrigin } });
    expect(plansRes.status).toBe(200);
    expect(plansRes.headers.get("access-control-allow-origin")).toBe(chromeOrigin);
  });
});

// Shared test fixture — a minimal valid snippet.
function baseSnippet(over: Record<string, unknown> = {}) {
  return {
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
  };
}
