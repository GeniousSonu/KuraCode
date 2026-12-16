import { describe, expect, it } from "vitest";
import { analyticsConfig, CONSENT_DEFAULTS } from "../../src/lib/analytics.ts";

describe("analyticsConfig", () => {
  it("is off when no IDs are configured", () => {
    expect(analyticsConfig({})).toBeNull();
    expect(analyticsConfig({ PUBLIC_GTM_ID: "", PUBLIC_GA_ID: "  " })).toBeNull();
  });

  it("accepts a Tag Manager container ID", () => {
    expect(analyticsConfig({ PUBLIC_GTM_ID: "GTM-AB12CD3" })).toEqual({ gtmId: "GTM-AB12CD3", gaId: null });
  });

  it("accepts a GA4 measurement ID", () => {
    expect(analyticsConfig({ PUBLIC_GA_ID: "G-ABC123XYZ" })).toEqual({ gtmId: null, gaId: "G-ABC123XYZ" });
  });

  it("ignores malformed IDs instead of injecting them into a script", () => {
    expect(analyticsConfig({ PUBLIC_GTM_ID: "GTM-1');alert(1)//" })).toBeNull();
    expect(analyticsConfig({ PUBLIC_GA_ID: "UA-12345-1" })).toBeNull();
  });
});

describe("consent defaults (Consent Mode v2)", () => {
  it("denies every storage type until the visitor agrees", () => {
    expect(CONSENT_DEFAULTS).toMatchObject({
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
      analytics_storage: "denied",
    });
  });
});
