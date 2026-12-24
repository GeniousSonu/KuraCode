/*
 * Opens KuraCode without a network. vite.config.ts fills in FILES and VERSION at build time.
 *
 * Pages come from the network first, so a new version shows on the next visit; without one, any
 * page opens from the copy stored here. Built files never change, so the stored copy is used.
 * The API, downloads and release.json are never stored.
 */
const FILES = __FILES__;
const CACHE = "kuracode-__VERSION__";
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
  if (request.mode === "navigate") return event.respondWith(page(request));
  if (FILES.includes(url.pathname)) event.respondWith(caches.match(url.pathname).then((stored) => stored ?? fetch(request)));
});

async function page(request) {
  const stored = await caches.match("/");
  try {
    return await fetch(request, stored ? { signal: AbortSignal.timeout(SLOW) } : undefined);
  } catch (err) {
    if (stored) return stored;
    throw err;
  }
}
