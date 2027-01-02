#!/usr/bin/env bash
# Pre-upgrade operator check. Do not trace environment or Compose/psql diagnostics.
set +x
if [ -z "${BASH_VERSION:-}" ]; then exec bash "$0" "$@"; fi
set -euo pipefail
export LC_ALL=C
cd "$(dirname "$0")/.."
fail(){ printf '%s\n' 'ERROR: Admin personal-data check could not complete. Check database availability, configuration and schema privately; do not upgrade.' >&2; exit 2; }
database=portfolio
mode=default
while [ "$#" -gt 0 ]; do
    case "$1" in
        --prod) mode=prod ;;
        --database)
            [ "$#" -ge 2 ] || fail
            database="$2"; shift ;;
        *) fail ;;
    esac
    shift
done
# Accept a database name, never a connection string (which could contain a password).
[[ "$database" =~ ^[a-zA-Z_][a-zA-Z0-9_]*$ ]] || fail
compose=(docker compose)
if [[ -n "${ENV_FILE:-}" ]]; then compose+=(--env-file "$ENV_FILE"); fi
if [ "$mode" = prod ]; then compose+=(-f compose.yaml -f compose.prod.yaml); fi
# Capture all stdout until the whole read-only snapshot succeeds; suppress raw
# errors/warnings, including Compose interpolation or connection diagnostics.
if ! rows="$("${compose[@]}" exec -T db psql -X -w -qAt -F '|' -v ON_ERROR_STOP=1 -U portfolio -d "$database" 2>/dev/null <<'SQL'
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL search_path = pg_catalog, public;
SET LOCAL row_security = off;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '60s';
-- Validate the legacy member columns even if there are no personal tables.
SELECT count(id) FROM public.members WHERE admin IS TRUE \gset
-- Do not select user attributes or record contents. Catalog discovery includes
-- newly added planner tables and permits older schemas to omit later tables.
-- A present table without owner_id fails rather than being silently skipped.
SELECT format(
    'SELECT %L, count(*) FROM public.%I t JOIN public.members m ON m.id=t.owner_id WHERE m.admin IS TRUE',
    c.relname, c.relname)
FROM pg_catalog.pg_class c
JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relkind IN ('r','p')
  AND (c.relname IN ('entries','personal_notes','financial_items','api_connections')
       OR left(c.relname,8)='planner_')
ORDER BY c.relname
\gexec
ROLLBACK;
SQL
)"; then fail; fi

# Reject empty, unexpected or partial output before showing any of it.
[ -n "$rows" ] || fail
status=0
while IFS= read -r row; do
    [[ "$row" =~ ^(entries|personal_notes|financial_items|api_connections|planner_[a-zA-Z0-9_]+)\|([0-9]+)$ ]] || fail
    if [[ "${BASH_REMATCH[2]}" != 0 ]]; then status=1; fi
done <<< "$rows"
printf '%s\n' "$rows"
if [ "$status" -ne 0 ]; then
    printf '%s\n' 'WARNING: Admin accounts own personal rows. Stop the upgrade and preserve those accounts before continuing.' >&2
fi
exit "$status"
