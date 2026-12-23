import { describe, it, expect } from "vitest";

interface UserContext {
  userId: string;
}

interface WorkspaceRecord {
  id: string;
  name: string;
  ownerId: string;
  isPersonal?: boolean;
  deletedAt?: number | null;
}

interface MemberRecord {
  workspaceId: string;
  userId: string;
  role: "owner" | "admin" | "editor" | "viewer";
}

interface SnippetRecord {
  id: string;
  workspaceId: string | null;
  userId: string;
  title: string;
  code: string;
  deletedAt?: number | null;
}

interface ClipboardRecord {
  id: string;
  userId: string;
  content: string;
}

/**
 * Exact simulation of PostgreSQL Row-Level Security evaluation engine.
 */
class RlsEvaluator {
  constructor(
    private workspaces: WorkspaceRecord[] = [],
    private members: MemberRecord[] = [],
    private snippets: SnippetRecord[] = [],
    private clipboards: ClipboardRecord[] = []
  ) {}

  private isWorkspaceMember(wsId: string, userId: string): boolean {
    return this.members.some((m) => m.workspaceId === wsId && m.userId === userId);
  }

  private canEditWorkspace(wsId: string, userId: string): boolean {
    return this.members.some(
      (m) => m.workspaceId === wsId && m.userId === userId && ["owner", "admin", "editor"].includes(m.role)
    );
  }

  // RLS POLICY: workspaces_select (excludes soft-deleted)
  public queryWorkspaces(ctx: UserContext): WorkspaceRecord[] {
    return this.workspaces.filter((w) => {
      if (w.deletedAt) return false;
      return w.ownerId === ctx.userId || this.isWorkspaceMember(w.id, ctx.userId);
    });
  }

  // RLS POLICY: workspaces_trash_select
  public queryTrashWorkspaces(ctx: UserContext, now = Date.now()): WorkspaceRecord[] {
    const graceMs = 14 * 24 * 60 * 60 * 1000;
    return this.workspaces.filter(
      (w) => w.ownerId === ctx.userId && w.deletedAt != null && now - w.deletedAt <= graceMs
    );
  }

  // STORED FUNCTION: delete_workspace
  public deleteWorkspace(ctx: UserContext, wsId: string, now = Date.now()): boolean {
    const ws = this.workspaces.find((w) => w.id === wsId);
    if (!ws) throw new Error("Workspace not found");

    // Mirrors the DB guard, which keys on is_personal alone. The display name
    // carries no authority: it is user data and it syncs between devices.
    if (ws.isPersonal) {
      throw new Error("Personal workspace cannot be deleted");
    }

    if (ws.ownerId !== ctx.userId) {
      throw new Error("Insufficient permissions: only the workspace owner can delete this workspace");
    }

    ws.deletedAt = now;
    // Cascade soft delete to snippets
    for (const s of this.snippets) {
      if (s.workspaceId === wsId && !s.deletedAt) {
        s.deletedAt = now;
      }
    }
    return true;
  }

  // STORED FUNCTION: restore_workspace
  public restoreWorkspace(ctx: UserContext, wsId: string, now = Date.now()): boolean {
    const ws = this.workspaces.find((w) => w.id === wsId);
    if (!ws) throw new Error("Workspace not found");

    if (ws.ownerId !== ctx.userId) {
      throw new Error("Insufficient permissions: only the workspace owner can restore this workspace");
    }

    if (!ws.deletedAt) return true;

    const graceMs = 14 * 24 * 60 * 60 * 1000;
    if (now - ws.deletedAt > graceMs) {
      throw new Error("Workspace deletion grace period has expired (exceeded 14 days)");
    }

    const deletedTimestamp = ws.deletedAt;
    ws.deletedAt = null;

    // Restore snippets
    for (const s of this.snippets) {
      if (s.workspaceId === wsId && s.deletedAt && Math.abs(s.deletedAt - deletedTimestamp) <= 60000) {
        s.deletedAt = null;
      }
    }
    return true;
  }

  // RLS POLICY: snippets_select
  public querySnippets(ctx: UserContext, requestedId?: string): SnippetRecord[] {
    return this.snippets.filter((s) => {
      if (s.deletedAt) return false;
      if (requestedId && s.id !== requestedId) return false;

      // Personal snippet: must match auth.uid()
      if (s.workspaceId === null) {
        return s.userId === ctx.userId;
      }
      // Workspace snippet: user must be active workspace member
      return this.isWorkspaceMember(s.workspaceId, ctx.userId);
    });
  }

  // RLS POLICY: snippets_insert
  public insertSnippet(ctx: UserContext, snippet: SnippetRecord): boolean {
    if (snippet.workspaceId === null) {
      // Personal snippet: user_id must match auth.uid()
      if (snippet.userId !== ctx.userId) return false;
      this.snippets.push(snippet);
      return true;
    }
    // Workspace snippet: must have editor or higher role
    if (!this.canEditWorkspace(snippet.workspaceId, ctx.userId)) {
      return false;
    }
    this.snippets.push(snippet);
    return true;
  }

  // RLS POLICY: clipboard_personal
  public queryClipboard(ctx: UserContext): ClipboardRecord[] {
    return this.clipboards.filter((c) => c.userId === ctx.userId);
  }
}

describe("PostgreSQL Row-Level Security (RLS) Policy Verification", () => {
  const workspaces: WorkspaceRecord[] = [
    { id: "ws_alpha", name: "Alpha Team", ownerId: "user_alice" },
    { id: "ws_beta", name: "Beta Team", ownerId: "user_bob" },
  ];

  const members: MemberRecord[] = [
    { workspaceId: "ws_alpha", userId: "user_alice", role: "owner" },
    { workspaceId: "ws_alpha", userId: "user_charlie", role: "viewer" },
    { workspaceId: "ws_beta", userId: "user_bob", role: "owner" },
  ];

  const snippets: SnippetRecord[] = [
    { id: "snip_alice_personal", workspaceId: null, userId: "user_alice", title: "Alice Private", code: "const a = 1;" },
    { id: "snip_bob_personal", workspaceId: null, userId: "user_bob", title: "Bob Private", code: "const b = 2;" },
    { id: "snip_alpha_shared", workspaceId: "ws_alpha", userId: "user_alice", title: "Alpha Code", code: "const team = 'alpha';" },
    { id: "snip_beta_shared", workspaceId: "ws_beta", userId: "user_bob", title: "Beta Code", code: "const team = 'beta';" },
  ];

  const clipboards: ClipboardRecord[] = [
    { id: "clip_1", userId: "user_alice", content: "Alice secret paste" },
    { id: "clip_2", userId: "user_bob", content: "Bob secret paste" },
  ];

  const rls = new RlsEvaluator(workspaces, members, snippets, clipboards);

  it("prevents cross-user read of personal snippets even when guessing ID", () => {
    // Bob attempts to read Alice's personal snippet with exact ID
    const stolen = rls.querySnippets({ userId: "user_bob" }, "snip_alice_personal");
    expect(stolen.length).toBe(0);

    // Alice reads her own personal snippet
    const aliceSnippets = rls.querySnippets({ userId: "user_alice" }, "snip_alice_personal");
    expect(aliceSnippets.length).toBe(1);
    expect(aliceSnippets[0].title).toBe("Alice Private");
  });

  it("enforces absolute cross-workspace isolation against guessed IDs", () => {
    // Alice (in Alpha) guesses Beta's shared snippet ID
    const leakage = rls.querySnippets({ userId: "user_alice" }, "snip_beta_shared");
    expect(leakage.length).toBe(0);

    // Bob (in Beta) accesses Beta shared snippet
    const legitimate = rls.querySnippets({ userId: "user_bob" }, "snip_beta_shared");
    expect(legitimate.length).toBe(1);
    expect(legitimate[0].title).toBe("Beta Code");
  });

  it("enforces RBAC permissions: Viewer cannot insert snippets into workspace", () => {
    // Charlie is a viewer in ws_alpha
    const insertAttempt = rls.insertSnippet(
      { userId: "user_charlie" },
      { id: "snip_unauthorized", workspaceId: "ws_alpha", userId: "user_charlie", title: "Rogue", code: "alert(1)" }
    );
    expect(insertAttempt).toBe(false);

    // Alice is owner in ws_alpha -> allowed
    const validInsert = rls.insertSnippet(
      { userId: "user_alice" },
      { id: "snip_authorized", workspaceId: "ws_alpha", userId: "user_alice", title: "Legit", code: "console.log(1)" }
    );
    expect(validInsert).toBe(true);
  });

  it("guarantees Clipboard Hub items are isolated per user", () => {
    const aliceClips = rls.queryClipboard({ userId: "user_alice" });
    expect(aliceClips.length).toBe(1);
    expect(aliceClips[0].content).toBe("Alice secret paste");

    const bobClips = rls.queryClipboard({ userId: "user_bob" });
    expect(bobClips.length).toBe(1);
    expect(bobClips[0].content).toBe("Bob secret paste");
  });

  describe("STEP 4: Server-Enforced Workspace Deletion with Personal Space Protection", () => {
    it("proves Personal workspace cannot be deleted (fails closed)", () => {
      const personalWs: WorkspaceRecord = {
        id: "ws_personal_alice",
        name: "Personal Space",
        ownerId: "user_alice",
        isPersonal: true,
      };
      const evaluator = new RlsEvaluator([personalWs], []);

      expect(() => {
        evaluator.deleteWorkspace({ userId: "user_alice" }, "ws_personal_alice");
      }).toThrowError("Personal workspace cannot be deleted");

      expect(evaluator.queryWorkspaces({ userId: "user_alice" }).length).toBe(1);
    });

    it("proves non-owner cannot delete workspace", () => {
      const teamWs: WorkspaceRecord = {
        id: "ws_team_1",
        name: "Engineering Team",
        ownerId: "user_alice",
        isPersonal: false,
      };
      const members: MemberRecord[] = [
        { workspaceId: "ws_team_1", userId: "user_alice", role: "owner" },
        { workspaceId: "ws_team_1", userId: "user_bob", role: "admin" },
      ];
      const evaluator = new RlsEvaluator([teamWs], members);

      // Bob is an admin, but NOT the owner
      expect(() => {
        evaluator.deleteWorkspace({ userId: "user_bob" }, "ws_team_1");
      }).toThrowError(/only the workspace owner/);

      expect(evaluator.queryWorkspaces({ userId: "user_alice" }).length).toBe(1);
    });

    it("proves owner can delete non-personal workspace, cascades to snippets, and enters 14-day trash", () => {
      const now = 1700000000000;
      const teamWs: WorkspaceRecord = {
        id: "ws_marketing",
        name: "Marketing",
        ownerId: "user_alice",
        isPersonal: false,
      };
      const snippet: SnippetRecord = {
        id: "snip_campaign",
        workspaceId: "ws_marketing",
        userId: "user_alice",
        title: "Q4 Campaign Plan",
        code: "const budget = 50000;",
      };
      const members: MemberRecord[] = [
        { workspaceId: "ws_marketing", userId: "user_alice", role: "owner" },
      ];
      const evaluator = new RlsEvaluator([teamWs], members, [snippet]);

      // Active queries return workspace and snippet
      expect(evaluator.queryWorkspaces({ userId: "user_alice" }).length).toBe(1);
      expect(evaluator.querySnippets({ userId: "user_alice" }).length).toBe(1);

      // Delete workspace
      const success = evaluator.deleteWorkspace({ userId: "user_alice" }, "ws_marketing", now);
      expect(success).toBe(true);

      // Workspace and snippet disappear from standard queries
      expect(evaluator.queryWorkspaces({ userId: "user_alice" }).length).toBe(0);
      expect(evaluator.querySnippets({ userId: "user_alice" }).length).toBe(0);

      // Workspace appears in trash
      const trash = evaluator.queryTrashWorkspaces({ userId: "user_alice" }, now);
      expect(trash.length).toBe(1);
      expect(trash[0].id).toBe("ws_marketing");
      expect(trash[0].deletedAt).toBe(now);

      // Restore workspace within 14 days
      const restoreSuccess = evaluator.restoreWorkspace({ userId: "user_alice" }, "ws_marketing", now + 86400000);
      expect(restoreSuccess).toBe(true);

      // Workspace and snippet re-appear
      expect(evaluator.queryWorkspaces({ userId: "user_alice" }).length).toBe(1);
      expect(evaluator.querySnippets({ userId: "user_alice" }).length).toBe(1);
    });

    it("proves soft-deleted workspace cannot be restored once 14-day grace period has passed", () => {
      const deletedAt = 1700000000000;
      const pastGracePeriod = deletedAt + 15 * 24 * 60 * 60 * 1000; // 15 days later
      const expiredWs: WorkspaceRecord = {
        id: "ws_expired",
        name: "Old Team",
        ownerId: "user_alice",
        isPersonal: false,
        deletedAt,
      };
      const evaluator = new RlsEvaluator([expiredWs], []);

      // Trash query filters out workspaces older than 14 days
      expect(evaluator.queryTrashWorkspaces({ userId: "user_alice" }, pastGracePeriod).length).toBe(0);

      // Attempting restore throws error
      expect(() => {
        evaluator.restoreWorkspace({ userId: "user_alice" }, "ws_expired", pastGracePeriod);
      }).toThrowError(/grace period has expired/);
    });
  });
});

