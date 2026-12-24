/** A snippet somebody shared: a short link (/s/<id>), or one that carries the code itself (/s#...). */
import { useEffect, useState } from "react";
import { Button, CodeView, Icon, Language, Notice, explain, fullTime } from "@kuracode/ui";
import { browserPlatform } from "@kuracode/ui/platform";
import { computeContentHash } from "@kuracode/config/hash";
import { decodeShare, toSharedSnippet, type SharedSnippet } from "@kuracode/config/share-link";
import { apiFetch } from "@kuracode/config/sync-protocol";
import { API_BASE, libraryHost } from "../host";
import { Page } from "./Page";

type Result = { snippet: SharedSnippet; expiresAt: number | null } | { gone: true } | { problem: string } | null;

export default function Shared({ id, onNavigate }: { id?: string; onNavigate: (to: string) => void }) {
  const [result, setResult] = useState<Result>(null);
  const [round, setRound] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const [wrap, setWrap] = useState(() => innerWidth < 720);

  useEffect(() => {
    let current = true;
    const show = (r: Result) => current && setResult(r);
    const load = () => {
      show(null);
      if (!id) return void decodeShare(location.hash).then((snippet) => show(snippet ? { snippet, expiresAt: null } : { gone: true }));
      apiFetch(API_BASE, `/api/shares/${encodeURIComponent(id)}`, null).then(
        (d) => {
          const snippet = toSharedSnippet(d.snippet);
          show(snippet ? { snippet, expiresAt: d.expiresAt ?? null } : { gone: true });
        },
        (err) => show(err?.status === 404 ? { gone: true } : { problem: explain(err) })
      );
    };
    load();
    addEventListener("hashchange", load);
    return () => {
      current = false;
      removeEventListener("hashchange", load);
    };
  }, [id, round]);

  if (!result) return <Page><p role="status" className="k-muted">Opening the snippet…</p></Page>;
  if ("problem" in result) return <Page narrow><h1>Couldn't open this snippet</h1><Notice tone="warn" action={<Button onClick={() => setRound(round + 1)}>Try again</Button>}>{result.problem}</Notice></Page>;
  if ("gone" in result) {
    return (
      <Page narrow>
        <h1>This link doesn't work</h1>
        <p>{id ? "It has expired, was turned off by the person who made it, or never existed. Ask them for a new one." : "Part of it is missing. Links that carry code are long, and some apps cut them off. Ask for it again."}</p>
        <p className="page-actions"><a className="k-btn" href="/app">Open your library</a></p>
      </Page>
    );
  }

  const { snippet, expiresAt } = result;
  const lines = snippet.code.replace(/\n$/, "").split("\n").length;
  const say = (text: string) => {
    setNote(text);
    setTimeout(() => setNote(null), 2_500);
  };
  const save = async () => {
    const host = libraryHost();
    try {
      const hash = computeContentHash(snippet.code);
      if (!host.getState().snippets.some((s) => s.deletedAt === null && computeContentHash(s.code) === hash)) await host.addSnippets([{ ...snippet, origin: "shared_import" }]);
      onNavigate("/app");
    } catch (err) {
      say(explain(err));
    }
  };
  return (
    <Page action={<a className="k-btn" href="/app">Your library</a>}>
      <h1>{snippet.title}</h1>
      <p className="shared-meta">
        <Language id={snippet.language} />
        {snippet.sourceUrl && <a href={snippet.sourceUrl} target="_blank" rel="noopener noreferrer nofollow">{new URL(snippet.sourceUrl).hostname}<Icon name="external" size={12} /></a>}
        {expiresAt && <span>Link works until {fullTime(expiresAt)}</span>}
      </p>
      <div className="k-codebox k-compose">
        <div className="k-codebar">
          <span className="k-muted">{lines === 1 ? "1 line" : `${lines.toLocaleString()} lines`}</span>
          <span className="k-toolbar-space" />
          <label className="shared-wrap"><input type="checkbox" checked={wrap} onChange={(e) => setWrap(e.target.checked)} />Wrap lines</label>
        </div>
        <CodeView code={snippet.code} language={snippet.language} wrap={wrap} />
      </div>
      <p className="page-actions">
        <Button variant="primary" icon="copy" onClick={() => void browserPlatform.copyText(snippet.code).then(() => say("Copied"), () => say("Your browser blocked copying. Select the code instead."))}>Copy</Button>
        <Button icon="plus" onClick={() => void save()}>Save to your library</Button>
        <span role="status" className="k-muted">{note}</span>
      </p>
      <p className="k-muted shared-foot">Someone shared this with KuraCode, a snippet library that works in your browser without an account. {id ? "" : "The code is inside the link; it was never uploaded. "}Read code before you run it.</p>
    </Page>
  );
}
