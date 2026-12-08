# AGENTS.md: instructions for AI coding agents

`CLAUDE.md` imports this file. Read all of it first. Read other files only when your task needs them.

## NON-NEGOTIABLE PROTOCOL

The pre-commit hook (`scripts/check_hygiene.py`) blocks commits that break these rules.
If a rule blocks your task, **stop and ask the user**. Never work around a rule, the hook or `.claude/settings.json`.

**1. Worktrees and branches**
- Never work in the main checkout. Start every task with
  `python3 scripts/new_worktree.py <agent>/<topic>`. It creates `../finance-drive-wt/<agent>-<topic>/` from `main`, plus the artifacts link and the hook.
- Branch names: `claude/`, `codex/`, `exp/`, `fix/`, `docs/` + a lowercase topic. One task per branch.
- At most **one** active worktree per agent. A second needs the user's OK (`--second`).
- Never create a worktree or clone anywhere else.
- When the task ends, the same day:
  1. merge (only when the user asks), or archive:
     `git tag -a archive/<branch> <branch> -m "why"` + `git push origin refs/tags/archive/<branch>`;
  2. then `python3 scripts/remove_worktree.py <branch> --delete-branch`.
  Never `git worktree remove --force`, never `rm -rf` a worktree (it contains a link to the real data).
- Push your branch before leaving a machine.

**2. Personal data: never in Git**
- This repository is **public** (GitHub Pages). Backups, exports, statements and anything with real
  amounts, names or accounts live only in `artifacts/backups/` (link to `~/artifacts/finance-drive/`).
- Tests use `tests/fixture-backup.json` (synthetic). Never copy real records into tests, docs, screenshots or commit messages.
- Only `backups/` and `data/` may sit at the artifacts root. Never overwrite or delete a backup; ask first.
- Never commit API keys or tokens. `config.js` holds only the public Google OAuth client ID.

**3. The deployed app**
- `main` is what GitHub Pages serves to every user. A push to `main` is a release.
- Bump `CACHE` in `sw.js` in every change to files the app loads, or installed apps keep the old version.
- Never change the backup format or IndexedDB collections without an import path for old backups (`js/importer.js`, `js/db.js`).
- Test with an imported backup on `localhost`, **signed out** of Google, so test data never syncs to a real Drive.

**4. Never**
- `rm -rf artifacts/...`, `git clean -x`/`-fdx`, `git reset --hard`, force-push, `git push --tags`.
- Commit backups, data, binaries or logs.
- Merge into `main` or push `main` unless the user asks.
- Report a money figure you didn't compute from code or a backup: say which backup and which function.

## Project in one paragraph
Finance is a static, offline-first personal finance PWA (vanilla JS ES modules, no build step, no server).
Data lives in IndexedDB and optionally syncs to a private folder in the user's own Google Drive.
It tracks spending, earnings, budgets, credit cards, loans, assets and investments. All money math is in
`js/calc.js` as pure functions over plain arrays, unit-tested in Node. Amounts are integer cents.

## Where to look
| Need | File |
|---|---|
| Current state, next actions | `PROJECT_STATUS.md` |
| Run locally, Git flow, deploy, backups | `docs/workflow.md` |
| All money math (budgets, cash flow, debt, portfolio) | `js/calc.js` |
| Screens | `js/views/*.js` |
| Storage, sync, import | `js/db.js`, `js/store.js`, `js/sync.js`, `js/drive.js`, `js/importer.js` |
| Tests | `tests/*.test.mjs` |
| Google OAuth setup | `docs/GOOGLE_SETUP.md` |

**Don't read or search, unless asked:** `artifacts/` (except the backup you need), `docs/screenshots/`, `icons/`.

## Session protocol
1. **Start:** read this file and `PROJECT_STATUS.md` "Next actions"; `git status`;
   `python3 scripts/check_hygiene.py` (must say OK, otherwise report); make your worktree.
2. **Before editing:** state a short plan; wait for OK on anything beyond a small fix.
3. **Test:** `node tests/merge.test.mjs && node tests/calc.test.mjs && node tests/earnings.test.mjs`;
   add a test for any change to `js/calc.js`; check the screen locally with a backup imported.
4. **End of task, always:** update `PROJECT_STATUS.md`; commit and push the branch; `check_hygiene.py`;
   merge (only when asked) or archive, then remove the worktree; report in ≤ 5 lines.
