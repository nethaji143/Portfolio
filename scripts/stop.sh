#!/usr/bin/env bash
# Ensure the script runs under Bash even when invoked as: sh scripts/run.sh
if [ -z "${BASH_VERSION:-}" ]; then exec bash "$0" "$@"; fi
# Stop the deployed Project containers without deleting containers, networks or data volumes.
set -euo pipefail
umask 022

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$ROOT"

MODE="dev"
usage() {
  cat <<'EOF'
Usage: bash scripts/stop.sh [--prod]

Stops the Portfolio app and database containers for the selected Compose mode.
Containers, images and the PostgreSQL volume are preserved. Use
"bash scripts/run.sh [--prod]" to deploy again.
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

command -v docker >/dev/null 2>&1 || { echo "Docker is required." >&2; exit 2; }
docker compose version >/dev/null 2>&1 || { echo "Docker Compose plugin is required." >&2; exit 2; }
docker info >/dev/null 2>&1 || { echo "Docker is not running." >&2; exit 2; }

ENV_FILE="${ENV_FILE:-$ROOT/.env}"
[ -f "$ENV_FILE" ] || { echo "Missing $ENV_FILE; cannot resolve Compose configuration." >&2; exit 2; }

effective_value() {
  local name="$1" value
  if value="$(printenv "$name" 2>/dev/null)" && [ -n "$value" ]; then
    printf '%s' "$value"
  else
    sed -n "s/^${name}=//p" "$ENV_FILE" | tail -n 1 | tr -d '\r'
  fi
}

PROJECT="${COMPOSE_PROJECT_NAME:-$(effective_value COMPOSE_PROJECT_NAME)}"
[ -n "$PROJECT" ] || PROJECT="portfolio"

COMPOSE=(docker compose --env-file "$ENV_FILE" --project-name "$PROJECT" -f compose.yaml)
if [ "$MODE" = "prod" ]; then
  COMPOSE+=(-f compose.prod.yaml)
else
  COMPOSE+=(-f compose.override.yaml)
fi
compose() { "${COMPOSE[@]}" "$@"; }

compose config -q || { echo "Compose configuration is invalid." >&2; exit 2; }
compose stop
printf '\nStopped project %s (%s mode). Database volume preserved.\n' "$PROJECT" "$MODE"
compose ps
