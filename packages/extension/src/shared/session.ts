/**
 * Being signed in to the extension (RFC 8628 device flow): the extension shows a code, the person
 * approves it on the web app, and the background worker collects the session. The session is a
 * one-hour access token and a refresh token that changes on every use, so only one page at a time
 * may renew it.
 */
import { getAppUrls } from "@kuracode/config/urls";
import { ApiError, apiFetch } from "@kuracode/config/sync-protocol";
import { withLock, type Auth, type Person } from "@kuracode/ui/engine";

export const API_BASE = getAppUrls().apiBaseUrl;
const SESSION = "kuracode.auth_session.v1";
const PENDING = "kuracode.pending_login.v1";

interface Session { accessToken: string; refreshToken: string; expiresAt: number; renewedAt?: number; user: Person }
export interface PendingSignIn { deviceSessionId: string; userCode: string; verificationUrl: string; codeVerifier: string; expiresAt: number; interval: number }

const read = async <T>(key: string): Promise<T | null> => ((await chrome.storage.local.get(key))[key] as T | undefined) ?? null;
const readSession = async (): Promise<Session | null> => {
  const s = await read<Session>(SESSION);
  return s?.accessToken && s.user?.id ? s : null;
};

export const auth: Auth = {
  async user() {
    const s = await readSession();
    return s && { id: s.user.id, name: s.user.name ?? "", email: s.user.email ?? "" };
  },
  token: (refresh) =>
    withLock("kuracode.session", async () => {
      const s = await readSession();
      if (!s) throw new ApiError(401, "Your sign-in ended. Sign in again.", "session_invalid");
      const fresh = s.expiresAt - Date.now() > 60_000;
      // Another page may have renewed it while this one waited.
      if (fresh && (!refresh || Date.now() - (s.renewedAt ?? 0) < 10_000)) return s.accessToken;
      // While the answer is on its way, this person may sign out and somebody else in. Then it changes nothing here.
      const still = async () => (await readSession())?.refreshToken === s.refreshToken;
      try {
        const next = await apiFetch(API_BASE, "/api/auth/refresh", null, { method: "POST", body: { refreshToken: s.refreshToken } });
        if (await still()) await chrome.storage.local.set({ [SESSION]: { ...s, accessToken: next.accessToken, refreshToken: next.refreshToken, expiresAt: next.expiresAt, renewedAt: Date.now() } });
        return next.accessToken as string;
      } catch (err) {
        if (err instanceof ApiError && err.status === 401 && (await still())) await chrome.storage.local.remove(SESSION);
        throw err;
      }
    }),
  onChange(listener) {
    chrome.storage.onChanged.addListener((changes, area) => {
      const change = area === "local" ? changes[SESSION] : undefined;
      const id = (v: unknown) => (v as Session | undefined)?.user?.id;
      if (change && id(change.oldValue) !== id(change.newValue)) listener();
    });
  },
  async signOut() {
    const s = await readSession();
    await chrome.storage.local.remove([SESSION, PENDING]);
    // Best effort: offline, the token still runs out within the hour.
    if (s) await apiFetch(API_BASE, "/api/auth/revoke", s.accessToken, { method: "POST" }, 5_000).catch(() => {});
  },
};

// ---- Signing in -----------------------------------------------------------------------------------

const base64url = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

const BROWSERS = [["Edg/", "Microsoft Edge"], ["OPR/", "Opera"], ["Firefox/", "Mozilla Firefox"], ["Chrome/", "Google Chrome"]] as const;
/** What the list of signed-in browsers calls this one. */
export const browserName = (): string => BROWSERS.find(([mark]) => navigator.userAgent.includes(mark))?.[1] ?? "KuraCode extension";

export async function pendingSignIn(): Promise<PendingSignIn | null> {
  const p = await read<PendingSignIn>(PENDING);
  return p && p.expiresAt > Date.now() ? p : null;
}
export const cancelSignIn = () => chrome.storage.local.remove(PENDING);

/** Firefox asks people itself before an extension uploads anything about them. Other browsers, and Firefox before 140, don't. */
const uploads = (): chrome.permissions.Permissions | null => {
  const { browser_specific_settings: own } = chrome.runtime.getManifest() as { browser_specific_settings?: { gecko?: { data_collection_permissions?: { optional?: string[] } } } };
  const types = own?.gecko?.data_collection_permissions?.optional;
  return types ? ({ data_collection: types } as chrome.permissions.Permissions) : null;
};
export async function needsConsent(): Promise<boolean> {
  const wanted = uploads();
  return wanted !== null && !(await Promise.resolve(wanted).then((p) => chrome.permissions.contains(p)).catch(() => true));
}
/** Has to be called straight from a click. */
export const askConsent = (): Promise<boolean> => chrome.permissions.request(uploads()!);

export async function beginSignIn(): Promise<PendingSignIn> {
  const codeVerifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const codeChallenge = base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(codeVerifier))));
  const d = await apiFetch(API_BASE, "/api/auth/device/code", null, { method: "POST", body: { codeChallenge, clientName: browserName() } });
  const pending: PendingSignIn = {
    deviceSessionId: d.deviceSessionId, userCode: d.userCode, codeVerifier, expiresAt: Date.now() + d.expiresIn * 1000, interval: Math.max(2, d.interval ?? 3),
    verificationUrl: getAppUrls().deviceApproveUrl(d.userCode),
  };
  await chrome.storage.local.set({ [PENDING]: pending });
  return pending;
}

/** Asks once whether it was approved. "waiting" means ask again later. */
export async function collectSignIn(): Promise<"waiting" | "done" | "over"> {
  const p = await pendingSignIn();
  if (!p) {
    await cancelSignIn();
    return "over";
  }
  try {
    const d = await apiFetch(API_BASE, "/api/auth/device/token", null, { method: "POST", body: { deviceSessionId: p.deviceSessionId, codeVerifier: p.codeVerifier } });
    if (d.status !== "success") return "waiting";
    await chrome.storage.local.set({ [SESSION]: { ...d.session, renewedAt: Date.now() } });
    await cancelSignIn();
    return "done";
  } catch (err) {
    // Denied, expired or used: the code is worthless now. Anything else may just be the network.
    if (err instanceof ApiError && err.status >= 400 && err.status < 500 && err.status !== 429) {
      await cancelSignIn();
      return "over";
    }
    return "waiting";
  }
}

/** Someone may be looking at the sign-in dialog: tells it when the code or the session changes. */
export function watchSignIn(listener: () => void): () => void {
  const onChanged = (changes: Record<string, unknown>, area: string) => area === "local" && (PENDING in changes || SESSION in changes) && listener();
  chrome.storage.onChanged.addListener(onChanged);
  return () => chrome.storage.onChanged.removeListener(onChanged);
}
