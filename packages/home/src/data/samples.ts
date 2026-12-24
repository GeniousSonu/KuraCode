/**
 * The home page's examples. What the page says about them is worked out here by the product's own
 * code (clean-up, language, title, credential check, links), so it can't differ from what KuraCode does.
 */
import { highlightLines, languageName } from "@kuracode/config/highlight";
import { containsSecrets } from "@kuracode/config/secret-scanner";
import { encodeShare } from "@kuracode/config/share-link";
import { DOTS, guessLanguage, guessTitle } from "@kuracode/ui/text";
import { cleanCode } from "../../../extension/src/shared/cleaner.ts";

const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Highlighted code as HTML, one entry per line. */
export const paint = (code: string, language: string): string[] =>
  highlightLines(code, language).map((line) => line.map((t) => (t.kind === "plain" ? escape(t.text) : `<span class="t-${t.kind}">${escape(t.text)}</span>`)).join(""));

export const languageOf = (id: string) => ({ name: languageName(id), dot: DOTS[id] ?? DOTS.plaintext });

export interface Sample {
  site: string;
  path: string;
  before: string;
  title: string;
  code: string;
  language: string;
  secret: boolean;
  /** What the clean-up takes out of each line, and the highlighted rest. */
  lines: { noise: string; html: string }[];
  removed: string;
  link: string | null;
}

async function sample(site: string, path: string, before: string, raw: string): Promise<Sample> {
  const code = cleanCode(raw);
  const language = guessLanguage(code);
  const title = guessTitle(code, language);
  const secret = containsSecrets(code);
  const kept = code.split("\n");
  const html = paint(code, language);
  const lines = raw.split("\n").map((line, i) => {
    if (!line.endsWith(kept[i])) throw new Error(`The clean-up changed more than the start of "${line}"`);
    return { noise: line.slice(0, line.length - kept[i].length), html: html[i] };
  });
  const noisy = lines.filter((l) => l.noise);
  const removed = noisy.length ? `${noisy.length} ${/^\d/.test(noisy[0].noise) ? "line numbers" : "prompts"} removed` : "";
  return { site, path, before, title, code, language, secret, lines, removed, link: secret ? null : `/s#${await encodeShare({ title, code, language, sourceUrl: `https://${site}${path}` })}` };
}

/** Made up. A password in an address, because the check of the built site (scripts/verify-client-secrets.ts) rightly stops at tokens. */
const DATABASE = `postgres://${["shop", "correct-horse"].join(":")}@db.example.com/shop`;

export const SAMPLES = [
  await sample("docs.example.com", "/deploy", "Copied by hand, this brings its prompts along.", "$ docker compose pull\n$ docker compose up -d --remove-orphans\n$ docker image prune -f"),
  await sample("blog.example.org", "/slugs", "Copied by hand, this brings its line numbers along.", '1  from functools import lru_cache\n2\n3  @lru_cache(maxsize=256)\n4  def slug(text: str) -> str:\n5      words = text.lower().split()\n6      return "-".join(words)'),
  await sample("wiki.example.com", "/backups", "This one holds a password.", `export DATABASE_URL=${DATABASE}\npg_dump "$DATABASE_URL" > shop.sql`),
];

// The page says this about them. If the product changes its mind, the build stops instead of telling a lie.
const [shell, python, password] = SAMPLES;
if (!shell.removed.includes("prompts") || !python.removed.includes("line numbers") || !password.secret || shell.secret || python.secret) throw new Error("The home page's samples no longer show what the text around them says");
