/** Takes in the library from the app's old address. The other end, and why it works this way: packages/web/old-address/main.ts. */
import { useEffect, useState } from "react";
import { Button, Notice } from "@kuracode/ui";
import { receive } from "@kuracode/ui/engine";
import { OLD_APP_URL } from "@kuracode/config/urls";
import type { Parcel } from "../../old-address/library.ts";
import { STORAGE_KEY } from "../host/auth";
import { idbKv } from "../host/idb";
import { Page } from "./Page";

const OLD = import.meta.env.VITE_OLD_APP_URL || OLD_APP_URL;

async function unpack({ records, session, drafts }: Parcel): Promise<{ snippets: number; session: boolean }> {
  const kv = idbKv();
  const snippets = await receive(kv, records);
  const takes = Boolean(session && session.key === STORAGE_KEY && !localStorage.getItem(STORAGE_KEY));
  if (takes) localStorage.setItem(STORAGE_KEY, session!.value);
  for (const [key, value] of Object.entries(drafts)) if (!localStorage.getItem(key)) localStorage.setItem(key, value);
  // A tab that is open here already reads everything again when the owner may have changed.
  const tabs = new BroadcastChannel(kv.name);
  tabs.postMessage(["kura/owner"]);
  tabs.close();
  return { snippets, session: takes };
}

export default function Moved() {
  const [state, setState] = useState<"waiting" | "alone" | "failed" | number>("waiting");
  useEffect(() => {
    const from = window.opener as Window | null;
    if (!from) return setState("alone");
    const hear = async ({ origin, source, data }: MessageEvent) => {
      if (origin !== OLD || source !== from || data?.kuracode !== "library") return;
      removeEventListener("message", hear);
      clearTimeout(late);
      try {
        const { snippets, session } = await unpack(data as Parcel);
        from.postMessage({ kuracode: "stored", session }, OLD);
        setState(snippets);
      } catch (err) {
        console.error("KuraCode: the library couldn't be stored", err);
        from.postMessage({ kuracode: "failed" }, OLD);
        setState("failed");
      }
    };
    const late = setTimeout(() => setState("alone"), 15_000);
    addEventListener("message", hear);
    from.postMessage({ kuracode: "ready" }, OLD);
    return () => {
      removeEventListener("message", hear);
      clearTimeout(late);
    };
  }, []);

  return (
    <Page narrow>
      {state === "waiting" ? <h1 role="status">Fetching your library…</h1> : state === "alone" ? (
        <>
          <h1>Bring your library along</h1>
          <p>KuraCode moved here from another address. If you kept snippets there without an account, open it in the same browser and press <b>Take everything along</b>.</p>
          <p className="page-actions"><a className="k-btn k-btn-primary" href={OLD}>Open the old address</a><a className="k-btn" href="/app">Go to the app</a></p>
        </>
      ) : state === "failed" ? (
        <>
          <h1>Your library couldn't be stored</h1>
          <Notice tone="warn" action={<Button onClick={() => location.reload()}>Try again</Button>}>This browser didn't take it, most likely because it is out of space. Nothing is lost: it's still complete at the old address.</Notice>
        </>
      ) : (
        <>
          <h1>Your library is here</h1>
          <p role="status">{state === 0 ? "Everything from the old address was here already." : `${state === 1 ? "One snippet" : `${state.toLocaleString()} snippets`} came along from the old address.`}</p>
          <p>If you had installed the app or bookmarked it, do that again from here. The old address will be switched off.</p>
          <p className="page-actions"><a className="k-btn k-btn-primary" href="/app">Open your library</a></p>
        </>
      )}
    </Page>
  );
}
