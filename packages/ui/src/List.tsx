import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { languageName } from "@kuracode/config/highlight";
import { CodeLine, Language, Marked } from "./code.tsx";
import { useUi } from "./context.ts";
import { Icon } from "./icons.tsx";
import { IconButton } from "./parts.tsx";
import { previewLine } from "./search.ts";
import { fullTime, timeAgo } from "./text.ts";
import type { Snippet } from "./types.ts";

const OVERSCAN = 6;

/** Draws only the rows in sight, so ten thousand snippets scroll like ten. Every row has the same height. */
export function List({ items, words, selectedId, checked, rowHeight, onOpen, onCheck }: { items: Snippet[]; words: string[]; selectedId: string | null; checked: Set<string>; rowHeight: number; onOpen: (s: Snippet) => void; onCheck: (s: Snippet, range: boolean) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ top: 0, height: 800 });
  const selected = items.findIndex((s) => s.id === selectedId);

  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => setView({ top: el.scrollTop, height: el.clientHeight });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  // Keep the selected row in sight when it changes from the keyboard.
  useEffect(() => {
    const el = box.current!;
    if (selected < 0) return;
    const top = selected * rowHeight;
    if (top < el.scrollTop) el.scrollTop = top;
    else if (top + rowHeight > el.scrollTop + el.clientHeight) el.scrollTop = top + rowHeight - el.clientHeight;
  }, [selected, rowHeight]);

  const first = Math.max(0, Math.floor(view.top / rowHeight) - OVERSCAN);
  const last = Math.min(items.length, Math.ceil((view.top + view.height) / rowHeight) + OVERSCAN);
  return (
    <div className="k-list" ref={box} onScroll={(e) => setView({ top: e.currentTarget.scrollTop, height: e.currentTarget.clientHeight })}>
      <ul aria-label="Snippets" style={{ height: items.length * rowHeight }}>
        {items.slice(first, last).map((s, i) => (
          <Row
            key={s.id}
            snippet={s}
            words={words}
            top={(first + i) * rowHeight}
            height={rowHeight}
            position={first + i + 1}
            total={items.length}
            selected={s.id === selectedId}
            focusable={s.id === selectedId || (selected < 0 && first + i === 0)}
            checked={checked.has(s.id)}
            choosing={checked.size > 0}
            onOpen={onOpen}
            onCheck={onCheck}
          />
        ))}
      </ul>
    </div>
  );
}

function Row({ snippet: s, words, top, height, position, total, selected, focusable, checked, choosing, onOpen, onCheck }: { snippet: Snippet; words: string[]; top: number; height: number; position: number; total: number; selected: boolean; focusable: boolean; checked: boolean; choosing: boolean; onOpen: (s: Snippet) => void; onCheck: (s: Snippet, range: boolean) => void }) {
  const { copy } = useUi();
  const [copied, setCopied] = useState(false);
  const click = (e: MouseEvent) => {
    if (e.shiftKey || e.metaKey || e.ctrlKey) onCheck(s, e.shiftKey);
    else if (choosing) onCheck(s, false);
    else onOpen(s);
  };
  return (
    <li className="k-row" data-selected={selected || undefined} data-checked={checked || undefined} style={{ transform: `translateY(${top}px)`, height }} aria-setsize={total} aria-posinset={position}>
      <button type="button" className="k-row-main" data-row={s.id} tabIndex={focusable ? 0 : -1} aria-current={selected || undefined} onClick={click}>
        <span className="k-row-title">
          {checked && <span className="k-row-check"><Icon name="check" size={12} /></span>}
          {s.pinned && <span className="k-row-pin"><Icon name="pin" size={12} /><span className="k-sr">Pinned. </span></span>}
          <span className="k-row-name"><Marked text={s.title} words={words} /></span>
        </span>
        <span className="k-row-code" aria-hidden="true"><CodeLine code={previewLine(s, words)} language={s.language} words={words} /></span>
        <span className="k-row-meta">
          <Language id={s.language} />
          {s.domain && <span className="k-row-source">{s.domain}</span>}
          {s.localOnly && <span className="k-row-local"><Icon name="lock" size={11} />{s.localOnly === "secret" ? "Kept on this device" : "Not synced"}</span>}
        </span>
      </button>
      <span className="k-row-side">
        <time dateTime={s.updatedAt > 1e11 ? new Date(s.updatedAt).toISOString() : undefined} title={fullTime(s.updatedAt)}>{timeAgo(s.deletedAt ?? s.updatedAt)}</time>
        <IconButton
          icon={copied ? "check" : "copy"}
          label={`Copy ${s.title || languageName(s.language)}`}
          className={copied ? "k-done" : ""}
          tabIndex={focusable ? 0 : -1}
          onClick={() => {
            void copy(s.code).then(setCopied);
            setTimeout(() => setCopied(false), 1400);
          }}
        />
      </span>
    </li>
  );
}
