# Security design and release gates
Do not expose this release candidate publicly or store real passwords/API keys until the security review passes.
- Existing PBKDF2-HMAC-SHA256 password hashes with 600k iterations and per-user salts preserved. Server in-memory random bearer sessions expire in 8 hours/restart; login limited by IP and username (10/5 min); block checked at each auth. Single-process rate limits reset on restart; reverse proxy needs additional limits.
- All new financial/connection/vault queries scoped to authenticated owner or explicit family read permission; no cross-owner edits. Admin can block non-admin login and grant family viewing; Notes and vault exempt. Legacy sharing checkbox retained for backward compatibility, but new admin read rule governs visibility.
- Parameterized JDBC, server-side input constraints, no arbitrary provider URLs, browser textContent rendering, CSP, frame/content-type/referrer headers. API responses no-store. Bearer auth avoids ambient cookie CSRF; XSS could still steal session tokens. Secure HTTPS and private VPN/LAN mandatory for non-local clients.
- Integration secrets AES-256-GCM with random IV, AAD binding to owner/provider, external key. DB operator with runtime key can decrypt. Never log secrets. Revoke provider key after deletion.
- Password Vault client-side encryption, revision checks and lock; experimental, not audited. No guarantee against compromised browser/server or extensions; no family sharing.
- XLSX cap 5 MB, 1,000 rows, compressed entry limits, formula/error cells rejected. No macro execution; only template sheets/fields accepted. Import preview scoped, expires in ten minutes, one-time confirm. Limit concurrent requests at proxy.
- Audit login/logout, member permissions, profile, workbook and connection events without secrets. Comprehensive financial edit audit and durable tamper evidence not implemented.
- Development DB loopback only; production database not published, disable Swagger. DB account owns schema: least-privilege migration/runtime role split pending. Encrypt host disk, backups and key storage.
- Remaining gate: OWASP ASVS/Top 10 review, CVE/SBOM scans of all actual dependencies/images, XSS/CSRF/IDOR and malicious upload tests, rate-limit/proxy test, credential rotation, logging privacy, browser/vault independent crypto review. No claim of vulnerability-free software.

Official reference: https://owasp.org/www-project-top-ten/ and https://owasp.org/www-project-application-security-verification-standard/ .
