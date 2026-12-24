import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { LANGUAGES, languageName } from "@kuracode/config/highlight";
import { safeHttpUrl } from "@kuracode/config/share-link";
import { CodeView } from "./code.tsx";
import { canEdit, useUi } from "./context.ts";
import { keepEdit } from "./drafts.ts";
import { Icon } from "./icons.tsx";
import { Button, GrowingText, IconButton, Menu, Notice } from "./parts.tsx";
import { count, fullTime, guessTitle, linkToCode, parseTags, slug } from "./text.ts";
import { extensionFor, toMarkdown, withSource } from "./transfer.ts";
import type { Snippet } from "./types.ts";

const NOT_SYNCED = {
  secret: "This looks like it holds a password or key, so it stays on this device and is never uploaded or synced.",
  code_too_large: "Too long to sync: the limit is 256 KB per snippet. It stays on this device.",
  limit_reached: "Your account has reached its snippet limit, so this one stays on this device. Delete some you don't need, then try again.",
  read_only: "You can only view this workspace, so this change stays on this device.",
} as const;

export function Detail({ snippet: s, onBack, editing, setEditing }: { snippet: Snippet; onBack?: () => void; editing: boolean; setEditing: (on: boolean) => void }) {
  const { host, state, open, copy, trash, deleteForever, attempt, reveal } = useUi();
  const { prefs } = state;
  const [title, setTitle] = useState(s.title);
  const [note, setNote] = useState(s.note);
  const [code, setCode] = useState(s.code);
  const [copied, setCopied] = useState(false);
  // Another device may change the open snippet. Take its version unless this field is being typed in.
  useEffect(() => setTitle(s.title), [s.id, s.title]);
  useEffect(() => setNote(s.note), [s.id, s.note]);
  useEffect(() => {
    if (!editing) setCode(s.code);
  }, [s.id, s.code, editing]);

  const trashed = s.deletedAt !== null;
  const readOnly = trashed || !canEdit(state, s.workspaceId);
  const save = (patch: Parameters<typeof host.updateSnippet>[1]) => attempt(() => host.updateSnippet(s.id, patch));
  const saveCode = async () => {
    if (!code.trim()) return;
    if (code === s.code || (await save({ code }))) setEditing(false);
  };
  // Opening another snippet or closing the popup in the middle of an edit keeps the edit. Only Cancel drops it.
  const unsaved = useRef<string | null>(null);
  unsaved.current = editing && code !== s.code && code.trim() ? code : null;
  useEffect(() => {
    const closing = () => unsaved.current !== null && keepEdit(s.id, unsaved.current);
    addEventListener("pagehide", closing);
    return () => {
      removeEventListener("pagehide", closing);
      if (unsaved.current !== null) void save({ code: unsaved.current });
    };
  }, []);
  const cancel = () => {
    if (code === s.code) return setEditing(false);
    open({ kind: "confirm", title: "Discard your changes?", body: "The code goes back to the last saved version.", action: "Discard changes", run: () => { setCode(s.code); setEditing(false); } });
  };
  const copyCode = async () => {
    if (!(await copy(s.code))) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };
  const lines = s.code.replace(/\n$/, "").split("\n").length;
  const source = safeHttpUrl(s.sourceUrl);
  const daysLeft = trashed ? Math.max(0, prefs.trashDays - Math.floor((Date.now() - s.deletedAt!) / 86_400_000)) : 0;

  return (
    <article className="k-detail" aria-label={s.title}>
      <div className="k-toolbar">
        {onBack && <IconButton icon="back" label="Back to the list" onClick={onBack} />}
        <span className="k-toolbar-space" />
        {editing ? (
          <>
            <Button variant="ghost" onClick={cancel}>Cancel</Button>
            <Button variant="primary" icon="check" onClick={() => void saveCode()} disabled={!code.trim()}>Save</Button>
          </>
        ) : trashed ? (
          <>
            <Button icon="restore" onClick={() => void attempt(() => host.restoreSnippets([s.id]), "Restored")}>Restore</Button>
            <Button variant="danger" icon="trash" onClick={() => deleteForever([s])}>Delete forever</Button>
          </>
        ) : (
          <>
            {!readOnly && <IconButton icon="pin" label={s.pinned ? "Unpin" : "Pin to the top"} hint="P" aria-pressed={s.pinned} onClick={() => void save({ pinned: !s.pinned })} />}
            {!readOnly && <IconButton icon="edit" label="Edit code" hint="E" onClick={() => setEditing(true)} />}
            <IconButton icon="share" label="Share" hint="S" onClick={() => open({ kind: "share", snippet: s })} />
            <Menu
              label="More actions"
              align="end"
              className="k-menu-icononly"
              button={<Icon name="more" />}
              items={[
                source && { label: "Copy with source", icon: "copy", onSelect: () => void copy(withSource(s)) },
                { label: "Copy as Markdown", icon: "copy", onSelect: () => void copy(toMarkdown(s)) },
                { label: "Download as file", icon: "download", onSelect: () => host.downloadFile(s.language === "dockerfile" ? "Dockerfile" : `${slug(s.title)}.${extensionFor(s.language)}`, s.code, "text/plain") },
                "line",
                !readOnly && {
                  label: "Duplicate", icon: "plus",
                  onSelect: () => void attempt(async () => {
                    const { code, language, tags, note, domain, sourceUrl, pageTitle, heading, origin, workspaceId } = s;
                    const [made] = await host.addSnippets([{ code, language, tags, note, domain, sourceUrl, pageTitle, heading, origin, workspaceId, title: `${s.title} copy` }]);
                    reveal(made);
                  }),
                },
                state.workspaces.some((w) => w.id !== s.workspaceId && !w.deletedAt && w.role !== "viewer") && { label: "Move or copy to…", icon: "folder", onSelect: () => open({ kind: "move", snippets: [s] }) },
                !readOnly && "line",
                !readOnly && { label: "Move to trash", icon: "trash", hint: "Del", danger: true, onSelect: () => trash([s]) },
              ]}
            />
            <Button variant="primary" className="k-copy" icon={copied ? "check" : "copy"} onClick={() => void copyCode()}>{copied ? "Copied" : "Copy"}</Button>
          </>
        )}
      </div>

      <div className="k-detail-scroll">
        {trashed && <Notice icon="trash">In the trash. {daysLeft > 0 ? `It is deleted for good in ${count(daysLeft, "day")}.` : "It is deleted for good the next time KuraCode opens."}</Notice>}
        {s.localOnly && !trashed && (
          <Notice icon="lock" action={s.localOnly !== "secret" && <Button onClick={() => void attempt(() => host.retryUpload([s.id]))}>Try again</Button>}>{NOT_SYNCED[s.localOnly]}</Notice>
        )}
        <h1 className="k-title">
          {readOnly ? s.title : <GrowingText label="Title" singleLine className="k-title-input" value={title} maxLength={300} placeholder="Untitled snippet" onChange={setTitle} onCommit={() => title.trim() !== s.title && void save({ title: title.trim() || guessTitle(s.code, s.language) })} />}
        </h1>
        <p className="k-origin">
          {source ? <a href={linkToCode(source, s.code)} target="_blank" rel="noopener noreferrer" title={s.pageTitle || source}>{s.domain || source}<Icon name="external" size={12} /></a> : s.domain && <span>{s.domain}</span>}
          {s.heading && <span className="k-origin-heading">{s.heading}</span>}
          {s.licenseHint && <span>{s.licenseHint}</span>}
          <span title={`Saved ${fullTime(s.createdAt)}`}>{s.updatedAt - s.createdAt > 60_000 ? "Edited" : "Saved"} {fullTime(s.updatedAt) || "a while ago"}</span>
        </p>
        <Tags snippet={s} readOnly={readOnly} onChange={(tags) => void save({ tags })} />

        <section className="k-codebox" aria-label="Code">
          <div className="k-codebar">
            {readOnly ? <span>{languageName(s.language)}</span> : (
              <select aria-label="Language" value={LANGUAGES.includes(s.language) ? s.language : "plaintext"} onChange={(e) => void save({ language: e.target.value })}>
                {LANGUAGES.map((l) => <option key={l} value={l}>{languageName(l)}</option>)}
              </select>
            )}
            <span className="k-muted">{count(lines, "line")}</span>
            <span className="k-toolbar-space" />
            <IconButton icon="numbers" label="Line numbers" aria-pressed={prefs.lineNumbers} onClick={() => host.setPrefs({ lineNumbers: !prefs.lineNumbers })} />
            <IconButton icon="wrap" label="Wrap long lines" aria-pressed={prefs.wrap} onClick={() => host.setPrefs({ wrap: !prefs.wrap })} />
          </div>
          {editing ? (
            <CodeEditor value={code} tabSize={prefs.tabSize} onChange={setCode} onSave={() => void saveCode()} onCancel={cancel} rows={Math.min(40, Math.max(10, code.split("\n").length + 1))} />
          ) : (
            <CodeView code={s.code} language={s.language} wrap={prefs.wrap} lineNumbers={prefs.lineNumbers} tabSize={prefs.tabSize} label={`Code of ${s.title}`} />
          )}
        </section>

        {(!readOnly || s.note) && (
          <section className="k-note">
            <h2>Note</h2>
            {readOnly ? <p>{s.note}</p> : <GrowingText label="Note" value={note} maxLength={10_000} placeholder="Why you kept this, or how to use it" onChange={setNote} onCommit={() => note !== s.note && void save({ note })} />}
          </section>
        )}
      </div>
    </article>
  );
}

/** A plain textarea that behaves like an editor where it matters: Tab indents, Ctrl+Enter saves, Escape leaves. */
export function CodeEditor({ value, tabSize, onChange, onSave, onCancel, rows, autoFocus = true }: { value: string; tabSize: number; onChange: (v: string) => void; onSave: () => void; onCancel?: () => void; rows: number; autoFocus?: boolean }) {
  const [tabLeaves, setTabLeaves] = useState(false);
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      onSave();
    } else if (e.key === "Escape") {
      // First Escape lets Tab move on again, so the keyboard never gets stuck in here.
      if (!onCancel || !tabLeaves) {
        if (!tabLeaves) e.preventDefault();
        setTabLeaves(true);
      }
      if (onCancel) {
        e.preventDefault();
        e.stopPropagation();
        onCancel();
      }
    } else if (e.key === "Tab" && !tabLeaves && !e.shiftKey) {
      e.preventDefault();
      const indent = /\n\t/.test(value) ? "\t" : " ".repeat(tabSize);
      const { selectionStart: from, selectionEnd: to } = el;
      onChange(value.slice(0, from) + indent + value.slice(to));
      requestAnimationFrame(() => el.setSelectionRange(from + indent.length, from + indent.length));
    }
  };
  return (
    <textarea
      className="k-editor" aria-label="Code" spellCheck={false} autoCapitalize="off" autoCorrect="off" data-autofocus={autoFocus || undefined} rows={rows} style={{ tabSize }} value={value}
      ref={(el) => { if (el && autoFocus && !el.dataset.ready) { el.dataset.ready = "1"; el.focus({ preventScroll: true }); } }}
      placeholder="Paste or type your code" onChange={(e) => onChange(e.target.value)} onKeyDown={onKeyDown} onFocus={() => setTabLeaves(false)}
    />
  );
}

export function Tags({ snippet, readOnly, onChange }: { snippet: Pick<Snippet, "tags">; readOnly?: boolean; onChange: (tags: string[]) => void }) {
  const { state } = useUi();
  const [text, setText] = useState("");
  const { tags } = snippet;
  const listId = useId();
  const add = (typed = text) => {
    const next = [...new Set([...tags, ...parseTags(typed)])];
    if (next.length !== tags.length) onChange(next.slice(0, 30));
    setText("");
  };
  if (readOnly && tags.length === 0) return null;
  const known = readOnly ? [] : [...new Set(state.snippets.flatMap((s) => s.tags))].filter((t) => !tags.includes(t)).slice(0, 200);
  return (
    <div className="k-tags">
      {tags.map((t) => (
        <span key={t} className="k-tag">
          {t}
          {!readOnly && <button type="button" aria-label={`Remove tag ${t}`} title="Remove" onClick={() => onChange(tags.filter((x) => x !== t))}><Icon name="close" size={10} /></button>}
        </span>
      ))}
      {!readOnly && (
        <>
          <input
            className="k-tag-input" list={listId} aria-label="Add a tag" placeholder={tags.length ? "Add tag" : "Add tags"} value={text} size={Math.max(8, text.length + 1)}
            onChange={(e) => {
              // Browsers report a suggestion somebody picked as a replacement or as a bare event, not as typing.
              const { inputType } = e.nativeEvent as InputEvent;
              if (!inputType || inputType === "insertReplacementText") add(e.target.value);
              else setText(e.target.value);
            }}
            onBlur={() => add()}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) add(); // and on to whatever saves
              else if (e.key === "Enter" || e.key === "," || (e.key === " " && text.trim())) { e.preventDefault(); add(); }
              else if (e.key === "Backspace" && !text && tags.length) onChange(tags.slice(0, -1));
              else if (e.key === "Escape") { e.stopPropagation(); setText(""); e.currentTarget.blur(); }
            }}
          />
          <datalist id={listId}>{known.map((t) => <option key={t} value={t} />)}</datalist>
        </>
      )}
    </div>
  );
}
