/**
 * Plans (PLAN-1).
 *
 * Free is everything on this device: unlimited snippets, capture, search, workspaces,
 * export and links that carry the code inside them. No account, works offline, forever.
 * Pro is the live part: sign-in, realtime sync, cloud backup, short links, team workspaces.
 *
 * Only the API decides what an account may do (packages/api/src/entitlements.ts). Clients
 * show what `Entitlements` says and never work it out themselves. When Pro ends, uploads
 * stop; nothing is deleted, and downloading what is already in the cloud keeps working.
 */

export type SnippetOrigin =
  | "selection"
  | "code_block"
  | "paste"
  | "import"
  | "desktop_hotkey"
  | "shared_import";

export const SNIPPET_ORIGINS: readonly SnippetOrigin[] = [
  "selection",
  "code_block",
  "paste",
  "import",
  "desktop_hotkey",
  "shared_import",
];

export type PlanId = "free" | "pro";

/**
 * Why the account has the plan it has:
 *  - early_access: Pro is free for everyone who signs in, because billing isn't open yet
 *  - trial:        the first PRO_TRIAL_DAYS after sign-in once billing is open
 *  - active:       paid, or granted by the owner
 *  - ended:        trial or paid period is over; the account is on Free
 */
export type PlanStatus = "early_access" | "trial" | "active" | "ended";

export interface Entitlements {
  plan: PlanId;
  status: PlanStatus;
  /** May upload changes, receive live updates, and create links and invites. */
  cloudSync: boolean;
  maxSyncedSnippets: number;
  /** When the trial or paid period ends (ms). Null when it has no end date. */
  endsAt: number | null;
}

export const PRO_TRIAL_DAYS = 14;

/** Generous for people, small enough that one account can't fill the database. */
export const PRO_LIMITS = {
  syncedSnippets: 10_000,
  storageBytes: 50 * 1024 * 1024,
  activeShares: 200,
  workspaces: 50,
  membersPerWorkspace: 25,
} as const;

export interface PlanLimits {
  id: PlanId;
  name: string;
  maxSyncedSnippets: number;
}

export const PLAN_LIMITS: Record<PlanId, PlanLimits> = {
  free: { id: "free", name: "Free", maxSyncedSnippets: 0 },
  pro: { id: "pro", name: "Pro", maxSyncedSnippets: PRO_LIMITS.syncedSnippets },
};

export type DuplicateHandlingMode = "ask" | "allow" | "skip";
export const TRASH_RETENTION_DAYS = [7, 30, 90] as const;
export type TrashRetentionDays = (typeof TRASH_RETENTION_DAYS)[number];
