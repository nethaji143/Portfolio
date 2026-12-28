# Password Vault (experimental)

**Status: experimental, disabled by default.** The vault opens from **Notebook → Password vault** (the old Notes area), not as part of ordinary Notes. Keep `PORTFOLIO_VAULT_ENABLED=false` except in isolated testing with dummy credentials until an independent security review is complete. Never use it for real passwords yet.

## Configuration and behavior

- `PORTFOLIO_VAULT_ENABLED` defaults to `false`. When false, `GET /api/vault/status` returns `{ "enabled": false }` and `GET/PUT /api/vault` return `403 Experimental vault disabled`.
- Encryption is entirely client-side in `backend/src/main/resources/static/vault.js`: Web Crypto PBKDF2-HMAC-SHA256 with 600,000 iterations, random 16-byte salt, AES-256-GCM, and a new random 12-byte IV on every encrypted save.
- The raw master password is never sent to the server. The current envelope JSON has four fields: `v` (`1`), `salt` (base64 16 bytes), `iv` (base64 12 bytes) and `ciphertext` (base64, at least 16 bytes). The backend validates this shape and the 2,000,000-character envelope limit.
- `GET /api/vault` returns `{revision, envelope}` (revision 0, empty envelope if none). `PUT /api/vault` accepts `{revision, envelope}`; `revision=0` inserts, otherwise revision must match or the API returns `409` (`Vault changed; lock and reopen`). Each successful save increments the revision.
- The browser keeps decrypted rows only in volatile memory while unlocked. It auto-locks after three minutes idle, on tab hide/close-related handling, or explicit **Lock**. JavaScript cannot guarantee erasure of every memory copy; the clipboard is OS-managed and is not automatically erased.
- Vault data is per member. There is no recovery/reset bypass; the backend cannot read plaintext, and no family/admin API can access another member's vault rows.

## Features

- Add/edit/delete/search/copy or generate passwords; generated passwords are 24 characters from a browser-generated sample (see `vault-unit.cjs`).
- CSV import for Chrome/Google Password Manager headers (`name`, `url`, `username`, `password`, `note`). Files must be under 1 MB; preview shows names/usernames only; duplicate URL+username rows are skipped before explicit confirmation. Plaintext CSV stays in the browser and is never submitted as a workbook/API payload. Delete the exported CSV afterwards; secure deletion may not be guaranteed on SSD/synced storage.
- Encrypted JSON export contains only the encrypted envelope, not plaintext credentials. Wipe the downloaded file securely when done.
- For recovery, keep an encrypted database backup plus the master secret in separate protected storage. Standalone vault JSON import is not implemented.

## API summary

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/vault/status` | Returns whether the vault is enabled (authenticated) |
| GET | `/api/vault` | Read the authenticated member's envelope and revision (disabled returns `403`) |
| PUT | `/api/vault` | Save encrypted envelope with optimistic revision check (disabled `403`, invalid `400`, conflict `409`) |

See [Swagger.md](Swagger.md), [Database.md](Database.md) and [Security.md](Security.md).

## Limitations and risk

Independent security/cryptography review is required before real credentials. A compromised server could deliver malicious client code; browser extensions, malware or host/operator access can undermine client-side encryption. The native Flutter client opens the full web workspace for vault use. Never use generic Excel exports or ordinary Notes for passwords.
