/** Who can see and change which workspace, plus invites and members (docs/LIVE.md, section 2). */
import { PRO_LIMITS } from "@kuracode/config/plans";
import { getAppUrls } from "@kuracode/config/urls";
import { query } from "./db.ts";
import type { AuthUser } from "./device-auth.ts";
import { HttpError, epochMs, normalizeCode, randomCode } from "./http.ts";
import { pingUsers } from "./realtime.ts";

export type Role = "owner" | "admin" | "editor" | "viewer";

export interface Access {
  id: string;
  ownerId: string;
  isPersonal: boolean;
  deleted: boolean;
  role: Role;
  memberCount: number;
}

const INVITE_GROUPS = 3;
const INVITE_ROLES = new Set<Role>(["admin", "editor", "viewer"]);
const USABLE_INVITE = "i.revoked_at IS NULL AND i.expires_at > NOW() AND i.use_count < i.max_uses AND w.deleted_at IS NULL";
const INVITE_GONE = "This invite has expired, was revoked, or never existed. Ask for a new one.";

export const isShared = (a: Access): boolean => a.memberCount > 1;
export const canEdit = (a: Access): boolean => a.role !== "viewer";
const canManage = (a: Access): boolean => a.role === "owner" || a.role === "admin";

/** Every workspace the account owns or belongs to, including deleted ones (their deletion has to sync). */
export async function listAccess(userId: string): Promise<Access[]> {
  const rows = await query<any>(
    `SELECT w.id, w.owner_id AS "ownerId", w.is_personal AS "isPersonal", w.deleted_at IS NOT NULL AS deleted,
            CASE WHEN w.owner_id = $1 THEN 'owner' ELSE me.role END AS role,
            (SELECT count(*) FROM public.workspace_members m
              WHERE m.workspace_id = w.id AND m.left_at IS NULL AND m.user_id <> w.owner_id) AS others
     FROM public.workspaces w
     LEFT JOIN public.workspace_members me ON me.workspace_id = w.id AND me.user_id = $1 AND me.left_at IS NULL
     WHERE w.owner_id = $1 OR (me.user_id IS NOT NULL AND w.is_personal = FALSE)`,
    [userId]
  );
  return rows.map(({ others, ...w }) => ({ ...w, memberCount: Number(others) + 1 }));
}

async function access(userId: string, workspaceId: string): Promise<Access> {
  const found = (await listAccess(userId)).find((a) => a.id === workspaceId && !a.deleted);
  if (!found) throw new HttpError(404, "Workspace not found.", "not_found");
  return found;
}

async function manage(userId: string, workspaceId: string): Promise<Access> {
  const a = await access(userId, workspaceId);
  if (!canManage(a)) throw new HttpError(403, "Only the owner and admins can do that.", "forbidden");
  return a;
}

export async function memberIds(workspaceIds: string[]): Promise<string[]> {
  if (workspaceIds.length === 0) return [];
  const rows = await query<{ id: string }>(
    `SELECT owner_id AS id FROM public.workspaces WHERE id = ANY($1::text[])
     UNION SELECT user_id FROM public.workspace_members WHERE workspace_id = ANY($1::text[]) AND left_at IS NULL`,
    [workspaceIds]
  );
  return rows.map((r) => r.id);
}

/** Membership changed: everyone's copy of the workspace is out of date. */
async function touch(workspaceId: string, alsoTell: string[] = []): Promise<void> {
  await query("UPDATE public.workspaces SET rev = nextval('public.kuracode_sync_rev') WHERE id = $1", [workspaceId]);
  await pingUsers([...(await memberIds([workspaceId])), ...alsoTell], null);
}

const INVITE_COLUMNS = `code, role, use_count, max_uses, ${epochMs("expires_at")} AS "expiresAt"`;
const toInvite = (r: any) => ({
  code: r.code, url: getAppUrls().joinUrl(r.code), role: r.role, expiresAt: Number(r.expiresAt), uses: Number(r.use_count), maxUses: Number(r.max_uses),
});

export async function listMembers(user: AuthUser, workspaceId: string) {
  const a = await access(user.id, workspaceId);
  const rows = await query<any>(
    `SELECT w.owner_id AS "userId", 'owner' AS role, coalesce(m.name, '') AS name, coalesce(m.email, '') AS email, ${epochMs("w.created_at")} AS "joinedAt"
       FROM public.workspaces w LEFT JOIN public.workspace_members m ON m.workspace_id = w.id AND m.user_id = w.owner_id WHERE w.id = $1
     UNION ALL
     SELECT m.user_id, m.role, coalesce(m.name, ''), coalesce(m.email, ''), ${epochMs("m.created_at")}
       FROM public.workspace_members m WHERE m.workspace_id = $1 AND m.left_at IS NULL AND m.user_id <> $2`,
    [workspaceId, a.ownerId]
  );
  const members = rows
    .map((m) => {
      const you = m.userId === user.id;
      return { ...m, joinedAt: Number(m.joinedAt), you, name: m.name || (you && user.name) || m.email || "Member", email: m.email || (you ? user.email : "") };
    })
    .sort((x, y) => Number(y.role === "owner") - Number(x.role === "owner") || x.joinedAt - y.joinedAt);
  const invites = canManage(a)
    ? await query(
        `SELECT ${INVITE_COLUMNS} FROM public.invitations
         WHERE workspace_id = $1 AND revoked_at IS NULL AND expires_at > NOW() AND use_count < max_uses ORDER BY created_at DESC`,
        [workspaceId]
      )
    : [];
  return { role: a.role, members, invites: invites.map(toInvite) };
}

export async function createInvite(user: AuthUser, workspaceId: string, body: any) {
  const role: Role = body?.role ?? "editor";
  if (!INVITE_ROLES.has(role)) throw new HttpError(400, "role must be admin, editor or viewer.");
  const a = await manage(user.id, workspaceId);
  if (a.isPersonal) throw new HttpError(400, "Your personal space is only for you. Create a workspace to share.", "personal_workspace");
  // Puts a name to the inviter in the member list. The owner has no row until now.
  await query(
    `INSERT INTO public.workspace_members (workspace_id, user_id, role, name, email) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (workspace_id, user_id) DO UPDATE SET name = EXCLUDED.name, email = EXCLUDED.email`,
    [workspaceId, user.id, a.role, user.name, user.email]
  );
  const [row] = await query(
    `INSERT INTO public.invitations (workspace_id, code, role, expires_at, created_by, inviter_name)
     VALUES ($1, $2, $3, NOW() + INTERVAL '7 days', $4, $5) RETURNING ${INVITE_COLUMNS}`,
    [workspaceId, randomCode(INVITE_GROUPS), role, user.id, user.name]
  );
  return toInvite(row);
}

async function findInvite(code: string) {
  const [row] = await query<any>(
    `SELECT i.code, i.role, coalesce(i.inviter_name, 'A teammate') AS "inviterName", ${epochMs("i.expires_at")} AS "expiresAt",
            w.id AS "workspaceId", w.name AS "workspaceName"
     FROM public.invitations i JOIN public.workspaces w ON w.id = i.workspace_id WHERE i.code = $1 AND ${USABLE_INVITE}`,
    [normalizeCode(code, INVITE_GROUPS)]
  );
  if (!row) throw new HttpError(404, INVITE_GONE, "not_found");
  return row;
}

export async function previewInvite(code: string) {
  const { workspaceName, inviterName, role, expiresAt } = await findInvite(code);
  return { workspaceName, inviterName, role, expiresAt: Number(expiresAt) };
}

export async function acceptInvite(user: AuthUser, code: string) {
  const { code: canonical, role, workspaceId, workspaceName } = await findInvite(code);
  const mine = (await listAccess(user.id)).find((a) => a.id === workspaceId);
  if (mine) return { workspaceId, workspaceName, role: mine.role }; // already in: opening the link again changes nothing

  // ponytail: the use count is exact, the people cap can overshoot by one or two when several
  // join in the same instant. Lock the workspace row if that ever matters.
  const claimed = await query(
    `UPDATE public.invitations i SET use_count = use_count + 1, claimed_at = NOW()
     WHERE i.code = $1 AND i.revoked_at IS NULL AND i.expires_at > NOW() AND i.use_count < i.max_uses
       AND (SELECT count(*) FROM public.workspace_members m WHERE m.workspace_id = i.workspace_id AND m.left_at IS NULL) < $2
     RETURNING i.code`,
    [canonical, PRO_LIMITS.membersPerWorkspace]
  );
  if (claimed.length === 0) throw new HttpError(409, `This workspace is full (${PRO_LIMITS.membersPerWorkspace} people).`, "limit_reached");
  await query(
    `INSERT INTO public.workspace_members (workspace_id, user_id, role, name, email) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (workspace_id, user_id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, email = EXCLUDED.email, left_at = NULL, created_at = NOW()`,
    [workspaceId, user.id, role, user.name, user.email]
  );
  await touch(workspaceId);
  return { workspaceId, workspaceName, role: role as Role };
}

export async function revokeInvite(userId: string, code: string): Promise<void> {
  const canonical = normalizeCode(code, INVITE_GROUPS);
  const [row] = await query<{ workspace_id: string }>("SELECT workspace_id FROM public.invitations WHERE code = $1", [canonical]);
  if (!row) throw new HttpError(404, "Invite not found.", "not_found");
  await manage(userId, row.workspace_id);
  await query("UPDATE public.invitations SET revoked_at = NOW() WHERE code = $1", [canonical]);
}

export async function changeRole(userId: string, workspaceId: string, memberId: string, body: any): Promise<void> {
  if (!INVITE_ROLES.has(body?.role)) throw new HttpError(400, "role must be admin, editor or viewer.");
  const a = await manage(userId, workspaceId);
  if (memberId === a.ownerId) throw new HttpError(403, "The owner's role can't be changed.", "forbidden");
  const rows = await query(
    "UPDATE public.workspace_members SET role = $3 WHERE workspace_id = $1 AND user_id = $2 AND left_at IS NULL RETURNING id",
    [workspaceId, memberId, body.role]
  );
  if (rows.length === 0) throw new HttpError(404, "Member not found.", "not_found");
  await touch(workspaceId);
}

export async function removeMember(userId: string, workspaceId: string, memberId: string): Promise<void> {
  const a = memberId === userId ? await access(userId, workspaceId) : await manage(userId, workspaceId);
  if (memberId === a.ownerId) throw new HttpError(403, "The owner can't leave. Delete the workspace instead.", "forbidden");
  await query("UPDATE public.workspace_members SET left_at = NOW() WHERE workspace_id = $1 AND user_id = $2 AND left_at IS NULL", [workspaceId, memberId]);
  await touch(workspaceId, [memberId]);
}
