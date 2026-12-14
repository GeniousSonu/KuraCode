/**
 * KuraCode Options & Settings Page Controller
 */
import { getAppUrls } from "@kuracode/config/urls";
import { listAllSnippets } from "../shared/storage";
import { checkAuthConnectivity } from "../shared/auth";
import { copySyncDiagnostics, getSyncDiagnostics } from "../shared/sync-client";
import {
  getInlineSettings,
  saveInlineSettings,
  type InlineButtonMode,
} from "../shared/inline-settings";

interface KuraSettings {
  wrapLines: boolean;
  tabSize: number;
  lineNumbers: boolean;
  secretScan: boolean;
  stripUrls: boolean;
}

const SETTINGS_KEY = "kuracode.settings.v1";

const DEFAULT_SETTINGS: KuraSettings = {
  wrapLines: true,
  tabSize: 2,
  lineNumbers: false,
  secretScan: true,
  stripUrls: true,
};

async function getStoredSettings(): Promise<KuraSettings> {
  if (typeof chrome === "undefined" || !chrome.storage?.local) {
    return DEFAULT_SETTINGS;
  }
  const data = (await chrome.storage.local.get(SETTINGS_KEY)) as Record<string, unknown>;
  const raw = data[SETTINGS_KEY] as Partial<KuraSettings> | undefined;
  return { ...DEFAULT_SETTINGS, ...raw };
}

async function saveStoredSettings(patch: Partial<KuraSettings>): Promise<void> {
  const cur = await getStoredSettings();
  const next = { ...cur, ...patch };
  if (typeof chrome !== "undefined" && chrome.storage?.local) {
    await chrome.storage.local.set({ [SETTINGS_KEY]: next });
  }
  showToast("Settings saved");
}

function showToast(msg: string): void {
  const toast = document.getElementById("toast");
  if (!toast) return;
  toast.textContent = msg;
  toast.classList.add("show");
  window.setTimeout(() => toast.classList.remove("show"), 2000);
}

document.addEventListener("DOMContentLoaded", async () => {
  const settings = await getStoredSettings();

  const wrapCheck = document.getElementById("setting-wrap") as HTMLInputElement | null;
  const tabSelect = document.getElementById("setting-tab-size") as HTMLSelectElement | null;
  const lineNumbersCheck = document.getElementById("setting-line-numbers") as HTMLInputElement | null;
  const secretScanCheck = document.getElementById("setting-secret-scan") as HTMLInputElement | null;
  const stripUrlsCheck = document.getElementById("setting-strip-urls") as HTMLInputElement | null;

  if (wrapCheck) {
    wrapCheck.checked = settings.wrapLines;
    wrapCheck.addEventListener("change", () => saveStoredSettings({ wrapLines: wrapCheck.checked }));
  }

  if (tabSelect) {
    tabSelect.value = String(settings.tabSize);
    tabSelect.addEventListener("change", () => saveStoredSettings({ tabSize: Number(tabSelect.value) }));
  }

  if (lineNumbersCheck) {
    lineNumbersCheck.checked = settings.lineNumbers;
    lineNumbersCheck.addEventListener("change", () => saveStoredSettings({ lineNumbers: lineNumbersCheck.checked }));
  }

  if (secretScanCheck) {
    secretScanCheck.checked = settings.secretScan;
    secretScanCheck.addEventListener("change", () => saveStoredSettings({ secretScan: secretScanCheck.checked }));
  }

  if (stripUrlsCheck) {
    stripUrlsCheck.checked = settings.stripUrls;
    stripUrlsCheck.addEventListener("change", () => saveStoredSettings({ stripUrls: stripUrlsCheck.checked }));
  }

  // Inline Capture Settings
  const inlineSettings = await getInlineSettings();
  const inlineModeSelect = document.getElementById("setting-inline-mode") as HTMLSelectElement | null;
  const manageHostsBtn = document.getElementById("btn-manage-disabled-hosts") as HTMLButtonElement | null;
  const hostsListDiv = document.getElementById("disabled-hosts-list") as HTMLDivElement | null;
  const hostsDesc = document.getElementById("disabled-hosts-desc") as HTMLSpanElement | null;

  if (inlineModeSelect) {
    inlineModeSelect.value = inlineSettings.mode;
    inlineModeSelect.addEventListener("change", async () => {
      await saveInlineSettings({ mode: inlineModeSelect.value as InlineButtonMode });
      showToast("Inline capture mode updated");
    });
  }

  function renderHostsList(): void {
    if (!hostsListDiv || !hostsDesc) return;
    const count = inlineSettings.disabledHosts.length;
    hostsDesc.textContent = count === 0 ? "No websites disabled (active everywhere)" : `${count} website(s) disabled`;

    if (count === 0) {
      hostsListDiv.innerHTML = '<span style="color: var(--text-muted);">No domains currently disabled.</span>';
      return;
    }

    hostsListDiv.innerHTML = `
      <div style="display: flex; flex-direction: column; gap: 6px;">
        ${inlineSettings.disabledHosts
          .map(
            (host) => `
          <div style="display: flex; justify-content: space-between; align-items: center; padding: 4px 8px; background: rgba(255,255,255,0.04); border-radius: 4px;">
            <span>${host}</span>
            <button type="button" data-remove-host="${host}" style="background: none; border: none; color: var(--color-danger); cursor: pointer; font-size: 11px;">Remove</button>
          </div>
        `
          )
          .join("")}
      </div>
    `;

    hostsListDiv.querySelectorAll<HTMLButtonElement>("button[data-remove-host]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const hostToRemove = btn.getAttribute("data-remove-host");
        if (!hostToRemove) return;
        inlineSettings.disabledHosts = inlineSettings.disabledHosts.filter((h) => h !== hostToRemove);
        await saveInlineSettings({ disabledHosts: inlineSettings.disabledHosts });
        renderHostsList();
        showToast(`Re-enabled inline capture for ${hostToRemove}`);
      });
    });
  }

  if (manageHostsBtn && hostsListDiv) {
    renderHostsList();
    manageHostsBtn.addEventListener("click", () => {
      const isHidden = hostsListDiv.style.display === "none";
      hostsListDiv.style.display = isHidden ? "block" : "none";
      manageHostsBtn.textContent = isHidden ? "Hide List" : "Manage Sites";
    });
  }

  // Test API Server & CORS Connectivity
  const testBtn = document.getElementById("btn-test-connection") as HTMLButtonElement | null;
  const resultDiv = document.getElementById("connection-test-result") as HTMLDivElement | null;
  if (testBtn && resultDiv) {
    testBtn.addEventListener("click", async () => {
      const apiHost = (() => {
        try {
          return new URL(getAppUrls().apiBaseUrl).host;
        } catch {
          return "backend server";
        }
      })();

      testBtn.disabled = true;
      testBtn.textContent = "Testing...";
      resultDiv.style.display = "block";
      resultDiv.style.background = "var(--bg-surface-elevated)";
      resultDiv.style.color = "var(--text-secondary)";
      resultDiv.textContent = `Connecting to KuraCode server (${apiHost})...`;

      try {
        const check = await checkAuthConnectivity();
        if (check.ok) {
          resultDiv.style.background = "rgba(0, 185, 108, 0.15)";
          resultDiv.style.color = "#00b96c";
          resultDiv.textContent = `✔ Connected to KuraCode API (${apiHost}) — Health: OK, CORS Preflight: OK`;
        } else {
          // Probe fallback host (appBaseUrl)
          const fallbackBase = getAppUrls().appBaseUrl;
          const fallbackHost = (() => {
            try {
              return new URL(fallbackBase).host;
            } catch {
              return "fallback server";
            }
          })();
          const fallbackCheck = await checkAuthConnectivity(fallbackBase);
          if (fallbackCheck.ok) {
            resultDiv.style.background = "rgba(0, 185, 108, 0.15)";
            resultDiv.style.color = "#00b96c";
            resultDiv.textContent = `✔ Connected via fallback (${fallbackHost}) — Health: OK, CORS Preflight: OK (Primary ${apiHost}: ${check.statusClass || "unreachable"})`;
          } else {
            resultDiv.style.background = "rgba(239, 68, 68, 0.15)";
            resultDiv.style.color = "#ef4444";
            const classDesc = check.statusClass ? `[${check.statusClass}] ` : "";
            resultDiv.textContent = `✗ Connection Failed: ${classDesc}${check.error || "Unable to reach server"}. Both ${apiHost} and ${fallbackHost} unreachable.`;
          }
        }
      } catch (err: any) {
        resultDiv.style.background = "rgba(239, 68, 68, 0.15)";
        resultDiv.style.color = "#ef4444";
        resultDiv.textContent = `✗ Connection Failed: ${err.message || "Unknown error"}`;
      } finally {
        testBtn.disabled = false;
        testBtn.textContent = "Test Connection";
      }
    });
  }

  // Sync Health & Diagnostics
  const copySyncBtn = document.getElementById("btn-copy-sync-diagnostics") as HTMLButtonElement | null;
  const syncDetailsDiv = document.getElementById("sync-diagnostics-details") as HTMLDivElement | null;
  const syncSummaryDesc = document.getElementById("sync-diagnostics-summary") as HTMLElement | null;

  // Initial diagnostics summary
  getSyncDiagnostics().then((diag) => {
    if (syncSummaryDesc) {
      const stateBadge = ({ synced: "✓ Synced", syncing: "⟳ Syncing", local_only: "○ Local only", offline: "○ Offline" } as Record<string, string>)[diag.state] ?? "✗ Error";
      const last = diag.lastSyncedAt ? new Date(diag.lastSyncedAt).toLocaleString() : "never";
      const kept = diag.localOnlySnippetCount ? ` · ${diag.localOnlySnippetCount} kept on this device (possible secrets)` : "";
      syncSummaryDesc.textContent = `${stateBadge} · Last sync: ${last}${kept}${diag.lastError ? ` · ${diag.lastError}` : ""}`;
    }
  }).catch(() => {});

  if (copySyncBtn) {
    copySyncBtn.addEventListener("click", async () => {
      copySyncBtn.disabled = true;
      copySyncBtn.textContent = "Gathering...";
      try {
        const json = await copySyncDiagnostics();
        if (syncDetailsDiv) {
          syncDetailsDiv.style.display = "block";
          syncDetailsDiv.textContent = json;
        }
        showToast("Sync diagnostics copied to clipboard");
      } catch (err: any) {
        showToast(`Failed to copy: ${err.message}`);
      } finally {
        copySyncBtn.disabled = false;
        copySyncBtn.textContent = "Copy Sync Diagnostics";
      }
    });
  }

  // Export Diagnostics (sanitized, 0 code)
  document.getElementById("btn-export-diagnostics")?.addEventListener("click", async () => {
    const snippets = await listAllSnippets();
    const manifest = chrome.runtime?.getManifest ? chrome.runtime.getManifest() : { version: "0.8.0" };
    const bundle = {
      app: "KuraCode",
      version: manifest.version,
      timestamp: new Date().toISOString(),
      userAgent: navigator.userAgent,
      platform: navigator.platform,
      totalSnippets: snippets.length,
      languages: Array.from(new Set(snippets.map((s) => s.language))),
      settings,
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `kuracode-diagnostics-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Diagnostic bundle downloaded");
  });

  // Report Problem
  document.getElementById("btn-report-issue")?.addEventListener("click", () => {
    const urls = getAppUrls();
    window.open(urls.supportUrl, "_blank");
  });

  // Backup JSON
  document.getElementById("btn-export-data")?.addEventListener("click", async () => {
    const snippets = await listAllSnippets();
    const blob = new Blob([JSON.stringify(snippets, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `kuracode-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${snippets.length} snippets`);
  });

  // Clear data
  document.getElementById("btn-clear-data")?.addEventListener("click", async () => {
    if (confirm("Are you sure you want to clear all snippets and settings? This cannot be undone.")) {
      if (typeof chrome !== "undefined" && chrome.storage?.local) {
        await chrome.storage.local.clear();
      }
      showToast("All data cleared");
      window.setTimeout(() => location.reload(), 1000);
    }
  });
});

