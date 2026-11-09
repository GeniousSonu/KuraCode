import { describe, it, expect } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";

describe("HOTFIX-AUTH-001 & GOLIVE-001: Fail-Closed Auth & Zero-Mock Enforcement", () => {
  const libraryPath = path.resolve(__dirname, "../src/shared/library.ts");
  const libraryContent = fs.readFileSync(libraryPath, "utf-8");

  it("REGRESSION: library.ts must NOT contain hardcoded dev@kuracode.app or fake toast", () => {
    expect(libraryContent).not.toContain("dev@kuracode.app");
    expect(libraryContent).not.toContain("sarah@kuracode.app");
    expect(libraryContent).not.toContain("Signed in as dev@kuracode.app");
  });

  it("REGRESSION: library.ts must not hardcode plan labels (e.g. Free Tier) without server entitlement", () => {
    expect(libraryContent).not.toContain("• Free Tier");
  });

  it("FAIL-CLOSED: Default workspaces must not inject mock users or members", () => {
    // Default workspace if created should have empty members or owner marked as local user
    expect(libraryContent).not.toContain('email: "dev@kuracode.app"');
  });
});

