#!/usr/bin/env bash
# Create the ignored `artifacts` link in this clone or worktree. Safe to re-run.
#   scripts/link_artifacts.sh [target]     (default: ~/artifacts/<project>)
set -euo pipefail
ROOT="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
MAIN="$(cd "$(git -C "$ROOT" rev-parse --git-common-dir)/.." && pwd)"
PROJECT="$(basename "$MAIN")"
TARGET="${1:-$HOME/artifacts/$PROJECT}"
LINK="$ROOT/artifacts"

if [ -L "$LINK" ]; then
    echo "Link exists: $LINK -> $(readlink "$LINK")"
elif [ -e "$LINK" ]; then
    echo "ERROR: $LINK is a real folder, not a link. Move its contents into $TARGET first." >&2; exit 1
else
    mkdir -p "$TARGET"/backups "$TARGET"/data
    ln -s "$TARGET" "$LINK"
    echo "Created: $LINK -> $TARGET"
fi
