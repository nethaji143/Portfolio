# Applying the Portfolio v0.4.0 Life Planner patch

This patch was prepared against the uploaded Portfolio source archive (v0.3.1).

## Recommended: use the full updated source archive

Extract `Portfolio-v0.4.0-full.zip` into a new directory, compare your local `.env` and any local-only changes, then copy/merge the updated source. Keep your existing Compose project name, `.env`, and PostgreSQL volume. Back up PostgreSQL before deploying. Never use `docker compose down -v` for an upgrade.

## Overlay patch archive

`Portfolio-v0.4.0-patch.zip` contains only changed/new files, preserving their `Portfolio/` paths. Extract it over a backup copy of the existing project. Review local modifications before accepting overwrites. The patch does not contain `.env`, `.git`, build output, or database files.

## Build and test

From the project root:

```bash
# Backend
cd backend
mvn test
cd ..

# Flutter
cd flutter
flutter pub get
flutter analyze
flutter test
cd ..

# Full isolated QA (requires Docker)
bash test/run-qa.sh
```

Then start the development stack:

```bash
docker compose up -d --build
docker compose ps
```

The dev PostgreSQL port remains localhost-only (`127.0.0.1:5432`). For production, use `docker compose -f compose.yaml -f compose.prod.yaml up -d --build`; the database port is not published.

## Validation status

Static checks executed while preparing this archive: Python smoke-test syntax, QA shell syntax, Maven POM XML parsing, version/build reference consistency and planner smoke-test presence. Maven and Flutter were not installed in the patch-building environment, and Docker was unavailable, so Java tests, Flutter analysis/tests, database migration execution and end-to-end QA remain **not run**. Run the commands above before using this patch with real family data.
