# Project status
Last updated: 2026-12-31

## Next actions
1. Test branch `claude/project-thread-gzhh1x` locally (Notebook, budget months, "Paid with"), then merge to `main` (releases it).
2. Consider counting only the interest part of loan payments as spending (the principal is debt paydown), like card payments.

## Decisions
- 2026-12-31: Notebook = one free-text note per month in the new `notebook` collection (`note-YYYY-MM`, IndexedDB v5); older backups import unchanged. "Paid with" stores `accountId` on card and loan payments: it lowers the linked cash asset, never counts as spending, and is skipped when the same payment was also logged as a transaction from that account (same amount, within 5 days).
- 2026-12-31: `sw.js` installs files with `cache: "reload"`, so a release can't fill its new cache with old files.
- 2026-12-08: Monthly cash flow counts card purchases when made and card interest/fees as spending; card payments are transfers, shown as money paid off older card balances. Card charges that match a logged transaction (same amount, credit account, within 5 days) count once. (Overview "saved" ignored card interest and card-only charges, and didn't show card payments.)
- 2026-12-08: Adopted the agent-safe layout from research-repo-setup.md (worktrees in `../finance-drive-wt/`, backups in `~/artifacts/finance-drive/backups/` behind the `artifacts` link, pre-commit hygiene hook). Results tracks, run folders and cluster rules left out: they don't apply to a web app.

## Current state
- Deployed from `main` to GitHub Pages; tests run in GitHub Actions on push and PRs.
