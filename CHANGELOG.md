## 0.5.0 • 26 December 2026

- Expanded Life Planner with responsive web UI, Today, Calendar, Tasks, Topics, Goals, Habits, Learning, Reports and Notes navigation.
- Added scheduled task fields, calendar range API, supported recurrence generation on completion, goal milestones, habit updates/streaks and reminder queries.
- Added owner-validated Notes-to-planner relationship API and updated Swagger/OpenAPI documentation.
- Added additive PostgreSQL schema release 0.5.0; existing financial and Notes data is retained.

## Unreleased — unified Life workspace UI

- Merged Portfolio and Life Planner into one single-page app at `/`: primary top pill tabs **Plan · Wellbeing · Money · Notebook · Workspace**, with horizontally scrollable secondary pills for each group, responsive mobile layout and light/dark themes.
- Replaced the old sidebar and separate planner page with Life-styled views for Today, Calendar, Work, Goals, Vision Board, Assistant, Fitness, Self-care, Groceries, Monthly money, Overview, finance modules, legacy categories, Family & admin, Profile, Import/export, API connections and Study & reports.
- Merged Notes and Notebook into one auto-saving Notebook with pin, search, delete, optional links to legacy planner tasks/topics/goals and the Password vault button.
- Added `/api/planner/state` and additive `planner_state` table (schema release 0.6.0) so the unified planner document saves per member with optimistic version checks. Existing tables remain unchanged.
- Fixed `/api/planner/today` date comparison casts for fresh and migrated PostgreSQL schemas.
- `/life.html` redirects to `/#today`; PWA manifest, service worker and install helper remain active. UI design: `docs/UI-Design.md`; static mockup: `docs/mockups/life-ui-sample.html`.
- Retired unused old static assets (`app.js`, `modules.js`, `planner.js`, `style.css`), added the root `.gitignore` for local secrets/build/QA artifacts, and removed inline script from the `/life.html` redirect for strict CSP compatibility.
- Added `scripts/run.sh` (fresh deployment: validate `.env`, rebuild image `--pull --no-cache`, remove old project containers, start with health wait, verify `/api/version`, preserve PostgreSQL volume) and `scripts/stop.sh` (stop without deleting containers/volumes); both support `--prod`, `ENV_FILE`, `COMPOSE_PROJECT_NAME` and port overrides. Added `scripts/README.md`, `backend/.dockerignore`, app health check/env-driven ports in Compose, CI validation of all Compose files and scripts, and executable bits for all shell scripts.
- Reorganized `README.md` as the main project document (features, quick start, configuration, ports, operations, testing, structure, documentation index); `docs/*.md` are now explicitly supporting configuration/reference documents, with `docs/README.md` as the file inventory.
- Removed the previously tracked `.env` from git (local `.env` remains gitignored) and documented that deployment scripts never generate/rotate credentials; the production administrator sets and stores unique secrets. Scripts now re-exec under Bash when invoked with `sh`, and `run.sh` waits/retries container startup after port release.
- Verified locally: JS syntax checks, Maven unit tests (15/15, including `PlannerStateApiTest`), vault unit tests, Chromium UI suite (30/30), standalone unified browser smoke test, API smoke/security checks, and all primary/secondary routes at desktop/mobile with no horizontal overflow or JS errors. Docker operations verified with Compose config checks, placeholder rejection, isolated fresh deploy, stop and repeat fresh deploy preserving the DB volume. Full QA rerun details in `docs/Testing.md`.

## 0.4.0 • 26 December 2026

- Added owner-private Life Planner APIs and additive PostgreSQL tables for tasks, topics, goals, habits, habit logs and learning sessions.
- Added Flutter Life Planner entry point with Today, Topics, Goals and Habits tabs; task creation/completion and habit check-ins.
- Added Planner API validation tests and documented current UI/API coverage and limitations.
- Preserved existing finance, Notes and family financial-sharing boundaries.

## 0.3.1 • 25 December 2026

- Blocking a non-admin increments a PostgreSQL session counter atomically. Every authenticated request checks the counter. Unblocking requires a new login. The additive migration retains existing records.
- Permission saves report success or failure within the member row. Navigation tracks the selected module and resets on sign-out. Scope changes clear previous results and ignore late responses. The empty record list explains where to find bank balances.
- Spring Boot 4.2.1, Tomcat 11, Jackson 3, springdoc 3.3.1 and POI 5.5.1. Rebuild the image and test integrations before deployment.
- The bundled test runner locates the parent source tree by default. See docs/Testing.md for executed checks and outstanding work.

# Changelog

## 0.3.0 — 2026-12-25 (release candidate)
- Additive upgrade of existing PostgreSQL tables; new financial, integration, audit and vault tables.
- Profile, family visibility and block controls; currency-separated summaries; manual financial modules and date reminders.
- Template export, customizable data export, preview/confirm import.
- Dynamic encrypted provider connections and read-only snapshot/quote adapters. No order or withdrawal requests.
- Experimental password vault under Notes, off by default.
- Development database port 127.0.0.1:5432; explicit production mode without publishing.
- OpenAPI/Swagger, security controls, versioning, documentation, smoke test, Flutter financial workspace.

## 0.2.0
- Java backend, PostgreSQL, family accounts, four generic record types, private Notes, PWA, native Flutter source, backup/restore and cross-platform build guides.
