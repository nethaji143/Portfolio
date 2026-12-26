# Portfolio v0.5.0 — Life Planner release patch

This Git patch is generated against the exact `Portfolio.zip` uploaded for this task. It includes the previous v0.4.0 Life Planner work plus the v0.5.0 release changes, documentation and API updates.

## Apply safely

1. Stop the app, back up the source folder and PostgreSQL database/volume.
2. Confirm the current project is the same source revision used for the uploaded ZIP (or apply v0.4.0 first if your local source is older than that archive).
3. Run `git apply --check Portfolio-v0.5.0.patch` before applying.
4. Run `git apply Portfolio-v0.5.0.patch`.
5. Review `git status` and `git diff` before building.
6. Build/test using the commands below. Do not run `docker compose down -v` during an upgrade.

## Build and verify

```bash
cd backend && mvn test
cd ../flutter && flutter pub get && flutter analyze && flutter test
cd ..
node --check backend/src/main/resources/static/planner.js
node --check backend/src/main/resources/static/app.js
python3 -m py_compile tests/smoke.py test/tests/smoke.py
```

Use the isolated QA runner for end-to-end verification:

```bash
bash test/run-qa.sh "$PWD"
```

This QA runner uses disposable synthetic data and removes its own QA containers/volume. It does not use the normal development database.

## Database and deployment

The app applies additive/idempotent SQL from `backend/src/main/resources/schema.sql`, including release `0.5.0`. Keep the existing Compose project name, `.env`, and PostgreSQL volume. Development database access remains localhost-only on `127.0.0.1:5432`; production must not publish the DB port. Back up first and verify `SELECT version FROM schema_releases ORDER BY version;` after startup.

## Swagger

Development Swagger UI: `http://127.0.0.1:8080/swagger-ui/index.html`; OpenAPI JSON: `http://127.0.0.1:8080/v3/api-docs`. Keep Swagger disabled in production. See `docs/Swagger.md` and `docs/Life-Planner.md`.

## Test reporting

Static checks were run while preparing this patch. Maven, Flutter, Docker, PostgreSQL migration and full end-to-end QA must be executed on the target Mac/environment; this patch does not claim those environment-dependent checks have passed.
