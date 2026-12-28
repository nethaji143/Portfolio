# Feature Development Guide

Use this 15-step workflow for every feature, bug fix, schema change or behavior change in Portfolio. It applies to human contributors and AI agents. Read [Business-Rules.md](Business-Rules.md) and [Development-Standards.md](Development-Standards.md) first; they are mandatory inputs to this workflow.

## Required 15-step workflow

1. **Read the governing rules and relevant docs.** Review [Business-Rules.md](Business-Rules.md), [Development-Standards.md](Development-Standards.md) and the affected module documents (for example [Architecture.md](Architecture.md), [Database.md](Database.md), [Swagger.md](Swagger.md), [Life-Planner.md](Life-Planner.md), [UI-Design.md](UI-Design.md), [Security.md](Security.md) and [Testing.md](Testing.md)).
2. **Define scope and status.** Write down the user problem, acceptance criteria, out-of-scope items and whether the result is **implemented**, **partial**, **experimental** or **planned**. Check it against [Portfolio-PRD.md](Portfolio-PRD.md) and avoid duplicating or contradicting existing rules.
3. **Inspect the actual implementation.** Read the relevant Java controllers/services, `schema.sql`, static web files, Flutter source, Compose configuration, scripts and tests before designing changes. Confirm current behavior instead of relying on stale docs.
4. **Design ownership, permissions and business logic.** Determine which member owns each record, whether admin/family visibility applies (finance only by default), which validation rules apply and which calculations must happen on the Java backend using decimal arithmetic.
5. **Design the data/migration change.** Keep changes additive and backward compatible in `backend/src/main/resources/schema.sql`; add indexes/constraints as needed and record any schema increment in `schema_releases`. Define backup/upgrade implications and avoid destructive migrations.
6. **Design the API contract.** Specify method, path, request/response fields, validation, status codes, owner checks and optimistic concurrency where relevant. Add or update Spring annotations (`@Operation`, `@Tag`) so generated OpenAPI stays accurate.
7. **Implement backend behavior.** Add validation, authorization, calculations and persistence in the appropriate controller/service/API class. Keep errors safe (no stack traces/SQL/secrets), use parameterized JDBC and preserve existing contracts.
8. **Implement web/PWA UI.** Use the unified shell in `backend/src/main/resources/static/` and the shared `life-core.js` helpers/`life.css` tokens. Keep dynamic text safe, keep the CSP-compatible script structure, and follow [UI-Design.md](UI-Design.md).
9. **Update Flutter and other clients when applicable.** Keep the feature-first Flutter modules under `flutter/lib/` aligned with API contracts; committed platform runners live under `flutter/{android,ios,macos,windows,web}/`, and advanced workflows open in the web client. Validate each platform independently where its toolchain is available, and do not claim native platform builds or signing unless executed.
10. **Handle security, privacy and configuration.** Enforce server-side authorization, protect secrets, keep `.env`/keys/backups out of git, document new environment variables safely and verify development/production Compose behavior for deployment changes.
11. **Add or update automated tests.** Add JUnit tests for backend logic/validation, API smoke/security checks and browser/vault checks as relevant under `test/` (scripts at top level, fixtures in `test/fixtures/`). Use synthetic data only and make failure cases explicit.
12. **Update documentation and diagrams.** Update all affected docs (including [Business-Rules.md](Business-Rules.md) if rules change, API/Swagger, Database, UI, Life Planner, Security, Deployment, Testing and the docs index). Update Mermaid diagrams under `docs/diagrams/` only where implementation changed, preserving existing valid diagrams and links.
13. **Run focused verification.** Run backend tests (`cd backend && mvn -B test`), Flutter checks where changing the client (`cd flutter && flutter pub get && flutter analyze && flutter test`), syntax checks (`node --check` on changed static JS), vault checks (`QA_SOURCE="$PWD" node test/vault-unit.cjs` when relevant), and Compose/script checks (`docker compose ... config -q`, `bash -n scripts/*.sh`) as applicable.
14. **Run and record full validation.** Execute `bash test/run-qa.sh` in an isolated disposable environment when the change affects runtime behavior or release readiness. Review the generated report and record exact observed results, failures and blocked/manual checks in [Testing.md](Testing.md). Never treat unexecuted checks as passed.
15. **Review and release safely.** Review `git status`/`git diff` for scope, secrets, generated artifacts and unintended deletions; update version/release history and migration notes per the business rules; verify links and diagrams; commit only intended files. Back up before an upgrade and never use `docker compose down -v` on data you want to keep.

## AI-agent constraints

In addition to [Development-Standards.md](Development-Standards.md):

- **Follow the governing docs first.** Do not invent business rules inside code, tests or a separate document; update [Business-Rules.md](Business-Rules.md) only when the requested change alters a rule.
- **Inspect before editing.** Read the authoritative source/schema/config instead of guessing API paths, table columns, version numbers, environment variables or test status.
- **Do not expand scope silently.** For a documentation-only request, change documentation/diagram files only; do not modify application source, Compose files, scripts or tests.
- **Protect secrets and personal data.** Never read `.env` contents into outputs, commit credentials, print tokens/keys, use real family data in tests or include personal exports in docs.
- **Preserve existing work and diagrams.** Do not delete unrelated files, overwrite unrelated changes, remove valid business rules or replace Mermaid diagrams unnecessarily.
- **Be truthful about validation.** Only report commands you actually ran and results you actually observed. List blocked or unexecuted checks explicitly; never fabricate hashes, line numbers, coverage, scan results or passing statuses.
- **Keep docs consolidated.** Fix links and stale references; do not create competing business-rule documents, standalone changelogs or version-specific patch-instruction files.
- **Leave a clean, reviewable diff.** Check `git diff --check`, confirm no secrets/artifacts are included and ensure deleted files are intentional and superseded.
