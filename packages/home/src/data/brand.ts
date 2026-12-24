/**
 * Downloadable brand assets. `src` is the file in the repo, `href` is where the site serves it.
 * scripts/brand-kit.mjs copies every file to public/brand/ and zips them at build time.
 * Lockups (brand/lockups/) come from scripts/brand-lockups.mjs; brand/generated/ from `pnpm brand:build`.
 */
export interface BrandFile {
  format: "SVG" | "PNG" | "ICO";
  width?: number;
  height?: number;
  src: string;
  href: string;
}

export interface BrandAsset {
  group: "Logo" | "App icons" | "Store and social";
  title: string;
  usage: string;
  preview: string;
  surface: "dark" | "light";
  files: BrandFile[];
}

const lockup = (name: string, format: "SVG" | "PNG", width?: number, height?: number): BrandFile => ({
  format, width, height, src: `brand/lockups/${name}`, href: `/brand/${name}`,
});
const generated = (path: string, name: string, format: BrandFile["format"], width?: number, height?: number): BrandFile => ({
  format, width, height, src: `brand/generated/${path}`, href: `/brand/${name}`,
});

export const BRAND_ASSETS: BrandAsset[] = [
  {
    group: "Logo", title: "Logo for dark backgrounds", surface: "dark", preview: "/brand/kuracode-logo-on-dark.svg",
    usage: "The full logo: mark and wordmark in light text. Use it on dark surfaces.",
    files: [lockup("kuracode-logo-on-dark.svg", "SVG"), lockup("kuracode-logo-on-dark.png", "PNG", 2400, 465)],
  },
  {
    group: "Logo", title: "Logo for light backgrounds", surface: "light", preview: "/brand/kuracode-logo-on-light.svg",
    usage: "The full logo with dark text, for white and light surfaces.",
    files: [lockup("kuracode-logo-on-light.svg", "SVG"), lockup("kuracode-logo-on-light.png", "PNG", 2400, 465)],
  },
  {
    group: "Logo", title: "Logo mark", surface: "dark", preview: "/brand/kuracode-mark.svg",
    usage: "The mark on its own, for avatars, icons and tight spaces. Works on dark and light surfaces.",
    files: [
      lockup("kuracode-mark.svg", "SVG"),
      lockup("kuracode-mark-1024.png", "PNG", 1024, 816),
      lockup("kuracode-mark-512.png", "PNG", 512, 408),
      lockup("kuracode-mark-256.png", "PNG", 256, 204),
    ],
  },
  {
    group: "Logo", title: "A Wefik product, dark", surface: "dark", preview: "/brand/kuracode-wefik-on-dark.svg",
    usage: "The logo with the Wefik endorsement, for partner pages and press on dark surfaces.",
    files: [lockup("kuracode-wefik-on-dark.svg", "SVG"), lockup("kuracode-wefik-on-dark.png", "PNG", 2400, 274)],
  },
  {
    group: "Logo", title: "A Wefik product, light", surface: "light", preview: "/brand/kuracode-wefik-on-light.svg",
    usage: "The logo with the Wefik endorsement, for light surfaces.",
    files: [lockup("kuracode-wefik-on-light.svg", "SVG"), lockup("kuracode-wefik-on-light.png", "PNG", 2400, 274)],
  },
  {
    group: "App icons", title: "Extension icons", surface: "dark", preview: "/brand/kuracode-icon-128.png",
    usage: "Square icons on a transparent background, as shipped in the browser extension.",
    files: [128, 96, 48, 32, 16].map((s) => generated(`extension/icon-${s}.png`, `kuracode-icon-${s}.png`, "PNG", s, s)),
  },
  {
    group: "App icons", title: "Website and app icons", surface: "dark", preview: "/brand/kuracode-app-512.png",
    usage: "Favicons, the Apple touch icon, and install icons. Maskable versions keep the safe zone for round crops.",
    files: [
      generated("web/favicon.svg", "kuracode-favicon.svg", "SVG"),
      generated("web/favicon.ico", "kuracode-favicon.ico", "ICO"),
      generated("web/pwa-512.png", "kuracode-app-512.png", "PNG", 512, 512),
      generated("web/pwa-192.png", "kuracode-app-192.png", "PNG", 192, 192),
      generated("web/maskable-512.png", "kuracode-maskable-512.png", "PNG", 512, 512),
      generated("web/maskable-192.png", "kuracode-maskable-192.png", "PNG", 192, 192),
      generated("web/apple-touch-icon-180.png", "kuracode-apple-touch-180.png", "PNG", 180, 180),
    ],
  },
  {
    group: "Store and social", title: "Social card", surface: "dark", preview: "/brand/kuracode-social-card.png",
    usage: "The link preview this site uses for Open Graph and X, at 1200 × 630.",
    files: [{ format: "PNG", width: 1200, height: 630, src: "packages/home/public/og/kuracode.png", href: "/brand/kuracode-social-card.png" }],
  },
  {
    group: "Store and social", title: "Logo cards", surface: "dark", preview: "/brand/kuracode-logo-card-1200x630.png",
    usage: "The mark centered on the brand background, sized for social posts and headers.",
    files: [
      generated("social/og-image-1200x630.png", "kuracode-logo-card-1200x630.png", "PNG", 1200, 630),
      generated("social/twitter-card-1200x600.png", "kuracode-logo-card-1200x600.png", "PNG", 1200, 600),
    ],
  },
  {
    group: "Store and social", title: "Store listing images", surface: "dark", preview: "/brand/kuracode-promo-440x280.png",
    usage: "Images sized for the Chrome Web Store and Microsoft Edge Add-ons listings.",
    files: [
      generated("store/marquee-1400x560.png", "kuracode-marquee-1400x560.png", "PNG", 1400, 560),
      generated("store/promo-440x280.png", "kuracode-promo-440x280.png", "PNG", 440, 280),
      generated("store/edge-300.png", "kuracode-store-icon-300.png", "PNG", 300, 300),
      generated("store/chrome-web-store-128.png", "kuracode-store-icon-128.png", "PNG", 128, 128),
    ],
  },
];

export const BRAND_ZIP = { href: "/brand/kuracode-brand-assets.zip", name: "kuracode-brand-assets.zip" };

export const BRAND_COLORS = [
  { name: "Mint", hex: "#08E88A", role: "The mark's light ribbons" },
  { name: "Emerald", hex: "#00B96C", role: "The mark's main color, and what is live in the app" },
  { name: "Deep green", hex: "#00854F", role: "The mark's inner chevron" },
  { name: "Stage", hex: "#0BE088", role: "Large surfaces on this site" },
  { name: "Ink", hex: "#05140D", role: "Text and dark surfaces on this site" },
  { name: "Graphite", hex: "#0C0D10", role: "The app's dark background" },
  { name: "Amber", hex: "#E6B55C", role: "The one main action in the app" },
];
