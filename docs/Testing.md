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

## Pending before production

- Run the complete Mac Docker workflow on Java 17 and scan the resulting image with Trivy. The hosted environment lacked Docker.
- Repeat GPG backup encryption and decryption on a host supporting GPG agent sockets. The local agent could not create a socket.
- Test live services with dedicated read-only credentials, Flutter analysis, native installers and physical devices. WebKit does not certify Safari or iOS.
- Recheck Safari with rapid scope changes and permission changes. The screenshot alone did not identify the original failed HTTP request. Record its path and status if it recurs, omitting sensitive headers.

See [previous verification](Testing-v0.3.0.md) for historical context.
