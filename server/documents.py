"""Documents from every app, kept on the server so any device can open them: /api/files.

GET    /api/files                 the list, newest first: kind, id, title, updated, rev, size, by, mark
GET    /api/files/<kind>/<id>     the document, as the app packed it. ?meta=1 gives only its line in the list
                                  ?rev=<n> asks for that version, while it is still kept
PUT    /api/files/<kind>/<id>     saves it. If-Match says which version it was made from (0 for a new one);
                                  a different version on the server answers 409 with that version's line
DELETE /api/files/<kind>/<id>     removes it

A version is a number that goes up with every save. `mark` is a fingerprint worked out by the app, so a
device whose answer got lost can see that its save did arrive.

Earlier versions that another device may still have are kept, so that device and a newer one can be brought
to the same version. A run of saves from one device within ten minutes leaves only the last of them.
"""
import json
import re
import sqlite3
import threading
import time
import zlib
from urllib.parse import parse_qs, unquote, urlparse

KINDS = ('drawing', 'deck', 'floorplan', 'plotline', 'partlist', 'guide')
ID = re.compile(r'[\w.:-]{1,120}', re.ASCII)
LIMIT = 200 * 1024 ** 2
KEEP, KEEP_BYTES = 20, 300 * 1024 ** 2  # earlier versions of one document
FIELDS = 'kind, id, title, updated, rev, size, device, mark'


class Documents:
    def __init__(self, path):
        self.lock = threading.Lock()
        self.db = sqlite3.connect(path, check_same_thread=False, timeout=10)
        self.db.execute('PRAGMA journal_mode=WAL')
        self.db.execute('''CREATE TABLE IF NOT EXISTS documents (
            kind TEXT NOT NULL, id TEXT NOT NULL, title TEXT NOT NULL, updated INTEGER NOT NULL,
            rev INTEGER NOT NULL, size INTEGER NOT NULL, device TEXT NOT NULL, mark TEXT NOT NULL,
            data BLOB NOT NULL, PRIMARY KEY (kind, id))''')
        self.db.execute('''CREATE TABLE IF NOT EXISTS versions (
            kind TEXT NOT NULL, id TEXT NOT NULL, title TEXT NOT NULL, updated INTEGER NOT NULL,
            rev INTEGER NOT NULL, size INTEGER NOT NULL, device TEXT NOT NULL, mark TEXT NOT NULL,
            data BLOB NOT NULL, PRIMARY KEY (kind, id, rev))''')
        # Which versions were handed out: some device has those.
        self.db.execute('CREATE TABLE IF NOT EXISTS taken (kind TEXT, id TEXT, rev INTEGER, PRIMARY KEY (kind, id, rev))')
        self.db.commit()

    @staticmethod
    def line(row):
        return dict(zip(('kind', 'id', 'title', 'updated', 'rev', 'size', 'by', 'mark'), row)) if row else None

    def list(self):
        with self.lock:
            rows = self.db.execute(f'SELECT {FIELDS} FROM documents ORDER BY updated DESC').fetchall()
        return [self.line(r) for r in rows]

    def meta(self, kind, id, rev=None):
        with self.lock:
            return self._meta(kind, id) if rev is None else self.line(self._find(FIELDS, kind, id, rev))

    def _meta(self, kind, id):
        return self.line(self.db.execute(f'SELECT {FIELDS} FROM documents WHERE kind=? AND id=?', (kind, id)).fetchone())

    def _find(self, fields, kind, id, rev):
        for table in ('documents', 'versions'):
            row = self.db.execute(f'SELECT {fields} FROM {table} WHERE kind=? AND id=? AND rev=?', (kind, id, rev)).fetchone()
            if row:
                return row

    def get(self, kind, id, rev=None):
        """The line and the document it belongs to, read together."""
        with self.lock:
            if rev is None:
                row = self.db.execute(f'SELECT {FIELDS}, data FROM documents WHERE kind=? AND id=?', (kind, id)).fetchone()
            else:
                row = self._find(FIELDS + ', data', kind, id, rev)
            if row:
                with self.db:
                    self.db.execute('INSERT OR IGNORE INTO taken VALUES(?,?,?)', (kind, id, row[4]))
        return (self.line(row[:-1]), zlib.decompress(row[-1])) if row else (None, None)

    def put(self, kind, id, body, title, base, device='', mark=''):
        """(True, line) once saved, or (False, line) when the server holds another version than `base`."""
        packed = zlib.compress(body, 1)
        with self.lock:
            now = self._meta(kind, id)
            if (now['rev'] if now else 0) != base:
                return False, now
            # A document that was removed and is saved again must not repeat a version number.
            rev = max(base + 1, int(time.time()))
            with self.db:
                if now:
                    self._keep(kind, id, now, device)
                self.db.execute(
                    'INSERT OR REPLACE INTO documents(kind, id, title, updated, rev, size, device, mark, data) '
                    'VALUES(?,?,?,?,?,?,?,?,?)',
                    (kind, id, title, int(time.time() * 1000), rev, len(body), device, mark, packed))
            return True, self._meta(kind, id)

    def _keep(self, kind, id, now, device):
        """Puts the version that is about to be replaced aside, if a device may still have it."""
        key = (kind, id, now['rev'])
        taken = self.db.execute('SELECT 1 FROM taken WHERE kind=? AND id=? AND rev=?', key).fetchone()
        if not taken and now['by'] == device and time.time() * 1000 - now['updated'] < 600_000:
            return
        self.db.execute(f'INSERT OR REPLACE INTO versions({FIELDS}, data) '
                        f'SELECT {FIELDS}, data FROM documents WHERE kind=? AND id=? AND rev=?', key)
        total = 0
        rows = self.db.execute('SELECT rev, length(data) FROM versions WHERE kind=? AND id=? ORDER BY rev DESC', key[:2]).fetchall()
        for n, (rev, size) in enumerate(rows):
            total += size
            if n >= KEEP or n and total > KEEP_BYTES:
                self.db.execute('DELETE FROM versions WHERE kind=? AND id=? AND rev=?', (kind, id, rev))
        self.db.execute('DELETE FROM taken WHERE kind=? AND id=? AND rev<=?', key)

    def remove(self, kind, id):
        with self.lock, self.db:
            for table in ('documents', 'versions', 'taken'):
                self.db.execute(f'DELETE FROM {table} WHERE kind=? AND id=?', (kind, id))

    def serve(self, handler, method):
        """Answers a request under /api/files. False when it is for somebody else."""
        url = urlparse(handler.path)
        if url.path != '/api/files' and not url.path.startswith('/api/files/'):
            return False
        where = [unquote(p) for p in url.path.split('/')[3:]]
        if not where:
            if method != 'GET':
                self._json(handler, 405, {'error': 'Not allowed'})
            else:
                self._json(handler, 200, {'files': self.list()})
            return True
        if len(where) != 2 or where[0] not in KINDS or not ID.fullmatch(where[1]):
            self._unread(handler)
            self._json(handler, 404, {'error': 'Not found'})
            return True
        kind, id = where
        if method == 'GET':
            asked = parse_qs(url.query)
            rev = asked.get('rev', [None])[0]
            if rev is not None and not re.fullmatch(r'\d{1,15}', rev, re.ASCII):
                self._json(handler, 400, {'error': 'A version is a number'})
                return True
            rev = None if rev is None else int(rev)
            if asked.get('meta'):
                line = self.meta(kind, id, rev)
                self._json(handler, 200 if line else 404, line or {'error': 'Not found'})
                return True
            line, body = self.get(kind, id, rev)
            if not line:
                self._json(handler, 404, {'error': 'Not found'})
            else:
                self._send(handler, 200, body, {'X-Rev': str(line['rev'])})
        elif method == 'DELETE':
            self.remove(kind, id)
            self._send(handler, 204, b'')
        elif method == 'PUT':
            self._put(handler, kind, id)
        else:
            self._unread(handler)
            self._json(handler, 405, {'error': 'Not allowed'})
        return True

    def _put(self, handler, kind, id):
        size, base = handler.headers.get('Content-Length', ''), handler.headers.get('If-Match', '').strip('"')
        if not size.isdigit() or not base.isdigit():
            self._unread(handler)
            return self._json(handler, 400, {'error': 'Say how long it is and which version it was made from'})
        if int(size) > LIMIT:
            self._unread(handler)
            return self._json(handler, 413, {'error': 'Larger than the 200 MB this server takes'})
        handler.connection.settimeout(120)
        body = handler.rfile.read(int(size))
        if len(body) != int(size):
            handler.close_connection = True
            return
        try:
            doc = json.loads(body)
            if not isinstance(doc, dict) or doc.get('schemaKind') != kind or doc.get('id') != id:
                raise ValueError
        except (ValueError, RecursionError):
            return self._json(handler, 400, {'error': 'That is not a document of this kind'})
        text = lambda name, n: unquote(handler.headers.get(name, ''))[:n]
        saved, line = self.put(kind, id, body, str(doc.get('title') or 'Untitled')[:200], int(base),
                               text('X-Device', 60), text('X-Mark', 60))
        self._json(handler, 200 if saved else 409, line or {'rev': 0})

    @staticmethod
    def _unread(handler):
        """The body of a refused request is still on its way, so the connection cannot be used again."""
        handler.close_connection = True

    def _json(self, handler, status, data):
        self._send(handler, status, json.dumps(data).encode())

    @staticmethod
    def _send(handler, status, body, headers=()):
        handler.send_response(status)
        handler.send_header('Content-Type', 'application/json; charset=utf-8')
        handler.send_header('X-Content-Type-Options', 'nosniff')
        handler.send_header('Cache-Control', 'no-store')
        handler.send_header('Content-Length', str(len(body)))
        for name, value in dict(headers).items():
            handler.send_header(name, value)
        handler.end_headers()
        handler.wfile.write(body)
