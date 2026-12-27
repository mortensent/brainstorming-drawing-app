/* ------------------------------------------------------------------ small charts
   The table in a pull-out can be drawn as a line or bar chart: the first column runs along the
   bottom, each other column is a series, the first row names them. Drawn as SVG in the theme's
   colours. Plots on slides are in plots.js. */
const CW_ = 1408, CH_ = 610;
const SER = ['var(--s-accent)', 'var(--s-accent2)', '#f59e0b', '#ec4899', '#22c55e', '#0ea5e9', '#a855f7', '#ef4444'];
function chartData(ch) {
  const rows = String(ch?.data || '').split(/\r?\n/).map(r => r.trim()).filter(Boolean); if (!rows.length) return null;
  const sep = rows[0].includes('\t') ? '\t' : rows[0].includes(';') && !rows[0].includes(',') ? ';' : ',';
  const cells = rows.map(r => r.split(sep).map(x => x.trim().replace(/^"(.*)"$/, '$1')));
  const num = v => v === '' || v == null ? NaN : Number(String(v).replace(/[\s£$€%]/g, ''));
  const head = cells[0].slice(1).some(v => isNaN(num(v)));
  const body = head ? cells.slice(1) : cells, ncol = Math.max(...cells.map(r => r.length));
  if (!body.length || ncol < 2) return null;
  const raw = body.map(r => r[0] ?? ''), nums = raw.map(num), dates = raw.map(v => /\d{4}-\d{1,2}|\d{1,2}[\/.]\d{1,2}[\/.]\d{2,4}/.test(v) ? Date.parse(v) : NaN);
  const xkind = nums.every(Number.isFinite) ? 'num' : dates.every(Number.isFinite) ? 'date' : 'cat';
  return { xname: head ? cells[0][0] : '', xkind, labels: raw, xs: xkind === 'num' ? nums : xkind === 'date' ? dates : raw.map((_, i) => i),
    series: Array.from({ length: ncol - 1 }, (_, j) => ({ name: head ? cells[0][j + 1] || `Series ${j + 1}` : `Series ${j + 1}`, v: body.map(r => num(r[j + 1])) })) };
}
function niceTicks(a, b, n = 6) {
  if (!(b > a)) return [a]; const step0 = (b - a) / n, mag = 10 ** Math.floor(Math.log10(step0)), f = step0 / mag, step = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag;
  const out = []; for (let v = Math.ceil(a / step) * step; v <= b + step * 1e-9; v += step) out.push(+v.toFixed(10)); return out;
}
const fmtN = v => { const a = Math.abs(v); return a >= 1e6 ? (v / 1e6).toFixed(a >= 1e7 ? 0 : 1) + 'M' : a >= 1e4 ? (v / 1e3).toFixed(a >= 1e5 ? 0 : 1) + 'k' : a >= 100 ? Math.round(v).toLocaleString() : +v.toPrecision(3) + ''; };
const fmtD = (v, span) => { const d = new Date(v); return span > 2 * 864e5 ? d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }); };
function chartInner(s) {
  const ch = s.c.chart || {}, D = chartData(ch);
  if (!D) return `<svg viewBox="0 0 ${CW_} ${CH_}"><text x="${CW_ / 2}" y="${CH_ / 2}" text-anchor="middle" style="fill:var(--s-muted);font-size:30px">There are no numbers to draw</text></svg>`;
  const type = ch.type || 'line', bar = type === 'bar', cat = D.xkind === 'cat' || bar, n = D.xs.length, unit = ch.unit || '';
  const X = cat ? D.xs.map((_, i) => i) : D.xs;
  const m = { l: 104, r: 26, t: 64, b: 70 }, pw = CW_ - m.l - m.r, ph = CH_ - m.t - m.b;
  let x0 = cat ? -.5 : Math.min(...X), x1 = cat ? n - .5 : Math.max(...X); if (x1 === x0) { x0 -= 1; x1 += 1; }
  const vis = D.series.map((sr, j) => ({ ...sr, j, col: SER[j % SER.length] }));
  let lo = Infinity, hi = -Infinity;
  for (const sr of vis) sr.v.forEach((y, i) => { if (Number.isFinite(y) && X[i] >= x0 - 1e-9 && X[i] <= x1 + 1e-9) { lo = Math.min(lo, y); hi = Math.max(hi, y); } });
  if (!Number.isFinite(lo)) { lo = 0; hi = 1; }
  if (ch.zero !== false || bar) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
  if (hi === lo) { hi += 1; lo -= lo === 0 ? 0 : 1; }
  const padY = (hi - lo) * .06; let y0 = lo - (lo === 0 ? 0 : padY), y1 = hi + padY;
  const sx = x => m.l + (x - x0) / (x1 - x0) * pw, sy = y => m.t + (1 - (y - y0) / (y1 - y0)) * ph;
  let g = `<defs><clipPath id="cc-${s.id}"><rect x="${m.l}" y="${m.t - 4}" width="${pw}" height="${ph + 8}"/></clipPath></defs>`;
  for (const t of niceTicks(y0, y1, 6)) g += `<line x1="${m.l}" x2="${m.l + pw}" y1="${sy(t)}" y2="${sy(t)}" style="stroke:var(--s-line);stroke-width:${t === 0 ? 2.5 : 1.5}"/><text x="${m.l - 14}" y="${sy(t) + 7}" text-anchor="end" style="fill:var(--s-muted);font-size:20px">${esc(fmtN(t))}${esc(unit)}</text>`;
  const xt = cat ? (() => { const a = Math.max(0, Math.ceil(x0)), b = Math.min(n - 1, Math.floor(x1)), step = Math.max(1, Math.ceil((b - a + 1) / 12)), o = []; for (let i = a; i <= b; i += step) o.push(i); return o; })() : niceTicks(x0, x1, 8);
  for (const t of xt) { const x = sx(t); g += `<line x1="${x}" x2="${x}" y1="${m.t + ph}" y2="${m.t + ph + 8}" style="stroke:var(--s-line);stroke-width:2"/><text x="${x}" y="${m.t + ph + 36}" text-anchor="middle" style="fill:var(--s-muted);font-size:20px">${esc(cat ? D.labels[t] : D.xkind === 'date' ? fmtD(t, x1 - x0) : fmtN(t))}</text>`; }
  g += `<line x1="${m.l}" x2="${m.l + pw}" y1="${m.t + ph}" y2="${m.t + ph}" style="stroke:var(--s-muted);stroke-width:2;opacity:.6"/>`;
  if (ch.y) g += `<text transform="translate(26 ${m.t + ph / 2}) rotate(-90)" text-anchor="middle" style="fill:var(--s-muted);font-size:21px;font-weight:600">${esc(ch.y)}</text>`;
  if (ch.x || D.xname) g += `<text x="${m.l + pw / 2}" y="${CH_ - 4}" text-anchor="middle" style="fill:var(--s-muted);font-size:21px;font-weight:600">${esc(ch.x || D.xname)}</text>`;
  /* the series */
  let body = '';
  const bw = pw / (x1 - x0) * .78, nb = Math.max(1, vis.length);
  vis.forEach((sr, k) => {
    const pts = sr.v.map((y, i) => Number.isFinite(y) ? [sx(X[i]), sy(y), i] : null).filter(Boolean);
    if (bar) for (const [x, y, i] of pts) { const bx = x - bw / 2 + k * bw / nb, top = Math.min(y, sy(0)); body += `<rect x="${bx.toFixed(1)}" y="${top.toFixed(1)}" width="${Math.max(1, bw / nb - 3).toFixed(1)}" height="${Math.abs(sy(0) - y).toFixed(1)}" rx="4" style="fill:${sr.col}"/>`; }
    else if (type === 'scatter') for (const [x, y] of pts) body += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="8" style="fill:${sr.col};fill-opacity:.8;stroke:var(--s-bg);stroke-width:2"/>`;
    else {
      const d = pts.map((q, i) => `${i ? 'L' : 'M'}${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join('');
      if (type === 'area' && pts.length) body += `<path d="${d}L${pts[pts.length - 1][0].toFixed(1)} ${sy(Math.max(y0, 0)).toFixed(1)}L${pts[0][0].toFixed(1)} ${sy(Math.max(y0, 0)).toFixed(1)}Z" style="fill:${sr.col};fill-opacity:.16"/>`;
      body += `<path d="${d}" style="fill:none;stroke:${sr.col};stroke-width:4.5;stroke-linejoin:round;stroke-linecap:round"/>`;
      if (pts.length <= 40) for (const [x, y] of pts) body += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5.5" style="fill:${sr.col}"/>`;
    }
  });
  g += `<g clip-path="url(#cc-${s.id})">${body}</g>`;
  /* the key */
  let lx = m.l;
  D.series.forEach((sr, j) => { const w = 44 + sr.name.length * 12.5; g += `<g><rect x="${lx}" y="19" width="22" height="22" rx="6" style="fill:${SER[j % SER.length]}"/><text x="${lx + 32}" y="38" style="fill:var(--s-ink);font-size:21px;font-weight:600">${esc(sr.name)}</text></g>`; lx += w + 26; });
  return `<svg viewBox="0 0 ${CW_} ${CH_}">${g}</svg>`;
}
