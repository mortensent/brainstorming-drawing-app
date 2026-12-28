"""Tailnet static site with an isolated, in-memory release converter, a read-only data folder, saved documents and mounted /api storage."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import subprocess
import sys
from threading import BoundedSemaphore

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / 'server'))
from data_folder import DataFolder  # noqa: E402
from documents import Documents  # noqa: E402
import storage_server  # noqa: E402

slots = BoundedSemaphore(2)
_db = os.environ.get('LINKBOARD_DB', str(ROOT / 'server' / 'linkboard.db'))
_backend = storage_server.SqliteBackend(_db)
_ApiHandler = storage_server.make_handler(_backend)
documents = Documents(_db)
data_folder = DataFolder(os.environ.get('LINKBOARD_DATA', str(ROOT / 'data')))


class Handler(SimpleHTTPRequestHandler):
    def _proxy_api(self, method):
        if documents.serve(self, method[3:]):
            return True
        if not self.path.startswith('/api/'):
            return False
        getattr(_ApiHandler, method)(self)
        return True

    _send_json = _ApiHandler._send_json
    _send_empty = _ApiHandler._send_empty
    _read_body = _ApiHandler._read_body
    _check_share_write = _ApiHandler._check_share_write

    def do_GET(self):
        if data_folder.serve(self):
            return
        if self._proxy_api('do_GET'):
            return
        super().do_GET()

    def do_PUT(self):
        if self._proxy_api('do_PUT'):
            return
        self.send_error(404)

    def do_PATCH(self):
        if self._proxy_api('do_PATCH'):
            return
        self.send_error(404)

    def do_DELETE(self):
        if self._proxy_api('do_DELETE'):
            return
        self.send_error(404)

    def reply(self, status, data):
        self.send_response(status)
        self.send_header('Content-Type', 'text/plain; charset=utf-8')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        if self._proxy_api('do_POST'):
            return
        if self.path != '/sidequest/releases':
            return self.send_error(404)
        # A custom header requires same-origin requests in browsers.
        try:
            size = int(self.headers.get('Content-Length', ''))
            options = json.loads(self.headers.get('X-Release', ''))
            if not isinstance(options, dict) or any(
                k not in ('old', 'new', 'split') or type(v) is not int or not 0 <= v < size
                for k, v in options.items()
            ):
                raise ValueError
        except ValueError:
            return self.reply(400, b'Invalid release request.')
        if not 0 < size <= 200 * 1024**2:
            return self.reply(413, b'Choose archives totalling at most 200 MB.')
        if not slots.acquire(blocking=False):
            return self.reply(503, b'Importer busy. Try again shortly.')
        try:
            self.connection.settimeout(90)
            result = subprocess.run([sys.executable, str(ROOT / 'release_import/convert.py'),
                                     json.dumps(options)], input=self.rfile.read(size),
                                    capture_output=True, timeout=45)
            if result.returncode:
                return self.reply(422, result.stderr[:200] or b'Release too large or complex.')
            self.reply(200, result.stdout)
        except (subprocess.TimeoutExpired, TimeoutError):
            self.reply(408, b'Import timed out. Try a smaller release.')
        finally:
            slots.release()


if __name__ == '__main__':
    ThreadingHTTPServer((sys.argv[1], int(sys.argv[2])),
                        partial(Handler, directory=str(ROOT / 'app'))).serve_forever()
