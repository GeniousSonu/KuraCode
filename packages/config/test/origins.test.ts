import { describe, it, expect } from "vitest";
import { isAllowedDeviceAuthOrigin, isAllowedFirstPartyOrigin } from "../src/origins.ts";

describe("who may call the API from a browser", () => {
  it("allows configured web application origins", () => {
    expect(isAllowedDeviceAuthOrigin("https://kuracode.wefik.world")).toBe(true);
    expect(isAllowedDeviceAuthOrigin("https://app.genioussonu.me")).toBe(true);
    expect(isAllowedDeviceAuthOrigin("https://kuracode-git-main-wefik-plugin.vercel.app")).toBe(true);
  });

  it("allows localhost origins for development and CI", () => {
    expect(isAllowedDeviceAuthOrigin("http://localhost:5173")).toBe(true);
    expect(isAllowedDeviceAuthOrigin("http://localhost:3000")).toBe(true);
    expect(isAllowedDeviceAuthOrigin("http://127.0.0.1:8080")).toBe(true);
  });

  it("allows valid Chrome extension origins for device auth", () => {
    expect(isAllowedDeviceAuthOrigin("chrome-extension://kmbodbaepkmhfeohkbfbkpmnnjfkknmg")).toBe(true);
    expect(isAllowedDeviceAuthOrigin("chrome-extension://abcdefghijklmnopabcdefghijklmnop")).toBe(true);
  });

  it("allows valid Firefox extension origins with dynamic UUIDs for device auth", () => {
    expect(isAllowedDeviceAuthOrigin("moz-extension://76c49c7a-562b-4265-a0f1-4dfecbf81e58")).toBe(true);
    expect(isAllowedDeviceAuthOrigin("moz-extension://12345678-1234-1234-1234-123456789abc")).toBe(true);
  });

  it("strictly restricts first-party authenticated routes from extension origins", () => {
    expect(isAllowedFirstPartyOrigin("https://kuracode.wefik.world")).toBe(true);
    expect(isAllowedFirstPartyOrigin("https://app.genioussonu.me")).toBe(true);
    expect(isAllowedFirstPartyOrigin("http://localhost:5173")).toBe(true);
    // Extensions and random websites MUST NOT be allowed on first-party authenticated routes
    expect(isAllowedFirstPartyOrigin("chrome-extension://abcdefghijklmnopabcdefghijklmnop")).toBe(false);
    expect(isAllowedFirstPartyOrigin("moz-extension://76c49c7a-562b-4265-a0f1-4dfecbf81e58")).toBe(false);
    expect(isAllowedFirstPartyOrigin("https://evil-tracker.com")).toBe(false);
    // A domain we don't own, so somebody else could register it.
    expect(isAllowedFirstPartyOrigin("https://kuracode.app")).toBe(false);
    // Anybody can have a project with these names at Vercel.
    expect(isAllowedFirstPartyOrigin("https://kuracode.vercel.app")).toBe(false);
    expect(isAllowedFirstPartyOrigin("https://kuracode-web.vercel.app")).toBe(false);
    expect(isAllowedFirstPartyOrigin("https://wefik.world")).toBe(false);
  });

  it("rejects unauthorized third-party origins on device auth endpoints", () => {
    expect(isAllowedDeviceAuthOrigin("https://malicious-site.example.com")).toBe(false);
    expect(isAllowedDeviceAuthOrigin("https://attacker.com")).toBe(false);
    expect(isAllowedDeviceAuthOrigin("chrome-extension://invalid-short-id")).toBe(false);
    expect(isAllowedDeviceAuthOrigin("moz-extension://invalid-uuid")).toBe(false);
    expect(isAllowedDeviceAuthOrigin(undefined)).toBe(false);
    expect(isAllowedDeviceAuthOrigin("")).toBe(false);
  });
});
