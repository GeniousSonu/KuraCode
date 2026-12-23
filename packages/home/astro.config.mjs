// @ts-check
import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import { SITE_URL, NOINDEX_PATHS } from "./src/lib/site.ts";

export default defineConfig({
  site: SITE_URL,
  output: "static",
  trailingSlash: "never",
  build: { format: "file" },
  integrations: [
    sitemap({
      lastmod: new Date(),
      filter: (page) => !NOINDEX_PATHS.some((p) => new URL(page).pathname === p),
    }),
  ],
  prefetch: { prefetchAll: false, defaultStrategy: "hover" },
});
