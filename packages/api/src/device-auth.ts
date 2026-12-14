/**
 * Authentication for the KuraCode API.
 *
 * Two kinds of bearer token are accepted, and both are VERIFIED:
 *  - `kura_at_<jwt>`: HS256 tokens this server mints for extensions/desktop after
 *    the RFC 8628 device-code flow. Signed with JWT_SECRET (required in production).
 *  - Supabase access tokens from the web app: verified by asking Supabase Auth
 *    (`GET /auth/v1/user`), which works for both legacy HS256 and asymmetric keys.
 *
 * Refresh tokens (`kura_rt_<jwt>`) are stateless too; revocation is checked at
 * refresh time against `public.devices.revoked`, so a revoked device keeps its
 * current access token for at most ACCESS_TTL.
 */
import { randomBytes, createHash, createHmac, timingSafeEqual } from "node:crypto";
import { PLAN_LIMITS } from "@kuracode/config/plans";
import { hasDb, query } from "./db.ts";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  provider: string;
}

export type AuthResult =
  | { valid: true; user: AuthUser; deviceId: string }
  | { valid: false; error: string };

interface DeviceSession {
  id: string;
  userCode: string;
  codeChallenge: string;
  clientName: string;
  status: "pending" | "approved" | "denied" | "consumed";
  expiresAt: number;
  failedAttempts: number;
  redeemedAt?: number;
  deviceId: string;
  user?: AuthUser;
}

export class AuthConfigError extends Error {}
/** Bad client input (maps to HTTP 400). */
export class InvalidRequestError extends Error {}

const ACCESS_TTL_MS = 60 * 60 * 1000;
const REFRESH_TTL_MS = 30 * 86_400 * 1000;
const DEVICE_CODE_TTL_MS = 10 * 60 * 1000;
const RETRY_WINDOW_MS = 30_000;
const MAX_VERIFIER_FAILURES = 5;
// Unambiguous alphabet: no 0/O, 1/I/L, U, vowels (avoids accidental words).
const CODE_ALPHABET = "BCDFGHJKMNPQRSTVWXYZ23456789";

export const FREE_ENTITLEMENTS = {
  plan: "free" as const,
  maxSyncedSnippets: PLAN_LIMITS.free.maxSyncedSnippets,
  cloudSync: true,
};

export function isProduction(): boolean {
  return process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production";
}

function jwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (secret && secret.length >= 32) return secret;
  if (isProduction()) {
    // Fail closed: never sign or accept tokens with a key that lives in the public repo.
    throw new AuthConfigError("JWT_SECRET (min 32 chars) is not configured");
  }
  return "kuracode-local-development-only-jwt-secret";
}

const b64url = (buf: Buffer) => buf.toString("base64url");
const sha256 = (s: string) => createHash("sha256").update(s).digest();

function signJwt(claims: Record<string, unknown>): string {
  const header = b64url(Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const payload = b64url(Buffer.from(JSON.stringify(claims)));
  const sig = b64url(createHmac("sha256", jwtSecret()).update(`${header}.${payload}`).digest());
  return `${header}.${payload}.${sig}`;
}

function verifyJwt(token: string): Record<string, any> | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [header, payload, sig] = parts;
  const expected = createHmac("sha256", jwtSecret()).update(`${header}.${payload}`).digest();
  const given = Buffer.from(sig, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof claims.exp !== "number" || claims.exp * 1000 <= Date.now()) return null;
    if (typeof claims.sub !== "string" || !claims.sub) return null;
    return claims;
  } catch {
    return null;
  }
}

function mintTokens(user: AuthUser, deviceId: string) {
  const now = Date.now();
  const base = { sub: user.id, email: user.email, name: user.name, provider: user.provider, did: deviceId };
  const expiresAt = now + ACCESS_TTL_MS;
  return {
    accessToken: `kura_at_${signJwt({ ...base, typ: "access", iat: Math.floor(now / 1000), exp: Math.floor(expiresAt / 1000) })}`,
    refreshToken: `kura_rt_${signJwt({ ...base, typ: "refresh", jti: b64url(randomBytes(12)), iat: Math.floor(now / 1000), exp: Math.floor((now + REFRESH_TTL_MS) / 1000) })}`,
    expiresAt,
  };
}

function userFromClaims(c: Record<string, any>): AuthUser {
  const email = typeof c.email === "string" ? c.email : "";
  return { id: c.sub, email, name: c.name || email.split("@")[0] || "User", provider: c.provider || "oauth" };
}

// ---------------------------------------------------------------------------
// Supabase (web app) tokens
// ---------------------------------------------------------------------------

const supabaseCache = new Map<string, { user: AuthUser; until: number }>();

async function verifySupabaseToken(token: string): Promise<AuthUser | null> {
  const url = (process.env.SUPABASE_URL || process.env.PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
  const apiKey =
    process.env.SUPABASE_ANON_KEY || process.env.PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !apiKey) return null;

  const key = sha256(token).toString("hex");
  const hit = supabaseCache.get(key);
  if (hit && hit.until > Date.now()) return hit.user;

  const res = await fetch(`${url}/auth/v1/user`, {
    headers: { apikey: apiKey, Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(4000),
  }).catch(() => null);
  if (!res?.ok) return null;
  const u = (await res.json().catch(() => null)) as any;
  if (!u?.id) return null;

  const email: string = u.email || "";
  const user: AuthUser = {
    id: String(u.id),
    email,
    name: u.user_metadata?.full_name || u.user_metadata?.name || email.split("@")[0] || "User",
    provider: u.app_metadata?.provider || "oauth",
  };

  // Cache until the token's own expiry (read only after Supabase vouched for it), max 5 min.
  let exp = Date.now() + 5 * 60_000;
  try {
    const claims = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8"));
    if (typeof claims.exp === "number") exp = Math.min(exp, claims.exp * 1000);
  } catch {
    /* opaque token: keep the 5 min bound */
  }
  if (supabaseCache.size > 1000) supabaseCache.clear(); // ponytail: crude bound, LRU if it ever matters
  supabaseCache.set(key, { user, until: exp });
  return user;
}

/** Verifies any bearer token the API accepts. */
export async function authenticate(token: string): Promise<AuthResult> {
  if (!token) return { valid: false, error: "Missing bearer token" };
  if (token.startsWith("kura_rt_")) return { valid: false, error: "Refresh token used as access token" };
  if (token.startsWith("kura_at_")) {
    const claims = verifyJwt(token.slice(8));
    if (!claims || (claims.typ && claims.typ !== "access")) return { valid: false, error: "Invalid or expired token" };
    return { valid: true, user: userFromClaims(claims), deviceId: claims.did || claims.deviceId || "extension" };
  }
  const user = await verifySupabaseToken(token);
  return user ? { valid: true, user, deviceId: "web" } : { valid: false, error: "Invalid or expired token" };
}

// ---------------------------------------------------------------------------
// Device-code sessions: Postgres when configured (shared across serverless
// instances), in-memory for local dev and tests.
// ---------------------------------------------------------------------------

const memSessions = new Map<string, DeviceSession>();

async function saveSession(s: DeviceSession): Promise<void> {
  if (!hasDb()) {
    memSessions.set(s.id, s);
    return;
  }
  await query(
    `INSERT INTO public.device_auth_sessions (id, user_code, data, expires_at)
     VALUES ($1, $2, $3, to_timestamp($4 / 1000.0))
     ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data`,
    [s.id, s.userCode, JSON.stringify(s), s.expiresAt]
  );
}

async function loadSession(by: "id" | "user_code", value: string): Promise<DeviceSession | null> {
  if (!hasDb()) {
    for (const s of memSessions.values()) {
      if ((by === "id" ? s.id : s.userCode) === value) return s;
    }
    return null;
  }
  const rows = await query<{ data: DeviceSession }>(
    `SELECT data FROM public.device_auth_sessions WHERE ${by === "id" ? "id" : "user_code"} = $1`,
    [value]
  );
  return rows[0]?.data ?? null;
}

async function purgeExpiredSessions(): Promise<void> {
  const cutoff = Date.now() - RETRY_WINDOW_MS;
  if (!hasDb()) {
    for (const [id, s] of memSessions) if (s.expiresAt < cutoff) memSessions.delete(id);
    return;
  }
  await query(`DELETE FROM public.device_auth_sessions WHERE expires_at < to_timestamp($1 / 1000.0)`, [cutoff]);
}

function generateUserCode(): string {
  const bytes = randomBytes(8);
  let code = "";
  for (const b of bytes) code += CODE_ALPHABET[b % CODE_ALPHABET.length];
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

const normalizeCode = (c: unknown) => (typeof c === "string" ? c.trim().toUpperCase() : "");

/** Step 1 (extension): start a device-code login bound to a PKCE challenge. */
export async function createDeviceSession(codeChallenge: unknown, clientName: unknown) {
  if (typeof codeChallenge !== "string" || !/^[A-Za-z0-9_-]{43,128}$/.test(codeChallenge)) {
    throw new InvalidRequestError("Invalid PKCE code_challenge (expected S256 base64url)");
  }
  await purgeExpiredSessions();
  const id = randomBytes(24).toString("hex");
  const session: DeviceSession = {
    id,
    userCode: generateUserCode(),
    codeChallenge,
    clientName: typeof clientName === "string" && clientName.trim() ? clientName.trim().slice(0, 80) : "KuraCode Extension",
    status: "pending",
    expiresAt: Date.now() + DEVICE_CODE_TTL_MS,
    failedAttempts: 0,
    deviceId: `dev_${randomBytes(8).toString("hex")}`,
  };
  await saveSession(session);
  return { deviceSessionId: id, userCode: session.userCode, expiresIn: DEVICE_CODE_TTL_MS / 1000, interval: 3 };
}

/** Step 2 (web): show what is asking for access. */
export async function inspectDeviceSession(userCode: unknown) {
  const code = normalizeCode(userCode);
  const s = code ? await loadSession("user_code", code) : null;
  if (!s) return { valid: false, userCode: code, expired: false, status: "not_found" };
  const expired = s.expiresAt <= Date.now();
  return {
    valid: !expired && s.status === "pending",
    userCode: code,
    clientName: s.clientName,
    expired,
    status: expired ? "expired" : s.status,
  };
}

/** Step 3 (web): the signed-in user approves or denies. `user` comes from a verified token. */
export async function decideDeviceSession(userCode: unknown, approve: boolean, user: AuthUser) {
  const s = await loadSession("user_code", normalizeCode(userCode));
  if (!s) return { success: false, status: "not_found", error: "Code not found. Start sign-in again from the extension." };
  if (s.expiresAt <= Date.now()) return { success: false, status: "expired", error: "This code has expired." };
  if (s.status !== "pending") return { success: false, status: s.status, error: `This code was already ${s.status}.` };
  s.status = approve ? "approved" : "denied";
  if (approve) s.user = user;
  await saveSession(s);
  return { success: true, status: s.status };
}

/** Step 4 (extension): poll with the PKCE verifier; receives tokens once approved. */
export async function exchangeDeviceSession(deviceSessionId: unknown, codeVerifier: unknown, isRetry: boolean) {
  const s = typeof deviceSessionId === "string" ? await loadSession("id", deviceSessionId) : null;
  if (!s) return { status: "invalid_grant" as const, error: "Unknown device session" };
  if (s.failedAttempts >= MAX_VERIFIER_FAILURES) return { status: "rate_limited" as const, error: "Too many failed attempts" };

  const challenge = b64url(sha256(typeof codeVerifier === "string" ? codeVerifier : ""));
  const ok =
    challenge.length === s.codeChallenge.length && timingSafeEqual(Buffer.from(challenge), Buffer.from(s.codeChallenge));

  if (s.status === "consumed") {
    // Bounded idempotent retry for a response lost in transit (same verifier only).
    const inWindow = isRetry && s.redeemedAt && Date.now() - s.redeemedAt < RETRY_WINDOW_MS;
    if (!inWindow || !ok || !s.user) return { status: "invalid_grant" as const, error: "Code already redeemed" };
  } else {
    if (s.expiresAt <= Date.now()) return { status: "expired" as const, error: "Device code expired" };
    if (s.status === "pending") return { status: "pending" as const, error: "authorization_pending" };
    if (s.status === "denied") return { status: "denied" as const, error: "access_denied" };
    if (!ok || !s.user) {
      s.failedAttempts += 1;
      await saveSession(s);
      return { status: "invalid_grant" as const, error: "PKCE verification failed" };
    }
    s.status = "consumed";
    s.redeemedAt = Date.now();
    await saveSession(s);
    await registerDevice(s.deviceId, s.user.id, s.clientName);
  }

  return {
    status: "success" as const,
    session: { ...mintTokens(s.user!, s.deviceId), deviceId: s.deviceId, user: s.user!, entitlements: FREE_ENTITLEMENTS },
  };
}

// ---------------------------------------------------------------------------
// Devices: refresh + revocation
// ---------------------------------------------------------------------------

const memRevoked = new Set<string>();

async function registerDevice(deviceId: string, userId: string, clientName: string): Promise<void> {
  if (!hasDb()) return;
  await query(
    `INSERT INTO public.devices (id, user_id, device_name, platform, client_version)
     VALUES ($1, $2, $3, 'extension', 'unknown')
     ON CONFLICT (id) DO UPDATE SET last_seen_at = NOW()`,
    [deviceId, userId, clientName]
  );
}

async function isDeviceRevoked(deviceId: string, userId: string): Promise<boolean> {
  if (!hasDb()) return memRevoked.has(deviceId);
  const rows = await query<{ revoked: boolean }>(
    `SELECT revoked FROM public.devices WHERE id = $1 AND user_id = $2`,
    [deviceId, userId]
  );
  return rows[0]?.revoked === true;
}

export async function refreshSession(refreshToken: unknown) {
  if (typeof refreshToken !== "string" || !refreshToken.startsWith("kura_rt_")) {
    return { success: false as const, error: "Invalid refresh token" };
  }
  const claims = verifyJwt(refreshToken.slice(8));
  if (!claims || claims.typ !== "refresh" || !claims.did) return { success: false as const, error: "Invalid or expired refresh token" };
  if (await isDeviceRevoked(claims.did, claims.sub)) return { success: false as const, error: "Device was signed out" };
  return { success: true as const, ...mintTokens(userFromClaims(claims), claims.did) };
}

/** Signs out the caller's own device; later refreshes fail. */
export async function revokeDevice(deviceId: string, userId: string): Promise<void> {
  if (!hasDb()) {
    memRevoked.add(deviceId);
    return;
  }
  // Upsert: sessions minted before devices were registered have no row yet.
  await query(
    `INSERT INTO public.devices (id, user_id, device_name, platform, client_version, revoked)
     VALUES ($1, $2, 'unknown', 'extension', 'unknown', TRUE)
     ON CONFLICT (id) DO UPDATE SET revoked = TRUE WHERE public.devices.user_id = EXCLUDED.user_id`,
    [deviceId, userId]
  );
}

/** Test helper: mint a token pair without the device flow. */
export function mintTokensForTests(user: AuthUser, deviceId = "dev_test") {
  return mintTokens(user, deviceId);
}
