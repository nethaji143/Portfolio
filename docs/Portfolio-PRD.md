# Portfolio 0.5.0 — product requirements, status and release history

Status: release-candidate source package. Current application version `0.5.0`; schema releases through `0.6.0` (latest unified workspace `planner_state`). See [Testing.md](Testing.md) for executed checks and pending gates, [Security.md](Security.md) for security status and [Business-Rules.md](Business-Rules.md) for the single source of business rules.

## Confirmed requirements and acceptance criteria

| # | Topic | Acceptance criterion | Current status |
|---|---|---|---|
| 1 | Profile & region | User edits name, email, phone, ISO country/currency; new records inherit profile currency; existing currency unchanged. | Implemented |
| 2 | Private workspaces | See [Business Rules](Business-Rules.md) and [User guide](User-Guide.md). Provider configuration and native release checks remain deployment gates. | Unreleased |
| 3 | Bank | Manual current balance and optional last four digits; no transaction history. | Implemented |
| 4 | Stocks | Quantity, average cost, optional current price; calculated invested/current/P&L; read-only provider snapshot review. | Implemented |
| 5 | Crypto | Exchange, coin, quantity, optional basis and price; calculated P&L if known; manual fallback. | Implemented |
| 6 | Crypto staking | Principal, dates, reward rate/confirmed rewards/withdrawal, status; optional explicit inclusion of separately held staking; projections never included. | Implemented |
| 7 | Funds | Scheme, invested, optional units and NAV; current value when known. | Implemented; direct AMFI NAV adapter not implemented |
| 8 | Loans | Lender/type, principal, rate/period/method, start/maturity; optional tenure, paid, actual EMI, outstanding, due; estimated calculations, date reminders. | Implemented |
| 9 | Dashboard | Assets, liabilities, partial recorded net worth by currency and missing-value warning; date reminders. | Implemented |
| 10 | Excel | Template with required headers; custom module/field own-data export; validate/preview/confirm rows; no vault or API credentials. Original workbook needs explicit mapping to template; no secret-bearing legacy rows imported automatically. | Implemented with template sheets/limits |
| 11 | Integrations | User-managed supported provider configurations, masked encrypted credentials, status, last sync, expiry, manual fetch/reconnect. Free plans only, provider terms apply. | Implemented; live provider verification is manual |
| 12 | Security | Authentication, rate limit, ownership, TLS, backup, upload validation, output escaping, CVE review and test gate. | Partial: security controls implemented; independent review/scan gates pending |
| 13 | Notes & vault | Existing private Notes; separate client-encrypted experimental vault, master password, auto-lock, local CSV preview and encrypted export; off by default. | Notes implemented; Vault experimental and disabled by default |
| 14 | Versioning/docs | Version API/UI/build, database and dependency documentation, full OpenAPI, consolidated documentation. | Implemented; release history maintained here |
| 15 | Architecture/build/testing | Modular monolith; preserve v0.2 records; dev/prod configs; platform workflows; no release before target validation. | Implemented; target platform/native validation pending |

## Life Planner and unified workspace requirements

| Area | Acceptance criterion | Current status |
|---|---|---|
| Unified web shell | One Life-styled page at `/` with Overview home plus Plan/Wellbeing/Money/Notebook/Workspace pills, responsive/dark mode, partial translations, PWA and `/life.html` redirect to `/#today`. | Implemented (schema release `0.6.0`) |
| Unified planner state | Per-member JSONB planner document via `/api/planner/state`, optimistic version check (`409` conflict), 4 MB limit, owner-isolated. | Implemented |
| Today & tasks | Owner-private tasks with due date, optional schedule, priority, recurrence and lifecycle status; Today returns completion progress. | Implemented |
| Calendar | Responsive week/month calendar using due date or scheduled start time; API range maximum 63 days. | Implemented |
| Topics | Create subject/subtopic hierarchies, categorize them and track status/target dates. | Implemented |
| Goals | Define categorized goals, target dates, manual progress and milestones. | Implemented |
| Habits | Define frequency, record daily check-ins, show completion counts/streaks and archive without deleting history. | Implemented |
| Learning sessions | Record topic-linked start/end timestamps and notes; report total session minutes. | Implemented |
| Reminders & reports | Optional reminder timestamps/browser notifications while web app is open; summarize task and learning activity. | Implemented with browser-only limitation |
| Notes | Reuse existing private Notes and optionally link notes to owned tasks, topics and goals. | Implemented |
| Privacy & migration | Planner data is private to authenticated member; family-finance permissions do not grant planner access. Additive/idempotent migration preserves finance and Notes rows. | Implemented |
| Flutter planner | Native Today/Topics/Goals/Habits screens sharing endpoints. | Partial; Android/Windows builds, signing and device tests not verified (unsigned web/macOS/iOS builds verified locally 28 Dec 2026) |

See [Life-Planner.md](Life-Planner.md) for endpoint contracts, notification limitations and rollout details.

## Implementation status and known limitations

- **Implemented:** unified web/PWA workspace, finance modules and calculations, legacy records, owner-controlled sharing and aggregate administration, Excel template/export/import workflow, Notes, Life Planner APIs and Study & reports, deployment/backup scripts, Docker Compose dev/prod split, OpenAPI/Swagger, QA/CI workflows.
- **Partial:** Flutter client (native finance/notes/basic planner only; advanced tools open in web; unsigned web/macOS/iOS builds verified locally, Android/Windows packaging, signing and device tests unverified); security verification (independent review and final scan gates pending); provider integrations (read-only adapters implemented; live provider checks manual); float exchange/tax rules not implemented.
- **Experimental:** Password Vault (`PORTFOLIO_VAULT_ENABLED=false` by default; independent security review required). Direct AMFI NAV adapter, auto reconciliation, trading/payments/withdrawals, background push notifications and automated admin role promotion/recovery are **planned/not implemented**.

## Release history

### Web UI fixes — 29 December 2026 (unreleased increment on 0.5.0 source)
- Web fonts are served by the app, because the Content Security Policy blocks outside stylesheets.
- On phones, Language, Dark mode, Settings and Sign out are in one `⚙` header menu; all bottom-navigation destinations fit.
- Finance records show money, dates and source in readable form.

### 0.5.0 — 26 December 2026
- Expanded Life Planner with responsive web UI, Today, Calendar, Tasks, Topics, Goals, Habits, Learning, Reports and Notes navigation.
- Added scheduled task fields, calendar range API, supported recurrence generation on completion, goal milestones, habit updates/streaks and reminder queries.
- Added owner-validated Notes-to-planner relationship API and updated Swagger/OpenAPI documentation.
- Added additive PostgreSQL schema release `0.5.0`; existing financial and Notes data is retained.

### Private workspaces — schema 0.7.0 (unreleased)

Registration, administrator summary, owner invitations and scoped shared views replace the previous family permission workflow. Flutter can read and update today’s web planner tasks with version checks. Legacy study records remain distinct. See [Deployment](Deployment-README.md#private-workspace-upgrade).

### Unified Life workspace — schema release 0.6.0 (unreleased increment on 0.5.0 source)
- Merged Portfolio and Life Planner into one single-page app at `/` with primary tabs **Overview · Plan · Wellbeing · Money · Notebook · Workspace**, scrollable secondary pills, responsive mobile layout and light/dark themes.
- Replaced old sidebar/separate planner page with Life-styled views for Overview, Today, Calendar, Work, Goals, Vision Board, Assistant, Fitness, Self-care, Groceries, monthly Money, finance modules, legacy categories, Family sharing, Profile, Import/export, API connections and Study & reports.
- Replaced the long Overview detail panels with the [compact web dashboard](UI-Design.md#overview-widgets). Quick add shares planner and Notebook saving. Search routes tasks, events, goals and financial records to their pages. All-date task filters live in Plan → Today.
- Due soon lists overdue obligations first and then upcoming items within 30 days, including today. Finance reminders come from the existing dashboard. Bills recur on their configured day, capped at month end. Unpaid bills are considered from the current month forward because no creation date or historical arrears ledger is available. Past events are not treated as unpaid obligations.
- Recorded assets, liabilities and net worth use server totals for one currency at a time. The asset donut and budget donut remain interactive. Budget left is the monthly limit less expenses and paid bills, in the planner currency. Money still shows income less spending separately. No currency conversion, scope switch, database migration or API change.
- Today combines schedule, task, habit and routine checks. The existing wellbeing gauge and session Assistant remain. Goals use the nearest three deadlines among goals below 100%, followed by undated goals in saved order if space remains. Learning shows topic count and reported minutes over 30 days. Notes prioritises a pinned note and recent titles without displaying bodies.
- Restored the six detailed finance hash-route registrations after the Overview refactor. The [route regression gate](Testing.md#finance-route-regression-gate-unreleased) checks every workspace deep link; hosted browser and Docker verification remain required.
- Merged Notes and Notebook into one auto-saving Notebook with pin, search, delete, optional planner links and the Password vault button.
- Added `/api/planner/state` and additive `planner_state` table (schema release `0.6.0`) so the unified planner document saves per member with optimistic version checks; existing tables remain unchanged.
- Fixed `/api/planner/today` date comparison casts; `/life.html` redirects to `/#today`; PWA manifest/service worker/install helper remain active.
- Retired unused old static assets (`app.js`, `modules.js`, `planner.js`, `style.css`); added root `.gitignore`; removed tracked `.env`; added `scripts/run.sh`, `scripts/stop.sh`, `scripts/README.md`, `backend/.dockerignore` and CI Compose/script checks.
- Verified locally (27 December 2026): Maven unit tests 15/15 including `PlannerStateApiTest`, vault unit checks, Chromium UI suite 30/30, standalone browser smoke, API smoke/security checks, route sweep at desktop/mobile widths, and Docker Compose config/placeholder/fresh-deploy/stop/redeploy checks. Full QA runner stalled at Playwright Chromium download in that pass; see [Testing.md](Testing.md).

### 0.4.0 — 26 December 2026
- Added owner-private Life Planner APIs and additive PostgreSQL tables for tasks, topics, goals, habits, habit logs and learning sessions (`schema release 0.4.0`).
- Added Flutter Life Planner entry point with Today, Topics, Goals and Habits tabs; task creation/completion and habit check-ins.
- Added Planner API validation tests and documented UI/API coverage and limitations.
- Preserved finance, Notes and family financial-sharing boundaries.

### 0.3.1 — 25 December 2026
- Blocking a non-admin increments a PostgreSQL session counter atomically; every authenticated request checks the counter; unblocking requires a new login (`schema release 0.3.1`).
- Permission saves report success/failure inside the member row; navigation tracks selected module and resets on sign-out; scope changes clear prior results and ignore late responses; empty record list explains where bank balances live.
- Spring Boot 4.2.1, Tomcat 11, Jackson 3, springdoc 3.3.1, POI 5.5.1.
- Bundled QA runner locates parent source by default; verified 68/68 checks in the v0.3.1 report (see [Testing.md](Testing.md)).

### 0.3.0 — 25 December 2026 (release candidate)
- Additive upgrade of existing PostgreSQL tables (`schema release 0.3.0`); new financial, integration, audit, profile/family and vault tables.
- Profile, family visibility and block controls; currency-separated summaries; manual financial modules and date reminders.
- Template export, customizable data export, preview/confirm import.
- Dynamic encrypted provider connections and read-only snapshot/quote adapters; no order or withdrawal requests.
- Experimental password vault under Notes, off by default.
- Development database port `127.0.0.1:5432`; explicit production mode without publishing.
- OpenAPI/Swagger, security controls, versioning, documentation, smoke tests and Flutter financial workspace.
- Not production-ready at that stage: full CI Docker/scan gates, Flutter/native builds, live external account tests, direct AMFI NAV adapter/other exchanges, provider history/automatic reconciliation, native parity, admin role promotion/recovery, scheduled push notifications, advanced legacy workbook mapping, independent vault review and signed native installers remained pending.

### 0.2.0
- Java backend, PostgreSQL, family accounts, four generic record types, private Notes, PWA, native Flutter source, backup/restore and cross-platform build guides. Legacy v0.2 records and password hashes migrate additively.

## Related documents

- [Business Rules](Business-Rules.md) — single source of cross-cutting requirements
- [Testing](Testing.md) — observed results, historical evidence and pending gates
- [Life Planner](Life-Planner.md) — planner contracts and limitations
- [Release deployment](Deployment-README.md) — upgrade and production guidance

### Easy UI — web Phase 1

- All linked tasks count towards Work projects, regardless of date or category.
- Show confirmed loan balances separately per currency within recorded liabilities, without double deduction.
- Due soon shows due dates and calendar-day overdue/remaining counts. Confirm destructive deletes and Clear checked.
- Seven primary tabs, including standalone Assistant after Workspace, fit 320px. Preserve `#assistant`, session sharing, existing features, DB schema and API contracts.
- Release gate: unit checks plus hosted Docker and both Playwright browser suites, with synthetic phone/desktop screenshots.

### Easy UI Phase 2 (unreleased)

Shared web action styles, readable text, 44px targets, keyboard focus, dialog names, acknowledgement-based save states and expanded Hindi/Spanish UI copy, including built-in task and event category labels and a compact, localized Overview search placeholder with its full accessible search scope. Phone Money and Budget charts keep a readable short centre and complete label/amount below, Today puts time and category under the task title, and Quick add labels do not break. Built-in Bills, minutes and the recorded-totals notice are localized without translating user-authored names. No schema, API contracts, currency formulas, module layout redesign or Phase 1 feature removals. Uncertain create outcomes must not be retried automatically. Hosted Playwright and Docker QA results determine completion; see [Testing](Testing.md).

### Password recovery (implemented in web; native follow-up)

Verified ordinary password accounts can request an expiring single-use email code and set a new password without signing in. Responses do not disclose account existence; reset attempts are limited, password hashes retain independent salts, and old sessions are invalidated. Google-only and administrator accounts are not reset through the public email form. No schema change; native-client recovery remains a follow-up.


## Account deletion and privacy policy — unreleased implementation

Web Workspace → Profile provides a non-secret export and permanent self-service deletion for ordinary members only. Type `DELETE` and verify the current password or complete a fresh, short-lived Google authorization bound to the current account/session. The transaction explicitly deletes owned dependent rows and both directions of family permissions, checks for cross-owner references and unexpected member foreign keys, then removes the member and inserts a single anonymous ACCOUNT_DELETE event. All sessions become invalid after commit. See [Business Rules](Business-Rules.md), [Database](Database.md), [Security](Security.md) and [Testing](Testing.md).

The public `/privacy.html` page is linked from login, registration and Profile, with English, Hindi and Spanish and the existing light/dark styling. It is a deployment-specific draft requiring the operator, contact, region, configured providers and retention placeholders to be completed before publication. Schema 0.8.0 implements UUID-based deletion tombstones, off-server journal checks, isolated deletion-safe restore and managed 30-day file expiry (paused with an error if no completed backup exists in the last 48 hours). Local encrypted capture is independent of journal/off-site availability; restore still fails closed. A stale checkpoint after one complete log append has a manual owner-approved repair against the authoritative live database. **Partial until configured and verified on real storage**; existing backups may retain deleted records. See [Backup and recovery](Backup-and-Recovery.md). Native deletion UI, live Google reauthentication, privacy review and production restoration validation remain release gates. No deployment is authorized by this change.

### Web session startup recovery (Phase 0) — 2 January 2027

Temporary network or server failures during web startup preserve the token and offer localized Retry and Sign out without exposing private workspace data. A current-session 401 and explicit sign-out still clear the local session. Retry uses the existing authenticated read-only startup requests. At the Phase 0 revision, server-side sessions were still in memory. Phase 1 below implements persistent sessions. See [Security](Security.md) and [Testing](Testing.md).

### Persistent sessions (Phase 1; pending PR verification)

Server-side bearer sessions use PostgreSQL schema 0.9.0, with only SHA-256 hashes, member ID and creation/last-use/expiry timestamps. The fixed eight-hour expiry is unchanged. Valid sessions survive app restart after the initial upgrade; logout removes one session, while block, password reset and account deletion remove every affected session. All restored sessions are cleared before use, and the deletion-journal safety gate remains required. No client/API contract change. See [Security](Security.md), [Database](Database.md) and [Testing](Testing.md).

### Concurrent account export (persistent-session follow-up)

Account export retains a consistent owner-only read snapshot while updating session last-use outside that snapshot and revalidating authorization within it. The pre-fix concurrent PostgreSQL failure and required regression are documented in [Testing](Testing.md#concurrent-account-export-persistent-session-regression). No database or API contract change.

### Admin personal-data preflight (Phase 2; pending PR verification)

The trusted operator can run a read-only aggregate check before a legacy upgrade, including all existing planner tables. A positive count or unsuccessful check blocks the upgrade procedure. No automatic migration, role change, personal-data access via the admin API or deletion is introduced. See [deployment preflight](Deployment-README.md#admin-personal-data-preflight) and [Testing](Testing.md).

### Static JavaScript quality gate (Phase 3)

The web PWA remains vanilla JavaScript, with its existing classic-script loading order and no new runtime dependencies or bundler. Pinned ESLint, the npm lockfile, editor JavaScript configuration and a mandatory CI job cover every static JS file (currently 11), including privacy and the service worker. The regression checks actual lint coverage and undefined names; npm audit checks the development dependencies. See [Testing](Testing.md#static-javascript-lint-phase-3) and [CI](CI-README.md). No database or API changes. Hosted verification is required before merge.
