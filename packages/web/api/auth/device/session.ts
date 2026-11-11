import { handleCorsAndPreflight, sendJson, sharedDeviceAuth } from "../../_shared.ts";

export default function handler(req: any, res: any) {
  if (handleCorsAndPreflight(req, res, true)) {
    return;
  }

  const url = new URL(req.url || "/", "http://localhost");
  const code = (req.query?.code as string) || url.searchParams.get("code") || "";
  const session = sharedDeviceAuth.getSessionByUserCode(code);
  sendJson(res, 200, session);
}

