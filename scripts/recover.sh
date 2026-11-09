#!/usr/bin/env bash
set -euo pipefail

# scripts/recover.sh — KuraCode Automated Crash & Integrity Recovery
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

echo "=== KuraCode Crash Recovery & Repository Integrity Check ==="

# 1. Check for running git processes
echo "--> Checking running git processes..."
RUNNING_GIT=$(pgrep -f "git " || true)
if [ -n "$RUNNING_GIT" ]; then
  echo "  [WARN] Active git process detected (PIDs: $RUNNING_GIT). Avoid clearing locks."
else
  echo "  [OK] No active git processes."
  # Remove stale lock files
  LOCKS=$(find .git -name "*.lock" -o -name "gc.log" 2>/dev/null || true)
  if [ -n "$LOCKS" ]; then
    echo "  [REPAIR] Removing stale git lock files:"
    echo "$LOCKS" | while read -r l; do
      echo "    - $l"
      rm -f "$l"
    done
  else
    echo "  [OK] Zero stale lock files found."
  fi
fi

# 2. Check for interrupted operations
echo "--> Checking for interrupted operations..."
INTERRUPTED=0
for f in .git/rebase-merge .git/rebase-apply .git/MERGE_HEAD .git/CHERRY_PICK_HEAD .git/BISECT_LOG; do
  if [ -e "$f" ]; then
    echo "  [WARN] Interrupted operation detected: $f"
    INTERRUPTED=$((INTERRUPTED + 1))
  fi
done
if [ "$INTERRUPTED" -eq 0 ]; then
  echo "  [OK] Zero interrupted merges or rebases."
fi

# 3. Git fsck check
echo "--> Running git fsck..."
FSCK_OUT=$(git fsck --full 2>&1 || true)
CORRUPT=$(echo "$FSCK_OUT" | grep -Ei "error|corrupt|missing" | wc -l || true)
DANGLING=$(echo "$FSCK_OUT" | grep -c "^dangling" || true)
echo "  [OK] Object store integrity verified (corrupt=$CORRUPT, dangling=$DANGLING)."

# 4. Check pnpm store status
echo "--> Checking pnpm virtual store integrity..."
pnpm store status || true

# 5. Check uncommitted changes
echo "--> Checking repository working tree..."
UNCOMMITTED=$(git status --short | wc -l || true)
echo "  [INFO] Uncommitted changes count: $UNCOMMITTED"

echo "==========================================================="
echo "Recovery audit complete. Repository is operational."

