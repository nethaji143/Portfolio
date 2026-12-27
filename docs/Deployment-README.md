# Deployment — Portfolio 0.5.0

## MacBook Air M5 — local development
Install Apple Silicon Docker Desktop, open Docker, wait for readiness.
```bash
open -a Docker
docker version
docker compose version
uname -m
```
Expected arm64. Extract ZIP. Terminal in Portfolio; follow fresh or upgrade workflow below. Default dev override publishes DB only on Mac loopback, so DBeaver works. No separate Java, Maven or PostgreSQL host install required for Docker.
```bash
open http://127.0.0.1:8080
```

## Ubuntu — local testing or private VM production
Install Docker Engine and Compose plugin following https://docs.docker.com/engine/install/ubuntu/ ; verify `docker version`, `docker compose version`. For production use a reverse proxy with trusted HTTPS and LAN/VPN access; app defaults to 127.0.0.1:8080. SSH tunnel for local verification: `ssh -N -L 8081:127.0.0.1:8080 user@vm` then http://127.0.0.1:8081 . Never expose PostgreSQL or application plain HTTP directly to the network.

## New deployment (Mac/Ubuntu)
```bash
cp -n .env.example .env
chmod 600 .env
# edit .env: unique POSTGRES_PASSWORD, PORTFOLIO_ADMIN_PASSWORD (12+ chars)
bash scripts/run.sh
bash scripts/stop.sh   # stop later; volumes are preserved
```
`scripts/run.sh` validates that required passwords are not placeholders, builds with `--pull --no-cache`, removes old containers of project `portfolio` (`compose down --remove-orphans`, never `-v`), starts the stack with `--wait` and verifies `http://127.0.0.1:8080/api/version`. Manual equivalent:
```bash
docker compose build --pull --no-cache app
docker compose up -d
docker compose ps
docker compose logs --tail=100 app db
curl -fsS http://127.0.0.1:8080/api/version
```
Expected DB healthy, app healthy on 8080, version 0.5.0. Bootstrap user created only if members empty. Never leave placeholder passwords. Admin login and all finance/note writes require authenticated API. `scripts/run.sh` and `scripts/stop.sh` accept `--prod` for production mode and support `ENV_FILE`, `COMPOSE_PROJECT_NAME`, `PORTFOLIO_APP_PORT` and `PORTFOLIO_DB_PORT` overrides (see `scripts/README.md`).

## Fresh redeploy and stop
```bash
bash scripts/run.sh            # dev: rebuild image, delete old project containers, start fresh, keep DB volume
bash scripts/run.sh --prod     # production compose files, Swagger off, DB unpublished
bash scripts/stop.sh           # stop containers; containers/images/volume remain
bash scripts/stop.sh --prod    # stop using production compose files
```
`run.sh` builds the replacement image before removing old containers, so a failed build leaves the previous deployment untouched. It preserves the named PostgreSQL volume and verifies the endpoint after startup. For full container cleanup without deleting data use `bash scripts/stop.sh`; never add `-v` to `docker compose down` unless you intend to erase the database.

## Upgrade v0.2 with existing data
1. Keep original project name/directory and existing .env passwords. Do not overwrite .env or volume. Record `docker compose ls` and `docker volume ls`. Backup (see Backup-and-Recovery.md); validate restore first. If directory changes, use same `-p portfolio` (replace with actual existing name) consistently and existing volume.
2. Extract new ZIP separately, then copy updated files into the original project directory, including new override files. Keep prior source ZIP and .env. Append optional new config only; do not reset existing credentials. The app runs additive DDL and records 0.3.1 in schema_releases. Legacy entries get INR since v0.2 was INR-only.
3. Rebuild with `docker compose build --pull --no-cache app` and run `docker compose up -d` in same project. No `down -v`. DB recreation for port mapping preserves the existing volume. In case of failure, stop app, restore earlier application files and rebuild against same DB; additive schema retained. Do not overwrite database unless recovery explicitly authorized.
4. Verify login, old entries/Notes and new modules. Reconcile legacy amounts vs detailed records before interpreting totals.

## Development database access — DBeaver
Implicit compose.override.yaml contains `127.0.0.1:${PORTFOLIO_DB_PORT:-5432}:5432`. Verify:
```bash
docker compose ps
docker compose port db 5432
nc -vz 127.0.0.1 5432
```
Expected 127.0.0.1:5432. If port busy set PORTFOLIO_DB_PORT=5433 in .env, then compose up -d. DBeaver JDBC URL jdbc:postgresql://127.0.0.1:5432/portfolio (adapt port), user portfolio, DB password POSTGRES_PASSWORD (not app login). Existing DB password is not reset by changing .env. Verify schema via:
```bash
docker compose exec db psql -U portfolio -d portfolio -c '\dt'
docker compose exec db psql -U portfolio -d portfolio -c 'SELECT * FROM schema_releases;'
```

## Final production mode
Explicitly name both files to skip automatic dev override:
```bash
docker compose -f compose.yaml -f compose.prod.yaml build --pull --no-cache app
docker compose -f compose.yaml -f compose.prod.yaml up -d
docker compose -f compose.yaml -f compose.prod.yaml ps
docker compose -f compose.yaml -f compose.prod.yaml port db 5432
```
No host mapping should appear for db (may output :0 or fail). Swagger disabled. Use same flags for all commands or set COMPOSE_FILE=compose.yaml:compose.prod.yaml. App port stays loopback. Configure Nginx/Caddy HTTPS at private hostname, proxy to http://127.0.0.1:8080 (trusted certificate, firewall, request limits). Native devices enter HTTPS server URL. Never enable vault with real passwords until independent review. API integration server key optional; see API-Integration.md. Test with dummy data first.

## Operations
```bash
bash scripts/run.sh            # fresh dev deployment / redeploy (volume preserved)
bash scripts/stop.sh           # stop dev stack
bash scripts/run.sh --prod     # fresh production deployment / redeploy
bash scripts/stop.sh --prod    # stop production stack
docker compose logs -f app db
docker compose restart app
docker compose stop
docker compose up -d
```
App restart invalidates in-memory login sessions. Always preserve volumes. Backup and restore instructions in Backup-and-Recovery.md. Test matrix in Testing.md. See Testing.md for historical evidence; after the Docker/Flutter QA remediation, verify the rebuilt image on the hosted runner and Mac M5 before deployment. Rebuild and re-scan on a regular schedule to pick up security fixes.


## Related diagrams

[Deployment diagram](diagrams/deployment.mmd). Database host access is development-only.


## v0.5.0 Life Planner upgrade

Back up the existing PostgreSQL volume first. Deploy the v0.5.0 app with the existing project name, `.env` and volume; the application applies additive/idempotent `planner_*` DDL and records schema release `0.5.0`. Do not use `docker compose down -v`. Use the development Compose override for localhost-only DBeaver access; production Compose keeps PostgreSQL unpublished. See [Life Planner](Life-Planner.md) for APIs and known limitations.

## Unified workspace schema (0.6.0)

The same upgrade path applies: the application adds `planner_state` with `CREATE TABLE IF NOT EXISTS` and records schema release `0.6.0` without altering existing rows. Preserve the volume and `.env`; `/life.html` redirects to `/#today` after upgrade.
