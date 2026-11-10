import { describe, it, expect, vi, afterEach } from "vitest";
import {
  checkAuthConnectivity,
  startDeviceCodeFlow,
  pollDeviceCodeStatus,
  AuthConnectivityError,
} from "../src/shared/auth.ts";

describe("FIX-NETFAIL-001 & FIX-DEVICECODE-001: Auth Network Error Resilience & Diagnostics", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("checkAuthConnectivity catches network rejection and returns { ok: false, statusClass: 'blocked' | 'no response' }", async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError("NetworkError when attempting to fetch resource."));
    const res = await checkAuthConnectivity("https://api.genioussonu.me");
    expect(res.ok).toBe(false);
    expect(res.statusClass).toBe("blocked");
    expect(res.error).toContain("NetworkError");
  });

  it("checkAuthConnectivity rejects HTML SPA fallback pages with invalid_response statusClass", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response("<!doctype html><html><body>SPA Index</body></html>", {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      })
    );
    const res = await checkAuthConnectivity("https://app.genioussonu.me");
    expect(res.ok).toBe(false);
    expect(res.statusClass).toBe("invalid_response");
    expect(res.error).toContain("SPA fallback detected");
  });

  it("checkAuthConnectivity detects CORS preflight failure on /api/auth/device/code", async () => {
    globalThis.fetch = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.includes("/healthz")) {
        return new Response(JSON.stringify({ status: "ok" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (init?.method === "OPTIONS") {
        throw new TypeError("NetworkError when attempting to fetch resource.");
      }
      return new Response("Not found", { status: 404 });
    });

    const res = await checkAuthConnectivity("https://api.genioussonu.me");
    expect(res.ok).toBe(false);
    expect(res.statusClass).toBe("preflight failed");
  });

  it("startDeviceCodeFlow throws AuthConnectivityError targeting api.genioussonu.me on failure", async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError("NetworkError when attempting to fetch resource."));

    await expect(startDeviceCodeFlow("Mozilla Firefox")).rejects.toThrowError(
      "Can't reach KuraCode servers. Check your connection, a blocker, or try again."
    );

    try {
      await startDeviceCodeFlow("Mozilla Firefox");
    } catch (err: any) {
      expect(err).toBeInstanceOf(AuthConnectivityError);
      expect(err.diagnostics).toBeDefined();
      expect(err.diagnostics.step).toBe("connectivity_check");
      expect(err.diagnostics.targetHost).toBe("api.genioussonu.me");
      expect(err.diagnostics.clientBrowser).toBe("Mozilla Firefox");
      expect(err.diagnostics.statusClass).toBe("blocked");
      expect(err.diagnostics.actionableMessage).toBe(
        "Can't reach KuraCode servers. Check your connection, a blocker, or try again."
      );
      // Ensure no tokens or secrets are contained in the diagnostics
      const json = JSON.stringify(err.diagnostics);
      expect(json).not.toContain("token");
      expect(json).not.toContain("secret");
      expect(json).not.toContain("key");
    }
  });

  it("startDeviceCodeFlow succeeds when API endpoint is healthy", async () => {
    globalThis.fetch = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.includes("/healthz")) {
        return new Response(JSON.stringify({ status: "ok" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (init?.method === "OPTIONS") {
        return new Response(null, { status: 204 });
      }
      if (url.includes("/api/auth/device/code")) {
        return new Response(
          JSON.stringify({
            deviceSessionId: "dev_sess_123",
            userCode: "ABCD-EFGH",
            verificationUrl: "https://app.genioussonu.me/device?code=ABCD-EFGH",
            expiresIn: 600,
            interval: 3,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("Not found", { status: 404 });
    });

    const init = await startDeviceCodeFlow("Google Chrome");
    expect(init.deviceSessionId).toBe("dev_sess_123");
    expect(init.userCode).toBe("ABCD-EFGH");
    expect(init.verificationUrl).toContain("ABCD-EFGH");
    expect(init.codeVerifier).toBeDefined();
  });

  it("pollDeviceCodeStatus catches network failures and returns status 'error' with diagnostics", async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError("NetworkError when attempting to fetch resource."));

    const result = await pollDeviceCodeStatus("dev_sess_123", "verifier_abc");
    expect(result.status).toBe("error");
    expect(result.diagnostics).toBeDefined();
    expect(result.diagnostics?.step).toBe("token_poll");
    expect(result.diagnostics?.targetHost).toBe("api.genioussonu.me");
  });
});
