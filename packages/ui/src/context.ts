import { createContext, useContext, useSyncExternalStore } from "react";
import type { LibraryHost, LibraryState, Snippet, SnippetDraft, Workspace } from "./types.ts";

export type DialogState =
  | { kind: "compose"; draft?: SnippetDraft }
  | { kind: "share"; snippet: Snippet }
  | { kind: "members"; workspace: Workspace }
  | { kind: "join"; code?: string }
  | { kind: "workspace"; rename?: Workspace }
  | { kind: "account" }
  | { kind: "signout" }
  | { kind: "settings" }
  | { kind: "shortcuts" }
  | { kind: "palette" }
  | { kind: "import"; files?: File[] }
  | { kind: "export"; snippets: Snippet[]; name: string }
  | { kind: "move"; snippets: Snippet[] }
  | { kind: "tag"; snippets: Snippet[] }
  | { kind: "confirm"; title: string; body: string; action: string; run: () => void | Promise<void> };

/** What every part of the UI can use. Actions report their own success and failure. */
export interface Ui {
  host: LibraryHost;
  state: LibraryState;
  open: (dialog: DialogState | null) => void;
  notify: (message: string, action?: { label: string; run: () => void }) => void;
  /** Runs something that can fail and says so in words when it does. */
  attempt: (work: () => Promise<unknown>, done?: string) => Promise<boolean>;
  copy: (text: string, what?: string) => Promise<boolean>;
  trash: (snippets: Snippet[]) => void;
  deleteForever: (snippets: Snippet[]) => void;
  /** Shows a snippet, switching workspace and view when needed. */
  reveal: (snippet: Snippet) => void;
}

export const UiContext = createContext<Ui | null>(null);
export function useUi(): Ui {
  const ui = useContext(UiContext);
  if (!ui) throw new Error("useUi needs <LibraryApp>");
  return ui;
}

export const useLibrary = (host: LibraryHost): LibraryState => useSyncExternalStore(host.subscribe, host.getState);

export const activeWorkspace = (state: LibraryState): Workspace => state.workspaces.find((w) => w.id === state.activeWorkspaceId) ?? state.workspaces.find((w) => w.isPersonal) ?? state.workspaces[0];
export const canEdit = (state: LibraryState, workspaceId: string): boolean => state.workspaces.find((w) => w.id === workspaceId)?.role !== "viewer";

/** An error as a sentence a person can act on. */
export function explain(err: unknown): string {
  if (err instanceof TypeError || (err instanceof DOMException && (err.name === "TimeoutError" || err.name === "AbortError"))) return "Can't reach KuraCode. Check your connection and try again.";
  return err instanceof Error && err.message ? err.message : "Something went wrong. Try again.";
}
