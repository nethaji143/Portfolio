# Portfolio documentation index

The root [`README.md`](../README.md) is the project overview (quick start, configuration, operations and testing). This page is the authoritative documentation index. All paths below are relative to the repository root.

## Start here

| Document | Purpose |
|---|---|
| [README.md](../README.md) | Project overview, quick start, environment variables, operations and testing |
| [Business Rules](Business-Rules.md) | **Single source of truth** for cross-cutting business rules; mandatory reading before implementation |
| [Development Standards](Development-Standards.md) | Engineering conventions, ownership/security, schema, API, UI, testing and AI-agent constraints |
| [Feature Development Guide](Feature-Development-Guide.md) | Required 15-step feature workflow and AI-agent constraints |
| [PRD](Portfolio-PRD.md) | Product requirements, acceptance criteria, implementation status and release history |
| [User Guide](User-Guide.md) | Screen-by-screen usage walkthrough |

## Modules and design

| Document | Purpose |
|---|---|
| [Architecture](Architecture.md) | Modular monolith, module ownership, request flow, regional settings and deployment model |
| [Life Planner](Life-Planner.md) | Integrated planner features, unified workspace state API, legacy planner API contract, privacy and limitations |
| [UI Design](UI-Design.md) | Unified Life-style design specification; static mockup at [`mockups/life-ui-sample.html`](mockups/life-ui-sample.html) |
| [Cross-platform UI plan](UI-UX-Cross-Platform-Plan.md) | Phased UI/UX plan for web and Flutter, and the phases still remaining |
| [Database](Database.md) | PostgreSQL tables, relationships, constraints, indexes and additive schema releases through `0.6.0` |
| [Financial Formulas](Financial-Formulas.md) | Calculation definitions, rounding assumptions and reminders |
| [Password Vault](Password-Vault.md) | Experimental client-side encrypted vault status, cryptography, API and limitations |

## APIs, integration and security

| Document | Purpose |
|---|---|
| [Swagger](Swagger.md) | Swagger UI/OpenAPI locations, endpoint inventory, auth and status codes |
| [API Integration](API-Integration.md) | Fixed provider adapters (Zerodha, Binance, CoinGecko), configuration and limitations |
| [Security](Security.md) | Authentication, authorization, encryption, headers, uploads, audit and release gates |

## Build, deployment and operations

| Document | Purpose |
|---|---|
| [Environment setup](ENV_SETUP.md) | Gmail SMTP, OTP and Google OAuth configuration |
| [Deployment](Deployment-README.md) | Development/production Compose deployment, upgrades, ports, DBeaver and operations |
| [Build](Build-README.md) | Backend/Docker build, PWA deployment and Flutter platform build workflows |
| [Backup and Recovery](Backup-and-Recovery.md) | Encrypted backups, restore validation, rollback and key handling |
| [Scripts README](../scripts/README.md) | Deployment, stop, backup and restore script usage and overrides |
| [Git Workflow](Git.md) | Repository publication and safe update workflow |

## Testing and dependencies

| Document | Purpose |
|---|---|
| [Testing](Testing.md) | Consolidated verification results, historical evidence, commands and pending release gates |
| [CI](CI-README.md) | Current GitHub workflows, automated scope, manual checks and release checklist |
| [Test README](../test/README.md) | Isolated QA runner prerequisites, stages, results and manual checks |
| [Third-Party Dependencies](Third-Party-Dependencies.md) | Declared components, versions, uses and licenses |

## Mermaid diagrams

| Diagram | Source |
|---|---|
| Application architecture and module relationships | [`diagrams/portfolio-architecture.mmd`](diagrams/portfolio-architecture.mmd) |
| Core database ownership model | [`diagrams/portfolio-core-data-model.mmd`](diagrams/portfolio-core-data-model.mmd) |
| API request flow | [`diagrams/api.mmd`](diagrams/api.mmd) |
| Unified web/navigation structure | [`diagrams/navigation.mmd`](diagrams/navigation.mmd) |
| Docker Compose deployment | [`diagrams/portfolio-docker-deployment.mmd`](diagrams/portfolio-docker-deployment.mmd) |
| Integrated Life Planner | [`diagrams/portfolio-life-planner.mmd`](diagrams/portfolio-life-planner.mmd) |

## Key repository files

| Path | Purpose |
|---|---|
| `.env.example` | Environment variable template with placeholders only |
| `compose.yaml`, `compose.override.yaml`, `compose.prod.yaml` | Base, development and production Compose configurations |
| `backend/Dockerfile`, `backend/.dockerignore`, `backend/pom.xml` | Backend image, Docker context exclusions and Maven build |
| `backend/src/main/java/com/family/portfolio/` | Root `PortfolioApplication`; `config/`, `shared/`, `account/`, `profile/`, `finance/`, `notes/`, `planner/`, `vault/`, `integrations/` and `workbooks/` feature packages |
| `backend/src/main/resources/application.properties` | Runtime configuration defaults |
| `backend/src/main/resources/schema.sql` | Authoritative additive PostgreSQL DDL |
| `backend/src/main/resources/static/` | Unified web/PWA shell, styles, scripts, manifest and icons |
| `backend/src/test/java/com/family/portfolio/` | JUnit tests in `finance/FinanceMathTest` and `planner/{PlannerApiTest,PlannerStateApiTest}` |
| `flutter/` | Flutter client (`pubspec.yaml`, `pubspec.lock`, `.metadata`, feature-first `lib/`, `test/`, and committed `android/`, `ios/`, `macos/`, `windows/`, `web/` runners) |
| `scripts/` | Deployment, stop, encrypted backup/restore and Windows packaging scripts |
| `test/` | Isolated QA runner, QA Compose file, `fixtures/`, browser/API/vault scripts and `browser-smoke.cjs` |
| `.github/workflows/` | Basic CI and Advanced QA workflows |

## Historical and removed documents

The documentation set is consolidated: version-specific patch-instruction files, standalone changelogs/release notes and the old v0.3.0 test report were removed after their useful scope, history and verification evidence was migrated into the PRD, Testing guide and current module documents. Do not recreate parallel competing rule, release-note or patch-instruction files.
