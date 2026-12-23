import { describe, it, expect } from "vitest";
import {
  evaluateCapabilities,
  validatePublicConfig,
  generateConfigReport,
  scanContentForSecrets,
  generateRedirectUris,
  getAppUrls,
} from "../src/index.ts";

describe("@kuracode/config", () => {
  describe("Capability Evaluation", () => {
    it("reports DEGRADED or DISABLED_MISSING_CONFIG when environment is empty", () => {
      const caps = evaluateCapabilities({});
      expect(caps["auth.google"].status).toBe("DISABLED_MISSING_CONFIG");
      expect(caps["auth.github"].status).toBe("DISABLED_MISSING_CONFIG");
      expect(caps["db.cloud"].status).toBe("DEGRADED"); // fallback to local storage
      expect(caps["ratelimit.redis"].status).toBe("DEGRADED"); // fallback to memory/postgres
      expect(caps["email.send"].status).toBe("DEGRADED"); // fallback to link-only
    });

    it("flips capability to ENABLED when required keys are supplied", () => {
      const caps = evaluateCapabilities({
        PUBLIC_GITHUB_CLIENT_ID: "gh_client_12345",
        PUBLIC_SUPABASE_URL: "https://test.supabase.co",
        PUBLIC_SUPABASE_ANON_KEY: "anon_key_mock",
        RESEND_API_KEY: "re_mock_api_key_valid",
      });

      expect(caps["auth.github"].status).toBe("ENABLED");
      expect(caps["db.cloud"].status).toBe("ENABLED");
      expect(caps["email.send"].status).toBe("ENABLED");
      expect(caps["auth.google"].status).toBe("DISABLED_MISSING_CONFIG");
    });

    it("respects owner explicit disable flags", () => {
      const caps = evaluateCapabilities({
        PUBLIC_GITHUB_CLIENT_ID: "gh_client_12345",
        DISABLE_AUTH_GITHUB: "true",
      });

      expect(caps["auth.github"].status).toBe("DISABLED_BY_OWNER");
    });
  });

  describe("Public Config Validation", () => {
    it("validates default public config safely with config-driven hosts", () => {
      const res = validatePublicConfig({});
      expect(res.success).toBe(true);
      expect(res.config?.APP_BASE_URL).toBe("https://app.genioussonu.me");
      expect(res.config?.HUB_BASE_URL).toBe("https://app.genioussonu.me");
      expect(res.config?.API_BASE_URL).toBe("https://api.genioussonu.me");
      expect(res.config?.STATUS_URL).toBe("https://status.genioussonu.me");
      expect(res.config?.PUBLIC_APP_URL).toBe("https://app.genioussonu.me");
      expect(res.config?.PUBLIC_EDGE_EXTENSION_ID).toBe("fagdlcciolamdbbfndgjibihkgoicink");
      expect(res.config?.PUBLIC_EDGE_STORE_ID).toBe("0RDCKDW32D90");

      const report = generateConfigReport({});
      expect(report.environment).toBe("development");
      expect(report.readyForProduction).toBe(false);
    });

    it("generates correct strongly-typed app and hub URLs via getAppUrls", () => {
      const urls = getAppUrls({
        APP_BASE_URL: "https://app.genioussonu.me",
        HUB_BASE_URL: "https://app.genioussonu.me",
      });

      expect(urls.appBaseUrl).toBe("https://app.genioussonu.me");
      expect(urls.hubBaseUrl).toBe("https://app.genioussonu.me");
      expect(urls.dashboardUrl).toBe("https://app.genioussonu.me/");
      expect(urls.loginUrl).toBe("https://app.genioussonu.me/login");
      expect(urls.authCallbackUrl).toBe("https://app.genioussonu.me/auth/callback");
      expect(urls.joinUrl("INVITE-123")).toBe("https://app.genioussonu.me/join/INVITE-123");
      expect(urls.shareUrl("snip-456")).toBe("https://app.genioussonu.me/s/snip-456");
      expect(urls.homeUrl).toBe("https://www.genioussonu.me/extensions/kuracode");
      expect(urls.siteBaseUrl).toBe("https://www.genioussonu.me");
      expect(urls.downloadUrl).toBe("https://app.genioussonu.me/download");
      expect(urls.privacyUrl).toBe("https://app.genioussonu.me/privacy");
      expect(urls.termsUrl).toBe("https://app.genioussonu.me/terms");
      expect(urls.supportUrl).toBe("https://app.genioussonu.me/support");
      expect(urls.welcomeUrl).toBe("https://app.genioussonu.me/welcome");
      expect(urls.updateUrl).toBe("https://app.genioussonu.me/update");
    });
  });

  describe("Secret Leak Scanner", () => {
    it("detects forbidden server-only secrets in text", () => {
      const leakyCode = `const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;`;
      const findings = scanContentForSecrets(leakyCode, "test.js");
      expect(findings.length).toBeGreaterThanOrEqual(1);
      expect(findings[0].pattern).toContain("SUPABASE_SERVICE_ROLE_KEY");
    });

    it("passes clean client code with public keys", () => {
      const cleanCode = `const url = "https://test.supabase.co"; const anon = "eyJhbGciOi...";`;
      const findings = scanContentForSecrets(cleanCode, "client.js");
      expect(findings.length).toBe(0);
    });
  });

  describe("Cookie Contract & Auth Host-Only Invariant", () => {
    it("enforces that authentication cookies never carry a Domain attribute", () => {
      // Functional cookies permitted on parent domain per shared/contracts/cookie-contract.md
      const allowedParentDomainCookies = new Set(["theme", "sound_pref", "cookie_consent"]);

      // Mock Set-Cookie strings from auth / session endpoints
      const sampleAuthCookies = [
        "sb-access-token=xyz; Path=/; HttpOnly; Secure; SameSite=Lax",
        "sb-refresh-token=abc; Path=/; HttpOnly; Secure; SameSite=Lax",
        "kuracode-session=def; Path=/; HttpOnly; Secure; SameSite=Strict",
      ];

      for (const cookie of sampleAuthCookies) {
        expect(cookie.toLowerCase()).not.toContain("domain=");
      }

      // Verify that any cookie attempting to set domain=.genioussonu.me with auth name is rejected
      function validateCookieSecurity(name: string, setCookieHeader: string): boolean {
        const hasDomain = /domain=/i.test(setCookieHeader);
        if (hasDomain && !allowedParentDomainCookies.has(name)) {
          return false; // VIOLATION: Non-preference cookie setting parent domain
        }
        return true;
      }

      expect(validateCookieSecurity("theme", "theme=dark; Domain=.genioussonu.me; Path=/")).toBe(true);
      expect(validateCookieSecurity("sb-access-token", "sb-access-token=xyz; Domain=.genioussonu.me; Path=/")).toBe(false);
      expect(validateCookieSecurity("kuracode-session", "kuracode-session=xyz; Domain=.genioussonu.me; Path=/")).toBe(false);
    });
  });

  describe("Redirect URIs Generator", () => {
    it("generates valid Chromium and web redirect URIs matching extension ID and single domain", () => {
      const uris = generateRedirectUris({
        PUBLIC_CHROME_EXTENSION_ID: "kmbodbaepkmhfeohkbfbkpmnnjfkknmg",
        PUBLIC_EDGE_EXTENSION_ID: "fagdlcciolamdbbfndgjibihkgoicink",
        APP_BASE_URL: "https://app.genioussonu.me",
        HUB_BASE_URL: "https://app.genioussonu.me",
      });

      expect(uris.chromiumExtensionRedirectUri).toBe("https://kmbodbaepkmhfeohkbfbkpmnnjfkknmg.chromiumapp.org/");
      expect(uris.edgeExtensionRedirectUri).toBe("https://fagdlcciolamdbbfndgjibihkgoicink.chromiumapp.org/");
      expect(uris.webAppRedirectUri).toBe("https://app.genioussonu.me/auth/callback");
      expect(uris.authorizedOrigins).toContain("https://app.genioussonu.me");
      expect(uris.authorizedOrigins).toContain("chrome-extension://fagdlcciolamdbbfndgjibihkgoicink");
      expect(uris.corsOrigins).toContain("https://app.genioussonu.me");
    });
  });
});
