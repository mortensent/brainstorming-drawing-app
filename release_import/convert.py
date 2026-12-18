"""Read selected IPC-2581 and neighbouring BOMs. No release files written to disk."""
import io
import json
from pathlib import Path
import re
import sys
import zipfile

from bom import apply_bom, read_bom
from rel_pcb import parse_ipc2581, diff_pcb

VIEWER = Path(__file__).with_name('viewer')


def boards(z):
    found = []
    for item in z.infolist():
        if item.filename.lower().endswith(('.xml', '.cvg', '.ipc', '.ipc2581')):
            with z.open(item) as stream:
                if b'IPC-2581' in stream.read(4096):
                    found.append(item)
    if not found:
        raise ValueError('No IPC-2581 board found. Include the IPC-2581 output in the release ZIP.')
    return found


def model(z, index):
    item = boards(z)[index]
    if item.file_size > 80 * 1024**2:
        raise ValueError('The selected IPC-2581 file exceeds 80 MB.')
    xml = z.read(item)
    if xml.startswith(b'PK'):
        raise ValueError('Choose a release containing uncompressed IPC-2581 XML.')
    board = parse_ipc2581(xml)
    if not board['layers']:
        raise ValueError('The selected board has no usable layers.')
    folder = item.filename.rsplit('/', 2)[0] if item.filename.count('/') >= 2 else ''
    prefix = folder + '/' if folder else ''
    boms = [i for i in z.infolist() if i.filename.startswith(prefix)
            and i.filename.lower().endswith('.xlsx') and
            re.search(r'bill of materials|\bbom\b', i.filename[len(prefix):], re.I)]
    if len(boms) == 1:
        parts = read_bom(z.read(boms[0]))['parts']
        board = apply_bom(board, {'bom_parts': parts})
    return board, folder.split('/')[-1] or item.filename.split('/')[-1]


def render(data):
    def read(name):
        return (VIEWER / name).read_text(encoding='utf8')
    code = '\n'.join(read(f) for f in ('ui.js', 'layers.js', 'pcb.js', 'bridge.js'))
    payload = json.dumps(data, separators=(',', ':'), allow_nan=False).replace('<', r'\u003c')
    return ('<style>' + read('app.css') + '.viewer{grid-template-rows:auto 1fr}'
            '</style>'
            '<div class="viewer"><div class="vt"></div><div class="vb"><div class="stage"></div>'
            '<div class="panel"><div data-extra></div></div></div></div>'
            '<script type="module">const payload=' + payload + ';\n' + code + '</script>')


def convert(body, options):
    split = options.get('split', 0)
    with zipfile.ZipFile(io.BytesIO(body[split:])) as z:
        if 'new' not in options:
            return json.dumps([i.filename for i in boards(z)])
        new, label = model(z, options['new'])
    data = dict(model=new, tagNew=label, labelNew='Later · ' + label)
    if split:
        with zipfile.ZipFile(io.BytesIO(body[:split])) as z:
            old, label = model(z, options['old'])
        data.update(old=old, tagOld=label, labelOld='Earlier · ' + label, diff=diff_pcb(old, new))
    return render(data)


if __name__ == '__main__':
    import resource
    resource.setrlimit(resource.RLIMIT_AS, (1024**3, 1024**3))
    resource.setrlimit(resource.RLIMIT_CPU, (30, 30))
    try:
        print(convert(sys.stdin.buffer.read(), json.loads(sys.argv[1])))
    except zipfile.BadZipFile:
        sys.exit('Cannot read ZIP. Check the archive and retry.')
    except ValueError as error:
        sys.exit(str(error)[:180])
    except Exception:
        sys.exit('Cannot read this board or BOM. Check the release outputs and try again.')
