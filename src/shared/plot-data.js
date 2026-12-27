/* ------------------------------------------------------------------ data for plots: reading files
   CSV and text, Excel workbooks and pasted cells become sheets of plain cells; a sheet becomes a
   table of named columns with units. Notes an instrument writes above its headings are skipped. */
const PlotData = (() => {
  const num = v => { if (v == null || v === '') return NaN; const n = +v; if (n === n) return n; const s = String(v).replace(/[\s£$€%]/g, '').replace(/,(?=\d{3}(\D|$))/g, ''); return s === '' ? NaN : Number(s); };
  /* One number as somebody types it: "3,5" is three and a half, "1.234,50" too is read the way it was meant. */
  const typed = v => { const t = String(v ?? '').replace(/[\s£$€%]/g, ''); if (/^[-+]?\d{1,3}(\.\d{3})+,\d+$/.test(t)) return Number(t.replace(/\./g, '').replace(',', '.')); return /^[-+]?\d*,\d{1,2}$|^[-+]?0,\d+$/.test(t) ? Number(t.replace(',', '.')) : num(v); };
  const DATE = /^\s*(\d{4})-(\d{1,2})-(\d{1,2})(.*)$|^\s*(\d{1,2})[\/.](\d{1,2})[\/.](\d{4})(.*)$/, CLOCK = /^\s*(\d{1,2}):(\d{2})(:\d{2}(?:[.,]\d+)?)?\s*$/;
  const p2 = x => String(x).padStart(2, '0');
  const isoDate = v => { const m = DATE.exec(v); if (!m) return null; if (m[1]) return `${m[1]}-${p2(m[2])}-${p2(m[3])}${m[4]}`; return +m[6] <= 12 && +m[5] <= 31 ? `${m[7]}-${p2(m[6])}-${p2(m[5])}${m[8]}` : null; };
  const usDateCell = v => { const m = DATE.exec(v); return !!(m && !m[1] && +m[5] >= 1 && +m[5] <= 12 && +m[6] > 12 && +m[6] <= 31); };
  const clock = v => { const m = CLOCK.exec(v); return m && +m[1] < 48 ? new Date(Date.UTC(2000, 0, 1, +m[1], +m[2], 0, 1000 * parseFloat((m[3] || ':0').slice(1).replace(',', '.')))).toISOString().slice(0, -1).replace('T', ' ').replace(/\.000$/, '') : null; };

  /* `keep`: spaces at the start of a cell stay, where they show what is inside what. */
  function parseCsv(text, keep) {
    const trim = c => keep ? c.trimEnd() : c.trim();
    text = text.replace(/^\ufeff/, '');
    const head = text.slice(0, 80000).split(/\r?\n/).slice(0, 200), score = s => { const n = head.map(l => l.split(s).length - 1).filter(Boolean); return n.length ? n.length * 100 + Math.min(...n) : 0; };
    const sep = ['\t', ',', ';', '|'].map(s => [score(s), s]).sort((a, b) => b[0] - a[0])[0][1];
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"' && !cell.trim()) { q = true; cell = ''; }
      else if (c === sep) { row.push(trim(cell)); cell = ''; }
      else if (c === '\n') { row.push(trim(cell)); rows.push(row); row = []; cell = ''; }
      else if (c !== '\r') cell += c;
    }
    if (cell || row.length) { row.push(trim(cell)); rows.push(row); }
    /* columns lined up with spaces, as many instruments write them */
    const wide = rows.filter(r => r.length === 1 && /\S\s{2,}\S|^[-+.\deE]+(\s+[-+.\deE]+)+$/.test(r[0])).length;
    if (wide > rows.length * .6) return rows.map(r => r.join(' ').split(/\s{2,}|\s+(?=[-+]?[\d.]+(?:[eE][-+]?\d+)?(?:\s|$))/));
    return sep === ';' ? rows.map(r => r.map(v => /^[-+]?\d+,\d+(e[-+]?\d+)?$/i.test(v) ? v.replace(',', '.') : v)) : rows;
  }

  async function unzip(buf) {
    const dv = new DataView(buf), u8 = new Uint8Array(buf), out = new Map(); let end = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { end = i; break; }
    if (end < 0) throw new Error('this is not an .xlsx file. Save older .xls files as .xlsx first');
    let p = dv.getUint32(end + 16, true);
    for (let k = dv.getUint16(end + 10, true); k-- && dv.getUint32(p, true) === 0x02014b50;) {
      const method = dv.getUint16(p + 10, true), size = dv.getUint32(p + 20, true), n = dv.getUint16(p + 28, true), off = dv.getUint32(p + 42, true);
      const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + n)); p += 46 + n + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true);
      if (!/\.(xml|rels)$/i.test(name)) continue;
      const at = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true), data = u8.subarray(at, at + size);
      out.set(name, new TextDecoder().decode(method === 8 ? await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer() : data));
    }
    return out;
  }
  async function parseXlsx(buf, keep) {
    const z = await unzip(buf), doc = t => new DOMParser().parseFromString(t || '<x/>', 'application/xml'), all = (e, t) => [...e.getElementsByTagNameNS('*', t)];
    if (!z.has('xl/workbook.xml')) throw new Error('there is no workbook in this file');
    const shared = all(doc(z.get('xl/sharedStrings.xml')), 'si').map(si => all(si, 't').map(t => t.textContent).join(''));
    const styles = doc(z.get('xl/styles.xml')), custom = new Map(all(styles, 'numFmt').map(f => [+f.getAttribute('numFmtId'), f.getAttribute('formatCode') || '']));
    const isDate = all(all(styles, 'cellXfs')[0] || styles, 'xf').map(x => { const id = +x.getAttribute('numFmtId'); return id >= 14 && id <= 22 || /[ymdh]/i.test((custom.get(id) || '').replace(/"[^"]*"|\[[^\]]*\]/g, '')); });
    const rels = all(doc(z.get('xl/_rels/workbook.xml.rels')), 'Relationship');
    return all(doc(z.get('xl/workbook.xml')), 'sheet').map(sh => {
      const rid = [...sh.attributes].find(a => a.localName === 'id' && a.prefix)?.value, t = rels.find(r => r.getAttribute('Id') === rid)?.getAttribute('Target') || '';
      const rows = all(doc(z.get(t.startsWith('/') ? t.slice(1) : 'xl/' + t)), 'row').map(r => {
        const cells = [];
        for (const c of all(r, 'c')) {
          let col = 0; for (const ch of (/[A-Z]+/.exec(c.getAttribute('r') || '') || [''])[0]) col = col * 26 + ch.charCodeAt(0) - 64;
          const v = all(c, 'v')[0]?.textContent ?? '', ty = c.getAttribute('t');
          let s = ty === 's' ? shared[+v] ?? '' : ty === 'inlineStr' ? all(c, 't').map(x => x.textContent).join('') : ty === 'e' ? '' : v;
          if (!ty && v && isDate[+c.getAttribute('s')]) s = +v < 1 ? new Date(Math.round(+v * 864e5)).toISOString().slice(11, 19) : new Date(Math.round((+v - 25569) * 864e5)).toISOString().slice(0, +v % 1 ? 19 : 10).replace('T', ' ');
          else if ((!ty || ty === 'n') && /\d{15}/.test(v)) s = String(+(+v).toPrecision(14));   /* 15.600000000000001 is how the file stores 15.6 */
          cells[(col || cells.length + 1) - 1] = keep ? s.trimEnd() : s.trim();
        }
        return Array.from(cells, x => x ?? '');
      });
      return { name: sh.getAttribute('name'), rows };
    }).filter(s => s.rows.length);
  }
  /* A sheet is kept as plain text, a line per row and a tab between cells. */
  const toText = rows => rows.map(r => r.map(c => String(c ?? '').replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\n');
  const toRows = text => String(text ?? '').split('\n').map(l => l.split('\t'));
  const isBook = name => /\.xls[xm]$/i.test(name), canRead = name => /\.(csv|tsv|txt|dat|asc|prn|xlsx|xlsm)$/i.test(name);
  async function readFile(name, blob, keep) {
    if (/\.(xls|ods|numbers)$/i.test(name)) throw new Error('save it as .xlsx or .csv first');
    const sheets = isBook(name) ? await parseXlsx(await blob.arrayBuffer(), keep) : [{ name: '', rows: parseCsv(await blob.text(), keep) }];
    const out = sheets.map(s => ({ name: sheets.length > 1 ? s.name : '', text: toText(s.rows) })).filter(s => tabulate(toRows(s.text)).cols.length);
    if (!out.length) throw new Error('there are no rows in it');
    return out;
  }

  /* Rows to columns: skips an instrument's notes above the data, reads a units row or "Torque (Nm)". */
  function tabulate(rows) {
    rows = rows.map(r => { let n = r.length; while (n && r[n - 1] === '') n--; return n === r.length ? r : r.slice(0, n); });
    const numeric = r => r.reduce((n, v) => n + (v !== '' && (Number.isFinite(num(v)) || !!isoDate(v) || !!clock(v))), 0), look = rows.slice(0, 1500), tally = {};
    look.forEach(r => { if (r.length > 1) tally[r.length] = (tally[r.length] || 0) + 1; });
    const width = +(Object.entries(tally).sort((a, b) => b[1] - a[1])[0]?.[0] || look.reduce((m, r) => Math.max(m, r.length), 1));
    const count = {}; look.forEach(r => { const n = numeric(r); if (n) count[n] = (count[n] || 0) + 1; });
    const usual = +(Object.entries(count).sort((a, b) => b[1] - a[1])[0]?.[0] || 1), data = r => r.length >= width - 1 && numeric(r) >= Math.max(1, usual * .6);
    let start = look.findIndex((r, i) => { if (!data(r)) return false; const next = look.slice(i + 1).find(q => q.length); return !next || data(next); });
    if (start < 0) start = Math.min(1, Math.max(0, rows.length - 1));
    const texty = i => i >= 0 && rows[i].length >= Math.max(1, width - 1) && numeric(rows[i]) < rows[i].length / 2;
    let names = null, units = null, skip = start;
    if (texty(start - 1) && texty(start - 2) && rows[start - 1].every(u => u.length <= 9)) { units = rows[start - 1]; names = rows[start - 2]; skip = start - 2; }
    else if (texty(start - 1)) { names = rows[start - 1]; skip = start - 1; }
    const body = rows.slice(start).filter(r => r.some(v => v !== '')), w = Math.max(width, names?.length || 0);
    const cols = Array.from({ length: w }, (_, i) => {
      const raw = names?.[i] || '', m = /^(.*?)\s*[(\[]([^)\]]{1,14})[)\]]\s*$/.exec(raw);
      return column((m ? m[1] : raw) || 'Column ' + String.fromCharCode(65 + i % 26), (units?.[i] || (m ? m[2] : '')).replace(/^[(\[]|[)\]]$/g, ''), body.map(r => r[i] ?? ''));
    }).filter(c => c.vals.some(v => v !== ''));
    return { cols, n: body.length, skipped: rows.slice(0, skip).filter(r => r.length), start, usDates: cols.filter(c => c.usDate).map(c => c.name) };
  }
  function column(name, unit, vals) {
    const nums = vals.map(num); let full = 0, ok = 0, lo = Infinity, hi = -Infinity;
    for (let i = 0; i < vals.length; i++) { if (vals[i] !== '') full++; const v = nums[i]; if (Number.isFinite(v)) { ok++; if (v < lo) lo = v; if (v > hi) hi = v; } }
    let kind = full && ok >= full * .8 ? 'num' : 'text', time = false;
    const usDate = kind === 'text' && full > 0 && vals.some(usDateCell);
    if (kind === 'text' && full && !usDate) for (const [f, t] of [[isoDate, false], [clock, true]]) if (vals.filter(v => f(v)).length >= full * .8) { kind = 'date'; time = t; vals = vals.map(v => f(v) || ''); break; }
    return { name, unit, vals, nums, kind, time, usDate, lo, hi, uniq: new Set(vals).size };
  }
  /* A sheet written by this app: the first row is always the headings, and every column and row is kept. */
  function tidy(rows) {
    const heads = rows[0] || [], body = rows.slice(1), w = rows.reduce((m, r) => Math.max(m, r.length), 0); while (body.length && body.at(-1).every(v => v === '')) body.pop();
    const cols = Array.from({ length: w }, (_, i) => { const m = /^(.*?)\s*[(\[]([^)\]]{1,14})[)\]]\s*$/.exec(heads[i] || ''); return column((m ? m[1] : heads[i]) || 'Column ' + String.fromCharCode(65 + i % 26), m ? m[2] : '', body.map(r => r[i] ?? '')); });
    return { cols, n: body.length, skipped: [], start: 1, usDates: cols.filter(c => c.usDate).map(c => c.name) };
  }
  const heading = c => c.name + (c.unit ? ` (${c.unit})` : '');
  /* Columns picked from several sheets, side by side; shorter ones are padded. */
  const fromColumns = cols => { const n = cols.reduce((m, c) => Math.max(m, c.vals.length), 0); return toText([cols.map(heading), ...Array.from({ length: n }, (_, i) => cols.map(c => c.vals[i] ?? ''))]); };

  /* ---- roles. As in Origin, an error column belongs to the Y on its left and a Y uses the X on its left. */
  const ROLE = { x: 'X', y: 'Y1', y2: 'Y2', e: '± Error', ep: '+ Error', em: '− Error', ex: '± X error', z: 'Z', g: 'Group', l: 'Label', s: 'Size', '-': 'Not used' };
  const ERR = ['e', 'ep', 'em', 'ex'];
  const errName = /(^|[\s_(.\-±])(sd|std|stdev|err|error|sem|se|unc|uncertainty|ci|dev|tol)([\s_).\d]|$)|±/i;
  function guess(t) {
    const c = t.cols, r = c.map(() => '-');
    if (c.length >= 3 && c.slice(0, 3).every(k => k.kind === 'num') && c[0].uniq * c[1].uniq <= t.n * 1.3 && c[0].uniq < t.n / 2 && c[1].uniq < t.n / 2 && c[1].uniq > 3) { r[0] = 'x'; r[1] = 'y'; r[2] = 'z'; return r; }
    if (c.length === 1) { r[0] = c[0].kind === 'num' ? 'y' : 'x'; return r; }
    r[0] = 'x'; let unit = null, second = null;
    for (let i = 1; i < c.length; i++) {
      if (c[i].kind === c[0].kind && c[i].kind !== 'text' && i < c.length - 1 && c[i].name.toLowerCase() === c[0].name.toLowerCase() && c[i].unit === c[0].unit) { r[i] = 'x'; continue; }   /* X, Y, X, Y: each curve has its own X */
      if (c[i].kind === 'text') { r[i] = c[i].uniq < t.n && c[i].uniq <= 8 && !r.includes('g') ? 'g' : c[i].uniq === t.n && !r.includes('l') ? 'l' : '-'; continue; }
      if (c[i].kind === 'date' || !c[i].uniq || c[i].lo > c[i].hi || c[i].name === 'Readings') continue;
      if (errName.test(c[i].name) && ['y', 'y2'].includes(r[i - 1])) { r[i] = 'e'; continue; }
      const u = c[i].unit || '';
      if (unit == null) { unit = u; r[i] = 'y'; } else if (u === unit) r[i] = 'y'; else if (second == null || second === u) { second = u; r[i] = 'y2'; }
    }
    return r;
  }

  /* ---- example data: made up, repeatable */
  const EX = (() => {
    let seed = 20261; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647, gauss = () => Math.sqrt(-2 * Math.log(R() || 1e-9)) * Math.cos(2 * Math.PI * R()), fx = (v, d = 2) => (+v).toFixed(d);
    const range = (a, b, s) => Array.from({ length: Math.floor((b - a) / s + 1.0001) }, (_, i) => +(a + i * s).toFixed(6));
    const torque = (s, k) => k * (.35 + 2.1 * Math.exp(-(((s - 900) / 820) ** 2)) + .9 * Math.exp(-(((s - 2000) / 900) ** 2)));
    const run = k => [['Speed (rpm)', 'Torque (Nm)', 'Torque SD (Nm)', 'Current (A)', 'Current SD (A)', 'Winding temp (°C)'],
      ...range(0, 3000, 100).map(s => { const t = torque(s, k); return [s, fx(t + gauss() * .03), fx(.05 + .07 * t * R() + s / 26000), fx(.8 + 1.55 * t + s / 2600 + gauss() * .04), fx(.06 + .08 * R()), fx(27 + s / 95 + t * 6 + gauss() * .6, 1)]; })];
    const runs = [run(1), run(.93), run(1.08)], book = (name, sheets) => ({ name, sheets: sheets.map(([n, rows]) => ({ name: n, text: toText(rows) })) });
    return [
      book('Drive motor torque.xlsx', [...runs.map((r, i) => ['Run ' + (i + 1), r]),
        ['All runs', [['Speed (rpm)', ...[1, 2, 3].flatMap(i => [`Torque ${i} (Nm)`, `SD ${i} (Nm)`])], ...runs[0].slice(1).map((r, i) => [r[0], ...runs.flatMap(k => [k[i + 1][1], k[i + 1][2]])])]],
        ['Motor options', [['Motor', 'Peak torque (Nm)', 'Torque SD (Nm)', 'Holding torque (Nm)', 'Holding SD (Nm)'], ['Current motor', 2.62, .14, 1.9, .1], ['Longer stack', 3.35, .2, 2.4, .13], ['Low voltage', 2.18, .11, 1.62, .12], ['Geared', 4.05, .33, 3.1, .22]]]]),
      book('Battery discharge.csv', [['', [['Logger', 'Channel set 2'], ['Started', '2026-11-04 09:12'], ['Interval 5 min'], ['Time', 'Voltage', 'Current', 'Cell temp'], ['min', 'V', 'A', '°C'],
        ...range(0, 240, 5).map(t => [t, fx(25.1 - t * .009 - 3.4 / (1 + Math.exp((214 - t) / 9)) + gauss() * .03), fx(4.1 + .5 * Math.sin(t / 17) + gauss() * .12), fx(22 + 15 * (1 - Math.exp(-t / 70)) + gauss() * .2, 1)])]]]),
      book('Spring rate.csv', [['', [['Extension (mm)', 'Force (N)', 'Force SD (N)'], ...range(0, 40, 2).map(x => [x, fx(1.8 + .74 * x + gauss() * .35 + (x === 14 ? 5.4 : x === 32 ? -4.6 : 0)), fx(.25 + R() * .3)])]]]),
      book('Wall thickness.csv', [['', [['Plate', 'Reading (mm)', 'Operator'], ...['A', 'B', 'C', 'D'].flatMap((p, i) => ['Operator 1', 'Operator 2'].flatMap((o, j) => Array.from({ length: 22 }, () => ['Plate ' + p, fx([9.8, 9.55, 10.1, 9.2][i] + j * .06 + gauss() * [.09, .16, .07, .22][i], 3), o])))]]]),
      book('Weld scan.csv', [['', [['Along weld (mm)', 'Across weld (mm)', 'Amplitude (%)'], ...range(0, 80, 2).flatMap(x => range(0, 32, 2).map(y => [x, y, fx(Math.max(0, 9 + 62 * Math.exp(-(((x - 27) / 9) ** 2) - (((y - 14) / 4) ** 2)) + 38 * Math.exp(-(((x - 60) / 4) ** 2) - (((y - 20) / 5) ** 2)) + gauss() * 2.2), 1)]))]]]),
      book('Power budget.csv', [['', [['Load', 'Power (W)'], ['Drive motors', 46], ['Gantry', 18.5], ['Computer', 12.4], ['Probes', 7.2], ['Radio', 3.1], ['Lights', 2.6], ['Sensors', 1.4]]]]),
      book('Antenna pattern.csv', [['', [['Angle (°)', 'Gain 868 MHz (dBi)', 'Gain 2.4 GHz (dBi)'], ...range(0, 360, 5).map(a => { const r = a * Math.PI / 180; return [a, fx(1.2 + 1.6 * Math.cos(r) - .8 * Math.cos(2 * r), 2), fx(2 + 2.4 * Math.abs(Math.cos(1.5 * r)) - .9 * Math.sin(r), 2)]; })]]]),
    ];
  })();
  /* Only used to picture graphs your own data does not fit. */
  const EXTRA = {
    smith: [[['Resistance (Ω)', 'Reactance (Ω)'], ...Array.from({ length: 39 }, (_, i) => i * .16).map(t => [(1 + .75 * Math.cos(t) + .05 * t).toFixed(3), (.7 * Math.sin(t) + .12 * t - .3).toFixed(3)])], ['x', 'y']],
    sankey: [[['From', 'To', 'Power (W)'], ['Battery', '24 V rail', '64'], ['Battery', '12 V supply', '27'], ['24 V rail', 'Drive motors', '46'], ['24 V rail', 'Gantry', '18'], ['12 V supply', 'Computer', '12'], ['12 V supply', 'Probes', '8'], ['12 V supply', 'Losses', '7']], ['x', 'g', 'y']],
    bubble: [[['Cost (£)', 'Peak torque (Nm)', 'Mass (g)'], ['38', '2.2', '410'], ['52', '2.6', '520'], ['71', '3.3', '760'], ['96', '4.1', '980'], ['84', '2.9', '460'], ['60', '1.8', '260']], ['x', 'y', 's']],
  };
  const PIC = { 0: [0, 0], runs: [0, 3], opts: [0, 4], 1: [1, 0], wall: [3, 0], weld: [4, 0], power: [5, 0], ant: [6, 0] }, picCache = {};
  const picture = k => picCache[k] ||= EXTRA[k] ? { t: tabulate(EXTRA[k][0]), roles: EXTRA[k][1] } : (t => ({ t, roles: guess(t) }))(tabulate(toRows(EX[PIC[k][0]].sheets[PIC[k][1]].text)));

  return { num, typed, parseCsv, readFile, canRead, toText, toRows, tabulate, tidy, column, heading, fromColumns, ROLE, ERR, guess, examples: EX, picture };
})();
