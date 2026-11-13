import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { DesktopSyncClient, type SyncMutation } from "../src/main/sync-client.js";
import { DesktopDatabase } from "../src/main/database.js";
import type { DesktopSnippet } from "../src/main/types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

describe("Desktop Sync Conformance Suite (Language-Neutral Fixtures)", () => {
  const fixturesPath = path.resolve(__dirname, "../../test-fixtures/fixtures/sync-conformance.json");
  const suite = JSON.parse(fs.readFileSync(fixturesPath, "utf8"));

  let tmpDir: string;
  let dbPath: string;
  let db: DesktopDatabase;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kura-sync-test-"));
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

  it("verifies fixture file integrity and minimum case count", () => {
    expect(suite.cases.length).toBeGreaterThanOrEqual(6);
  });

  for (const c of suite.cases) {
    it(`Case [${c.id}]: ${c.description}`, () => {
      if (c.id === "SYNC_CONF_001_HLC_MONOTONICITY") {
        const client = new DesktopSyncClient(c.nodeA, db);
        const nextTime = client.updateHlc(c.remoteTimestamp);
        expect(nextTime.millis).toBeGreaterThanOrEqual(c.expectedMinMillis);
      } else if (c.id === "SYNC_CONF_002_MERGE_LAST_WRITE_WINS") {
        const client = new DesktopSyncClient("node_tester", db);
        const merged = client.mergeSnippet(c.local as DesktopSnippet, c.remote as DesktopSnippet, c.remoteTimestamp);
        if (c.expectedWinner === "remote") {
          expect(merged.title).toBe(c.remote.title);
          expect(merged.code).toBe(c.remote.code);
        } else {
          expect(merged.title).toBe(c.local.title);
        }
      } else if (c.id === "SYNC_CONF_003_TOMBSTONE_PRECEDENCE") {
        const client = new DesktopSyncClient("node_tester", db);
        (client as any).tombstones.set(c.localId, { deletedAt: c.localTombstoneTime });
        const localPlaceholder: DesktopSnippet = {
          id: c.localId,
          workspaceId: null,
          title: "Deleted",
          code: "",
          language: "text",
          origin: "paste",
          contentHash: "hash_del",
          tags: [],
          groupId: null,
          pinned: false,
          favorite: false,
          localOnly: false,
          createdAt: 0,
          updatedAt: 0,
          deletedAt: c.localTombstoneTime.millis,
        };
        const merged = client.mergeSnippet(localPlaceholder, c.remote as DesktopSnippet, c.remoteTimestamp);
        expect(merged.title).toBe("Deleted");
      } else if (c.id === "SYNC_CONF_004_REVIVAL_AFTER_DELETE") {
        const client = new DesktopSyncClient("node_tester", db);
        (client as any).tombstones.set(c.localId, { deletedAt: c.localTombstoneTime });
        const localPlaceholder: DesktopSnippet = {
          id: c.localId,
          workspaceId: null,
          title: "Deleted",
          code: "",
          language: "text",
          origin: "paste",
          contentHash: "hash_del",
          tags: [],
          groupId: null,
          pinned: false,
          favorite: false,
          localOnly: false,
          createdAt: 0,
          updatedAt: 0,
          deletedAt: c.localTombstoneTime.millis,
        };
        const merged = client.mergeSnippet(localPlaceholder, c.remote as DesktopSnippet, c.remoteTimestamp);
        expect(merged.title).toBe(c.remote.title);
      } else if (c.id === "SYNC_CONF_005_LEGACY_CLIPBOARD_MUTATION") {
        const client = new DesktopSyncClient("node_tester", db);
        const mutation: SyncMutation = {
          id: "mut_legacy_1",
          entityType: "clipboard",
          action: "upsert",
          timestamp: { millis: c.legacyMutation.captured_at, counter: 0, nodeId: "remote_node" },
          data: c.legacyMutation,
          retries: 0,
        };
        const snippet = client.handleIncomingMutation(mutation);
        expect(snippet).not.toBeNull();
        expect(snippet?.id).toBe(`snip_mig_${c.expectedSnippet.id.replace(/^clip_/, "")}`);
        expect(snippet?.code).toBe(c.expectedSnippet.code);
        expect(snippet?.origin).toBe(c.expectedSnippet.origin);
      } else if (c.id === "SYNC_CONF_006_SECRET_LOCAL_ONLY") {
        const client = new DesktopSyncClient("node_tester", db);
        const mutation: SyncMutation = {
          id: "mut_legacy_secret",
          entityType: "clipboard",
          action: "upsert",
          timestamp: { millis: c.legacyMutation.captured_at, counter: 0, nodeId: "remote_node" },
          data: c.legacyMutation,
          retries: 0,
        };
        const snippet = client.handleIncomingMutation(mutation);
        expect(snippet).not.toBeNull();
        expect(snippet?.localOnly).toBe(true);
      }
    });
  }
});
