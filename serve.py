"""Tailnet static site with an isolated, in-memory release converter."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import subprocess
import sys
from threading import BoundedSemaphore

ROOT = Path(__file__).resolve().parent
slots = BoundedSemaphore(2)


class Handler(SimpleHTTPRequestHandler):
    def reply(self, status, data):
        self.send_response(status)
        self.send_header('Content-Type', 'text/plain; charset=utf-8')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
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
