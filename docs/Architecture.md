# Architecture
A modular monolith: one Spring Boot 4.2.1 service (Java 17 target), one PostgreSQL 17 database, common REST API, static web/PWA and Flutter clients. No country microservices. One household per deployment; isolated deployments for unrelated families.

- Core: PortfolioApi (login, legacy records, membership), ProfileApi (profile, permission and audit).
- Finance: FinanceService defines module schemas/validation, FinanceMath uses BigDecimal; FinanceApi handles CRUD, calculations, reporting and reminders.
- Regional: ISO country and ISO currency on member profile; each row copies current currency at creation. India and UAE use the same code; FX conversion and local regulatory tax rules are not implemented.
- Reporting: WorkbookApi uses POI and server-side short-lived previews; all exports owner-scoped.
- Integration: IntegrationApi uses fixed official endpoints and encrypted user credentials. No arbitrary URLs, trades, payments or withdrawal.
- Notes: NotesApi remains owner-scoped. VaultApi stores only versioned encrypted envelopes from browser.
- Web: one Life-styled single-page shell (`index.html`, `life.css`, `life-core.js`, `life-views.js`, `portfolio-views.js`, `study-views.js`, `life-app.js`) uses the same finance field metadata as Flutter. Vault uses Web Crypto in secure contexts; no private API response caching by the service worker. `/life.html` redirects to `/#today`.
- Deployment: Compose database/app network; localhost binding for app. Dev override adds database localhost mapping. Production explicit override disables Swagger and leaves DB private.

Data boundaries are enforced on backend, not only UI. Admin can view other family finances but cannot edit them or access their Notes/vault/connection data. Family sharing flag belongs to viewing member; blocked members cannot authenticate. The application operator/database owner can access non-vault data; a malicious server can deliver modified client code. No claim of protection from a compromised server.


## Related diagrams

[Application architecture](diagrams/architecture.mmd) and [navigation](diagrams/navigation.mmd). Life Planner is part of the same Portfolio application, not a separate service.
