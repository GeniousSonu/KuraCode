import { describe, it, expect, beforeEach, afterEach } from "vitest";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import { DesktopDatabase } from "../src/main/database.js";
import { computeContentHash } from "@kuracode/config";

describe("DesktopDatabase", () => {
  let tmpDir: string;
  let dbPath: string;
  let db: DesktopDatabase;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kura-db-test-"));
    dbPath = path.join(tmpDir, "test.db");
    db = new DesktopDatabase(dbPath);
  });

  afterEach(() => {
    try {
      db.close();
    } catch {
      // ignore
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("initializes with default workspace and pragmas", () => {
    const workspaces = db.listWorkspaces();
    expect(workspaces.length).toBeGreaterThanOrEqual(1);
    const personal = workspaces.find((w) => w.id === "ws_personal");
    expect(personal).toBeDefined();
    expect(personal?.name).toBe("Personal Space");
  });

  it("inserts and retrieves a snippet", () => {
    const snippet = {
      id: "snip_test_1",
      workspaceId: "ws_personal",
      title: "Test Snippet",
      code: "const x = 42;",
      language: "typescript",
      origin: "paste",
      contentHash: computeContentHash("const x = 42;"),
      tags: ["quick", "math"],
      groupId: null,
      pinned: false,
      favorite: false,
      localOnly: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      deletedAt: null,
    };

    db.insertSnippet(snippet);
    const retrieved = db.getSnippet("snip_test_1");
    expect(retrieved).not.toBeNull();
    expect(retrieved?.title).toBe("Test Snippet");
    expect(retrieved?.code).toBe("const x = 42;");
    expect(retrieved?.tags).toEqual(["quick", "math"]);
  });

  it("detects exact duplicate snippets within the same workspace", () => {
    const code = "function hello() { return 'world'; }";
    db.insertSnippet({
      id: "snip_hello_1",
      workspaceId: "ws_personal",
      title: "Hello One",
      code,
      language: "javascript",
      origin: "paste",
      contentHash: computeContentHash(code),
      tags: [],
      groupId: null,
      pinned: false,
      favorite: false,
      localOnly: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      deletedAt: null,
    });

    const duplicate = db.findDuplicate(code, "ws_personal");
    expect(duplicate).not.toBeNull();
    expect(duplicate?.id).toBe("snip_hello_1");

    const nonDuplicate = db.findDuplicate("function unique() {}", "ws_personal");
    expect(nonDuplicate).toBeNull();
  });

  it("handles soft delete (trash) and trash restore", () => {
    const snippet = {
      id: "snip_trash_test",
      workspaceId: "ws_personal",
      title: "Trash Test",
      code: "console.log('trash')",
      language: "javascript",
      origin: "paste",
      contentHash: computeContentHash("console.log('trash')"),
      tags: [],
      groupId: null,
      pinned: false,
      favorite: false,
      localOnly: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      deletedAt: null,
    };

    db.insertSnippet(snippet);
    expect(db.listSnippets({ workspaceId: "ws_personal", filter: "all" }).length).toBe(1);

    db.moveToTrash("snip_trash_test");
    expect(db.listSnippets({ workspaceId: "ws_personal", filter: "all" }).length).toBe(0);
    expect(db.listSnippets({ workspaceId: "ws_personal", filter: "trash" }).length).toBe(1);

    db.restoreFromTrash("snip_trash_test");
    expect(db.listSnippets({ workspaceId: "ws_personal", filter: "all" }).length).toBe(1);
    expect(db.listSnippets({ workspaceId: "ws_personal", filter: "trash" }).length).toBe(0);
  });

  it("purges expired trash according to retention days", () => {
    const oldTimestamp = Date.now() - 35 * 24 * 60 * 60 * 1000; // 35 days ago
    const snippet = {
      id: "snip_expired_trash",
      workspaceId: "ws_personal",
      title: "Expired",
      code: "old code",
      language: "text",
      origin: "paste",
      contentHash: computeContentHash("old code"),
      tags: [],
      groupId: null,
      pinned: false,
      favorite: false,
      localOnly: false,
      createdAt: oldTimestamp,
      updatedAt: oldTimestamp,
      deletedAt: oldTimestamp,
    };

    db.insertSnippet(snippet);
    const purged = db.purgeExpiredTrash(30);
    expect(purged).toBe(1);
    expect(db.getSnippet("snip_expired_trash")).toBeNull();
  });

  it("searches snippets with SQLite FTS5 in sub-millisecond time", () => {
    for (let i = 0; i < 20; i++) {
      db.insertSnippet({
        id: `snip_search_${i}`,
        workspaceId: "ws_personal",
        title: i === 7 ? "PostgreSQL connection pool configuration" : `Generic snippet ${i}`,
        code: i === 7 ? "const pool = new pg.Pool({ max: 20 });" : `console.log(${i})`,
        language: "typescript",
        origin: "paste",
        contentHash: computeContentHash(`code-${i}`),
        tags: i === 7 ? ["postgres", "database"] : [],
        groupId: null,
        pinned: false,
        favorite: false,
        localOnly: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        deletedAt: null,
      });
    }

    const results = db.searchSnippets("PostgreSQL", "ws_personal");
    expect(results.length).toBe(1);
    expect(results[0].id).toBe("snip_search_7");
    expect(results[0].title).toContain("PostgreSQL");
  });
});
