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

Write-Host ""
Write-Host "============================================================" -ForegroundColor Magenta
Write-Host "       KURACODE MASTER SHIP PIPELINE (CHANGE -> SHIP)       " -ForegroundColor Magenta
Write-Host "============================================================" -ForegroundColor Magenta
Write-Host ""

# --- STEP 1: PRE-FLIGHT CHECK ---
Write-Host "==> Step 1: Pre-Flight Safety and Secret Check" -ForegroundColor Cyan
$suspicious = git status --porcelain | Select-String '\.(env|key|pem|pfx|pkcs12|secret)$'
if ($suspicious) {
  Write-Host "[ERROR] Uncommitted secret files detected in working tree:`n$suspicious" -ForegroundColor Red
  exit 1
}
$diffSecrets = git diff HEAD | Select-String '(AKIA[0-9A-Z]{16}|ghp_[0-9a-zA-Z]{36}|BEGIN (RSA|EC|PRIVATE) KEY)'
if ($diffSecrets) {
  Write-Host "[ERROR] Private credentials or tokens detected in git diff!" -ForegroundColor Red
  exit 1
}
Write-Host "[OK] Working tree is clean of sensitive tokens and keys." -ForegroundColor Green

function Invoke-Checked([string]$Label, [scriptblock]$Cmd) {
  & $Cmd
  if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERROR] $Label failed with exit code $LASTEXITCODE" -ForegroundColor Red
    exit $LASTEXITCODE
  }
}

# --- STEP 2: HYGIENE CLEAN ---
Write-Host ""
Write-Host "==> Step 2: Clean Stale Build and Release Artifacts" -ForegroundColor Cyan
Invoke-Checked "pnpm clean" { pnpm clean }

# --- STEP 3: SUPPLY CHAIN AND BRAND REGENERATION ---
Write-Host ""
Write-Host "==> Step 3: Frozen Install and Brand Regeneration" -ForegroundColor Cyan
Invoke-Checked "pnpm install --frozen-lockfile" { pnpm install --frozen-lockfile }
Invoke-Checked "pnpm brand:build" { pnpm brand:build }

# --- STEP 4: FULL QUALITY GATES ---
Write-Host ""
Write-Host "==> Step 4: Full Verification Gates (Lint, Types, Unit, Build, E2E, AMO)" -ForegroundColor Cyan
Invoke-Checked "verify.ps1" { powershell -ExecutionPolicy Bypass -File scripts/verify.ps1 }

# --- STEP 5: PACKAGING AND RELEASE INTEGRITY AUDIT ---
Write-Host ""
Write-Host "==> Step 5: Packaging and Release Contents Allow-List Audit" -ForegroundColor Cyan
Invoke-Checked "pnpm package" { pnpm package }
Invoke-Checked "verify-release-contents" { node --experimental-strip-types scripts/verify-release-contents.ts }
Invoke-Checked "version-integrity" { node --experimental-strip-types scripts/version-integrity.ts }
Invoke-Checked "scan-content-truth" { node --experimental-strip-types scripts/scan-content-truth.ts }

# --- STEP 6: FEATURE REGISTRY AND METRICS REPORT ---
Write-Host ""
Write-Host "==> Step 6: Feature Health and State Report" -ForegroundColor Cyan
Invoke-Checked "pnpm features:report" { pnpm features:report }

# --- STEP 7: COMMIT AND PUSH ---
Write-Host ""
Write-Host "==> Step 7: Commit and Push to Remote" -ForegroundColor Cyan
$currentBranch = (git rev-parse --abbrev-ref HEAD).Trim()

$prevEAP = $ErrorActionPreference
$ErrorActionPreference = "Continue"

$status = git status --porcelain
if ($status) {
  Write-Host "Staging all validated code, tests, docs, and state changes..."
  git add docs packages scripts package.json tsconfig.json pnpm-lock.yaml CHANGELOG.md .github .husky store README.md supabase .env.example shared SECURITY.md SUPPORT.md .vercelignore eslint.config.mjs 2>$null
  git add -u
  git commit -m "$CommitMsg"
  Write-Host "[OK] Changes committed with Conventional Commit: '$CommitMsg'" -ForegroundColor Green
} else {
  Write-Host "Working directory already clean (no unstaged changes to commit)."
}

Write-Host "Pushing branch '$currentBranch' to origin..."
git push origin "$currentBranch"
$ErrorActionPreference = $prevEAP

Write-Host ""
Write-Host "============================================================" -ForegroundColor Green
Write-Host "    [OK] KURACODE SHIP PIPELINE COMPLETED SUCCESSFULLY!     " -ForegroundColor Green
Write-Host "============================================================" -ForegroundColor Green
Write-Host ""
