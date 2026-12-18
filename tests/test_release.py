"""Small synthetic IPC boards exercise the same process as the hosted importer."""
import io
import json
from pathlib import Path
import subprocess
import sys
import unittest
import zipfile


def pack(*refs):
    stream = io.BytesIO()
    with zipfile.ZipFile(stream, 'w') as z:
        z.writestr('other.xml', '<Ignored/>')
        z.writestr('private.txt', 'DO_NOT_EXPORT')
        for ref in refs:
            z.writestr(f'ASM-{ref}/Rev_A/IPC/board.cvg', f'''<IPC-2581>
              <Layer name="Top" layerFunction="SIGNAL" side="TOP"/>
              <Component refDes="{ref}" layerRef="Top"><Location x="1" y="1"/></Component>
              <LayerFeature layerRef="Top"><Set/></LayerFeature></IPC-2581>''')
    return stream.getvalue()


def convert(data, **options):
    return subprocess.run([sys.executable, str(Path(__file__).resolve().parents[1] /
                           'release_import/convert.py'), json.dumps(options)],
                          input=data, capture_output=True)


class ReleaseTests(unittest.TestCase):
    def test_variants(self):
        a, b = pack('R1', 'C1'), pack('R2')
        self.assertEqual(len(json.loads(convert(a).stdout)), 2)
        result = convert(a+b, split=len(a), old=1, new=0)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertNotIn(b'DO_NOT_EXPORT', result.stdout)
        data = json.loads(result.stdout.split(b'const payload=', 1)[1].split(b';\n', 1)[0])
        self.assertEqual(data['diff']['components']['removed'][0]['ref'], 'C1')
        self.assertEqual(data['diff']['components']['added'][0]['ref'], 'R2')

    def test_single(self):
        result = convert(pack('J1'), new=0)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn(b'"ref":"J1"', result.stdout)

    def test_invalid(self):
        for data in [b'bad zip', pack()]:
            self.assertNotEqual(convert(data).returncode, 0)
        self.assertNotEqual(convert(pack('R1'), new=2).returncode, 0)


if __name__ == '__main__':
    unittest.main()
