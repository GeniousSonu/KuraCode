import { describe, it, expect } from "vitest";
import { isAllowedCorsOrigin } from "../src/redirect-uris.ts";

describe("CORS Origin Validation (FIX-NETFAIL-001)", () => {
  it("allows configured web application origins", () => {
    expect(isAllowedCorsOrigin("https://app.genioussonu.me")).toBe(true);
    expect(isAllowedCorsOrigin("https://kuracode-web.vercel.app")).toBe(true);
  });

  it("allows localhost origins for development and CI", () => {
    expect(isAllowedCorsOrigin("http://localhost:5173")).toBe(true);
    expect(isAllowedCorsOrigin("http://localhost:3000")).toBe(true);
    expect(isAllowedCorsOrigin("http://127.0.0.1:8080")).toBe(true);
  });

  it("allows valid Chrome extension origins", () => {
    expect(isAllowedCorsOrigin("chrome-extension://kmbodbaepkmhfeohkbfbkpmnnjfkknmg")).toBe(true);
    expect(isAllowedCorsOrigin("chrome-extension://abcdefghijklmnopabcdefghijklmnop")).toBe(true);
  });

  it("allows valid Firefox extension origins with dynamic UUIDs", () => {
    expect(isAllowedCorsOrigin("moz-extension://76c49c7a-562b-4265-a0f1-4dfecbf81e58")).toBe(true);
    expect(isAllowedCorsOrigin("moz-extension://12345678-1234-1234-1234-123456789abc")).toBe(true);
  });

  it("rejects unauthorized third-party origins", () => {
    expect(isAllowedCorsOrigin("https://malicious-site.example.com")).toBe(false);
    expect(isAllowedCorsOrigin("https://attacker.com")).toBe(false);
    expect(isAllowedCorsOrigin("chrome-extension://invalid-short-id")).toBe(false);
    expect(isAllowedCorsOrigin("moz-extension://invalid-uuid")).toBe(false);
    expect(isAllowedCorsOrigin(undefined)).toBe(false);
    expect(isAllowedCorsOrigin("")).toBe(false);
  });
});
