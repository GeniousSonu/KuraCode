import { describe, it, expect, vi, afterEach } from "vitest";
import {
  checkAuthConnectivity,
  startDeviceCodeFlow,
  AuthConnectivityError,
} from "../src/shared/auth.ts";

describe("FIX-NETFAIL-001: Auth Network Error Resilience & Diagnostics", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("checkAuthConnectivity catches network rejection and returns { ok: false }", async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError("NetworkError when attempting to fetch resource."));
    const res = await checkAuthConnectivity("https://api.genioussonu.me");
    expect(res.ok).toBe(false);
    expect(res.error).toContain("NetworkError");
  });

  it("startDeviceCodeFlow throws AuthConnectivityError with actionable message and diagnostics on DNS/network failure", async () => {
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
      expect(err.diagnostics.clientBrowser).toBe("Mozilla Firefox");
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
    globalThis.fetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes("/healthz")) {
        return new Response(JSON.stringify({ status: "healthy" }), { status: 200 });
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
});
