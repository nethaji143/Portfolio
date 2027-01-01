#!/usr/bin/env bash
if [ -z "${BASH_VERSION:-}" ]; then exec bash "$0" "$@"; fi
set -euo pipefail
umask 077
cd "$(dirname "${BASH_SOURCE[0]}")/.."
# No recursive deletes. Backups and incomplete encrypted files owned by this
# script only; retain everything else. The journal is never a backup target.
expire(){
    local dir="$1"
    [[ -d "$dir" && ! -L "$dir" ]] || { echo "Backup destination unavailable" >&2; return 1; }
    python3 - "$dir" <<'PY'
import re, sys, time
from pathlib import Path
directory = Path(sys.argv[1])
now = time.time()
cutoff = now - 30 * 24 * 60 * 60
fresh_cutoff = now - 2 * 24 * 60 * 60
files = []
fresh = False
for path in directory.iterdir():
    if not re.fullmatch(r"portfolio-[0-9]{8}-[0-9]{6}\.dump\.gpg(?:\.part)?", path.name):
        continue
    if path.is_symlink() or not path.is_file():
        continue
    stat = path.stat()
    files.append((path, stat.st_mtime))
    if path.name.endswith(".dump.gpg") and stat.st_size > 0 and fresh_cutoff <= stat.st_mtime <= now:
        fresh = True
if not fresh:
    raise SystemExit("ERROR: no completed nonempty backup from the last 2 days; expiry refused for " + str(directory))
for path, mtime in files:
    if mtime < cutoff:
        path.unlink()
        if path.exists():
            raise SystemExit("Backup expiry failed")
print("30-day backup expiry completed")
PY
}
# Retention against off-site copies is only supported for an existing mounted
# filesystem. Refuse an unmounted local fallback and report failure.
check_offsite(){
    [[ -n "${PORTFOLIO_BACKUP_OFFSITE_DIR:-}" ]] || return 0
    [[ "$PORTFOLIO_BACKUP_OFFSITE_DIR" = /* && -d "$PORTFOLIO_BACKUP_OFFSITE_DIR" && ! -L "$PORTFOLIO_BACKUP_OFFSITE_DIR" ]] ||
        { echo "Off-site backup mount unavailable or invalid" >&2; return 1; }
    case "$(findmnt -n -o FSTYPE --target "$PORTFOLIO_BACKUP_OFFSITE_DIR")" in
        nfs|nfs4|cifs|smb3|fuse.sshfs) ;;
        *) echo "Off-site backup mount unavailable or not supported" >&2; return 1;;
    esac
}
# Sourced by backup.sh for the same destination checks.
if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
    mkdir -p backups
    status=0
    expire backups || status=1
    if [[ -n "${PORTFOLIO_BACKUP_OFFSITE_DIR:-}" ]]; then
        if check_offsite; then
            expire "$PORTFOLIO_BACKUP_OFFSITE_DIR" || status=1
        else
            status=1
        fi
    fi
    exit "$status"
fi
