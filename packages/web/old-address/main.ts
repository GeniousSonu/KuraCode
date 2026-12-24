/**
 * What is left at app.genioussonu.me. Browsers keep the two addresses apart, so a library can't be read
 * from the new one. This page opens the new one and hands it over, window to window: nothing is uploaded.
 * Whoever has nothing here is taken there at once. The other end is packages/web/src/pages/Moved.tsx.
 */
import { idbKv } from "../src/host/idb.ts";
import { toJson } from "../../ui/src/transfer.ts";
import { isWaiting, pack, snippetsIn, type Parcel } from "./library.ts";

/** Both filled in by build.mjs. */
declare const NEW_ADDRESS: string;
declare const OLD_ADDRESS: string;
const DONE = "kuracode.moved";
/**
 * The app also ran at kuracode-web.vercel.app. The new address takes nothing from there, because anybody can
 * get that name once our project is gone. A library kept there goes along as a file.
 */
const direct = location.origin === OLD_ADDRESS;
const $ = (id: string) => document.getElementById(id)!;

const leave = () => location.replace(`${NEW_ADDRESS}/app${location.search}`);
const say = (text: string) => ($("say").textContent = text);

function show(parcel: Parcel): void {
  const count = snippetsIn(parcel).length;
  ($("there") as HTMLAnchorElement).href = `${NEW_ADDRESS}/app`;
  if (direct) $("what").textContent = count === 0 ? "What you kept in this browser comes with you." : count === 1 ? "The snippet you kept in this browser comes with you." : `The ${count.toLocaleString("en")} snippets you kept in this browser come with you.`;
  else {
    if (!count) return leave();
    $("what").textContent = `Save the ${count === 1 ? "snippet" : `${count.toLocaleString("en")} snippets`} you kept in this browser as a file. Then open the new address and drop the file on your library.`;
    $("take").hidden = $("how").hidden = true;
    $("file").classList.remove("line");
  }
  document.body.hidden = false;

  let there: Window | null = null;
  let waiting: ReturnType<typeof setTimeout> | undefined;
  addEventListener("message", ({ origin, source, data }: MessageEvent) => {
    if (origin !== NEW_ADDRESS || source !== there || !there) return;
    if (data?.kuracode === "ready") there.postMessage({ kuracode: "library", ...parcel }, NEW_ADDRESS);
    if (data?.kuracode === "failed") {
      clearTimeout(waiting);
      say("Your library couldn't be stored at the new address. It's still complete here. Free up some space, then try again, or save it as a file.");
    }
    if (data?.kuracode === "stored") {
      clearTimeout(waiting);
      localStorage.setItem(DONE, String(Date.now()));
      // Two places can't use one sign-in: whoever renews it first would end the other's.
      if (data.session && parcel.session) localStorage.removeItem(parcel.session.key);
      document.body.dataset.done = "";
      $("title").textContent = "Everything has arrived";
      $("what").textContent = "You can close this tab. From now on this address takes you to the new one.";
      say("");
    }
  });
  $("take").addEventListener("click", () => {
    say("");
    clearTimeout(waiting);
    there = open(`${NEW_ADDRESS}/moved`, "_blank");
    if (!there) return void say("Your browser blocked the new tab. Allow it for this page, then press the button again.");
    waiting = setTimeout(() => say("The new page hasn't answered. Try again, or save your library as a file and import it there."), 20_000);
  });
  $("file").addEventListener("click", () => {
    const url = URL.createObjectURL(new Blob([toJson(snippetsIn(parcel), "Everything")], { type: "application/json" }));
    Object.assign(document.createElement("a"), { href: url, download: "kuracode-library.json" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    say("Saved. At the new address, drop the file on your library or use Import.");
  });
}

// Signing in used to end here. The answer is in the part after #, which only this page can pass on.
if (/[#&](access_token|error)=/.test(location.hash)) location.replace(`${NEW_ADDRESS}/auth/callback${location.search}${location.hash}`);
else {
  void pack(idbKv()).then(
    (parcel) => (isWaiting(parcel, Number(localStorage.getItem(DONE) ?? 0)) ? show(parcel) : leave()),
    leave // nothing can be read here, so there is nothing to wait for
  );
}
// The app that used to open here offline is gone. Its worker has to go too (sw.js).
void navigator.serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => {});
