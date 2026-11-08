import * as Sentry from "@sentry/node";
import { nodeProfilingIntegration } from "@sentry/profiling-node";
import { scrubErrorPayload } from "@kuracode/adapters";

let isInitialized = false;

export function initSentry() {
  const dsn = process.env.SENTRY_SERVER_DSN || process.env.PUBLIC_SENTRY_DSN;
  if (!dsn || isInitialized) return;

  Sentry.init({
    dsn,
    integrations: [
      nodeProfilingIntegration(),
    ],
    tracesSampleRate: 1.0,
    profileSessionSampleRate: 1.0,
    profileLifecycle: "trace",
    environment: process.env.NODE_ENV || "development",
    beforeSend(event) {
      if (event.extra) {
        event.extra = scrubErrorPayload(event.extra as Record<string, unknown>);
      }
      return event;
    },
  });

  isInitialized = true;
}

export async function triggerSentryTestVerification(): Promise<{ eventId?: string; spanName: string }> {
  initSentry();
  let eventId: string | undefined;

  Sentry.startSpan(
    {
      op: "test",
      name: "My First Test Span",
    },
    () => {
      try {
        Sentry.logger?.info?.("User triggered test error", {
          action: "test_error",
        });
        Sentry.metrics?.count?.("test_counter", 1);
        throw new Error("KuraCode Sentry verification test error: verified end-to-end");
      } catch (e) {
        eventId = Sentry.captureException(e);
      }
    }
  );

  await Sentry.flush(2000);
  return { eventId, spanName: "My First Test Span" };
}

export { Sentry };

