import { afterEach, describe, expect, it } from "vitest";
import { getAppUrls, scanContentForSecrets } from "../src/index.ts";

describe("addresses", () => {
  afterEach(() => {
    delete process.env.APP_BASE_URL;
    delete process.env.API_BASE_URL;
  });

  it("are the live ones by default", () => {
    const urls = getAppUrls();
    expect(urls.appBaseUrl).toBe("https://kuracode.wefik.world");
    expect(urls.apiBaseUrl).toBe("https://kuracode.wefik.world");
    expect(urls.homeUrl).toBe("https://kuracode.wefik.world/");
    expect(urls.supportUrl).toBe("https://kuracode.wefik.world/support");
    expect(urls.joinUrl("INVITE 123")).toBe("https://kuracode.wefik.world/join/INVITE%20123");
    expect(urls.shareUrl("snip-456")).toBe("https://kuracode.wefik.world/s/snip-456");
    expect(urls.deviceApproveUrl()).toBe("https://kuracode.wefik.world/device");
    expect(urls.deviceApproveUrl("ABCD-EFGH")).toBe("https://kuracode.wefik.world/device?code=ABCD-EFGH");
  });

  it("follow the settings of the server", () => {
    process.env.APP_BASE_URL = "http://localhost:5173/";
    expect(getAppUrls()).toMatchObject({ appBaseUrl: "http://localhost:5173", apiBaseUrl: "http://localhost:5173" });
    process.env.API_BASE_URL = "http://localhost:3000";
    expect(getAppUrls().apiBaseUrl).toBe("http://localhost:3000");
    expect(getAppUrls().shareUrl("a")).toBe("http://localhost:5173/s/a");
  });

  it("no longer follow a setting that names the address the app had before", () => {
    process.env.APP_BASE_URL = "https://app.genioussonu.me/";
    expect(getAppUrls().shareUrl("a")).toBe("https://kuracode.wefik.world/s/a");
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
