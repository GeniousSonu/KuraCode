import { HybridLogicalClock, type HLCTimestamp, computeContentHash, PLAN_LIMITS } from "@kuracode/config";
import type { DesktopSnippet } from "./types.js";
import type { DesktopDatabase } from "./database.js";

export interface SyncMutation {
  id: string;
  entityType: "snippet" | "group" | "clipboard";
  action: "upsert" | "delete";
  timestamp: HLCTimestamp;
  data: any;
  retries: number;
}

export class DesktopSyncClient {
  private hlc: HybridLogicalClock;
  private tombstones = new Map<string, { deletedAt: HLCTimestamp }>();
  private outbox: SyncMutation[] = [];
  private db: DesktopDatabase;
  private nodeId: string;
  private userTier: "free" | "pro" = "free";

  constructor(nodeId: string, db: DesktopDatabase) {
    this.nodeId = nodeId;
    this.hlc = new HybridLogicalClock(nodeId);
    this.db = db;
  }

  setUserTier(tier: "free" | "pro"): void {
    this.userTier = tier;
  }

  updateHlc(remoteTimestamp: HLCTimestamp): HLCTimestamp {
    return this.hlc.update(remoteTimestamp);
  }

  mergeSnippet(local: DesktopSnippet, remote: DesktopSnippet, remoteTimestamp: HLCTimestamp): DesktopSnippet {
    this.hlc.update(remoteTimestamp);

    const tombstone = this.tombstones.get(local.id);
    if (tombstone && HybridLogicalClock.compare(tombstone.deletedAt, remoteTimestamp) > 0) {
      return local;
    }

    if (tombstone && HybridLogicalClock.compare(remoteTimestamp, tombstone.deletedAt) > 0) {
      this.tombstones.delete(local.id);
    }

    const localTs: HLCTimestamp = { millis: local.updatedAt, counter: 0, nodeId: "local" };
    const cmp = HybridLogicalClock.compare(remoteTimestamp, localTs);

    if (cmp > 0) {
      return {
        ...local,
        title: remote.title,
        code: remote.code,
        language: remote.language,
        tags: remote.tags || local.tags,
        groupId: remote.groupId !== undefined ? remote.groupId : local.groupId,
        pinned: remote.pinned !== undefined ? remote.pinned : local.pinned,
        favorite: remote.favorite !== undefined ? remote.favorite : local.favorite,
        deletedAt: remote.deletedAt,
        updatedAt: Math.max(local.updatedAt, remoteTimestamp.millis),
      };
    }

    return local;
  }

  handleIncomingMutation(mutation: SyncMutation): DesktopSnippet | null {
    this.hlc.update(mutation.timestamp);

    if (mutation.entityType === "clipboard") {
      if (mutation.action === "delete") {
        const snippetId = `snip_mig_${String(mutation.data?.id || "").replace(/^clip_/, "")}`;
        this.tombstones.set(snippetId, { deletedAt: mutation.timestamp });
        this.db.moveToTrash(snippetId);
        return null;
      }

      const text = String(mutation.data?.text || mutation.data?.content || "");
      if (!text.trim()) return null;

      const snippetId = `snip_mig_${String(mutation.data?.id || Date.now()).replace(/^clip_/, "")}`;
      if (this.tombstones.has(snippetId)) return null;

      const hasSecret = Boolean(mutation.data?.hasSecret || mutation.data?.has_secret);

      const snippet: DesktopSnippet = {
        id: snippetId,
        workspaceId: null, // Personal Space
        title: text.slice(0, 40).replace(/\n/g, " ").trim() || "Migrated snippet",
        code: text,
        language: "text",
        origin: "paste",
        contentHash: computeContentHash(text),
        tags: [],
        groupId: null,
        pinned: Boolean(mutation.data?.pinned),
        favorite: Boolean(mutation.data?.pinned),
        localOnly: hasSecret,
        createdAt: Number(mutation.data?.capturedAt || mutation.data?.captured_at || Date.now()),
        updatedAt: Date.now(),
        deletedAt: null,
      };

      this.db.insertSnippet(snippet);
      return snippet;
    }

    if (mutation.entityType === "snippet") {
      if (mutation.action === "delete") {
        this.tombstones.set(mutation.data.id, { deletedAt: mutation.timestamp });
        this.db.moveToTrash(mutation.data.id);
        return null;
      }

      const existing = this.db.getSnippet(mutation.data.id);
      if (existing) {
        const merged = this.mergeSnippet(existing, mutation.data as DesktopSnippet, mutation.timestamp);
        this.db.insertSnippet(merged);
        return merged;
      } else {
        const limit = PLAN_LIMITS[this.userTier].maxSyncedSnippets;
        const stats = this.db.getStats(mutation.data.workspaceId);
        const overLimit = stats.synced >= limit;

        const snippet: DesktopSnippet = {
          ...mutation.data,
          localOnly: overLimit || Boolean(mutation.data.localOnly),
        };
        this.db.insertSnippet(snippet);
        return snippet;
      }
    }

    return null;
  }

  queueMutation(entityType: "snippet" | "group", action: "upsert" | "delete", data: any): SyncMutation {
    const ts = this.hlc.now();
    if (action === "delete" && data?.id) {
      this.tombstones.set(data.id, { deletedAt: ts });
    }

    const mutation: SyncMutation = {
      id: `mut_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      entityType,
      action,
      timestamp: ts,
      data,
      retries: 0,
    };
    this.outbox.push(mutation);
    return mutation;
  }

  getOutbox(): SyncMutation[] {
    return [...this.outbox];
  }
}
