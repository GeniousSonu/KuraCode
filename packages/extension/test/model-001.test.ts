import { describe, expect, it, beforeEach, vi } from "vitest";
import { computeContentHash, findDuplicateInWorkspace, normalizeContentForHash } from "../src/shared/hash";
import { migrateClipboardItemsToSnippets } from "../src/shared/migration-model-001";
import { makeSnippet, moveToTrash, restoreFromTrash, listTrash, emptyTrash, purgeExpiredTrash, permanentDeleteSnippet, saveSnippet, listSnippets } from "../src/shared/storage";
import { SyncEngine } from "../src/shared/sync-engine";
import { HybridLogicalClock } from "../src/shared/hlc";
import type { Snippet } from "../src/shared/types";
import type { ClipboardItem } from "../src/shared/clipboard-hub";

describe("TASK MODEL-001: Unified Snippet Model, Duplicate Detection & Trash", () => {
  let mockStore: Record<string, unknown> = {};

  beforeEach(() => {
    mockStore = {};
    (globalThis as any).chrome = {
      storage: {
        local: {
          get: vi.fn(async (key: string) => ({ [key]: mockStore[key] })),
          set: vi.fn(async (items: Record<string, unknown>) => {
            Object.assign(mockStore, items);
          }),
        },
      },
    };
  });

  describe("1. Deterministic Content Hashing & Normalization (DUP-1)", () => {
    it("normalizes CRLF to LF and trims trailing line whitespace without affecting indentation", () => {
      const input = "  function test() {  \r\n    return 42;  \r\n  }  ";
      const normalized = normalizeContentForHash(input);
      expect(normalized).toBe("  function test() {\n    return 42;\n  }");
    });

    it("produces identical hashes for identical code with different line endings or trailing spaces", () => {
      const code1 = "const a = 1;\r\nconst b = 2;  \r\n";
      const code2 = "const a = 1;\nconst b = 2;\n";
      const hash1 = computeContentHash(code1);
      const hash2 = computeContentHash(code2);
      expect(hash1).toMatch(/^h_[a-f0-9]{16}$/);
      expect(hash1).toBe(hash2);
    });

    it("produces distinct hashes for different code content", () => {
      const hashA = computeContentHash("console.log('hello');");
      const hashB = computeContentHash("console.log('world');");
      expect(hashA).not.toBe(hashB);
    });

    it("returns 'h_empty' for empty or whitespace-only strings", () => {
      expect(computeContentHash("")).toBe("h_empty");
      expect(computeContentHash("   \r\n  \t  ")).toBe("h_empty");
    });
  });

  describe("2. Duplicate Detection in Workspace (DUP-1, DUP-2)", () => {
    const snip1: Snippet = makeSnippet({
      title: "Fetch Helper",
      code: "async function fetchUser(id: string) {\n  return fetch(`/api/user/${id}`);\n}",
      raw: "async function fetchUser...",
      language: "typescript",
      workspaceId: "ws_alpha",
    });

    const snip2: Snippet = makeSnippet({
      title: "Another Function",
      code: "function compute() { return 100; }",
      raw: "function compute...",
      language: "typescript",
      workspaceId: "ws_beta",
    });

    it("finds duplicate snippet with identical normalized content in the target workspace", () => {
      const searchCode = "async function fetchUser(id: string) {  \r\n  return fetch(`/api/user/${id}`);\r\n}\r\n";
      const dup = findDuplicateInWorkspace(searchCode, "ws_alpha", [snip1, snip2]);
      expect(dup).toBeDefined();
      expect(dup?.id).toBe(snip1.id);
    });

    it("does not report duplicates across different workspaces (tenant isolation)", () => {
      const searchCode = "async function fetchUser(id: string) {\n  return fetch(`/api/user/${id}`);\n}";
      const dup = findDuplicateInWorkspace(searchCode, "ws_beta", [snip1, snip2]);
      expect(dup).toBeUndefined();
    });

    it("ignores soft-deleted snippets in Trash during duplicate search", () => {
      const deletedSnip: Snippet = {
        ...snip1,
        deletedAt: Date.now() - 1000,
      };
      const dup = findDuplicateInWorkspace(snip1.code, "ws_alpha", [deletedSnip, snip2]);
      expect(dup).toBeUndefined();
    });
  });

  describe("3. One-Time Legacy Clipboard Migration (MIG-1)", () => {
    it("migrates unexpired active clipboard items into snippets", () => {
      const now = Date.now();
      const rawClips: ClipboardItem[] = [
        {
          id: "clip_1",
          text: "export const API_BASE = 'https://api.example.com';",
          capturedAt: now - 3600000,
          expiresAt: now + 86400000,
          pinned: false,
          hasSecret: false,
          charCount: 50,
          sourceDomain: "github.com",
        },
      ];

      const res = migrateClipboardItemsToSnippets(rawClips, [], "ws_1", 500);
      expect(res.migratedCount).toBe(1);
      expect(res.allSnippets).toHaveLength(1);
      expect(res.allSnippets[0].code).toBe(rawClips[0].text);
      expect(res.allSnippets[0].origin).toBe("paste");
      expect(res.notice).toContain("items from your old clipboard history are now in Snippets (Unsorted)");
    });

    it("discards expired unpinned items but migrates expired pinned items", () => {
      const now = Date.now();
      const rawClips: ClipboardItem[] = [
        {
          id: "clip_expired_unpinned",
          text: "old temp snippet",
          capturedAt: now - 90000000,
          expiresAt: now - 1000,
          pinned: false,
          hasSecret: false,
          charCount: 16,
        },
        {
          id: "clip_expired_pinned",
          text: "important pinned snippet kept forever",
          capturedAt: now - 90000000,
          expiresAt: now - 1000,
          pinned: true,
          hasSecret: false,
          charCount: 37,
        },
      ];

      const res = migrateClipboardItemsToSnippets(rawClips, [], "ws_1", 500);
      expect(res.migratedCount).toBe(1);
      expect(res.allSnippets[0].code).toBe("important pinned snippet kept forever");
      expect(res.allSnippets[0].pinned).toBe(true);
    });

    it("flags secret-bearing items as localOnly with warning badge", () => {
      const now = Date.now();
      const rawClips: ClipboardItem[] = [
        {
          id: "clip_secret",
          text: "MOCK_SECRET_PAYLOAD_FOR_TESTING_ONLY",
          capturedAt: now,
          expiresAt: now + 3600000,
          pinned: false,
          hasSecret: true,
          secretTypes: ["AWS Access Key"],
          charCount: 20,
        },
      ];

      const res = migrateClipboardItemsToSnippets(rawClips, [], null, 500);
      expect(res.migratedCount).toBe(1);
      expect(res.allSnippets[0].localOnly).toBe(true);
      expect(res.allSnippets[0].hasSecretWarning).toBe(true);
      expect(res.notice).toContain("marked local-only for security");
    });

    it("respects plan limits and caps synced migration count", () => {
      const now = Date.now();
      const rawClips: ClipboardItem[] = Array.from({ length: 10 }, (_, i) => ({
        id: `clip_${i}`,
        text: `snippet number ${i}`,
        capturedAt: now,
        expiresAt: now + 3600000,
        pinned: false,
        hasSecret: false,
        charCount: 16,
      }));

      const res = migrateClipboardItemsToSnippets(rawClips, [], null, 5);
      expect(res.migratedCount).toBe(10);
      expect(res.allSnippets.filter((s) => !s.localOnly)).toHaveLength(5);
      expect(res.allSnippets.filter((s) => s.localOnly)).toHaveLength(5);
    });

    it("is completely idempotent when run multiple times", () => {
      const now = Date.now();
      const rawClips: ClipboardItem[] = [
        {
          id: "clip_idemp",
          text: "idempotent test code",
          capturedAt: now,
          expiresAt: now + 3600000,
          pinned: false,
          hasSecret: false,
          charCount: 20,
        },
      ];

      const res1 = migrateClipboardItemsToSnippets(rawClips, [], "ws_test", 500);
      expect(res1.migratedCount).toBe(1);

      // Second run passing existing snippets
      const res2 = migrateClipboardItemsToSnippets(rawClips, res1.allSnippets, "ws_test", 500);
      expect(res2.migratedCount).toBe(0);
      expect(res2.allSnippets).toHaveLength(1);
    });
  });

  describe("4. Trash Soft-Delete, Retention & Auto-Purge (TRASH-1)", () => {
    it("soft-deletes snippet to trash, keeping it out of active list", async () => {
      const snip = makeSnippet({
        title: "To Be Trashed",
        code: "const trashed = true;",
        language: "javascript",
        workspaceId: "ws_trash_test",
      });
      await saveSnippet(snip);

      let active = await listSnippets("ws_trash_test");
      expect(active).toHaveLength(1);

      await moveToTrash(snip.id);

      active = await listSnippets("ws_trash_test");
      expect(active).toHaveLength(0);

      const trash = await listTrash("ws_trash_test");
      expect(trash).toHaveLength(1);
      expect(trash[0].id).toBe(snip.id);
      expect(trash[0].deletedAt).toBeDefined();
    });

    it("restores snippet from trash back to active list", async () => {
      const snip = makeSnippet({
        title: "Restorable",
        code: "const restoreMe = true;",
        language: "javascript",
        workspaceId: "ws_restore_test",
      });
      await saveSnippet(snip);
      await moveToTrash(snip.id);

      expect(await listSnippets("ws_restore_test")).toHaveLength(0);
      expect(await listTrash("ws_restore_test")).toHaveLength(1);

      await restoreFromTrash(snip.id);

      expect(await listSnippets("ws_restore_test")).toHaveLength(1);
      expect(await listTrash("ws_restore_test")).toHaveLength(0);
    });

    it("purges expired trash items past retention window", async () => {
      const oldTime = Date.now() - 35 * 86400 * 1000; // 35 days ago
      const recentTime = Date.now() - 5 * 86400 * 1000; // 5 days ago

      const oldSnip: Snippet = {
        ...makeSnippet({ title: "Old Trashed", code: "old code" }),
        deletedAt: oldTime,
      };
      const recentSnip: Snippet = {
        ...makeSnippet({ title: "Recent Trashed", code: "recent code" }),
        deletedAt: recentTime,
      };

      await saveSnippet(oldSnip);
      await saveSnippet(recentSnip);

      expect(await listTrash(null)).toHaveLength(2);

      // Purge with default 30-day retention
      const purgedCount = await purgeExpiredTrash(30);
      expect(purgedCount).toBe(1);

      const remainingTrash = await listTrash(null);
      expect(remainingTrash).toHaveLength(1);
      expect(remainingTrash[0].id).toBe(recentSnip.id);
    });

    it("permanently deletes an item from trash", async () => {
      const snip = makeSnippet({ title: "To Erase", code: "bye" });
      await saveSnippet(snip);
      await moveToTrash(snip.id);

      expect(await listTrash(null)).toHaveLength(1);

      await permanentDeleteSnippet(snip.id);
      expect(await listTrash(null)).toHaveLength(0);
    });

    it("empties entire trash for a workspace", async () => {
      const s1 = makeSnippet({ title: "S1", code: "1", workspaceId: "ws_bulk" });
      const s2 = makeSnippet({ title: "S2", code: "2", workspaceId: "ws_bulk" });
      await saveSnippet(s1);
      await saveSnippet(s2);
      await moveToTrash(s1.id);
      await moveToTrash(s2.id);

      expect(await listTrash("ws_bulk")).toHaveLength(2);

      await emptyTrash("ws_bulk");
      expect(await listTrash("ws_bulk")).toHaveLength(0);
    });
  });

  describe("5. Sync Engine N-1 Compatibility for Legacy Clipboard Items", () => {
    it("converts incoming legacy clipboard mutations into Snippets read-only", () => {
      const hlc = new HybridLogicalClock("node-1");
      const engine = new SyncEngine("node-1");

      const incomingLegacyMutation = {
        id: "mut_legacy_1",
        entityType: "clipboard" as const,
        action: "upsert" as const,
        timestamp: hlc.now(),
        data: {
          id: "clip_remote_1",
          text: "function legacyRemoteCode() { return 1; }",
          captured_at: new Date().toISOString(),
          pinned: false,
          source_domain: "stackoverflow.com",
        },
        retries: 0,
      };

      const result = engine.handleIncomingMutation(incomingLegacyMutation);
      expect(result).toBeDefined();
      expect(result?.code).toBe("function legacyRemoteCode() { return 1; }");
      expect(result?.origin).toBe("paste");
      expect(result?.context?.domain).toBe("stackoverflow.com");
    });
  });
});

