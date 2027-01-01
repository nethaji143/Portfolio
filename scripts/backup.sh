#!/usr/bin/env bash
if [ -z "${BASH_VERSION:-}" ]; then exec bash "$0" "$@"; fi
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
: "${PORTFOLIO_BACKUP_KEY_FILE:?Set path to a protected GPG passphrase file}"
# Require the configured external journal and a verified live history.
checkpoint="$(docker compose run --rm --no-deps -T app --backup-safety verify)"
[[ "$checkpoint" =~ ^[0-9a-f]{64}$ ]] || { echo "Invalid deletion journal checkpoint" >&2; exit 1; }
# Run expiry on every scheduled backup, and separately via the daily schedule.
bash scripts/expire-backups.sh
source scripts/expire-backups.sh
mkdir -p backups
out="backups/portfolio-$(date -u +%Y%m%d-%H%M%S).dump.gpg"
remote_part=""
cleanup(){ rm -f "$out.part"; if [[ -n "$remote_part" ]]; then rm -f "$remote_part"; fi; }
trap cleanup EXIT
[[ ! -e "$out" && ! -e "$out.part" ]] || { echo "Backup already exists" >&2; exit 1; }
docker compose exec -T db pg_dump -U portfolio -Fc portfolio | gpg --batch --yes --pinentry-mode loopback --passphrase-file "$PORTFOLIO_BACKUP_KEY_FILE" --symmetric --cipher-algo AES256 -o "$out.part"
mv "$out.part" "$out"
if [[ -n "${PORTFOLIO_BACKUP_OFFSITE_DIR:-}" ]]; then
    check_offsite
    remote="$PORTFOLIO_BACKUP_OFFSITE_DIR/$(basename "$out")"
    [[ ! -e "$remote" && ! -e "$remote.part" ]] || { echo "Off-site backup already exists" >&2; exit 1; }
    remote_part="$remote.part"
    cp -p "$out" "$remote_part"
    cmp "$out" "$remote_part"
    mv "$remote_part" "$remote"
    remote_part=""
fi
printf 'Backup saved: %s\n' "$out"
