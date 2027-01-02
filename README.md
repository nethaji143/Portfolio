# Portfolio 0.5.0 — family finance & life workspace

Self-hosted personal/family finance manager and Life Planner with a unified, installable responsive web/PWA shell, Java/Spring Boot API, PostgreSQL 17 database and a feature-first Flutter client with committed runners for Android, iOS, macOS, Windows and web.

> **README.md is the project overview.** The complete documentation index is [`docs/README.md`](docs/README.md). Business rules live in one place: [`docs/Business-Rules.md`](docs/Business-Rules.md). Read the business rules and [`docs/Development-Standards.md`](docs/Development-Standards.md) before any implementation.

**Status:** release candidate source package. Implemented features, partial/experimental features and release gates are distinguished below and in the linked documents. It is not a certified secure production release, payment platform or signed native app. No payment execution, trading or automatic bank login is performed.

**Unreleased access changes.** Existing administrator accounts now open only the system summary. Before upgrading, check for personal data held under administrator IDs and configure at least one registration provider for new users. See [deployment](docs/Deployment-README.md#private-workspace-upgrade).

---

## Features and implementation status

### Unified Life workspace (web/PWA) — implemented
- One single-page app at `/` with primary top pill tabs: **Overview · Plan · Wellbeing · Money · Notebook · Workspace**.
- Horizontally scrollable secondary pills, responsive mobile layout, light/dark theme and partial English/Hindi/Spanish labels.
- **Overview (home):** all details from Plan, Wellbeing and Money, including planner records, budget, finance modules and legacy records.
- **Plan:** Today, Calendar, Work, Goals, Vision Board.
- **Wellbeing:** Fitness, Self-care, Groceries.
- **Money:** monthly Money, Bank accounts, Stocks, Crypto, Crypto staking, Mutual funds, Loans, legacy investments, money to receive/repay, other assets.
- **Notebook:** merged Notes with pin, search, auto-save, delete, planner task/topic/goal links and Password vault access.
- **Workspace:** Family sharing, Profile, Import / export, API connections, Study & reports (legacy planner tools).
- **Assistant:** shared session chat, also available on Overview.
- Plan and Wellbeing data is saved per member through `GET/PUT /api/planner/state` with optimistic version checks and a 4 MB document limit.
- `/life.html` redirects to `/#today` for old bookmarks; PWA manifest, icons, service worker and install button are included.

### Finance & accounts — implemented
- Private workspaces with optional verified registration, one-way family sharing and a separate system summary. See [access rules](docs/Business-Rules.md) and [upgrade requirements](docs/Deployment-README.md#private-workspace-upgrade).
- Bank balances, stocks, crypto, crypto staking, mutual funds and loans with server validation and calculated summaries.
- Currency-separated recorded net worth, upcoming/overdue reminders and preserved legacy investment/receivable/payable/asset entries.
- Excel template download, customizable own-data export, validated preview, 10-minute one-time confirmation import and 5 MB XLSX limit.
- Read-only API connection dashboard with fixed Zerodha, Binance and CoinGecko adapters; credentials encrypted server-side when `PORTFOLIO_INTEGRATION_KEY` is configured. Live provider verification remains a manual release gate.

### Life Planner — implemented
- Web workspace screens for Today/Calendar/Work/Goals/Vision Board/Assistant, plus Study & reports with Today, Calendar, Tasks, Topics, Goals, Habits, Learning and Reports.
- Owner-private planner document through `/api/planner/state`; owner-private task, topic, goal, milestone, habit, check-in, session and report APIs through `/api/planner/*`.
- Recurring tasks materialized on completion, reminder timestamps, notes-to-planner links and owner isolation enforced by APIs.
- Browser reminders are opt-in and only work while the web app is open; background push/server scheduling is not implemented.

### Password Vault — experimental, disabled by default
- Optional client-side encrypted vault under Notebook, enabled only when `PORTFOLIO_VAULT_ENABLED=true`.
- Web Crypto AES-256-GCM, PBKDF2-HMAC-SHA256 (600,000 iterations), client-only plaintext, revision checks and auto-lock.
- Requires independent security review before use with real credentials. See [`docs/Password-Vault.md`](docs/Password-Vault.md).

### Platform and clients — implemented or partial
- Spring Boot 4.2.1, Java 17, PostgreSQL 17, Spring JDBC, springdoc OpenAPI/Swagger, Apache POI.
- Versioned additive SQL changes applied at startup (`schema_releases`, releases `0.3.0`, `0.3.1`, `0.4.0`, `0.5.0`, `0.6.0`).
- PostgreSQL-backed bearer session authentication (hashed tokens, fixed eight-hour expiry, survives app restarts), PBKDF2 password hashing, login throttling, audit events, security headers and server-side secret encryption.
- Docker images built from `backend/Dockerfile`; separate development and production Compose configurations; isolated QA runner.
- Flutter feature-first client (`flutter/lib/app`, `flutter/lib/core`, `flutter/lib/features/{auth,home,finance,planner,notes}`) for manual finance/profile/dashboard, legacy records, Notes and a basic Life Planner screen, with committed generated runners for `android`, `ios`, `macos`, `windows` and `web`. Advanced tools open in the web client. Platform build validation is recorded in [Testing](docs/Testing.md); signing identities and store metadata are intentionally not committed.

---

## Quick start (Mac or Ubuntu)

Requirements: Docker Desktop (Apple Silicon) or Docker Engine + Compose plugin, and `curl`.

```bash
cp .env.example .env
chmod 600 .env
# Edit .env and set unique POSTGRES_PASSWORD and PORTFOLIO_ADMIN_PASSWORD.
bash scripts/run.sh
```

Open **http://127.0.0.1:8080**. Development Swagger UI: **http://127.0.0.1:8080/swagger-ui/index.html**; OpenAPI JSON: **http://127.0.0.1:8080/v3/api-docs**.

`scripts/run.sh` performs a fresh development deployment:
1. Validates Docker/Compose and refuses placeholder `REPLACE_WITH` passwords in `.env` or the process environment.
2. Rebuilds `backend/Dockerfile` with `--pull --no-cache` (Maven tests run during image build).
3. Removes old containers and network of project `portfolio` (`down --remove-orphans`) **without deleting the PostgreSQL volume**.
4. Starts database + app with `--wait` and verifies `GET /api/version`.

### Stop / redeploy

```bash
bash scripts/stop.sh          # stop dev stack; containers, images and DB volume preserved
bash scripts/run.sh           # fresh redeploy / upgrade in place; DB volume preserved
bash scripts/run.sh --prod    # fresh production deployment
bash scripts/stop.sh --prod   # stop production stack
```

`--prod` uses `compose.yaml` + `compose.prod.yaml`: Swagger/OpenAPI disabled and PostgreSQL not published on the host. The production override removes the app host port and publishes only Caddy on 80/443. Set `PORTFOLIO_DOMAIN` and follow the [deployment guide](docs/Deployment-README.md). Never expose PostgreSQL or plain HTTP directly to the network.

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
Keep the original project name, `.env` passwords and database volume; do not use `down -v`. Back up first ([Backup and Recovery](docs/Backup-and-Recovery.md)). The app applies additive/idempotent DDL automatically and records releases through `0.6.0`. `scripts/run.sh` targets project `portfolio` by default; if your existing project has another name set `COMPOSE_PROJECT_NAME=<name>` or use the manual Compose commands with the same `-p` value. See [Deployment](docs/Deployment-README.md) for step-by-step upgrade instructions.

---

## Configuration

No secret values belong in this repository. `.env` is gitignored and untracked; [`.env.example`](.env.example) contains placeholders only. Copy it to `.env` and restrict permissions (`chmod 600 .env`).

| Variable | Default / source | Purpose |
|---|---|---|
| `POSTGRES_PASSWORD` | required, `.env` | PostgreSQL `portfolio` user password. Must not contain `REPLACE_WITH`. |
| `PORTFOLIO_ADMIN_USER` | `admin` | Bootstrap administrator username created only when `members` is empty. |
| `PORTFOLIO_ADMIN_PASSWORD` | required, `.env` | Bootstrap administrator password (12–128 characters; use a unique long value). |
| `PORTFOLIO_INTEGRATION_KEY` | empty | Base64-encoded 32-byte server key for encrypting stored API provider credentials. Connections return `503` until configured. |
| `PORTFOLIO_DOMAIN` | `localhost` for config validation; required real DNS name for production script | HTTPS hostname for Caddy. |
| `PORTFOLIO_PROXY_SUBNET` / `PORTFOLIO_PROXY_IP` | `172.30.250.0/28` / `172.30.250.2` | Dedicated proxy network and fixed Caddy peer; change with app proxy IP if subnet overlaps. |
| `PORTFOLIO_APP_PROXY_IP` | `172.30.250.3` | Fixed app IP on the proxy network; must differ from Caddy and the network gateway. |
| `PORTFOLIO_TRUSTED_PROXY_IP` | unset in dev; assigned from proxy IP in production | Exact proxy address; never trust a subnet. |
| `PORTFOLIO_CADDY_IMAGE` | `portfolio-caddy:2.11.9` | Local tag for the custom Caddy build from digest-pinned official bases; production builds and scans the exact local image before replacing containers. |
| `PORTFOLIO_SWAGGER_ENABLED` | `true` (dev), forced `false` in production override | Enables OpenAPI JSON and Swagger UI. |
| `PORTFOLIO_VAULT_ENABLED` | `false` | Enable the experimental client-encrypted Password vault. |
| `PORTFOLIO_DB_PORT` | `5432` | Host loopback port for PostgreSQL in development. |
| `PORTFOLIO_APP_PORT` | `8080` | Host loopback port for the app (Compose/scripts). |
| `PORTFOLIO_IMAGE` | `portfolio-app:0.5.0` | Compose image name/tag for the app service. |
| `COMPOSE_PROJECT_NAME` | `portfolio` | Compose project name used by `run.sh`, `stop.sh` and manual `-p`. |
| `ENV_FILE` | `./.env` | Alternate env file for `run.sh` / `stop.sh`. |
| `PORTFOLIO_BACKUP_KEY_FILE` | unset | Path to protected GPG passphrase file for `backup.sh` / `restore.sh`. |
| `PORTFOLIO_DELETION_JOURNAL_DIR` | unset | Existing off-server NFS private directory; required for account deletion and protected restore, including on local installs. Local encrypted capture still works with degraded status. |
| `PORTFOLIO_BACKUP_OFFSITE_DIR` | unset | Existing mounted off-site encrypted backup destination; exported for managed copy and expiry. |

Additional runtime options live in `backend/src/main/resources/application.properties` (for example `spring.servlet.multipart.max-file-size=5MB`, multipart request limit `6MB`, disabled stack-trace/error-detail responses). Never commit `.env`, database volumes, provider keys or real password exports. The deployment scripts never generate, rotate or print credentials: the administrator sets and stores unique passwords in `.env` or the process environment. `run.sh` only refuses placeholder `REPLACE_WITH` values.

### Ports and access (development)
- Web app/PWA: `http://127.0.0.1:8080`
- Swagger UI: `http://127.0.0.1:8080/swagger-ui/index.html` (when enabled); OpenAPI JSON: `/v3/api-docs`
- PostgreSQL: `jdbc:postgresql://127.0.0.1:5432/portfolio`, user `portfolio` (DBeaver)
- Version endpoint: `GET /api/version` (returns `0.5.0`)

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
| Check admin-owned data before upgrade | `bash scripts/check-admin-personal-data.sh` (add `--prod` in production); [preflight and exit codes](docs/Deployment-README.md#admin-personal-data-preflight). |
| Encrypted DB backup | `PORTFOLIO_BACKUP_KEY_FILE=/path/key bash scripts/backup.sh` |
| Restore into validation DB | Stop the app, then `PORTFOLIO_BACKUP_KEY_FILE=/path/key bash scripts/restore.sh backups/<file>.dump.gpg`; see the [recovery guide](docs/Backup-and-Recovery.md). |
| Backup expiry | `bash scripts/expire-backups.sh` (schedule daily; configure off-site mount separately; refuses expiry if no completed backup from the past 48 hours). |
| Run Flutter client | `bash scripts/run-client.sh web --url https://portfolio.example.net` (or `ios` / `android`) |
| Build Flutter clients | `bash scripts/run-client.sh build all --url https://portfolio.example.net` |
| Compose config check | `docker compose -f compose.yaml -f compose.prod.yaml config -q` |

- On initial upgrade from in-memory sessions, users sign in again once. Subsequent app restarts preserve unexpired PostgreSQL-backed sessions; restoring a backup invalidates all sessions.
- `run.sh` builds the new image before removing old containers, so a failed build leaves the running deployment untouched.
- Only `docker compose down -v` (or explicit volume deletion) erases the database — avoid it unless you intend to wipe data.
- Script details and overrides: [`scripts/README.md`](scripts/README.md); production/upgrade details: [Deployment](docs/Deployment-README.md).

---

## Testing & QA

```bash
# Static JavaScript quality gate (repository root; Node 22.13+ on 22.x or Node 24+)
npm ci --ignore-scripts --no-fund
npm run lint
npm run test:lint
npm audit --audit-level=low

# Isolated end-to-end QA runner (fresh disposable DB, API, browser UI, vault, backup/restore, scans)
bash test/run-qa.sh

# Backend unit tests (Java 17 / Maven; or run via Docker if Maven is not installed)
cd backend && mvn -B test

# Vault crypto/CSV unit checks
QA_SOURCE="$PWD" node test/vault-unit.cjs
```

- The QA runner is isolated from the normal app/DB, cleans up its disposable containers and writes HTML/JSON/log results under `test/results/`.
- Browser UI tests use Playwright Chromium and WebKit; optional GPG, Trivy and Flutter checks report `BLOCKED` when tools are unavailable.
- Actual executed checks, historical evidence and known gaps: [`docs/Testing.md`](docs/Testing.md). Manual live-provider, native-device, backup-key and production/restore checks remain operator responsibilities.

---

## Project structure

```text
Portfolio/
├── README.md                  Project overview (this file)
├── .env.example               Environment configuration template (placeholders only)
├── compose.yaml               App + PostgreSQL services, health checks, volumes
├── compose.override.yaml      Development localhost DB publishing
├── compose.prod.yaml          Production override (Swagger off, DB unpublished)
├── backend/
│   ├── Dockerfile             Maven build + Java 17 runtime image
│   ├── .dockerignore          Excludes build/IDE artifacts from Docker context
│   ├── pom.xml                Maven dependencies and version
│   └── src/
│       ├── main/java/         Spring Boot feature packages and shared helpers
│       ├── main/resources/    application.properties, schema.sql, static PWA
│       └── test/java/         JUnit tests (finance, planner)
├── flutter/
│   ├── lib/
│   │   ├── main.dart          App entry point
│   │   ├── app/               Theme and root app shell
│   │   ├── core/              API client and shared form widgets
│   │   └── features/          auth, home, finance, planner, notes screens
│   ├── android/ ios/ macos/ windows/ web/  Generated platform runners
│   ├── test/                  Flutter widget tests
│   ├── pubspec.yaml / pubspec.lock
│   └── .metadata
├── scripts/
│   ├── run.sh                 Fresh deploy/redeploy (preserves DB volume)
│   ├── stop.sh                Stop stack (preserves containers/volumes)
│   ├── backup.sh              Encrypted pg_dump backup
│   ├── restore.sh             Restore into separate validation database
│   ├── run-client.sh          Run/build Flutter client (web, iOS, Android)
│   ├── build-windows.ps1      Windows packaging script
│   └── README.md              Script usage and overrides
├── docs/                      Documentation index, guides, diagrams and mockup
├── test/                      QA runner, fixtures, browser/API/vault tests, QA Compose
└── .github/workflows/         CI: Maven tests, vault tests, Docker/Compose validation, advanced QA
```

Key database tables: `members`, `auth_sessions`, `entries`, `personal_notes`, `financial_items`, `api_connections`, `vault_envelopes`, `audit_events`, `planner_topics`, `planner_goals`, `planner_tasks`, `planner_habits`, `planner_habit_logs`, `planner_goal_milestones`, `planner_sessions`, `planner_state`, and `schema_releases`. See [Database](docs/Database.md) and `backend/src/main/resources/schema.sql`.

---

## Documentation

Start at the full index: [`docs/README.md`](docs/README.md).

| Document | Scope |
|---|---|
| [Business Rules](docs/Business-Rules.md) | Single source of truth for cross-cutting rules; read before implementation |
| [Development Standards](docs/Development-Standards.md) | Engineering conventions, security, validation, testing and AI-agent constraints |
| [Feature Development Guide](docs/Feature-Development-Guide.md) | Required 15-step feature workflow and AI-agent constraints |
| [Environment setup](docs/ENV_SETUP.md) | Gmail SMTP, OTP and Google OAuth configuration |
| [Deployment](docs/Deployment-README.md) | Local/VM deployment, upgrades, production mode, DBeaver |
| [Build](docs/Build-README.md) | Build workflows, Docker, platform tooling and artifacts |
| [Backup and Recovery](docs/Backup-and-Recovery.md) | Encrypted backups, restore validation, rollback |
| [Database](docs/Database.md) | Schema tables, relationships, additive migrations |
| [Architecture](docs/Architecture.md) | Modules, ownership, regional settings, request flow |
| [Life Planner](docs/Life-Planner.md) | Planner features, APIs, privacy, limitations |
| [UI Design](docs/UI-Design.md) | Unified Life-style design spec; mockup at [`docs/mockups/life-ui-sample.html`](docs/mockups/life-ui-sample.html) |
| [User Guide](docs/User-Guide.md) | Screen-by-screen usage walkthrough |
| [PRD](docs/Portfolio-PRD.md) | Product requirements, acceptance criteria and release history |
| [Financial Formulas](docs/Financial-Formulas.md) | Calculation definitions and assumptions |
| [Security](docs/Security.md) / [Password Vault](docs/Password-Vault.md) | Security model, threat notes, vault implementation status |
| [API Integration](docs/API-Integration.md) / [Swagger](docs/Swagger.md) | Provider adapters and REST reference |
| [Testing](docs/Testing.md) / [CI](docs/CI-README.md) | Verification evidence, release gates, GitHub workflows |
| [Third-Party Dependencies](docs/Third-Party-Dependencies.md) | Dependency provenance and licenses |
| [Git Workflow](docs/Git.md) | Repository publication and update notes |

Keep production secrets, `.env`, `backups/` and `test/results/` out of git.
