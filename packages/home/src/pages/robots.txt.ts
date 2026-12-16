import type { APIRoute } from "astro";
import { SITE_URL } from "../lib/site.ts";

/**
 * Crawl everything. Extension-only and reviewer pages carry a noindex meta tag instead of a
 * Disallow line: a disallowed page can't be fetched, so search engines would never see its noindex.
 */
export const GET: APIRoute = () =>
  new Response(
    [
      "User-agent: *",
      "Allow: /",
      "",
      `Sitemap: ${SITE_URL}/sitemap-index.xml`,
      "",
    ].join("\n"),
    { headers: { "Content-Type": "text/plain; charset=utf-8" } },
  );
