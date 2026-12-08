# Project status
Last updated: 2026-12-08

## Next actions
1. Review branch `claude/card-cash-flow` locally, then merge to `main` (releases it).
2. Consider counting only the interest part of loan payments as spending (the principal is debt paydown), like card payments.

## Decisions
- 2026-12-08: Monthly cash flow counts card purchases when made and card interest/fees as spending; card payments are transfers, shown as money paid off older card balances. Card charges that match a logged transaction (same amount, credit account, within 5 days) count once. (Overview "saved" ignored card interest and card-only charges, and didn't show card payments.)
- 2026-12-08: Adopted the agent-safe layout from research-repo-setup.md (worktrees in `../finance-drive-wt/`, backups in `~/artifacts/finance-drive/backups/` behind the `artifacts` link, pre-commit hygiene hook). Results tracks, run folders and cluster rules left out: they don't apply to a web app.

## Current state
- Deployed from `main` to GitHub Pages; tests run in GitHub Actions on push and PRs.
