import { handleCorsAndPreflight, sendJson } from "./_shared.ts";
import { evaluateCapabilities } from "@kuracode/config";

export default function handler(req: any, res: any) {
  if (handleCorsAndPreflight(req, res, true)) {
    return;
  }

  sendJson(res, 200, {
    capabilities: evaluateCapabilities(),
    timestamp: new Date().toISOString(),
  });
}

