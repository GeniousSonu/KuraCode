export {};

declare const kuraDesktop: any;

interface LibraryState {
  snippets: any[];
  workspaces: any[];
  groups: any[];
  activeWorkspaceId: string | null;
  activeFilter: "all" | "unsorted" | "favorites" | "trash";
  activeGroupId: string | null;
  selectedSnippetId: string | null;
  lastDeletedSnippetId: string | null;
  undoTimeout: any | null;
}

const state: LibraryState = {
  snippets: [],
  workspaces: [],
  groups: [],
  activeWorkspaceId: null,
  activeFilter: "all",
  activeGroupId: null,
  selectedSnippetId: null,
  lastDeletedSnippetId: null,
  undoTimeout: null,
};

// Elements
const selectWorkspace = document.getElementById("select-workspace") as HTMLSelectElement;
const navItems = document.querySelectorAll(".kura-nav-item");
const snippetsListEl = document.getElementById("snippets-list") as HTMLElement;
const groupsListEl = document.getElementById("groups-list") as HTMLElement;
const libSearchInput = document.getElementById("lib-search") as HTMLInputElement;
const libSaveClipBtn = document.getElementById("lib-save-clip-btn") as HTMLButtonElement;
const emptyDetailState = document.getElementById("empty-detail-state") as HTMLElement;
const activeDetailContent = document.getElementById("active-detail-content") as HTMLElement;

// Detail elements
const snippetTitleEl = document.getElementById("snippet-title") as HTMLElement;
const snippetOriginEl = document.getElementById("snippet-origin-badge") as HTMLElement;
const snippetLangEl = document.getElementById("snippet-lang-badge") as HTMLElement;
const snippetCodeView = document.getElementById("snippet-code-view") as HTMLElement;
const snippetCreatedAt = document.getElementById("snippet-created-at") as HTMLElement;
const snippetHash = document.getElementById("snippet-hash") as HTMLElement;
const btnCopyCode = document.getElementById("btn-copy-code") as HTMLButtonElement;
const btnDeleteSnippet = document.getElementById("btn-delete-snippet") as HTMLButtonElement;
const undoBanner = document.getElementById("undo-banner") as HTMLElement;
const btnUndoTrash = document.getElementById("btn-undo-trash") as HTMLButtonElement;

// Settings elements
const settingsDialog = document.getElementById("settings-dialog") as HTMLDialogElement;
const btnOpenSettings = document.getElementById("btn-open-settings") as HTMLButtonElement;
const btnCloseSettings = document.getElementById("btn-close-settings") as HTMLButtonElement;
const settingDuplicateMode = document.getElementById("setting-duplicate-mode") as HTMLSelectElement;
const settingTrashRetention = document.getElementById("setting-trash-retention") as HTMLSelectElement;
const settingAutostart = document.getElementById("setting-autostart") as HTMLInputElement;
const btnLoginGoogle = document.getElementById("btn-login-google") as HTMLButtonElement;
const btnLoginGithub = document.getElementById("btn-login-github") as HTMLButtonElement;
const btnLogout = document.getElementById("btn-logout") as HTMLButtonElement;
const userEmailLabel = document.getElementById("user-email-label") as HTMLElement;
const meterSyncedCount = document.getElementById("meter-synced-count") as HTMLElement;
const btnCheckUpdates = document.getElementById("btn-check-updates") as HTMLButtonElement;

async function initLibrary() {
  state.activeWorkspaceId = await kuraDesktop.getSetting("activeWorkspaceId", null);
  await loadWorkspaces();
  await loadGroups();
  await loadSnippets();
  await updateStats();
  await loadAuthSession();

  // Setup Event Listeners
  selectWorkspace.addEventListener("change", async () => {
    state.activeWorkspaceId = selectWorkspace.value === "ws_personal" ? null : selectWorkspace.value;
    await kuraDesktop.setSetting("activeWorkspaceId", state.activeWorkspaceId);
    state.selectedSnippetId = null;
    await loadGroups();
    await loadSnippets();
    await updateStats();
  });

  navItems.forEach((btn) => {
    btn.addEventListener("click", async () => {
      navItems.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.activeFilter = btn.getAttribute("data-filter") as any;
      state.activeGroupId = null;
      state.selectedSnippetId = null;
      await loadSnippets();
    });
  });

  libSearchInput.addEventListener("input", async () => {
    await loadSnippets();
  });

  libSaveClipBtn.addEventListener("click", async () => {
    const text = await kuraDesktop.readClipboard();
    if (!text || !text.trim()) return;

    const dup = await kuraDesktop.duplicateCheck(text, state.activeWorkspaceId);
    if (dup) {
      alert("Already saved in this workspace.");
      return;
    }

    const saved = await kuraDesktop.saveSnippet({
      code: text,
      workspaceId: state.activeWorkspaceId,
      origin: "paste",
    });

    state.selectedSnippetId = saved.id;
    await loadSnippets();
    await updateStats();
  });

  btnCopyCode.addEventListener("click", async () => {
    if (!state.selectedSnippetId) return;
    const current = state.snippets.find((s) => s.id === state.selectedSnippetId);
    if (current) {
      await kuraDesktop.writeClipboard(current.code);
      btnCopyCode.textContent = "Copied!";
      setTimeout(() => {
        btnCopyCode.textContent = "Copy Code";
      }, 1500);
    }
  });

  btnDeleteSnippet.addEventListener("click", async () => {
    if (!state.selectedSnippetId) return;
    const toDelete = state.selectedSnippetId;
    await kuraDesktop.trashSnippet(toDelete);
    state.lastDeletedSnippetId = toDelete;
    state.selectedSnippetId = null;

    undoBanner.style.display = "flex";
    if (state.undoTimeout) clearTimeout(state.undoTimeout);
    state.undoTimeout = setTimeout(() => {
      undoBanner.style.display = "none";
      state.lastDeletedSnippetId = null;
    }, 8000);

    await loadSnippets();
    await updateStats();
  });

  btnUndoTrash.addEventListener("click", async () => {
    if (state.lastDeletedSnippetId) {
      await kuraDesktop.restoreSnippet(state.lastDeletedSnippetId);
      state.selectedSnippetId = state.lastDeletedSnippetId;
      undoBanner.style.display = "none";
      state.lastDeletedSnippetId = null;
      await loadSnippets();
      await updateStats();
    }
  });

  // Settings
  btnOpenSettings.addEventListener("click", async () => {
    await openSettings();
  });

  btnCloseSettings.addEventListener("click", () => {
    settingsDialog.close();
  });

  settingDuplicateMode.addEventListener("change", async () => {
    await kuraDesktop.setSetting("duplicateHandling", settingDuplicateMode.value);
  });

  settingTrashRetention.addEventListener("change", async () => {
    await kuraDesktop.setSetting("trashRetentionDays", Number(settingTrashRetention.value));
  });

  settingAutostart.addEventListener("change", async () => {
    await kuraDesktop.setSetting("autostart", settingAutostart.checked);
  });

  btnLoginGoogle.addEventListener("click", async () => {
    await kuraDesktop.login("google");
    await loadAuthSession();
  });

  btnLoginGithub.addEventListener("click", async () => {
    await kuraDesktop.login("github");
    await loadAuthSession();
  });

  btnLogout.addEventListener("click", async () => {
    await kuraDesktop.logout();
    await loadAuthSession();
  });

  btnCheckUpdates.addEventListener("click", async () => {
    btnCheckUpdates.textContent = "Checking...";
    const res = await kuraDesktop.checkForUpdates();
    btnCheckUpdates.textContent = res.message || "Up to date";
    setTimeout(() => {
      btnCheckUpdates.textContent = "Check for updates now";
    }, 3000);
  });
}

async function loadWorkspaces() {
  state.workspaces = await kuraDesktop.listWorkspaces();
  selectWorkspace.innerHTML = "";
  state.workspaces.forEach((ws) => {
    const opt = document.createElement("option");
    opt.value = ws.id;
    opt.textContent = ws.name;
    if (ws.id === state.activeWorkspaceId || (state.activeWorkspaceId === null && ws.isDefault)) {
      opt.selected = true;
    }
    selectWorkspace.appendChild(opt);
  });
}

async function loadGroups() {
  state.groups = await kuraDesktop.listGroups(state.activeWorkspaceId);
  groupsListEl.innerHTML = "";
  state.groups.forEach((grp) => {
    const el = document.createElement("div");
    el.className = `kura-group-item ${state.activeGroupId === grp.id ? "active" : ""}`;
    el.textContent = `# ${grp.name}`;
    el.addEventListener("click", async () => {
      state.activeGroupId = grp.id;
      await loadSnippets();
    });
    groupsListEl.appendChild(el);
  });
}

async function loadSnippets() {
  const query = libSearchInput.value.trim();
  if (query) {
    state.snippets = await kuraDesktop.searchSnippets(query, state.activeWorkspaceId);
  } else {
    state.snippets = await kuraDesktop.listSnippets({
      workspaceId: state.activeWorkspaceId,
      filter: state.activeFilter,
      groupId: state.activeGroupId,
    });
  }

  renderSnippetList();
  renderSnippetDetail();
}

function renderSnippetList() {
  snippetsListEl.innerHTML = "";
  if (state.snippets.length === 0) {
    snippetsListEl.innerHTML = `
      <div style="padding: 24px; text-align: center; color: var(--text-muted); font-size: 12px;">
        No snippets in this view.
      </div>
    `;
    return;
  }

  state.snippets.forEach((item) => {
    const card = document.createElement("div");
    card.className = `kura-snippet-card ${item.id === state.selectedSnippetId ? "selected" : ""}`;
    card.innerHTML = `
      <div class="kura-card-title">${escapeHtml(item.title)}</div>
      <div class="kura-card-preview">${escapeHtml(item.code.slice(0, 80))}</div>
      <div class="kura-card-tags">
        <span class="kura-tag">${escapeHtml(item.language || "code")}</span>
        <span class="kura-tag">${escapeHtml(item.origin || "paste")}</span>
      </div>
    `;

    card.addEventListener("click", () => {
      state.selectedSnippetId = item.id;
      renderSnippetList();
      renderSnippetDetail();
    });

    snippetsListEl.appendChild(card);
  });
}

function renderSnippetDetail() {
  if (!state.selectedSnippetId) {
    emptyDetailState.style.display = "flex";
    activeDetailContent.style.display = "none";
    return;
  }

  const current = state.snippets.find((s) => s.id === state.selectedSnippetId);
  if (!current) {
    emptyDetailState.style.display = "flex";
    activeDetailContent.style.display = "none";
    return;
  }

  emptyDetailState.style.display = "none";
  activeDetailContent.style.display = "flex";

  snippetTitleEl.textContent = current.title;
  snippetOriginEl.textContent = current.origin || "paste";
  snippetLangEl.textContent = current.language || "text";
  snippetCodeView.textContent = current.code;

  const dateStr = new Date(current.createdAt).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
  snippetCreatedAt.textContent = `Saved on ${dateStr}`;
  snippetHash.textContent = current.contentHash ? `Hash: ${current.contentHash}` : "";

  if (state.activeFilter === "trash") {
    btnDeleteSnippet.textContent = "Delete Permanently";
    btnDeleteSnippet.onclick = async () => {
      await kuraDesktop.permanentDeleteSnippet(current.id);
      state.selectedSnippetId = null;
      await loadSnippets();
      await updateStats();
    };
  } else {
    btnDeleteSnippet.textContent = "Move to Trash";
    btnDeleteSnippet.onclick = async () => {
      await kuraDesktop.trashSnippet(current.id);
      state.lastDeletedSnippetId = current.id;
      state.selectedSnippetId = null;
      undoBanner.style.display = "flex";
      await loadSnippets();
      await updateStats();
    };
  }
}

async function updateStats() {
  const stats = await kuraDesktop.getStats(state.activeWorkspaceId);
  const badgeAll = document.getElementById("badge-all") as HTMLElement;
  const badgeUnsorted = document.getElementById("badge-unsorted") as HTMLElement;
  const badgeTrash = document.getElementById("badge-trash") as HTMLElement;

  if (badgeAll) badgeAll.textContent = String(stats.total);
  if (badgeUnsorted) badgeUnsorted.textContent = String(stats.unsorted);
  if (badgeTrash) badgeTrash.textContent = String(stats.trash);
  if (meterSyncedCount) meterSyncedCount.textContent = `${stats.synced} / 500 synced snippets`;
}

async function loadAuthSession() {
  const session = await kuraDesktop.getSession();
  if (session && session.user) {
    userEmailLabel.textContent = session.user.email;
    btnLoginGoogle.style.display = "none";
    btnLoginGithub.style.display = "none";
    btnLogout.style.display = "inline-block";
  } else {
    userEmailLabel.textContent = "Local User (No Account)";
    btnLoginGoogle.style.display = "inline-block";
    btnLoginGithub.style.display = "inline-block";
    btnLogout.style.display = "none";
  }
}

async function openSettings() {
  const dup = await kuraDesktop.getSetting("duplicateHandling", "ask");
  const trashDays = await kuraDesktop.getSetting("trashRetentionDays", 30);
  const autostart = await kuraDesktop.getSetting("autostart", false);

  settingDuplicateMode.value = dup;
  settingTrashRetention.value = String(trashDays);
  settingAutostart.checked = Boolean(autostart);

  settingsDialog.showModal();
}

function escapeHtml(str: string): string {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

initLibrary();
