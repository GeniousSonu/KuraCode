/** What keeps the service up and tells us when it isn't: rate limits and error reports. */
import { createHash } from "node:crypto";
import type { IncomingMessage, Server } from "node:http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetDbForTests } from "../src/db.ts";
import { reportError } from "../src/errors.ts";
import { rateLimit, resetRateLimitsForTests } from "../src/ratelimit.ts";
import { createApiServer } from "../src/server.ts";

const from = (ip: string) => ({ headers: { "x-real-ip": ip } }) as unknown as IncomingMessage;
const realFetch = globalThis.fetch;
const settings = { ...process.env };

beforeEach(() => resetRateLimitsForTests());
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  for (const key of ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN", "SENTRY_SERVER_DSN", "DATABASE_URL"]) {
    if (settings[key] === undefined) delete process.env[key];
    else process.env[key] = settings[key];
  }
});

describe("rate limits", () => {
  it("counts per address and starts again after the window", async () => {
    vi.useFakeTimers();
    for (let i = 0; i < 3; i++) await rateLimit(from("1.1.1.1"), "code", 3, 60);
    await expect(rateLimit(from("1.1.1.1"), "code", 3, 60)).rejects.toMatchObject({ status: 429, retryAfter: 60 });
    await rateLimit(from("2.2.2.2"), "code", 3, 60);
    await rateLimit(from("1.1.1.1"), "other", 3, 60);
    vi.advanceTimersByTime(61_000);
    await rateLimit(from("1.1.1.1"), "code", 3, 60);
  });

  describe("with Upstash", () => {
    beforeEach(() => {
      process.env.UPSTASH_REDIS_REST_URL = "https://redis.example";
      process.env.UPSTASH_REDIS_REST_TOKEN = "secret";
    });

    it("counts there, under a hash of the address, and says how long to wait", async () => {
      let count = 0;
      const ask = vi.fn(async (_url: string, _init: RequestInit) => Response.json([{ result: ++count }, { result: 1 }, { result: 42 }]));
      vi.stubGlobal("fetch", ask);
      await rateLimit(from("1.1.1.1"), "code", 1, 60);
      await expect(rateLimit(from("1.1.1.1"), "code", 1, 60)).rejects.toMatchObject({ status: 429, retryAfter: 42 });

      const [url, init] = ask.mock.calls[0];
      const key = `ratelimit:code:${createHash("sha256").update("kuracode:1.1.1.1").digest("hex").slice(0, 20)}`;
      expect(url).toBe("https://redis.example/pipeline");
      expect(JSON.parse(String(init.body))).toEqual([["INCR", key], ["EXPIRE", key, 60, "NX"], ["TTL", key]]);
      expect(String(init.body)).not.toContain("1.1.1.1");
    });

    it.each([
      ["is down", async () => { throw new Error("connect ECONNREFUSED"); }],
      ["is over its quota", async () => Response.json({ error: "ERR max daily request limit exceeded" }, { status: 400 })],
      ["answers with an error", async () => Response.json([{ error: "WRONGTYPE" }, { result: 0 }, { result: -1 }])],
    ])("counts here when it %s, and leaves it alone for a while", async (_when, answer) => {
      vi.useFakeTimers();
      const ask = vi.fn(answer);
      vi.stubGlobal("fetch", ask);
      vi.spyOn(console, "warn").mockImplementation(() => {});
      await rateLimit(from("1.1.1.1"), "code", 1, 60);
      await expect(rateLimit(from("1.1.1.1"), "code", 1, 60)).rejects.toMatchObject({ status: 429 });
      expect(ask).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(16_000);
      await rateLimit(from("3.3.3.3"), "code", 1, 60);
      expect(ask).toHaveBeenCalledTimes(2);
    });
  });
});

describe("error reports", () => {
  const DSN = "https://publickey@o1.ingest.example/456";
  const sent = (send: ReturnType<typeof vi.fn>) => JSON.parse(String(send.mock.calls[0][1].body).split("\n")[2]);

  it("go nowhere unless they are switched on", async () => {
    const send = vi.fn();
    vi.stubGlobal("fetch", send);
    await reportError(new Error("x"), "GET /api/plans", "r1");
    expect(send).not.toHaveBeenCalled();
  });

  it("say what failed, and nothing about who or what", async () => {
    process.env.SENTRY_SERVER_DSN = DSN;
    const send = vi.fn(async () => new Response("{}"));
    vi.stubGlobal("fetch", send);
    const token = [{ alg: "HS256" }, { sub: "a" }, "signature"].map((part) => Buffer.from(JSON.stringify(part)).toString("base64url")).join(".");
    await reportError(Object.assign(new TypeError(`bad row for alice@example.com with ${token}`), { code: "23505", detail: "Key (code)=(const secret = 1)" }), "POST /api/sync/push", "r1");

    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://o1.ingest.example/api/456/envelope/");
    expect(new Headers(init.headers).get("x-sentry-auth")).toContain("sentry_key=publickey");
    expect(sent(send)).toMatchObject({ transaction: "POST /api/sync/push", tags: { request_id: "r1", code: "23505" }, exception: { values: [{ type: "TypeError", value: "bad row for [email] with [token]" }] } });
    expect(String(init.body)).not.toMatch(/alice|eyJhbGci|const secret/);
  });

  it("never get in the way of the answer", async () => {
    process.env.SENTRY_SERVER_DSN = DSN;
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    await reportError(new Error("x"), "GET /api/plans", "r1");
    process.env.SENTRY_SERVER_DSN = "not an address";
    await reportError(new Error("x"), "GET /api/plans", "r1");
  });

  it("come from the server with the route, not the address somebody asked for", async () => {
    await resetDbForTests();
    process.env.DATABASE_URL = "postgresql://nobody:nothing@127.0.0.1:1/none";
    process.env.SENTRY_SERVER_DSN = DSN;
    const send = vi.fn(async (url: string, init?: RequestInit) => (String(url).startsWith("https://o1.") ? new Response("{}") : realFetch(url, init)));
    vi.stubGlobal("fetch", send);
    vi.spyOn(console, "error").mockImplementation(() => {});
    const server: Server = createApiServer();
    await new Promise<void>((done) => server.listen(0, done));
    try {
      const address = server.address() as { port: number };
      const answer = await realFetch(`http://127.0.0.1:${address.port}/api/shares/a-secret-link`);
      expect(answer.status).toBe(503);
      expect(send).toHaveBeenCalledTimes(1);
      expect(sent(send).transaction).toBe("GET /api/shares/:id");
      expect(String((send.mock.calls[0] as unknown as [string, RequestInit])[1].body)).not.toContain("a-secret-link");
    } finally {
      await new Promise((done) => server.close(done));
      await resetDbForTests();
    }
  });
});
