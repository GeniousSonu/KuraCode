import { handleCorsAndPreflight, sendJson } from "./_shared.ts";
import { WEB_APP_VERSION } from "../src/version.ts";

export default async function handler(req: any, res: any) {
  if (handleCorsAndPreflight(req, res, true)) {
    return;
  }

  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  if (typeof res.removeHeader === "function") {
    res.removeHeader("ETag");
    res.removeHeader("Last-Modified");
    res.removeHeader("Age");
  }

  const supabaseUrl = process.env.VITE_PUBLIC_SUPABASE_URL || process.env.PUBLIC_SUPABASE_URL || "https://iirewsgozaaznncczqba.supabase.co";
  const supabaseKey = process.env.VITE_PUBLIC_SUPABASE_ANON_KEY || process.env.PUBLIC_SUPABASE_ANON_KEY;

  let dbStatus: "healthy" | "degraded" | "unhealthy" | "unconfigured" = "unconfigured";
  let dbLatencyMs = 0;
  let dbError: string | undefined = undefined;

  if (supabaseUrl && !process.env.DISABLE_DB_CLOUD) {
    const start = Date.now();
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (supabaseKey) {
        headers["apikey"] = supabaseKey;
        headers["Authorization"] = `Bearer ${supabaseKey}`;
      }
      const checkRes = await fetch(`${supabaseUrl}/auth/v1/health`, {
        method: "GET",
        headers,
        signal: controller.signal,
      });
      clearTimeout(timer);
      dbLatencyMs = Date.now() - start;
      if (checkRes.ok) {
        dbStatus = "healthy";
      } else {
        dbStatus = "degraded";
        dbError = `HTTP ${checkRes.status}`;
      }
    } catch (err: any) {
      dbLatencyMs = Date.now() - start;
      dbStatus = "unhealthy";
      dbError = err.message || "Connection failed";
    }
  }

  const isServiceReady = dbStatus !== "unhealthy";
  const statusCode = isServiceReady ? 200 : 503;

  sendJson(res, statusCode, {
    status: isServiceReady ? "ready" : "unhealthy",
    service: "kuracode-api",
    version: WEB_APP_VERSION,
    timestamp: new Date().toISOString(),
    database: {
      status: dbStatus,
      latencyMs: dbLatencyMs,
      ...(dbError ? { error: dbError } : {}),
    },
  });
}


