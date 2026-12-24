// Every key here is checked against the extension's manifests and library.ts by tests/unit/shortcuts.test.ts.
export interface Shortcut { where: "page" | "library"; action: string; win: string; mac: string }

export const SHORTCUTS: Shortcut[] = [
  { where: "page", action: "Save the selected code", win: "Ctrl+Shift+S", mac: "Cmd+Shift+S" },
  { where: "page", action: "Open KuraCode", win: "Alt+Shift+K", mac: "Ctrl+Shift+K" },
  { where: "library", action: "Search your library", win: "/", mac: "/" },
  { where: "library", action: "Move between snippets", win: "↑ ↓", mac: "↑ ↓" },
  { where: "library", action: "Open a snippet", win: "Enter", mac: "Enter" },
  { where: "library", action: "Copy a snippet", win: "C", mac: "C" },
  { where: "library", action: "Pin or unpin a snippet", win: "P", mac: "P" },
  { where: "library", action: "Move a snippet to Trash", win: "Delete", mac: "Delete" },
  { where: "library", action: "Clear search or close a panel", win: "Esc", mac: "Esc" },
  { where: "library", action: "Open Settings", win: "Ctrl+,", mac: "Cmd+," },
];
