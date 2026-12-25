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

The Flutter project is distributed as source-only. The job generates web scaffolding in a temporary directory and compiles the actual source with a non-live example backend URL. The output is a compile artifact for verification. It is not the existing server-rendered PWA, a deployable production configuration, or an installer. Flutter stable is resolved during the job; its observed version is printed in the log.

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

The workflow was prepared from the saved v0.3.1 ZIP. Its YAML, Bash and embedded Python syntax were checked locally, and its stage gate was exercised using synthetic results representing success, missing evidence, failed UI tests, and blocked tests. The full hosted pipeline has not yet been run against the private repository. The repository was inaccessible from the connected GitHub account at preparation time.
