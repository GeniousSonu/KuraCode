/**
 * Authentication for the KuraCode API.
 *
 * Two kinds of bearer token are accepted, and both are VERIFIED:
 *  - `kura_at_<jwt>`: HS256 tokens this server mints for extensions/desktop after
 *    the RFC 8628 device-code flow. Signed with JWT_SECRET (required in production).
 *  - Supabase access tokens from the web app: verified by asking Supabase Auth
 *    (`GET /auth/v1/user`), which works for both legacy HS256 and asymmetric keys.
 *
 * Every request with a `kura_at_` token checks that its device hasn't been signed out.
 * Every request from the web app checks that the account wasn't deleted since that browser signed in.
 * Refresh tokens (`kura_rt_<jwt>`) rotate: using one retires it, and presenting a retired
 * one signs the device out, because it means the token was copied.
 */
import { randomBytes, createHash, createHmac, timingSafeEqual } from "node:crypto";
import { isProduction, query } from "./db.ts";
import { epochMs, num, randomCode } from "./http.ts";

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
/** How long the previous refresh token still works, for a response that got lost on the way. */
const ROTATION_GRACE_MS = 10 * 60_000;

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

/** Values only this server can derive (realtime topics). */
export const hmacHex = (value: string): string => createHmac("sha256", jwtSecret()).update(value).digest("hex");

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

const newJti = () => b64url(randomBytes(12));

function mintTokens(user: AuthUser, deviceId: string, jti = newJti()) {
  const now = Date.now();
  const base = { sub: user.id, email: user.email, name: user.name, provider: user.provider, did: deviceId };
  const expiresAt = now + ACCESS_TTL_MS;
  return {
    accessToken: `kura_at_${signJwt({ ...base, typ: "access", iat: Math.floor(now / 1000), exp: Math.floor(expiresAt / 1000) })}`,
    refreshToken: `kura_rt_${signJwt({ ...base, typ: "refresh", jti, iat: Math.floor(now / 1000), exp: Math.floor((now + REFRESH_TTL_MS) / 1000) })}`,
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

/** `since`: when this browser signed in, in seconds. Renewing the session doesn't change it. */
interface WebSession { user: AuthUser; since: number; until: number }
const supabaseCache = new Map<string, WebSession>();

async function verifySupabaseToken(token: string): Promise<WebSession | null> {
  const url = (process.env.SUPABASE_URL || process.env.PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
  const apiKey =
    process.env.SUPABASE_ANON_KEY || process.env.PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !apiKey) return null;

  const key = sha256(token).toString("hex");
  const hit = supabaseCache.get(key);
  if (hit && hit.until > Date.now()) return hit;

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

  // Read only after Supabase vouched for the token.
  let claims: { exp?: unknown; amr?: { timestamp?: unknown }[] } = {};
  try {
    claims = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8"));
  } catch {
    // an opaque token says nothing
  }
  const session: WebSession = {
    user,
    since: Number(claims.amr?.[0]?.timestamp) || Math.floor(Date.parse(u.last_sign_in_at) / 1000) || 0,
    until: Math.min(Date.now() + 5 * 60_000, typeof claims.exp === "number" ? claims.exp * 1000 : Infinity),
  };
  if (supabaseCache.size > 1000) supabaseCache.clear(); // ponytail: crude bound, LRU if it ever matters
  supabaseCache.set(key, session);
  return session;
}

/** The entry among an account's devices that says when it was deleted. */
const erasedMark = (userId: string): string => `erased:${userId}`;

/** Ends every sign-in from before now, in all browsers. Supabase may go on vouching for them, for a while or for good. */
export async function endAllSignIns(userId: string): Promise<void> {
  // An approved code that wasn't picked up yet would sign an extension in afterwards.
  await query("DELETE FROM public.device_auth_sessions WHERE data->'user'->>'id' = $1", [userId]);
  await query(
    `INSERT INTO public.devices (id, user_id, device_name, platform, client_version, revoked, rotated_at)
     VALUES ($1, $2, 'erased', 'web', 'unknown', TRUE, NOW())
     ON CONFLICT (id) DO UPDATE SET revoked = TRUE, rotated_at = NOW(), last_seen_at = NOW()`,
    [erasedMark(userId), userId]
  );
}

/** Verifies any bearer token the API accepts. */
export async function authenticate(token: string): Promise<AuthResult> {
  if (!token) return { valid: false, error: "Missing bearer token" };
  if (token.startsWith("kura_rt_")) return { valid: false, error: "Refresh token used as access token" };
  if (token.startsWith("kura_at_")) {
    const claims = verifyJwt(token.slice(8));
    if (!claims || (claims.typ && claims.typ !== "access")) return { valid: false, error: "Invalid or expired token" };
    const deviceId = claims.did || claims.deviceId || "extension";
    if ((await findDevice(deviceId, claims.sub))?.revoked) return { valid: false, error: "This device was signed out" };
    return { valid: true, user: userFromClaims(claims), deviceId };
  }
  const web = await verifySupabaseToken(token);
  if (!web) return { valid: false, error: "Invalid or expired token" };
  const erased = num((await findDevice(erasedMark(web.user.id), web.user.id))?.rotatedAt);
  if (erased && web.since < Math.floor(erased / 1000)) return { valid: false, error: "This account was deleted" };
  return { valid: true, user: web.user, deviceId: "web" };
}

// ---------------------------------------------------------------------------
// Device-code sessions
// ---------------------------------------------------------------------------

async function saveSession(s: DeviceSession): Promise<void> {
  await query(
    `INSERT INTO public.device_auth_sessions (id, user_code, data, expires_at)
     VALUES ($1, $2, $3, to_timestamp($4::double precision / 1000.0))
     ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data`,
    [s.id, s.userCode, JSON.stringify(s), s.expiresAt]
  );
}

async function loadSession(by: "id" | "user_code", value: string): Promise<DeviceSession | null> {
  const rows = await query<{ data: DeviceSession }>(
    `SELECT data FROM public.device_auth_sessions WHERE ${by === "id" ? "id" : "user_code"} = $1`,
    [value]
  );
  return rows[0]?.data ?? null;
}

async function purgeExpiredSessions(): Promise<void> {
  await query("DELETE FROM public.device_auth_sessions WHERE expires_at < NOW() - INTERVAL '1 minute'");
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
    userCode: randomCode(2),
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
  }

  return {
    status: "success" as const,
    session: { ...(await issueFirstTokens(s.user!, s.deviceId, s.clientName)), deviceId: s.deviceId, user: s.user! },
  };
}

// ---------------------------------------------------------------------------
// Devices: refresh + revocation
// ---------------------------------------------------------------------------

interface DeviceRow {
  revoked: boolean;
  refresh_jti: string | null;
  previous_jti: string | null;
  rotatedAt: unknown;
}

async function findDevice(deviceId: string, userId: string): Promise<DeviceRow | undefined> {
  const rows = await query<DeviceRow>(
    `SELECT revoked, refresh_jti, previous_jti, ${epochMs("rotated_at")} AS "rotatedAt" FROM public.devices WHERE id = $1 AND user_id = $2`,
    [deviceId, userId]
  );
  return rows[0];
}

async function issueFirstTokens(user: AuthUser, deviceId: string, clientName: string) {
  const jti = newJti();
  await query(
    `INSERT INTO public.devices (id, user_id, device_name, platform, client_version, refresh_jti, rotated_at)
     VALUES ($1, $2, $3, 'extension', 'unknown', $4, NOW())
     ON CONFLICT (id) DO UPDATE SET last_seen_at = NOW(), refresh_jti = EXCLUDED.refresh_jti, previous_jti = NULL, rotated_at = NOW()`,
    [deviceId, user.id, clientName, jti]
  );
  return mintTokens(user, deviceId, jti);
}

const signedOut = (error: string) => ({ success: false as const, error });

export async function refreshSession(refreshToken: unknown) {
  if (typeof refreshToken !== "string" || !refreshToken.startsWith("kura_rt_")) return signedOut("Invalid refresh token");
  const claims = verifyJwt(refreshToken.slice(8));
  if (!claims || claims.typ !== "refresh" || !claims.did || !claims.jti) return signedOut("Invalid or expired refresh token");
  const user = userFromClaims(claims);

  // Two passes: when another request rotates between our read and write, the second pass sees its result.
  for (let pass = 0; pass < 2; pass++) {
    const device = await findDevice(claims.did, claims.sub);
    if (device?.revoked) return signedOut("This device was signed out");

    if (device?.refresh_jti && claims.jti !== device.refresh_jti) {
      const recent = Date.now() - (num(device.rotatedAt) ?? 0) < ROTATION_GRACE_MS;
      if (claims.jti === device.previous_jti && recent) return { success: true as const, ...mintTokens(user, claims.did, device.refresh_jti) };
      await revokeDevice(claims.did, claims.sub);
      return signedOut("This sign-in was used twice, so it was ended to keep your account safe. Sign in again.");
    }

    const next = newJti();
    const rotated = await query(
      `INSERT INTO public.devices AS d (id, user_id, device_name, platform, client_version, refresh_jti, previous_jti, rotated_at)
       VALUES ($1, $2, 'KuraCode', 'extension', 'unknown', $3, $4, NOW())
       ON CONFLICT (id) DO UPDATE SET refresh_jti = $3, previous_jti = $4, rotated_at = NOW(), last_seen_at = NOW()
       WHERE d.user_id = $2 AND d.revoked = FALSE AND (d.refresh_jti IS NULL OR d.refresh_jti = $4)
       RETURNING id`,
      [claims.did, claims.sub, next, claims.jti]
    );
    if (rotated.length) return { success: true as const, ...mintTokens(user, claims.did, next) };
  }
  return signedOut("Could not refresh this session. Sign in again.");
}

/** Signs a device out: its next request fails. Only ever touches the caller's own devices. */
export async function revokeDevice(deviceId: string, userId: string): Promise<void> {
  await query("UPDATE public.devices SET revoked = TRUE, last_seen_at = NOW() WHERE id = $1 AND user_id = $2", [deviceId, userId]);
}

/** The same for the device that is asking. Sessions from before devices were registered have no row yet. */
export async function endOwnSession(deviceId: string, userId: string): Promise<void> {
  await query(
    `INSERT INTO public.devices (id, user_id, device_name, platform, client_version, revoked)
     VALUES ($1, $2, 'unknown', 'extension', 'unknown', TRUE)
     ON CONFLICT (id) DO UPDATE SET revoked = TRUE, last_seen_at = NOW() WHERE public.devices.user_id = EXCLUDED.user_id`,
    [deviceId, userId]
  );
}

/** Test helper: mint a token pair without the device flow. */
export function mintTokensForTests(user: AuthUser, deviceId = "dev_test") {
  return mintTokens(user, deviceId);
}
