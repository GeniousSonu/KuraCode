import { useEffect, useState } from "react";
import { Notice } from "@kuracode/ui";
import { auth, callbackError, takeReturnPath } from "../host/auth";
import { SignIn } from "../host/SignIn";
import { Page } from "./Page";

/** Where GitHub and Google send people back to. */
export default function Callback({ onNavigate }: { onNavigate: (to: string, replace?: boolean) => void }) {
  const [problem, setProblem] = useState(callbackError);
  useEffect(() => {
    if (problem) return;
    auth?.user().then(
      (user) => (user ? onNavigate(takeReturnPath(), true) : setProblem("Signing in didn't finish. Try once more.")),
      () => setProblem("Can't reach KuraCode to finish signing in. Check your connection, then try again.")
    );
  }, []);
  return (
    <Page narrow>
      {problem ? (
        <>
          <h1>You're not signed in</h1>
          <Notice tone="warn">{problem}</Notice>
          <SignIn />
          <p><a href="/app">Go on without an account</a></p>
        </>
      ) : (
        <h1 role="status">Signing you in…</h1>
      )}
    </Page>
  );
}
