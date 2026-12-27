"""Build the standalone pages. No network or third-party packages required."""
import argparse
import json
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / 'src'
INCLUDE = re.compile(r'/\* @inline ([\w./-]+) \*/')


def expand(path):
    if path == SRC / 'apps.json':
        manifest = json.loads((ROOT / 'app/apps.json').read_text(encoding='utf8'))
        return json.dumps(manifest['apps']).replace('<', r'\u003c')
    return INCLUDE.sub(lambda m: expand(SRC / m[1]), path.read_text(encoding='utf8'))


def build(check):
    for name, target in [('linkboard', 'app/index.html'), ('sidequest', 'app/sidequest/index.html'),
                         ('floorplan', 'app/floorplan/index.html'), ('plotline', 'app/plotline/index.html'),
                         ('partlist', 'app/partlist/index.html')]:
        html = expand(SRC / name / 'index.html')
        page = ROOT / target
        if check:
            if html != page.read_text(encoding='utf8'):
                raise SystemExit(f'{target} is stale. Run python3 build.py')
        else:
            page.parent.mkdir(parents=True, exist_ok=True)
            page.write_text(html, encoding='utf8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--check', action='store_true')
    parser.add_argument('--android', action='store_true', help='Stage the apps and their runtime assets')
    args = parser.parse_args()
    build(args.check)
    if args.android:
        # Never ship local demo decks, imports, or other user files in an APK.
        dest = ROOT / '.android-web'
        if dest.exists():
            shutil.rmtree(dest)
        (dest / 'sidequest').mkdir(parents=True)
        (dest / 'floorplan').mkdir(parents=True)
        (dest / 'plotline').mkdir(parents=True)
        (dest / 'partlist').mkdir(parents=True)
        for name in ['index.html', 'apps.json', 'sidequest/index.html', 'floorplan/index.html', 'plotline/index.html',
                     'partlist/index.html']:
            shutil.copyfile(ROOT / 'app' / name, dest / name)
        for name in ['step', 'plotly']:
            shutil.copytree(ROOT / 'app/sidequest' / name, dest / 'sidequest' / name)
