# Product Requirements Document: Code Snippet Capture & Collaboration Extension

> **From November 2026, before the first release.** Kept for its reasoning. What the product does today is in [USER_GUIDE.md](USER_GUIDE.md) and [ARCHITECTURE.md](ARCHITECTURE.md).

_Product name: **KuraCode**. Version 0.1, Product definition phase. Audience: engineers, designers, AI agents, and stakeholders. Next step after approval: technical deep dive (architecture, data model, APIs)._

## 0. How to read this document

This PRD is written so a human or an AI agent with zero prior context can fully understand the project. It answers, in order: what the product is, what problem exists, who has it, how we solve it, why we win, what exactly we build, how we measure success, and what could go wrong. Every requirement has an ID (e.g. `CAP-1`) so it can be referenced in tickets, specs, and code. Priorities use **P0** (must ship in MVP), **P1** (needed for collaboration launch), **P2** (later).

## 1. Executive summary

Developers constantly find useful code on the web (Stack Overflow, GitHub, docs, blogs, internal wikis, web IDEs) and constantly lose it. Snippets end up in forgotten tabs, bookmarks, scattered notes, and buried Slack messages, stripped of the context that made them useful: where they came from, why they mattered, what they are for, and whether they are still valid.

**KuraCode is a Chrome extension (plus a web app and later an IDE companion) that lets a developer capture code from any webpage in one action, automatically attaches its context, lets them annotate it, and lets them share it privately with a team or publicly with a community, where others can comment, fork, and improve it.**

It is a **lightweight, in-browser, team-aware snippet memory**: personal first, collaborative by design, with almost zero friction to save and almost zero friction to find again.

## 2. The problem

### 2.1 Core problem statement

> Useful code knowledge is discovered in the browser, but there is no fast, contextual, shareable place to keep it. As a result, individuals lose it and teams re-solve the same problems.

### 2.2 Concrete pain points (the issues we must solve)

| #   | Pain point                                | What happens today                                                                                                            | Consequence                                                      |
| --- | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| P1  | **Saving is high-friction**               | Copy, open a notes app or gist, paste, name it, save. Most people skip it.                                                    | Good snippets are never saved.                                   |
| P2  | **Context is lost**                       | Pasted code has no source URL, author, version, date, or reason it mattered.                                                  | Nobody can judge trust, freshness, or licensing later.           |
| P3  | **Retrieval is poor**                     | Browser bookmarks save pages, not code. Notes apps do not understand code. Search by title only.                              | "I know I saw this once" becomes re-searching the web.           |
| P4  | **Messy capture**                         | Copying from web code blocks brings line numbers, `$` prompts, copy-button text, broken indentation, and highlight artifacts. | Saved code does not run until cleaned by hand.                   |
| P5  | **Sharing is ephemeral**                  | Snippets are pasted into Slack/Teams/DMs and disappear within a day.                                                          | Team knowledge is not durable or discoverable.                   |
| P6  | **No collaboration on a snippet**         | You cannot comment on line 12, suggest an improvement, or fork and adapt a snippet without copy-paste chaos.                  | Knowledge does not compound.                                     |
| P7  | **No trust signals**                      | No way to know if a shared snippet is approved, outdated, insecure, or experimental.                                          | Teams copy bad or stale code.                                    |
| P8  | **Fragmented across tools**               | Snippets live in Gists, Notion, VS Code snippets, bookmarks, Slack, and local files.                                          | No single source of truth.                                       |
| P9  | **Onboarding and teaching are manual**    | Mentors and instructors re-send the same examples and explanations to every new person.                                       | Slow ramp-up, repeated effort.                                   |
| P10 | **Licensing and attribution are ignored** | Code is reused without recording source or license.                                                                           | Legal and ethical risk for teams.                                |
| P11 | **Privacy anxiety**                       | Teams fear pasting proprietary code into third-party tools.                                                                   | Adoption blocked unless visibility is explicit and controllable. |
| P12 | **IDE and browser are disconnected**      | Code in the IDE and code in the browser cannot be saved to the same place.                                                    | Two parallel, inconsistent systems.                              |

### 2.3 Why existing solutions fall short

| Category                 | Examples                                    | Gap                                                                                      |
| ------------------------ | ------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Gist-style hosting       | GitHub Gists                                | Heavy to create from a webpage, no in-page capture, weak organization and team workflow. |
| Local snippet managers   | SnippetsLab, Raycast snippets, IDE snippets | Mostly personal and local, not captured from the web with context, limited team sharing. |
| AI-centric snippet tools | Pieces                                      | Broad, desktop-centric, heavier footprint; collaboration is not the center.              |
| General notes and wikis  | Notion, Confluence, Obsidian                | Not code-aware: weak capture, no language handling, poor snippet-level search.           |
| Chat                     | Slack, Teams, Discord                       | Great for sharing, terrible for keeping.                                                 |

The gap: **no tool combines one-click in-browser capture, automatic context, and lightweight team collaboration around the snippet itself.**

## 3. Vision, goals, and non-goals

### 3.1 Vision

Every piece of useful code a developer sees becomes reusable team knowledge in one click, with its context intact, and gets better each time someone builds on it.

### 3.2 Product goals

1. **Make saving effortless:** capture in under 2 seconds and 1 to 2 actions.
2. **Preserve context automatically:** source, date, language, surrounding heading, license hint.
3. **Make retrieval instant:** find any snippet in under 5 seconds from anywhere in the browser.
4. **Make sharing durable:** shared snippets live in an organized, searchable home, not a chat scroll.
5. **Make knowledge compound:** comment, fork, and improve with history.
6. **Be trustworthy:** clear privacy, permissions, attribution, and snippet status.
7. **Stay lightweight:** small, fast, minimal permissions, no heavy setup.

### 3.3 Non-goals (explicitly out of scope)

- Not a code hosting platform or Git replacement.
- Not a full IDE, code editor, or code execution environment (a read-only highlighted view and light editing only).
- Not a general-purpose notes or wiki tool.
- Not a code review tool for pull requests.
- Not an AI coding assistant (AI is a supporting feature, not the product).
- Not for non-code content in v1 (e.g. screenshots, long articles).

## 4. Target users and personas

### 4.1 Primary segments

| Segment                              | Description                          | Primary need                                   |
| ------------------------------------ | ------------------------------------ | ---------------------------------------------- |
| **Individual developer**             | Works across many sites and projects | Personal searchable library with sources       |
| **Engineering team** (5 to 200)      | Shares patterns, fixes, how-tos      | Shared, trusted, durable snippet library       |
| **Bootcamp / instructor / students** | Teaches and learns with examples     | Curated collections, annotations, Q&A on lines |
| **Developer community**              | Open groups, OSS projects, meetups   | Public collections to browse, fork, extend     |

### 4.2 Personas

**Asha, mid-level developer.** Reads Stack Overflow, docs, and GitHub all day. Wants to save a working regex or config in one click and find it three weeks later without remembering where it came from.

**Marcus, tech lead.** Tired of answering the same question in Slack. Wants an approved set of team patterns (auth middleware, retry logic, logging setup) that new hires can find themselves.

**Priya, bootcamp instructor.** Builds a collection per lesson, adds explanations on specific lines, and lets students comment or ask questions directly on the code.

**Leo, new hire.** Needs to learn "how we do things here." Wants browsable, trusted examples rather than asking people repeatedly.

### 4.3 Jobs to be done

- _When I find useful code, I want to save it instantly with its context, so I never lose it._
- _When I need something I saw before, I want to find it by what it does, so I do not re-search the web._
- _When I know a good solution, I want to share it durably with my team, so it helps everyone and does not vanish._
- _When I use someone's snippet, I want to adapt it and credit them, so knowledge improves over time._
- _When I teach, I want to explain code line by line, so learners understand it without a meeting._

## 5. The solution: how it works

### 5.1 Core loop

**Capture, Annotate, Organize, Share, Build on it.**

1. **Capture:** select code on any page and trigger a hotkey, right-click, or an inline "Save" button that appears on detected code blocks.
2. **Annotate:** a lightweight panel opens with title, notes, tags, and language pre-filled; add line-level comments if wanted.
3. **Organize:** save to a collection or workspace; tags and auto-suggestions keep it tidy.
4. **Share:** choose visibility (private, team, link, public). A shared snippet has a clean web page that works without the extension.
5. **Build on it:** teammates comment, suggest edits, fork, and the history is preserved.

### 5.2 Product surfaces

| Surface                                                                         | Purpose                                                    | Phase                |
| ------------------------------------------------------------------------------- | ---------------------------------------------------------- | -------------------- |
| **Chrome extension** (content script, popup, side panel, context menu, hotkeys) | Capture, quick search, quick save                          | MVP                  |
| **Web app**                                                                     | Library, dashboard, shared snippet viewer, workspace admin | Collaboration launch |
| **Backend and sync**                                                            | Accounts, storage, permissions, search, sharing            | Collaboration launch |
| **VS Code companion extension**                                                 | Save from and insert into the IDE, same backend            | Later                |
| **Integrations** (Slack, GitHub Gist, Notion, others)                           | Meet teams where they work                                 | Later                |

### 5.3 Issue-to-solution map (how each problem is solved)

| Pain point                    | How the product solves it                                                                             | Req IDs                        |
| ----------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------ |
| P1 High-friction saving       | One-click and hotkey capture; inline save button on code blocks; instant save with smart defaults     | CAP-1 to CAP-5                 |
| P2 Lost context               | Auto-capture URL, page title, nearest heading, timestamp, language, selected text surroundings        | CTX-1 to CTX-4                 |
| P3 Poor retrieval             | Full-text search over code, title, notes, tags, and source; filters; omnibox shortcut; side panel     | FIND-1 to FIND-6               |
| P4 Messy capture              | Smart cleaning: strip line numbers, prompts, copy-button text; preserve indentation; raw/clean toggle | CLEAN-1 to CLEAN-5             |
| P5 Ephemeral sharing          | Durable shareable links and workspace libraries; Slack integration posts links to a living snippet    | SHARE-1 to SHARE-5             |
| P6 No snippet collaboration   | Line-level comments, suggestions, fork/remix, version history                                         | COLLAB-1 to COLLAB-6           |
| P7 No trust signals           | Status labels (Draft, Approved, Deprecated), owner, last verified date, freshness warnings            | TRUST-1 to TRUST-4             |
| P8 Fragmentation              | Single library; import from Gists/files; export to Markdown/JSON/Gist; later IDE sync                 | ORG-1 to ORG-4, INT-1 to INT-3 |
| P9 Manual onboarding/teaching | Curated collections, ordered "learning paths," annotations, student comments                          | EDU-1 to EDU-4                 |
| P10 Licensing/attribution     | Stored source link, detected license hint, attribution block on share/export, warnings                | LIC-1 to LIC-4                 |
| P11 Privacy anxiety           | Local-first by default, explicit visibility, roles, audit log, secret scanning, org controls          | PRIV-1 to PRIV-6               |
| P12 IDE/browser split         | Same account and library via VS Code companion; interim paste-to-save                                 | IDE-1 to IDE-3                 |

## 6. Unique selling proposition (USP)

### 6.1 Positioning statement

> For developers and teams who find useful code across the web, **KuraCode** is the lightweight browser-native snippet memory that captures code with its context in one click and turns it into shared, trusted team knowledge. Unlike Gists, notes apps, or heavy desktop snippet managers, it combines **zero-friction capture, automatic provenance, and snippet-level collaboration**.

### 6.2 Differentiators

1. **Browser-native capture at the point of discovery.** The save action lives where the code is found.
2. **Context by default.** Every snippet remembers where it came from, when, and under which heading, without the user typing anything.
3. **Clean code, not messy copy.** Smart extraction removes line numbers, prompts, and artifacts.
4. **Collaboration at snippet level.** Line comments, suggestions, forks, and history on the unit developers actually share.
5. **Trust layer.** Approved, deprecated, and verified states plus freshness signals, so teams know what to copy and what to avoid.
6. **Attribution and license awareness.** Reduces legal risk, which most tools ignore.
7. **Local-first and privacy-clear.** Works offline and solo without an account; sharing is always an explicit choice.
8. **Lightweight.** Fast to install, minimal permissions, no heavy desktop app.

### 6.3 What we deliberately do not compete on

Storage itself, code hosting, or AI generation. Our moat is **capture quality, context, and team workflow**.

## 7. Functional requirements

### 7.1 Capture (CAP)

| ID    | Requirement                                                                                       | Priority |
| ----- | ------------------------------------------------------------------------------------------------- | -------- |
| CAP-1 | Save selected text via keyboard shortcut (configurable)                                           | P0       |
| CAP-2 | Save selected text via right-click context menu                                                   | P0       |
| CAP-3 | Detect code blocks (`pre`, `code`, known site patterns) and show an inline "Save" button on hover | P0       |
| CAP-4 | Save from the clipboard via popup (bridge for IDE and desktop apps)                               | P0       |
| CAP-5 | Quick-save mode (one action, auto-filled) and detailed mode (annotation panel opens)              | P0       |
| CAP-6 | Capture an entire code block with one click, not only selections                                  | P1       |
| CAP-7 | Capture multiple blocks into one snippet or collection (e.g. multi-file examples)                 | P2       |

### 7.2 Context (CTX)

| ID    | Requirement                                                                                                       | Priority |
| ----- | ----------------------------------------------------------------------------------------------------------------- | -------- |
| CTX-1 | Auto-store source URL, page title, domain, and timestamp                                                          | P0       |
| CTX-2 | Auto-store nearest preceding heading and surrounding text excerpt                                                 | P1       |
| CTX-3 | Detect source type (Stack Overflow, GitHub, docs, blog, web IDE) and record author or answer link where available | P1       |
| CTX-4 | Store original raw text alongside cleaned text                                                                    | P0       |

### 7.3 Cleaning and language (CLEAN)

| ID      | Requirement                                                                            | Priority |
| ------- | -------------------------------------------------------------------------------------- | -------- |
| CLEAN-1 | Strip line numbers and gutter text                                                     | P0       |
| CLEAN-2 | Remove terminal prompts (`$`, `>`, `PS C:\>`) with toggle to keep                      | P0       |
| CLEAN-3 | Preserve indentation and tabs/spaces faithfully                                        | P0       |
| CLEAN-4 | Auto-detect language; user can override; detection uses page hints (class names) first | P0       |
| CLEAN-5 | Syntax highlighting in all views                                                       | P0       |

### 7.4 Annotation and organization (ORG)

| ID    | Requirement                                                             | Priority |
| ----- | ----------------------------------------------------------------------- | -------- |
| ORG-1 | Title, description (Markdown), and tags                                 | P0       |
| ORG-2 | Collections/folders and favorites                                       | P0       |
| ORG-3 | Auto-suggested title and tags (rule-based first, AI later)              | P1       |
| ORG-4 | Import (Gists, JSON, Markdown, files) and export (JSON, Markdown, Gist) | P1       |
| ORG-5 | Line-range notes inside a snippet                                       | P1       |

### 7.5 Search and retrieval (FIND)

| ID     | Requirement                                                                     | Priority |
| ------ | ------------------------------------------------------------------------------- | -------- |
| FIND-1 | Full-text search across code, title, notes, tags, and source                    | P0       |
| FIND-2 | Filters: language, tag, collection, source domain, date, status                 | P0       |
| FIND-3 | Search from the popup, side panel, and a browser omnibox keyword                | P0       |
| FIND-4 | One-click copy and one-click "insert" into the focused field on supported pages | P1       |
| FIND-5 | Recently used and most used lists                                               | P1       |
| FIND-6 | Semantic search ("debounce function in TypeScript")                             | P2       |

### 7.6 Sharing (SHARE)

| ID      | Requirement                                                     | Priority |
| ------- | --------------------------------------------------------------- | -------- |
| SHARE-1 | Visibility levels: Private, Workspace, Anyone with link, Public | P1       |
| SHARE-2 | Shareable link opens a clean web viewer; no extension required  | P1       |
| SHARE-3 | Embeddable snippet view for docs and blogs                      | P2       |
| SHARE-4 | Slack/Teams unfurl and "post to channel"                        | P2       |
| SHARE-5 | Link expiry and revoke                                          | P1       |

### 7.7 Collaboration (COLLAB)

| ID       | Requirement                                 | Priority |
| -------- | ------------------------------------------- | -------- |
| COLLAB-1 | Comments on a snippet and on specific lines | P1       |
| COLLAB-2 | Suggest an edit; owner can accept or reject | P1       |
| COLLAB-3 | Fork/remix with link back to the original   | P1       |
| COLLAB-4 | Version history with diffs and restore      | P1       |
| COLLAB-5 | Mentions and notifications (in-app, email)  | P2       |
| COLLAB-6 | Reactions and "this worked for me" signals  | P2       |

### 7.8 Workspaces, roles, and trust (TRUST)

| ID      | Requirement                                                        | Priority |
| ------- | ------------------------------------------------------------------ | -------- |
| TRUST-1 | Workspaces with roles: Owner, Admin, Editor, Commenter, Viewer     | P1       |
| TRUST-2 | Snippet status: Draft, Approved, Deprecated                        | P1       |
| TRUST-3 | "Last verified" date and owner with stale-snippet reminders        | P2       |
| TRUST-4 | Warning banner when a snippet's source is old or marked deprecated | P2       |

### 7.9 Licensing (LIC)

| ID    | Requirement                                                                                            | Priority |
| ----- | ------------------------------------------------------------------------------------------------------ | -------- |
| LIC-1 | Always store source URL and attribution text                                                           | P0       |
| LIC-2 | Detect common license hints (e.g. CC BY-SA on Stack Overflow, repo license on GitHub) and display them | P1       |
| LIC-3 | Include attribution block on export and share                                                          | P1       |
| LIC-4 | Warn before making a third-party snippet public if license is unknown or restrictive                   | P1       |

### 7.10 Education (EDU)

| ID    | Requirement                                                             | Priority |
| ----- | ----------------------------------------------------------------------- | -------- |
| EDU-1 | Ordered collections usable as lessons or learning paths                 | P2       |
| EDU-2 | Instructor annotations on lines, student questions as threaded comments | P2       |
| EDU-3 | Cohort/class workspaces with read-only or comment-only roles            | P2       |
| EDU-4 | Public community collections with fork counts                           | P2       |

### 7.11 IDE and integrations (IDE, INT)

| ID    | Requirement                                                                           | Priority |
| ----- | ------------------------------------------------------------------------------------- | -------- |
| IDE-1 | Interim bridge: paste or clipboard capture in the extension                           | P0       |
| IDE-2 | VS Code companion: save selection, search, insert snippet, same account               | P2       |
| IDE-3 | Web IDE support (Codespaces, StackBlitz, CodeSandbox, vscode.dev) via content scripts | P1       |
| INT-1 | GitHub Gist import/export                                                             | P2       |
| INT-2 | Slack integration                                                                     | P2       |
| INT-3 | Notion/Obsidian export                                                                | P2       |

### 7.12 Privacy and security (PRIV)

| ID     | Requirement                                                                 | Priority |
| ------ | --------------------------------------------------------------------------- | -------- |
| PRIV-1 | Local-first: works fully offline and without an account for personal use    | P0       |
| PRIV-2 | Nothing leaves the device until the user explicitly syncs or shares         | P0       |
| PRIV-3 | Secret scanner warns on API keys, tokens, and credentials before save/share | P1       |
| PRIV-4 | Minimal browser permissions with a clear explanation of each                | P0       |
| PRIV-5 | Audit log, SSO, and admin controls for organizations                        | P2       |
| PRIV-6 | Data export and account deletion                                            | P1       |

### 7.13 Authentication & Accounts (AUTH)

| ID     | Requirement                                                                                          | Priority |
| ------ | ---------------------------------------------------------------------------------------------------- | -------- |
| AUTH-1 | One-click OAuth 2.0 / OIDC sign-in (Google, GitHub) with PKCE and state/nonce; no implicit flow       | P0       |
| AUTH-2 | Microsoft and GitLab OAuth providers with exact redirect URI matching                                | P1       |
| AUTH-3 | Passwordless email magic link and WebAuthn passkeys as no-third-party fallback                       | P1       |
| AUTH-4 | Account model supporting multiple linked identities per user; link only on verified email            | P1       |
| AUTH-5 | Rotating refresh tokens with reuse detection; background storage only; secure session revocation     | P0       |
| AUTH-6 | Account management UI: profile, linked identities, data export, account deletion                     | P1       |
| AUTH-7 | Local-only use without an account remains 100% functional (PRIV-1 maintained)                        | P0       |

### 7.14 Device Management & Cross-Platform (DEV)

| ID    | Requirement                                                                                          | Priority |
| ----- | ---------------------------------------------------------------------------------------------------- | -------- |
| DEV-1 | Device registry: unique installation ID, platform, browser, human name, and last active timestamp    | P0       |
| DEV-2 | Multi-device management: view active sessions, revoke individual devices or all other devices        | P1       |
| DEV-3 | Cross-platform extension support: Chrome, Edge, Brave, and Firefox (desktop + Android Firefox)       | P0       |
| DEV-4 | Responsive PWA for iOS/Android/Desktop with Web Share Target and touch-friendly interface            | P1       |

### 7.15 Real-time Sync & Conflict Resolution (SYNC)

| ID     | Requirement                                                                                          | Priority |
| ------ | ---------------------------------------------------------------------------------------------------- | -------- |
| SYNC-1 | Offline-first architecture: local DB is primary source of truth; durable outbox queue                | P0       |
| SYNC-2 | Real-time transport via WebSocket with SSE/polling fallback; reconnection cursor delta sync          | P0       |
| SYNC-3 | Hybrid Logical Clocks (HLC) and field-level merge for conflict resolution without silent data loss   | P0       |
| SYNC-4 | Snippet code edits record immutable version history; deletes propagate as tombstones                | P0       |
| SYNC-5 | Performance budget: propagation < 2s at p95 online; 10k items initial sync < 30s                    | P0       |
| SYNC-6 | Selective sync controls: toggles for snippets and settings; pause sync per device                    | P1       |
| SYNC-7 | Multi-tab leader election to prevent duplicate connections and redundant pushes                      | P1       |

### 7.16 Unified Snippet Model & Explicit Save Architecture (SNIP, DUP, UNS, MIG, PLAN, TRASH)
*(Replaces former Clipboard Hub `CLIP-1..CLIP-7` per architectural decision MODEL-001: KuraCode has ONE content type: Snippets, saved on purpose and kept until the user deletes them. Zero automatic clipboard history anywhere.)*

| ID      | Requirement                                                                                                                                           | Priority | Status   |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | -------- |
| CLIP-1  | Clipboard Hub manual "Send to my devices" — MERGED into SNIP-1 ('+ Save clipboard' explicit action).                                                 | P0       | MERGED   |
| CLIP-2  | Explicit opt-in consent flow — REMOVED (model decision: no background capture exists; reading requires explicit user gesture).                         | P0       | REMOVED  |
| CLIP-3  | Page copy capture (opt-in) — REMOVED (model decision: no automatic page copy capture or background clipboard listeners).                              | P1       | REMOVED  |
| CLIP-4  | Pre-upload secret scanner — MERGED into SNIP-2 (scans snippets on save; flagged secrets flagged with local-only badge).                              | P0       | MERGED   |
| CLIP-5  | Configurable retention — REMOVED (model decision: snippets kept until deleted; replaced by TRASH-1 for deleted items only).                          | P1       | REMOVED  |
| CLIP-6  | One-click copy, convert-to-snippet — MERGED into SNIP-1 (single unified snippet concept; no conversion necessary).                                   | P0       | MERGED   |
| CLIP-7  | End-to-end encryption (E2EE) mode — REMOVED (clipboard hub deprecated; snippets secured by TLS 1.3 and Postgres RLS).                                | P1       | REMOVED  |
| SNIP-1  | Single core content type: Snippets saved on purpose and kept until deleted; zero background clipboard recording.                                      | P0       | ACTIVE   |
| SNIP-2  | Metadata tracking: exact origin (`selection`, `code_block`, `paste`, `import`, `desktop_hotkey`, `shared_import`), byte-exact provenance & context.    | P0       | ACTIVE   |
| DUP-1   | Duplicate detection: normalize line endings and surrounding whitespace for comparison; compute deterministic hash; check within active workspace.   | P0       | ACTIVE   |
| DUP-2   | Duplicate resolution dialog: "Already saved" with Open, Save anyway, and Cancel options; user preference setting (Ask, Always allow, Skip).           | P0       | ACTIVE   |
| UNS-1   | Computed Unsorted smart view: dynamic filter for snippets with no group/category; quick saves land here in active workspace with undo toast.           | P0       | ACTIVE   |
| MIG-1   | Idempotent legacy clipboard migration: converts non-expired clipboard items to snippets (`origin: paste`); secret-flagged items become local-only.    | P0       | ACTIVE   |
| PLAN-1  | Config-driven plans: Free (500 synced snippets, 2 devices), Pro (50,000 synced snippets, 4 devices); over-limit items stay local-only without locks. | P0       | ACTIVE   |
| TRASH-1 | Soft-delete Trash: items moved to Trash with instant 8s undo; configurable purge (7, 30 default, 90 days); restore or permanent delete options.       | P0       | ACTIVE   |

### 7.17 Persistent Storage, Local Memory & Backups (STORE)

| ID      | Requirement                                                                                          | Priority |
| ------- | ---------------------------------------------------------------------------------------------------- | -------- |
| STORE-1 | Persistent local storage in IndexedDB requesting navigator.storage.persist and unlimitedStorage      | P0       |
| STORE-2 | Cloud store with append-only change log, soft deletes (Trash with 30-day restore), version history   | P0       |
| STORE-3 | Quota transparency: generous cloud limits, no artificial local cap, clear quota warnings             | P1       |
| STORE-4 | Rolling automatic local backup snapshots with preview, integrity check, and one-click restore        | P1       |
| STORE-5 | One-click full export (JSON + Markdown with complete metadata) and corruption repair routine         | P0       |

### 7.18 Enriched Snippet Metadata & Provenance (META)

| ID     | Requirement                                                                                          | Priority |
| ------ | ---------------------------------------------------------------------------------------------------- | -------- |
| META-1 | Enriched capture metadata: UTC timestamp, timezone offset, capturing device name, favicon, domain    | P0       |
| META-2 | Text-fragment locator generation for direct navigation back to exact snippet context on source page  | P0       |
| META-3 | Locale-aware date/time formatting with Intl.DateTimeFormat, relative hints, and grouped timeline     | P0       |
| META-4 | URL privacy controls: opt-out of URL sync; auto-strip internal/localhost IPs and query auth tokens   | P0       |
| META-5 | Snippet edit audit trail: author, device, and timestamp of every modification                        | P1       |

### 7.19 Groups, Categories & Smart Collections (GRP)

| ID    | Requirement                                                                                          | Priority |
| ----- | ---------------------------------------------------------------------------------------------------- | -------- |
| GRP-1 | Hierarchical groups (folders) with nesting, custom brand colors, and icons                           | P0       |
| GRP-2 | Categories (tags with color chips), multi-tagging, and multi-group assignment                        | P0       |
| GRP-3 | Drag-and-drop organization, bulk actions (tag, move, delete, export)                                 | P1       |
| GRP-4 | Smart groups: dynamic saved searches by language, tag, source domain, or date range                  | P1       |
| GRP-5 | Group sync and conflict resolution converging across all user devices                                | P0       |

### 7.20 Quick-Share Codes (CODE)

| ID     | Requirement                                                                                          | Priority |
| ------ | ---------------------------------------------------------------------------------------------------- | -------- |
| CODE-1 | 4-digit quick-share codes: cryptographically random, non-sequential, unique among active codes       | P0       |
| CODE-2 | Short-lived TTL (default 15 minutes, configurable up to 24h) and claim limits (single-claim default)  | P0       |
| CODE-3 | Security safeguards: IP & account rate limiting, exponential backoff, constant-time compare          | P0       |
| CODE-4 | Automatic pool widening to 6 digits when active codes exceed 5,000 to prevent collisions             | P1       |
| CODE-5 | Pre-share privacy & secret scan, license check, option to strip source URLs and private notes        | P0       |
| CODE-6 | Quick-code receiver UI in extension, web app, and PWA with preview before import                     | P0       |

### 7.21 Workspaces & Organizations (WS)

| ID   | Requirement                                                                                          | Priority |
| ---- | ---------------------------------------------------------------------------------------------------- | -------- |
| WS-1 | Workspaces: create, rename, delete (with safety export), switch seamlessly between personal and team | P1       |
| WS-2 | Strict server-enforced role-based access control (Owner, Admin, Editor, Commenter, Viewer)           | P1       |
| WS-3 | Cross-workspace isolation: absolute data separation; zero data leakage across workspace boundaries   | P0       |
| WS-4 | Workspace-specific collections, groups, categories, and audit logging                                | P1       |

### 7.22 Workspace Invitations & Member Management (INV)

| ID    | Requirement                                                                                          | Priority |
| ----- | ---------------------------------------------------------------------------------------------------- | -------- |
| INV-1 | Workspace invitations by email, username, or time-limited shareable invite link/code                 | P1       |
| INV-2 | Clear invitation acceptance screen showing inviter identity, workspace name, and permissions         | P1       |
| INV-3 | Admin management: resend, revoke, role update, domain auto-join policies, anti-abuse rate limits      | P1       |

### 7.23 Real-time Collaboration & Presence (RT)

| ID   | Requirement                                                                                          | Priority |
| ---- | ---------------------------------------------------------------------------------------------------- | -------- |
| RT-1 | Real-time collaboration: changes propagate to all online workspace members in < 2s at p95            | P1       |
| RT-2 | Live presence indicators (who is viewing/editing) with user toggle to disable presence               | P1       |
| RT-3 | Non-intrusive live change toasts and one-click copy/paste of workspace snippets                      | P1       |
| RT-4 | Workspace discussions, line-level notes, suggestion diffs, and approval workflows                    | P1       |

### 7.24 Senior-Engineer UI/UX & Developer Standard (UX)

| ID    | Requirement                                                                                          | Priority |
| ----- | ---------------------------------------------------------------------------------------------------- | -------- |
| UX-1  | Compact developer-tool popup redesign: at least 4 collapsed cards visible at default height (<=130px)| P0       |
| UX-2  | Clear snippet card hierarchy: readable title (no raw code), language pill, favicon/domain, time, copy| P0       |
| UX-3  | Three-dot secondary menu: Edit, Add to Group, Share, Open Source, Copy attribution, Trash with undo  | P0       |
| UX-4  | Header: KuraCode logo mark + name, sync status indicator, profile/avatar, settings, workspace switcher| P0       |
| UX-5  | Compact fixed toolbar: All snippets count, searchable language filter, sort dropdown, +Save clipboard| P0       |
| UX-6  | Design tokens derived from brand SVG: Inter / JetBrains Mono, 4/8px spacing, <= 2 border levels, AA  | P0       |
| UX-7  | Reusable component system in packages/ui shared across popup, side panel, options, web app, and PWA  | P0       |
| UX-8  | Designed states: empty, skeleton loading, search with match highlights, no results, copy toast, error| P0       |
| UX-9  | Full keyboard navigation (arrows, Enter, C to copy, E to edit, Delete to trash, / search, Esc clear) | P0       |
| UX-10 | Performance budgets: popup paint < 150ms, search < 100ms at 10k, virtualized 60fps at 50k, save < 300ms| P0       |

## 8. Key user flows

**Flow A: Quick save (solo).** User selects code, presses the hotkey, a toast confirms "Saved to Inbox." Title, language, and source are auto-filled. Total time under 2 seconds. Later the user opens the side panel, finds it, adds tags.

**Flow B: Detailed save.** User clicks the inline Save button on a code block, the annotation panel opens with cleaned code, auto-detected language, and suggested title; they add a note and tags, pick a collection, and press Enter to save.

**Flow C: Find and reuse.** User opens the popup or types the omnibox keyword, searches "retry axios," sees highlighted results with source and tags, and copies with one click.

**Flow D: Share with the team.** User picks "Share to Workspace" on a snippet; the secret scanner and license check run; the snippet appears in the team library with a link that unfurls in Slack.

**Flow E: Collaborate.** A teammate opens the link, comments on line 14, suggests a change; the owner accepts it; version 2 is recorded with a diff.

**Flow F: Teach.** An instructor creates a collection, annotates lines with explanations, shares with the class; students comment with questions on specific lines.

**Flow G: Fork.** A community member forks a public snippet, adapts it, and publishes it with attribution back to the original.

## 9. Principles and UX guidelines

1. **Speed over completeness:** saving must never require typing; all metadata is optional.
2. **Never block the page:** UI is unobtrusive, injected safely (shadow DOM), and does not break host sites.
3. **Context is automatic:** ask the user for nothing the machine can infer.
4. **Explicit sharing:** nothing becomes visible to others without a deliberate action.
5. **Works without an account:** sign-up is only required when the user wants sync or sharing.
6. **Keyboard-first:** every key action has a shortcut; accessible by default.
7. **Progressive depth:** simple for solo users, powerful for teams, without cluttering the basics.

## 10. Non-functional requirements

| Area            | Requirement                                                                                                         |
| --------------- | ------------------------------------------------------------------------------------------------------------------- |
| Performance     | Quick save under 300 ms perceived; search results under 100 ms for 10k local snippets; negligible page-load impact  |
| Reliability     | No data loss on crash or offline; sync is conflict-safe; saves queue when offline                                   |
| Compatibility   | Latest Chrome and Chromium browsers (Edge, Brave) via Manifest V3; Firefox considered later                         |
| Security        | Encryption in transit and at rest; strict permission model; XSS-safe rendering of captured code; dependency hygiene |
| Privacy         | Compliant with GDPR-style data rights; no tracking of captured code content; telemetry is minimal and opt-out       |
| Accessibility   | Keyboard navigation, screen-reader labels, sufficient contrast (WCAG 2.1 AA target)                                 |
| Scalability     | Supports individuals with 50k snippets and workspaces with thousands of members                                     |
| Maintainability | Site-specific capture rules are modular and updatable without a full release where store policy allows              |

## 11. Phasing and roadmap

| Phase       | Theme             | Scope                                                                                                                  | Exit criteria                                          |
| ----------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| **0**       | Foundations       | Architecture, design system, capture prototype on top 10 code sites                                                    | Clean capture works on target sites                    |
| **1 (MVP)** | Solo, local-first | All P0: capture, cleaning, language detection, context, tags, collections, local search, copy/export, clipboard bridge | Daily active solo users, strong save-to-retrieve ratio |
| **2**       | Accounts and sync | Auth, cloud sync, backup, web library                                                                                  | Multi-device use with zero data loss                   |
| **3**       | Sharing           | Visibility levels, links, web viewer, secret and license checks                                                        | Meaningful share-link open rate                        |
| **4**       | Collaboration     | Workspaces, roles, comments, suggestions, forks, history, trust statuses                                               | Teams with multiple active contributors                |
| **5**       | Ecosystem         | VS Code companion, Slack, Gist, public communities, education tools, AI helpers                                        | Retention and expansion within orgs                    |

## 12. Success metrics

**North star:** Number of snippets **reused** (copied, inserted, or forked) per active user per week. Saving alone is vanity; reuse proves value.

| Category         | Metric                                                        | Early target (guide) |
| ---------------- | ------------------------------------------------------------- | -------------------- |
| Activation       | % of new users who save 3+ snippets in first week             | 50%+                 |
| Capture quality  | % of saves with correct language and clean code without edits | 85%+                 |
| Speed            | Median time from selection to saved                           | under 2 s            |
| Retrieval        | % of searches that end in a copy/insert                       | 60%+                 |
| Retention        | Week-4 retention of active savers                             | 35%+                 |
| Collaboration    | Snippets with 1+ comment or fork by someone else              | 20% of shared        |
| Team adoption    | Workspaces with 3+ active members after 30 days               | 40% of created       |
| Trust and safety | Secret-scanner true positives caught before share             | tracked, trending up |

These targets are starting hypotheses to be refined after the first user tests.

## 13. Risks and mitigations

| Risk                                                     | Impact                       | Mitigation                                                                                               |
| -------------------------------------------------------- | ---------------------------- | -------------------------------------------------------------------------------------------------------- |
| Capture breaks on diverse, changing sites                | Core value degraded          | Generic heuristics plus modular per-site adapters; automated tests on saved page fixtures; fast patching |
| Language detection errors on short snippets              | Bad highlighting, bad search | Page-hint priority, confidence score, easy override, learn from corrections                              |
| Chrome MV3 limitations and store review                  | Delays, rejected updates     | Minimal permissions, clear justification, follow policy from day one                                     |
| Proprietary code leaking                                 | Trust collapse               | Local-first default, secret scanner, explicit visibility, org controls                                   |
| Licensing misuse                                         | Legal exposure               | Store provenance always, show license hints, warn before public share, do not claim legal advice         |
| Low collaboration adoption (people save but never share) | Product stays a solo tool    | Make sharing a one-click default for team workspaces; Slack integration; curated starter libraries       |
| Crowded market and feature creep                         | Unfocused product            | Hold the USP: capture plus context plus collaboration; reject non-goals                                  |
| Cold start for empty team libraries                      | Low perceived value          | Import from Gists/files; starter templates; seed collections for bootcamps                               |
| Sync conflicts and data loss                             | Severe trust damage          | Versioned records, conflict-safe design, backups, export always available                                |

## 14. Assumptions and open questions

**Assumptions**

- Developers will adopt an extension if capture takes one action and saves visible time.
- Teams will pay for workspace, trust, and admin features once individuals love the free tier.

**Open questions (to decide before or during the technical deep dive)**

1. Business model: free personal tier with paid team/education plans? Public community free?
2. Account model: email, GitHub/Google sign-in, or both? SSO timing?
3. Hosting and data residency requirements for enterprise customers?
4. Do we support Firefox/Safari at launch or after Chrome stabilizes?
5. How much AI do we include early (tag suggestions, explanation), and is it cloud or on-device?
6. What is the final product name and brand?
7. Public community: moderation approach and abuse handling?

## 15. Glossary

| Term               | Meaning                                                            |
| ------------------ | ------------------------------------------------------------------ |
| **Snippet**        | A saved piece of code plus its metadata, annotations, and history  |
| **Collection**     | A named group of snippets (like a folder or lesson)                |
| **Workspace**      | A shared space for a team or class with roles and a common library |
| **Provenance**     | Where a snippet came from: URL, author, date, license              |
| **Fork**           | A copy of a snippet that links back to its original                |
| **Local-first**    | Data lives and works on the device first; the cloud is optional    |
| **Content script** | Extension code injected into webpages to detect and capture code   |
| **Secret scanner** | Check for credentials or tokens in code before save/share          |

## 16. Next step

Once this PRD is agreed, the **technical deep dive** covers, in order:

1. System architecture (extension, backend, web app, sync)
2. Data model and local storage design
3. Capture engine: code block detection, cleaning, language detection
4. Extension structure under Manifest V3 (permissions, messaging, UI injection)
5. Backend API, auth, permissions, and sharing model
6. Search design (local and server)
7. Security, privacy, and licensing implementation
8. Testing strategy, CI/CD, and release plan
9. Detailed MVP task breakdown and milestones
