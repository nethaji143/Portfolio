# Portfolio — supporting documentation & file inventory

> The root [`README.md`](../README.md) is the main project document (overview, quick start, configuration, operations, testing). Everything in `docs/` is a supporting configuration/reference document. All paths below are relative to the project root.

| Path | Purpose |
|---|---|
| `test/` | Bundled QA runner, fixtures, browser checks, API and dependency tests |
| `docs/Git.md` | Private repository creation and main branch verification |
| `.github/workflows/portfolio-ci.yml` | Existing basic CI (configured in GitHub) |
| `.github/workflows/portfolio-advanced-ci.yml` | Advanced QA pipeline |
| `docs/CI-README.md` | Automated verification guide and release checklist |
| `.env.example` | Environment variable template (no live secrets) |
| `.gitignore` | Ignore secrets and build outputs |
| `CHANGELOG.md` | Release history |
| `README.md` | Main start and navigation guide |
| `backend/.dockerignore` | Excludes `target`, IDE and log files from the Docker build context |
| `backend/Dockerfile` | Maven build and Java 17 runtime |
| `backend/pom.xml` | Backend build and dependencies |
| `backend/src/main/java/com/family/portfolio/FinanceApi.java` | Java backend: FinanceApi |
| `backend/src/main/java/com/family/portfolio/FinanceMath.java` | Java backend: FinanceMath |
| `backend/src/main/java/com/family/portfolio/FinanceService.java` | Java backend: FinanceService |
| `backend/src/main/java/com/family/portfolio/IntegrationApi.java` | Java backend: IntegrationApi |
| `backend/src/main/java/com/family/portfolio/NotesApi.java` | Java backend: NotesApi and planner-note links |
| `backend/src/main/java/com/family/portfolio/PlannerApi.java` | Java backend: Life Planner API |
| `backend/src/main/java/com/family/portfolio/PlannerStateApi.java` | Java backend: owner-private unified planner document state |
| `backend/src/main/java/com/family/portfolio/PortfolioApi.java` | Java backend: PortfolioApi |
| `backend/src/main/java/com/family/portfolio/PortfolioApplication.java` | Java backend: PortfolioApplication |
| `backend/src/main/java/com/family/portfolio/ProfileApi.java` | Java backend: ProfileApi |
| `backend/src/main/java/com/family/portfolio/SecurityConfig.java` | Java backend: SecurityConfig |
| `backend/src/main/java/com/family/portfolio/VaultApi.java` | Java backend: VaultApi |
| `backend/src/main/java/com/family/portfolio/WorkbookApi.java` | Java backend: WorkbookApi |
| `backend/src/main/resources/application.properties` | Application configuration |
| `backend/src/main/resources/schema.sql` | Versioned additive database DDL |
| `backend/src/main/resources/static/index.html` | Web/PWA unified shell: login, pill navigation, dialogs and script loading |
| `backend/src/main/resources/static/icons/portfolio-180.png` | Original application icon |
| `backend/src/main/resources/static/icons/portfolio-192.png` | Original application icon |
| `backend/src/main/resources/static/icons/portfolio-512.png` | Original application icon |
| `backend/src/main/resources/static/install.js` | Web/PWA asset: install button and service worker registration |
| `backend/src/main/resources/static/life.css` | Web/PWA unified Life-style theme, components, responsive and dark mode |
| `backend/src/main/resources/static/life-core.js` | Web/PWA shared helpers, translations, planner data model and storage |
| `backend/src/main/resources/static/life-views.js` | Web/PWA Plan, Wellbeing, Money monthly and merged Notebook views |
| `backend/src/main/resources/static/portfolio-views.js` | Web/PWA finance overview/modules, legacy records, family, profile, workbook and connection views |
| `backend/src/main/resources/static/study-views.js` | Web/PWA Study & reports tabs using legacy planner APIs |
| `backend/src/main/resources/static/life-app.js` | Web/PWA shell routing, authentication, onboarding, settings and reminders |
| `backend/src/main/resources/static/life.html` | Web/PWA redirect to `/#today` for old bookmarks and links |
| `backend/src/main/resources/static/vault.js` | Web/PWA client-side encrypted password vault |
| `backend/src/main/resources/static/portfolio-worker.js` | Web/PWA service worker for app-shell navigation |
| `backend/src/main/resources/static/portfolio.webmanifest` | Web/PWA install manifest |
| `backend/src/test/java/com/family/portfolio/FinanceMathTest.java` | JUnit formula test |
| `backend/src/test/java/com/family/portfolio/PlannerApiTest.java` | JUnit Life Planner API validation tests |
| `backend/src/test/java/com/family/portfolio/PlannerStateApiTest.java` | JUnit unified planner state version/validation/conflict tests |
| `docs/UI-Design.md` | Unified Life-style UI design specification |
| `docs/mockups/life-ui-sample.html` | Static visual mockup of the unified UI |
| `compose.override.yaml` | Development loopback database port |
| `compose.prod.yaml` | Production Swagger override |
| `compose.yaml` | Base services; app and internal PostgreSQL |
| `docs/API-Integration.md` | Detailed guide: API Integration |
| `docs/Architecture.md` | Detailed guide: Architecture |
| `docs/Backup-and-Recovery.md` | Detailed guide: Backup and Recovery |
| `docs/Build-README.md` | Detailed guide: Build README |
| `docs/Business-Rules.md` | Detailed guide: Business Rules |
| `docs/Database.md` | Detailed guide: Database |
| `docs/Deployment-README.md` | Detailed guide: Deployment README |
| `docs/Financial-Formulas.md` | Detailed guide: Financial Formulas |
| `docs/Password-Vault.md` | Detailed guide: Password Vault |
| `docs/Portfolio-PRD.md` | Detailed guide: Portfolio PRD |
| `docs/README.md` | Detailed guide: README |
| `docs/Release-Notes.md` | Detailed guide: Release Notes |
| `docs/Security.md` | Detailed guide: Security |
| `docs/Swagger.md` | Detailed guide: Swagger |
| `docs/Testing.md` | Detailed guide: Testing |
| `docs/Third-Party-Dependencies.md` | Detailed guide: Third Party Dependencies |
| `docs/User-Guide.md` | Detailed guide: User Guide |
| `flutter/lib/main.dart` | Flutter source |
| `flutter/pubspec.yaml` | Flutter dependencies and version |
| `scripts/backup.sh` | Encrypted DB backup |
| `scripts/build-windows.ps1` | Windows desktop and Store packaging |
| `scripts/restore.sh` | Explicitly authorized encrypted DB restore |
| `scripts/run.sh` | Fresh deploy: rebuild image, replace old project containers, start and verify |
| `scripts/stop.sh` | Stop project containers while preserving volumes |
| `scripts/README.md` | Operations scripts usage and environment overrides |
| `tests/browser-smoke.cjs` | Standalone Playwright smoke test for the unified web UI |
| `test/tests/ui.cjs` | Full Chromium/WebKit UI test suite used by the QA runner |
| `tests/fixtures/v0.2-dummy-rows.sql` | Synthetic migration test data only |
| `tests/fixtures/v0.2-schema.sql` | Original DDL for migration regression |
| `tests/smoke.py` | Disposable REST smoke tests |


## Related diagrams

[Diagram index](diagrams/README.md).


- [Life Planner](Life-Planner.md) — feature scope, workflows, API contract, recurrence and privacy.
