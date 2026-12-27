# Portfolio 0.5.0 — family finance & life workspace

## Testing and publication

Run `bash test/run-qa.sh` from this directory for isolated QA. See [test instructions](test/README.md), [validation results](docs/Testing.md) and [GitHub setup](docs/Git.md). Preserve your original .env and database volume when upgrading.


Self-hosted Java/Spring Boot API, PostgreSQL 17, installable responsive web app and Flutter clients. Upgrade from v0.2 without deleting the existing PostgreSQL volume. This is a **release candidate source package**, not a certified secure production release or signed native installers.

## Quick start on Mac M5 or Ubuntu

Install and start Docker Desktop (Apple Silicon) or Docker Engine + Compose (Ubuntu). For a **new** installation:
```bash
cp .env.example .env
chmod 600 .env
# Edit .env: unique database and administrator passwords.
docker compose up -d --build
docker compose ps
```
Open http://127.0.0.1:8080 . DBeaver: `jdbc:postgresql://127.0.0.1:5432/portfolio`, user `portfolio`, password from .env. Development automatically includes `compose.override.yaml`. For production use explicitly `docker compose -f compose.yaml -f compose.prod.yaml up -d --build`; PostgreSQL is not published. Keep a trusted HTTPS reverse proxy and private network.

**Existing v0.2:** read the [migration instructions](docs/Deployment-README.md) first. Keep project name, database volume and .env; back up before upgrading. Do not use `down -v`.

## Modules
- User profile (country and preferred currency); family admin and member-level read/block controls.
- Bank balances, stock, crypto, staking, mutual funds, loans; manual entry and calculated current summaries.
- Currency-separated recorded net worth, upcoming/overdue date reminders; legacy investments, receivables, payables, assets preserved.
- Excel template and customizable own-data export, validated preview and explicit import confirmation.
- API dashboard (read-only provider calls; Zerodha, Binance, CoinGecko adapters; review snapshots before adding; live account tests pending).
- Private ordinary Notes; experimental encrypted password vault under Notes, disabled by default.
- Life Planner: Today tasks, topics/subtopics, goals, habits, learning sessions and productivity summaries. Planner records are private per member.
- Swagger UI, audit events, versioned additive schema, dev/prod Compose.

The web/PWA is the broadest client. Flutter source includes manual finance/profile/dashboard screens and existing legacy records/Notes. Advanced API, Excel, admin permission management and vault tools open in the web client; native builds are not yet verified. No payment execution, trading or automatic bank login.

## Documentation
| File | Purpose |
|---|---|
| [PRD](docs/Portfolio-PRD.md) | Product requirements and acceptance criteria |
| [Life Planner](docs/Life-Planner.md) | Planner features, APIs, privacy and limitations |
| [Architecture](docs/Architecture.md) | Modules, ownership, regional settings |
| [Build](docs/Build-README.md) | Mac M5/Linux-first workflows, platform artifacts |
| [Deployment](docs/Deployment-README.md) | Upgrade, local and VM deployment, DBeaver |
| [Database](docs/Database.md) | PostgreSQL schema, columns, PK/FK/indexes and migration |
| [Third-party dependencies](docs/Third-Party-Dependencies.md) | Direct versions, licenses and provenance |
| [API integrations](docs/API-Integration.md) | Providers, setup, limits and missing coverage |
| [Swagger](docs/Swagger.md) | REST reference and testing |
| [Security](docs/Security.md) | Controls, threat model and remaining checks |
| [Password Vault](docs/Password-Vault.md) | Experimental client encryption and safety |
| [Business Rules](docs/Business-Rules.md) | 25 universal rules |
| [Financial Formulas](docs/Financial-Formulas.md) | Exact formula definitions and caveats |
| [Testing](docs/Testing.md) | Test evidence and release gates |
| [GitHub CI](docs/CI-README.md) | Basic and advanced automated testing, reports and release checks |
| [Backup and recovery](docs/Backup-and-Recovery.md) | Encrypted database backup and rollback |
| [Release notes](docs/Release-Notes.md) | Scope and limitations |
| [User guide](docs/User-Guide.md) | Walkthrough |
| [Change history](CHANGELOG.md) | Version history |

## Source layout

```text
Portfolio/
  backend/       Maven application and responsive PWA
  flutter/       Cross-platform client source
  docs/          Detailed product, build, DB, security and operation docs
  scripts/       Backup, restore and Windows packaging
  tests/         Disposable environment API smoke test
  compose.yaml   Internal database network
  compose.override.yaml   Localhost-only dev DB publishing
  compose.prod.yaml       Production override
```

See [file inventory](docs/README.md) for every path. Never store production secrets in this ZIP. See [testing](docs/Testing.md) for exact executed and pending checks.


## Unified Life workspace

The web/PWA at `/` uses top pill tabs (**Plan · Wellbeing · Money · Notebook · Workspace**) with the Life Planner look. The private planner document (Today, Calendar, Work, Goals, Vision Board, Wellbeing, monthly money and merged Notebook) is stored per member through `/api/planner/state`; finance, family, workspace and legacy finance screens share the same shell and API. The earlier planner tools remain available as **Study & reports** under Workspace. See [UI design](docs/UI-Design.md), [Life Planner documentation](docs/Life-Planner.md) and [Swagger documentation](docs/Swagger.md). `/life.html` redirects to `/#today`.
