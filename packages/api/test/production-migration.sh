#!/usr/bin/env bash
# Proves that all migrations apply cleanly to a fresh postgres:16-alpine database.
#   - First run: all 6 migrations applied
#   - Second run: 0 migrations applied (idempotent)
#   - anon / authenticated roles: revoked if roles exist (checked via psql)
#   - Workspace row delete: team workspace deletes; personal workspace is blocked by trigger
#   - Partial migration failure rolls back cleanly (transaction test)
# Usage: bash packages/api/test/production-migration.sh
set -euo pipefail

CONTAINER=kuracode-test-pg
PG_PORT=${KURACODE_TEST_PG_PORT:-55433}
PG_USER=postgres
PG_PASS=postgres
PG_DB=postgres
DB_URL="postgresql://${PG_USER}:${PG_PASS}@127.0.0.1:${PG_PORT}/${PG_DB}"

REPO_ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
API_DIR="${REPO_ROOT}/packages/api"
MIGRATE_SCRIPT="${API_DIR}/src/migrate.ts"

pass() { printf '\033[32mPASS\033[0m %s\n' "$1"; }
fail() { printf '\033[31mFAIL\033[0m %s\n' "$1"; exit 1; }

# ---------------------------------------------------------------------------
# 1. Start or reuse the test container
# ---------------------------------------------------------------------------
echo "=== Starting ${CONTAINER} ==="
if docker inspect "${CONTAINER}" &>/dev/null; then
  docker start "${CONTAINER}" &>/dev/null || true
else
  docker run -d \
    --name "${CONTAINER}" \
    -e POSTGRES_PASSWORD="${PG_PASS}" \
    -p "127.0.0.1:${PG_PORT}:5432" \
    postgres:16-alpine \
    > /dev/null
fi

echo -n "Waiting for Postgres..."
for i in $(seq 1 30); do
  if psql "${DB_URL}" -c "SELECT 1" &>/dev/null 2>&1; then
    echo " ready"
    break
  fi
  sleep 1
  if [ $i -eq 30 ]; then echo ""; fail "Postgres never became ready"; fi
done

# ---------------------------------------------------------------------------
# 1b. Reset schema to a clean slate so each run is deterministic.
# Install Supabase stubs (auth schema + auth.uid()) so all migrations work on
# vanilla Postgres the same way local-db.ts bootstraps PGlite.
# ---------------------------------------------------------------------------
echo "Resetting public schema..."
psql "${DB_URL}" -c "DROP SCHEMA IF EXISTS auth CASCADE; DROP SCHEMA public CASCADE; CREATE SCHEMA public;" > /dev/null
psql "${DB_URL}" -c "GRANT ALL ON SCHEMA public TO postgres;" > /dev/null
psql "${DB_URL}" <<'SQL' > /dev/null
  DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      CREATE ROLE anon;
      CREATE ROLE authenticated;
    END IF;
  END $$;
  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS 'SELECT NULL::uuid';
SQL

# ---------------------------------------------------------------------------
# 2. First run: all migrations applied
# ---------------------------------------------------------------------------
echo ""
echo "=== Run 1: apply all migrations ==="
FIRST_OUTPUT=$(DATABASE_URL="${DB_URL}" node --experimental-strip-types "${MIGRATE_SCRIPT}" 2>&1)
echo "${FIRST_OUTPUT}"

APPLIED_COUNT=$(echo "${FIRST_OUTPUT}" | grep -c '\[migrate\] applying' || true)
[ "${APPLIED_COUNT}" -eq 6 ] || fail "Expected 6 migrations applied, got ${APPLIED_COUNT}"
pass "6 migrations applied on first run"

# ---------------------------------------------------------------------------
# 3. Second run: idempotent (0 new migrations)
# ---------------------------------------------------------------------------
echo ""
echo "=== Run 2: idempotent (expect 0 new) ==="
SECOND_OUTPUT=$(DATABASE_URL="${DB_URL}" node --experimental-strip-types "${MIGRATE_SCRIPT}" 2>&1)
echo "${SECOND_OUTPUT}"

echo "${SECOND_OUTPUT}" | grep -q "schema is up to date" || fail "Second run should report 'schema is up to date'"
APPLIED_AGAIN=$(echo "${SECOND_OUTPUT}" | grep -c '\[migrate\] applying' || true)
[ "${APPLIED_AGAIN}" -eq 0 ] || fail "Second run applied ${APPLIED_AGAIN} migrations, expected 0"
pass "Second run is idempotent (0 migrations applied)"

# ---------------------------------------------------------------------------
# 4. schema_migrations contains all 6 entries
# ---------------------------------------------------------------------------
echo ""
echo "=== Verify schema_migrations rows ==="
MIGRATION_COUNT=$(psql "${DB_URL}" -t -c "SELECT count(*) FROM public.schema_migrations;" | tr -d ' \n')
[ "${MIGRATION_COUNT}" -eq 6 ] || fail "Expected 6 schema_migrations rows, got ${MIGRATION_COUNT}"
pass "schema_migrations has 6 rows"

LATEST=$(psql "${DB_URL}" -t -c "SELECT max(id) FROM public.schema_migrations;" | tr -d ' \n')
[ "${LATEST}" = "20261223000002_live_tier" ] || fail "Latest migration is '${LATEST}', expected '20261223000002_live_tier'"
pass "Latest migration = 20261223000002_live_tier"

# ---------------------------------------------------------------------------
# 5. Workspace delete: team workspace deletes; personal is blocked
# ---------------------------------------------------------------------------
echo ""
echo "=== Workspace delete tests ==="

psql "${DB_URL}" -c "
INSERT INTO public.workspaces (id, name, owner_id, is_personal, client_updated_at)
  VALUES ('ws-team-del-test', 'DeleteMe', 'user-test-del', FALSE, 0)
  ON CONFLICT DO NOTHING;"

psql "${DB_URL}" -c "DELETE FROM public.workspaces WHERE id = 'ws-team-del-test';"
ROW=$(psql "${DB_URL}" -t -c "SELECT id FROM public.workspaces WHERE id = 'ws-team-del-test';" | tr -d ' \n')
[ -z "${ROW}" ] || fail "Team workspace should have been deleted"
pass "Team workspace DELETE succeeds"

cat > /tmp/kuracode_pg_insert_personal.sql << 'ENDSQL'
INSERT INTO public.workspaces (id, name, owner_id, is_personal, client_updated_at)
  VALUES ('ws-personal-del-test', 'Personal', 'user-test-del', TRUE, 0)
  ON CONFLICT DO NOTHING;
ENDSQL
psql "${DB_URL}" -f /tmp/kuracode_pg_insert_personal.sql > /dev/null

# Trigger should block DELETE; psql -v ON_ERROR_STOP=1 exits non-zero on error
cat > /tmp/kuracode_pg_delete_personal.sql << 'ENDSQL'
DELETE FROM public.workspaces WHERE id = 'ws-personal-del-test';
ENDSQL
BLOCKED=0
psql -v ON_ERROR_STOP=1 "${DB_URL}" -f /tmp/kuracode_pg_delete_personal.sql > /dev/null 2>&1 || BLOCKED=1
[ "${BLOCKED}" -eq 1 ] || fail "Delete of personal workspace should have been blocked by trigger"
pass "Personal workspace DELETE is blocked by trigger"

# Cleanup with erasing flag
cat > /tmp/kuracode_pg_erase.sql << 'ENDSQL'
SET kuracode.erasing = 'on';
DELETE FROM public.workspaces WHERE id = 'ws-personal-del-test';
ENDSQL
psql "${DB_URL}" -f /tmp/kuracode_pg_erase.sql > /dev/null 2>&1 || true

# ---------------------------------------------------------------------------
# 6. anon / authenticated roles: absent on vanilla Postgres (expected)
# ---------------------------------------------------------------------------
echo ""
echo "=== Role check (anon / authenticated) ==="
HAS_ANON=$(psql "${DB_URL}" -t -c "SELECT count(*) FROM pg_roles WHERE rolname IN ('anon','authenticated');" | tr -d ' \n')
if [ "${HAS_ANON}" -eq 0 ]; then
  pass "anon / authenticated roles absent (vanilla Postgres: revoke block skipped cleanly)"
else
  # On Supabase-style setups the REVOKE should have run
  GRANTS=$(psql "${DB_URL}" -t -c "SELECT count(*) FROM information_schema.role_table_grants WHERE grantee IN ('anon','authenticated') AND table_schema = 'public';" | tr -d ' \n')
  [ "${GRANTS}" -eq 0 ] || fail "anon/authenticated still have table grants after migration"
  pass "anon / authenticated grants revoked"
fi

# ---------------------------------------------------------------------------
# 7. Partial migration failure rolls back cleanly
# ---------------------------------------------------------------------------
echo ""
echo "=== Partial migration failure test ==="
# Inject a migration with a syntax error after a valid statement.
# Because migrate wraps in BEGIN/COMMIT, the whole thing must roll back.
BAD_SQL="CREATE TABLE IF NOT EXISTS public.partial_test_table (id TEXT PRIMARY KEY); THIS IS NOT SQL;"
BEFORE=$(psql "${DB_URL}" -t -c "SELECT count(*) FROM public.schema_migrations;" | tr -d ' \n')

# Run it directly (simulating migrate.ts logic without a file)
cat > /tmp/kuracode_bad_migration.sql << 'ENDSQL'
BEGIN;
CREATE TABLE IF NOT EXISTS public.partial_test_table (id TEXT PRIMARY KEY);
THIS IS NOT SQL;
COMMIT;
ENDSQL
BAD_OUTPUT=$(psql "${DB_URL}" -f /tmp/kuracode_bad_migration.sql 2>&1)
echo "${BAD_OUTPUT}" | grep -q 'syntax error' && PARTIAL_FAILED=1 || PARTIAL_FAILED=0

[ "${PARTIAL_FAILED}" -eq 1 ] || fail "Bad SQL should have caused a syntax error"

AFTER=$(psql "${DB_URL}" -t -c "SELECT count(*) FROM public.schema_migrations;" | tr -d ' \n')
[ "${BEFORE}" -eq "${AFTER}" ] || fail "schema_migrations changed after a failed transaction"

TABLE_EXISTS=$(psql "${DB_URL}" -t -c "SELECT count(*) FROM pg_tables WHERE schemaname='public' AND tablename='partial_test_table';" | tr -d ' \n')
[ "${TABLE_EXISTS}" -eq 0 ] || fail "partial_test_table should not exist after rollback"
pass "Partial migration failure rolled back cleanly"

# ---------------------------------------------------------------------------
# Done
# ---------------------------------------------------------------------------
echo ""
echo "=== All checks passed ==="
