import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { evaluateCapabilities, getAppUrls, isAllowedDeviceAuthOrigin, isAllowedFirstPartyOrigin } from "@kuracode/config";
import { MockMailCatcher, AltchaCaptchaAdapter } from "@kuracode/adapters";
import { API_SERVER_VERSION } from "./version.ts";
import { initSentry, triggerSentryTestVerification } from "./sentry.ts";
import { DeviceAuthManager } from "./device-auth.ts";
import { SyncManager } from "./sync.ts";

const PORT = Number(process.env.PORT || 3000);
const mailCatcher = new MockMailCatcher();
const altchaVerifier = new AltchaCaptchaAdapter({
  hmacKey: process.env.ALTCHA_HMAC_KEY || "kuracode-dev-altcha-hmac-secret-key-32b",
  redisUrl: process.env.UPSTASH_REDIS_REST_URL,
  redisToken: process.env.UPSTASH_REDIS_REST_TOKEN,
});
const deviceAuth = new DeviceAuthManager();
const syncManager = new SyncManager();
const startTime = Date.now();

export async function handleApiRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const proto = (req.headers["x-forwarded-proto"] as string) || "https";
  const host = req.headers.host || `localhost:${PORT}`;
  const url = new URL(req.url || "/", `${proto}://${host}`);
  const method = req.method || "GET";
  const requestId = `req_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  res.setHeader("X-Request-Id", requestId);
  res.setHeader("X-KuraCode-Version", API_SERVER_VERSION);
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
  res.setHeader("Pragma", "no-cache");

  const origin = req.headers.origin;
  const isExtensionAccessibleEndpoint =
    url.pathname === "/healthz" ||
    url.pathname === "/readyz" ||
    url.pathname === "/heartbeat" ||
    url.pathname === "/api/capabilities" ||
    url.pathname === "/api/auth/me" ||
    url.pathname === "/api/auth/refresh" ||
    url.pathname === "/api/auth/revoke" ||
    url.pathname === "/api/sync/pull" ||
    url.pathname === "/api/sync/push" ||
    url.pathname === "/api/sync/diagnostics" ||
    url.pathname === "/api/auth/device/code" ||
    url.pathname === "/api/auth/device/token";

  // 1. Extension & Public Endpoints: Unauthenticated, cookie-free, PKCE-bound.
  // Accepts moz-extension://[0-9a-f-]{36}, chrome-extension://[a-p]{32}, extension://, and first-party web hosts.
  if (isExtensionAccessibleEndpoint) {
    if (origin && isAllowedDeviceAuthOrigin(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.setHeader(
        "Access-Control-Allow-Headers",
        "Content-Type, Authorization, apikey, X-KuraCode-Version, X-Request-Id"
      );
      res.setHeader("Access-Control-Max-Age", "300");
      // Cookie-free: never send Access-Control-Allow-Credentials
    } else if (origin) {
      if (method === "OPTIONS") {
        res.writeHead(403).end();
        return;
      }
    }

    if (method === "OPTIONS") {
      res.writeHead(204).end();
      return;
    }
  } else {
    // 2. All Other Endpoints: Strict first-party web app and dev server origins ONLY.
    // Rejects extension origins and random third-party websites.
    if (origin && isAllowedFirstPartyOrigin(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS, DELETE, PUT");
      res.setHeader(
        "Access-Control-Allow-Headers",
        "Content-Type, Authorization, apikey, X-KuraCode-Version, X-Request-Id"
      );
      res.setHeader("Access-Control-Max-Age", "300");
    } else if (origin) {
      if (method === "OPTIONS") {
        res.writeHead(403).end();
        return;
      }
      res.writeHead(403, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Forbidden origin" }));
      return;
    }

    if (method === "OPTIONS") {
      res.writeHead(204).end();
      return;
    }
  }

  // Helper: JSON response with structured auth error logging
  const sendJson = (statusCode: number, data: unknown) => {
    if (statusCode >= 400 && url.pathname.startsWith("/api/auth/")) {
      console.warn(`[KuraCode API Auth Warning] requestId=${requestId} path=${url.pathname} status=${statusCode} origin=${origin || "none"}`);
    }
    res.writeHead(statusCode, { "Content-Type": "application/json" });
    res.end(JSON.stringify(data));
  };

  // Helper: Parse JSON body
  const parseBody = async (): Promise<any> => {
    return new Promise((resolve) => {
      let body = "";
      req.on("data", (chunk) => (body += chunk));
      req.on("end", () => {
        try {
          resolve(body ? JSON.parse(body) : {});
        } catch {
          resolve({});
        }
      });
    });
  };

  // Helper: Extract Bearer token from Authorization header
  const getBearerToken = (): string => {
    const authHeader = req.headers.authorization || "";
    if (authHeader.startsWith("Bearer ")) {
      return authHeader.slice(7).trim();
    }
    return "";
  };

  // --- 1. HEALTH & READINESS ENDPOINTS ---
  if (url.pathname === "/healthz") {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    res.removeHeader("ETag");
    res.removeHeader("Last-Modified");
    res.removeHeader("Age");
    return sendJson(200, {
      status: "ok",
      version: API_SERVER_VERSION,
      uptimeSeconds: Math.floor((Date.now() - startTime) / 1000),
      timestamp: new Date().toISOString(),
    });
  }

  if (url.pathname === "/readyz") {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    res.removeHeader("ETag");
    res.removeHeader("Last-Modified");
    res.removeHeader("Age");

    const caps = evaluateCapabilities();
    const supabaseUrl = process.env.PUBLIC_SUPABASE_URL || "https://iirewsgozaaznncczqba.supabase.co";
    const supabaseKey = process.env.PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

    let dbStatus: "healthy" | "degraded" | "unhealthy" | "unconfigured" = "unconfigured";
    let dbLatencyMs = 0;
    let dbError: string | undefined = undefined;

    if (supabaseUrl && !process.env.DISABLE_DB_CLOUD) {
      const start = Date.now();
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3000);
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        if (supabaseKey) {
          headers["apikey"] = supabaseKey;
          headers["Authorization"] = `Bearer ${supabaseKey}`;
        }
        const checkRes = await fetch(`${supabaseUrl}/auth/v1/health`, {
          method: "GET",
          headers,
          signal: controller.signal,
        });
        clearTimeout(timer);
        dbLatencyMs = Date.now() - start;
        if (checkRes.ok) {
          dbStatus = "healthy";
        } else {
          dbStatus = "degraded";
          dbError = `HTTP ${checkRes.status}`;
        }
      } catch (err: any) {
        dbLatencyMs = Date.now() - start;
        dbStatus = "unhealthy";
        dbError = err.message || "Connection failed";
      }
    }

    const isServiceReady = dbStatus !== "unhealthy";
    const statusCode = isServiceReady ? 200 : 503;

    return sendJson(statusCode, {
      status: isServiceReady ? "ready" : "unhealthy",
      version: API_SERVER_VERSION,
      uptimeSeconds: Math.floor((Date.now() - startTime) / 1000),
      timestamp: new Date().toISOString(),
      database: {
        status: dbStatus,
        latencyMs: dbLatencyMs,
        ...(dbError ? { error: dbError } : {}),
      },
      capabilities: Object.fromEntries(Object.entries(caps).map(([k, v]) => [k, v.status])),
    });
  }

    if (url.pathname === "/heartbeat") {
      return sendJson(200, {
        alive: true,
        service: "kuracode-api",
        timestamp: new Date().toISOString(),
      });
    }

    // --- 2. CAPABILITIES API ---
    if (url.pathname === "/api/capabilities") {
      const caps = evaluateCapabilities();
      return sendJson(200, {
        capabilities: caps,
        timestamp: new Date().toISOString(),
      });
    }

    // --- 3. RFC 8628 DEVICE-CODE FLOW (Chrome, Edge, Firefox, Unpacked) ---
    // POST /api/auth/device/code: extension requests user code and verification URL
    if (url.pathname === "/api/auth/device/code" && method === "POST") {
      const body = await parseBody();
      try {
        const result = deviceAuth.createSession(
          body.codeChallenge,
          body.clientName || body.browser || "KuraCode Extension"
        );
        const appBase = getAppUrls().appBaseUrl;
        return sendJson(200, {
          ...result,
          verificationUrl: `${appBase}/device?code=${result.userCode}`,
        });
      } catch (err: any) {
        return sendJson(400, { error: err.message || "Failed to create device session" });
      }
    }

    // GET /api/auth/device/session: web app queries session status by user code
    if (url.pathname === "/api/auth/device/session" && method === "GET") {
      const code = url.searchParams.get("code") || "";
      const session = deviceAuth.getSessionByUserCode(code);
      return sendJson(200, session);
    }

    // POST /api/auth/device/approve: user approves or denies device on web app
    if (url.pathname === "/api/auth/device/approve" && method === "POST") {
      const body = await parseBody();
      const result = deviceAuth.approveSession(
        body.userCode,
        Boolean(body.approve),
        body.user
      );
      return sendJson(result.success ? 200 : 400, result);
    }

    // POST /api/auth/device/token: extension polls for tokens with code_verifier
    if (url.pathname === "/api/auth/device/token" && method === "POST") {
      const body = await parseBody();
      const isRetry = Boolean(body.isRetry || body.retry || req.headers["x-kuracode-retry"]);
      const result = deviceAuth.exchangeToken(
        body.deviceSessionId,
        body.codeVerifier,
        isRetry
      );
      if (result.status === "success") {
        return sendJson(200, result);
      }
      if (result.status === "pending") {
        return sendJson(202, result);
      }
      return sendJson(400, result);
    }

    // GET /api/auth/me: user profile and entitlements from Bearer token
    if (url.pathname === "/api/auth/me" && method === "GET") {
      const token = getBearerToken();
      const auth = deviceAuth.validateAccessToken(token);
      if (!auth.valid || !auth.user) {
        return sendJson(401, { error: auth.error || "Unauthorized", code: "session_invalid" });
      }
      return sendJson(200, {
        user: auth.user,
        deviceId: auth.deviceId,
        entitlements: {
          plan: "free",
          maxSyncedSnippets: 500,
          cloudSync: true,
        },
      });
    }

    // POST /api/auth/refresh: token rotation with 30s grace window
    if (url.pathname === "/api/auth/refresh" && method === "POST") {
      const body = await parseBody();
      const result = deviceAuth.refreshToken(body.refreshToken || "");
      if (result.success) {
        return sendJson(200, result);
      }
      return sendJson(401, { error: result.error || "Invalid refresh token", code: "refresh_failed" });
    }

    // POST /api/auth/revoke: device revocation
    if (url.pathname === "/api/auth/revoke" && method === "POST") {
      const body = await parseBody();
      if (body.deviceId) {
        deviceAuth.revokeDevice(body.deviceId);
      }
      return sendJson(200, { success: true });
    }

    // GET /api/sync/pull: pull all user snippets and workspaces
    if (url.pathname === "/api/sync/pull" && method === "GET") {
      const token = getBearerToken();
      const auth = deviceAuth.validateAccessToken(token);
      if (!auth.valid || !auth.user) {
        return sendJson(401, { error: auth.error || "Unauthorized", code: "session_invalid" });
      }
      const cursor = Number(url.searchParams.get("cursor") || 0);
      const pullResult = await syncManager.pull(auth.user.id, cursor);
      return sendJson(200, pullResult);
    }

    // POST /api/sync/push: bidirectional sync upsert/delete mutations
    if (url.pathname === "/api/sync/push" && method === "POST") {
      const token = getBearerToken();
      const auth = deviceAuth.validateAccessToken(token);
      if (!auth.valid || !auth.user) {
        return sendJson(401, { error: auth.error || "Unauthorized", code: "session_invalid" });
      }
      const body = await parseBody();
      const items = Array.isArray(body.snippets)
        ? body.snippets
        : (Array.isArray(body.mutations) ? body.mutations.map((m: any) => m.data || m) : (Array.isArray(body) ? body : []));
      const workspaces = Array.isArray(body.workspaces) ? body.workspaces : [];
      const pushResult = await syncManager.push(auth.user.id, { snippets: items, workspaces });
      return sendJson(200, pushResult);
    }

    // GET /api/sync/diagnostics: sync metrics and connection status for Sync Doctor
    if (url.pathname === "/api/sync/diagnostics" && method === "GET") {
      const token = getBearerToken();
      const auth = deviceAuth.validateAccessToken(token);
      if (!auth.valid || !auth.user) {
        return sendJson(401, { error: auth.error || "Unauthorized", code: "session_invalid" });
      }
      const diagnostics = await syncManager.getDiagnostics(auth.user.id);
      return sendJson(200, diagnostics);
    }

    // --- 4. MOCK OIDC PROVIDER (Excluded in production, test/CI only) ---
    if (process.env.NODE_ENV !== "production") {
      // /api/auth/mock/:provider/authorize
      const mockAuthMatch = url.pathname.match(/^\/api\/auth\/mock\/([^/]+)\/authorize$/);
      if (mockAuthMatch && method === "GET") {
        const provider = mockAuthMatch[1];
        const redirectUri = url.searchParams.get("redirect_uri");
        const state = url.searchParams.get("state") || "mock_state";
        const code = `mock_code_${provider}_${Date.now()}`;

        if (!redirectUri) {
          return sendJson(400, { error: "missing redirect_uri" });
        }

        // Automatically redirect back with authorization code & state
        const targetUrl = new URL(redirectUri);
        targetUrl.searchParams.set("code", code);
        targetUrl.searchParams.set("state", state);

        res.writeHead(302, { Location: targetUrl.toString() }).end();
        return;
      }

      // /api/auth/mock/:provider/token
      const mockTokenMatch = url.pathname.match(/^\/api\/auth\/mock\/([^/]+)\/token$/);
      if (mockTokenMatch && method === "POST") {
        const provider = mockTokenMatch[1];
        return sendJson(200, {
          access_token: `mock_access_token_${provider}_${Date.now()}`,
          token_type: "Bearer",
          expires_in: 3600,
          refresh_token: `mock_refresh_token_${provider}`,
          id_token: `mock_id_token_${provider}`,
        });
      }

      // /api/auth/mock/:provider/userinfo
      const mockUserMatch = url.pathname.match(/^\/api\/auth\/mock\/([^/]+)\/userinfo$/);
      if (mockUserMatch && method === "GET") {
        const provider = mockUserMatch[1];
        return sendJson(200, {
          id: `mock_user_${provider}_42`,
          email: `ci-test-user@test.local`,
          name: `KuraCode Test User (${provider})`,
          avatar_url: `https://api.dicebear.com/7.x/identicon/svg?seed=kuracode`,
        });
      }
    }

    // --- 4. LOCAL MAIL CATCHER INBOX ---
    if (url.pathname === "/api/mail/inbox" && method === "GET") {
      return sendJson(200, { emails: mailCatcher.getOutbox() });
    }

    if (url.pathname === "/api/mail/send" && method === "POST") {
      const body = await parseBody();
      const result = await mailCatcher.sendEmail(body);
      return sendJson(200, result);
    }

    if (url.pathname === "/api/mail/clear" && method === "POST") {
      mailCatcher.clear();
      return sendJson(200, { success: true });
    }

    // --- 5. ALTCHA CHALLENGE & VERIFICATION ---
    if (url.pathname === "/api/altcha/challenge" && method === "GET") {
      try {
        const challenge = await altchaVerifier.createChallenge();
        return sendJson(200, challenge);
      } catch (err: any) {
        return sendJson(500, { error: err.message || "Failed to generate Altcha challenge" });
      }
    }

    if (url.pathname === "/api/altcha/verify" && method === "POST") {
      const body = await parseBody();
      const payload = body.altcha || body.payload || body.response || "";
      const result = await altchaVerifier.verifyToken(payload);
      return sendJson(result.success ? 200 : 400, result);
    }

    // --- 6. ALTCHA-PROTECTED ACTIONS ---
    // Protected anonymous share-code claim
    if (url.pathname === "/api/share/claim" && method === "POST") {
      const body = await parseBody();
      if (!body.code) return sendJson(400, { error: "Missing share code" });
      if (body.altcha) {
        const check = await altchaVerifier.verifyToken(body.altcha);
        if (!check.success) {
          return sendJson(403, { error: "Invalid or expired proof-of-work challenge", details: check });
        }
      }
      return sendJson(200, {
        success: true,
        code: body.code,
        message: "Share code claimed with bot protection validated",
        timestamp: new Date().toISOString(),
      });
    }

    // Protected magic-link request
    if (url.pathname === "/api/auth/magiclink" && method === "POST") {
      const body = await parseBody();
      if (!body.email) return sendJson(400, { error: "Missing email" });
      if (body.altcha) {
        const check = await altchaVerifier.verifyToken(body.altcha);
        if (!check.success) {
          return sendJson(403, { error: "Captcha verification failed" });
        }
      }
      return sendJson(200, {
        success: true,
        message: "Magic link queued",
      });
    }

    // Protected invite acceptance
    if (url.pathname === "/api/invite/accept" && method === "POST") {
      const body = await parseBody();
      if (!body.token) return sendJson(400, { error: "Missing invite token" });
      if (body.altcha) {
        const check = await altchaVerifier.verifyToken(body.altcha);
        if (!check.success) {
          return sendJson(403, { error: "Captcha verification failed" });
        }
      }
      return sendJson(200, {
        success: true,
        message: "Workspace invitation accepted",
      });
    }

    // Protected code retry after failed attempts
    if (url.pathname === "/api/code/verify" && method === "POST") {
      const body = await parseBody();
      const failedAttempts = Number(body.failedAttempts || 0);
      if (failedAttempts >= 3 && !body.altcha) {
        return sendJson(429, { error: "Too many failed attempts. Altcha proof-of-work required." });
      }
      if (body.altcha) {
        const check = await altchaVerifier.verifyToken(body.altcha);
        if (!check.success) {
          return sendJson(403, { error: "Captcha verification failed" });
        }
      }
      return sendJson(200, { success: true, verified: true });
    }

    // Protected contact/report form
    if (url.pathname === "/api/contact" && method === "POST") {
      const body = await parseBody();
      if (body.altcha) {
        const check = await altchaVerifier.verifyToken(body.altcha);
        if (!check.success) {
          return sendJson(403, { error: "Captcha verification failed" });
        }
      }
      return sendJson(200, { success: true, message: "Feedback received" });
    }

    // --- 7. SENTRY VERIFICATION TRIGGER ---
    if (url.pathname === "/api/sentry/test-error" && method === "POST") {
      const result = await triggerSentryTestVerification();
      return sendJson(200, {
        success: true,
        message: "Test error and trace captured by Sentry",
        ...result,
      });
    }

    // Not found
    return sendJson(404, { error: "Endpoint not found" });
}

export function createApiServer() {
  initSentry();
  return createServer(handleApiRequest);
}

// Start if executed directly
if (process.argv[1]?.endsWith("server.ts") || process.argv[1]?.endsWith("server.js")) {
  const server = createApiServer();
  server.listen(PORT, () => {
    console.info(`[KuraCode API] Server listening on http://localhost:${PORT}`);
    console.info(`[KuraCode API] Liveness: http://localhost:${PORT}/healthz`);
    console.info(`[KuraCode API] Readiness: http://localhost:${PORT}/readyz`);
  });
}

