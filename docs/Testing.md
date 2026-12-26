# Portfolio 0.3.1 verification • 25 December 2026

Run `bash test/run-qa.sh` from the extracted Portfolio folder with Docker Desktop running. See [prerequisites and report locations](../test/README.md). Use synthetic data only. The separate tests/ folder preserves the earlier standalone checks. The bundled runner uses test/tests/.

## Observed results

Linux, Maven 3.9.11, OpenJDK 21 targeting Java 17, PostgreSQL 17.12 and a disposable database seeded with the supplied v0.2 fixture. The Java JAR and QA scripts ran directly outside Docker. Browser checks used Playwright 1.62.1 with headless Chromium and WebKit. The unchanged counting basis for comparison is the four suites below.

| Suite | v0.3.0 passed | v0.3.1 passed |
|---|---:|---:|
| Chromium | 26/28 | 28/28 |
| WebKit | 26/28 | 28/28 |
| API security | 9/10 | 10/10 |
| Java unit tests | 2/2 | 2/2 |
| Total | 63/68 | 68/68 |

The API suite now also checks a second pre-block token that was unused during the block. Both old sessions returned 401 after unblock. A new login succeeded. Permission updates persisted and displayed confirmation. The Bank accounts highlight passed in both browsers.

Additional passes include legacy login, entry and note migration, workbook import, formulas, Swagger, vault functions, database storage checks and restart. A PostgreSQL dump restored to a second database with identical counts for members (5), financial items (15), notes (2), connections (1) and vaults (4). OSV returned zero advisory matches for 105 resolved Maven coordinates, including test dependencies. This check covers only the versions and advisory data at scan time.

## GitHub advanced QA #1 (25 December 2026)
The uploaded evidence from commit c0aee36 confirms 16 PASS stages, 1 FAIL and
3 BLOCKED stages. PostgreSQL migration, Java 17 build, both browser UI runs,
extended API security, storage, restart and encrypted database backup/restore
passed. The resolved Maven OSV scan passed; the final image scan reported 11
HIGH and no CRITICAL findings in Ubuntu 26.04 and its bundled Pebble binary.
The separate Flutter job failed static analysis before web compilation.
See [CI-README.md](CI-README.md) for the exact findings and follow-up patch.
The original results are not evidence that the patched image passes.

## Pending before production

- Rerun hosted checks and the complete Mac Docker workflow against the patched runtime; require a passing Trivy HIGH/CRITICAL gate. The first hosted run passed GPG encrypt/decrypt; confirm again after rebuilding.
- Test live services with dedicated read-only credentials, Flutter analysis, native installers and physical devices. WebKit does not certify Safari or iOS.
- Recheck Safari with rapid scope changes and permission changes. The screenshot alone did not identify the original failed HTTP request. Record its path and status if it recurs, omitting sensitive headers.

See [previous verification](Testing-v0.3.0.md) for historical context.


## v0.4.0 Life Planner patch validation status

Added `PlannerApiTest` covering blank titles, invalid priorities/statuses and invalid date rejection before database writes. Extended the existing QA smoke test to assert the version and planner owner isolation. **Execution is pending** in the current build environment because Maven and Flutter SDK are not installed there. Run `mvn test` from `backend/`, then `flutter test` and `flutter analyze` from `flutter/`, followed by `bash test/run-qa.sh` against the disposable QA database. Do not interpret added tests as passed tests.


## v0.5.0 Life Planner verification

- Backend: `cd backend && mvn test` (includes task validation and planner API tests).
- Frontend syntax: `node --check backend/src/main/resources/static/planner.js` and `node --check backend/src/main/resources/static/app.js`.
- Database: start disposable PostgreSQL and apply `schema.sql`; verify `schema_releases` includes `0.5.0`, planner tables and recurrence/milestone indexes.
- API: authenticate, then test Today, calendar (week and month), CRUD for tasks/topics/goals/habits, recurring completion idempotency, milestone CRUD, sessions, reports, reminders and note links.
- Isolation: create a second member and verify all planner endpoints return only the authenticated member's rows; cross-owner note links and topic/goal references must be rejected.
- Browser: sign in, open Life Planner, switch all tabs, resize to mobile width, create/edit/delete a task and verify the existing Notes/finance modules remain available.
- Flutter: `cd flutter && flutter analyze && flutter test`; run on macOS and an Android emulator/device.
- Release: run the full QA script against a disposable deployment; do not use production family data for destructive tests.

Execution results must be recorded in the release checklist; commands listed here are test instructions, not a claim that each environment-specific test was executed in patch preparation.
