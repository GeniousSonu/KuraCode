/**
 * An in-process Postgres for local development and tests, migrated exactly like production.
 * Data lives in memory unless KURACODE_LOCAL_DB_DIR names a folder to keep it in.
 */
import type { Db } from "./db.ts";
import { loadMigrations, migrate } from "./migrate.ts";

/** What Supabase provides and the migrations refer to. */
const SUPABASE_STUBS = `
  DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon; CREATE ROLE authenticated; END IF;
  END $$;
  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY, email text);
  CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS 'SELECT NULL::uuid';`;

export async function openLocalDb(): Promise<Db> {
  // Assembled at run time so the production bundler doesn't trace a dev-only package into the function.
  const name = ["@electric-sql", "pglite"].join("/");
  const { PGlite } = (await import(name)) as typeof import("@electric-sql/pglite");
  const lite = new PGlite(process.env.KURACODE_LOCAL_DB_DIR || undefined);
  const db: Db = {
    query: async (sql, params = []) => (await lite.query(sql, params as any[])).rows as any[],
    exec: async (sql) => void (await lite.exec(sql)),
    end: () => lite.close(),
  };
  await db.exec(SUPABASE_STUBS);
  await migrate(db, loadMigrations(), () => {});
  return db;
}
