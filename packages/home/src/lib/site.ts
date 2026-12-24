/**
 * Facts every page shares. Change a value here, not in a page.
 * Read at build time only (Astro renders every page to static HTML).
 */
import { SUPPORT_EMAIL } from "@kuracode/config/urls";
import rootPkg from "../../../../package.json";

export const SITE_URL = "https://kuracode.wefik.world";
export const SITE_NAME = "KuraCode";

/** One support/security/privacy address for the whole product (packages/config is the source). */
export const CONTACT_EMAIL = SUPPORT_EMAIL;

export const PRODUCT_VERSION: string = rootPkg.version;

export const COPYRIGHT = `© ${new Date().getFullYear()} Wefik. All rights reserved.`;

export const WEFIK = {
  name: "Wefik",
  agencyUrl: "https://wefik.in",
  storeUrl: "https://wefik.world",
  location: "Kolkata, India",
} as const;

/** The signed-in web app. One setting so the homepage survives the app moving hosts. */
export const WEB_APP_URL = (process.env.PUBLIC_WEB_APP_URL || "https://app.genioussonu.me").replace(/\/$/, "");

export const BROWSERS = {
  chrome: { label: "Chrome", minVersion: "114", family: "Chromium" },
  edge: { label: "Edge", minVersion: "114", family: "Chromium" },
  firefox: { label: "Firefox", minVersion: "115", family: "Firefox" },
} as const;

export type Browser = keyof typeof BROWSERS;

/** Extension zips are verified and served by this site at /downloads/. scripts/fetch-downloads.mjs puts them there at build time. */
export const DOWNLOADS = (Object.keys(BROWSERS) as Browser[]).map((browser) => {
  const file = `kuracode-${browser}-${PRODUCT_VERSION}.zip`;
  return { browser, ...BROWSERS[browser], file, href: `/downloads/${file}` };
});

/** Pages that only the 404 handler uses; kept out of search results and the sitemap. */
export const NOINDEX_PATHS = ["/404"];
