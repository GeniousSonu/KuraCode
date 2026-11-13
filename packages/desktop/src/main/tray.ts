import { Tray, Menu, nativeTheme, app, nativeImage } from "electron";
import path from "node:path";
import fs from "node:fs";
import type { WindowManager } from "./windows.js";
import type { DesktopDatabase } from "./database.js";

declare const __dirname: string;

export class DesktopTrayManager {
  private tray: Tray | null = null;
  private windows: WindowManager;
  private db: DesktopDatabase;
  private onSaveClipboard: () => void;
  private onCheckUpdates: () => void;

  constructor(
    windows: WindowManager,
    db: DesktopDatabase,
    onSaveClipboard: () => void,
    onCheckUpdates: () => void
  ) {
    this.windows = windows;
    this.db = db;
    this.onSaveClipboard = onSaveClipboard;
    this.onCheckUpdates = onCheckUpdates;
  }

  init(): void {
    const icon = this.getTrayIcon();
    this.tray = new Tray(icon);
    this.tray.setToolTip("KuraCode — Offline Code Snippets");

    this.updateContextMenu();

    this.tray.on("click", () => {
      this.windows.showPalette();
    });

    this.tray.on("double-click", () => {
      this.windows.showLibrary();
    });

    nativeTheme.on("updated", () => {
      if (this.tray) {
        this.tray.setImage(this.getTrayIcon());
      }
    });
  }

  updateContextMenu(): void {
    if (!this.tray) return;

    const activeWsId = this.db.getSetting<string | null>("activeWorkspaceId", null);
    const workspaces = this.db.listWorkspaces();
    const currentWs = workspaces.find((w) => w.id === activeWsId) || workspaces[0];

    const contextMenu = Menu.buildFromTemplate([
      {
        label: "KuraCode",
        enabled: false,
      },
      { type: "separator" },
      {
        label: "Open Library",
        click: () => this.windows.showLibrary(),
      },
      {
        label: "Quick Palette (Ctrl+Alt+K)",
        click: () => this.windows.showPalette(),
      },
      {
        label: "Save clipboard as snippet (Ctrl+Alt+S)",
        click: () => this.onSaveClipboard(),
      },
      { type: "separator" },
      {
        label: `Active: ${currentWs?.name || "Personal Space"}`,
        submenu: workspaces.map((ws) => ({
          label: ws.name,
          type: "radio",
          checked: ws.id === (currentWs?.id || "ws_personal"),
          click: () => {
            this.db.setSetting("activeWorkspaceId", ws.id);
            this.updateContextMenu();
          },
        })),
      },
      { type: "separator" },
      {
        label: "Check for updates...",
        click: () => this.onCheckUpdates(),
      },
      {
        label: "Preferences...",
        click: () => {
          this.windows.showLibrary();
          // Library UI will navigate to Settings view
        },
      },
      { type: "separator" },
      {
        label: "Quit KuraCode",
        click: () => {
          (app as any).isQuitting = true;
          app.quit();
        },
      },
    ]);

    this.tray.setContextMenu(contextMenu);
  }

  private getTrayIcon(): Electron.NativeImage {
    // If dark theme, taskbar is dark -> use light icon. If light theme, taskbar is light -> use dark icon.
    const isDark = nativeTheme.shouldUseDarkColors;
    const iconName = isDark ? "icon-light-16.png" : "icon-dark-16.png";

    // Look in brand generated
    const searchPaths = [
      path.join(__dirname, "../../../brand/generated/action", iconName),
      path.join(__dirname, "../../brand/generated/action", iconName),
      path.join(process.cwd(), "brand/generated/action", iconName),
    ];

    for (const p of searchPaths) {
      if (fs.existsSync(p)) {
        return nativeImage.createFromPath(p);
      }
    }

    // Fallback: empty 16x16 icon
    return nativeImage.createEmpty();
  }
}
