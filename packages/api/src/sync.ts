/**
 * Server-Side Sync Manager (TASK FIX-WORKSPACE-SYNC-001)
 * Scoped bidirectional synchronization engine between Web App and Browser Extension.
 * Enforces single server-enforced Personal Workspace per user, soft deletes, workspace sync,
 * per-workspace cursors, and strict tenant isolation.
 */
import { getPersonalWorkspaceId } from "@kuracode/config";

export interface SyncSnippet {
  id: string;
  workspaceId: string;
  userId: string;
  title: string;
  code: string;
  raw: string;
  language: string;
  tags: string[];
  domain: string;
  contentHash: string;
  deletedAt: number | null;
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface SyncWorkspace {
  id: string;
  name: string;
  ownerId: string;
  createdAt: number;
  isPersonal: boolean;
  deletedAt: number | null;
  updatedAt?: number;
}

export interface SyncChangeItem {
  seq: number;
  entityType: "workspace" | "snippet";
  entityId: string;
  workspaceId: string | null;
  action: "upsert" | "delete" | "move";
  data: any;
  timestamp: number;
}

export interface PushOptions {
  snippets?: any[];
  workspaces?: any[];
  mutations?: any[];
}

export class SyncManager {
  // Scoped per user: userId -> Map<snippetId, SyncSnippet>
  private userSnippets = new Map<string, Map<string, SyncSnippet>>();
  // Scoped per user: userId -> Map<workspaceId, SyncWorkspace>
  private userWorkspaces = new Map<string, Map<string, SyncWorkspace>>();
  // Scoped per user: userId -> SyncChangeItem[]
  private userChangeLogs = new Map<string, SyncChangeItem[]>();
  // Global sequence counter per user
  private userSeqs = new Map<string, number>();

  /**
   * Deterministic, server-enforced Personal Workspace ID per user.
   */
  public getPersonalWorkspaceId(userId: string): string {
    return getPersonalWorkspaceId(userId);
  }

  public getPersonalWorkspace(userId: string): SyncWorkspace {
    return {
      id: this.getPersonalWorkspaceId(userId),
      name: "Personal Space",
      ownerId: userId,
      createdAt: 0,
      isPersonal: true,
      deletedAt: null,
      updatedAt: 0,
    };
  }

  private getNextSeq(userId: string): number {
    const cur = this.userSeqs.get(userId) || 0;
    const next = cur + 1;
    this.userSeqs.set(userId, next);
    return next;
  }

  /**
   * Pulls all snippets and workspaces accessible by the user with cursor pagination.
   */
  public pull(userId: string, cursor = 0): {
    snippets: SyncSnippet[];
    workspaces: SyncWorkspace[];
    personalWorkspaceId: string;
    serverTime: number;
    cursor: number;
    changes: SyncChangeItem[];
  } {
    const personalWs = this.getPersonalWorkspace(userId);
    const wsMap = this.userWorkspaces.get(userId) || new Map<string, SyncWorkspace>();
    
    // Workspaces: Personal space + non-permanently deleted workspaces
    const workspaces = [personalWs, ...Array.from(wsMap.values()).filter((w) => !w.deletedAt)];

    const snipMap = this.userSnippets.get(userId) || new Map<string, SyncSnippet>();
    const allSnippets = Array.from(snipMap.values());

    const changeLog = this.userChangeLogs.get(userId) || [];
    const changes = changeLog.filter((c) => c.seq > cursor);
    const currentSeq = this.userSeqs.get(userId) || 0;

    return {
      snippets: allSnippets,
      workspaces,
      personalWorkspaceId: personalWs.id,
      serverTime: Date.now(),
      cursor: currentSeq,
      changes,
    };
  }

  /**
   * Pushes and merges incoming snippet updates, deletions, and workspace mutations.
   * Backward compatible with both array and PushOptions payload.
   */
  public push(
    userId: string,
    payload: any[] | PushOptions
  ): {
    success: boolean;
    count: number;
    workspaceCount: number;
    serverTime: number;
    cursor: number;
  } {
    let incomingSnippets: any[] = [];
    let incomingWorkspaces: any[] = [];

    if (Array.isArray(payload)) {
      incomingSnippets = payload;
    } else if (payload && typeof payload === "object") {
      incomingSnippets = Array.isArray(payload.snippets)
        ? payload.snippets
        : (Array.isArray(payload.mutations) ? payload.mutations.map((m: any) => m.data || m) : []);
      incomingWorkspaces = Array.isArray(payload.workspaces) ? payload.workspaces : [];
    }

    const personalWs = this.getPersonalWorkspace(userId);
    const personalWsId = personalWs.id;

    // 1. Process Workspace Mutations
    let wsMap = this.userWorkspaces.get(userId);
    if (!wsMap) {
      wsMap = new Map();
      this.userWorkspaces.set(userId, wsMap);
    }

    let wsCount = 0;
    for (const ws of incomingWorkspaces) {
      if (!ws || !ws.id) continue;

      // Personal workspace is immutable/protected
      if (ws.id === personalWsId || ws.isPersonal || ws.name === "Personal Space") {
        continue;
      }

      const existingWs = wsMap.get(ws.id);
      if (existingWs && (existingWs.updatedAt || 0) > (ws.updatedAt || 0)) {
        continue;
      }
      const isDelete = Boolean(ws.deletedAt);
      const now = Date.now();

      const normalizedWs: SyncWorkspace = {
        id: ws.id,
        name: ws.name ? String(ws.name).trim() : (existingWs?.name || "Untitled Workspace"),
        ownerId: userId,
        createdAt: ws.createdAt || existingWs?.createdAt || now,
        isPersonal: false,
        deletedAt: isDelete ? (typeof ws.deletedAt === "number" ? ws.deletedAt : now) : null,
        updatedAt: ws.updatedAt || now,
      };

      wsMap.set(ws.id, normalizedWs);

      // Record change log
      const seq = this.getNextSeq(userId);
      let logs = this.userChangeLogs.get(userId);
      if (!logs) {
        logs = [];
        this.userChangeLogs.set(userId, logs);
      }
      logs.push({
        seq,
        entityType: "workspace",
        entityId: ws.id,
        workspaceId: ws.id,
        action: isDelete ? "delete" : "upsert",
        data: normalizedWs,
        timestamp: now,
      });

      wsCount++;
    }

    // 2. Process Snippet Mutations
    let snipMap = this.userSnippets.get(userId);
    if (!snipMap) {
      snipMap = new Map();
      this.userSnippets.set(userId, snipMap);
    }

    let snipCount = 0;
    for (const item of incomingSnippets) {
      if (!item || !item.id) continue;

      const existing = snipMap.get(item.id);
      let targetWsId = item.workspaceId || personalWsId;

      // Invariant: If target workspace was deleted, fall back to Personal
      const targetWs = wsMap.get(targetWsId);
      if (targetWs && targetWs.deletedAt && targetWsId !== personalWsId) {
        targetWsId = personalWsId;
      }

      const now = Date.now();
      const incomingUpdated = item.updatedAt || now;

      // Timestamp conflict resolution: If existing item is strictly newer than incoming item, do not overwrite
      if (existing && existing.updatedAt > incomingUpdated) {
        continue;
      }

      // Handle soft deletion (tombstone)
      if (item.deletedAt) {
        const deletedTimestamp = typeof item.deletedAt === "number" ? item.deletedAt : now;
        if (existing) {
          existing.deletedAt = deletedTimestamp;
          existing.updatedAt = now;
        } else {
          snipMap.set(item.id, {
            id: item.id,
            workspaceId: targetWsId,
            userId,
            title: item.title || "Deleted Snippet",
            code: item.code || "",
            raw: item.raw || item.code || "",
            language: item.language || "plaintext",
            tags: Array.isArray(item.tags) ? item.tags : [],
            domain: item.domain || "local",
            contentHash: item.contentHash || "",
            deletedAt: deletedTimestamp,
            pinned: false,
            createdAt: item.createdAt || now,
            updatedAt: now,
          });
        }

        const seq = this.getNextSeq(userId);
        let logs = this.userChangeLogs.get(userId);
        if (!logs) {
          logs = [];
          this.userChangeLogs.set(userId, logs);
        }
        logs.push({
          seq,
          entityType: "snippet",
          entityId: item.id,
          workspaceId: targetWsId,
          action: "delete",
          data: { id: item.id, deletedAt: deletedTimestamp },
          timestamp: now,
        });

        snipCount++;
        continue;
      }

      // Check if this is an explicit move across workspaces
      const isMove = existing && existing.workspaceId !== targetWsId;

      // Upsert
      const normalized: SyncSnippet = {
        id: item.id,
        workspaceId: targetWsId,
        userId,
        title: item.title || (existing ? existing.title : "Untitled"),
        code: item.code || (existing ? existing.code : ""),
        raw: item.raw || item.code || (existing ? existing.raw : ""),
        language: item.language || (existing ? existing.language : "plaintext"),
        tags: Array.isArray(item.tags) ? item.tags : (existing ? existing.tags : []),
        domain: item.domain || (item.context?.domain) || (existing ? existing.domain : "local"),
        contentHash: item.contentHash || (existing ? existing.contentHash : ""),
        deletedAt: null,
        pinned: item.pinned !== undefined ? Boolean(item.pinned) : (existing ? existing.pinned : false),
        createdAt: item.createdAt || (existing ? existing.createdAt : now),
        updatedAt: item.updatedAt || now,
      };

      snipMap.set(item.id, normalized);

      const seq = this.getNextSeq(userId);
      let logs = this.userChangeLogs.get(userId);
      if (!logs) {
        logs = [];
        this.userChangeLogs.set(userId, logs);
      }
      logs.push({
        seq,
        entityType: "snippet",
        entityId: item.id,
        workspaceId: targetWsId,
        action: isMove ? "move" : "upsert",
        data: normalized,
        timestamp: now,
      });

      snipCount++;
    }

    return {
      success: true,
      count: snipCount,
      workspaceCount: wsCount,
      serverTime: Date.now(),
      cursor: this.userSeqs.get(userId) || 0,
    };
  }

  /**
   * Diagnostic helper: get count of active snippets for user.
   */
  public getUserSnippetCount(userId: string): number {
    const snipMap = this.userSnippets.get(userId);
    if (!snipMap) return 0;
    return Array.from(snipMap.values()).filter((s) => !s.deletedAt).length;
  }

  /**
   * Diagnostic helper: get count of active workspaces for user.
   */
  public getUserWorkspaceCount(userId: string): number {
    const wsMap = this.userWorkspaces.get(userId);
    const customCount = wsMap ? Array.from(wsMap.values()).filter((w) => !w.deletedAt).length : 0;
    return 1 + customCount; // +1 for Personal Space
  }
}
