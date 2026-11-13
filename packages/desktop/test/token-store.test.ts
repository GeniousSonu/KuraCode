import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { DesktopTokenStore, type StoredSession } from "../src/main/token-store.js";

describe("DesktopTokenStore", () => {
  let tmpDir: string;
  let sessionPath: string;
  let store: DesktopTokenStore;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kura-tokens-test-"));
    sessionPath = path.join(tmpDir, "session.enc");
    store = new DesktopTokenStore(sessionPath);
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("returns null when no session file exists", () => {
    expect(store.loadSession()).toBeNull();
  });

  it("encrypts, saves and decrypts a user session", () => {
    const session: StoredSession = {
      accessToken: "mock_access_jwt_12345",
      refreshToken: "mock_refresh_token_abcde",
      user: {
        id: "usr_desktop_test",
        email: "test@genioussonu.me",
        tier: "free",
      },
      expiresAt: Date.now() + 3600 * 1000,
    };

    store.saveSession(session);
    expect(fs.existsSync(sessionPath)).toBe(true);

    // Verify raw file content is encrypted and NOT plaintext
    const rawContent = fs.readFileSync(sessionPath, "utf8");
    expect(rawContent).not.toContain("mock_access_jwt_12345");
    expect(rawContent).not.toContain("test@genioussonu.me");

    // Decrypt and verify
    const loaded = store.loadSession();
    expect(loaded).not.toBeNull();
    expect(loaded?.accessToken).toBe(session.accessToken);
    expect(loaded?.user.email).toBe("test@genioussonu.me");
    expect(loaded?.user.tier).toBe("free");
  });

  it("clears session file cleanly", () => {
    const session: StoredSession = {
      accessToken: "jwt",
      refreshToken: "refresh",
      user: { id: "u1", email: "u@test.com", tier: "pro" },
      expiresAt: Date.now() + 1000,
    };

    store.saveSession(session);
    expect(fs.existsSync(sessionPath)).toBe(true);

    store.clearSession();
    expect(fs.existsSync(sessionPath)).toBe(false);
    expect(store.loadSession()).toBeNull();
  });

  it("returns null safely if encrypted file is corrupted or tampered", () => {
    fs.writeFileSync(sessionPath, Buffer.from("invalid-corrupted-bytes-payload"));
    const loaded = store.loadSession();
    expect(loaded).toBeNull();
  });
});
