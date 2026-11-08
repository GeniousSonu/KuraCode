import type { ICaptchaVerifier, CaptchaVerificationResult } from "./interface.ts";
import type { HealthCheckResult } from "../common/types.ts";
import { createChallenge, verifySolution } from "altcha-lib/v1";

export interface AltchaConfig {
  hmacKey?: string;
  maxnumber?: number;
}

export class AltchaCaptchaAdapter implements ICaptchaVerifier {
  private config: AltchaConfig;

  constructor(config: AltchaConfig) {
    this.config = config;
  }

  public async createChallenge(expiresInMinutes = 10) {
    if (!this.config.hmacKey) {
      throw new Error("Altcha HMAC key is not configured.");
    }
    const expires = new Date(Date.now() + expiresInMinutes * 60 * 1000);
    return createChallenge({
      hmacKey: this.config.hmacKey,
      maxnumber: this.config.maxnumber || 10000,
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
      let payload: any = token;
      if (typeof token === "string") {
        const trimmed = token.trim();
        if (trimmed.startsWith("{")) {
          payload = JSON.parse(trimmed);
        } else {
          payload = trimmed;
        }
      }
      const valid = await verifySolution(payload, this.config.hmacKey, true);
      return {
        success: valid,
        challengeTs: new Date().toISOString(),
        errorCodes: valid ? undefined : ["invalid_solution"],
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
