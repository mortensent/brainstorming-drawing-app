#!/usr/bin/env bash
# Put a Windows build from CI on the private Tailscale download address. Installed copies update from there.
#   bash desktop/publish.sh            the latest successful run of this branch
#   bash desktop/publish.sh <run id>
set -euo pipefail
cd "$(dirname "$0")/.."
run=${1:-$(gh run list --branch "$(git branch --show-current)" --status success --limit 1 --json databaseId -q '.[0].databaseId')}
from=$(mktemp -d); trap 'rm -rf "$from"' EXIT
gh run download "$run" --name windows --dir "$from"
python3 -I - "$from" "$HOME/mockups/linkboard-updates/win" desktop/package.json <<'PY'
import base64, hashlib, json, os, re, shutil, sys
from pathlib import Path
source, feed, package = map(Path, sys.argv[1:])
version = json.loads(package.read_text())['version']
found = {p.name: p for p in source.rglob('*') if p.is_file()}
notes = found['latest.yml'].read_text()
if f'version: {version}\n' not in notes:
    sys.exit('This build is not version ' + version)
setup, portable = f'Linkboard-Setup-{version}.exe', f'Linkboard-Portable-{version}.exe'
digest = base64.b64encode(hashlib.sha512(found[setup].read_bytes()).digest()).decode()
if digest not in notes:
    sys.exit('The installer does not match latest.yml')
feed.mkdir(parents=True, exist_ok=True)
live = feed / 'latest.yml'
number = lambda v: tuple(map(int, v.split('.')))
if live.exists():
    old = re.search(r'^version: ([\d.]+)', live.read_text(), re.M)[1]
    if number(version) < number(old) or version == old and live.read_text() != notes:
        sys.exit(f'{old} is already published. Raise the version in desktop/package.json')
# latest.yml goes last: it is what tells installed copies that the rest is there.
for name in (setup, setup + '.blockmap', portable, 'latest.yml'):
    part = feed / (name + '.part')
    shutil.copyfile(found[name], part)
    os.replace(part, feed / name)
for name in (setup, portable):
    print('https://programming.tail26ef5.ts.net:5100/linkboard-updates/win/' + name)
PY
