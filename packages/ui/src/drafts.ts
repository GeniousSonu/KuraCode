/**
 * What was typed but not saved when a page closed. A popup closes on any click outside it, and
 * nothing asynchronous finishes any more by then, so this is the one thing kept in localStorage.
 */
import type { SnippetDraft } from "./types.ts";

const NEW = "kura:draft";
export const EDIT = "kura:edit";

function read<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}
function write(key: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // full or blocked: the page still works, it just can't remember this
  }
}

/** A new snippet that isn't finished. */
export const draft = { get: () => read<SnippetDraft>(NEW), set: (d: SnippetDraft | null) => write(NEW, d) };

/** Changed code of a snippet that was open for editing. Taken once, by the next page that opens. */
export const keepEdit = (id: string, code: string): void => write(EDIT, { id, code });
export function takeEdit(): { id: string; code: string } | null {
  const edit = read<{ id: string; code: string }>(EDIT);
  if (edit) write(EDIT, null);
  return edit?.id && edit.code ? edit : null;
}

export function forgetDrafts(): void {
  write(NEW, null);
  write(EDIT, null);
}
