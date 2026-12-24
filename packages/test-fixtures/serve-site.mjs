/**
 * The site the way Vercel serves it: packages/home/vercel.json decides about addresses, headers and what
 * is passed on. For the browser tests of the site, and for the app in the local live system.
 *
 *   node serve-site.mjs <folder> <port> [vercel.json]
 */
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2", ".json": "application/json", ".webmanifest": "application/manifest+json", ".ico": "image/x-icon", ".xml": "application/xml", ".txt": "text/plain; charset=utf-8", ".zip": "application/zip" };

/**
 * A `source` of vercel.json as a function: null, or the values of its names. It knows what our files use:
 * `:name`, `:name(pattern)`, `:name*` and `:name+` for several segments, and `(pattern)`.
 */
function compile(source) {
  const names = [];
  let re = "";
  let i = 0;
  const group = () => {
    const start = ++i;
    for (let depth = 1; depth; i++) {
      if (source[i] === "\\") i++;
      else if (source[i] === "(") depth++;
      else if (source[i] === ")") depth--;
    }
    return source.slice(start, i - 1);
  };
  while (i < source.length) {
    if (source[i] === "(") {
      names.push(String(names.length + 1));
      re += `(${group()})`;
    } else if (source[i] === ":") {
      const name = /^\w+/.exec(source.slice(++i))[0];
      i += name.length;
      names.push(name);
      const one = source[i] === "(" ? group() : "[^/]+";
      const many = "*+".includes(source[i] ?? " ") ? source[i++] : "";
      // The slash in front belongs to the segments: without them it isn't there either.
      if (many) re = re.replace(/\/$/, many === "*" ? `(?:/(${one}(?:/${one})*))?` : `/(${one}(?:/${one})*)`);
      else re += `(${one})`;
    } else re += source[i++].replace(/[.*+?^${}|[\]\\]/g, "\\$&");
  }
  const pattern = new RegExp(`^${re}$`);
  return (pathname) => {
    const found = pattern.exec(pathname);
    return found && Object.fromEntries(names.map((name, n) => [name, found[n + 1] ?? ""]));
  };
}
const fill = (destination, values) => destination.replace(/:(\w+)[*+]?/g, (all, name) => values[name] ?? all);

/**
 * `config` is the vercel.json to go by. `api` answers what goes on to the API; without it that part of the
 * site is missing. `swap` changes addresses in headers and redirects, for stand-ins on this machine.
 */
export function serveSite(dist, { config = new URL("../home/vercel.json", import.meta.url), api, swap = (value) => value } = {}) {
  const { redirects = [], rewrites = [], headers = [] } = JSON.parse(readFileSync(config, "utf8"));
  const rules = (list) => list.map((rule) => ({ ...rule, match: compile(rule.source) }));
  const [moves, passes, extras] = [redirects, rewrites, headers].map(rules);
  /** Where the first rule that fits leads, or null. */
  const goes = (list, pathname) => {
    for (const { match, destination } of list) {
      const values = match(pathname);
      if (values) return fill(destination, values);
    }
    return null;
  };
  const root = path.resolve(dist);
  const find = (p) => [p, `${p}.html`, `${p}/index.html`].map((x) => path.join(root, x)).find((x) => x.startsWith(root + path.sep) && existsSync(x) && statSync(x).isFile());

  return http.createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    const pathname = decodeURIComponent(url.pathname);
    const moved = goes(moves, pathname);
    if (moved) return res.writeHead(308, { Location: swap(moved) + url.search }).end();
    // cleanUrls: a page has one address, and it doesn't end in .html.
    if (pathname.endsWith(".html")) return res.writeHead(308, { Location: pathname.replace(/(\/index)?\.html$/, "") || "/" }).end();
    const passed = find(pathname) ? null : goes(passes, pathname);
    if (passed?.startsWith("https:")) {
      if (!api || !pathname.startsWith("/api/")) return res.writeHead(502).end();
      const on = http.request(`${api}${req.url}`, { method: req.method, headers: { ...req.headers, host: new URL(api).host } }, (answer) => {
        res.writeHead(answer.statusCode, answer.headers);
        answer.pipe(res);
      });
      on.on("error", () => (res.headersSent ? res.destroy() : res.writeHead(502).end()));
      return req.pipe(on);
    }
    const known = find(passed ?? pathname);
    const file = known ?? path.join(root, "404.html");
    const extra = extras.filter((rule) => rule.match(pathname)).flatMap((rule) => rule.headers).filter((h) => h.key !== "Strict-Transport-Security");
    res.writeHead(known ? 200 : 404, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream", ...Object.fromEntries(extra.map((h) => [h.key, swap(h.value)])) });
    if (existsSync(file)) createReadStream(file).pipe(res);
    else res.end("Not found");
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [dist, port, config] = process.argv.slice(2);
  serveSite(dist, config ? { config } : {}).listen(Number(port), "localhost", () => console.info(`http://localhost:${port}`));
}
