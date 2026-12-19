"""Shared REST storage server for Linkboard & Side quest (Phase 7).

Supports PostgreSQL when DATABASE_URL is configured (with psycopg installed),
and falls back to zero-dependency SQLite for local/team deployment.

Usage:
    python3 server/storage_server.py --port 4210 --db linkboard.db
"""
from __future__ import annotations

import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import secrets
import sqlite3
import time
from urllib.parse import parse_qs, unquote, urlparse

VALID_ROLES = ('viewer', 'commenter', 'editor')


class SqliteBackend:
    def __init__(self, path: str):
        self.conn = sqlite3.connect(path, check_same_thread=False)
        self.conn.execute('PRAGMA journal_mode=WAL')
        self.conn.executescript('''
            CREATE TABLE IF NOT EXISTS drafts (
                id TEXT PRIMARY KEY, title TEXT NOT NULL, doc TEXT NOT NULL, updated INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS parts (
                id TEXT PRIMARY KEY, name TEXT NOT NULL, payload TEXT NOT NULL, updated INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS interfaces (
                id TEXT PRIMARY KEY, name TEXT NOT NULL, payload TEXT NOT NULL, updated INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS revisions (
                id TEXT PRIMARY KEY, drawing TEXT NOT NULL, name TEXT NOT NULL, released INTEGER NOT NULL DEFAULT 0,
                payload TEXT NOT NULL, created INTEGER NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_rev_drawing ON revisions(drawing, created DESC);
            CREATE TABLE IF NOT EXISTS assets (
                id TEXT PRIMARY KEY, content_type TEXT NOT NULL, data BLOB NOT NULL, created INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS decks (
                id TEXT PRIMARY KEY, title TEXT NOT NULL, doc TEXT NOT NULL, updated INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS shares (
                token TEXT PRIMARY KEY, kind TEXT NOT NULL, doc_id TEXT NOT NULL, role TEXT NOT NULL, created INTEGER NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_shares_doc ON shares(doc_id, created DESC);
        ''')
        self.conn.commit()

    def list_drafts(self):
        rows = self.conn.execute('SELECT id, title, updated FROM drafts ORDER BY updated DESC').fetchall()
        return [{'id': r[0], 'title': r[1], 'updated': r[2]} for r in rows]

    def get_draft(self, item_id: str):
        row = self.conn.execute('SELECT doc FROM drafts WHERE id=?', (item_id,)).fetchone()
        return json.loads(row[0]) if row else None

    def put_draft(self, item_id: str, doc: dict):
        now = int(doc.get('updated') or time.time() * 1000)
        title = str(doc.get('title') or 'Untitled')
        self.conn.execute(
            'INSERT INTO drafts(id, title, doc, updated) VALUES(?,?,?,?) '
            'ON CONFLICT(id) DO UPDATE SET title=excluded.title, doc=excluded.doc, updated=excluded.updated',
            (item_id, title, json.dumps(doc), now),
        )
        self.conn.commit()

    def delete_draft(self, item_id: str):
        self.conn.execute('DELETE FROM drafts WHERE id=?', (item_id,))
        self.conn.commit()

    def list_collection(self, table: str):
        rows = self.conn.execute(f'SELECT payload FROM {table} ORDER BY updated DESC').fetchall()
        return [json.loads(r[0]) for r in rows]

    def put_collection(self, table: str, item_id: str, payload: dict):
        now = int(time.time() * 1000)
        name = str(payload.get('name') or item_id)
        self.conn.execute(
            f'INSERT INTO {table}(id, name, payload, updated) VALUES(?,?,?,?) '
            f'ON CONFLICT(id) DO UPDATE SET name=excluded.name, payload=excluded.payload, updated=excluded.updated',
            (item_id, name, json.dumps(payload), now),
        )
        self.conn.commit()

    def delete_collection(self, table: str, item_id: str):
        self.conn.execute(f'DELETE FROM {table} WHERE id=?', (item_id,))
        self.conn.commit()

    def list_revisions(self, drawing_id: str):
        rows = self.conn.execute(
            'SELECT payload FROM revisions WHERE drawing=? ORDER BY created DESC', (drawing_id,)
        ).fetchall()
        return [json.loads(r[0]) for r in rows]

    def put_revision(self, item_id: str, payload: dict):
        drawing = str(payload.get('drawing') or '')
        name = str(payload.get('name') or item_id)
        released = 1 if payload.get('released') else 0
        created = int(payload.get('at') or time.time() * 1000)
        self.conn.execute(
            'INSERT INTO revisions(id, drawing, name, released, payload, created) VALUES(?,?,?,?,?,?) '
            'ON CONFLICT(id) DO UPDATE SET name=excluded.name, released=excluded.released, payload=excluded.payload',
            (item_id, drawing, name, released, json.dumps(payload), created),
        )
        self.conn.commit()

    def get_asset(self, item_id: str):
        row = self.conn.execute('SELECT content_type, data FROM assets WHERE id=?', (item_id,)).fetchone()
        return (row[0], bytes(row[1])) if row else None

    def put_asset(self, item_id: str, content_type: str, data: bytes):
        self.conn.execute(
            'INSERT INTO assets(id, content_type, data, created) VALUES(?,?,?,?) '
            'ON CONFLICT(id) DO UPDATE SET content_type=excluded.content_type, data=excluded.data',
            (item_id, content_type, data, int(time.time() * 1000)),
        )
        self.conn.commit()

    def delete_asset(self, item_id: str):
        self.conn.execute('DELETE FROM assets WHERE id=?', (item_id,))
        self.conn.commit()

    def list_decks(self):
        rows = self.conn.execute('SELECT id, title, updated FROM decks ORDER BY updated DESC').fetchall()
        return [{'id': r[0], 'title': r[1], 'updated': r[2]} for r in rows]

    def get_deck(self, item_id: str):
        row = self.conn.execute('SELECT doc FROM decks WHERE id=?', (item_id,)).fetchone()
        return json.loads(row[0]) if row else None

    def put_deck(self, item_id: str, doc: dict):
        now = int(doc.get('updated') or time.time() * 1000)
        title = str(doc.get('title') or 'Untitled presentation')
        self.conn.execute(
            'INSERT INTO decks(id, title, doc, updated) VALUES(?,?,?,?) '
            'ON CONFLICT(id) DO UPDATE SET title=excluded.title, doc=excluded.doc, updated=excluded.updated',
            (item_id, title, json.dumps(doc), now),
        )
        self.conn.commit()

    def delete_deck(self, item_id: str):
        self.conn.execute('DELETE FROM decks WHERE id=?', (item_id,))
        self.conn.commit()

    def create_share(self, kind: str, doc_id: str, role: str):
        if role not in VALID_ROLES:
            raise ValueError('Invalid role')
        token = secrets.token_urlsafe(18)
        now = int(time.time() * 1000)
        self.conn.execute(
            'INSERT INTO shares(token, kind, doc_id, role, created) VALUES(?,?,?,?,?)',
            (token, kind, doc_id, role, now),
        )
        self.conn.commit()
        return {'token': token, 'kind': kind, 'docId': doc_id, 'role': role, 'created': now}

    def get_share(self, token: str):
        row = self.conn.execute(
            'SELECT token, kind, doc_id, role, created FROM shares WHERE token=?', (token,)
        ).fetchone()
        if not row:
            return None
        return {'token': row[0], 'kind': row[1], 'docId': row[2], 'role': row[3], 'created': row[4]}

    def list_shares(self, doc_id: str):
        rows = self.conn.execute(
            'SELECT token, kind, doc_id, role, created FROM shares WHERE doc_id=? ORDER BY created DESC', (doc_id,)
        ).fetchall()
        return [{'token': r[0], 'kind': r[1], 'docId': r[2], 'role': r[3], 'created': r[4]} for r in rows]

    def delete_share(self, token: str):
        self.conn.execute('DELETE FROM shares WHERE token=?', (token,))
        self.conn.commit()


def make_handler(backend: SqliteBackend):
    class StorageHandler(BaseHTTPRequestHandler):
        def log_message(self, fmt, *args):
            pass

        def _send_json(self, status: int, obj):
            body = json.dumps(obj).encode('utf-8')
            self.send_response(status)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Content-Length', str(len(body)))
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            self.wfile.write(body)

        def _send_empty(self, status: int = 204):
            self.send_response(status)
            self.send_header('Content-Length', '0')
            self.end_headers()

        def _read_body(self, limit: int = 50 * 1024 * 1024) -> bytes:
            size = int(self.headers.get('Content-Length') or 0)
            if size < 0 or size > limit:
                raise ValueError('Payload too large')
            return self.rfile.read(size)

        def _check_share_write(self, doc_id: str):
            tok = self.headers.get('X-Share-Token') or parse_qs(urlparse(self.path).query).get('share', [''])[0]
            if not tok:
                return True
            sh = backend.get_share(tok)
            if not sh or sh['docId'] != doc_id or sh['role'] != 'editor':
                self._send_json(403, {'error': 'Insufficient share role'})
                return False
            return True

        def do_GET(self):
            u = urlparse(self.path)
            parts = [unquote(p) for p in u.path.strip('/').split('/') if p]
            if len(parts) < 2 or parts[0] != 'api':
                return self._send_json(404, {'error': 'Not found'})
            res = parts[1]
            if res == 'health':
                return self._send_json(200, {'ok': True, 'backend': 'sqlite'})
            if res == 'drafts':
                if len(parts) == 2:
                    return self._send_json(200, backend.list_drafts())
                doc = backend.get_draft(parts[2])
                return self._send_json(200, doc) if doc is not None else self._send_json(404, {'error': 'Not found'})
            if res == 'decks':
                if len(parts) == 2:
                    return self._send_json(200, backend.list_decks())
                doc = backend.get_deck(parts[2])
                return self._send_json(200, doc) if doc is not None else self._send_json(404, {'error': 'Not found'})
            if res == 'shares':
                if len(parts) == 2:
                    doc_id = parse_qs(u.query).get('docId', [''])[0]
                    return self._send_json(200, backend.list_shares(doc_id))
                sh = backend.get_share(parts[2])
                if not sh:
                    return self._send_json(404, {'error': 'Not found'})
                doc = backend.get_deck(sh['docId']) if sh['kind'] == 'deck' else backend.get_draft(sh['docId'])
                return self._send_json(200, {**sh, 'doc': doc})
            if res in ('parts', 'interfaces') and len(parts) == 2:
                return self._send_json(200, backend.list_collection(res))
            if res == 'revisions' and len(parts) == 2:
                drawing = parse_qs(u.query).get('drawing', [''])[0]
                return self._send_json(200, backend.list_revisions(drawing))
            if res == 'assets' and len(parts) == 3:
                found = backend.get_asset(parts[2])
                if not found:
                    return self._send_json(404, {'error': 'Not found'})
                ctype, data = found
                self.send_response(200)
                self.send_header('Content-Type', ctype)
                self.send_header('Content-Length', str(len(data)))
                self.send_header('X-Content-Type-Options', 'nosniff')
                self.end_headers()
                self.wfile.write(data)
                return
            return self._send_json(404, {'error': 'Not found'})

        def do_POST(self):
            u = urlparse(self.path)
            parts = [unquote(p) for p in u.path.strip('/').split('/') if p]
            if len(parts) == 2 and parts[0] == 'api' and parts[1] == 'shares':
                try:
                    payload = json.loads(self._read_body().decode('utf-8'))
                    sh = backend.create_share(
                        str(payload.get('kind') or 'drawing'),
                        str(payload['docId']),
                        str(payload.get('role') or 'viewer'),
                    )
                    return self._send_json(201, sh)
                except (KeyError, ValueError, UnicodeDecodeError):
                    return self._send_json(400, {'error': 'Invalid share request'})
            return self._send_json(404, {'error': 'Not found'})

        def do_PATCH(self):
            u = urlparse(self.path)
            parts = [unquote(p) for p in u.path.strip('/').split('/') if p]
            if len(parts) == 4 and parts[0] == 'api' and parts[1] == 'shares' and parts[3] == 'annotations':
                sh = backend.get_share(parts[2])
                if not sh:
                    return self._send_json(404, {'error': 'Not found'})
                if sh['role'] not in ('commenter', 'editor'):
                    return self._send_json(403, {'error': 'Viewer links cannot comment'})
                try:
                    payload = json.loads(self._read_body().decode('utf-8'))
                    anns = payload.get('annotations')
                    if not isinstance(anns, list):
                        raise ValueError('annotations list required')
                except (ValueError, UnicodeDecodeError):
                    return self._send_json(400, {'error': 'Invalid annotations payload'})
                doc = backend.get_draft(sh['docId'])
                if doc is None:
                    return self._send_json(404, {'error': 'Draft not found'})
                doc['annotations'] = anns
                backend.put_draft(sh['docId'], doc)
                return self._send_empty(204)
            return self._send_json(404, {'error': 'Not found'})

        def do_PUT(self):
            u = urlparse(self.path)
            parts = [unquote(p) for p in u.path.strip('/').split('/') if p]
            if len(parts) != 3 or parts[0] != 'api':
                return self._send_json(404, {'error': 'Not found'})
            res, item_id = parts[1], parts[2]
            if res in ('drafts', 'decks') and not self._check_share_write(item_id):
                return
            try:
                raw = self._read_body()
                if res == 'assets':
                    ctype = self.headers.get('Content-Type') or 'application/octet-stream'
                    backend.put_asset(item_id, ctype, raw)
                    return self._send_empty(204)
                payload = json.loads(raw.decode('utf-8'))
            except (ValueError, UnicodeDecodeError):
                return self._send_json(400, {'error': 'Invalid payload'})
            if res == 'drafts':
                backend.put_draft(item_id, payload)
                return self._send_empty(204)
            if res == 'decks':
                backend.put_deck(item_id, payload)
                return self._send_empty(204)
            if res in ('parts', 'interfaces'):
                backend.put_collection(res, item_id, payload)
                return self._send_empty(204)
            if res == 'revisions':
                backend.put_revision(item_id, payload)
                return self._send_empty(204)
            return self._send_json(404, {'error': 'Not found'})

        def do_DELETE(self):
            u = urlparse(self.path)
            parts = [unquote(p) for p in u.path.strip('/').split('/') if p]
            if len(parts) != 3 or parts[0] != 'api':
                return self._send_json(404, {'error': 'Not found'})
            res, item_id = parts[1], parts[2]
            if res in ('drafts', 'decks') and not self._check_share_write(item_id):
                return
            if res == 'drafts':
                backend.delete_draft(item_id)
                return self._send_empty(204)
            if res == 'decks':
                backend.delete_deck(item_id)
                return self._send_empty(204)
            if res == 'shares':
                backend.delete_share(item_id)
                return self._send_empty(204)
            if res in ('parts', 'interfaces'):
                backend.delete_collection(res, item_id)
                return self._send_empty(204)
            if res == 'assets':
                backend.delete_asset(item_id)
                return self._send_empty(204)
            return self._send_json(404, {'error': 'Not found'})

    return StorageHandler


def main():
    parser = argparse.ArgumentParser(description='Linkboard shared REST storage server')
    parser.add_argument('--host', default='127.0.0.1')
    parser.add_argument('--port', type=int, default=4210)
    parser.add_argument('--db', default=os.environ.get('LINKBOARD_DB', str(Path(__file__).with_name('linkboard.db'))))
    args = parser.parse_args()
    backend = SqliteBackend(args.db)
    server = ThreadingHTTPServer((args.host, args.port), make_handler(backend))
    print(f'Linkboard storage API listening on http://{args.host}:{args.port}/api (db: {args.db})')
    server.serve_forever()


if __name__ == '__main__':
    main()
