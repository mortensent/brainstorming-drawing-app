/* ================================================================== alignment
   After the module drawing generator's align-guides.js: while a box is dragged it snaps level
   with a box it is connected to, so the connection runs straight (green guide), and its edges and
   middle snap into line with other boxes' edges and middles (blue guide). A run of a connection
   dragged sideways snaps to the level that takes out its kink, and to one lane from the runs
   beside it. Hold Alt to drag freely. */
const SNAP_PX = 7;
function prepSnap(d) {
  const b0 = box(d.primary);
  d.b0 = { ...b0 };
  d.wires = [];
  for (const it of lastRoutes.values()) {
    if (it.kind !== 'edge' || !it.ends || it.ends.length !== 2) continue;
    const [A, B] = it.ends, inA = d.moveSet.has(A.nid), inB = d.moveSet.has(B.nid);
    if (inA === inB) continue;
    const mine = inA ? A : B, far = inA ? B : A, p0 = it.result?.paths?.[0]?.pts;
    if (!p0 || !mine.port || !far.port) continue;
    d.wires.push({ mine: { ...mine.port, side: mine.side }, far: { ...far.port, side: far.side } });
  }
  d.others = doc.nodes.filter(n => !d.moveSet.has(n.id) && !isHidden(n) && !ancestors(d.primary).includes(n)).map(box);
}
function snapMove(d, raw) {
  const T = SNAP_PX / view.k, across = s => s === 'left' || s === 'right';
  const near = (c, lim) => c.reduce((b, x) => Math.abs(x.d) <= lim && (!b || Math.abs(x.d) < Math.abs(b.d)) ? x : b, null);
  const wy = d.wires.filter(w => across(w.mine.side) && across(w.far.side)).map(w => ({ d: w.far.y - (w.mine.y + raw.y), kind: 'wire' }));
  const wx = d.wires.filter(w => !across(w.mine.side) && !across(w.far.side)).map(w => ({ d: w.far.x - (w.mine.x + raw.x), kind: 'wire' }));
  const p = { x: d.b0.x + raw.x, y: d.b0.y + raw.y, w: d.b0.w, h: d.b0.h };
  const lines = (v, s) => [v, v + s / 2, v + s];
  const ec = (ax, sz) => d.others.flatMap(q => lines(q[ax], q[sz]).flatMap(v => lines(p[ax], p[sz]).map(m => ({ d: v - m, at: v, q, kind: 'edge' }))));
  const sy = near(wy, T * 1.4) || near(ec('y', 'h'), T), sx = near(wx, T * 1.4) || near(ec('x', 'w'), T);
  const x = sx ? raw.x + sx.d : snap(raw.x), y = sy ? raw.y + sy.d : snap(raw.y), guides = [];
  for (const w of d.wires) {
    if (across(w.mine.side) && across(w.far.side) && Math.abs(w.far.y - (w.mine.y + y)) < .01) guides.push({ kind: 'wire', x1: w.mine.x + x, y1: w.far.y, x2: w.far.x, y2: w.far.y });
    if (!across(w.mine.side) && !across(w.far.side) && Math.abs(w.far.x - (w.mine.x + x)) < .01) guides.push({ kind: 'wire', x1: w.far.x, y1: w.mine.y + y, x2: w.far.x, y2: w.far.y });
  }
  const nb = { x: d.b0.x + x, y: d.b0.y + y, w: d.b0.w, h: d.b0.h };
  if (sx?.kind === 'edge') guides.push({ kind: 'edge', x1: sx.at, y1: Math.min(sx.q.y, nb.y) - 8, x2: sx.at, y2: Math.max(sx.q.y + sx.q.h, nb.y + nb.h) + 8 });
  if (sy?.kind === 'edge') guides.push({ kind: 'edge', x1: Math.min(sy.q.x, nb.x) - 8, y1: sy.at, x2: Math.max(sy.q.x + sy.q.w, nb.x + nb.w) + 8, y2: sy.at });
  return { x, y, guides };
}
function snapRun(d, want) {
  const base = d.base, i = d.i, a = base[i], b = base[i + 1], vert = Math.abs(a.x - b.x) < .5, ax = vert ? 'x' : 'y', al = vert ? 'y' : 'x';
  if (i === 0 || i === base.length - 2) return { v: null, guides: [] };
  const lo = Math.min(a[al], b[al]), hi = Math.max(a[al], b[al]), T = SNAP_PX / view.k, cands = [];
  for (const end of [base[0], base[base.length - 1]]) cands.push({ v: end[ax], kind: 'wire' });
  for (const it of lastRoutes.values()) {
    if (it.id === d.eid || !it.result) continue;
    for (const p of it.result.paths) for (let j = 0; j < p.pts.length - 1; j++) {
      const q = p.pts[j], r = p.pts[j + 1];
      if ((Math.abs(q[ax] - r[ax]) < .5) === false || (Math.abs(q[al] - r[al]) < .5)) continue;
      const plo = Math.min(q[al], r[al]), phi = Math.max(q[al], r[al]), sh = Math.min(hi, phi) - Math.max(lo, plo);
      if (sh < 4) continue;
      for (const s of [-1, 1]) cands.push({ v: q[ax] + s * LANE, kind: 'gap', from: q[ax], lo: Math.max(lo, plo), hi: Math.min(hi, phi) });
    }
  }
  const best = cands.map(c => ({ ...c, d: c.v - want })).reduce((bb, c) => Math.abs(c.d) <= T && (!bb || Math.abs(c.d) < Math.abs(bb.d)) ? c : bb, null);
  if (!best) return { v: null, guides: [] };
  const g = best.kind === 'wire'
    ? (vert ? { kind: 'wire', x1: best.v, y1: lo - 6, x2: best.v, y2: hi + 6 } : { kind: 'wire', x1: lo - 6, y1: best.v, x2: hi + 6, y2: best.v })
    : (() => { const m = (best.lo + best.hi) / 2; return vert ? { kind: 'gap', x1: best.from, y1: m, x2: best.v, y2: m, text: LANE } : { kind: 'gap', x1: m, y1: best.from, x2: m, y2: best.v, text: LANE }; })();
  return { v: best.v, guides: [g] };
}
const guidesSVG = gs => (gs || []).map(g => `<line class="guide ${g.kind}" x1="${r1(g.x1)}" y1="${r1(g.y1)}" x2="${r1(g.x2)}" y2="${r1(g.y2)}"/>${g.text ? `<text class="guide-t" x="${r1((g.x1 + g.x2) / 2 + 4)}" y="${r1((g.y1 + g.y2) / 2 - 4)}">${g.text}</text>` : ''}`).join('');
/* Align, distribute and arrange a selection (adjust.js arrangeObjects). A box moves with its contents. */
function arrangeSel(action) {
  const roots = [...view.sel].map(byId).filter(Boolean).filter(n => !ancestors(n).some(a => view.sel.has(a.id)));
  const dist = action.startsWith('distribute-');
  if (roots.length < (dist ? 3 : 2)) { toast(dist ? 'Select three or more boxes to distribute' : 'Select two or more boxes'); return; }
  const objs = roots.map(n => ({ n, ...box(n) }));
  const moveTo = (o, x, y) => { const dx = x - o.x, dy = y - o.y; for (const m of [o.n, ...descendants(o.n.id)]) { m.x += dx; m.y += dy; } };
  mutate(() => {
    if (action === 'row' || action === 'column') {
      const H = action === 'row', s = [...objs].sort((a, b) => H ? a.x - b.x : a.y - b.y), mid = H ? s[0].y + s[0].h / 2 : s[0].x + s[0].w / 2;
      let cur = H ? s[0].x : s[0].y;
      for (const o of s) { moveTo(o, H ? cur : mid - o.w / 2, H ? mid - o.h / 2 : cur); cur += (H ? o.w : o.h) + 50; }
    } else {
      const hz = ['left', 'center', 'right', 'distribute-x'].includes(action), ax = hz ? 'x' : 'y', sz = hz ? 'w' : 'h';
      const s = [...objs].sort((a, b) => a[ax] - b[ax]), lo = Math.min(...objs.map(o => o[ax])), hi = Math.max(...objs.map(o => o[ax] + o[sz]));
      const gap = (hi - lo - s.reduce((t, o) => t + o[sz], 0)) / (s.length - 1);
      let cur = lo;
      s.forEach((o, i) => {
        let v;
        if (dist) { v = cur; cur += o[sz] + gap; if (i === 0 || i === s.length - 1) return; }
        else if (action === 'left' || action === 'top') v = lo;
        else if (action === 'right' || action === 'bottom') v = hi - o[sz];
        else v = (lo + hi - o[sz]) / 2;
        moveTo(o, hz ? Math.round(v) : o.x, hz ? o.y : Math.round(v));
      });
    }
    roots.forEach(r => { if (r.parent) growToFit(r); });
  });
}
const ALIGN_ICONS = {
  left: 'M2 1v14M5 4h9M5 10h6', center: 'M8 1v14M3 4h10M5 10h6', right: 'M14 1v14M2 4h9M5 10h6',
  top: 'M1 2h14M4 5v9M10 5v6', middle: 'M1 8h14M4 3v10M10 5v6', bottom: 'M1 14h14M4 2v9M10 5v6',
  'distribute-x': 'M1 2v12M15 2v12M6 4v8M10 4v8', 'distribute-y': 'M2 1h12M2 15h12M4 6h8M4 10h8',
  row: 'M1 6h4v4H1zM6 6h4v4H6zM11 6h4v4h-4z', column: 'M6 1h4v4H6zM6 6h4v4H6zM6 11h4v4H6z' };
const alignButtons = () => `<div class="aligns">${Object.entries(ALIGN_ICONS).map(([k, d]) => `<button class="tb" data-act="arrange" data-v="${k}" title="${k.replace('-', ' ').replace('x', 'horizontally').replace('y', 'vertically')}"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">${`<path d="${d}"/>`}</svg></button>`).join('')}</div>`;

