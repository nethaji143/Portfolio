# Portfolio automated verification and CI

Repository: [nethaji143/Portfolio](https://github.com/nethaji143/Portfolio). Current source version: `0.5.0` (schema releases through `0.6.0`). See [Testing.md](Testing.md) for executed local/QA evidence and pending release gates.

Two workflows exist in `.github/workflows/`:

- `portfolio-ci.yml` — basic CI: Java build/unit tests, Password Vault tests, static JavaScript lint and npm audit, and Docker/Compose/script validation.
- `portfolio-advanced-ci.yml` — advanced QA: isolated full QA runner (integration) and Flutter analysis/web compile.

The production smoke test uses `test/compose.prod-ci.yaml` only in hosted CI to bind Caddy on `127.0.0.1` (80/TCP, 443/TCP and 443/UDP). It validates the original production Compose and compares the rendered CI model, allowing only those host IP changes. A second disposable listener verifies TCP 443 can coexist on another loopback address. Production uses its original public port bindings; see [Testing](Testing.md) for the runner conflict evidence.

Both run on pushes to `main`, pull requests targeting `main`, and manual dispatch (`workflow_dispatch`). Basic CI also runs weekly on Mondays at 03:17 UTC (08:47 IST) once its schedule is on the default branch. It rebuilds the proxy without cache, runs the production Compose smoke test and scans the exact image ID; the schedule never publishes or deploys an image. Workflows use read-only repository permissions and disable checkout credential persistence in the advanced jobs. Do not configure production passwords, live provider keys, personal database connections or password exports for these tests.

## Automated test scope

| Check | Workflow / job |
| --- | --- |
| Java 17 Maven build and unit tests (`mvn -B clean verify`) | Basic CI `backend`; advanced integration via `test/run-qa.sh` |
| Password vault encryption and CSV tests | Basic CI `vault`; advanced integration |
| All static JavaScript (including privacy and service worker), coverage and undefined-name regression, npm dependency audit | Basic CI `static_js` (Static JavaScript Lint); Node 22, lockfile install, zero warnings, audit fails at low or higher |
| Docker image build (`backend/Dockerfile`) | Basic CI `docker` |
| Compose config validation and `bash -n` scripts | Basic CI `docker`; advanced QA runs scripts |
| Actual production Compose startup, health, HTTPS login/logout and header spoof rate limit smoke test | Basic CI `docker`; disposable GitHub-hosted runner, synthetic credentials, Caddy local CA; loopback-only host bindings with a controlled second TCP 443 listener |
| Rebuild custom Caddy 2.11.9 from digest-pinned official images, update packages, scan the exact running proxy image ID (HIGH/CRITICAL) | Basic CI `docker`, including weekly rebuild; scan report retained for 14 days even on findings |
| PostgreSQL synthetic v0.2 migration | Advanced integration |
| API smoke: formulas, workbook preview/commit, Swagger, Notes, vault envelope, connections | Advanced integration |
| Chromium and WebKit unified UI tests | Advanced integration |
| Extended API security/access-control/rate-limit checks | Advanced integration |
| Database storage assertions | Advanced integration |
| Persistent sessions through restart, expiry, revocation and record persistence | Advanced integration |
| PostgreSQL backup/restore into a separate QA database | Advanced integration |
| GPG AES-256 encrypted backup round trip | Advanced integration (GPG installed by workflow) |
| OSV resolved Maven dependency advisory scan | Advanced integration |
| Trivy container scan (HIGH/CRITICAL) | Advanced integration (setup-trivy pinned) |
| Flutter dependency resolution, static analysis and widget tests | Flutter job (`flutter pub get`, `flutter analyze`, `flutter test` on the committed project) |
| Flutter web compile check | Flutter job (`flutter build web --release` using the committed `flutter/web` runner) |

The integration job invokes `bash test/run-qa.sh "$GITHUB_WORKSPACE"` on an isolated Docker Compose project with synthetic data and temporary credentials. It then parses the new stage report and requires every chosen automated stage to pass and the GPG round-trip evidence to be present. FAIL, unexpected BLOCKED, missing stage evidence, an incomplete report or an unexpected runner exit fails the job. Live providers, native device checks and Flutter are separated: the runner may report those as BLOCKED while the Flutter job covers analysis/compile. The workflow reads only a newly generated report and uploads evidence for 14 days.

The Flutter job runs `flutter pub get && flutter analyze && flutter test` on the committed `flutter/` project, then runs `flutter build web --release --dart-define=PORTFOLIO_URL=https://portfolio.example.invalid` against the committed web runner. It no longer creates a temporary scaffold or copies source files. The output is a compile artifact for verification; it is not the server-rendered PWA, a deployable production configuration, or an installer. CI reference SDK: Flutter `3.50.4`. The `material_ui 1.0.0` package is declared in `pubspec.yaml`, and the tests use only SDK-provided `flutter_test`. Analyzer and test failures are fatal. The advanced integration job continues to require the same QA stage names and evidence when invoking `test/run-qa.sh`.

## Manual or separate test scope

- Actual Safari on macOS and physical mobile-device UI (Playwright WebKit covers the engine, not the Safari app or iOS devices).
- Read-only CoinGecko, Zerodha and Binance live-provider tests with dedicated credentials.
- Native Android, iOS, macOS, Windows and Linux packaging, signing and device tests.
- Production deployment, production backup recovery and independent security/vault review.
- Clipboard behavior and platform-specific installer tests.

Treat an advisory result as a finding to investigate. A matching dependency/image vulnerability does not automatically establish exploitability, and a clean scan does not prove the application is secure. Never report unexecuted checks as passed.

## Release checklist

- Confirm `.gitignore` and placeholder-only `.env.example` exist in the source tree; never commit `.env`, databases, API keys, personal financial data or password exports.
- Check basic CI and advanced QA workflows on the commit intended for release; confirm both application and production proxy Trivy HIGH/CRITICAL gates pass.
- Record actual local/QA execution evidence in [Testing.md](Testing.md).
- Review all manual/separate tests and document outstanding validation.
- Apply schema releases additively, back up first and confirm the production Compose composition disables Swagger and does not publish PostgreSQL.
- Update release history in [Portfolio-PRD.md](Portfolio-PRD.md) and the root [README.md](../README.md) after verification.

## Historical CI evidence and remediation notes

The first Portfolio CI run at commit `c756ed2` passed the Java build/unit tests, vault tests and Docker image build (51 seconds as reported in supplied screenshots).

Advanced QA run #1 on 25 December 2026 at commit `c0aee36`: 16 PASS stages, 1 FAIL, 3 BLOCKED. Integration passed migration, Java 17 build, both browser engines, extended API security, storage, restart and backup/restore including GPG; OSV resolved scan passed. The container image scan failed with 11 HIGH / 0 CRITICAL findings across 7 unique CVEs in the final image (Ubuntu 26.04 glibc/locales, shadow/passwd and bundled `/usr/bin/pebble` Go stdlib); no HIGH/CRITICAL findings in `app.jar`. The separate Flutter job failed static analysis with six unnecessary set literals, three deprecated dropdown parameters and the deprecated in-SDK Material import.

Follow-up changes already reflected in the source:

- Flutter code migrated to the standalone `material_ui` package and callbacks corrected; workflow setup-node updated with `package-manager-cache: false`.
- Runtime image moved to `eclipse-temurin:17-jre-noble` (Ubuntu 24.04 LTS), applies archive updates, checks minimum fixed versions for glibc (`2.39-0ubuntu8.13`) and shadow (`1:4.13+dfsg1-4ubuntu3.4`), and asserts the unused Pebble binary is absent. The non-root runtime UID 10001 is preserved. The Trivy HIGH/CRITICAL scan remains mandatory with no exclusions.
- The isolated QA build pulls a fresh base and rebuilds without cache.

These source changes still require a hosted rerun; the historical first run is not evidence that the patched build passes. Containers, Flutter analysis/web compile and live/native tests must be re-executed on the final commit. Authoritative references:

- https://ubuntu.com/security/CVE-2026-136270
- https://ubuntu.com/security/CVE-2026-150246
- https://github.com/docker-library/official-images/blob/master/library/eclipse-temurin
- https://github.com/adoptium/containers/blob/main/17/jre/ubuntu/noble/Dockerfile

Package/platform implementation details live in [Deployment-README.md](Deployment-README.md), [Build-README.md](Build-README.md), [Security.md](Security.md) and [Testing.md](Testing.md).
