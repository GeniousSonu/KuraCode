/**
 * Which pages and extensions may call the API from a browser. Requests carry a token, never a cookie,
 * so this keeps other sites out of the way and isn't what protects an account.
 */
import { OLD_APP_URL, SITE_URL, getAppUrls } from "./urls.ts";

/** Our own pages: production, previews on Vercel, and a server on this machine. */
export function isAllowedFirstPartyOrigin(origin: string | undefined): boolean {
  if (!origin) return false;
  return (
    [getAppUrls().appBaseUrl, SITE_URL, OLD_APP_URL].includes(origin) || // the old one: tabs that were open there when the app moved
    /^https:\/\/kuracode-[a-z0-9-]+-wefik-plugin\.vercel\.app$/.test(origin) || // only this team can have such addresses
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
  );
}

/** Our own pages and browser extensions. Every installation in Firefox has an address of its own, so any extension may ask. */
export function isAllowedDeviceAuthOrigin(origin: string | undefined): boolean {
  if (!origin) return false;
  return (
    /^moz-extension:\/\/[0-9a-f-]{36}$/i.test(origin) ||
    /^chrome-extension:\/\/[a-p]{32}$/i.test(origin) ||
    /^extension:\/\/[a-z0-9_-]+$/i.test(origin) ||
    isAllowedFirstPartyOrigin(origin)
  );
}
