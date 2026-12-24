import { describe, it, expect, vi, beforeEach } from "vitest";
import { registerIpcHandlers } from "../src/main/ipc.js";

const registeredHandlers = new Map<string, (...args: any[]) => any>();

vi.mock("electron", () => ({
  ipcMain: {
    handle: (channel: string, handler: (...args: any[]) => any) => {
      registeredHandlers.set(channel, handler);
    },
  },
  clipboard: {
    writeText: vi.fn(),
    readText: vi.fn(),
  },
  shell: {
    openExternal: vi.fn(),
  },
  app: {
    getPath: () => "C:\\fake\\user\\data",
    getName: () => "KuraCode",
    getVersion: () => "0.1.0",
  },
  safeStorage: {
    isEncryptionAvailable: () => false,
  },
}));

describe("IPC Channels Allowlist and Registration", () => {
  beforeEach(() => {
    registeredHandlers.clear();
  });

  it("registers all required IPC channels strictly", () => {
    const mockDb: any = {
      searchSnippets: vi.fn(),
      listSnippets: vi.fn(),
      insertSnippet: vi.fn(),
      findDuplicate: vi.fn(),
      moveToTrash: vi.fn(),
      restoreFromTrash: vi.fn(),
      permanentDeleteSnippet: vi.fn(),
      emptyTrash: vi.fn(),
      updateSnippetGroup: vi.fn(),
      listWorkspaces: vi.fn().mockReturnValue([]),
      listGroups: vi.fn().mockReturnValue([]),
      createGroup: vi.fn(),
      getSetting: vi.fn(),
      setSetting: vi.fn(),
    };
    const mockTokenStore: any = {
      loadSession: vi.fn(),
      clearSession: vi.fn(),
    };
    const mockAuthServer: any = {
      startAuth: vi.fn(),
    };
    const mockUpdater: any = {
      checkForUpdates: vi.fn(),
      quitAndInstall: vi.fn(),
    };
    const mockWindows: any = {
      hidePalette: vi.fn(),
      showLibrary: vi.fn(),
    };
    const mockSaveClipboard = vi.fn();

    registerIpcHandlers(
      mockDb,
      mockTokenStore,
      mockAuthServer,
      mockUpdater,
      mockWindows,
      mockSaveClipboard
    );

    const requiredChannels = [
      "snippets:search",
      "snippets:list",
      "snippets:save",
      "snippets:duplicate-check",
      "snippets:trash",
      "snippets:restore",
      "snippets:permanent-delete",
      "snippets:empty-trash",
      "snippets:update-group",
      "workspaces:list",
      "workspaces:create",
      "groups:list",
      "groups:create",
      "clipboard:read",
      "clipboard:write",
      "clipboard:save-snippet",
      "settings:get",
      "settings:set",
      "stats:get",
      "auth:get-session",
      "auth:login",
      "auth:logout",
      "window:hide-palette",
      "window:show-library",
      "updater:check",
      "updater:quit-and-install",
      "system:open-external",
    ];

    for (const ch of requiredChannels) {
      expect(registeredHandlers.has(ch), `Expected channel ${ch} to be registered`).toBe(true);
    }
  });

  it("validates snippet:save rejects empty code", async () => {
    const mockDb: any = {
      insertSnippet: vi.fn(),
      findDuplicate: vi.fn(),
    };
    registerIpcHandlers(mockDb, {} as any, {} as any, {} as any, {} as any, vi.fn());

    const saveHandler = registeredHandlers.get("snippets:save")!;
    await expect(saveHandler({}, { code: "" })).rejects.toThrow("Snippet code cannot be empty");
    await expect(saveHandler({}, { code: "   " })).rejects.toThrow("Snippet code cannot be empty");
  });

  it("ensures system:open-external only allows https scheme", async () => {
    const { shell } = await import("electron");
    registerIpcHandlers({} as any, {} as any, {} as any, {} as any, {} as any, vi.fn());

    const openHandler = registeredHandlers.get("system:open-external")!;
    
    // File protocol should be ignored
    await openHandler({}, "file:///c:/passwords.txt");
    expect(shell.openExternal).not.toHaveBeenCalled();

    // Javascript protocol should be ignored
    await openHandler({}, "javascript:alert(1)");
    expect(shell.openExternal).not.toHaveBeenCalled();

    // Https should be opened safely
    await openHandler({}, "https://kuracode.wefik.world/pricing");
    expect(shell.openExternal).toHaveBeenCalledWith("https://kuracode.wefik.world/pricing");
  });
});
