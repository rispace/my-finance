"""Create a task branch and its worktree in ../<project>-wt/, with the artifacts link. The only way to make one.

  python3 scripts/new_worktree.py claude/fix-loader
  python3 scripts/new_worktree.py exp/big-sweep main
  python3 scripts/new_worktree.py claude/other --second     # 2nd active worktree for the same agent (user OK)
Finish: python3 scripts/remove_worktree.py <branch> --delete-branch
"""
import argparse, platform, re, shutil, subprocess, sys
from pathlib import Path

BRANCH_RE = re.compile(r'^(claude|codex|exp|fix|docs)/[a-z0-9][a-z0-9._-]*$')


def git(*a, cwd, check=True):
    r = subprocess.run(['git', *a], cwd=cwd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, universal_newlines=True)
    if check and r.returncode:
        sys.exit(f'git {" ".join(a)} failed:\n{r.stderr}')
    return r


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('branch')
    ap.add_argument('base', nargs='?', default='main')
    ap.add_argument('--second', action='store_true')
    a = ap.parse_args()
    if not BRANCH_RE.match(a.branch):
        sys.exit(f'Branch "{a.branch}": use claude/, codex/, exp/, fix/ or docs/ + a lowercase topic')
    here = Path(__file__).resolve().parent
    common = Path(git('rev-parse', '--git-common-dir', cwd=here).stdout.strip())
    common = (here / common).resolve() if not common.is_absolute() else common.resolve()
    main_root = common.parent
    wt_root = main_root.parent / f'{main_root.name}-wt'
    target = wt_root / a.branch.replace('/', '-')
    if target.exists():
        sys.exit(f'{target} already exists')

    agent = a.branch.split('/')[0]
    active = [l[9:] for l in git('worktree', 'list', '--porcelain', cwd=main_root).stdout.splitlines()
              if l.startswith('worktree ') and Path(l[9:]).name.startswith(agent + '-')]
    if active and agent in ('claude', 'codex') and not a.second:
        sys.exit(f'{agent} already has an active worktree: {active}. Finish it first or pass --second (user OK).')

    git('fetch', '-q', 'origin', cwd=main_root, check=False)
    wt_root.mkdir(exist_ok=True)
    if git('show-ref', '-q', '--verify', f'refs/heads/{a.branch}', cwd=main_root, check=False).returncode == 0:
        git('worktree', 'add', str(target), a.branch, cwd=main_root)
    elif git('show-ref', '-q', '--verify', f'refs/remotes/origin/{a.branch}', cwd=main_root, check=False).returncode == 0:
        git('worktree', 'add', '--track', '-b', a.branch, str(target), f'origin/{a.branch}', cwd=main_root)
    elif shutil.which('sbatch'):
        sys.exit(f'origin/{a.branch} not found. On a cluster, branches are only checked out: push it first.')
    else:
        git('worktree', 'add', '-b', a.branch, str(target), a.base, cwd=main_root)

    if platform.system() == 'Windows':
        cmd = ['powershell', '-ExecutionPolicy', 'Bypass', '-File', str(target / 'scripts' / 'link_artifacts.ps1')]
    else:
        cmd = ['bash', str(target / 'scripts' / 'link_artifacts.sh')]
    r = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, universal_newlines=True)
    print('artifacts link: ' + ('OK' if r.returncode == 0 else 'FAILED\n' + r.stdout + r.stderr))
    git('config', 'core.hooksPath', '.githooks', cwd=main_root)
    print(f'\nWorktree ready: {target}  (branch {a.branch}, from {a.base})')
    print(f'When finished:  python3 scripts/remove_worktree.py {a.branch} --delete-branch')


if __name__ == '__main__':
    main()
