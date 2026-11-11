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
    const result = sharedDeviceAuth.approveSession(
      body.userCode,
      Boolean(body.approve),
      body.user
    );
    sendJson(res, result.success ? 200 : 400, result);
  } catch (err: any) {
    sendJson(res, 400, { error: err.message || "Failed to approve session" });
  }
}

