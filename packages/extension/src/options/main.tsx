import { useEffect, useState, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { Button, Choice, Dialog, Logo, Notice } from "@kuracode/ui";
import "@kuracode/ui/styles.css";
import "../app/app.css";
import { browserPlatform } from "@kuracode/ui/platform";
import { getAppUrls } from "@kuracode/config/urls";
import { DEFAULT_INLINE_SETTINGS, getInlineSettings, saveInlineSettings, type InlineSettings } from "../shared/inline-settings.ts";
import { openLibrary } from "../shared/library.ts";
import { EXTENSION_VERSION } from "../shared/version.ts";

const library = openLibrary(false);
const isFirefox = navigator.userAgent.includes("Firefox/");

function Options() {
  const { prefs, snippets, live, account } = useSyncExternalStore(library.subscribe, library.getState);
  const [settings, setSettings] = useState<InlineSettings>(DEFAULT_INLINE_SETTINGS);
  const [erasing, setErasing] = useState(false);
  const [note, setNote] = useState("");
  useEffect(() => void getInlineSettings().then(setSettings), []);
  const save = (patch: Partial<InlineSettings>) => {
    setSettings({ ...settings, ...patch });
    void saveInlineSettings(patch).then(() => setNote("Saved"), () => setNote("Your browser couldn't save that. Try again."));
  };
  const details = () =>
    JSON.stringify({ version: EXTENSION_VERSION, browser: navigator.userAgent, snippets: snippets.length, keptOnThisDevice: snippets.filter((s) => s.localOnly).length, signedIn: Boolean(account), sync: live, saveButton: settings.mode, sitesOff: settings.disabledHosts.length }, null, 2);

  return (
    <div className="kura options" data-theme={prefs.theme}>
      <main>
        <header><Logo size={30} /><h1>KuraCode settings</h1></header>

        <section>
          <h2>Save button on web pages</h2>
          <Choice label="Show it on code blocks" value={settings.mode} onChange={(mode) => save({ mode })} options={[["hover", "When I point at them"], ["always", "Always"], ["off", "Never"]]} />
          <p>You can always select code and press {navigator.userAgent.includes("Mac") ? "⌘ Shift S" : "Ctrl Shift S"}, or right-click the selection.</p>
        </section>

        <section>
          <h2>Sites without the button</h2>
          {settings.disabledHosts.length ? (
            <ul>
              {settings.disabledHosts.map((host) => (
                <li key={host}><span>{host}</span><Button variant="ghost" onClick={() => save({ disabledHosts: settings.disabledHosts.filter((h) => h !== host) })}>Turn on again</Button></li>
              ))}
            </ul>
          ) : <p>The button works on every site. To turn it off on one, open that site and use the switch in the popup's settings.</p>}
        </section>

        <section>
          <h2>Privacy</h2>
          <label className="k-toggle"><span>Leave out page addresses and titles when saving</span><input type="checkbox" role="switch" checked={settings.omitSourcePage} onChange={(e) => save({ omitSourcePage: e.target.checked })} /></label>
          <p>New snippets then keep only the name of the site, like github.com. Snippets you already have stay as they are.</p>
        </section>

        <section>
          <h2>Shortcuts</h2>
          <p>Change the keys that save a selection or open KuraCode in your browser's own shortcut settings.{isFirefox && " In Firefox: Add-ons and themes, the gear menu, Manage Extension Shortcuts."}</p>
          {!isFirefox && <Button icon="keyboard" onClick={() => void chrome.tabs.create({ url: "chrome://extensions/shortcuts" })}>Open shortcut settings</Button>}
        </section>

        <section>
          <h2>Help</h2>
          <p>KuraCode {EXTENSION_VERSION}. When you report a problem, these details help. They contain numbers and settings, never your code.</p>
          <div className="options-row">
            <Button icon="copy" onClick={() => void browserPlatform.copyText(details()).then(() => setNote("Details copied"), () => setNote("Your browser blocked copying."))}>Copy details</Button>
            <Button icon="external" onClick={() => void chrome.tabs.create({ url: getAppUrls().supportUrl })}>Get help</Button>
          </div>
        </section>

        <section>
          <h2>Start over</h2>
          <p>Erases every snippet, workspace and setting the extension keeps in this browser, and signs it out. {account ? "What is in your account stays there." : ""}</p>
          <Button variant="danger" onClick={() => setErasing(true)}>Erase everything here…</Button>
        </section>
        <p role="status" className="k-muted">{note}</p>
      </main>
      {erasing && <Erase count={snippets.length} close={() => setErasing(false)} />}
    </div>
  );
}

function Erase({ count, close }: { count: number; close: () => void }) {
  const waiting = library.getState().live.pending;
  const erase = async () => {
    await library.signOut(false).catch(() => {});
    await library.close();
    await chrome.storage.local.clear();
    localStorage.clear();
    chrome.runtime.reload();
  };
  return (
    <Dialog title="Erase everything in this browser?" size="sm" onClose={close} footer={<><Button data-autofocus onClick={close}>Cancel</Button><Button variant="danger" onClick={() => void erase()}>Erase</Button></>}>
      <p>{count === 1 ? "1 snippet" : `${count.toLocaleString()} snippets`} and all settings are removed. This can't be undone.</p>
      <Notice tone="warn">Export what you want to keep first: open KuraCode, then the menu, then Export.{waiting > 0 ? ` ${waiting} changes haven't been uploaded yet.` : ""}</Notice>
    </Dialog>
  );
}

createRoot(document.getElementById("app")!).render(<Options />);
