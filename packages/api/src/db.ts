/**
 * PostgreSQL access for the KuraCode API.
 *
 * `hasDb()` is false when no connection is configured (local dev, unit tests);
 * callers then use their in-memory fallback. When a database IS configured,
 * `query()` throws on failure so handlers can answer 503 instead of reporting
 * success for data that was never written.
 */
import pg from "pg";

let pool: pg.Pool | null = null;

function getDatabaseUrl(): string | null {
  if (process.env.DATABASE_URL) {
    return process.env.DATABASE_URL.trim().replace(/^["']|["']$/g, "");
  }
  const password = process.env.SUPABASE_DB_PASSWORD?.trim();
  if (!password) return null;
  // Defaults match the production project so existing deployments that only set the password keep working.
  const projectRef = process.env.SUPABASE_PROJECT_REF?.trim() || "iirewsgozaaznncczqba";
  const poolerHost = process.env.SUPABASE_POOLER_HOST?.trim() || "aws-0-ap-southeast-1.pooler.supabase.com";
  return `postgresql://postgres.${projectRef}:${encodeURIComponent(password)}@${poolerHost}:6543/postgres`;
}

function getPool(): pg.Pool | null {
  if (pool) return pool;
  const connectionString = getDatabaseUrl();
  if (!connectionString) return null;
  const isLocal = /@(localhost|127\.0\.0\.1)[:/]/.test(connectionString);
  pool = new pg.Pool({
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
  return pool;
}

export class DbConfigError extends Error {}

/**
 * True when Postgres is configured. In production a missing database is a
 * deployment error, never a reason to fall back to per-instance memory (which
 * would silently lose data on serverless), so it throws instead.
 */
export function hasDb(): boolean {
  if (getPool()) return true;
  if (process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production") {
    throw new DbConfigError("No database configured: set DATABASE_URL (or SUPABASE_DB_PASSWORD)");
  }
  return false;
}

export async function query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  const p = getPool();
  if (!p) throw new Error("Database is not configured");
  const res = await p.query(sql, params);
  return res.rows as T[];
}

/** Test hook: drop the cached pool so env changes take effect. */
export async function resetDbForTests(): Promise<void> {
  const p = pool;
  pool = null;
  await p?.end().catch(() => {});
}
