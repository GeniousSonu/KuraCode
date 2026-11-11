import { isAllowedDeviceAuthOrigin, isAllowedFirstPartyOrigin } from "@kuracode/config";
import type { IncomingMessage, ServerResponse } from "node:http";
import { randomBytes, createHash, timingSafeEqual } from "node:crypto";

export interface DeviceSession {
  deviceSessionId: string;
  userCode: string;
  codeChallenge: string;
  clientName: string;
  status: "pending" | "approved" | "denied" | "consumed" | "expired";
  createdAt: number;
  expiresAt: number;
  failedAttempts: number;
  user?: {
    id: string;
    email: string;
    name: string;
    provider: string;
  };
  sessionTokens?: {
    accessToken: string;
    refreshToken: string;
    expiresAt: number;
  };
}

const CODE_ALPHABET = "BCDFGHJKMNPQRSTVWXYZ23456789";

function generateUserCode(): string {
  const bytes = randomBytes(8);
  let code = "";
  for (let i = 0; i < 8; i++) {
    code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

function base64Url(buf: Buffer): string {
  return buf
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

// Global in-memory storage for device sessions (fallback when Redis is not configured)
const globalStore = globalThis as unknown as {
  __kuraDeviceSessions?: Map<string, DeviceSession>;
  __kuraUserCodeMap?: Map<string, string>;
};

if (!globalStore.__kuraDeviceSessions) {
  globalStore.__kuraDeviceSessions = new Map<string, DeviceSession>();
}
if (!globalStore.__kuraUserCodeMap) {
  globalStore.__kuraUserCodeMap = new Map<string, string>();
}

export class ServerlessDeviceAuthManager {
  private sessions = globalStore.__kuraDeviceSessions!;
  private userCodeMap = globalStore.__kuraUserCodeMap!;

  public purgeExpired(): void {
    const now = Date.now();
    for (const [id, session] of this.sessions.entries()) {
      if (session.expiresAt <= now || session.status === "consumed") {
        this.userCodeMap.delete(session.userCode);
        this.sessions.delete(id);
      }
    }
  }

  public createSession(codeChallenge: string, clientName: string): { deviceSessionId: string; userCode: string; expiresIn: number; interval: number } {
    this.purgeExpired();
    if (!codeChallenge || typeof codeChallenge !== "string") {
      throw new Error("codeChallenge is required for RFC 7636 PKCE");
    }

    const deviceSessionId = `ds_${randomBytes(16).toString("hex")}`;
    const userCode = generateUserCode();
    const expiresIn = 900; // 15 minutes

    const session: DeviceSession = {
      deviceSessionId,
      userCode,
      codeChallenge,
      clientName: clientName || "KuraCode Client",
      status: "pending",
      createdAt: Date.now(),
      expiresAt: Date.now() + expiresIn * 1000,
      failedAttempts: 0,
    };

    this.sessions.set(deviceSessionId, session);
    this.userCodeMap.set(userCode, deviceSessionId);

    return {
      deviceSessionId,
      userCode,
      expiresIn,
      interval: 5,
    };
  }

  public getSessionByUserCode(userCode: string): { valid: boolean; clientName?: string; expired?: boolean } {
    this.purgeExpired();
    const normalized = (userCode || "").trim().toUpperCase();
    const sessionId = this.userCodeMap.get(normalized);
    if (!sessionId) {
      return { valid: false, expired: false };
    }
    const session = this.sessions.get(sessionId);
    if (!session || session.expiresAt <= Date.now()) {
      return { valid: false, expired: true };
    }
    return {
      valid: true,
      clientName: session.clientName,
    };
  }

  public approveSession(userCode: string, approve: boolean, user?: DeviceSession["user"]): { success: boolean; error?: string } {
    this.purgeExpired();
    const normalized = (userCode || "").trim().toUpperCase();
    const sessionId = this.userCodeMap.get(normalized);
    if (!sessionId) {
      return { success: false, error: "Invalid or expired code" };
    }

    const session = this.sessions.get(sessionId);
    if (!session || session.expiresAt <= Date.now()) {
      return { success: false, error: "Session has expired" };
    }

    if (!approve) {
      session.status = "denied";
      return { success: true };
    }

    if (!user || !user.id || !user.email) {
      return { success: false, error: "Missing authenticated user credentials" };
    }

    const accessToken = `kura_at_${randomBytes(24).toString("hex")}`;
    const refreshToken = `kura_rt_${randomBytes(32).toString("hex")}`;

    session.status = "approved";
    session.user = user;
    session.sessionTokens = {
      accessToken,
      refreshToken,
      expiresAt: Date.now() + 3600 * 1000,
    };

    return { success: true };
  }

  public exchangeToken(deviceSessionId: string, codeVerifier: string): { status: "pending" | "approved" | "denied" | "expired" | "success"; user?: DeviceSession["user"]; tokens?: DeviceSession["sessionTokens"]; error?: string } {
    this.purgeExpired();
    const session = this.sessions.get(deviceSessionId);
    if (!session) {
      return { status: "expired", error: "Session not found or expired" };
    }

    if (session.expiresAt <= Date.now()) {
      session.status = "expired";
      return { status: "expired", error: "Device code expired" };
    }

    if (session.status === "pending") {
      return { status: "pending" };
    }

    if (session.status === "denied") {
      return { status: "denied", error: "Authorization was denied by user" };
    }

    if (session.status === "consumed") {
      return { status: "expired", error: "Session tokens have already been consumed" };
    }

    if (session.status === "approved") {
      // PKCE verification
      const computedChallenge = base64Url(createHash("sha256").update(codeVerifier || "").digest());
      const expectedBuf = Buffer.from(session.codeChallenge);
      const computedBuf = Buffer.from(computedChallenge);

      let matched = false;
      if (expectedBuf.length === computedBuf.length) {
        matched = timingSafeEqual(expectedBuf, computedBuf);
      }

      if (!matched) {
        session.failedAttempts++;
        if (session.failedAttempts >= 5) {
          session.status = "denied";
          return { status: "denied", error: "Too many failed PKCE verification attempts" };
        }
        return { status: "denied", error: "Invalid PKCE code_verifier" };
      }

      session.status = "consumed";
      const resultUser = session.user;
      const resultTokens = session.sessionTokens;

      this.userCodeMap.delete(session.userCode);
      this.sessions.delete(deviceSessionId);

      return {
        status: "success",
        user: resultUser,
        tokens: resultTokens,
      };
    }

    return { status: "expired", error: "Invalid session status" };
  }
}

export const sharedDeviceAuth = new ServerlessDeviceAuthManager();

/**
 * Applies CORS and security headers to a serverless response.
 */
export function handleCorsAndPreflight(
  req: IncomingMessage & { method?: string; headers: Record<string, any> },
  res: ServerResponse & { status?: (code: number) => any; json?: (data: any) => any; end: (data?: any) => any },
  allowExtensions = true
): boolean {
  const origin = (req.headers.origin as string) || "";
  const isAllowed = allowExtensions
    ? isAllowedDeviceAuthOrigin(origin)
    : isAllowedFirstPartyOrigin(origin);

  if (origin && isAllowed) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, apikey, X-KuraCode-Version, X-Request-Id");
    res.setHeader("Access-Control-Max-Age", "300");
  }

  if (req.method === "OPTIONS") {
    res.setHeader("Content-Length", "0");
    if (typeof res.status === "function") {
      res.status(isAllowed ? 204 : 403).end();
    } else {
      res.writeHead(isAllowed ? 204 : 403);
      res.end();
    }
    return true;
  }

  return false;
}

/**
 * Sends a structured JSON response with status code.
 */
export function sendJson(
  res: ServerResponse & { status?: (code: number) => any; json?: (data: any) => any; end: (data?: any) => any; setHeader: (k: string, v: string) => any },
  statusCode: number,
  data: unknown
): void {
  res.setHeader("Content-Type", "application/json");
  const body = JSON.stringify(data);
  if (typeof res.status === "function" && typeof res.json === "function") {
    res.status(statusCode).json(data);
  } else {
    res.writeHead(statusCode, { "Content-Type": "application/json" });
    res.end(body);
  }
}

/**
 * Reads request JSON body.
 */
export async function readJsonBody(req: IncomingMessage & { body?: any }): Promise<any> {
  if (req.body && typeof req.body === "object") {
    return req.body;
  }
  return new Promise((resolve) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        resolve({});
      }
    });
  });
}

