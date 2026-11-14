# KuraCode SEO Keyword & Intent Map (docs/seo/KEYWORD_MAP.md)

*Verified Date: November 2026*  
*Methodology: Intent mapping based on observed developer search patterns, autocomplete, and community queries. Metric values not provided by free tooling are recorded as "not measured".*

---

## 1. Primary Keyword Matrix

| Primary Query | Intent | Target URL | Content Type | Status | Monthly Vol | Difficulty |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **KuraCode** | Navigational / Brand | `https://app.genioussonu.me` | Web App & Dashboard | Live | not measured | not measured |
| **KuraCode extension** | Navigational / Brand | `https://app.genioussonu.me/download` | Download & Install Guide | Live | not measured | not measured |
| **code snippet manager browser extension** | Commercial Investigation | `https://app.genioussonu.me/download` | Extension Landing | Live | not measured | not measured |
| **save code snippets from webpage** | Informational / Task | `https://app.genioussonu.me/docs` | Documentation Guide | Live | not measured | not measured |
| **copy code without line numbers** | Problem / Solution | `https://app.genioussonu.me/docs#cleaner` | Technical Guide | Live | not measured | not measured |
| **copy code without shell prompt** | Problem / Solution | `https://app.genioussonu.me/docs#cleaner` | Technical Guide | Live | not measured | not measured |
| **offline snippet manager for developers** | Informational / Evaluation | `https://app.genioussonu.me/docs#offline` | Feature Deep Dive | Live | not measured | not measured |
| **keep source url when copying code** | Problem / Solution | `https://app.genioussonu.me/docs#provenance` | Workflow Guide | Live | not measured | not measured |
| **developer workspace snippet tool** | Commercial Investigation | `https://app.genioussonu.me/` | Workspace Overview | Live | not measured | not measured |
| **share code snippets with short code** | Feature / How-To | `https://app.genioussonu.me/docs#sharing` | User Guide | Live | not measured | not measured |
| **browser extension permissions code snippets** | Informational / Security | `https://app.genioussonu.me/permissions` | Audit & Transparency | Live | not measured | not measured |
| **privacy first code snippet manager** | Informational / Trust | `https://app.genioussonu.me/privacy` | Privacy Policy | Live | not measured | not measured |

---

## 2. Topic Clusters & Hierarchy

```
Cluster 1: Capture & Extension
├── save code from webpage (docs)
├── chrome extension code snippets (download)
├── firefox extension code snippet manager (download)
└── edge add-on snippet capture (download)

Cluster 2: Syntax Cleaning & Formatter
├── remove line numbers from copied code (docs#cleaner)
├── strip shell prompts dollar sign code (docs#cleaner)
└── preserve code indentation web copy (docs#cleaner)

Cluster 3: Provenance & Search
├── where did i copy this code from (docs#provenance)
├── search saved code snippets fast (docs#search)
└── organize snippets by language and tags (docs#organization)

Cluster 4: Privacy & Security
├── local-first developer snippets (privacy)
├── offline code manager (docs#offline)
└── zero clipboard tracking extension (permissions)
```

---

## 3. Cannibalization Rules
1. Each public page owns one and only one primary intent.
2. If two queries share identical intent (e.g., "strip line numbers from code" and "remove line numbers when copying"), both must route to `https://app.genioussonu.me/docs#cleaner` rather than spawning duplicate thin pages.
3. All internal links must use descriptive anchor text matching the target page's primary query.
