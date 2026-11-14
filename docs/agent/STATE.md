# KuraCode State (updated: 2026-11-14T14:45:00Z — FIX-HOSTUI-001)

## Snapshot
- Product: **KuraCode** (version **v0.3.5**) | Collision-free Host UI & Release Patch.
- Active Machine: Windows 11 PC (`nightshift`). Clean tree, up to date with `origin/main`.
- Working Tree Status: Synchronized & verified. All gates green. Branch: `main`.
- Verified Artifacts (v0.3.5):
  - `release/kuracode-chrome-0.3.5.zip` (SHA verified)
  - `release/kuracode-edge-0.3.5.zip` (SHA verified)
  - `release/kuracode-firefox-0.3.5.zip` (SHA verified)
  - `release/kuracode-source-0.3.5.zip` (AMO source bundle verified)
  - `release/SHA256SUMS.txt` (5 items)
- Last Green Gate: Full verification gate PASSED (222 unit tests, 43/43 Playwright e2e, web-ext lint, client secret scans clean, target-correct manifests, zero fake health).
- Node: **v24.14.1** | pnpm: **12.16.1** | Cross-platform build & verification passing.

## Milestones Shipped in FIX-HOSTUI-001
1. **Collision Elimination (Host Controls Always Win)**:
   - Structural toolbar detection (Tier A) integrates Save as an unobtrusive sibling next to native buttons.
   - Safe bottom-right edge slot fallback (Tier B) keeps floating controls far away from top-right host controls.
   - Continuous collision guard checking bounding boxes with 8px margin + 5-point elementsFromPoint tests.
   - Zero pointer-events occlusion; zero host event interception; zero destructive host style mutations.
2. **Streaming & Lifecycle Stability**:
   - Throttled mutation processing during active streaming tokens (e.g. Claude chat responses).
   - WeakMap block tracking guaranteeing strictly 1 button per block with clean observer disposal.
3. **User Controls & Privacy**:
   - Settings dropdown: Inline Save Button (Hover only / Always / Off).
   - Per-site disable toggle reachable via Popup and Context Menu.
   - Privacy-preserving content-free layout diagnostic generator.
   - 0 manifest permission diff across all browser targets.

## Next Steps
- Owner to execute `docs/agent/MANUAL_HOSTUI_CHECKLIST.md` on real `claude.ai` and upload `v0.3.5` store zips.
- Continue `DESKTOP-EXEC-001` packaging pipeline for desktop installer builds.
