# Root Cause Analysis: Workspace Isolation & Automatic Bidirectional Sync (FIX-WORKSPACE-SYNC-001)

**Date:** 2026-11-14 / 2026-11-15  
**Product:** KuraCode  
**Severity:** Critical (P0)  
**Scope:** Browser Extension (Firefox, Chrome, Edge), Web App (`packages/web`), API Server (`packages/api`), Database Schema & RLS  

---

## 1. Executive Summary

A comprehensive architectural and runtime audit of the KuraCode web application, browser extension, API server, and production Supabase database revealed five fundamental defects that caused workspace isolation failures and prevented bidirectional synchronization between surfaces.

1. **Disconnected Workspace Collections:** Neither the web app nor the extension pushed or pulled workspaces. The web app saved workspaces in `localStorage('kuracode_workspaces')`, while the extension saved workspaces in `chrome.storage.local('kuracode.workspaces.v1')`. The server's `SyncManager` did not accept or store workspace mutations.
2. **Web App Workspace Leakage:** `packages/web/src/App.tsx` did NOT filter snippets by workspace in `activeSnippets` (`snippets.filter((s) => !s.deletedAt)`). All snippets across all workspaces were displayed in whichever workspace was currently selected.
3. **Hardcoded Destination Workspace on Web:** When creating a snippet in the web app, `handleCreateSnippet` hardcoded `workspaceId: personalWsId`, completely ignoring the user's active workspace selection.
4. **Selective Update Drop in Web Sync Pull:** In `App.tsx`, `syncPull` only updated snippets if `r.title !== existing.title || r.code !== existing.code`. Updates to tags, pin status, or workspace moves (`workspaceId`) were ignored.
5. **Extension Background Sync Suspension & Incomplete Triggers:** The extension background service worker relied on `setInterval(..., 60000)` (which ceases execution when MV3 service workers are suspended) and only listened for `kuracode.snippets.v1` changes (never `kuracode.workspaces.v1`).

---

## 2. Explicit Confirmation / Rule-Out of Hypotheses (a through k)

| Hypothesis | Status | Evidence & Root Cause |
| :--- | :--- | :--- |
| **(a) Separate Personal/default workspace IDs** | **CONFIRMED** | Web initialized with `name: 'Personal Space'` and `id: 'ws_personal'`, extension with `name: 'Personal Workspace'` and `id: 'ws-personal'`. While deterministic personal ID (`ws_personal_${hash(userId)}`) was introduced in v0.6.1 for snippets, the workspace objects themselves were never reconciled. |
| **(b) Workspace lists are not synced** | **CONFIRMED** | `POST /api/sync/push` only accepted `snippets`. `GET /api/sync/pull` returned an empty list of custom workspaces. Web and extension never transmitted created or edited workspaces to the cloud. |
| **(c) Snippets written with null/default/stale workspace_id** | **CONFIRMED** | `packages/web/src/App.tsx` line 536 hardcoded `workspaceId: personalWsId` in `handleCreateSnippet`, ignoring `activeWorkspace`. |
| **(d) Local DB/queries not scoped by workspace_id** | **CONFIRMED** | `packages/web/src/App.tsx` line 585 defined `activeSnippets = useMemo(() => snippets.filter(s => !s.deletedAt), [snippets]);` with zero workspace filtering. |
| **(e) Per-workspace cursors missing** | **CONFIRMED** | Sync protocol only accepted a global `_cursor = 0`. No per-workspace sequence numbers or cursors existed in the API or clients. |
| **(f) Sync only runs manually / background unscheduled** | **CONFIRMED** | The extension service worker used `setInterval(..., 60000)` which suspends in MV3 without `chrome.alarms`. Changes to `kuracode.workspaces.v1` did not notify the background sync engine. |
| **(g) Edits/tags/pins not propagated** | **CONFIRMED** | Web `syncPull` only compared `title` and `code`. Changes to `pinned`, `tags`, or `workspaceId` (moves) were silently discarded on remote pull. |
| **(h) Quota or local-only fallback** | **RULED OUT** | The issue occurs with 5 snippets, well below the 100-snippet plan limit and 50k local storage limit. (However, explicit quota handling for workspaces is now hardened). |
| **(i) Server RLS / API filtering by user only** | **CONFIRMED** | `SyncManager.push` and `pull` filtered by `userId` but did not validate that the user is a member of the requested `workspaceId`. Production DB lacked `is_personal` and personal workspace constraints. |
| **(j) Workspace switch races** | **CONFIRMED** | Web app lacked abort controllers or request tokens during asynchronous `syncPull` and workspace switching, risking stale overwrites. |
| **(k) Leftover data from earlier naming bugs** | **CONFIRMED** | Inconsistent names ("Personal Space" vs "Personal Workspace") and IDs (`ws_personal`, `ws-personal`) caused misattribution between client stores. |

---

## 3. Production Database Audit (Read-Only)

Executed via direct query against the production Supabase PostgreSQL instance:
- **Timestamp:** `2026-11-14T19:55:33.529Z`
- **Total Snippets in DB:** `0`
- **Total Workspaces in DB:** `2` (both named "Personal Space", one for each of the 2 existing user accounts)
- **Snippets with NULL workspace ID:** `0`
- **Snippets with orphaned workspace ID:** `0`
- **Duplicate Personal workspaces per user:** `0`
- **Snippets in non-member workspaces:** `0`
- **Cross-workspace duplicate content hashes:** `0`
- **Orphaned snippet groups:** `0`
- **Missing Columns in `public.workspaces`:** `is_personal`, `deleted_at`

Evidence saved to: `docs/agent/evidence/workspacesync/production_data_audit.json`.

---

## 4. Architectural Resolution Plan

1. **Unified Schema & Migration (`docs/setup/supabase-migration-WORKSPACESYNC-001.sql`):**
   - Add `is_personal BOOLEAN NOT NULL DEFAULT FALSE` and `deleted_at TIMESTAMPTZ NULL` to `public.workspaces`.
   - Add unique partial index `idx_unique_personal_workspace_per_user` on `workspaces(owner_id) WHERE is_personal = TRUE`.
   - Prevent deletion or soft deletion of personal workspaces via trigger `prevent_personal_workspace_deletion`.
   - Require `workspace_id NOT NULL` with foreign key cascade on `snippets`.
   - RLS policies ensuring members can only view/mutate snippets within workspaces they belong to.

2. **Sync Feed v2 in API Server (`packages/api/src/sync.ts`):**
   - Support bidirectional syncing of BOTH workspaces (`create`, `rename`, `delete`) and snippets.
   - Maintain account-level workspace feed and per-workspace snippet feed.
   - Idempotent mutations with client change IDs and tombstones.
   - Validate workspace membership before accepting snippet writes.

3. **Web Application Engine (`packages/web/src/App.tsx`):**
   - Track `activeWorkspaceId` (string ID, defaulting to `personalWsId`).
   - Sync workspaces via `syncPull` and `syncPush`.
   - Strictly filter `activeSnippets` by `s.workspaceId === activeWorkspaceId`.
   - Save new snippets to `activeWorkspaceId` with explicit workspace attribution.
   - Propagate all field updates (tags, pins, workspace moves, deletions) during sync.

4. **Extension Sync & Background Lifecycle (`packages/extension`):**
   - Push and pull workspaces alongside snippets in `sync-client.ts`.
   - Trigger sync on both `kuracode.snippets.v1` and `kuracode.workspaces.v1` storage changes.
   - Replace worker `setInterval` with `chrome.alarms` (1-minute battery-friendly background interval).
   - Trigger immediate background sync on popup open before/while rendering.
