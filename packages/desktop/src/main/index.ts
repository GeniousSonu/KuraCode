import { app, globalShortcut, clipboard, dialog } from "electron";
import { computeContentHash } from "@kuracode/config";
import { DesktopDatabase } from "./database.js";
import { DesktopTokenStore } from "./token-store.js";
import { DesktopAuthServer } from "./auth-server.js";
import { WindowManager } from "./windows.js";
import { DesktopTrayManager } from "./tray.js";
import { DesktopUpdater } from "./updater.js";
import { registerIpcHandlers } from "./ipc.js";
import type { DesktopSnippet } from "./types.js";

// Ensure single instance
const hasLock = app.requestSingleInstanceLock();
if (!hasLock) {
  app.quit();
  process.exit(0);
}

const db = new DesktopDatabase();
const tokenStore = new DesktopTokenStore();
const authServer = new DesktopAuthServer(tokenStore);
const windows = new WindowManager();
const updater = new DesktopUpdater();

// Core Save Clipboard Handler
async function handleSaveClipboard(): Promise<DesktopSnippet | null> {
  const text = String(clipboard.readText() || "").trim();
  if (!text) return null;

  const activeWsId = db.getSetting<string | null>("activeWorkspaceId", null);
  const dupMode = db.getSetting<string>("duplicateHandling", "ask");

  const existing = db.findDuplicate(text, activeWsId);
  if (existing) {
    if (dupMode === "skip") {
      return null;
    }
    if (dupMode === "ask") {
      // Focus palette to present duplicate prompt or show dialog
      windows.showPalette();
      return existing;
    }
  }

  const snippet: DesktopSnippet = {
    id: `snip_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    workspaceId: activeWsId,
    title: text.slice(0, 40).replace(/\n/g, " ").trim() || "Saved snippet",
    code: text,
    language: "text",
    origin: "paste",
    contentHash: computeContentHash(text),
    tags: [],
    groupId: null,
    pinned: false,
    favorite: false,
    localOnly: false,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    deletedAt: null,
  };

  db.insertSnippet(snippet);
  return snippet;
}

// Tray Manager
const trayManager = new DesktopTrayManager(
  windows,
  db,
  () => { handleSaveClipboard(); },
  () => {
    updater.checkForUpdates().then((res) => {
      if (res.status === "not-available") {
        dialog.showMessageBox({
          type: "info",
          title: "KuraCode Update",
          message: res.message || "You are running the latest version of KuraCode.",
        });
      } else if (res.status === "managed") {
        dialog.showMessageBox({
          type: "info",
          title: "KuraCode Update",
          message: res.message || "Updates are managed by your package manager.",
        });
      }
    });
  }
);

// Register second-instance handler for CLI flags (--palette, --save-clipboard)
app.on("second-instance", (_, argv) => {
  if (argv.includes("--palette")) {
    windows.showPalette();
    return;
  }
  if (argv.includes("--save-clipboard")) {
    handleSaveClipboard();
    return;
  }
  // Default: restore library window
  windows.showLibrary();
});

app.whenReady().then(() => {
  // Purge expired trash on launch
  const retentionDays = db.getSetting<number>("trashRetentionDays", 30) as any;
  db.purgeExpiredTrash(retentionDays);

  // Initialize Tray
  trayManager.init();

  // Register IPC handlers
  registerIpcHandlers(db, tokenStore, authServer, updater, windows, handleSaveClipboard);

  // Register Global Shortcuts
  const paletteHotkey = db.getSetting<string>("paletteHotkey", "CommandOrControl+Alt+K");
  const saveClipboardHotkey = db.getSetting<string>("saveClipboardHotkey", "CommandOrControl+Alt+S");

  try {
    globalShortcut.register(paletteHotkey, () => {
      windows.showPalette();
    });
  } catch {
    console.warn(`[kura-desktop] Failed to register global shortcut: ${paletteHotkey}`);
  }

  try {
    globalShortcut.register(saveClipboardHotkey, () => {
      handleSaveClipboard();
    });
  } catch {
    console.warn(`[kura-desktop] Failed to register global shortcut: ${saveClipboardHotkey}`);
  }

  // Handle command-line arguments on initial launch
  const args = process.argv;
  if (args.includes("--palette")) {
    windows.showPalette();
  } else if (args.includes("--save-clipboard")) {
    handleSaveClipboard();
  } else if (!args.includes("--hidden")) {
    // Show palette on initial launch unless started with --hidden (autostart)
    windows.showPalette();
  }
});

app.on("will-quit", () => {
  globalShortcut.unregisterAll();
  db.close();
});

app.on("window-all-closed", () => {
  // Calm tray mode: keep app running in tray when windows are closed
});
