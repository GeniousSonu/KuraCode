import { afterEach, describe, expect, it } from "vitest";
import { getAppUrls, scanContentForSecrets } from "../src/index.ts";

describe("addresses", () => {
  afterEach(() => {
    delete process.env.APP_BASE_URL;
    delete process.env.HUB_BASE_URL;
  });

  it("are the live ones by default", () => {
    const urls = getAppUrls();
    expect(urls.appBaseUrl).toBe("https://app.genioussonu.me");
    expect(urls.apiBaseUrl).toBe("https://api.genioussonu.me");
    expect(urls.homeUrl).toBe("https://www.genioussonu.me/extensions/kuracode");
    expect(urls.supportUrl).toBe("https://app.genioussonu.me/support");
    expect(urls.joinUrl("INVITE 123")).toBe("https://app.genioussonu.me/join/INVITE%20123");
    expect(urls.shareUrl("snip-456")).toBe("https://app.genioussonu.me/s/snip-456");
    expect(urls.deviceApproveUrl()).toBe("https://app.genioussonu.me/device");
    expect(urls.deviceApproveUrl("ABCD-EFGH")).toBe("https://app.genioussonu.me/device?code=ABCD-EFGH");
  });

  it("follow the settings of the server", () => {
    process.env.APP_BASE_URL = "http://localhost:5173/";
    process.env.HUB_BASE_URL = "https://kuracode.wefik.world";
    expect(getAppUrls().shareUrl("a")).toBe("http://localhost:5173/s/a");
    expect(getAppUrls().supportUrl).toBe("https://kuracode.wefik.world/support");
  });
});

describe("the check for secrets in what ships", () => {
  it("finds the name of a server-only setting", () => {
    const [finding] = scanContentForSecrets("const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;", "test.js");
    expect(finding.pattern).toContain("SUPABASE_SERVICE_ROLE_KEY");
  });

  it("lets public values pass", () => {
    expect(scanContentForSecrets(`const url = "https://test.supabase.co"; const anon = "eyJhbGciOi...";`, "client.js")).toEqual([]);
  });
});
