## 0.5.0 • 26 December 2026

- Expanded Life Planner with responsive web UI, Today, Calendar, Tasks, Topics, Goals, Habits, Learning, Reports and Notes navigation.
- Added scheduled task fields, calendar range API, supported recurrence generation on completion, goal milestones, habit updates/streaks and reminder queries.
- Added owner-validated Notes-to-planner relationship API and updated Swagger/OpenAPI documentation.
- Added additive PostgreSQL schema release 0.5.0; existing financial and Notes data is retained.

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
