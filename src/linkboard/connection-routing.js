/* ------------------------------------------------------------------ connection routing
   Rules carried over from the module drawing generator's router (docs/ROUTING.md has the full list):
   - Say what a thing costs; do not wall off the canvas. Crossing another connection, running on or
     close beside one, corners and keep-out fringes are prices inside one A* search, not tidy-up passes.
   - A connection leaves its box straight (the lead-out) and never turns back across that face.
   - Exit sides are chosen by trying the candidate sides, not only by which way the far end lies.
   - Routes are stable: only connections whose ends moved, or that a box now covers, are routed again.
   - A hand edit is kept exactly as drawn and reworks nothing else.
   - Once every route exists, the worst crossers are asked again with the rest in place, and keep the
     new route only if the drawing has fewer crossings. */
let STUB = 16, BEND = 40, CORNER = 10, LANE = 10;
const MARGIN = 14, HOP = 5;
const COST = { cross: 70, exitCross: 140, along: 6, near: 1.2, channel: .35, fringe: 1.5, fringeW: 20, keepPad: 4 };
const DIRV = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }];
const SIDE_DIR = { right: 0, bottom: 1, left: 2, top: 3 };
const routeOf = e => e.route || ((e.taps?.length || e.bus) ? 'bus' : (doc.routing || 'ortho'));
const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
const unit = (a, b) => { const l = dist(a, b) || 1; return { x: (b.x - a.x) / l, y: (b.y - a.y) / l }; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rh = v => Math.round(v * 2) / 2;
const dirOf = (a, b) => Math.abs(b.x - a.x) > Math.abs(b.y - a.y) ? (b.x > a.x ? 0 : 2) : (b.y > a.y ? 1 : 3);
const lowerBound = (a, v) => { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < v) lo = m + 1; else hi = m; } return lo; };
const itemWidth = it => it.kind !== 'agg' && it.e && isExploded(it.e) ? (sigs(it.e).length - 1) * SP : 0;
const arrowAt = (e, idx) => !!e && (e.arrow === 'both' || (e.arrow === 'end' && idx > 0));
const zonesOf = k => (doc.zones || []).filter(z => z.kind === k);
const ptBox = p => ({ x: p.x, y: p.y, w: 0, h: 0 });
const dragging = () => !!(drag && drag.moved);

/* Every connection is a list of ends: from, to, then any branches (taps). Two ends is a plain
   connection; three or more is a bus, drawn as a trunk with branches (elbow) or a Y from a hub. */
/* @inline shared/endpoints.js */
/* @inline shared/signal-trace.js */
function setEnds(e, list) {
  const [a, b, ...r] = list;
  e.from = a?.node || null; e.fromSide = a?.side || null; e.fromLabel = a?.label || ''; e.fromPort = a?.port || null;
  e.to = b?.node || null; e.toSide = b?.side || null; e.toLabel = b?.label || ''; e.toPort = b?.port || null;
  e.taps = r.map(x => ({ node: x.node, side: x.side || null, label: x.label || '', port: x.port || null }));
  if (!e.taps.length) e.hub = null;
}

function routeItems() {
  const groups = new Map(), out = [];
  for (const e of drawnConnections()) {
    const seen = new Map();
    for (const en of endsOf(e)) { const v = visibleId(en.node); if (v && !seen.has(v)) seen.set(v, { idx: en.idx, side0: en.side, label: en.label, nid: v, remapped: v !== en.node }); }
    const ends = [...seen.values()];
    if (routeOf(e) === 'bus') { if (ends.length || e.bus) out.push({ kind: 'busline', id: e.id, e, ends }); continue; }
    if (ends.length < 2) continue;
    if (e.taps?.length) { out.push({ kind: 'bus', id: e.id, e, ends, edges:e.members }); continue; }
    const [a, b] = ends, key = a.nid < b.nid ? a.nid + '|' + b.nid : b.nid + '|' + a.nid;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ e, ends, remapped: a.remapped || b.remapped });
  }
  for (const [key, list] of groups) {
    for (const x of list.filter(x => !x.remapped)) out.push({ kind: 'edge', id: x.e.id, e: x.e, ends: x.ends, key });
    const rem = list.filter(x => x.remapped);
    if (rem.length === 1) out.push({ kind: 'edge', id: rem[0].e.id, e: rem[0].e, ends: rem[0].ends, key });
    else if (rem.length > 1) { const [a, b] = key.split('|'); out.push({ kind: 'agg', id: 'agg:' + key, key, edges: rem.map(x => x.e), ends: [{ nid: a, idx: 0, remapped: true }, { nid: b, idx: 1, remapped: true }] }); }
  }
  return out;
}
/* A breakout is a bar: connections use its two long faces, so the bundle arrives on one and its parts leave from the other. */
const longFaces = n => n?.shape !== 'breakout' ? null : n.h >= n.w ? ['left', 'right'] : ['top', 'bottom'];
function autoSide(b, tb, n = null) {
  const c = ctr(b), o = ctr(tb), dx = o.x - c.x, dy = o.y - c.y, faces = longFaces(n);
  if (faces) return faces[0] === 'left' ? (dx >= 0 ? 'right' : 'left') : (dy >= 0 ? 'bottom' : 'top');
  const gx = Math.abs(dx) - (b.w + tb.w) / 2, gy = Math.abs(dy) - (b.h + tb.h) / 2;
  if (gx >= gy) return dx >= 0 ? 'right' : 'left';
  return dy >= 0 ? 'bottom' : 'top';
}
function sideCandidates(en) {
  const p = autoSide(en.box, en.aimBox, en.n), c = ctr(en.box), a = en.aim, horiz = p === 'left' || p === 'right';
  if (longFaces(en.n)) return [p];
  return [p, horiz ? (a.y < c.y ? 'top' : 'bottom') : (a.x < c.x ? 'left' : 'right')];
}
/* @inline shared/ports.js */
/* How far a wire can go straight out before it meets a box. A gap narrower than the usual lead-out
   gets a shorter one: a lead-out that ended inside a neighbour would let the route run through it. */
let roomBoxes = [];
function roomAt(en, pt = en.port) {
  const d = DIRV[SIDE_DIR[en.side]], own = new Set([en.nid, ...ancestors(byId(en.nid)).map(a => a.id), ...descendants(en.nid).map(a => a.id)]);
  let room = Infinity;
  for (const { id, b } of roomBoxes) {
    if (own.has(id)) continue;
    if (d.x ? pt.y <= b.y - 2 || pt.y >= b.y + b.h + 2 : pt.x <= b.x - 2 || pt.x >= b.x + b.w + 2) continue;
    const gap = d.x > 0 ? b.x - pt.x : d.x < 0 ? pt.x - b.x - b.w : d.y > 0 ? b.y - pt.y : pt.y - b.y - b.h;
    if (gap >= 0) room = Math.min(room, gap);
  }
  return room;
}
const stubOf = en => { const d = DIRV[SIDE_DIR[en.side]]; const l = Math.min(en.stub || STUB, Math.max(3, roomAt(en) / 2)); return { x: rh(en.port.x + d.x * l), y: rh(en.port.y + d.y * l) }; };
/* Ends that share a side of a box get their own slots, ordered by where they are heading so they
   do not cross on the way out; a fanned-out bundle reserves the width of all its lines. */
function assignPorts(items) {
  const slots = new Map();
  for (const it of items) for (const en of it.ends) { if (en.slot != null) { en.along = en.slot; continue; } const k = en.nid + '|' + en.side; if (!slots.has(k)) slots.set(k, []); slots.get(k).push({ it, en }); }
  for (const list of slots.values()) {
    const { side, box: b } = list[0].en, horiz = side === 'top' || side === 'bottom';
    list.sort((p, q) => (horiz ? p.en.aim.x - q.en.aim.x : p.en.aim.y - q.en.aim.y) || (p.it.id < q.it.id ? -1 : p.it.id > q.it.id ? 1 : 0));
    const len = horiz ? b.w : b.h, gap = 14, ws = list.map(x => itemWidth(x.it));
    const total = ws.reduce((a, c) => a + c, 0) + gap * (list.length - 1);
    const sc = total > len * .8 ? len * .8 / total : 1;
    let acc = -total * sc / 2;
    /* A lone wire into a Ranges row leaves level with it when it can, so it runs straight. */
    const far = list.length === 1 && side === 'right' && list[0].it.kind === 'edge' && !list[0].it.wps.length ? list[0].it.ends.find(o => o !== list[0].en) : null;
    if (far?.slot != null && far.box.x > b.x + b.w) { const off = far.box.y + far.box.h / 2 + far.slot - b.y - b.h / 2; if (Math.abs(off) < len * .3) { list[0].en.along = off; continue; } }
    list.forEach((x, i) => { x.en.along = acc + ws[i] * sc / 2; acc += (ws[i] + gap) * sc; });
  }
}
class Heap {
  constructor() { this.k = []; this.p = []; }
  get size() { return this.k.length; }
  peek() { return this.p[0]; }
  push(key, pr) { const k = this.k, p = this.p; let i = k.length; k.push(key); p.push(pr);
    while (i > 0) { const j = (i - 1) >> 1; if (p[j] <= pr) break; k[i] = k[j]; p[i] = p[j]; i = j; } k[i] = key; p[i] = pr; }
  pop() { const k = this.k, p = this.p, top = k[0], lk = k.pop(), lp = p.pop();
    if (k.length) { let i = 0; const n = k.length;
      for (;;) { const l = 2 * i + 1; if (l >= n) break; const r = l + 1, m = r < n && p[r] < p[l] ? r : l; if (p[m] >= lp) break; k[i] = k[m]; p[i] = p[m]; i = m; }
      k[i] = lk; p[i] = lp; }
    return top; }
}
const fallbackRoute = (s, d, t) => (d === 1 || d === 3)
  ? [s, { x: s.x, y: (s.y + t.y) / 2 }, { x: t.x, y: (s.y + t.y) / 2 }, t]
  : [s, { x: (s.x + t.x) / 2, y: s.y }, { x: (s.x + t.x) / 2, y: t.y }, t];

/* A* over a sparse grid: lines at every obstacle margin, zone edge and lane beside an existing
   connection, plus midpoints of wide gaps. ctx = { obs: boxes, keeps, chans, used: segments }. */
function astar(s, dirS, t, dirT, ctx, myHw = 0, margin = MARGIN) {
  s = { x: rh(s.x), y: rh(s.y) }; t = { x: rh(t.x), y: rh(t.y) };
  if (dist(s, t) < .5) return [s, t];
  const x0 = Math.min(s.x, t.x), x1 = Math.max(s.x, t.x), y0 = Math.min(s.y, t.y), y1 = Math.max(s.y, t.y), W = 240;
  const near = r => !(r.x0 > x1 + W || r.x1 < x0 - W || r.y0 > y1 + W || r.y1 < y0 - W);
  const inside = (p, r) => p.x > r.x0 && p.x < r.x1 && p.y > r.y0 && p.y < r.y1;
  const rel = [];
  for (const b of ctx.obs) {
    let r = { x0: b.x - margin, y0: b.y - margin, x1: b.x + b.w + margin, y1: b.y + b.h + margin };
    if (!near(r)) continue;
    if (inside(s, r) || inside(t, r)) { r = { x0: b.x, y0: b.y, x1: b.x + b.w, y1: b.y + b.h }; if (inside(s, r) || inside(t, r)) continue; }
    rel.push(r);
  }
  const P = COST.keepPad, F = COST.fringeW;
  for (const k of ctx.keeps) { const r = { x0: k.x - P, y0: k.y - P, x1: k.x + k.w + P, y1: k.y + k.h + P }; if (near(r) && !inside(s, r) && !inside(t, r)) rel.push(r); }
  const fr = ctx.keeps.map(k => ({ x0: k.x - F, y0: k.y - F, x1: k.x + k.w + F, y1: k.y + k.h + F })).filter(near);
  const ch = ctx.chans.map(c => ({ x0: c.x, y0: c.y, x1: c.x + c.w, y1: c.y + c.h })).filter(near);
  let bx0 = x0 - 40, bx1 = x1 + 40, by0 = y0 - 40, by1 = y1 + 40;
  for (const r of rel.concat(ch)) { bx0 = Math.min(bx0, r.x0 - 30); bx1 = Math.max(bx1, r.x1 + 30); by0 = Math.min(by0, r.y0 - 30); by1 = Math.max(by1, r.y1 + 30); }
  const used = ctx.used.filter(u => u.h ? (u.c > by0 - 40 && u.c < by1 + 40 && u.hi > bx0 && u.lo < bx1) : (u.c > bx0 - 40 && u.c < bx1 + 40 && u.hi > by0 && u.lo < by1));
  const lx = [], ly = [];
  for (const u of used) { const o = u.hw + myHw + LANE; (u.h ? ly : lx).push(u.c - o, u.c + o); }
  const axis = (vals, lo, hi) => { const a = [...new Set(vals.filter(v => v >= lo && v <= hi).map(rh))].sort((p, q) => p - q), o = [];
    for (let i = 0; i < a.length; i++) { o.push(a[i]); if (i < a.length - 1 && a[i + 1] - a[i] > 12) o.push(rh((a[i] + a[i + 1]) / 2)); } return o; };
  const xs = axis([s.x, t.x, bx0, bx1, ...rel.flatMap(r => [r.x0, r.x1]), ...ch.flatMap(r => [r.x0, r.x1]), ...fr.flatMap(r => [r.x0, r.x1]), ...lx], bx0, bx1);
  const ys = axis([s.y, t.y, by0, by1, ...rel.flatMap(r => [r.y0, r.y1]), ...ch.flatMap(r => [r.y0, r.y1]), ...fr.flatMap(r => [r.y0, r.y1]), ...ly], by0, by1);
  const nx = xs.length, ny = ys.length, NN = nx * ny;
  const bP = new Uint8Array(NN), bH = new Uint8Array(NN), bV = new Uint8Array(NN);
  const cH = new Float32Array(NN), cV = new Float32Array(NN), mH = new Float32Array(NN).fill(1), mV = new Float32Array(NN).fill(1);
  for (const r of rel) {
    for (let j = lowerBound(ys, r.y0 - 1e-6) - 1; j < ny && (j < 0 || ys[j] < r.y1); j++) {
      if (j < 0) continue;
      const y = ys[j], yin = y > r.y0 && y < r.y1, ym = j < ny - 1 ? (y + ys[j + 1]) / 2 : NaN, ymin = ym > r.y0 && ym < r.y1;
      if (!yin && !ymin) continue;
      for (let i = Math.max(0, lowerBound(xs, r.x0) - 1); i < nx && xs[i] <= r.x1; i++) {
        const x = xs[i], xin = x > r.x0 && x < r.x1;
        if (yin && xin) bP[j * nx + i] = 1;
        if (yin && i < nx - 1) { const xm = (x + xs[i + 1]) / 2; if (xm > r.x0 && xm < r.x1) bH[j * nx + i] = 1; }
        if (ymin && xin) bV[j * nx + i] = 1;
      }
    }
  }
  const zoneLoop = (r, fnH, fnV) => {
    for (let j = lowerBound(ys, r.y0); j < ny && ys[j] <= r.y1; j++) for (let i = lowerBound(xs, r.x0); i < nx - 1 && xs[i + 1] <= r.x1; i++) fnH(j * nx + i, xs[i + 1] - xs[i]);
    for (let j = lowerBound(ys, r.y0); j < ny - 1 && ys[j + 1] <= r.y1; j++) for (let i = lowerBound(xs, r.x0); i < nx && xs[i] <= r.x1; i++) fnV(j * nx + i, ys[j + 1] - ys[j]);
  };
  for (const r of ch) zoneLoop(r, e => { mH[e] = COST.channel; }, e => { mV[e] = COST.channel; });
  for (const r of fr) zoneLoop(r, (e, l) => { cH[e] += COST.fringe * l; }, (e, l) => { cV[e] += COST.fringe * l; });
  for (const u of used) {
    const lim = u.hw + myHw + LANE - .5, tight = u.hw + myHw + 2;
    if (u.h) {
      for (let j = lowerBound(ys, u.c - lim + .01); j < ny && ys[j] < u.c + lim; j++) {
        const per = Math.abs(ys[j] - u.c) < tight ? COST.along : COST.near;
        for (let i = Math.max(0, lowerBound(xs, u.lo) - 1); i < nx - 1 && xs[i] < u.hi; i++) { const ov = Math.min(xs[i + 1], u.hi) - Math.max(xs[i], u.lo); if (ov > 0) cH[j * nx + i] += per * ov; }
      }
      const jj = lowerBound(ys, u.c) - 1;
      const xCost = (u.hi - u.lo <= STUB * 2.5) ? COST.exitCross : COST.cross;
      if (jj >= 0 && jj < ny - 1) for (let i = lowerBound(xs, u.lo + .5); i < nx && xs[i] < u.hi - .5; i++) cV[jj * nx + i] += xCost;
    } else {
      for (let i = lowerBound(xs, u.c - lim + .01); i < nx && xs[i] < u.c + lim; i++) {
        const per = Math.abs(xs[i] - u.c) < tight ? COST.along : COST.near;
        for (let j = Math.max(0, lowerBound(ys, u.lo) - 1); j < ny - 1 && ys[j] < u.hi; j++) { const ov = Math.min(ys[j + 1], u.hi) - Math.max(ys[j], u.lo); if (ov > 0) cV[j * nx + i] += per * ov; }
      }
      const ii = lowerBound(xs, u.c) - 1;
      const xCost = (u.hi - u.lo <= STUB * 2.5) ? COST.exitCross : COST.cross;
      if (ii >= 0 && ii < nx - 1) for (let j = lowerBound(ys, u.lo + .5); j < ny && ys[j] < u.hi - .5; j++) cH[j * nx + ii] += xCost;
    }
  }
  const sI = xs.indexOf(s.x), sJ = ys.indexOf(s.y), tI = xs.indexOf(t.x), tJ = ys.indexOf(t.y);
  if (sI < 0 || sJ < 0 || tI < 0 || tJ < 0) return fallbackRoute(s, dirS, t);
  const N = NN * 4, g = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const minMul = ch.length ? COST.channel : 1, heap = new Heap(), hf = (i, j) => (Math.abs(xs[i] - t.x) + Math.abs(ys[j] - t.y)) * minMul;
  for (const d of dirS < 0 ? [0, 1, 2, 3] : [dirS]) { const k = ((sJ * nx + sI) << 2) | d; g[k] = 0; heap.push(k, hf(sI, sJ)); }
  let best = Infinity, bestKey = -1;
  while (heap.size) {
    if (heap.peek() >= best) break;
    const key = heap.pop(); if (closed[key]) continue; closed[key] = 1;
    const d = key & 3, cell = key >> 2, i = cell % nx, j = (cell / nx) | 0, gc = g[key];
    if (i === tI && j === tJ) {
      const pen = dirT < 0 || d === dirT ? 0 : d === (dirT + 2) % 4 ? BEND * 3 : BEND;
      if (gc + pen < best) { best = gc + pen; bestKey = key; }
      continue;
    }
    for (let nd = 0; nd < 4; nd++) {
      if (nd === (d + 2) % 4) continue;
      let ni = i, nj = j, e, c;
      if (nd === 0) { if (i >= nx - 1) continue; ni = i + 1; e = j * nx + i; if (bH[e]) continue; c = (xs[ni] - xs[i]) * mH[e] + cH[e]; }
      else if (nd === 2) { if (i <= 0) continue; ni = i - 1; e = j * nx + ni; if (bH[e]) continue; c = (xs[i] - xs[ni]) * mH[e] + cH[e]; }
      else if (nd === 1) { if (j >= ny - 1) continue; nj = j + 1; e = j * nx + i; if (bV[e]) continue; c = (ys[nj] - ys[j]) * mV[e] + cV[e]; }
      else { if (j <= 0) continue; nj = j - 1; e = nj * nx + i; if (bV[e]) continue; c = (ys[j] - ys[nj]) * mV[e] + cV[e]; }
      if (bP[nj * nx + ni] && !(ni === tI && nj === tJ)) continue;
      const nk = ((nj * nx + ni) << 2) | nd, ng = gc + c + (nd !== d ? BEND : 0);
      if (ng < g[nk]) { g[nk] = ng; prev[nk] = key; heap.push(nk, ng + hf(ni, nj)); }
    }
  }
  /* Packed boxes leave no way through at the usual distance: go closer to them before giving up. */
  if (bestKey < 0) return margin > 2 ? astar(s, dirS, t, dirT, ctx, myHw, margin > 6 ? 6 : 2) : fallbackRoute(s, dirS, t);
  const path = [];
  for (let k = bestKey; k >= 0; k = prev[k]) { const c = k >> 2; path.push({ x: xs[c % nx], y: ys[(c / nx) | 0] }); }
  return path.reverse();
}
function simplify(pts) {
  const o = [];
  for (const p of pts) { if (o.length && dist(o[o.length - 1], p) < .5) continue; o.push({ x: p.x, y: p.y }); }
  for (let i = 1; i < o.length - 1;) {
    const a = o[i - 1], b = o[i], c = o[i + 1];
    if ((Math.abs(a.x - b.x) < .5 && Math.abs(b.x - c.x) < .5) || (Math.abs(a.y - b.y) < .5 && Math.abs(b.y - c.y) < .5)) o.splice(i, 1); else i++;
  }
  return o;
}
/* Put a corner back wherever two points do not line up, so a path is always orthogonal. */
function orthoFix(p, firstHoriz) {
  const out = [{ ...p[0] }];
  for (let i = 1; i < p.length; i++) {
    const a = out[out.length - 1], b = p[i];
    if (Math.abs(a.x - b.x) > .5 && Math.abs(a.y - b.y) > .5) {
      const prev = out[out.length - 2], prevHoriz = prev ? Math.abs(prev.y - a.y) < .5 : !firstHoriz;
      out.push(prevHoriz ? { x: a.x, y: b.y } : { x: b.x, y: a.y });
    }
    out.push({ ...b });
  }
  return simplify(out);
}

function routeEdgeOrtho(it, ctx) {
  const [A, B] = it.ends, dB = SIDE_DIR[B.side], s = stubOf(A), t = stubOf(B);
  const anchors = [s, ...it.wps.map(w => ({ x: rh(w.x), y: rh(w.y) })), t];
  const pts = [A.port, s]; let dir = SIDE_DIR[A.side];
  for (let k = 0; k < anchors.length - 1; k++) {
    const leg = astar(anchors[k], dir, anchors[k + 1], k === anchors.length - 2 ? (dB + 2) % 4 : -1, ctx, it.width / 2);
    pts.push(...leg.slice(1));
    if (leg.length > 1) dir = dirOf(leg[leg.length - 2], leg[leg.length - 1]);
  }
  pts.push(B.port);
  return { paths: [{ pts: simplify(pts), ea: 0, eb: 1 }], dots: [] };
}
function attachPoint([a, b], s) {
  if (Math.abs(a.y - b.y) < .5) { const lo = Math.min(a.x, b.x) + CORNER + 4, hi = Math.max(a.x, b.x) - CORNER - 4; if (lo > hi) return null; const x = rh(clamp(s.x, lo, hi)); return { p: { x, y: a.y }, d: Math.abs(s.x - x) + Math.abs(s.y - a.y) }; }
  if (Math.abs(a.x - b.x) < .5) { const lo = Math.min(a.y, b.y) + CORNER + 4, hi = Math.max(a.y, b.y) - CORNER - 4; if (lo > hi) return null; const y = rh(clamp(s.y, lo, hi)); return { p: { x: a.x, y }, d: Math.abs(s.y - y) + Math.abs(s.x - a.x) }; }
  return null;
}
/* A bus with elbow routing: a trunk between the two ends furthest apart, then each other end
   joins the nearest run of the tree so far with a T and a junction dot. A hub placed by hand
   turns it into a star: every end is routed to the hub on its own. */
function routeBusOrtho(it, ctx) {
  const E = it.ends, hw = it.width / 2, st = E.map(en => ({ s: stubOf(en), d: SIDE_DIR[en.side] }));
  const paths = [], dots = [];
  if (it.e.hub) {
    const h = { x: rh(it.e.hub.x), y: rh(it.e.hub.y) };
    E.forEach((en, k) => { paths.push({ pts: simplify([en.port, ...astar(st[k].s, st[k].d, h, -1, ctx, hw)]), ea: k, eb: -1 }); });
    dots.push(h);
    return { paths, dots };
  }
  let bi = 0, bj = 1, bd = -1;
  for (let i = 0; i < E.length; i++) for (let j = i + 1; j < E.length; j++) { const d = Math.abs(st[i].s.x - st[j].s.x) + Math.abs(st[i].s.y - st[j].s.y); if (d > bd) { bd = d; bi = i; bj = j; } }
  /* Exits are tried, not assumed: each loose end of the trunk tries its two likely sides. */
  const setSide = (k, side) => { const en = E[k]; if (en.side !== side) { en.side = side; en.port = portPoint(en.n, en.box, side, 0); } st[k] = { s: stubOf(en), d: SIDE_DIR[side] }; };
  const pathCost = p => { let c = 0; for (let i = 0; i < p.length - 1; i++) { c += dist(p[i], p[i + 1]); if (i > 0 && dirOf(p[i - 1], p[i]) !== dirOf(p[i], p[i + 1])) c += BEND; } return c; };
  if (!dragging() && !it.noTrial) {
    const cand = k => { const en = E[k]; if (en.pinned) return [en.side]; const o = E[k === bi ? bj : bi]; return sideCandidates({ ...en, aim: ctr(o.box), aimBox: o.box }); };
    let best = null; const s0 = [E[bi].side, E[bj].side];
    for (const sa of cand(bi)) for (const sb of cand(bj)) {
      setSide(bi, sa); setSide(bj, sb);
      const c = pathCost(astar(st[bi].s, st[bi].d, st[bj].s, (st[bj].d + 2) % 4, ctx, hw));
      if (!best || c < best.c - .5) best = { c, sa, sb };
    }
    if (best) { setSide(bi, best.sa); setSide(bj, best.sb); } else { setSide(bi, s0[0]); setSide(bj, s0[1]); }
  }
  const trunk = simplify([E[bi].port, ...astar(st[bi].s, st[bi].d, st[bj].s, (st[bj].d + 2) % 4, ctx, hw), E[bj].port]);
  paths.push({ pts: trunk, ea: bi, eb: bj });
  const runs = () => { const out = []; for (const p of paths) { const n = p.pts.length; for (let i = 0; i < n - 1; i++) { if ((i === 0 && p.ea >= 0) || (i === n - 2 && p.eb >= 0)) continue; out.push([p.pts[i], p.pts[i + 1]]); } } return out; };
  const near = k => Math.min(Infinity, ...runs().map(sg => attachPoint(sg, st[k].s)?.d ?? Infinity));
  const rest = E.map((_, k) => k).filter(k => k !== bi && k !== bj).sort((a, b) => near(a) - near(b));
  const plan = k => {
    let best = null;
    for (const sg of runs()) { const ap = attachPoint(sg, st[k].s); if (ap && (!best || ap.d < best.d)) best = { ...ap, sg }; }
    if (!best) best = { p: { ...trunk[Math.floor(trunk.length / 2)] }, sg: null };
    const P = best.p, s = st[k].s, horiz = best.sg && Math.abs(best.sg[0].y - best.sg[1].y) < .5;
    const dirT = !best.sg ? -1 : horiz ? (Math.abs(s.y - P.y) < .5 ? -1 : s.y < P.y ? 1 : 3) : (Math.abs(s.x - P.x) < .5 ? -1 : s.x < P.x ? 0 : 2);
    return { best, P, path: astar(s, st[k].d, P, dirT, ctx, hw) };
  };
  for (const k of rest) {
    /* A branch tries every free side of its box and joins the tree from the cheapest. */
    if (!E[k].pinned && !dragging() && !it.noTrial) {
      let pick = null; const orig = E[k].side;
      for (const side of longFaces(E[k].n) || ['top', 'right', 'bottom', 'left']) { setSide(k, side); const c = pathCost(plan(k).path) + (side === orig ? 0 : 1); if (!pick || c < pick.c) pick = { c, side }; }
      setSide(k, pick.side);
    }
    const { best, P, path } = plan(k);
    const leg = simplify([E[k].port, ...path]);
    paths.push({ pts: leg, ea: k, eb: -1, tee: best.sg ? { a: { ...best.sg[0] }, b: { ...best.sg[1] } } : null });
    dots.push({ x: P.x, y: P.y });
  }
  return { paths, dots };
}
const bez = ([a, b, c, d], t) => { const u = 1 - t;
  return { x: u * u * u * a.x + 3 * u * u * t * b.x + 3 * u * t * t * c.x + t * t * t * d.x, y: u * u * u * a.y + 3 * u * u * t * b.y + 3 * u * t * t * c.y + t * t * t * d.y }; };
const sampleBez = segs => { const out = []; segs.forEach((sg, k) => { for (let q = k ? 1 : 0; q <= 16; q++) out.push(bez(sg, q / 16)); }); return out; };
function curvedEdge(it) {
  const [A, B] = it.ends, P = [A.port, ...it.wps.map(w => ({ x: w.x, y: w.y })), B.port];
  const nA = DIRV[SIDE_DIR[A.side]], nB = DIRV[SIDE_DIR[B.side]], last = P.length - 1;
  const H = P.map((p, i) => {
    if (i === 0) { const L = clamp(dist(P[0], P[1]) * .45, 24, 200); return { x: nA.x * L, y: nA.y * L }; }
    if (i === last) { const L = clamp(dist(P[i - 1], P[i]) * .45, 24, 200); return { x: -nB.x * L, y: -nB.y * L }; }
    return { x: (P[i + 1].x - P[i - 1].x) * .22, y: (P[i + 1].y - P[i - 1].y) * .22 };
  });
  const segs = [];
  for (let k = 0; k < last; k++) segs.push([P[k], { x: P[k].x + H[k].x, y: P[k].y + H[k].y }, { x: P[k + 1].x - H[k + 1].x, y: P[k + 1].y - H[k + 1].y }, P[k + 1]]);
  return { paths: [{ pts: sampleBez(segs), bez: segs, ea: 0, eb: 1 }], dots: [] };
}
function straightEdge(it, idx, n) {
  const [A, B] = it.ends, w = it.wps;
  let a = clip(A.n, A.box, w[0] || ctr(B.box)), b = clip(B.n, B.box, w[w.length - 1] || ctr(A.box));
  if (!w.length && n > 1) { const u = unit(a, b), o = (idx - (n - 1) / 2) * 16; a = { x: a.x - u.y * o, y: a.y + u.x * o }; b = { x: b.x - u.y * o, y: b.y + u.x * o }; }
  return { paths: [{ pts: [a, ...w.map(p => ({ x: p.x, y: p.y })), b], ea: 0, eb: 1 }], dots: [] };
}
/* Curved and straight buses are drawn as a Y (or a star) from one hub. */
function busHub(it) {
  if (it.e.hub) return { x: it.e.hub.x, y: it.e.hub.y };
  const ps = it.ends.map(en => ctr(en.box));
  return { x: rh(ps.reduce((s, p) => s + p.x, 0) / ps.length), y: rh(ps.reduce((s, p) => s + p.y, 0) / ps.length) };
}
function routeBusFree(it) {
  const hub = busHub(it), curved = it.style === 'curved';
  const paths = it.ends.map((en, k) => {
    if (!curved) return { pts: [clip(en.n, en.box, hub), { ...hub }], ea: k, eb: -1 };
    const n = DIRV[SIDE_DIR[en.side]], L = clamp(dist(en.port, hub) * .45, 24, 160);
    const c1 = { x: en.port.x + n.x * L, y: en.port.y + n.y * L }, u = unit(hub, c1), c2 = { x: hub.x + u.x * L * .5, y: hub.y + u.y * L * .5 };
    const sg = [[en.port, c1, c2, { ...hub }]];
    return { pts: sampleBez(sg), bez: sg, ea: k, eb: -1 };
  });
  return { paths, dots: [hub] };
}
/* A hand route: the points as the person left them. When a box moves, its end run moves with
   it and the next run stretches to follow; nothing else changes. */
function followHand(path, pA, pB) {
  const p = path.pts.map(q => ({ x: q.x, y: q.y })), n = p.length;
  if (n < 4) { p[0] = { ...pA }; p[n - 1] = { ...pB }; return orthoFix(p, path.sa === 'left' || path.sa === 'right'); }
  const move = (i, j, k, np) => {
    const dx = np.x - p[i].x, dy = np.y - p[i].y; if (Math.abs(dx) < .01 && Math.abs(dy) < .01) return;
    const vert = Math.abs(p[j].x - p[k].x) < .5 && Math.abs(p[j].y - p[k].y) >= .5;
    p[i] = { ...np }; p[j] = { x: p[j].x + dx, y: p[j].y + dy };
    if (vert) p[k].x = p[j].x; else p[k].y = p[j].y;
  };
  move(0, 1, 2, pA); move(n - 1, n - 2, n - 3, pB);
  return orthoFix(p, path.sa === 'left' || path.sa === 'right');
}
/* Dragging one run of an elbow route. An inner run moves sideways and its neighbours stretch;
   the lead-outs keep at least 8 px; a run dropped within 6 px of its parallel neighbour lines up
   with it so the two become one. An end run cannot move without moving the box, so dragging it
   pulls a bend into the line instead. */
function dragSegment(base, i, d, grab, exact = null) {
  const p = base.map(q => ({ ...q })), n = p.length, a = p[i], b = p[i + 1], horiz = Math.abs(a.y - b.y) < .5, ax = horiz ? 'y' : 'x', al = horiz ? 'x' : 'y';
  const off = horiz ? d.y : d.x;
  if (i === 0 || i === n - 2) {
    const lo = Math.min(a[al], b[al]), hi = Math.max(a[al], b[al]); if (hi - lo < 40) return p;
    const g = clamp(grab[al], lo + 14, hi - 14), half = Math.min(30, (hi - lo - 28) / 2);
    let c1 = g - half, c2 = g + half; if (a[al] > b[al]) [c1, c2] = [c2, c1];
    const v = snap(a[ax] + off), mk = (along, across) => horiz ? { x: along, y: across } : { x: across, y: along };
    if (Math.abs(v - a[ax]) < 4) return p;
    p.splice(i + 1, 0, mk(c1, a[ax]), mk(c1, v), mk(c2, v), mk(c2, a[ax]));
    return p;
  }
  let v = exact != null ? exact : snap(a[ax] + off);
  if (exact == null) for (const j of [i - 2, i + 2]) if (j >= 0 && j < n - 1) { const q1 = p[j], q2 = p[j + 1]; if (Math.abs(q1[ax] - q2[ax]) < .5 && Math.abs(q1[ax] - v) < 6) v = q1[ax]; }
  const keepStub = (port, end) => { const sgn = Math.sign(end[ax] - port[ax]); if (sgn > 0) v = Math.max(v, port[ax] + 8); else if (sgn < 0) v = Math.min(v, port[ax] - 8); };
  if (i === 1) keepStub(p[0], p[1]);
  if (i + 1 === n - 2) keepStub(p[n - 1], p[n - 2]);
  a[ax] = v; b[ax] = v;
  return p;
}

