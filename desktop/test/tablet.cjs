// Stands in for the Bluetooth helper where there is no Windows: the same commands and pipes, with a tablet that
// answers like the test page does. It says hello, sends back what it is told, and hangs up when asked.
const [what, address] = process.argv.slice(2), say = m => process.stdout.write(JSON.stringify(m) + '\n'), tell = m => process.stderr.write(JSON.stringify(m) + '\n');
if (what === 'list') say({ on: true, devices: [{ address: '001122334455', name: 'Tab “S9”', kind: 1, connected: false }, { address: '00112233445F', name: 'Far away', kind: 1, connected: false }] });
else if (address !== '001122334455') { tell({ what: 'failed', code: 10060, text: 'timed out' }); process.exitCode = 1; }
else {
  tell({ what: 'connected' }); say({ t: 'hello', role: 'tablet', version: '1.47', s: { i: 1, v: 14, rev: 7 }, about: 'test' }); let held = '';
  process.stdin.setEncoding('utf8').on('data', d => { const all = (held + d).split('\n'); held = all.pop(); for (const l of all) { const m = JSON.parse(l); if (m.t === 'ping') say({ t: 'pong', n: m.n }); if (m.t === 'state' && m.s.i === 3) { tell({ what: 'lost', code: 10054 }); process.exit(0); } if (m.t === 'state') say({ t: 'state', s: { ...m.s, v: 5, rev: m.s.rev + 1 } }); } }).on('end', () => process.exit(0));
}
