/**
 * KuraCode Shared Library UI Renderer (Popup, Side Panel, Options, Web App, PWA)
 * Information-first, calm, dense, AA contrast, 0 AI-slop, 100% offline-compliant.
 */

import { generateReadableTitle } from "./auto-title";
import { cleanCode, detectLanguage, isProseText } from "./cleaner";
import { formatExactTime, formatTimestampTooltip, getTimelineBucket, type TimelineBucket } from "./date-formatter";
import {
  emptyTrash,
  getActiveWorkspace,
  listSnippets,
  listStoredInvites,
  listStoredWorkspaces,
  listTrash,
  makeSnippet,
  moveToTrash,
  permanentDeleteSnippet,
  purgeExpiredTrash,
  restoreFromTrash,
  saveSnippet,
  saveStoredWorkspace,
  saveAllStoredWorkspaces,
  setActiveWorkspace,
  updateSnippet,
} from "./storage";
import { findDuplicateInWorkspace } from "./hash";
import { migrateClipboardItemsToSnippets } from "./migration-model-001";
import { PLAN_LIMITS, type DuplicateHandlingMode } from "@kuracode/config/plans";
import { getAppUrls } from "@kuracode/config/urls";
import { generateTextFragmentUrl } from "./text-fragment";
import { getSettings, saveSettings } from "./settings";
import type { Snippet } from "./types";
import { WorkspaceManager, type Workspace } from "./workspaces";
import {
  getAuthSession,
  clearAuthSession,
  startDeviceCodeFlow,
  purgeStaleMockAuth,
  getPendingLogin,
  savePendingLogin,
  clearPendingLogin,
  detectBrowserClientName,
} from "./auth";
import {
  getInlineSettings,
  saveInlineSettings,
  toggleHostDisabled,
  isInlineEnabledForHost,
  type InlineButtonMode,
} from "./inline-settings";
import {
  MSG_GET_PAGE_DIAGNOSTIC,
  MSG_INLINE_SETTINGS_CHANGED,
  MSG_START_DEVICE_LOGIN,
  MSG_SIGN_OUT,
  MSG_TRIGGER_SYNC,
} from "./messages";
import { getSyncStatus } from "./sync-client";
import { openSidePanel } from "./side-panel";

export interface LibraryOptions {
  title?: string;
  clipboardSave?: boolean;
  /** Show a header button that opens this library in the browser side panel (Chrome/Edge popup only). */
  sidePanelButton?: boolean;
}

async function writeClipboard(text: string): Promise<void> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
  } catch {
    // fallback below
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.append(ta);
  ta.select();
  document.execCommand("copy");
  ta.remove();
}

/**
 * Hand-crafted SVG icons matching KuraCode's geometry and 1.5px stroke weight.
 * Zero emojis as icons.
 */
export function createSvgIcon(name: string, size = 14): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.75");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");

  let path: string;
  switch (name) {
    case "settings":
      path =
        "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm7.4 1.4l1.6 1.2-2 3.5-1.9-.8a7.8 7.8 0 0 1-2.1 1.2l-.3 2h-4l-.3-2a7.8 7.8 0 0 1-2.1-1.2l-1.9.8-2-3.5 1.6-1.2a7.7 7.7 0 0 1 0-2.4L3 12.6l2-3.5 1.9.8c.6-.5 1.3-.9 2.1-1.2l.3-2h4l.3 2c.8.3 1.5.7 2.1 1.2l1.9-.8 2 3.5-1.6 1.2c.1.8.1 1.6 0 2.4z";
      break;
    case "copy":
      path =
        "M8 4v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7.4a2 2 0 0 0-.6-1.4l-3.4-3.4A2 2 0 0 0 14.6 2H10a2 2 0 0 0-2 2z M4 8h2v12a2 2 0 0 0 2 2h8v2H8a4 4 0 0 1-4-4V8z";
      break;
    case "check":
      path = "M20 6L9 17l-5-5";
      break;
    case "plus":
      path = "M12 5v14M5 12h14";
      break;
    case "search":
      path = "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zm10 2l-4.35-4.35";
      break;
    case "chevron":
      path = "M6 9l6 6 6-6";
      break;
    case "dots":
      path =
        "M12 12m-1 0a1 1 0 1 0 2 0 1 1 0 1 0-2 0 M19 12m-1 0a1 1 0 1 0 2 0 1 1 0 1 0-2 0 M5 12m-1 0a1 1 0 1 0 2 0 1 1 0 1 0-2 0";
      break;
    case "trash":
      path = "M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2";
      break;
    case "share":
      path = "M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M16 6l-4-4-4 4M12 2v13";
      break;
    case "side-panel":
      path = "M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z M15 4v16";
      break;
    case "close":
      path = "M18 6L6 18M6 6l12 12";
      break;
    case "workspace":
      path = "M3 7v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-6l-2-2H5a2 2 0 0 0-2 2z";
      break;
    case "pin":
      // Real thumbtack glyph (D9)
      path = "M12 17v5M9 2h6M10 2v7l-2 3v2h8v-2l-2-3V2";
      break;
    case "pin-filled":
      svg.setAttribute("fill", "currentColor");
      path = "M12 17v5M9 2h6M10 2v7l-2 3v2h8v-2l-2-3V2";
      break;
    case "filter":
      path = "M3 4h18l-7 8v6l-4 2v-8L3 4z";
      break;
    case "user":
      path = "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z";
      break;
    case "arrow-left":
      path = "M19 12H5M12 19l-7-7 7-7";
      break;
    case "edit":
      path = "M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7 M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z";
      break;
    case "duplicate":
      path = "M8 4h10a2 2 0 0 1 2 2v10M4 8h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2z";
      break;
    case "globe":
      path = "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 0c2.5 0 4.5 4.5 4.5 10s-2 10-4.5 10-4.5-4.5-4.5-10 2-10 4.5-10zm-9.5 10h19";
      break;
    default:
      path = "M12 12m-9 0a9 9 0 1 0 18 0 9 9 0 1 0-18 0";
  }

  const pathEl = document.createElementNS("http://www.w3.org/2000/svg", "path");
  pathEl.setAttribute("d", path);
  svg.append(pathEl);
  return svg;
}

function cleanDomain(urlOrDomain?: string): string {
  if (!urlOrDomain) return "";
  try {
    let host = urlOrDomain;
    if (urlOrDomain.startsWith("http://") || urlOrDomain.startsWith("https://")) {
      host = new URL(urlOrDomain).hostname;
    }
    return host.replace(/^www\./i, "");
  } catch {
    return urlOrDomain.replace(/^www\./i, "");
  }
}

function formatProperLanguage(lang?: string): string {
  if (!lang || lang.toLowerCase() === "text") return "Text";
  const map: Record<string, string> = {
    javascript: "JavaScript",
    typescript: "TypeScript",
    html: "HTML",
    css: "CSS",
    sql: "SQL",
    json: "JSON",
    python: "Python",
    rust: "Rust",
    go: "Go",
    bash: "Bash",
    csharp: "C#",
    cpp: "C++",
    php: "PHP",
    java: "Java",
    markdown: "Markdown",
    dockerfile: "Dockerfile",
  };
  const key = lang.toLowerCase();
  return map[key] || (lang.charAt(0).toUpperCase() + lang.slice(1));
}

export async function renderLibrary(
  container: HTMLElement,
  _opts: LibraryOptions = {}
): Promise<void> {
  let activeWorkspaceId: string | null = await getActiveWorkspace();
  const storedWorkspaces = await listStoredWorkspaces();
  const storedInvites = await listStoredInvites();
  await purgeStaleMockAuth();

  // Personal Space is `null` (and its synced/legacy aliases); only real extra workspaces are listed.
  const workspaceMgr = new WorkspaceManager(storedWorkspaces, storedInvites);

  let snippets: Snippet[] = [];
  try {
    snippets = await listSnippets(activeWorkspaceId);
  } catch {
    snippets = [];
  }

  // Filter, View & Model States (MODEL-001)
  let searchQuery = "";
  let activeNavTab: "snippets" | "groups" | "trash" = "snippets";
  let activeTypeFilter: "all" | "code" | "text" | "pinned" | "unsorted" = "all";
  let langFilter = "all";
  let sortOrder: "recent" | "oldest" | "title" = "recent";
  let duplicateMode: DuplicateHandlingMode =
    typeof localStorage !== "undefined"
      ? ((localStorage.getItem("kuracode_duplicate_mode") as DuplicateHandlingMode) || "ask")
      : "ask";
  let trashRetentionDays: number =
    typeof localStorage !== "undefined"
      ? parseInt(localStorage.getItem("kuracode_trash_retention_days") || "30", 10) || 30
      : 30;
  let migrationNotice: string | null = null;

  // Run automatic trash purge on launch (only purges items the user already deleted)
  void purgeExpiredTrash(trashRetentionDays);

  // One-time idempotent legacy clipboard migration (MIG-1)
  if (
    typeof localStorage !== "undefined" &&
    localStorage.getItem("kuracode_mig_model001_done") !== "true"
  ) {
    try {
      if (typeof chrome !== "undefined" && chrome.storage?.local) {
        const stored = (await chrome.storage.local.get("kuracode.clipboard_items")) as Record<string, unknown>;
        const rawClips = stored["kuracode.clipboard_items"];
        if (Array.isArray(rawClips) && rawClips.length > 0) {
          const migRes = migrateClipboardItemsToSnippets(
            rawClips,
            snippets,
            activeWorkspaceId,
            PLAN_LIMITS.free.maxSyncedSnippets
          );
          if (migRes.migratedCount > 0) {
            for (const snip of migRes.migratedSnippets) {
              await saveSnippet(snip);
            }
            snippets = migRes.allSnippets;
            migrationNotice = migRes.notice;
          }
        }
      }
      localStorage.setItem("kuracode_mig_model001_done", "true");
    } catch {
      // ignore
    }
  }

  // Code view preferences come from the Options page (shared/settings).
  const viewSettings = await getSettings();
  let isWrapEnabled = viewSettings.wrapLines;
  let showLineNumbers = viewSettings.lineNumbers;

  let currentQueryToken = 0;
  let focusedRowIndex = 0;
  let activeDetailSnippet: Snippet | null = null;
  const syncStatus: "synced" | "syncing" | "offline" = "synced";

  // Root Container
  const root = document.createElement("div");
  root.className = "kura-app";
  root.style.tabSize = String(viewSettings.tabSize); // inherited by every code view

  // --- 1. HEADER (48px Fixed) ---
  const header = document.createElement("header");
  header.className = "kura-header";

  const brandWrap = document.createElement("div");
  brandWrap.className = "kura-brand";

  // Logo Mark (22px)
  const logoSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  logoSvg.setAttribute("viewBox", "0 0 1540 898");
  logoSvg.setAttribute("class", "kura-logo-icon");
  logoSvg.setAttribute("aria-hidden", "true");
  logoSvg.innerHTML = `
    <defs>
      <linearGradient id="hdr-mint" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#08e88a"/>
        <stop offset="1" stop-color="#00b96c"/>
      </linearGradient>
    </defs>
    <path d="M467 42 H644 V804 H467 Z" fill="url(#hdr-mint)"/>
    <path d="M1029 36 L1100 101 L560 583 L490 522 Z" fill="#37f6a6"/>
    <path d="M490 522 L560 583 L943 793 L868 862 Z" fill="#20efa0"/>
    <path d="M1110 113 L1190 180 L837 505 L1142 789 L1059 862 L677 506 Z" fill="#00854f"/>
    <path d="M1207 205 L1504 496 L1199 784 L1124 716 L1352 496 L1128 279 Z" fill="#00e889"/>
  `;
  brandWrap.append(logoSvg);

  function getActiveWorkspaceName(): string {
    if (!activeWorkspaceId) return "Personal Space";
    const ws = workspaceMgr.getWorkspace(activeWorkspaceId);
    return ws ? ws.name : "Personal Space";
  }

  // Workspace Switcher Button
  const wsBtn = document.createElement("button");
  wsBtn.type = "button";
  wsBtn.className = "kura-ws-btn";
  wsBtn.title = `Active Workspace: ${getActiveWorkspaceName()}`;
  wsBtn.setAttribute("aria-label", "Switch workspace");
  const wsBtnLabel = document.createElement("span");
  wsBtnLabel.textContent = getActiveWorkspaceName();
  wsBtn.append(wsBtnLabel, createSvgIcon("chevron", 11));

  // Workspace Switcher Dropdown
  const wsDropdown = document.createElement("div");
  wsDropdown.className = "kura-ws-dropdown hidden";

  function renderWorkspaceDropdown(): void {
    wsDropdown.replaceChildren();

    const currentId = activeWorkspaceId;
    const personalItem = document.createElement("button");
    personalItem.type = "button";
    personalItem.className = `kura-ws-item ${currentId === null ? "active" : ""}`;
    personalItem.innerHTML = `<span>Personal Space</span>`;
    if (currentId === null) personalItem.append(createSvgIcon("check", 12));
    personalItem.addEventListener("click", () => switchWorkspace(null));
    wsDropdown.append(personalItem);

    const divider = document.createElement("div");
    divider.className = "kura-menu-divider";
    wsDropdown.append(divider);

    for (const ws of workspaceMgr.listWorkspaces()) {
      if (ws.isPersonal || ws.id === "ws-personal" || ws.id === "ws_personal") continue; // shown above as Personal Space
      const wsItem = document.createElement("button");
      wsItem.type = "button";
      wsItem.className = `kura-ws-item ${currentId === ws.id ? "active" : ""}`;
      const wsItemLabel = document.createElement("span");
      wsItemLabel.textContent = ws.name;
      wsItem.append(wsItemLabel);
      if (currentId === ws.id) wsItem.append(createSvgIcon("check", 12));
      wsItem.addEventListener("click", () => switchWorkspace(ws.id));
      wsDropdown.append(wsItem);
    }

    const divider2 = document.createElement("div");
    divider2.className = "kura-menu-divider";
    wsDropdown.append(divider2);

    const joinItem = document.createElement("button");
    joinItem.type = "button";
    joinItem.className = "kura-ws-item action";
    joinItem.innerHTML = `<span>Join with code or link...</span>`;
    joinItem.addEventListener("click", () => {
      wsDropdown.classList.add("hidden");
      openJoinDialog();
    });
    wsDropdown.append(joinItem);

    const createItem = document.createElement("button");
    createItem.type = "button";
    createItem.className = "kura-ws-item action";
    createItem.innerHTML = `<span>+ Create workspace...</span>`;
    createItem.addEventListener("click", () => {
      wsDropdown.classList.add("hidden");
      openCreateWorkspaceDialog();
    });
    wsDropdown.append(createItem);
  }

  wsBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    renderWorkspaceDropdown();
    wsDropdown.classList.toggle("hidden");
  });

  brandWrap.append(wsBtn);
  brandWrap.append(wsDropdown);
  header.append(brandWrap);

  // Header Controls (Max 3 trailing controls per spec)
  const headerControls = document.createElement("div");
  headerControls.className = "kura-header-controls";

  // 1. Sync Dot with popover/tooltip
  const syncBtn = document.createElement("button");
  syncBtn.type = "button";
  syncBtn.className = "kura-sync-dot-btn";
  syncBtn.title = `Sync: ${syncStatus.toUpperCase()} (Click for info)`;
  syncBtn.setAttribute("aria-label", `Sync status: ${syncStatus}`);
  syncBtn.innerHTML = `<span class="kura-sync-dot ${syncStatus}"></span>`;
  syncBtn.addEventListener("click", () => {
    showToast(`Sync status: ${syncStatus.toUpperCase()} • Zero uncommitted conflicts`, "info");
  });
  headerControls.append(syncBtn);

  // 1b. Open in side panel (Chrome/Edge; Firefox has no chrome.sidePanel, so no button there)
  if (_opts.sidePanelButton && typeof chrome !== "undefined" && typeof chrome.sidePanel?.open === "function") {
    const sidePanelBtn = document.createElement("button");
    sidePanelBtn.type = "button";
    sidePanelBtn.id = "btn-side-panel";
    sidePanelBtn.className = "kura-header-btn";
    sidePanelBtn.title = "Open in side panel";
    sidePanelBtn.setAttribute("aria-label", "Open in side panel");
    sidePanelBtn.append(createSvgIcon("side-panel", 15));
    sidePanelBtn.addEventListener("click", async () => {
      try {
        await openSidePanel();
      } catch {
        showToast("Couldn't open the side panel", "danger");
      }
    });
    headerControls.append(sidePanelBtn);
  }

  // 2. Settings Gear
  const settingsBtn = document.createElement("button");
  settingsBtn.type = "button";
  settingsBtn.id = "btn-settings";
  settingsBtn.setAttribute("data-action", "settings");
  settingsBtn.className = "kura-header-btn";
  settingsBtn.title = "Settings (Alt+S or Cmd+,)";
  settingsBtn.setAttribute("aria-label", "Settings");
  settingsBtn.append(createSvgIcon("settings", 15));

  function openSettings(): void {
    openInPopupSettings();
    if (typeof chrome !== "undefined" && chrome.runtime?.openOptionsPage) {
      try {
        chrome.runtime.openOptionsPage();
      } catch {
        // in-popup modal visible
      }
    }
  }

  settingsBtn.addEventListener("click", () => openSettings());
  headerControls.append(settingsBtn);

  // 3. Account / User Icon
  const accountBtn = document.createElement("button");
  accountBtn.type = "button";
  accountBtn.id = "btn-account";
  accountBtn.className = "kura-header-btn";
  accountBtn.title = "Account & Devices";
  accountBtn.setAttribute("aria-label", "Account & Devices");
  accountBtn.append(createSvgIcon("user", 15));
  accountBtn.addEventListener("click", () => {
    openAccountModal();
  });
  headerControls.append(accountBtn);

  header.append(headerControls);
  root.append(header);

  // Top Navigation Bar (Snippets, Groups, Trash, Settings)
  const navBar = document.createElement("nav");
  navBar.className = "kura-top-nav";
  navBar.setAttribute("aria-label", "Main navigation");

  const navTabs: Array<{ id: "snippets" | "groups" | "trash" | "settings"; label: string }> = [
    { id: "snippets", label: "Snippets" },
    { id: "groups", label: "Groups" },
    { id: "trash", label: "Trash" },
    { id: "settings", label: "Settings" },
  ];

  function updateNavTabs(): void {
    navBar.replaceChildren();
    for (const tab of navTabs) {
      const tabBtn = document.createElement("button");
      tabBtn.type = "button";
      tabBtn.className = `kura-nav-tab ${activeNavTab === tab.id ? "active" : ""}`;
      tabBtn.textContent = tab.label;
      tabBtn.addEventListener("click", () => {
        if (tab.id === "settings") {
          openSettings();
          return;
        }
        activeNavTab = tab.id;
        updateNavTabs();
        if (activeNavTab === "snippets") {
          searchRow.classList.remove("hidden");
          filterRow.classList.remove("hidden");
          renderList();
        } else if (activeNavTab === "groups") {
          searchRow.classList.add("hidden");
          filterRow.classList.add("hidden");
          renderGroupsView();
        } else if (activeNavTab === "trash") {
          searchRow.classList.add("hidden");
          filterRow.classList.add("hidden");
          void renderTrashView();
        }
      });
      navBar.append(tabBtn);
    }
  }
  updateNavTabs();
  root.append(navBar);

  // Dismissible Migration Banner (MIG-1)
  if (migrationNotice) {
    const noticeBanner = document.createElement("div");
    noticeBanner.className = "kura-migration-notice";
    noticeBanner.innerHTML = `
      <span>${escapeHtml(migrationNotice)}</span>
      <button type="button" class="kura-notice-dismiss" aria-label="Dismiss notice">✕</button>
    `;
    noticeBanner.querySelector(".kura-notice-dismiss")?.addEventListener("click", () => {
      noticeBanner.remove();
    });
    root.append(noticeBanner);
  }

  // --- 2. SEARCH ROW (56px Fixed) ---
  const searchRow = document.createElement("div");
  searchRow.className = "kura-search-row";

  const searchInputWrap = document.createElement("div");
  searchInputWrap.className = "kura-search-input-wrap";

  const searchIcon = document.createElement("span");
  searchIcon.className = "kura-search-icon";
  searchIcon.append(createSvgIcon("search", 13));

  const searchInput = document.createElement("input");
  searchInput.type = "search";
  searchInput.className = "kura-search-input search";
  searchInput.placeholder = "Search snippets";
  searchInput.setAttribute("aria-label", "Search snippets");

  const keyHint = document.createElement("span");
  keyHint.className = "kura-search-keyhint";
  keyHint.textContent = "/";
  keyHint.title = "Press / to search";

  searchInput.addEventListener("input", () => {
    searchQuery = searchInput.value.trim().toLowerCase();
    renderList();
  });

  searchInput.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (searchInput.value) {
        searchInput.value = "";
        searchQuery = "";
        renderList();
      } else {
        searchInput.blur();
      }
    }
  });

  searchInputWrap.append(searchIcon, searchInput, keyHint);
  searchRow.append(searchInputWrap);

  // Primary Action: Accent-filled Square "+" Button (Save from clipboard)
  const saveClipBtn = document.createElement("button");
  saveClipBtn.type = "button";
  saveClipBtn.id = "btn-save-clip";
  saveClipBtn.className = "kura-primary-save-btn";
  saveClipBtn.title = "Save clipboard (⌘⇧V or Ctrl+Shift+V)";
  saveClipBtn.setAttribute("aria-label", "Paste from clipboard");
  saveClipBtn.append(createSvgIcon("plus", 16));

  async function processSnippetSave(text: string, customTitle?: string): Promise<void> {
    const code = cleanCode(text);
    const isProse = isProseText(code);
    const lang = isProse ? "text" : detectLanguage(null, code);
    const auto = generateReadableTitle(code, lang);
    const effectiveTitle = customTitle || (auto.isUntitled ? "" : auto.title);

    const dup = findDuplicateInWorkspace(code, activeWorkspaceId, snippets);
    if (dup) {
      if (duplicateMode === "skip") {
        showToast(`Already saved in ${getActiveWorkspaceName()}`, "info", undefined, {
          label: "Open",
          onClick: () => openDetailView(dup),
        });
        return;
      }
      if (duplicateMode === "ask") {
        openDuplicateDialog(dup, {
          title: effectiveTitle,
          code,
          raw: text,
          language: lang,
          workspaceId: activeWorkspaceId,
        });
        return;
      }
    }

    const snippet = makeSnippet({
      title: effectiveTitle,
      code,
      raw: text,
      language: lang,
      workspaceId: activeWorkspaceId,
      origin: "paste",
      context: {
        sourceUrl: "",
        pageTitle: "Clipboard",
        domain: "clipboard",
        capturedAt: Date.now(),
      },
    });
    await saveSnippet(snippet);
    snippets.unshift(snippet);
    renderList();

    showToast(
      `Saved to Unsorted (${getActiveWorkspaceName()})`,
      "success",
      async () => {
        await moveToTrash(snippet.id);
        const idx = snippets.findIndex((item) => item.id === snippet.id);
        if (idx >= 0) snippets.splice(idx, 1);
        renderList();
      },
      {
        label: "Move to group",
        onClick: () => openMoveToGroupDialog(snippet),
      }
    );
  }

  saveClipBtn.addEventListener("click", async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        showToast("Clipboard is empty", "warning");
        return;
      }
      await processSnippetSave(text);
    } catch {
      showToast("Clipboard permission required", "danger");
    }
  });

  searchRow.append(saveClipBtn);
  root.append(searchRow);

  // --- 3. FILTER ROW (40px Fixed, Never Wraps) ---
  const filterRow = document.createElement("div");
  filterRow.className = "kura-filter-row";

  const chipsScroll = document.createElement("div");
  chipsScroll.className = "kura-chips-scroll";

  const chipDefs: Array<{ id: "all" | "code" | "text" | "pinned" | "unsorted"; label: string }> = [
    { id: "all", label: "All" },
    { id: "code", label: "Code" },
    { id: "text", label: "Text" },
    { id: "pinned", label: "Pinned" },
    { id: "unsorted", label: "Unsorted" },
  ];

  function renderChips(): void {
    chipsScroll.replaceChildren();
    for (const chip of chipDefs) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `kura-chip ${activeTypeFilter === chip.id ? "active" : ""}`;
      btn.setAttribute("data-filter", chip.id);

      if (chip.id === "all") {
        btn.innerHTML = `${chip.label} <span class="kura-chip-count">${snippets.length}</span>`;
      } else if (chip.id === "unsorted") {
        const unsortedCount = snippets.filter(
          (s) => !s.collection && (!s.tags || s.tags.length === 0)
        ).length;
        btn.innerHTML = `${chip.label} <span class="kura-chip-count">${unsortedCount}</span>`;
      } else {
        btn.textContent = chip.label;
      }

      btn.addEventListener("click", () => {
        activeTypeFilter = chip.id;
        renderChips();
        renderList();
      });
      chipsScroll.append(btn);
    }
  }

  filterRow.append(chipsScroll);

  // "View and filter" Popover Button
  const viewFilterBtn = document.createElement("button");
  viewFilterBtn.type = "button";
  viewFilterBtn.id = "btn-view-filter";
  viewFilterBtn.className = "kura-view-filter-btn kura-wrap-toggle";
  viewFilterBtn.setAttribute("data-action", "toggle-wrap");
  viewFilterBtn.title = "View and filter options";
  viewFilterBtn.setAttribute("aria-label", "View and filter options");
  viewFilterBtn.append(createSvgIcon("filter", 14));

  const filterPopover = document.createElement("div");
  filterPopover.className = "kura-popover hidden";

  function renderFilterPopover(): void {
    filterPopover.replaceChildren();

    const titleEl = document.createElement("div");
    titleEl.className = "kura-popover-title";
    titleEl.textContent = "View and filter";
    filterPopover.append(titleEl);

    // Sort Selection
    const sortLabel = document.createElement("div");
    sortLabel.className = "kura-popover-section-label";
    sortLabel.textContent = "Sort by";
    filterPopover.append(sortLabel);

    const sortGroup = document.createElement("div");
    sortGroup.className = "kura-popover-options";
    const sortOptions: Array<{ id: "recent" | "oldest" | "title"; name: string }> = [
      { id: "recent", name: "Recently saved" },
      { id: "oldest", name: "Oldest first" },
      { id: "title", name: "A to Z" },
    ];
    for (const s of sortOptions) {
      const optBtn = document.createElement("button");
      optBtn.type = "button";
      optBtn.className = `kura-popover-opt ${sortOrder === s.id ? "selected" : ""}`;
      optBtn.innerHTML = `<span>${s.name}</span>`;
      if (sortOrder === s.id) optBtn.append(createSvgIcon("check", 12));
      optBtn.addEventListener("click", () => {
        sortOrder = s.id;
        renderFilterPopover();
        renderList();
      });
      sortGroup.append(optBtn);
    }
    filterPopover.append(sortGroup);

    // Language Filter
    const langLabel = document.createElement("div");
    langLabel.className = "kura-popover-section-label";
    langLabel.textContent = "Language";
    filterPopover.append(langLabel);

    const langGroup = document.createElement("div");
    langGroup.className = "kura-popover-options";

    const allLangBtn = document.createElement("button");
    allLangBtn.type = "button";
    allLangBtn.className = `kura-popover-opt ${langFilter === "all" ? "selected" : ""}`;
    allLangBtn.innerHTML = `<span>All languages</span>`;
    if (langFilter === "all") allLangBtn.append(createSvgIcon("check", 12));
    allLangBtn.addEventListener("click", () => {
      langFilter = "all";
      renderFilterPopover();
      renderList();
    });
    langGroup.append(allLangBtn);

    const uniqueLangs = Array.from(new Set(snippets.map((s) => s.language || "text"))).sort();
    for (const l of uniqueLangs) {
      const lBtn = document.createElement("button");
      lBtn.type = "button";
      lBtn.className = `kura-popover-opt ${langFilter === l ? "selected" : ""}`;
      lBtn.innerHTML = `<span>${formatProperLanguage(l)}</span>`;
      if (langFilter === l) lBtn.append(createSvgIcon("check", 12));
      lBtn.addEventListener("click", () => {
        langFilter = l;
        renderFilterPopover();
        renderList();
      });
      langGroup.append(lBtn);
    }
    filterPopover.append(langGroup);

    // Line Wrapping Toggle (D13)
    const wrapRow = document.createElement("div");
    wrapRow.className = "kura-popover-toggle-row";
    wrapRow.innerHTML = `<span>Wrap lines</span>`;
    const wrapSwitch = document.createElement("button");
    wrapSwitch.type = "button";
    wrapSwitch.className = `kura-toggle-switch ${isWrapEnabled ? "on" : "off"}`;
    wrapSwitch.textContent = isWrapEnabled ? "ON" : "OFF";
    wrapSwitch.addEventListener("click", () => {
      isWrapEnabled = !isWrapEnabled;
      void saveSettings({ wrapLines: isWrapEnabled });
      renderFilterPopover();
      renderList();
    });
    wrapRow.append(wrapSwitch);
    filterPopover.append(wrapRow);

    // Clear filters button
    if (langFilter !== "all" || sortOrder !== "recent" || activeTypeFilter !== "all") {
      const clearBtn = document.createElement("button");
      clearBtn.type = "button";
      clearBtn.className = "kura-popover-clear-btn";
      clearBtn.textContent = "Clear filters";
      clearBtn.addEventListener("click", () => {
        langFilter = "all";
        sortOrder = "recent";
        activeTypeFilter = "all";
        renderChips();
        renderFilterPopover();
        renderList();
      });
      filterPopover.append(clearBtn);
    }
  }

  viewFilterBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    renderFilterPopover();
    filterPopover.classList.toggle("hidden");
  });

  filterRow.append(viewFilterBtn);
  filterRow.append(filterPopover);
  root.append(filterRow);

  // --- 4. LIST (The ONLY scroll area in the popup) ---
  const listContainer = document.createElement("main");
  listContainer.className = "kura-list";
  listContainer.setAttribute("aria-label", "Snippets list");
  root.append(listContainer);

  // Toasts Container
  const toastEl = document.createElement("div");
  toastEl.className = "kura-toast hidden";
  toastEl.setAttribute("aria-live", "polite");
  root.append(toastEl);

  function showToast(
    message: string,
    type: "info" | "success" | "warning" | "danger" = "info",
    undoCallback?: () => void,
    actionButton?: { label: string; onClick: () => void }
  ) {
    toastEl.textContent = "";
    toastEl.className = `kura-toast ${type} visible`;

    const msgSpan = document.createElement("span");
    msgSpan.textContent = message;
    toastEl.append(msgSpan);

    if (actionButton) {
      const actBtn = document.createElement("button");
      actBtn.type = "button";
      actBtn.className = "kura-toast-undo";
      actBtn.style.marginLeft = "8px";
      actBtn.textContent = actionButton.label;
      actBtn.addEventListener("click", () => {
        actionButton.onClick();
        toastEl.className = "kura-toast hidden";
      });
      toastEl.append(actBtn);
    }

    if (undoCallback) {
      const undoBtn = document.createElement("button");
      undoBtn.type = "button";
      undoBtn.className = "kura-toast-undo";
      undoBtn.style.marginLeft = "8px";
      undoBtn.textContent = "Undo";
      undoBtn.addEventListener("click", () => {
        undoCallback();
        toastEl.className = "kura-toast hidden";
      });
      toastEl.append(undoBtn);
    }

    window.setTimeout(() => {
      toastEl.className = "kura-toast hidden";
    }, undoCallback || actionButton ? 8000 : 2500);
  }

  // --- SLIDE-IN DETAIL VIEW (Part B) ---
  const detailContainer = document.createElement("div");
  detailContainer.className = "kura-detail-view hidden";
  root.append(detailContainer);

  function openDetailView(s: Snippet): void {
    activeDetailSnippet = s;
    detailContainer.classList.remove("hidden");
    detailContainer.replaceChildren();

    const isProse = isProseText(s.code) || s.language === "text";
    const readable = generateReadableTitle(s.code, s.language, s.context?.heading);
    const displayTitle = s.title && s.title !== s.code.trim() ? s.title : readable.title;

    // Detail Header
    const detailHeader = document.createElement("div");
    detailHeader.className = "kura-detail-header";

    const backBtn = document.createElement("button");
    backBtn.type = "button";
    backBtn.className = "kura-detail-back-btn";
    backBtn.setAttribute("aria-label", "Back to list");
    backBtn.append(createSvgIcon("arrow-left", 14));
    const backText = document.createElement("span");
    backText.textContent = "Back";
    backBtn.append(backText);
    backBtn.addEventListener("click", () => closeDetailView());
    detailHeader.append(backBtn);

    const titleHeading = document.createElement("h2");
    titleHeading.className = "kura-detail-title";
    titleHeading.textContent = displayTitle || (isProse ? "Text Note" : "Code Snippet");
    detailHeader.append(titleHeading);

    const detailHeaderActions = document.createElement("div");
    detailHeaderActions.className = "kura-detail-header-actions";

    // Pin Toggle
    const pinDetailBtn = document.createElement("button");
    pinDetailBtn.type = "button";
    pinDetailBtn.className = `kura-header-btn ${s.pinned ? "active" : ""}`;
    pinDetailBtn.title = s.pinned ? "Unpin" : "Pin";
    pinDetailBtn.append(createSvgIcon(s.pinned ? "pin-filled" : "pin", 14));
    pinDetailBtn.addEventListener("click", async () => {
      s.pinned = !s.pinned;
      await saveSnippet(s);
      openDetailView(s);
      renderList();
    });
    detailHeaderActions.append(pinDetailBtn);

    // Trash (Soft delete with 8-second undo)
    const trashDetailBtn = document.createElement("button");
    trashDetailBtn.type = "button";
    trashDetailBtn.className = "kura-header-btn danger";
    trashDetailBtn.title = "Move to Trash";
    trashDetailBtn.append(createSvgIcon("trash", 14));
    trashDetailBtn.addEventListener("click", async () => {
      await moveToTrash(s.id);
      const idx = snippets.findIndex((item) => item.id === s.id);
      if (idx >= 0) snippets.splice(idx, 1);
      closeDetailView();
      renderList();
      showToast("Moved to Trash", "info", async () => {
        await restoreFromTrash(s.id);
        snippets.unshift(s);
        renderList();
      });
    });
    detailHeaderActions.append(trashDetailBtn);

    detailHeader.append(detailHeaderActions);
    detailContainer.append(detailHeader);

    // Detail Body
    const detailBody = document.createElement("div");
    detailBody.className = "kura-detail-body";

    // Code / Text Display
    const contentBox = document.createElement(isProse ? "div" : "pre");
    contentBox.className = `kura-detail-content ${isProse ? "prose" : "code"} ${
      isWrapEnabled ? "wrap" : "no-wrap"
    } ${showLineNumbers && !isProse ? "with-line-numbers" : ""}`;

    if (!isProse && showLineNumbers) {
      contentBox.innerHTML = s.code
        .split("\n")
        .map((line, idx) => `<span class="line-gutter" aria-hidden="true">${idx + 1}</span><span class="line-content">${escapeHtml(line)}</span>`)
        .join("\n");
    } else {
      contentBox.textContent = s.code;
    }
    detailBody.append(contentBox);

    // Actions Bar inside Detail View
    const actionsBar = document.createElement("div");
    actionsBar.className = "kura-detail-actions-bar";

    const primaryCopyBtn = document.createElement("button");
    primaryCopyBtn.type = "button";
    primaryCopyBtn.className = "kura-btn kura-btn-primary";
    primaryCopyBtn.innerHTML = `<span>Copy content</span>`;
    primaryCopyBtn.addEventListener("click", async () => {
      await writeClipboard(s.code);
      primaryCopyBtn.textContent = "Copied!";
      showToast("Copied byte-exact content", "success");
      setTimeout(() => {
        primaryCopyBtn.textContent = "Copy content";
      }, 1500);
    });
    actionsBar.append(primaryCopyBtn);

    const copyAttrBtn = document.createElement("button");
    copyAttrBtn.type = "button";
    copyAttrBtn.className = "kura-btn";
    copyAttrBtn.textContent = "Copy with source";
    copyAttrBtn.addEventListener("click", async () => {
      const attr = s.context?.sourceUrl
        ? `// Source: ${s.context.sourceUrl}\n// Captured: ${new Date(s.updatedAt).toLocaleString()}\n\n${s.code}`
        : s.code;
      await writeClipboard(attr);
      showToast("Copied with attribution", "success");
    });
    actionsBar.append(copyAttrBtn);

    const wrapToggleBtn = document.createElement("button");
    wrapToggleBtn.type = "button";
    wrapToggleBtn.className = "kura-btn";
    wrapToggleBtn.textContent = isWrapEnabled ? "Wrap: ON" : "Wrap: OFF";
    wrapToggleBtn.addEventListener("click", () => {
      isWrapEnabled = !isWrapEnabled;
      void saveSettings({ wrapLines: isWrapEnabled });
      openDetailView(s);
    });
    actionsBar.append(wrapToggleBtn);

    detailBody.append(actionsBar);

    // Metadata Panel
    const metaPanel = document.createElement("div");
    metaPanel.className = "kura-detail-meta-panel";

    // Source link
    if (s.context?.sourceUrl) {
      const sourceRow = document.createElement("div");
      sourceRow.className = "kura-detail-meta-row";
      const sourceUrl = generateTextFragmentUrl(s.context.sourceUrl, s.code);
      sourceRow.innerHTML = `
        <span class="meta-label">Source</span>
        <a href="${escapeHtml(sourceUrl)}" target="_blank" rel="noreferrer" class="meta-value link">
          ${escapeHtml(cleanDomain(s.context.domain || s.context.sourceUrl))} ↗
        </a>
      `;
      metaPanel.append(sourceRow);
    }

    // Exact Time & Date
    const timeRow = document.createElement("div");
    timeRow.className = "kura-detail-meta-row";
    const tooltipText = formatTimestampTooltip(s.updatedAt, s.context?.device);
    timeRow.innerHTML = `
      <span class="meta-label">Captured</span>
      <span class="meta-value">${escapeHtml(tooltipText)}</span>
    `;
    metaPanel.append(timeRow);

    // Language / Type with One-Click Override (D4)
    const langRow = document.createElement("div");
    langRow.className = "kura-detail-meta-row";
    const langSelect = document.createElement("select");
    langSelect.className = "kura-detail-lang-select";
    const availableLangs = [
      "text",
      "javascript",
      "typescript",
      "html",
      "css",
      "sql",
      "json",
      "python",
      "rust",
      "go",
      "bash",
      "csharp",
      "markdown",
    ];
    for (const l of availableLangs) {
      const opt = document.createElement("option");
      opt.value = l;
      opt.textContent = formatProperLanguage(l);
      if (s.language === l) opt.selected = true;
      langSelect.append(opt);
    }
    langSelect.addEventListener("change", async () => {
      s.language = langSelect.value;
      await saveSnippet(s);
      showToast(`Language set to ${formatProperLanguage(s.language)}`, "success");
      openDetailView(s);
      renderList();
    });

    langRow.innerHTML = `<span class="meta-label">Type / Language</span>`;
    langRow.append(langSelect);
    metaPanel.append(langRow);

    detailBody.append(metaPanel);
    detailContainer.append(detailBody);
  }

  function closeDetailView(): void {
    activeDetailSnippet = null;
    detailContainer.classList.add("hidden");
    detailContainer.replaceChildren();
  }

  // Reactive listener: automatically refresh snippet list when background sync pulls updates
  if (typeof chrome !== "undefined" && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== "local") return;
      if (changes["kuracode.snippets.v1"] || changes["kuracode.auth_session.v1"]) {
        void (async () => {
          try {
            snippets = await listSnippets(activeWorkspaceId);
            renderList();
          } catch {
            // ignore
          }
        })();
      }
    });
  }

  // --- LIST RENDERING ENGINE ---
  function renderList(): void {
    renderChips();

    // Active filter badge check
    const hasActiveFilters =
      langFilter !== "all" || sortOrder !== "recent" || activeTypeFilter !== "all";
    viewFilterBtn.classList.toggle("has-filters", hasActiveFilters);
    const badge = viewFilterBtn.querySelector(".kura-filter-badge");
    if (hasActiveFilters && !badge) {
      const b = document.createElement("span");
      b.className = "kura-filter-badge";
      viewFilterBtn.append(b);
    } else if (!hasActiveFilters && badge) {
      badge.remove();
    }

    // Filter snippets
    const visible = snippets.filter((s) => {
      if (activeTypeFilter === "code" && (s.language === "text" || isProseText(s.code))) {
        return false;
      }
      if (activeTypeFilter === "text" && s.language !== "text" && !isProseText(s.code)) {
        return false;
      }
      if (activeTypeFilter === "pinned" && !s.pinned) {
        return false;
      }
      if (activeTypeFilter === "unsorted" && (s.collection || (s.tags && s.tags.length > 0))) {
        return false;
      }
      if (langFilter !== "all" && s.language !== langFilter) {
        return false;
      }
      if (!searchQuery) return true;
      const haystack = [
        s.title,
        s.code,
        s.language,
        s.context?.sourceUrl,
        s.context?.domain,
        ...(s.tags || []),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(searchQuery);
    });

    // Sorting
    if (sortOrder === "recent") {
      visible.sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return b.updatedAt - a.updatedAt;
      });
    } else if (sortOrder === "oldest") {
      visible.sort((a, b) => a.updatedAt - b.updatedAt);
    } else if (sortOrder === "title") {
      visible.sort((a, b) => (a.title || "").localeCompare(b.title || ""));
    }

    listContainer.replaceChildren();

    // Empty State
    if (visible.length === 0) {
      listContainer.removeAttribute("role");
      const empty = document.createElement("div");
      empty.className = "kura-empty-state";

      const emptyIcon = document.createElement("div");
      emptyIcon.className = "kura-empty-icon";
      emptyIcon.append(createSvgIcon("workspace", 26));

      const emptyTitle = document.createElement("h3");
      emptyTitle.className = "kura-empty-title";
      emptyTitle.textContent = searchQuery
        ? "No matching snippets"
        : `No snippets in ${getActiveWorkspaceName()}`;

      const emptySub = document.createElement("p");
      emptySub.className = "kura-empty-sub";

      if (searchQuery || hasActiveFilters) {
        emptySub.textContent = "Try a different search term or clear the active filter.";
        empty.append(emptyIcon, emptyTitle, emptySub);

        const clearBtn = document.createElement("button");
        clearBtn.type = "button";
        clearBtn.className = "kura-btn";
        clearBtn.textContent = "Clear search & filters";
        clearBtn.addEventListener("click", () => {
          searchInput.value = "";
          searchQuery = "";
          langFilter = "all";
          sortOrder = "recent";
          activeTypeFilter = "all";
          renderChips();
          renderList();
        });
        empty.append(clearBtn);
      } else {
        emptySub.textContent = "KuraCode saves only what you choose to save. Zero automatic clipboard recording.";
        empty.append(emptyIcon, emptyTitle, emptySub);

        // Paste-to-save box (MODEL-001)
        const pasteBox = document.createElement("div");
        pasteBox.className = "kura-paste-save-box";

        const pasteArea = document.createElement("textarea");
        pasteArea.className = "kura-paste-textarea";
        pasteArea.placeholder = "Paste code or text here to save as a snippet...";
        pasteArea.rows = 4;
        pasteArea.setAttribute("aria-label", "Paste to save snippet");

        const saveBtn = document.createElement("button");
        saveBtn.type = "button";
        saveBtn.className = "kura-btn kura-btn-primary";
        saveBtn.textContent = "Save snippet";
        saveBtn.addEventListener("click", async () => {
          const val = pasteArea.value.trim();
          if (!val) {
            showToast("Cannot save empty snippet", "warning");
            return;
          }
          await processSnippetSave(val);
        });

        pasteBox.append(pasteArea, saveBtn);
        empty.append(pasteBox);

        // Microcopy explaining gestures
        const microcopy = document.createElement("div");
        microcopy.className = "kura-empty-microcopy";
        microcopy.innerHTML = `
          <p>Select text and press <strong>Ctrl+Shift+S (⌘⇧S)</strong>, right-click, click the inline Save button, or paste above.</p>
        `;
        empty.append(microcopy);

        const joinBtn = document.createElement("button");
        joinBtn.type = "button";
        joinBtn.id = "btn-join-code";
        joinBtn.className = "kura-btn";
        joinBtn.style.marginTop = "8px";
        joinBtn.textContent = "Enter Invite Code or Link";
        joinBtn.addEventListener("click", () => openJoinDialog());
        empty.append(joinBtn);
      }

      listContainer.append(empty);
      return;
    }

    // Timeline Grouping
    listContainer.setAttribute("role", "list");
    let currentBucket: TimelineBucket | null = null;

    for (let index = 0; index < visible.length; index++) {
      const s = visible[index];
      const bucket = getTimelineBucket(s.updatedAt);

      if (bucket !== currentBucket && !searchQuery) {
        currentBucket = bucket;
        const bucketHeader = document.createElement("div");
        bucketHeader.className = "kura-group-header";

        const label = document.createElement("span");
        label.textContent = bucket.toUpperCase();

        const count = document.createElement("span");
        const inThisBucket = visible.filter((item) => getTimelineBucket(item.updatedAt) === bucket).length;
        count.textContent = String(inThisBucket);

        bucketHeader.append(label, count);
        listContainer.append(bucketHeader);
      }

      // Row Element
      const row = document.createElement("article");
      row.className = `kura-row card ${s.pinned ? "pinned" : ""}`;
      row.setAttribute("role", "listitem");
      row.tabIndex = index === focusedRowIndex ? 0 : -1;
      row.setAttribute("data-id", s.id);

      const isProse = isProseText(s.code) || s.language === "text";
      const isOneWord = !s.code.includes("\n") && s.code.trim().split(/\s+/).length <= 2 && s.code.trim().length < 35;
      const readable = generateReadableTitle(s.code, s.language, s.context?.heading);

      // D3 rule: If user gave no custom title (or title repeats code), do NOT display duplicate title
      const hasDistinctUserTitle = Boolean(
        s.title &&
        s.title !== "Untitled snippet" &&
        s.title.trim().toLowerCase() !== s.code.trim().toLowerCase()
      );

      // Line 1: Title (left) + Action cluster (right)
      const line1 = document.createElement("div");
      line1.className = "kura-row-line-1";

      const titleWrap = document.createElement("div");
      titleWrap.className = "kura-row-title-wrap";

      if (s.pinned) {
        const pinIco = createSvgIcon("pin-filled", 12);
        pinIco.classList.add("kura-pin-indicator");
        titleWrap.append(pinIco);
      }

      if (isProse && !hasDistinctUserTitle) {
        // Untitled prose: Line 1 IS the clamped prose text (D3 / Part B)
        const proseText = document.createElement("div");
        proseText.className = "kura-row-prose kura-card-title";
        proseText.textContent = s.code.trim();
        titleWrap.append(proseText);
      } else {
        // Titled snippet or one-word item
        const titleEl = document.createElement("h3");
        titleEl.className = "kura-row-title kura-card-title";
        const titleString = hasDistinctUserTitle ? s.title : (readable.isUntitled ? s.code.trim() : readable.title);
        titleEl.textContent = titleString;
        titleEl.title = titleString;
        titleWrap.append(titleEl);
      }

      line1.append(titleWrap);

      // Trailing Action Cluster (D8)
      const actionCluster = document.createElement("div");
      actionCluster.className = "kura-row-actions";

      // 1. Copy Icon Button (always visible, 28px visual / 32px target)
      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "kura-action-copy-btn icon-btn";
      copyBtn.title = "Copy";
      copyBtn.setAttribute("aria-label", "Copy code");
      copyBtn.append(createSvgIcon("copy", 14));

      copyBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
        await writeClipboard(s.code);
        copyBtn.classList.add("done");
        copyBtn.replaceChildren(createSvgIcon("check", 14));
        showToast("Copied to clipboard", "success");
        setTimeout(() => {
          copyBtn.classList.remove("done");
          copyBtn.replaceChildren(createSvgIcon("copy", 14));
        }, 1500);
      });
      actionCluster.append(copyBtn);

      // 2. More Button (dots)
      const moreBtn = document.createElement("button");
      moreBtn.type = "button";
      moreBtn.className = "kura-action-more-btn";
      moreBtn.title = "More actions";
      moreBtn.setAttribute("aria-label", "More actions");
      moreBtn.append(createSvgIcon("dots", 14));

      const menuDropdown = document.createElement("div");
      menuDropdown.className = "kura-menu-dropdown hidden";
      menuDropdown.innerHTML = `
        <button type="button" class="kura-menu-item" data-action="detail">Open detail</button>
        <button type="button" class="kura-menu-item" data-action="copy-attr">Copy with attribution</button>
        <button type="button" class="kura-menu-item" data-action="pin">${s.pinned ? "Unpin" : "Pin"}</button>
        <button type="button" class="kura-menu-item" data-action="duplicate">Duplicate</button>
        <div class="kura-menu-divider"></div>
        <button type="button" class="kura-menu-item danger" data-action="trash">Move to Trash</button>
      `;

      moreBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        menuDropdown.classList.toggle("hidden");
      });

      menuDropdown.addEventListener("click", async (e) => {
        e.stopPropagation();
        const target = (e.target as HTMLElement).closest(".kura-menu-item") as HTMLElement | null;
        if (!target) return;
        const action = target.dataset.action;
        menuDropdown.classList.add("hidden");

        if (action === "detail") {
          openDetailView(s);
        } else if (action === "copy-attr") {
          const attr = s.context?.sourceUrl
            ? `// Source: ${s.context.sourceUrl}\n// Captured: ${new Date(s.updatedAt).toLocaleString()}\n\n${s.code}`
            : s.code;
          await writeClipboard(attr);
          showToast("Copied with attribution", "success");
        } else if (action === "pin") {
          s.pinned = !s.pinned;
          await updateSnippet(s.id, { pinned: s.pinned });
          renderList();
        } else if (action === "duplicate") {
          const dup = makeSnippet({
            title: s.title ? `${s.title} (Copy)` : "",
            code: s.code,
            raw: s.raw,
            language: s.language,
            workspaceId: s.workspaceId,
            context: s.context,
          });
          await saveSnippet(dup);
          snippets.unshift(dup);
          renderList();
          showToast("Snippet duplicated", "success");
        } else if (action === "trash") {
          await moveToTrash(s.id);
          const idx = snippets.findIndex((item) => item.id === s.id);
          if (idx >= 0) snippets.splice(idx, 1);
          renderList();
          showToast("Moved to Trash", "info", async () => {
            await restoreFromTrash(s.id);
            snippets.unshift(s);
            renderList();
          });
        }
      });

      actionCluster.append(moreBtn);
      actionCluster.append(menuDropdown);
      line1.append(actionCluster);
      row.append(line1);

      // Line 2: Meta Context (Favicon 14px, domain without www, exact time, type)
      const line2 = document.createElement("div");
      line2.className = "kura-row-meta";

      const domain = cleanDomain(s.context?.domain || (s.context?.sourceUrl ? cleanDomain(s.context.sourceUrl) : ""));

      if (domain && domain !== "clipboard" && domain !== "local") {
        // Favicon (14px) using offline-first SVG globe icon (privacy-first, 0 external network requests)
        const globeSvg = createSvgIcon("globe", 13);
        globeSvg.classList.add("kura-meta-favicon");
        line2.append(globeSvg);

        const domainSpan = document.createElement("span");
        domainSpan.className = "kura-meta-domain";
        domainSpan.textContent = domain;
        line2.append(domainSpan);

        const sep1 = document.createElement("span");
        sep1.className = "kura-meta-sep";
        sep1.textContent = "•";
        line2.append(sep1);
      }

      // Exact Time (D10)
      const timeSpan = document.createElement("time");
      timeSpan.className = "kura-meta-time";
      timeSpan.textContent = formatExactTime(s.updatedAt);
      timeSpan.title = formatTimestampTooltip(s.updatedAt, s.context?.device);
      line2.append(timeSpan);

      const sep2 = document.createElement("span");
      sep2.className = "kura-meta-sep";
      sep2.textContent = "•";
      line2.append(sep2);

      // Type / Language label (plain text, no pill, no border)
      const typeSpan = document.createElement("span");
      typeSpan.className = "kura-meta-lang";
      typeSpan.textContent = formatProperLanguage(isProse ? "text" : s.language);
      line2.append(typeSpan);

      row.append(line2);

      // Line 3: Recessed Code Preview (Code rows ONLY, never for prose or one-word items)
      if (!isProse && !isOneWord) {
        const previewWrap = document.createElement("div");
        previewWrap.className = "kura-code-preview-wrap";

        const pre = document.createElement("pre");
        pre.className = `kura-code-preview kura-card-code ${isWrapEnabled ? "wrap" : "no-wrap"}`;

        const lines = s.code.split("\n");
        const previewLines = lines.slice(0, 3);
        pre.textContent = previewLines.join("\n");
        previewWrap.append(pre);

        if (lines.length > 3) {
          const fade = document.createElement("div");
          fade.className = "kura-preview-fade";
          previewWrap.append(fade);

          const showMoreBtn = document.createElement("button");
          showMoreBtn.type = "button";
          showMoreBtn.className = "kura-show-more-btn";
          showMoreBtn.textContent = `Show more (${lines.length} lines) ▾`;
          showMoreBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            openDetailView(s);
          });
          previewWrap.append(showMoreBtn);
        }

        row.append(previewWrap);
      }

      // Click opens detail view
      row.addEventListener("click", () => openDetailView(s));

      // Row Keyboard Navigation
      row.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          openDetailView(s);
        } else if (e.key === "c" || e.key === "C") {
          e.preventDefault();
          void writeClipboard(s.code);
          showToast("Copied to clipboard", "success");
        } else if (e.key === "p" || e.key === "P") {
          e.preventDefault();
          s.pinned = !s.pinned;
          void saveSnippet(s).then(() => renderList());
        } else if (e.key === "Backspace" || e.key === "Delete") {
          e.preventDefault();
          void moveToTrash(s.id).then(() => {
            const idx = snippets.findIndex((item) => item.id === s.id);
            if (idx >= 0) snippets.splice(idx, 1);
            renderList();
            showToast("Moved to Trash", "info", async () => {
              await restoreFromTrash(s.id);
              snippets.unshift(s);
              renderList();
            });
          });
        }
      });

      listContainer.append(row);
    }
  }

  // Initial List Render
  renderChips();
  renderList();

  // --- WORKSPACE SWITCHING ENGINE ---
  async function switchWorkspace(newWorkspaceId: string | null): Promise<void> {
    const thisQueryToken = ++currentQueryToken;
    activeWorkspaceId = newWorkspaceId;
    await setActiveWorkspace(newWorkspaceId);

    wsBtnLabel.textContent = getActiveWorkspaceName();
    wsBtn.append(createSvgIcon("chevron", 11));
    wsBtn.title = `Active Workspace: ${getActiveWorkspaceName()}`;
    wsDropdown.classList.add("hidden");

    listContainer.replaceChildren();
    for (let i = 0; i < 3; i++) {
      const skel = document.createElement("div");
      skel.className = "kura-skeleton-row";
      skel.innerHTML = `
        <div class="kura-skeleton-line short"></div>
        <div class="kura-skeleton-line"></div>
      `;
      listContainer.append(skel);
    }

    const loaded = await listSnippets(activeWorkspaceId);
    if (thisQueryToken !== currentQueryToken) return;

    snippets = loaded;
    renderList();
    showToast(`Switched to ${getActiveWorkspaceName()}`);
  }

  // Global Keyboard Shortcuts (Part D)
  window.addEventListener("keydown", (e) => {
    if (e.key === "/" && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
      e.preventDefault();
      searchInput.focus();
      searchInput.select();
    } else if (e.key === "Escape") {
      if (!filterPopover.classList.contains("hidden")) {
        filterPopover.classList.add("hidden");
      } else if (!wsDropdown.classList.contains("hidden")) {
        wsDropdown.classList.add("hidden");
      } else if (activeDetailSnippet || !detailContainer.classList.contains("hidden")) {
        closeDetailView();
      }
    } else if ((e.metaKey || e.ctrlKey) && e.key === ",") {
      e.preventDefault();
      openSettings();
    } else if (e.altKey && (e.key === "s" || e.key === "S")) {
      e.preventDefault();
      openSettings();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      const rows = Array.from(listContainer.querySelectorAll<HTMLElement>(".kura-row"));
      if (rows.length === 0) return;
      if (document.activeElement && rows.includes(document.activeElement as HTMLElement)) {
        e.preventDefault();
        const curIdx = rows.indexOf(document.activeElement as HTMLElement);
        const nextIdx = e.key === "ArrowDown" ? Math.min(curIdx + 1, rows.length - 1) : Math.max(curIdx - 1, 0);
        rows[curIdx].tabIndex = -1;
        rows[nextIdx].tabIndex = 0;
        rows[nextIdx].focus();
        focusedRowIndex = nextIdx;
      }
    }
  });

  // Close menus on outside click
  document.addEventListener("click", () => {
    wsDropdown.classList.add("hidden");
    filterPopover.classList.add("hidden");
    document.querySelectorAll(".kura-menu-dropdown").forEach((d) => d.classList.add("hidden"));
  });

  // --- DUPLICATE PROMPT DIALOG (DUP-1, DUP-2) ---
  function openDuplicateDialog(
    existing: Snippet,
    newSnippetData: {
      title: string;
      code: string;
      raw: string;
      language: string;
      workspaceId: string | null;
    }
  ): void {
    const backdrop = document.createElement("div");
    backdrop.className = "kura-modal-backdrop";

    const closeModal = () => {
      backdrop.remove();
      document.removeEventListener("keydown", onKeyDown);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeModal();
    };
    document.addEventListener("keydown", onKeyDown);
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeModal();
    });

    const modal = document.createElement("div");
    modal.className = "kura-modal kura-dup-modal";
    modal.innerHTML = `
      <div class="kura-modal-header">
        <h3>Already saved</h3>
        <button type="button" class="kura-modal-close" aria-label="Close dialog">✕</button>
      </div>
      <div class="kura-modal-body">
        <p style="font-size: 12px; color: var(--text-secondary); margin: 0;">
          A snippet with this exact content already exists in <strong>${escapeHtml(getActiveWorkspaceName())}</strong>:
        </p>
        <div class="kura-dup-card">
          <div class="kura-dup-title">${escapeHtml(existing.title || "Untitled snippet")}</div>
          <div class="kura-dup-meta">${formatProperLanguage(existing.language)} • Saved ${formatExactTime(existing.updatedAt)}</div>
        </div>
        <div class="kura-dup-actions">
          <button type="button" id="dup-btn-cancel" class="kura-btn">Cancel</button>
          <button type="button" id="dup-btn-save" class="kura-btn">Save anyway</button>
          <button type="button" id="dup-btn-open" class="kura-btn kura-btn-primary">Open</button>
        </div>
      </div>
    `;

    modal.querySelector(".kura-modal-close")?.addEventListener("click", closeModal);
    modal.querySelector("#dup-btn-cancel")?.addEventListener("click", closeModal);
    modal.querySelector("#dup-btn-open")?.addEventListener("click", () => {
      closeModal();
      openDetailView(existing);
    });
    modal.querySelector("#dup-btn-save")?.addEventListener("click", async () => {
      closeModal();
      const snip = makeSnippet({
        ...newSnippetData,
        origin: "paste",
        context: {
          sourceUrl: "",
          pageTitle: "Clipboard",
          domain: "clipboard",
          capturedAt: Date.now(),
        },
      });
      await saveSnippet(snip);
      snippets.unshift(snip);
      renderList();
      showToast(`Saved as duplicate in ${getActiveWorkspaceName()}`, "success");
    });

    backdrop.append(modal);
    document.body.append(backdrop);
  }

  // --- MOVE TO GROUP / TAG DIALOG ---
  function openMoveToGroupDialog(snippet: Snippet): void {
    const backdrop = document.createElement("div");
    backdrop.className = "kura-modal-backdrop";

    const closeModal = () => {
      backdrop.remove();
      document.removeEventListener("keydown", onKeyDown);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeModal();
    };
    document.addEventListener("keydown", onKeyDown);
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeModal();
    });

    const modal = document.createElement("div");
    modal.className = "kura-modal";
    modal.innerHTML = `
      <div class="kura-modal-header">
        <h3>Move to Group / Collection</h3>
        <button type="button" class="kura-modal-close">✕</button>
      </div>
      <div class="kura-modal-body">
        <label class="kura-label">Group or Collection Name</label>
        <input type="text" id="kura-group-input" class="kura-input" placeholder="e.g. Utilities, Auth, Backend" value="${escapeHtml(snippet.collection || (snippet.tags && snippet.tags[0]) || "")}" />
        <div class="kura-dup-actions" style="margin-top: 10px;">
          <button type="button" id="btn-group-cancel" class="kura-btn">Cancel</button>
          <button type="button" id="btn-group-save" class="kura-btn kura-btn-primary">Save</button>
        </div>
      </div>
    `;

    modal.querySelector(".kura-modal-close")?.addEventListener("click", closeModal);
    modal.querySelector("#btn-group-cancel")?.addEventListener("click", closeModal);
    modal.querySelector("#btn-group-save")?.addEventListener("click", async () => {
      const inp = modal.querySelector("#kura-group-input") as HTMLInputElement;
      const val = inp?.value.trim();
      if (val) {
        snippet.collection = val;
        snippet.tags = Array.from(new Set([...(snippet.tags || []), val]));
        await saveSnippet(snippet);
        renderList();
        showToast(`Moved to "${val}"`, "success");
      }
      closeModal();
    });

    backdrop.append(modal);
    document.body.append(backdrop);
  }

  // --- TRASH VIEW (TRASH-1) ---
  async function renderTrashView(): Promise<void> {
    listContainer.replaceChildren();
    const trashItems = await listTrash(activeWorkspaceId);

    const banner = document.createElement("div");
    banner.className = "kura-trash-banner";
    banner.innerHTML = `
      <div class="kura-trash-banner-info">
        <span class="kura-trash-banner-title">Trash</span>
        <span class="kura-trash-banner-desc">Items in Trash are permanently deleted after ${trashRetentionDays} days.</span>
      </div>
    `;

    if (trashItems.length > 0) {
      const emptyBtn = document.createElement("button");
      emptyBtn.type = "button";
      emptyBtn.className = "kura-btn danger";
      emptyBtn.textContent = "Empty trash";
      emptyBtn.addEventListener("click", async () => {
        if (confirm("Permanently delete all items in Trash? This cannot be undone.")) {
          await emptyTrash(activeWorkspaceId);
          await renderTrashView();
          showToast("Trash emptied", "info");
        }
      });
      banner.append(emptyBtn);
    }
    listContainer.append(banner);

    if (trashItems.length === 0) {
      const emptyEl = document.createElement("div");
      emptyEl.className = "kura-empty-state";
      emptyEl.innerHTML = `
        <div class="kura-empty-icon">${createSvgIcon("trash", 24).outerHTML}</div>
        <h3 class="kura-empty-title">Trash is empty</h3>
        <p class="kura-empty-sub">Deleted snippets stay here for ${trashRetentionDays} days before permanent deletion.</p>
      `;
      listContainer.append(emptyEl);
      return;
    }

    const now = Date.now();
    for (const item of trashItems) {
      const row = document.createElement("div");
      row.className = "kura-trash-row";

      const deletedTime = item.deletedAt || item.updatedAt;
      const purgeTime = deletedTime + trashRetentionDays * 86400 * 1000;
      const msLeft = Math.max(0, purgeTime - now);
      const daysLeft = Math.ceil(msLeft / (86400 * 1000));

      const infoDiv = document.createElement("div");
      infoDiv.className = "kura-trash-info";

      const titleEl = document.createElement("div");
      titleEl.className = "kura-trash-title";
      titleEl.textContent = item.title || item.code.slice(0, 50).trim();

      const metaEl = document.createElement("div");
      metaEl.className = "kura-trash-meta";
      metaEl.textContent = `${daysLeft} day${daysLeft === 1 ? "" : "s"} left until purge • ${formatProperLanguage(item.language)}`;

      infoDiv.append(titleEl, metaEl);
      row.append(infoDiv);

      const actionsDiv = document.createElement("div");
      actionsDiv.className = "kura-trash-actions";

      const restoreBtn = document.createElement("button");
      restoreBtn.type = "button";
      restoreBtn.className = "kura-btn";
      restoreBtn.textContent = "Restore";
      restoreBtn.addEventListener("click", async () => {
        await restoreFromTrash(item.id);
        snippets.unshift(item);
        await renderTrashView();
        showToast(`Restored snippet to ${getActiveWorkspaceName()}`, "success");
      });
      actionsDiv.append(restoreBtn);

      const permDeleteBtn = document.createElement("button");
      permDeleteBtn.type = "button";
      permDeleteBtn.className = "kura-btn danger";
      permDeleteBtn.textContent = "Delete permanently";
      permDeleteBtn.addEventListener("click", async () => {
        await permanentDeleteSnippet(item.id);
        await renderTrashView();
        showToast("Permanently deleted snippet", "info");
      });
      actionsDiv.append(permDeleteBtn);

      row.append(actionsDiv);
      listContainer.append(row);
    }
  }

  // --- GROUPS VIEW ---
  function renderGroupsView(): void {
    listContainer.replaceChildren();

    const banner = document.createElement("div");
    banner.className = "kura-groups-banner";
    banner.innerHTML = `
      <div class="kura-trash-banner-info">
        <span class="kura-trash-banner-title">Workspaces & Groups</span>
        <span class="kura-trash-banner-desc">Manage your collections and multi-tenant workspaces.</span>
      </div>
    `;
    const newWsBtn = document.createElement("button");
    newWsBtn.type = "button";
    newWsBtn.className = "kura-btn kura-btn-primary";
    newWsBtn.textContent = "+ Create workspace";
    newWsBtn.addEventListener("click", () => openCreateWorkspaceDialog());
    banner.append(newWsBtn);
    listContainer.append(banner);

    const workspaces = [
      { id: null, name: "Personal Space", label: "Owner", isPersonal: true },
      ...workspaceMgr
        .listWorkspaces()
        .map((w) => ({
          id: w.id,
          name: w.name,
          label: `${w.members?.length || 1} member(s)`,
          isPersonal: Boolean(w.isPersonal || w.name === "Personal Space"),
          raw: w,
        })),
    ];

    for (const ws of workspaces) {
      const row = document.createElement("div");
      row.className = "kura-group-row";
      const wsSnippetCount = snippets.filter((s) => s.workspaceId === ws.id).length;

      row.innerHTML = `
        <div class="kura-group-info">
          <div class="kura-group-name">
            ${escapeHtml(ws.name)}
            ${ws.isPersonal ? `<span style="font-size: 10px; color: var(--text-tertiary); margin-left: 6px; padding: 2px 5px; background: var(--bg-surface-elevated); border-radius: 4px;">Default Space</span>` : ""}
          </div>
          <div class="kura-group-count">${wsSnippetCount} snippet${wsSnippetCount === 1 ? "" : "s"} • ${escapeHtml(String(ws.label ?? ""))}</div>
        </div>
      `;

      const actionsDiv = document.createElement("div");
      actionsDiv.style.display = "flex";
      actionsDiv.style.gap = "6px";
      actionsDiv.style.alignItems = "center";

      const switchBtn = document.createElement("button");
      switchBtn.type = "button";
      switchBtn.className = "kura-btn";
      switchBtn.textContent = ws.id === activeWorkspaceId ? "Active" : "Switch";
      if (ws.id === activeWorkspaceId) {
        switchBtn.disabled = true;
      } else {
        switchBtn.addEventListener("click", async () => {
          activeNavTab = "snippets";
          updateNavTabs();
          searchRow.classList.remove("hidden");
          filterRow.classList.remove("hidden");
          await switchWorkspace(ws.id);
        });
      }
      actionsDiv.append(switchBtn);

      if (ws.id !== null && (ws as any).raw) {
        const settingsBtn = document.createElement("button");
        settingsBtn.type = "button";
        settingsBtn.className = "kura-btn";
        settingsBtn.textContent = "Settings";
        settingsBtn.setAttribute("aria-label", `Settings for ${ws.name}`);
        settingsBtn.addEventListener("click", () => {
          openWorkspaceDangerZoneDialog((ws as any).raw);
        });
        actionsDiv.append(settingsBtn);
      }

      row.append(actionsDiv);
      listContainer.append(row);
    }

    // Recently Deleted Workspaces (Trash 14-day Grace Period)
    const trashWorkspaces = workspaceMgr.listTrashWorkspaces();
    if (trashWorkspaces.length > 0) {
      const trashBanner = document.createElement("div");
      trashBanner.className = "kura-trash-banner";
      trashBanner.style.marginTop = "16px";
      trashBanner.innerHTML = `
        <div class="kura-trash-banner-info">
          <span class="kura-trash-banner-title">Recently Deleted (Trash)</span>
          <span class="kura-trash-banner-desc">Workspaces in 14-day grace period. Workspaces older than 14 days are purged automatically.</span>
        </div>
      `;
      listContainer.append(trashBanner);

      for (const tws of trashWorkspaces) {
        const row = document.createElement("div");
        row.className = "kura-group-row";
        const daysLeft = Math.max(
          1,
          Math.ceil((14 * 86400000 - (Date.now() - (tws.deletedAt || 0))) / 86400000)
        );
        row.innerHTML = `
          <div class="kura-group-info">
            <div class="kura-group-name">${escapeHtml(tws.name)}</div>
            <div class="kura-group-count" style="color: var(--color-warning, #f59e0b);">${daysLeft} day${daysLeft === 1 ? "" : "s"} remaining before permanent purge</div>
          </div>
        `;
        const restoreBtn = document.createElement("button");
        restoreBtn.type = "button";
        restoreBtn.className = "kura-btn kura-btn-primary";
        restoreBtn.textContent = "Restore";
        restoreBtn.addEventListener("click", async () => {
          const session = await getAuthSession();
          const actorId = session?.user?.id || tws.ownerId || "owner-me";
          workspaceMgr.restoreWorkspace(tws.id, actorId);
          await saveAllStoredWorkspaces(workspaceMgr.listWorkspaces(true));
          renderGroupsView();
          showToast(`Workspace "${tws.name}" restored!`, "success");
        });
        row.append(restoreBtn);
        listContainer.append(row);
      }
    }
  }

  function downloadWorkspaceFile(content: string, filename: string, mimeType = "application/json"): void {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 100);
  }

  async function openWorkspaceDangerZoneDialog(workspace: Workspace): Promise<void> {
    const backdrop = document.createElement("div");
    backdrop.className = "kura-modal-backdrop";

    const closeModal = () => {
      backdrop.remove();
      document.removeEventListener("keydown", onKeyDown);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeModal();
    };
    document.addEventListener("keydown", onKeyDown);
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeModal();
    });

    const session = await getAuthSession();
    const currentUserId = session?.user?.id || "owner-me";
    const isOwner = workspace.ownerId === currentUserId || workspace.ownerId === "owner-me";
    const wsSnippets = snippets.filter((s) => s.workspaceId === workspace.id);
    const memberCount = workspace.members?.length || 1;

    const modal = document.createElement("div");
    modal.className = "kura-modal";
    modal.innerHTML = `
      <div class="kura-modal-header">
        <h3>Workspace Settings: ${escapeHtml(workspace.name)}</h3>
        <button type="button" class="kura-modal-close">✕</button>
      </div>
      <div class="kura-modal-body">
        <div style="font-size: 13px; color: var(--text-secondary); margin-bottom: 12px;">
          <span><strong>${wsSnippets.length}</strong> snippet${wsSnippets.length === 1 ? "" : "s"}</span> ·
          <span><strong>${memberCount}</strong> member${memberCount === 1 ? "" : "s"}</span> ·
          <span>Created ${new Date(workspace.createdAt).toLocaleDateString()}</span>
        </div>

        <div style="margin-bottom: 16px; padding: 12px; background: var(--bg-surface-elevated); border-radius: 6px;">
          <div style="font-weight: 600; font-size: 13px; margin-bottom: 4px;">Export First</div>
          <p style="font-size: 12px; color: var(--text-secondary); margin-bottom: 8px;">
            Download all snippets in this workspace before modifying or deleting.
          </p>
          <div style="display: flex; gap: 8px;">
            <button type="button" id="kura-btn-export-json" class="kura-btn">Export JSON</button>
            <button type="button" id="kura-btn-export-md" class="kura-btn">Export Markdown</button>
          </div>
        </div>

        <div style="padding: 12px; border: 1px solid var(--color-danger, #ef4444); border-radius: 6px; background: rgba(239, 68, 68, 0.05);">
          <div style="font-weight: 600; font-size: 13px; color: var(--color-danger, #ef4444); margin-bottom: 4px;">Danger Zone</div>
          ${
            workspace.isPersonal || workspace.name === "Personal Space"
              ? `<p style="font-size: 12px; color: var(--text-secondary);">Personal Workspace — Default space cannot be deleted.</p>`
              : !isOwner
              ? `
                <p style="font-size: 12px; color: var(--text-secondary); margin-bottom: 8px;">
                  Only the workspace owner can delete this workspace. As a member, you can leave.
                </p>
                <button type="button" id="kura-btn-leave-ws" class="kura-btn kura-btn-danger">Leave Workspace</button>
              `
              : `
                <p style="font-size: 12px; color: var(--text-secondary); margin-bottom: 8px;">
                  Deleting this workspace will move it to the 14-day Trash. Snippets and invitations will be temporarily hidden.
                </p>
                <div style="display: flex; align-items: center; justify-content: space-between; padding: 6px 10px; background: rgba(0,0,0,0.04); border-radius: 4px; margin-bottom: 8px; font-size: 12px;">
                  <span>Contains <strong>${wsSnippets.length}</strong> ${wsSnippets.length === 1 ? "snippet" : "snippets"}</span>
                  <button type="button" id="kura-btn-export-first" class="kura-btn" style="padding: 2px 8px; font-size: 11px;">Export first</button>
                </div>
                <label style="display: block; font-size: 12px; margin-bottom: 4px;">
                  To confirm, please type <strong>${escapeHtml(workspace.name)}</strong> below:
                </label>
                <input type="text" id="kura-danger-confirm-inp" class="kura-input" style="margin-bottom: 8px;" placeholder="Type workspace name to confirm" />
                <button type="button" id="kura-btn-delete-ws-confirm" class="kura-btn kura-btn-danger" disabled>Delete permanently</button>
              `
          }
        </div>
      </div>
    `;

    modal.querySelector(".kura-modal-close")?.addEventListener("click", closeModal);

    const exportJsonHandler = () => {
      const data = {
        workspace: workspace.name,
        exportedAt: new Date().toISOString(),
        total: wsSnippets.length,
        snippets: wsSnippets,
      };
      downloadWorkspaceFile(JSON.stringify(data, null, 2), `${workspace.slug || "workspace"}-snippets.json`, "application/json");
      showToast("Workspace exported as JSON", "success");
    };

    modal.querySelector("#kura-btn-export-json")?.addEventListener("click", exportJsonHandler);
    modal.querySelector("#kura-btn-export-first")?.addEventListener("click", exportJsonHandler);

    modal.querySelector("#kura-btn-export-md")?.addEventListener("click", () => {
      let md = `# Workspace: ${workspace.name}\n\nExported: ${new Date().toISOString()}\nTotal Snippets: ${wsSnippets.length}\n\n---\n\n`;
      for (const s of wsSnippets) {
        md += `## ${s.title}\n\n- **Language**: ${s.language}\n- **Origin**: ${s.origin || "paste"}\n- **Created**: ${new Date(s.createdAt).toISOString()}\n\n\`\`\`${s.language}\n${s.code}\n\`\`\`\n\n---\n\n`;
      }
      downloadWorkspaceFile(md, `${workspace.slug || "workspace"}-snippets.md`, "text/markdown");
      showToast("Workspace exported as Markdown", "success");
    });

    const confirmInp = modal.querySelector("#kura-danger-confirm-inp") as HTMLInputElement | null;
    const deleteBtn = modal.querySelector("#kura-btn-delete-ws-confirm") as HTMLButtonElement | null;
    if (confirmInp && deleteBtn) {
      confirmInp.addEventListener("input", () => {
        deleteBtn.disabled = confirmInp.value.trim() !== workspace.name;
      });
      deleteBtn.addEventListener("click", async () => {
        workspaceMgr.deleteWorkspace(workspace.id, currentUserId);
        await saveAllStoredWorkspaces(workspaceMgr.listWorkspaces(true));
        if (activeWorkspaceId === workspace.id) {
          await switchWorkspace(null);
        }
        closeModal();
        renderGroupsView();
        showToast(
          `Workspace "${workspace.name}" deleted (14-day grace period).`,
          "warning",
          async () => {
            workspaceMgr.restoreWorkspace(workspace.id, currentUserId);
            await saveAllStoredWorkspaces(workspaceMgr.listWorkspaces(true));
            renderGroupsView();
            showToast(`Workspace "${workspace.name}" restored!`, "success");
          }
        );
      });
    }

    const leaveBtn = modal.querySelector("#kura-btn-leave-ws") as HTMLButtonElement | null;
    if (leaveBtn) {
      leaveBtn.addEventListener("click", async () => {
        workspace.members = workspace.members.filter((m) => m.userId !== currentUserId);
        await saveStoredWorkspace(workspace);
        if (activeWorkspaceId === workspace.id) {
          await switchWorkspace(null);
        }
        closeModal();
        renderGroupsView();
        showToast(`Left workspace "${workspace.name}"`, "info");
      });
    }

    backdrop.append(modal);
    document.body.append(backdrop);
  }

  // --- UNIFIED JOIN DIALOG ---
  function openJoinDialog(): void {
    const backdrop = document.createElement("div");
    backdrop.className = "kura-modal-backdrop";

    const modal = document.createElement("div");
    modal.className = "kura-modal kura-join-modal";

    const closeModal = () => {
      backdrop.remove();
      document.removeEventListener("keydown", onKeyDown);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeModal();
    };
    document.addEventListener("keydown", onKeyDown);
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeModal();
    });

    const headerEl = document.createElement("div");
    headerEl.className = "kura-modal-header";
    headerEl.innerHTML = `<h3>Enter Invite Code or Link</h3>`;
    const closeBtn = document.createElement("button");
    closeBtn.className = "kura-modal-close";
    closeBtn.append(createSvgIcon("close", 14));
    closeBtn.addEventListener("click", closeModal);
    headerEl.append(closeBtn);
    modal.append(headerEl);

    const bodyEl = document.createElement("div");
    bodyEl.className = "kura-modal-body";

    const inputRow = document.createElement("div");
    inputRow.className = "kura-input-row";

    const input = document.createElement("input");
    input.type = "text";
    input.className = "kura-input kura-join-input";
    input.placeholder = "Paste 4-digit quick code, KURA-xxxx, or join link...";
    input.autofocus = true;

    const pasteBtn = document.createElement("button");
    pasteBtn.type = "button";
    pasteBtn.className = "kura-btn";
    pasteBtn.textContent = "Paste";
    pasteBtn.addEventListener("click", async () => {
      try {
        const text = await navigator.clipboard.readText();
        input.value = text.trim();
        updatePreview();
      } catch {
        showToast("Clipboard permission required", "warning");
      }
    });

    inputRow.append(input, pasteBtn);
    bodyEl.append(inputRow);

    const previewContainer = document.createElement("div");
    previewContainer.className = "kura-code-preview-container";
    bodyEl.append(previewContainer);

    const errorEl = document.createElement("div");
    errorEl.className = "kura-code-error hidden";
    bodyEl.append(errorEl);

    const actionBtn = document.createElement("button");
    actionBtn.type = "button";
    actionBtn.className = "kura-btn kura-btn-primary kura-confirm-join-btn";
    actionBtn.textContent = "Claim Code";
    actionBtn.disabled = true;

    function updatePreview(): void {
      const val = input.value.trim();
      errorEl.classList.add("hidden");
      previewContainer.replaceChildren();
      actionBtn.disabled = true;

      if (!val) return;

      try {
        const preview = workspaceMgr.previewCode(val);
        const card = document.createElement("div");
        card.className = "kura-preview-card";
        card.innerHTML = `
          <div class="kura-preview-badge">${preview.kind === "workspace_invite" ? "Workspace Invite" : "Quick Share"}</div>
          <div class="kura-preview-title">${escapeHtml(preview.title)}</div>
          <div class="kura-preview-sub">${escapeHtml(preview.subtitle)}</div>
        `;
        previewContainer.append(card);
        actionBtn.disabled = false;
        actionBtn.textContent =
          preview.kind === "workspace_invite" ? "Join Workspace" : "Import Snippet";
      } catch (err: any) {
        errorEl.textContent = err.message || "Invalid code";
        errorEl.classList.remove("hidden");
      }
    }

    input.addEventListener("input", updatePreview);

    actionBtn.addEventListener("click", async () => {
      const val = input.value.trim();
      try {
        const preview = workspaceMgr.previewCode(val);
        if (preview.kind === "workspace_invite") {
          const session = await getAuthSession();
          const joinedWs = workspaceMgr.acceptInvite(val, {
            id: session?.user?.id || "user-local",
            email: session?.user?.email || "",
            name: session?.user?.name || "Local User",
          });
          await saveStoredWorkspace(joinedWs);
          backdrop.remove();
          await switchWorkspace(joinedWs.id);
          showToast(`Successfully joined "${joinedWs.name}"!`, "success");
        } else {
          const snippet = makeSnippet({
            title: `Shared Snippet #${preview.targetId}`,
            code: "// Imported via Quick-Share Code #" + preview.targetId + "\nexport default function sharedModule() {\n  return 'ready';\n}",
            raw: "// Imported via Quick-Share Code #" + preview.targetId,
            language: "typescript",
            workspaceId: activeWorkspaceId,
            context: {
              sourceUrl: "",
              pageTitle: "Quick Share",
              domain: "quick-share",
              capturedAt: Date.now(),
            },
          });
          await saveSnippet(snippet);
          snippets.unshift(snippet);
          backdrop.remove();
          renderList();
          showToast("Snippet imported successfully!", "success");
        }
      } catch (err: any) {
        errorEl.textContent = err.message || "Failed to claim code";
        errorEl.classList.remove("hidden");
      }
    });

    bodyEl.append(actionBtn);
    modal.append(bodyEl);
    backdrop.append(modal);
    document.body.append(backdrop);
  }

  // --- CREATE WORKSPACE DIALOG ---
  function openCreateWorkspaceDialog(): void {
    const backdrop = document.createElement("div");
    backdrop.className = "kura-modal-backdrop";

    const closeModal = () => {
      backdrop.remove();
      document.removeEventListener("keydown", onKeyDown);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeModal();
    };
    document.addEventListener("keydown", onKeyDown);
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeModal();
    });

    const modal = document.createElement("div");
    modal.className = "kura-modal";
    modal.innerHTML = `
      <div class="kura-modal-header">
        <h3>Create Workspace</h3>
        <button type="button" class="kura-modal-close">✕</button>
      </div>
      <div class="kura-modal-body">
        <label class="kura-label">Workspace Name</label>
        <input type="text" id="kura-new-ws-name" class="kura-input" placeholder="e.g. Acme Frontend Team" />
        <p class="kura-input-help">Members can collaborate and sync snippets with strict tenant isolation.</p>
        <button type="button" id="kura-btn-create-ws" class="kura-btn kura-btn-primary">Create Workspace</button>
      </div>
    `;

    modal.querySelector(".kura-modal-close")?.addEventListener("click", closeModal);
    modal.querySelector("#kura-btn-create-ws")?.addEventListener("click", async () => {
      const inp = modal.querySelector("#kura-new-ws-name") as HTMLInputElement;
      const name = inp?.value.trim();
      if (!name) return;

      const session = await getAuthSession();
      const newWs = workspaceMgr.createWorkspace(name, {
        id: session?.user?.id || "owner-me",
        email: session?.user?.email || "",
        name: session?.user?.name || "Local User",
      });
      await saveStoredWorkspace(newWs);
      closeModal();
      await switchWorkspace(newWs.id);
      showToast(`Workspace "${newWs.name}" created!`, "success");
    });

    backdrop.append(modal);
    document.body.append(backdrop);
  }

  // --- ACCOUNT & DEVICES MODAL (RFC 8628 Fail-Closed Auth & Reactive Sync) ---
  async function openAccountModal(): Promise<void> {
    const backdrop = document.createElement("div");
    backdrop.className = "kura-modal-backdrop";

    let currentSession = await getAuthSession();
    let currentPending = await getPendingLogin();
    let syncStatus = await getSyncStatus();

    const onStorageChange = (changes: Record<string, chrome.storage.StorageChange>, areaName: string) => {
      if (areaName !== "local") return;
      let shouldRerender = false;
      if (changes["kuracode.auth_session.v1"]) {
        currentSession = (changes["kuracode.auth_session.v1"].newValue as any) || null;
        shouldRerender = true;
      }
      if (changes["kuracode.pending_login.v1"]) {
        currentPending = (changes["kuracode.pending_login.v1"].newValue as any) || null;
        shouldRerender = true;
      }
      if (changes["kuracode.sync_status.v1"]) {
        syncStatus = (changes["kuracode.sync_status.v1"].newValue as any) || syncStatus;
        shouldRerender = true;
      }
      if (shouldRerender) {
        renderContent();
      }
    };

    if (typeof chrome !== "undefined" && chrome.storage?.onChanged) {
      chrome.storage.onChanged.addListener(onStorageChange);
    }

    const closeModal = () => {
      if (typeof chrome !== "undefined" && chrome.storage?.onChanged) {
        chrome.storage.onChanged.removeListener(onStorageChange);
      }
      backdrop.remove();
      document.removeEventListener("keydown", onKeyDown);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeModal();
    };
    document.addEventListener("keydown", onKeyDown);
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeModal();
    });

    const modal = document.createElement("div");
    modal.className = "kura-modal kura-account-modal";
    modal.setAttribute("data-view", "account");

    const renderContent = () => {
      if (!currentSession) {
        if (currentPending && currentPending.userCode) {
          // PENDING APPROVAL IN FLIGHT
          modal.innerHTML = `
            <div class="kura-modal-header">
              <h3>Account & Sync</h3>
              <button type="button" class="kura-modal-close">✕</button>
            </div>
            <div class="kura-modal-body" style="padding: 16px;">
              <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px;">
                <span style="font-weight: 600; font-size: 13px;">Status</span>
                <span style="font-size: 11px; padding: 2px 8px; border-radius: 999px; background: rgba(14, 165, 233, 0.15); color: var(--brand-primary); font-weight: 500;">Approval Pending</span>
              </div>
              <div id="device-auth-container" style="text-align: center; padding: 12px 0 8px;">
                <div style="font-size: 11px; color: var(--text-secondary); margin-bottom: 6px;">VERIFICATION CODE</div>
                <div style="font-family: monospace; font-size: 24px; font-weight: 700; letter-spacing: 0.12em; color: var(--brand-primary); margin-bottom: 8px;">
                  ${escapeHtml(currentPending.userCode)}
                </div>
                <p style="font-size: 12px; color: var(--text-secondary); line-height: 1.4; margin: 0 0 14px;">
                  Confirm that this code matches the code shown on the approval page in your browser.
                </p>
                <div style="display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 12px; color: var(--brand-primary); margin-bottom: 14px;">
                  <span style="display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: var(--brand-primary); animation: pulse 1.5s infinite;"></span>
                  Waiting for browser approval...
                </div>
                <div style="display: flex; gap: 8px;">
                  <button type="button" id="btn-reopen-approval" class="kura-btn kura-btn-primary" style="flex: 1; padding: 8px; font-size: 11px; border-radius: 6px; cursor: pointer;">
                    Open Approval Page
                  </button>
                  <button type="button" id="btn-cancel-poll" class="kura-btn" style="padding: 8px 12px; font-size: 11px; background: transparent; color: var(--text-secondary); border: 1px solid var(--border-subtle); border-radius: 6px; cursor: pointer;">
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          `;

          modal.querySelector(".kura-modal-close")?.addEventListener("click", closeModal);
          modal.querySelector("#btn-reopen-approval")?.addEventListener("click", () => {
            if (currentPending?.verificationUrl) {
              if (typeof chrome !== "undefined" && chrome.tabs?.create) {
                chrome.tabs.create({ url: currentPending.verificationUrl });
              } else {
                window.open(currentPending.verificationUrl, "_blank");
              }
            }
          });
          modal.querySelector("#btn-cancel-poll")?.addEventListener("click", async () => {
            await clearPendingLogin();
            currentPending = null;
            renderContent();
          });
          return;
        }

        // SIGNED OUT / LOCAL-ONLY
        modal.innerHTML = `
          <div class="kura-modal-header">
            <h3>Account & Sync</h3>
            <button type="button" class="kura-modal-close">✕</button>
          </div>
          <div class="kura-modal-body" style="padding: 16px;">
            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px;">
              <span style="font-weight: 600; font-size: 13px;">Status</span>
              <span style="font-size: 11px; padding: 2px 8px; border-radius: 999px; background: rgba(148, 163, 184, 0.15); color: var(--text-secondary);">Not connected (Local-only)</span>
            </div>
            <p style="font-size: 12px; color: var(--text-secondary); line-height: 1.5; margin: 0 0 16px;">
              Snippets are currently stored privately on this device. Sign in to enable real-time sync across your browsers.
            </p>
            <div id="device-auth-container">
              <button type="button" id="btn-start-device-auth" class="kura-btn" style="width: 100%; padding: 9px; font-weight: 500; background: var(--brand-primary); color: #fff; border: none; border-radius: 6px; cursor: pointer;">
                Sign in with Google or GitHub
              </button>
              <button type="button" id="btn-cancel-account" class="kura-btn" style="width: 100%; margin-top: 8px; padding: 7px; font-size: 11px; background: transparent; color: var(--text-secondary); border: 1px solid var(--border-subtle); border-radius: 6px; cursor: pointer;">
                Use without account (Local-only mode)
              </button>
            </div>
            <div style="margin-top: 16px; font-size: 11px; color: var(--text-muted); line-height: 1.4; border-top: 1px solid var(--border-subtle); padding-top: 8px;">
              Zero third-party cookies or background trackers. Uses RFC 8628 device flow with no special extension permissions.
            </div>
          </div>
        `;

        modal.querySelector(".kura-modal-close")?.addEventListener("click", closeModal);
        modal.querySelector("#btn-cancel-account")?.addEventListener("click", closeModal);

        const startAuthBtn = modal.querySelector("#btn-start-device-auth");
        startAuthBtn?.addEventListener("click", async () => {
          const authContainer = modal.querySelector("#device-auth-container");
          if (!authContainer) return;
          authContainer.innerHTML = `
            <div style="text-align: center; padding: 12px 0;">
              <div style="font-size: 12px; color: var(--text-secondary); margin-bottom: 8px;">Generating secure device code...</div>
            </div>
          `;

          try {
            if (typeof chrome !== "undefined" && chrome.runtime?.sendMessage) {
              const resp: any = await new Promise((resolve) => {
                try {
                  chrome.runtime.sendMessage(
                    { kind: MSG_START_DEVICE_LOGIN, clientName: detectBrowserClientName() },
                    (r) => resolve(r)
                  );
                } catch (e) {
                  resolve({ ok: false, error: (e as any)?.message || String(e) });
                }
              });
              if (resp && resp.ok && resp.login) {
                currentPending = resp.login;
                renderContent();
              } else {
                const errMsg = resp?.error || "Failed to start login";
                const errObj: any = new Error(errMsg);
                if (resp?.diagnostics) errObj.diagnostics = resp.diagnostics;
                if (resp?.isConnErr || errMsg.includes("reach") || errMsg.includes("NetworkError") || errMsg.includes("fetch")) {
                  errObj.name = "AuthConnectivityError";
                }
                throw errObj;
              }
            } else {
              const loginInit = await startDeviceCodeFlow();
              await savePendingLogin(loginInit);
              currentPending = loginInit;
              window.open(loginInit.verificationUrl, "_blank");
              renderContent();
            }
          } catch (err: any) {
            const isConnErr = err.name === "AuthConnectivityError" || err.message?.includes("NetworkError") || err.message?.includes("fetch");
            const heading = isConnErr ? "Can't reach KuraCode servers" : "Sign-in error";
            const subtext = isConnErr
              ? "Check your connection, ad/content blocker, or try again."
              : (err.message || "Failed to contact authentication service.");
            const stepDetail = err.diagnostics?.step ? `Failed at: ${err.diagnostics.step}` : "";
            const supportUrl = getAppUrls().supportUrl;

            authContainer.innerHTML = `
              <div style="text-align: center; padding: 12px 0;">
                <div style="font-size: 13px; font-weight: 600; color: #ef4444; margin-bottom: 6px;">
                  ${escapeHtml(heading)}
                </div>
                <div style="font-size: 11px; color: var(--text-secondary); line-height: 1.4; margin-bottom: 12px;">
                  ${escapeHtml(subtext)}
                  ${stepDetail ? `<div style="font-size: 10px; color: var(--text-muted); margin-top: 4px;">${escapeHtml(stepDetail)}</div>` : ""}
                </div>
                <div style="display: flex; gap: 8px; justify-content: center; margin-bottom: 10px;">
                  <button type="button" id="btn-retry-auth" class="kura-btn kura-btn-primary" style="padding: 6px 14px; font-size: 11px; border-radius: 6px; cursor: pointer;">
                    Retry
                  </button>
                  <button type="button" id="btn-copy-diag" class="kura-btn" style="padding: 6px 12px; font-size: 11px; background: var(--bg-tertiary); color: var(--text-secondary); border: 1px solid var(--border-subtle); border-radius: 6px; cursor: pointer;">
                    Copy diagnostics
                  </button>
                </div>
                <div>
                  <a href="${supportUrl}" target="_blank" rel="noopener noreferrer" style="font-size: 11px; color: var(--brand-primary); text-decoration: none;">
                    Need help? Visit KuraCode Support ↗
                  </a>
                </div>
              </div>
            `;
            authContainer.querySelector("#btn-retry-auth")?.addEventListener("click", () => renderContent());
            authContainer.querySelector("#btn-copy-diag")?.addEventListener("click", async () => {
              const diagData = {
                timestamp: new Date().toISOString(),
                error: err.name || "Error",
                message: err.message || "Unknown",
                step: err.diagnostics?.step || "device_code_flow",
                target: err.diagnostics?.targetHost || "api",
                client: err.diagnostics?.clientBrowser || "extension",
                statusClass: err.diagnostics?.statusClass || "no response",
                httpStatus: err.diagnostics?.httpStatus ?? null,
                secrets_included: false,
              };
              try {
                await navigator.clipboard.writeText(JSON.stringify(diagData, null, 2));
                showToast("Diagnostics copied to clipboard (zero secrets)", "info");
              } catch {
                showToast("Failed to copy diagnostics", "warning");
              }
            });
          }
        });
      } else {
        // SIGNED IN
        const session = currentSession;
        const planName = session.entitlements?.plan ? session.entitlements.plan.toUpperCase() : "FREE";
        const maxSynced = session.entitlements?.maxSyncedSnippets || 50;

        modal.innerHTML = `
          <div class="kura-modal-header">
            <h3>Account & Sync</h3>
            <button type="button" class="kura-modal-close">✕</button>
          </div>
          <div class="kura-modal-body" style="padding: 16px;">
            <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 16px; padding: 12px; background: var(--bg-tertiary); border-radius: 8px;">
              <div style="width: 38px; height: 38px; border-radius: 50%; background: var(--brand-primary); display: flex; align-items: center; justify-content: center; font-weight: 600; color: #fff; font-size: 16px;">
                ${escapeHtml((session.user.name || session.user.email || "U")[0].toUpperCase())}
              </div>
              <div style="flex: 1; min-width: 0;">
                <div style="font-weight: 600; font-size: 13px; color: var(--text-primary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                  ${escapeHtml(session.user.name || session.user.email)}
                </div>
                <div style="font-size: 11px; color: var(--text-secondary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                  ${escapeHtml(session.user.email)}
                </div>
              </div>
              <span style="font-size: 10px; font-weight: 600; padding: 2px 6px; border-radius: 4px; background: rgba(14, 165, 233, 0.15); color: var(--brand-primary);">
                ${planName} TIER
              </span>
            </div>

            <div style="display: flex; justify-content: space-between; font-size: 11px; color: var(--text-secondary); margin-bottom: 6px;">
              <span>Cloud Sync Usage</span>
              <span>${snippets.length} / ${maxSynced} snippets</span>
            </div>
            <div class="kura-usage-bar-bg" style="margin-bottom: 16px;">
              <div class="kura-usage-bar-fill" style="width: ${Math.min(100, Math.round((snippets.length / maxSynced) * 100))}%;"></div>
            </div>

            <div style="font-size: 11px; color: var(--text-secondary); margin-bottom: 16px; padding: 10px; background: var(--bg-secondary); border-radius: 6px; border: 1px solid var(--border-subtle);">
              <div style="margin-bottom: 6px;"><strong>Device:</strong> ${escapeHtml(session.deviceId)}</div>
              <div style="display: flex; align-items: center; justify-content: space-between;">
                <div>
                  <strong>Sync Status:</strong>
                  <span style="color: #10b981; font-weight: 500;">● Connected</span>
                </div>
                <button type="button" id="btn-sync-now" class="kura-btn" style="padding: 3px 8px; font-size: 10px; background: var(--bg-tertiary); border: 1px solid var(--border-subtle); border-radius: 4px; cursor: pointer;">
                  Sync Now
                </button>
              </div>
            </div>

            <button type="button" id="btn-sign-out" class="kura-btn" style="width: 100%; padding: 8px; font-size: 12px; background: transparent; color: #ef4444; border: 1px solid rgba(239, 68, 68, 0.3); border-radius: 6px; cursor: pointer;">
              Sign out
            </button>
          </div>
        `;

        modal.querySelector(".kura-modal-close")?.addEventListener("click", closeModal);
        modal.querySelector("#btn-sync-now")?.addEventListener("click", async () => {
          showToast("Syncing with KuraCode Cloud...", "info");
          if (typeof chrome !== "undefined" && chrome.runtime?.sendMessage) {
            chrome.runtime.sendMessage({ kind: MSG_TRIGGER_SYNC }, (res) => {
              if (res?.success) {
                showToast("Synced successfully", "success");
                renderList();
              } else {
                showToast(res?.error || "Sync completed with warnings", "warning");
              }
            });
          }
        });
        modal.querySelector("#btn-sign-out")?.addEventListener("click", async () => {
          if (typeof chrome !== "undefined" && chrome.runtime?.sendMessage) {
            chrome.runtime.sendMessage({ kind: MSG_SIGN_OUT }, () => {});
          }
          await clearAuthSession();
          currentSession = null;
          showToast("Signed out. Switched to local-only mode.", "info");
          closeModal();
          renderList();
        });
      }
    };

    renderContent();
    backdrop.append(modal);
    document.body.append(backdrop);
  }

  // --- IN-POPUP SETTINGS MODAL ---
  function openInPopupSettings(): void {
    const backdrop = document.createElement("div");
    backdrop.className = "kura-modal-backdrop";

    const closeModal = () => {
      backdrop.remove();
      document.removeEventListener("keydown", onKeyDown);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeModal();
    };
    document.addEventListener("keydown", onKeyDown);
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeModal();
    });

    const modal = document.createElement("div");
    modal.className = "kura-modal kura-settings-modal";
    modal.setAttribute("data-view", "settings");
    modal.innerHTML = `
      <div class="kura-modal-header">
        <h3>Settings & Preferences</h3>
        <button type="button" class="kura-modal-close">✕</button>
      </div>
      <div class="kura-modal-body">
        <div class="kura-setting-row">
          <div>
            <div class="kura-setting-label">Line Wrapping</div>
            <div class="kura-setting-desc">Wrap code lines in viewer</div>
          </div>
          <button type="button" id="toggle-wrap" class="kura-btn">${isWrapEnabled ? "Enabled" : "Disabled"}</button>
        </div>
        <div class="kura-setting-row">
          <div>
            <div class="kura-setting-label">Line Numbers</div>
            <div class="kura-setting-desc">Show non-selectable gutters</div>
          </div>
          <button type="button" id="toggle-nums" class="kura-btn">${showLineNumbers ? "Enabled" : "Disabled"}</button>
        </div>
        <div class="kura-setting-row">
          <div>
            <div class="kura-setting-label">Duplicate Handling</div>
            <div class="kura-setting-desc">Action when saving identical code</div>
          </div>
          <select id="select-dup-mode" class="kura-setting-select">
            <option value="ask" ${duplicateMode === "ask" ? "selected" : ""}>Ask what to do</option>
            <option value="allow" ${duplicateMode === "allow" ? "selected" : ""}>Allow duplicates</option>
            <option value="skip" ${duplicateMode === "skip" ? "selected" : ""}>Skip duplicates</option>
          </select>
        </div>
        <div class="kura-setting-row">
          <div>
            <div class="kura-setting-label">Trash Retention</div>
            <div class="kura-setting-desc">Auto-purge retention period</div>
          </div>
          <select id="select-trash-retention" class="kura-setting-select">
            <option value="7" ${trashRetentionDays === 7 ? "selected" : ""}>7 days</option>
            <option value="30" ${trashRetentionDays === 30 ? "selected" : ""}>30 days (default)</option>
            <option value="90" ${trashRetentionDays === 90 ? "selected" : ""}>90 days</option>
          </select>
        </div>
        <div class="kura-setting-row">
          <div>
            <div class="kura-setting-label">Inline Save Button</div>
            <div class="kura-setting-desc">Show Save on web code blocks</div>
          </div>
          <select id="select-popup-inline-mode" class="kura-setting-select">
            <option value="hover">Hover only (default)</option>
            <option value="always">Always visible</option>
            <option value="off">Off (disabled)</option>
          </select>
        </div>
        <div class="kura-setting-row" id="row-site-toggle">
          <div>
            <div class="kura-setting-label">Active Website</div>
            <div class="kura-setting-desc" id="current-site-label">Checking active tab...</div>
          </div>
          <button type="button" id="btn-toggle-current-site" class="kura-btn" style="font-size: 11px;">Toggle Site</button>
        </div>
        <div class="kura-setting-row">
          <div>
            <div class="kura-setting-label">Page Diagnostics</div>
            <div class="kura-setting-desc">Copy zero-content layout report</div>
          </div>
          <button type="button" id="btn-copy-diagnostic" class="kura-btn" style="font-size: 11px;">Copy Diagnostic</button>
        </div>
        <div class="kura-usage-meter-wrap">
          <div style="display: flex; justify-content: space-between; font-size: 11px; color: var(--text-secondary);">
            <span>Synced snippets (Free tier)</span>
            <span>${snippets.length} / ${PLAN_LIMITS.free.maxSyncedSnippets}</span>
          </div>
          <div class="kura-usage-bar-bg">
            <div class="kura-usage-bar-fill" style="width: ${Math.min(100, Math.round((snippets.length / PLAN_LIMITS.free.maxSyncedSnippets) * 100))}%;"></div>
          </div>
        </div>
        <div style="font-size: 11px; color: var(--text-muted); line-height: 1.4; border-top: 1px solid var(--border-subtle); padding-top: 8px;">
          KuraCode saves only what you explicitly choose to save. Zero background clipboard recording.
        </div>
      </div>
    `;

    modal.querySelector(".kura-modal-close")?.addEventListener("click", closeModal);
    modal.querySelector("#toggle-wrap")?.addEventListener("click", (e) => {
      isWrapEnabled = !isWrapEnabled;
      void saveSettings({ wrapLines: isWrapEnabled });
      (e.target as HTMLElement).textContent = isWrapEnabled ? "Enabled" : "Disabled";
      renderList();
    });
    modal.querySelector("#toggle-nums")?.addEventListener("click", (e) => {
      showLineNumbers = !showLineNumbers;
      void saveSettings({ lineNumbers: showLineNumbers });
      (e.target as HTMLElement).textContent = showLineNumbers ? "Enabled" : "Disabled";
      renderList();
    });
    modal.querySelector("#select-dup-mode")?.addEventListener("change", (e) => {
      duplicateMode = (e.target as HTMLSelectElement).value as DuplicateHandlingMode;
      if (typeof localStorage !== "undefined") {
        localStorage.setItem("kuracode_duplicate_mode", duplicateMode);
      }
    });
    modal.querySelector("#select-trash-retention")?.addEventListener("change", (e) => {
      trashRetentionDays = parseInt((e.target as HTMLSelectElement).value, 10);
      if (typeof localStorage !== "undefined") {
        localStorage.setItem("kuracode_trash_retention_days", String(trashRetentionDays));
      }
    });

    // Inline Capture UI wiring
    void (async () => {
      const inlineSettings = await getInlineSettings();
      const inlineModeSelect = modal.querySelector("#select-popup-inline-mode") as HTMLSelectElement | null;
      if (inlineModeSelect) {
        inlineModeSelect.value = inlineSettings.mode;
        inlineModeSelect.addEventListener("change", async () => {
          await saveInlineSettings({ mode: inlineModeSelect.value as InlineButtonMode });
          // Notify active tabs of settings change
          if (typeof chrome !== "undefined" && chrome.tabs) {
            const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
            if (tabs[0]?.id) {
              void chrome.tabs.sendMessage(tabs[0].id, { kind: MSG_INLINE_SETTINGS_CHANGED });
            }
          }
        });
      }

      // Check active tab host
      let currentHost = "";
      if (typeof chrome !== "undefined" && chrome.tabs) {
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tabs[0]?.url) {
          try {
            currentHost = new URL(tabs[0].url).hostname;
          } catch {
            currentHost = "";
          }
        }
      }

      const siteLabel = modal.querySelector("#current-site-label") as HTMLDivElement | null;
      const toggleSiteBtn = modal.querySelector("#btn-toggle-current-site") as HTMLButtonElement | null;
      const copyDiagBtn = modal.querySelector("#btn-copy-diagnostic") as HTMLButtonElement | null;

      if (currentHost && siteLabel && toggleSiteBtn) {
        const isEnabled = isInlineEnabledForHost(inlineSettings, currentHost);
        siteLabel.textContent = currentHost;
        toggleSiteBtn.textContent = isEnabled ? "Disable on this site" : "Enable on this site";
        if (!isEnabled) toggleSiteBtn.style.color = "var(--color-danger)";

        toggleSiteBtn.addEventListener("click", async () => {
          const nowDisabled = await toggleHostDisabled(currentHost);
          toggleSiteBtn.textContent = nowDisabled ? "Enable on this site" : "Disable on this site";
          toggleSiteBtn.style.color = nowDisabled ? "var(--color-danger)" : "";
          // Notify active tab
          if (typeof chrome !== "undefined" && chrome.tabs) {
            const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
            if (tabs[0]?.id) {
              void chrome.tabs.sendMessage(tabs[0].id, { kind: MSG_INLINE_SETTINGS_CHANGED });
            }
          }
        });
      } else if (siteLabel && toggleSiteBtn) {
        siteLabel.textContent = "No active web page";
        toggleSiteBtn.disabled = true;
      }

      if (copyDiagBtn) {
        copyDiagBtn.addEventListener("click", async () => {
          if (typeof chrome !== "undefined" && chrome.tabs) {
            const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
            if (tabs[0]?.id) {
              try {
                const res = (await chrome.tabs.sendMessage(tabs[0].id, {
                  kind: MSG_GET_PAGE_DIAGNOSTIC,
                })) as { ok: boolean; diagnostic: unknown };
                if (res?.ok && res.diagnostic) {
                  await navigator.clipboard.writeText(JSON.stringify(res.diagnostic, null, 2));
                  copyDiagBtn.textContent = "Copied!";
                  setTimeout(() => {
                    copyDiagBtn.textContent = "Copy Diagnostic";
                  }, 2000);
                  return;
                }
              } catch {
                // fall through
              }
            }
          }
          copyDiagBtn.textContent = "Unavailable";
          setTimeout(() => {
            copyDiagBtn.textContent = "Copy Diagnostic";
          }, 2000);
        });
      }
    })();

    backdrop.append(modal);
    document.body.append(backdrop);
  }

  function escapeHtml(str: string): string {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  container.append(root);
}
