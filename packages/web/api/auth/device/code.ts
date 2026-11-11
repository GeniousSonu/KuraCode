import { handleCorsAndPreflight, sendJson, readJsonBody, sharedDeviceAuth } from "../../_shared.ts";
import { getAppUrls } from "@kuracode/config";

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
    const result = sharedDeviceAuth.createSession(
      body.codeChallenge,
      body.clientName || body.browser || "KuraCode Extension"
    );

    const appBase = getAppUrls().appBaseUrl;
    sendJson(res, 200, {
      ...result,
      verificationUrl: `${appBase}/device?code=${result.userCode}`,
    });
  } catch (err: any) {
    sendJson(res, 400, { error: err.message || "Failed to create device session" });
  }
}

