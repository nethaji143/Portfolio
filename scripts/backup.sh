#!/usr/bin/env bash
if [ -z "${BASH_VERSION:-}" ]; then exec bash "$0" "$@"; fi
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
: "${PORTFOLIO_BACKUP_KEY_FILE:?Set path to a protected GPG passphrase file}"
# Local encrypted capture must not depend on journal, off-site or expiry health.
# Restore still requires verified deletion history.
source scripts/expire-backups.sh
mkdir -p backups
out="backups/portfolio-$(date -u +%Y%m%d-%H%M%S).dump.gpg"
remote_part=""
cleanup(){ rm -f "$out.part"; if [[ -n "$remote_part" ]]; then rm -f "$remote_part"; fi; }
[[ ! -e "$out" && ! -L "$out" && ! -e "$out.part" && ! -L "$out.part" ]] || { echo "Backup already exists" >&2; exit 1; }
trap cleanup EXIT
docker compose exec -T db pg_dump -U portfolio -Fc portfolio | gpg --batch --yes --pinentry-mode loopback --passphrase-file "$PORTFOLIO_BACKUP_KEY_FILE" --symmetric --cipher-algo AES256 -o "$out.part"
mv "$out.part" "$out"
printf 'Local encrypted backup saved: %s\n' "$out"

status=0
# A backup captured during an outage is not evidence of restore readiness.
if ! checkpoint="$(docker compose run --rm --no-deps -T app --backup-safety verify)" ||
   [[ ! "$checkpoint" =~ ^[0-9a-f]{64}$ ]]; then
    echo "WARNING: deletion journal verification failed; local backup preserved, restore remains blocked without a valid journal and UUID baseline." >&2
    status=1
fi

copy_offsite(){
    check_offsite || return 1
    local remote="$PORTFOLIO_BACKUP_OFFSITE_DIR/$(basename "$out")"
    [[ ! -e "$remote" && ! -L "$remote" && ! -e "$remote.part" && ! -L "$remote.part" ]] || { echo "Off-site backup already exists" >&2; return 1; }
    remote_part="$remote.part"
    cp -p "$out" "$remote_part" && cmp "$out" "$remote_part" &&
        check_offsite && mv "$remote_part" "$remote" || return 1
    remote_part=""
}
if [[ -n "${PORTFOLIO_BACKUP_OFFSITE_DIR:-}" ]]; then
    if ! copy_offsite; then
        echo "ERROR: off-site backup failed; local encrypted backup preserved." >&2
        status=1
    fi
fi
# Run expiry after capture/copy. The standalone daily job uses the same guards.
if ! bash scripts/expire-backups.sh; then
    echo "ERROR: backup expiry failed; local encrypted backup preserved." >&2
    status=1
fi
exit "$status"
