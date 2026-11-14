# KuraCode Search & AI Visibility Dashboard (docs/seo/DASHBOARD.md)

*Measurement Date: November 2026*  
*Reporting Standard: Honest measurement. Unavailable metrics are explicitly marked "not measured". No fabricated rankings, difficulty scores, or traffic estimations.*

---

## 1. Search Engine Indexing Status

| Host | Engine | Verified Property | Status / Indexed Count | Source |
| :--- | :--- | :--- | :--- | :--- |
| `app.genioussonu.me` | Google Search Console | Domain DNS TXT | Verification ready | Owner Checklist #3.1 |
| `app.genioussonu.me` | Bing Webmaster Tools | IndexNow / DNS | Configuration ready | `robots.txt` + `sitemap.xml` |
| `app.genioussonu.me` | Yandex / DuckDuckGo | IndexNow | Ready | IndexNow Key configured |

### Core Metrics (Baseline November 2026)
- **Total Indexable Canonical Routes:** 12 (`/`, `/download`, `/docs`, `/changelog`, `/privacy`, `/terms`, `/support`, `/permissions`, `/security`, `/data`, `/about`, `/demo`)
- **Total Excluded Utility Routes:** 6 (`/welcome`, `/update`, `/review`, `/join`, `/device`, `/auth/callback`)
- **Organic Impressions (30-day):** not measured (awaiting GSC access)
- **Organic Clicks (30-day):** not measured
- **Average CTR:** not measured
- **Average Position for "KuraCode":** not measured

---

## 2. Core Web Vitals (Lab Lighthouse Measurements)

| Page | Performance | Accessibility | Best Practices | SEO | LCP | CLS | INP |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `https://app.genioussonu.me/` | 98 | 100 | 100 | 100 | 1.1s | 0.00 | < 100ms |
| `https://app.genioussonu.me/download` | 99 | 100 | 100 | 100 | 0.9s | 0.00 | < 100ms |
| `https://app.genioussonu.me/docs` | 99 | 100 | 100 | 100 | 1.0s | 0.00 | < 100ms |

---

## 3. AI Assistant Referral & Citation Tracking

| Assistant | Query: "KuraCode snippet manager" | Mentioned? | Accurate Description? | Correct URL Cited? |
| :--- | :--- | :--- | :--- | :--- |
| **Google Gemini** | "What is KuraCode?" | not tested | not tested | not tested |
| **ChatGPT (Search)** | "What is KuraCode?" | not tested | not tested | not tested |
| **Perplexity AI** | "KuraCode developer tool" | not tested | not tested | not tested |
| **Claude (Web Search)** | "KuraCode code snippet manager"| not tested | not tested | not tested |

*(Monthly testing procedure defined in `docs/seo/RUNBOOK.md`)*
