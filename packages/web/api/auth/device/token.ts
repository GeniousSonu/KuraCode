import { handleCorsAndPreflight, sendJson, readJsonBody, sharedDeviceAuth } from "../../_shared.ts";

export default async function handler(req: any, res: any) {
  if (handleCorsAndPreflight(req, res, true)) {
    return;
  }

  if (req.method !== "POST") {
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }

  try {
    const body = await readJsonBody(req);
    const result = sharedDeviceAuth.exchangeToken(
      body.deviceSessionId,
      body.codeVerifier
    );

    if (result.status === "success") {
      sendJson(res, 200, result);
      return;
    }
    if (result.status === "pending") {
      sendJson(res, 202, result);
      return;
    }
    sendJson(res, 400, result);
  } catch (err: any) {
    sendJson(res, 400, { error: err.message || "Failed to exchange token" });
  }
}

