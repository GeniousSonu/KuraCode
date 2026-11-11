# Store Submission Guide & Copy-Paste Texts (v0.3.4)

**Product:** KuraCode  
**Version:** 0.3.4  
**Date:** November 11, 2026  
**Artifacts Directory:** `release/`  

---

## Short Reviewer Message (Copy-Paste for All Store Portals)

```text
KuraCode v0.3.4 Release Summary:
1. Zero Manifest Permissions Changes: No new permissions are requested in this release (all permissions remain strictly identical to v0.3.2/v0.3.3).
2. Offline-First & Privacy Compliant: Zero remote code execution, zero tracking scripts, zero external web fonts (all fonts and icons are 100% locally bundled). Zero server credentials in client bundles.
3. What is New in v0.3.4:
   - Complete Web App UI/UX Redesign & Design System Unification: Clean minimal dark palette with unified brand mint/emerald accent (#00b96c), streamlined header, consolidated account popover, Cmd+K search, segmented filtering, and responsive layout across mobile/tablet/desktop.
   - Dual-Host Resilient API Client: Transparent fallback from primary backend to web app endpoints for seamless RFC 8628 device authorization.
   - Server-Enforced Workspace Deletion: Protected Personal Space (cannot be deleted), owner authorization enforcement, 14-day Trash grace period with one-click restore.
4. Source Code & Reproducibility (AMO):
   - Source code archive uploaded: kuracode-source-0.3.4.zip
   - Root instructions file: SOURCE_BUILD_INSTRUCTIONS.md
   - Exact build command: pnpm install --frozen-lockfile && pnpm build:firefox
   - Built output produces 100% byte-for-byte identical output in packages/extension/.output/firefox-mv3/ with zero environment variables or API keys required.
```

---

## 1. Google Chrome Web Store

- **Dashboard:** [Chrome Developer Dashboard](https://chrome.google.com/webstore/devconsole/)
- **Package Upload:** `release/kuracode-chrome-0.3.4.zip`
- **Version:** `0.3.4`

### Store Listing Details
- **Extension Name:** `KuraCode — Snippet Capture & Collaboration`
- **Summary / Single-Purpose Description:**
  ```text
  Capture code from any page in one click, with its context intact — and turn it into shareable team knowledge.
  ```

- **Detailed Description:**
  ```text
  KuraCode is the offline-first snippet capture and developer productivity tool designed to capture clean code without tedious manual copy-pasting.

  Key Features in v0.3.4:
  • Single-Click Snippet Capture: Capture code blocks from Stack Overflow, GitHub, documentation, or any webpage with intact context (source URL, title, language detection, and timestamp).
  • Gutter & Line-Number Cleaning: Automatically strips line numbers and indentation artifacts, keeping your code pristine.
  • Unified Web Dashboard Redesign: Brand new developer productivity interface with Cmd+K search, segmented filters, and a dedicated Quick Save snippet composer.
  • RFC 8628 Device Sign-In: Secure, seamless cross-browser sign-in using verified device codes with dual-host network resilience.
  • Workspaces & Collaboration: Organize snippets into workspaces with team role controls (Owner, Admin, Editor, Viewer).
  • Server-Enforced Workspace Safety: Personal Space is permanently protected from deletion; shared workspaces include 14-day Trash recovery.
  • Built-in Secret Scanner: Automatically scans and alerts you before storing credentials, API tokens, or private keys.
  • Zero Remote Code & 100% Offline-First: Works completely offline. No tracking pixels, no telemetry, and zero remote scripts.
  ```

- **Release Notes / What's New in v0.3.4:**
  ```text
  Version 0.3.4 delivers a major visual redesign and connectivity resilience:
  • Web App Dashboard Redesign: Streamlined header, unified brand emerald color system, Cmd+K search, segmented filter pills, and a polished empty-state snippet composer.
  • Dual-Host Resilient Client: Transparent failover for seamless RFC 8628 device authentication across all network conditions.
  • Workspace Deletion Protection: Server-enforced rules protecting Personal Space, owner-only authorization, and a 14-day Trash grace period.
  • Bug Fixes & Performance: Zero permission changes, zero remote scripts, and 100% offline-first reliability.
  ```

- **Permission Justifications:**
  - `activeTab`: Required to inspect the current page and capture highlighted code blocks when the user initiates a capture.
  - `contextMenus`: Adds the "Capture Code to KuraCode" entry to the browser right-click context menu.
  - `clipboardWrite`: Allows the user to click the copy button to copy clean code back to their clipboard.
  - `storage` & `unlimitedStorage`: Stores captured snippets, settings, and workspace preferences locally in the browser.
  - `<all_urls>`: Injects the content script helper to detect code blocks on documentation and developer sites.

- **Privacy Practices Declaration:**
  - Single Purpose: Developer code snippet capture and organization.
  - Data Collection: Checked "None" (or strictly User Activity / Code Snippets stored locally; no data sold to third parties; no data used for advertising or credit scoring).

---

## 2. Microsoft Edge Add-ons (Partner Center)

- **Dashboard:** [Microsoft Partner Center](https://partner.microsoft.com/dashboard/microsoftedge)
- **Product ID:** `d6ed537b-0c92-4fec-a913-85e2146b2b0f`
- **Store ID:** `0RDCKDW32D90`
- **Package Upload:** `release/kuracode-edge-0.3.4.zip`
- **Version:** `0.3.4`

### Store Listing Details
- **Description:** Same detailed description as Chrome Web Store above.
- **Release Notes (Notes to Certification):**
  ```text
  KuraCode v0.3.4 is an offline-first code snippet manager built with Manifest V3.
  All assets (fonts, icons, logic) are 100% bundled locally with zero remote script execution.
  This release introduces a unified developer dashboard redesign, dual-host resilient API client, and server-enforced workspace deletion safety.
  No manifest permissions have changed.
  ```

---

## 3. Mozilla Firefox Add-ons (AMO)

- **Dashboard:** [Mozilla Add-ons Developer Hub](https://addons.mozilla.org/developers/)
- **Gecko ID:** `kuracode@sahinur.islam`
- **Package Upload:** `release/kuracode-firefox-0.3.4.zip`
- **Source Code Archive:** `release/kuracode-source-0.3.4.zip`
- **Version:** `0.3.4`

### AMO Reviewer Information & Notes
- **Source Code Submission:**
  - When asked *"Does your add-on require source code submission?"*, select **Yes**.
  - Upload: `release/kuracode-source-0.3.4.zip`
- **Reviewer Build Instructions:**
  ```text
  The source code archive contains SOURCE_BUILD_INSTRUCTIONS.md at root.
  To reproduce and verify the uploaded extension:
  1. Extract kuracode-source-0.3.4.zip into a clean directory
  2. Run `pnpm install --frozen-lockfile` (requires Node v22 and pnpm 12.16.1)
  3. Run `pnpm build:firefox`
  4. The exact output is produced in `packages/extension/.output/firefox-mv3/`
  Zero API keys or environment variables are needed to build or run.
  ```

- **Release Notes (User-Facing):**
  ```text
  Version 0.3.4 features:
  • Major Web App Dashboard Redesign with unified brand emerald palette and responsive layout.
  • Dual-host resilient API client with transparent failover for device sign-in.
  • Server-enforced workspace deletion with permanent Personal Space protection and 14-day Trash recovery.
  • 100% offline-first operation with zero remote scripts and zero permission changes.
  ```

