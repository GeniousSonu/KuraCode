/** The KuraCode API: routing, CORS, errors. What each route does is in docs/LIVE.md, section 2. */
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { randomUUID } from "node:crypto";
import { MockMailCatcher } from "@kuracode/adapters";
import { evaluateCapabilities, getAppUrls, isAllowedDeviceAuthOrigin, isAllowedFirstPartyOrigin } from "@kuracode/config";
import { PRO_LIMITS, PRO_TRIAL_DAYS } from "@kuracode/config/plans";
import { deleteAccount, getAccount, runMaintenance } from "./account.ts";
import { DbConfigError, getDb, isDbConfigured, isProduction } from "./db.ts";
import {
  AuthConfigError,
  InvalidRequestError,
  authenticate,
  createDeviceSession,
  decideDeviceSession,
  endOwnSession,
  exchangeDeviceSession,
  inspectDeviceSession,
  refreshSession,
  revokeDevice,
  type AuthUser,
} from "./device-auth.ts";
import { getEntitlements, proMode, requirePro, upgradeUrl } from "./entitlements.ts";
import { HttpError } from "./http.ts";
import { SCHEMA_VERSION, appliedSchemaVersion } from "./migrate.ts";
import { rateLimit } from "./ratelimit.ts";
import { initSentry, triggerSentryTestVerification } from "./sentry.ts";
import { createShare, listShares, openShare, revokeShare } from "./shares.ts";
import { pullChanges, pushChanges, syncDiagnostics } from "./sync.ts";
import { API_SERVER_VERSION } from "./version.ts";
import { acceptInvite, changeRole, createInvite, listMembers, previewInvite, removeMember, revokeInvite } from "./workspaces.ts";

const PORT = Number(process.env.PORT || 3000);
const MAX_BODY_BYTES = 2 * 1024 * 1024;
const startTime = Date.now();
const mailCatcher = new MockMailCatcher();

interface Context {
  req: IncomingMessage;
  res: ServerResponse;
  url: URL;
  /** Values of the `:name` parts of the route, in order. */
  params: string[];
  body: () => Promise<any>;
  /** The verified caller. Throws 401 when there isn't one. */
  caller: () => Promise<{ user: AuthUser; deviceId: string }>;
}

/** A handler returns the JSON body of a 200, or a Reply for any other status. */
class Reply {
  status: number;
  body: unknown;
  constructor(status: number, body: unknown) {
    this.status = status;
    this.body = body;
  }
}

interface Route {
  method: string;
  pattern: RegExp;
  handler: (c: Context) => unknown;
}

function defineRoutes(table: Record<string, (c: Context) => unknown>): Route[] {
  return Object.entries(table).map(([key, handler]) => {
    const [method, path] = key.split(" ");
    return { method, pattern: new RegExp(`^${path.replace(/:\w+/g, "([^/]{1,200})")}$`), handler };
  });
}

/** Approving a sign-in is for our own pages only. Everything else may also be called by the extension. */
const FIRST_PARTY_ONLY = new Set(["/api/auth/device/approve", "/api/auth/device/session"]);

const OK = { success: true };

const ROUTES = defineRoutes({
  // ---- Health -----------------------------------------------------------------
  "GET /healthz": () => ({
    status: "ok",
    version: API_SERVER_VERSION,
    uptimeSeconds: Math.floor((Date.now() - startTime) / 1000),
    timestamp: new Date().toISOString(),
    region: process.env.VERCEL_REGION ?? "local",
  }),
  "GET /readyz": readiness,
  "GET /heartbeat": () => ({ alive: true, service: "kuracode-api", timestamp: new Date().toISOString() }),
  "GET /api/capabilities": () => ({ capabilities: evaluateCapabilities(), timestamp: new Date().toISOString() }),
  "GET /api/cron/maintenance": async ({ req }) => {
    await rateLimit(req, "maintenance", 30, 600);
    return runMaintenance();
  },
  "GET /api/plans": () => ({ mode: proMode(), trialDays: PRO_TRIAL_DAYS, limits: PRO_LIMITS, upgradeUrl: upgradeUrl() }),

  // ---- RFC 8628 device-code sign-in ---------------------------------------------
  "POST /api/auth/device/code": async ({ req, body }) => {
    await rateLimit(req, "device-code", 15, 600);
    const { codeChallenge, clientName, browser } = await body();
    const session = await createDeviceSession(codeChallenge, clientName || browser);
    return { ...session, verificationUrl: getAppUrls().deviceApproveUrl(session.userCode) };
  },
  "GET /api/auth/device/session": async ({ req, url }) => {
    await rateLimit(req, "device-lookup", 30, 600);
    return inspectDeviceSession(url.searchParams.get("code"));
  },
  "POST /api/auth/device/approve": async ({ req, body, caller }) => {
    await rateLimit(req, "device-lookup", 30, 600);
    // The approving identity comes from the verified bearer token, never the body.
    const { user } = await caller();
    const { userCode, approve } = await body();
    const result = await decideDeviceSession(userCode, approve === true, user);
    return new Reply(result.success ? 200 : result.status === "not_found" ? 404 : 409, result);
  },
  "POST /api/auth/device/token": async ({ req, body }) => {
    await rateLimit(req, "device-token", 90, 60);
    const b = await body();
    const retry = b.isRetry === true || b.retry === true || Boolean(req.headers["x-kuracode-retry"]);
    const result = await exchangeDeviceSession(b.deviceSessionId, b.codeVerifier, retry);
    if (result.status === "success") {
      return { ...result, session: { ...result.session, entitlements: await getEntitlements(result.session.user.id) } };
    }
    return new Reply(result.status === "pending" ? 202 : result.status === "rate_limited" ? 429 : 400, result);
  },

  // ---- Session and account ---------------------------------------------------------
  "GET /api/auth/me": async ({ caller }) => {
    const { user, deviceId } = await caller();
    return { user, deviceId, entitlements: await getEntitlements(user.id) };
  },
  "POST /api/auth/refresh": async ({ req, body }) => {
    await rateLimit(req, "refresh", 60, 600);
    const result = await refreshSession((await body()).refreshToken);
    return result.success ? result : new Reply(401, { ...result, code: "refresh_failed" });
  },
  "POST /api/auth/revoke": async ({ caller }) => {
    const { user, deviceId } = await caller();
    await endOwnSession(deviceId, user.id);
    return OK;
  },
  "GET /api/account": async ({ caller }) => {
    const { user, deviceId } = await caller();
    return getAccount(user, deviceId);
  },
  "DELETE /api/account": async ({ req, body, caller }) => {
    await rateLimit(req, "delete-account", 10, 600);
    const { user } = await caller();
    return deleteAccount(user, await body());
  },
  "DELETE /api/devices/:id": async ({ params, caller }) => {
    await revokeDevice(params[0], (await caller()).user.id);
    return OK;
  },

  // ---- Sync ----------------------------------------------------------------------
  "GET /api/sync/pull": async ({ url, caller }) => {
    const { user } = await caller();
    return pullChanges(user.id, url.searchParams.get("cursor"), url.searchParams.get("scope"));
  },
  "POST /api/sync/push": async ({ body, caller }) => {
    const { user } = await caller();
    return pushChanges(user.id, await body());
  },
  "GET /api/sync/diagnostics": async ({ caller }) => syncDiagnostics((await caller()).user.id),

  // ---- Share links ------------------------------------------------------------------
  "POST /api/shares": async ({ body, caller }) => {
    const { user } = await caller();
    await requirePro(user.id);
    return createShare(user.id, await body());
  },
  "GET /api/shares": async ({ caller }) => listShares((await caller()).user.id),
  "GET /api/shares/:id": async ({ req, params }) => {
    await rateLimit(req, "open-share", 120, 600);
    return openShare(params[0]);
  },
  "DELETE /api/shares/:id": async ({ params, caller }) => {
    await revokeShare((await caller()).user.id, params[0]);
    return OK;
  },

  // ---- Team workspaces -----------------------------------------------------------------
  "GET /api/workspaces/:id/members": async ({ params, caller }) => listMembers((await caller()).user, params[0]),
  "POST /api/workspaces/:id/invites": async ({ params, body, caller }) => {
    const { user } = await caller();
    await requirePro(user.id);
    return createInvite(user, params[0], await body());
  },
  "PATCH /api/workspaces/:id/members/:userId": async ({ params, body, caller }) => {
    await changeRole((await caller()).user.id, params[0], params[1], await body());
    return OK;
  },
  "DELETE /api/workspaces/:id/members/:userId": async ({ params, caller }) => {
    await removeMember((await caller()).user.id, params[0], params[1]);
    return OK;
  },
  "GET /api/invites/:code": async ({ req, params }) => {
    await rateLimit(req, "invite", 40, 600);
    return previewInvite(params[0]);
  },
  "POST /api/invites/:code/accept": async ({ req, params, caller }) => {
    await rateLimit(req, "invite", 40, 600);
    const { user } = await caller();
    await requirePro(user.id);
    return acceptInvite(user, params[0]);
  },
  "DELETE /api/invites/:code": async ({ params, caller }) => {
    await revokeInvite((await caller()).user.id, params[0]);
    return OK;
  },
});

/** Local development and CI only; production answers 404 for all of these. */
const DEV_ROUTES = defineRoutes({
  "GET /api/auth/mock/:provider/authorize": ({ url, params, res }) => {
    const redirectUri = url.searchParams.get("redirect_uri");
    if (!redirectUri || !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(redirectUri)) {
      throw new HttpError(400, "redirect_uri must be a localhost URL");
    }
    const target = new URL(redirectUri);
    target.searchParams.set("code", `mock_code_${params[0]}_${Date.now()}`);
    target.searchParams.set("state", url.searchParams.get("state") || "");
    res.writeHead(302, { Location: target.toString() }).end();
  },
  "POST /api/auth/mock/:provider/token": ({ params: [provider] }) => ({
    access_token: `mock_access_token_${provider}_${Date.now()}`,
    token_type: "Bearer",
    expires_in: 3600,
    refresh_token: `mock_refresh_token_${provider}`,
    id_token: `mock_id_token_${provider}`,
  }),
  "GET /api/auth/mock/:provider/userinfo": ({ params: [provider] }) => ({
    id: `mock_user_${provider}_42`,
    email: "ci-test-user@test.local",
    name: `KuraCode Test User (${provider})`,
  }),
  "GET /api/mail/inbox": () => ({ emails: mailCatcher.getOutbox() }),
  "POST /api/mail/send": async ({ body }) => mailCatcher.sendEmail(await body()),
  "POST /api/mail/clear": () => {
    mailCatcher.clear();
    return OK;
  },
  "POST /api/sentry/test-error": async () => ({ success: true, ...(await triggerSentryTestVerification()) }),
});

async function readiness(): Promise<Reply> {
  const useCloud = !process.env.DISABLE_DB_CLOUD;
  let database: Record<string, unknown> = isProduction() ? { status: "unhealthy", error: "not_configured" } : { status: "unconfigured" };
  let schema: Record<string, unknown> = { status: "unknown", expected: SCHEMA_VERSION };
  if (isDbConfigured() && useCloud) {
    const start = Date.now();
    try {
      const applied = await getDb().then(async (db) => {
        await db.query("SELECT 1");
        database = { status: "healthy", latencyMs: Date.now() - start };
        return appliedSchemaVersion(db);
      });
      schema = { status: applied !== null && applied >= SCHEMA_VERSION ? "current" : "behind", expected: SCHEMA_VERSION, applied };
    } catch (err: any) {
      database = { status: "unhealthy", latencyMs: Date.now() - start, error: err?.code || "connection_failed" };
    }
  }

  let auth: Record<string, unknown> = { status: "unconfigured" };
  const supabaseUrl = process.env.SUPABASE_URL || process.env.PUBLIC_SUPABASE_URL;
  if (supabaseUrl && useCloud) {
    const start = Date.now();
    try {
      const r = await fetch(`${supabaseUrl.replace(/\/$/, "")}/auth/v1/health`, {
        headers: { apikey: process.env.SUPABASE_ANON_KEY || process.env.PUBLIC_SUPABASE_ANON_KEY || "" },
        signal: AbortSignal.timeout(3000),
      });
      auth = r.ok ? { status: "healthy", latencyMs: Date.now() - start } : { status: "degraded", error: `HTTP ${r.status}` };
    } catch {
      auth = { status: "unhealthy", latencyMs: Date.now() - start, error: "unreachable" };
    }
  }

  const ready = database.status !== "unhealthy" && auth.status !== "unhealthy";
  return new Reply(ready ? 200 : 503, {
    status: ready ? "ready" : "unhealthy",
    version: API_SERVER_VERSION,
    uptimeSeconds: Math.floor((Date.now() - startTime) / 1000),
    timestamp: new Date().toISOString(),
    database,
    schema,
    auth,
    capabilities: Object.fromEntries(Object.entries(evaluateCapabilities()).map(([k, v]) => [k, v.status])),
  });
}

function readJson(req: IncomingMessage): Promise<any> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new HttpError(413, "Request body too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      const text = Buffer.concat(chunks).toString("utf8");
      if (!text) return resolve({});
      try {
        const value = JSON.parse(text);
        resolve(value && typeof value === "object" ? value : {});
      } catch {
        reject(new HttpError(400, "Malformed JSON body"));
      }
    });
    req.on("error", reject);
  });
}

/** Applies CORS headers. Returns false when the request was answered (preflight or forbidden origin). */
function applyCors(req: IncomingMessage, res: ServerResponse, path: string): boolean {
  const origin = req.headers.origin;
  const firstPartyOnly = FIRST_PARTY_ONLY.has(path);
  const allowed = firstPartyOnly ? isAllowedFirstPartyOrigin(origin) : isAllowedDeviceAuthOrigin(origin);

  if (origin && allowed) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-KuraCode-Version, X-KuraCode-Retry");
    res.setHeader("Access-Control-Expose-Headers", "Retry-After, X-Request-Id");
    res.setHeader("Access-Control-Max-Age", "600");
    // Bearer tokens only: never Access-Control-Allow-Credentials.
  }
  if (req.method === "OPTIONS") {
    res.writeHead(origin && !allowed ? 403 : 204).end();
    return false;
  }
  if (origin && !allowed && firstPartyOnly) {
    res.writeHead(403, { "Content-Type": "application/json" }).end(JSON.stringify({ error: "Forbidden origin" }));
    return false;
  }
  return true;
}

export async function handleApiRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url || "/", "http://localhost");
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = req.method || "GET";
  const requestId = randomUUID();
  res.setHeader("X-Request-Id", requestId);
  res.setHeader("X-KuraCode-Version", API_SERVER_VERSION);
  res.setHeader("Cache-Control", "no-store");

  const send = (status: number, data: unknown) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(data));
  };

  try {
    if (!applyCors(req, res, path)) return;
    for (const { method: m, pattern, handler } of isProduction() ? ROUTES : [...ROUTES, ...DEV_ROUTES]) {
      const match = m === method ? pattern.exec(path) : null;
      if (!match) continue;
      const result = await handler({
        req,
        res,
        url,
        params: match.slice(1).map((p) => decodeURIComponent(p)),
        body: () => readJson(req),
        caller: async () => {
          const header = req.headers.authorization || "";
          const auth = await authenticate(header.startsWith("Bearer ") ? header.slice(7).trim() : "");
          if (!auth.valid) throw new HttpError(401, auth.error, "session_invalid");
          return auth;
        },
      });
      if (res.headersSent) return;
      return result instanceof Reply ? send(result.status, result.body) : send(200, result);
    }
    return send(404, { error: "Endpoint not found" });
  } catch (err: any) {
    if (res.headersSent) return;
    if (err instanceof HttpError) {
      if (err.retryAfter) res.setHeader("Retry-After", String(err.retryAfter));
      return send(err.status, { error: err.message, ...(err.code ? { code: err.code } : {}) });
    }
    if (err instanceof InvalidRequestError) return send(400, { error: err.message });
    if (err instanceof URIError) return send(400, { error: "Malformed URL" });
    if (err instanceof AuthConfigError || err instanceof DbConfigError) {
      console.error(`[KuraCode API] ${requestId} misconfigured: ${err.message}`);
      return send(503, { error: "Service temporarily unavailable", requestId });
    }
    console.error(`[KuraCode API] ${requestId} ${method} ${path} failed:`, err?.message || err);
    return send(503, { error: "Temporarily unavailable, please retry", requestId });
  }
}

export function createApiServer() {
  initSentry();
  return createServer(handleApiRequest);
}

if (process.argv[1]?.endsWith("server.ts") || process.argv[1]?.endsWith("server.js")) {
  createApiServer().listen(PORT, () => {
    console.info(`[KuraCode API] listening on http://localhost:${PORT} (healthz, readyz)`);
  });
}
