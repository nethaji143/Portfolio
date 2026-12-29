# Feature Development Guide

Use this 15-step workflow for every feature, bug fix, schema change or behavior change in Portfolio. It applies to human contributors and AI agents. Read [Business-Rules.md](Business-Rules.md) and [Development-Standards.md](Development-Standards.md) first; they are mandatory inputs to this workflow.

## Required 15-step workflow

Follow the steps in order.

1. **Read the product requirements.** Read [Portfolio-PRD.md](Portfolio-PRD.md) and the affected module documents. Write down the user problem, acceptance criteria, what is out of scope and whether the result is **implemented**, **partial**, **experimental** or **planned**.
2. **Read the business rules.** Read [Business-Rules.md](Business-Rules.md).
3. **Read the development standards.** Read [Development-Standards.md](Development-Standards.md).
4. **Inspect the architecture and reusable components.** Read [Architecture.md](Architecture.md) and the current source. Reuse existing services and helpers (for example `Accounts` for authentication and audit, `FinanceMath` for calculations, `life-core.js` for web screens) instead of copying logic.
5. **Identify what is affected.** List the modules, API routes, database tables and integrations that the change touches, and who owns each record.
6. **Confirm no business rule is broken.** Check the design against every rule, including ownership, family visibility, currency and validation.
7. **Get product-owner approval for any rule change.** If the change conflicts with a rule or needs a new one, stop and wait for explicit approval. Then update [Business-Rules.md](Business-Rules.md) as part of the same change.
8. **Implement with the established patterns.** Backend: server-side authorization and validation, decimal calculations, parameterized JDBC, safe error messages, `@Operation`/`@Tag` metadata. Web: follow [UI-Design.md](UI-Design.md), add text as text (`h()`), keep the CSP-compatible script structure. Flutter (`flutter/lib/`): keep it aligned with the same API contracts.
9. **Add database migrations when the schema changes.** Make additive, idempotent changes in `backend/src/main/resources/schema.sql` and record the release in `schema_releases`. Avoid destructive changes and state the backup and upgrade steps.
10. **Add unit, integration and regression tests.** JUnit tests in `backend/src/test/java/`, and API, browser or vault checks in `test/`. Use synthetic data and include failure cases.
11. **Update API documentation.** Update the Spring annotations and [Swagger.md](Swagger.md).
12. **Update feature and user documentation.** Update [User-Guide.md](User-Guide.md), the module document, [Database.md](Database.md), [Testing.md](Testing.md) and any diagram under `docs/diagrams/` whose subject changed.
13. **Validate backward compatibility and security.** Check that existing data and clients still work, that one member cannot reach another member's data, and that no secret is added to the repository or logs.
14. **Run the build and test commands.** As applicable: `cd backend && mvn -B test`; `cd flutter && flutter pub get && flutter analyze && flutter test`; `node --check` on changed JavaScript; `QA_SOURCE="$PWD" node test/vault-unit.cjs`; `docker compose config -q`; `bash -n scripts/*.sh`; and `bash test/run-qa.sh` for runtime or release changes.
15. **Report what changed and what actually passed.** List the changed files, behaviour and migrations, the commands run with their results, and everything that was blocked or not run. Never present an unexecuted check as passed.

## AI-agent constraints

In addition to [Development-Standards.md](Development-Standards.md):

- **Do not invent requirements, bypass authorization, duplicate existing business logic or change shared behaviour without approval.**
- **Follow the governing docs first.** Do not invent business rules inside code, tests or a separate document; update [Business-Rules.md](Business-Rules.md) only when the requested change alters a rule.
- **Inspect before editing.** Read the authoritative source/schema/config instead of guessing API paths, table columns, version numbers, environment variables or test status.
- **Do not expand scope silently.** For a documentation-only request, change documentation/diagram files only; do not modify application source, Compose files, scripts or tests.
- **Protect secrets and personal data.** Never read `.env` contents into outputs, commit credentials, print tokens/keys, use real family data in tests or include personal exports in docs.
- **Preserve existing work and diagrams.** Do not delete unrelated files, overwrite unrelated changes, remove valid business rules or replace Mermaid diagrams unnecessarily.
- **Be truthful about validation.** Only report commands you actually ran and results you actually observed. List blocked or unexecuted checks explicitly; never fabricate hashes, line numbers, coverage, scan results or passing statuses.
- **Keep docs consolidated.** Fix links and stale references; do not create competing business-rule documents, standalone changelogs or version-specific patch-instruction files.
- **Leave a clean, reviewable diff.** Check `git diff --check`, confirm no secrets/artifacts are included and ensure deleted files are intentional and superseded.
