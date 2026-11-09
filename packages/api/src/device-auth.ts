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

// Unambiguous 30-character alphabet (no 0/O, 1/I, L, U)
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

export class DeviceAuthManager {
  private sessions = new Map<string, DeviceSession>();
  private userCodeMap = new Map<string, string>(); // userCode -> deviceSessionId

  /**
   * Cleans up expired sessions.
   */
  public purgeExpired(): void {
    const now = Date.now();
    for (const [id, session] of this.sessions.entries()) {
      if (session.expiresAt <= now || session.status === "consumed") {
        this.userCodeMap.delete(session.userCode);
        this.sessions.delete(id);
      }
    }
  }

  /**
   * Step 1: Extension starts device code authorization.
   */
  public createSession(
    codeChallenge: string,
    clientName = "KuraCode Extension"
  ): {
    deviceSessionId: string;
    userCode: string;
    expiresIn: number;
    interval: number;
  } {
    this.purgeExpired();

    if (!codeChallenge || typeof codeChallenge !== "string" || codeChallenge.length < 20) {
      throw new Error("Invalid code_challenge for PKCE verification");
    }

    const deviceSessionId = randomBytes(24).toString("hex");
    let userCode = generateUserCode();
    // Ensure uniqueness
    while (this.userCodeMap.has(userCode)) {
      userCode = generateUserCode();
    }

    const now = Date.now();
    const expiresIn = 600; // 10 minutes in seconds

    const session: DeviceSession = {
      deviceSessionId,
      userCode,
      codeChallenge,
      clientName,
      status: "pending",
      createdAt: now,
      expiresAt: now + expiresIn * 1000,
      failedAttempts: 0,
    };

    this.sessions.set(deviceSessionId, session);
    this.userCodeMap.set(userCode, deviceSessionId);

    return {
      deviceSessionId,
      userCode,
      expiresIn,
      interval: 3,
    };
  }

  /**
   * Step 2: Web app inspects session by user code.
   */
  public getSessionByUserCode(userCode: string): {
    valid: boolean;
    userCode: string;
    clientName?: string;
    expired: boolean;
    status: string;
  } {
    const normalized = userCode.trim().toUpperCase();
    const sessionId = this.userCodeMap.get(normalized);
    if (!sessionId) {
      return { valid: false, userCode: normalized, expired: true, status: "not_found" };
    }

    const session = this.sessions.get(sessionId);
    if (!session) {
      return { valid: false, userCode: normalized, expired: true, status: "not_found" };
    }

    const isExpired = session.expiresAt <= Date.now();
    return {
      valid: !isExpired && session.status === "pending",
      userCode: normalized,
      clientName: session.clientName,
      expired: isExpired,
      status: isExpired ? "expired" : session.status,
    };
  }

  /**
   * Step 3: User approves or denies the device authorization request on web.
   */
  public approveSession(
    userCode: string,
    approve: boolean,
    user?: { id: string; email: string; name: string; provider: string }
  ): { success: boolean; status: string; error?: string } {
    const normalized = userCode.trim().toUpperCase();
    const sessionId = this.userCodeMap.get(normalized);
    if (!sessionId) {
      return { success: false, status: "not_found", error: "Device code not found or expired" };
    }

    const session = this.sessions.get(sessionId);
    if (!session) {
      return { success: false, status: "not_found", error: "Device session not found" };
    }

    if (session.expiresAt <= Date.now()) {
      return { success: false, status: "expired", error: "Device authorization session has expired" };
    }

    if (session.status !== "pending") {
      return { success: false, status: session.status, error: `Session already ${session.status}` };
    }

    if (!approve) {
      session.status = "denied";
      return { success: true, status: "denied" };
    }

    if (!user || !user.email) {
      return { success: false, status: "invalid_user", error: "Valid authenticated user required to approve" };
    }

    session.status = "approved";
    session.user = {
      id: user.id,
      email: user.email,
      name: user.name || user.email.split("@")[0],
      provider: user.provider || "oauth",
    };

    // Issue tokens
    session.sessionTokens = {
      accessToken: `kura_at_${randomBytes(24).toString("hex")}`,
      refreshToken: `kura_rt_${randomBytes(32).toString("hex")}`,
      expiresAt: Date.now() + 3600 * 1000, // 1 hour
    };

    return { success: true, status: "approved" };
  }

  /**
   * Step 4: Extension polls for token with PKCE verifier.
   */
  public exchangeToken(
    deviceSessionId: string,
    codeVerifier: string
  ): {
    status: "success" | "pending" | "denied" | "expired" | "invalid_grant" | "rate_limited";
    error?: string;
    session?: {
      accessToken: string;
      refreshToken: string;
      expiresAt: number;
      deviceId: string;
      user: {
        id: string;
        email: string;
        name: string;
        provider: string;
      };
      entitlements: {
        plan: "free" | "pro" | "team";
        maxSyncedSnippets: number;
        cloudSync: boolean;
      };
    };
  } {
    const session = this.sessions.get(deviceSessionId);
    if (!session) {
      return { status: "invalid_grant", error: "Invalid device session ID" };
    }

    if (session.failedAttempts >= 5) {
      return { status: "rate_limited", error: "Too many failed verification attempts" };
    }

    if (session.expiresAt <= Date.now()) {
      session.status = "expired";
      return { status: "expired", error: "Device authorization code has expired" };
    }

    if (session.status === "pending") {
      return { status: "pending", error: "authorization_pending" };
    }

    if (session.status === "denied") {
      return { status: "denied", error: "access_denied" };
    }

    if (session.status === "consumed") {
      return { status: "invalid_grant", error: "Session token already exchanged" };
    }

    if (session.status !== "approved" || !session.sessionTokens || !session.user) {
      return { status: "invalid_grant", error: "Session is not approved" };
    }

    // Verify PKCE codeVerifier against stored codeChallenge using SHA-256
    const calculatedChallenge = base64Url(
      createHash("sha256").update(Buffer.from(codeVerifier, "utf-8")).digest()
    );

    const challengeBuf = Buffer.from(session.codeChallenge, "utf-8");
    const calculatedBuf = Buffer.from(calculatedChallenge, "utf-8");

    let isMatch = false;
    if (challengeBuf.length === calculatedBuf.length) {
      isMatch = timingSafeEqual(challengeBuf, calculatedBuf);
    }

    if (!isMatch) {
      session.failedAttempts += 1;
      return { status: "invalid_grant", error: "PKCE verification mismatch (invalid code_verifier)" };
    }

    // Mark as consumed immediately (single-use token grant)
    session.status = "consumed";

    return {
      status: "success",
      session: {
        accessToken: session.sessionTokens.accessToken,
        refreshToken: session.sessionTokens.refreshToken,
        expiresAt: session.sessionTokens.expiresAt,
        deviceId: `dev_${deviceSessionId.slice(0, 8)}`,
        user: session.user,
        entitlements: {
          plan: "free",
          maxSyncedSnippets: 50,
          cloudSync: true,
        },
      },
    };
  }
}

