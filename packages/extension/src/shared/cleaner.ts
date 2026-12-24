/**
 * Cleaning engine — implements CLEAN-1..CLEAN-5.
 * Smart cleanup of copied web code: strip line numbers/gutter text, strip
 * terminal prompts (with an option to keep them), and preserve indentation.
 */
export interface CleanOptions {
  /** Keep terminal prompts like `$`, `>`, `PS C:\>` (default false). */
  keepPrompts?: boolean;
}

// `$ ` and PowerShell prompts are unambiguous. `>` and `%` double as Markdown quotes and
// LaTeX/MATLAB comments, so they are stripped only inside a real terminal session. `#` is
// never treated as a prompt: Python, shell, YAML and Ruby comments are far more common
// than root prompts, and stripping them silently rewrote captured code.
const DOLLAR_PROMPT_RE = /^\s*\$\s+/;
const SESSION_PROMPT_RE = /^\s*(?:>|%)\s+/;
const PS_PROMPT_RE = /^\s*PS\s+[A-Za-z]:[^\n]*>\s*/;

function detectGutter(lines: string[]): boolean {
  // If a majority of non-empty lines start with a gutter pattern
  // (digits followed by whitespace / colon / pipe), assume line numbers.
  const nonEmpty = lines.filter((l) => l.trim().length > 0);
  if (nonEmpty.length < 2) return false;
  // An empty line of code is a number with nothing after it. It counts, or every blank line would break the row.
  const numbered = nonEmpty.map((l) => /^\s*(\d+)(?!\d)\s*[.:|]?\s*(\S?)/.exec(l)).filter((m) => m !== null);
  if (numbered.length / nonEmpty.length < 0.6) return false;
  // Numbers alone are a column of data, not a gutter.
  if (numbered.filter((m) => m[2]).length < numbered.length / 2) return false;
  // Real gutters count up by one; CSV rows, logs and numeric data don't.
  const numbers = numbered.map((m) => Number(m[1]));
  let steps = 0;
  for (let i = 1; i < numbers.length; i++) if (numbers[i] === numbers[i - 1] + 1) steps++;
  return steps / (numbers.length - 1) >= 0.8;
}

/** Strip leading line numbers / gutter text while preserving code indentation (CLEAN-1). */
export function stripLineNumbers(code: string): string {
  const lines = code.split("\n");
  if (!detectGutter(lines)) return code;
  const rows = lines.map((line) => /^\s*\d+[.:|]?([ \t]*)(.*)$/.exec(line));
  // The narrowest gap between number and code belongs to the gutter. Whatever is wider is indentation.
  const gap = rows.reduce((least, m) => (m?.[2] ? Math.min(least, m[1].length) : least), Infinity);
  return rows.map((m, i) => (m ? m[1].slice(gap) + m[2] : lines[i].trimEnd())).join("\n");
}

/**
 * Robust DOM text extraction that converts <br>, <tr>, <div>, <p> to newlines
 * and preserves exact whitespace and indentation.
 */
export function extractCodeText(el: HTMLElement): string {
  if (typeof document === "undefined") {
    return el.textContent || "";
  }
  const clone = el.cloneNode(true) as HTMLElement;
  clone.querySelectorAll("[data-kuracode-ui], script, style").forEach((n) => n.remove());

  clone.querySelectorAll("br").forEach((br) => {
    br.replaceWith(document.createTextNode("\n"));
  });

  clone.querySelectorAll("tr").forEach((tr) => {
    tr.after(document.createTextNode("\n"));
  });

  clone.querySelectorAll("div, p, li").forEach((block) => {
    block.after(document.createTextNode("\n"));
  });

  const raw = clone.innerText || clone.textContent || "";
  return raw;
}

/** Remove terminal prompts, preserving everything else (CLEAN-2). */
export function stripPrompts(code: string): string {
  const lines = code.split("\n");
  const isSession = lines.some((l) => DOLLAR_PROMPT_RE.test(l) || PS_PROMPT_RE.test(l));
  return lines
    .map((line) => {
      const out = line.replace(PS_PROMPT_RE, "").replace(DOLLAR_PROMPT_RE, "");
      return isSession ? out.replace(SESSION_PROMPT_RE, "") : out;
    })
    .join("\n");
}

/**
 * Clean captured code. Preserves indentation and tabs/spaces (CLEAN-3).
 */
export function cleanCode(raw: string, options: CleanOptions = {}): string {
  let code = raw.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  code = stripLineNumbers(code);
  if (!options.keepPrompts) {
    code = stripPrompts(code);
  }
  // Collapse trailing blank lines but keep leading/structure otherwise.
  code = code
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[\t ]+$/gm, "")
    .trimEnd();
  return code;
}

/** Find the nearest preceding heading on the page (used for CTX-2). */
export function nearestHeading(el: Element | null): string | undefined {
  if (!el) return undefined;
  const headings = Array.from(document.querySelectorAll("h1,h2,h3,h4,h5,h6"));
  let best: Element | null = null;
  for (const h of headings) {
    try {
      // True when `el` follows `h` in document order, i.e. `h` comes before it.
      if (el.compareDocumentPosition(h) & Node.DOCUMENT_POSITION_PRECEDING) {
        if (best === null || (best.compareDocumentPosition(h) & Node.DOCUMENT_POSITION_FOLLOWING)) {
          best = h;
        }
      }
    } catch {
      // ignore
    }
  }
  return best?.textContent?.trim().slice(0, 200) || undefined;
}
