# Security design and release gates

**Status: partial release candidate.** Do not expose this release candidate publicly or store real passwords/API keys until the security review gates pass. The Password Vault is experimental, disabled by default and unreviewed. See [Business Rules](Business-Rules.md), [Development Standards](Development-Standards.md) and [Testing](Testing.md).

## Authentication and access control

- Passwords are stored as salted PBKDF2-HMAC-SHA256 hashes (600,000 iterations, 256-bit key output, random 16-byte salt, stored as base64 salt:hash); existing v0.2 hashes are preserved. Password length is 12–128 characters on bootstrap/member creation.
- Server-side in-memory random bearer sessions expire after 8 hours and are invalidated by app restart. Login is limited by IP and username to 10 attempts per 5-minute window (single-process in-memory map; resets on restart). Production Caddy overwrites X-Portfolio-Client-IP with the direct socket peer; only its fixed, dedicated network IP (`PORTFOLIO_PROXY_IP`) is trusted by the app. The app has its own configurable, distinct static IP (`PORTFOLIO_APP_PROXY_IP`) on that network to prevent dynamic allocation collisions. The application ignores all generic forwarded headers and uses the actual peer for an absent, malformed, duplicate or untrusted custom header. The rate limiter still applies per IP and username/email. Do not attach untrusted containers to the proxy network or put another proxy/CDN ahead of Caddy without an explicit trust review.
- Sessions check `members.session_epoch` and blocked status on each request. Increment the epoch when disabling a member through operator maintenance.
- [Business Rules](Business-Rules.md) govern access. The application administrator is separate from the PostgreSQL operator. This design does not encrypt records against database or host operators. Restrict database credentials and backups separately.
- The API derives identity from the bearer session. Grants are directed, scoped and checked at read time. Invitation codes use salted PBKDF2 and redemption checks the digest and deadline atomically. Do not log codes, login bodies or Google callback queries. In-memory rate limits, sessions and email challenges assume a single instance. A restart clears those volatile values. Database-backed grants persist.
- Review text and files before sharing. A password typed into a shared note will be visible as note content. Secret stores are never included. Disable public access until registration, TLS, proxy limits and operator permissions have been reviewed.
- Parameterized JDBC, server-side input constraints, fixed provider endpoints (no arbitrary URLs), browser text rendering (`h()`/textContent), CSP and security headers. API responses use `Cache-Control: no-store`; `SecurityConfig` sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy` and CSP (`default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'`) outside Swagger paths. Bearer auth in `sessionStorage` avoids ambient cookie CSRF, but XSS could still steal tokens. HTTPS and private VPN/LAN are mandatory for non-local clients.

## Secrets and encryption

- Integration credentials are encrypted server-side with AES-256-GCM, random 12-byte IV, AAD binding `owner:provider` and `PORTFOLIO_INTEGRATION_KEY` (base64-encoded 32 bytes; blank disables connections with `503`). Credentials are never returned by list endpoints; secret fields are flagged in the UI and audit logs omit secrets. Revoke provider keys after deletion. A database operator with the runtime key can decrypt integration credentials.
- Password Vault uses client-side Web Crypto (PBKDF2-HMAC-SHA256 600,000 iterations, random 16-byte salt, AES-256-GCM, new random 12-byte IV per save, optimistic revision). Raw master password and plaintext rows stay in the browser; envelope size limit is 2,000,000 characters; vault disabled by default. Browser/extension/admin-host compromises remain out of scope. See [Password-Vault.md](Password-Vault.md).
- Do not log, commit or include in support bundles `.env`, real passwords, API keys, tokens, provider envelopes, database dumps or vault exports. `.gitignore` excludes `.env`, `backups/`, `test/results/` and build outputs. Deployment scripts never generate/rotate/print credentials.

## Uploads, audit and operations

- Workbook uploads: XLSX only, max 5 MB (multipart request max 6 MB), POI zip entry/text limits, max 20 sheets, max 1,000 rows, unsupported sheets/headers/formula/error cells rejected, formula cells rejected; only template sheets/fields accepted. Preview is owner-scoped, expires in 10 minutes, is one-time confirm, and is invalidated by profile currency change. No macro execution. Limit concurrent requests at the proxy.
- Audit events cover login/logout, member permission changes, profile updates, workbook export/import and connection add/delete. Comprehensive financial edit audit and durable tamper evidence are not implemented.
- Development database is published only on `127.0.0.1:${PORTFOLIO_DB_PORT:-5432}:5432`; production leaves PostgreSQL unpublished and disables Swagger/OpenAPI. The app is published only on host loopback in development; production publishes only Caddy, and app/DB ports are not published. DB account owns schema; least-privilege migration/runtime role split is pending. Encrypt host disk, backups and key storage.
- Error responses include message without stack traces (`server.error.include-stacktrace=never`, `include-message=never`); keep secrets out of logs and reverse proxy logs.

## Remaining release gates

OWASP ASVS/Top 10 review; CVE/SBOM scans of actual final dependencies/images (including the custom Caddy 2.11.9 build from digest-pinned official bases; CI verifies the running image ID before scanning it, and weekly rebuilds recheck for new findings) (rerun after Dockerfile/package remediation and require passing Trivy HIGH/CRITICAL gate); XSS/CSRF/IDOR and malicious upload tests; rate-limit/reverse-proxy test; credential rotation; logging privacy; independent browser/vault crypto review; native platform and live-provider validation. No claim of vulnerability-free software.

References: <https://owasp.org/www-project-top-ten/> and <https://owasp.org/www-project-application-security-verification-standard/>. See [Testing.md](Testing.md) and [CI-README.md](CI-README.md) for observed evidence and outstanding gates.

### QA dependency remediation (unreleased)

The 30 December 2026 [Advanced QA evidence](https://github.com/nethaji143/Portfolio/actions/runs/52794063165/artifacts/18259985681) reported one HIGH Java archive finding in Trivy and the same advisory in OSV:

| Package | Resolved vulnerable version | Advisory | Scanner-reported fixed version | Selected server version |
|---|---|---|---|---|
| `com.google.guava:guava` | `33.1.0-jre` | CVE-2026-102554 / GHSA-xxph-c9ww-hj94 | `33.7.2-android` | `33.7.2-jre` |

The [upstream release](https://github.com/google/guava/releases/tag/v33.7.2) explicitly documents the fix for this CVE and offers JRE and Android artifacts. [Maven Central](https://central.sonatype.com/artifact/com.google.guava/guava/33.7.2-jre) lists the JRE version, selected for the Java 17 server. Both scans remain mandatory with no suppressions. A fresh resolved dependency tree, image scan and hosted QA must confirm the remediation.

### Production vault gate (proposed)

Production Compose explicitly sets `PORTFOLIO_VAULT_ENABLED=false` even if the host or `.env` requests true. The owner must approve a separate reviewed change after vault security review before production activation. Experimental development and isolated QA using synthetic secrets are unchanged; do not place genuine passwords in the experimental vault.

### Verified email password reset (proposed)

Recovery is restricted to ordinary, unblocked members with a verified immutable login email and local password; Google-only, legacy unverified and administrator accounts retain their original recovery path. Requests return a generic response and perform account lookup and mail delivery asynchronously, with bounded queue/challenge storage. A random eight-digit code is stored only as a salted PBKDF2 digest, expires after ten minutes, allows at most five guesses, and is consumed atomically. Reset requests are limited to ten per IP per five minutes and three per email per hour; confirmation is limited per IP and email. The password update checks the member and session epoch in the same SQL statement, increments the epoch and invalidates old sessions. No new session is issued automatically. Do not log codes, email addresses or password-reset bodies. State is volatile and assumes a single app instance. SMTP authentication, timeout settings, proxy trust and live staging QA remain production gates. [OWASP recovery guidance](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html).

## Self-service account deletion (unreleased)

Only a signed-in ordinary member can delete their own account. Password re-verification and typed confirmation are checked by the server; Google-only users must complete a fresh authorization-code exchange with server-generated PKCE, one-use state bound to the current bearer session and a five-minute expiry. The verified provider subject must match the existing member; deletion does not call the registration resolver. Requests are rate-limited per member and trusted client IP. The transaction locks the ownership graph, refuses cross-owner legacy references/unknown member FK constraints, deletes all owner-dependent rows and grants involving the account, then deletes the member and records one anonymous event. The member lookup makes every prior session unusable; after commit, the in-memory sessions, relevant reset/registration challenges and workbook previews are removed. Ordinary audit insertions select an existing actor under a key-share lock so a racing logout cannot insert an orphan reference. Never log deletion credentials or provider codes.

The separate owner-only JSON export excludes password hashes, connection credentials, vault envelopes and other members' shared content; use existing encrypted vault export separately when experimentally enabled. External keys must be revoked at their provider. The active database transaction cannot erase prior backups, user downloads, provider records or snapshots. Schema 0.8.0 adds UUID/time-only tombstones and requires a protected off-server journal intent before deletion; uncertain completion or missing/mismatched journal blocks restoration. The restore CLI reuses the guarded owner purge by UUID, not numeric ID. A coordinated rollback of journal and checkpoint is not detectable without independent evidence; disaster mode requires explicit owner approval. Public launch remains blocked on [backup expiry and deletion-safe restoration](Backup-and-Recovery.md), confirmed privacy policy placeholders, live Google verification and independent review.
