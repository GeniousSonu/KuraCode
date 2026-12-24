import { useEffect, useState } from "react";
import { Button, Notice } from "@kuracode/ui";
import { tellWorker } from "../shared/messages.ts";
import { askConsent, auth, cancelSignIn, needsConsent, pendingSignIn, watchSignIn, type PendingSignIn } from "../shared/session.ts";

/** The worker does the waiting, so this can close and open again without losing anything. */
export function SignIn({ onDone }: { onDone: () => void }) {
  const [pending, setPending] = useState<PendingSignIn | null | undefined>(undefined);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [asks, setAsks] = useState(false);

  useEffect(() => {
    const look = async (first: boolean) => {
      if (!first && (await auth.user())) return onDone();
      setPending(await pendingSignIn());
    };
    void look(true);
    void needsConsent().then(setAsks);
    return watchSignIn(() => void look(false));
  }, []);

  const begin = async () => {
    setProblem(null);
    if (asks) {
      // Firefox may close this popup to ask, so the worker goes on from here when the answer is yes.
      if (await askConsent()) setAsks(false);
      else setProblem("Syncing uploads your snippets, and Firefox needs your permission for that. Everything on this device works without it.");
      return;
    }
    setBusy(true);
    const answer = await tellWorker<{ error?: string }>({ kind: "kuracode:sign-in" }).catch(() => ({ error: "KuraCode's background page didn't answer. Try again." }));
    if (answer.error) setProblem(answer.error);
    setBusy(false);
  };

  if (pending === undefined) return null;
  if (pending) {
    return (
      <div className="signin">
        <p role="status">Approve this code in the tab that opened. This closes by itself.</p>
        <p className="signin-code">{pending.userCode}</p>
        <div className="signin-actions">
          <Button icon="external" onClick={() => void chrome.tabs.create({ url: pending.verificationUrl })}>Open the page again</Button>
          <Button variant="ghost" onClick={() => void cancelSignIn()}>Cancel</Button>
        </div>
      </div>
    );
  }
  return (
    <div className="signin">
      <Button variant="primary" disabled={busy} onClick={() => void begin()}>{busy ? "Opening…" : "Sign in"}</Button>
      <p>Opens a tab where you continue with GitHub or Google and approve this browser.</p>
      {problem && <Notice tone="warn">{problem}</Notice>}
    </div>
  );
}
