#!/usr/bin/env bash
if [ -z "${BASH_VERSION:-}" ]; then exec bash "$0" "$@"; fi
set -euo pipefail
umask 077
file="${1:?Supply encrypted backup path}"
# Resolve the input before changing to the project directory.
[[ "$file" = /* ]] || file="$PWD/$file"
cd "$(dirname "$0")/.."
: "${PORTFOLIO_BACKUP_KEY_FILE:?Set path to a protected GPG passphrase file}"
[[ -f "$file" && -r "$file" ]] || { echo "Backup unavailable" >&2; exit 1; }
if [[ -n "$(docker compose ps --status running -q app)" ]]; then
    echo "Stop the app before a restore drill; never validate while deletions can change the journal." >&2
    exit 1
fi
cli=(docker compose run --rm --no-deps -T app --backup-safety)
if [[ "$#" = 1 ]]; then
    # Normal recovery compares every journal tombstone with the authoritative live DB.
    checkpoint="$("${cli[@]}" verify)"
elif [[ "$#" = 3 && "$2" = "--disaster-approved" && "$3" =~ ^[0-9a-f]{64}$ ]]; then
    # Explicit operator approval after independent remote-storage verification.
    # No automatic fallback to this mode, even if the live database is lost.
    checkpoint="$("${cli[@]}" disaster-check "$3")"
else
    echo "Usage: restore.sh BACKUP [--disaster-approved VERIFIED_CHECKPOINT]" >&2; exit 2
fi
[[ "$checkpoint" =~ ^[0-9a-f]{64}$ ]] || { echo "Invalid verified checkpoint" >&2; exit 1; }
db="portfolio_restore_$(date +%s)_$$"
created=0
cleanup(){
    status=$?
    if [[ "$status" != 0 && "$created" = 1 ]]; then
        docker compose exec -T db dropdb -U portfolio --if-exists "$db" || echo "Quarantine failed restore database $db; never promote it" >&2
    fi
    exit "$status"
}
trap cleanup EXIT
docker compose exec -T db createdb -U portfolio "$db"
created=1
gpg --batch --pinentry-mode loopback --passphrase-file "$PORTFOLIO_BACKUP_KEY_FILE" --decrypt "$file" |
    docker compose exec -T db pg_restore --exit-on-error -U portfolio -d "$db"
"${cli[@]}" restore "$db" "$checkpoint"
echo "Restored to separate database $db. Checkpoint: $checkpoint"
echo "Never switch automatically. Obtain owner approval and verify the checkpoint is still current before promotion."
