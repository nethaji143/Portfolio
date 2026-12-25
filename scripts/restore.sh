#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${PORTFOLIO_BACKUP_KEY_FILE:?Set path to a protected GPG passphrase file}"
file="${1:?Supply encrypted backup path}"
# Restore into a separate database for validation; never overwrite the live database.
db="portfolio_restore_$(date +%s)"
docker compose exec -T db createdb -U portfolio "$db"
gpg --batch --pinentry-mode loopback --passphrase-file "$PORTFOLIO_BACKUP_KEY_FILE" --decrypt "$file" | docker compose exec -T db pg_restore --exit-on-error -U portfolio -d "$db"
printf 'Restored to separate database %s. Validate before switching.\n' "$db"
