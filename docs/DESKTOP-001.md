# KuraCode Desktop Specification (DESKTOP-001 / MODEL-001 Amendment)

**Product:** KuraCode Desktop Companion  
**Architecture:** Single Content Model (Snippets Saved on Purpose, Kept Until Deleted)  
**Status:** Amended Specification (Zero Automatic Clipboard Capture)  
**Date:** 2026-11-09  

---

## 1. Architectural Amendment (MODEL-001)

The desktop companion adheres strictly to the single-concept KuraCode model:
1. **No Background Clipboard Watcher:** There is no persistent clipboard listener, polling loop, or background capture service.
2. **No Automatic Clipboard History:** KuraCode does not record everything copied. Items are created solely when the user triggers an explicit save action.
3. **No Ignore Lists for Password Managers:** Because nothing is captured in the background, password manager hooks and clipboard exclusion lists are unnecessary.
4. **Minimal System Footprint:** The desktop client runs as a calm tray utility with zero idle CPU or disk thrashing.

---

## 2. Desktop Core Capabilities

### 2.1 System Tray & Hotkey Palette
- **Tray Icon:** System tray utility (Windows taskbar tray, macOS menu bar, Linux system tray).
- **Opt-In Autostart:** Autostart with OS is strictly opt-in via Settings. Autostart only initializes the tray icon and registered global hotkeys; it does not read the clipboard.
- **Global Search Palette (`DESK-PAL-1`):** Triggered by configurable global shortcut (default: `Ctrl+Alt+K` / `Cmd+Option+K`). Opens a floating modal to search, preview, and paste snippets directly into the previously focused application.
- **Library Window (`DESK-LIB-1`):** Opens full multi-workspace library with syntax highlighting, search, tags, and settings.

### 2.2 Explicit Save Paths (`DESK-SAVE-*`)
- `DESK-SAVE-1`: **Global Save Clipboard Hotkey:** Configurable shortcut (default: `Ctrl+Alt+S` / `Cmd+Option+S`) reads the active clipboard upon keypress, creates a snippet in **Unsorted** in the active workspace, and displays a native toast confirmation with `[Undo]` and `[Move to group]`.
- `DESK-SAVE-2`: **Tray Menu Action:** Right-click tray menu provides **"Save clipboard as snippet"**.
- `DESK-SAVE-3`: **Palette Paste Box:** The global palette includes a "Paste to save" textarea for direct snippet entry.
- `DESK-SAVE-4`: **Duplicate Detection:** Checks normalized content hash against the active workspace. If a duplicate exists, prompts the user: "Already saved" with **[Open]**, **[Save anyway]**, and **[Cancel]**.

---

## 3. Linux Wayland vs. X11 Clipboard Architecture (`DESK-LIN-*`)

On modern Linux environments, Wayland compositors forbid background applications from reading the system clipboard without window focus:
- **Wayland Implementation:** When the global hotkey is pressed, KuraCode Desktop activates and focuses the small palette window first. Once the window gains focus, it reads the clipboard via standard Wayland data-offer protocols.
- **X11 Implementation:** Directly accesses the X11 clipboard selection upon hotkey event.
- See [`docs/LINUX_MATRIX.md`](LINUX_MATRIX.md) for distro-specific test findings and known compositor behaviors.

---

## 4. Plans, Quotas & Device Caps (`PLAN-*`)

- **Free Tier:** 500 synced snippets, 2 synced devices.
- **Pro Tier:** 50,000 synced snippets, 4 synced devices.
- Each desktop installation registers as 1 device session.
- Exceeding snippet caps does not lock or delete data: snippets beyond 500 remain saved, searchable, and exportable locally.

---

## 5. Requirement IDs Summary

| ID | Title | Description | Status |
| :--- | :--- | :--- | :--- |
| `DESK-TRAY-1` | System Tray Runner | Lightweight tray icon with status, workspace switcher, and settings. | ACTIVE |
| `DESK-PAL-1` | Global Search Palette | Fast keyboard-driven palette to search and paste snippets. | ACTIVE |
| `DESK-LIB-1` | Full Library Window | Desktop window with multi-workspace management and code view. | ACTIVE |
| `DESK-SAVE-1` | Save Clipboard Hotkey | Explicit global shortcut to save clipboard content to Unsorted. | ACTIVE |
| `DESK-SAVE-2` | Tray Save Action | "Save clipboard as snippet" entry in tray menu. | ACTIVE |
| `DESK-SAVE-3` | Paste-to-Save Box | Direct text input area for instant manual snippet saves. | ACTIVE |
| `DESK-DUP-1` | Duplicate Resolution | Workspace-scoped hash comparison with "Already saved" prompt. | ACTIVE |
| `DESK-SYNC-1` | Multi-Device Sync | Durable outbox and WebSocket real-time sync with HLC ordering. | ACTIVE |
| `DESK-PKG-1` | Cross-Platform Packaging | NSIS / MSI (Windows), DMG / PKG (macOS), deb / AppImage (Linux). | ACTIVE |
| `DESK-UPD-1` | Auto-Update Engine | Cryptographically signed delta updates with rollback safety. | ACTIVE |

