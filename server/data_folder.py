"""The data folder: CSV and Excel files on the server that Side quest can plot. Read only."""
from email.utils import formatdate
import json
import os
from pathlib import Path
import stat
from urllib.parse import quote, unquote, urlsplit

KINDS = {'.csv', '.tsv', '.txt', '.dat', '.asc', '.prn', '.xlsx', '.xlsm'}
MAX_FILES, MAX_SIZE = 2000, 60 * 1024 ** 2


class DataFolder:
    def __init__(self, root):
        self.root = Path(root).expanduser().resolve()
        try:
            self.root.mkdir(parents=True, exist_ok=True)
        except OSError:
            pass

    def list(self):
        """Every readable data file, newest first. Hidden files, links and lock files are left out."""
        found = []
        for here, folders, names in os.walk(self.root):   # does not follow links to folders
            folders[:] = sorted(f for f in folders if not f.startswith('.'))
            for name in names:
                if name.startswith(('.', '~$')) or Path(name).suffix.lower() not in KINDS:
                    continue
                path = Path(here, name)
                try:
                    info = path.lstat()
                except OSError:
                    continue
                if stat.S_ISREG(info.st_mode) and info.st_size <= MAX_SIZE:
                    found.append({'path': path.relative_to(self.root).as_posix(), 'size': info.st_size,
                                  'mtime': int(info.st_mtime * 1000)})
        found.sort(key=lambda f: -f['mtime'])
        return found[:MAX_FILES]

    def find(self, name):
        """The file behind a name from list(), or None for anything outside the folder."""
        parts = name.split('/')
        if not name or '\0' in name or '\\' in name or any(p in ('', '.', '..') or p.startswith(('.', '~$')) for p in parts):
            return None
        path = self.root.joinpath(*parts)
        try:
            if path.suffix.lower() not in KINDS or path.resolve(strict=True) != path or not path.is_file() or path.stat().st_size > MAX_SIZE:
                return None
        except OSError:
            return None
        return path

    def serve(self, handler):
        """Answers GET /api/data and /api/data/<path>. Returns False for any other address."""
        address = urlsplit(handler.path).path
        if address.rstrip('/') == '/api/data':
            return self._send(handler, 200, 'application/json', json.dumps({'folder': str(self.root), 'files': self.list()}).encode())
        if not address.startswith('/api/data/'):
            return False
        path = self.find(unquote(address[len('/api/data/'):], errors='replace'))
        if path is None:
            return self._send(handler, 404, 'application/json', b'{"error":"not found"}')
        try:
            info, body = path.stat(), path.read_bytes()
        except OSError:
            return self._send(handler, 404, 'application/json', b'{"error":"not found"}')
        return self._send(handler, 200, 'application/octet-stream', body, {
            'X-Mtime': str(int(info.st_mtime * 1000)), 'Last-Modified': formatdate(info.st_mtime, usegmt=True),
            'Content-Disposition': "attachment; filename*=UTF-8''" + quote(path.name)})

    @staticmethod
    def _send(handler, status, kind, body, headers=None):
        handler.send_response(status)
        for name, value in {'Content-Type': kind, 'Content-Length': str(len(body)), 'Cache-Control': 'no-store',
                            'X-Content-Type-Options': 'nosniff', **(headers or {})}.items():
            handler.send_header(name, value)
        handler.end_headers()
        handler.wfile.write(body)
        return True
