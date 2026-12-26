## v0.5.0 — Life Planner completion increment

- Added responsive Life Planner web navigation and Today, Calendar, Tasks, Topics, Goals, Habits, Learning, Reports and Notes views.
- Added task schedule/reminder metadata, calendar query, supported recurrence generation on completion, goal milestones, habit editing/streak data and reminder query.
- Added owner-validated links from existing Notes to planner records.
- Updated generated OpenAPI tag/description and Swagger documentation.
- Added additive PostgreSQL v0.5.0 schema changes; finance and Notes records remain in place.
- Browser reminders are opt-in and only delivered while the web app is open; server push/background notifications are not part of this release.


## 0.4.0 • 26 December 2026

Life Planner foundation: Today tasks, task priorities/status, topic/subtopic management API, goals, habits and daily habit check-ins, learning session API, productivity summary API, owner-scoped schema and Flutter navigation. See [Life Planner](Life-Planner.md) for exact shipped scope and limitations.

## 0.3.1 • 25 December 2026

- Blocking a non-admin increments a PostgreSQL session counter atomically. Every authenticated request checks the counter. Unblocking requires a new login. The additive migration retains existing records.
- Permission saves report success or failure within the member row. Navigation tracks the selected module and resets on sign-out. Scope changes clear previous results and ignore late responses. The empty record list explains where to find bank balances.
- Spring Boot 4.2.1, Tomcat 11, Jackson 3, springdoc 3.3.1 and POI 5.5.1. Rebuild the image and test integrations before deployment.
- The bundled test runner locates the parent source tree by default. See docs/Testing.md for executed checks and outstanding work.

# 0.3.0 release candidate
Scope: all 15 discussed topics addressed, with varying completion. Manual modules, profile, admin permission toggles, dashboard, Excel template/preview/export, private notes and versioned DDL included. Read-only provider adapters and experimental vault included for staging evaluation. Dev and production configurations separate.

Not yet production-ready: full CI Maven package and Docker deployment, Flutter/native artifact builds, live external account tests, direct AMFI NAV adapter and other exchanges, provider history and automatic reconciliation, native feature parity, admin role promotion/recovery workflow, scheduled push notifications, advanced customized legacy workbook mapping, vulnerability/SBOM scan and independent vault review. See Testing.md for concrete evidence. Source ZIP only, no signed APK/IPA/EXE/MSIX installers.
