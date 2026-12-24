/**
 * Grant or extend Pro for one account by email.
 *
 *   pnpm pro:grant <email> [days]
 *
 * With days: sets current_period_end = NOW() + days * INTERVAL '1 day'.
 * Without days: no expiry (NULL current_period_end).
 * Looks up the user in auth.users (requires a direct database connection).
 */
import pg from "pg";

const { Client } = pg;

function databaseUrl(): string {
  const url = process.env.DATABASE_URL?.trim().replace(/^["']|["']$/g, "");
  if (url) return url;
  const password = process.env.SUPABASE_DB_PASSWORD?.trim();
  if (!password) {
    console.error("Set DATABASE_URL or SUPABASE_DB_PASSWORD.");
    process.exit(1);
  }
  const ref = process.env.SUPABASE_PROJECT_REF?.trim() || "iirewsgozaaznncczqba";
  const host = process.env.SUPABASE_POOLER_HOST?.trim() || "aws-0-ap-southeast-1.pooler.supabase.com";
  return `postgresql://postgres.${ref}:${encodeURIComponent(password)}@${host}:6543/postgres`;
}

const [, , email, daysArg] = process.argv;
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error("Usage: pnpm pro:grant <email> [days]");
  process.exit(1);
}
const days = daysArg ? Number(daysArg) : null;
if (days !== null && (!Number.isInteger(days) || days < 1)) {
  console.error("days must be a positive integer.");
  process.exit(1);
}

const client = new Client({ connectionString: databaseUrl(), ssl: { rejectUnauthorized: false } });
await client.connect();

try {
  const { rows } = await client.query<{ id: string }>(
    "SELECT id FROM auth.users WHERE email = $1 LIMIT 1",
    [email.toLowerCase().trim()]
  );
  if (!rows[0]) {
    console.error(`No account found for ${email}.`);
    process.exit(1);
  }
  const userId = rows[0].id;

  await client.query(
    `INSERT INTO public.subscriptions (user_id, status, current_period_end, source)
     VALUES ($1, 'active', CASE WHEN $2::int IS NULL THEN NULL ELSE NOW() + $2::int * INTERVAL '1 day' END, 'owner')
     ON CONFLICT (user_id) DO UPDATE
       SET status = 'active',
           current_period_end = CASE WHEN $2::int IS NULL THEN NULL ELSE NOW() + $2::int * INTERVAL '1 day' END,
           source = 'owner',
           updated_at = NOW()`,
    [userId, days]
  );

  const expiry = days ? `for ${days} days` : "with no expiry";
  console.info(`Pro granted to ${email} (${userId}) ${expiry}.`);
} finally {
  await client.end();
}
