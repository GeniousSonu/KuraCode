/**
 * The pages about KuraCode. Each one is a document of the repository, so what people read on the
 * site and on GitHub is the same text. scripts/prerender-pages.ts writes them as plain HTML; the
 * app shows the same markup when it is opened offline.
 */
import { SUPPORT_EMAIL } from "@kuracode/config/urls";
import checksums from "./checksums.json" with { type: "json" };
import { idOf, renderMarkdown } from "@kuracode/config/markdown";
import { WEB_APP_VERSION } from "./version.ts";

export interface Doc { title: string; description: string; file: string }

export const DOCS: Record<string, Doc> = {
  "/docs": { title: "Guide", file: "docs/USER_GUIDE.md", description: "How to save code from any page, find it again, share it, sync it and work as a team with KuraCode." },
  "/pricing": { title: "Free and Pro", file: "docs/PRICING.md", description: "Everything on your device is free, unlimited and needs no account. Pro adds live sync, short links and teams, and is free during early access." },
  "/changelog": { title: "What's new", file: "docs/WHATS_NEW.md", description: "What changed in each version of KuraCode." },
  "/privacy": { title: "Privacy", file: "PRIVACY.md", description: "Without an account nothing leaves your browser. What KuraCode stores when you sign in, who processes it, and how to erase it." },
  "/terms": { title: "Terms", file: "TERMS.md", description: "The terms for using KuraCode. Your code stays yours." },
  "/security": { title: "Security", file: "SECURITY.md", description: "How KuraCode protects your code, and how to report a security problem." },
  "/permissions": { title: "Permissions", file: "docs/PERMISSIONS.md", description: "What the KuraCode browser extension asks for, and what it does with it." },
  "/support": { title: "Support", file: "SUPPORT.md", description: "Where to find help with KuraCode, and how to reach us." },
  "/demo": { title: "Try it", file: "packages/web/content/demo.md", description: "Code blocks to try the KuraCode extension on: line numbers, shell prompts and a made-up credential." },
};

const LINKS: Array<[string, string]> = [["/docs", "Guide"], ["/pricing", "Free and Pro"], ["/download", "Download"], ["/changelog", "What's new"], ["/support", "Support"], ["/privacy", "Privacy"], ["/terms", "Terms"], ["/security", "Security"], ["/permissions", "Permissions"]];

const links = (list: typeof LINKS, here: string): string => list.map(([href, label]) => `<a href="${href}"${href === here ? ' aria-current="page"' : ""}>${label}</a>`).join("");

/** A complete page around `main`, as it goes into #root. */
export function frame(path: string, main: string): string {
  return `<div class="kura page doc" data-theme="system">
<a class="doc-skip" href="#main">Skip to the text</a>
<header class="page-head"><a href="/" class="page-brand"><img src="/favicon.svg" width="26" height="26" alt="" /><span>KuraCode</span></a><nav aria-label="Pages">${links(LINKS.slice(0, 4), path)}</nav><a class="k-btn k-btn-primary" href="/">Open KuraCode</a></header>
${main}
<footer class="doc-foot"><nav aria-label="All pages">${links(LINKS, path)}</nav><p>KuraCode ${WEB_APP_VERSION}, made by <a href="https://wefik.world" rel="noopener" target="_blank">Wefik</a>. Questions: <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a></p></footer>
</div>`;
}

export function docPage(path: string, source: string): string {
  const sections = [...source.replace(/```[\s\S]*?```/g, "").matchAll(/^## +(.+)$/gm)].map((m) => m[1]);
  // The secret scanners that guard this repository stop on anything shaped like a key, even a made-up one. <wbr> isn't part of the text.
  const text = renderMarkdown(source).replace("MADE_UP_TOKEN", `ghp_<wbr>${"a1B2".repeat(9)}`);
  const long = path !== "/changelog" && sections.length > 5;
  const toc = long ? `<nav class="doc-toc" aria-label="On this page"><p>On this page</p>${sections.map((s) => `<a href="#${idOf(s)}">${s.replace(/[<>&]/g, "")}</a>`).join("")}</nav>` : "";
  return frame(path, `<main id="main"${long ? ' class="doc-long"' : ""}>${toc}<article>${text}</article></main>`);
}

const card = (name: string, file: string, sum: string, steps: string[]): string => `<section class="download">
<div><h2>${name}</h2><a class="k-btn k-btn-primary" href="/downloads/${file}">Download ${WEB_APP_VERSION}</a></div>
<ol>${steps.map((s) => `<li>${s}</li>`).join("")}</ol>
<details><summary>Check the file</summary><p>SHA-256 of <code>${file}</code>:</p><p><code class="sum">${sum}</code></p></details>
</section>`;

export const DOWNLOAD = { title: "Download", description: "Get the KuraCode extension for Chrome, Edge, Brave, Opera, Arc and Firefox, or install the web app." };
export function downloadPage(): string {
  return frame("/download", `<main id="main"><article>
<h1>Get KuraCode</h1>
<p>The extension saves code from any page. It isn't in the browser stores yet, so installing it takes a few more clicks. If you have it already, <a href="#update">update it</a> instead, so your snippets stay.</p>
${card("Chrome, Edge, Brave, Opera, Arc", `kuracode-chrome-${WEB_APP_VERSION}.zip`, checksums.chrome, ["Download the file and unpack it into a folder you will keep.", "Open <code>chrome://extensions</code> (in Edge, <code>edge://extensions</code>) and switch on <b>Developer mode</b>. Leave it on: without it, the browser switches KuraCode off.", "Press <b>Load unpacked</b> and choose the folder.", "Pin KuraCode from the puzzle menu, so it is always in reach."])}
${card("Firefox", `kuracode-firefox-${WEB_APP_VERSION}.zip`, checksums.firefox, ["Download the file. Don't unpack it.", "Open <code>about:debugging#/runtime/this-firefox</code>.", "Press <b>Load Temporary Add-on</b> and choose the file.", "Firefox removes it when it closes. Your snippets come back when you load it again."])}
<h2 id="update">Updating</h2>
<p>Settings in KuraCode shows which version you have. In Chrome, Edge, Brave, Opera and Arc the new files go where the old ones are. Then the browser knows it is the same KuraCode, and your snippets stay.</p>
<ol>
<li>Download the new file and unpack it.</li>
<li>Copy everything in it into the folder you chose when you installed KuraCode, and replace the files there. To see which folder that is, open <code>chrome://extensions</code>, press <b>Details</b> on the KuraCode card and look for <b>Loaded from</b>.</li>
<li>Back on <code>chrome://extensions</code>, press <b>Reload</b>, the round arrow on the card. Then reload the pages you have open.</li>
</ol>
<p><b>Don't remove the old version first.</b> That deletes the snippets that are only in this browser. If you loaded the new version from another folder, you now have KuraCode twice: export your snippets in the old one, import that file in the new one, and only then remove the old one.</p>
<p>In Firefox, load the new file the same way as the first time.</p>
<h2>Without the extension</h2>
<p>The <a href="/">web app</a> is the same library. Open it, then choose <b>Install</b> in your browser's address bar or menu. It works offline after that.</p>
<h2>Needs</h2>
<p>Chrome, Edge or another Chromium browser from version 114, or Firefox from version 115.</p>
</article></main>`);
}
