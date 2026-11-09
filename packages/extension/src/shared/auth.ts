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
 * Lightweight connectivity check to determine if the authentication endpoint is reachable.
 */
export async function checkAuthConnectivity(apiBase = getApiBaseUrl()): Promise<{ ok: boolean; status?: number; error?: string }> {
  try {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 3500) : null;

    const res = await fetch(`${apiBase}/healthz`, {
      method: "GET",
      signal: controller?.signal,
    }).catch(() => {
      // Fallback path if hosted under /api
      return fetch(`${apiBase}/api/healthz`, {
        method: "GET",
        signal: controller?.signal,
      });
    });

    if (timeoutId) clearTimeout(timeoutId);
    return { ok: res.ok, status: res.status };
  } catch (err: any) {
    return { ok: false, error: err.message || "Network unreachable" };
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
  const apiBase = getApiBaseUrl();
  let targetHost: string;
  try {
    targetHost = new URL(apiBase).host;
  } catch {
    targetHost = apiBase;
  }

  // Pre-flight connectivity check for precise error identification
  const connectivity = await checkAuthConnectivity(apiBase);
  if (!connectivity.ok && connectivity.error) {
    throw new AuthConnectivityError({
      timestamp: new Date().toISOString(),
      step: "connectivity_check",
      targetHost,
      clientBrowser: browser,
      errorName: "ConnectivityPreflightFailed",
      errorMessage: connectivity.error,
      actionableMessage: "Can't reach KuraCode servers. Check your connection, a blocker, or try again.",
    });
  }

  let res: Response;
  try {
    res = await fetch(`${apiBase}/api/auth/device/code`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        codeChallenge: pkce.codeChallenge,
        clientName: browser,
      }),
    });
  } catch (err: any) {
    throw new AuthConnectivityError({
      timestamp: new Date().toISOString(),
      step: "device_code_init",
      targetHost,
      clientBrowser: browser,
      errorName: err.name || "NetworkError",
      errorMessage: err.message || "Failed to fetch device code",
      actionableMessage: "Can't reach KuraCode servers. Check your connection, a blocker, or try again.",
    });
  }

  if (!res.ok) {
    throw new AuthConnectivityError({
      timestamp: new Date().toISOString(),
      step: "device_code_init",
      targetHost,
      clientBrowser: browser,
      errorName: `HTTP_${res.status}`,
      errorMessage: `Server returned HTTP ${res.status}`,
      actionableMessage: "Can't reach KuraCode servers. Check your connection, a blocker, or try again.",
    });
  }

  const data = await res.json();
  return {
    deviceSessionId: data.deviceSessionId,
    userCode: data.userCode,
    verificationUrl: data.verificationUrl,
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
}> {
  try {
    const apiBase = getApiBaseUrl();
    const res = await fetch(`${apiBase}/api/auth/device/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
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
    return { status: "error", error: err.message || "Network polling error" };
  }
}
