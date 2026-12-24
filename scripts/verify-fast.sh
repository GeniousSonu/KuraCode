#!/usr/bin/env bash
# scripts/verify-fast.sh
# Fast pre-push quality gate — runs independent checks in parallel.
# Phase 1 (parallel): lint, typecheck, unit tests
# Phase 2 (parallel): build:chrome, build:firefox
# Phase 3 (sequential): version-integrity, verify-shipped-clean
#
# Stops at the first failure in each phase and prints full output.
# 4 cores, ~2 GB free: phase 1 uses 3 jobs, phase 2 uses 2 jobs.
set -euo pipefail
cd "$(dirname "$0")/.."

TMPDIR_FAST=$(mktemp -d)
trap 'rm -rf "$TMPDIR_FAST"' EXIT

START_TIME=$(date +%s)

printf "\n\033[1;36m==> [verify:fast] Checking code quality before push...\033[0m\n"

# Run a command in the background, capturing output to a temp file.
# Usage: bg_run <label> <cmd> [args...]
bg_run() {
  local label="$1"; shift
  local out="$TMPDIR_FAST/${label}.out"
  local pid_file="$TMPDIR_FAST/${label}.pid"
  ( "$@" >"$out" 2>&1; echo $? >"$TMPDIR_FAST/${label}.rc" ) &
  echo $! >"$pid_file"
}

# Wait for all background jobs started via bg_run; print output and fail fast.
wait_phase() {
  local labels=("$@")
  local failed=0
  for label in "${labels[@]}"; do
    local pid_file="$TMPDIR_FAST/${label}.pid"
    local rc_file="$TMPDIR_FAST/${label}.rc"
    local out="$TMPDIR_FAST/${label}.out"
    # Wait for this specific job
    local pid
    pid=$(cat "$pid_file")
    wait "$pid" 2>/dev/null || true
    local rc
    rc=$(cat "$rc_file" 2>/dev/null || echo 1)
    if [ "$rc" -ne 0 ]; then
      printf "\n\033[1;31m✘ [%s] FAILED:\033[0m\n" "$label"
      cat "$out"
      failed=1
    else
      printf "\033[0;32m  ✔ %s\033[0m\n" "$label"
    fi
  done
  if [ "$failed" -ne 0 ]; then
    printf "\n\033[1;31m✘ verify:fast failed. Fix the error(s) above and re-push.\033[0m\n\n"
    exit 1
  fi
}

echo "Phase 1: lint + typecheck + unit tests (parallel)"
bg_run lint    pnpm lint
bg_run types   pnpm typecheck
bg_run tests   pnpm test
wait_phase lint types tests

echo "Phase 2: dual MV3 build (parallel)"
bg_run chrome  pnpm build:chrome
bg_run firefox pnpm build:firefox
wait_phase chrome firefox

echo "Phase 3: post-build checks"
node --experimental-strip-types scripts/version-integrity.ts
node --experimental-strip-types scripts/verify-shipped-clean.ts

END_TIME=$(date +%s)
ELAPSED=$((END_TIME - START_TIME))

printf "\n\033[1;32m✔ Fast pre-push verification green! (%ds)\033[0m\n\n" "$ELAPSED"

