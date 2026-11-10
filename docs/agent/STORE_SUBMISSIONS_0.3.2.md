# Store Submission Guide & Copy-Paste Texts (v0.3.2)

**Product:** KuraCode  
**Version:** 0.3.2  
**Date:** November 2026  
**Artifacts Directory:** `release/`  

---

## 1. Google Chrome Web Store

- **Dashboard:** [Chrome Developer Dashboard](https://chrome.google.com/webstore/devconsole/)
- **Package Upload:** `release/kuracode-chrome-0.3.2.zip`
- **Version:** `0.3.2`

### Store Listing Details
- **Extension Name:** `KuraCode — Snippet Capture & Collaboration`
- **Summary / Single-Purpose Description:**
  ```text
  Capture code from any page in one click, with its context intact — and turn it into shareable team knowledge.
  ```

- **Detailed Description:**
  ```text
  KuraCode is the offline-first snippet capture and developer productivity tool designed to capture clean code without tedious manual copy-pasting.

  Key Features in v0.3.2:
  • Single-Click Snippet Capture: Capture code blocks from Stack Overflow, GitHub, documentation, or any webpage with intact context (source URL, title, language detection, and timestamp).
  • Gutter & Line-Number Cleaning: Automatically strips line numbers and indentation artifacts, keeping your code pristine.
  • RFC 8628 Device Sign-In: Secure, seamless cross-browser sign-in using verified device codes.
  • Workspaces & Collaboration: Organize snippets into workspaces with team role controls (Owner, Admin, Editor, Viewer).
  • Built-in Secret Scanner: Automatically scans and alerts you before storing credentials, API tokens, or private keys.
  • Zero Remote Code & 100% Offline-First: Works completely offline. No tracking pixels, no telemetry, and zero remote scripts.
  ```

- **Release Notes / What's New in v0.3.2:**
  ```text
  Version 0.3.2 includes important security hardening, production dependency updates, and connectivity resilience:
  • Dependency Security: Remediated client sub-dependencies (0 known production vulnerabilities).
  • Authentication Hardening: Enhanced RFC 8628 device authorization with strict CORS scoping and verified connection testing.
  • Database & Tenant Isolation: Verified Row-Level Security across all data collections.
  • Local Snippet Safety: Local library persists reliably across sign-in and sign-out states.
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
- **Package Upload:** `release/kuracode-edge-0.3.2.zip`
- **Version:** `0.3.2`

### Store Listing Details
- **Description:** Same detailed description as Chrome Web Store above.
- **Release Notes (Notes to Certification):**
  ```text
  KuraCode v0.3.2 is an offline-first code snippet manager built with Manifest V3.
  All assets (fonts, icons, logic) are 100% bundled locally with zero remote script execution.
  This release introduces dependency vulnerability fixes, RFC 8628 device flow authorization, and Row-Level Security hardening.
  ```

---

## 3. Mozilla Firefox Add-ons (AMO)

- **Dashboard:** [Mozilla Add-ons Developer Hub](https://addons.mozilla.org/developers/)
- **Gecko ID:** `kuracode@sahinur.islam`
- **Package Upload:** `release/kuracode-firefox-0.3.2.zip`
- **Source Code Archive:** `release/kuracode-source-0.3.2.zip`
- **Version:** `0.3.2`

### AMO Reviewer Information & Notes
- **Source Code Submission:**
  - When asked *"Does your add-on require source code submission?"*, select **Yes**.
  - Upload: `release/kuracode-source-0.3.2.zip`
- **Reviewer Build Instructions:**
  ```text
  The source code archive contains SOURCE_BUILD_INSTRUCTIONS.md at root.
  To reproduce and verify the uploaded extension:
  1. Extract kuracode-source-0.3.2.zip
  2. Run `pnpm install --frozen-lockfile` (requires Node v22 and pnpm 12.16.1)
  3. Run `pnpm build:firefox`
  4. The exact output is produced in `packages/extension/.output/firefox-mv3/`
  Zero API keys or environment variables are needed to build or run.
  ```

- **Release Notes (User-Facing):**
  ```text
  What's new in 0.3.2:
  • Fixed Firefox device authorization connectivity and preflight handling.
  • In-app connection diagnostic tool on options page.
  • Updated dependencies with 0 production vulnerabilities.
  • Strict Row-Level Security tenant isolation.
  • 100% offline-first, zero remote scripts, zero telemetry.
  ```

