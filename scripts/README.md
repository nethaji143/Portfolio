# Operations scripts

Run all scripts from any directory; they resolve the project root automatically.

| Script | Purpose |
|---|---|
| `bash scripts/run.sh` | Fresh development deployment: rebuild image (`--pull --no-cache`), remove old project containers, start stack, verify `/api/version`. Preserves the PostgreSQL volume. |
| `bash scripts/run.sh --prod` | Same fresh deployment using `compose.yaml` + `compose.prod.yaml` (PostgreSQL unpublished, Swagger disabled). |
| `bash scripts/stop.sh` | Stop project containers; containers, images and volumes are preserved. Add `--prod` to match a production deployment. |
| `bash scripts/backup.sh` | Encrypted PostgreSQL backup using `PORTFOLIO_BACKUP_KEY_FILE`. |
| `bash scripts/restore.sh <file>` | Restore an encrypted backup into a separate validation database. |
| `powershell scripts/build-windows.ps1` | Windows packaging. |

Environment overrides for `run.sh`/`stop.sh`: `ENV_FILE` (default `.env`), `COMPOSE_PROJECT_NAME` (default `portfolio`), `PORTFOLIO_APP_PORT` (default `8080`), and for development `PORTFOLIO_DB_PORT` (default `5432`).

`run.sh` and `stop.sh` never generate, rotate or print credentials. The administrator sets unique production passwords in `.env` or environment variables and stores them in a password manager/secret store; `.env` is local-only and gitignored. `run.sh` only refuses placeholder `REPLACE_WITH` values from `.env.example`. Never use `docker compose down -v` on a database you want to keep.
