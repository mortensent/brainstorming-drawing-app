"""The read-only data folder that Side quest plots files from."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import sys
import tempfile
import threading
import unittest
from urllib.error import HTTPError
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'server'))
from data_folder import DataFolder  # noqa: E402


class DataFolderTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name).resolve() / 'data'
        self.folder = DataFolder(self.root)
        (self.root / 'runs').mkdir()
        (self.root / 'runs' / 'week 12.csv').write_text('a,b\n1,2\n')
        (self.root / 'pump.xlsx').write_bytes(b'PK')
        (self.root / 'notes.docx').write_text('no')
        (self.root / '.hidden.csv').write_text('no')
        (self.root / '~$pump.xlsx').write_text('no')
        self.secret = Path(self.tmp.name).resolve() / 'secret.csv'
        self.secret.write_text('no')
        os.symlink(self.secret, self.root / 'link.csv')
        os.symlink(self.secret.parent, self.root / 'up')
        os.utime(self.root / 'pump.xlsx', (1000, 1000))
        folder = self.folder

        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                if not folder.serve(self):
                    self.send_error(418)

            def log_message(self, *args):
                pass

        self.server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.tmp.cleanup()

    def get(self, path):
        try:
            with urlopen(f'http://127.0.0.1:{self.server.server_address[1]}{path}', timeout=5) as r:
                return r.status, r.headers, r.read()
        except HTTPError as e:
            with e:
                return e.code, e.headers, e.read()

    def test_list_newest_first_without_hidden_links_or_other_kinds(self):
        for path in ('/api/data', '/api/data/'):
            status, headers, body = self.get(path)
            self.assertEqual((status, headers['Content-Type'], headers['Cache-Control']), (200, 'application/json', 'no-store'))
            got = json.loads(body)
            self.assertEqual(got['folder'], str(self.root))
            self.assertEqual([f['path'] for f in got['files']], ['runs/week 12.csv', 'pump.xlsx'])
            self.assertEqual(got['files'][1]['mtime'], 1000_000)

    def test_a_file_with_its_time(self):
        status, headers, body = self.get('/api/data/runs/week%2012.csv')
        self.assertEqual((status, body), (200, b'a,b\n1,2\n'))
        self.assertEqual(int(headers['X-Mtime']), int((self.root / 'runs' / 'week 12.csv').stat().st_mtime * 1000))
        self.assertEqual(self.get('/api/data/pump.xlsx')[1]['X-Mtime'], '1000000')

    def test_nothing_outside_the_folder(self):
        for path in ('/api/data/../secret.csv', '/api/data/%2e%2e/secret.csv', '/api/data/..%2fsecret.csv', '/api/data/runs/..%2f..%2fsecret.csv',
                     '/api/data//etc/passwd', '/api/data/link.csv', '/api/data/up/secret.csv', '/api/data/.hidden.csv', '/api/data/~$pump.xlsx',
                     '/api/data/notes.docx', '/api/data/runs', '/api/data/missing.csv', '/api/data/a%00.csv', '/api/data/..%5csecret.csv'):
            self.assertEqual(self.get(path)[0], 404, path)

    def test_other_addresses_are_left_alone(self):
        self.assertEqual(self.get('/api/other')[0], 418)
        self.assertEqual(self.get('/api/database')[0], 418)


if __name__ == '__main__':
    unittest.main()
