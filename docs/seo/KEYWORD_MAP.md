# KuraCode SEO Keyword & Intent Map (docs/seo/KEYWORD_MAP.md)

*Verified Date: November 2026*  
*Methodology: Intent mapping based on observed developer search patterns, autocomplete, and community queries. Metric values not provided by free tooling are recorded as "not measured".*

---

## 1. Primary Keyword Matrix

| Primary Query | Intent | Target URL | Content Type | Status | Monthly Vol | Difficulty |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **KuraCode** | Navigational / Brand | `https://kuracode.wefik.world` | Home page | Live | not measured | not measured |
| **KuraCode extension** | Navigational / Brand | `https://kuracode.wefik.world/download` | Download & Install Guide | Live | not measured | not measured |
| **code snippet manager browser extension** | Commercial Investigation | `https://kuracode.wefik.world/download` | Extension Landing | Live | not measured | not measured |
| **save code snippets from webpage** | Informational / Task | `https://kuracode.wefik.world/docs` | Documentation Guide | Live | not measured | not measured |
| **copy code without line numbers** | Problem / Solution | `https://kuracode.wefik.world/docs#save-code` | Technical Guide | Live | not measured | not measured |
| **copy code without shell prompt** | Problem / Solution | `https://kuracode.wefik.world/docs#save-code` | Technical Guide | Live | not measured | not measured |
| **offline snippet manager for developers** | Informational / Evaluation | `https://kuracode.wefik.world/docs#sync` | Feature Deep Dive | Live | not measured | not measured |
| **keep source url when copying code** | Problem / Solution | `https://kuracode.wefik.world/docs#save-code` | Workflow Guide | Live | not measured | not measured |
| **developer workspace snippet tool** | Commercial Investigation | `https://kuracode.wefik.world/` | Workspace Overview | Live | not measured | not measured |
| **share code snippets with short code** | Feature / How-To | `https://kuracode.wefik.world/docs#share` | User Guide | Live | not measured | not measured |
| **browser extension permissions code snippets** | Informational / Security | `https://kuracode.wefik.world/permissions` | Audit & Transparency | Live | not measured | not measured |
| **privacy first code snippet manager** | Informational / Trust | `https://kuracode.wefik.world/privacy` | Privacy Policy | Live | not measured | not measured |

---

## 2. Topic Clusters & Hierarchy

```
Cluster 1: Capture & Extension
├── save code from webpage (docs)
├── chrome extension code snippets (download)
├── firefox extension code snippet manager (download)
└── edge add-on snippet capture (download)

Cluster 2: Syntax Cleaning & Formatter
├── remove line numbers from copied code (docs#save-code)
├── strip shell prompts dollar sign code (docs#save-code)
└── preserve code indentation web copy (docs#save-code)

Cluster 3: Provenance & Search
├── where did i copy this code from (docs#save-code)
├── search saved code snippets fast (docs#find-it-again)
└── organize snippets by language and tags (docs#organize)

Cluster 4: Privacy & Security
├── local-first developer snippets (privacy)
├── offline code manager (docs#sync)
└── zero clipboard tracking extension (permissions)
```

---

## 3. Cannibalization Rules
1. Each public page owns one and only one primary intent.
2. If two queries share identical intent (e.g., "strip line numbers from code" and "remove line numbers when copying"), both must route to `https://kuracode.wefik.world/docs#save-code` rather than spawning duplicate thin pages.
3. All internal links must use descriptive anchor text matching the target page's primary query.
