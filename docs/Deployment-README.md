# Deployment — Portfolio 0.5.0

Portfolio runs as two containers: the Spring Boot app (`backend/Dockerfile`) and PostgreSQL 17 (`postgres:17`), sharing a named volume `portfolio_data`. See [Architecture](Architecture.md), [Development Standards](Development-Standards.md) and the [deployment diagram](diagrams/portfolio-docker-deployment.mmd).

## Compose modes

| Mode | Compose files | App port | PostgreSQL host port | Swagger |
|---|---|---|---|---|
| Development (default) | `compose.yaml` + `compose.override.yaml` | `127.0.0.1:${PORTFOLIO_APP_PORT:-8080}` | `127.0.0.1:${PORTFOLIO_DB_PORT:-5432}:5432` | enabled by default (`PORTFOLIO_SWAGGER_ENABLED=true`) |
| Production | `compose.yaml` + `compose.prod.yaml` | `127.0.0.1:${PORTFOLIO_APP_PORT:-8080}` | not published | forced `false` |
| Isolated QA | `test/compose.qa.yaml` | `127.0.0.1:${QA_PORT}:8080` | none | enabled only for QA |

`compose.yaml` defines the `db` health check (`pg_isready`), app health check, `depends_on` condition `service_healthy`, 30s stop grace period, restart policy and `127.0.0.1` app publish. `PORTFOLIO_IMAGE` overrides the app image tag (default `portfolio-app:0.5.0`). Production must not publish PostgreSQL on the host; the app remains bound to loopback and should sit behind a trusted HTTPS reverse proxy for remote/LAN access.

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

Install Docker Engine and the Compose plugin following <https://docs.docker.com/engine/install/ubuntu/>; verify `docker version` and `docker compose version`. For production use a reverse proxy with trusted HTTPS and LAN/VPN access; the app defaults to `127.0.0.1:8080`. SSH tunnel for local verification: `ssh -N -L 8081:127.0.0.1:8080 user@vm`, then open `http://127.0.0.1:8081`. Never expose PostgreSQL or plain HTTP directly to the network.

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

`scripts/run.sh` validates Docker/Compose/env, checks Compose config, builds with `--pull --no-cache`, removes old containers of the selected project (`down --remove-orphans`, never `-v`), starts with `--wait` (one retry for released loopback ports), and verifies `http://127.0.0.1:${PORTFOLIO_APP_PORT:-8080}/api/version`. Manual equivalent for development:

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
3. Rebuild and start against the existing volume:
   ```bash
   docker compose build --pull --no-cache app
   docker compose up -d --wait
   ```
   The app runs additive/idempotent DDL from `backend/src/main/resources/schema.sql` and records schema releases through `0.6.0` (`0.3.0`, `0.3.1`, `0.4.0`, `0.5.0`, `0.6.0`). Legacy entries get default `INR` where the v0.2 schema had no currency. Never run `down -v`.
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
docker compose -f compose.yaml -f compose.prod.yaml build --pull --no-cache app
docker compose -f compose.yaml -f compose.prod.yaml up -d --wait
docker compose -f compose.yaml -f compose.prod.yaml ps
docker compose -f compose.yaml -f compose.prod.yaml port db 5432   # should show no published port
```

`compose.prod.yaml` forces `PORTFOLIO_SWAGGER_ENABLED: "false"` and does not publish PostgreSQL. Use the same `-f` flags for all commands or set `COMPOSE_FILE=compose.yaml:compose.prod.yaml`. App port stays loopback (`127.0.0.1`). Configure Nginx/Caddy HTTPS at a private hostname, proxy to `http://127.0.0.1:8080`, use a trusted certificate, firewall and request limits, and configure the reverse proxy header behavior if needed (`server.forward-headers-strategy=none` is set). Native devices enter the HTTPS server URL. Keep the vault disabled (`PORTFOLIO_VAULT_ENABLED=false`) with real credentials until independent review. API integration server key is optional; see [API-Integration.md](API-Integration.md). Test with dummy data first.

## Operations

```bash
bash scripts/run.sh            # fresh dev deployment / redeploy (volume preserved)
bash scripts/stop.sh           # stop dev stack
bash scripts/run.sh --prod     # fresh production deployment / redeploy
bash scripts/stop.sh --prod    # stop production stack
docker compose logs -f app db
docker compose restart app
```

- App restarts invalidate in-memory login sessions; data remains in PostgreSQL.
- Always preserve volumes. Backup and restore instructions: [Backup-and-Recovery.md](Backup-and-Recovery.md).
- Test matrix and current evidence: [Testing.md](Testing.md). Rebuild and rescan on a regular schedule to pick up base-image/package security fixes; the Dockerfile checks minimum known Ubuntu package versions and fails closed if missing.
- Schema releases have been applied through `0.6.0` (`planner_state` for the unified workspace); preserve the volume and `.env`, `/life.html` redirects to `/#today`.

## Diagram

[Deployment diagram](diagrams/portfolio-docker-deployment.mmd). Database host access is development-only.

## Private workspace upgrade

1. Back up PostgreSQL, verify restore on a disposable copy and inventory personal rows owned by admin IDs. Stop the upgrade if any exist until you can preserve those accounts. A trusted operator can provision a distinct administrative identity in staging and convert the old account to an ordinary member with its existing ID, rotating its credentials and incrementing session_epoch. Verify ownership and access before production. No automatic transfer of personal data occurs.
2. Set separate high-entropy database and bootstrap passwords. Retain the existing administrator on an initialized database. Enable a registration provider before relying on new user sign-up. Keep credentials outside Git and client bundles.
3. Email requires PORTFOLIO_FROM, SPRING_MAIL_HOST, SPRING_MAIL_PORT (587 by default), SPRING_MAIL_USERNAME and SPRING_MAIL_PASSWORD. Use authenticated SMTP with required STARTTLS and hostname verification. Test delivery on staging.
4. Set GOOGLE_CLIENT_ID to the web OAuth client ID, GOOGLE_CLIENT_SECRET on the server only, and GOOGLE_REDIRECT_URI to the exact HTTPS root including trailing slash registered with Google. The browser checks state and supplies PKCE. For Android and iOS configure the signed package and bundle identifiers, native client IDs and the iOS reversed client URL scheme with the Google sign-in SDK. Build with `--dart-define=GOOGLE_CLIENT_ID=<web-client-id>`. Never supply the web secret to Flutter.
5. Upgrade the clients and server together. Run tests in [Testing](Testing.md). Old admin-managed family visibility is intentionally retired. Members must explicitly invite each other. Rolling back to older code restores the old permissions model, so restore only in isolation for investigation.


## Production launch checklist (preparation only)

The steps below assume the production proxy and vault-disabled changes have been reviewed and merged by the owner, all checks pass on the final main commit, and staging has passed. They are **not authorization to deploy**. Use a dedicated Linux server (Ubuntu LTS suggested), an agreed domain, and a single app instance. No production install, DNS change or secret rotation is performed by this PR.

### 1. Prepare the host and DNS

- Use a supported OS, non-root sudo operator, SSH key authentication, automatic security updates, encrypted disk, reliable time sync, Docker Engine with Compose v2 and GPG. Install Docker from the [official Linux instructions](https://docs.docker.com/engine/install/ubuntu/).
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

Substitute the reviewed commit SHA only after final CI. Edit the protected `.env` locally using [Environment setup](ENV_SETUP.md); do not commit or share it. Configure unique generated database/bootstrap passwords, a protected integration key if integrations are used, and the production domain (the proxy PR introduces `PORTFOLIO_DOMAIN`). Keep Swagger and vault off; the production override must enforce both. Keep the existing database volume and passwords during upgrades. No real keys are shown here.

Use a reviewed, scanned Caddy image/tag or pinned digest; the proxy PR supports `PORTFOLIO_CADDY_IMAGE`. Confirm the fixed proxy IP/subnet does not conflict with any Docker/host network. Caddy must be the only public entry point and overwrite the dedicated client-IP header; never point the trust setting at an arbitrary public address. See [Security](Security.md). Do not expose the direct app endpoint to the internet.

### 3. Email sign-up and OAuth

- Use the dedicated Portfolio mailbox with SMTP authentication, required STARTTLS and certificate verification. Set the existing SMTP variables and the sender address as described in [Environment setup](ENV_SETUP.md). Verify mail authentication, delivery, bounce handling and provider limits in staging. Use synthetic accounts, not existing personal records.
- For Google OAuth, register the exact production HTTPS root including its final slash, configure the matching origin if needed and set the server-only client secret. Keep staging and production credentials separate. Test both new and existing account sign-in, user privacy and verified-email recovery (when the reset PR is approved).
- Test sign-up/verify, duplicate and invalid email, expired and reused codes, brute-force limits from distinct client IPs, spoofed client-IP headers, successful reset, old password rejection, old-session revocation and Google-only recovery handling. Do not log codes or tokens.

### 4. Validate before the authorized startup

```bash
docker compose --env-file .env -f compose.yaml -f compose.prod.yaml config -q
```

Confirm there is no host port for application/PostgreSQL, Caddy listens only as intended, certificates are valid, the final image and proxy are scanned, and Swagger/vault are disabled. Verify the staging backup and restore procedure before exposing any user data. Only after explicit launch authorization, use the existing `bash scripts/run.sh --prod` (do not create a second deployment script). It uses the production Compose override and preserves the database volume. After startup, verify the HTTPS URL and `/api/version`, HTTP-to-HTTPS redirects, login, registration, user data isolation, admin aggregate-only access, scope-limited sharing and all web modules on mobile/desktop. Do not turn real public sign-up on if any security, backup or privacy gate fails.

### 5. Backup and restore drill

Use the existing [Backup and recovery](Backup-and-Recovery.md) commands and scripts, not separate duplicates. Export the same Compose files and project name as deployment; use `bash scripts/backup.sh` with a separately protected GPG passphrase file. Verify the encrypted output, copy it securely off-host, store recovery credentials separately and perform a `bash scripts/restore.sh <encrypted-backup>` drill into the separate restore database. Check schema releases, row counts and sample-account functionality in isolated staging; never switch or overwrite the live database as part of this drill. Record timestamp, tested backup checksum, recovered data scope, restore duration and operator. Agree backup frequency/retention and recovery objectives before launch (suggest daily and before upgrades); test restore periodically. Encrypted backups also contain private data and need access controls and retention.

### 6. Controlled updates and rollback

- Review the PRs and actual CI on the final main SHA. Validate that same revision on isolated staging first. Notify users of maintenance; restarts sign them out, including administrators. Ask them to finish saving before proceeding.
- Back up with the existing script; verify the restore drill and record the previous known-good commit, image and schema compatibility. Fetch and check out the reviewed new revision; use the existing production run script only when authorized.
- Verify HTTPS/version, sign-in, signup/reset, data ownership and sample records. Inspect logs without exposing user data. Do not automatically roll back across incompatible security or schema changes; follow the existing rollback guide and use an isolated restore if necessary.
- Never run `docker compose down -v` or delete/rename live databases during ordinary updates. Keep a documented incident rollback decision and escalate failed health/security checks.

### Launch gates still outstanding

Live public domain/TLS and firewall verification; production-like proxy spoof/throttle QA; actual full image scans including Caddy; staging email and OAuth; a verified restore using the actual existing scripts; independent privacy and access review; account deletion and published privacy policy (see [PRD](Portfolio-PRD.md)); and owner approval. No production deployment or merge is approved by this document.
