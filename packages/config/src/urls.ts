import type { PublicConfig } from "./schema.ts";

export interface AppUrls {
  appBaseUrl: string;
  hubBaseUrl: string;
  apiBaseUrl: string;
  statusUrl: string;

  // Hub routes (app-site)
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
    "https://kuracode.genioussonu.me"
  ).replace(/\/$/, "");

  const hubBase = (
    config?.HUB_BASE_URL ||
    getEnvVar("HUB_BASE_URL") ||
    getEnvVar("VITE_HUB_BASE_URL") ||
    "https://app.genioussonu.me"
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
    appBaseUrl: appBase,
    hubBaseUrl: hubBase,
    apiBaseUrl: apiBase,
    statusUrl: statusBase,

    homeUrl: `${hubBase}/extensions/kuracode`,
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
  };
}

function hubBaseUrl(hubBase: string): string {
  return hubBase;
}

