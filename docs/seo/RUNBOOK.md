# KuraCode SEO & AI Operating Runbook (docs/seo/RUNBOOK.md)

*Verified Date: November 2026*  
*Standard: Maintain crawlability, entity truth, clean structured data, and performance budgets across all releases.*

---

## 1. Operating Cadence

### After Every Release
1. **Update Release Metadata:**
   - Run `node scripts/generate-release-json.ts` to update `release.json` with commit timestamp.
   - Sync `packages/web/public/sitemap.xml` with current release date.
2. **Pre-render Static Routes:**
   - Execute `pnpm --filter @kuracode/web build` to generate static HTML shells for `/docs`, `/download`, `/about`, etc.
3. **Verify Zero Banned Terms & Zero Secret Leaks:**
   - Run `pnpm test:content-truth` and `pnpm test:client-secrets`.
4. **Trigger IndexNow (Bing / DuckDuckGo / Yandex):**
   - Submit modified URLs using IndexNow API.

### Weekly
1. **Search Console Health Check:**
   - Check Google Search Console for crawl errors (404s, 500s, soft 404s).
   - Check Bing Webmaster Tools for index coverage issues.
2. **Monitor Indexable URL Health:**
   - Confirm all 12 canonical routes return HTTP 200 with real pre-rendered HTML.

### Monthly
1. **Update SEO Dashboard (`docs/seo/DASHBOARD.md`):**
   - Pull impressions, clicks, and average query positions from GSC.
2. **Execute AI-Answer Test Suite (`docs/seo/AI_TEST_LOG.md`):**
   - Test 40 standardized queries on Gemini, ChatGPT, Perplexity, and Claude.
   - Log whether KuraCode is mentioned, described accurately, and linked.
3. **Audit Competitor Accuracy (`docs/seo/COMPETITORS.md`):**
   - Re-verify competitor pricing and feature statements against their live public documentation.

### Quarterly
1. **Full Technical Crawl:**
   - Headless crawl of production routes to verify Core Web Vitals, canonical tags, and structured JSON-LD data.
2. **Directory & Store Audit:**
   - Audit Chrome Web Store, Edge Add-ons, and Firefox AMO listings for consistency.
3. **Crawler Policy Review:**
   - Audit `robots.txt` against updated search engine and AI agent user-agent standards.
