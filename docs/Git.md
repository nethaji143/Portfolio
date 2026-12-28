# Repository, Git and safe update workflow

The canonical repository is [nethaji143/Portfolio](https://github.com/nethaji143/Portfolio) on branch `main`. Review changes and run verification before pushing; never commit `.env`, local `.idea/` workspace/credential files, local databases/volumes, provider keys, workbook exports containing personal data, `backups/` or `test/results/`. `.idea/` is ignored in `.gitignore` and not tracked.

## Clone and verify

```bash
git clone https://github.com/nethaji143/Portfolio.git
cd Portfolio
git log -1 --oneline
git status --short
```

Check the repository visibility/remote if creating or repairing a clone:

```bash
gh repo view nethaji143/Portfolio --json url,visibility,defaultBranchRef
git ls-remote origin refs/heads/main
```

## Apply a documentation or code patch

Patches must be generated against the exact base commit and validated before application. From a clean checkout at the target base commit:

```bash
git status --short                 # must be clean (ignored local .env is fine)
git apply --check /path/to/patch.file
git apply /path/to/patch.file
git diff --stat
git diff --check
```

For the approved folder-structure migration, apply `Portfolio-Folder-Structure.patch` from the repository root against base commit `0344ffeb3667a73531b1e9872e0f32cd743ae198`. It restructures Flutter, adds generated platform runners, modularises backend Java packages, flattens QA scripts, untracks `.idea/`, and updates CI/scripts/docs without changing business rules, REST contracts or security posture. Review the full diff before committing.

## Normal update workflow

1. Start from a clean working tree; preserve local `.env` (gitignored) and any uncommitted work.
2. Pull/sync safely without rewriting published history:
   ```bash
   git pull --ff-only
   ```
3. Make a focused change following [Business-Rules.md](Business-Rules.md), [Development-Standards.md](Development-Standards.md) and [Feature-Development-Guide.md](Feature-Development-Guide.md).
4. Update affected documentation and diagrams in the same change.
5. Run relevant checks: backend tests, vault checks, syntax/Compose checks and (for runtime/release changes) `bash test/run-qa.sh`.
6. Review:
   ```bash
   git status --short
   git diff
   git diff --check
   ```
7. Stage only intended files, inspect `git diff --cached`, commit with a clear message and push `git push origin main`. Do not force-push or rewrite shared history.

## Deployment updates

Keep the existing Compose project name, `.env` passwords and PostgreSQL volume. Back up before upgrading and never run `docker compose down -v` unless intentionally erasing data. See [Deployment-README.md](Deployment-README.md), [Backup-and-Recovery.md](Backup-and-Recovery.md) and [scripts/README.md](../scripts/README.md).
