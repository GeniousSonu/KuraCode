/*
 * Opens KuraCode without a network. vite.config.ts fills in FILES and VERSION at build time.
 *
 * Pages come from the network first, so a new version shows on the next visit. Without one, the
 * app's pages open from the copy stored here, and any other page of the site says that it needs the
 * internet. Built files never change, so the stored copy is used. The API and downloads are never stored.
 */
const FILES = __FILES__;
const CACHE = "kuracode-__VERSION__";
const SHELL = "/app";
const APP = /^\/(app|s|join|device|auth|moved)(\/|$)/;
const SLOW = 4000;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((names) => Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;
  if (request.mode === "navigate") return event.respondWith(page(request, APP.test(url.pathname)));
  if (FILES.includes(url.pathname)) event.respondWith(caches.match(url.pathname).then((stored) => stored ?? fetch(request)));
});

async function page(request, app) {
  const stored = await caches.match(SHELL);
  try {
    return await fetch(request, stored && app ? { signal: AbortSignal.timeout(SLOW) } : undefined);
  } catch (err) {
    if (stored) return stored;
    throw err;
  }
}
