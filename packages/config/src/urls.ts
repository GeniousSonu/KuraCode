import type { PublicConfig } from "./schema.ts";

export const SUPPORT_EMAIL = "info@wefik.in";

export interface AppUrls {
  supportEmail: string;
  appBaseUrl: string;
  hubBaseUrl: string;
  apiBaseUrl: string;
  statusUrl: string;

  // Hub routes (app-site)
  siteBaseUrl: string;
  homeUrl: string;
  installUrl: string;
  downloadUrl: string;
  privacyUrl: string;
  termsUrl: string;
  supportUrl: string;
  permissionsUrl: string;
  changelogUrl: string;
  welcomeUrl: string;
  updateUrl: string;

  // Functional Web App routes (kuracode-web)
  dashboardUrl: string;
  loginUrl: string;
  authCallbackUrl: string;
  joinUrl: (code: string) => string;
  shareUrl: (shareId: string) => string;
  quickCodeUrl: (code: string) => string;
  releaseJsonUrl: string;

  // Device Authorization Routes (RFC 8628)
  deviceCodeUrl: string;
  deviceTokenUrl: string;
  deviceApproveUrl: (code?: string) => string;
  deviceSessionUrl: (code: string) => string;
}

function getEnvVar(key: string): string | undefined {
  try {
    const globalObj = globalThis as any;
    if (globalObj.process?.env?.[key]) {
      return globalObj.process.env[key];
    }
  } catch {
    // ignore
  }
  return undefined;
}

/**
 * Returns strongly typed URLs for the entire ecosystem.
 * Reads environment variables with production defaults.
 */
export function getAppUrls(config?: Partial<PublicConfig>): AppUrls {
  const appBase = (
    config?.APP_BASE_URL ||
    config?.PUBLIC_APP_URL ||
    getEnvVar("APP_BASE_URL") ||
    getEnvVar("VITE_APP_BASE_URL") ||
    getEnvVar("PUBLIC_APP_URL") ||
    getEnvVar("VITE_PUBLIC_APP_URL") ||
    "https://app.genioussonu.me"
  ).replace(/\/$/, "");

  const hubBase = (
    config?.HUB_BASE_URL ||
    getEnvVar("HUB_BASE_URL") ||
    getEnvVar("VITE_HUB_BASE_URL") ||
    "https://app.genioussonu.me"
  ).replace(/\/$/, "");

  // The product and portfolio pages live on www, not on the app host. Pointing
  // the extension's homepage at the app host served an empty SPA shell, because
  // the app has no /extensions/kuracode route and falls back to the shell.
  const siteBase = (
    config?.SITE_BASE_URL ||
    getEnvVar("SITE_BASE_URL") ||
    getEnvVar("VITE_SITE_BASE_URL") ||
    "https://www.genioussonu.me"
  ).replace(/\/$/, "");

  const apiBase = (
    config?.API_BASE_URL ||
    config?.PUBLIC_API_URL ||
    getEnvVar("API_BASE_URL") ||
    getEnvVar("VITE_API_BASE_URL") ||
    getEnvVar("PUBLIC_API_URL") ||
    "https://api.genioussonu.me"
  ).replace(/\/$/, "");

  const statusBase = (
    config?.STATUS_URL ||
    getEnvVar("STATUS_URL") ||
    getEnvVar("VITE_STATUS_URL") ||
    "https://status.genioussonu.me"
  ).replace(/\/$/, "");

  return {
    supportEmail: SUPPORT_EMAIL,
    appBaseUrl: appBase,
    hubBaseUrl: hubBase,
    apiBaseUrl: apiBase,
    statusUrl: statusBase,
    siteBaseUrl: siteBase,

    homeUrl: `${siteBase}/extensions/kuracode`,
    installUrl: `${hubBase}/download`,
    downloadUrl: `${hubBase}/download`,
    privacyUrl: `${hubBase}/privacy`,
    termsUrl: `${hubBaseUrl(hubBase)}/terms`,
    supportUrl: `${hubBase}/support`,
    permissionsUrl: `${hubBase}/permissions`,
    changelogUrl: `${hubBase}/changelog`,
    welcomeUrl: `${hubBase}/welcome`,
    updateUrl: `${hubBase}/update`,

    dashboardUrl: `${appBase}/`,
    loginUrl: `${appBase}/login`,
    authCallbackUrl: `${appBase}/auth/callback`,
    joinUrl: (code: string) => `${appBase}/join/${encodeURIComponent(code)}`,
    shareUrl: (shareId: string) => `${appBase}/s/${encodeURIComponent(shareId)}`,
    quickCodeUrl: (code: string) => `${appBase}/quick/${encodeURIComponent(code)}`,
    releaseJsonUrl: `${appBase}/release.json`,

    deviceCodeUrl: `${apiBase}/api/auth/device/code`,
    deviceTokenUrl: `${apiBase}/api/auth/device/token`,
    deviceApproveUrl: (code?: string) => code ? `${appBase}/device?code=${encodeURIComponent(code)}` : `${appBase}/device`,
    deviceSessionUrl: (code: string) => `${apiBase}/api/auth/device/session?code=${encodeURIComponent(code)}`,
  };
}

function hubBaseUrl(hubBase: string): string {
  return hubBase;
}

