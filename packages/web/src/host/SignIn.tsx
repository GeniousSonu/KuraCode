import { useEffect, useState } from "react";
import { Button, Notice } from "@kuracode/ui";
import { startSignIn, type Provider } from "./auth";

const MARKS: Record<Provider, React.ReactNode> = {
  github: <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.55v-2.14c-3.2.7-3.88-1.36-3.88-1.36-.53-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.15.09 1.76 1.19 1.76 1.19 1.03 1.76 2.7 1.25 3.35.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.18-3.09-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.16 1.18a11 11 0 0 1 5.76 0c2.19-1.49 3.15-1.18 3.15-1.18.63 1.58.24 2.75.12 3.04.74.81 1.18 1.83 1.18 3.09 0 4.41-2.69 5.38-5.25 5.67.41.36.78 1.06.78 2.13v3.16c0 .31.2.66.79.55A11.5 11.5 0 0 0 12 .5Z" /></svg>,
  google: <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285f4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z" /><path fill="#34a853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z" /><path fill="#fbbc05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84Z" /><path fill="#ea4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A10.97 10.97 0 0 0 2.18 7.06L5.84 9.9C6.71 7.3 9.14 5.38 12 5.38Z" /></svg>,
};
const NAMES: Record<Provider, string> = { github: "GitHub", google: "Google" };

/** Both lead to the provider's own page and back. Nothing from Google or GitHub is loaded here. */
export function SignIn() {
  const [leaving, setLeaving] = useState<Provider | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    const back = () => setLeaving(null); // the Back button restores this page as it was
    addEventListener("pageshow", back);
    return () => removeEventListener("pageshow", back);
  }, []);
  const go = async (provider: Provider) => {
    setLeaving(provider);
    setProblem(null);
    const message = await startSignIn(provider);
    if (message) {
      setProblem(message);
      setLeaving(null);
    }
  };
  return (
    <div className="sign-in">
      {(["github", "google"] as const).map((p) => (
        <Button key={p} disabled={leaving !== null} onClick={() => void go(p)}>{MARKS[p]}{leaving === p ? `Opening ${NAMES[p]}…` : `Continue with ${NAMES[p]}`}</Button>
      ))}
      {problem && <Notice tone="warn">{problem}</Notice>}
    </div>
  );
}
