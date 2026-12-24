/** What the extension's parts say to each other. */
import type { SnippetDraft } from "@kuracode/ui/types";

/** To the background worker. Content scripts run inside web pages, so they never touch the library themselves. */
export type WorkerMessage =
  | { kind: "kuracode:save"; draft: SnippetDraft }
  | { kind: "kuracode:sync" }
  | { kind: "kuracode:sign-in" };

export type SaveAnswer = { result: "saved" | "duplicate"; workspace: string } | { error: string };

/** To the content script on a page. */
export type PageMessage =
  | { kind: "kuracode:capture-selection" }
  | { kind: "kuracode:insert"; text: string }
  | { kind: "kuracode:site-toggled" };

export const tellWorker = <T>(message: WorkerMessage): Promise<T> => chrome.runtime.sendMessage(message);
