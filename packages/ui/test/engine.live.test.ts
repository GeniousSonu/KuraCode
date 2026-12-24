/** Several devices against the real API, with real sockets. Every test has its own people, so they run side by side. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ApiError } from "@kuracode/config/sync-protocol";
import { createEngine, memoryKv, type Auth, type Engine, type KeyValue } from "../src/engine/index.ts";
// @ts-expect-error plain JavaScript
import { URLS, startLiveStack } from "../../test-fixtures/live-stack.mjs";

let stack: any;
beforeAll(async () => {
  stack = await startLiveStack();
}, 40_000);
const opened: Device[] = [];
const broken: string[] = [];
afterAll(() => {
  expect(broken).toEqual([]);
  opened.forEach((d) => d.close());
  return stack?.close();
});

interface Device extends Engine { kv: KeyValue; offline: boolean; gate?: (refresh: boolean) => Promise<void>; endSession(): void; signIn(email: string): void }
/** A browser of its own: separate storage, separate session. */
function device(email: string | null, { kv = memoryKv(), live = true } = {}): Device {
  let session = email ? stack.supabase.signIn(email) : null;
  let changed = () => {};
  const auth: Auth = {
    user: async () => {
      if (d.offline) throw new TypeError("Failed to fetch");
      return session && { id: session.user.id, name: session.user.user_metadata.full_name, email: session.user.email };
    },
    token: async (refresh) => {
      if (d.offline) throw new TypeError("Failed to fetch");
      await d.gate?.(refresh);
      if (!session) throw new ApiError(401, "Signed out");
      return session.access_token;
    },
    onChange: (l) => void (changed = l),
    signOut: async () => void (session = null),
  };
  const d: Device = Object.assign(createEngine({ kv, auth, apiBase: URLS.api, live }), {
    kv, offline: false,
    endSession: () => (session = { ...session, access_token: "expired" }),
    signIn: (as: string) => { session = stack.supabase.signIn(as); changed(); },
  });
  // Whatever happens, the UI can count on a personal space and on an open workspace that exists.
  d.subscribe(() => {
    const { workspaces, activeWorkspaceId } = d.getState();
    if (!workspaces.some((w) => w.isPersonal) || !workspaces.some((w) => w.id === activeWorkspaceId)) broken.push(`${email}: ${JSON.stringify(workspaces)}`);
  });
  opened.push(d);
  return d;
}
const until = async (check: () => boolean, what: string, ms = 6_000) => {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error(`Timed out waiting until ${what}`);
    await new Promise((r) => setTimeout(r, 20));
  }
};
/** Stops the next request of a device when all is ready to send, as a slow network does. `open` lets it go on. */
function hold(d: Device): { reached: Promise<void>; open(): void } {
  let open = () => {}, arrive = () => {};
  const reached = new Promise<void>((r) => (arrive = r));
  const opened = new Promise<void>((r) => (open = r));
  d.gate = () => (arrive(), opened);
  return { reached, open: () => { d.gate = undefined; open(); } };
}
const titles = (d: Engine) => d.getState().snippets.filter((s) => !s.deletedAt).map((s) => s.title).sort();
const find = (d: Engine, title: string) => d.getState().snippets.find((s) => s.title === title)!;
const isLive = (d: Engine) => d.getState().live.state === "live" && d.getState().live.pending === 0;
let n = 0;
const someone = () => `person${++n}-${Date.now()}@example.com`;

describe.concurrent("live sync", () => {
  it("carries every kind of change to another device within a second or two", async () => {
    const me = someone();
    const [a, b] = [device(me), device(me)];
    await until(() => isLive(a) && isLive(b), "both devices are live");
    const [s] = await a.addSnippets([{ code: "const answer = 42;", title: "Answer", language: "javascript", tags: ["math"], note: "why", sourceUrl: "https://x.dev/a", heading: "Setup" }]);
    await until(() => titles(b).includes("Answer"), "the snippet arrives");
    expect(find(b, "Answer")).toMatchObject({ id: s.id, code: "const answer = 42;", tags: ["math"], note: "why", heading: "Setup", sourceUrl: "https://x.dev/a", localOnly: null });
    await b.updateSnippet(s.id, { title: "The answer", pinned: true, code: "const answer = 43;" });
    await until(() => find(a, "The answer")?.pinned === true && find(a, "The answer").code.includes("43"), "the edit comes back");
    const w = await a.createWorkspace("Client");
    await a.moveSnippets([s.id], w.id);
    await until(() => b.getState().snippets[0]?.workspaceId === w.id && b.getState().workspaces.some((x) => x.id === w.id), "the workspace and the move arrive");
    await a.trashSnippets([s.id]);
    await until(() => b.getState().snippets[0]?.deletedAt !== null, "it is in the trash everywhere");
    await b.deleteForever([s.id]);
    await until(() => a.getState().snippets.length === 0, "it is gone everywhere");
    await until(() => isLive(a) && isLive(b), "nothing is left to send");
  });

  it("works offline and uploads on return", async () => {
    const me = someone();
    const [a, b] = [device(me), device(me)];
    await until(() => isLive(a) && isLive(b), "both devices are live");
    a.offline = true;
    await a.addSnippets([{ code: "on the train", title: "Offline" }]);
    await until(() => a.getState().live.state === "offline", "it notices");
    expect(a.getState().live.pending).toBe(1);
    expect(titles(a)).toEqual(["Offline"]);
    a.offline = false;
    await a.syncNow();
    await until(() => titles(b).includes("Offline") && isLive(a), "it arrives");
  });

  it("never sends a snippet that holds a credential", async () => {
    const me = someone();
    const [a, b] = [device(me), device(me)];
    await a.addSnippets([{ code: `token = "ghp_${"a1B2".repeat(9)}"`, title: "Secret" }, { code: "fine", title: "Fine" }]);
    await until(() => titles(b).includes("Fine") && isLive(a), "the other one arrives");
    expect(titles(b)).toEqual(["Fine"]);
    expect(find(a, "Secret").localOnly).toBe("secret");
  });
});

describe.concurrent("the same snippet changed in two places", () => {
  it("lets the newer edit win and keeps the other text as a copy", async () => {
    const me = someone();
    const [a, b] = [device(me), device(me)];
    const [s] = await a.addSnippets([{ code: "v1", title: "Shared" }]);
    await until(() => titles(b).includes("Shared"), "it arrives");
    a.offline = true;
    await a.updateSnippet(s.id, { code: "from the laptop" });
    await new Promise((r) => setTimeout(r, 5));
    await b.updateSnippet(s.id, { code: "from the desktop" });
    await until(() => isLive(b), "the desktop's edit is saved");
    a.offline = false;
    await a.syncNow();
    await until(() => isLive(a) && titles(b).length === 2, "both texts are everywhere");
    for (const d of [a, b]) {
      expect(find(d, "Shared").code).toBe("from the desktop");
      expect(find(d, "Shared (my version)").code).toBe("from the laptop");
    }
  });

  it("makes no copy when only the title differs, or when an answer got lost", async () => {
    const me = someone();
    const [a, b] = [device(me), device(me)];
    const [s] = await a.addSnippets([{ code: "same", title: "Plan" }]);
    await until(() => titles(b).includes("Plan") && isLive(a), "it arrives");
    a.offline = true;
    await a.updateSnippet(s.id, { title: "Older name" });
    await new Promise((r) => setTimeout(r, 5));
    await b.updateSnippet(s.id, { title: "Newer name" });
    await until(() => isLive(b), "the rename is saved");
    a.offline = false;
    await a.syncNow();
    await until(() => titles(a).join() === "Newer name", "the newer name wins");
    // The server got it, but this device never heard back: it sends the same version again.
    const key = `kura/${a.getState().account!.id}/s/${s.id}`;
    const stored = (await a.kv.get([key]))[key] as object;
    await a.kv.write({ [key]: { ...stored, dirty: true } }, []);
    const again = device(me, { kv: a.kv });
    await until(() => isLive(again), "it settles");
    expect(titles(again)).toEqual(["Newer name"]);
  });
});

describe.concurrent("signing in and out", () => {
  it("adds this device's snippets to the account, once", async () => {
    const me = someone();
    const other = device(me);
    const d = device(null);
    await d.ready;
    const w = await d.createWorkspace("From before");
    await d.addSnippets([{ code: "1", title: "Local one" }, { code: "2", title: "Local two", workspaceId: "ws_personal" }]);
    expect(d.getState().live.state).toBe("local");
    d.signIn(me);
    await until(() => titles(other).length === 2, "they are in the account");
    expect(find(other, "Local one").workspaceId).toBe(w.id);
    expect(other.getState().workspaces.find((x) => x.id === find(other, "Local two").workspaceId)?.isPersonal).toBe(true);
    await until(() => isLive(d), "it settles");
    expect(titles(d)).toEqual(["Local one", "Local two"]);
  });

  it("keeps a copy when asked, and signing in again changes nothing", async () => {
    const me = someone();
    const d = device(me);
    const other = device(me);
    await until(() => isLive(d) && isLive(other), "both devices are live");
    const [s] = await d.addSnippets([{ code: "1", title: "Kept" }]);
    await until(() => titles(other).includes("Kept"), "it is in the account");
    await d.signOut(true);
    expect(d.getState()).toMatchObject({ account: null, live: { state: "local" } });
    expect(titles(d)).toEqual(["Kept"]);
    await other.updateSnippet(s.id, { code: "newer", title: "Kept and edited" });
    await until(() => isLive(other), "the edit is saved");
    d.signIn(me);
    await until(() => isLive(d) && titles(d).join() === "Kept and edited", "the newer version arrives without a copy");
  });

  it("removes what the account has and keeps what it doesn't", async () => {
    const me = someone();
    const d = device(me);
    await until(() => isLive(d), "it is live");
    await d.addSnippets([{ code: "1", title: "In the account" }, { code: `ghp_${"a1B2".repeat(9)}`, title: "Only here" }]);
    await d.signOut(false);
    expect(titles(d)).toEqual(["Only here"]);
    expect(Object.keys(await d.kv.all()).some((k) => k.includes("/s/") && !k.startsWith("kura/local/"))).toBe(false);
  });

  it("a deleted account stays empty, whatever was waiting and whoever is still signed in", async () => {
    const me = someone();
    const [a, b] = [device(me), device(me)];
    await until(() => isLive(a) && isLive(b), "both browsers are live");
    await a.addSnippets([{ code: "1", title: "Saved" }]);
    await until(() => isLive(a) && titles(b).includes("Saved"), "it is in the account");
    await new Promise((r) => setTimeout(r, 1_100)); // sign-ins count in whole seconds
    await a.addSnippets([{ code: "2", title: "Still waiting" }]);
    expect(await a.eraseAccount(me)).toEqual({ success: true, signInRemoved: false }); // nobody is in the stand-in's auth.users
    expect(a.getState()).toMatchObject({ account: null, live: { state: "local" } });
    expect(titles(a)).toEqual(["Saved", "Still waiting"]);

    // The other browser learns that its sign-in ended. It keeps what it has and sends nothing.
    await b.addSnippets([{ code: "3", title: "From the other browser" }]);
    await until(() => b.getState().live.state === "expired", "the other browser is told");
    expect(titles(b)).toEqual(["From the other browser", "Saved"]);
    const again = await ready(device(me));
    expect(titles(again)).toEqual([]);

    // Somebody else who signs in here doesn't get what was kept.
    a.signIn(someone());
    await until(() => isLive(a), "somebody else is live");
    expect(titles(a)).toEqual([]);
    await a.signOut(false);

    // The same person with a new account does, in both browsers.
    stack.supabase.forget(me);
    a.signIn(me);
    await until(() => isLive(a), "they are back");
    expect(titles(a)).toEqual(["Saved", "Still waiting"]);
    b.signIn(me);
    await until(() => isLive(b) && titles(b).length === 3, "the other browser brings its own along");
    expect(titles(b)).toEqual(["From the other browser", "Saved", "Still waiting"]);
    await until(() => titles(a).length === 3, "and shares it");
    expect(a.getState().workspaces.filter((w) => !w.deletedAt).map((w) => w.isPersonal)).toEqual([true]);
  });

  it("deleting needs the right address, and a wrong one changes nothing", async () => {
    const me = someone();
    const d = device(me);
    await until(() => isLive(d), "it is live");
    await d.addSnippets([{ code: "1", title: "Mine" }]);
    await expect(d.eraseAccount("somebody@else.com")).rejects.toThrow("Type your account's email address");
    await until(() => isLive(d), "it goes on");
    expect(titles(await ready(device(me)))).toEqual(["Mine"]);
  });

  it("never mixes two people's libraries", async () => {
    const [me, them] = [someone(), someone()];
    const d = device(me);
    await until(() => isLive(d), "it is live");
    await d.addSnippets([{ code: "1", title: "Mine" }]);
    await until(() => isLive(d), "it is saved");
    await d.signOut(true);
    d.signIn(them);
    await until(() => isLive(d), "they are signed in");
    expect(titles(d)).toEqual([]);
    expect(titles(await ready(device(them)))).toEqual([]);
    await d.signOut(false);
    expect(titles(d)).toEqual(["Mine"]);
  });

  it("keeps apart what two people left in the same browser", async () => {
    const [ana, chen] = [someone(), someone()];
    let d = device(null);
    await d.ready;
    await d.addSnippets([{ code: "0", title: "Ana's, from before" }]);
    d.signIn(ana);
    await until(() => isLive(d), "Ana is live");
    await d.createWorkspace("Ana's clients");
    await d.addSnippets([{ code: "1", title: "Ana's" }, { code: "2", title: "Ana's, deleted later" }]);
    await until(() => isLive(d), "hers are saved");
    await d.signOut(true);
    d.signIn(chen);
    await until(() => isLive(d) && titles(d).length === 0, "Chen is live and sees nothing of hers");
    await d.addSnippets([{ code: "3", title: "Chen's" }]);
    await until(() => isLive(d), "his is saved");
    await d.signOut(true);
    // Signed out, the browser shows what both have left in it.
    expect(titles(d)).toEqual(["Ana's", "Ana's, deleted later", "Ana's, from before", "Chen's"]);
    await d.deleteForever([find(d, "Ana's, deleted later").id]);

    d.signIn(chen);
    await until(() => isLive(d), "Chen is live again");
    expect(titles(d)).toEqual(["Chen's"]);
    const his = await ready(device(chen));
    expect(titles(his)).toEqual(["Chen's"]);
    expect(his.getState().workspaces.map((w) => w.name)).not.toContain("Ana's clients");

    // The browser is closed and opened again, and he leaves without his.
    await d.close();
    d = device(chen, { kv: d.kv });
    await until(() => isLive(d), "Chen is back");
    await d.signOut(false);
    expect(titles(d)).toEqual(["Ana's", "Ana's, from before"]);
    d.signIn(ana);
    await until(() => isLive(d) && titles(d).length === 2, "Ana is back");
    const hers = await ready(device(ana));
    for (const x of [d, hers]) {
      expect(titles(x)).toEqual(["Ana's", "Ana's, from before"]);
      expect(x.getState().workspaces.map((w) => w.name)).toContain("Ana's clients");
    }
    expect(Object.keys(await d.kv.all()).filter((k) => k.startsWith("kura/local/s/"))).toEqual([]);
  });

  it("gives back what somebody left here, also when the account changes in another tab", async () => {
    const [ana, chen] = [someone(), someone()];
    let d = device(chen);
    await until(() => isLive(d), "Chen is live");
    await d.addSnippets([{ code: `ghp_${"a1B2".repeat(9)}`, title: "Only here" }]);
    await d.signOut(false);
    expect(titles(d)).toEqual(["Only here"]);
    d.signIn(ana);
    await until(() => isLive(d) && titles(d).length === 0, "Ana is live and doesn't see it");
    d.signIn(chen); // this tab never heard of a sign-out in between
    await until(() => isLive(d) && d.getState().account?.email === chen, "Chen is back");
    expect(titles(d)).toEqual(["Only here"]);
    await d.close();
    d = device(chen, { kv: d.kv });
    await until(() => isLive(d), "the browser was opened again");
    expect(titles(d)).toEqual(["Only here"]);
  });

  it("keeps a sync that still runs for one person away from the next", async () => {
    const [me, them] = [someone(), someone()];
    const d = device(me);
    await until(() => isLive(d), "it is live");
    const request = hold(d);
    await d.addSnippets([{ code: "1", title: "Mine" }]);
    await request.reached;
    d.signIn(them);
    await until(() => d.getState().account?.email === them, "the next person is signed in");
    request.open();
    await until(() => isLive(d), "their library is live, without waiting for the next check");
    expect(titles(d)).toEqual([]);
    expect(titles(await ready(device(them)))).toEqual([]);
    d.signIn(me);
    await until(() => isLive(d) && titles(d).join() === "Mine", "the first person finds what was waiting");
    expect(titles(await ready(device(me)))).toEqual(["Mine"]);
  });

  it("doesn't end the next person's session because the last one's ran out", async () => {
    const [me, them] = [someone(), someone()];
    const d = device(me);
    await until(() => isLive(d), "it is live");
    // The server refuses the token, and the answer to renewing it is still on its way when somebody else signs in.
    const over = new ApiError(401, "Your sign-in ended.");
    let answer = () => {};
    const renewing = new Promise<void>((asked) => {
      d.gate = (refresh) => (refresh ? new Promise((_, fail) => { asked(); answer = () => { d.gate = undefined; fail(over); }; }) : Promise.reject(over));
    });
    void d.syncNow().catch(() => {});
    await renewing;
    d.signIn(them);
    await until(() => d.getState().account?.email === them, "the next person is signed in");
    answer();
    await until(() => isLive(d), "their library is live");
  });

  it("brings everything back when somebody signs out and in while a sync runs", async () => {
    const me = someone();
    const d = device(me);
    await d.addSnippets([{ code: "1", title: "One" }, { code: "2", title: "Two" }]);
    await until(() => isLive(d), "it is saved");
    const request = hold(d);
    void d.syncNow().catch(() => {});
    await request.reached;
    await d.signOut(false);
    d.signIn(me);
    await until(() => d.getState().account !== null, "they are back");
    request.open();
    await until(() => isLive(d), "it is live");
    expect(titles(d)).toEqual(["One", "Two"]);
  });

  it("follows a sign-out in another tab instead of signing in again", async () => {
    const me = someone();
    const kv = memoryKv();
    const session = { email: me as string | null };
    const tab = () => {
      const token = stack.supabase.signIn(me);
      const auth: Auth = {
        user: async () => (session.email ? { id: token.user.id, name: "x", email: me } : null),
        token: async () => { if (!session.email) throw new ApiError(401, "Signed out"); return token.access_token; },
        onChange: () => {}, signOut: async () => void (session.email = null),
      };
      const e = Object.assign(createEngine({ kv, auth, apiBase: URLS.api, live: true }), { kv, offline: false, endSession() {}, signIn() {} });
      opened.push(e);
      return e;
    };
    const [a, b] = [tab(), tab()];
    await a.addSnippets([{ code: "1", title: "One" }]);
    await until(() => isLive(a) && titles(b).includes("One"), "both tabs are live");
    await a.signOut(false);
    await until(() => b.getState().account === null, "the other tab follows");
    await new Promise((r) => setTimeout(r, 300));
    expect([a, b].map((t) => [t.getState().account, titles(t)])).toEqual([[null, []], [null, []]]);
  });

  it("asks to sign in again when the session ends, without touching the library", async () => {
    const me = someone();
    const d = device(me);
    await until(() => isLive(d), "it is live");
    d.endSession();
    await d.addSnippets([{ code: "1", title: "After the session ended" }]);
    await until(() => d.getState().live.state === "expired", "it notices");
    expect(titles(d)).toEqual(["After the session ended"]);
    expect(d.getState().account?.email).toBe(me);
    d.signIn(me);
    await until(() => isLive(d), "it carries on");
    expect(titles(await ready(device(me)))).toEqual(["After the session ended"]);
  });

  it("gives a snippet a new id when somebody else's account has that one", async () => {
    const [ana, bilal] = [device(someone()), device(someone())];
    const [s] = await ana.addSnippets([{ code: "mine", title: "Made by Ana" }]);
    await until(() => isLive(ana) && isLive(bilal), "both are live");
    // Versions before 0.10 kept one library per browser, whoever was signed in.
    await bilal.close();
    const id = bilal.getState().account!.id;
    await bilal.kv.write({ [`kura/${id}/s/${s.id}`]: { ...s, title: "Bilal's now", workspaceId: "ws_personal", dirty: true } }, []);
    const again = device(bilal.getState().account!.email, { kv: bilal.kv });
    await until(() => isLive(again), "it settles");
    expect(titles(again)).toEqual(["Bilal's now"]);
    expect(find(again, "Bilal's now").id).not.toBe(s.id);
    expect(titles(await ready(device(bilal.getState().account!.email)))).toEqual(["Bilal's now"]);
    expect(titles(await ready(device(ana.getState().account!.email)))).toEqual(["Made by Ana"]);
  });

  it("keeps an edit that was still waiting when the snippet was deleted for good elsewhere", async () => {
    const me = someone();
    const [a, b] = [device(me), device(me)];
    await a.addSnippets([{ code: "v1", title: "Edited" }, { code: "bin", title: "Binned" }]);
    await until(() => isLive(a) && titles(b).length === 2, "both have them");
    a.offline = true;
    await a.updateSnippet(find(a, "Edited").id, { code: "v2, not uploaded yet" });
    await a.trashSnippets([find(a, "Binned").id]);
    await new Promise((r) => setTimeout(r, 5));
    await b.deleteForever([find(b, "Edited").id, find(b, "Binned").id]);
    await until(() => isLive(b), "the deletion is known");
    a.offline = false;
    await a.syncNow();
    await until(() => titles(b).length > 0, "the edit is back");
    for (const d of [a, b]) {
      expect(titles(d)).toEqual(["Edited (my version)"]);
      expect(find(d, "Edited (my version)").code).toBe("v2, not uploaded yet");
      expect(d.getState().snippets).toHaveLength(1); // what was in the trash is gone for good
    }
  });

  it("uploads again what the server turns out not to have", async () => {
    const me = someone();
    const d = device(me);
    const [s] = await d.addSnippets([{ code: "1", title: "Believed saved" }]);
    await until(() => isLive(d), "it is saved");
    await d.close();
    // As if the account had been restored from an older backup.
    const id = d.getState().account!.id;
    const key = `kura/${id}/s/never-arrived`;
    const all = await d.kv.all();
    await d.kv.write({ [key]: { ...(all[`kura/${id}/s/${s.id}`] as object), id: "never-arrived", title: "Never arrived" } }, [`kura/${id}/sync`]);
    const again = device(me, { kv: d.kv });
    await until(() => isLive(again), "it settles");
    expect(titles(await ready(device(me)))).toEqual(["Believed saved", "Never arrived"]);
  });
});

const ready = async (d: Device) => {
  await until(() => isLive(d), "the device is live");
  return d;
};

describe.concurrent("teams", () => {
  it("shares live, respects roles, and keeps nothing after leaving", async () => {
    const [owner, guest] = [device(someone()), device(someone())];
    await until(() => isLive(owner) && isLive(guest), "both are live");
    const w = await owner.createWorkspace("Platform");
    const [s] = await owner.addSnippets([{ code: "deploy()", title: "Deploy" }]);
    // Straight away: the engine has to upload the workspace first.
    const invite = await owner.api<{ code: string }>(`/api/workspaces/${w.id}/invites`, { method: "POST", body: { role: "viewer" } });
    await guest.api(`/api/invites/${invite.code}/accept`, { method: "POST" });
    await until(() => titles(guest).includes("Deploy"), "the guest sees it");
    const there = guest.getState().workspaces.find((x) => x.id === w.id)!;
    expect(there).toMatchObject({ role: "viewer", shared: true, memberCount: 2 });
    await until(() => owner.getState().workspaces.find((x) => x.id === w.id)?.memberCount === 2, "the owner sees who joined");
    await expect(guest.updateSnippet(s.id, { title: "No" })).rejects.toThrow(/only view/);
    await expect(guest.addSnippets([{ code: "x", workspaceId: w.id }])).rejects.toThrow(/only view/);

    // A viewer may keep a copy; the original stays where it is.
    await guest.moveSnippets([s.id], guest.getState().workspaces.find((x) => x.isPersonal)!.id);
    expect(guest.getState().snippets.filter((x) => x.code === "deploy()" && !x.deletedAt)).toHaveLength(2);

    await owner.api(`/api/workspaces/${w.id}/members/${guest.getState().account!.id}`, { method: "PATCH", body: { role: "editor" } });
    await until(() => guest.getState().workspaces.find((x) => x.id === w.id)?.role === "editor", "the new role arrives");
    await guest.updateSnippet(s.id, { title: "Deploy, reviewed" });
    await until(() => titles(owner).includes("Deploy, reviewed"), "the edit reaches the owner");

    // An edit that hasn't gone up yet when access ends is kept, in the guest's own space.
    guest.offline = true;
    await guest.updateSnippet(s.id, { code: "deploy(now)", title: "Unsent" });
    await owner.api(`/api/workspaces/${w.id}/members/${guest.getState().account!.id}`, { method: "DELETE" });
    guest.offline = false;
    await guest.syncNow();
    await until(() => !guest.getState().workspaces.some((x) => x.id === w.id), "the workspace is gone for the guest");
    expect(guest.getState().snippets.some((x) => x.workspaceId === w.id)).toBe(false);
    expect(titles(guest)).toEqual(["Deploy", "Unsent (my version)"]);
    expect(find(owner, "Deploy, reviewed").code).toBe("deploy()");
  }, 20_000);
});

describe("when the live connection drops", () => {
  it("reconnects and catches up", async () => {
    const me = someone();
    const [a, b] = [device(me), device(me)];
    await until(() => isLive(a) && isLive(b), "both devices are live");
    stack.supabase.dropSockets();
    await a.addSnippets([{ code: "x", title: "While reconnecting" }]);
    await until(() => titles(b).includes("While reconnecting"), "it arrives after reconnecting", 9_000);
  }, 15_000);
});
