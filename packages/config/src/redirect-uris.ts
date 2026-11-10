import type { PublicConfig } from "./schema.ts";

export interface RedirectUriSet {
  webAppRedirectUri: string;
  chromiumExtensionRedirectUri: string;
  edgeExtensionRedirectUri: string;
  firefoxExtensionRedirectUri: string;
  supabaseAuthCallbackUri: string;
  authorizedOrigins: string[];
  corsOrigins: string[];
}

/**
 * Derives exact redirect URIs and CORS origins based on public configuration.
 */
export function generateRedirectUris(config: Partial<PublicConfig> = {}): RedirectUriSet {
  const appUrl = config.APP_BASE_URL || config.PUBLIC_APP_URL || "https://app.genioussonu.me";
  const hubUrl = config.HUB_BASE_URL || "https://app.genioussonu.me";
  const chromeExtId = config.PUBLIC_CHROME_EXTENSION_ID || "kmbodbaepkmhfeohkbfbkpmnnjfkknmg";
  const edgeExtId = config.PUBLIC_EDGE_EXTENSION_ID || "fagdlcciolamdbbfndgjibihkgoicink";
  const firefoxExtId = config.PUBLIC_FIREFOX_EXTENSION_ID || "kuracode@sahinur.islam";
  const supabaseUrl = config.PUBLIC_SUPABASE_URL || "https://your-project-id.supabase.co";

  // Chromium WebAuthFlow format: https://<extension-id>.chromiumapp.org/
  const chromiumExtensionRedirectUri = `https://${chromeExtId}.chromiumapp.org/`;
  const edgeExtensionRedirectUri = `https://${edgeExtId}.chromiumapp.org/`;
  
  // Firefox identity redirect URI
  const firefoxSanitizedId = firefoxExtId.replace(/[@.]/g, "");
  const firefoxExtensionRedirectUri = `https://${firefoxSanitizedId}.extensions.allizom.org/`;

  const webAppRedirectUri = `${appUrl.replace(/\/$/, "")}/auth/callback`;
  const supabaseAuthCallbackUri = `${supabaseUrl.replace(/\/$/, "")}/auth/v1/callback`;

  // Additive origins: app host, legacy hosts, local dev, extensions
  const authorizedOrigins = Array.from(
    new Set([
      appUrl,
      hubUrl,
      "https://app.genioussonu.me",
      "https://kuracode-web.vercel.app",
      "https://www.genioussonu.me",
      "http://localhost:5173",
      "http://localhost:3000",
      `chrome-extension://${chromeExtId}`,
      `chrome-extension://${edgeExtId}`,
    ])
  );

  const corsOrigins = Array.from(
    new Set([
      appUrl,
      hubUrl,
      "https://app.genioussonu.me",
      "https://kuracode-web.vercel.app",
      "https://www.genioussonu.me",
      "http://localhost:5173",
      "http://localhost:3000",
      `chrome-extension://${chromeExtId}`,
      `chrome-extension://${edgeExtId}`,
      "moz-extension://*",
    ])
  );

  return {
    webAppRedirectUri,
    chromiumExtensionRedirectUri,
    edgeExtensionRedirectUri,
    firefoxExtensionRedirectUri,
    supabaseAuthCallbackUri,
    authorizedOrigins,
    corsOrigins,
  };
}

/**
 * Validates whether an incoming HTTP request origin is authorized for first-party authenticated routes.
 * Strictly limited to first-party web app hosts, preview deployments, and local development servers.
 * Never permits extension origins or arbitrary third-party websites.
 */
export function isAllowedFirstPartyOrigin(origin: string | undefined, config?: Partial<PublicConfig>): boolean {
  if (!origin) return false;

  const uris = generateRedirectUris(config);
  const firstPartyOrigins = [
    uris.webAppRedirectUri.replace(/\/auth\/callback$/, ""),
    "https://app.genioussonu.me",
    "https://kuracode.app",
    "https://www.kuracode.app",
    "https://kuracode-web.vercel.app",
    "https://www.genioussonu.me",
  ];

  if (firstPartyOrigins.includes(origin)) return true;

  // Localhost dev servers
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return true;

  // Vercel deployment preview hosts for KuraCode web
  if (/^https:\/\/kuracode-web(-[a-z0-9_-]+)?\.vercel\.app$/.test(origin)) return true;

  return false;
}

/**
 * Validates whether an incoming origin is authorized for unauthenticated, cookie-free
 * device-code flow endpoints (POST /api/auth/device/code, POST /api/auth/device/token, OPTIONS preflight).
 * Strictly accepts:
 * - Firefox extension UUID origins: ^moz-extension://[0-9a-f-]{36}$
 * - Chromium extension base16 IDs: ^chrome-extension://[a-p]{32}$
 * - Edge extension origins: ^extension://[a-z0-9_-]+$
 * - Approved first-party web app hosts & localhost dev servers.
 * Never permits arbitrary third-party websites.
 */
export function isAllowedDeviceAuthOrigin(origin: string | undefined, config?: Partial<PublicConfig>): boolean {
  if (!origin) return false;

  // 1. Firefox extensions: moz-extension://<uuid> (36-char uuid)
  if (/^moz-extension:\/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(origin) ||
      /^moz-extension:\/\/[0-9a-f-]{36}$/i.test(origin)) {
    return true;
  }

  // 2. Chromium & Chrome extensions: chrome-extension://<32-char-id>
  if (/^chrome-extension:\/\/[a-p]{32}$/i.test(origin)) return true;

  // 3. Microsoft Edge extensions: extension://<id>
  if (/^extension:\/\/[a-z0-9_-]+$/i.test(origin)) return true;

  // 4. First-party web apps and dev servers
  return isAllowedFirstPartyOrigin(origin, config);
}

/**
 * Validates whether an incoming HTTP request origin is authorized for CORS.
 * Preserved for backward compatibility, delegates to isAllowedDeviceAuthOrigin.
 */
export function isAllowedCorsOrigin(origin: string | undefined, config?: Partial<PublicConfig>): boolean {
  return isAllowedDeviceAuthOrigin(origin, config);
}

/**
 * Returns formatted Markdown listing of redirect URIs and origins.
 */
export function formatRedirectUrisMarkdown(uris: RedirectUriSet): string {
  return `# KuraCode Registered Redirect URIs & Authorized Origins

*Auto-generated from \`packages/config\` to prevent documentation and implementation drift.*

## 1. OAuth Redirect URIs (Google Cloud, GitHub, GitLab, Microsoft Entra)

| Client Surface | Redirect URI | Notes |
| :--- | :--- | :--- |
| **Web App / PWA** | \`${uris.webAppRedirectUri}\` | User sign-in on web app |
| **Chrome / Edge MV3** | \`${uris.chromiumExtensionRedirectUri}\` | \`chrome.identity.launchWebAuthFlow\` callback |
| **Firefox Add-on** | \`${uris.firefoxExtensionRedirectUri}\` | Firefox WebAuthFlow callback |
| **Supabase Auth** | \`${uris.supabaseAuthCallbackUri}\` | Supabase managed OAuth bridge |

## 2. Authorized JavaScript Origins

- \`${uris.authorizedOrigins[0]}\`
- \`https://www.genioussonu.me\`
- \`http://localhost:5173\` (local web dev)
- \`http://localhost:3000\` (local API dev)

## 3. CORS Allowed Origins

\`\`\`json
${JSON.stringify(uris.corsOrigins, null, 2)}
\`\`\`
`;
}
