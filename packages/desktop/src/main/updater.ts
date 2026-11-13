import { app } from "electron";
import fs from "node:fs";

export interface UpdateInfo {
  status: "idle" | "checking" | "available" | "not-available" | "downloading" | "downloaded" | "managed" | "error";
  version?: string;
  releaseNotes?: string;
  progressPercent?: number;
  message?: string;
}

export class DesktopUpdater {
  private currentStatus: UpdateInfo = { status: "idle" };
  private onStatusChangeCallback?: (info: UpdateInfo) => void;

  constructor() {
    this.detectInstallType();
  }

  onStatusChange(cb: (info: UpdateInfo) => void): void {
    this.onStatusChangeCallback = cb;
  }

  getStatus(): UpdateInfo {
    return { ...this.currentStatus };
  }

  detectInstallType(): "nsis" | "appimage" | "deb" | "rpm" | "dev" {
    if (!app.isPackaged) return "dev";
    if (process.env.APPIMAGE) return "appimage";
    if (process.platform === "linux") {
      // Check if installed in /usr/bin or /opt/kuracode
      if (fs.existsSync("/etc/debian_version")) return "deb";
      if (fs.existsSync("/etc/redhat-release") || fs.existsSync("/etc/fedora-release")) return "rpm";
    }
    return "nsis";
  }

  async checkForUpdates(): Promise<UpdateInfo> {
    const installType = this.detectInstallType();

    if (installType === "deb" || installType === "rpm") {
      this.currentStatus = {
        status: "managed",
        message: installType === "deb"
          ? "Updates are managed by APT (run 'sudo apt update && sudo apt upgrade kuracode')."
          : "Updates are managed by DNF/RPM (run 'sudo dnf upgrade kuracode').",
      };
      this.notify();
      return this.currentStatus;
    }

    if (installType === "dev") {
      this.currentStatus = {
        status: "not-available",
        message: "Development environment. Auto-update disabled.",
      };
      this.notify();
      return this.currentStatus;
    }

    this.currentStatus = { status: "checking" };
    this.notify();

    try {
      // Lazy load electron-updater only in packaged production builds
      const { autoUpdater } = await import("electron-updater");
      autoUpdater.autoDownload = true;
      autoUpdater.autoInstallOnAppQuit = true;

      autoUpdater.on("update-available", (info: any) => {
        this.currentStatus = {
          status: "available",
          version: info.version,
          releaseNotes: typeof info.releaseNotes === "string" ? info.releaseNotes : "",
        };
        this.notify();
      });

      autoUpdater.on("download-progress", (progress: any) => {
        this.currentStatus = {
          status: "downloading",
          progressPercent: Math.round(progress.percent),
        };
        this.notify();
      });

      autoUpdater.on("update-downloaded", (info: any) => {
        this.currentStatus = {
          status: "downloaded",
          version: info.version,
          message: "Update downloaded. It will be installed on restart.",
        };
        this.notify();
      });

      autoUpdater.on("update-not-available", () => {
        this.currentStatus = {
          status: "not-available",
          message: "You are running the latest version.",
        };
        this.notify();
      });

      autoUpdater.on("error", (err: any) => {
        this.currentStatus = {
          status: "error",
          message: err?.message || String(err),
        };
        this.notify();
      });

      await autoUpdater.checkForUpdates();
    } catch (err: any) {
      this.currentStatus = {
        status: "error",
        message: err?.message || "Failed to check for updates",
      };
      this.notify();
    }

    return this.currentStatus;
  }

  quitAndInstall(): void {
    import("electron-updater").then(({ autoUpdater }) => {
      autoUpdater.quitAndInstall();
    }).catch(() => {
      app.quit();
    });
  }

  private notify() {
    if (this.onStatusChangeCallback) {
      this.onStatusChangeCallback(this.currentStatus);
    }
  }
}
