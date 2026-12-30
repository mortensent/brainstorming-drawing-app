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
                         ('partlist', 'app/partlist/index.html'), ('guidebook', 'app/guidebook/index.html'),
                          ('link', 'app/link/index.html')]:
        html = expand(SRC / name / 'index.html')
        page = ROOT / target
        if check:
            if html != page.read_text(encoding='utf8'):
                raise SystemExit(f'{target} is stale. Run python3 build.py')
        else:
            page.parent.mkdir(parents=True, exist_ok=True)
            page.write_text(html, encoding='utf8')


def stage(dest):
    # Never ship local demo decks, imports, or other user files in an app.
    if dest.exists():
        shutil.rmtree(dest)
    for name in ['index.html', 'apps.json', 'sidequest/index.html', 'floorplan/index.html', 'plotline/index.html',
                 'partlist/index.html', 'guidebook/index.html', 'link/index.html']:
        (dest / name).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(ROOT / 'app' / name, dest / name)
    for name in ['step', 'plotly']:
        shutil.copytree(ROOT / 'app/sidequest' / name, dest / 'sidequest' / name)


def fonts(dest):
    """The two fonts the pages use, from the packages in desktop/node_modules."""
    dest.mkdir()
    css = []
    for name, family, weights in [('inter', 'Inter', '100 900'), ('jetbrains-mono', 'JetBrains Mono', '100 800')]:
        package = ROOT / 'desktop/node_modules/@fontsource-variable' / name
        shutil.copyfile(package / 'LICENSE', dest / f'{name}-license.txt')
        for part, chars in json.loads((package / 'unicode.json').read_text(encoding='utf8')).items():
            file = f'{name}-{part}-wght-normal.woff2'
            shutil.copyfile(package / 'files' / file, dest / file)
            css.append(f"@font-face{{font-family:'{family}';font-style:normal;font-display:swap;font-weight:{weights};"
                       f"src:url(app://linkboard/fonts/{file}) format('woff2');unicode-range:{chars}}}")
    (dest / 'fonts.css').write_text('\n'.join(css) + '\n', encoding='utf8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--check', action='store_true')
    parser.add_argument('--android', action='store_true', help='Stage the apps and their runtime assets')
    parser.add_argument('--desktop', action='store_true', help='Stage the same for the Windows app, with its fonts')
    args = parser.parse_args()
    build(args.check)
    if args.android:
        stage(ROOT / '.android-web')
    if args.desktop:
        web = ROOT / 'desktop/web'
        stage(web)
        fonts(web / 'fonts')
