# Machine Sync Log

| Date (UTC) | Machine / User | Branch | Commits Pulled | Conflicts Resolved | Verify Result |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 2026-11-05 06:48 | Linux Workstation (`dayshift`) | `main` | `f42caba` (feat(release): repo foundations, single-source versioning & multi-store publish) | `packages/extension/manifest.firefox.json` (aligned with Mozilla AMO schema & home ESR 115 config) | All gates green ✔ (lint, typecheck, unit 25/25, dual build, web-ext 0 errors, e2e 7/7) |
| 2026-11-09 07:18 | Ubuntu Office PC (`dayshift`) | `main` | KuraCode: 24 commits (`08d700f`..`ee74144`, v0.3.0 bump, MODEL-001, Edge/Upstash/Sentry/ALTCHA); Portfolio: 12 commits (`52031ca`..`3dbe947`) | Clean fast-forward on KuraCode; Portfolio GEMINI.md symlink reconciled with tracked upstream and bootstrap re-run | All gates green ✔ (lint, typecheck 5 pkgs, unit 164/164, Playwright 32/32, web-ext 0 errors, Chrome/Edge/Firefox/Web builds) |
| 2026-11-14 00:10 | Windows 11 PC (`nightshift`) | `main` | KuraCode: 17 commits (`03e4482`..`d83dbe7`, v0.3.4, dashboard redesign, WSDELETE-001, CORS & Vercel API pre-bundling); hub: 1 commit (`2950751`) | `packages/config/src/index.ts` (kept both exports), `docs/DECISIONS.md`, `docs/agent/DECISIONS.md`, `pnpm-lock.yaml` (regenerated via `pnpm install`), `cross-project AGENTS.md` | All gates green ✔ (lint, typecheck 5 pkgs, unit 199/199, Playwright 34/34, desktop 20/20, web-ext 0 errors, secret scans clean, Chrome/Edge/Firefox/Web builds) |
| 2026-11-21 17:55 | Windows 11 PC (`nightshift`) | `main` | TASK FIX-SYNC-ROOT-001 / SYNC-TEST-UNSTUCK-001: True database persistence, stateless JWT tokens, RLS recursion fix, sync diagnostics (v0.8.0) | None (clean working tree, git bundle backup created at `G:\Code-Works\kuracode-backup-20261121.bundle`) | All gates green ✔ (lint, typecheck 5 pkgs, unit 234/234, Playwright 45/45, live endpoints probed 200/204/404, Supabase DB verified) |


