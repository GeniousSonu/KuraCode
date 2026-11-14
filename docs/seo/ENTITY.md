# Canonical Entity Record: KuraCode (docs/seo/ENTITY.md)

*Verified Date: November 2026*  
*Product Identity: KuraCode (Single word, capital "K" and capital "C")*

---

## 1. Core Entity Definition

**KuraCode** is an offline-first code snippet manager and browser workspace for developers that captures code from any webpage with source URL, title, and heading context intact.

### Short Definition (Store / Search Snippet - Max 132 chars)
> Capture code from any webpage in one click with its context intact. Clean, organized, searchable snippet memory for developers.

### Long Definition (Directory / About Page - Max 300 chars)
> KuraCode is a local-first snippet manager and browser extension. It detects code on documentation and technical forums, strips distracting line numbers and terminal prompts, preserves syntax indentation, and remembers exactly where each solution originated.

---

## 2. Entity Attributes & Specifications

| Attribute | Canonical Value |
| :--- | :--- |
| **Legal/Product Name** | KuraCode |
| **Category** | Developer Tools, Browser Extensions, Productivity Software |
| **Platform / Runtime** | Modern Web Browsers (Chromium 114+, Firefox 115+), Progressive Web App |
| **License** | MIT License |
| **Data Architecture** | Local-First Sandbox (IndexedDB/WebStorage); optional cloud sync via PostgreSQL/Supabase with Row-Level Security |
| **Privacy Guarantee** | Zero background clipboard snooping. Zero telemetry, ad trackers, or third-party tracking cookies. |
| **Pricing Model** | Core local capture and organization is free and unmetered; optional cloud tier enforces transparent quota limits. |
| **Support Contact** | `talk2sahinur@gmail.com` |
| **Publisher** | KuraCode Engineering |
| **Current Canonical Version** | `v0.4.0` |

---

## 3. Canonical URLs & Endpoints

| Resource | Canonical URL |
| :--- | :--- |
| **Application & Dashboard** | `https://app.genioussonu.me` |
| **Extension Downloads** | `https://app.genioussonu.me/download` |
| **Documentation** | `https://app.genioussonu.me/docs` |
| **Release Changelog** | `https://app.genioussonu.me/changelog` |
| **Privacy Policy** | `https://app.genioussonu.me/privacy` |
| **Terms of Service** | `https://app.genioussonu.me/terms` |
| **Support Center** | `https://app.genioussonu.me/support` |
| **Permissions Audit** | `https://app.genioussonu.me/permissions` |
| **Security Disclosures** | `https://app.genioussonu.me/security` |
| **Data Rights & Portability** | `https://app.genioussonu.me/data` |
| **System Status** | `https://status.genioussonu.me` |
| **Public Release Feed** | `https://app.genioussonu.me/release.json` |
| **Security Contact TXT** | `https://app.genioussonu.me/.well-known/security.txt` |

---

## 4. Distinctive Technical Capabilities

1. **Inline Code Block Capture**: Injects a non-intrusive "Save" button into code blocks that automatically repositions to avoid overlapping native copy buttons on Claude, ChatGPT, GitHub, and documentation sites.
2. **Global Keyboard Capture**: Highlight any code snippet and press `Ctrl+Shift+S` (or `Cmd+Shift+S` on macOS) to save directly without switching tabs.
3. **Smart Syntax & Prompt Cleaner**: Strips gutter numbers (`1, 2, 3...`) and terminal prompts (`$`, `>`, `PS>`), ensuring code is immediately runnable upon copying.
4. **Context & Provenance Tracking**: Automatically saves source URL, page title, domain, and closest heading tag alongside every snippet.
5. **Fast Offline Search**: Search entire library by keyword, programming language, tag, or domain in under 5 milliseconds.
6. **Workspace Isolation**: Supports multiple independent workspaces with safe soft-delete retention and un-deletable Personal Space.
