/* ------------------------------------------------------------------ charts
   Data pasted from a spreadsheet: the first column runs along the bottom (numbers, dates or
   names), each other column is a series, the first row names them. Drawn as SVG in the theme's
   colours. Presenting, point at it to read values, drag across to zoom (a box zooms both ways),
   scroll to zoom, double-click to reset, click a name in the key to hide or show it. The audience
   window shows the same view. */
const CV = new Map(), CG = new Map(), CW_ = 1408, CH_ = 610;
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
function chartInner(s, view) {
  const ch = fillChart(s.c.chart) || {}, D = chartData(ch), v = view || {}, hidden = new Set(v.hidden || []);
  if (!D) return `<svg viewBox="0 0 ${CW_} ${CH_}"><text x="${CW_ / 2}" y="${CH_ / 2}" text-anchor="middle" style="fill:var(--s-muted);font-size:30px">Paste numbers into the chart’s data in Details</text></svg>`;
  const type = ch.type || 'line', bar = type === 'bar', cat = D.xkind === 'cat' || bar, n = D.xs.length, unit = ch.unit || '';
  const X = cat ? D.xs.map((_, i) => i) : D.xs;
  const m = { l: 104, r: 26, t: 64, b: 70 }, pw = CW_ - m.l - m.r, ph = CH_ - m.t - m.b;
  let x0 = cat ? -.5 : Math.min(...X), x1 = cat ? n - .5 : Math.max(...X); if (x1 === x0) { x0 -= 1; x1 += 1; }
  if (v.x0 != null) { x0 = v.x0; x1 = v.x1; }
  const vis = D.series.map((sr, j) => ({ ...sr, j, col: SER[j % SER.length] })).filter(sr => !hidden.has(sr.j));
  let lo = Infinity, hi = -Infinity;
  for (const sr of vis) sr.v.forEach((y, i) => { if (Number.isFinite(y) && X[i] >= x0 - 1e-9 && X[i] <= x1 + 1e-9) { lo = Math.min(lo, y); hi = Math.max(hi, y); } });
  if (!Number.isFinite(lo)) { lo = 0; hi = 1; }
  if (ch.zero !== false || bar) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
  if (hi === lo) { hi += 1; lo -= lo === 0 ? 0 : 1; }
  const padY = (hi - lo) * .06; let y0 = lo - (lo === 0 ? 0 : padY), y1 = hi + padY;
  if (v.y0 != null) { y0 = v.y0; y1 = v.y1; }
  const sx = x => m.l + (x - x0) / (x1 - x0) * pw, sy = y => m.t + (1 - (y - y0) / (y1 - y0)) * ph;
  CG.set(s.id, { m, pw, ph, x0, x1, y0, y1, X, cat, D, vis, type });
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
    if (bar) for (const [x, y, i] of pts) { const bx = x - bw / 2 + k * bw / nb, top = Math.min(y, sy(0)); body += `<rect x="${bx.toFixed(1)}" y="${top.toFixed(1)}" width="${Math.max(1, bw / nb - 3).toFixed(1)}" height="${Math.abs(sy(0) - y).toFixed(1)}" rx="4" style="fill:${sr.col};opacity:${v.hover != null && v.hover !== i ? .45 : 1}"/>`; }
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
  D.series.forEach((sr, j) => { const off = hidden.has(j), w = 44 + sr.name.length * 12.5; g += `<g data-ser="${j}" style="opacity:${off ? .35 : 1}"><rect x="${lx}" y="10" width="${w + 10}" height="38" fill="transparent"/><rect x="${lx}" y="19" width="22" height="22" rx="6" style="fill:${SER[j % SER.length]}"/><text x="${lx + 32}" y="38" style="fill:var(--s-ink);font-size:21px;font-weight:600${off ? ';text-decoration:line-through' : ''}">${esc(sr.name)}</text></g>`; lx += w + 26; });
  /* pointing at it */
  let tip = '';
  if (v.hover != null && !v.drag) {
    if (type === 'scatter' && v.hover.i != null) { const sr = D.series[v.hover.j], i = v.hover.i, x = sx(X[i]), y = sy(sr.v[i]);
      g += `<circle cx="${x}" cy="${y}" r="13" style="fill:none;stroke:${SER[v.hover.j % SER.length]};stroke-width:4"/>`;
      tip = `<div class="ctip" style="${x > CW_ * .65 ? `right:${CW_ - x + 22}px` : `left:${x + 22}px`};top:${clamp(y - 40, 0, CH_ - 110)}px"><b>${esc(D.labels[i])}</b><i style="background:${SER[v.hover.j % SER.length]}"></i>${esc(sr.name)}: ${esc(fmtN(sr.v[i]))}${esc(unit)}</div>`; }
    else if (typeof v.hover === 'number' && D.xs[v.hover] != null) { const i = v.hover, x = sx(X[i]);
      if (!bar) g += `<line x1="${x}" x2="${x}" y1="${m.t}" y2="${m.t + ph}" style="stroke:var(--s-ink);stroke-width:2;opacity:.35;stroke-dasharray:6 6"/>` + vis.map(sr => Number.isFinite(sr.v[i]) ? `<circle cx="${x}" cy="${sy(sr.v[i])}" r="9" style="fill:${sr.col};stroke:var(--s-bg);stroke-width:3"/>` : '').join('');
      const label = cat ? D.labels[i] : D.xkind === 'date' ? new Date(X[i]).toLocaleString() : D.labels[i];
      tip = `<div class="ctip" style="${x > CW_ * .62 ? `right:${CW_ - x + 24}px` : `left:${x + 24}px`};top:${m.t + 6}px"><b>${esc((ch.x || D.xname) ? `${ch.x || D.xname}: ${label}` : label)}</b>${vis.map(sr => `<div><i style="background:${sr.col}"></i>${esc(sr.name)}: ${Number.isFinite(sr.v[i]) ? esc(fmtN(sr.v[i]) + unit) : '—'}</div>`).join('')}</div>`; }
  }
  if (v.drag) { const a = v.drag, xa = Math.min(a.x0, a.x1), wa = Math.abs(a.x1 - a.x0), box = Math.abs(a.y1 - a.y0) > 14, ya = box ? Math.min(a.y0, a.y1) : m.t, ha = box ? Math.abs(a.y1 - a.y0) : ph;
    g += `<rect x="${xa}" y="${ya}" width="${wa}" height="${ha}" style="fill:var(--s-accent);fill-opacity:.12;stroke:var(--s-accent);stroke-width:2;stroke-dasharray:8 6"/>`; }
  const zoomed = v.x0 != null || v.y0 != null;
  return `<svg viewBox="0 0 ${CW_} ${CH_}">${g}</svg>${tip}${zoomed ? '<button class="creset" data-creset>Reset zoom</button>' : ''}`;
}
/* Live charts are the ones on the slide being presented or edited, not the map's thumbnails. */
const liveChart = t => { const c = t?.closest?.('.chart'); return c && c.closest('#pbox > .slide, #edbox > .slide') ? c : null; };
function chartPt(c, e) { const r = c.querySelector('svg').getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * CW_, y: (e.clientY - r.top) / r.height * CH_ }; }
function chartDraw(c, send = true) {
  const sid = c.dataset.sid, s = S(sid); if (!s) return; c.innerHTML = chartInner(s, CV.get(sid));
  if (send && PR.on && !AUDIENCE && bc) { const v = CV.get(sid); bc.postMessage({ t: 'chart', sid, view: v ? { ...v, drag: null } : null }); }
}
function chartHover(c, e) {
  const sid = c.dataset.sid, G = CG.get(sid); if (!G) return; const v = CV.get(sid) || {}, p = chartPt(c, e);
  if (p.x < G.m.l - 20 || p.x > G.m.l + G.pw + 20 || p.y < G.m.t - 20 || p.y > G.m.t + G.ph + 20) { if (v.hover != null) { v.hover = null; CV.set(sid, v); chartDraw(c); } return; }
  let hv = null;
  if (G.type === 'scatter') { let best = 1600; G.vis.forEach(sr => sr.v.forEach((y, i) => { if (!Number.isFinite(y)) return; const dx = G.m.l + (G.X[i] - G.x0) / (G.x1 - G.x0) * G.pw - p.x, dy = G.m.t + (1 - (y - G.y0) / (G.y1 - G.y0)) * G.ph - p.y, d = dx * dx + dy * dy; if (d < best) { best = d; hv = { i, j: sr.j }; } })); }
  else { const dx = G.x0 + (p.x - G.m.l) / G.pw * (G.x1 - G.x0); let bd = Infinity; G.X.forEach((x, i) => { if (x < G.x0 - .5 || x > G.x1 + .5) return; const d = Math.abs(x - dx); if (d < bd) { bd = d; hv = i; } }); }
  if (JSON.stringify(hv) !== JSON.stringify(v.hover)) { v.hover = hv; CV.set(sid, v); chartDraw(c); }
}
let cDrag = null, cTap = null;
document.addEventListener('pointerdown', e => {
  const c = liveChart(e.target); if (!c || e.button !== 0) return;
  e.stopPropagation();
  if (e.target.closest('[data-creset]')) { CV.delete(c.dataset.sid); chartDraw(c); return; }
  const ser = e.target.closest('[data-ser]'); if (ser) { const v = CV.get(c.dataset.sid) || {}, h = new Set(v.hidden || []), j = +ser.dataset.ser; h.has(j) ? h.delete(j) : h.add(j); v.hidden = [...h]; CV.set(c.dataset.sid, v); chartDraw(c); return; }
  const p = chartPt(c, e); cDrag = { c, sid: c.dataset.sid, x0: p.x, y0: p.y, t: Date.now() }; c.setPointerCapture?.(e.pointerId);
}, true);
document.addEventListener('pointermove', e => {
  if (cDrag) { const p = chartPt(cDrag.c, e), v = CV.get(cDrag.sid) || {}; v.drag = { x0: cDrag.x0, y0: cDrag.y0, x1: p.x, y1: p.y }; v.hover = null; CV.set(cDrag.sid, v); chartDraw(cDrag.c, false); return; }
  const c = liveChart(e.target); if (c && e.pointerType !== 'touch') chartHover(c, e);
}, true);
document.addEventListener('pointerup', e => {
  if (!cDrag) return; const d = cDrag; cDrag = null; e.stopPropagation(); noClickUntil = Date.now() + 300;
  const v = CV.get(d.sid) || {}, G = CG.get(d.sid), p = chartPt(d.c, e); delete v.drag;
  if (G && Math.abs(p.x - d.x0) > 12) {
    const toX = px => G.x0 + (clamp(px, G.m.l, G.m.l + G.pw) - G.m.l) / G.pw * (G.x1 - G.x0), toY = py => G.y0 + (1 - (clamp(py, G.m.t, G.m.t + G.ph) - G.m.t) / G.ph) * (G.y1 - G.y0);
    v.x0 = toX(Math.min(d.x0, p.x)); v.x1 = toX(Math.max(d.x0, p.x));
    if (Math.abs(p.y - d.y0) > 14) { v.y0 = toY(Math.max(d.y0, p.y)); v.y1 = toY(Math.min(d.y0, p.y)); } else { delete v.y0; delete v.y1; }
  } else if (st.view === 'scene' && !PR.on) { CV.set(d.sid, v); chartDraw(d.c); focusField('[data-ch="data"]'); return; }
  else if (cTap && cTap.sid === d.sid && Date.now() - cTap.t < 420) { cTap = null; CV.delete(d.sid); chartDraw(d.c); return; }   /* the chart is redrawn between clicks, so a double-click is told apart here */
  else cTap = { sid: d.sid, t: Date.now() };
  if (e.pointerType === 'touch' && Math.abs(p.x - d.x0) <= 12) { CV.set(d.sid, v); chartHover(d.c, e); return; }
  CV.set(d.sid, v); chartDraw(d.c);
}, true);
document.addEventListener('pointerleave', e => { const c = liveChart(e.target); if (c && !cDrag) { const v = CV.get(c.dataset.sid); if (v?.hover != null) { v.hover = null; chartDraw(c); } } }, true);
document.addEventListener('dblclick', e => { const c = liveChart(e.target); if (!c) return; CV.delete(c.dataset.sid); chartDraw(c); }, true);
document.addEventListener('wheel', e => {
  const c = liveChart(e.target); if (!c || !PR.on || e.ctrlKey) return; e.preventDefault(); e.stopPropagation();
  const sid = c.dataset.sid, G = CG.get(sid); if (!G) return; const v = CV.get(sid) || {}, p = chartPt(c, e), f = e.deltaY > 0 ? 1.2 : 1 / 1.2;
  const cx = G.x0 + (clamp(p.x, G.m.l, G.m.l + G.pw) - G.m.l) / G.pw * (G.x1 - G.x0); v.x0 = cx - (cx - G.x0) * f; v.x1 = cx + (G.x1 - cx) * f; delete v.y0; delete v.y1;
  CV.set(sid, v); chartDraw(c);
}, { passive: false, capture: true });

