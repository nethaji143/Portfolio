#!/usr/bin/env bash
set -euo pipefail
umask 077
HERE="$(cd "$(dirname "$0")" && pwd)"
SOURCE="${1:-$HERE/..}"
if [ ! -f "$SOURCE/backend/pom.xml" ] || [ ! -f "$SOURCE/backend/Dockerfile" ]; then
  echo "Usage: bash \"$HERE/run-qa.sh\" \"/path/to/Portfolio\"" >&2; exit 2
fi
export QA_SOURCE="$(cd "$SOURCE" && pwd)"
for tool in docker python3 node npm curl openssl; do
  command -v "$tool" >/dev/null || { echo "Required command not found: $tool. Install it, then rerun."; exit 2; }
done
docker compose version >/dev/null || { echo "Docker Compose plugin required"; exit 2; }
docker info >/dev/null 2>&1 || { echo "Open Docker Desktop and wait until it is running."; exit 2; }
export QA_PROJECT="portfolio-qa-$(date +%Y%m%d%H%M%S)-$$"
export QA_PORT="${QA_PORT:-18080}"
[[ "$QA_PORT" =~ ^[0-9]+$ ]] && [ "$QA_PORT" -gt 1024 ] && [ "$QA_PORT" -le 65535 ] && [ "$QA_PORT" != 8080 ] || { echo "Use a test port other than 8080 (1025–65535)."; exit 2; }
# Never attach to an existing port; refuse when it is already in use.
python3 - "$QA_PORT" <<'PY'
import socket,sys
with socket.socket() as s:
    try:s.bind(('127.0.0.1',int(sys.argv[1])))
    except OSError:raise SystemExit('QA port already in use; choose QA_PORT=18081 or another free port')
PY
export QA_OUTPUT="$HERE/results/$QA_PROJECT"
mkdir -p "$QA_OUTPUT"
export QA_PRIVATE="$(mktemp -d "${TMPDIR:-/tmp}/portfolio-qa.XXXXXXXX")"
export QA_DB_PASSWORD="$(openssl rand -hex 32)" QA_INTEGRATION_KEY="$(openssl rand -base64 32)" PORTFOLIO_TEST_ADMIN_PASSWORD='dummy-test-password-123'
export PORTFOLIO_TEST_ADMIN_USER=admin PORTFOLIO_TEST_LEGACY_SEED=true
export PORTFOLIO_TEST_URL="http://127.0.0.1:$QA_PORT"
export QA_HEADLESS="${QA_HEADLESS:-0}"
COMPOSE=(docker compose --env-file /dev/null --project-name "$QA_PROJECT" --project-directory "$HERE" -f "$HERE/compose.qa.yaml")
dc(){ "${COMPOSE[@]}" "$@"; }
: > "$QA_OUTPUT/stages.tsv"
launched=0
record(){ printf '%s\t%s\t%s\n' "$1" "$2" "$3" >> "$QA_OUTPUT/stages.tsv"; printf '%s: %s\n' "$2" "$1"; }
run(){ local name="$1" log="$2"; shift 2; echo "Running: $name"; if "$@" >"$QA_OUTPUT/$log" 2>&1; then record "$name" PASS "$log"; else record "$name" FAIL "$log"; fi; }
finish(){
  local code=$?
  trap - EXIT
  if [ "$launched" -eq 1 ]; then
    dc logs --no-color --tail=400 >"$QA_OUTPUT/docker.log" 2>&1 || true
    if dc down --volumes --remove-orphans >"$QA_OUTPUT/cleanup.log" 2>&1; then record "Remove isolated QA containers and disposable volume" PASS cleanup.log; else record "Remove isolated QA containers and disposable volume" FAIL cleanup.log; fi
  fi
  docker image rm "$QA_PROJECT-app:qa" "$QA_PROJECT-builder:qa" >/dev/null 2>&1 || true
  rm -rf "$QA_PRIVATE"
  python3 "$HERE/report.py" "$QA_OUTPUT" || true
  python3 - "$QA_OUTPUT" <<'PYZIP'
import pathlib,sys,zipfile
folder=pathlib.Path(sys.argv[1])
archive=folder.with_suffix('.zip')
with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED) as z:
    for p in sorted(folder.iterdir()):
        if p.is_file() and p.suffix in ('.log','.png','.json','.html','.tsv'): z.write(p,p.name)
print('Share this results archive:',archive)
PYZIP
  echo "Results: $QA_OUTPUT"
  if [ "$(uname -s)" = Darwin ] && [ -f "$QA_OUTPUT/QA-Report.html" ]; then open "$QA_OUTPUT/QA-Report.html" || true; fi
  if grep -Eq $'\t(FAIL|BLOCKED)\t' "$QA_OUTPUT/stages.tsv"; then exit 1; fi
  exit "$code"
}
trap finish EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
echo "QA project: $QA_PROJECT — synthetic data only — URL: $PORTFOLIO_TEST_URL"
echo "The normal app on port 8080 is not used. QA will be deleted at the end."
# Explicit compose path and project name; never read source .env or source Compose configuration.
launched=1
if ! dc up -d --wait db >"$QA_OUTPUT/db-start.log" 2>&1; then record "Start isolated PostgreSQL" FAIL db-start.log; exit 1; fi
record "Start isolated PostgreSQL" PASS db-start.log
if ! { python3 "$HERE/fixture-passwords.py" && dc exec -T db psql -v ON_ERROR_STOP=1 -U portfolio -d portfolio <"$HERE/fixtures/v0.2-schema.sql" && dc exec -T db psql -v ON_ERROR_STOP=1 -U portfolio -d portfolio <"$HERE/fixtures/v0.2-dummy-rows.sql"; } >"$QA_OUTPUT/seed.log" 2>&1; then record "Seed synthetic v0.2 schema" FAIL seed.log; exit 1; fi
record "Seed synthetic v0.2 schema" PASS seed.log
run "Read-only admin personal data pre-upgrade check" admin-personal-data.log python3 "$HERE/admin-personal-data.py"
# Keep a true pre-UUID archive for the fail-closed restore regression.
dc exec -T db pg_dump -U portfolio -Fc portfolio > "$QA_PRIVATE/pre-uuid.dump"
if ! dc build --pull --no-cache app >"$QA_OUTPUT/build.log" 2>&1; then record "Java 17 Docker Maven build and unit tests" FAIL build.log; exit 1; fi
record "Java 17 Docker Maven build and unit tests" PASS build.log
wait_app(){ for i in $(seq 1 90); do if curl -fsS --max-time 2 "$PORTFOLIO_TEST_URL/api/version" >/dev/null 2>&1; then return 0; fi; sleep 2; done; return 1; }
if ! dc up -d app >"$QA_OUTPUT/app-start.log" 2>&1 || ! wait_app; then record "Start QA app and migrate v0.2 data" FAIL app-start.log; exit 1; fi
record "Start QA app and migrate v0.2 data" PASS app-start.log
run "Initialize isolated deletion journal" journal-init.log dc exec -T app java -jar /app/app.jar --backup-safety init
run "Backend smoke (migration, formulas, workbook, Swagger)" smoke.log python3 "$HERE/smoke.py"
run "Vault crypto and CSV functions" vault-functions.log node "$HERE/vault-unit.cjs"
run "Overview and finance route unit checks" overview-unit.log node "$HERE/overview-unit.cjs"
# Dedicated Playwright install. No global package install; disposable browser contexts only.
if npm install --prefix "$QA_PRIVATE/pw" --no-audit --no-fund playwright@1.62.1 >"$QA_OUTPUT/playwright-install.log" 2>&1; then
  export PLAYWRIGHT_MODULE="$QA_PRIVATE/pw/node_modules/playwright"
  export PLAYWRIGHT_BROWSERS_PATH="$QA_PRIVATE/pw-browsers"
  for browser in chromium webkit; do
    if "$QA_PRIVATE/pw/node_modules/.bin/playwright" install "$browser" >"$QA_OUTPUT/$browser-install.log" 2>&1; then
      record "$browser browser install" PASS "$browser-install.log"
      run "$browser browser UI tests" "$browser-ui.log" node "$HERE/ui.cjs" "$browser"
      run "$browser session startup recovery" "$browser-session-recovery.log" node "$HERE/session-recovery.cjs" "$browser"
    else
      record "$browser browser UI tests" BLOCKED "$browser-install.log"
      record "$browser session startup recovery" BLOCKED "$browser-install.log"
    fi
  done
else record "Browser UI tests" BLOCKED playwright-install.log; fi
# Reset login throttle from prior browser scenarios only in the disposable app.
if dc restart app >"$QA_OUTPUT/restart-before-api.log" 2>&1 && wait_app; then
  run "Extended API security and access-control tests" extended-api.log python3 "$HERE/extended-api.py"
else record "Extended API security and access-control tests" BLOCKED restart-before-api.log; fi
# Only inspect synthetic test data. Do not print password hashes, envelopes or tokens.
storage(){
 dc exec -T db psql -U portfolio -d portfolio -v ON_ERROR_STOP=1 -qAt <<'SQL'
DO $$
BEGIN
 IF EXISTS (SELECT 1 FROM members WHERE pass_hash NOT LIKE '%:%' OR pass_hash='dummy-test-password-123') THEN RAISE EXCEPTION 'Invalid password storage'; END IF;
 IF (SELECT count(*) FROM members) <> (SELECT count(DISTINCT split_part(pass_hash,':',1)) FROM members) THEN RAISE EXCEPTION 'Duplicate password salt'; END IF;
 IF NOT EXISTS (SELECT 1 FROM api_connections WHERE label='TEST encrypted connection') THEN RAISE EXCEPTION 'Expected encrypted connection missing'; END IF;
 IF EXISTS (SELECT 1 FROM api_connections WHERE secret_envelope LIKE '%dummy-qa-secret-only%' OR secret_envelope LIKE '%dummy-qa-key-only%') THEN RAISE EXCEPTION 'Plaintext provider key'; END IF;
 IF EXISTS (SELECT 1 FROM vault_envelopes WHERE envelope LIKE '%dummy-saved-secret-only%' OR envelope LIKE '%Dummy QA site%' OR envelope LIKE '%dummy-csv-password%') THEN RAISE EXCEPTION 'Plaintext vault login'; END IF;
END $$;
SELECT 'PASS: synthetic password salts, API credential envelope, vault plaintext checks';
SQL
}
run "PostgreSQL security storage assertions" storage.log storage
if [ -s "$QA_PRIVATE/restart-token" ] && dc restart app >"$QA_OUTPUT/restart.log" 2>&1 && wait_app; then
  run "Persistent sessions, restart, expiry, logout, block and reset" restart-check.log python3 "$HERE/restart-check.py"
else record "Persistent sessions, restart, expiry, logout, block and reset" BLOCKED restart.log; fi
# Isolate the login window from previous scenarios; no production restart.
if dc restart app >"$QA_OUTPUT/restart-before-export.log" 2>&1 && wait_app; then
  run "Concurrent account export and session authorization" export-session-race.log python3 "$HERE/export-session-race.py"
else record "Concurrent account export and session authorization" BLOCKED restart-before-export.log; fi
# Separate login rate-limit window for the account-deletion scenarios.
if dc restart app >"$QA_OUTPUT/restart-before-delete.log" 2>&1 && wait_app; then
  run "Account deletion isolation, rollback and schema guard" account-deletion.log python3 "$HERE/account-deletion.py"
else record "Account deletion isolation, rollback and schema guard" BLOCKED restart-before-delete.log; fi
backup_restore(){
  local dump="$QA_PRIVATE/backup.dump" restore='portfolio_qa_restore'
  dc exec -T db pg_dump -U portfolio -Fc portfolio > "$dump" || return 1
  dc exec -T db createdb -U portfolio "$restore" || return 1
  dc exec -T db pg_restore -U portfolio --exit-on-error -d "$restore" <"$dump" || return 1
  local counts="SELECT 'members',count(*) FROM members UNION ALL SELECT 'items',count(*) FROM financial_items UNION ALL SELECT 'notes',count(*) FROM personal_notes UNION ALL SELECT 'connections',count(*) FROM api_connections UNION ALL SELECT 'vault',count(*) FROM vault_envelopes;"
  dc exec -T db psql -qAt -U portfolio -d portfolio -c "$counts" > "$QA_PRIVATE/source-counts" || return 1
  dc exec -T db psql -qAt -U portfolio -d "$restore" -c "$counts" > "$QA_PRIVATE/restore-counts" || return 1
  diff -u "$QA_PRIVATE/source-counts" "$QA_PRIVATE/restore-counts" || return 1
  if command -v gpg >/dev/null; then
    openssl rand -hex 32 >"$QA_PRIVATE/key" || return 1
    gpg --batch --yes --pinentry-mode loopback --passphrase-file "$QA_PRIVATE/key" --symmetric --cipher-algo AES256 -o "$QA_PRIVATE/backup.gpg" "$dump" || return 1
    gpg --batch --yes --pinentry-mode loopback --passphrase-file "$QA_PRIVATE/key" --decrypt "$QA_PRIVATE/backup.gpg" >"$QA_PRIVATE/decrypted.dump" || return 1
    cmp "$dump" "$QA_PRIVATE/decrypted.dump" || return 1
    echo 'PASS: GPG encrypt/decrypt backup bytes'
  else echo 'GPG not installed; encrypted backup test not run'; fi
  echo 'PASS: dump/restore row count comparison for isolated QA DB'
}
run "Database backup and restore into second QA database" backup-restore.log backup_restore
run "Deletion-safe restore and 30-day backup expiry" deletion-backup.log python3 "$HERE/backup-deletion-safety.py"
if ! command -v gpg >/dev/null; then record "Encrypted backup round trip" BLOCKED "GPG not installed"; fi
# Resolve the actual Maven tree in the Java 17 builder; query OSV. No project/source changes.
if docker build --pull --target build -t "$QA_PROJECT-builder:qa" "$QA_SOURCE/backend" >"$QA_OUTPUT/builder.log" 2>&1 &&
   docker run --rm "$QA_PROJECT-builder:qa" mvn -B -Dstyle.color=never dependency:tree >"$QA_OUTPUT/maven-tree.log" 2>&1; then
  run "Resolved Maven dependency advisory scan (OSV)" dependency-scan.log python3 "$HERE/osv.py"
else record "Resolved Maven dependency advisory scan (OSV)" BLOCKED maven-tree.log; fi
if command -v trivy >/dev/null; then
  run "Container image vulnerability scan" container-scan.log trivy image --exit-code 1 --severity HIGH,CRITICAL "$QA_PROJECT-app:qa"
else record "Container image vulnerability scan" BLOCKED "Trivy not installed"; fi
record "Real CoinGecko / Zerodha / Binance provider integration" BLOCKED "Requires separate read-only live credentials; not requested by this runner"
if command -v flutter >/dev/null && [ -d "$QA_SOURCE/flutter" ]; then
  mkdir -p "$QA_PRIVATE/flutter"
  cp -R "$QA_SOURCE/flutter/." "$QA_PRIVATE/flutter/"
  flutter_analyze(){ (cd "$QA_PRIVATE/flutter" && flutter pub get && flutter analyze); }
  run "Flutter dependency resolution and static analysis" flutter-analysis.log flutter_analyze
else record "Flutter dependency resolution and static analysis" BLOCKED "Flutter SDK unavailable"; fi
record "Native Flutter installer and device tests" BLOCKED "Requires platform-specific SDKs and physical devices"
