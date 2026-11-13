/**
 * Config-driven plans and snippet limits for KuraCode (PLAN-1)
 *
 * Single content model: Snippets saved on purpose and kept until deleted.
 * Zero automatic clipboard history anywhere.
 *
 * Limits never delete or lock user data:
 * Items beyond the sync cap remain fully saved, readable, searchable,
 * and exportable locally on the client.
 */

export type SnippetOrigin =
  | "selection"
  | "code_block"
  | "paste"
  | "import"
  | "desktop_hotkey"
  | "shared_import";

export interface PlanLimits {
  id: "free" | "pro";
  name: string;
  maxSyncedSnippets: number;
  maxSyncedDevices: number;
  trashRetentionDaysDefault: number;
  trashRetentionOptionsDays: number[];
}

export const PLAN_LIMITS: Record<"free" | "pro", PlanLimits> = {
  free: {
    id: "free",
    name: "Free",
    maxSyncedSnippets: 500,
    maxSyncedDevices: 2,
    trashRetentionDaysDefault: 30,
    trashRetentionOptionsDays: [7, 30, 90],
  },
  pro: {
    id: "pro",
    name: "Pro",
    maxSyncedSnippets: 50000,
    maxSyncedDevices: 4,
    trashRetentionDaysDefault: 30,
    trashRetentionOptionsDays: [7, 30, 90],
  },
};

export type DuplicateHandlingMode = "ask" | "allow" | "skip";
export type TrashRetentionDays = 7 | 30 | 90;

export interface UserSnippetPreferences {
  duplicateMode: DuplicateHandlingMode;
  trashRetentionDays: number;
  activePlan: "free" | "pro";
}

export const DEFAULT_SNIPPET_PREFERENCES: UserSnippetPreferences = {
  duplicateMode: "ask",
  trashRetentionDays: 30,
  activePlan: "free",
};

