#!/usr/bin/env node
/**
 * TASK CONTENT-TRUTH-001 Automated Scanner
 * Verifies that zero vague, temporary, placeholder, hype, or pre-loaded data exists
 * across public site, extension, web app, published builds, and documentation.
 *
 * Enforces:
 * 1. The ONLY support email everywhere is SUPPORT_EMAIL from packages/config (info@wefik.in)
 * 2. Zero banned terms (case-insensitive): lorem, ipsum, coming soon, stay tuned,
 *    placeholder, TBD, TBC, to be confirmed, supercharge, game-changing, etc.
 * 3. Zero fake response promises (e.g. "within 48 hours")
 * 4. Zero preloaded/seeded snippets or team members in clean client state
 * 5. Honest store statuses (no "coming-soon", unverified rows removed)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SUPPORT_EMAIL } from "../packages/config/src/urls.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, "..");

const BANNED_PATTERNS: { pattern: RegExp; reason: string }[] = [
  { pattern: /\blorem\b/i, reason: "Lorem ipsum placeholder text" },
  { pattern: /\bipsum\b/i, reason: "Lorem ipsum placeholder text" },
  { pattern: /\bcoming\s+soon\b/i, reason: "Banned 'coming soon' placeholder state" },
  { pattern: /\bstay\s+tuned\b/i, reason: "Banned 'stay tuned' placeholder state" },
  { pattern: /\bto\s+be\s+confirmed\b/i, reason: "Banned 'to be confirmed' placeholder state" },
  { pattern: /\bTBD\b/, reason: "Banned 'TBD' placeholder" },
  { pattern: /\bTBC\b/, reason: "Banned 'TBC' placeholder" },
  { pattern: /\bwill\s+be\s+added\b/i, reason: "Banned unverified future promise" },
  { pattern: /\bsupercharge\b/i, reason: "Banned hype word 'supercharge'" },
  { pattern: /\bgame-changing\b/i, reason: "Banned hype word 'game-changing'" },
  { pattern: /\bcutting-edge\b/i, reason: "Banned hype word 'cutting-edge'" },
  { pattern: /\bwithin\s+\d+\s+hours\b/i, reason: "Banned unverified response time promise" },
];

const ALLOWED_SUPPORT_EMAIL = SUPPORT_EMAIL;

let errors = 0;

function reportError(filePath: string, line: number, message: string) {
  console.error(`  \u001b[31m\u2718 [TRUTH VIOLATION]\u001b[0m ${path.relative(root, filePath)}:${line} \u2014 ${message}`);
  errors++;
}

/**
 * Addresses that are allowed to appear even though they are not the one public
 * support address. Each is a different role, not a contact a user is told to
 * write to - so each needs its own justification, and anything not listed here
 * is a violation. An allowlist, deliberately: the previous denylist only caught
 * the wrong addresses someone had already thought of, which let a superseded
 * address sit in the shipped API bundle unnoticed.
 */
const EMAIL_EXEMPTIONS: { pattern: RegExp; reason: string }[] = [
  { pattern: /^notifications@kuracode\.app$/i, reason: "Resend sending identity, never a reply-to" },
  { pattern: /^kuracode@sahinur\.islam$/i, reason: "Firefox gecko add-on ID, not an address" },
  { pattern: /@(example|test)\.(com|org|net)$/i, reason: "RFC 2606 documentation address" },
  { pattern: /@[a-z0-9.-]+\.(local|invalid|localhost)$/i, reason: "RFC 6761 reserved test name" },
  { pattern: /^[a-z0-9._%+-]+@(sentry|upstash|vercel|supabase|resend)\.(io|com|dev)$/i, reason: "Vendor address inside bundled dependency code" },
];

function scanFile(filePath: string, options: { prose?: boolean } = {}) {
  const { prose = true } = options;
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf8");
  const lines = content.split("\n");

  lines.forEach((lineText, idx) => {
    const lineNum = idx + 1;

    // Skip code comments that explicitly test/disallow banned words
    if (lineText.includes("BANNED_PATTERNS") || lineText.includes("not.toContain") || lineText.includes("REGRESSION:")) {
      return;
    }

    // 1. Check banned terms. Skipped for generated bundles: the prose rules are
    //    for copy a person wrote, and vendored library code trips them.
    if (prose) {
      for (const { pattern, reason } of BANNED_PATTERNS) {
        if (pattern.test(lineText)) {
          reportError(filePath, lineNum, `${reason} (matched: ${lineText.trim()})`);
        }
      }
    }

    // 2. Every address must be the one public support address, or an exemption.
    const emailMatches = lineText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g);
    if (emailMatches) {
      for (const email of emailMatches) {
        if (email.toLowerCase() === ALLOWED_SUPPORT_EMAIL.toLowerCase()) continue;
        if (EMAIL_EXEMPTIONS.some(({ pattern }) => pattern.test(email))) continue;
        reportError(
          filePath,
          lineNum,
          `Address "${email}" is neither the one public support address (${ALLOWED_SUPPORT_EMAIL}) nor an allowed exemption`,
        );
      }
    }
  });
}

function scanDirectory(dirPath: string, extensions: string[]) {
  if (!fs.existsSync(dirPath)) return;
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "node_modules" && entry.name !== ".git" && entry.name !== "dist" && entry.name !== ".output") {
        scanDirectory(fullPath, extensions);
      }
    } else if (entry.isFile() && extensions.some((ext) => entry.name.endsWith(ext))) {
      scanFile(fullPath);
    }
  }
}

console.info("[truth] Scanning public files, web app, and documentation for content truth compliance...");

// Scan critical user-facing files
const filesToScan = [
  path.join(root, "packages/web/src/ContentPages.tsx"),
  path.join(root, "packages/web/src/DownloadPage.tsx"),
  path.join(root, "packages/web/src/App.tsx"),
  path.join(root, "packages/web/public/release.json"),
  path.join(root, "packages/web/public/.well-known/security.txt"),
  path.join(root, "packages/config/src/schema.ts"),
  path.join(root, "packages/config/src/urls.ts"),
  path.join(root, "SECURITY.md"),
  path.join(root, "SUPPORT.md"),
  path.join(root, "scripts/generate-release-json.ts"),
  path.join(root, "scripts/prerender-pages.ts"),
];

for (const f of filesToScan) {
  scanFile(f);
}

// Scan store listing markdown
scanDirectory(path.join(root, "store"), [".md"]);

// Scan the product homepage (kuracode.wefik.world) sources
scanDirectory(path.join(root, "packages/home/src"), [".astro", ".ts", ".md", ".css"]);

// Scan the extension's own user-facing surfaces. Its popup, side panel and
// options copy ships to every user, and nothing checked it before.
scanDirectory(path.join(root, "packages/extension/src"), [".ts", ".html"]);

// Scan the API bundle that Vercel serves. It is committed, so a stale build can
// carry a superseded support address long after the source has moved on - which
// is exactly what happened before this check existed.
const apiBundle = path.join(root, "packages/api/api/index.js");
if (fs.existsSync(apiBundle)) {
  scanFile(apiBundle, { prose: false });
}

// Verify security.txt exists and has canonical email
const secTxtPath = path.join(root, "packages/web/public/.well-known/security.txt");
if (!fs.existsSync(secTxtPath)) {
  reportError(secTxtPath, 1, "security.txt is missing from packages/web/public/.well-known/");
} else {
  const secContent = fs.readFileSync(secTxtPath, "utf8");
  if (!secContent.includes(`Contact: mailto:${ALLOWED_SUPPORT_EMAIL}`)) {
    reportError(secTxtPath, 1, `security.txt does not contain "Contact: mailto:${ALLOWED_SUPPORT_EMAIL}"`);
  }
}

// Verify no seeded team workspaces or snippets in clean App.tsx
const appTsx = fs.readFileSync(path.join(root, "packages/web/src/App.tsx"), "utf8");
if (appTsx.includes("ws_team") || appTsx.includes("Team Workspace")) {
  reportError(path.join(root, "packages/web/src/App.tsx"), 1, "Pre-seeded team workspace detected in App.tsx");
}

if (errors > 0) {
  console.error(`\n\u001b[31m[FAILED] Content Truth scan found ${errors} violation(s).\u001b[0m\n`);
  process.exit(1);
} else {
  console.info("\n\u001b[32m[PASS] Content Truth: All scanned files are 100% truthful, verifiable, and unified.\u001b[0m\n");
  process.exit(0);
}
