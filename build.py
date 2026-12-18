"""Build the standalone pages. No network or third-party packages required."""
import argparse
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / 'src'
INCLUDE = re.compile(r'/\* @inline ([\w./-]+) \*/')


def expand(path):
    return INCLUDE.sub(lambda m: expand(SRC / m[1]), path.read_text(encoding='utf8'))


def build(check):
    for name, target in [('linkboard', 'app/index.html'), ('sidequest', 'app/sidequest/index.html')]:
        html = expand(SRC / name / 'index.html')
        page = ROOT / target
        if check:
            if html != page.read_text(encoding='utf8'):
                raise SystemExit(f'{target} is stale. Run python3 build.py')
        else:
            page.write_text(html, encoding='utf8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--check', action='store_true')
    build(parser.parse_args().check)
