# Portfolio v0.5.0 — Mac QA runner

Active QA scripts live at the top level of `test/` (`run-qa.sh`, `smoke.py`, `extended-api.py`, `restart-check.py`, `ui.cjs`, `vault-unit.cjs`, `osv.py`, `report.py`, `fill-template.py`, `browser-smoke.cjs`), with SQL fixtures in `test/fixtures/`.

## How to run on your MacBook Air M5
Download and unzip this folder in Downloads. Keep Docker Desktop open. You need Docker Compose, Python 3, Node.js (with npm), curl, openssl; no Maven installation is required (Java 17/Maven run in Docker). Browser downloads and dependency scans require internet connectivity. GPG, Trivy and Flutter are optional: missing tools are reported as BLOCKED, not passed.

If Node is missing and you already use Homebrew, run `brew install node`. If Python is missing, install Python 3. Do not run the script with sudo.

From your Mac terminal:
```bash
cd ~/Downloads/Portfolio/test
bash run-qa.sh
```

If the source folder has another name, supply its exact path. If port 18080 is used, set `QA_PORT=18081 bash run-qa.sh`. The script refuses port 8080 or an occupied test port. Visible UI automation is the default: don't interact with the automated browsers while tests are running. To run in background use `QA_HEADLESS=1`.

## Static JavaScript gate (separate from the Docker QA runner)

From the repository root with Node 22.13+ on 22.x or Node 24+:

```bash
npm ci --ignore-scripts --no-fund
npm run lint
npm run test:lint
npm audit --audit-level=low
```

The mandatory CI lint job checks every static script, including privacy and the service worker. The regression independently enumerates the scripts, checks the actual npm lint output and verifies an undefined identifier triggers `no-undef` in each file. The audit covers locked development dependencies; no bundler or runtime dependency is added.

## What happens
1. The runner reads your existing **source**, never your regular .env or Compose file. It builds a completely separate, uniquely named Docker Compose project from the Java source. New synthetic DB, unique encryption key, dummy users. No host database port. Test app listens only at 127.0.0.1:18080 by default.
2. Seeds an old synthetic v0.2 fixture and tests additive migration, builds with the Java 17 Maven builder, exercises the real REST APIs and validates workbook, financial calculations, authorization and OpenAPI.
3. Downloads dedicated Playwright Chromium and WebKit (Safari engine) into temporary directories; opens clean browser contexts to test actual UI interactions: login, bank create/edit/delete & calculation, family permissions, notes, vault, workbook download/preview/confirm, API connection CRUD, each detailed financial module navigation/mandatory fields, regional settings, navigation highlight, mobile-sized viewport, logout. UI failures get screenshots and logs. Tests are independent where practical; a failed prerequisite can block dependent cases.
4. Extended security, DB envelope assertions, vault function tests, app restart, backup and restore into a separate QA database. GPG encrypted backup round trip if installed. No real passwords or provider keys.
5. Resolves the Maven dependency tree and scans OSV advisories. Optionally scans the built image with installed Trivy and, when Flutter is installed, runs `flutter pub get && flutter analyze` on an isolated temporary copy of the committed Flutter project. These tests cannot prove the absence of all vulnerabilities or certify all platforms.
6. Stops and removes **only the uniquely named disposable QA project and its volume**, removes its test images/temporary files and browser downloads, leaves the normal application running. Generates an HTML report, JSON results, logs and dummy-data screenshots in the runner's results folder, and opens the HTML automatically on Mac. A ZIP of the results is generated in the same results folder.

The first run may take considerable time to download dependencies and browsers and rebuild the application. Ensure sufficient free local disk. The runner returns nonzero if any stage failed or was blocked (including intentionally unexecuted live-provider and native-device checks). The generated report covers the tested source directory. Do not consider the release approved if any important test is pending or failed.

## Results to share
Upload the generated `results/portfolio-qa-<timestamp>-<pid>.zip` in this chat. It contains synthetic test evidence. Do not send your production database, .env, API keys or real password exports.

## Remaining manual or separate tests
- Actual Safari browser app (Playwright WebKit covers the engine, not the Safari application), clipboard (intentionally untouched), real phone/device tests and platform-specific native installer builds.
- Dedicated, read-only live CoinGecko, Zerodha and Binance credentials and expiry/revocation; test in separate QA only. No live provider calls are made by the runner.
- Production deployment/restore and independent security review. Container and Maven tests do not guarantee complete vulnerability coverage.

The isolated runner also runs `account-deletion.py` after restart validation. It must never be invoked against an ordinary deployment; it creates synthetic accounts, foreign keys and a rollback trigger only in the uniquely named QA Compose database. It verifies every owned table, unrelated rows and two sessions. Browser tests capture deletion and privacy screenshots in all supported languages at 320px and desktop.

The mandatory concurrent-export regression waits for both same-token HTTP requests at real PostgreSQL session-row locks. It checks successful export, non-secret owner-only projections, last-use accounting and unchanged absolute expiry, and rejection of unauthorized/administrator/revoked sessions. See [Testing](../docs/Testing.md#concurrent-account-export-persistent-session-regression).

Before the migration, the runner also executes the read-only admin personal-data preflight test against two additional disposable databases in the isolated QA container, including a genuine v0.2 schema. See [the upgrade guide](../docs/Deployment-README.md#admin-personal-data-preflight).
