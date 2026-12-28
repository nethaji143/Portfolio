#!/usr/bin/env bash
# Ensure the script runs under Bash even when invoked as: sh scripts/run.sh
if [ -z "${BASH_VERSION:-}" ]; then exec bash "$0" "$@"; fi
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
: "${PORTFOLIO_BACKUP_KEY_FILE:?Set path to a protected GPG passphrase file}"
mkdir -p backups
out="backups/portfolio-$(date +%Y%m%d-%H%M%S).dump.gpg"
trap 'rm -f "$out.part"' EXIT
docker compose exec -T db pg_dump -U portfolio -Fc portfolio | gpg --batch --yes --pinentry-mode loopback --passphrase-file "$PORTFOLIO_BACKUP_KEY_FILE" --symmetric --cipher-algo AES256 -o "$out.part"
mv "$out.part" "$out"
printf 'Backup saved: %s\n' "$out"
