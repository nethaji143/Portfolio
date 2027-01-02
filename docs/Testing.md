# Testing and verification

This document consolidates executed verification evidence, reproducible test instructions, historical results and pending release gates. Commands below are instructions unless a dated execution section explicitly reports a result. Use synthetic data only and keep testing isolated from real family data. See [test/README.md](../test/README.md) for the isolated QA runner.

## Current verification summary

29 December 2026, unreleased private workspace changes. Maven ran 16 tests. Chromium ran 29 UI checks plus the separate registration and sharing scenario against a temporary PostgreSQL 17 database and loopback SMTP. The migration smoke and extended API checks passed. Dart analysis was clean and the Flutter sign-in widget test passed. This run did not exercise Google credentials, an external mailbox, production upgrades, native device builds or store signing.

### WebKit deep-link failure investigation — 1 January 2027

- Main `4f20e217ff9537b6fd71313530a78ddb79502836`, Advanced QA [run 53138266726](https://github.com/nethaji143/Portfolio/actions/runs/53138266726): Chromium passed 38/38. WebKit passed 30/38; the first failure was the 12-second wait for `#primaryNav button[aria-current="page"]` on the next phone deep link (`#today`, 390px) after `#overview` succeeded. Its screenshot shows the sign-in screen; seven later failures followed. The original artifact does not establish why authentication was lost.
- Isolated reproduction against the same frontend and synthetic responses: 162 document navigations (three sweeps) passed. Local WebKit 26.5 / Playwright 1.62.1 with Java 21 and PostgreSQL 17 compiled from the exact main source: backend smoke and all 54 desktop/phone deep links passed, as did the Hindi and Spanish 320px route checks. The browser suite was 37/38; the workbook test was blocked by the missing local `QA_PRIVATE` variable. Chromium could not launch locally because its executable was unavailable. Maven test execution was blocked by Surefire dependency resolution. These are not replacements for the original Docker CI run.
- The browser route test now captures bounded, fixed-label API statuses and request failures plus boolean session/storage/UI state before the sweep, after render and on failure. On failure it reports them and rethrows the original assertion. No token value, headers, response body, query string, record IDs or personal data are recorded. No retries, waits, test expectations, application code or security settings were changed. Use the next QA artifact to determine the root cause before making a production-code fix. A passing run alone does not establish that the original issue is fixed.

### Session startup recovery — 2 January 2027 (Phase 0)

- New mandatory Chromium and WebKit stages, `test/session-recovery.cjs`, exercise the actual browser scripts with a synthetic intercepted API. A successful dummy sign-in is followed by a full reload; injected network failure or HTTP 500/503 must retain the same token, show a localized Retry and Sign out screen (320px), hide private data and keep the deep link. Retry makes a fresh authenticated read, not a duplicate login or write. A current-session 401 still clears the token; explicit sign-out clears local state even if its server request fails.
- Red/green evidence locally against main `354f0d61f0ee2fa788cfb0bcd5d5bc5cfb3a4587` and the Phase 0 working tree: before the fix, both Chromium 156.0.8078.159 and WebKit 26.5 (Playwright 1.62.1) had 1 pass and 5 failures, all five with `Startup failure discarded the existing session token`. The initial 401 test passed. After the fix, each browser passed all six cases. Tests use real browser engines and the actual static app; HTTP responses and sign-in are simulated, not a live outage or provider test. The existing full Docker UI suite remains mandatory and is not replaced by these focused tests.
- The intermittent historical WebKit failure has not been causally linked to the reproduced startup defect. At that Phase 0 revision, server sessions were still in memory; the separate Phase 1 migration changes this behavior.

## Historical verification before the access changes

**Status:** release candidate. Automated checks listed below have passed in earlier local/QA runs, but final hosted CI, live provider, native platform/device and independent security/vault review gates remain. Never treat an unexecuted or blocked check as passed.

### iOS simulator smoke verification — 29 December 2026

Executed locally against the running development backend through its temporary HTTPS Cloudflare tunnel, using the existing local admin account (not synthetic QA data; no records were edited and the session was signed out at the end):

- Environment: macOS, Flutter 3.50.1 / Dart 3.14.0, Xcode 27.3 (27C47), iPhone 18 Pro simulator (iOS 27.3).
- `flutter analyze` passed with no issues; `flutter test` passed 1/1.
- `flutter test integration_test/ios_app_test.dart -d <simulator-id>` passed 1/1. It verified the branding/login screen, HTTPS sign-in against the backend, the home screen (`NET WORTH` and `Quick add`), opening and returning from Plan, Money and Notes, the More sheet showing `Family & members` and `Sign out`, and sign-out returning to the login screen.
- The integration test accepts `TEST_SERVER_URL`, `TEST_USER` and `TEST_PASSWORD` via `--dart-define`; pass the server URL **without** `/api`.
- `flutter build ios --simulator` also succeeded and produced `flutter/build/ios/iphonesimulator/Runner.app`.
- Not run: physical iPhone install, signed IPA/TestFlight/App Store build, or offline/network-failure scenarios on iOS. A physical device still requires Apple code signing.

### Phone header, fonts and finance card verification — 29 December 2026

Checked in Chromium against a stand-in API with sample data, not the Java backend or a physical phone:

- All web routes opened at desktop width and at 390px (light and dark) without page errors, console errors or horizontal overflow, and the self-hosted fonts loaded.
- The phone `⚙` menu (dark mode, language, settings, sign out, outside tap, Escape) passed at 320px and 390px; the desktop header passed at 1440px.
- `node --check` on static and test scripts, `test/vault-unit.cjs` and relative documentation links passed.
- Not run: Maven build and tests, Docker, Flutter, `test/ui.cjs`, `bash test/run-qa.sh` and real-device checks.

### Folder-structure migration verification — 28 December 2026

Executed locally on macOS (Apple Silicon, Flutter 3.50.1 / Dart 3.14.0, Xcode 27.3, Docker Desktop) against a working tree based on `0344ffeb3667a73531b1e9872e0f32cd743ae198`:

- Backend: `mvn -B clean verify` in a temporary copy mounted into `maven:3.9-eclipse-temurin-17` passed **15/15** tests (`FinanceMathTest` 2, `PlannerApiTest` 4, `PlannerStateApiTest` 9) and produced `target/portfolio-0.5.0.jar` (`BUILD SUCCESS`).
- Flutter static/test checks: `flutter pub get` (committed `pubspec.lock` generated), `flutter analyze` (no issues) and `flutter test` (1/1 widget test passed) passed on the restructured feature-first source.
- Flutter builds: `flutter build web --release --dart-define=PORTFOLIO_URL=https://portfolio.example.invalid` built `build/web` (`index.html`, `main.dart.js`); `flutter build macos --release` built `build/macos/Build/Products/Release/family_portfolio.app` (44.3 MB, local unsigned build); `flutter build ios --release --no-codesign` built `build/ios/iphoneos/Runner.app` (17.1 MB; manual codesigning still required for a device/IPA). `flutter build apk --release` was attempted twice and failed before compilation while the Gradle wrapper downloaded `gradle-9.5.0-all.zip` (`java.net.ConnectException: Operation timed out`); no APK was produced. Windows builds require an x64 Windows host with Visual Studio and were not executed here; Linux is not a committed runner.
- QA scripts/config: `bash -n scripts/*.sh test/run-qa.sh` passed; `node --check` passed for all `test/*.cjs` and static scripts; `python3 -m py_compile test/*.py` passed; `QA_SOURCE="$PWD" node test/vault-unit.cjs` passed all vault checks; `docker compose ... config -q` passed for dev, production and QA Compose combinations; `git diff --check` passed; all 211 relative Markdown links resolved; all six Mermaid diagrams rendered successfully with `@mermaid-js/mermaid-cli`.
- Isolated QA runner: `QA_HEADLESS=1 QA_PORT=18080 bash test/run-qa.sh "$PWD"` completed with **17 PASS, 0 FAIL, 4 BLOCKED**. Passing stages covered isolated PostgreSQL start, synthetic v0.2 seed/migration, Docker Maven build and unit tests, QA app start, backend smoke, vault crypto/CSV, Chromium and WebKit browser installs plus UI suites, extended API security/access control, PostgreSQL storage assertions, restart token invalidation/persistence, backup/restore to a second QA database, OSV resolved Maven dependency scan, Flutter dependency resolution/static analysis on an isolated copy of the committed project, and disposable cleanup. The four blocked stages were encrypted backup (GPG not installed), container scan (Trivy not installed), live provider integration (separate credentials not supplied) and native Flutter installer/device tests (platform SDKs/devices). The runner exited `1` because blocked stages are not treated as success; no stage failed.
- Protected files (`docs/Business-Rules.md`, `backend/src/main/resources/schema.sql`, `application.properties`, `static/`, Dockerfile, Compose files, `pom.xml`) were unchanged relative to the base commit.

### Unified Life workspace verification — 27 December 2026

Executed in the development environment on macOS with Docker Desktop, PostgreSQL 17 and a local Playwright Chromium browser:

- Syntax: `node --check` passed for `life-core.js`, `life-views.js`, `portfolio-views.js`, `study-views.js`, `life-app.js`, `vault.js`, `test/browser-smoke.cjs` and `test/ui.cjs`.
- Backend unit tests: `mvn -B package` in the Java 17/Maven container passed **15/15** tests, including 9 `PlannerStateApiTest` cases for empty reads, saved reads, invalid data, negative version, 4 MB limit, first save, update versioning and conflict handling.
- Vault functions: `QA_SOURCE="$PWD" node test/vault-unit.cjs` passed all crypto/CSV/lock checks.
- Full browser UI suite: `node test/ui.cjs chromium` passed **30/30** on the unified shell (login/pill tabs, bank CRUD and calculation, family permissions, scope switching, Notebook auto-save/search/delete, full vault lifecycle, workbook preview/import, connections, module mandatory fields, profile, dashboard, Study & reports tabs, all primary/secondary routes at desktop and phone widths, mobile overflow, logout, no JS errors).
- Standalone smoke: `test/browser-smoke.cjs` passed unified login/tabs, bank preview/save, Study & reports task/calendar, Notebook auto-save and task link, and vault encryption/lock/unlock.
- Route sweep: all primary/secondary routes rendered without JS errors or horizontal overflow at 1280px and 390px (including Study & reports tabs). Dark mode and EN/HI/ES language selection worked (translations remain partial as designed). PWA manifest and service worker registered, and `/life.html` redirected to `/#today` with no CSP console errors after removing its inline redirect script.
- Backend integration: isolated QA Maven build/unit tests passed and `test/smoke.py` passed on a fresh v0.2 fixture migration (profile/currencies, formulas, family access, notes, workbook preview/commit, vault envelope isolation, connections, Swagger). `test/extended-api.py` passed all 10 security/access-control/rate-limit checks against the development app.
- Partial full runner: `QA_PORT=18081 QA_HEADLESS=1 bash test/run-qa.sh "$PWD"` reached and passed PostgreSQL start, v0.2 seed, Docker Maven build/unit tests, app start/migration, backend smoke and vault functions, then stalled in Playwright's Chromium headless-shell download (`ECONNRESET`) until the 20-minute command timeout. The runner cleaned up its containers and saved a partial report under `test/results/portfolio-qa-20261227134742-7132/`; WebKit, extended API in the QA container, storage assertions, restart and backup/restore stages did not run in that pass.

### Docker operations verification — 27 December 2026

- `bash -n` passed for `scripts/run.sh`, `scripts/stop.sh`, `scripts/backup.sh` and `scripts/restore.sh`; all shell scripts are executable.
- `docker compose config -q` passed for `compose.yaml` + `compose.override.yaml`, `compose.yaml` + `compose.prod.yaml`, and `test/compose.qa.yaml`; the production config keeps PostgreSQL unpublished and disables Swagger.
- Placeholder guard: `bash scripts/run.sh` exited `2` before any Docker change when the `.env` values contained `REPLACE_WITH`.
- Live isolated test (`ENV_FILE=<temp env> COMPOSE_PROJECT_NAME=portfolio-ops-test PORTFOLIO_APP_PORT=18082 PORTFOLIO_DB_PORT=15432 bash scripts/run.sh`): fresh `--pull --no-cache` image build, app/database healthy, `/api/version` returned `{"version":"0.5.0"}`.
- `bash scripts/stop.sh` with the same overrides stopped both containers with exit `0` and preserved the project volume.
- Second `bash scripts/run.sh` removed the old project containers/network, recreated them on the same preserved volume, and returned healthy again on `/api/version`.
- Test project, temporary env file, containers and disposable volume were removed afterwards; the pre-existing `portfolio-app-1`/`portfolio-db-1` containers were not touched.

## Automated verification suites

| Suite | Location | Scope |
|---|---|---|
| Backend JUnit | `backend/src/test/java/com/family/portfolio/` | FinanceMath, Planner API validation, planner state API |
| Isolated QA runner | `test/run-qa.sh` | Disposable Compose project, v0.2 migration, Maven build/tests, app/API smoke, vault functions, Chromium/WebKit UI, extended API security, DB storage assertions, restart, backup/restore, OSV, optional GPG/Trivy/Flutter |
| API smoke/security | `test/smoke.py`, `test/extended-api.py`, `test/restart-check.py` | Migration, formulas, workbooks, Swagger, ownership/permissions, blocked tokens, rate limits, restart persistence |
| Browser UI | `test/ui.cjs` | Unified shell interactions and routes |
| Vault | `test/vault-unit.cjs` | PBKDF2/AES-GCM envelope, CSV parsing, lock behavior |
| Static JavaScript lint | `eslint.config.mjs`, `test/static-lint.cjs` | Every static script, undefined-name probes, classic-script/worker global scope and locked tooling audit |
| Standalone browser smoke | `test/browser-smoke.cjs` | Earlier standalone browser smoke checks preserved for compatibility; backend smoke is `test/smoke.py` above |

### Commands

```bash
# Backend unit tests (Java 17 + Maven) or via Docker if Maven is absent
cd backend && mvn -B test

# Vault crypto/CSV checks
QA_SOURCE="$PWD" node test/vault-unit.cjs

# Flutter static analysis, widget tests and iOS simulator smoke test
# (set TEST_SERVER_URL to the HTTPS server root without /api)
cd flutter
flutter analyze
flutter test
flutter test integration_test/ios_app_test.dart -d <simulator-id> \
  --dart-define=TEST_SERVER_URL="$TEST_SERVER_URL" \
  --dart-define=TEST_USER="$TEST_USER" \
  --dart-define=TEST_PASSWORD="$TEST_PASSWORD"

# Isolated end-to-end QA runner (from repo root or test/)
bash test/run-qa.sh "$PWD"

# Static JS checks (repository root, Node 22.13+ on 22.x or Node 24+)
npm ci --ignore-scripts --no-fund
npm run lint
npm run test:lint
npm audit --audit-level=low

# Syntax and config checks
node --check backend/src/main/resources/static/life-app.js
for script in scripts/*.sh; do bash -n "$script"; done
docker compose --env-file /dev/null -f compose.yaml -f compose.override.yaml config -q
docker compose --env-file /dev/null -f compose.yaml -f compose.prod.yaml config -q
```

The QA runner creates a uniquely named disposable project/database, generates temporary test credentials, downloads dedicated Playwright browsers, removes only its own containers/volume, and writes HTML/JSON/log evidence under `test/results/`. It never uses the normal `.env` or database. Browser tests require network access on first use.

## Historical verification evidence

### v0.3.0 release candidate — 25 December 2026

Tested with synthetic data only on a disposable PostgreSQL 17.5 database, Spring Boot 3.5.0/Tomcat 10.1.41, downloaded runtime dependencies and hosted Java 21 compiler targeting Java 17 bytecode. No real user data, provider keys or passwords were used.

| Check | Result |
|---|---|
| Compile Java application sources against runtime libraries | Passed (Java 21 compiler, source/target 17, not a full Java 17 Maven build) |
| Start v0.3 on schema created from uploaded v0.2 | Passed |
| Preserve old admin password hash, entry and personal note | Passed |
| Auth, member creation, per-owner CRUD authorization, admin cross-member read enable/revoke, blocked user | Passed in API smoke |
| Stock, crypto, staking, fund and simple loan formulas, profile currency separation, reject negative quantities/oversized tenure | Passed in API smoke |
| Excel export template, preview without mutation, wrong-user confirmation denial, one-time confirmation | Passed in API smoke |
| Private notes and vault envelope API isolation/revision conflict, masked connection metadata | Passed in API smoke (dummy envelope, not client crypto) |
| OpenAPI generated with finance and vault paths | Passed |
| JavaScript syntax, Python smoke syntax, shell script syntax, Compose YAML parse | Passed |
| Full Maven clean verify / Java 17 reproducible build | Not completed in that environment (dependency resolution limited) |
| Browser UI and AES-GCM client round trip | Blocked in that environment: Chromium executable missing; no pass claimed at that time |
| Docker Compose app/DB on Mac M5 and Ubuntu | Not run in that workspace at that time |
| Flutter analyze, signed native installers and platform testing | Not run in that workspace |
| Live external-provider requests, CVE scan, independent security/vault review, encrypted backup-restore drill | Pending |

API smoke reported: `PASS: v0.2 login, entry, and note survived additive schema upgrade.`, `PASS: profile/currencies, financial formulas, family access and blocking, private notes, workbook preview/commit, vault envelope isolation, masked connection metadata (no external provider calls).`, and `PASS: generated OpenAPI includes finance and vault routes.`.

Upgrade reproduction uses `test/fixtures/v0.2-schema.sql` and `test/fixtures/v0.2-dummy-rows.sql` in a disposable database with `PORTFOLIO_TEST_LEGACY_SEED=true` and fixture dummy credentials only. Never apply fixtures to production.

### v0.3.1 verification — 25 December 2026

Linux, Maven 3.9.11, OpenJDK 21 targeting Java 17, PostgreSQL 17.12 and a disposable database seeded with the supplied v0.2 fixture. The Java JAR and QA scripts ran directly outside Docker. Browser checks used Playwright 1.62.1 with headless Chromium and WebKit.

| Suite | v0.3.0 passed | v0.3.1 passed |
|---|---:|---:|
| Chromium | 26/28 | 28/28 |
| WebKit | 26/28 | 28/28 |
| API security | 9/10 | 10/10 |
| Java unit tests | 2/2 | 2/2 |
| Total | 63/68 | 68/68 |

The API suite also checked a second pre-block token unused during the block; both old sessions returned 401 after unblock and a new login succeeded. Permission updates persisted and displayed confirmation. Additional passes included legacy login/entry/note migration, workbook import, formulas, Swagger, vault functions, database storage checks and restart. A PostgreSQL dump restored to a second database with identical counts for members (5), financial items (15), notes (2), connections (1) and vaults (4). OSV returned zero advisory matches for 105 resolved Maven coordinates at that scan time (not a guarantee for future/current builds).

### Advanced QA hosted run #1 — 25 December 2026 (historical)

The evidence from commit `c0aee36` recorded 16 PASS stages, 1 FAIL and 3 BLOCKED stages. PostgreSQL migration, Java 17 build, both browser UI runs, extended API security, storage, restart and encrypted database backup/restore passed. The resolved Maven OSV scan passed; the final image scan reported 11 HIGH and no CRITICAL findings in Ubuntu 26.04 and its bundled Pebble binary. The separate Flutter job failed static analysis before web compilation. Follow-up source changes addressed Flutter diagnostics and moved the runtime image to `eclipse-temurin:17-jre-noble` with package checks; see [CI-README.md](CI-README.md). That historical run is not evidence that the patched image/code passed; a hosted rerun is required.

### v0.4.0 / v0.5.0 verification notes

- `PlannerApiTest` covers blank titles, invalid priorities/statuses and invalid date rejection before database writes.
- QA smoke asserts `/api/version` equals `0.5.0` and planner owner isolation.
- v0.5.0 verification covers Today, calendar (week/month), CRUD for tasks/topics/goals/habits, recurring completion idempotency, milestone CRUD, sessions, reports, reminders, note links, owner isolation and cross-owner rejection, browser navigation and Flutter analysis/tests.
- At the time of the v0.4.0 patch preparation Maven and Flutter were unavailable in that build environment and execution was pending; the 27 December 2026 unified workspace verification above later executed Maven 15/15, vault checks and Chromium UI 30/30 locally. Flutter analysis/tests and the isolated QA runner's browser stages were later executed on 28 December 2026 (see above).

## Pending release gates and manual checks

- Run/complete the full hosted advanced QA workflow on the final release commit, including passing the Trivy HIGH/CRITICAL gate and GPG backup round-trip stage; the local isolated runner on 28 December 2026 already passed Chromium/WebKit UI, extended API, storage, restart, backup/restore and OSV stages.
- Flutter `flutter pub get`, `flutter analyze`, `flutter test`, web release, macOS release and unsigned iOS release builds passed locally on 28 December 2026; the iOS simulator smoke suite passed and `scripts/run-client.sh build all` produced the web build, Android release APK and unsigned iOS release app on 29 December 2026. Android App Bundle (AAB), Windows/Linux builds, signed store/native artifacts and physical iPhone/device testing remain pending. WebKit does not certify Safari or iOS.
- Test live services (CoinGecko, Zerodha, Binance) with dedicated read-only credentials and expiry/revocation behavior in a separate QA deployment.
- Production HTTPS reverse-proxy deployment, production backup/restore drill, CVE/SBOM scan of the final image and dependencies, independent security/vault cryptography review, and Safari rapid scope/permission-change regression checks.
- Record new results here and in [Portfolio-PRD.md](Portfolio-PRD.md); never claim unexecuted checks as passed.

## Unreleased private workspace checks

For this revision run Maven tests, JavaScript syntax checks and Flutter analysis. Run `python test/private-workspaces.py` with Python Playwright against a fresh disposable localhost app on port 8080, admin username admin, PORTFOLIO_TEST_ADMIN_PASSWORD matching the disposable bootstrap password, and a test sender configured. The script hosts a loopback-only test SMTP receiver on 55222. Disable SMTP auth and STARTTLS only for that isolated test instance. The optional CHROME variable selects a Chromium binary. Verify live Google redirects, mobile client IDs, real SMTP and signed native builds separately. See [Business Rules](Business-Rules.md).

### Web Overview regression checks

Run `node test/overview-unit.cjs` for blank and populated planners, failed sources, filters, search, separate currencies, goals and leap-year bills. For isolated layouts with Python Playwright and Chromium installed, run `python3 test/overview-ui.py`. The regular `bash test/run-qa.sh` suite exercises the authenticated workspace in disposable containers. Check phone Assistant focus, keyboard navigation, dark mode, large balances and the 44px control minimum. Confirm the remaining budget differs from cash left when income and budget are different.

### Finance route regression gate (unreleased)

- Restore the existing `MODULE_ROUTES` registrations for Bank accounts, Stocks, Crypto, Crypto staking, Mutual funds and Loans. No API, schema, ownership or calculation changes.
- `node test/overview-unit.cjs` now verifies each detailed finance handler opens its own module, requests the correct owner scope and renders its empty state. The new regression failed against the original main (`#bank is not registered`), then passed with registration restored. The isolated QA runner also executes this unit suite.
- `test/ui.cjs` uses an explicit inventory of all 27 ordinary workspace hash routes. It loads each deep link in a fresh document at 1280px and 390px, checks the registered handler, expected page content, active navigation, error fallback and horizontal overflow. Both Chromium and WebKit run this suite in the existing pull-request Advanced QA workflow.
- JavaScript and QA shell syntax checks passed locally. Hosted Playwright and Docker verification are required before merge; their results are not established by the local unit test. Check the pull request's actual Actions results.

### Easy UI Phase 1 regression gate

`node test/overview-unit.cjs` covers mixed-category project counts, cancellation/confirmation, separate confirmed loans and exact due countdowns. The authenticated Playwright suite adds project and grocery confirmation checks, real API-created loans in two currencies, exact dates and countdowns, all seven mobile navigation targets at 320px, and synthetic Overview/Money desktop and phone screenshots. The advanced GitHub Actions workflow runs the existing Docker QA plus Chromium and WebKit; inspect the actual run and evidence artifact before considering the phase complete.

### Easy UI Phase 2 regression gate (unreleased)

Run the existing Overview unit checks, vault unit checks and the Advanced QA workflow. Unit coverage includes ambiguous create rejection and server-confirmed planner save status. Authenticated Chromium/WebKit suites check labeled dialogs, menu keyboard interactions, each route and study tabs at 320px in Hindi and Spanish, unbroken 14px navigation labels inside 44px targets, localized Assistant guidance and sample screenshots (including Hindi and Spanish Overview and Assistant) in light/dark at 320/1280px. The Phase 2 text regression checks localized built-in category labels and unchanged custom labels/IDs, search by stored or translated category, and measured placeholder fit (including native search decoration space) at 320px in English, Hindi and Spanish, both themes; generates browser screenshots. The mobile polish adds checks at 320px for both donut centres (14px text bounds within the selected ring’s inner radius), complete captions below the chart and exact selected amounts, translated Bills/minutes/recorded-totals warning, unchanged custom names, Today task metadata below the title, and single-line Quick add buttons with 44px targets. Unit checks also cover the no-budget caption and deselection; both browser engines generate sample screenshots for English, Hindi and Spanish in light/dark. Existing Phase 1 checks remain enabled. Inspect actual hosted job results; do not treat this description as executed evidence.

### QA security fixture and Guava remediation (unreleased)

The legacy v0.2 disposable seed uses distinct 16-byte salts and matching PBKDF2-HMAC-SHA256 hashes for all seven synthetic users. The known dummy password is unchanged; the runtime password algorithm and database schema are unchanged. Run `python3 test/fixture-passwords.py` before seeding. The PostgreSQL security storage assertion is retained without modification.

PR #6 Advanced QA run 52794063165 reported a duplicate fixture salt and one Guava advisory in both OSV and Trivy (see [Security.md](Security.md)). The fix pins the corrected server-side JRE version through Maven dependency management. This is not a scan exception. Hosted Maven, PostgreSQL, Chromium/WebKit, OSV and Trivy checks must pass on the new commit; do not infer pass status from the version pin.

### Production proxy regression (proposed)

`TrustedProxyFilterTest` exercises exact-peer trust, malformed/multiple headers, IPv6 normalization, disabled trust, per-IP rate buckets and forged direct headers. CI validates the production Compose and Caddy files, including configurable distinct static addresses. `test/production-compose-smoke.sh` runs only on a disposable GitHub-hosted runner with generated test secrets, the actual `compose.yaml` plus `compose.prod.yaml`, and a CI-only host-bind override (`test/compose.prod-ci.yaml`); it compares both rendered configurations and checks that only Caddy’s host bind address differs. It starts PostgreSQL, app and Caddy, requires all three container health checks to be healthy, verifies their actual proxy-network IPs and the exact configured trusted peer, confirms the app and DB have no published ports, verifies HTTP redirect and HTTPS with Caddy's fresh local CA, authenticates and logs out through Caddy, and proves forged client-IP headers cannot bypass login throttling. The Docker CI job rebuilds the custom digest-pinned Caddy image without cache, validates its configuration, asserts the running proxy image ID equals the new build ID, and scans that exact ID via Trivy with the mandatory HIGH/CRITICAL failure gate. The report is retained as a workflow artifact, including on vulnerability failure. The scheduled weekly rerun performs the same steps once the workflow is on the default branch. Previous custom-build runs passed the mandatory scan; neither a previous success nor the earlier stock-image scan establishes the result of a fresh build. It is not enough for the Compose config to parse: startup, endpoint and scan steps must pass. The disposable test project is removed including its synthetic volumes. A real public-domain staging TLS/firewall check, independent clients and spoof attempts, and production recovery remain launch gates. Do not infer a passing result before viewing the actual CI run. No production server was started by this change.

### Production vault gate (proposed)

CI renders the production Compose configuration with `PORTFOLIO_VAULT_ENABLED=true` in the calling environment and asserts the effective app setting is false. Existing vault unit and QA tests with dummy secrets are retained.

### Verified email password recovery (proposed)

Run Maven tests including `PasswordResetApiTest`: new salted password and old-session revocation, single-use/expired codes, five incorrect tries, generic response for unknown address, resend limits across client IPs, superseded codes, concurrent credential-epoch changes and failure to deliver. Test a real email delivery, recovery after restart, login with old/new passwords, and multiple client IPs in disposable staging. No actual mailbox or production account is used by unit tests.

### CI runner HTTP/HTTPS port collision diagnostics

The production smoke job failed on PR #10 run 52944146751 and post-PR #12 main run 52948184153 because the hosted runner could not bind TCP port 443. The single PR #10 job retry and its post-merge main run passed unchanged; at that time the recurring listener's identity had not been established. PR #14 added CI recording of TCP/UDP listeners for ports 80 and 443 and running Docker containers/published ports immediately before the production smoke test and again if it fails. That PR was diagnostic only; the production Compose ports, HTTPS verification, smoke assertions and Trivy failure gate remain unchanged. Do not stop an unidentified service or claim remediation without evidence.

On main commit `6359d65` (run [52956713546, Docker job 163959402075](https://github.com/nethaji143/Portfolio/actions/runs/52956713546/job/163959402075)), the diagnostic recorded `outbound-proxy` (PID 1869) listening on `127.0.0.2:443/tcp` both before and after startup. Caddy's wildcard host bind (`0.0.0.0:443/tcp`) failed; PostgreSQL and app were healthy and the newly built Caddy image scan found zero HIGH/CRITICAL vulnerabilities. HTTPS login/rate-limit tests were not reached. The intermittent appearance of the runner service is a runner-side issue, not a Caddy image finding.

The CI-only override replaces Caddy's published host addresses with `127.0.0.1` and preserves 80/TCP, 443/TCP and 443/UDP, container ports, image, trusted proxy IP, TLS and all production settings. It uses Compose `!override` so the original wildcard publishes cannot remain alongside the loopback binds. The smoke test also checks the complete rendered configurations (excluding only those host IPs), actual running Caddy port mappings, and coexistence with a disposable listener at `127.0.0.3:443/tcp` using the same freshly built image. That fixture is confined to the uniquely named hosted CI test and cleaned up by container ID; the real runner proxy at `127.0.0.2` is never stopped or replaced. Existing HTTPS and forged-header assertions and the exact-image Trivy gate remain mandatory. Verify both PR and main runs before calling the CI binding conflict resolved. No production port, Caddy configuration, or deployment script has changed.

## Account deletion and privacy — proposed PR verification

New mandatory isolated QA stage `Account deletion isolation, rollback and schema guard` runs against a disposable Docker PostgreSQL instance. It seeds distinct synthetic owners with records in every owned table, creates bidirectional and unrelated family grants, tests two active sessions, wrong password, admin refusal, export masking, unknown member FK, cross-owner reference, and a database trigger failure at final member deletion. It compares snapshots of all owned and unrelated rows, tests anonymous audit count and invalidation of both sessions and logout after commit. The Chromium/WebKit suites also exercise cancellation and public links, confirmation validation, 320px and desktop screenshots in English/Hindi/Spanish and light/dark modes. These are test definitions, not passing results. Mandatory existing CI/security checks are unchanged. Live Google, native deletion UI, production retention and deletion-safe restoration remain unverified gates.

## Persistent sessions (schema 0.9.0, Phase 1)

- `AccountsSessionTest` covers hash-only JDBC parameters, independent service instances, unauthorized missing/expired/revoked sessions, stale login and cleanup SQL. `PasswordResetApiTest` covers the actual reset API with a mock email sender, codes and epoch update. The real PostgreSQL trigger is exercised in the isolated QA runner by changing the epoch using SQL; no live SMTP delivery is claimed.
- `test/restart-check.py` checks the same token across an app restart, an absolute eight-hour expiry and stored digest, real expired-token rejection, logout, block/unblock (two tokens), password-reset epoch revocation (two tokens) and other/new sessions remaining valid.
- `test/account-deletion.py` adds session ownership checks to rollback and deletion, and retains the non-secret export and FK inventory tests. `test/backup-deletion-safety.py` verifies empty restored session storage, a current-schema and simulated pre-session encrypted snapshot, actual HTTP rejection of the restored token and successful new login against each isolated restored database. All earlier journal, UUID, retention and cross-owner assertions remain mandatory.
- Initial hosted PR check at commit `4eb3b11`, Advanced QA [run 53261402666](https://github.com/nethaji143/Portfolio/actions/runs/53261402666): all executed automated runtime stages, including both browser suites, persistent sessions, deletion/restore, OSV and app Trivy, passed. The release gate failed with `Missing expected stage: Restart token invalidation and persisted data` because the runner uses the new persistent-session stage label. The required workflow stage name is updated to match the new runner label; no stage is removed or made optional.
- Local validation: Python compilation of changed tests, JavaScript syntax, shell syntax, vault crypto/CSV checks and Overview unit checks passed. Local Maven and full QA were blocked because Maven and Docker are not installed in the editing environment. Hosted workflow results are the release gate; consult the PR checks for actual results. No live provider email, physical device or production/NFS validation is implied by synthetic QA.

## Backup deletion safety (schema 0.8.0, pending hosted verification)

The mandatory Advanced QA stages initialize a synthetic local-volume journal, preserve the existing deletion isolation/rollback checks, exercise the shipped encrypted backup/restore scripts against old and reused-ID snapshots, refuse missing/corrupt journals and pre-UUID snapshots, simulate loss of the live database with explicit checkpoint approval, and test local/off-site expiry logic in separate synthetic directories. JUnit exercises pending/committed/aborted journal replay and checkpoint corruption. No hosted result is claimed for the new revision until its actual workflow completes; actual off-server mount durability, independently verified recovery evidence, scheduled expiry and live provider/device/production validation remain untested. See [Backup and recovery](Backup-and-Recovery.md).


### Backup resilience and approved checkpoint repair

The existing mandatory deletion-safe restore stage also exercises the shipped backup script with a real disposable PostgreSQL dump and GPG encryption when the off-site path is unmounted, the journal path is explicitly unconfigured, and the log is missing or corrupt. It requires nonzero degraded status, a new decryptable local archive accepted by `pg_restore --list`, and refusal of unsafe restore. It checks 48-hour freshness independently at synthetic local/off-site destinations, including refusal to prune old files when only partial, empty or symlink files are recent; the original positive 30-day expiry assertions remain. Stale-head cases simulate a complete committed append with old checkpoint, verify normal restore fails, deny missing approval/wrong hashes/inconsistent DB evidence without mutation, then exercise the approved CLI repair and verify a committed or aborted outcome against the synthetic authoritative DB. No real NFS server, production crash, real off-site retention, host schedule or independent operator approval is simulated as a real operational success. See the actual hosted run for results; no fresh hosted pass is claimed here.


## Concurrent account export (persistent session regression)

Before changing application code, the test-only commit `b43a4900d9957b1e1930bf6e3900735240b8fe88` ran against a real disposable PostgreSQL 17 and Portfolio app in [reproduction run 53273948536](https://github.com/nethaji143/Portfolio/actions/runs/53273948536/job/164980880181). The row-lock observation established that both same-token HTTP authentication statements were waiting on PostgreSQL. Actual output: `/api/me=200; /api/account-deletion/export=500`, followed by PostgreSQL's `could not serialize access due to concurrent update`. The regression assertion (`Concurrent same-token export must succeed without a serialization error`) failed (exit 1). No application code was changed in that test-only commit.

The repair performs normal last-use authentication before the read-only repeatable-read export transaction, which then revalidates the token and ordinary-member status in that very snapshot. No ownership projection, eight-hour expiry, revocation rule, database schema or API payload changes. The same row-lock test is a required Advanced QA stage, with additional standalone export last-use, ownership, masking, administrator refusal, absent-token and logout assertions. Unit checks cover hash-only, read-only snapshot authentication and rejection before business reads if authorization was revoked between authentication and snapshot. The temporary pre-fix workflow is removed from the final branch diff; existing CI workflows and gates remain intact. Local Python and shell syntax passed; the repaired behavior and full automated suite require the real hosted checks. See the PR runs for results.

## Read-only admin personal-data preflight (Phase 2)

The new required Advanced QA stage runs `test/admin-personal-data.py` against two additional disposable databases in the isolated QA project. It applies the actual current DDL and the v0.2 fixture, checks empty workspaces, ordinary-member-only data, rows from two administrator accounts across every in-scope table, future planner table discovery, old missing tables, unavailable DB/configuration, invalid connection argument and incompatible ownership columns. It compares full synthetic pg_dump snapshots including schema and sequence positions and verifies exact count-only stdout, generic nonzero failures and absence of dummy credential/content markers. The stage is included in the mandatory CI gate. Local shell/Python syntax checked; full PostgreSQL/Docker validation requires hosted QA because Docker is not installed in the editing environment. No production data or real credentials are used. See the PR run for actual results.

## Static JavaScript lint (Phase 3)

ESLint 10.17.0 uses the recommended rules with no disabled rules or excluded static scripts and fails on any warning. The initial local run on the Phase 3 base reported 39 errors across 11 scripts (36 unused bindings, two empty blocks and one unpreserved caught error). The fixes retain shared helpers used by other classic scripts, remove unused catch/handler bindings, document deliberately empty catches and attach the original network error as its cause without changing the displayed message.

Local verification on Node 24.24.0: lockfile install succeeded, all 11 scripts passed lint and syntax checks, the existing vault and Overview unit checks passed, and npm audit found zero vulnerabilities. All three lint regression tests passed. Temporarily limiting the local lint command to privacy.js made the independent coverage assertion fail; restoring the full command made it pass. Undefined-name probes are checked for every file. The new CI job runs the same install, lint, regression and audit commands; hosted results must be checked on the actual PR head. Existing Java, Compose, browser and security checks remain unchanged.
