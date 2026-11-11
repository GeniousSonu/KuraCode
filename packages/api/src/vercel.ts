import type { IncomingMessage, ServerResponse } from "node:http";
import { handleApiRequest } from "./server.ts";

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  return handleApiRequest(req, res);
}

