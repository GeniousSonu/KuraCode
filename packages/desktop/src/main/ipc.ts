import { ipcMain, clipboard, shell } from "electron";
import { computeContentHash } from "@kuracode/config";
import type { DesktopDatabase } from "./database.js";
import type { DesktopTokenStore } from "./token-store.js";
import type { DesktopAuthServer } from "./auth-server.js";
import type { DesktopUpdater } from "./updater.js";
import type { WindowManager } from "./windows.js";
import type { DesktopSnippet } from "./types.js";

export function registerIpcHandlers(
  db: DesktopDatabase,
  tokenStore: DesktopTokenStore,
  authServer: DesktopAuthServer,
  updater: DesktopUpdater,
  windows: WindowManager,
  onSaveClipboard: () => Promise<DesktopSnippet | null>
): void {
  // --- Snippet Handlers ---

  ipcMain.handle("snippets:search", async (_, term: string, workspaceId: string | null) => {
    return db.searchSnippets(term, workspaceId);
  });

  ipcMain.handle("snippets:list", async (_, options: any) => {
    return db.listSnippets(options || {});
  });

  ipcMain.handle("snippets:save", async (_, payload: Partial<DesktopSnippet>) => {
    const code = String(payload.code || "").trim();
    if (!code) throw new Error("Snippet code cannot be empty");

    const id = payload.id || `snip_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const title = payload.title?.trim() || code.slice(0, 40).replace(/\n/g, " ").trim() || "Untitled snippet";
    const snippet: DesktopSnippet = {
      id,
      workspaceId: payload.workspaceId !== undefined ? payload.workspaceId : null,
      title,
      code,
      language: payload.language || "text",
      origin: payload.origin || "paste",
      contentHash: computeContentHash(code),
      tags: Array.isArray(payload.tags) ? payload.tags : [],
      groupId: payload.groupId || null,
      pinned: Boolean(payload.pinned),
      favorite: Boolean(payload.favorite),
      localOnly: Boolean(payload.localOnly),
      createdAt: payload.createdAt || Date.now(),
      updatedAt: Date.now(),
      deletedAt: null,
    };

    db.insertSnippet(snippet);
    return snippet;
  });

  ipcMain.handle("snippets:duplicate-check", async (_, code: string, workspaceId: string | null) => {
    return db.findDuplicate(code, workspaceId);
  });

  ipcMain.handle("snippets:trash", async (_, id: string) => {
    db.moveToTrash(id);
    return { success: true };
  });

  ipcMain.handle("snippets:restore", async (_, id: string) => {
    db.restoreFromTrash(id);
    return { success: true };
  });

  ipcMain.handle("snippets:permanent-delete", async (_, id: string) => {
    db.permanentDeleteSnippet(id);
    return { success: true };
  });

  ipcMain.handle("snippets:empty-trash", async (_, workspaceId?: string | null) => {
    db.emptyTrash(workspaceId);
    return { success: true };
  });

  ipcMain.handle("snippets:update-group", async (_, snippetId: string, groupId: string | null) => {
    db.updateSnippetGroup(snippetId, groupId);
    return { success: true };
  });

  // --- Workspaces & Groups ---

  ipcMain.handle("workspaces:list", async () => {
    return db.listWorkspaces();
  });

  ipcMain.handle("workspaces:create", async (_, name: string) => {
    if (!name?.trim()) throw new Error("Workspace name required");
    return db.createWorkspace(name.trim());
  });

  ipcMain.handle("groups:list", async (_, workspaceId?: string | null) => {
    return db.listGroups(workspaceId);
  });

  ipcMain.handle("groups:create", async (_, name: string, workspaceId: string | null, color?: string) => {
    if (!name?.trim()) throw new Error("Group name required");
    return db.createGroup(name.trim(), workspaceId, color);
  });

  // --- Clipboard Actions ---

  ipcMain.handle("clipboard:read", async () => {
    return clipboard.readText();
  });

  ipcMain.handle("clipboard:write", async (_, text: string) => {
    clipboard.writeText(text);
    return { success: true };
  });

  ipcMain.handle("clipboard:save-snippet", async () => {
    return onSaveClipboard();
  });

  // --- Settings & Stats ---

  ipcMain.handle("settings:get", async (_, key: string, defaultValue: any) => {
    return db.getSetting(key, defaultValue);
  });

  ipcMain.handle("settings:set", async (_, key: string, value: any) => {
    db.setSetting(key, value);
    return { success: true };
  });

  ipcMain.handle("stats:get", async (_, workspaceId?: string | null) => {
    return db.getStats(workspaceId);
  });

  // --- Auth & Identity ---

  ipcMain.handle("auth:get-session", async () => {
    return tokenStore.loadSession();
  });

  ipcMain.handle("auth:login", async (_, provider: "google" | "github") => {
    await authServer.startLoginFlow(provider);
    return tokenStore.loadSession();
  });

  ipcMain.handle("auth:logout", async () => {
    tokenStore.clearSession();
    return { success: true };
  });

  // --- Window & Navigation ---

  ipcMain.handle("window:hide-palette", async () => {
    windows.hidePalette();
  });

  ipcMain.handle("window:show-library", async () => {
    windows.showLibrary();
  });

  ipcMain.handle("updater:check", async () => {
    return updater.checkForUpdates();
  });

  ipcMain.handle("updater:quit-and-install", async () => {
    updater.quitAndInstall();
  });

  ipcMain.handle("system:open-external", async (_, urlStr: string) => {
    try {
      const parsed = new URL(urlStr);
      // Strictly only allow https: URLs to external browser
      if (parsed.protocol === "https:") {
        shell.openExternal(urlStr);
      }
    } catch {
      // Ignored
    }
  });
}
