/** The addresses of the product, in one place. */
export const SUPPORT_EMAIL = "info@wefik.in";
/** Everything KuraCode has: the public pages, the app, shared links and the API. */
export const SITE_URL = "https://kuracode.wefik.world";
/** Where the web app was until 0.11. Libraries come over from there (packages/web/old-address). */
export const OLD_APP_URL = "https://app.genioussonu.me";

/**
 * A setting on the server replaces the default. A browser has no `process`, so it always gets the default.
 * One that still names the old address is left over from before the move and doesn't count.
 */
function setting(fallback: string, ...names: string[]): string {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};
  return names.map((name) => env[name]?.replace(/\/$/, "")).find((value) => value && value !== OLD_APP_URL) ?? fallback;
}

/** Links and the extension stay at the old addresses until the new one works (docs/OWNER_CHECKLIST.md). */
export function getAppUrls() {
  const app = setting(OLD_APP_URL, "APP_BASE_URL", "PUBLIC_APP_URL");
  return {
    appBaseUrl: app,
    apiBaseUrl: setting("https://api.genioussonu.me", "API_BASE_URL"),
    homeUrl: `${SITE_URL}/`,
    supportUrl: `${app}/support`,
    joinUrl: (code: string) => `${app}/join/${encodeURIComponent(code)}`,
    shareUrl: (id: string) => `${app}/s/${encodeURIComponent(id)}`,
    deviceApproveUrl: (code?: string) => (code ? `${app}/device?code=${encodeURIComponent(code)}` : `${app}/device`),
  };
}
