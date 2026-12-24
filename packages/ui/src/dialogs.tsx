import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { computeContentHash } from "@kuracode/config/hash";
import { LANGUAGES, languageName } from "@kuracode/config/highlight";
import { TRASH_RETENTION_DAYS } from "@kuracode/config/plans";
import { scanForSecrets } from "@kuracode/config/secret-scanner";
import { LinkTooLongError, encodeShare } from "@kuracode/config/share-link";
import { SUPPORT_EMAIL } from "@kuracode/config/urls";
import { Language } from "./code.tsx";
import { activeWorkspace, canEdit, explain, useUi, type DialogState } from "./context.ts";
import { CodeEditor, Tags } from "./Detail.tsx";
import * as drafts from "./drafts.ts";
import { Icon, type IconName } from "./icons.tsx";
import { liveText } from "./Navigation.tsx";
import { Button, Choice, Dialog, Field, Menu, Notice } from "./parts.tsx";
import { drawSnippet } from "./picture.ts";
import { matches, parseQuery } from "./search.ts";
import { MOD, agoText, count, fileSize, fullTime, guessLanguage, guessTitle, isMac, slug } from "./text.ts";
import { extensionFor, parseImport, toJson, toMarkdownFile, withoutDuplicates } from "./transfer.ts";
import type { AccountResponse, Invite, MembersResponse, Role, ShareLink, Snippet, SnippetDraft, Workspace } from "./types.ts";

export function Dialogs({ dialog, close }: { dialog: DialogState | null; close: () => void }) {
  if (!dialog) return null;
  switch (dialog.kind) {
    case "compose": return <Compose draft={dialog.draft} close={close} />;
    case "share": return <Share snippet={dialog.snippet} close={close} />;
    case "members": return <Members workspace={dialog.workspace} close={close} />;
    case "join": return <Join code={dialog.code} close={close} />;
    case "workspace": return <NameWorkspace rename={dialog.rename} close={close} />;
    case "account": return <AccountDialog close={close} />;
    case "signout": return <SignOut close={close} />;
    case "settings": return <Settings close={close} />;
    case "shortcuts": return <Shortcuts close={close} />;
    case "palette": return <Palette close={close} />;
    case "import": return <Import files={dialog.files} close={close} />;
    case "export": return <Export snippets={dialog.snippets} name={dialog.name} close={close} />;
    case "move": return <Move snippets={dialog.snippets} close={close} />;
    case "tag": return <AddTags snippets={dialog.snippets} close={close} />;
    case "confirm":
      return (
        <Dialog title={dialog.title} size="sm" onClose={close} footer={<><Button data-autofocus onClick={close}>Cancel</Button><Button variant="danger" onClick={() => { close(); void dialog.run(); }}>{dialog.action}</Button></>}>
          <p>{dialog.body}</p>
        </Dialog>
      );
  }
}

/** Loads from the API when a dialog opens. */
function useRemote<T>(path: string | null): { data: T | null; error: string | null; reload: () => void; set: (d: T) => void } {
  const { host } = useUi();
  const [data, set] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!path) return;
    let current = true;
    setError(null);
    host.api<T>(path).then((d) => current && set(d), (err) => current && setError(explain(err)));
    return () => void (current = false);
  }, [host, path, round]);
  return { data, error, reload: () => setRound((r) => r + 1), set };
}

const Loading = ({ error, retry }: { error: string | null; retry: () => void }) =>
  error ? <Notice tone="warn" action={<Button onClick={retry}>Try again</Button>}>{error}</Notice> : <p className="k-muted" role="status">Loading…</p>;

// ---- New snippet --------------------------------------------------------------------------------

function Compose({ draft: given, close: closeDialog }: { draft?: SnippetDraft; close: () => void }) {
  const { host, state, attempt, reveal, notify } = useUi();
  const [draft] = useState(() => given ?? drafts.draft.get() ?? undefined);
  const close = () => {
    if (!given) drafts.draft.set(null);
    closeDialog();
  };
  const workspace = activeWorkspace(state);
  const [code, setCode] = useState(draft?.code ?? "");
  const [title, setTitle] = useState(draft?.title ?? "");
  const [language, setLanguage] = useState<string | null>(draft?.language ?? null);
  const [tags, setTags] = useState<string[]>(draft?.tags ?? []);
  const [duplicate, setDuplicate] = useState<Snippet | null>(null);
  const guessed = useMemo(() => guessLanguage(code), [code]);
  const finalLanguage = language ?? guessed;
  const suggestion = useMemo(() => (code.trim() ? guessTitle(code, finalLanguage) : ""), [code, finalLanguage]);
  const secret = useMemo(() => scanForSecrets(code)[0], [code]);

  const save = async (allowDuplicate = false) => {
    if (!code.trim()) return;
    const hash = computeContentHash(code);
    const same = state.snippets.find((s) => s.workspaceId === workspace.id && s.deletedAt === null && computeContentHash(s.code) === hash);
    if (same && !allowDuplicate && state.prefs.duplicates !== "allow") {
      if (state.prefs.duplicates === "ask") return setDuplicate(same);
      close();
      reveal(same);
      return notify("You already had this one");
    }
    await attempt(async () => {
      const [made] = await host.addSnippets([{ ...draft, code: code.replace(/\s+$/, ""), title: title.trim() || suggestion, language: finalLanguage, tags, origin: draft?.origin ?? "paste" }]);
      close();
      reveal(made);
      notify(`Saved to ${workspace.name}`);
    });
  };
  useEffect(() => {
    if (!given) drafts.draft.set(code.trim() ? { code, title, language: language ?? undefined, tags } : null);
  }, [given, code, title, language, tags]);
  // Saves with everything the same key press changed, such as a tag that was still being typed.
  const [saveNow, setSaveNow] = useState(false);
  useEffect(() => {
    if (saveNow) void save();
    setSaveNow(false);
  }, [saveNow]);
  // Asked in place, so choosing to keep editing still has the draft.
  const [leaving, setLeaving] = useState(false);
  const leave = () => (code.trim() && !leaving ? setLeaving(true) : close());

  if (duplicate) {
    return (
      <Dialog title="You already have this code" size="sm" onClose={close} footer={<><Button onClick={() => void save(true)}>Save anyway</Button><Button variant="primary" data-autofocus onClick={() => { close(); reveal(duplicate); }}>Open it</Button></>}>
        <p>“{duplicate.title}” in {workspace.name} has the same code. It was saved {fullTime(duplicate.createdAt)}.</p>
      </Dialog>
    );
  }
  return (
    <Dialog title="New snippet" size="lg" onClose={leave} footer={leaving ? <><span className="k-foot-hint" role="alert">This snippet isn't saved yet.</span><Button variant="danger" onClick={close}>Discard</Button><Button variant="primary" autoFocus onClick={() => setLeaving(false)}>Keep editing</Button></> : <><span className="k-muted k-foot-hint">{MOD}+Enter saves</span><Button onClick={leave}>Cancel</Button><Button variant="primary" onClick={() => void save()} disabled={!code.trim()}>Save</Button></>}>
      <div style={{ display: "contents" }} onKeyDown={(e) => e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.defaultPrevented && setSaveNow(true)}>
      <div className="k-codebox k-compose">
        <div className="k-codebar">
          <select aria-label="Language" value={finalLanguage} onChange={(e) => setLanguage(e.target.value)}>
            {LANGUAGES.map((l) => <option key={l} value={l}>{languageName(l)}{language === null && l === guessed && code.trim() ? " (detected)" : ""}</option>)}
          </select>
          <span className="k-toolbar-space" />
          <Button variant="ghost" icon="clipboard" onClick={() => void host.readClipboard().then((t) => (t.trim() ? setCode(t) : notify("Your clipboard is empty")), () => notify(`Your browser blocked clipboard access. Press ${MOD}+V instead.`))}>Paste</Button>
        </div>
        <CodeEditor value={code} tabSize={state.prefs.tabSize} rows={12} onChange={setCode} onSave={() => void save()} />
      </div>
      {secret && <Notice icon="lock" tone="warn">This looks like it holds a {secret.description.toLowerCase()}. It will be saved on this device only and never synced.</Notice>}
      <Field label="Title"><input value={title} placeholder={suggestion || "Taken from the code when you leave this empty"} maxLength={300} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === "Enter" && setSaveNow(true)} /></Field>
      <div className="k-field"><span className="k-field-label">Tags</span><Tags snippet={{ tags }} onChange={setTags} /></div>
      </div>
    </Dialog>
  );
}

// ---- Share ------------------------------------------------------------------------------------------

function CopyRow({ value, label }: { value: string; label: string }) {
  const { copy } = useUi();
  const [done, setDone] = useState(false);
  return (
    <div className="k-copyrow">
      <input readOnly aria-label={label} value={value} onFocus={(e) => e.target.select()} />
      <Button variant="primary" icon={done ? "check" : "copy"} onClick={() => void copy(value, "Link copied").then((ok) => { setDone(ok); setTimeout(() => setDone(false), 1500); })}>{done ? "Copied" : "Copy"}</Button>
    </div>
  );
}

function Picture({ snippet: s }: { snippet: Snippet }) {
  const { host, state, attempt } = useUi();
  const [png, setPng] = useState<{ blob: Blob; url: string } | null>(null);
  useEffect(() => {
    let url = "";
    let current = true;
    void drawSnippet(s, document.querySelector(".kura")!, state.prefs.tabSize).then((blob) => {
      if (current) setPng({ blob, url: (url = URL.createObjectURL(blob)) });
    }, () => {});
    return () => {
      current = false;
      URL.revokeObjectURL(url);
    };
  }, [s, state.prefs.tabSize]);
  if (!png) return null;
  return (
    <section className="k-section">
      <h3>Picture</h3>
      <p>For slides, chats and posts.</p>
      <img className="k-picture" src={png.url} alt={`${s.title} as a picture`} />
      <div className="k-inline">
        <Button icon="copy" onClick={() => void attempt(() => host.copyImage(png.blob), "Picture copied")}>Copy picture</Button>
        <Button icon="download" onClick={() => host.downloadFile(`${slug(s.title)}.png`, png.blob, "image/png")}>Download</Button>
      </div>
    </section>
  );
}

function Share({ snippet: s, close }: { snippet: Snippet; close: () => void }) {
  const { host, state, open, attempt } = useUi();
  const [accepted, setAccepted] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [tooLong, setTooLong] = useState(false);
  const [days, setDays] = useState<number>(7);
  const [short, setShort] = useState<ShareLink | null>(null);
  const [busy, setBusy] = useState(false);
  const mine = useRemote<{ shares: ShareLink[] }>(state.account ? "/api/shares" : null);
  const secrets = useMemo(() => scanForSecrets(s.code), [s.code]);
  const payload = { title: s.title, code: s.code, language: s.language, sourceUrl: s.sourceUrl };
  useEffect(() => {
    encodeShare(payload).then((p) => setLink(`${host.appUrl}/s#${p}`), (err) => setTooLong(err instanceof LinkTooLongError));
  }, [s]);

  if (secrets.length && !accepted) {
    return (
      <Dialog title="This may hold a secret" size="sm" onClose={close} footer={<><Button variant="danger" onClick={() => setAccepted(true)}>Share anyway</Button><Button data-autofocus onClick={close}>Don't share</Button></>}>
        <p>KuraCode found what looks like {secrets.length === 1 ? "a" : `${secrets.length} secrets, including a`} {secrets[0].description.toLowerCase()} ({secrets[0].match}). Anyone with the link could use it. Take it out first if it is real.</p>
      </Dialog>
    );
  }
  const pro = state.account?.entitlements?.cloudSync === true;
  return (
    <Dialog title={`Share “${s.title}”`} onClose={close}>
      <section className="k-section">
        <h3>Link that carries the code</h3>
        {tooLong ? (
          <Notice action={<Button icon="download" onClick={() => host.downloadFile(`${slug(s.title)}.${extensionFor(s.language)}`, s.code, "text/plain")}>Download file</Button>}>This snippet is too long to fit in a link. Send it as a file{pro ? ", or use a short link below" : ""}.</Notice>
        ) : <><p>Nothing is uploaded: the code is inside the link itself, in a part browsers never send to a server. It never expires.</p>{link ? <CopyRow value={link} label="Link that carries the code" /> : <p className="k-muted">Making the link…</p>}</>}
      </section>
      <section className="k-section">
        <h3>Short link <span className="k-pill k-pill-pro">Pro</span></h3>
        {!state.account ? (
          <><p>A tidy link you can switch off at any time, with an expiry date. It needs an account, because the snippet is stored on KuraCode's server.</p><Button onClick={() => open({ kind: "account" })}>Sign in</Button></>
        ) : !pro ? <p>Short links are part of Pro, which isn't active on your account.</p> : short ? (
          <><p>{short.expiresAt ? `Works until ${fullTime(short.expiresAt)}.` : "Works until you switch it off."} Later edits don't change what was shared.</p><CopyRow value={short.url} label="Short link" /></>
        ) : (
          <div className="k-inline">
            <Choice label="Expires" value={days} onChange={setDays} options={[[1, "1 day"], [7, "7 days"], [30, "30 days"], [0, "Never"]]} />
            <Button variant="primary" disabled={busy} onClick={() => { setBusy(true); void attempt(async () => { setShort(await host.api<ShareLink>("/api/shares", { method: "POST", body: { snippet: payload, expiresInDays: days || null } })); mine.reload(); }).finally(() => setBusy(false)); }}>Create link</Button>
          </div>
        )}
      </section>
      <Picture snippet={s} />
      {mine.data && mine.data.shares.length > 0 && (
        <details className="k-section">
          <summary>Your active links ({mine.data.shares.length})</summary>
          <ul className="k-people">
            {mine.data.shares.map((x) => (
              <li key={x.id}>
                <div><b>{x.title}</b><span className="k-muted">{count(x.views, "view")}, {x.expiresAt ? `expires ${fullTime(x.expiresAt)}` : "no expiry"}</span></div>
                <Button variant="ghost" onClick={() => void attempt(async () => { await host.api(`/api/shares/${x.id}`, { method: "DELETE" }); if (short?.id === x.id) setShort(null); mine.reload(); }, "Link switched off")}>Switch off</Button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </Dialog>
  );
}

// ---- Teams ---------------------------------------------------------------------------------------------

const ROLE_TEXT: Record<Role, string> = { owner: "Owner", admin: "Admin: edits, and manages people", editor: "Editor: adds and edits snippets", viewer: "Viewer: reads and copies" };
const ROLE_NAME: Record<Role, string> = { owner: "Owner", admin: "Admin", editor: "Editor", viewer: "Viewer" };

function Members({ workspace: w, close }: { workspace: Workspace; close: () => void }) {
  const { host, state, attempt, open } = useUi();
  const base = `/api/workspaces/${encodeURIComponent(w.id)}`;
  // A workspace made a moment ago may not be on the server yet.
  const [ready, setReady] = useState(state.live.pending === 0);
  useEffect(() => {
    if (!ready) void host.syncNow().finally(() => setReady(true));
  }, []);
  const { data, error, reload } = useRemote<MembersResponse>(state.account && ready ? `${base}/members` : null);
  const [role, setRole] = useState<Invite["role"]>("editor");
  const [busy, setBusy] = useState(false);

  if (!state.account) return <NeedsAccount title={`Share ${w.name}`} text="To work in a workspace together, everyone signs in. Your own snippets keep working without an account." close={close} />;
  const manages = data?.role === "owner" || data?.role === "admin";
  const change = (work: () => Promise<unknown>, done: string) => void attempt(work, done).then(reload);
  return (
    <Dialog title={w.name} onClose={close}>
      {!data ? <Loading error={error} retry={reload} /> : (
        <>
          {manages && (
            <section className="k-section">
              <h3>Invite people</h3>
              {data.invites[0] ? (
                <>
                  <p>Anyone with this link can join as {ROLE_NAME[data.invites[0].role].toLowerCase()} until {fullTime(data.invites[0].expiresAt)}. Used {data.invites[0].uses} of {data.invites[0].maxUses} times.</p>
                  <CopyRow value={data.invites[0].url} label="Invite link" />
                  <Button variant="ghost" onClick={() => change(() => host.api(`/api/invites/${data.invites[0].code}`, { method: "DELETE" }), "Invite link switched off")}>Switch this link off</Button>
                </>
              ) : (
                <div className="k-inline">
                  <Field label="They can join as"><select value={role} onChange={(e) => setRole(e.target.value as Invite["role"])}>{(["editor", "viewer", "admin"] as const).map((r) => <option key={r} value={r}>{ROLE_TEXT[r]}</option>)}</select></Field>
                  <Button variant="primary" disabled={busy} onClick={() => { setBusy(true); void attempt(() => host.api(`${base}/invites`, { method: "POST", body: { role } })).then(reload).finally(() => setBusy(false)); }}>Create invite link</Button>
                </div>
              )}
            </section>
          )}
          <section className="k-section">
            <h3>{count(data.members.length, "person", "people")}</h3>
            <ul className="k-people">
              {data.members.map((m) => (
                <li key={m.userId}>
                  <span className="k-avatar" aria-hidden="true">{m.name[0]?.toUpperCase()}</span>
                  <div><b>{m.name}{m.you ? " (you)" : ""}</b><span className="k-muted">{m.email}</span></div>
                  {manages && !m.you && m.role !== "owner" ? (
                    <Menu label={`Role of ${m.name}`} align="end" button={<>{ROLE_NAME[m.role]}<Icon name="updown" size={13} /></>}
                      items={[
                        ...(["admin", "editor", "viewer"] as const).map((r) => ({ label: ROLE_TEXT[r], checked: m.role === r, onSelect: () => change(() => host.api(`${base}/members/${encodeURIComponent(m.userId)}`, { method: "PATCH", body: { role: r } }), `${m.name} is now ${ROLE_NAME[r].toLowerCase()}`) })),
                        "line",
                        { label: "Remove from workspace", icon: "close", danger: true, onSelect: () => change(() => host.api(`${base}/members/${encodeURIComponent(m.userId)}`, { method: "DELETE" }), `Removed ${m.name}`) },
                      ]} />
                  ) : <span className="k-muted">{ROLE_NAME[m.role]}</span>}
                </li>
              ))}
            </ul>
            {data.role !== "owner" && (
              <Button variant="danger" onClick={() => open({ kind: "confirm", title: `Leave ${w.name}?`, body: "Its snippets disappear from your devices. What you added stays with the team. You need a new invite to come back.", action: "Leave", run: async () => { await attempt(async () => { await host.api(`${base}/members/${encodeURIComponent(state.account!.id)}`, { method: "DELETE" }); await host.syncNow(); }, `You left ${w.name}`); } })}>Leave workspace</Button>
            )}
          </section>
        </>
      )}
    </Dialog>
  );
}

const INVITE_PATTERN = /(?:\/join\/)?([A-Za-z0-9]{4}-?[A-Za-z0-9]{4}-?[A-Za-z0-9]{4})\/?\s*$/;

function Join({ code: initial = "", close }: { code?: string; close: () => void }) {
  const { host, state, attempt, notify } = useUi();
  const [text, setText] = useState(initial);
  const code = INVITE_PATTERN.exec(text.trim())?.[1] ?? null;
  const { data, error } = useRemote<{ workspaceName: string; inviterName: string; role: Role }>(code ? `/api/invites/${code}` : null);
  const [busy, setBusy] = useState(false);
  if (!state.account) return <NeedsAccount title="Join a workspace" text="Sign in first, so your teammates can see who joined. Then open the invite link again." close={close} />;
  const join = async () => {
    setBusy(true);
    await attempt(async () => {
      const joined = await host.api<{ workspaceId: string; workspaceName: string }>(`/api/invites/${code}/accept`, { method: "POST" });
      await host.syncNow();
      host.setActiveWorkspace(joined.workspaceId);
      close();
      notify(`You joined ${joined.workspaceName}`);
    });
    setBusy(false);
  };
  return (
    <Dialog title="Join a workspace" size="sm" onClose={close} footer={<><Button onClick={close}>Cancel</Button><Button variant="primary" disabled={!data || !code || busy} onClick={() => void join()}>Join</Button></>}>
      <Field label="Invite link or code"><input data-autofocus value={text} placeholder="XXXX-XXXX-XXXX" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && data && void join()} spellCheck={false} autoComplete="off" /></Field>
      {code && data && <p>{data.inviterName} invited you to <b>{data.workspaceName}</b> as {ROLE_NAME[data.role].toLowerCase()}.</p>}
      {code && error && <Notice tone="warn">{error}</Notice>}
      {!code && text.trim() !== "" && <p className="k-muted">An invite code has 12 letters and numbers.</p>}
    </Dialog>
  );
}

const NeedsAccount = ({ title, text, close }: { title: string; text: string; close: () => void }) => {
  const { host } = useUi();
  return <Dialog title={title} size="sm" onClose={close}><p>{text}</p>{host.SignIn ? <host.SignIn onDone={close} /> : <Notice>Signing in isn't available in this build.</Notice>}</Dialog>;
};

function NameWorkspace({ rename, close }: { rename?: Workspace; close: () => void }) {
  const { host, state, attempt } = useUi();
  const [name, setName] = useState(rename?.name ?? "");
  const taken = state.workspaces.some((w) => !w.deletedAt && w.id !== rename?.id && w.name.trim().toLowerCase() === name.trim().toLowerCase());
  const save = async () => {
    if (!name.trim() || taken) return;
    if (await attempt(() => (rename ? host.renameWorkspace(rename.id, name.trim()) : host.createWorkspace(name.trim())), rename ? "Renamed" : `Created “${name.trim()}”`)) close();
  };
  return (
    <Dialog title={rename ? "Rename workspace" : "New workspace"} size="sm" onClose={close} footer={<><Button onClick={close}>Cancel</Button><Button variant="primary" disabled={!name.trim() || taken} onClick={() => void save()}>{rename ? "Rename" : "Create"}</Button></>}>
      <Field label="Name" hint={taken ? "You already have a workspace with this name." : rename ? undefined : "For a project, a client or a team. You can invite people later."}>
        <input data-autofocus value={name} maxLength={120} placeholder="Backend API" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void save()} />
      </Field>
    </Dialog>
  );
}

// ---- Account ----------------------------------------------------------------------------------------------

function planText(e: AccountResponse["entitlements"] | null | undefined): { name: string; text: string } {
  if (!e) return { name: "Pro", text: "" };
  const until = e.endsAt ? fullTime(e.endsAt) : "";
  if (e.status === "early_access") return { name: "Pro, early access", text: "Pro is free while KuraCode is in early access. You'll hear about prices before anything changes." };
  if (e.status === "trial") return { name: "Pro trial", text: `Your trial runs until ${until}. After that, live sync pauses and everything on this device keeps working.` };
  if (e.status === "active") return { name: "Pro", text: until ? `Active until ${until}.` : "Active." };
  return { name: "Free", text: "Live sync is paused. Everything on this device keeps working, and you can still download what is in your account." };
}

function AccountDialog({ close }: { close: () => void }) {
  const { host, state, attempt, open, notify } = useUi();
  const { account, live } = state;
  const expired = live.state === "expired";
  const { data, error, reload } = useRemote<AccountResponse>(account && !expired ? "/api/account" : null);
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState("");
  const active = state.snippets.filter((s) => s.deletedAt === null);
  const erase = async () => {
    const { signInRemoved } = await host.api<{ signInRemoved: boolean }>("/api/account", { method: "DELETE", body: { confirm: typed.trim() } });
    await host.signOut(true);
    close();
    if (signInRemoved) notify("Your account was erased");
    else notify(`Everything you stored was erased. Your name and email address are still in the sign-in service. Write to ${SUPPORT_EMAIL} to have them deleted too.`, { label: "Write", run: () => void (location.href = `mailto:${SUPPORT_EMAIL}?subject=Delete%20my%20sign-in%20record`) });
  };

  if (!account) {
    return (
      <Dialog title="Sync your snippets" onClose={close}>
        <p>KuraCode works fully without an account, and it always will. Signing in adds:</p>
        <ul className="k-ticks">
          <li><Icon name="check" />Live sync between your browsers and devices</li>
          <li><Icon name="check" />A backup of your library</li>
          <li><Icon name="check" />Shared workspaces and short links</li>
        </ul>
        {host.SignIn ? <host.SignIn onDone={close} /> : <Notice>Signing in isn't available in this build.</Notice>}
        <p className="k-muted">{active.length > 0 && `Signing in adds your ${count(active.length, "snippet")} from this device to your account. `}Snippets that look like they hold a password or key are never uploaded.</p>
      </Dialog>
    );
  }
  const plan = planText(data?.entitlements ?? account.entitlements);
  const { label, detail } = liveText(live);
  return (
    <Dialog title="Account and sync" onClose={close}>
      <section className="k-section k-status" data-state={live.state}>
        <div><b className="k-live" data-state={live.state}><i aria-hidden="true" />{label}</b><p role="status">{detail}</p></div>
        {!expired && <Button icon="sync" disabled={live.state === "syncing"} onClick={() => void attempt(() => host.syncNow())}>Sync now</Button>}
      </section>
      {expired && host.SignIn && <host.SignIn onDone={close} />}
      {!expired && <section className="k-section">
        <h3>{plan.name}</h3>
        <p>{plan.text}</p>
        {data?.entitlements.status === "ended" || data?.entitlements.status === "trial" ? <Button variant="primary" onClick={() => host.openUrl(data.upgradeUrl)}>Upgrade to Pro</Button> : null}
        {data && <p className="k-muted">{count(data.usage.snippets, "snippet")} in your account, using {fileSize(data.usage.bytes)}.</p>}
      </section>}
      {expired ? null : data ? data.devices.length > 0 && (
        <section className="k-section">
          <h3>Signed-in extensions</h3>
          <ul className="k-people">
            {data.devices.map((d) => (
              <li key={d.id}>
                <div><b>{d.name}{d.current ? " (this one)" : ""}</b><span className="k-muted">Last active {agoText(d.lastSeenAt)}</span></div>
                {!d.current && <Button variant="ghost" onClick={() => void attempt(() => host.api(`/api/devices/${encodeURIComponent(d.id)}`, { method: "DELETE" }), `Signed out ${d.name}`).then(reload)}>Sign out</Button>}
              </li>
            ))}
          </ul>
        </section>
      ) : <Loading error={error} retry={reload} />}
      <section className="k-section">
        <h3>{account.name || account.email}</h3>
        {account.name && <p className="k-muted">{account.email}</p>}
        <div className="k-inline">
          <Button onClick={() => open({ kind: "signout" })}>Sign out…</Button>
          <Button icon="download" onClick={() => open({ kind: "export", snippets: active, name: "Everything" })}>Download everything</Button>
          {!confirming && !expired && <Button variant="ghost" className="k-danger" onClick={() => setConfirming(true)}>Delete account…</Button>}
        </div>
        {confirming && (
          <Notice tone="danger">
            <p>This erases your account and everything stored in it: synced snippets, short links, and the workspaces you own, for everyone in them. Snippets on this device stay. It can't be undone.</p>
            <Field label={`Type ${account.email} to confirm`}><input value={typed} autoComplete="off" onChange={(e) => setTyped(e.target.value)} /></Field>
            <div className="k-inline">
              <Button onClick={() => { setConfirming(false); setTyped(""); }}>Keep my account</Button>
              <Button variant="danger" disabled={typed.trim().toLowerCase() !== account.email.toLowerCase()} onClick={() => void attempt(erase)}>Delete account</Button>
            </div>
          </Notice>
        )}
      </section>
    </Dialog>
  );
}

function SignOut({ close }: { close: () => void }) {
  const { host, state, attempt } = useUi();
  const [keep, setKeep] = useState(true);
  const [busy, setBusy] = useState(false);
  const only = state.snippets.filter((s) => s.localOnly && s.deletedAt === null).length;
  const leave = async () => {
    setBusy(true);
    if (!keep) drafts.forgetDrafts();
    if (await attempt(() => host.signOut(keep), "You're signed out")) close();
    else setBusy(false);
  };
  return (
    <Dialog title="Sign out" size="sm" onClose={close} footer={<><Button onClick={close}>Cancel</Button><Button variant="primary" disabled={busy} onClick={() => void leave()}>{busy ? "Signing out…" : "Sign out"}</Button></>}>
      <Choice label="Your snippets in this browser" value={keep ? 1 : 0} onChange={(v) => setKeep(v === 1)} options={[[1, "Keep them"], [0, "Remove them"]]} />
      <p>{keep ? "They stay here and work offline, without syncing." : "They stay in your account and come back when you sign in. Choose this on a shared computer."}</p>
      {!keep && only > 0 && <Notice icon="lock">{only === 1 ? "One snippet was never uploaded, so it stays" : `${only} snippets were never uploaded, so they stay`} in this browser. Delete {only === 1 ? "it" : "them"} yourself if you don't want {only === 1 ? "it" : "them"} here.</Notice>}
    </Dialog>
  );
}

// ---- Settings and shortcuts --------------------------------------------------------------------------------------

function Settings({ close }: { close: () => void }) {
  const { host, state: { prefs } } = useUi();
  const toggle = (key: "wrap" | "lineNumbers", label: string) => (
    <label className="k-toggle"><span>{label}</span><input type="checkbox" role="switch" checked={prefs[key]} onChange={(e) => host.setPrefs({ [key]: e.target.checked })} /></label>
  );
  const [site, setSite] = useState<{ name: string; on: boolean; toggle: () => Promise<void> } | null>(null);
  useEffect(() => void host.currentSite?.().then(setSite, () => {}), [host]);
  return (
    <Dialog title="Settings" onClose={close}>
      {site && <label className="k-toggle"><span>Save button on {site.name}</span><input type="checkbox" role="switch" checked={site.on} onChange={() => void site.toggle().then(() => setSite({ ...site, on: !site.on }))} /></label>}
      <Choice label="Theme" value={prefs.theme} onChange={(theme) => host.setPrefs({ theme })} options={[["system", "Match device"], ["light", "Light"], ["dark", "Dark"]]} />
      {toggle("lineNumbers", "Show line numbers")}
      {toggle("wrap", "Wrap long lines")}
      <Choice label="Tab width" value={prefs.tabSize} onChange={(tabSize) => host.setPrefs({ tabSize })} options={[[2, "2"], [4, "4"], [8, "8"]]} />
      <Choice label="When you save code you already have" value={prefs.duplicates} onChange={(duplicates) => host.setPrefs({ duplicates })} options={[["ask", "Ask me"], ["skip", "Open the old one"], ["allow", "Save it again"]]} />
      <Choice label="Empty the trash after" value={prefs.trashDays} onChange={(trashDays) => host.setPrefs({ trashDays })} options={TRASH_RETENTION_DAYS.map((d) => [d, `${d} days`])} />
      {host.openSettings && <Button icon="settings" onClick={() => host.openSettings!()}>Save button, sites and privacy</Button>}
      <div className="k-inline k-version">
        <span className="k-muted">KuraCode {host.version}</span>
        {host.surface !== "web" && <Button variant="ghost" icon="external" onClick={() => host.openUrl(`${host.appUrl}/download#update`)}>Look for a newer version</Button>}
      </div>
    </Dialog>
  );
}

const KEYS: Array<[string, Array<[string, string]>]> = [
  ["Anywhere", [[isMac ? "⌘ ⇧ S" : "Ctrl Shift S", "Save the selected code from a web page"], [isMac ? "⌃ ⇧ K" : "Alt Shift K", "Open KuraCode"]]],
  ["Library", [["/", "Search"], [`${MOD} K`, "Find a snippet or command"], ["N", "New snippet"], ["↑ ↓", "Move through the list"], ["Enter", "Open"], ["Esc", "Clear search or go back"], ["?", "Show this list"], [`${MOD} ,`, "Settings"]]],
  ["Snippet", [["C", "Copy"], ["E", "Edit the code"], ["S", "Share"], ["P", "Pin or unpin"], ["X", "Select several"], ["Delete", "Move to trash"], [`${MOD} Enter`, "Save while editing"]]],
];

const Shortcuts = ({ close }: { close: () => void }) => (
  <Dialog title="Keyboard shortcuts" onClose={close}>
    {KEYS.map(([group, keys]) => (
      <section className="k-section" key={group}>
        <h3>{group}</h3>
        <dl className="k-keys">{keys.map(([key, text]) => <div key={text}><dt>{key.split(" ").map((k) => <kbd key={k}>{k}</kbd>)}</dt><dd>{text}</dd></div>)}</dl>
      </section>
    ))}
  </Dialog>
);

// ---- Command palette --------------------------------------------------------------------------------------------------

function Palette({ close }: { close: () => void }) {
  const { host, state, open, reveal, copy, attempt } = useUi();
  const [text, setText] = useState("");
  const [at, setAt] = useState(0);
  const listId = useId();
  const list = useRef<HTMLUListElement>(null);
  const workspace = activeWorkspace(state);
  const active = state.snippets.filter((s) => s.deletedAt === null);
  const here = active.filter((s) => s.workspaceId === workspace.id);

  const commands: Array<{ label: string; icon: IconName; hint?: string; run: () => void }> = [
    ...(canEdit(state, workspace.id) ? [{ label: "New snippet", icon: "plus" as const, hint: "N", run: () => open({ kind: "compose" }) }] : []),
    { label: state.account ? "Account and sync" : "Sign in to sync", icon: "user", run: () => open({ kind: "account" }) },
    ...(state.account ? [{ label: "Sync now", icon: "sync" as const, run: () => { close(); void attempt(() => host.syncNow(), "Up to date"); } }] : []),
    { label: "Import snippets", icon: "upload", run: () => open({ kind: "import" }) },
    ...(here.length ? [{ label: `Export ${workspace.name}`, icon: "download" as const, run: () => open({ kind: "export", snippets: here, name: workspace.name }) }] : []),
    ...state.workspaces.filter((w) => !w.deletedAt && w.id !== workspace.id).map((w) => ({ label: `Go to ${w.name}`, icon: "folder" as const, run: () => { close(); host.setActiveWorkspace(w.id); } })),
    { label: "New workspace", icon: "folder", run: () => open({ kind: "workspace" }) },
    { label: "Join a workspace", icon: "link", run: () => open({ kind: "join" }) },
    { label: "Switch between light and dark", icon: "settings", run: () => { close(); host.setPrefs({ theme: matchesDark(state.prefs.theme) ? "light" : "dark" }); } },
    { label: "Settings", icon: "settings", hint: `${MOD},`, run: () => open({ kind: "settings" }) },
    { label: "Keyboard shortcuts", icon: "keyboard", hint: "?", run: () => open({ kind: "shortcuts" }) },
  ];
  const q = parseQuery(text);
  const plain = text.trim().toLowerCase();
  const found = text.trim() ? active.filter((s) => matches(s, q)).sort((a, b) => Number(b.title.toLowerCase().includes(plain)) - Number(a.title.toLowerCase().includes(plain)) || b.updatedAt - a.updatedAt).slice(0, 8) : [];
  const actions = commands.filter((c) => plain.split(/\s+/).every((w) => c.label.toLowerCase().includes(w)));
  const rows: Array<{ key: string; content: ReactNode; run: () => void; alt?: () => void }> = [
    ...found.map((s) => ({ key: s.id, content: <><span className="k-ellipsis">{s.title}</span><Language id={s.language} /></>, run: () => { close(); reveal(s); }, alt: () => { close(); void copy(s.code); } })),
    ...actions.map((c) => ({ key: c.label, content: <><Icon name={c.icon} /><span className="k-ellipsis">{c.label}</span>{c.hint && <kbd>{c.hint}</kbd>}</>, run: c.run })),
  ];
  const current = Math.min(at, rows.length - 1);
  useEffect(() => {
    list.current?.children[current]?.scrollIntoView({ block: "nearest" });
  }, [current]);
  return (
    <Dialog title="Commands" plain size="md" onClose={close}>
      <div className="k-palette">
        <div className="k-search">
          <Icon name="search" />
          <input
            data-autofocus role="combobox" aria-expanded="true" aria-controls={listId} aria-activedescendant={rows[current] ? `${listId}-${current}` : undefined} aria-label="Find a snippet or command"
            placeholder="Find a snippet or command" value={text} spellCheck={false} autoComplete="off" onChange={(e) => { setText(e.target.value); setAt(0); }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") setAt((current + 1) % Math.max(1, rows.length));
              else if (e.key === "ArrowUp") setAt((current - 1 + rows.length) % Math.max(1, rows.length));
              else if (e.key === "Enter" && rows[current]) ((e.ctrlKey || e.metaKey) && rows[current].alt ? rows[current].alt! : rows[current].run)();
              else return;
              e.preventDefault();
            }}
          />
        </div>
        <ul role="listbox" id={listId} ref={list} aria-label="Results">
          {rows.map((r, i) => <li key={r.key} id={`${listId}-${i}`} role="option" aria-selected={i === current} onPointerMove={() => setAt(i)} onClick={r.run}>{r.content}</li>)}
        </ul>
        {rows.length === 0 && <p className="k-muted">Nothing matches “{text.trim()}”.</p>}
        {found.length > 0 && <p className="k-palette-hint"><kbd>Enter</kbd> opens <kbd>{MOD}</kbd><kbd>Enter</kbd> copies</p>}
      </div>
    </Dialog>
  );
}
const matchesDark = (theme: string): boolean => theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);

// ---- Import, export, move, tag -------------------------------------------------------------------------------------------

function Import({ files, close }: { files?: File[]; close: () => void }) {
  const { host, state, attempt } = useUi();
  const workspace = activeWorkspace(state);
  const [drafts, setDrafts] = useState<SnippetDraft[] | null>(null);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const read = async (list: File[]) => {
    const all: SnippetDraft[] = [];
    const unreadable: string[] = [];
    for (const file of list.slice(0, 500)) {
      const text = file.size <= 50 * 1024 * 1024 ? await file.text().catch(() => "") : "";
      // A NUL character means it isn't text.
      const found = text.includes("\u0000") ? [] : parseImport(text, file.name);
      if (found.length) all.push(...found);
      else unreadable.push(file.name);
    }
    setDrafts(all);
    setSkipped(unreadable);
  };
  useEffect(() => {
    if (files) void read(files);
  }, [files]);
  const { fresh, duplicates } = withoutDuplicates(drafts ?? [], state.snippets.filter((s) => s.workspaceId === workspace.id));
  const save = async () => {
    setBusy(true);
    if (await attempt(() => host.addSnippets(fresh), `Imported ${count(fresh.length, "snippet")} into ${workspace.name}`)) close();
    setBusy(false);
  };
  return (
    <Dialog title="Import snippets" onClose={close} footer={<><Button onClick={close}>Cancel</Button><Button variant="primary" disabled={!fresh.length || busy} onClick={() => void save()}>{fresh.length ? `Import ${count(fresh.length, "snippet")}` : "Import"}</Button></>}>
      <label className="k-dropzone">
        <Icon name="upload" size={22} />
        <span><b>Choose files</b> or drop them here</span>
        <span className="k-muted">A KuraCode export, VS Code snippets, Markdown, or code files</span>
        <input type="file" multiple onChange={(e) => e.target.files && void read([...e.target.files])} />
      </label>
      {drafts && (
        <div role="status">
          {drafts.length === 0 ? <Notice tone="warn">No code found in {count(skipped.length || 1, "file")}.</Notice> : <p>Found {count(drafts.length, "snippet")}{duplicates > 0 ? `, ${duplicates} of them already in ${workspace.name} or repeated, so they are left out` : ""}.</p>}
          {drafts.length > 0 && skipped.length > 0 && <p className="k-muted">Nothing to import in {skipped.slice(0, 3).join(", ")}{skipped.length > 3 ? ` and ${skipped.length - 3} more` : ""}.</p>}
          {fresh.length > 0 && <ul className="k-preview">{fresh.slice(0, 6).map((d, i) => <li key={i}><span className="k-ellipsis">{d.title}</span><Language id={d.language ?? "plaintext"} /></li>)}{fresh.length > 6 && <li className="k-muted">and {fresh.length - 6} more</li>}</ul>}
        </div>
      )}
    </Dialog>
  );
}

function Export({ snippets, name, close }: { snippets: Snippet[]; name: string; close: () => void }) {
  const { host, notify } = useUi();
  const date = new Date().toISOString().slice(0, 10);
  const save = (extension: string, content: string, type: string) => {
    host.downloadFile(`kuracode-${slug(name)}-${date}.${extension}`, content, type);
    close();
    notify(`Exported ${count(snippets.length, "snippet")}`);
  };
  return (
    <Dialog title={`Export ${count(snippets.length, "snippet")}`} size="sm" onClose={close}>
      <div className="k-stack">
        <Button data-autofocus icon="download" onClick={() => save("json", toJson(snippets, name), "application/json")}>JSON, complete backup</Button>
        <p className="k-muted">Everything about each snippet. You can import it again.</p>
        <Button icon="download" onClick={() => save("md", toMarkdownFile(snippets, name), "text/markdown")}>Markdown, for reading</Button>
        <p className="k-muted">One document for notes, wikis or a README.</p>
      </div>
    </Dialog>
  );
}

function Move({ snippets, close }: { snippets: Snippet[]; close: () => void }) {
  const { host, state, attempt } = useUi();
  const from = state.workspaces.find((w) => w.id === snippets[0]?.workspaceId);
  const targets = state.workspaces.filter((w) => !w.deletedAt && w.role !== "viewer" && w.id !== from?.id);
  const [to, setTo] = useState(targets[0]?.id ?? "");
  const what = snippets.length === 1 ? `“${snippets[0].title}”` : count(snippets.length, "snippet");
  const target = targets.find((w) => w.id === to);
  const copyTo = () => host.addSnippets(snippets.map(({ code, title, language, tags, note, domain, sourceUrl, pageTitle, heading, origin }) => ({ code, title, language, tags, note, domain, sourceUrl, pageTitle, heading, origin, workspaceId: to })));
  const run = (work: () => Promise<unknown>, done: string) => void attempt(work, done).then((ok) => ok && close());
  return (
    <Dialog title={`Move ${what}`} size="sm" onClose={close}
      footer={targets.length > 0 && <><Button onClick={() => run(copyTo, `Copied to ${target?.name}`)}>Copy</Button>{from?.role !== "viewer" && <Button variant="primary" onClick={() => run(() => host.moveSnippets(snippets.map((s) => s.id), to), `Moved to ${target?.name}`)}>Move</Button>}</>}>
      {targets.length === 0 ? <p>You have only one workspace. Create another one from the workspace menu first.</p> : <Field label="To"><select data-autofocus value={to} onChange={(e) => setTo(e.target.value)}>{targets.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></Field>}
    </Dialog>
  );
}

function AddTags({ snippets, close }: { snippets: Snippet[]; close: () => void }) {
  const { host, attempt } = useUi();
  const [tags, setTags] = useState<string[]>([]);
  const save = () => void attempt(() => Promise.all(snippets.map((s) => host.updateSnippet(s.id, { tags: [...new Set([...s.tags, ...tags])].slice(0, 30) }))), `Tagged ${count(snippets.length, "snippet")}`).then((ok) => ok && close());
  return (
    <Dialog title={`Tag ${count(snippets.length, "snippet")}`} size="sm" onClose={close} footer={<><Button onClick={close}>Cancel</Button><Button variant="primary" disabled={!tags.length} onClick={save}>Add tags</Button></>}>
      <p>These tags are added to the ones each snippet already has.</p>
      <Tags snippet={{ tags }} onChange={setTags} />
    </Dialog>
  );
}
