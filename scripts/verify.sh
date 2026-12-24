#!/usr/bin/env bash
# KuraCode verification gate:
#   install (frozen) -> brand:build -> lint -> typecheck -> unit -> build:chrome ->
#   build:firefox -> brand check -> version integrity -> release check -> docs freshness ->
#   web-ext lint -> e2e
# Usage: ./scripts/verify.sh
set -euo pipefail
cd "$(dirname "$0")/.."

step() { printf "\n\033[1;36m==> %s\033[0m\n" "$*"; }

step "Install (frozen lockfile)"
pnpm install --frozen-lockfile

step "Brand build"
pnpm brand:build

step "Lint"
pnpm lint

step "Type-check"
pnpm typecheck

step "Build (Chrome MV3)"
pnpm build:chrome

step "Build (Edge MV3)"
pnpm build:edge

step "Build (Firefox MV3)"
pnpm build:firefox

step "Build (Web App & Downloads)"
pnpm --filter @kuracode/web build

step "Unit & Migration tests"
pnpm test

step "Brand check"
pnpm brand:check

step "Version Integrity & Stale Artifact Scan"
node --experimental-strip-types scripts/version-integrity.ts

step "Release & Permissions Gate"
node --experimental-strip-types scripts/release-check.ts

step "Documentation Freshness & Integrity"
node --experimental-strip-types scripts/docs-freshness.ts
node --experimental-strip-types scripts/check-doc-drift.ts
node --experimental-strip-types scripts/scan-content-truth.ts

step "Client Bundle Secret Leak & Negative Detection Gate"
node --experimental-strip-types scripts/test-planted-secret.ts
node --experimental-strip-types scripts/verify-client-secrets.ts
node --experimental-strip-types scripts/verify-production-urls.ts
node --experimental-strip-types scripts/verify-no-static-healthz.ts
node --experimental-strip-types scripts/verify-shipped-clean.ts

step "web-ext lint (Firefox output)"
node scripts/web-ext-lint.mjs packages/extension/.output/firefox-mv3

step "Firefox manifest must not be a Chrome manifest (guarded web-ext)"
node -e "
  import fs from 'node:fs';
  import assert from 'node:assert';
  for (const [t, d] of [['chrome', 'chrome-mv3'], ['firefox', 'firefox-mv3']]) {
    const p = 'packages/extension/.output/' + d + '/manifest.json';
    const m = JSON.parse(fs.readFileSync(p, 'utf8'));
    if (t === 'firefox') {
      const g = m.browser_specific_settings?.gecko || {};
      assert(g.id, 'firefox manifest missing gecko.id');
      assert(Array.isArray(m.background?.scripts), 'firefox background must use scripts');
      assert(!m.background?.service_worker, 'firefox manifest must not use service_worker');
      assert(typeof g.data_collection_permissions === 'object', 'firefox missing data_collection_permissions object');
    } else {
      assert(m.background?.service_worker, 'chrome manifest must use service_worker');
    }
  }
  console.log('✔ manifests are target-correct (chrome=service_worker, firefox=scripts+gecko)');
"

if ls packages/extension/e2e/*.spec.ts >/dev/null 2>&1; then
  step "e2e"
  # Headed Chromium is required to load the extension; use xvfb when no display.
  if [ -z "${DISPLAY:-}" ] && command -v xvfb-run >/dev/null 2>&1; then
    xvfb-run --auto-servernum pnpm --filter @kuracode/extension exec playwright test
  else
    pnpm --filter @kuracode/extension exec playwright test
  fi
else
  echo "e2e: no specs found — skipping."
fi

if command -v geckodriver >/dev/null 2>&1; then
  step "The Firefox build in Firefox"
  pnpm --filter @kuracode/extension e2e:firefox
else
  echo "Firefox: geckodriver isn't installed, skipping."
fi

step "All gates green ✔"
