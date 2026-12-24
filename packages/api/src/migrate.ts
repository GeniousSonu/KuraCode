/**
 * Applies supabase/migrations in order, once each, recorded in public.schema_migrations.
 *
 *   node --experimental-strip-types src/migrate.ts            against DATABASE_URL / SUPABASE_DB_PASSWORD
 *   node --experimental-strip-types src/migrate.ts --deploy   same, but only in a Vercel production build
 *
 * The production build runs it before the new code goes live, and a failure fails the build:
 * the old version keeps serving, and code never meets a schema it doesn't know.
 */
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { getDb, isDbConfigured, type Db } from "./db.ts";

/** The newest migration this code needs. A test keeps it equal to the newest file. */
export const SCHEMA_VERSION = "20261223000002_live_tier";

export interface Migration {
  id: string;
  sql: string;
}

export function loadMigrations(): Migration[] {
  const dir = new URL("../../../supabase/migrations/", import.meta.url);
  return readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((f) => ({ id: f.replace(/\.sql$/, ""), sql: readFileSync(new URL(f, dir), "utf8") }));
}

export async function migrate(db: Db, migrations: Migration[], log: (line: string) => void = console.info): Promise<string[]> {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS public.schema_migrations (id TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
    ALTER TABLE public.schema_migrations ENABLE ROW LEVEL SECURITY;
    -- Production's first tables were created by hand from docs/setup/supabase-run-this.sql, which
    -- already covers the 20261105 files. They aren't idempotent, so record them instead of re-running.
    INSERT INTO public.schema_migrations (id)
      SELECT id FROM (VALUES ('20261105000001_initial_schema'), ('20261105000002_rls_policies')) AS baseline(id)
      WHERE to_regclass('public.snippets') IS NOT NULL
      ON CONFLICT DO NOTHING;`);

  const done = new Set((await db.query<{ id: string }>("SELECT id FROM public.schema_migrations")).map((r) => r.id));
  const applied: string[] = [];
  for (const { id, sql } of migrations) {
    if (done.has(id)) continue;
    if (!/^[\w-]+$/.test(id)) throw new Error(`Unexpected migration name: ${id}`);
    log(`[migrate] applying ${id}`);
    try {
      // One message, one transaction: all of the file is applied and recorded, or none of it.
      await db.exec(`BEGIN;
        SET LOCAL lock_timeout = '15s';
        SET LOCAL statement_timeout = '120s';
        SELECT pg_advisory_xact_lock(727001);
        ${sql}
        ;INSERT INTO public.schema_migrations (id) VALUES ('${id}') ON CONFLICT DO NOTHING;
        COMMIT;`);
    } catch (err: any) {
      await db.exec("ROLLBACK").catch(() => {});
      throw new Error(`${id} failed: ${err?.message ?? err}`, { cause: err });
    }
    applied.push(id);
  }
  log(applied.length ? `[migrate] ${applied.length} applied` : "[migrate] schema is up to date");
  return applied;
}

/** The newest applied migration, or null when the database predates the ledger. */
export async function appliedSchemaVersion(db: Db): Promise<string | null> {
  const rows = await db.query<{ id: string | null }>("SELECT max(id) AS id FROM public.schema_migrations").catch(() => []);
  return rows[0]?.id ?? null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes("--deploy") && process.env.VERCEL_ENV !== "production") {
    console.info("[migrate] not a production build, skipping");
  } else if (!isDbConfigured()) {
    console.error("[migrate] set DATABASE_URL or SUPABASE_DB_PASSWORD");
    process.exit(1);
  } else {
    const db = await getDb();
    try {
      await migrate(db, loadMigrations());
    } catch (err: any) {
      console.error(`[migrate] ${err.message}`);
      process.exitCode = 1;
    } finally {
      await db.end();
    }
  }
}
