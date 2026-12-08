# Workflow

## Machines
| Machine | Role | Code | Data root |
|---|---|---|---|
| MacBook Air | development | `~/finance-drive` (main checkout) + `~/finance-drive-wt/` | `~/artifacts/finance-drive/` |
| GitHub Pages | production | `main` of `rispace/my-finance` | users' own devices and Google Drives |

## Run locally
```bash
python3 -m http.server 8000        # in the checkout or worktree, then open http://localhost:8000
```
`localhost` has its own storage, separate from the deployed site. Import a backup from
`artifacts/backups/` (Settings → Import backup) and stay signed out of Google while testing.
After changing files, hard-refresh (the service worker caches the app).

## Tests
```bash
node tests/merge.test.mjs && node tests/calc.test.mjs && node tests/earnings.test.mjs
```
The same tests run in GitHub Actions (`.github/workflows/tests.yml`) on every push to `main` and every PR.

## Git flow
- `main` is only changed by the user (merge or PR). Pushing `main` deploys to GitHub Pages.
- Every task: `python3 scripts/new_worktree.py <agent>/<topic>` → work → test → commit → push →
  merge or archive → `python3 scripts/remove_worktree.py <branch> --delete-branch`.
- First time in a new clone: `bash scripts/link_artifacts.sh` and `git config core.hooksPath .githooks`.

## Backups
- Download from the app: Settings → Full backup. Save to `~/artifacts/finance-drive/backups/finance-backup-YYYY-MM-DD.json`.
- Never edit a backup in place; never commit one.
