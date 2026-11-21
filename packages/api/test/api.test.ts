import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createApiServer } from "../src/server.js";
import type { Server } from "node:http";

describe("@kuracode/api (Liveness, Readiness, Mock OIDC, Mail Catcher)", () => {
  let server: Server;
  let PORT = 0;
  let BASE = "";

  beforeAll(async () => {
    server = createApiServer();
    await new Promise<void>((resolve) => {
      server.listen(0, () => {
        const addr = server.address();
        PORT = typeof addr === "object" && addr ? addr.port : 3456;
        BASE = `http://localhost:${PORT}`;
        process.env.PORT = String(PORT);
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it("GET /healthz returns 200 with dynamic timestamp and strict no-cache headers", async () => {
    const res1 = await fetch(`${BASE}/healthz`);
    expect(res1.status).toBe(200);
    expect(res1.headers.get("cache-control")).toContain("no-store");
    expect(res1.headers.get("etag")).toBeNull();
    expect(res1.headers.get("last-modified")).toBeNull();
    expect(res1.headers.get("age")).toBeNull();
    expect(res1.headers.get("x-vercel-cache")).toBeNull();

    const body1 = (await res1.json()) as any;
    expect(body1.status).toBe("ok");
    expect(typeof body1.uptimeSeconds).toBe("number");
    const t1 = new Date(body1.timestamp).getTime();

    // Small delay to ensure timestamp progression
    await new Promise((resolve) => setTimeout(resolve, 50));

    const res2 = await fetch(`${BASE}/healthz`);
    const body2 = (await res2.json()) as any;
    const t2 = new Date(body2.timestamp).getTime();
    expect(t2).toBeGreaterThanOrEqual(t1);
  });

  it("GET /readyz returns 503 when database dependency fails", async () => {
    // Point to an unreachable port to simulate database outage
    const oldUrl = process.env.PUBLIC_SUPABASE_URL;
    process.env.PUBLIC_SUPABASE_URL = "http://127.0.0.1:59999";

    const res = await fetch(`${BASE}/readyz`);
    expect(res.status).toBe(503);
    const body = (await res.json()) as any;
    expect(body.status).toBe("unhealthy");
    expect(body.database.status).toBe("unhealthy");
    expect(body.database.error).toBeDefined();

    // Restore
    if (oldUrl) process.env.PUBLIC_SUPABASE_URL = oldUrl;
    else delete process.env.PUBLIC_SUPABASE_URL;
  });

  it("GET /readyz returns capability states without leaking secrets", async () => {
    const oldDisable = process.env.DISABLE_DB_CLOUD;
    process.env.DISABLE_DB_CLOUD = "true"; // test offline ready mode

    const res = await fetch(`${BASE}/readyz`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body.status).toBe("ready");
    expect(body.capabilities["auth.google"]).toBeDefined();
    expect(body.capabilities["db.cloud"]).toBeDefined();
    // Prove no secret values exist in output
    const rawText = JSON.stringify(body);
    expect(rawText).not.toContain("SECRET");
    expect(rawText).not.toContain("API_KEY");

    if (oldDisable) process.env.DISABLE_DB_CLOUD = oldDisable;
    else delete process.env.DISABLE_DB_CLOUD;
  });

  it("GET /heartbeat returns 200 alive", async () => {
    const res = await fetch(`${BASE}/heartbeat`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body.alive).toBe(true);
  });

  it("Mock OIDC authorizes and redirects with code and state", async () => {
    const res = await fetch(
      `${BASE}/api/auth/mock/github/authorize?redirect_uri=${encodeURIComponent("http://localhost:5173/auth/callback")}&state=xyz123`,
      { redirect: "manual" }
    );
    expect(res.status).toBe(302);
    const location = res.headers.get("location");
    expect(location).toContain("code=mock_code_github_");
    expect(location).toContain("state=xyz123");
  });

  it("Mock OIDC exchanges code for tokens and fetches user info", async () => {
    const tokenRes = await fetch(`${BASE}/api/auth/mock/github/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: "mock_code_123" }),
    });
    expect(tokenRes.status).toBe(200);
    const tokenData = (await tokenRes.json()) as any;
    expect(tokenData.access_token).toContain("mock_access_token_github");

    const userRes = await fetch(`${BASE}/api/auth/mock/github/userinfo`, {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    expect(userRes.status).toBe(200);
    const userData = (await userRes.json()) as any;
    expect(userData.email).toBe("ci-test-user@test.local");
  });

  it("RFC 8628 Device-Code Flow: Complete flow (Request -> Web Approve -> Token Exchange with PKCE)", async () => {
    // 1. Generate PKCE verifier and challenge
    const verifier = "test_code_verifier_long_random_entropy_string_1234567890";
    const crypto = await import("node:crypto");
    const challenge = crypto
      .createHash("sha256")
      .update(verifier)
      .digest("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");

    // 2. Extension requests user code
    const codeRes = await fetch(`${BASE}/api/auth/device/code`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        codeChallenge: challenge,
        clientName: "Microsoft Edge",
      }),
    });
    expect(codeRes.status).toBe(200);
    const codeData = (await codeRes.json()) as any;
    expect(codeData.deviceSessionId).toBeDefined();
    expect(codeData.userCode).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(codeData.verificationUrl).toContain(codeData.userCode);

    // 3. Extension polls before approval -> returns 202 pending
    const pollPending = await fetch(`${BASE}/api/auth/device/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        deviceSessionId: codeData.deviceSessionId,
        codeVerifier: verifier,
      }),
    });
    expect(pollPending.status).toBe(202);
    const pendingData = (await pollPending.json()) as any;
    expect(pendingData.status).toBe("pending");

    // 4. Web app fetches session details by user code
    const inspectRes = await fetch(`${BASE}/api/auth/device/session?code=${codeData.userCode}`);
    expect(inspectRes.status).toBe(200);
    const inspectData = (await inspectRes.json()) as any;
    expect(inspectData.valid).toBe(true);
    expect(inspectData.clientName).toBe("Microsoft Edge");

    // 5. User approves on web app with real auth profile
    const approveRes = await fetch(`${BASE}/api/auth/device/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userCode: codeData.userCode,
        approve: true,
        user: {
          id: "usr_google_real_99",
          email: "user@example.com",
          name: "Test Developer",
          provider: "google",
        },
      }),
    });
    expect(approveRes.status).toBe(200);
    const approveData = (await approveRes.json()) as any;
    expect(approveData.status).toBe("approved");

    // 6. Extension polls with wrong verifier -> rejected
    const badVerifier = await fetch(`${BASE}/api/auth/device/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        deviceSessionId: codeData.deviceSessionId,
        codeVerifier: "wrong_verifier",
      }),
    });
    expect(badVerifier.status).toBe(400);

    // 7. Extension polls with valid verifier -> receives session tokens & server entitlements
    const pollSuccess = await fetch(`${BASE}/api/auth/device/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        deviceSessionId: codeData.deviceSessionId,
        codeVerifier: verifier,
      }),
    });
    expect(pollSuccess.status).toBe(200);
    const tokenResult = (await pollSuccess.json()) as any;
    expect(tokenResult.status).toBe("success");
    expect(tokenResult.session.user.email).toBe("user@example.com");
    expect(tokenResult.session.entitlements.plan).toBe("free");
    expect(tokenResult.session.entitlements.maxSyncedSnippets).toBe(50);

    // 8. Single-use protection: second poll is rejected as consumed
    const pollConsumed = await fetch(`${BASE}/api/auth/device/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        deviceSessionId: codeData.deviceSessionId,
        codeVerifier: verifier,
      }),
    });
    expect(pollConsumed.status).toBe(400);
  });

  it("Local Mail Catcher captures invites and delivers to inbox", async () => {
    await fetch(`${BASE}/api/mail/clear`, { method: "POST" });

    // Send test email
    const sendRes = await fetch(`${BASE}/api/mail/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        to: "developer@example.com",
        subject: "Workspace invite",
        html: "<p>Invite</p>",
      }),
    });
    expect(sendRes.status).toBe(200);

    // Read from inbox
    const inboxRes = await fetch(`${BASE}/api/mail/inbox`);
    const inboxData = (await inboxRes.json()) as any;
    expect(inboxData.emails.length).toBe(1);
    expect(inboxData.emails[0].to).toBe("developer@example.com");
  });

  it("GET /api/altcha/challenge and POST /api/altcha/verify succeed end-to-end", async () => {
    const { solveChallenge } = await import("altcha-lib/v1");

    // 1. Fetch challenge
    const chalRes = await fetch(`${BASE}/api/altcha/challenge`);
    expect(chalRes.status).toBe(200);
    const challenge = (await chalRes.json()) as any;
    expect(challenge.algorithm).toBe("SHA-256");
    expect(challenge.challenge).toBeDefined();

    // 2. Solve challenge
    const solution = await solveChallenge(
      challenge.challenge,
      challenge.salt,
      challenge.algorithm,
      challenge.maxnumber
    ).promise;
    expect(solution).not.toBeNull();

    // 3. Verify solution via API
    const payload = { ...challenge, number: solution!.number };
    const verifyRes = await fetch(`${BASE}/api/altcha/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ altcha: JSON.stringify(payload) }),
    });
    expect(verifyRes.status).toBe(200);
    const verifyData = (await verifyRes.json()) as any;
    expect(verifyData.success).toBe(true);
  });

  it("POST /api/sentry/test-error executes verification span and captures exception", async () => {
    const res = await fetch(`${BASE}/api/sentry/test-error`, {
      method: "POST",
    });
    expect(res.status).toBe(200);
    const data = (await res.json()) as any;
    expect(data.success).toBe(true);
    expect(data.spanName).toBe("My First Test Span");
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

  it("Auth & Token Lifecycle: /me, /refresh, retry, and /revoke", async () => {
    // 1. Generate PKCE verifier and challenge
    const verifier = "test_verifier_for_lifecycle_and_rotation_123456789";
    const crypto = await import("node:crypto");
    const challenge = crypto
      .createHash("sha256")
      .update(verifier)
      .digest("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");

    // Initiate device code flow
    const codeRes = await fetch(`${BASE}/api/auth/device/code`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientName: "KuraCode Extension Test",
        codeChallenge: challenge,
      }),
    });
    const codeData = (await codeRes.json()) as any;

    // 2. Approve device
    const approveRes = await fetch(`${BASE}/api/auth/device/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userCode: codeData.userCode,
        approve: true,
        user: {
          id: "usr_alice_sync",
          email: "alice@kuracode.test",
          name: "Alice Tester",
          provider: "google",
        },
      }),
    });
    expect(approveRes.status).toBe(200);

    // 3. Exchange for tokens
    const exchangeRes = await fetch(`${BASE}/api/auth/device/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        deviceSessionId: codeData.deviceSessionId,
        codeVerifier: verifier,
      }),
    });
    expect(exchangeRes.status).toBe(200);
    const tokens = (await exchangeRes.json()) as any;
    expect(tokens.session.accessToken).toMatch(/^kura_at_/);
    expect(tokens.session.refreshToken).toMatch(/^kura_rt_/);
    const { accessToken, refreshToken, deviceId } = tokens.session;

    // 4. Test Idempotent Retry Window: with isRetry = true, returns 200
    const retryRes = await fetch(`${BASE}/api/auth/device/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        deviceSessionId: codeData.deviceSessionId,
        codeVerifier: verifier,
        isRetry: true,
      }),
    });
    expect(retryRes.status).toBe(200);

    // 5. GET /api/auth/me with Bearer token
    const meRes = await fetch(`${BASE}/api/auth/me`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(meRes.status).toBe(200);
    const meData = (await meRes.json()) as any;
    expect(meData.user.id).toBe("usr_alice_sync");
    expect(meData.user.email).toBe("alice@kuracode.test");
    expect(meData.entitlements.cloudSync).toBe(true);

    // 6. Token refresh with rotation
    const refreshRes = await fetch(`${BASE}/api/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    });
    expect(refreshRes.status).toBe(200);
    const refreshData = (await refreshRes.json()) as any;
    expect(refreshData.accessToken).toBeDefined();
    expect(refreshData.accessToken).not.toBe(accessToken);
    const newAccessToken = refreshData.accessToken;
    const _newRefreshToken = refreshData.refreshToken;

    // Grace window test: immediate second refresh with old refreshToken succeeds
    const graceRes = await fetch(`${BASE}/api/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    });
    expect(graceRes.status).toBe(200);

    // 7. Revoke device
    const revokeRes = await fetch(`${BASE}/api/auth/revoke`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${newAccessToken}`,
      },
      body: JSON.stringify({ deviceId }),
    });
    expect(revokeRes.status).toBe(200);

    // Subsequent call with revoked token returns 401
    const postRevokeMe = await fetch(`${BASE}/api/auth/me`, {
      headers: { Authorization: `Bearer ${newAccessToken}` },
    });
    expect(postRevokeMe.status).toBe(401);
  });

  it("Sync Engine: deterministic workspace, bidirectional sync and cross-user isolation", async () => {
    const user1Token = "mock_user1_token";
    const user2Token = "mock_user2_token";

    // 1. Initial pull for user1 starts empty
    const pull1 = await fetch(`${BASE}/api/sync/pull`, {
      headers: { Authorization: `Bearer ${user1Token}` },
    });
    expect(pull1.status).toBe(200);
    const pull1Data = (await pull1.json()) as any;
    expect(pull1Data.snippets.length).toBe(0);
    expect(pull1Data.personalWorkspaceId).toMatch(/^ws_personal_/);

    const personalWsId = pull1Data.personalWorkspaceId;

    // 2. User 1 pushes a snippet
    const snippet1 = {
      id: "snip_test_001",
      title: "React Quick Hook",
      description: "A simple custom hook",
      code: "export function useToggle(init = false) { ... }",
      language: "typescript",
      tags: ["react", "hooks"],
      workspaceId: personalWsId,
      visibility: "private",
      isArchived: false,
      isFavorite: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      version: 1,
    };

    const push1 = await fetch(`${BASE}/api/sync/push`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${user1Token}`,
      },
      body: JSON.stringify({
        snippets: [snippet1],
      }),
    });
    expect(push1.status).toBe(200);
    const push1Data = (await push1.json()) as any;
    expect(push1Data.success).toBe(true);
    expect(push1Data.count).toBe(1);

    // 3. User 1 pulls and sees their snippet
    const pullAfterPush = await fetch(`${BASE}/api/sync/pull`, {
      headers: { Authorization: `Bearer ${user1Token}` },
    });
    expect(pullAfterPush.status).toBe(200);
    const pullAfterData = (await pullAfterPush.json()) as any;
    expect(pullAfterData.snippets.length).toBe(1);
    expect(pullAfterData.snippets[0].title).toBe("React Quick Hook");
    expect(pullAfterData.snippets[0].workspaceId).toBe(personalWsId);

    // 4. CROSS-USER ISOLATION: User 2 pulls and MUST NOT see user 1's snippet
    const pull2 = await fetch(`${BASE}/api/sync/pull`, {
      headers: { Authorization: `Bearer ${user2Token}` },
    });
    expect(pull2.status).toBe(200);
    const pull2Data = (await pull2.json()) as any;
    expect(pull2Data.snippets.length).toBe(0);
    expect(pull2Data.personalWorkspaceId).not.toBe(personalWsId);

    // 5. CROSS-USER ISOLATION: User 2 attempts to push same ID with tampered content
    // Because user 2 has a separate store, it writes only to user 2's store
    await fetch(`${BASE}/api/sync/push`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${user2Token}`,
      },
      body: JSON.stringify({
        snippets: [
          {
            ...snippet1,
            title: "Tampered by User 2",
          },
        ],
      }),
    });

    // Verify user 1's snippet is still completely untampered
    const verifyUser1 = await fetch(`${BASE}/api/sync/pull`, {
      headers: { Authorization: `Bearer ${user1Token}` },
    });
    const verifyData = (await verifyUser1.json()) as any;
    expect(verifyData.snippets[0].title).toBe("React Quick Hook");

    // 6. Diagnostics endpoint returns metrics without exposing raw content
    const diagRes = await fetch(`${BASE}/api/sync/diagnostics`, {
      headers: { Authorization: `Bearer ${user1Token}` },
    });
    expect(diagRes.status).toBe(200);
    const diagData = (await diagRes.json()) as any;
    expect(diagData.userIdHash).toBeDefined();
    expect(diagData.activeWorkspacesCount).toBeGreaterThanOrEqual(1);
    expect(diagData.acceptedPushes).toBeGreaterThanOrEqual(1);
  });
});

