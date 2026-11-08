# Linux Desktop Environment & Wayland Compatibility Matrix

**Product:** KuraCode Desktop  
**Updated:** November 2026  
**Document Reference:** DESKTOP-001 / MODEL-001  

---

## 1. Executive Summary

Traditional clipboard managers failed on Linux Wayland because Wayland security models explicitly forbid background processes from sniffing or intercepting the system clipboard.

Under KuraCode's **Unified Snippet Model (MODEL-001)**:
- There is **no background clipboard watching**.
- The clipboard is accessed **only when the user intentionally triggers a save action**.
- On Wayland, triggering the hotkey presents and focuses the KuraCode palette window first; the clipboard payload is read upon gaining focus, fully adhering to Wayland security specifications without requiring dangerous root permissions or insecure compositor workarounds.

---

## 2. Desktop Environment Compatibility

| Desktop Environment | Display Server | Protocol / Tooling | Explicit Save Behavior | Known Limitations | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Ubuntu 22.04 / 24.04 (GNOME 42 / 46)** | Wayland | `xdg-desktop-portal` + `wl-clipboard` / Window Focus | Hotkey focuses palette modal, reads clipboard, saves to Unsorted. | Global shortcut requires portal registration on initial launch. | **SUPPORTED** |
| **Ubuntu 20.04 / 22.04 (GNOME)** | X11 | `xclip` / `XSelectInput` | Instant global hotkey save via X11 root window listener. | None. Standard X11 selection architecture. | **SUPPORTED** |
| **Fedora 38–40 (GNOME 44–46)** | Wayland | `xdg-desktop-portal-gnome` | Focus-first read mechanism. | Wayland security prevents direct paste injection; user presses Enter to paste. | **SUPPORTED** |
| **KDE Plasma 5.27 / 6.0** | Wayland | `kwin` Wayland clipboard protocol | Palette window acquires focus and captures active clipboard mime types. | Clipboard clearing on app shutdown behavior respects KDE settings. | **SUPPORTED** |
| **KDE Plasma 5.27** | X11 | X11 clipboard protocol | Standard global shortcut save. | None. | **SUPPORTED** |
| **Arch / Sway / wlroots** | Wayland | `wlr-data-control` | Supported via `wl-paste` fallback in windowed context. | Floating window positioning depends on user compositor rules. | **SUPPORTED** |

---

## 3. Honest Architectural Limitations

1. **Window Focus Requirement:** On pure Wayland (without compositor-specific extensions), a client window MUST receive focus before reading the clipboard. KuraCode solves this by momentarily flashing or focusing the palette window before saving.
2. **Global Shortcuts on Wayland:** Wayland does not permit arbitrary global keyboard sniffing. KuraCode registers shortcuts via the standardized XDG Desktop Portal (`org.freedesktop.portal.GlobalShortcuts`), requiring user approval on first run.
3. **Primary Selection vs. Clipboard Selection:** By default, KuraCode reads the standard `CLIPBOARD` selection (explicit `Ctrl+C`). It does not capture Linux mouse-highlight `PRIMARY` selection unless explicitly configured in Settings.

