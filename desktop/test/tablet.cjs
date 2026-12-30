// Stands in for the Bluetooth helper where there is no Windows: the same commands and pipes, with a tablet that
// answers like the test page does. It says hello, sends back what it is told, and hangs up when asked.
const [what, address] = process.argv.slice(2), say = m => process.stdout.write(JSON.stringify(m) + '\n'), tell = m => process.stderr.write(JSON.stringify(m) + '\n');
if (what === 'list') say({ on: true, devices: [{ address: '001122334455', name: 'Tab “S9”', kind: 1, connected: false }, { address: '001122334466', name: 'Talk tablet', kind: 1, connected: false }, { address: '001122334477', name: 'Quiet tablet', kind: 1, connected: false }, { address: '00112233445F', name: 'Far away', kind: 1, connected: false }] });
else if (address === '001122334466') talk();
else if (address === '001122334477') quiet();
else if (address !== '001122334455') { tell({ what: 'failed', code: 10060, text: 'timed out' }); process.exitCode = 1; }
else {
  tell({ what: 'connected' }); say({ t: 'hello', role: 'tablet', version: '1.47', s: { i: 1, v: 14, rev: 7 }, about: 'test' }); let held = '';
  process.stdin.setEncoding('utf8').on('data', d => { const all = (held + d).split('\n'); held = all.pop(); for (const l of all) { const m = JSON.parse(l); if (m.t === 'ping') say({ t: 'pong', n: m.n }); if (m.t === 'state' && m.s.i === 3) { tell({ what: 'lost', code: 10054 }); process.exit(0); } if (m.t === 'state') say({ t: 'state', s: { ...m.s, v: 5, rev: m.s.rev + 1 } }); } }).on('end', () => process.exit(0));
}

/* The other one has Side quest open, and presents: it sends its slides, starts, moves on, and stops when the laptop is used. */
function talk() {
  const scene = (id, title, next) => ({ id, x: next ? 0 : 400, y: 0, template: 'title', next, detours: [], c: { title } }), deck = { id: 'ktalk', title: 'From the tablet', theme: 'midnight', start: 'one', scenes: [scene('one', 'First slide', 'two'), scene('two', 'Second slide', null)] };
  const text = JSON.stringify(deck); let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ a >>> 16, 2246822507) ^ Math.imul(b ^ b >>> 13, 3266489909); b = Math.imul(b ^ b >>> 16, 2246822507) ^ Math.imul(a ^ a >>> 13, 3266489909); const mark = (4294967296 * (2097151 & b) + (a >>> 0)).toString(36) + '.' + text.length.toString(36), size = Buffer.byteLength(text);
  tell({ what: 'connected' }); say({ t: 'hello', role: 'tablet', page: 'sidequest', v: 4, version: '1.51', owe: false, busy: false, show: null, open: null }); say({ t: 'have', first: true, last: true, list: [{ key: deck.id, kind: 'deck', id: deck.id, title: deck.title, mark, updated: 1, rev: 0, clean: false, base: null, files: [], miss: [] }], gone: [] }); let held = '';
  process.stdin.setEncoding('utf8').on('data', d => { const all = (held + d).split('\n'); held = all.pop(); for (const l of all) {
    const m = JSON.parse(l); if (m.t === 'have' && m.first) setTimeout(() => say({ t: 'start', mark, id: deck.id, title: deck.title, demo: null, guest: false, at: 'one', updated: 1, rev: 0, clean: false, base: null, files: [] }), 600);
    if (m.t === 'need') { say({ t: 'doc', x: 'x1', total: size, mark, title: deck.title, keep: false, rev: 0, parts: [{ id: null, z: false, n: size, of: size }] }); say({ t: 'part', x: 'x1', s: Buffer.from(text).toString('base64') }); }
    if (m.t === 'showing') { say({ t: 'at', id: 'one', hist: [], b: 0, tv: false }); setTimeout(() => say({ t: 'go', to: 'two', how: 'next', tr: { kind: 'slide', dir: { x: 1, y: 0 } } }), 900); }
    if (m.t === 'go') setTimeout(() => say({ t: 'go', to: 'two', how: 'next', tr: { kind: 'slide', dir: { x: 1, y: 0 } } }), 300); /* after control was turned off it still tries */
  } }).on('end', () => process.exit(0));
}

/* A tablet with one drawing, which only answers. Each page of the window says hello to it. */
function quiet() {
  const hello = () => { say({ t: 'hello', role: 'tablet', page: 'linkboard', v: 4, version: '1.51', open: null }); say({ t: 'have', first: true, last: true, list: [{ key: 'drawing/kq', kind: 'drawing', id: 'kq', title: 'Tablet sketch', mark: 'q.1', updated: 1, rev: 0, clean: false, base: null, files: [], miss: [] }], gone: [] }); };
  tell({ what: 'connected' }); hello(); let held = ''; process.stdin.setEncoding('utf8').on('data', d => { const all = (held + d).split('\n'); held = all.pop(); for (const l of all) if (JSON.parse(l).re) hello(); }).on('end', () => process.exit(0));
}
