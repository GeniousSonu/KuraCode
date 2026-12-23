import fs from "node:fs";
import path from "node:path";
import pg from "pg";

const { Client } = pg;

async function run() {
  // Load .env.local if present
  const envLocalPath = path.resolve(process.cwd(), ".env.local");
  if (fs.existsSync(envLocalPath)) {
    const content = fs.readFileSync(envLocalPath, "utf-8");
    for (const line of content.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx !== -1) {
        const key = trimmed.slice(0, eqIdx).trim();
        const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "");
        if (!process.env[key]) process.env[key] = val;
      }
    }
  }

  const password = process.env.SUPABASE_DB_PASSWORD;
  const explicitDatabaseUrl = process.env.DATABASE_URL?.trim().replace(/^["']|["']$/g, "");
  const projectRef = process.env.SUPABASE_PROJECT_REF || "iirewsgozaaznncczqba";
  const poolerHost = process.env.SUPABASE_POOLER_HOST || "aws-0-ap-southeast-1.pooler.supabase.com";

  if (!password && !explicitDatabaseUrl) {
    console.error("DATABASE_URL or SUPABASE_DB_PASSWORD is required in environment or .env.local");
    process.exit(1);
  }

  // Try explicit URL or regional IPv4 pooler first, then direct IPv6 host and fallback poolers
  const connectionStrings = [
    ...(explicitDatabaseUrl ? [explicitDatabaseUrl] : []),
    ...(password
      ? [
          `postgresql://postgres.${projectRef}:${encodeURIComponent(password)}@${poolerHost}:6543/postgres`,
          `postgresql://postgres.${projectRef}:${encodeURIComponent(password)}@${poolerHost}:5432/postgres`,
          `postgresql://postgres:${encodeURIComponent(password)}@db.${projectRef}.supabase.co:5432/postgres`,
          `postgresql://postgres.${projectRef}:${encodeURIComponent(password)}@aws-0-ap-south-1.pooler.supabase.com:6543/postgres`,
          `postgresql://postgres.${projectRef}:${encodeURIComponent(password)}@aws-0-us-east-1.pooler.supabase.com:6543/postgres`,
        ]
      : []),
  ];

  let client: pg.Client | null = null;

  for (const connStr of connectionStrings) {
    const masked = connStr.replace(/:[^:@]+@/, ":***@");
    console.info(`Attempting connection to: ${masked}...`);
    const c = new Client({
      connectionString: connStr,
      ssl: { rejectUnauthorized: false },
      connectionTimeoutMillis: 8000,
    });
    try {
      await c.connect();
      console.info(`✔ Connected successfully via ${masked}!`);
      client = c;
      break;
    } catch (err: any) {
      console.warn(`Connection attempt failed: ${err.message}`);
      await c.end().catch(() => {});
    }
  }

  if (!client) {
    console.error("✗ Failed to connect to Supabase PostgreSQL database across all candidates.");
    process.exit(1);
  }

  try {
    // The consolidated script (if present) is the baseline: it already covers the
    // 20261105* migrations. Every later migration runs on top of it, in order.
    // Later migrations must be idempotent (they are re-applied on every run).
    const BASELINE_UPTO = "20261105999999";
    const consolidatedScript = path.resolve(process.cwd(), "docs/setup/supabase-run-this.sql");
    const hasConsolidated = fs.existsSync(consolidatedScript);
    if (hasConsolidated) {
      console.info(`\n==> Executing consolidated schema: docs/setup/supabase-run-this.sql...`);
      await client.query(fs.readFileSync(consolidatedScript, "utf-8"));
      console.info(`✔ Consolidated schema applied cleanly!`);
    }
    const migrationFiles = fs
      .readdirSync(path.resolve(process.cwd(), "supabase/migrations"))
      .filter((f) => f.endsWith(".sql") && (!hasConsolidated || f > BASELINE_UPTO))
      .sort();
    for (const file of migrationFiles) {
      console.info(`\n==> Executing migration: ${file}...`);
      await client.query(fs.readFileSync(path.resolve(process.cwd(), "supabase/migrations", file), "utf-8"));
      console.info(`✔ Migration applied cleanly: ${file}`);
    }

    // Verify tables
    const res = await client.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      ORDER BY table_name;
    `);
    console.info("\n✔ Verified tables in 'public' schema:");
    for (const row of res.rows) {
      console.info(`  - ${row.table_name}`);
    }

    // Check RLS on tables
    const rlsRes = await client.query(`
      SELECT relname, relrowsecurity 
      FROM pg_class 
      JOIN pg_namespace ON pg_namespace.oid = pg_class.relnamespace 
      WHERE pg_namespace.nspname = 'public' AND relkind = 'r'
      ORDER BY relname;
    `);
    console.info("\n✔ Verified Row-Level Security (RLS) status:");
    for (const row of rlsRes.rows) {
      console.info(`  - ${row.relname}: RLS ${row.relrowsecurity ? "ENABLED" : "DISABLED"}`);
    }

  } catch (err: any) {
    console.error("Migration execution error:", err.message);
    process.exit(1);
  } finally {
    await client.end();
  }
}

run();

