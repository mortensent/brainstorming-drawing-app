"""End-to-end tests for the shared REST storage server (Phase 7)."""
from http.server import ThreadingHTTPServer
import json
from pathlib import Path
import sys
import tempfile
import threading
import unittest
from urllib.error import HTTPError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'server'))
import storage_server  # noqa: E402


class StorageServerTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.backend = storage_server.SqliteBackend(str(Path(self.tmp.name) / 'test.db'))
        self.server = ThreadingHTTPServer(('127.0.0.1', 0), storage_server.make_handler(self.backend))
        self.port = self.server.server_address[1]
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.tmp.cleanup()

    def req(self, method: str, path: str, body=None, ctype='application/json'):
        data = json.dumps(body).encode('utf-8') if isinstance(body, (dict, list)) else body
        r = Request(f'http://127.0.0.1:{self.port}{path}', data=data, method=method)
        if data is not None:
            r.add_header('Content-Type', ctype)
        try:
            with urlopen(r) as resp:
                raw = resp.read()
                return resp.status, raw
        except HTTPError as err:
            return err.code, err.read()

    def test_drafts_parts_interfaces_revisions_and_assets(self):
        # Draft round-trip
        st, _ = self.req('PUT', '/api/drafts/d1', {'id': 'd1', 'title': 'Sensor PCB', 'nodes': [], 'edges': [], 'tags': []})
        self.assertEqual(st, 204)
        _, raw = self.req('GET', '/api/drafts')
        self.assertEqual(len(json.loads(raw)), 1)
        _, raw = self.req('GET', '/api/drafts/d1')
        self.assertEqual(json.loads(raw)['title'], 'Sensor PCB')

        # Parts & Interfaces
        self.req('PUT', '/api/parts/p1', {'id': 'p1', 'name': 'CAN Interface'})
        self.req('PUT', '/api/interfaces/if1', {'id': 'if1', 'name': 'JST-GH 4-pin', 'pins': [{'pin': '1', 'signal': '3V3'}]})
        self.assertEqual(json.loads(self.req('GET', '/api/parts')[1])[0]['name'], 'CAN Interface')
        self.assertEqual(json.loads(self.req('GET', '/api/interfaces')[1])[0]['name'], 'JST-GH 4-pin')

        # Revisions
        self.req('PUT', '/api/revisions/r1', {'id': 'r1', 'drawing': 'd1', 'name': 'Rev A', 'released': True, 'at': 1000})
        self.req('PUT', '/api/revisions/r2', {'id': 'r2', 'drawing': 'd1', 'name': 'Rev B', 'released': False, 'at': 2000})
        revs = json.loads(self.req('GET', '/api/revisions?drawing=d1')[1])
        self.assertEqual([r['name'] for r in revs], ['Rev B', 'Rev A'])

        # Binary asset round-trip
        blob = b'\x89PNG\r\n\x1a\ntest-payload'
        st, _ = self.req('PUT', '/api/assets/a1', blob, ctype='image/png')
        self.assertEqual(st, 204)
        st, got = self.req('GET', '/api/assets/a1')
        self.assertEqual(st, 200)
        self.assertEqual(got, blob)

        # Side quest decks CRUD
        deck = {'id': 'sq1', 'title': 'Review Deck', 'scenes': [{'id': 's1'}], 'updated': 2000}
        self.assertEqual(self.req('PUT', '/api/decks/sq1', deck)[0], 204)
        self.assertEqual(len(json.loads(self.req('GET', '/api/decks')[1])), 1)
        self.assertEqual(json.loads(self.req('GET', '/api/decks/sq1')[1])['title'], 'Review Deck')

        # Role-based share links (viewer / commenter / editor)
        st, raw = self.req('POST', '/api/shares', {'kind': 'drawing', 'docId': 'd1', 'role': 'viewer'})
        self.assertEqual(st, 201)
        sh_view = json.loads(raw)
        sh_comm = json.loads(self.req('POST', '/api/shares', {'kind': 'drawing', 'docId': 'd1', 'role': 'commenter'})[1])
        sh_edit = json.loads(self.req('POST', '/api/shares', {'kind': 'drawing', 'docId': 'd1', 'role': 'editor'})[1])
        draft_doc = {'id': 'd1', 'title': 'Sensor PCB', 'nodes': [], 'edges': [], 'tags': []}
        self.assertEqual(json.loads(self.req('GET', f"/api/shares/{sh_view['token']}")[1])['role'], 'viewer')
        self.assertEqual(self.req('PUT', f"/api/drafts/d1?share={sh_view['token']}", draft_doc)[0], 403)
        self.assertEqual(self.req('PATCH', f"/api/shares/{sh_view['token']}/annotations", {'annotations': []})[0], 403)
        self.assertEqual(self.req('PUT', f"/api/drafts/d1?share={sh_comm['token']}", draft_doc)[0], 403)
        self.assertEqual(self.req('PATCH', f"/api/shares/{sh_comm['token']}/annotations", {'annotations': [{'id': 'a1', 'text': 'Check R1'}]})[0], 204)
        self.assertEqual(json.loads(self.req('GET', '/api/drafts/d1')[1])['annotations'][0]['text'], 'Check R1')
        self.assertEqual(self.req('PUT', f"/api/drafts/d1?share={sh_edit['token']}", {**draft_doc, 'title': 'Edited'})[0], 204)
        self.assertEqual(json.loads(self.req('GET', '/api/drafts/d1')[1])['title'], 'Edited')

        # Delete
        self.assertEqual(self.req('DELETE', '/api/drafts/d1')[0], 204)
        self.assertEqual(json.loads(self.req('GET', '/api/drafts')[1]), [])


if __name__ == '__main__':
    unittest.main()
