# Publish Portfolio on GitHub

The distribution includes a Git bundle at the ZIP root beside the Portfolio folder. It contains the initial main commit, including the app, tests and documentation. Use the bundle to publish the exact snapshot without adding local secrets or generated files. An ordinary GitHub clone does not need the bundle.

## First publication on macOS

Install Git and GitHub CLI if missing. Run these commands from the directory containing the extracted bundle. Verify the signed-in personal account before creating the repository.

```bash
gh auth login --hostname github.com --web --git-protocol https
gh auth setup-git
gh api user --jq .login
git clone -b main Portfolio.bundle portfolio-main
cd portfolio-main
git bundle verify ../Portfolio.bundle
git log -1 --oneline
gh repo create portfolio --private --source=. --remote=origin --push
gh repo view --json url,visibility,defaultBranchRef
git rev-parse HEAD
git ls-remote origin refs/heads/main
```

Expect PRIVATE, main and identical commit IDs. If the repository already exists, stop and inspect its owner, visibility and history. Never force-push. For a verified empty private repository, add its HTTPS URL as origin and use `git push -u origin main`.

## Later updates

Work in the clone. Pull with `git pull --ff-only`, run `bash test/run-qa.sh`, inspect the report and review `git status --short`. Stage specific source files and check `git diff --cached` before committing. Keep actual credentials, API keys, local data, workbook exports, test output and backups out of Git. Push reviewed commits with `git push origin main`.
