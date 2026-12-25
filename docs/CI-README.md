# Portfolio automated verification

Repository: [nethaji143/Portfolio](https://github.com/nethaji143/Portfolio). Target: v0.3.1 on `main`.

The first Portfolio CI run at commit `c756ed2` passed the Java build and unit tests, vault tests, and Docker image build in 51 seconds, according to the supplied GitHub screenshots.

## Install the advanced workflow

Keep the existing `.github/workflows/portfolio-ci.yml` file. If you applied the advanced QA patch, the new workflow and this guide are already in the working tree. Commit the changes and push to main, then proceed to step 4 below. For manual installation, follow all steps.

1. Open [Add a new file on main](https://github.com/nethaji143/Portfolio/new/main).
2. Enter `.github/workflows/portfolio-advanced-ci.yml` as the repository-relative filename.
3. Copy the complete accompanying workflow into the editor and commit it to `main` with message `Add Portfolio advanced QA pipeline`.
4. Open [Actions](https://github.com/nethaji143/Portfolio/actions), then choose **Portfolio Advanced QA**. The first run will start for the push. Use **Run workflow** on the workflow page to start later runs manually.
5. Open both jobs and inspect their results, even if the basic workflow stays green.
6. Download the QA evidence artifact from the run summary. Extract it and open `QA-Report.html` in the timestamped result directory. It includes per-stage logs, browser screenshots and the detailed test outcomes.
7. For manual installation, add this guide at `docs/CI-README.md` and link it from the main README.

GitHub-hosted Ubuntu runners perform the tests. The workflow runs on pushes to main, pull requests targeting main and manual requests. It can consume private-repository Actions minutes and artifact storage. Older runs for the same ref may be cancelled when new commits arrive. Artifacts are retained for 14 days.

## Automated test scope

| Check | Workflow or job |
| --- | --- |
| Java 17 Maven build and tests | Basic CI and advanced integration |
| PostgreSQL v0.2-to-v0.3.1 migration | Advanced integration |
| Financial formulas, workbook and Swagger checks | Advanced integration |
| Chromium and WebKit UI testing | Advanced integration |
| Login and family permissions, API access-control tests | Advanced integration |
| Vault encryption and CSV checks, database storage assertions | Advanced integration |
| Restart session invalidation and record persistence | Advanced integration |
| PostgreSQL backup and restore | Advanced integration |
| GPG AES-256 encrypted backup round trip | Advanced integration |
| OSV resolved Maven dependency scan | Advanced integration |
| Trivy container scan (HIGH and CRITICAL) | Advanced integration |
| Flutter dependency resolution and analysis | Flutter job |
| Flutter web compile check | Flutter job |

The integration job invokes the existing `test/run-qa.sh` on an isolated Docker Compose project with synthetic data and temporary credentials. It requires every expected automated stage to pass, and checks the GPG round-trip evidence. FAIL, unexpected BLOCKED, missing stage evidence, or an incomplete report fails the job. The runner deliberately reports live providers and native device checks as blocked; those require separate validation. Flutter analysis has its own mandatory job.

The Flutter project is distributed as source-only. The job generates web scaffolding in a temporary directory and compiles the actual source with a non-live example backend URL. The output is a compile artifact for verification. It is not the existing server-rendered PWA, a deployable production configuration, or an installer. The CI reference SDK is Flutter 3.50.4, pinned to match the first advanced run. The standalone Material UI package is declared in pubspec.yaml. The SDK version is printed in the log. Analyzer failures remain fatal.

The workflow uses read-only repository permissions and disables checkout credential persistence. Do not configure production passwords, live provider keys, a personal database connection or password exports for these tests.

## Manual or separate test scope

- Actual Safari on the Mac and physical mobile-device UI.
- Read-only CoinGecko, Zerodha and Binance live-provider tests.
- Native Android, iOS, macOS, Windows and Linux packaging, signing and device tests.
- Production deployment, production backup recovery and an independent security review.

Treat an advisory result as a finding to investigate. A matching dependency or image vulnerability does not automatically establish exploitability, and a clean scan does not prove that the application is secure.

## Release checklist

- Confirm the root `.gitignore` and placeholder-only `.env.example` exist in the GitHub source tree.
- Never commit real `.env` values, databases, API keys, personal financial data or password exports.
- Check the basic and advanced workflows on the commit intended for the release.
- Review all manual or separate tests and document any outstanding validation.
- Publish or update the GitHub release draft for `v0.3.1` after the relevant verification.

## Verification of this workflow

The workflow was prepared from the saved v0.3.1 ZIP. Its YAML, Bash and embedded Python syntax were checked locally, and its stage gate was exercised using synthetic results representing success, missing evidence, failed UI tests, and blocked tests. The uploaded logs and evidence from the first hosted run are summarized below. The follow-up patch still requires a hosted rerun. The private repository was inaccessible from the connected GitHub account during preparation.

## Follow-up to Advanced QA #1 (commit c0aee36)

Run on 25 December 2026: basic CI passed, advanced integration passed all required
stages except the HIGH/CRITICAL container scan. Both browser engines, access
control, migration, PostgreSQL storage, restart, backups (including the GPG gate),
and OSV passed. The separate Flutter job reported six unnecessary set literals,
three deprecated dropdown parameters and the deprecated in-SDK Material import.
This patch addresses the ten diagnostics by correcting the callbacks and
migrating to the standalone Material UI package. It also updates the advanced
workflow's Node setup action. The workflow continues to fail on scanner or
analyzer errors; the next failure now prints the scanner log in the workflow
console. The separate Docker remediation is described below. Re-run both jobs on
the patched commit; these source changes have not yet been built with Flutter
or Docker in this workspace.

To address the separate basic CI Node runtime deprecation warnings, change
`actions/setup-java@v4` to `actions/setup-java@v5` and
`actions/setup-node@v4` to `actions/setup-node@v5` in
`.github/workflows/portfolio-ci.yml`. Keep the Java 17 and Node version settings.
For the setup-node action add `package-manager-cache: false` under `with`
when no npm lockfile/cache is needed. The basic workflow is not included in this
patch because its exact file wasn't available for verification.

## Container findings and remediation (Advanced QA #1)

Source: uploaded `portfolio-qa-20261225135729-5875.zip` (container-scan.log).
The scan completed, rather than failing to download its DB: 11 HIGH findings,
0 CRITICAL, across 7 unique CVEs in the final application image. No HIGH or
CRITICAL findings were reported for app/app.jar. The separate resolved Maven
OSV scan passed. This is not an all-severity security clearance.

| Target | CVE(s) | Previously installed | Fixed version from report |
| --- | --- | --- | --- |
| Ubuntu 26.04 libc-bin, libc-gconv-modules-extra, libc6, locales | CVE-2026-136270 | 2.43-2ubuntu2.7 | 2.43-2ubuntu2.8 |
| Ubuntu 26.04 login.defs, passwd | CVE-2026-150246 | 1:4.17.4-2ubuntu3 | 1:4.17.4-2ubuntu3.2 |
| /usr/bin/pebble (Go stdlib) | CVE-2026-97044, CVE-2026-97048, CVE-2026-97049, CVE-2026-97050, CVE-2026-97053 | Go 1.27.3 | Go 1.27.5 (or 1.26.12 where listed) |

The official Java 17 JRE Ubuntu Noble tag is available for amd64 and arm64
and avoids depending on the moving default Ubuntu release. The runtime
selects `eclipse-temurin:17-jre-noble` (Ubuntu 24.04 LTS), applies archive
updates, checks the minimum fixed versions for installed relevant packages
(glibc 2.39-0ubuntu8.13, shadow 1:4.13+dfsg1-4ubuntu3.4), and asserts that the
unused Pebble binary is absent. The non-root runtime UID 10001 remains.
The isolated QA build always pulls a fresh base and rebuilds without cache.
The Trivy HIGH/CRITICAL scan remains mandatory, with no exclusions.
No Java dependency or DB schema change is required for this proposed fix.

Authoritative references:

- https://ubuntu.com/security/CVE-2026-136270
- https://ubuntu.com/security/CVE-2026-150246
- https://github.com/docker-library/official-images/blob/master/library/eclipse-temurin
- https://github.com/adoptium/containers/blob/main/17/jre/ubuntu/noble/Dockerfile

Re-run the workflow and review container-scan.log. If new findings remain,
the release gate must remain red until reviewed and remediated. Docker,
Flutter build and live-provider/native tests have not been executed for this
follow-up patch in the patch preparation environment.
