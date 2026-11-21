/**
 * PostgreSQL Database Adapter for KuraCode API (TASK FIX-SYNC-ROOT-001)
 * Provides persistent database operations for workspaces, snippets, and sync change logs.
 */
import pg from "pg";

const { Pool } = pg;

let pool: pg.Pool | null = null;

function getDatabaseUrl(): string | null {
  if (process.env.DATABASE_URL) {
    return process.env.DATABASE_URL.trim().replace(/^["']|["']$/g, "");
  }
  const password = process.env.SUPABASE_DB_PASSWORD;
  if (!password) return null;
  const projectRef = (process.env.SUPABASE_PROJECT_REF || "iirewsgozaaznncczqba").trim();
  const poolerHost = (process.env.SUPABASE_POOLER_HOST || "aws-0-ap-southeast-1.pooler.supabase.com").trim();
  const user = `postgres.${projectRef}`;
  return `postgresql://${user}:${encodeURIComponent(password.trim())}@${poolerHost}:6543/postgres`;
}

export function getDbPool(): pg.Pool | null {
  if (pool) return pool;
  const connStr = getDatabaseUrl();
  if (!connStr) return null;

  try {
    pool = new Pool({
      connectionString: connStr,
      max: 3,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 4000,
      ssl: { rejectUnauthorized: false },
    });
    pool.on("error", (err) => {
      console.warn("[KuraCode DB Pool Warning]", err.message);
    });
    return pool;
  } catch (err: any) {
    console.warn("[KuraCode DB Pool Init Failed]", err.message);
    return null;
  }
}

export async function queryDb<T = any>(sql: string, params: any[] = []): Promise<T[] | null> {
  const p = getDbPool();
  if (!p) return null;
  try {
    const res = await p.query(sql, params);
    return res.rows as T[];
  } catch (err: any) {
    console.warn("[KuraCode DB Query Error]", err.message, "SQL:", sql.slice(0, 80));
    return null;
  }
}
