/** Approving a sign-in that started in the extension (RFC 8628). The extension shows the same code. */
import { useEffect, useState } from "react";
import { Button, Notice, explain } from "@kuracode/ui";
import type { Person } from "@kuracode/ui/engine";
import { apiFetch } from "@kuracode/config/sync-protocol";
import { API_BASE } from "../host";
import { auth } from "../host/auth";
import { SignIn } from "../host/SignIn";
import { Page } from "./Page";

type Step = "checking" | "ask" | "expired" | "unknown" | "approved" | "denied";

export default function Device() {
  const code = (new URLSearchParams(location.search).get("code") ?? "").trim().toUpperCase();
  const [step, setStep] = useState<Step>(code ? "checking" : "unknown");
  const [client, setClient] = useState("the KuraCode extension");
  const [person, setPerson] = useState<Person | null | undefined>(undefined);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!code) return;
    setProblem(null);
    apiFetch(API_BASE, `/api/auth/device/session?code=${encodeURIComponent(code)}`, null).then(
      (d) => {
        if (d.clientName) setClient(d.clientName);
        setStep(d.valid ? "ask" : d.expired ? "expired" : "unknown");
      },
      (err) => (err?.status === 404 ? setStep("unknown") : err?.status === 410 ? setStep("expired") : setProblem(explain(err)))
    );
    const look = () => void auth?.user().then(setPerson, () => setPerson(null));
    look();
    auth?.onChange(look);
  }, [code, round]);

  const decide = async (approve: boolean) => {
    setBusy(true);
    setProblem(null);
    try {
      await apiFetch(API_BASE, "/api/auth/device/approve", await auth!.token(false), { method: "POST", body: { userCode: code, approve } });
      setStep(approve ? "approved" : "denied");
    } catch (err) {
      if ((err as { status?: number }).status === 401) setPerson(null);
      setProblem(explain(err));
    }
    setBusy(false);
  };

  return (
    <Page narrow>
      {step === "checking" && !problem && <h1 role="status">Checking the code…</h1>}
      {step === "checking" && problem && (
        <>
          <h1>Couldn't check the code</h1>
          <Notice tone="warn" action={<Button onClick={() => setRound(round + 1)}>Try again</Button>}>{problem}</Notice>
        </>
      )}
      {step === "unknown" && (
        <>
          <h1>That code isn't waiting for approval</h1>
          <p>Open KuraCode in your browser's toolbar and press Sign in. It opens this page with a fresh code.</p>
        </>
      )}
      {step === "expired" && (
        <>
          <h1>This code has expired</h1>
          <p>Codes work for ten minutes. Press Sign in in the extension again to get a new one.</p>
        </>
      )}
      {step === "ask" && (
        <>
          <h1>Connect {client}?</h1>
          <p>It will read and change the snippets in your account. Only approve this if you just pressed Sign in in the extension and it shows the same code.</p>
          <p className="device-code" aria-label={`Code ${code.split("").join(" ")}`}>{code}</p>
          {person === undefined ? <p role="status">Checking your account…</p> : person === null ? (
            <>
              <p>Sign in first.</p>
              <SignIn />
            </>
          ) : (
            <>
              <p>Your account: <b>{person.email}</b></p>
              <p className="page-actions">
                <Button variant="primary" disabled={busy} onClick={() => void decide(true)}>Approve</Button>
                <Button disabled={busy} onClick={() => void decide(false)}>Deny</Button>
              </p>
            </>
          )}
          {problem && <Notice tone="warn">{problem}</Notice>}
        </>
      )}
      {step === "approved" && (
        <>
          <h1>Connected</h1>
          <p role="status">{client} is signed in and syncing. You can close this tab.</p>
          <p><a href="/app">Open your library here</a></p>
        </>
      )}
      {step === "denied" && (
        <>
          <h1>Not connected</h1>
          <p role="status">Nothing was shared. If you didn't start this yourself, there's nothing else you need to do.</p>
        </>
      )}
    </Page>
  );
}
