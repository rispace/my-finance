# CLAUDE.md

All project instructions for AI agents live in AGENTS.md:

@AGENTS.md

## Claude Code specifics
- For anything beyond a one-line fix, use plan mode first and wait for approval.
- `.claude/settings.json` blocks destructive git/rm commands and `git worktree add/remove`
  (use `scripts/new_worktree.py` / `remove_worktree.py`). Don't work around it; ask instead.
- Don't use the built-in EnterWorktree tool; use `scripts/new_worktree.py`.
- JavaScript style: vanilla ES modules, 4-space indent, double quotes, no build step, no dependencies.
