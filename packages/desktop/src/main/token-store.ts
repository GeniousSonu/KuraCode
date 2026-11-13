import { safeStorage } from "electron";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { app } from "electron";

export interface StoredSession {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    email: string;
    tier: "free" | "pro";
  };
  expiresAt: number;
}

export class DesktopTokenStore {
  private filePath: string;
  private fallbackKey: Buffer;

  constructor(customPath?: string) {
    if (customPath) {
      this.filePath = customPath;
    } else {
      const userData = app?.getPath ? app.getPath("userData") : path.join(process.cwd(), ".cache", "kuracode-desktop");
      fs.mkdirSync(userData, { recursive: true });
      this.filePath = path.join(userData, "session.enc");
    }

    // Derive deterministic local machine key for fallback if safeStorage is unavailable in test environment
    const machineId = `${process.env.COMPUTERNAME || process.env.HOSTNAME || "kura-local"}-${process.env.USERNAME || process.env.USER || "user"}`;
    this.fallbackKey = crypto.createHash("sha256").update(machineId).digest();
  }

  saveSession(session: StoredSession): void {
    const raw = JSON.stringify(session);
    if (safeStorage && safeStorage.isEncryptionAvailable()) {
      const encrypted = safeStorage.encryptString(raw);
      fs.writeFileSync(this.filePath, encrypted);
    } else {
      // Local fallback encryption using AES-256-GCM
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv("aes-256-gcm", this.fallbackKey, iv);
      const enc = Buffer.concat([cipher.update(raw, "utf8"), cipher.final()]);
      const tag = cipher.getAuthTag();
      const payload = Buffer.concat([iv, tag, enc]);
      fs.writeFileSync(this.filePath, payload);
    }
  }

  loadSession(): StoredSession | null {
    if (!fs.existsSync(this.filePath)) return null;

    try {
      const buf = fs.readFileSync(this.filePath);
      if (safeStorage && safeStorage.isEncryptionAvailable()) {
        const decrypted = safeStorage.decryptString(buf);
        return JSON.parse(decrypted) as StoredSession;
      } else {
        if (buf.length < 28) return null; // 12 iv + 16 tag
        const iv = buf.subarray(0, 12);
        const tag = buf.subarray(12, 28);
        const ciphertext = buf.subarray(28);
        const decipher = crypto.createDecipheriv("aes-256-gcm", this.fallbackKey, iv);
        decipher.setAuthTag(tag);
        const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
        return JSON.parse(decrypted.toString("utf8")) as StoredSession;
      }
    } catch {
      return null;
    }
  }

  clearSession(): void {
    if (fs.existsSync(this.filePath)) {
      fs.unlinkSync(this.filePath);
    }
  }
}
