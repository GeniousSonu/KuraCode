import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { randomUUID } from "node:crypto";
import { evaluateCapabilities, getAppUrls, isAllowedDeviceAuthOrigin, isAllowedFirstPartyOrigin } from "@kuracode/config";
import { MockMailCatcher } from "@kuracode/adapters";
import { API_SERVER_VERSION } from "./version.ts";
import { initSentry, triggerSentryTestVerification } from "./sentry.ts";
import {
  AuthConfigError,
  FREE_ENTITLEMENTS,
  InvalidRequestError,
  authenticate,
  createDeviceSession,
  decideDeviceSession,
  exchangeDeviceSession,
  inspectDeviceSession,
  isProduction,
  refreshSession,
  revokeDevice,
  type AuthUser,
} from "./device-auth.ts";
import { PayloadTooLargeError, pullChanges, pushChanges, syncDiagnostics } from "./sync.ts";
import { DbConfigError, hasDb, query } from "./db.ts";

const PORT = Number(process.env.PORT || 3000);
const MAX_BODY_BYTES = 2 * 1024 * 1024;
const startTime = Date.now();
const mailCatcher = new MockMailCatcher();

/** Endpoints browser extensions may call (cookie-free, bearer-token auth). Everything else is first-party only. */
const EXTENSION_ENDPOINTS = new Set([
  "/healthz",
  "/readyz",
  "/heartbeat",
  "/api/capabilities",
  "/api/auth/me",
  "/api/auth/refresh",
  "/api/auth/revoke",
  "/api/auth/device/code",
  "/api/auth/device/token",
  "/api/sync/pull",
  "/api/sync/push",
  "/api/sync/diagnostics",
]);

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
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
        resolve(JSON.parse(text));
      } catch {
        reject(new HttpError(400, "Malformed JSON body"));
      }
    });
    req.on("error", reject);
  });
}

/** Applies CORS headers. Returns false when the request was answered (preflight or forbidden origin). */
function applyCors(req: IncomingMessage, res: ServerResponse, pathname: string): boolean {
  const origin = req.headers.origin;
  const allowed = EXTENSION_ENDPOINTS.has(pathname)
    ? isAllowedDeviceAuthOrigin(origin)
    : isAllowedFirstPartyOrigin(origin);

  if (origin && allowed) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-KuraCode-Version, X-KuraCode-Retry");
    res.setHeader("Access-Control-Max-Age", "600");
    // Bearer tokens only: never Access-Control-Allow-Credentials.
  }
  if (req.method === "OPTIONS") {
    res.writeHead(origin && !allowed ? 403 : 204).end();
    return false;
  }
  if (origin && !allowed && !EXTENSION_ENDPOINTS.has(pathname)) {
    res.writeHead(403, { "Content-Type": "application/json" }).end(JSON.stringify({ error: "Forbidden origin" }));
    return false;
  }
  return true;
}

async function readiness() {
  let database: { status: string; latencyMs?: number; error?: string } = { status: "unconfigured" };
  let dbConfigured = false;
  try {
    dbConfigured = hasDb();
  } catch {
    database = { status: "unhealthy", error: "not_configured" };
  }
  if (dbConfigured && !process.env.DISABLE_DB_CLOUD) {
    const start = Date.now();
    try {
      await query("SELECT 1");
      database = { status: "healthy", latencyMs: Date.now() - start };
    } catch (err: any) {
      database = { status: "unhealthy", latencyMs: Date.now() - start, error: err?.code || "connection_failed" };
    }
  }
  let auth: { status: string; latencyMs?: number; error?: string } = { status: "unconfigured" };
  const supabaseUrl = process.env.SUPABASE_URL || process.env.PUBLIC_SUPABASE_URL;
  if (supabaseUrl && !process.env.DISABLE_DB_CLOUD) {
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
  return {
    code: ready ? 200 : 503,
    body: {
      status: ready ? "ready" : "unhealthy",
      version: API_SERVER_VERSION,
      uptimeSeconds: Math.floor((Date.now() - startTime) / 1000),
      timestamp: new Date().toISOString(),
      database,
      auth,
      capabilities: Object.fromEntries(Object.entries(evaluateCapabilities()).map(([k, v]) => [k, v.status])),
    },
  };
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

  const requireUser = async (): Promise<{ user: AuthUser; deviceId: string }> => {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
    const auth = await authenticate(token);
    if (!auth.valid) throw new HttpError(401, auth.error);
    return auth;
  };

  try {
    if (!applyCors(req, res, path)) return;
    const route = `${method} ${path}`;

    switch (route) {
      // ---- Health -------------------------------------------------------------
      case "GET /healthz":
        return send(200, {
          status: "ok",
          version: API_SERVER_VERSION,
          uptimeSeconds: Math.floor((Date.now() - startTime) / 1000),
          timestamp: new Date().toISOString(),
        });
      case "GET /readyz": {
        const { code, body } = await readiness();
        return send(code, body);
      }
      case "GET /heartbeat":
        return send(200, { alive: true, service: "kuracode-api", timestamp: new Date().toISOString() });
      case "GET /api/capabilities":
        return send(200, { capabilities: evaluateCapabilities(), timestamp: new Date().toISOString() });

      // ---- RFC 8628 device-code sign-in --------------------------------------
      case "POST /api/auth/device/code": {
        const body = await readJson(req);
        const session = await createDeviceSession(body.codeChallenge, body.clientName || body.browser);
        return send(200, { ...session, verificationUrl: `${getAppUrls().appBaseUrl}/device?code=${session.userCode}` });
      }
      case "GET /api/auth/device/session":
        return send(200, await inspectDeviceSession(url.searchParams.get("code")));
      case "POST /api/auth/device/approve": {
        // The approving identity comes from the verified bearer token, never the body.
        const { user } = await requireUser();
        const body = await readJson(req);
        const result = await decideDeviceSession(body.userCode, body.approve === true, user);
        return send(result.success ? 200 : result.status === "not_found" ? 404 : 409, result);
      }
      case "POST /api/auth/device/token": {
        const body = await readJson(req);
        const retry = body.isRetry === true || body.retry === true || Boolean(req.headers["x-kuracode-retry"]);
        const result = await exchangeDeviceSession(body.deviceSessionId, body.codeVerifier, retry);
        return send(result.status === "success" ? 200 : result.status === "pending" ? 202 : result.status === "rate_limited" ? 429 : 400, result);
      }

      // ---- Session -------------------------------------------------------------
      case "GET /api/auth/me": {
        const { user, deviceId } = await requireUser();
        return send(200, { user, deviceId, entitlements: FREE_ENTITLEMENTS });
      }
      case "POST /api/auth/refresh": {
        const body = await readJson(req);
        const result = await refreshSession(body.refreshToken);
        return send(result.success ? 200 : 401, result.success ? result : { ...result, code: "refresh_failed" });
      }
      case "POST /api/auth/revoke": {
        const { user, deviceId } = await requireUser();
        await revokeDevice(deviceId, user.id);
        return send(200, { success: true });
      }

      // ---- Sync ----------------------------------------------------------------
      case "GET /api/sync/pull": {
        const { user } = await requireUser();
        return send(200, await pullChanges(user.id, url.searchParams.get("cursor")));
      }
      case "POST /api/sync/push": {
        const { user } = await requireUser();
        return send(200, await pushChanges(user.id, await readJson(req)));
      }
      case "GET /api/sync/diagnostics": {
        const { user } = await requireUser();
        return send(200, await syncDiagnostics(user.id));
      }
    }

    // ---- Local development & CI only ---------------------------------------------
    if (!isProduction()) {
      const mock = path.match(/^\/api\/auth\/mock\/([\w-]+)\/(authorize|token|userinfo)$/);
      if (mock && method === "GET" && mock[2] === "authorize") {
        const redirectUri = url.searchParams.get("redirect_uri");
        if (!redirectUri || !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(redirectUri)) {
          return send(400, { error: "redirect_uri must be a localhost URL" });
        }
        const target = new URL(redirectUri);
        target.searchParams.set("code", `mock_code_${mock[1]}_${Date.now()}`);
        target.searchParams.set("state", url.searchParams.get("state") || "");
        res.writeHead(302, { Location: target.toString() }).end();
        return;
      }
      if (mock && method === "POST" && mock[2] === "token") {
        return send(200, {
          access_token: `mock_access_token_${mock[1]}_${Date.now()}`,
          token_type: "Bearer",
          expires_in: 3600,
          refresh_token: `mock_refresh_token_${mock[1]}`,
          id_token: `mock_id_token_${mock[1]}`,
        });
      }
      if (mock && method === "GET" && mock[2] === "userinfo") {
        return send(200, { id: `mock_user_${mock[1]}_42`, email: "ci-test-user@test.local", name: `KuraCode Test User (${mock[1]})` });
      }
      if (route === "GET /api/mail/inbox") return send(200, { emails: mailCatcher.getOutbox() });
      if (route === "POST /api/mail/send") return send(200, await mailCatcher.sendEmail(await readJson(req)));
      if (route === "POST /api/mail/clear") {
        mailCatcher.clear();
        return send(200, { success: true });
      }
      if (route === "POST /api/sentry/test-error") {
        return send(200, { success: true, ...(await triggerSentryTestVerification()) });
      }
    }

    return send(404, { error: "Endpoint not found" });
  } catch (err: any) {
    if (res.headersSent) return;
    if (err instanceof HttpError) return send(err.status, { error: err.message, ...(err.status === 401 ? { code: "session_invalid" } : {}) });
    if (err instanceof PayloadTooLargeError) return send(413, { error: err.message });
    if (err instanceof InvalidRequestError) return send(400, { error: err.message });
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
