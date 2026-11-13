# KuraCode State (updated: 2026-11-14T00:10:00Z — SYNC-WIN-001)

## Snapshot
- Product: **KuraCode** (version **v0.3.4**) | Fully synchronized Windows 11 + Ubuntu Office PC.
- Active Machine: Windows 11 PC (`nightshift`). Clean tree, up to date with `origin/main`.
- Working Tree Status: Synchronized & verified. Pushed to remote. Branch: `main`.
- Verified Artifacts (v0.3.4):
  - `release/kuracode-chrome-0.3.4.zip` (SHA verified)
  - `release/kuracode-edge-0.3.4.zip` (SHA verified)
  - `release/kuracode-firefox-0.3.4.zip` (SHA verified)
  - `release/kuracode-source-0.3.4.zip` (AMO source bundle verified)
  - `release/SHA256SUMS.txt` (5 items)
- Last Green Gate: Full verification gate PASSED (199 unit tests across 5 packages, 34/34 Playwright e2e, web-ext lint, client secret scans clean, target-correct manifests, zero fake health).
- Node: **v24.14.1** | pnpm: **12.16.1** | Git Bash & PowerShell verification ready.

## Tasks Synchronized in SYNC-WIN-001
1. **Machine Synchronization & History Integration**:
   - Rebased 17 office Ubuntu commits (`03e4482`..`d83dbe7` covering v0.3.1 through v0.3.4) cleanly onto local main.
   - Preserved Windows desktop companion work (`packages/desktop/`, benchmark, sync conformance fixtures) on `wip/win-20261113-2341` and cherry-picked cleanly onto `main`.
   - Reconciled `.private` cross-project hub with `Portfolio/.private` and re-executed bootstrap (`bootstrap.ps1` -Project kuracode-extension).
2. **Hygiene & OS Parity Fixes**:
   - Fixed Windows missing executable bits (`100755`) on `scripts/doctor.sh`, `scripts/resume.sh`, `scripts/verify.sh`, and `bootstrap.sh`.
   - Updated `.gitattributes` with explicit text/eol rules (CRLF for `.ps1`/`.bat`, LF for source/scripts/JSON/SQL/Markdown).
   - Replaced fragile shell python invocation in `scripts/verify.sh` with universal `node` assertion.
   - Created native Windows `scripts/verify.ps1` fallback.
3. **Safety Backups Outside Repositories**:
   - Complete backups in `G:\backups\sync-win-001-20261113\`: verified git bundles (`KuraCode.bundle`, `Portfolio.bundle`, `KuraCode-private.bundle`), copies of all `.git` dirs, and tar.gz worktrees.
4. **Desktop Native Core (DESKTOP-EXEC-001)**:
   - Native companion (`packages/desktop`) with SQLite 3.51 FTS5, HLC sync client, single-instance lock, safeStorage tokens, and tray app passing all 20 desktop unit tests.

## Next Steps
- Implement Desktop Packaging (M7: NSIS installer, AppImage, .deb, .rpm) and distribution manifests on `updates.genioussonu.me`.
- Await owner Cloudflare CNAME record for `api` -> `cname.vercel-dns.com`.
