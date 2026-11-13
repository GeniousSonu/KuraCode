# KuraCode Multi-Machine Sync & Comprehensive Audit Report (`SYNC-WIN-001`)

- **Execution Date**: 2026-11-14T00:10:00+05:30
- **Host Machine**: Windows 11 Pro x64 (Home Workstation)
- **Partner Machine**: Ubuntu 24.04 LTS (Office PC)
- **Product**: **KuraCode** (Canonical version: `v0.3.4`)
- **Status**: **100% SYNCHRONIZED, VERIFIED, & PUSHED TO ORIGIN**

---

## 1. Safety Backup Register (Safety Rule 1)

All backups were created **outside** all project repositories on partition `G:\backups\sync-win-001-20261113\` prior to any mutating or integration operations.

| Backup Item | Type / Path | Size | Verification Gate |
| :--- | :--- | :--- | :--- |
| **KuraCode.bundle** | Git bundle (`--all`) | 17.88 MB | `git bundle verify` **OK** (records full history) |
| **KuraCode-private.bundle** | Git bundle (`--all`) | 320.17 MB | `git bundle verify` **OK** (records full history) |
| **Portfolio.bundle** | Git bundle (`--all`) | 20.26 MB | `git bundle verify` **OK** (records full history) |
| **Portfolio-private.bundle** | Git bundle (`--all`) | 320.15 MB | `git bundle verify` **OK** (records full history) |
| **KuraCode .git Copy** | Raw `.git` clone via Robocopy | 305.52 MB | 456 files copied, 0 mismatched, 0 failed |
| **KuraCode Worktree** | Tarball (`--exclude=node_modules,.git,dist`) | 680.04 MB | `tar -tzf` **OK** (verified archive catalog) |
| **Portfolio Worktree** | Tarball (`--exclude=node_modules,.git,dist`) | 678.18 MB | `tar -tzf` **OK** (verified archive catalog) |

---

## 2. Filesystem & OS Environment Audit (Step 1)

| Check Item | Target Repositories | Audit Finding | Status / Remediation |
| :--- | :--- | :--- | :--- |
| **Cloud Sync Risks** | `G:\Code-Works\*` | Local NVMe partition `G:\`; zero OneDrive/Dropbox/iCloud interception | **SAFE** |
| **Path Lengths & Spaces** | All repos | Longest path: 39 chars; zero spaces across all paths | **SAFE** |
| **Git Longpaths** | All repos | Enabled `core.longpaths = true` across all local configs | **APPLIED** |
| **Line Endings (.gitattributes)** | `KuraCode` | Added explicit CRLF for `.bat/.ps1` and LF for source/SQL/JSON/MD | **NORMALIZED** (`2661f42`) |
| **Shell Executable Bits** | `KuraCode`, `.private` | `doctor.sh`, `resume.sh`, `verify.sh`, `bootstrap.sh` had mode `100644` | **FIXED** (`100755` via chmod) |
| **Case-Collision Audit** | Tracked files | 0 lowercase duplicate collisions detected | **CLEAN** |
| **Symlinks** | Tracked files | 0 broken or flattened symlinks | **CLEAN** |
| **Crash Leftovers & Locks** | `.git/*.lock`, `rebase-*` | 0 lock files found; zero interrupted cherry-pick/rebase/merge state | **CLEAN** |
| **Dangling Commits** | `git fsck --lost-found` | 57 dangling auto-stash commits anchored on `recover/20261113-dangling` | **RECOVERED** |

---

## 3. Remote Synchronization & History Integration (Step 2 & 3)

The Ubuntu Office PC pushed 17 commits up to release `v0.3.4`. Concurrently, this Windows PC implemented the native desktop companion core (`TASK DESKTOP-EXEC-001 / M0`).

### 3.1 Commits Integrated from Ubuntu Office PC
1. `03e4482`: chore(sync): reconcile office pc state, sync docs, and verify zero-border styling
2. `cddf891`: fix(auth): fail-closed auth, remove mock identity, add RFC 8628 device flow (v0.3.1)
3. `48f9f4e`: fix(recover): crash recovery verification, fail-closed auth, and clean release v0.3.1
4. `c69bd35`: fix(auth): resolve network error on sign-in, add preflight checks, and fix CORS (FIX-NETFAIL-001)
5. `b76646b`: fix(auth): resolve Firefox device-code error and scope CORS (FIX-DEVICECODE-001)
6. `308b7e3`: fix(types): resolve problems tab diagnostics across e2e and workspace
7. `2dd2d93`: chore(config): include root tsconfig for IDE language server support
8. `2fbfc89`: chore(release): bump version to v0.3.2 and add security audit
9. `bfef733`: docs(release): record v0.3.2 in release ledger and sync web downloads
10. `7cb3c58`: docs(release): update checksums for v0.3.2 release packages
11. `80bf2e6`: test(e2e): dynamic version assertion in login-and-download spec
12. `745230d`: chore(release): v0.3.2 security audit, sign-in hardening, and release packages
13. `8353d37`: feat: dual-host resilient API client and server-enforced workspace deletion (v0.3.3)
14. `f5accf0`: feat(release): v0.3.4 web app visual redesign, design system unification, and store release packages
15. `e441773`: docs: clean trailing newline in STORE_SUBMISSIONS_0.3.4.md
16. `b4bb4d4`: feat(api): standalone vercel deployment & pre-bundled serverless handlers
17. `d83dbe7`: feat: eradicate static fake health, dynamic health guards & pre-render site pages

### 3.2 Conflict Resolution Ledger (Both Intents Preserved)
| Conflicted File | Ubuntu Office PC Version | Windows 11 PC Version | Resolution & Justification |
| :--- | :--- | :--- | :--- |
| `packages/config/src/index.ts` | Added `export * from "./cors.ts"` | Added `export * from "./hash.ts"` & `./hlc.ts` | **Kept both exports**: all modules required. |
| `docs/DECISIONS.md` | Added Decisions D-017 through D-020 | Added Desktop M0 framework decision | **Kept both in chronological sequence**. |
| `docs/agent/DECISIONS.md` | Added Decisions #19 through #22 | Added Decision #19 (Desktop M0) | **Renumbered Desktop to #23**; all retained. |
| `pnpm-lock.yaml` | Lockfile for v0.3.4 dependencies | Lockfile with electron & test packages | **Checked out HEAD lockfile and regenerated with `pnpm install`**. |
| `cross-project AGENTS.md` | Session `MERGE-RECONCILE-001` marked DONE | Session `KURACODE-HOST-SPLIT-001` active | **Marked both sessions DONE**; claims cleared. |

---

## 4. Missing, Unused, and Drifted Items (Step 4)

### 4.1 Missing Items Audit
| Category | Item Name | Context / Location | Action / Status |
| :--- | :--- | :--- | :--- |
| **Env Vars** | `PUBLIC_API_URL` | Used in client config loader | Added to local template; defaults to `http://localhost:3000` |
| **Env Vars** | `CHROME_CLIENT_ID`, `CHROME_REFRESH_TOKEN` | Chrome Web Store automated publish | Missing in `.env.local` (Degraded store capability; manual upload active) |
| **Env Vars** | `FIREFOX_API_KEY`, `FIREFOX_API_SECRET` | Mozilla AMO automated sign/publish | Missing in `.env.local` (Degraded store capability; manual upload active) |
| **Env Vars** | `RESEND_API_KEY` | Transactional email & magic links | Missing in `.env.local` (Degraded; local mail catcher in development) |
| **DNS Record** | `api.genioussonu.me` | API backend subdomain | **NXDOMAIN**: Owner checklist item to add Cloudflare CNAME to `cname.vercel-dns.com` |

### 4.2 Unused & Legacy Items
| Asset / Code Path | Nature | Policy |
| :--- | :--- | :--- |
| `Clipboard Hub` legacy models | Retained in `packages/adapters` and tests | **KEEP**: Backward-compatibility and sync migration for v0.1/v0.2 legacy clients. |
| `scripts/step2-inventory.mjs` | Temporary audit script | **SAFE-NOW**: Deleted after inventory completed. |
| `sqlite-shim.cjs` | CommonJS shim for `node:sqlite` in Vitest | **KEEP**: Allows seamless testing of native SQLite in Vite SSR test runner. |
| `packages/desktop` | New native companion code | **KEEP**: Target of DESKTOP-EXEC-001. |

### 4.3 Drift Audit
| Check | Documented Specification | Code / Environment State | Drift Status |
| :--- | :--- | :--- | :--- |
| **Version Alignment** | All components at canonical version | Root, extension, manifests, web, api, config, adapters = `0.3.4` | **0 DRIFT (PERFECT)** |
| **Manifest Permissions** | `activeTab`, `contextMenus`, `clipboardWrite`, `storage`, `unlimitedStorage` | Exact match in Chrome, Edge, and Firefox manifests | **0 DRIFT (PERFECT)** |
| **API Host Routing** | Dual-host fallback (`api.genioussonu.me` -> `app.genioussonu.me`) | Centralized in `@kuracode/config/urls` and `auth.ts` | **0 DRIFT (PERFECT)** |

---

## 5. Verification Gates & Execution Status (Step 5)

All gates executed cleanly via `scripts/verify.sh` (under Git Bash) and `scripts/verify.ps1`:

| Gate | Scope | Status | Notes |
| :--- | :--- | :--- | :--- |
| **Lint** | Root, all 8 workspace packages | **PASS** | 0 ESLint errors |
| **Typecheck** | `@kuracode/{config,adapters,api,extension,web,desktop}` | **PASS** | `tsc --noEmit` 0 errors |
| **Unit & Integration** | 5 test suites | **PASS** | **199 tests passed** across all packages |
| **Desktop Tests** | `@kuracode/desktop` (FTS5, Sync, Tokens, IPC) | **PASS** | **20 tests passed** |
| **Playwright E2E** | Chrome Extension & Web pages | **PASS** | **34/34 tests passed** (1.4m execution) |
| **Secret Leaks** | Built `.output/` and `packages/web/dist/` | **PASS** | 0 server secrets or planted keys detected |
| **Shipped Cleanliness** | Shipped bundles & release archives | **PASS** | 0 mock identities (`dev@kuracode.app`) or repo URLs |
| **Manifest Targets** | Firefox (scripts+gecko) vs Chrome (service_worker) | **PASS** | Target-correct manifest verification |
| **Brand Assets** | SVG & PNG dimensions (16, 32, 48, 96, 128, etc.) | **PASS** | All icons verified against manifest links |

---

## 6. Paths for Manual Local Testing

To load and inspect the unpacked extension builds locally on Windows 11:

- **Google Chrome** (`chrome://extensions` -> *Load unpacked*):
  `G:\Code-Works\KuraCode\packages\extension\.output\chrome-mv3`
- **Microsoft Edge** (`edge://extensions` -> *Load unpacked*):
  `G:\Code-Works\KuraCode\packages\extension\.output\edge-mv3`
- **Mozilla Firefox** (`about:debugging#/runtime/this-firefox` -> *Load Temporary Add-on*):
  `G:\Code-Works\KuraCode\packages\extension\.output\firefox-mv3\manifest.json`
- **Web App Production Build**:
  `G:\Code-Works\KuraCode\packages\web\dist`
