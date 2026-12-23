/**
 * Supabase free-tier keep-alive and health probe.
 *
 * WHY THIS EXISTS
 * Supabase pauses a Free plan project that does not receive sufficient *user
 * database activity* over a rolling 7-day window. Supabase's guidance is that
 * "a few user requests to the database each day over the previous week" keeps a
 * project out of the pause candidate set. Two consequences shape this script:
 *
 *   1. The activity must reach Postgres. An HTTP ping to a static page, or to
 *      an endpoint that never queries, does not count. So this writes a row.
 *   2. It must happen on most days. A weekly job leaves no margin: miss two
 *      runs and the 7-day window is already empty.
 *
 * WHAT IT DOES
 *   - Upserts public.keepalive_heartbeat over a direct Postgres connection.
 *     This is the part that actually prevents the pause.
 *   - Reads the row back through PostgREST and probes GoTrue, so a failure in
 *     the API layer is caught too rather than only the database.
 *   - Reports the gap since the previous beat. This is the self-check: if the
 *     schedule has silently stopped, the gap grows and the run fails while
 *     there is still time to act, instead of reporting success right up until
 *     the project pauses.
 *   - Optionally pings an UptimeRobot heartbeat monitor, which alerts when a
 *     ping stops arriving. That is the only layer that survives GitHub
 *     disabling the schedule, because it watches from outside GitHub.
 *
 * USAGE
 *   node --experimental-strip-types scripts/supabase-keepalive.ts
 *   node --experimental-strip-types scripts/supabase-keepalive.ts --check
 *
 *   --check   Read-only. Reports status and gap, writes nothing, and is the
 *             right mode for "is the project about to pause?".
 *
 * EXIT CODES
 *   0  heartbeat written (or --check found the gap within tolerance)
 *   1  the database write failed, or the gap exceeded the failure threshold
 *   2  configuration missing (no credentials)
 */
import pg from "pg";

const CHECK_ONLY = process.argv.includes("--check");

// Supabase's pause window is 7 days. Warn at 3 and fail at 5 so there are
// still days of margin left to fix a broken schedule before a pause lands.
const GAP_WARN_HOURS = 72;
const GAP_FAIL_HOURS = 120;
const PAUSE_WINDOW_HOURS = 168;

const DB_ATTEMPTS = 3;
const DB_RETRY_BASE_MS = 2_000;

let warnings = 0;
let errors = 0;
const ok = (m: string) => console.info(`  ✔ [PASS] ${m}`);
const warn = (m: string) => {
  warnings++;
  console.warn(`  ⚠ [WARN] ${m}`);
};
const fail = (m: string) => {
  errors++;
  console.error(`  ✗ [FAIL] ${m}`);
};

/** Redact credentials before anything touches a log. */
function maskUrl(url: string): string {
  return url.replace(/:\/\/([^:@/]+):[^@]*@/, "://$1:***@");
}

function env(...names: string[]): string | undefined {
  for (const n of names) {
    const v = process.env[n]?.trim().replace(/^["']|["']$/g, "");
    if (v) return v;
  }
  return undefined;
}

/**
 * Connection candidates, in order.
 *
 * The pooler comes first on purpose: Supabase's direct database host resolves
 * over IPv6 only on the free tier, and GitHub-hosted runners have no IPv6
 * route, so a direct connection times out there. The pooler is reachable over
 * IPv4. The direct host is kept as a fallback for developers running this from
 * a machine that does have IPv6.
 */
function connectionCandidates(): string[] {
  const explicit = env("DATABASE_URL");
  if (explicit) return [explicit];

  const password = env("SUPABASE_DB_PASSWORD");
  if (!password) return [];

  const ref = env("SUPABASE_PROJECT_REF") || "iirewsgozaaznncczqba";
  const pooler = env("SUPABASE_POOLER_HOST") || "aws-0-ap-southeast-1.pooler.supabase.com";
  const pw = encodeURIComponent(password);

  return [
    `postgresql://postgres.${ref}:${pw}@${pooler}:6543/postgres`,
    `postgresql://postgres.${ref}:${pw}@${pooler}:5432/postgres`,
    `postgresql://postgres:${pw}@db.${ref}.supabase.co:5432/postgres`,
  ];
}

function sslFor(connectionString: string): pg.ClientConfig["ssl"] {
  if (/@(localhost|127\.0\.0\.1)[:/]/.test(connectionString)) return false;
  const ca = env("DATABASE_CA_CERT");
  // Matches packages/api/src/db.ts: Supabase's pooler chain is not in Node's
  // default CA store, so full verification needs the root CA supplied.
  return ca ? { ca } : { rejectUnauthorized: false };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type BeatResult = { previousBeatAt: Date | null; beatCount: number; host: string; degraded: boolean };

/** Postgres: relation does not exist. */
const UNDEFINED_TABLE = "42P01";

/**
 * Write the heartbeat and return the beat it replaced.
 *
 * The UPDATE returns the OLD last_beat_at via a self-join on the pre-update
 * snapshot, so one round trip both records activity and reveals how long the
 * project had been idle before it.
 */
async function writeHeartbeat(client: pg.Client, source: string): Promise<{ previousBeatAt: Date | null; beatCount: number; degraded: boolean }> {
  const sql = CHECK_ONLY
    ? `SELECT last_beat_at AS previous_beat_at, beat_count FROM public.keepalive_heartbeat WHERE id = 1`
    : `WITH prev AS (
         SELECT last_beat_at, beat_count FROM public.keepalive_heartbeat WHERE id = 1
       ), upsert AS (
         INSERT INTO public.keepalive_heartbeat (id, last_beat_at, beat_count, source)
         VALUES (1, now(), 1, $1)
         ON CONFLICT (id) DO UPDATE
           SET last_beat_at = now(),
               beat_count   = public.keepalive_heartbeat.beat_count + 1,
               source       = EXCLUDED.source
         RETURNING beat_count
       )
       SELECT (SELECT last_beat_at FROM prev) AS previous_beat_at,
              (SELECT beat_count FROM upsert) AS beat_count`;

  try {
    const res = await client.query(sql, CHECK_ONLY ? [] : [source]);
    const row = res.rows[0] as { previous_beat_at: Date | string | null; beat_count: number | string } | undefined;
    if (!row) return { previousBeatAt: null, beatCount: 0, degraded: false };
    return {
      previousBeatAt: row.previous_beat_at ? new Date(row.previous_beat_at) : null,
      beatCount: Number(row.beat_count ?? 0),
      degraded: false,
    };
  } catch (err) {
    // The heartbeat migration is applied by hand (nothing in CI or the deploy
    // runs it), so on a fresh database this table may not exist yet. Preventing
    // the pause matters more than recording the beat: fall back to a plain
    // query, which is still user database activity and still resets Supabase's
    // 7-day idle clock. The keep-alive therefore works from the first run,
    // before anyone applies the migration -- it just cannot report the gap.
    if ((err as { code?: string })?.code !== UNDEFINED_TABLE) throw err;
    await client.query("SELECT 1");
    return { previousBeatAt: null, beatCount: 0, degraded: true };
  }
}

async function beatDatabase(source: string): Promise<BeatResult | null> {
  const candidates = connectionCandidates();
  if (candidates.length === 0) {
    fail("No database credentials: set DATABASE_URL or SUPABASE_DB_PASSWORD.");
    return null;
  }

  let lastError = "";
  for (let attempt = 1; attempt <= DB_ATTEMPTS; attempt++) {
    for (const connectionString of candidates) {
      const host = new URL(connectionString).host;
      const client = new pg.Client({
        connectionString,
        ssl: sslFor(connectionString),
        connectionTimeoutMillis: 10_000,
        query_timeout: 15_000,
        application_name: "kuracode-keepalive",
      });
      try {
        await client.connect();
        const started = Date.now();
        const { previousBeatAt, beatCount, degraded } = await writeHeartbeat(client, source);
        const latency = Date.now() - started;
        if (degraded) {
          ok(`Database activity registered via ${host} (${latency}ms) — the pause clock is reset.`);
          warn(
            "public.keepalive_heartbeat does not exist, so this run fell back to SELECT 1 and cannot " +
              "track the idle gap. Apply supabase/migrations/20261214000002_keepalive_heartbeat.sql " +
              "(`pnpm db:migrate`) to enable gap detection.",
          );
        } else {
          ok(
            CHECK_ONLY
              ? `Database reachable via ${host} (${latency}ms, read-only check)`
              : `Heartbeat written via ${host} (${latency}ms, beat #${beatCount})`,
          );
        }
        return { previousBeatAt, beatCount, host, degraded };
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
        // Credentials can appear in driver errors; never let them reach a log.
        console.warn(`    attempt ${attempt} via ${maskUrl(connectionString)} failed: ${maskUrl(lastError)}`);
      } finally {
        await client.end().catch(() => {});
      }
    }
    if (attempt < DB_ATTEMPTS) await sleep(DB_RETRY_BASE_MS * attempt);
  }

  fail(`Could not reach the database after ${DB_ATTEMPTS} attempts: ${maskUrl(lastError)}`);
  return null;
}

/**
 * Read the heartbeat back through PostgREST.
 *
 * This is deliberately a second, independent path to the same row: it proves
 * the API layer the extension and web app actually use is serving queries, not
 * just that Postgres accepts connections. RLS denies anon, so this needs the
 * service role key; without one the probe is skipped rather than failed.
 */
async function probeRest(baseUrl: string): Promise<void> {
  const serviceKey = env("SUPABASE_SERVICE_ROLE_KEY");
  if (!serviceKey) {
    warn("No SUPABASE_SERVICE_ROLE_KEY: skipped the PostgREST read-back probe.");
    return;
  }
  const url = `${baseUrl.replace(/\/$/, "")}/rest/v1/keepalive_heartbeat?select=last_beat_at,beat_count&limit=1`;
  const started = Date.now();
  try {
    const r = await fetch(url, {
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
      signal: AbortSignal.timeout(15_000),
    });
    if (!r.ok) {
      fail(`PostgREST read-back returned HTTP ${r.status}.`);
      return;
    }
    const rows = (await r.json()) as unknown[];
    ok(`PostgREST served the heartbeat row (${Date.now() - started}ms, ${rows.length} row).`);
  } catch {
    fail("PostgREST read-back was unreachable.");
  }
}

/** Probe GoTrue. Needs only the anon key, so it works without service credentials. */
async function probeAuth(baseUrl: string): Promise<void> {
  const anonKey = env("PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_ANON_KEY");
  if (!anonKey) {
    warn("No anon key: skipped the auth health probe.");
    return;
  }
  const started = Date.now();
  try {
    const r = await fetch(`${baseUrl.replace(/\/$/, "")}/auth/v1/health`, {
      headers: { apikey: anonKey },
      signal: AbortSignal.timeout(15_000),
    });
    if (!r.ok) {
      fail(`Auth health returned HTTP ${r.status}.`);
      return;
    }
    ok(`Auth service healthy (${Date.now() - started}ms).`);
  } catch {
    fail("Auth health endpoint was unreachable.");
  }
}

/**
 * Evaluate the gap since the previous beat.
 *
 * This is what turns the job from "hopefully running" into something that
 * reports its own neglect. A gap only grows when runs stop happening, which is
 * precisely the failure a green-looking cron hides.
 */
function evaluateGap(previousBeatAt: Date | null): void {
  if (!previousBeatAt) {
    warn("No previous heartbeat recorded; treating this run as the baseline.");
    return;
  }
  const hours = (Date.now() - previousBeatAt.getTime()) / 3_600_000;
  const pretty = hours < 48 ? `${hours.toFixed(1)}h` : `${(hours / 24).toFixed(1)} days`;
  const iso = previousBeatAt.toISOString();

  if (hours >= GAP_FAIL_HOURS) {
    fail(
      `Previous heartbeat was ${pretty} ago (${iso}) — past the ${GAP_FAIL_HOURS}h limit and ` +
        `inside Supabase's ${PAUSE_WINDOW_HOURS}h pause window. The schedule is not running reliably.`,
    );
  } else if (hours >= GAP_WARN_HOURS) {
    warn(`Previous heartbeat was ${pretty} ago (${iso}) — above the ${GAP_WARN_HOURS}h comfort threshold.`);
  } else {
    ok(`Previous heartbeat was ${pretty} ago (${iso}) — well inside the pause window.`);
  }
}

/**
 * Dead-man's switch. UptimeRobot alerts when this ping *stops* arriving, which
 * is the one failure GitHub cannot report: a schedule that was disabled after
 * 60 days of repository inactivity, or an Actions outage. A failure to ping is
 * only a warning, because the database write is what prevents the pause.
 */
async function pingDeadMansSwitch(): Promise<void> {
  const url = env("UPTIMEROBOT_HEARTBEAT_URL");
  if (!url) {
    warn("No UPTIMEROBOT_HEARTBEAT_URL: no external alert if this schedule stops running.");
    return;
  }
  try {
    const r = await fetch(url, { method: "GET", signal: AbortSignal.timeout(10_000) });
    if (r.ok) ok("External heartbeat monitor pinged.");
    else warn(`External heartbeat monitor returned HTTP ${r.status}.`);
  } catch {
    warn("External heartbeat monitor was unreachable.");
  }
}

async function main(): Promise<void> {
  console.info(`\n=== KuraCode Supabase Keep-Alive${CHECK_ONLY ? " (read-only check)" : ""} ===`);

  const baseUrl = env("PUBLIC_SUPABASE_URL", "SUPABASE_URL");
  const source = env("KEEPALIVE_SOURCE") || (process.env.GITHUB_ACTIONS ? "github-actions" : "manual");

  if (connectionCandidates().length === 0 && !baseUrl) {
    console.error("\n  No Supabase configuration found.");
    console.error("  Set DATABASE_URL (or SUPABASE_DB_PASSWORD) and PUBLIC_SUPABASE_URL.");
    console.error("  See docs/setup/04-supabase.md.\n");
    process.exit(2);
  }

  console.info("\n1. Database activity (this is what prevents the pause)...");
  const beat = await beatDatabase(source);

  console.info("\n2. Idle-gap self-check...");
  if (!beat) warn("Gap unknown: the database could not be read.");
  else if (beat.degraded) warn("Gap unknown until the heartbeat migration is applied (see above).");
  else evaluateGap(beat.previousBeatAt);

  console.info("\n3. API surface probes...");
  if (!baseUrl) {
    warn("No PUBLIC_SUPABASE_URL: skipped REST and auth probes.");
  } else {
    // The read-back targets the heartbeat table; with the migration unapplied
    // it would 404 and fail a run that is otherwise doing its job.
    if (beat?.degraded) warn("Skipped the PostgREST read-back: the heartbeat table does not exist yet.");
    else await probeRest(baseUrl);
    await probeAuth(baseUrl);
  }

  if (!CHECK_ONLY) {
    console.info("\n4. External dead-man's switch...");
    // Only ping when the beat landed: pinging after a failed write would tell
    // the monitor everything is fine while the project drifts toward a pause.
    if (beat && errors === 0) await pingDeadMansSwitch();
    else warn("Skipped the external ping because this run did not fully succeed.");
  }

  console.info(`\n${"=".repeat(62)}`);
  if (errors > 0) {
    console.error(`Keep-alive FAILED with ${errors} error(s) and ${warnings} warning(s).`);
    process.exit(1);
  }
  console.info(`Keep-alive OK${warnings ? ` with ${warnings} warning(s)` : " cleanly"}.`);
  console.info(`${"=".repeat(62)}\n`);
}

main().catch((err) => {
  console.error("\nKeep-alive crashed:", err instanceof Error ? maskUrl(err.message) : err);
  process.exit(1);
});
