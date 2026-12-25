# Backup, recovery and rollback
Keep existing project name and .env. Install GPG (Mac Homebrew: brew install gnupg; Ubuntu: sudo apt install gnupg). Create a protected passphrase file and preserve a separate recovery copy. Use:
```bash
export PORTFOLIO_BACKUP_KEY_FILE=/path/to/protected/passphrase
bash scripts/backup.sh
bash scripts/restore.sh backups/portfolio-YYYYMMDD-HHMMSS.dump.gpg
```
Restore creates a separate validation database, never overwrites live. Validate all tables/counts and user access. Preserve PORTFOLIO_INTEGRATION_KEY in separate protected backup if integrations used. Vault also requires the user master password. For production, set COMPOSE_FILE=compose.yaml:compose.prod.yaml for scripts to target same project. Back up before upgrade; restore/switch only after operator confirms recovery. Do not run docker compose down -v.
