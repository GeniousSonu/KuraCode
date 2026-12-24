# KuraCode Long-Term Global Search & AI Visibility Strategy (docs/seo/STRATEGY.md)

*Verified Date: November 2026*  
*Guiding Principles: Factual accuracy, privacy preservation, zero hype, technical excellence, and sustainable organic discovery.*

---

## 1. Executive Summary & Vision

KuraCode's search and AI visibility program builds organic reach for developers actively searching for snippet management, code cleaning, and browser-native productivity tools.

We reject manipulative SEO tactics (private blog networks, keyword stuffing, fake reviews, programmatic spam). Instead, we build visibility through:
1. **Flawless Technical Crawlability**: Static rendering by Astro (packages/home), fast TTFB, clean redirects, mobile-friendly responsive layout, and zero JavaScript dependency for indexing.
2. **Deterministic Entity Clarity**: Uniform entity descriptions across the site at `https://kuracode.wefik.world`, store listings, directories, and Schema.org JSON-LD structured data.
3. **Problem-First Content**: Documentation and guides answering real developer problems (e.g., stripping terminal prompts, preserving indentation, restoring code provenance).
4. **Third-Party Verification & Store Presence**: Canonical presence on Chrome Web Store, Microsoft Edge Add-ons, and Mozilla Firefox Add-ons.

---

## 2. Crawler & AI Retrieval Policy

KuraCode explicitly separates search/retrieval crawlers from bulk training crawlers:

### Search & Answer Retrieval (Allowed)
- **Google Search:** `Googlebot`, `Googlebot-Image`
- **Bing / IndexNow:** `bingbot`, `msnbot`
- **AI Search & Retrieval Engines:** `ChatGPT-User`, `PerplexityBot`, `Claude-Web`, `Applebot`
- **Action:** Allowed on public documentation (`/docs`), changelog (`/changelog`), download (`/download`), and policy pages at `https://kuracode.wefik.world`.

### Web Application & API Protection (Disallowed)
- All crawlers are disallowed from `/api/`, `/auth/`, `/device`, `/join`, and user session screens via `robots.txt` and `X-Robots-Tag: noindex, nofollow`.
