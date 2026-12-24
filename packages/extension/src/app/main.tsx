/** The popup, the side panel and the full-page library: one page, sized by where it opens. */
import { createRoot } from "react-dom/client";
import { LibraryApp, type InitialAction, type LibraryHost } from "@kuracode/ui";
import "@kuracode/ui/styles.css";
import "./app.css";
import { browserPlatform } from "@kuracode/ui/platform";
import { getAppUrls } from "@kuracode/config/urls";
import { getInlineSettings, isInlineEnabledForHost, toggleHostDisabled } from "../shared/inline-settings.ts";
import { openLibrary } from "../shared/library.ts";
import { tellWorker } from "../shared/messages.ts";
import { LIBRARY_PAGE, openSidePanel } from "../shared/side-panel.ts";
import { EXTENSION_VERSION } from "../shared/version.ts";
import { SignIn } from "./SignIn.tsx";

const popup = document.documentElement.dataset.surface === "popup";
const openTab = (url: string) => void chrome.tabs.create({ url });
const canOpenPanel = popup && Boolean(chrome.sidePanel?.open || (globalThis as { browser?: { sidebarAction?: unknown } }).browser?.sidebarAction);

const host: LibraryHost = {
  ...openLibrary(true),
  ...browserPlatform,
  surface: popup ? "popup" : "sidepanel",
  version: EXTENSION_VERSION,
  appUrl: getAppUrls().appBaseUrl,
  SignIn,
  openUrl: openTab,
  openSettings: () => void chrome.runtime.openOptionsPage(),
  openInTab: innerWidth < 720 ? () => openTab(chrome.runtime.getURL(LIBRARY_PAGE)) : undefined,
  ...(canOpenPanel ? { openSidePanel } : {}),
  async currentSite() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.url?.startsWith("http")) return null;
    const name = new URL(tab.url).hostname;
    return { name, on: isInlineEnabledForHost(await getInlineSettings(), name), toggle: async () => void (await toggleHostDisabled(name)) };
  },
};

// A change made right before the popup closes still goes up at once.
addEventListener("pagehide", () => {
  if (host.getState().account && host.getState().live.pending > 0) void tellWorker({ kind: "kuracode:sync" }).catch(() => {});
});

const open = new URLSearchParams(location.hash.slice(1)).get("open");
const action: InitialAction | undefined = open ? { kind: "open", snippetId: open } : undefined;
createRoot(document.getElementById("app")!).render(<LibraryApp host={host} initialAction={action} />);
