import type { IDatabaseAdapter, DBWorkspace, DBSnippet } from "./interface.ts";
import type { HealthCheckResult } from "../common/types.ts";

export class MemoryDatabaseAdapter implements IDatabaseAdapter {
  private workspaces: Map<string, DBWorkspace> = new Map();
  private snippets: Map<string, DBSnippet> = new Map();

  public async createWorkspace(name: string, ownerId: string, isPersonal = false): Promise<DBWorkspace> {
    const id = `ws_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const ws: DBWorkspace = {
      id,
      name,
      ownerId,
      createdAt: Date.now(),
      isPersonal: isPersonal || name === "Personal Space",
      deletedAt: null,
    };
    this.workspaces.set(id, ws);
    return ws;
  }

  public async listWorkspaces(userId: string): Promise<DBWorkspace[]> {
    return Array.from(this.workspaces.values()).filter(
      (ws) => ws.ownerId === userId && !ws.deletedAt
    );
  }

  public async deleteWorkspace(workspaceId: string, actorId: string): Promise<boolean> {
    const ws = this.workspaces.get(workspaceId);
    if (!ws) {
      throw new Error("Workspace not found");
    }
    if (ws.isPersonal || ws.name === "Personal Space") {
      throw new Error("Personal workspace cannot be deleted");
    }
    if (ws.ownerId !== actorId) {
      throw new Error("Insufficient permissions: only the workspace owner can delete this workspace");
    }

    const now = Date.now();
    ws.deletedAt = now;

    // Cascade soft-delete snippets in workspace
    for (const [id, snippet] of this.snippets.entries()) {
      if (snippet.workspaceId === workspaceId && !snippet.deletedAt) {
        this.snippets.set(id, { ...snippet, deletedAt: now });
      }
    }
    return true;
  }

  public async restoreWorkspace(workspaceId: string, actorId: string): Promise<boolean> {
    const ws = this.workspaces.get(workspaceId);
    if (!ws) {
      throw new Error("Workspace not found");
    }
    if (ws.ownerId !== actorId) {
      throw new Error("Insufficient permissions: only the workspace owner can restore this workspace");
    }
    if (!ws.deletedAt) {
      return true; // Already active
    }

    // 14-day grace period
    const graceMs = 14 * 24 * 60 * 60 * 1000;
    if (Date.now() - ws.deletedAt > graceMs) {
      throw new Error("Workspace deletion grace period has expired (exceeded 14 days)");
    }

    const deletedTimestamp = ws.deletedAt;
    ws.deletedAt = null;

    // Restore snippets soft-deleted with the workspace
    for (const [id, snippet] of this.snippets.entries()) {
      if (snippet.workspaceId === workspaceId && snippet.deletedAt && Math.abs(snippet.deletedAt - deletedTimestamp) < 60000) {
        this.snippets.set(id, { ...snippet, deletedAt: null });
      }
    }
    return true;
  }

  public async listTrashWorkspaces(userId: string): Promise<DBWorkspace[]> {
    const graceMs = 14 * 24 * 60 * 60 * 1000;
    const now = Date.now();
    return Array.from(this.workspaces.values()).filter(
      (ws) =>
        ws.ownerId === userId &&
        ws.deletedAt != null &&
        now - ws.deletedAt <= graceMs
    );
  }

  public async saveSnippet(snippet: DBSnippet): Promise<void> {
    this.snippets.set(snippet.id, { ...snippet, updatedAt: Date.now() });
  }

  public async listSnippets(workspaceId: string | null, userId: string): Promise<DBSnippet[]> {
    return Array.from(this.snippets.values()).filter((s) => {
      if (s.deletedAt) return false;
      if (workspaceId) {
        return s.workspaceId === workspaceId;
      }
      // Personal space: workspaceId is null and user matches
      return s.workspaceId === null && s.userId === userId;
    });
  }

  public async deleteSnippet(snippetId: string, userId: string): Promise<boolean> {
    const s = this.snippets.get(snippetId);
    if (!s) return false;
    // RLS: User can delete if owner or member
    if (s.userId === userId || s.workspaceId !== null) {
      this.snippets.delete(snippetId);
      return true;
    }
    return false;
  }

  public async checkHealth(): Promise<HealthCheckResult> {
    return {
      ok: true,
      status: "healthy",
      latencyMs: 1,
      message: "MemoryDatabaseAdapter (Zero-Account mode) active.",
    };
  }

  public clear() {
    this.workspaces.clear();
    this.snippets.clear();
  }
}
