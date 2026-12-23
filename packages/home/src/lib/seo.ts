import { CONTACT_EMAIL, PRODUCT_VERSION, SITE_NAME, SITE_URL, WEFIK } from "./site.ts";

export interface SeoInput {
  title: string;
  description: string;
  path: string;
  image?: string;
  noindex?: boolean;
}

export interface Seo {
  title: string;
  description: string;
  canonical: string;
  image: string;
  noindex: boolean;
}

const DEFAULT_IMAGE = "/og/kuracode.png";
export const absolute = (path: string) => (path.startsWith("http") ? path : `${SITE_URL}${path === "/" ? "/" : path}`);

/** Validated page metadata. Throws at build time so a page can't ship with metadata search engines ignore. */
export function buildSeo(input: SeoInput): Seo {
  const title = input.title.includes(SITE_NAME) ? input.title : `${input.title} · ${SITE_NAME}`;
  if (title.length > 60) throw new Error(`SEO title is ${title.length} chars (max 60): "${title}"`);
  const description = input.description.trim();
  if (description.length < 50 || description.length > 160) {
    throw new Error(`SEO description must be 50–160 chars, got ${description.length}: "${description}"`);
  }
  return {
    title,
    description,
    canonical: absolute(input.path),
    image: absolute(input.image ?? DEFAULT_IMAGE),
    noindex: Boolean(input.noindex),
  };
}

const publisher = { "@type": "Organization", name: WEFIK.name, url: WEFIK.agencyUrl } as const;

export function softwareJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: SITE_NAME,
    applicationCategory: "DeveloperApplication",
    operatingSystem: "Windows, macOS, Linux, ChromeOS",
    browserRequirements: "A Chromium 114+ or Firefox 115+ browser",
    softwareVersion: PRODUCT_VERSION,
    url: absolute("/"),
    downloadUrl: absolute("/download"),
    image: absolute(DEFAULT_IMAGE),
    description:
      "A browser extension that saves code from any web page with its source, cleans it, and keeps it in a searchable library on your device.",
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    publisher,
  };
}

export function organizationJsonLd() {
  return {
    "@context": "https://schema.org",
    ...publisher,
    email: CONTACT_EMAIL,
    sameAs: [WEFIK.storeUrl],
  };
}

export function faqJsonLd(items: { q: string; a: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
  };
}

export function breadcrumbJsonLd(trail: { name: string; path: string }[]) {
  const items = [{ name: "Home", path: "/" }, ...trail];
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: absolute(c.path) })),
  };
}
