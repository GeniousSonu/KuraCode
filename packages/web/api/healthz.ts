import { handleCorsAndPreflight, sendJson } from "./_shared.ts";
import { WEB_APP_VERSION } from "../src/version.ts";

export default function handler(req: any, res: any) {
  if (handleCorsAndPreflight(req, res, true)) {
    return;
  }

  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  if (typeof res.removeHeader === "function") {
    res.removeHeader("ETag");
    res.removeHeader("Last-Modified");
    res.removeHeader("Age");
  }

  sendJson(res, 200, {
    status: "ok",
    service: "kuracode-api",
    version: WEB_APP_VERSION,
    timestamp: new Date().toISOString(),
    clientOrigin: req.headers.origin || null,
  });
}


