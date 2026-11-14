/**
 * Server-Side Sync Manager (TASK FIX-SESSION-SYNC-001)
 * Scoped bidirectional synchronization engine between Web App and Browser Extension.
 * Enforces single server-enforced Personal Workspace per user, soft deletes, and deduplication.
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
}

export class SyncManager {
  // Scoped per user: userId -> Map<snippetId, SyncSnippet>
  private userSnippets = new Map<string, Map<string, SyncSnippet>>();
  // Scoped per user: userId -> Map<workspaceId, SyncWorkspace>
  private userWorkspaces = new Map<string, Map<string, SyncWorkspace>>();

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
    };
  }

  /**
   * Pulls all snippets and workspaces accessible by the user.
   */
  public pull(userId: string, _cursor = 0): {
    snippets: SyncSnippet[];
    workspaces: SyncWorkspace[];
    personalWorkspaceId: string;
    serverTime: number;
  } {
    const personalWs = this.getPersonalWorkspace(userId);
    const wsMap = this.userWorkspaces.get(userId) || new Map<string, SyncWorkspace>();
    const workspaces = [personalWs, ...Array.from(wsMap.values()).filter((w) => !w.deletedAt)];

    const snipMap = this.userSnippets.get(userId) || new Map<string, SyncSnippet>();
    const allSnippets = Array.from(snipMap.values());

    return {
      snippets: allSnippets,
      workspaces,
      personalWorkspaceId: personalWs.id,
      serverTime: Date.now(),
    };
  }

  /**
   * Pushes and merges incoming snippet updates or deletions.
   */
  public push(userId: string, incoming: any[]): {
    success: boolean;
    count: number;
    serverTime: number;
  } {
    let snipMap = this.userSnippets.get(userId);
    if (!snipMap) {
      snipMap = new Map();
      this.userSnippets.set(userId, snipMap);
    }

    const personalWsId = this.getPersonalWorkspaceId(userId);
    let count = 0;

    for (const item of incoming) {
      if (!item || !item.id) continue;

      const existing = snipMap.get(item.id);
      const targetWsId = item.workspaceId || personalWsId;

      // Handle soft deletion (tombstone)
      if (item.deletedAt) {
        if (existing) {
          existing.deletedAt = typeof item.deletedAt === "number" ? item.deletedAt : Date.now();
          existing.updatedAt = Date.now();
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
            deletedAt: typeof item.deletedAt === "number" ? item.deletedAt : Date.now(),
            pinned: false,
            createdAt: item.createdAt || Date.now(),
            updatedAt: Date.now(),
          });
        }
        count++;
        continue;
      }

      // Upsert
      const normalized: SyncSnippet = {
        id: item.id,
        workspaceId: targetWsId,
        userId,
        title: item.title || "Untitled",
        code: item.code || "",
        raw: item.raw || item.code || "",
        language: item.language || "plaintext",
        tags: Array.isArray(item.tags) ? item.tags : [],
        domain: item.domain || (item.context?.domain) || "local",
        contentHash: item.contentHash || "",
        deletedAt: null,
        pinned: Boolean(item.pinned),
        createdAt: item.createdAt || (existing ? existing.createdAt : Date.now()),
        updatedAt: item.updatedAt || Date.now(),
      };

      snipMap.set(item.id, normalized);
      count++;
    }

    return {
      success: true,
      count,
      serverTime: Date.now(),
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
}
