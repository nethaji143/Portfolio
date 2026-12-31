#!/usr/bin/env bash
# Ensure the script runs under Bash even when invoked as: sh scripts/run.sh
if [ -z "${BASH_VERSION:-}" ]; then exec bash "$0" "$@"; fi
# Fresh deployment: rebuild the app image, replace old containers, start the stack.
# The PostgreSQL volume is always preserved. Use "bash scripts/stop.sh" to stop.
set -euo pipefail
umask 022

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$ROOT"

MODE="dev"
usage() {
  cat <<'EOF'
Usage: bash scripts/run.sh [--prod]

  (default)   Development deployment: compose.yaml + compose.override.yaml
              (PostgreSQL published on 127.0.0.1:${PORTFOLIO_DB_PORT:-5432}).
  --prod      Production deployment: compose.yaml + compose.prod.yaml
              (Caddy HTTPS only; app and PostgreSQL unpublished, Swagger disabled).

Environment overrides:
  ENV_FILE              Environment file to use (default: ./.env)
  COMPOSE_PROJECT_NAME  Docker Compose project name (default: portfolio)
  PORTFOLIO_APP_PORT    Host loopback port for the app (default: 8080)
  PORTFOLIO_DB_PORT     Host loopback port for dev PostgreSQL (default: 5432)

The script rebuilds images with --pull --no-cache and removes old
containers of the selected project. Production also builds and scans Caddy
before replacing containers. It never deletes the database volume.
EOF
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --prod) MODE="prod" ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; usage >&2; exit 2 ;;
  esac
  shift
done

for tool in docker curl; do
  command -v "$tool" >/dev/null 2>&1 || { echo "Required command not found: $tool" >&2; exit 2; }
done
docker compose version >/dev/null 2>&1 || { echo "Docker Compose plugin is required." >&2; exit 2; }
docker info >/dev/null 2>&1 || { echo "Docker is not running. Start Docker Desktop or the Docker daemon, then retry." >&2; exit 2; }

ENV_FILE="${ENV_FILE:-$ROOT/.env}"
[ -f "$ENV_FILE" ] || {
  echo "Missing $ENV_FILE. Copy .env.example to .env and set unique passwords first:" >&2
  echo "  cp .env.example .env && chmod 600 .env" >&2
  exit 2
}

effective_value() {
  local name="$1" value
  if value="$(printenv "$name" 2>/dev/null)" && [ -n "$value" ]; then
    printf '%s' "$value"
  else
    sed -n "s/^${name}=//p" "$ENV_FILE" | tail -n 1 | tr -d '\r'
  fi
}

for name in POSTGRES_PASSWORD PORTFOLIO_ADMIN_PASSWORD; do
  value="$(effective_value "$name")"
  if [ -z "$value" ] || [[ "$value" == *REPLACE_WITH* ]]; then
    echo "Set a real, non-placeholder value for $name in $ENV_FILE (or the environment) before deploying." >&2
    exit 2
  fi
done

PROJECT="${COMPOSE_PROJECT_NAME:-$(effective_value COMPOSE_PROJECT_NAME)}"
[ -n "$PROJECT" ] || PROJECT="portfolio"
APP_PORT="$(effective_value PORTFOLIO_APP_PORT)"
[ -n "$APP_PORT" ] || APP_PORT="8080"
DB_PORT="$(effective_value PORTFOLIO_DB_PORT)"
[ -n "$DB_PORT" ] || DB_PORT="5432"

COMPOSE=(docker compose --env-file "$ENV_FILE" --project-name "$PROJECT" -f compose.yaml)
if [ "$MODE" = "prod" ]; then
  COMPOSE+=(-f compose.prod.yaml)
  DOMAIN="$(effective_value PORTFOLIO_DOMAIN)"
  if [ -z "$DOMAIN" ] || [[ "$DOMAIN" == "localhost" || "$DOMAIN" == *example.com || ! "$DOMAIN" =~ ^[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]]; then
    echo "Set PORTFOLIO_DOMAIN to your real DNS hostname before production." >&2; exit 2
  fi
else
  COMPOSE+=(-f compose.override.yaml)
fi
compose() { "${COMPOSE[@]}" "$@"; }

compose config -q || { echo "Compose configuration is invalid; nothing was changed." >&2; exit 2; }

echo "Project: $PROJECT ($MODE mode) — $ROOT"
echo "Step 1/4: Building fresh application image (--pull --no-cache)..."
if [ "$MODE" = "prod" ]; then
  command -v trivy >/dev/null 2>&1 || { echo "Production requires Trivy to scan the freshly built Caddy image." >&2; exit 2; }
  compose build --pull --no-cache app caddy
  caddy_image="$(compose config --images caddy)"
  caddy_id="$(docker image inspect --format '{{.Id}}' "$caddy_image")"
  trivy image --exit-code 1 --severity HIGH,CRITICAL "$caddy_id"
else
  compose build --pull --no-cache app
fi

echo "Step 2/4: Removing old project containers (database volume is preserved)..."
compose down --remove-orphans
# Docker Desktop may release published loopback ports shortly after removal.
sleep 2

echo "Step 3/4: Starting fresh containers..."
if ! compose up -d --no-build --wait; then
  echo "Start attempt failed; retrying once after allowing ports to be released..." >&2
  sleep 3
  if ! compose up -d --no-build --wait; then
    echo "Deployment failed while starting services. Recent logs:" >&2
    compose logs --no-color --tail=80 app db >&2 || true
    exit 1
  fi
fi

echo "Step 4/4: Verifying application endpoint..."
version=""
URL="http://127.0.0.1:${APP_PORT}"
if [ "$MODE" = "prod" ]; then URL="https://${DOMAIN}"; fi
for _ in $(seq 1 60); do
  if version="$(curl -fsS --max-time 2 "$URL/api/version" 2>/dev/null)"; then
    break
  fi
  sleep 1
done
if [ -z "$version" ]; then
  echo "Application did not respond at $URL/api/version" >&2
  compose logs --no-color --tail=80 app >&2 || true
  exit 1
fi

compose ps
printf '\nDeployed project %s (%s mode).\n' "$PROJECT" "$MODE"
printf 'URL: %s\n' "$URL"
printf 'Version: %s\n' "$version"
if [ "$MODE" = "dev" ]; then
  printf 'PostgreSQL: jdbc:postgresql://127.0.0.1:%s/portfolio (user portfolio)\n' "$DB_PORT"
fi
printf 'Stop with: bash scripts/stop.sh'
if [ "$MODE" = "prod" ]; then printf ' --prod'; fi
printf '\nExisting database volume was preserved.\n'
