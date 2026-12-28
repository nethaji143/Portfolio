# Portfolio 0.5.0 — family finance & life workspace

Self-hosted personal/family finance manager and Life Planner with a unified, installable responsive web/PWA shell, Java/Spring Boot API, PostgreSQL 17 database and Flutter client source.

> **README.md is the main project document.** Every other `.md` file under `docs/` is a supporting configuration or reference document linked in [Documentation](#documentation). See [`docs/README.md`](docs/README.md) for the full file inventory.

**Status:** release candidate source package. It is not a certified secure production release, payment platform or signed native app. No payment execution, trading or automatic bank login is performed.

---

## Features

### Unified Life workspace (web/PWA)
- One single-page app at `/` with primary top pill tabs: **Plan · Wellbeing · Money · Notebook · Workspace**.
- Horizontally scrollable secondary pills, responsive mobile layout, light/dark theme and partial English/Hindi/Spanish labels.
- **Plan:** Today, Calendar, Work, Goals, Vision Board, Assistant.
- **Wellbeing:** Fitness, Self-care, Groceries.
- **Money:** Overview, monthly Money, Bank accounts, Stocks, Crypto, Crypto staking, Mutual funds, Loans, legacy investments, money to receive/repay, other assets.
- **Notebook:** merged Notes + planner notebook with pin, search, auto-save, delete, planner task/topic/goal links and Password vault access.
- **Workspace:** Family & admin, Profile, Import / export, API connections, Study & reports (legacy planner tools).
- `/life.html` redirects to `/#today` for old bookmarks; PWA manifest, icons, service worker and install button remain active.

### Finance & accounts
- Country and currency profile; family administration with member-level read/block permissions and `My portfolio` / `Family portfolio` scope.
- Bank balances, stocks, crypto, crypto staking, mutual funds and loans with strict validation and calculated summaries.
- Currency-separated recorded net worth, upcoming/overdue reminders and preserved legacy investment/receivable/payable/asset entries.
- Excel template download, customizable own-data export, validated preview and explicit import confirmation.
- Read-only API connection dashboard with Zerodha, Binance and CoinGecko adapters; live provider tests remain separate/manual.
- Private Notes and optional client-side encrypted Password vault (disabled by default until independently reviewed).

### Life Planner
- Today tasks, calendar (month/week), tasks, topics/subtopics, goals and milestones, habits and check-ins, learning sessions and productivity reports.
- Per-member private planner state persisted via `/api/planner/state` with optimistic version checks.
- Recurring tasks, reminders, notes-to-planner links and owner isolation enforced by APIs.

### Platform
- Spring Boot 4.2.1, Java 17, PostgreSQL 17, Spring JDBC, springdoc OpenAPI/Swagger, Apache POI.
- Versioned additive SQL migrations applied at startup (`schema_releases`, latest `0.6.0`).
- In-memory session authentication, PBKDF2 password hashing, login throttling, audit events, server-side secret encryption.
- Docker images built from `backend/Dockerfile`; dev and production Compose configurations; isolated QA runner.
- Flutter source for manual finance/profile/dashboard, legacy records and Notes; advanced tools open in the web client. Native builds are not yet verified.

---

## Quick start (Mac or Ubuntu)

Requirements: Docker Desktop (Apple Silicon) or Docker Engine + Compose plugin, and `curl`.

```bash
cp .env.example .env
chmod 600 .env
# Edit .env and set unique POSTGRES_PASSWORD and PORTFOLIO_ADMIN_PASSWORD.
bash scripts/run.sh
```

Open **http://127.0.0.1:8080**. Swagger UI (development only): **http://127.0.0.1:8080/swagger-ui.html**.

`scripts/run.sh` performs a fresh development deployment:
1. Validates Docker/Compose and refuses placeholder `REPLACE_WITH` passwords in `.env`.
2. Rebuilds `backend/Dockerfile` with `--pull --no-cache` (Maven tests run during image build).
3. Removes old containers and network of project `portfolio` (`down --remove-orphans`) **without deleting the PostgreSQL volume**.
4. Starts database + app, waits for health checks and verifies `GET /api/version`.

### Stop / redeploy

```bash
bash scripts/stop.sh          # stop dev stack; containers, images and DB volume preserved
bash scripts/run.sh           # fresh redeploy / upgrade in place; DB volume preserved
bash scripts/run.sh --prod    # fresh production deployment
bash scripts/stop.sh --prod   # stop production stack
```

`--prod` uses `compose.yaml` + `compose.prod.yaml`: Swagger/OpenAPI disabled and PostgreSQL not published on the host. The app still binds `127.0.0.1:8080`; put a trusted HTTPS reverse proxy in front for remote/LAN access. Never expose PostgreSQL or plain HTTP directly to the network.

### Manual Compose alternative

```bash
# Development (compose.override.yaml publishes PostgreSQL on 127.0.0.1:${PORTFOLIO_DB_PORT:-5432})
docker compose build --pull --no-cache app
docker compose up -d
docker compose ps

# Production
docker compose -f compose.yaml -f compose.prod.yaml build --pull --no-cache app
docker compose -f compose.yaml -f compose.prod.yaml up -d
```

### Upgrade from v0.2 / existing data
Keep the original project name, `.env` passwords and database volume; do not use `down -v`. Back up first (`docs/Backup-and-Recovery.md`). The app applies additive/idempotent DDL automatically. `scripts/run.sh` targets project `portfolio` by default; if your existing project has another name set `COMPOSE_PROJECT_NAME=<name>` or use the manual Compose commands with the same `-p` value. See [Deployment](docs/Deployment-README.md) for step-by-step upgrade instructions.

---

## Configuration

| Variable | Default / source | Purpose |
|---|---|---|
| `POSTGRES_PASSWORD` | required, `.env` | PostgreSQL `portfolio` user password. Must not contain `REPLACE_WITH`. |
| `PORTFOLIO_ADMIN_USER` | `admin` | Bootstrap administrator username. |
| `PORTFOLIO_ADMIN_PASSWORD` | required, `.env` | Bootstrap administrator password (use a unique long value). |
| `PORTFOLIO_INTEGRATION_KEY` | empty | Server-side key for encrypting stored API provider credentials; set for integrations. |
| `PORTFOLIO_SWAGGER_ENABLED` | `true` (dev), forced `false` in prod override | Enables OpenAPI docs and Swagger UI. |
| `PORTFOLIO_VAULT_ENABLED` | `false` | Enable the experimental client-encrypted Password vault. |
| `PORTFOLIO_DB_PORT` | `5432` | Host loopback port for PostgreSQL in development. |
| `PORTFOLIO_APP_PORT` | `8080` | Host loopback port for the app (Compose/scripts). |
| `COMPOSE_PROJECT_NAME` | `portfolio` | Compose project name used by `run.sh`, `stop.sh` and manual `-p`. |
| `ENV_FILE` | `./.env` | Alternate env file for `run.sh` / `stop.sh`. |
| `PORTFOLIO_BACKUP_KEY_FILE` | unset | Path to protected GPG passphrase file for `backup.sh` / `restore.sh`. |

Additional runtime options live in `backend/src/main/resources/application.properties`. Never commit `.env`, database volumes, provider keys or real password exports (`.env` is gitignored and untracked; `.gitignore` also excludes backups/results). The deployment scripts never generate, rotate or print credentials: in production the administrator sets unique passwords in `.env` or process environment and stores them in a password manager/secret store. `run.sh` only refuses placeholder `REPLACE_WITH` values. Full template: [`.env.example`](.env.example).

### Ports and access (development)
- Web app/PWA: `http://127.0.0.1:8080`
- Swagger UI: `http://127.0.0.1:8080/swagger-ui.html` (when enabled); OpenAPI JSON: `/v3/api-docs`
- PostgreSQL: `jdbc:postgresql://127.0.0.1:5432/portfolio`, user `portfolio` (DBeaver)
- Health/version endpoint: `GET /api/version`

---

## Operations

| Task | Command |
|---|---|
| Fresh dev deploy / redeploy | `bash scripts/run.sh` |
| Fresh production deploy | `bash scripts/run.sh --prod` |
| Stop dev stack | `bash scripts/stop.sh` |
| Stop production stack | `bash scripts/stop.sh --prod` |
| View logs | `docker compose logs -f app db` (or with `-f compose.yaml -f compose.prod.yaml`) |
| Restart app only | `docker compose restart app` |
| Encrypted DB backup | `PORTFOLIO_BACKUP_KEY_FILE=/path/key bash scripts/backup.sh` |
| Restore into validation DB | `PORTFOLIO_BACKUP_KEY_FILE=/path/key bash scripts/restore.sh backups/<file>.dump.gpg` |
| Compose config check | `docker compose -f compose.yaml -f compose.prod.yaml config -q` |

- App restarts invalidate in-memory login sessions.
- `run.sh` builds the new image before replacing containers, so a failed build leaves the running deployment untouched.
- Only `docker compose down -v` (or explicit volume deletion) erases the database — avoid it unless you intend to wipe data.
- Script details and overrides: [`scripts/README.md`](scripts/README.md).

---

## Testing & QA

```bash
# Isolated end-to-end QA runner (fresh disposable DB, API, browser UI, vault, backup/restore, scans)
bash test/run-qa.sh

# Backend unit tests (Java 17 / Maven; or run via Docker if Maven is not installed)
cd backend && mvn -B test

# Vault crypto/CSV unit checks
QA_SOURCE="$PWD" node test/tests/vault-unit.cjs
```

- The QA runner is isolated from the normal app/DB, cleans up its disposable containers and writes HTML/JSON/log results under `test/results/`.
- Browser UI tests use Playwright Chromium and WebKit; optional GPG, Trivy and Flutter checks report `BLOCKED` when tools are unavailable.
- Latest executed checks and known gaps: [`docs/Testing.md`](docs/Testing.md). Manual live-provider, native-device, backup-key and production/restore checks remain operator responsibilities.

---

## Project structure

```text
Portfolio/
├── README.md                  Main project documentation (this file)
├── CHANGELOG.md               Version history
├── .env.example               Environment configuration template
├── compose.yaml               App + PostgreSQL services, health checks, volumes
├── compose.override.yaml      Development localhost DB publishing
├── compose.prod.yaml          Production override (Swagger off, DB unpublished)
├── backend/
│   ├── Dockerfile             Maven build + Java 17 runtime image
│   ├── .dockerignore          Excludes build/IDE artifacts from Docker context
│   ├── pom.xml                Maven dependencies and version
│   └── src/
│       ├── main/java/         Spring Boot APIs and services
│       ├── main/resources/    application.properties, schema.sql, static PWA
│       └── test/java/         JUnit tests
├── flutter/                   Flutter client source (pubspec.yaml, lib/)
├── scripts/
│   ├── run.sh                 Fresh deploy/redeploy (preserves DB volume)
│   ├── stop.sh                Stop stack (preserves containers/volumes)
│   ├── backup.sh              Encrypted pg_dump backup
│   ├── restore.sh             Restore into separate validation database
│   ├── build-windows.ps1      Windows packaging script
│   └── README.md              Script usage and overrides
├── docs/                      Supporting reference/configuration documents + diagrams, mockups
├── test/                      QA runner, fixtures, browser/API tests, QA Compose
├── tests/                     Standalone smoke and browser smoke checks
└── .github/workflows/         CI: Maven tests, vault tests, Docker/Compose validation, advanced QA
```

Key database tables: `members`, `profiles`, `legacy_entries`, `notes`/`personal_notes`, `financial_items`, `api_connections`, `vault_envelopes`, `audit_events`, `planner_*`, `planner_state`, `schema_releases`. See [Database](docs/Database.md) and `backend/src/main/resources/schema.sql`.

---

## Documentation

**Main file:** [`README.md`](README.md) (this file). **All other `.md` files are supporting configuration/reference documents:**

| Document | Scope |
|---|---|
| [Deployment](docs/Deployment-README.md) | Local/VM deployment, upgrades, production mode, DBeaver |
| [Build](docs/Build-README.md) | Build workflows, Docker, macOS/Linux tooling, platform artifacts |
| [Backup and Recovery](docs/Backup-and-Recovery.md) | Encrypted backups, restore validation, rollback |
| [Database](docs/Database.md) | Schema tables, relationships, additive migrations |
| [Architecture](docs/Architecture.md) | Modules, ownership, regional settings, request flow |
| [Life Planner](docs/Life-Planner.md) | Planner features, APIs, privacy, limitations |
| [UI Design](docs/UI-Design.md) | Unified Life-style design spec; mockup at [`docs/mockups/life-ui-sample.html`](docs/mockups/life-ui-sample.html) |
| [User Guide](docs/User-Guide.md) | Screen-by-screen usage walkthrough |
| [PRD](docs/Portfolio-PRD.md) | Product requirements and acceptance criteria |
| [Business Rules](docs/Business-Rules.md) / [Financial Formulas](docs/Financial-Formulas.md) | Rules and calculation definitions |
| [Security](docs/Security.md) / [Password Vault](docs/Password-Vault.md) | Security model, threat notes, vault cryptography |
| [API Integration](docs/API-Integration.md) / [Swagger](docs/Swagger.md) | Provider adapters and REST reference |
| [Testing](docs/Testing.md) / [CI](docs/CI-README.md) | Verification evidence, release gates, GitHub workflows |
| [Release Notes](docs/Release-Notes.md) / [Third-Party Dependencies](docs/Third-Party-Dependencies.md) / [Change History](CHANGELOG.md) | Scope, dependency provenance and version history |
| [File Inventory](docs/README.md) | Complete repository file list |
| [Git setup](docs/Git.md) | Repository publication notes |

For developer/agent setup notes, see [`backend/src/main/resources/static/index.html`](backend/src/main/resources/static/index.html) and API controllers in `backend/src/main/java/com/family/portfolio/`. Keep production secrets, `.env`, `backups/` and `test/results/` out of git.
