export {};

declare const kuraDesktop: any;

interface PaletteState {
  results: any[];
  selectedIndex: number;
  activeWorkspaceId: string | null;
  pendingDuplicateCode: string | null;
}

const state: PaletteState = {
  results: [],
  selectedIndex: 0,
  activeWorkspaceId: null,
  pendingDuplicateCode: null,
};

const searchInput = document.getElementById("palette-search") as HTMLInputElement;
const resultsContainer = document.getElementById("palette-results") as HTMLElement;
const saveClipBtn = document.getElementById("btn-save-clip") as HTMLButtonElement;
const openLibBtn = document.getElementById("btn-open-lib") as HTMLButtonElement;
const wsBadge = document.getElementById("workspace-badge") as HTMLElement;
const dupBanner = document.getElementById("duplicate-banner") as HTMLElement;
const dupBtnOpen = document.getElementById("dup-btn-open") as HTMLButtonElement;
const dupBtnSaveAnyway = document.getElementById("dup-btn-save-anyway") as HTMLButtonElement;
const dupBtnCancel = document.getElementById("dup-btn-cancel") as HTMLButtonElement;

async function init() {
  state.activeWorkspaceId = await kuraDesktop.getSetting("activeWorkspaceId", null);
  const workspaces = await kuraDesktop.listWorkspaces();
  const current = workspaces.find((w: any) => w.id === state.activeWorkspaceId) || workspaces[0];
  if (current) {
    wsBadge.textContent = current.name;
  }

  await performSearch("");

  // Setup Event Listeners
  searchInput.addEventListener("input", () => {
    performSearch(searchInput.value);
  });

  window.addEventListener("keydown", handleKeyDown);

  saveClipBtn.addEventListener("click", handleSaveClipboard);
  openLibBtn.addEventListener("click", () => {
    kuraDesktop.showLibrary();
    kuraDesktop.hidePalette();
  });

  dupBtnCancel.addEventListener("click", () => {
    dupBanner.style.display = "none";
    state.pendingDuplicateCode = null;
  });

  dupBtnSaveAnyway.addEventListener("click", async () => {
    if (state.pendingDuplicateCode) {
      await kuraDesktop.saveSnippet({
        code: state.pendingDuplicateCode,
        workspaceId: state.activeWorkspaceId,
        origin: "paste",
      });
      dupBanner.style.display = "none";
      state.pendingDuplicateCode = null;
      await performSearch(searchInput.value);
    }
  });

  dupBtnOpen.addEventListener("click", () => {
    dupBanner.style.display = "none";
    state.pendingDuplicateCode = null;
    kuraDesktop.showLibrary();
    kuraDesktop.hidePalette();
  });
}

async function performSearch(query: string) {
  state.results = await kuraDesktop.searchSnippets(query, state.activeWorkspaceId);
  state.selectedIndex = 0;
  renderResults();
}

function renderResults() {
  resultsContainer.innerHTML = "";
  if (state.results.length === 0) {
    resultsContainer.innerHTML = `
      <div style="padding: 24px; text-align: center; color: var(--text-muted); font-size: 12px;">
        No snippets found. Press "+ Save clipboard" to save active clipboard.
      </div>
    `;
    return;
  }

  state.results.forEach((item, index) => {
    const el = document.createElement("div");
    el.className = `kura-result-item ${index === state.selectedIndex ? "selected" : ""}`;
    el.innerHTML = `
      <div class="kura-result-top">
        <span class="kura-result-title">${escapeHtml(item.title)}</span>
        <span class="kura-result-lang">${escapeHtml(item.language || "code")}</span>
      </div>
      <div class="kura-result-preview">${escapeHtml(item.code.slice(0, 100))}</div>
    `;

    el.addEventListener("click", () => {
      selectAndCopy(index);
    });

    resultsContainer.appendChild(el);
  });

  // Ensure selected item is scrolled into view
  const selectedEl = resultsContainer.children[state.selectedIndex] as HTMLElement;
  if (selectedEl) {
    selectedEl.scrollIntoView({ block: "nearest" });
  }
}

async function handleKeyDown(e: KeyboardEvent) {
  if (e.key === "Escape") {
    e.preventDefault();
    kuraDesktop.hidePalette();
    return;
  }

  if (e.key === "ArrowDown") {
    e.preventDefault();
    if (state.results.length > 0) {
      state.selectedIndex = (state.selectedIndex + 1) % state.results.length;
      renderResults();
    }
    return;
  }

  if (e.key === "ArrowUp") {
    e.preventDefault();
    if (state.results.length > 0) {
      state.selectedIndex = (state.selectedIndex - 1 + state.results.length) % state.results.length;
      renderResults();
    }
    return;
  }

  if (e.key === "Enter") {
    e.preventDefault();
    if (state.results.length > 0) {
      selectAndCopy(state.selectedIndex);
    }
  }
}

async function selectAndCopy(index: number) {
  const item = state.results[index];
  if (!item) return;

  await kuraDesktop.writeClipboard(item.code);
  kuraDesktop.hidePalette();
}

async function handleSaveClipboard() {
  const text = await kuraDesktop.readClipboard();
  if (!text || !text.trim()) return;

  const duplicate = await kuraDesktop.duplicateCheck(text, state.activeWorkspaceId);
  if (duplicate) {
    state.pendingDuplicateCode = text;
    dupBanner.style.display = "flex";
    return;
  }

  await kuraDesktop.saveSnippet({
    code: text,
    workspaceId: state.activeWorkspaceId,
    origin: "paste",
  });

  searchInput.value = "";
  await performSearch("");
}

function escapeHtml(str: string): string {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

// Start
init();
