# Privacy Policy for KuraCode

**Last Updated:** November 9, 2026  
**Effective Date:** November 5, 2026

KuraCode is committed to protecting your privacy. This privacy policy applies to the KuraCode browser extension (Chrome Web Store, Firefox Add-ons, Microsoft Edge Add-ons) and associated web dashboard.

---

## 1. Core Privacy Principle: Local-First & Explicit Actions Only

KuraCode is designed as a **local-first, privacy-by-default** tool:
- All code snippets, notes, tags, titles, and capture metadata are stored inside your browser's local sandbox storage (`chrome.storage.local`) and synced to your private workspace when connected.
- **Zero Automatic Clipboard Recording:** KuraCode does not monitor, listen to, or record your system clipboard in the background. Nothing is recorded unless you explicitly choose to save it (via shortcut, context menu, inline button, '+ Save clipboard' gesture, or paste-to-save).
- **No Third-Party Tracking:** There are no third-party tracking scripts, advertising pixels, or invasive telemetry.

---

## 2. Information We Handle

### A. Data Stored Locally and Synced
When you explicitly choose to save a snippet, KuraCode saves:
- Cleaned code content and raw selected text
- Page title and domain URL of the source page (for citation and provenance)
- Nearest heading context (to organize snippet origin)
- Timestamps, user-defined tags, collections, and workspace associations

### B. Data We Do NOT Collect
- We do **not** collect passwords, biometric data, or payment information.
- We do **not** listen to background clipboard events.
- We do **not** transmit browsing history or unrequested telemetry to any external server.
- We do **not** sell, rent, monetize, or trade user data under any circumstances.

---

## 3. Browser Permissions and Justifications

KuraCode requests only the minimal permissions required for functionality:

| Permission | Purpose / Justification |
| :--- | :--- |
| `activeTab` | Read code blocks and selection on the currently active tab only when you interact (click button, hotkey, or context menu). |
| `alarms` | Wake the background worker once a minute to sync your library while you are signed in. It does nothing when you are signed out. |
| `contextMenus` | Provide a "Save selection to KuraCode" entry in the browser's right-click context menu. |
| `clipboardWrite` | Allow you to copy cleaned snippets back to your system clipboard from the extension UI. |
| `storage` & `unlimitedStorage` | Store your snippets and tags locally without arbitrary browser quota limits. |
| `sidePanel` (Chrome and Edge) | Show your KuraCode library in the browser's side panel when you choose to open it there. It reads nothing from the pages you visit. |
| `host_permissions: ["<all_urls>"]` | Allow the content script to display the optional inline "Save" button on code blocks across developer documentation sites and technical web pages. |

---

## 4. Third-Party Services & Remote Code
- **No Remote Code:** KuraCode does not load remote scripts, CDNs, or dynamic code (`eval`). All logic is bundled locally in the extension package in compliance with Chrome Web Store, Mozilla AMO, and Microsoft Edge Add-on developer policies.

---

## 5. Security, Secret Protection & Duplicate Detection
KuraCode includes local heuristics to prevent capturing accidental credentials. We advise users never to store API keys, private passwords, or confidential credentials. Identical snippets within the same workspace are detected via deterministic local content hashing to prevent duplicate accumulation.

---

## 6. User Rights, Trash & Data Retention
Because your data is under your control:
- **Soft Deletion & Trash:** Deleted snippets are moved to Trash and permanently purged after 30 days by default (configurable in Settings to 7, 30, or 90 days). You can restore snippets from Trash or delete them permanently at any time.
- **Immediate Permanent Deletion:** You can empty Trash or permanently delete any item with one click.
- **Account & Data Export:** You can export all your snippets in standard JSON or markdown format at any time.
- **Complete Removal:** Uninstalling the browser extension immediately removes all locally cached snippet data from your browser profile.

---

## 7. Contact & Inquiries
For questions regarding this privacy policy or KuraCode practices:
- **Product Hub & Web App:** [https://app.genioussonu.me](https://app.genioussonu.me)
- **Support & Security:** `info@wefik.in`
- **Maintainer:** SK SAHINUR ISLAM
