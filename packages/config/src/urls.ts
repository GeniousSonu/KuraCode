/** The addresses of the product, in one place. */
export const SUPPORT_EMAIL = "info@wefik.in";

/** A setting on the server replaces the default. A browser has no `process`, so it always gets the default. */
function setting(fallback: string, ...names: string[]): string {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};
  return (names.map((name) => env[name]).find(Boolean) ?? fallback).replace(/\/$/, "");
}

export function getAppUrls() {
  const app = setting("https://app.genioussonu.me", "APP_BASE_URL", "VITE_APP_BASE_URL", "PUBLIC_APP_URL", "VITE_PUBLIC_APP_URL");
  /** Where the documents are: on the web app until the product site is online. */
  const hub = setting("https://app.genioussonu.me", "HUB_BASE_URL", "VITE_HUB_BASE_URL");
  const site = setting("https://www.genioussonu.me", "SITE_BASE_URL", "VITE_SITE_BASE_URL");
  const api = setting("https://api.genioussonu.me", "API_BASE_URL", "VITE_API_BASE_URL", "PUBLIC_API_URL");
  return {
    appBaseUrl: app,
    apiBaseUrl: api,
    homeUrl: `${site}/extensions/kuracode`,
    supportUrl: `${hub}/support`,
    changelogUrl: `${hub}/changelog`,
    joinUrl: (code: string) => `${app}/join/${encodeURIComponent(code)}`,
    shareUrl: (id: string) => `${app}/s/${encodeURIComponent(id)}`,
    deviceApproveUrl: (code?: string) => (code ? `${app}/device?code=${encodeURIComponent(code)}` : `${app}/device`),
  };
}
