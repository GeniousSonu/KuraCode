import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createApiServer } from "../src/server.js";
import type { Server } from "node:http";

describe("@kuracode/api (Liveness, Readiness, Mock OIDC, Mail Catcher)", () => {
  let server: Server;
  const PORT = 3456;
  const BASE = `http://localhost:${PORT}`;

  beforeAll(async () => {
    process.env.PORT = String(PORT);
    server = createApiServer();
    await new Promise<void>((resolve) => server.listen(PORT, resolve));
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it("GET /healthz returns 200 with liveness metadata", async () => {
    const res = await fetch(`${BASE}/healthz`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body.status).toBe("ok");
    expect(typeof body.uptimeSeconds).toBe("number");
  });

  it("GET /readyz returns capability states without leaking secrets", async () => {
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
    expect(userData.email).toBe("dev@kuracode.app");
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

  it("Stub Turnstile verifies tokens cleanly", async () => {
    const res = await fetch(`${BASE}/api/turnstile/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ response: "sample_token" }),
    });
    const data = (await res.json()) as any;
    expect(data.success).toBe(true);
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
});

