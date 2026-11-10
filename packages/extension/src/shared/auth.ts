/**
 * Authentication & Identity Module (AUTH-1..AUTH-7, DEV-1..DEV-2)
 * Browser-independent RFC 8628 Device-Code Flow, PKCE S256,
 * fail-closed storage, and stale session migrations.
 */
import { getAppUrls } from "@kuracode/config/urls";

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
  statusClass?: "preflight failed" | "no response" | "blocked" | "invalid_response" | "http_4xx" | "http_5xx";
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
 * Connectivity & CORS preflight check to determine if the authentication endpoint is reachable.
 * Rejects HTML SPA fallback pages and validates CORS preflight to /api/auth/device/code.
 */
export async function checkAuthConnectivity(apiBase = getApiBaseUrl()): Promise<{
  ok: boolean;
  status?: number;
  statusClass?: "ok" | "preflight failed" | "no response" | "blocked" | "invalid_response" | "http_4xx" | "http_5xx";
  error?: string;
}> {
  try {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 3500) : null;

    let res: Response;
    try {
      res = await fetch(`${apiBase}/healthz`, {
        method: "GET",
        signal: controller?.signal,
      });
    } catch (healthErr: any) {
      if (timeoutId) clearTimeout(timeoutId);
      const isAbort = healthErr.name === "AbortError";
      return {
        ok: false,
        statusClass: isAbort ? "no response" : "blocked",
        error: isAbort ? "Server request timed out (no response)" : (healthErr.message || "Failed to reach health endpoint"),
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
 */
export async function startDeviceCodeFlow(clientName?: string): Promise<DeviceLoginInit> {
  const pkce = await generatePKCE();
  const browser = clientName || detectBrowserClientName();
  const urls = getAppUrls();
  const apiBase = urls.apiBaseUrl;
  let targetHost: string;
  try {
    targetHost = new URL(apiBase).host;
  } catch {
    targetHost = apiBase;
  }

  // Pre-flight connectivity & CORS check for precise error identification
  const connectivity = await checkAuthConnectivity(apiBase);
  if (!connectivity.ok && connectivity.error) {
    throw new AuthConnectivityError({
      timestamp: new Date().toISOString(),
      step: "connectivity_check",
      targetHost,
      clientBrowser: browser,
      errorName: connectivity.statusClass === "preflight failed" ? "CorsPreflightFailed" : "ConnectivityPreflightFailed",
      errorMessage: connectivity.error,
      statusClass: connectivity.statusClass === "ok" ? "no response" : connectivity.statusClass,
      httpStatus: connectivity.status || null,
      actionableMessage: "Can't reach KuraCode servers. Check your connection, a blocker, or try again.",
    });
  }

  let res: Response;
  try {
    res = await fetch(urls.deviceCodeUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-KuraCode-Version": "0.3.1",
      },
      body: JSON.stringify({
        codeChallenge: pkce.codeChallenge,
        clientName: browser,
      }),
    });
  } catch (err: any) {
    const isNetworkError = err.name === "TypeError" || (err.message && /NetworkError|fetch/i.test(err.message));
    throw new AuthConnectivityError({
      timestamp: new Date().toISOString(),
      step: "device_code_init",
      targetHost,
      clientBrowser: browser,
      errorName: err.name || "NetworkError",
      errorMessage: err.message || "Failed to fetch device code",
      statusClass: isNetworkError ? "preflight failed" : "no response",
      httpStatus: null,
      actionableMessage: "Can't reach KuraCode servers. Check your connection, a blocker, or try again.",
    });
  }

  if (!res.ok) {
    const statusClass = res.status >= 500 ? "http_5xx" : "http_4xx";
    throw new AuthConnectivityError({
      timestamp: new Date().toISOString(),
      step: "device_code_init",
      targetHost,
      clientBrowser: browser,
      errorName: `HTTP_${res.status}`,
      errorMessage: `Server returned HTTP ${res.status}`,
      statusClass,
      httpStatus: res.status,
      actionableMessage: "Can't reach KuraCode servers. Check your connection, a blocker, or try again.",
    });
  }

  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("text/html")) {
    throw new AuthConnectivityError({
      timestamp: new Date().toISOString(),
      step: "device_code_init",
      targetHost,
      clientBrowser: browser,
      errorName: "InvalidContentType",
      errorMessage: "Received HTML instead of JSON from API endpoint",
      statusClass: "invalid_response",
      httpStatus: res.status,
      actionableMessage: "Can't reach KuraCode servers. Check your connection, a blocker, or try again.",
    });
  }

  const data = await res.json();
  return {
    deviceSessionId: data.deviceSessionId,
    userCode: data.userCode,
    verificationUrl: data.verificationUrl || urls.deviceApproveUrl(data.userCode),
    codeVerifier: pkce.codeVerifier,
    expiresIn: data.expiresIn || 600,
    interval: data.interval || 3,
  };
}

/**
 * Step 2: Polls the device authorization endpoint for completion.
 */
export async function pollDeviceCodeStatus(
  deviceSessionId: string,
  codeVerifier: string
): Promise<{
  status: "success" | "pending" | "denied" | "expired" | "error";
  session?: AuthSession;
  error?: string;
  diagnostics?: AuthDiagnostics;
}> {
  const urls = getAppUrls();
  const apiBase = urls.apiBaseUrl;
  let targetHost: string;
  try {
    targetHost = new URL(apiBase).host;
  } catch {
    targetHost = apiBase;
  }

  try {
    const res = await fetch(urls.deviceTokenUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-KuraCode-Version": "0.3.1",
      },
      body: JSON.stringify({
        deviceSessionId,
        codeVerifier,
      }),
    });

    if (res.status === 202) {
      return { status: "pending" };
    }

    const data = await res.json();
    if (res.status === 200 && data.status === "success" && data.session) {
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
    return {
      status: "error",
      error: err.message || "Network polling error",
      diagnostics: {
        timestamp: new Date().toISOString(),
        step: "token_poll",
        targetHost,
        clientBrowser: detectBrowserClientName(),
        errorName: err.name || "NetworkError",
        errorMessage: err.message || "Network polling error",
        statusClass: "no response",
        httpStatus: null,
        actionableMessage: "Can't reach KuraCode servers during authentication poll.",
      },
    };
  }
}
