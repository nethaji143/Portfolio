# Backup, recovery and rollback

Back up before every upgrade and validate restore into a separate database. Keep the existing Compose project name, `.env`, PostgreSQL volume and (when used) `PORTFOLIO_INTEGRATION_KEY`. See [Business Rules](Business-Rules.md) and [Database](Database.md).

## Prerequisites

- Docker Compose running the Portfolio project; match the project name (`COMPOSE_PROJECT_NAME`, default `portfolio`).
- GPG installed on the host (macOS: `brew install gnupg`; Ubuntu: `sudo apt install gnupg`).
- A protected passphrase file for `PORTFOLIO_BACKUP_KEY_FILE` (restricted permissions, separate recovery copy). The scripts never generate, rotate or print credentials.
- For production, set `COMPOSE_FILE=compose.yaml:compose.prod.yaml` (or run with the same project environment) so the scripts target the production Compose configuration/project. The scripts use `docker compose exec db ...` and do not stop the stack.

## Upgrade and off-server deletion journal (schema 0.8.0)

Before upgrading from pre-UUID code, make an encrypted backup using the previous reviewed version. The migration backfills unique random immutable UUIDs, creates a minimal `deleted_accounts(account_uuid, deleted_at)` table and a singleton `backup_safety` row binding the database to a random journal identity. No numeric ID, name or email is kept in the deletion journal.

**Required operator configuration; no new service is provisioned.** Use an existing, independently hosted encrypted-at-rest NFS/NFSv4 mount (private network, authenticated and access-controlled, server-side stable/synchronous writes, POSIX locks, atomic rename and directory fsync). The directory must belong to container UID 10001 and have mode 0700; journal files are 0600. Verify the actual mount and its durability independently before launch. A local folder or local Docker volume is not accepted in production. If you have no suitable existing off-server storage, stop and ask the owner before acquiring anything. A local Docker volume is used only by the isolated QA fixture.

Set the absolute mount path in the Compose environment; when running host scripts, export the same configuration. Keep the journal separate from ordinary backup dumps, with separate protected recovery/snapshots and **no 30-day expiry of the journal**.

```bash
export PORTFOLIO_DELETION_JOURNAL_DIR=/existing/remote/private-journal
export PORTFOLIO_BACKUP_KEY_FILE=/path/to/protected/passphrase
# After upgrading and applying the schema, initialize once, on the authoritative live DB:
docker compose run --rm --no-deps -T app --backup-safety init
# Check the live DB against the journal; prints the current SHA-256 checkpoint only:
docker compose run --rm --no-deps -T app --backup-safety verify
```

Initialization never replaces a known journal or initializes against a database with tombstones. Missing, unconfigured, local or invalid journal storage prevents account deletion and restoration, including on a normal local install. Encrypted local backup capture still works with a warning and nonzero exit; it does not make the captured data safe to restore. Do not use test-local mode on a real deployment. The ledger records an intent (P) durably with its checkpoint before database deletion can begin. The transaction saves only UUID/time in `deleted_accounts` alongside the owner purge and anonymous audit event. Commit (C) or rollback (A) is appended after completion; the external lock is held until then. A failure before commit rolls back; a failure after commit may leave an unresolved intent or mismatching checkpoint, and must not be reported as a rollback. Logs do not contain UUIDs or credentials. The live verification command can reconcile a complete pending intent by checking the authoritative tombstone or still-existing member; it refuses contradictory or missing evidence. Journal append and checkpoint replacement are synchronized to storage. A torn write, missing file, invalid permissions, checksum mismatch, unexpected record or unresolved outcome blocks recovery. For the specific complete-log-append/stale-head failure only, the owner-approved repair below can validate and repair the checkpoint. The SHA-256 checkpoint detects corruption/truncation of one file; it is not a signature or proof against a coordinated rollback of both files. Trust the independently maintained remote storage and operator-only access. Retain the journal indefinitely while any backup could exist; capacity exhaustion fails closed. Do not truncate or compact it manually.

## Encrypted backup and 30-day expiry

```bash
# Optional existing off-server backup mount, separate from the journal:
export PORTFOLIO_BACKUP_OFFSITE_DIR=/existing/remote/encrypted-backups
bash scripts/backup.sh
bash scripts/expire-backups.sh
```

The backup first streams `pg_dump -U portfolio -Fc portfolio` through GPG AES-256 and atomically publishes the encrypted dump in `backups/`. It then verifies live tombstones, attempts the configured off-site copy (byte-compared, preserving modification time), and runs expiry. A missing/unconfigured/invalid journal, unavailable off-site mount, failed copy or expiry produces a warning/error and nonzero exit **after preserving the local encrypted backup**. Off-site mount fallback is refused (Linux `findmnt` required). Monitor all nonzero exits; distinguish successful capture from verified restoration. Keep restore blocked until the canonical journal and UUID baseline can be verified.

Expiry independently checks each configured destination before deleting anything there. It requires a regular, non-symlink, nonempty completed `.dump.gpg` file with modification time within the last 48 hours (not in the future). If none exists, it exits nonzero and preserves existing copies at that destination, even those older than 30 days. Partial files and symlinks do not count as fresh backups. This freshness check is file metadata, not a proof of decryption or restore viability; verify backup contents and restore separately. With a fresh copy present, expiry removes only regular, non-symlink files matching the managed filenames (including stale partials) older than 30×24 hours. Other files and the journal are untouched. The 30-day target can be exceeded during an outage: investigate immediately, obtain a fresh verified backup and then resume expiry.

**Install a daily job on the existing host scheduler** (for example cron; no separate service). Do not install or run this in production without approval. Use absolute paths, the same Compose environment/project, a protected environment file or operator-managed wrapper with the required variables, and capture failures. Example crontab after configuration:

```cron
0 2 * * * /bin/bash /absolute/path/to/Portfolio/scripts/backup.sh
30 2 * * * /bin/bash /absolute/path/to/Portfolio/scripts/expire-backups.sh
```

Ensure the scheduled process inherits the protected configuration listed above, including the off-site path when used; cron does not automatically inherit interactive exports. The separate expiry run happens even if backup fails, but refuses to prune a destination without a fresh completed file. Nothing is scheduled by this PR. No unconfigured provider, removable copy, object-version history, immutable snapshot, trash or external archive is automatically pruned. The operator must configure/verify their own expiry for all such copies; do not promise complete erasure or a live 30-day guarantee until that is confirmed.

## Manual repair of a stale journal checkpoint — owner approval required

If the app stopped after durably writing one complete journal record but before replacing `journal.head`, normal deletion and restore refuse the mismatch. Do not manually overwrite the head, truncate the log, reinitialize or enable recovery automatically.

1. Stop the app and any other writers. Keep the **authoritative current live database** and canonical remote journal available. This repair is not for a lost or restored live database.
2. Preserve protected copies of both journal files outside routine expiry. On the trusted mounted storage, inspect the existing head and calculate the full log digest (for example, `cat journal.head` and `sha256sum journal.log`, in the journal directory). Establish from the storage and incident evidence that the head describes the original intact prefix and only one complete append occurred. Review the two exact hashes and evidence with the owner; obtain explicit approval. The hashes alone are not proof of independent completeness.
3. With the same Compose environment/project and journal mount, run only after approval (replace both placeholders with the approved lowercase 64-hex digests):

```bash
docker compose run --rm --no-deps -T app --backup-safety repair-checkpoint --owner-approved OLD_HEAD_SHA256 FULL_LOG_SHA256
docker compose run --rm --no-deps -T app --backup-safety verify
```

The repair takes the existing database ownership locks and journal lock, requires the existing head to match the approved prefix and the full log to match the approved digest, and accepts exactly one complete appended record. It parses all records, verifies the journal identity against the live DB, confirms all committed tombstones and pending outcomes against the authoritative database, and only then publishes a replacement head. A pending intent is reconciled as committed or aborted based on live evidence. The command never deletes account data or creates a tombstone. A refusal leaves the mismatch blocked; preserve evidence and investigate. Missing files, partial records, multiple uncheckpointed appends, contradictory or unavailable live data, invalid permissions or wrong hashes are not automatically repaired. If either write fails during repair, stop and review the current state again. This explicitly authorized command never runs during ordinary deletion, backup, restore or startup. The approval flag records an operator decision, not an authentication mechanism against a privileged host operator. Resume only after successful verification and a new encrypted backup. Disaster recovery still needs the independent latest-checkpoint evidence and approval described below.

## Restore into isolation — normal recovery

Schema 0.9.0 adds hashed authentication sessions. The existing restore CLI clears **all** session rows inside the same verified restore transaction before reporting success; it does not change the live database or promote the snapshot. A pre-session snapshot with a valid 0.8.0 UUID/journal baseline has no session rows to clear and follows the same deletion protections. A snapshot marked 0.9.0 but missing the session table is refused. Earlier snapshots without a trustworthy UUID/journal baseline remain refused. The first app start upgrades an accepted pre-session snapshot additively. All users must sign in after restore. Protect encrypted dumps, including any retained token hashes, like other database credentials.


1. Stop the app and any other writers; do not point a live app at a restored database.
2. Confirm the remote storage is the canonical current journal and not a stale restored copy.
3. Run `bash scripts/restore.sh /absolute/path/to/encrypted-backup`. The script refuses a running app, missing list, invalid checkpoint or uninitialized/mismatched database. It verifies the complete live history before creating a separate `portfolio_restore_<timestamp>_<pid>` database.
4. The CLI in the same app image validates the restored UUID baseline and journal identity, requires restored tombstones to be a subset of the journal, then reapplies the same owner-only purge by UUID and all committed tombstones in a single transaction. It refuses unknown member FKs, admin targets and cross-owner legacy links. The prior numeric ID can belong to a different UUID; that account survives. It records no additional deletion audit event. It validates the final tombstone set and absence of matching accounts. Failed restores are dropped; if cleanup fails quarantine them and never use them.
5. Verify schema versions/row counts and unaffected sample records without exposing personal data. The script never switches databases; it prints the exact verified checkpoint. Keep the app stopped. Immediately before any manual promotion re-verify that the canonical external journal checkpoint is still identical. If it changed, repeat restoration. Obtain explicit owner approval before manually promoting the isolated database. Keep the old live database/volume until verified; restart signs users out.

## Disaster recovery when the live database is lost — owner approval required

The script never assumes an old database or local file is authoritative, and never automatically falls back to disaster mode. There is no reliable way to derive the latest complete deletion history from an old database dump alone.

1. Keep every restored database isolated and the app stopped. Locate the **independently hosted, canonical** journal and verify with its storage administrator or protected storage history that it has not been rolled back, replaced or truncated. Retrieve the latest trusted checkpoint from independent storage-side evidence (e.g. a separately protected current checkpoint and audited storage history), **not simply the digest of a candidate recovered file**. Check permissions, journal identity, durable storage health and that there are no unresolved writes. If the latest checkpoint cannot be established or both copies are lost, stop; do not make a new empty journal or reinstate the accounts.
2. Any unresolved intent needs authoritative transaction evidence (surviving live DB/WAL or independently verified committed/aborted outcome). With no evidence, no recovery promotion is permitted. Do not manually mark an intent aborted to make a restore pass. A checksum mismatch requires reviewed recovery of the complete journal and checkpoint; the stale-head repair above requires the authoritative live database and cannot be used with a lost database. The normal `verify` command is only for a known authoritative live DB, never one restored from an older snapshot.
3. Present the evidence, current approved digest, backup identity, recovery risks and validation plan to the owner. Obtain their explicit approval. Only then may the operator manually run:

```bash
bash scripts/restore.sh /absolute/path/to/encrypted-backup --disaster-approved VERIFIED_64_HEX_CHECKPOINT
```

The script requires that exact digest, checks the journal/checkpoint and absence of pending intents, then validates the restored DB identity and applies the purge. It refuses a mismatch and never auto-promotes. Approval is an operational control, not authentication against a privileged server operator. If both journal and checkpoint are coherently rolled back, the code alone cannot detect that; independently verified completeness is a required recovery prerequisite. Repeat the manual promotion approval in the normal workflow.

## Pre-UUID backups and rollback

A pre-migration dump or a dump made before journal initialization lacks a trustworthy UUID/journal baseline. The restore script refuses it. Do not generate fresh UUIDs on legacy copies for recovery; numeric IDs are not stable identity. Quarantine until they expire, or obtain owner approval for a separately verified identity mapping and isolated recovery procedure; no automatic exception. Start a new encrypted post-initialization baseline backup. Do not roll back to an app that bypasses deletion journaling once it is initialized. Preserve the GPG passphrase and integration key separately; missing keys prevent recovery. Never run `docker compose down -v` unless intentionally erasing data.

## Validation limits

GitHub Actions runs synthetic local-volume journal, real PostgreSQL/GPG restore, UUID reuse, cross-owner and missing-journal/legacy rejection, simulated lost live database and explicit checkpoint approval, 30-day file-expiry tests with stale-destination protection, actual local encrypted captures during simulated journal/off-site faults, and explicit stale-head repair against the synthetic live database. This does not test an actual off-server NFS mount, its durability, operator evidence, remote snapshot/version expiry, host scheduling or deployment. These remain staging/production launch gates and must be tested by the operator before publication. See [Testing](Testing.md) for actual results.
