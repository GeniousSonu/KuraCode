# SOURCE BUILD INSTRUCTIONS FOR MOZILLA AMO REVIEWERS

**Package:** KuraCode  
**Version:** the `version` in `package.json`, which is also the release tag (`v<version>`)  

---

## 1. System Requirements & Build Environment
To reproduce the exact built extension artifacts (`packages/extension/.output/firefox-mv3/` and `release/kuracode-firefox-<version>.zip`), ensure your environment matches:

- **Operating System:** Linux (Ubuntu 22.04 / 24.04 LTS, kernel 6.x/7.x), macOS (14 Sonoma / 15 Sequoia), or Windows 11 (WSL2 / PowerShell)
- **Node.js:** `v22.x` or `v24.x` (any modern LTS `>=20.10.0`)
- **Package Manager:** `pnpm` version `12.16.1`
- **Path Requirement:** Run from a workspace path without spaces (e.g., `/tmp/kuracode-build` or `~/builds/kuracode`)
- **Credentials & API Keys:** **Zero API keys, secrets, or environment variables are required.** The application is offline-first. All service adapters default to offline local fallbacks with zero external network access.

---

## 2. Step-by-Step Build Instructions

### Step 1: Unpack the Clean Source Code
```bash
unzip kuracode-source-<version>.zip -d kuracode-source
cd kuracode-source
```

### Step 2: Install Exact Dependencies (Frozen Lockfile)
Install dependencies strictly using the committed lockfile:
```bash
pnpm install --frozen-lockfile
```

### Step 3: Compile Brand Assets & Build the Firefox WebExtension
Run the root build command:
```bash
pnpm build:firefox
```
*(This automatically regenerates multi-size icon assets via `pnpm brand:build` and bundles the Firefox MV3 target with esbuild).*

### Step 4: Verify the Built Output
The built Firefox extension is emitted at:
```bash
packages/extension/.output/firefox-mv3/
```

Confirm core assets exist:
```bash
ls -la packages/extension/.output/firefox-mv3/
# Expected files:
#  - manifest.json (contains gecko id: kuracode@sahinur.islam)
#  - background.js
#  - content.js
#  - app.js  (single bundle serving popup, side panel, and full-tab views)
#  - app.css
#  - popup.html
#  - sidepanel.html
#  - options.html & options.js & options.css
#  - fonts/ (bundled Inter and JetBrains Mono WOFF2)
#  - icons/ and action/ (multi-size PNG icons)
```

### Step 5: Run the Mozilla Web-Ext Linter
```bash
pnpm exec web-ext lint --source-dir packages/extension/.output/firefox-mv3
```
Expected result: **0 errors**.

---

## 3. Toolchain & Bundling Notes
- **Bundler:** `esbuild`, set up in `packages/extension/build.mjs`
  - Target: `chrome114`, which Firefox 115 and later run as well
  - Format: IIFE, because content scripts can't be modules
  - White space is removed and syntax shortened. Names are kept, so the output stays readable.
  - The release holds no source maps. `pnpm --filter @kuracode/extension dev:firefox` builds with inline ones.
- **No obfuscation.** The code comes from the TypeScript sources in `packages/extension/src`, `packages/ui/src` and `packages/config/src`, plus React.
- **No remote code.** Scripts, styles and fonts are all in the package.
- **Fonts:** Inter and JetBrains Mono as WOFF2 files in `fonts/`.
