# Operations scripts

Run all scripts from any directory; they resolve the project root automatically.

| Script | Purpose |
|---|---|
| `bash scripts/run.sh` | Fresh development deployment: rebuild image (`--pull --no-cache`), remove old project containers, start stack, verify `/api/version`. Preserves the PostgreSQL volume. |
| `bash scripts/run.sh --prod` | Same fresh deployment using `compose.yaml` + `compose.prod.yaml` (PostgreSQL unpublished, Swagger disabled). |
| `bash scripts/stop.sh` | Stop project containers; containers, images and volumes are preserved. Add `--prod` to match a production deployment. |
| `bash scripts/check-admin-personal-data.sh [--prod]` | Read-only pre-upgrade counts of personal rows owned by administrator accounts. See [preflight instructions and exit codes](../docs/Deployment-README.md#admin-personal-data-preflight). |
| `bash scripts/backup.sh` | Encrypted PostgreSQL backup using `PORTFOLIO_BACKUP_KEY_FILE`. |
| `bash scripts/restore.sh <file>` | Restore an encrypted backup into a separate validation database. |
| `bash scripts/run-client.sh <web\|ios\|android> --url https://...` | Run the Flutter client for one platform. |
| `bash scripts/run-client.sh build <web\|ios\|android\|all> --url https://...` | Build Flutter client output (web folder, Android APK, unsigned iOS app). |
| `bash scripts/run-client.sh test` | Run `flutter analyze` and widget tests. |
| `powershell scripts/build-windows.ps1` | Windows packaging. |

### Flutter client runner

`run-client.sh` is the single entry point for web, iOS and Android client runs/builds. The backend must already be reachable at an HTTPS URL without `/api` (for example start `bash scripts/run.sh` and expose it through a trusted HTTPS tunnel or reverse proxy).

```bash
bash scripts/run-client.sh web --url https://portfolio.example.net
bash scripts/run-client.sh ios --url https://portfolio.example.net
bash scripts/run-client.sh android --url https://portfolio.example.net
bash scripts/run-client.sh build web --url https://portfolio.example.net
bash scripts/run-client.sh build all --url https://portfolio.example.net
bash scripts/run-client.sh test
```

- `--url` can be replaced with `PORTFOLIO_URL`.
- `web` opens Chrome with a throwaway profile and relaxed web security so the local dev page can call the HTTPS backend origin; use only for local development.
- `ios` auto-selects a booted iPhone simulator/device and opens Xcode 27 Device Hub, or falls back to `Simulator.app` on older Xcode.
- `android` auto-selects a connected device/emulator and starts an available emulator when needed.
- `--device ID` overrides automatic device selection for a run; `--port` changes the web dev-server port (default `8090`).
- Build outputs: `flutter/build/web/`, `flutter/build/app/outputs/flutter-apk/app-release.apk`, and `flutter/build/ios/iphoneos/Runner.app` (unsigned release; physical-device/TestFlight builds need Apple signing).

Environment overrides for `run.sh`/`stop.sh`: `ENV_FILE` (default `.env`), `COMPOSE_PROJECT_NAME` (default `portfolio`), `PORTFOLIO_APP_PORT` (default `8080`), and for development `PORTFOLIO_DB_PORT` (default `5432`).

`run.sh` and `stop.sh` never generate, rotate or print credentials. The administrator sets unique production passwords in `.env` or environment variables and stores them in a password manager/secret store; `.env` is local-only and gitignored. `run.sh` only refuses placeholder `REPLACE_WITH` values from `.env.example`. Never use `docker compose down -v` on a database you want to keep.
