# Architecture

Portfolio is a modular monolith: one Spring Boot 4.2.1 service (Java 17 target), one PostgreSQL 17 database, a common REST API, a static web/PWA client and a feature-first Flutter client with committed runners for Android, iOS, macOS, Windows and web. There are no country microservices. One household uses one deployment; unrelated families should use isolated deployments.

See [Business Rules](Business-Rules.md) and [Development Standards](Development-Standards.md) for mandatory constraints. Data ownership, authorization and validation are enforced on the backend, not only in the UI.

## Backend modules

The backend package root is `com.family.portfolio` with `PortfolioApplication` as the only root class. Feature packages are `config`, `shared`, `account`, `profile`, `finance`, `notes`, `planner`, `vault`, `integrations` and `workbooks`.

| Module | Key classes | Responsibility |
|---|---|---|
| Core/accounts | `Accounts`, `AccountApi`, `RegistrationApi` | Session checks, bootstrap, verified identities, login and logout |
| Account deletion and recovery | `AccountDeletionService`, `AccountExportService`, `DeletionJournal`, `BackupSafetyCli` | Owner-only consistent non-secret export, owner-graph purge, immutable UUID tombstones, durable externally mounted journal and isolated recovery CLI in the same image; no separate server service |
| Legacy entries | `LegacyEntriesApi` | Preserves `/api/entries` CRUD and validation; delegates sessions, currency and owner/family scope checks to `Accounts` |
| Profile and access | `ProfileApi`, `FamilyApi` | Owner profile, invitations, section projections and aggregate administration |
| Finance | `FinanceApi`, `FinanceService`, `FinanceMath` | Module field metadata and validation, BigDecimal calculations, currency-separated dashboard, reminders, CRUD for `financial_items` |
| Workbook | `WorkbookApi` | Apache POI XLSX template/custom own-data export, validated multipart preview with 10-minute one-time confirmation, import limits |
| Integrations | `IntegrationApi` | Fixed Zerodha/Binance/CoinGecko adapters, AES-256-GCM credential envelopes, throttling, provider snapshots/prices, no trades/withdrawals |
| Notes | `NotesApi` | Owner-private notes CRUD plus owner-validated links to planner tasks, topics and goals |
| Life Planner API | `PlannerApi` | Owner-private tasks, topics, goals, milestones, habits, check-ins, learning sessions, calendar, reminders, reports and recurrence completion |
| Unified planner state | `PlannerStateApi` | One owner-private JSONB planner document via `/api/planner/state` with optimistic version checks and 4 MB limit |
| Vault | `VaultApi` | Experimental encrypted envelope storage with revision conflict checks; plaintext never reaches the backend |
| Configuration/API docs | `SecurityConfig`, `OpenApiConfig`, `AdminBootstrapConfig` | Security/CSP headers filter, OpenAPI metadata (disabled in production Compose) and startup admin bootstrap |
| Shared errors | `ApiErrors` | Shared bad-request/failure response creation used across feature packages |

## Regional settings and calculations

- ISO country and ISO currency are stored on the member profile. Each new record copies the current profile currency at creation; existing rows retain their recorded currency.
- India and UAE use the same code path. FX conversion and local regulatory tax rules are not implemented. Never silently combine currencies.
- All financial calculations use Java `BigDecimal`/`DECIMAL128`; see [Financial-Formulas.md](Financial-Formulas.md).
- Dashboard totals combine known finance values and legacy records, group by recorded currency, count missing values and include upcoming/overdue reminders. Staking rows included separately only when `separate=true`; projections are never added to assets.

## Web/PWA and Flutter clients

- Web: one Life-styled single-page shell at `/` (`index.html`, `life.css`, `life-core.js`, `life-views.js`, `portfolio-views.js`, `study-views.js`, `life-app.js`, `vault.js`, `install.js`). Primary tabs are Overview, Plan, Wellbeing, Money, Notebook, Workspace and Assistant with hash-routed views; the default home route is `/#overview`; `/life.html` redirects to `/#today` for old bookmarks. Overview reads the private planner document plus `/api/finance/dashboard`, `/api/finance/items` and `/api/entries`; no new schema or API contract is required.
- Plan/Wellbeing views maintain the private planner document through `GET/PUT /api/planner/state`; Workspace → Study & reports uses the legacy `/api/planner/*` APIs; Notebook uses `/api/notes`.
- The vault uses browser Web Crypto in secure contexts when enabled. The PWA manifest, icons, service worker and install helper are served from the same backend; the service worker does not cache API responses, pages or credentials.
- Flutter (`flutter/lib/main.dart` entry point; feature-first code in `flutter/lib/app`, `flutter/lib/core` and `flutter/lib/features/{auth,home,finance,planner,notes}`) provides manual finance workspace, profile/dashboard, legacy entries, Notes and a basic Life Planner screen. Committed generated runners live in `flutter/android`, `flutter/ios`, `flutter/macos`, `flutter/windows` and `flutter/web`. Advanced tools open in the web client; platform build validation is recorded in [Testing.md](Testing.md), and signing/store identities are not committed.

## Security and deployment boundaries

- Sessions use random 256-bit bearer tokens; PostgreSQL stores only SHA-256 token hashes, member IDs and creation, last-use and expiry timestamps. The eight-hour lifetime is absolute, not sliding. Sessions survive app restart; a member-block or epoch-change trigger revokes them atomically, and new issuance locks and checks the member epoch. Logout and deletion remove session rows; restore clears all sessions. Expired rows are cleaned every five minutes. Login is rate-limited by IP and username (10 attempts per 5-minute window).
- See [Business Rules](Business-Rules.md) for private workspace boundaries. `Accounts.identity` accepts both roles. `Accounts.auth` requires a personal session. Shared projections use a separate recipient check.
- The operator/database owner can access non-vault data and can serve modified client code; there is no claim of protection from a compromised server.
- Docker Compose runs app + PostgreSQL on an internal network. The app publishes only `127.0.0.1:${PORTFOLIO_APP_PORT:-8080}:8080`. Development adds a loopback database port (`127.0.0.1:${PORTFOLIO_DB_PORT:-5432}:5432`); production (`compose.yaml` + `compose.prod.yaml`) leaves PostgreSQL unpublished and disables Swagger. Put a trusted HTTPS reverse proxy in front of the app for remote/LAN access.

## Diagrams

- [Application architecture and module relationships](diagrams/portfolio-architecture.mmd)
- [API request flow](diagrams/api.mmd)
- [Core data model](diagrams/portfolio-core-data-model.mmd)
- [Unified navigation](diagrams/navigation.mmd)
- [Docker deployment](diagrams/portfolio-docker-deployment.mmd)
- [Integrated Life Planner](diagrams/portfolio-life-planner.mmd)

Life Planner is part of the same Portfolio application and PostgreSQL database, not a separate service. See [Life-Planner.md](Life-Planner.md) and [Database.md](Database.md).
