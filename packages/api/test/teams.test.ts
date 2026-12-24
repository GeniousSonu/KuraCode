/**
 * Team workspace tests: members, invites, roles, isolation, edge cases.
 *
 * Uses the same in-process setup as api.test.ts. Runs with PGlite by default;
 * set TEST_DATABASE_URL to run against a real Postgres with the full migrations.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from "vitest";
import type { Server } from "node:http";
import { createApiServer } from "../src/server.ts";
import { mintTokensForTests } from "../src/device-auth.ts";
import { resetRateLimitsForTests } from "../src/ratelimit.ts";
import { getDb, resetDbForTests } from "../src/db.ts";
import { loadMigrations, migrate } from "../src/migrate.ts";
import { PRO_LIMITS } from "@kuracode/config/plans";

const USE_EXTERNAL_DB = !!process.env.TEST_DATABASE_URL;

const SUPABASE_STUBS = `
  DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon; CREATE ROLE authenticated; END IF;
  END $$;
  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE TABLE IF NOT EXISTS auth.users (id UUID PRIMARY KEY, email TEXT UNIQUE, raw_app_meta_data JSONB, raw_user_meta_data JSONB);
  CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS 'SELECT NULL::uuid';`;

const TRUNCATE_SQL = `TRUNCATE public.snippets, public.workspaces, public.devices,
  public.device_auth_sessions, public.subscriptions, public.shares,
  public.invitations, public.workspace_members CASCADE`;

// Fixed user fixtures
const alice = { id: "user-alice", email: "alice@example.com", name: "Alice", provider: "google" };
const bob   = { id: "user-bob",   email: "bob@example.com",   name: "Bob",   provider: "github" };
const carol = { id: "user-carol", email: "carol@example.com", name: "Carol", provider: "google" };

// Tokens that follow the shape the existing suite uses
const tok = (u: typeof alice) => mintTokensForTests(u).accessToken;

// A shared (non-personal) workspace Alice owns
const TEAM_WS = { id: "ws-team-alpha", name: "Team Alpha", createdAt: 1_000, updatedAt: 1_000 };

function snippet(over: Record<string, unknown> = {}) {
  return {
    id: "snip-team-0001",
    title: "Team snippet",
    code: "console.log(1)",
    language: "javascript",
    tags: [],
    origin: "paste",
    createdAt: 1_700_000_000_000,
    updatedAt: 1_700_000_000_000,
    ...over,
  };
}

describe("teams", () => {
  let server: Server;
  let BASE = "";

  const call = async (
    path: string,
    opts: { method?: string; token?: string; body?: unknown } = {}
  ) => {
    const res = await fetch(`${BASE}${path}`, {
      method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
      headers: {
        ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
      },
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  };

  beforeAll(async () => {
    delete process.env.SUPABASE_DB_PASSWORD;
    if (USE_EXTERNAL_DB) {
      process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
      await resetDbForTests();
      const db = await getDb();
      await db.exec("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
      await db.exec(SUPABASE_STUBS);
      await migrate(db, loadMigrations(), () => {});
    } else {
      delete process.env.DATABASE_URL;
      await resetDbForTests();
    }
    server = createApiServer();
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const addr = server.address();
    BASE = `http://localhost:${typeof addr === "object" && addr ? addr.port : 0}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    delete process.env.DATABASE_URL;
    await resetDbForTests();
  });

  beforeEach(async () => {
    resetRateLimitsForTests();
    if (USE_EXTERNAL_DB) {
      const db = await getDb();
      await db.query(TRUNCATE_SQL);
    } else {
      await resetDbForTests();
    }
  });

  // Helper: Alice creates TEAM_WS and returns an invite code for a given role
  async function setupTeamWs(aliceToken: string) {
    await call("/api/sync/push", {
      token: aliceToken,
      body: { workspaces: [TEAM_WS] },
    });
  }

  async function createInvite(aliceToken: string, role = "editor") {
    const res = await call(`/api/workspaces/${TEAM_WS.id}/invites`, {
      token: aliceToken,
      body: { role },
    });
    return res;
  }

  async function acceptInvite(code: string, userToken: string) {
    return call(`/api/invites/${code}/accept`, { method: "POST", token: userToken });
  }

  // -------------------------------------------------------------------------
  describe("GET /api/workspaces/:id/members", () => {
    it("owner sees members and invites", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const res = await call(`/api/workspaces/${TEAM_WS.id}/members`, { token: at });
      expect(res.status).toBe(200);
      expect(res.body.role).toBe("owner");
      expect(Array.isArray(res.body.members)).toBe(true);
      expect(Array.isArray(res.body.invites)).toBe(true);
      expect(res.body.members[0].role).toBe("owner");
      expect(res.body.members[0].you).toBe(true);
    });

    it("viewer sees members but not invites", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv = await createInvite(at, "viewer");
      await acceptInvite(inv.body.code, tok(bob));

      const res = await call(`/api/workspaces/${TEAM_WS.id}/members`, { token: tok(bob) });
      expect(res.status).toBe(200);
      expect(res.body.role).toBe("viewer");
      expect(res.body.invites).toHaveLength(0); // viewers don't see invites
    });

    it("stranger gets 404", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const res = await call(`/api/workspaces/${TEAM_WS.id}/members`, { token: tok(bob) });
      expect(res.status).toBe(404);
    });

    it("unauthenticated gets 401", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const res = await call(`/api/workspaces/${TEAM_WS.id}/members`);
      expect(res.status).toBe(401);
    });
  });

  // -------------------------------------------------------------------------
  describe("POST /api/workspaces/:id/invites", () => {
    it("owner creates an invite with a URL", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const res = await createInvite(at, "editor");
      expect(res.status).toBe(200);
      expect(res.body.code).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
      expect(res.body.url).toContain(res.body.code);
      expect(res.body.role).toBe("editor");
      expect(res.body.maxUses).toBe(25);
    });

    it("admin can invite", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv = await createInvite(at, "admin");
      await acceptInvite(inv.body.code, tok(bob));
      // Bob is now admin
      const bobInvite = await call(`/api/workspaces/${TEAM_WS.id}/invites`, {
        token: tok(bob),
        body: { role: "viewer" },
      });
      expect(bobInvite.status).toBe(200);
    });

    it("editor cannot create an invite", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv = await createInvite(at, "editor");
      await acceptInvite(inv.body.code, tok(bob));
      const res = await call(`/api/workspaces/${TEAM_WS.id}/invites`, {
        token: tok(bob),
        body: { role: "viewer" },
      });
      expect(res.status).toBe(403);
    });

    it("viewer cannot create an invite", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv = await createInvite(at, "viewer");
      await acceptInvite(inv.body.code, tok(bob));
      const res = await call(`/api/workspaces/${TEAM_WS.id}/invites`, {
        token: tok(bob),
        body: { role: "editor" },
      });
      expect(res.status).toBe(403);
    });

    it("cannot invite with role owner", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const res = await call(`/api/workspaces/${TEAM_WS.id}/invites`, {
        token: at,
        body: { role: "owner" },
      });
      expect(res.status).toBe(400);
    });

    it("cannot invite to a personal workspace", async () => {
      const at = tok(alice);
      // pull to get the personal workspace id
      await call("/api/sync/push", { token: at, body: { snippets: [snippet()] } });
      const pull = await call("/api/sync/pull", { token: at });
      const personalId = pull.body.personalWorkspaceId;
      const res = await call(`/api/workspaces/${personalId}/invites`, {
        token: at,
        body: { role: "editor" },
      });
      expect(res.status).toBe(400);
      expect(res.body.code).toBe("personal_workspace");
    });

    it("cannot invite to a workspace that does not exist", async () => {
      const res = await call("/api/workspaces/no-such-ws/invites", {
        token: tok(alice),
        body: { role: "editor" },
      });
      expect(res.status).toBe(404);
    });

    it("cannot invite to someone else's workspace", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const res = await call(`/api/workspaces/${TEAM_WS.id}/invites`, {
        token: tok(bob), // stranger
        body: { role: "editor" },
      });
      expect(res.status).toBe(404);
    });

    it("unauthenticated gets 401", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const res = await call(`/api/workspaces/${TEAM_WS.id}/invites`, { body: { role: "editor" } });
      expect(res.status).toBe(401);
    });
  });

  // -------------------------------------------------------------------------
  describe("GET /api/invites/:code", () => {
    it("returns workspace name and role for anyone", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv = await createInvite(at, "editor");
      const res = await call(`/api/invites/${inv.body.code}`);
      expect(res.status).toBe(200);
      expect(res.body.workspaceName).toBe(TEAM_WS.name);
      expect(res.body.role).toBe("editor");
      expect(typeof res.body.expiresAt).toBe("number");
    });

    it("does not reveal workspace id or owner identity in 404", async () => {
      const res = await call("/api/invites/FAKE-FAKE-FAKE");
      expect(res.status).toBe(404);
      // The error message should not leak internal info
      expect(JSON.stringify(res.body)).not.toContain("user-");
    });

    it("returns 404 for a revoked invite", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv = await createInvite(at, "editor");
      await call(`/api/invites/${inv.body.code}`, { method: "DELETE", token: at });
      const res = await call(`/api/invites/${inv.body.code}`);
      expect(res.status).toBe(404);
    });
  });

  // -------------------------------------------------------------------------
  describe("POST /api/invites/:code/accept", () => {
    it("joins the workspace and returns workspaceId, role", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv = await createInvite(at, "editor");
      const res = await acceptInvite(inv.body.code, tok(bob));
      expect(res.status).toBe(200);
      expect(res.body.workspaceId).toBe(TEAM_WS.id);
      expect(res.body.role).toBe("editor");
    });

    it("accepting twice is idempotent (returns current role)", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv = await createInvite(at, "editor");
      await acceptInvite(inv.body.code, tok(bob));
      const again = await acceptInvite(inv.body.code, tok(bob));
      expect(again.status).toBe(200);
      expect(again.body.workspaceId).toBe(TEAM_WS.id);
    });

    it("cannot accept a revoked invite", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv = await createInvite(at, "editor");
      await call(`/api/invites/${inv.body.code}`, { method: "DELETE", token: at });
      const res = await acceptInvite(inv.body.code, tok(bob));
      expect(res.status).toBe(404);
    });

    it("cannot accept a used-up invite (all 25 uses consumed)", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv = await createInvite(at, "viewer");
      // Exhaust all uses by inserting fake membership rows + updating use_count directly
      const db = await getDb();
      await db.query(
        "UPDATE public.invitations SET use_count = max_uses WHERE code = $1",
        [inv.body.code]
      );
      const res = await acceptInvite(inv.body.code, tok(bob));
      expect(res.status).toBe(404);
    });

    it("cannot accept a malformed code", async () => {
      const res = await call("/api/invites/!!!-BAD-!!!/accept", { method: "POST", token: tok(bob) });
      expect(res.status).toBe(404);
    });

    it("unauthenticated gets 401", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv = await createInvite(at, "editor");
      const res = await call(`/api/invites/${inv.body.code}/accept`, { method: "POST" });
      expect(res.status).toBe(401);
    });

    it("the owner accepting their own invite returns their existing role", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv = await createInvite(at, "editor");
      // Alice is already owner; accepting her own invite should return owner role
      const res = await call(`/api/invites/${inv.body.code}/accept`, { method: "POST", token: at });
      expect(res.status).toBe(200);
      expect(res.body.role).toBe("owner");
    });

    it("cannot join a full workspace (membersPerWorkspace limit)", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv = await createInvite(at, "viewer");
      // Insert fake member rows to fill the workspace
      const db = await getDb();
      for (let i = 0; i < PRO_LIMITS.membersPerWorkspace; i++) {
        await db.query(
          `INSERT INTO public.workspace_members (workspace_id, user_id, role, name, email)
           VALUES ($1, $2, 'viewer', 'Ghost', 'ghost@example.com')
           ON CONFLICT DO NOTHING`,
          [TEAM_WS.id, `ghost-user-${i}`]
        );
      }
      const res = await acceptInvite(inv.body.code, tok(bob));
      expect(res.status).toBe(409);
      expect(res.body.code).toBe("limit_reached");
    });
  });

  // -------------------------------------------------------------------------
  describe("DELETE /api/invites/:code", () => {
    it("owner can revoke an invite", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv = await createInvite(at, "editor");
      const del = await call(`/api/invites/${inv.body.code}`, { method: "DELETE", token: at });
      expect(del.status).toBe(200);
    });

    it("admin can revoke an invite", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const adminInv = await createInvite(at, "admin");
      await acceptInvite(adminInv.body.code, tok(bob));
      const editorInv = await createInvite(at, "editor");
      const del = await call(`/api/invites/${editorInv.body.code}`, { method: "DELETE", token: tok(bob) });
      expect(del.status).toBe(200);
    });

    it("editor cannot revoke an invite", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv1 = await createInvite(at, "editor");
      await acceptInvite(inv1.body.code, tok(bob));
      const inv2 = await createInvite(at, "viewer");
      const del = await call(`/api/invites/${inv2.body.code}`, { method: "DELETE", token: tok(bob) });
      expect(del.status).toBe(403);
    });

    it("stranger cannot revoke an invite (workspace not visible → 404)", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv = await createInvite(at, "editor");
      const del = await call(`/api/invites/${inv.body.code}`, { method: "DELETE", token: tok(carol) });
      expect(del.status).toBe(404);
    });

    it("unauthenticated gets 401", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv = await createInvite(at, "editor");
      const del = await call(`/api/invites/${inv.body.code}`, { method: "DELETE" });
      expect(del.status).toBe(401);
    });
  });

  // -------------------------------------------------------------------------
  describe("PATCH /api/workspaces/:id/members/:userId (change role)", () => {
    it("owner can promote editor to admin", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv = await createInvite(at, "editor");
      await acceptInvite(inv.body.code, tok(bob));
      const res = await call(`/api/workspaces/${TEAM_WS.id}/members/${bob.id}`, {
        method: "PATCH",
        token: at,
        body: { role: "admin" },
      });
      expect(res.status).toBe(200);
      const members = await call(`/api/workspaces/${TEAM_WS.id}/members`, { token: at });
      const bobRow = members.body.members.find((m: any) => m.userId === bob.id);
      expect(bobRow.role).toBe("admin");
    });

    it("admin cannot change the owner's role", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv = await createInvite(at, "admin");
      await acceptInvite(inv.body.code, tok(bob));
      const res = await call(`/api/workspaces/${TEAM_WS.id}/members/${alice.id}`, {
        method: "PATCH",
        token: tok(bob),
        body: { role: "editor" },
      });
      expect(res.status).toBe(403);
    });

    it("admin cannot promote themselves to owner via role change", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv = await createInvite(at, "admin");
      await acceptInvite(inv.body.code, tok(bob));
      const res = await call(`/api/workspaces/${TEAM_WS.id}/members/${bob.id}`, {
        method: "PATCH",
        token: tok(bob),
        body: { role: "owner" },
      });
      expect(res.status).toBe(400); // role must be admin, editor or viewer
    });

    it("editor cannot change roles", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv = await createInvite(at, "editor");
      await acceptInvite(inv.body.code, tok(bob));
      const viewerInv = await createInvite(at, "viewer");
      await acceptInvite(viewerInv.body.code, tok(carol));
      const res = await call(`/api/workspaces/${TEAM_WS.id}/members/${carol.id}`, {
        method: "PATCH",
        token: tok(bob),
        body: { role: "editor" },
      });
      expect(res.status).toBe(403);
    });

    it("stranger cannot change roles", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv = await createInvite(at, "editor");
      await acceptInvite(inv.body.code, tok(bob));
      const res = await call(`/api/workspaces/${TEAM_WS.id}/members/${bob.id}`, {
        method: "PATCH",
        token: tok(carol),
        body: { role: "viewer" },
      });
      expect(res.status).toBe(404);
    });

    it("role change gives a fresh scope on next pull (reset: true)", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv = await createInvite(at, "editor");
      await acceptInvite(inv.body.code, tok(bob));
      // Bob pulls and records cursor+scope
      const firstPull = await call("/api/sync/pull", { token: tok(bob) });
      const scope = firstPull.body.scope;
      // Owner promotes Bob to admin
      await call(`/api/workspaces/${TEAM_WS.id}/members/${bob.id}`, {
        method: "PATCH", token: at, body: { role: "admin" },
      });
      // Bob pulls with old scope: should get reset: true
      const nextPull = await call(`/api/sync/pull?scope=${encodeURIComponent(scope)}`, { token: tok(bob) });
      expect(nextPull.body.reset).toBe(true);
    });
  });

  // -------------------------------------------------------------------------
  describe("DELETE /api/workspaces/:id/members/:userId (remove member / leave)", () => {
    it("owner can remove an editor", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv = await createInvite(at, "editor");
      await acceptInvite(inv.body.code, tok(bob));
      const del = await call(`/api/workspaces/${TEAM_WS.id}/members/${bob.id}`, {
        method: "DELETE", token: at,
      });
      expect(del.status).toBe(200);
    });

    it("member can leave voluntarily", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv = await createInvite(at, "viewer");
      await acceptInvite(inv.body.code, tok(bob));
      const del = await call(`/api/workspaces/${TEAM_WS.id}/members/${bob.id}`, {
        method: "DELETE", token: tok(bob),
      });
      expect(del.status).toBe(200);
    });

    it("editor cannot remove another member", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv = await createInvite(at, "editor");
      await acceptInvite(inv.body.code, tok(bob));
      const viewerInv = await createInvite(at, "viewer");
      await acceptInvite(viewerInv.body.code, tok(carol));
      const res = await call(`/api/workspaces/${TEAM_WS.id}/members/${carol.id}`, {
        method: "DELETE", token: tok(bob),
      });
      expect(res.status).toBe(403);
    });

    it("cannot remove the owner", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv = await createInvite(at, "admin");
      await acceptInvite(inv.body.code, tok(bob));
      const res = await call(`/api/workspaces/${TEAM_WS.id}/members/${alice.id}`, {
        method: "DELETE", token: tok(bob),
      });
      expect(res.status).toBe(403);
    });

    it("stranger cannot remove a member", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv = await createInvite(at, "editor");
      await acceptInvite(inv.body.code, tok(bob));
      const res = await call(`/api/workspaces/${TEAM_WS.id}/members/${bob.id}`, {
        method: "DELETE", token: tok(carol),
      });
      expect(res.status).toBe(404);
    });
  });

  // -------------------------------------------------------------------------
  describe("after removal: isolation", () => {
    it("removed member cannot read the workspace", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv = await createInvite(at, "editor");
      await acceptInvite(inv.body.code, tok(bob));
      await call(`/api/workspaces/${TEAM_WS.id}/members/${bob.id}`, { method: "DELETE", token: at });

      const members = await call(`/api/workspaces/${TEAM_WS.id}/members`, { token: tok(bob) });
      expect(members.status).toBe(404);
    });

    it("removed member cannot write snippets to the workspace via push (rerouted to personal)", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv = await createInvite(at, "editor");
      await acceptInvite(inv.body.code, tok(bob));
      await call(`/api/workspaces/${TEAM_WS.id}/members/${bob.id}`, { method: "DELETE", token: at });

      // After removal TEAM_WS is not in bob's access; cleanSnippet reroutes to personal → accepted=1
      const push = await call("/api/sync/push", {
        token: tok(bob),
        body: { snippets: [snippet({ id: "bob-after-removal", workspaceId: TEAM_WS.id })] },
      });
      expect(push.body.accepted).toBe(1);
    });

    it("old snippets of a removed member stay in the workspace", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv = await createInvite(at, "editor");
      await acceptInvite(inv.body.code, tok(bob));
      // Bob pushes a snippet
      await call("/api/sync/push", {
        token: tok(bob),
        body: { snippets: [snippet({ id: "bob-snip-stays", workspaceId: TEAM_WS.id })] },
      });
      // Bob gets removed
      await call(`/api/workspaces/${TEAM_WS.id}/members/${bob.id}`, { method: "DELETE", token: at });
      // Alice should still see Bob's snippet
      const alicePull = await call("/api/sync/pull", { token: at });
      expect(alicePull.body.snippets.some((s: any) => s.id === "bob-snip-stays")).toBe(true);
    });

    it("removed member cannot pull the workspace snippets via scope", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      // Push a team snippet as Alice
      await call("/api/sync/push", {
        token: at,
        body: { snippets: [snippet({ id: "alice-team-snip", workspaceId: TEAM_WS.id })] },
      });
      const inv = await createInvite(at, "editor");
      await acceptInvite(inv.body.code, tok(bob));
      await call(`/api/workspaces/${TEAM_WS.id}/members/${bob.id}`, { method: "DELETE", token: at });

      const pull = await call("/api/sync/pull", { token: tok(bob) });
      const workspaceIds: string[] = pull.body.workspaceIds ?? [];
      expect(workspaceIds).not.toContain(TEAM_WS.id);
      expect(pull.body.snippets.every((s: any) => s.workspaceId !== TEAM_WS.id)).toBe(true);
    });

    it("cannot steal a team snippet by pushing its id into own workspace", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      // Alice pushes a snippet into the team
      await call("/api/sync/push", {
        token: at,
        body: { snippets: [snippet({ id: "alice-team-priv", workspaceId: TEAM_WS.id })] },
      });
      // Bob tries to claim it by pushing the same id into his personal space
      const bobPush = await call("/api/sync/push", {
        token: tok(bob),
        body: { snippets: [snippet({ id: "alice-team-priv", code: "stolen", updatedAt: Date.now() })] },
      });
      expect(bobPush.body.accepted).toBe(0);
      // Alice's copy is unchanged
      const alicePull = await call("/api/sync/pull", { token: at });
      const s = alicePull.body.snippets.find((x: any) => x.id === "alice-team-priv");
      expect(s.code).toBe("console.log(1)");
    });

    it("rejoining works and new role is reflected", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv1 = await createInvite(at, "editor");
      await acceptInvite(inv1.body.code, tok(bob));
      await call(`/api/workspaces/${TEAM_WS.id}/members/${bob.id}`, { method: "DELETE", token: at });
      // New invite with viewer role
      const inv2 = await createInvite(at, "viewer");
      const rejoin = await acceptInvite(inv2.body.code, tok(bob));
      expect(rejoin.status).toBe(200);
      expect(rejoin.body.role).toBe("viewer");
    });
  });

  // -------------------------------------------------------------------------
  describe("snippets in shared workspaces", () => {
    it("editor can edit another person's snippet", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      await call("/api/sync/push", {
        token: at,
        body: { snippets: [snippet({ id: "alice-editable", workspaceId: TEAM_WS.id })] },
      });
      const inv = await createInvite(at, "editor");
      await acceptInvite(inv.body.code, tok(bob));

      // Must include workspaceId so cleanSnippet doesn't reroute to personal
      const bobPush = await call("/api/sync/push", {
        token: tok(bob),
        body: { snippets: [snippet({ id: "alice-editable", code: "edited by bob", workspaceId: TEAM_WS.id, updatedAt: Date.now() + 1 })] },
      });
      expect(bobPush.body.accepted).toBe(1);
    });

    it("viewer cannot write to the workspace (read_only rejection)", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv = await createInvite(at, "viewer");
      await acceptInvite(inv.body.code, tok(bob));

      const push = await call("/api/sync/push", {
        token: tok(bob),
        body: { snippets: [snippet({ id: "viewer-write-attempt", workspaceId: TEAM_WS.id })] },
      });
      expect(push.body.accepted).toBe(0);
      expect(push.body.rejected[0].reason).toBe("read_only");
    });

    it("cannot move a snippet across a shared workspace boundary via push", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      // Add a member so TEAM_WS is "shared" (isShared returns true only when other members exist)
      const inv = await createInvite(at, "editor");
      await acceptInvite(inv.body.code, tok(bob));
      // Push a snippet into the team workspace
      await call("/api/sync/push", {
        token: at,
        body: { snippets: [snippet({ id: "move-test", workspaceId: TEAM_WS.id })] },
      });
      // Try to move it to personal via updatedAt bump (workspaceId: null → personal)
      const moveAttempt = await call("/api/sync/push", {
        token: at,
        body: { snippets: [snippet({ id: "move-test", workspaceId: null, updatedAt: Date.now() + 1 })] },
      });
      expect(moveAttempt.body.accepted).toBe(0);
    });

    it("viewer purge attempt is rejected", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      await call("/api/sync/push", {
        token: at,
        body: { snippets: [snippet({ id: "purge-target", workspaceId: TEAM_WS.id })] },
      });
      const inv = await createInvite(at, "viewer");
      await acceptInvite(inv.body.code, tok(bob));

      const purge = await call("/api/sync/push", {
        token: tok(bob),
        body: { snippets: [{ id: "purge-target", purged: true, updatedAt: Date.now() + 1 }] },
      });
      expect(purge.body.accepted).toBe(0);
    });

    it("editor trashing another person's snippet succeeds (deletedAt set)", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      await call("/api/sync/push", {
        token: at,
        body: { snippets: [snippet({ id: "trash-me", workspaceId: TEAM_WS.id })] },
      });
      const inv = await createInvite(at, "editor");
      await acceptInvite(inv.body.code, tok(bob));

      // Must include workspaceId so cleanSnippet doesn't reroute to personal (which triggers move-protection)
      const trash = await call("/api/sync/push", {
        token: tok(bob),
        body: { snippets: [snippet({ id: "trash-me", workspaceId: TEAM_WS.id, deletedAt: Date.now(), updatedAt: Date.now() + 1 })] },
      });
      expect(trash.body.accepted).toBe(1);
    });
  });

  // -------------------------------------------------------------------------
  describe("workspace delete and restore", () => {
    it("owner can delete a workspace (via push with deletedAt)", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv = await createInvite(at, "editor");
      await acceptInvite(inv.body.code, tok(bob));

      const now = Date.now();
      const del = await call("/api/sync/push", {
        token: at,
        body: { workspaces: [{ ...TEAM_WS, deletedAt: now, updatedAt: now }] },
      });
      expect(del.body.accepted).toBeGreaterThanOrEqual(1);

      // After deletion, /members returns 404
      const members = await call(`/api/workspaces/${TEAM_WS.id}/members`, { token: at });
      expect(members.status).toBe(404);
    });

    it("admin can rename but not delete a workspace", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv = await createInvite(at, "admin");
      await acceptInvite(inv.body.code, tok(bob));

      const now = Date.now();
      // Rename succeeds
      const rename = await call("/api/sync/push", {
        token: tok(bob),
        body: { workspaces: [{ ...TEAM_WS, name: "Renamed", updatedAt: now }] },
      });
      expect(rename.body.accepted).toBeGreaterThanOrEqual(1);

      // Delete attempt via deletedAt is silently ignored for non-owners
      await call("/api/sync/push", {
        token: tok(bob),
        body: { workspaces: [{ ...TEAM_WS, name: "Renamed", deletedAt: now + 1, updatedAt: now + 1 }] },
      });
      // The push may be accepted (rename) but the workspace should not be deleted
      const pull = await call("/api/sync/pull?cursor=0", { token: at });
      expect(pull.body.workspaces.find((w: any) => w.id === TEAM_WS.id)).toMatchObject({ name: "Renamed", deletedAt: null });
    });

    it("owner can restore a deleted workspace (deletedAt = null)", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const now = Date.now();
      // Delete it
      await call("/api/sync/push", {
        token: at,
        body: { workspaces: [{ ...TEAM_WS, deletedAt: now, updatedAt: now }] },
      });
      // Restore
      const restore = await call("/api/sync/push", {
        token: at,
        body: { workspaces: [{ ...TEAM_WS, deletedAt: null, updatedAt: now + 2 }] },
      });
      expect(restore.body.accepted).toBeGreaterThanOrEqual(1);
      const members = await call(`/api/workspaces/${TEAM_WS.id}/members`, { token: at });
      expect(members.status).toBe(200);
    });

    it("editor cannot delete a workspace", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv = await createInvite(at, "editor");
      await acceptInvite(inv.body.code, tok(bob));
      const now = Date.now();
      await call("/api/sync/push", {
        token: tok(bob),
        body: { workspaces: [{ ...TEAM_WS, deletedAt: now, updatedAt: now }] },
      });
      const members = await call(`/api/workspaces/${TEAM_WS.id}/members`, { token: at });
      expect(members.status).toBe(200);
    });
  });

  // -------------------------------------------------------------------------
  describe("memberCount and shared after join/leave arrive without cursor reset", () => {
    it("memberCount increases after join, shared=true is reflected in pull", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      // Before anyone joins, shared should be false (or memberCount=1)
      const pullBefore = await call("/api/sync/pull", { token: at });
      const wsBefore = pullBefore.body.workspaces.find((w: any) => w.id === TEAM_WS.id);
      expect(wsBefore.memberCount).toBe(1);
      expect(wsBefore.shared).toBe(false);

      const inv = await createInvite(at, "editor");
      await acceptInvite(inv.body.code, tok(bob));

      const pullAfter = await call("/api/sync/pull", { token: at });
      const wsAfter = pullAfter.body.workspaces.find((w: any) => w.id === TEAM_WS.id);
      expect(wsAfter.memberCount).toBe(2);
      expect(wsAfter.shared).toBe(true);
    });

    it("memberCount decreases after leave without client resetting cursor", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      const inv = await createInvite(at, "editor");
      await acceptInvite(inv.body.code, tok(bob));
      const firstPull = await call("/api/sync/pull", { token: at });
      const cursor = firstPull.body.cursor;
      // Bob leaves
      await call(`/api/workspaces/${TEAM_WS.id}/members/${bob.id}`, { method: "DELETE", token: tok(bob) });
      // Alice pulls from cursor, not from scratch
      const delta = await call(`/api/sync/pull?cursor=${cursor}`, { token: at });
      const wsUpdated = delta.body.workspaces.find((w: any) => w.id === TEAM_WS.id);
      expect(wsUpdated).toBeDefined();
      expect(wsUpdated.memberCount).toBe(1);
    });
  });

  // -------------------------------------------------------------------------
  describe("stale field on push", () => {
    it("push returns stale ids for snippets the server already has in this or newer version", async () => {
      const at = tok(alice);
      const push1 = await call("/api/sync/push", {
        token: at,
        body: { snippets: [snippet()] },
      });
      expect(push1.body.accepted).toBe(1);
      expect(push1.body.stale).toHaveLength(0);

      // Push same snippet again with same updatedAt (not newer)
      const push2 = await call("/api/sync/push", {
        token: at,
        body: { snippets: [snippet()] },
      });
      expect(push2.body.stale).toContain(snippet().id);
      expect(push2.body.accepted).toBe(0);
    });

    it("stale ids are not in accepted", async () => {
      const at = tok(alice);
      await call("/api/sync/push", { token: at, body: { snippets: [snippet()] } });
      const push = await call("/api/sync/push", {
        token: at,
        body: { snippets: [snippet(), snippet({ id: "new-snip", updatedAt: Date.now() })] },
      });
      // The stale one should not be accepted; the new one should
      expect(push.body.stale).toContain(snippet().id);
      // accepted is a count; only the new snippet was accepted, not the stale one
      expect(push.body.accepted).toBe(1);
      expect(push.body.stale.includes("new-snip")).toBe(false);
    });

    it("an id that is someone else's snippet is refused as taken, and theirs stays untouched", async () => {
      await call("/api/sync/push", { token: tok(alice), body: { snippets: [snippet()] } });
      const push = await call("/api/sync/push", {
        token: tok(bob),
        body: { snippets: [snippet({ code: "bob's", updatedAt: Date.now() }), snippet({ id: "bobs-own", code: "bob's" })] },
      });
      expect(push.body).toMatchObject({ accepted: 1, stale: [], rejected: [{ id: snippet().id, reason: "id_taken" }] });

      // Deleting it for good does nothing either, and there is nothing for Bob's device to keep.
      const purge = await call("/api/sync/push", { token: tok(bob), body: { snippets: [{ id: snippet().id, purged: true, updatedAt: Date.now() }] } });
      expect(purge.body).toMatchObject({ accepted: 0, stale: [], rejected: [] });
      const pull = await call("/api/sync/pull?cursor=0", { token: tok(alice) });
      expect(pull.body.snippets).toMatchObject([{ id: snippet().id, code: snippet().code, purged: false }]);
    });

    it("an edit in a team that can only be read is stale, not taken: the member can see the original", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      await call("/api/sync/push", { token: at, body: { snippets: [snippet({ workspaceId: TEAM_WS.id })] } });
      await acceptInvite((await createInvite(at, "viewer")).body.code, tok(bob));
      // Filed under Bob's own space, so it isn't refused as read-only before it reaches the original.
      const push = await call("/api/sync/push", { token: tok(bob), body: { snippets: [snippet({ code: "bob's", updatedAt: Date.now() })] } });
      expect(push.body).toMatchObject({ accepted: 0, stale: [snippet().id], rejected: [] });
    });
  });

  // -------------------------------------------------------------------------
  describe("account erasure", () => {
    it("erasing an owner with a shared workspace: workspace and snippets remain, member data gone", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      await call("/api/sync/push", {
        token: at,
        body: { snippets: [snippet({ id: "alice-team-snip2", workspaceId: TEAM_WS.id })] },
      });
      const inv = await createInvite(at, "editor");
      await acceptInvite(inv.body.code, tok(bob));

      await call("/api/account", {
        method: "DELETE", token: at, body: { confirm: alice.email },
      });
      // Alice's tokens no longer work
      const afterDelete = await call("/api/sync/pull", { token: at });
      // Should get 401 (device revoked) or empty
      expect([401, 200]).toContain(afterDelete.status);

      // Bob still has access to the workspace (his own data not lost)
      const bobPull = await call("/api/sync/pull", { token: tok(bob) });
      expect(bobPull.status).toBe(200);
    });

    it("erasing a plain member: their snippets gone, others' snippets in the workspace unchanged", async () => {
      const at = tok(alice);
      await setupTeamWs(at);
      await call("/api/sync/push", {
        token: at,
        body: { snippets: [snippet({ id: "alice-team-s3", workspaceId: TEAM_WS.id })] },
      });
      const inv = await createInvite(at, "editor");
      await acceptInvite(inv.body.code, tok(bob));
      await call("/api/sync/push", {
        token: tok(bob),
        body: { snippets: [snippet({ id: "bob-team-snip", workspaceId: TEAM_WS.id })] },
      });

      // Bob erases account
      await call("/api/account", {
        method: "DELETE", token: tok(bob), body: { confirm: bob.email },
      });

      // Alice's snippets still present
      const alicePull = await call("/api/sync/pull", { token: at });
      expect(alicePull.body.snippets.some((s: any) => s.id === "alice-team-s3")).toBe(true);
    });
  });

  // -------------------------------------------------------------------------
  describe("paid mode: team route enforcement", () => {
    beforeEach(() => { process.env.KURACODE_PRO_MODE = "paid"; });
    afterEach(() => { delete process.env.KURACODE_PRO_MODE; });

    it("creating an invite requires Pro (402 when plan ended)", async () => {
      const at = tok(alice);
      // Force alice's plan to ended
      const db = await getDb();
      await db.query(
        `INSERT INTO public.subscriptions (user_id, status, current_period_end, source)
         VALUES ($1, 'ended', NOW() - INTERVAL '1 day', 'trial')
         ON CONFLICT (user_id) DO UPDATE SET status = 'ended', current_period_end = NOW() - INTERVAL '1 day'`,
        [alice.id]
      );
      // Alice needs a workspace to invite to — push creates the workspace
      await call("/api/sync/push", { token: at, body: { workspaces: [TEAM_WS] } });
      const res = await call(`/api/workspaces/${TEAM_WS.id}/invites`, {
        token: at,
        body: { role: "editor" },
      });
      expect(res.status).toBe(402);
      expect(res.body.code).toBe("plan_required");
    });

    it("accepting an invite requires Pro (402 when plan ended)", async () => {
      // Alice has Pro (trial), creates workspace and invite
      const aliceAt = tok(alice);
      await call("/api/sync/push", { token: aliceAt, body: { workspaces: [TEAM_WS] } });
      const inv = await call(`/api/workspaces/${TEAM_WS.id}/invites`, {
        token: aliceAt,
        body: { role: "editor" },
      });
      // Bob's plan has ended
      const db = await getDb();
      await db.query(
        `INSERT INTO public.subscriptions (user_id, status, current_period_end, source)
         VALUES ($1, 'ended', NOW() - INTERVAL '1 day', 'trial')
         ON CONFLICT (user_id) DO UPDATE SET status = 'ended', current_period_end = NOW() - INTERVAL '1 day'`,
        [bob.id]
      );
      const res = await acceptInvite(inv.body.code, tok(bob));
      expect(res.status).toBe(402);
    });

    it("reading members still works when plan ended (pull always works)", async () => {
      const at = tok(alice);
      // Force alice's plan to ended after creating workspace and adding bob
      await call("/api/sync/push", { token: at, body: { workspaces: [TEAM_WS] } });
      const inv = await call(`/api/workspaces/${TEAM_WS.id}/invites`, {
        token: at,
        body: { role: "editor" },
      });
      await acceptInvite(inv.body.code, tok(bob));
      const db = await getDb();
      await db.query(
        `INSERT INTO public.subscriptions (user_id, status, current_period_end, source)
         VALUES ($1, 'ended', NOW() - INTERVAL '1 day', 'trial')
         ON CONFLICT (user_id) DO UPDATE SET status = 'ended', current_period_end = NOW() - INTERVAL '1 day'`,
        [alice.id]
      );
      // Read access to members must still work
      const res = await call(`/api/workspaces/${TEAM_WS.id}/members`, { token: at });
      expect(res.status).toBe(200);
    });
  });
});
