import { memo, type CSSProperties } from "react";
import { highlight, highlightLines, languageName, normalizeLanguage, type Token } from "@kuracode/config/highlight";
import { mark } from "./search.ts";

/** Past this, one element per line costs more than it helps. The code is still complete. */
const MAX_LINES = 5_000;

const DOTS: Record<string, string> = {
  javascript: "#f1e05a", typescript: "#4c8dd6", python: "#4b8bbe", go: "#22b8d6", rust: "#dea584", java: "#c2873a", kotlin: "#a97bff", swift: "#f05138", c: "#8a8f98", cpp: "#f34b7d",
  csharp: "#3aa655", php: "#7a86c4", ruby: "#d0463b", html: "#e34c26", css: "#8a63d2", scss: "#c6538c", sql: "#e08e45", bash: "#7ac943", powershell: "#2f7fd1", json: "#9aa4b2",
  yaml: "#d05b5b", toml: "#b06a3b", dockerfile: "#3b8eea", markdown: "#7c8896", graphql: "#e10098", lua: "#5a67d8", ini: "#9aa4b2", plaintext: "#7c8896",
};

export function Language({ id }: { id: string }) {
  return (
    <span className="k-lang">
      <i className="k-dot" style={{ background: DOTS[normalizeLanguage(id)] ?? "#7c8896" }} aria-hidden="true" />
      {languageName(id)}
    </span>
  );
}

const Tokens = ({ tokens }: { tokens: Token[] }) => tokens.map((t, i) => (t.kind === "plain" ? t.text : <span key={i} className={`t-${t.kind}`}>{t.text}</span>));

/** One highlighted line for lists. With search words, shows where they matched instead of syntax. */
export const CodeLine = memo(function CodeLine({ code, language, words }: { code: string; language: string; words: string[] }) {
  const line = code.slice(0, 220);
  if (words.some((w) => line.toLowerCase().includes(w))) return <Marked text={line} words={words} />;
  return <Tokens tokens={highlight(line, language)} />;
});

export const Marked = ({ text, words }: { text: string; words: string[] }) => mark(text, words).map((p, i) => (p.hit ? <mark key={i}>{p.text}</mark> : p.text));

export const CodeView = memo(function CodeView({ code, language, wrap = false, lineNumbers = true, tabSize = 2, label }: { code: string; language: string; wrap?: boolean; lineNumbers?: boolean; tabSize?: number; label?: string }) {
  const lines = highlightLines(code.replace(/\n$/, ""), language);
  const byLine = lines.length <= MAX_LINES;
  const digits = String(lines.length).length;
  return (
    <pre className="k-code" data-wrap={wrap} data-numbers={lineNumbers && byLine} style={{ tabSize, "--digits": digits } as CSSProperties} tabIndex={0} aria-label={label ?? `${languageName(language)} code`}>
      <code>
        {byLine
          ? lines.map((tokens, i) => (
              // Numbers come from CSS, so selecting and copying never picks them up.
              <span key={i} className="k-line">
                <Tokens tokens={tokens} />
                {"\n"}
              </span>
            ))
          : code}
      </code>
    </pre>
  );
});
