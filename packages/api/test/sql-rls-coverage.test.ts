/**
 * SEC-RLS-001 regression guard.
 *
 * Reads the project's real SQL files and fails if any table created in the
 * `public` schema is never given row-level security. This is deliberately a
 * check on the shipped artefacts, not a TypeScript simulation of RLS: the
 * WORKSPACESYNC-001 migration created `sync_change_log`, `user_preferences`
 * and `quarantined_snippets` with RLS disabled, and that reached production
 * while every simulated RLS test kept passing.
 */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

const SQL_DIRS = [
  path.join(repoRoot, "supabase", "migrations"),
  path.join(repoRoot, "docs", "setup"),
];

function readSqlFiles(): { file: string; sql: string }[] {
  const out: { file: string; sql: string }[] = [];
  for (const dir of SQL_DIRS) {
    if (!fs.existsSync(dir)) continue;
    for (const name of fs.readdirSync(dir)) {
      if (!name.endsWith(".sql")) continue;
      // Rollback scripts intentionally drop protection; they are not a schema source.
      if (name.includes("rollback")) continue;
      out.push({ file: path.join(path.basename(dir), name), sql: fs.readFileSync(path.join(dir, name), "utf8") });
    }
  }
  return out;
}

const CREATE_TABLE = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:public\.)?["']?([a-z_][a-z0-9_]*)["']?/gi;
const ENABLE_RLS = /ALTER\s+TABLE\s+(?:public\.)?["']?([a-z_][a-z0-9_]*)["']?\s+ENABLE\s+ROW\s+LEVEL\s+SECURITY/gi;

function collect(pattern: RegExp, files: { file: string; sql: string }[]): Map<string, string[]> {
  const found = new Map<string, string[]>();
  for (const { file, sql } of files) {
    pattern.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = pattern.exec(sql)) !== null) {
      const table = m[1].toLowerCase();
      const seenIn = found.get(table) ?? [];
      if (!seenIn.includes(file)) seenIn.push(file);
      found.set(table, seenIn);
    }
  }
  return found;
}

describe("SEC-RLS-001: every public table in the project SQL has row-level security", () => {
  const files = readSqlFiles();

  it("finds the project SQL to check", () => {
    expect(files.length, "no .sql files found under supabase/migrations or docs/setup").toBeGreaterThan(0);
  });

  it("enables RLS on every table the SQL creates", () => {
    const created = collect(CREATE_TABLE, files);
    const protectedTables = collect(ENABLE_RLS, files);

    const unprotected = [...created.keys()]
      .filter((t) => !protectedTables.has(t))
      .sort();

    expect(
      unprotected,
      `These public tables are created but never given RLS: ${unprotected
        .map((t) => `${t} (created in ${created.get(t)!.join(", ")})`)
        .join("; ")}. Add "ALTER TABLE public.<table> ENABLE ROW LEVEL SECURITY" and an owner-scoped policy.`
    ).toEqual([]);
  });

  it("ships the SEC-RLS-001 migration that closes the production gap", () => {
    const names = files.map((f) => f.file);
    expect(names.some((n) => n.includes("sec_rls_001"))).toBe(true);
    const sql = files.find((f) => f.file.includes("sec_rls_001"))!.sql;
    // It must not use FORCE: the API connects as the table owner, which FORCE would lock out.
    expect(/FORCE\s+ROW\s+LEVEL\s+SECURITY/i.test(sql)).toBe(false);
    // It must verify its own outcome rather than trusting it.
    expect(/SEC-RLS-001 verification failed/.test(sql)).toBe(true);
  });
});
