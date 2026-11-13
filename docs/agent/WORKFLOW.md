# KuraCode Developer & Agent Workflow Specification

This document defines the strict standard operating procedure (SOP) for development, verification, and shipping on the KuraCode project.

---

## 1. Golden Rule of KuraCode Engineering
> **"Never push red. Never commit secrets. Never ship stale artifacts."**  
> Every change must be verified against real gates before pushing. Statuses must reflect honest reality backed by evidence files.

---

## 2. Standard Session Lifecycle

```
[Start of Session]
       │
       ▼
  `pnpm sync` ────────► Pulls latest work, preserves WIP, checks environment
       │
       ▼
 [Coding Phase] ─────► Implement features & write unit/e2e tests
       │
       ▼
 `pnpm verify:fast` ──► Quick sanity check (lint, typecheck, unit, build)
       │
       ▼
  `pnpm ship` ────────► 7-step master gate (clean -> verify -> package -> commit -> push)
       │
       ▼
 [End of Session] ───► Working tree clean, remote updated, state files fresh
```

---

## 3. Daily Command Reference

### Start of Work:
```bash
# Sync local machine with latest remote git changes
pnpm sync
```

### During Development:
```bash
# Run unit & migration tests
pnpm test

# Run typechecks across workspace packages
pnpm typecheck

# Fast pre-push check (lint + types + unit + build + version check in <10s)
pnpm verify:fast

# Full quality gate (includes Playwright E2E and web-ext lint)
pnpm verify
```

### Packaging & Release Simulation:
```bash
# Wipe all build outputs and old release artifacts
pnpm clean

# Generate release packages and SHA256SUMS.txt
pnpm package

# Validate release archive allow-list
pnpm test:release-contents

# Validate single-source version consistency
pnpm test:version-integrity

# Run post-release sandboxed smoke test
pnpm test:smoke-release

# Full dry-run release simulation
pnpm release:dry
```

### Finishing Work / Shipping:
```bash
# Master pipeline command: runs pre-flight, clean, verify, package, commit, push
pnpm ship "feat(module): description of your change"
```

---

## 4. Feature Branch & PR Protocol

When developing larger multi-step features:
1. Create a short-lived branch:
   ```bash
   git checkout -b feat/your-feature-name
   ```
2. Make changes, run `pnpm verify:fast`.
3. Open PR and enable auto-merge:
   ```bash
   bash scripts/create-pr.sh "feat: implement feature XYZ" "Details on changes..."
   ```
4. GitHub Actions CI runs the full gate. Upon passing, the PR is automatically squash-merged into `main`.

---

## 5. Working Across Two Computers (Office PC & Home PC)

When alternating between machines (e.g., Home PC and Office PC), adhere strictly to this protocol:

### Start of Work on Any Machine
```bash
# 1. Fetch remote and sync state
pnpm sync

# 2. Verify environment & dependencies
pnpm doctor

# 3. Check capability status
pnpm setup:status
```

### End of Work on Any Machine
```bash
# Verify, commit, and push so the other machine can cleanly fast-forward
pnpm finish
# or
pnpm ship "feat(scope): completed task description"
```

### Windows 11 Workstation Instructions
On Windows machines, invoke bash-based gates using Git Bash or use the native PowerShell equivalent:
```powershell
# Native PowerShell full verification gate
powershell -ExecutionPolicy Bypass -File scripts/verify.ps1

# Or via Git Bash
& "D:\Git\bin\bash.exe" scripts/verify.sh
```

### Golden Rule of Multi-Machine Collaboration
> **"Never edit the same task on two machines at once."**  
> Always register and claim the target task in the cross-project agent directory (`AGENTS.md` and `projects/kuracode-extension/AGENTS.md`) before beginning work, and release all claims with `pnpm finish` before leaving the workstation.

### Machine Secrets & Untracked Files Checklist
Gitignored files (`.env.local`, API tokens, private keys) **never** travel through git. When switching machines, ensure the local `.env.local` contains:

- [ ] `PUBLIC_SUPABASE_URL` & `PUBLIC_SUPABASE_ANON_KEY` (Supabase project settings)
- [ ] `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` (Upstash console)
- [ ] `ALTCHA_HMAC_KEY` (Generated 64-char hex secret)
- [ ] `PUBLIC_GOOGLE_CLIENT_ID` (Google Cloud Console OAuth 2.0 Client)
- [ ] `PUBLIC_GITHUB_CLIENT_ID` (GitHub OAuth Application)
- [ ] `PUBLIC_MICROSOFT_CLIENT_ID` (Azure Entra ID App registration)
- [ ] `RESEND_API_KEY` (Resend API Keys dashboard)
- [ ] `PUBLIC_SENTRY_DSN` (Sentry project settings)
- [ ] `UPTIMEROBOT_HEARTBEAT_URL` (UptimeRobot monitor configuration)

Run `pnpm setup:status` on each machine to verify which capabilities are active vs falling back to offline local mocks.

---

## 6. Crash Recovery Protocol & Resilience (RECOVER-001)

If a workstation unexpectedly loses power or shuts down mid-task:

### Immediate Recovery Steps
```bash
# 1. Run the automated repository health scanner
pnpm recover

# 2. Check git status and remote divergence
git status
git fetch --all --prune

# 3. Clean and verify the workspace
pnpm clean
pnpm verify
```

### Pre-Shutdown & Autosave Discipline
- Always run `pnpm finish` or `pnpm ship` before logging off.
- For long-running tasks (>15 min), checkpoint local working changes to a temporary branch:
  ```bash
  git branch wip/$(hostname)-$(date +%Y%m%d)
  ```
- **Hardware & OS Recommendations for Developer Stability:**
  - Ensure Ext4 / APFS / NTFS filesystems run with journaled commit timeouts (`commit=60`).
  - Configure uninterruptible power supply (UPS) or laptop battery suspend triggers to avoid sudden power cuts.


