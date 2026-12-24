import { z } from "zod";

/**
 * PUBLIC configuration schema:
 * Values safe to ship in the extension and web client.
 * NOTE: Anon/publishable keys are safe ONLY because row-level security is enforced.
 */
export const PublicConfigSchema = z.object({
  // Config-driven base URLs (KURACODE-HOST-SPLIT-001)
  APP_BASE_URL: z.string().url().default("https://app.genioussonu.me"),
  HUB_BASE_URL: z.string().url().default("https://app.genioussonu.me"),
  // Marketing and product pages, which live on www rather than the app host.
  SITE_BASE_URL: z.string().url().default("https://www.genioussonu.me"),
  API_BASE_URL: z.string().url().default("https://api.genioussonu.me"),
  STATUS_URL: z.string().url().default("https://status.genioussonu.me"),
  SUPPORT_EMAIL: z.string().email().default("info@wefik.in"),

  PUBLIC_APP_URL: z.string().url().default("https://app.genioussonu.me"),
  PUBLIC_API_URL: z.string().url().default("http://localhost:3000"),
  PUBLIC_CHROME_EXTENSION_ID: z.string().optional().default("kmbodbaepkmhfeohkbfbkpmnnjfkknmg"),
  PUBLIC_EDGE_EXTENSION_ID: z.string().optional().default("fagdlcciolamdbbfndgjibihkgoicink"),
  PUBLIC_EDGE_STORE_ID: z.string().optional().default("0RDCKDW32D90"),
  PUBLIC_EDGE_PRODUCT_ID: z.string().optional().default("d6ed537b-0c92-4fec-a913-85e2146b2b0f"),
  PUBLIC_EDGE_PUBLIC_KEY: z.string().optional().default("MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAqy64ckMlI6wUh0bM/NV3I/yhs3f7ICmp+1yQMzG81PwhlU1R9GUrBEntTMBvCSkz84gp/0l3q8c2qZlfd1PI0Zts5l2qm9VybbWM94nNZr9F0aDfLWxkWHUWaxs8rkRMhMSj7YIlrJpwMPL29viIE3EyEJWGzjyyAFLpLzUpkAfhMe0JJKkby1+tsKBBr570BrvF3RkBC7DyPG8acxwxMhkpudQnqk1rMN+Y/Wwezh2dIBjmrP22GIru8pIBBTHQzWrloW9BgptgxGOTscIT6d/0Y1uAFcKAlo15PVELFeSbqeban0AwCRZGjPE3iXZidBV+DVt/EY5vZVJLOA02nwIDAQAB"),
  PUBLIC_FIREFOX_EXTENSION_ID: z.string().optional().default("kuracode@sahinur.islam"),
  
  // Public OAuth Client IDs
  PUBLIC_GOOGLE_CLIENT_ID: z.string().optional(),
  PUBLIC_GITHUB_CLIENT_ID: z.string().optional(),
  PUBLIC_GITLAB_CLIENT_ID: z.string().optional(),
  PUBLIC_MICROSOFT_CLIENT_ID: z.string().optional(),

  // Public Supabase Credentials (protected by RLS)
  PUBLIC_SUPABASE_URL: z.string().url().optional(),
  PUBLIC_SUPABASE_ANON_KEY: z.string().optional(),
  PUBLIC_SUPABASE_CUSTOM_DOMAIN: z.string().url().optional(),

  // Google Identity Services (GIS) feature flag (TASK AUTH-BRAND-001)
  ENABLE_GOOGLE_GIS: z.string().optional().default("true"),

  // Public Sentry DSN (Web App only - NEVER extension)
  PUBLIC_SENTRY_DSN: z.string().url().optional(),

  // Feature overrides (owner can explicitly disable any capability)
  DISABLE_AUTH_GOOGLE: z.string().optional(),
  DISABLE_AUTH_GITHUB: z.string().optional(),
  DISABLE_AUTH_GITLAB: z.string().optional(),
  DISABLE_AUTH_MICROSOFT: z.string().optional(),
  DISABLE_AUTH_MAGICLINK: z.string().optional(),
  DISABLE_EMAIL_SEND: z.string().optional(),
  DISABLE_DB_CLOUD: z.string().optional(),
  DISABLE_REALTIME: z.string().optional(),
  DISABLE_STORAGE_CLOUD: z.string().optional(),
  DISABLE_RATELIMIT_REDIS: z.string().optional(),
  DISABLE_CAPTCHA: z.string().optional(),
  DISABLE_ERRORS_SENTRY: z.string().optional(),
  DISABLE_UPTIME_STATUS: z.string().optional(),
});

export type PublicConfig = z.infer<typeof PublicConfigSchema>;

/**
 * SERVER-ONLY secret schema:
 * Secrets that MUST NEVER appear in client bundles, source maps, error reports, or git.
 */
export const ServerConfigSchema = z.object({
  // Server-side OAuth Secrets
  GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
  GITHUB_CLIENT_SECRET: z.string().min(1).optional(),
  GITLAB_CLIENT_SECRET: z.string().min(1).optional(),
  MICROSOFT_CLIENT_SECRET: z.string().min(1).optional(),

  // Supabase privileged keys & direct database configuration (server-only)
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
  DATABASE_URL: z.string().min(1).optional(),
  SUPABASE_DB_PASSWORD: z.string().min(1).optional(),
  DATABASE_CA_CERT: z.string().min(1).optional(),
  SUPABASE_PROJECT_REF: z.string().min(1).optional(),
  SUPABASE_POOLER_HOST: z.string().min(1).optional(),

  // Plan mode: "early_access" gives everyone Pro; "paid" starts a 14-day trial then requires a subscription row.
  KURACODE_PRO_MODE: z.enum(["early_access", "paid"]).default("early_access").optional(),
  // Where the "Upgrade" button links when KURACODE_PRO_MODE=paid and there is no active subscription.
  PRO_UPGRADE_URL: z.string().url().optional(),

  // Resend API key for transactional emails
  RESEND_API_KEY: z.string().min(1).optional(),
  EMAIL_FROM_ADDRESS: z.string().email().default("notifications@kuracode.app"),

  // Upstash Serverless Redis REST credentials
  UPSTASH_REDIS_REST_URL: z.string().url().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1).optional(),

  // Altcha HMAC secret key for open-source self-hosted proof-of-work captcha
  ALTCHA_HMAC_KEY: z.string().min(1).optional(),

  // Session & JWT signing secrets
  SESSION_SECRET: z.string().min(16).default("dev-insecure-session-secret-change-in-prod"),
  JWT_SECRET: z.string().min(16).default("dev-insecure-jwt-secret-change-in-prod"),
  JWT_ISSUER: z.string().optional(),

  // Sentry Server DSN & Auth Token (for release upload)
  SENTRY_SERVER_DSN: z.string().url().optional(),
  SENTRY_AUTH_TOKEN: z.string().optional(),

  // UptimeRobot webhook or monitor heartbeat
  UPTIMEROBOT_HEARTBEAT_URL: z.string().url().optional(),
  UPTIMEROBOT_API_KEY: z.string().optional(),
});

export type ServerConfig = z.infer<typeof ServerConfigSchema>;

/**
 * CI/CD Store Publishing Secrets:
 * Used only in GitHub Actions protected Environments (chrome-web-store, edge-addons, firefox-amo).
 */
export const CiConfigSchema = z.object({
  CHROME_EXTENSION_ID: z.string().optional(),
  CHROME_CLIENT_ID: z.string().optional(),
  CHROME_CLIENT_SECRET: z.string().optional(),
  CHROME_REFRESH_TOKEN: z.string().optional(),

  EDGE_PRODUCT_ID: z.string().optional(),
  EDGE_STORE_ID: z.string().optional(),
  EDGE_CRX_ID: z.string().optional(),
  EDGE_PUBLIC_KEY: z.string().optional(),
  EDGE_CLIENT_ID: z.string().optional(),
  EDGE_API_KEY: z.string().optional(),

  FIREFOX_API_KEY: z.string().optional(),
  FIREFOX_API_SECRET: z.string().optional(),
  FIREFOX_EXTENSION_ID: z.string().optional(),
});

export type CiConfig = z.infer<typeof CiConfigSchema>;

/**
 * Combined Environment Schema
 */
export const FullEnvSchema = PublicConfigSchema.merge(ServerConfigSchema).merge(CiConfigSchema);
export type FullEnv = z.infer<typeof FullEnvSchema>;

