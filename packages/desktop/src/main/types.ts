import type { SnippetOrigin, DuplicateHandlingMode, TrashRetentionDays } from "@kuracode/config";

export interface DesktopSnippet {
  id: string;
  workspaceId: string | null;
  title: string;
  code: string;
  language: string;
  origin: SnippetOrigin;
  contentHash: string;
  tags: string[];
  groupId?: string | null;
  pinned: boolean;
  favorite: boolean;
  localOnly: boolean;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface DesktopWorkspace {
  id: string;
  name: string;
  role: "owner" | "admin" | "member";
  isDefault: boolean;
  createdAt: number;
}

export interface DesktopGroup {
  id: string;
  workspaceId: string | null;
  name: string;
  color?: string;
  createdAt: number;
}

export interface DesktopSettings {
  activeWorkspaceId: string | null;
  duplicateHandling: DuplicateHandlingMode;
  trashRetentionDays: TrashRetentionDays;
  paletteHotkey: string;
  saveClipboardHotkey: string;
  autostart: boolean;
  theme: "dark" | "light" | "system";
  checkUpdatesAutomatically: boolean;
  userEmail: string | null;
  userTier: "free" | "pro";
}

export interface SearchResult {
  id: string;
  workspaceId: string | null;
  title: string;
  code: string;
  language: string;
  origin: SnippetOrigin;
  tags: string[];
  groupId?: string | null;
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
}
