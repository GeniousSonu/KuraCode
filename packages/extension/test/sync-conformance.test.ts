import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { SyncEngine, type OutboxMutation } from "../src/shared/sync-engine";
import type { Snippet } from "../src/shared/types";

describe("Shared Sync Conformance Suite (Language-Neutral Fixtures)", () => {
  const fixturesPath = path.resolve(__dirname, "../../test-fixtures/fixtures/sync-conformance.json");
  const suite = JSON.parse(fs.readFileSync(fixturesPath, "utf8"));

  it("verifies fixture file integrity and minimum case count", () => {
    expect(suite.cases.length).toBeGreaterThanOrEqual(6);
  });

  for (const c of suite.cases) {
    it(`Case [${c.id}]: ${c.description}`, () => {
      if (c.id === "SYNC_CONF_001_HLC_MONOTONICITY") {
        const engine = new SyncEngine(c.nodeA);
        const nextTime = engine.updateHlc(c.remoteTimestamp);
        expect(nextTime.millis).toBeGreaterThanOrEqual(c.expectedMinMillis);
      } else if (c.id === "SYNC_CONF_002_MERGE_LAST_WRITE_WINS") {
        const engine = new SyncEngine("node_tester");
        const merged = engine.mergeSnippet(c.local as Snippet, c.remote as Snippet, c.remoteTimestamp);
        if (c.expectedWinner === "remote") {
          expect(merged.title).toBe(c.remote.title);
          expect(merged.code).toBe(c.remote.code);
        } else {
          expect(merged.title).toBe(c.local.title);
        }
      } else if (c.id === "SYNC_CONF_003_TOMBSTONE_PRECEDENCE") {
        const engine = new SyncEngine("node_tester");
        (engine as any).tombstones.set(c.localId, { deletedAt: c.localTombstoneTime });
        const localPlaceholder: Snippet = {
          id: c.localId,
          workspaceId: null,
          title: "Deleted",
          code: "",
          raw: "",
          language: "text",
          origin: "paste",
          contentHash: "hash_del",
          tags: [],
          favorite: false,
          status: "draft",
          context: {
            sourceUrl: "https://example.com",
            pageTitle: "Page",
            domain: "example.com",
            capturedAt: 0,
          },
          createdAt: 0,
          updatedAt: 0,
          deletedAt: c.localTombstoneTime.millis,
        };
        const merged = engine.mergeSnippet(localPlaceholder, c.remote as Snippet, c.remoteTimestamp);
        expect(merged.title).toBe("Deleted");
      } else if (c.id === "SYNC_CONF_004_REVIVAL_AFTER_DELETE") {
        const engine = new SyncEngine("node_tester");
        (engine as any).tombstones.set(c.localId, { deletedAt: c.localTombstoneTime });
        const localPlaceholder: Snippet = {
          id: c.localId,
          workspaceId: null,
          title: "Deleted",
          code: "",
          raw: "",
          language: "text",
          origin: "paste",
          contentHash: "hash_del",
          tags: [],
          favorite: false,
          status: "draft",
          context: {
            sourceUrl: "https://example.com",
            pageTitle: "Page",
            domain: "example.com",
            capturedAt: 0,
          },
          createdAt: 0,
          updatedAt: 0,
          deletedAt: c.localTombstoneTime.millis,
        };
        const merged = engine.mergeSnippet(localPlaceholder, c.remote as Snippet, c.remoteTimestamp);
        expect(merged.title).toBe(c.remote.title);
      } else if (c.id === "SYNC_CONF_005_LEGACY_CLIPBOARD_MUTATION") {
        const engine = new SyncEngine("node_tester");
        const mutation: OutboxMutation = {
          id: "mut_legacy_1",
          entityType: "clipboard",
          action: "upsert",
          timestamp: { millis: c.legacyMutation.captured_at, counter: 0, nodeId: "remote_node" },
          data: c.legacyMutation,
          retries: 0,
        };
        const snippet = engine.handleIncomingMutation(mutation);
        expect(snippet).not.toBeNull();
        expect(snippet?.id).toBe(`snip_mig_${c.expectedSnippet.id.replace(/^clip_/, "")}`);
        expect(snippet?.code).toBe(c.expectedSnippet.code);
        expect(snippet?.origin).toBe(c.expectedSnippet.origin);
      } else if (c.id === "SYNC_CONF_006_SECRET_LOCAL_ONLY") {
        const engine = new SyncEngine("node_tester");
        const mutation: OutboxMutation = {
          id: "mut_legacy_secret",
          entityType: "clipboard",
          action: "upsert",
          timestamp: { millis: c.legacyMutation.captured_at, counter: 0, nodeId: "remote_node" },
          data: c.legacyMutation,
          retries: 0,
        };
        const snippet = engine.handleIncomingMutation(mutation);
        expect(snippet).not.toBeNull();
        expect(snippet?.localOnly).toBe(true);
      }
    });
  }
});
