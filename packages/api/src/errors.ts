/**
 * Unexpected errors go to Sentry when SENTRY_SERVER_DSN is set: what failed and in which route.
 * Never the request, who sent it or what was in it. That is why this is one plain request and not
 * Sentry's own package, which collects all of that by itself.
 */
import { randomUUID } from "node:crypto";
import { API_SERVER_VERSION } from "./version.ts";

const clean = (text: string, max: number): string =>
  text.replace(/[\w.%+-]+@[\w.-]+\.[a-z]{2,}/gi, "[email]").replace(/\b(?:kura_[a-z]+_|eyJ)[\w.-]+/g, "[token]").slice(0, max);

export async function reportError(problem: unknown, route: string, requestId: string): Promise<void> {
  const dsn = process.env.SENTRY_SERVER_DSN;
  if (!dsn) return;
  try {
    const { origin, host, protocol, pathname, username } = new URL(dsn);
    if (!username) throw new Error(`SENTRY_SERVER_DSN has no key: ${origin}`);
    const err = problem instanceof Error ? problem : new Error(String(problem));
    const code = (err as { code?: unknown }).code;
    const event_id = randomUUID().replaceAll("-", "");
    const event = {
      event_id,
      timestamp: Date.now() / 1000,
      platform: "node",
      level: "error",
      release: `kuracode-api@${API_SERVER_VERSION}`,
      environment: process.env.VERCEL_ENV ?? "development",
      transaction: route,
      tags: { request_id: requestId, ...(code ? { code: String(code) } : {}) },
      exception: { values: [{ type: err.name, value: clean(err.message, 500) }] },
      extra: { stack: clean(err.stack ?? "", 4000) },
    };
    await fetch(`${protocol}//${host}/api${pathname}/envelope/`, {
      method: "POST",
      headers: { "Content-Type": "application/x-sentry-envelope", "X-Sentry-Auth": `Sentry sentry_version=7, sentry_client=kuracode-api/1, sentry_key=${username}` },
      body: [{ event_id, sent_at: new Date().toISOString() }, { type: "event" }, event].map((part) => JSON.stringify(part)).join("\n"),
      signal: AbortSignal.timeout(1500),
    });
  } catch (err) {
    console.warn("[KuraCode API] error report not sent:", (err as Error).message);
  }
}
