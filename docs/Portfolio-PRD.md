# Portfolio 0.3.0 — confirmed requirements and acceptance
Status: release candidate source; see Testing.md and Release-Notes.md before deployment.

| # | Topic | Acceptance criterion |
|---|---|---|
| 1 | Profile & region | User edits name, email, phone, ISO country/currency; new records inherit profile currency; existing currency unchanged. |
| 2 | Family, admin & permissions | One household per deployment; initial administrator is bootstrapped (role promotion/recovery workflow pending); admin sees financial records and creates users; admin grants/revokes cross-member financial visibility and blocks non-admin login; members edit own records only; Notes/vault private. |
| 3 | Bank | Manual current balance and optional last four digits; no transaction history. |
| 4 | Stocks | Quantity, average cost, optional current price; calculated invested/current/P&L; read-only provider snapshot review. |
| 5 | Crypto | Exchange, coin, quantity, optional basis and price; calculated P&L if known; manual fallback. |
| 6 | Crypto staking | Principal, dates, reward rate/confirmed rewards/withdrawal, status; optional explicit inclusion of separately held staking; projections never included. |
| 7 | Funds | Scheme, invested, optional units and NAV; current value when known. |
| 8 | Loans | Lender/type, principal, rate/period/method, start/maturity; optional tenure, paid, actual EMI, outstanding, due; estimated calculations, date reminders. |
| 9 | Dashboard | Assets, liabilities, partial recorded net worth by currency and missing-value warning; date reminders. |
| 10 | Excel | Template with required headers; custom module/field own-data export; validate/preview/confirm rows; no vault or API credentials. Original workbook needs explicit mapping to template; no secret-bearing legacy rows imported automatically. |
| 11 | Integrations | User-managed supported provider configurations, masked encrypted credentials, status, last sync, expiry, manual fetch/reconnect. Free plans only, provider terms apply. |
| 12 | Security | Authentication, rate limit, ownership, TLS, backup, upload validation, output escaping, CVE review and test gate. |
| 13 | Notes & vault | Existing private Notes; separate client-encrypted experimental vault, master password, auto-lock, local CSV preview and encrypted export; off by default. |
| 14 | Versioning/docs | Release history, version API/UI/build, database and dependency documentation, full OpenAPI. |
| 15 | Architecture/build/testing | Modular monolith; preserve v0.2 records; dev/prod configs; platform workflows; no release before target validation. |

See [Business Rules](Business-Rules.md) for cross-cutting requirements.


## 16. Life Planner & learning (v0.4.0)

| Area | Acceptance criterion |
|---|---|
| Today & tasks | Owner-private tasks with due date, optional schedule, priority and lifecycle status; Today returns progress summary. |
| Calendar groundwork | Tasks support scheduled start/end timestamps and date filters; full week/month calendar UI is future work. |
| Topics | Members can create subject/subtopic hierarchies, categorize them and track status/target dates. |
| Goals | Members can define categorized goals, target dates and 0–100 manual progress. |
| Habits | Members can define recurring frequency and record one completion state per date; archive preserves history. |
| Learning sessions | Record topic-linked start/end timestamps and notes; report total session minutes. |
| Reports | Summarize task creation/completion and learning time over 1–365 days. |
| Privacy | Planner data is private to the authenticated member; financial family-view permission does not grant planner access. |
| Migration | Additive/idempotent schema migration; no existing finance or Notes rows are removed. |

See [Life Planner](Life-Planner.md) for endpoint contracts, data model, limitations and rollout.
