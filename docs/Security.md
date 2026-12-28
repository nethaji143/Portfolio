# Security design and release gates

**Status: partial release candidate.** Do not expose this release candidate publicly or store real passwords/API keys until the security review gates pass. The Password Vault is experimental, disabled by default and unreviewed. See [Business Rules](Business-Rules.md), [Development Standards](Development-Standards.md) and [Testing](Testing.md).

## Authentication and access control

- Passwords are stored as salted PBKDF2-HMAC-SHA256 hashes (600,000 iterations, 256-bit key output, random 16-byte salt, stored as base64 salt:hash); existing v0.2 hashes are preserved. Password length is 12–128 characters on bootstrap/member creation.
- Server-side in-memory random bearer sessions expire after 8 hours and are invalidated by app restart. Login is limited by IP and username to 10 attempts per 5-minute window (single-process in-memory map; resets on restart). Reverse proxies should add their own limits.
- `members.session_epoch` is checked on every authenticated request. Blocking a non-admin increments the epoch atomically so every previously issued token is rejected; unblocking requires a fresh login.
- Every data read/write is owner-scoped from the authenticated session. Admin can view other family members' finance data when family visibility applies and can create/block members, but cannot edit other members' finance records or access their Notes, planner records/state, API connections or vault. Legacy `shared` checkbox remains for backward compatibility; viewing member's `family_view`/admin governs family read.
- Parameterized JDBC, server-side input constraints, fixed provider endpoints (no arbitrary URLs), browser text rendering (`h()`/textContent), CSP and security headers. API responses use `Cache-Control: no-store`; `SecurityConfig` sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy` and CSP (`default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'`) outside Swagger paths. Bearer auth in `sessionStorage` avoids ambient cookie CSRF, but XSS could still steal tokens. HTTPS and private VPN/LAN are mandatory for non-local clients.

## Secrets and encryption

- Integration credentials are encrypted server-side with AES-256-GCM, random 12-byte IV, AAD binding `owner:provider` and `PORTFOLIO_INTEGRATION_KEY` (base64-encoded 32 bytes; blank disables connections with `503`). Credentials are never returned by list endpoints; secret fields are flagged in the UI and audit logs omit secrets. Revoke provider keys after deletion. A database operator with the runtime key can decrypt integration credentials.
- Password Vault uses client-side Web Crypto (PBKDF2-HMAC-SHA256 600,000 iterations, random 16-byte salt, AES-256-GCM, new random 12-byte IV per save, optimistic revision). Raw master password and plaintext rows stay in the browser; envelope size limit is 2,000,000 characters; vault disabled by default. Browser/extension/admin-host compromises remain out of scope. See [Password-Vault.md](Password-Vault.md).
- Do not log, commit or include in support bundles `.env`, real passwords, API keys, tokens, provider envelopes, database dumps or vault exports. `.gitignore` excludes `.env`, `backups/`, `test/results/` and build outputs. Deployment scripts never generate/rotate/print credentials.

## Uploads, audit and operations

- Workbook uploads: XLSX only, max 5 MB (multipart request max 6 MB), POI zip entry/text limits, max 20 sheets, max 1,000 rows, unsupported sheets/headers/formula/error cells rejected, formula cells rejected; only template sheets/fields accepted. Preview is owner-scoped, expires in 10 minutes, is one-time confirm, and is invalidated by profile currency change. No macro execution. Limit concurrent requests at the proxy.
- Audit events cover login/logout, member permission changes, profile updates, workbook export/import and connection add/delete. Comprehensive financial edit audit and durable tamper evidence are not implemented.
- Development database is published only on `127.0.0.1:${PORTFOLIO_DB_PORT:-5432}:5432`; production leaves PostgreSQL unpublished and disables Swagger/OpenAPI. App always binds `127.0.0.1`. DB account owns schema; least-privilege migration/runtime role split is pending. Encrypt host disk, backups and key storage.
- Error responses include message without stack traces (`server.error.include-stacktrace=never`, `include-message=never`); keep secrets out of logs and reverse proxy logs.

## Remaining release gates

OWASP ASVS/Top 10 review; CVE/SBOM scans of actual final dependencies/images (rerun after Dockerfile/package remediation and require passing Trivy HIGH/CRITICAL gate); XSS/CSRF/IDOR and malicious upload tests; rate-limit/reverse-proxy test; credential rotation; logging privacy; independent browser/vault crypto review; native platform and live-provider validation. No claim of vulnerability-free software.

References: <https://owasp.org/www-project-top-ten/> and <https://owasp.org/www-project-application-security-verification-standard/>. See [Testing.md](Testing.md) and [CI-README.md](CI-README.md) for observed evidence and outstanding gates.
