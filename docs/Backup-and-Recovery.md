# Backup, recovery and rollback

Back up before every upgrade and validate restore into a separate database. Keep the existing Compose project name, `.env`, PostgreSQL volume and (when used) `PORTFOLIO_INTEGRATION_KEY`. See [Business Rules](Business-Rules.md) and [Database](Database.md).

## Prerequisites

- Docker Compose running the Portfolio project; match the project name (`COMPOSE_PROJECT_NAME`, default `portfolio`).
- GPG installed on the host (macOS: `brew install gnupg`; Ubuntu: `sudo apt install gnupg`).
- A protected passphrase file for `PORTFOLIO_BACKUP_KEY_FILE` (restricted permissions, separate recovery copy). The scripts never generate, rotate or print credentials.
- For production, set `COMPOSE_FILE=compose.yaml:compose.prod.yaml` (or run with the same project environment) so the scripts target the production Compose configuration/project. The scripts use `docker compose exec db ...` and do not stop the stack.

## Encrypted backup

```bash
export PORTFOLIO_BACKUP_KEY_FILE=/path/to/protected/passphrase
bash scripts/backup.sh
```

`backup.sh` sets a restrictive umask, streams `pg_dump -U portfolio -Fc portfolio` from the `db` container through GPG symmetric AES-256 encryption and writes `backups/portfolio-YYYYMMDD-HHMMSS.dump.gpg` atomically via a temporary `.part` file. `backups/` is gitignored; keep backups off-repository and protect the GPG passphrase separately from the backup. The script requires `PORTFOLIO_BACKUP_KEY_FILE`.

## Restore validation

```bash
export PORTFOLIO_BACKUP_KEY_FILE=/path/to/protected/passphrase
bash scripts/restore.sh backups/portfolio-YYYYMMDD-HHMMSS.dump.gpg
```

`restore.sh` decrypts the backup with the passphrase file, creates a new separate database named `portfolio_restore_<timestamp>` in the running PostgreSQL service, and runs `pg_restore --exit-on-error` into that database. It **never overwrites the live database**. Validate row counts, schema releases (`0.6.0` and earlier), finance/Notes/planner data and user login before any manual switch. To switch, stop the app, explicitly rename/swap databases or restore the validated database through an operator-approved procedure, then verify `/api/version` and login. Keep the old database/volume until validation is complete.

## Rollback and secret recovery

- Application rollback: stop the app, restore earlier application files/image and rebuild against the same additive database. Additive schema changes are retained; do not delete data unless recovery is explicitly authorized.
- Database rollback requires an operator-approved restore from a validated backup; never run `docker compose down -v` unless you intend to erase data.
- Preserve `PORTFOLIO_INTEGRATION_KEY` in a separate protected backup if integrations are used; losing it makes stored provider credentials undecryptable (connections must be recreated). The Password Vault additionally requires the user's master password; neither the database backup alone nor a server admin can decrypt vault plaintext.
- Test restore and encrypted backup round trips in isolated QA (`test/run-qa.sh` covers PostgreSQL dump/restore into a second QA database and, when GPG is installed, AES-256 encrypt/decrypt byte comparison). Production backup/recovery remains an operator responsibility.

Before an approved upgrade or rollback, notify members that the app restart signs them out and invalidates pending email codes. Request confirmation that important edits are saved; then verify fresh sign-in after maintenance. Encrypted backup alone does not preserve in-memory sessions.
