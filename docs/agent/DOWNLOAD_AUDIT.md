# Download Page Audit (DOWNLOAD_AUDIT.md)

*Audit Date: November 2026*  
*Target URL: `https://kuracode-web.vercel.app/download` (and `app.genioussonu.me/download`)*  
*Baseline Evidence Captured:* `docs/agent/evidence/design/download-before/`  
- `desktop-1280-light.png`
- `desktop-1280-dark.png`
- `tablet-768-light.png`
- `tablet-768-dark.png`
- `mobile-375-light.png`
- `mobile-375-dark.png`

---

## 1. Identified Issues & Violations

### A. Clutter & Unnecessary Elements
1. **GitHub Repository & Source Mentions:**
   - Link: `https://github.com/GeniousSonu/KuraCode` explicitly present in the footer as "GitHub Repository".
   - Link: `https://github.com/GeniousSonu/KuraCode/releases/tag/v...` present as "View GitHub Release ↗".
   - Copy: "KuraCode is open source" in the footer.
   - Asset URLs: Direct links to `github.com/.../releases/download/...`.
2. **Speculative Future Bloat:**
   - Entire section dedicated to "Plugins & Integrations Marketplace (Planned for v0.3.0)", "VS Code / Cursor Sync", "Custom Syntax Parsers", and "Team Snippet Repos". None of this exists or is shipping in v0.2.0.
3. **Emoji Overuse:**
   - Page uses emojis (`🌐`, `🌊`, `🦊`, `📦`, `🧩`) instead of calibrated brand icons and official vendor SVGs.

### B. Hype & AI-Sounding Copy
1. **Hype Phrases:**
   - "Capture snippets from GitHub, StackOverflow, and the web with one click."
   - "Optimized for Edge vertical tabs and collections." (Unverified vendor claim).
   - "Mozilla Add-ons listing with background script compatibility..." (Unnecessary technical jargon).
2. **Missing Concise Intro:**
   - Headline was generic ("Get the KuraCode Browser Extension") instead of standard sentence-case ("Download KuraCode") accompanied by a crisp single-sentence description under 18 words.

### C. Layout, Hierarchy & Contrast
1. **Card Grid Disconnect:**
   - Store cards displayed wide 3-column boxes with large buttons saying "Chrome Store Link (In Review)" rather than clean, human list rows with genuine browser icons and clear badges.
2. **Prominent Developer Sideloading:**
   - Manual sideload steps were expanded and positioned above secondary content, confusing normal users trying to install the extension.
3. **Lack of Compact Info Strip:**
   - No structured strip indicating current canonical version, release date, supported engines/versions, and changelog link.
4. **Reassurance Facts:**
   - Scattered claims rather than 3 specific verified guarantees (offline-first zero account, zero external telemetry/data transmission without explicit sync/sharing, no advertising).

### D. Rendering & SEO
1. **Client-Only Single Page Shell:**
   - `curl -s https://kuracode-web.vercel.app/download` returned empty `<div id="root"></div>` with generic title `<title>KuraCode</title>` and no meta description. Search engines and preview bots cannot index download metadata.
2. **Missing Structured Data:**
   - No `SoftwareApplication` JSON-LD schema or Open Graph download cards.

---

## 2. Redesign Plan & Remediation Matrix

| Element | Previous Flawed Implementation | New Production Design |
| :--- | :--- | :--- |
| **Page Title** | Generic "KuraCode" | `<title>Download KuraCode</title>` with pre-rendered server HTML |
| **Intro Copy** | "Get the KuraCode Browser Extension..." | "The offline-first snippet manager and workspace for modern web development." (11 words) |
| **Browser List** | 3 large cards with emojis and jargon | Clean, unified rows: Chrome, Edge, Firefox with authentic vendor SVGs, honest status badges, and store links |
| **Secondary Browsers** | Jargon text inside Chrome card | Single muted sentence: "For Brave, Opera, Vivaldi, and Arc, use the Chrome version. Safari: Planned." |
| **Info Strip** | Scattered badges | Compact metadata row: Version `v0.2.0`, Release Date, Supported OS/Browsers, "What's new" changelog link |
| **Reassurance** | "Never leaks telemetry" | 3 factual checks: Works offline without an account; Data stays on device unless shared; No ads or trackers. Links to Privacy and Terms |
| **Tester Sideload** | Huge open developer section with GitHub release links | Collapsed `<details><summary>` element with local verified storage zips and SHA-256 checksums |
| **Repo Mentions** | GitHub links, "open source" footer | 100% removed. Replaced by Install guide, Privacy, Terms, Support links |
| **Rendering** | Client-side React rendering | Pre-rendered static HTML via Vite build plugin / static generator for instant crawl and curl verification |

---

*Baseline audit complete. Proceeding to Part 1 (Google Sign-In Branding) and Part 2 (Page Implementation).*
