# Deployment — Portfolio 0.5.0

Portfolio runs as two application/database containers in development; production adds Caddy: the Spring Boot app (`backend/Dockerfile`) and PostgreSQL 17 (`postgres:17`), sharing a named volume `portfolio_data`. See [Architecture](Architecture.md), [Development Standards](Development-Standards.md) and the [deployment diagram](diagrams/portfolio-docker-deployment.mmd).

## Compose modes

| Mode | Compose files | App port | PostgreSQL host port | Swagger |
|---|---|---|---|---|
| Development (default) | `compose.yaml` + `compose.override.yaml` | `127.0.0.1:${PORTFOLIO_APP_PORT:-8080}` | `127.0.0.1:${PORTFOLIO_DB_PORT:-5432}:5432` | enabled by default (`PORTFOLIO_SWAGGER_ENABLED=true`) |
| Production | `compose.yaml` + `compose.prod.yaml` | not published; Caddy 80/443 | not published | forced `false` |
| Isolated QA | `test/compose.qa.yaml` | `127.0.0.1:${QA_PORT}:8080` | none | enabled only for QA |

`compose.yaml` defines the `db` health check (`pg_isready`), app health check, `depends_on` condition `service_healthy`, 30s stop grace period, restart policy and `127.0.0.1` app publish. `PORTFOLIO_IMAGE` overrides the app image tag (default `portfolio-app:0.5.0`). Production must not publish PostgreSQL on the host; the production override removes the app host port and puts Caddy on a dedicated proxy network.

## MacBook Air M5 — local development

Install Apple Silicon Docker Desktop, open Docker, wait for readiness. From the repository root:

```bash
open -a Docker
docker version
docker compose version
uname -m
```

Expected `arm64`. No separate Java, Maven or PostgreSQL host install is required for Docker deployment. Follow the fresh or upgrade workflow below; the development override publishes DB only on `127.0.0.1`, so DBeaver works. Open `http://127.0.0.1:8080`.

## Ubuntu — local testing or private VM production

Install Docker Engine and the Compose plugin following <https://docs.docker.com/engine/install/ubuntu/>; verify `docker version` and `docker compose version`. For production use the supplied Caddy service with a real DNS name and trusted HTTPS. The loopback app port and SSH tunnel are development-only. Never expose PostgreSQL or plain HTTP directly to the network.

## New deployment

```bash
cp .env.example .env
chmod 600 .env
# Edit .env: set unique POSTGRES_PASSWORD and PORTFOLIO_ADMIN_PASSWORD (12-128 chars).
# Optionally set PORTFOLIO_INTEGRATION_KEY (base64 32-byte key) for API connections.
bash scripts/run.sh
bash scripts/stop.sh   # stop later; containers, images and volumes are preserved
```

`.env` is gitignored and must never be committed. The scripts never generate, rotate or print credentials; they refuse missing/placeholder `REPLACE_WITH` values for the two required passwords. The bootstrap admin is created only when `members` is empty; changing `.env` later does not reset an existing database password or admin hash.

`scripts/run.sh` validates Docker/Compose/env, checks Compose config, builds with `--pull --no-cache`, removes old containers of the selected project (`down --remove-orphans`, never `-v`), starts with `--wait` (one retry for released loopback ports), and verifies the loopback version endpoint in dev or `https://$PORTFOLIO_DOMAIN/api/version` in production. Manual equivalent for development:

```bash
docker compose build --pull --no-cache app
docker compose up -d --wait
docker compose ps
docker compose logs --tail=100 app db
curl -fsS http://127.0.0.1:8080/api/version
```

Expected version `0.5.0`. `scripts/run.sh` and `scripts/stop.sh` accept `--prod` and support `ENV_FILE`, `COMPOSE_PROJECT_NAME`, `PORTFOLIO_APP_PORT` and (development) `PORTFOLIO_DB_PORT` overrides; see [scripts/README.md](../scripts/README.md).

## Fresh redeploy and stop

```bash
bash scripts/run.sh            # dev: rebuild image, replace project containers, preserve DB volume
bash scripts/run.sh --prod     # production Compose files, Swagger off, DB unpublished
bash scripts/stop.sh           # stop dev containers; images/volumes remain
bash scripts/stop.sh --prod    # stop using production Compose files
```

`run.sh` builds the replacement image before removing old containers, so a failed build leaves the previous deployment untouched. Never add `-v` to `docker compose down` unless you intend to erase the database.

## Upgrade from v0.2 / existing data

1. Keep the original project name/directory and existing `.env` passwords. Do not overwrite `.env` or the volume. Record `docker compose ls` and `docker volume ls`. Back up first (see [Backup-and-Recovery.md](Backup-and-Recovery.md)) and validate restore.
2. Update the source in the original project directory (including new Compose overrides and scripts), keeping prior source and `.env`. Use the same Compose project name; if it is not `portfolio`, set `COMPOSE_PROJECT_NAME=<name>` (or use manual Compose commands with the same `-p` value) consistently.
3. Before starting the upgraded app, leave the existing database running with application writes paused and run the [admin personal-data preflight](#admin-personal-data-preflight). Continue only on exit 0, then rebuild and start against the existing volume:
   ```bash
   docker compose build --pull --no-cache app
   docker compose up -d --wait
   ```
   The app runs additive/idempotent DDL from `backend/src/main/resources/schema.sql` and records schema releases through `0.9.0` (see [Database.md](Database.md)). Legacy entries get default `INR` where the v0.2 schema had no currency. Never run `down -v`.
4. Verify login, old entries/Notes, new finance modules and Life Planner/Notebook. Reconcile legacy amounts against detailed records before interpreting totals. In case of failure, stop the app, restore earlier application files and rebuild against the same additive database; do not overwrite the database unless recovery is explicitly authorized.

## Development database access — DBeaver

Development Compose publishes `127.0.0.1:${PORTFOLIO_DB_PORT:-5432}:5432`. Verify:

```bash
docker compose ps
docker compose port db 5432
nc -vz 127.0.0.1 5432
```

Expected `127.0.0.1:5432`. If busy, set `PORTFOLIO_DB_PORT=5433` in `.env` and recreate the stack with `docker compose up -d`. DBeaver JDBC URL: `jdbc:postgresql://127.0.0.1:5432/portfolio` (adapt port), user `portfolio`, DB password `POSTGRES_PASSWORD` (not the app login). Existing DB password is not reset by changing `.env`. Inspect schema:

```bash
docker compose exec db psql -U portfolio -d portfolio -c '\dt'
docker compose exec db psql -U portfolio -d portfolio -c 'SELECT * FROM schema_releases ORDER BY applied_at;'
```

Do not query or export `pass_hash` or `secret_envelope`.

## Production mode

Explicitly name both files to skip the automatic development override:

```bash
bash scripts/run.sh --prod   # only after launch authorization; builds and scans Caddy before startup
docker compose -f compose.yaml -f compose.prod.yaml ps
docker compose -f compose.yaml -f compose.prod.yaml port db 5432   # should show no published port
```

`compose.prod.yaml` forces `PORTFOLIO_SWAGGER_ENABLED: "false"` and does not publish PostgreSQL. Use the same `-f` flags for all commands or set `COMPOSE_FILE=compose.yaml:compose.prod.yaml`. The app port is unpublished. Set `PORTFOLIO_DOMAIN` to a real hostname pointing to the host, allow 80/443, and use the supplied Caddyfile. Caddy and the app join the dedicated proxy network at separately reserved addresses: `PORTFOLIO_PROXY_IP` (Caddy, default 172.30.250.2) and `PORTFOLIO_APP_PROXY_IP` (app, default 172.30.250.3), both in `PORTFOLIO_PROXY_SUBNET` (default 172.30.250.0/28). This avoids allocation collisions when the app starts first. If the subnet overlaps, change all three consistently; do not reuse the network gateway or either service address. Only Caddy's address is trusted. Caddy replaces the custom client-IP header with its direct socket peer; the app ignores it unless the source is precisely that IP. Do not attach untrusted containers or add an upstream CDN/proxy without review. Compose must support `!reset`. Keep automatic certificate data persistent; verify TLS and per-client rate limits in staging. The default `PORTFOLIO_CADDY_IMAGE` is the local tag `portfolio-caddy:2.11.9`, built by `caddy/Dockerfile` from digest-pinned official Caddy builder and runtime images. This is a local build tag, not a third-party image. The Caddy health check checks its loopback admin endpoint; hosted CI separately starts the actual production Compose files using a disposable project with a test-only loopback host-bind override, verifies that only Caddy’s host bind addresses differ from production (all port numbers and protocols are unchanged), and verifies HTTPS using Caddy's local CA, login, identity, logout and forged-header throttling. The running container's image ID must match the exact rebuilt image scanned without HIGH/CRITICAL exceptions. Localhost CI TLS is not a substitute for the public-domain certificate and firewall check in staging. Native devices enter the HTTPS server URL. Keep the vault disabled (`PORTFOLIO_VAULT_ENABLED=false`) with real credentials until independent review. API integration server key is optional; see [API-Integration.md](API-Integration.md). Test with dummy data first.

### Custom Caddy build and security maintenance

The approved custom build uses the standard Caddy 2.11.9 CLI (no extra modules/plugins) in the official builder. It selects Go 1.27.5 using Go's verified toolchain download and updates the upstream dependencies `github.com/klauspost/compress` to `v1.20.2`, `golang.org/x/net` to `v0.65.0`, `github.com/smallstep/certificates` to `v0.31.0` (upstream JOSE migration), and `github.com/go-jose/go-jose/v4` to `v4.1.9`. It upgrades Alpine packages in the final official runtime image using the existing signed release repositories. No fork, module replacement, scanner exclusion or claim that Go JOSE v3 is removed is made; inspect the actual binary build information and Trivy result. See the [Caddy build documentation](https://caddyserver.com/docs/build), [Go release history](https://go.dev/doc/devel/release), [Smallstep releases](https://github.com/smallstep/certificates/releases), and [Go JOSE advisory](https://github.com/advisories/GHSA-mgcc-cww5-fp2q). The Dockerfile pins the two official multi-platform image index digests; only explicitly reviewed changes may update them. Alpine package updates can change the image ID between builds, so scan each fresh build.

`bash scripts/run.sh --prod` requires [Trivy](https://trivy.dev/latest/getting-started/installation/) on the server, builds both the app and proxy, and fails on any Caddy HIGH/CRITICAL finding **before** stopping existing containers. Do not use an older unscanned image or bypass the scan. The weekly hosted CI schedule starts after this workflow is present on the default branch; it rebuilds and tests a disposable stack, scans the exact proxy ID, retains the report for 14 days, and neither publishes images nor deploys. See [CI](CI-README.md). If any scan remains red, review the package, advisory and fixed version and hold release approval.


## Operations

```bash
bash scripts/run.sh            # fresh dev deployment / redeploy (volume preserved)
bash scripts/stop.sh           # stop dev stack
bash scripts/run.sh --prod     # fresh production deployment / redeploy
bash scripts/stop.sh --prod    # stop production stack
docker compose logs -f app db
docker compose restart app
```

- After the initial migration, app restarts preserve valid eight-hour PostgreSQL-backed login sessions; data remains in PostgreSQL.
- Always preserve volumes. Backup and restore instructions: [Backup-and-Recovery.md](Backup-and-Recovery.md).
- Test matrix and current evidence: [Testing.md](Testing.md). Rebuild and rescan on a regular schedule to pick up base-image/package security fixes; the Dockerfile checks minimum known Ubuntu package versions and fails closed if missing.
- Schema releases include `0.9.0` (hashed login sessions) and `0.6.0` (`planner_state` for the unified workspace); preserve the volume and `.env`, `/life.html` redirects to `/#today`.

## Diagram

[Deployment diagram](diagrams/portfolio-docker-deployment.mmd). Database host access is development-only.

## Private workspace upgrade

1. Back up PostgreSQL, verify restore on a disposable copy and run the [admin personal-data preflight](#admin-personal-data-preflight). Stop the upgrade if any exist until you can preserve those accounts. A trusted operator can provision a distinct administrative identity in staging and convert the old account to an ordinary member with its existing ID, rotating its credentials and incrementing session_epoch. Verify ownership and access before production. No automatic transfer of personal data occurs.
2. Set separate high-entropy database and bootstrap passwords. Retain the existing administrator on an initialized database. Enable a registration provider before relying on new user sign-up. Keep credentials outside Git and client bundles.
3. Email requires PORTFOLIO_FROM, SPRING_MAIL_HOST, SPRING_MAIL_PORT (587 by default), SPRING_MAIL_USERNAME and SPRING_MAIL_PASSWORD. Use authenticated SMTP with required STARTTLS and hostname verification. Test delivery on staging.
4. Set GOOGLE_CLIENT_ID to the web OAuth client ID, GOOGLE_CLIENT_SECRET on the server only, and GOOGLE_REDIRECT_URI to the exact HTTPS root including trailing slash registered with Google. The browser checks state and supplies PKCE. For Android and iOS configure the signed package and bundle identifiers, native client IDs and the iOS reversed client URL scheme with the Google sign-in SDK. Build with `--dart-define=GOOGLE_CLIENT_ID=<web-client-id>`. Never supply the web secret to Flutter.
5. Upgrade the clients and server together. Run tests in [Testing](Testing.md). Old admin-managed family visibility is intentionally retired. Members must explicitly invite each other. Rolling back to older code restores the old permissions model, so restore only in isolation for investigation.

### Admin personal-data preflight

Run as the trusted deployment operator against the original **running PostgreSQL container**, with app writes paused, after making and verifying the backup but before starting a new app image or applying migrations. Keep the existing project name and environment file; the script never starts containers or changes data.

```bash
# Development / default Compose configuration
bash scripts/check-admin-personal-data.sh

# Production Compose configuration (database stays unpublished)
bash scripts/check-admin-personal-data.sh --prod
```

Use the existing `COMPOSE_PROJECT_NAME`, `COMPOSE_FILE` (default mode only) and `ENV_FILE` if the deployment uses overrides. The default database is `portfolio`; `--database NAME` can explicitly select a disposable validation database in the same Compose project. Do not pass a connection string or a password.

The output is one `table|count` line per existing `entries`, `personal_notes`, `financial_items`, `api_connections` and `planner_*` table, aggregated across all administrator accounts. Missing later tables are normal on a legacy schema; present but incompatible tables are an error. Other users' rows, vault envelopes, audit records and session metadata are not included. The script uses a read-only repeatable-read transaction, rejects row-filtered access, and will not run migrations, copy or modify rows. It does not expose database credentials, record contents, names, emails or raw database/Compose diagnostics.

- **0:** all inspected counts are zero; the check completed.
- **1:** at least one count is nonzero. Stop the upgrade and follow the preservation procedure above; do not delete or transfer rows automatically.
- **2:** the check could not complete (including invalid arguments, inaccessible DB, invalid ownership schema or timeout). Stop the upgrade; review the project/container and schema privately, not by sharing credentials or raw diagnostics.

The result is a snapshot, not a continuing guard. Keep writes paused and repeat before upgrading if data or role assignments change.

### Session behavior during maintenance

Portfolio stores hashed bearer sessions in PostgreSQL starting with schema 0.9.0. The first migration from in-memory sessions requires users to sign in once; subsequent app restarts and replacements preserve unexpired sessions if the same database is retained. Email challenges and rate-limit buckets remain volatile on a single running app instance. Notify users before upgrades and ask them to finish saving changes. A restored database must have all sessions cleared by the supported restore workflow; users must sign in again after restore. Saved records and database-backed sharing grants persist if the volume is preserved. Restarting is not a substitute for durable rate limiting; do not scale to multiple instances without redesigning shared challenge and throttling state.


## Production launch checklist (preparation only)

The production proxy, custom Caddy build, vault-disabled override, email password reset and restart documentation are merged. The steps below assume all checks pass on the final main commit and staging has passed. They are **not authorization to deploy**. Use a dedicated Linux server (Ubuntu LTS suggested), an agreed domain, and a single app instance. No production install, DNS change or secret rotation is performed as part of this documentation update.

### 1. Prepare the host and DNS

- Use a supported OS, non-root sudo operator, SSH key authentication, automatic security updates, encrypted disk, reliable time sync, Docker Engine with Compose v2 (supporting `!reset`), Trivy and GPG. Install Docker from the [official Linux instructions](https://docs.docker.com/engine/install/ubuntu/).
- Size CPU, memory and disk after staging load/backup measurements. Record the owner/operator, recovery contacts, domain expiry and incident process.
- Point the domain's A record at the public server IPv4. Add AAAA only if IPv6 is configured and reachable. Confirm DNS resolves to the intended host; allow only necessary SSH and public TCP 80/443 (optional UDP 443 for HTTP/3).
- Do not expose PostgreSQL, the Java app port or Caddy's administration interface. Check actual Docker-published ports and firewall from an external test host; host firewall rules alone may not constrain Docker-published ports.

### 2. Check out an approved revision and configure secrets

```bash
git clone https://github.com/nethaji143/Portfolio.git
cd Portfolio
git fetch origin main
git checkout --detach APPROVED_COMMIT_SHA
test -f .env || (umask 077; cp .env.example .env)
chmod 600 .env
```

Substitute the reviewed commit SHA only after final CI. Edit the protected `.env` locally using [Environment setup](ENV_SETUP.md); do not commit or share it. Configure unique generated database/bootstrap passwords, a protected integration key if integrations are used, and the production domain (`PORTFOLIO_DOMAIN`). Keep Swagger and vault off; the production override must enforce both. Keep the existing database volume and passwords during upgrades. No real keys are shown here.

Use the repository’s reviewed custom Caddy build (default local tag `portfolio-caddy:2.11.9`; `PORTFOLIO_CADDY_IMAGE` changes its local tag), not a third-party image. The official base images are digest-pinned and every fresh build must pass Trivy. Confirm that the Caddy and app IPs (`PORTFOLIO_PROXY_IP`, `PORTFOLIO_APP_PROXY_IP`) are distinct valid addresses in `PORTFOLIO_PROXY_SUBNET` and that the subnet does not conflict with any Docker/host network. Caddy must be the only public entry point and overwrite the dedicated client-IP header; never point the trust setting at an arbitrary public address. See [Security](Security.md). Do not expose the direct app endpoint to the internet.

### 3. Email sign-up and OAuth

- Use the dedicated Portfolio mailbox with SMTP authentication, required STARTTLS and certificate verification. Set the existing SMTP variables and the sender address as described in [Environment setup](ENV_SETUP.md). Verify mail authentication, delivery, bounce handling and provider limits in staging. Use synthetic accounts, not existing personal records.
- For Google OAuth, register the exact production HTTPS root including its final slash, configure the matching origin if needed and set the server-only client secret. Keep staging and production credentials separate. Test both new and existing account sign-in, user privacy and verified-email recovery for ordinary password accounts.
- Test sign-up/verify, duplicate and invalid email, expired and reused codes, brute-force limits from distinct client IPs, spoofed client-IP headers, successful reset, old password rejection, old-session revocation and Google-only recovery handling. Do not log codes or tokens.

### 4. Validate before the authorized startup

```bash
docker compose --env-file .env -f compose.yaml -f compose.prod.yaml config -q
```

Confirm there is no host port for application/PostgreSQL, Caddy listens only as intended, certificates are valid, the final image and proxy are scanned, and Swagger/vault are disabled. Verify the staging backup and restore procedure before exposing any user data. Only after explicit launch authorization, use the existing `bash scripts/run.sh --prod` (do not create a second deployment script). It uses the production Compose override and preserves the database volume. After startup, verify the HTTPS URL and `/api/version`, HTTP-to-HTTPS redirects, login, registration, user data isolation, admin aggregate-only access, scope-limited sharing and all web modules on mobile/desktop. Do not turn real public sign-up on if any security, backup or privacy gate fails.

### 5. Backup and restore drill

**Account deletion availability (all installations, including local development):** without a configured, initialized, valid off-server NFS/NFSv4 journal, self-service account deletion returns an error (HTTP 503). Do not use the isolated-QA local-volume flag to bypass protection. Ordinary use and encrypted local backup capture can continue, but deletion and restore cannot. Follow this setup order:

1. **Upgrade** with the existing project/volume and apply schema 0.9.0 (including 0.8.0); preserve the pre-upgrade encrypted backup. Do not expose real sign-up yet.
2. **Mount** the existing private off-server NFS/NFSv4 directory and configure `PORTFOLIO_DELETION_JOURNAL_DIR` (correct UID/permissions and same Compose environment). Ensure the app container uses the new mount.
3. **Init** the journal once, against the authoritative migrated database: `docker compose run --rm --no-deps -T app --backup-safety init`.
4. **Verify** with `docker compose run --rm --no-deps -T app --backup-safety verify`, then take a new encrypted backup and perform an isolated restore drill. If verification fails, stop and investigate; do not reinitialize an existing journal. Obtain explicit approval for the narrowly scoped stale-head repair in the recovery guide.


Use the existing [Backup and recovery](Backup-and-Recovery.md) commands and scripts, not separate duplicates. Export `COMPOSE_FILE=compose.yaml:compose.prod.yaml` and the same `COMPOSE_PROJECT_NAME` as deployment; configure the existing off-server NFS deletion journal and initialize it on the authoritative migrated database as documented, then use `bash scripts/backup.sh` with a separately protected GPG passphrase file. Schedule daily backup and 30-day expiry, including the managed off-site backup mount if configured. Journal/off-site/expiry errors leave a local encrypted capture but return nonzero; alert on every failure. Each destination refuses expiry and retains old copies if no completed nonempty backup from the previous 48 hours exists. See the recovery guide for the safety limits. Verify the encrypted output, copy it securely off-host, store recovery credentials separately and stop the disposable staging app and perform a `bash scripts/restore.sh <encrypted-backup>` drill into the separate restore database. Check schema releases, row counts and sample-account functionality in isolated staging; never switch or overwrite the live database as part of this drill. Record timestamp, tested backup checksum, recovered data scope, restore duration and operator. Agree backup frequency/retention and recovery objectives before launch (suggest daily and before upgrades); test restore periodically. Encrypted backups also contain private data and need access controls and retention.

### 6. Controlled updates and rollback

- Review the PRs and actual CI on the final main SHA. Validate that same revision on isolated staging first. Notify users of maintenance; ask them to finish saving before proceeding. The first session migration and any restored database require a new sign-in. Subsequent app restarts preserve unexpired sessions.
- Back up with the existing script; verify the restore drill and record the previous known-good commit, image and schema compatibility. Fetch and check out the reviewed new revision; use the existing production run script only when authorized.
- Verify HTTPS/version, sign-in, signup/reset, data ownership and sample records. Inspect logs without exposing user data. Do not automatically roll back across incompatible security or schema changes; follow the existing rollback guide and use an isolated restore if necessary.
- Never run `docker compose down -v` or delete/rename live databases during ordinary updates. Keep a documented incident rollback decision and escalate failed health/security checks.

### Launch gates still outstanding

Live public domain/TLS and firewall verification; staging proxy spoof/throttle QA; fresh image scans including Caddy on the approved revision; staging email and OAuth; a verified restore using the existing scripts; independent privacy and access review; account deletion and published privacy policy (see [PRD](Portfolio-PRD.md)); and owner approval. Hosted CI validates the disposable production Compose stack, including verified local-CA HTTPS, login, spoofed-header throttling and the built Caddy image; this does not establish live deployment readiness. This document does not authorize production deployment.

## Account deletion and privacy launch gate

The web privacy page is a draft, not a finalized statement. Fill operator name, privacy contact, hosting, server region, email/other configured providers and retention placeholders based on actual deployment. Test fresh Google reauthentication on the real domain. Do not expose publicly until backup expiry and the deletion-safe restore process in [Backup and recovery](Backup-and-Recovery.md) are implemented and tested, and the operator approves the reviewed policy. Production vault remains off.
