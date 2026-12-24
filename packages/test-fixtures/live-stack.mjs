/**
 * Everything KuraCode needs to run signed in, on this machine, without accounts:
 *
 *  - the real API (packages/api) on its in-process Postgres, in its own process
 *  - a stand-in for the two Supabase features it uses: who a token belongs to, and
 *    Realtime Broadcast (a WebSocket speaking the same Phoenix messages)
 *  - the built web app, at the addresses it has on the site, with the API passed on under /api
 *
 * Used by the two-device end-to-end tests. Ports are fixed because the clients are built with them.
 */
import { spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import http from "node:http";
import { fileURLToPath } from "node:url";
import { serveSite } from "./serve-site.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
export const PORTS = { supabase: 8941, api: 8942, web: 8943, old: 8944 };
export const URLS = { supabase: `http://localhost:${PORTS.supabase}`, api: `http://localhost:${PORTS.api}`, web: `http://localhost:${PORTS.web}`, old: `http://localhost:${PORTS.old}` };
export const ANON_KEY = "test-anon-key";

const listen = (server, port) => new Promise((resolve, reject) => server.once("error", reject).listen(port, "localhost", resolve));

// ---- Just enough WebSocket for small text messages -------------------------------------------

function acceptWebSocket(req, socket, onMessage, onClose) {
  const accept = createHash("sha1").update(req.headers["sec-websocket-key"] + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  let buffer = Buffer.alloc(0);
  socket.on("data", (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length >= 2) {
      let length = buffer[1] & 0x7f;
      let at = 2;
      if (length === 126) {
        if (buffer.length < 4) return;
        length = buffer.readUInt16BE(2);
        at = 4;
      }
      if (buffer.length < at + 4 + length) return;
      const mask = buffer.subarray(at, at + 4);
      const data = Buffer.from(buffer.subarray(at + 4, at + 4 + length)).map((b, i) => b ^ mask[i % 4]);
      const opcode = buffer[0] & 0x0f;
      buffer = buffer.subarray(at + 4 + length);
      if (opcode === 8) return socket.end();
      if (opcode === 1) onMessage(data.toString("utf8"));
    }
  });
  socket.on("close", onClose);
  socket.on("error", onClose);
  return (text) => {
    const data = Buffer.from(text);
    const head = data.length < 126 ? Buffer.from([0x81, data.length]) : Buffer.from([0x81, 126, data.length >> 8, data.length & 0xff]);
    if (!socket.destroyed) socket.write(Buffer.concat([head, data]));
  };
}

// ---- Supabase stand-in ------------------------------------------------------------------------

function fakeSupabase() {
  const users = new Map();
  const clients = new Set();
  const stats = { pings: 0 };
  const server = http.createServer((req, res) => {
    const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" };
    const send = (status, body) => res.writeHead(status, { "Content-Type": "application/json", ...cors }).end(body === undefined ? "" : JSON.stringify(body));
    const { pathname } = new URL(req.url, "http://x");
    if (req.method === "OPTIONS") return send(204);
    if (pathname === "/auth/v1/health") return send(200, { name: "fake" });
    if (pathname === "/auth/v1/logout") return send(204);
    if (pathname === "/auth/v1/user") {
      const user = users.get((req.headers.authorization ?? "").replace("Bearer ", ""));
      return user ? send(200, user) : send(401, { message: "invalid token" });
    }
    if (pathname === "/realtime/v1/api/broadcast") {
      let body = "";
      req.on("data", (d) => (body += d)).on("end", () => {
        for (const { topic, event, payload } of JSON.parse(body).messages) {
          stats.pings++;
          for (const c of clients) if (c.topics.has(`realtime:${topic}`)) c.send(JSON.stringify({ topic: `realtime:${topic}`, event: "broadcast", ref: null, payload: { type: "broadcast", event, payload } }));
        }
        send(202);
      });
      return;
    }
    send(404, { message: "not part of the stand-in" });
  });
  server.on("upgrade", (req, socket) => {
    const client = { topics: new Set(), socket };
    client.send = acceptWebSocket(
      req,
      socket,
      (text) => {
        const { topic, event, ref } = JSON.parse(text);
        if (event === "phx_join") client.topics.add(topic);
        client.send(JSON.stringify({ topic, event: "phx_reply", ref, payload: { status: "ok", response: {} } }));
      },
      () => clients.delete(client)
    );
    clients.add(client);
  });
  return {
    server,
    stats,
    /** How many clients hold a live socket right now. */
    connected: () => [...clients].filter((c) => c.topics.size > 0).length,
    /** Cuts every live socket, as a network drop would. */
    dropSockets: () => clients.forEach((c) => c.socket.destroy()),
    /** Somebody's sign-in record is deleted. Who signs in with that address again gets a new id. */
    forget: (email) => users.forEach((user, token) => user.email === email && users.delete(token)),
    /** A signed-in session in the shape supabase-js keeps in localStorage. */
    signIn(email, name = email.split("@")[0]) {
      const existing = [...users.values()].find((u) => u.email === email);
      const user = existing ?? { id: randomUUID(), aud: "authenticated", role: "authenticated", email, user_metadata: { full_name: name }, app_metadata: { provider: "github" }, created_at: new Date().toISOString() };
      const expiresAt = Math.floor(Date.now() / 1000) + 3600;
      const part = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
      const access_token = `${part({ alg: "HS256", typ: "JWT" })}.${part({ sub: user.id, email, exp: expiresAt, jti: randomUUID(), amr: [{ method: "oauth", timestamp: Math.floor(Date.now() / 1000) }] })}.${part("signature")}`;
      users.set(access_token, user);
      return { access_token, refresh_token: randomUUID(), token_type: "bearer", expires_in: 3600, expires_at: expiresAt, user };
    },
  };
}

/**
 * Starts all of it. `site` is a folder with the web app, built with URLS above, under app/; `old` is a build of
 * the page at the app's old address. Leave them out to do without.
 */
export async function startLiveStack({ site, old, apiEnv = {} } = {}) {
  const supabase = fakeSupabase();
  await listen(supabase.server, PORTS.supabase);
  const swap = (value) => value.replace("https://*.supabase.co", URLS.supabase).replace("wss://*.supabase.co", URLS.supabase.replace("http", "ws"));
  const web = site ? serveSite(site, { api: URLS.api, swap }) : null;
  if (web) await listen(web, PORTS.web);
  const before = old ? serveSite(old, { config: new URL("../web/vercel.json", import.meta.url), swap: (value) => value.replace("https://kuracode.wefik.world", URLS.web) }) : null;
  if (before) await listen(before, PORTS.old);

  let log = "";
  const api = spawn(process.execPath, ["--experimental-strip-types", "--no-warnings", "packages/api/src/server.ts"], {
    cwd: ROOT,
    env: {
      PATH: process.env.PATH, HOME: process.env.HOME, NODE_ENV: "test", PORT: String(PORTS.api), JWT_SECRET: "live-stack-secret-that-is-long-enough-for-hs256",
      SUPABASE_URL: URLS.supabase, SUPABASE_ANON_KEY: ANON_KEY, APP_BASE_URL: URLS.web, API_BASE_URL: URLS.api, ...apiEnv,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  api.stdout.on("data", (d) => (log += d));
  api.stderr.on("data", (d) => (log += d));

  const close = async () => {
    // Wait for it to be gone: a run that starts right after this one must not talk to this one's data.
    if (api.exitCode === null) {
      const gone = new Promise((r) => api.once("exit", r));
      api.kill();
      const force = setTimeout(() => api.kill("SIGKILL"), 1_500);
      await gone;
      clearTimeout(force);
    }
    for (const s of [supabase.server, web, before]) {
      s?.closeAllConnections?.();
      await new Promise((r) => (s ? s.close(r) : r()));
    }
  };
  const deadline = Date.now() + 20_000;
  for (;;) {
    // /api/plans needs no database; the pull below makes sure the schema is ready too.
    const ok = await fetch(`${URLS.api}/healthz`).then((r) => r.ok, () => false);
    if (ok && api.exitCode === null && log.includes(String(PORTS.api))) break;
    if (Date.now() > deadline || api.exitCode !== null) {
      await close();
      throw new Error(`The API didn't start:\n${log.slice(-2000)}`);
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  const warm = supabase.signIn("warmup@example.com");
  const first = await fetch(`${URLS.api}/api/sync/pull?cursor=0`, { headers: { Authorization: `Bearer ${warm.access_token}` } });
  if (!first.ok) {
    await close();
    throw new Error(`The API can't sync: HTTP ${first.status}\n${log.slice(-2000)}`);
  }
  return { supabase, close, apiLog: () => log };
}
