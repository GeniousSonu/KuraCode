/** A snippet as a picture, in the colours of the current theme. For slides, chats and posts. */
import { type Token, highlightLines, languageName } from "@kuracode/config/highlight";

const MAX_LINES = 80;
const MAX_COLUMNS = 130;
const [SCALE, MARGIN, PAD, LINE, HEAD, FOOT] = [2, 28, 24, 21, 58, 34];

/** Very long lines end in an ellipsis. */
function cut(line: Token[]): Token[] {
  let room = MAX_COLUMNS;
  const kept = line.map((t) => {
    const text = t.text.slice(0, room);
    room -= text.length;
    return { ...t, text };
  });
  return line.reduce((n, t) => n + t.text.length, 0) > MAX_COLUMNS ? [...kept, { kind: "plain", text: "…" }] : kept;
}

export async function drawSnippet(snippet: { title: string; code: string; language: string }, themed: Element, tabSize: number): Promise<Blob> {
  const theme = getComputedStyle(themed);
  const colour = (name: string) => theme.getPropertyValue(`--${name}`).trim();
  const mono = `400 14px ${colour("mono")}`;
  const sans = (weight: number, size: number) => `${weight} ${size}px ${colour("sans")}`;
  await Promise.all([document.fonts.load(mono), document.fonts.load(sans(600, 15))]);

  const all = highlightLines(snippet.code.replace(/\s+$/, "").replace(/\t/g, " ".repeat(tabSize)), snippet.language);
  const lines = all.slice(0, MAX_LINES).map(cut);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  ctx.font = mono;
  const gutter = (String(lines.length).length + 2) * ctx.measureText("0").width;
  const widest = Math.max(...lines.map((l) => ctx.measureText(l.map((t) => t.text).join("")).width));
  const card = Math.max(480, Math.ceil(gutter + widest) + 2 * PAD);
  const height = HEAD + lines.length * LINE + FOOT;
  canvas.width = (card + 2 * MARGIN) * SCALE;
  canvas.height = (height + 2 * MARGIN) * SCALE;
  ctx.scale(SCALE, SCALE);

  ctx.fillStyle = colour("raised");
  ctx.fillRect(0, 0, card + 2 * MARGIN, height + 2 * MARGIN);
  ctx.beginPath();
  ctx.roundRect(MARGIN, MARGIN, card, height, 12);
  ctx.fillStyle = colour("code");
  ctx.fill();
  ctx.strokeStyle = colour("line-strong");
  ctx.stroke();

  const text = (value: string, x: number, y: number, font: string, fill: string, max?: number) => {
    ctx.font = font;
    ctx.fillStyle = fill;
    ctx.fillText(value, x, y, max);
  };
  const left = MARGIN + PAD;
  const label = languageName(snippet.language);
  ctx.font = sans(500, 12.5);
  const labelWidth = ctx.measureText(label).width;
  text(label, MARGIN + card - PAD - labelWidth, MARGIN + 34, sans(500, 12.5), colour("text-3"));
  let title = snippet.title;
  ctx.font = sans(600, 15);
  const room = card - 2 * PAD - labelWidth - 20;
  while (title.length > 1 && ctx.measureText(title).width > room) title = `${title.replace(/…$/, "").slice(0, -1)}…`;
  text(title, left, MARGIN + 34, sans(600, 15), colour("text"));

  lines.forEach((tokens, i) => {
    const y = MARGIN + HEAD + i * LINE + 14;
    text(String(i + 1).padStart(String(lines.length).length), left, y, mono, colour("text-3"));
    let x = left + gutter;
    for (const t of tokens) {
      text(t.text, x, y, mono, colour(t.kind === "plain" ? "text" : `t-${t.kind}`));
      x += ctx.measureText(t.text).width;
    }
  });
  const foot = MARGIN + height - 13;
  if (all.length > lines.length) text(`${all.length - lines.length} more lines`, left, foot, sans(400, 12), colour("text-3"));
  ctx.font = sans(600, 12);
  text("KuraCode", MARGIN + card - PAD - ctx.measureText("KuraCode").width, foot, sans(600, 12), colour("brand"));
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("This snippet is too large for a picture."))), "image/png"));
}
