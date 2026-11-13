import { contextBridge, ipcRenderer } from "electron";

export const kuraDesktopAPI = {
  // Snippets
  searchSnippets: (term: string, workspaceId: string | null) =>
    ipcRenderer.invoke("snippets:search", term, workspaceId),

  listSnippets: (options: any) =>
    ipcRenderer.invoke("snippets:list", options),

  saveSnippet: (payload: any) =>
    ipcRenderer.invoke("snippets:save", payload),

  duplicateCheck: (code: string, workspaceId: string | null) =>
    ipcRenderer.invoke("snippets:duplicate-check", code, workspaceId),

  trashSnippet: (id: string) =>
    ipcRenderer.invoke("snippets:trash", id),

  restoreSnippet: (id: string) =>
    ipcRenderer.invoke("snippets:restore", id),

  permanentDeleteSnippet: (id: string) =>
    ipcRenderer.invoke("snippets:permanent-delete", id),

  emptyTrash: (workspaceId?: string | null) =>
    ipcRenderer.invoke("snippets:empty-trash", workspaceId),

  updateSnippetGroup: (snippetId: string, groupId: string | null) =>
    ipcRenderer.invoke("snippets:update-group", snippetId, groupId),

  // Workspaces & Groups
  listWorkspaces: () =>
    ipcRenderer.invoke("workspaces:list"),

  createWorkspace: (name: string) =>
    ipcRenderer.invoke("workspaces:create", name),

  listGroups: (workspaceId?: string | null) =>
    ipcRenderer.invoke("groups:list", workspaceId),

  createGroup: (name: string, workspaceId: string | null, color?: string) =>
    ipcRenderer.invoke("groups:create", name, workspaceId, color),

  // Clipboard
  readClipboard: () =>
    ipcRenderer.invoke("clipboard:read"),

  writeClipboard: (text: string) =>
    ipcRenderer.invoke("clipboard:write", text),

  saveClipboardSnippet: () =>
    ipcRenderer.invoke("clipboard:save-snippet"),

  // Settings & Stats
  getSetting: (key: string, defaultValue: any) =>
    ipcRenderer.invoke("settings:get", key, defaultValue),

  setSetting: (key: string, value: any) =>
    ipcRenderer.invoke("settings:set", key, value),

  getStats: (workspaceId?: string | null) =>
    ipcRenderer.invoke("stats:get", workspaceId),

  // Identity & Auth
  getSession: () =>
    ipcRenderer.invoke("auth:get-session"),

  login: (provider: "google" | "github") =>
    ipcRenderer.invoke("auth:login", provider),

  logout: () =>
    ipcRenderer.invoke("auth:logout"),

  // Windows & Navigation
  hidePalette: () =>
    ipcRenderer.invoke("window:hide-palette"),

  showLibrary: () =>
    ipcRenderer.invoke("window:show-library"),

  // Updates & External
  checkForUpdates: () =>
    ipcRenderer.invoke("updater:check"),

  quitAndInstall: () =>
    ipcRenderer.invoke("updater:quit-and-install"),

  openExternal: (url: string) =>
    ipcRenderer.invoke("system:open-external", url),
};

contextBridge.exposeInMainWorld("kuraDesktop", kuraDesktopAPI);
