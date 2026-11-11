import { isAllowedDeviceAuthOrigin, isAllowedFirstPartyOrigin } from "./redirect-uris.ts";

export interface CorsOptions {
  allowExtensions?: boolean;
  methods?: string[];
  headers?: string[];
  maxAge?: number;
}

export const DEFAULT_EXTENSION_METHODS = ["GET", "POST", "OPTIONS"];
export const DEFAULT_ALLOWED_HEADERS = [
  "Content-Type",
  "Authorization",
  "apikey",
  "X-KuraCode-Version",
  "X-Request-Id",
];

export interface CorsRequestLike {
  method?: string;
  headers?: Record<string, any>;
}

export interface CorsResponseLike {
  setHeader: (name: string, value: string) => any;
  writeHead?: (statusCode: number, headers?: Record<string, string>) => any;
  end: (data?: any) => any;
}

/**
 * Applies centralized CORS headers to a ServerResponse or response-like object.
 * Returns true if request was an OPTIONS preflight and response has been completed.
 */
export function applyCorsHeaders(
  req: CorsRequestLike,
  res: CorsResponseLike,
  options: CorsOptions = { allowExtensions: true }
): boolean {
  const origin = (req.headers?.origin as string) || "";
  const isAllowed = options.allowExtensions
    ? isAllowedDeviceAuthOrigin(origin)
    : isAllowedFirstPartyOrigin(origin);

  if (origin && isAllowed) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader(
      "Access-Control-Allow-Methods",
      (options.methods || DEFAULT_EXTENSION_METHODS).join(", ")
    );
    res.setHeader(
      "Access-Control-Allow-Headers",
      (options.headers || DEFAULT_ALLOWED_HEADERS).join(", ")
    );
    res.setHeader("Access-Control-Max-Age", String(options.maxAge || 300));
  } else if (origin) {
    if (req.method === "OPTIONS") {
      if (res.writeHead) res.writeHead(403);
      res.end();
      return true;
    }
  }

  if (req.method === "OPTIONS") {
    if (res.writeHead) res.writeHead(isAllowed ? 204 : 403);
    res.end();
    return true;
  }

  return false;
}

/**
 * Returns CORS headers object for Web Standard Request / Response (Vercel Serverless / Edge / Fetch API).
 */
export function getWebCorsHeaders(
  origin: string | null | undefined,
  options: CorsOptions = { allowExtensions: true }
): Record<string, string> {
  const headers: Record<string, string> = {
    Vary: "Origin",
  };

  const isAllowed = options.allowExtensions
    ? isAllowedDeviceAuthOrigin(origin || undefined)
    : isAllowedFirstPartyOrigin(origin || undefined);

  if (origin && isAllowed) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = (options.methods || DEFAULT_EXTENSION_METHODS).join(", ");
    headers["Access-Control-Allow-Headers"] = (options.headers || DEFAULT_ALLOWED_HEADERS).join(", ");
    headers["Access-Control-Max-Age"] = String(options.maxAge || 300);
  }

  return headers;
}
