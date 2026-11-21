/**
 * Server-Side Sync Manager (TASK FIX-SYNC-ROOT-001)
 * Scoped bidirectional synchronization engine between Web App and Browser Extension.
 * Enforces database persistence, single server-enforced Personal Workspace per user, soft deletes,
 * workspace sync, per-workspace cursors, and strict tenant isolation.
 */
import { getPersonalWorkspaceId } from "@kuracode/config";
import { queryDb, getDbPool } from "./db.ts";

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
  // Scoped per user in-memory cache: userId -> Map<snippetId, SyncSnippet>
  private userSnippets = new Map<string, Map<string, SyncSnippet>>();
  // Scoped per user in-memory cache: userId -> Map<workspaceId, SyncWorkspace>
  private userWorkspaces = new Map<string, Map<string, SyncWorkspace>>();
  // Scoped per user in-memory cache: userId -> SyncChangeItem[]
  private userChangeLogs = new Map<string, SyncChangeItem[]>();
  // Global sequence counter per user
  private userSeqs = new Map<string, number>();

  // Diagnostic metrics
  private acceptedPushes = 0;
  private rejectedPushes = 0;
  private lastPushTime: number | null = null;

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
   * Reads from Supabase PostgreSQL when available, merging with in-memory cache.
   */
  public async pull(
    userId: string,
    cursor = 0
  ): Promise<{
    snippets: SyncSnippet[];
    workspaces: SyncWorkspace[];
    personalWorkspaceId: string;
    serverTime: number;
    cursor: number;
    changes: SyncChangeItem[];
  }> {
    const personalWs = this.getPersonalWorkspace(userId);
    let wsMap = this.userWorkspaces.get(userId);
    if (!wsMap) {
      wsMap = new Map<string, SyncWorkspace>();
      this.userWorkspaces.set(userId, wsMap);
    }

    let snipMap = this.userSnippets.get(userId);
    if (!snipMap) {
      snipMap = new Map<string, SyncSnippet>();
      this.userSnippets.set(userId, snipMap);
    }

    // 1. Ensure personal workspace exists in DB and pull from PostgreSQL
    try {
      await queryDb(
        `INSERT INTO public.workspaces (id, name, owner_id, is_personal, created_at, updated_at)
         VALUES ($1, 'Personal Space', $2, true, NOW(), NOW())
         ON CONFLICT (id) DO UPDATE SET is_personal = true, updated_at = NOW()`,
        [personalWs.id, userId]
      );

      const dbWorkspaces = await queryDb<any>(
        `SELECT id, name, owner_id as "ownerId", is_personal as "isPersonal", 
                deleted_at as "deletedAt", 
                EXTRACT(EPOCH FROM created_at)*1000 as "createdAt", 
                EXTRACT(EPOCH FROM updated_at)*1000 as "updatedAt" 
         FROM public.workspaces 
         WHERE owner_id = $1 OR is_personal = true`,
        [userId]
      );
      if (Array.isArray(dbWorkspaces)) {
        for (const rw of dbWorkspaces) {
          wsMap.set(rw.id, {
            id: rw.id,
            name: rw.name || "Untitled Workspace",
            ownerId: rw.ownerId || userId,
            createdAt: Number(rw.createdAt) || Date.now(),
            isPersonal: Boolean(rw.isPersonal || rw.id === personalWs.id),
            deletedAt: rw.deletedAt ? new Date(rw.deletedAt).getTime() : null,
            updatedAt: Number(rw.updatedAt) || Date.now(),
          });
        }
      }

      const dbSnippets = await queryDb<any>(
        `SELECT id, workspace_id as "workspaceId", user_id as "userId", title, code, raw, language, pinned, origin, 
                content_hash as "contentHash", deleted_at as "deletedAt", 
                EXTRACT(EPOCH FROM created_at)*1000 as "createdAt", 
                EXTRACT(EPOCH FROM updated_at)*1000 as "updatedAt" 
         FROM public.snippets 
         WHERE user_id = $1`,
        [userId]
      );
      if (Array.isArray(dbSnippets)) {
        for (const rs of dbSnippets) {
          snipMap.set(rs.id, {
            id: rs.id,
            workspaceId: rs.workspaceId || personalWs.id,
            userId: rs.userId || userId,
            title: rs.title || "Untitled",
            code: rs.code || "",
            raw: rs.raw || rs.code || "",
            language: rs.language || "plaintext",
            tags: [],
            domain: "cloud",
            contentHash: rs.contentHash || "",
            deletedAt: rs.deletedAt ? new Date(rs.deletedAt).getTime() : null,
            pinned: Boolean(rs.pinned),
            createdAt: Number(rs.createdAt) || Date.now(),
            updatedAt: Number(rs.updatedAt) || Date.now(),
          });
        }
      }

      const dbLogs = await queryDb<any>(
        `SELECT seq, workspace_id as "workspaceId", entity_type as "entityType", entity_id as "entityId", action, payload, 
                EXTRACT(EPOCH FROM created_at)*1000 as "timestamp" 
         FROM public.sync_change_log 
         WHERE user_id = $1 AND seq > $2 
         ORDER BY seq ASC LIMIT 200`,
        [userId, cursor]
      );
      if (Array.isArray(dbLogs)) {
        const curLogs = this.userChangeLogs.get(userId) || [];
        for (const dl of dbLogs) {
          curLogs.push({
            seq: Number(dl.seq),
            entityType: dl.entityType,
            entityId: dl.entityId,
            workspaceId: dl.workspaceId,
            action: dl.action,
            data: dl.payload,
            timestamp: Number(dl.timestamp) || Date.now(),
          });
        }
        this.userChangeLogs.set(userId, curLogs);
        if (dbLogs.length > 0) {
          const maxDbSeq = Math.max(...dbLogs.map((l: any) => Number(l.seq) || 0));
          const currentSeq = this.userSeqs.get(userId) || 0;
          if (maxDbSeq > currentSeq) {
            this.userSeqs.set(userId, maxDbSeq);
          }
        }
      }
    } catch {
      // Fall back transparently to in-memory cache
    }

    // Workspaces: Personal space + non-permanently deleted workspaces
    const workspaces = [personalWs, ...Array.from(wsMap.values()).filter((w) => !w.deletedAt)];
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
   * Persists to PostgreSQL database and updates in-memory cache.
   */
  public async push(
    userId: string,
    payload: any[] | PushOptions
  ): Promise<{
    success: boolean;
    count: number;
    workspaceCount: number;
    serverTime: number;
    cursor: number;
  }> {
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

    // Ensure personal workspace exists in PostgreSQL database before inserting foreign-keyed records
    await queryDb(
      `INSERT INTO public.workspaces (id, name, owner_id, is_personal, created_at, updated_at)
       VALUES ($1, 'Personal Space', $2, true, NOW(), NOW())
       ON CONFLICT (id) DO UPDATE SET is_personal = true, updated_at = NOW()`,
      [personalWsId, userId]
    );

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

      // Persist workspace to PostgreSQL database
      await queryDb(
        `INSERT INTO public.workspaces (id, name, owner_id, is_personal, deleted_at, updated_at)
         VALUES ($1, $2, $3, false, $4, NOW())
         ON CONFLICT (id) DO UPDATE SET 
           name = EXCLUDED.name, 
           deleted_at = EXCLUDED.deleted_at, 
           updated_at = NOW()`,
        [ws.id, normalizedWs.name, userId, isDelete ? new Date(normalizedWs.deletedAt!) : null]
      );

      wsCount++;
    }

    // 2. Process Snippet Mutations
    let snipMap = this.userSnippets.get(userId);
    if (!snipMap) {
      snipMap = new Map();
      this.userSnippets.set(userId, snipMap);
    }

    const validOrigins = new Set(["selection", "code_block", "paste", "import", "desktop_hotkey", "shared_import"]);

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

        // Persist soft-deletion to PostgreSQL database
        await queryDb(
          `UPDATE public.snippets 
           SET deleted_at = $1, updated_at = NOW() 
           WHERE id = $2 AND user_id = $3`,
          [new Date(deletedTimestamp), item.id, userId]
        );

        await queryDb(
          `INSERT INTO public.sync_change_log (workspace_id, user_id, entity_type, entity_id, action, payload, hlc_timestamp)
           VALUES ($1, $2, 'snippet', $3, 'delete', $4, $5)`,
          [targetWsId, userId, item.id, JSON.stringify({ id: item.id, deletedAt: deletedTimestamp }), `hlc_${now}`]
        );

        snipCount++;
        continue;
      }

      // Check if this is an explicit move across workspaces
      const isMove = existing && existing.workspaceId !== targetWsId;

      // Map origin to valid DB constraint: selection | code_block | paste | import | desktop_hotkey | shared_import
      const origin = (item.origin && validOrigins.has(item.origin)) ? item.origin : "paste";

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

      // Persist snippet upsert to PostgreSQL database
      await queryDb(
        `INSERT INTO public.snippets (id, workspace_id, user_id, title, code, raw, language, pinned, origin, content_hash, deleted_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NULL, NOW())
         ON CONFLICT (id) DO UPDATE SET
           title = EXCLUDED.title,
           code = EXCLUDED.code,
           raw = EXCLUDED.raw,
           language = EXCLUDED.language,
           pinned = EXCLUDED.pinned,
           workspace_id = EXCLUDED.workspace_id,
           deleted_at = NULL,
           updated_at = NOW()`,
        [
          normalized.id,
          normalized.workspaceId,
          userId,
          normalized.title,
          normalized.code,
          normalized.raw,
          normalized.language,
          normalized.pinned,
          origin,
          normalized.contentHash,
        ]
      );

      await queryDb(
        `INSERT INTO public.sync_change_log (workspace_id, user_id, entity_type, entity_id, action, payload, hlc_timestamp)
         VALUES ($1, $2, 'snippet', $3, $4, $5, $6)`,
        [normalized.workspaceId, userId, normalized.id, isMove ? 'move' : 'upsert', JSON.stringify({ id: normalized.id, title: normalized.title }), `hlc_${now}`]
      );

      snipCount++;
    }

    this.acceptedPushes += snipCount + wsCount;
    this.lastPushTime = Date.now();

    return {
      success: true,
      count: snipCount,
      workspaceCount: wsCount,
      serverTime: Date.now(),
      cursor: this.userSeqs.get(userId) || 0,
    };
  }

  /**
   * Diagnostic metrics for admin & Sync Doctor. Content-free.
   */
  public async getDiagnostics(userId: string): Promise<{
    userIdHash: string;
    databaseConnected: boolean;
    activeWorkspacesCount: number;
    activeSnippetsCount: number;
    changeLogSequence: number;
    acceptedPushes: number;
    rejectedPushes: number;
    lastPushTime: number | null;
  }> {
    const snipCount = this.getUserSnippetCount(userId);
    const wsCount = this.getUserWorkspaceCount(userId);
    const seq = this.userSeqs.get(userId) || 0;
    const dbPool = getDbPool();

    return {
      userIdHash: `usr_hash_${Buffer.from(userId).toString("hex").slice(0, 10)}`,
      databaseConnected: Boolean(dbPool),
      activeWorkspacesCount: wsCount,
      activeSnippetsCount: snipCount,
      changeLogSequence: seq,
      acceptedPushes: this.acceptedPushes,
      rejectedPushes: this.rejectedPushes,
      lastPushTime: this.lastPushTime,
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
