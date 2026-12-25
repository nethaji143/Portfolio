# Testing and verification — 0.3.0 release candidate
## Executed checks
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
| Full Maven clean verify / Java 17 reproducible build | Not completed: dependency resolution slow/limited in hosted environment |
| Browser UI and AES-GCM client round trip | Blocked: Chromium executable missing; script provided, no pass claimed |
| Docker Compose app/DB on Mac M5 and Ubuntu | Not run in this workspace |
| Flutter analyze, signed native installers and platform testing | Not run in this workspace |
| Live external-provider requests, CVE scan, independent security/vault review, encrypted backup-restore drill | Pending |

The API smoke test console reported: `PASS: v0.2 login, entry, and note survived additive schema upgrade.`, `PASS: profile/currencies, financial formulas, family access and blocking, private notes, workbook preview/commit, vault envelope isolation, masked connection metadata (no external provider calls).`, and `PASS: generated OpenAPI includes finance and vault routes.`. The final API regression was rerun after the POI cap and loan tenure validation changes. JUnit and browser tests included but not executed successfully via their respective runners.

## Reproduce locally
**Use a disposable environment, separate Compose project and unique test database/credentials. Do not run these tests on your live portfolio.** Temporarily set vault enabled and a random integration key only for dummy testing.
1. From backend run `mvn clean verify`. FinanceMathTest covers value, P&L, zero basis, zero interest and EMI. Confirm with actual JDK 17.
2. Start app plus DB on localhost in an isolated project, admin password set to your dummy test password. Run from project root:
```bash
export PORTFOLIO_TEST_URL=http://127.0.0.1:8080
export PORTFOLIO_TEST_ADMIN_PASSWORD='your-disposable-admin-password'
python3 tests/smoke.py
```
For upgrade reproduction seed a fresh disposable DB with `tests/fixtures/v0.2-schema.sql` and `tests/fixtures/v0.2-dummy-rows.sql` before starting the new backend. Set `PORTFOLIO_TEST_LEGACY_SEED=true` and use fixture admin password `dummy-test-password-123` only for this test. Never apply fixtures to production. The test creates synthetic records and accounts.
3. Browser smoke: install Playwright in a separate scratch npm project (`npm install playwright`, `npx playwright install chromium`). Run against isolated deployment with browser module path configured as needed:
```bash
PLAYWRIGHT_MODULE=/absolute/path/to/node_modules/playwright node tests/browser-smoke.cjs
```
Test includes dummy bank creation and dummy vault lock/reencryption; use a fresh test admin vault. Browser UI automation must pass before enabling vault.
4. Follow Build-README.md for Flutter analyze and each target build; test sign-in, note editing, family permissions, multiple currencies and both web/native workflows.
5. Inspect resolved dependency graph and image releases; complete vulnerability, access-control, upload, UI tests and encrypted restore drill. Only then consider production launch. See Security.md. 
