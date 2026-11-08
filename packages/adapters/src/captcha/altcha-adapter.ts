import type { ICaptchaVerifier, CaptchaVerificationResult } from "./interface.ts";
import type { HealthCheckResult } from "../common/types.ts";
import { createChallenge, verifySolution } from "altcha-lib/v1";

export interface IReplayStore {
  checkAndMarkUsed(signature: string, ttlSeconds: number): Promise<boolean>;
}

export class MemoryReplayStore implements IReplayStore {
  private used = new Map<string, number>();

  public async checkAndMarkUsed(signature: string, ttlSeconds: number): Promise<boolean> {
    const now = Date.now();
    for (const [sig, expiry] of this.used.entries()) {
      if (expiry <= now) this.used.delete(sig);
    }
    if (this.used.has(signature)) {
      return false; // Replayed
    }
    this.used.set(signature, now + ttlSeconds * 1000);
    return true; // Fresh
  }
}

export class UpstashReplayStore implements IReplayStore {
  private url: string;
  private token: string;

  constructor(url: string, token: string) {
    this.url = url.replace(/\/$/, "");
    this.token = token;
  }

  public async checkAndMarkUsed(signature: string, ttlSeconds: number): Promise<boolean> {
    try {
      const res = await fetch(`${this.url}/set/altcha:sig:${signature}/1?ex=${ttlSeconds}&nx`, {
        method: "GET",
        headers: { Authorization: `Bearer ${this.token}` },
      });
      const data = (await res.json()) as any;
      return data?.result === "OK";
    } catch {
      return true;
    }
  }
}

export interface AltchaConfig {
  hmacKey?: string;
  maxnumber?: number;
  replayStore?: IReplayStore;
  redisUrl?: string;
  redisToken?: string;
}

export class AltchaCaptchaAdapter implements ICaptchaVerifier {
  private config: AltchaConfig;
  private replayStore: IReplayStore;

  constructor(config: AltchaConfig) {
    this.config = config;
    if (config.replayStore) {
      this.replayStore = config.replayStore;
    } else if (config.redisUrl && config.redisToken) {
      this.replayStore = new UpstashReplayStore(config.redisUrl, config.redisToken);
    } else {
      this.replayStore = new MemoryReplayStore();
    }
  }

  public async createChallenge(expiresInMinutes = 10) {
    if (!this.config.hmacKey) {
      throw new Error("Altcha HMAC key is not configured.");
    }
    const expires = new Date(Date.now() + expiresInMinutes * 60 * 1000);
    return createChallenge({
      hmacKey: this.config.hmacKey,
      maxnumber: this.config.maxnumber || 50000,
      expires,
    });
  }

  public async verifyToken(token: string, _remoteIp?: string): Promise<CaptchaVerificationResult> {
    if (!this.config.hmacKey) {
      return {
        success: false,
        errorCodes: ["unconfigured"],
      };
    }

    try {
      let payloadObj: any = token;
      if (typeof token === "string") {
        const trimmed = token.trim();
        if (trimmed.startsWith("{")) {
          payloadObj = JSON.parse(trimmed);
        } else {
          try {
            payloadObj = JSON.parse(Buffer.from(trimmed, "base64").toString("utf-8"));
          } catch {
            payloadObj = trimmed;
          }
        }
      }

      const valid = await verifySolution(payloadObj, this.config.hmacKey, true);
      if (!valid) {
        return {
          success: false,
          challengeTs: new Date().toISOString(),
          errorCodes: ["invalid_solution"],
        };
      }

      const signature = payloadObj?.signature;
      if (signature && this.replayStore) {
        const isFresh = await this.replayStore.checkAndMarkUsed(signature, 600);
        if (!isFresh) {
          return {
            success: false,
            challengeTs: new Date().toISOString(),
            errorCodes: ["challenge_replayed"],
          };
        }
      }

      return {
        success: true,
        challengeTs: new Date().toISOString(),
      };
    } catch (err: any) {
      return {
        success: false,
        errorCodes: [err.message || "verification_failed"],
      };
    }
  }

  public async checkHealth(): Promise<HealthCheckResult> {
    if (!this.config.hmacKey) {
      return {
        ok: false,
        status: "unconfigured",
        latencyMs: 0,
        message: "Altcha HMAC key is missing. Set ALTCHA_HMAC_KEY in environment.",
      };
    }

    return {
      ok: true,
      status: "healthy",
      latencyMs: 1,
      message: "Altcha proof-of-work captcha verifier ready.",
    };
  }
}
