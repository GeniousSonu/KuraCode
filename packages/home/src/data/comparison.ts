/**
 * Competitor comparison. Every competitor value comes from the cited source, checked in
 * COMPARISON_AS_OF. "unknown" means the vendor's public docs don't say; never guess a "no".
 * Re-check sources before changing the date.
 */
export const COMPARISON_AS_OF = "December 2026";

export type Verdict = "yes" | "no" | "partial" | "unknown";
export interface Cell { v: Verdict; note?: string }

export const ROWS = [
  { key: "extension", label: "Saves code from web pages with a browser extension" },
  { key: "source", label: "Keeps the page it came from with each snippet" },
  { key: "account", label: "Works without an account" },
  { key: "local", label: "Keeps snippets on your device by default" },
  { key: "sync", label: "Syncs across devices" },
  { key: "secrets", label: "Keeps credential-like snippets off the cloud" },
  { key: "price", label: "Price" },
] as const;

export type RowKey = (typeof ROWS)[number]["key"];

export interface Tool {
  name: string;
  summary: string;
  bestFor?: string;
  cells: Record<RowKey, Cell>;
  sources: { label: string; url: string }[];
}

export const TOOLS: Tool[] = [
  {
    name: "KuraCode",
    summary: "Browser extension that saves code with its source into a local library.",
    cells: {
      extension: { v: "yes", note: "Chrome, Edge, Firefox" },
      source: { v: "yes", note: "URL, page title, nearest heading, time" },
      account: { v: "yes" },
      local: { v: "yes", note: "Browser storage on your device" },
      sync: { v: "yes", note: "Optional, after you sign in" },
      secrets: { v: "yes", note: "Flagged snippets never sync" },
      price: { v: "yes", note: "Free tier + Pro (free during early access)" },
    },
    sources: [],
  },
  {
    name: "Pieces for Developers",
    summary: "Desktop app with on-device AI; its browser extension needs Pieces OS installed.",
    bestFor: "You want an AI assistant over everything you save, and you're fine running a desktop app.",
    cells: {
      extension: { v: "partial", note: "Needs the Pieces desktop app" },
      source: { v: "unknown", note: "Not confirmed in Pieces' docs" },
      account: { v: "unknown", note: "Paid plans only; trial needs a card" },
      local: { v: "yes", note: "In the local Pieces OS app" },
      sync: { v: "unknown", note: "Not confirmed in Pieces' docs" },
      secrets: { v: "unknown", note: "Not listed as a feature" },
      price: { v: "no", note: "Pro $18.99/user/month; no free plan" },
    },
    sources: [
      { label: "Pieces pricing", url: "https://pieces.app/pricing" },
      { label: "Pieces extension on Firefox Add-ons", url: "https://addons.mozilla.org/addon/pieces-save-code-from-the-web/" },
      { label: "Pieces extension docs", url: "https://docs.pieces.app/extensions-plugins/edge" },
    ],
  },
  {
    name: "Cacher",
    summary: "Cloud snippet library with a browser extension and team plans.",
    bestFor: "Your team needs a shared, cloud-hosted library with roles and reviews today.",
    cells: {
      extension: { v: "yes", note: "Included on all plans" },
      source: { v: "unknown", note: "Not confirmed in Cacher's docs" },
      account: { v: "no", note: "Requires a Cacher account" },
      local: { v: "no", note: "Cloud-based" },
      sync: { v: "yes", note: "Cloud-based" },
      secrets: { v: "unknown", note: "Not listed as a feature" },
      price: { v: "partial", note: "Free: 15 private snippets; Expert $9.99/month billed yearly" },
    },
    sources: [{ label: "Cacher pricing", url: "https://www.cacher.io/pricing" }],
  },
  {
    name: "massCode",
    summary: "Free desktop snippet manager (Windows, macOS, Linux) with a Chrome clipper.",
    bestFor: "You want a desktop snippet manager and don't need cloud sync.",
    cells: {
      extension: { v: "partial", note: "Chrome only; sends to the desktop app" },
      source: { v: "unknown", note: "Not confirmed in massCode's docs" },
      account: { v: "yes" },
      local: { v: "yes" },
      sync: { v: "no", note: "No cloud sync" },
      secrets: { v: "no", note: "Not in its documentation" },
      price: { v: "yes", note: "Free; AGPL-3.0 license" },
    },
    sources: [
      { label: "massCode repository", url: "https://github.com/massCodeIO/massCode" },
      { label: "massCode Clipper on Chrome Web Store", url: "https://chromewebstore.google.com/detail/masscode-clipper/fkaaogdifollkhjbfoabbiocecehaaii" },
    ],
  },
  {
    name: "GitHub Gist",
    summary: "Hosted, shareable snippets tied to a GitHub account.",
    bestFor: "You need public, linkable snippets with version history.",
    cells: {
      extension: { v: "no", note: "No first-party extension" },
      source: { v: "no", note: "Not stored automatically" },
      account: { v: "no", note: "Requires a GitHub account" },
      local: { v: "no", note: "Hosted on github.com" },
      sync: { v: "yes", note: "Hosted on github.com" },
      secrets: { v: "unknown", note: "Not documented for gists" },
      price: { v: "yes", note: "Free with a GitHub account" },
    },
    sources: [
      { label: "Creating gists (GitHub Docs)", url: "https://docs.github.com/en/get-started/writing-on-github/editing-and-sharing-content-with-gists/creating-gists" },
      { label: "GitHub's plans (GitHub Docs)", url: "https://docs.github.com/en/get-started/learning-about-github/githubs-plans" },
    ],
  },
  {
    name: "Notion Web Clipper",
    summary: "General web clipper that saves pages into Notion.",
    bestFor: "You're clipping articles and notes into Notion rather than code.",
    cells: {
      extension: { v: "partial", note: "Clips whole pages; not code-aware" },
      source: { v: "yes", note: "Adds the URL when clipping to a database" },
      account: { v: "no", note: "Requires a Notion account" },
      local: { v: "no", note: "Cloud-based" },
      sync: { v: "yes", note: "Cloud-based" },
      secrets: { v: "no", note: "Not offered" },
      price: { v: "unknown", note: "See Notion's pricing page" },
    },
    sources: [{ label: "Notion Web Clipper help", url: "https://www.notion.com/en-gb/help/web-clipper" }],
  },
];
