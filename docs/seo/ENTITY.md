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
| **Support Contact** | `info@wefik.in` |
| **Publisher** | KuraCode Engineering |
| **Current Canonical Version** | `v0.10.0` |

---

## 3. Canonical URLs & Endpoints

| Resource | Canonical URL |
| :--- | :--- |
| **Site & Home** | `https://kuracode.wefik.world` |
| **Web Application** | `https://kuracode.wefik.world/app` |
| **Extension Downloads** | `https://kuracode.wefik.world/download` |
| **Documentation** | `https://kuracode.wefik.world/docs` |
| **Release Changelog** | `https://kuracode.wefik.world/changelog` |
| **Privacy Policy** | `https://kuracode.wefik.world/privacy` |
| **Terms of Service** | `https://kuracode.wefik.world/terms` |
| **Support Center** | `https://kuracode.wefik.world/support` |
| **Permissions Audit** | `https://kuracode.wefik.world/permissions` |
| **Security Disclosures** | `https://kuracode.wefik.world/security` |
| **Security Contact TXT** | `https://kuracode.wefik.world/.well-known/security.txt` |

---

## 4. Distinctive Technical Capabilities

1. **Inline Code Block Capture**: Injects a non-intrusive "Save" button into code blocks that automatically repositions to avoid overlapping native copy buttons on Claude, ChatGPT, GitHub, and documentation sites.
2. **Global Keyboard Capture**: Highlight any code snippet and press `Ctrl+Shift+S` (or `Cmd+Shift+S` on macOS) to save directly without switching tabs.
3. **Smart Syntax & Prompt Cleaner**: Strips gutter numbers (`1, 2, 3...`) and terminal prompts (`$`, `>`, `PS>`), ensuring code is immediately runnable upon copying.
4. **Context & Provenance Tracking**: Automatically saves source URL, page title, domain, and closest heading tag alongside every snippet.
5. **Fast Offline Search**: Search entire library by keyword, programming language, tag, or domain in under 5 milliseconds.
6. **Workspace Isolation**: Supports multiple independent workspaces with safe soft-delete retention and un-deletable Personal Space.
