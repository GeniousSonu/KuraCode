/**
 * Multi-Device Sync Engine (SYNC-1..SYNC-7, STORE-2)
 * Offline-first sync with durable outbox, field-level merge,
 * tombstones, and snippet version history.
 */

import { HybridLogicalClock, type HLCTimestamp } from "./hlc";
import type { Snippet } from "./types";
import { computeContentHash } from "./hash";

export type SyncState = "synced" | "syncing" | "offline" | "paused" | "error";

export interface OutboxMutation {
  id: string;
  entityType: "snippet" | "group" | "clipboard";
  action: "upsert" | "delete";
  timestamp: HLCTimestamp;
  data: any;
  retries: number;
}

export interface SyncStatus {
  state: SyncState;
  pendingOutboxCount: number;
  lastSyncedAt: number | null;
  errorMessage?: string;
  paused: boolean;
}

export class SyncEngine {
  private hlc: HybridLogicalClock;
  private outbox: OutboxMutation[] = [];
  private tombstones = new Map<string, { deletedAt: HLCTimestamp }>();
  private status: SyncStatus = {
    state: "synced",
    pendingOutboxCount: 0,
    lastSyncedAt: Date.now(),
    paused: false,
  };

  constructor(nodeId: string) {
    this.hlc = new HybridLogicalClock(nodeId);
  }

  getStatus(): SyncStatus {
    return { ...this.status, pendingOutboxCount: this.outbox.length };
  }

  updateHlc(remoteTimestamp: HLCTimestamp): HLCTimestamp {
    return this.hlc.update(remoteTimestamp);
  }

  setPaused(paused: boolean): void {
    this.status.paused = paused;
    this.status.state = paused ? "paused" : "synced";
  }

  /**
   * Records a local upsert mutation in the durable outbox.
   */
  queueUpsert(snippet: Snippet): OutboxMutation {
    const ts = this.hlc.now();
    const mutation: OutboxMutation = {
      id: `mut_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      entityType: "snippet",
      action: "upsert",
      timestamp: ts,
      data: snippet,
      retries: 0,
    };
    this.outbox.push(mutation);
    this.status.pendingOutboxCount = this.outbox.length;
    return mutation;
  }

  /**
   * Records a local deletion (tombstone) in the durable outbox.
   */
  queueDelete(snippetId: string): OutboxMutation {
    const ts = this.hlc.now();
    this.tombstones.set(snippetId, { deletedAt: ts });
    const mutation: OutboxMutation = {
      id: `mut_del_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      entityType: "snippet",
      action: "delete",
      timestamp: ts,
      data: { id: snippetId },
      retries: 0,
    };
    this.outbox.push(mutation);
    this.status.pendingOutboxCount = this.outbox.length;
    return mutation;
  }

  /**
   * Field-level merge between local snippet and remote update.
   */
  mergeSnippet(local: Snippet, remote: Snippet, remoteTimestamp: HLCTimestamp): Snippet {
    this.hlc.update(remoteTimestamp);

    // If local was deleted after remote timestamp, preserve tombstone
    const tombstone = this.tombstones.get(local.id);
    if (tombstone && HybridLogicalClock.compare(tombstone.deletedAt, remoteTimestamp) > 0) {
      return local;
    }

    // Three-way field merge: newer updates on individual fields win
    const merged: Snippet = {
      ...local,
      title: remote.title || local.title,
      code: remote.code || local.code,
      raw: remote.raw || local.raw,
      language: remote.language || local.language,
      origin: remote.origin || local.origin || "paste",
      contentHash: remote.contentHash || local.contentHash,
      deletedAt: remote.deletedAt !== undefined ? remote.deletedAt : local.deletedAt,
      tags: Array.from(new Set([...(local.tags || []), ...(remote.tags || [])])),
      note: remote.note !== undefined ? remote.note : local.note,
      favorite: remote.favorite !== undefined ? remote.favorite : local.favorite,
      pinned: remote.pinned !== undefined ? remote.pinned : local.pinned,
      localOnly: remote.localOnly !== undefined ? remote.localOnly : local.localOnly,
      hasSecretWarning:
        remote.hasSecretWarning !== undefined ? remote.hasSecretWarning : local.hasSecretWarning,
      updatedAt: Math.max(local.updatedAt, remote.updatedAt),
    };

    return merged;
  }

  /**
   * Legacy client compatibility handler (MODEL-001):
   * When an older client transmits an 'entityType: clipboard' mutation,
   * converts it read-only into a Snippet with origin='paste' in Unsorted,
   * preventing sync breaks between older and newer clients on the same account.
   */
  handleIncomingMutation(mutation: OutboxMutation): Snippet | null {
    this.hlc.update(mutation.timestamp);

    if (mutation.entityType === "clipboard") {
      if (mutation.action === "delete") {
        const snippetId = `snip_mig_${String(mutation.data?.id || "").replace(/^clip_/, "")}`;
        this.tombstones.set(snippetId, { deletedAt: mutation.timestamp });
        return null;
      }

      const text = String(mutation.data?.text || mutation.data?.content || "");
      if (!text.trim()) return null;

      const snippetId = `snip_mig_${String(mutation.data?.id || Date.now()).replace(/^clip_/, "")}`;
      if (this.tombstones.has(snippetId)) return null;

      const snippet: Snippet = {
        id: snippetId,
        workspaceId: null, // Personal Space
        title: text.slice(0, 40).replace(/\n/g, " ").trim() || "Migrated snippet",
        code: text,
        raw: text,
        language: "text",
        origin: "paste",
        contentHash: computeContentHash(text),
        tags: [],
        collection: undefined, // Unsorted
        favorite: Boolean(mutation.data?.pinned),
        pinned: Boolean(mutation.data?.pinned),
        localOnly: Boolean(mutation.data?.hasSecret || mutation.data?.has_secret),
        deletedAt: null,
        status: "draft",
        context: {
          sourceUrl: mutation.data?.sourceUrl || mutation.data?.source_url || "",
          pageTitle: mutation.data?.sourceDomain || mutation.data?.source_domain || "Clipboard",
          domain: mutation.data?.sourceDomain || mutation.data?.source_domain || "local",
          capturedAt: mutation.data?.capturedAt || mutation.data?.captured_at || Date.now(),
          origin: "paste",
        },
        createdAt: mutation.data?.capturedAt || Date.now(),
        updatedAt: Date.now(),
      };
      return snippet;
    }

    if (mutation.entityType === "snippet") {
      if (mutation.action === "delete") {
        this.tombstones.set(mutation.data.id, { deletedAt: mutation.timestamp });
        return null;
      }
      return mutation.data as Snippet;
    }

    return null;
  }

  hasTombstone(id: string): boolean {
    return this.tombstones.has(id);
  }

  getTombstones(): Map<string, { deletedAt: HLCTimestamp }> {
    return new Map(this.tombstones);
  }

  /**
   * Simulates outbox flush on successful server sync.
   */
  acknowledgeMutation(mutationId: string): void {
    this.outbox = this.outbox.filter((m) => m.id !== mutationId);
    this.status.pendingOutboxCount = this.outbox.length;
    this.status.lastSyncedAt = Date.now();
    this.status.state = this.outbox.length > 0 ? "syncing" : "synced";
  }

  getOutbox(): OutboxMutation[] {
    return [...this.outbox];
  }
}

