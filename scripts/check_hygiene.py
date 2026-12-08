"""Check the project protocol (AGENTS.md): worktrees, branches, personal data, artifacts layout. Read-only.

  python3 scripts/check_hygiene.py            # everything
  python3 scripts/check_hygiene.py --quick    # what the pre-commit hook runs
Exit code 1 on any FAIL.
"""
import argparse, re, subprocess, sys, time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / 'artifacts'
ART_ROOT_OK = {'backups', 'data'}
# Personal data never goes into Git: this repo is public.
PERSONAL = re.compile(r'(^|/)([^/]*backup[^/]*\.json|finance-[^/]*\.json|[^/]*\.(csv|ofx|qfx|qif))$', re.I)
PERSONAL_OK = {'tests/fixture-backup.json'}
BINARY = re.compile(r'\.(zip|tar|gz|bundle|sqlite|db|pdf|xlsx?)$', re.I)
MAX_BRANCH_AGE_DAYS = 7
fails = warns = 0


def git(*a):
    return subprocess.run(['git', '-C', str(ROOT), *a], stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                          universal_newlines=True).stdout.strip()


def fail(msg):
    global fails
    fails += 1
    print('FAIL ' + msg)


def warn(msg):
    global warns
    warns += 1
    print('WARN ' + msg)


def check_worktrees():
    common = Path(git('rev-parse', '--git-common-dir'))
    main = ((ROOT / common).resolve() if not common.is_absolute() else common.resolve()).parent
    allowed = main.parent / f'{main.name}-wt'
    for line in git('worktree', 'list', '--porcelain').splitlines():
        if line.startswith('worktree '):
            w = Path(line[9:])
            if w.resolve() != main.resolve() and allowed.resolve() not in w.resolve().parents:
                fail(f'worktree outside {allowed}: {w}')


def check_branches():
    archived = set(git('tag', '-l', 'archive/*', '--format=%(objectname) %(*objectname)').split())
    now = time.time()
    for line in git('for-each-ref', 'refs/heads',
                    '--format=%(refname:short) %(objectname) %(committerdate:unix)').splitlines():
        name, sha, ts = line.split()
        if name == 'main':
            continue
        if not re.match(r'^(claude|codex|exp|fix|docs)/[a-z0-9._-]+$', name):
            warn(f'branch name {name}: use claude/, codex/, exp/, fix/ or docs/ + lowercase topic')
        merged = subprocess.run(['git', '-C', str(ROOT), 'merge-base', '--is-ancestor', sha, 'main']).returncode == 0
        if merged or sha in archived:
            warn(f'branch {name} is {"merged" if merged else "archived"}: delete it (and its worktree)')
        elif (now - int(ts)) / 86400 > MAX_BRANCH_AGE_DAYS:
            fail(f'branch {name} untouched for {(now - int(ts)) / 86400:.0f} days: merge or archive it')


def check_repo_files(quick):
    staged = git('diff', '--cached', '--name-only', '--diff-filter=AM').splitlines()
    for f in staged:
        if f == 'artifacts' or f.startswith('artifacts/'):
            fail(f'{f}: the artifacts link and its contents never go into Git')
        elif PERSONAL.search(f) and f not in PERSONAL_OK:
            fail(f'personal data staged for commit: {f} (belongs in artifacts/backups/)')
        elif BINARY.search(f):
            fail(f'binary/data file staged for commit: {f} (belongs in artifacts/)')
    if not quick:
        for f in git('ls-files').splitlines():
            if (PERSONAL.search(f) and f not in PERSONAL_OK) or BINARY.search(f):
                warn(f'data file tracked in Git: {f}')


def check_artifacts():
    if not ART.exists():
        warn('artifacts link missing (scripts/link_artifacts.sh or .ps1)')
        return
    if not ART.is_symlink():
        fail('artifacts is a real folder, not a link: move its contents to ~/artifacts/<project>/')
    for p in ART.iterdir():
        if p.name != '.DS_Store' and not p.name.startswith('.st') and p.name not in ART_ROOT_OK:  # .st* = Syncthing
            fail(f'artifacts/{p.name}: only {sorted(ART_ROOT_OK)} may sit at the artifacts root')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--quick', action='store_true')
    a = ap.parse_args()
    check_worktrees()
    if not a.quick:
        check_branches()
    check_repo_files(a.quick)
    check_artifacts()
    print(f'{"OK" if not fails else "NOT OK"}: {fails} fail, {warns} warn')
    sys.exit(1 if fails else 0)


if __name__ == '__main__':
    main()
