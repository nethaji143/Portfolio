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

## Preventing resurrection of deleted accounts — proposed, not implemented

`backup.sh` creates encrypted database dumps and `restore.sh` restores into a separate validation database. Neither currently expires backups nor filters previously deleted accounts. Never switch a restored database into service automatically. The public privacy draft explicitly says backup data may persist; fill the retention placeholder only after a verified expiry job and restore process exist.

Proposed follow-up (separate approval):
1. Add an immutable random per-account UUID with a unique constraint and generate it on account creation; never derive it from numeric member IDs, email, username or Google subject. Numeric IDs can be reused after restore. Backfill existing accounts before a new backup baseline. Pre-baseline backups without a UUID cannot be safely filtered automatically: keep them isolated and expire them, or require a separately verified identity mapping and manual review before any use.
2. Keep an encrypted, access-controlled, append-only deletion journal outside the database/backup being restored, keyed by the account UUID (or a keyed HMAC of it with a separately protected key). Replicate and back up the journal separately. Store minimal identity-free deletion metadata, not the user's name, email, records or credentials.
3. Durably record a deletion intent before the active DB transaction, then mark committed after the DB commits. Use a recoverable state machine and reconcile pending intents against the authoritative live database/transaction evidence. A missing journal, uncertain commit or lost key blocks promotion; never treat an unconfirmed intent as permission to erase a different account. If active data deletion rolls back, mark the intent aborted. Until this protocol is implemented and tested, restoration that could resurrect deleted accounts remains a launch blocker.
4. Restore only into an isolated database. Verify the journal against a trusted completeness/checkpoint record and apply the same owner-scoped transactional purge to matching immutable UUIDs; leave unrelated UUIDs untouched even when a numeric ID matches a past deleted account. Confirm no committed deleted account remains, no unresolved intents exist, and all other records are unchanged, then obtain owner approval to promote. Do not import sessions.
5. Document and automate the approved retention schedule for all backup copies (including replicas and off-site copies); verify expiry and assume journal retention covers every still-restorable snapshot plus safety margin. Monitor and test failures without suppressions.
6. Test an old snapshot containing a deleted account, rollback, interrupted journal writes, restore with reused numeric ID for a different UUID, corrupt/missing journal, key loss and expired copies. Prove the deleted account remains absent and the reused-ID account survives. No claim of implementation or validation is made in this PR.
