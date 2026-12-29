"""Documents saved on the server: versions, two devices at once, and what is refused."""
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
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
from documents import Documents  # noqa: E402


class DocumentTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.path = Path(self.tmp.name) / 'store.db'
        docs = self.docs = Documents(self.path)

        class Handler(BaseHTTPRequestHandler):
            def answer(self):
                if not docs.serve(self, self.command):
                    self.send_error(418)
            do_GET = do_PUT = do_DELETE = do_POST = answer

            def log_message(self, *args):
                pass

        self.server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.tmp.cleanup)
        self.addCleanup(self.docs.db.close)
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)

    def call(self, method, path, body=None, **headers):
        data = None if body is None else body if isinstance(body, bytes) else json.dumps(body).encode()
        request = Request(f'http://127.0.0.1:{self.server.server_port}{path}', data, method=method,
                          headers={k.replace('_', '-'): v for k, v in headers.items()})
        try:
            with urlopen(request, timeout=10) as r:
                raw = r.read()
                return r.status, json.loads(raw) if raw else None, r.headers
        except HTTPError as e:
            raw = e.read()
            return e.code, json.loads(raw) if raw.startswith(b'{') else raw, e.headers

    @staticmethod
    def doc(id='b1', title='Motör', **more):
        return {'schemaKind': 'partlist', 'schemaVersion': 1, 'id': id, 'title': title, 'rows': [], **more}

    def save(self, doc, base=0, **headers):
        return self.call('PUT', '/api/files/partlist/' + doc['id'], doc, If_Match=str(base), **headers)

    def test_save_open_list_remove(self):
        status, line, _ = self.save(self.doc(), X_Device='Workshop%20PC', X_Mark='abc')
        self.assertEqual(status, 200)
        self.assertEqual((line['title'], line['by'], line['mark']), ('Motör', 'Workshop PC', 'abc'))
        status, body, headers = self.call('GET', '/api/files/partlist/b1')
        self.assertEqual(body, self.doc())
        self.assertEqual(headers['X-Rev'], str(line['rev']))
        self.assertEqual(self.call('GET', '/api/files/partlist/b1?meta=1')[1], line)
        self.assertEqual(self.call('GET', '/api/files')[1]['files'], [line])
        self.assertEqual(self.call('DELETE', '/api/files/partlist/b1')[0], 204)
        self.assertEqual(self.call('GET', '/api/files/partlist/b1')[0], 404)
        # Saved again after being removed, it is a new version, not an old number again.
        self.assertGreaterEqual(self.save(self.doc())[1]['rev'], line['rev'])

    def test_a_save_over_an_unseen_version_is_refused(self):
        first = self.save(self.doc())[1]['rev']
        second = self.save(self.doc(title='Two'), first, X_Mark='two')[1]
        self.assertGreater(second['rev'], first)
        for base in (0, first):
            status, line, _ = self.save(self.doc(title='Late'), base)
            self.assertEqual((status, line), (409, second))
        self.assertEqual(self.call('GET', '/api/files/partlist/b1')[1]['title'], 'Two')
        self.docs.remove('partlist', 'b1')
        self.assertEqual(self.save(self.doc(), second['rev'])[:2], (409, {'rev': 0}))

    def test_two_devices_at_once(self):
        rev = self.save(self.doc())[1]['rev']
        with ThreadPoolExecutor(8) as pool:
            answers = [a[0] for a in pool.map(lambda n: self.save(self.doc(title=str(n)), rev), range(16))]
        self.assertEqual(sorted(answers), [200] + [409] * 15)

    def test_earlier_versions(self):
        path = '/api/files/partlist/b1'
        revs = [self.save(self.doc(title='one'), X_Device='Tablet')[1]['rev']]
        for title, device in (('two', 'Tablet'), ('three', 'Laptop'), ('four', 'Laptop'), ('five', 'Laptop')):
            if title == 'five':
                self.assertEqual(self.call('GET', path)[1]['title'], 'four')
            revs.append(self.save(self.doc(title=title), revs[-1], X_Device=device)[1]['rev'])
        got = {n: self.call('GET', f'{path}?rev={r}') for n, r in zip(('one', 'two', 'three', 'four', 'five'), revs)}
        self.assertEqual(got['one'][0], 404)      # replaced at once by the same device
        self.assertEqual(got['two'][1]['title'], 'two')      # the tablet may still have it
        self.assertEqual(got['two'][2]['X-Rev'], str(revs[1]))
        self.assertEqual(got['three'][0], 404)
        self.assertEqual(got['four'][1]['title'], 'four')    # somebody opened it
        self.assertEqual(got['five'][1]['title'], 'five')
        line = self.call('GET', f'{path}?rev={revs[1]}&meta=1')[1]
        self.assertEqual((line['title'], line['by']), ('two', 'Tablet'))
        self.assertEqual(self.call('GET', path + '?rev=x')[0], 400)
        self.assertEqual(len(self.docs.list()), 1)
        self.call('DELETE', path)
        self.assertEqual(self.call('GET', f'{path}?rev={revs[1]}')[0], 404)

    def test_earlier_versions_do_not_pile_up(self):
        rev = 0
        for n in range(26):
            rev = self.save(self.doc(title=str(n)), rev, X_Device=str(n))[1]['rev']
        kept = self.docs.db.execute('SELECT title FROM versions ORDER BY rev').fetchall()
        self.assertEqual([t for (t,) in kept], [str(n) for n in range(5, 25)])

    def test_refused(self):
        self.assertEqual(self.call('PUT', '/api/files/partlist/b1', self.doc())[0], 400)   # no version
        self.assertEqual(self.save(self.doc(id='b2') | {'schemaKind': 'deck'})[0], 400)
        self.assertEqual(self.call('PUT', '/api/files/partlist/b9', self.doc(), If_Match='0')[0], 400)
        self.assertEqual(self.call('PUT', '/api/files/partlist/b1', b'[' * 200000, If_Match='0')[0], 400)
        for path in ('/api/files/secrets/b1', '/api/files/partlist/a%2Fb', '/api/files/partlist/', '/api/files/partlist/b1/x'):
            self.assertEqual(self.call('GET', path)[0], 404, path)
        self.assertEqual(self.call('POST', '/api/files', {})[0], 405)
        self.assertEqual(self.call('GET', '/api/filesystem')[0], 418)
        self.assertEqual(self.docs.list(), [])

    def test_kept_when_the_server_starts_again(self):
        self.save(self.doc(file='x' * 300000))
        again = Documents(self.path)
        self.assertEqual(again.get('partlist', 'b1')[0]['size'], self.docs.list()[0]['size'])
        self.assertLess(self.path.stat().st_size, 200000)
        again.db.close()


if __name__ == '__main__':
    unittest.main()
