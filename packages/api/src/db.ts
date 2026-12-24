/**
 * PostgreSQL access for the KuraCode API.
 *
 * Production connects to Supabase. Local development and tests run the same SQL and the
 * same migrations on an in-process Postgres (local-db.ts), so there is one implementation
 * of every rule. `query()` throws on failure, so handlers answer 503 instead of reporting
 * success for data that was never written.
 */
import pg from "pg";

export type Query = <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<T[]>;

export interface Db {
  query: Query;
  /** Runs statements without parameters as one message (migrations). */
  exec: (sql: string) => Promise<void>;
  end: () => Promise<void>;
}

export class DbConfigError extends Error {}

export function isProduction(): boolean {
  return process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production";
}

function databaseUrl(): string | null {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL.trim().replace(/^["']|["']$/g, "");
  const password = process.env.SUPABASE_DB_PASSWORD?.trim();
  if (!password) return null;
  // Defaults match the production project so existing deployments that only set the password keep working.
  const projectRef = process.env.SUPABASE_PROJECT_REF?.trim() || "iirewsgozaaznncczqba";
  const poolerHost = process.env.SUPABASE_POOLER_HOST?.trim() || "aws-0-ap-southeast-1.pooler.supabase.com";
  return `postgresql://postgres.${projectRef}:${encodeURIComponent(password)}@${poolerHost}:6543/postgres`;
}

export function isDbConfigured(): boolean {
  return databaseUrl() !== null;
}

async function connect(): Promise<Db> {
  const connectionString = databaseUrl();
  if (connectionString) {
    const isLocal = /@(localhost|127\.0\.0\.1)[:/]/.test(connectionString);
    const pool = new pg.Pool({
      connectionString,
      max: 3,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 4_000,
      // ponytail: Supabase's pooler cert chain isn't in Node's default CA store; pin
      // the Supabase root CA via DATABASE_CA_CERT to get full verification.
      ssl: isLocal
        ? false
        : process.env.DATABASE_CA_CERT
          ? { ca: process.env.DATABASE_CA_CERT }
          : { rejectUnauthorized: false },
    });
    pool.on("error", (err) => console.warn("[KuraCode DB] pool error:", err.message));
    return {
      query: async (sql, params = []) => (await pool.query(sql, params)).rows,
      exec: async (sql) => void (await pool.query(sql)),
      end: () => pool.end(),
    };
  }
  // In production a missing database is a deployment error, never a reason to fall back to
  // per-instance storage, which would silently lose data on serverless.
  if (isProduction()) throw new DbConfigError("No database configured: set DATABASE_URL (or SUPABASE_DB_PASSWORD)");
  const { openLocalDb } = await import("./local-db.ts");
  return openLocalDb();
}

let current: Promise<Db> | null = null;

export function getDb(): Promise<Db> {
  current ??= connect().catch((err) => {
    current = null;
    throw err;
  });
  return current;
}

export const query: Query = async (sql, params) => (await getDb()).query(sql, params);

/** Test hook: drop the connection so env changes take effect. */
export async function resetDbForTests(): Promise<void> {
  const db = current;
  current = null;
  await (await db?.catch(() => null))?.end().catch(() => {});
}
