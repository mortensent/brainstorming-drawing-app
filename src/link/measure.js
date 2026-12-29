/* ------------------------------------------------------------------ measuring the link, from the tablet
   Times are there and back, halved: the two devices have no clock in common. */
const wait = ms => new Promise(r => setTimeout(r, ms)), byRank = (a, k) => a.length ? a[Math.min(a.length - 1, Math.floor(a.length * k))] : NaN;
const PIECE = 8000, PIECES = 32, KB = PIECE * PIECES / 1000, noise = () => { let s = ''; while (s.length < PIECE) s += Math.random().toString(36).slice(2); return s.slice(0, PIECE); };
const LIMITS = { tap: [100, 250], pen: [80, 200], wake: [300, 800] }, grade = (k, ms, lost) => lost || !(ms <= LIMITS[k][1]) ? 'poor' : ms <= LIMITS[k][0] ? 'good' : 'fair';
const inMs = v => Number.isFinite(v) ? Math.round(v) + ' ms' : 'no answer';
const Measure = {
  bytes: null, /* what is waiting for a pile of data to arrive */
  got(m) { if (this.bytes) { this.bytes.n += m.s.length; if (m.end) { const b = this.bytes; this.bytes = null; b.ok(b.n); } } },
  arrived() { return new Promise(ok => { const late = setTimeout(() => { this.bytes = null; ok(0); }, 60000); this.bytes = { n: 0, ok: n => { clearTimeout(late); ok(n); } }; }); },
  async pour(link) { const s = noise(); for (let i = 1; i <= PIECES; i++) if (!await link.send({ t: 'blob', s, ...(i === PIECES && { end: 1 }) })) return false; return true; },
  async run(link, step) {
    const rows = [], add = (k, name, value, note, g) => { rows.push({ k, name, value, note, g }); step(null, rows); }, alive = () => { if (!link.on) throw Error('lost'); };
    step('Pressing Next 40 times'); const taps = []; for (let i = 0; i < 40 && link.on; i++) { taps.push(await link.ping()); await wait(60); } alive();
    { const ok = taps.filter(Number.isFinite).sort((a, b) => a - b), lost = taps.length - ok.length, mid = byRank(ok, .5) / 2; add('tap', 'Changing slide', inMs(mid), `Slowest of 40: ${inMs(ok.at(-1) / 2)}${lost ? `. ${lost} lost` : ''}`, grade('tap', mid, lost)); }
    step('Drawing for four seconds'); const pen = []; for (let i = 0; i < 240 && link.on; i++) { pen.push(link.ping({ p: [[.123, .456, .5], [.124, .457, .5], [.125, .458, .5], [.126, .459, .5]] })); await wait(1000 / 60); }
    { const all = await Promise.all(pen); alive(); const ok = all.filter(Number.isFinite).sort((a, b) => a - b), lost = all.length - ok.length, high = byRank(ok, .95) / 2; add('pen', 'Drawing with the pen', inMs(high), `Typical ${inMs(byRank(ok, .5) / 2)}, and 95% are quicker than the figure above${lost ? `. ${lost} lost` : ''}`, grade('pen', high, lost)); }
    const woke = []; for (let i = 1; i <= 3; i++) { step(`Sitting still, ${i} of 3`); link.hush(7500); await wait(7000); woke.push(await link.ping()); alive(); }
    { const bad = woke.filter(v => !Number.isFinite(v)).length, high = Math.max(...woke.filter(Number.isFinite)) / 2; add('wake', 'First press after a pause', inMs(high), `After seven quiet seconds: ${woke.map(v => inMs(v / 2)).join(', ')}`, grade('wake', high, bad)); }
    const speed = async (k, name, go) => { const t = performance.now(), n = await go(), rate = n / 1000 / ((performance.now() - t) / 1000); alive(); add(k, name, n ? Math.round(rate) + ' kB/s' : 'no answer', n ? `A 5 MB presentation would take about ${rate > 80 ? Math.round(5000 / rate) + ' seconds' : Math.round(5000 / rate / 60) + ' minutes'}` : 'The data did not arrive', !(rate >= 15) ? 'poor' : rate >= 60 ? 'good' : 'fair'); };
    step(`Sending ${KB} kB to the laptop`); await speed('down', 'Tablet to laptop', async () => { const back = this.count(); await this.pour(link); return back; });
    step(`Sending ${KB} kB to the tablet`); await speed('up', 'Laptop to tablet', async () => { const all = this.arrived(); await link.send({ t: 'want' }); return all; });
    return rows;
  },
  /* the laptop says how much came */
  count() { return new Promise(ok => { const late = setTimeout(() => { this.counted = null; ok(0); }, 60000); this.counted = n => { clearTimeout(late); this.counted = null; ok(n); }; }); },
  /* the connection went away in the middle */
  stop() { this.counted?.(0); if (this.bytes) { const b = this.bytes; this.bytes = null; b.ok(0); } }
};
const verdict = rows => { const by = k => rows.find(r => r.k === k)?.g; return by('tap') === 'poor' ? 'Too slow to present with.' : by('pen') === 'poor' || by('wake') === 'poor' ? 'Good for changing slides. Drawing or the first press may lag.' : 'Good enough to present with.'; };
