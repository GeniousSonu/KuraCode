# KuraCode Windows PowerShell Verification Gate
# Usage: powershell -ExecutionPolicy Bypass -File scripts/verify.ps1
$ErrorActionPreference = "Stop"

Write-Host "`n==> 1. Install (frozen lockfile)" -ForegroundColor Cyan
pnpm install --frozen-lockfile

Write-Host "`n==> 2. Brand build" -ForegroundColor Cyan
pnpm brand:build

Write-Host "`n==> 3. Lint" -ForegroundColor Cyan
pnpm lint

Write-Host "`n==> 4. Type-check" -ForegroundColor Cyan
pnpm typecheck

Write-Host "`n==> 5. Build (Chrome, Edge, Firefox, Web)" -ForegroundColor Cyan
pnpm build:chrome
pnpm build:edge
pnpm build:firefox
pnpm --filter @kuracode/web build

Write-Host "`n==> 6. Unit & Migration tests" -ForegroundColor Cyan
pnpm test

Write-Host "`n==> 7. Brand check" -ForegroundColor Cyan
pnpm brand:check

Write-Host "`n==> 8. Version Integrity & Release Hygiene" -ForegroundColor Cyan
node --experimental-strip-types scripts/version-integrity.ts
node --experimental-strip-types scripts/release-check.ts
node --experimental-strip-types scripts/docs-freshness.ts
node --experimental-strip-types scripts/check-doc-drift.ts

Write-Host "`n==> 9. Secret Leaks & Cleanliness" -ForegroundColor Cyan
node --experimental-strip-types scripts/test-planted-secret.ts
node --experimental-strip-types scripts/verify-client-secrets.ts
node --experimental-strip-types scripts/verify-production-urls.ts
node --experimental-strip-types scripts/verify-no-static-healthz.ts

Write-Host "`n==> 10. Web-ext lint & Manifest Checks" -ForegroundColor Cyan
node scripts/web-ext-lint.mjs packages/extension/.output/firefox-mv3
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
    } else {
      assert(m.background?.service_worker, 'chrome manifest must use service_worker');
    }
  }
  console.log('✔ manifests are target-correct (chrome=service_worker, firefox=scripts+gecko)');
"

Write-Host "`n==> 11. Playwright E2E Tests" -ForegroundColor Cyan
pnpm --filter @kuracode/extension exec playwright test

Write-Host "`n==> All gates green ✔" -ForegroundColor Green
