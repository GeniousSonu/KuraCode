# KuraCode State (updated: 2026-11-21T17:55:00Z — RELEASE v0.8.0)

## Snapshot
- Product: **KuraCode** (version **v0.8.0**) | Persistent Cloud Database Sync & Stateless Device Sessions (`TASK FIX-SYNC-ROOT-001`).
- Active Machine: Windows 11 PC. Clean tree, verified backup bundle `G:\Code-Works\kuracode-backup-20261121.bundle`.
- Branch: `main` | Zero secrets, zero placeholders, honest production state.
- Gates: Typecheck green, ESLint 0 errors, 234 unit tests passing 100%, 45 Playwright E2E tests green.
- Node: **v22.14.0** | pnpm: **12.16.1** | Cross-platform build passing.

## Milestones Completed in v0.8.0 (TASK FIX-SYNC-ROOT-001)
1. **Durable Cloud Database Persistence:**
   - Rewrote `SyncManager` to persist and query real data directly in Supabase PostgreSQL (`public.workspaces`, `public.snippets`, `public.sync_change_log`).
   - Fixed foreign key constraints and origin check constraints (`snippets_origin_check`).
2. **Stateless JWT Device Authentication:**
   - Replaced ephemeral in-memory device auth tokens with HMAC-SHA256 signed stateless JWTs (`kura_at_...`).
   - Instant stateless verification across all Vercel serverless containers; eliminates "Not connected (Local-only)" drop.
3. **Database RLS Recursion & Sequence Fix:**
   - Applied migration fixing `workspace_members` recursive RLS policies with `SECURITY DEFINER` functions.
   - Assigned auto-incrementing monotonic sequence `sync_change_log_seq` to `sync_change_log.seq`.
4. **Monotonic Checkpoint Tracking (C1..C12):**
   - Implemented client-side checkpoints: C1 (store), C2 (session), C3 (reachability), C4 (push), C10 (pull), C11 (merge), C12 (commit).
5. **Sync Health & Diagnostics:**
   - Added diagnostics UI to Extension Options and Web App Profile menu with "Copy Sync Diagnostics" (0 code telemetry).

## Milestones Completed in Earlier Versions
- **v0.7.0 (FIX-WORKSPACE-SYNC-001):** Strict workspace isolation, synchronized workspace collections, and 1-minute `chrome.alarms` periodic sync.
- **v0.6.2:** Contextual workspace iconography (`WorkspaceIcon`) and streamlined profile menu hierarchy.
- **v0.6.1 (FIX-SESSION-SYNC-001):** Background device auth polling in service worker and deterministic Personal Workspace ID.
- **v0.6.0 (RELEASE-MODERN-001):** Platform modernization in tiers, web standards alignment, and dependency updates.
