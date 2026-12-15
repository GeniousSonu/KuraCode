/**
 * Authentication & Identity Module (AUTH-1..AUTH-7, DEV-1..DEV-2)
 * Browser-independent RFC 8628 Device-Code Flow, PKCE S256,
 * fail-closed storage, and stale session migrations.
 */
import { getAppUrls } from "@kuracode/config/urls";
import { EXTENSION_VERSION } from "./version.ts";

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  avatarUrl?: string;
  linkedProviders?: Array<"google" | "github" | "microsoft" | "gitlab" | "oauth">;
  createdAt?: number;
}

export interface UserEntitlements {
  plan: "free" | "pro" | "team";
  maxSyncedSnippets: number;
  cloudSync: boolean;
}

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  user: UserProfile;
  deviceId: string;
  entitlements?: UserEntitlements;
}

export interface PKCEChallenge {
  codeVerifier: string;
  codeChallenge: string;
  state: string;
  nonce: string;
}

export interface DeviceLoginInit {
  deviceSessionId: string;
  userCode: string;
  verificationUrl: string;
  codeVerifier: string;
  expiresIn: number;
  interval: number;
}

export interface AuthDiagnostics {
  timestamp: string;
  step: "connectivity_check" | "device_code_init" | "token_poll" | "device_approval";
  targetHost: string;
  clientBrowser: string;
  errorName: string;
  errorMessage: string;
  actionableMessage: string;
  statusClass?:
    | "ok"
    | "dns_or_offline"
    | "tls_error"
    | "timeout"
    | "preflight failed"
    | "no response"
    | "blocked"
    | "invalid_response"
    | "http_4xx"
    | "http_5xx";
  httpStatus?: number | null;
}

export class AuthConnectivityError extends Error {
  public diagnostics: AuthDiagnostics;

  constructor(diagnostics: AuthDiagnostics) {
    super(diagnostics.actionableMessage);
    this.name = "AuthConnectivityError";
    this.diagnostics = diagnostics;
  }
}

/**
 * Tracks the last base URL that responded successfully to an API request.
 */
let lastSuccessfulApiBase: string | null = null;

/** A serverless cold start plus database connect takes seconds; 2s aborted real production sign-ins. */
const API_TIMEOUT_MS = 10_000;

export function getLastSuccessfulApiBase(): string | null {
  return lastSuccessfulApiBase;
}

export function setLastSuccessfulApiBase(base: string | null): void {
  lastSuccessfulApiBase = base;
}

/**
 * Connectivity & CORS preflight check to determine if the authentication endpoint is reachable.
 * Rejects HTML SPA fallback pages and validates CORS preflight to /api/auth/device/code.
 */
export async function checkAuthConnectivity(apiBase = getApiBaseUrl()): Promise<{
  ok: boolean;
  status?: number;
  statusClass?:
    | "ok"
    | "dns_or_offline"
    | "tls_error"
    | "timeout"
    | "preflight failed"
    | "no response"
    | "blocked"
    | "invalid_response"
    | "http_4xx"
    | "http_5xx";
  error?: string;
}> {
  try {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), API_TIMEOUT_MS) : null;

    let res: Response;
    try {
      res = await fetch(`${apiBase}/healthz`, {
        method: "GET",
        signal: controller?.signal,
      });
    } catch (healthErr: any) {
      if (timeoutId) clearTimeout(timeoutId);
      const isAbort = healthErr.name === "AbortError";
      const errMsg = healthErr.message || "";
      let statusClass: "timeout" | "dns_or_offline" | "tls_error" | "blocked" | "no response" = "blocked";

      if (isAbort) {
        statusClass = "timeout";
      } else if (
        /ENOTFOUND|EAI_AGAIN|offline/i.test(errMsg) ||
        (typeof window !== "undefined" && typeof navigator !== "undefined" && navigator.onLine === false)
      ) {
        statusClass = "dns_or_offline";
      } else if (/cert|ssl|tls|untrusted/i.test(errMsg)) {
        statusClass = "tls_error";
      } else {
        statusClass = "blocked";
      }

      return {
        ok: false,
        statusClass,
        error: isAbort
          ? "Server request timed out (no response)"
          : (healthErr.message || "Failed to reach health endpoint"),
      };
    }

    if (timeoutId) clearTimeout(timeoutId);

    // Reject HTML SPA fallbacks
    const contentType = res.headers.get("content-type") || "";
    if (contentType.includes("text/html")) {
      return {
        ok: false,
        status: res.status,
        statusClass: "invalid_response",
        error: `Server returned HTML instead of API JSON (SPA fallback detected at ${apiBase})`,
      };
    }

    if (!res.ok) {
      const statusClass = res.status >= 500 ? "http_5xx" : "http_4xx";
      return {
        ok: false,
        status: res.status,
        statusClass,
        error: `Server returned HTTP ${res.status}`,
      };
    }

    // Probe CORS preflight to /api/auth/device/code
    try {
      const optionsRes = await fetch(`${apiBase}/api/auth/device/code`, {
        method: "OPTIONS",
        headers: {
          "Access-Control-Request-Method": "POST",
          "Access-Control-Request-Headers": "Content-Type",
        },
      });
      if (!optionsRes.ok && optionsRes.status !== 204 && optionsRes.status !== 200) {
        return {
          ok: false,
          status: optionsRes.status,
          statusClass: "preflight failed",
          error: `CORS preflight failed with HTTP ${optionsRes.status}`,
        };
      }
    } catch (corsErr: any) {
      return {
        ok: false,
        statusClass: "preflight failed",
        error: corsErr.message || "CORS preflight blocked by browser",
      };
    }

    return { ok: true, status: res.status, statusClass: "ok" };
  } catch (err: any) {
    return { ok: false, statusClass: "no response", error: err.message || "Network unreachable" };
  }
}

export const AUTH_STORAGE_KEY = "kuracode.auth_session.v1";
export const PENDING_LOGIN_KEY = "kuracode.pending_login.v1";
export const SYNC_STATUS_KEY = "kuracode.sync_status.v1";

/**
 * Base64-URL encoding without padding.
 */
function base64UrlEncode(buffer: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < buffer.byteLength; i++) {
    binary += String.fromCharCode(buffer[i]);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/**
 * Generates PKCE code verifier and S256 code challenge.
 */
export async function generatePKCE(): Promise<PKCEChallenge> {
  const verifierBytes = new Uint8Array(32);
  const stateBytes = new Uint8Array(16);
  const nonceBytes = new Uint8Array(16);

  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(verifierBytes);
    crypto.getRandomValues(stateBytes);
    crypto.getRandomValues(nonceBytes);
  }

  const codeVerifier = base64UrlEncode(verifierBytes);
  const state = base64UrlEncode(stateBytes);
  const nonce = base64UrlEncode(nonceBytes);

  let codeChallenge = codeVerifier;
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const encoder = new TextEncoder();
    const data = encoder.encode(codeVerifier);
    const hash = await crypto.subtle.digest("SHA-256", data);
    codeChallenge = base64UrlEncode(new Uint8Array(hash));
  }

  return { codeVerifier, codeChallenge, state, nonce };
}

/**
 * Validates OAuth callback parameters against stored state.
 */
export function validateOAuthCallback(
  callbackUrl: string,
  expectedState: string
): { code?: string; error?: string } {
  try {
    const url = new URL(callbackUrl);
    const state = url.searchParams.get("state");
    const code = url.searchParams.get("code");
    const error = url.searchParams.get("error");

    if (error) {
      return { error: `OAuth provider error: ${error}` };
    }
    if (!state || state !== expectedState) {
      return { error: "OAuth state mismatch (potential CSRF / tampering)" };
    }
    if (!code) {
      return { error: "Missing authorization code" };
    }

    return { code };
  } catch (err: any) {
    return { error: `Malformed callback URL: ${err.message}` };
  }
}

/**
 * Detect current browser environment name.
 */
export function detectBrowserClientName(): string {
  if (typeof navigator === "undefined") return "KuraCode Extension";
  const ua = navigator.userAgent;
  if (ua.includes("Edg/")) return "Microsoft Edge";
  if (ua.includes("Firefox/")) return "Mozilla Firefox";
  if (ua.includes("Chrome/")) return "Google Chrome";
  return "KuraCode Extension";
}

/**
 * Resolve API base URL.
 */
export function getApiBaseUrl(): string {
  const globalAny = typeof globalThis !== "undefined" ? (globalThis as any) : {};
  if (globalAny.process?.env?.PUBLIC_API_URL) {
    return globalAny.process.env.PUBLIC_API_URL;
  }
  return getAppUrls().apiBaseUrl;
}

/**
 * Retrieves pending device login in progress.
 */
export async function getPendingLogin(): Promise<DeviceLoginInit | null> {
  try {
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      const data = (await chrome.storage.local.get(PENDING_LOGIN_KEY)) as Record<string, unknown>;
      const raw = data[PENDING_LOGIN_KEY] as DeviceLoginInit | undefined;
      return raw || null;
    } else if (typeof localStorage !== "undefined") {
      const raw = localStorage.getItem(PENDING_LOGIN_KEY);
      return raw ? JSON.parse(raw) : null;
    }
  } catch {
    // ignore
  }
  return null;
}

/**
 * Persists pending device login in progress.
 */
export async function savePendingLogin(login: DeviceLoginInit | null): Promise<void> {
  if (!login) {
    await clearPendingLogin();
    return;
  }
  if (typeof chrome !== "undefined" && chrome.storage?.local) {
    await chrome.storage.local.set({ [PENDING_LOGIN_KEY]: login });
  } else if (typeof localStorage !== "undefined") {
    localStorage.setItem(PENDING_LOGIN_KEY, JSON.stringify(login));
  }
}

/**
 * Clears pending device login.
 */
export async function clearPendingLogin(): Promise<void> {
  if (typeof chrome !== "undefined" && chrome.storage?.local) {
    await chrome.storage.local.remove(PENDING_LOGIN_KEY);
  } else if (typeof localStorage !== "undefined") {
    localStorage.removeItem(PENDING_LOGIN_KEY);
  }
}

/**
 * Retrieves the stored user auth session from chrome.storage.local or localStorage.
 * Fail-closed: returns null if not signed in or session is invalid.
 */
export async function getAuthSession(): Promise<AuthSession | null> {
  try {
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      const data = (await chrome.storage.local.get(AUTH_STORAGE_KEY)) as Record<string, unknown>;
      const raw = data[AUTH_STORAGE_KEY] as AuthSession | undefined;
      if (raw && raw.user && raw.user.email) {
        if (raw.user.email.includes("dev@kuracode") || raw.user.email.includes("developer@kuracode")) {
          await clearAuthSession();
          return null;
        }
        return raw;
      }
    } else if (typeof localStorage !== "undefined") {
      const raw = localStorage.getItem(AUTH_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AuthSession;
        if (parsed?.user?.email) {
          if (parsed.user.email.includes("dev@kuracode") || parsed.user.email.includes("developer@kuracode")) {
            await clearAuthSession();
            return null;
          }
          return parsed;
        }
      }
    }
  } catch {
    // Fail-closed
  }
  return null;
}

/**
 * Persists user session to storage.
 */
export async function saveAuthSession(session: AuthSession | null): Promise<void> {
  if (!session) {
    await clearAuthSession();
    return;
  }
  if (typeof chrome !== "undefined" && chrome.storage?.local) {
    await chrome.storage.local.set({ [AUTH_STORAGE_KEY]: session });
  } else if (typeof localStorage !== "undefined") {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
  }
}

/**
 * Clears user session (Sign out / Local-only).
 */
export async function clearAuthSession(): Promise<void> {
  if (typeof chrome !== "undefined" && chrome.storage?.local) {
    await chrome.storage.local.remove(AUTH_STORAGE_KEY);
  } else if (typeof localStorage !== "undefined") {
    localStorage.removeItem(AUTH_STORAGE_KEY);
  }
}

/**
 * Migration helper: purges any stale mock/seeded session data from previous development runs.
 */
export async function purgeStaleMockAuth(): Promise<boolean> {
  let purged = false;
  try {
    const session = await getAuthSession();
    if (session && session.user && (session.user.email.includes("dev@kuracode") || session.user.email.includes("test@"))) {
      await clearAuthSession();
      purged = true;
    }
  } catch {
    // ignore
  }
  return purged;
}

/**
 * Step 1: Initiates RFC 8628 Device Code authorization flow.
 * Resilient multi-host fallback: tries candidate hosts (apiBaseUrl, appBaseUrl) directly.
 * Does NOT block on a pre-flight connectivity check; diagnostics run only if all hosts fail.
 */
export async function startDeviceCodeFlow(clientName?: string): Promise<DeviceLoginInit> {
  const pkce = await generatePKCE();
  const browser = clientName || detectBrowserClientName();
  const urls = getAppUrls();

  const candidates: string[] = [];
  if (urls.apiBaseUrl) candidates.push(urls.apiBaseUrl.replace(/\/$/, ""));
  const fallbackHosts = ["https://kuracode-api.vercel.app"];
  for (const fallback of fallbackHosts) {
    if (!candidates.includes(fallback)) {
      candidates.push(fallback);
    }
  }
  if (urls.appBaseUrl && !candidates.includes(urls.appBaseUrl.replace(/\/$/, ""))) {
    candidates.push(urls.appBaseUrl.replace(/\/$/, ""));
  }
  if (candidates.length === 0) {
    candidates.push(urls.apiBaseUrl, urls.appBaseUrl);
  }

  let lastError: any = null;
  let lastHttpStatus: number | null = null;

  for (const candidate of candidates) {
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), API_TIMEOUT_MS) : null;
    try {
      const res = await fetch(`${candidate}/api/auth/device/code`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-KuraCode-Version": EXTENSION_VERSION,
        },
        body: JSON.stringify({
          codeChallenge: pkce.codeChallenge,
          clientName: browser,
        }),
        signal: ctrl?.signal,
      });
      if (timer) clearTimeout(timer);

      if (!res.ok) {
        lastError = new Error(`Server returned HTTP ${res.status}`);
        lastHttpStatus = res.status;
        continue;
      }

      const contentType = res.headers.get("content-type") || "";
      if (contentType.includes("text/html")) {
        lastError = new Error("Received HTML instead of JSON from API endpoint");
        lastHttpStatus = res.status;
        continue;
      }

      const data = await res.json();
      if (!data || !data.deviceSessionId || !data.userCode) {
        lastError = new Error("Invalid response format from device authorization endpoint");
        continue;
      }

      // Success! Remember working base host for subsequent polling
      lastSuccessfulApiBase = candidate;

      return {
        deviceSessionId: data.deviceSessionId,
        userCode: data.userCode,
        verificationUrl: data.verificationUrl || urls.deviceApproveUrl(data.userCode),
        codeVerifier: pkce.codeVerifier,
        expiresIn: data.expiresIn || 600,
        interval: data.interval || 3,
      };
    } catch (err: any) {
      if (timer) clearTimeout(timer);
      lastError = err;
      continue;
    }
  }

  // All candidate hosts failed: run diagnostics for precise error reporting
  const primaryHost = (() => {
    try {
      return new URL(candidates[0]).host;
    } catch {
      return candidates[0];
    }
  })();

  const connectivity = await checkAuthConnectivity(candidates[0]);

  throw new AuthConnectivityError({
    timestamp: new Date().toISOString(),
    step: "connectivity_check",
    targetHost: primaryHost,
    clientBrowser: browser,
    errorName:
      connectivity.statusClass === "preflight failed"
        ? "CorsPreflightFailed"
        : lastError?.name || "ConnectivityPreflightFailed",
    errorMessage: connectivity.error || lastError?.message || "Failed to reach KuraCode server",
    statusClass: connectivity.statusClass === "ok" ? "blocked" : connectivity.statusClass,
    httpStatus: connectivity.status ?? lastHttpStatus,
    actionableMessage: "Can't reach KuraCode servers. Check your connection, a blocker, or try again.",
  });
}

/**
 * Step 2: Polls the device authorization endpoint for completion.
 * Resilient multi-host fallback using last successful host, apiBaseUrl, or appBaseUrl.
 */
export async function pollDeviceCodeStatus(
  deviceSessionId: string,
  codeVerifier: string,
  preferredBase?: string,
  isRetry = false
): Promise<{
  status: "success" | "pending" | "denied" | "expired" | "error";
  session?: AuthSession;
  error?: string;
  diagnostics?: AuthDiagnostics;
}> {
  const urls = getAppUrls();
  const candidates: string[] = [];
  if (preferredBase) candidates.push(preferredBase.replace(/\/$/, ""));
  if (lastSuccessfulApiBase && !candidates.includes(lastSuccessfulApiBase)) {
    candidates.push(lastSuccessfulApiBase);
  }
  if (urls.apiBaseUrl && !candidates.includes(urls.apiBaseUrl.replace(/\/$/, ""))) {
    candidates.push(urls.apiBaseUrl.replace(/\/$/, ""));
  }
  const fallbackHosts = ["https://kuracode-api.vercel.app"];
  for (const fallback of fallbackHosts) {
    if (!candidates.includes(fallback)) {
      candidates.push(fallback);
    }
  }
  if (urls.appBaseUrl && !candidates.includes(urls.appBaseUrl.replace(/\/$/, ""))) {
    candidates.push(urls.appBaseUrl.replace(/\/$/, ""));
  }

  let lastErr: any = null;
  const primaryHost = (() => {
    try {
      return new URL(candidates[0] || urls.apiBaseUrl).host;
    } catch {
      return urls.apiBaseUrl;
    }
  })();

  for (const candidate of candidates) {
    try {
      const res = await fetch(`${candidate}/api/auth/device/token`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-KuraCode-Version": EXTENSION_VERSION,
          ...(isRetry ? { "X-KuraCode-Retry": "true" } : {}),
        },
        body: JSON.stringify({
          deviceSessionId,
          codeVerifier,
          isRetry,
        }),
      });

      if (res.status === 202) {
        return { status: "pending" };
      }

      const data = await res.json();
      if (res.status === 200 && data.status === "success" && data.session) {
        lastSuccessfulApiBase = candidate;
        return {
          status: "success",
          session: data.session,
        };
      }

      if (data.status === "denied" || data.error === "access_denied") {
        return { status: "denied", error: "Access was denied by the user." };
      }

      if (data.status === "expired") {
        return { status: "expired", error: "Authorization code has expired." };
      }

      return { status: "error", error: data.error || "Authorization error." };
    } catch (err: any) {
      lastErr = err;
      continue;
    }
  }

  return {
    status: "error",
    error: lastErr?.message || "Network polling error",
    diagnostics: {
      timestamp: new Date().toISOString(),
      step: "token_poll",
      targetHost: primaryHost,
      clientBrowser: detectBrowserClientName(),
      errorName: lastErr?.name || "NetworkError",
      errorMessage: lastErr?.message || "Network polling error",
      statusClass: "no response",
      httpStatus: null,
      actionableMessage: "Can't reach KuraCode servers during authentication poll.",
    },
  };
}

/**
 * Validates session and fetches current user profile from /api/auth/me.
 */
export async function fetchUserProfile(accessToken: string): Promise<{
  ok: boolean;
  user?: UserProfile;
  entitlements?: UserEntitlements;
  error?: string;
}> {
  const urls = getAppUrls();
  const host = lastSuccessfulApiBase || urls.apiBaseUrl;
  try {
    const res = await fetch(`${host}/api/auth/me`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "X-KuraCode-Version": EXTENSION_VERSION,
      },
    });
    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status}` };
    }
    const data = await res.json();
    return {
      ok: true,
      user: data.user,
      entitlements: data.entitlements,
    };
  } catch (err: any) {
    return { ok: false, error: err.message };
  }
}

/**
 * Refreshes an access token using the refresh token.
 */
export async function refreshAuthSession(oldRefreshToken: string): Promise<{
  ok: boolean;
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: number;
  error?: string;
}> {
  const urls = getAppUrls();
  const host = lastSuccessfulApiBase || urls.apiBaseUrl;
  try {
    const res = await fetch(`${host}/api/auth/refresh`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-KuraCode-Version": EXTENSION_VERSION,
      },
      body: JSON.stringify({ refreshToken: oldRefreshToken }),
    });
    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status}` };
    }
    const data = await res.json();
    return {
      ok: true,
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
      expiresAt: data.expiresAt,
    };
  } catch (err: any) {
    return { ok: false, error: err.message };
  }
}

/**
 * Signs this device out on the server so its refresh token stops working.
 * Best effort: local sign-out proceeds even if the network call fails.
 */
export async function revokeAuthSession(accessToken: string): Promise<void> {
  const host = lastSuccessfulApiBase || getAppUrls().apiBaseUrl;
  try {
    await fetch(`${host}/api/auth/revoke`, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "X-KuraCode-Version": EXTENSION_VERSION },
    });
  } catch {
    // offline: the access token still expires within the hour
  }
}
