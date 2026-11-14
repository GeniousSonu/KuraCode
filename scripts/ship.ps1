# scripts/ship.ps1
# The single master pipeline command executed on Windows after every task.
# Workflow: Pre-flight secret scan -> Clean -> Install -> Full Gate -> Package -> Verify Archive -> State sync -> Commit -> Push
param(
  [Parameter(ValueFromRemainingArguments=$true)]
  [string[]]$CommitMsgArgs
)

$CommitMsg = if ($CommitMsgArgs -and $CommitMsgArgs.Count -gt 0) {
  $CommitMsgArgs -join " "
} else {
  "chore: automated pipeline verification and state sync"
}

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $RepoRoot

Write-Host "`n============================================================" -ForegroundColor Magenta
Write-Host "       KURACODE MASTER SHIP PIPELINE (CHANGE -> SHIP)       " -ForegroundColor Magenta
Write-Host "============================================================`n" -ForegroundColor Magenta

# --- STEP 1: PRE-FLIGHT CHECK ---
Write-Host "==> Step 1: Pre-Flight Safety & Secret Check" -ForegroundColor Cyan
$suspicious = git status --porcelain | Select-String '\.(env|key|pem|pfx|pkcs12|secret)$'
if ($suspicious) {
  Write-Host "✗ [ERROR] Uncommitted secret files detected in working tree:`n$suspicious" -ForegroundColor Red
  exit 1
}
$diffSecrets = git diff HEAD | Select-String '(AKIA[0-9A-Z]{16}|ghp_[0-9a-zA-Z]{36}|BEGIN (RSA|EC|PRIVATE) KEY)'
if ($diffSecrets) {
  Write-Host "✗ [ERROR] Private credentials or tokens detected in git diff!" -ForegroundColor Red
  exit 1
}
Write-Host "✔ Working tree is clean of sensitive tokens and keys." -ForegroundColor Green

# --- STEP 2: HYGIENE CLEAN ---
Write-Host "`n==> Step 2: Clean Stale Build & Release Artifacts" -ForegroundColor Cyan
pnpm clean

# --- STEP 3: SUPPLY CHAIN & BRAND REGENERATION ---
Write-Host "`n==> Step 3: Frozen Install & Brand Regeneration" -ForegroundColor Cyan
pnpm install --frozen-lockfile
pnpm brand:build

# --- STEP 4: FULL QUALITY GATES ---
Write-Host "`n==> Step 4: Full Verification Gates (Lint, Types, Unit, Build, E2E, AMO)" -ForegroundColor Cyan
powershell -ExecutionPolicy Bypass -File scripts/verify.ps1

# --- STEP 5: PACKAGING & RELEASE INTEGRITY AUDIT ---
Write-Host "`n==> Step 5: Packaging & Release Contents Allow-List Audit" -ForegroundColor Cyan
pnpm package
node --experimental-strip-types scripts/verify-release-contents.ts
node --experimental-strip-types scripts/version-integrity.ts
node --experimental-strip-types scripts/scan-content-truth.ts

# --- STEP 6: FEATURE REGISTRY & METRICS REPORT ---
Write-Host "`n==> Step 6: Feature Health & State Report" -ForegroundColor Cyan
pnpm features:report

# --- STEP 7: COMMIT & PUSH ---
Write-Host "`n==> Step 7: Commit & Push to Remote" -ForegroundColor Cyan
$currentBranch = (git rev-parse --abbrev-ref HEAD).Trim()

$prevEAP = $ErrorActionPreference
$ErrorActionPreference = "Continue"

$status = git status --porcelain
if ($status) {
  Write-Host "Staging all validated code, tests, docs, and state changes..."
  git add docs packages scripts package.json tsconfig.json pnpm-lock.yaml CHANGELOG.md .github .husky store README.md supabase .env.example shared SECURITY.md SUPPORT.md .vercelignore eslint.config.mjs 2>$null
  git add -u
  git commit -m "$CommitMsg"
  Write-Host "✔ Changes committed with Conventional Commit: '$CommitMsg'" -ForegroundColor Green
} else {
  Write-Host "Working directory already clean (no unstaged changes to commit)."
}

Write-Host "Pushing branch '$currentBranch' to origin..."
git push origin "$currentBranch"
$ErrorActionPreference = $prevEAP

Write-Host "`n============================================================" -ForegroundColor Green
Write-Host "    ✔ KURACODE SHIP PIPELINE COMPLETED SUCCESSFULLY!        " -ForegroundColor Green
Write-Host "============================================================`n" -ForegroundColor Green
