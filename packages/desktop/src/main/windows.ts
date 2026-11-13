import { BrowserWindow, app, screen } from "electron";
import path from "node:path";
declare const __dirname: string;

export class WindowManager {
  private paletteWin: BrowserWindow | null = null;
  private libraryWin: BrowserWindow | null = null;

  getPaletteWindow(): BrowserWindow | null {
    return this.paletteWin;
  }

  getLibraryWindow(): BrowserWindow | null {
    return this.libraryWin;
  }

  showPalette(): void {
    if (this.paletteWin && !this.paletteWin.isDestroyed()) {
      const display = screen.getPrimaryDisplay();
      const { width, height } = display.workAreaSize;
      const palWidth = 600;
      const palHeight = 420;
      const x = Math.round((width - palWidth) / 2);
      const y = Math.round((height - palHeight) / 3); // upper third of screen

      this.paletteWin.setBounds({ x, y, width: palWidth, height: palHeight });
      this.paletteWin.show();
      this.paletteWin.focus();
      return;
    }

    const display = screen.getPrimaryDisplay();
    const { width, height } = display.workAreaSize;
    const palWidth = 600;
    const palHeight = 420;
    const x = Math.round((width - palWidth) / 2);
    const y = Math.round((height - palHeight) / 3);

    this.paletteWin = new BrowserWindow({
      width: palWidth,
      height: palHeight,
      x,
      y,
      frame: false,
      transparent: false,
      backgroundColor: "#0c0d10",
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: false,
      show: false,
      webPreferences: {
        preload: path.join(__dirname, "../preload/index.js"),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    const paletteHtml = path.join(__dirname, "../renderer/palette.html");
    this.paletteWin.loadFile(paletteHtml);

    this.paletteWin.once("ready-to-show", () => {
      this.paletteWin?.show();
      this.paletteWin?.focus();
    });

    this.paletteWin.on("blur", () => {
      // Auto-hide palette when clicking outside
      if (this.paletteWin && !this.paletteWin.isDestroyed()) {
        this.paletteWin.hide();
      }
    });
  }

  hidePalette(): void {
    if (this.paletteWin && !this.paletteWin.isDestroyed()) {
      this.paletteWin.hide();
    }
  }

  showLibrary(): void {
    if (this.libraryWin && !this.libraryWin.isDestroyed()) {
      if (this.libraryWin.isMinimized()) this.libraryWin.restore();
      this.libraryWin.show();
      this.libraryWin.focus();
      return;
    }

    this.libraryWin = new BrowserWindow({
      width: 960,
      height: 680,
      minWidth: 780,
      minHeight: 520,
      backgroundColor: "#0c0d10",
      show: false,
      title: "KuraCode",
      webPreferences: {
        preload: path.join(__dirname, "../preload/index.js"),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    const libraryHtml = path.join(__dirname, "../renderer/library.html");
    this.libraryWin.loadFile(libraryHtml);

    this.libraryWin.once("ready-to-show", () => {
      this.libraryWin?.show();
      this.libraryWin?.focus();
    });

    this.libraryWin.on("close", (e) => {
      // If closing window, hide to tray instead of quitting app
      if (!(app as any).isQuitting) {
        e.preventDefault();
        this.libraryWin?.hide();
      }
    });
  }
}
