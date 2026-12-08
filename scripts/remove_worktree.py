"""Remove a worktree safely: unlink every link inside it first, so nothing can reach the real artifacts.

  python3 scripts/remove_worktree.py <branch or path> [--delete-branch]
Refuses the main checkout and dirty worktrees. --delete-branch only if merged into main or tagged archive/*.
"""
import argparse, os, subprocess, sys
from pathlib import Path


def git(*a, cwd, check=True):
    r = subprocess.run(['git', *a], cwd=cwd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, universal_newlines=True)
    if check and r.returncode:
        sys.exit(f'git {" ".join(a)} failed:\n{r.stderr}')
    return r.stdout.strip()


def is_link(e):
    return e.is_symlink() or (hasattr(e, 'is_junction') and e.is_junction())


def find_links(root):
    links, stack = [], [root]
    while stack:
        d = stack.pop()
        with os.scandir(d) as it:
            for e in it:
                if e.name == '.git':
                    continue
                if is_link(e):
                    links.append(Path(e.path))
                elif e.is_dir(follow_symlinks=False):
                    stack.append(e.path)
    return links


def unlink(p):
    if os.name == 'nt' and p.is_dir():
        os.rmdir(p)          # removes the junction itself, not its target
    else:
        os.unlink(p)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('target')
    ap.add_argument('--delete-branch', action='store_true')
    a = ap.parse_args()
    here = Path(__file__).resolve().parent
    common = Path(git('rev-parse', '--git-common-dir', cwd=here))
    main_root = ((here / common).resolve() if not common.is_absolute() else common.resolve()).parent

    entries, cur = [], {}
    for line in git('worktree', 'list', '--porcelain', cwd=main_root).splitlines() + ['']:
        if not line:
            if cur:
                entries.append(cur)
            cur = {}
        elif line.startswith('worktree '):
            cur['path'] = Path(line[9:])
        elif line.startswith('branch '):
            cur['branch'] = line[7:].replace('refs/heads/', '', 1)
    match = [e for e in entries if e.get('branch') == a.target or
             (Path(a.target).exists() and e['path'].resolve() == Path(a.target).resolve())]
    if not match:
        sys.exit(f'No worktree for "{a.target}".')
    path, branch = match[0]['path'], match[0].get('branch')
    if path.resolve() == main_root.resolve():
        sys.exit('Refusing to remove the main checkout.')
    if path.exists():
        status = git('status', '--porcelain', cwd=path)
        if status:
            sys.exit(f'{path} has uncommitted or untracked files:\n{status}')
        for link in find_links(path):
            unlink(link)
            print(f'unlinked {link}')
        if find_links(path):
            sys.exit('Links still present, stopping.')
    git('worktree', 'remove', str(path), cwd=main_root)
    git('worktree', 'prune', cwd=main_root)
    print(f'removed worktree {path}')

    if a.delete_branch and branch:
        sha = git('rev-parse', branch, cwd=main_root)
        merged = subprocess.run(['git', 'merge-base', '--is-ancestor', branch, 'main'], cwd=main_root).returncode == 0
        tags = git('tag', '-l', 'archive/*', '--points-at', sha, cwd=main_root)
        if not (merged or tags):
            sys.exit(f'Branch {branch} kept: not merged and no archive tag. Archive it first:\n'
                     f'  git tag -a archive/{branch} {branch} -m "why" && git push origin refs/tags/archive/{branch}')
        git('branch', '-D', branch, cwd=main_root)
        print(f'deleted branch {branch}')


if __name__ == '__main__':
    main()
