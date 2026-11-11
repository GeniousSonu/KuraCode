import { handleCorsAndPreflight, sendJson } from "./_shared.ts";

export default function handler(req: any, res: any) {
  if (handleCorsAndPreflight(req, res, true)) {
    return;
  }

  sendJson(res, 200, {
    status: "ok",
    service: "kuracode-api",
    version: "0.3.3",
    timestamp: new Date().toISOString(),
    clientOrigin: req.headers.origin || null,
  });
}

