/* ------------------------------------------------------------------ the routing pass */
let routeCache = new Map(), lastRoutes = new Map(), lastZones = null, forceFull = false;
const segHitsRect = (a, b, r, sh) => { const x0 = r.x + sh, y0 = r.y + sh, x1 = r.x + r.w - sh, y1 = r.y + r.h - sh;
  if (Math.abs(a.y - b.y) < .5) return a.y > y0 && a.y < y1 && Math.max(a.x, b.x) > x0 && Math.min(a.x, b.x) < x1;
  if (Math.abs(a.x - b.x) < .5) return a.x > x0 && a.x < x1 && Math.max(a.y, b.y) > y0 && Math.min(a.y, b.y) < y1;
  return false; };
function resultSegs(res, hw, owner) {
  const out = [];
  for (const p of res.paths) { if (p.bez) continue; const q = p.pts;
    for (let i = 0; i < q.length - 1; i++) { const a = q[i], b = q[i + 1];
      if (Math.abs(a.y - b.y) < .5 && Math.abs(a.x - b.x) >= .5) out.push({ h: true, c: a.y, lo: Math.min(a.x, b.x), hi: Math.max(a.x, b.x), hw, owner });
      else if (Math.abs(a.x - b.x) < .5 && Math.abs(a.y - b.y) >= .5) out.push({ h: false, c: a.x, lo: Math.min(a.y, b.y), hi: Math.max(a.y, b.y), hw, owner }); } }
  return out;
}
function crossCount(sa, sb) {
  let n = 0;
  for (const a of sa) for (const b of sb) {
    if (a.h === b.h) continue;
    const h = a.h ? a : b, v = a.h ? b : a;
    if (v.c > h.lo + .5 && v.c < h.hi - .5 && h.c > v.lo + .5 && h.c < v.hi - .5) n++;
  }
  return n;
}
function obstacleCtx(it, vis, vb) {
  const anc = new Set(it.ends.flatMap(en => ancestors(byId(en.nid)).map(a => a.id)));
  return { obs: vis.filter(n => !anc.has(n.id)).map(n => vb.get(n.id)), keeps: zonesOf('keepout'), chans: zonesOf('channel'), used: [] };
}
function blockedBy(res, it, vis, vb) {
  const skip = new Set(it.ends.flatMap(en => [en.nid, ...ancestors(byId(en.nid)).map(a => a.id)]));
  const rects = vis.filter(n => !skip.has(n.id)).map(n => vb.get(n.id)).concat(zonesOf('keepout'));
  for (const p of res.paths) for (let i = 0; i < p.pts.length - 1; i++) for (const r of rects) if (segHitsRect(p.pts[i], p.pts[i + 1], r, 2)) return true;
  return false;
}
function touchesRects(res, rects) {
  if (!rects.length) return false;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of res.paths) for (const q of p.pts) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
  return rects.some(r => !(r.x > x1 + 80 || r.x + r.w < x0 - 80 || r.y > y1 + 80 || r.y + r.h < y0 - 80));
}
const shiftRes = (res, dx, dy) => ({ paths: res.paths.map(p => ({ ...p, pts: p.pts.map(q => ({ x: q.x + dx, y: q.y + dy })), tee: p.tee ? { a: { x: p.tee.a.x + dx, y: p.tee.a.y + dy }, b: { x: p.tee.b.x + dx, y: p.tee.b.y + dy } } : null })), dots: res.dots.map(q => ({ x: q.x + dx, y: q.y + dy })) });

function buildRoutes() {
  applyRouteOpts();
  const full = forceFull; forceFull = false;
  if (full) routeCache.clear();
  const items = routeItems(), vis = doc.nodes.filter(n => !isHidden(n)), vb = new Map(vis.map(n => [n.id, box(n)]));
  const isDragging = dragging();
  roomBoxes = vis.map(n => ({ id: n.id, b: vb.get(n.id) }));
  /* Zones that appeared, moved or went since the last pass: routes near them are asked again. */
  const zs = new Map((doc.zones || []).map(z => [z.id, { sig: `${z.kind}:${z.x},${z.y},${z.w},${z.h}`, r: { x: z.x, y: z.y, w: z.w, h: z.h } }]));
  const changedZ = [];
  if (lastZones) { for (const [id, z] of zs) if (lastZones.get(id)?.sig !== z.sig) { changedZ.push(z.r); if (lastZones.get(id)) changedZ.push(lastZones.get(id).r); } for (const [id, z] of lastZones) if (!zs.has(id)) changedZ.push(z.r); }
  lastZones = zs;

  const ranged = doc.nodes.some(n => n.logic?.op === 'ranges') ? Decisions.create(Decisions.model(doc)) : null;
  for (const it of items) {
    it.style = it.e ? routeOf(it.e) : (doc.routing || 'ortho');
    it.width = itemWidth(it);
    it.wps = it.kind === 'edge' ? (it.e.waypoints || []) : [];
    it.hand = it.kind === 'edge' && it.style === 'ortho' && !it.ends.some(x => x.remapped) && it.e.path?.pts?.length >= 2 ? it.e.path : null;
    for (const en of it.ends) { en.n = byId(en.nid); en.box = vb.get(en.nid); }
    if (it.kind === 'busline') continue;
    if (it.kind === 'bus') {
      const hub = it.e.hub;
      for (const en of it.ends) { const others = it.ends.filter(o => o !== en).map(o => ctr(o.box));
        en.aim = hub ? { ...hub } : { x: others.reduce((s, p) => s + p.x, 0) / others.length, y: others.reduce((s, p) => s + p.y, 0) / others.length }; en.aimBox = ptBox(en.aim); }
    } else {
      const [A, B] = it.ends, nw = it.wps.length;
      A.aim = nw ? it.wps[0] : ctr(B.box); B.aim = nw ? it.wps[nw - 1] : ctr(A.box);
      A.aimBox = nw ? ptBox(A.aim) : B.box; B.aimBox = nw ? ptBox(B.aim) : A.box;
    }
    const boxes = it.ends.map(en => [en.box.x, en.box.y, en.box.w, en.box.h]);
    const o0 = boxes[0];
    it.bsig = JSON.stringify([boxes.map(b => [b[0] - o0[0], b[1] - o0[1], b[2], b[3]]), it.wps.map(w => [w.x - o0[0], w.y - o0[1]]), it.e?.hub ? [it.e.hub.x - o0[0], it.e.hub.y - o0[1]] : null]);
    const c = routeCache.get(it.id);
    /* The same boxes, or all of them moved by one amount (a group dragged together): keep the sides. */
    let shift = null;
    if (c && c.boxes?.length === boxes.length) {
      const dx = boxes[0][0] - c.boxes[0][0], dy = boxes[0][1] - c.boxes[0][1];
      if (boxes.every((b, k) => Math.abs(b[0] - c.boxes[k][0] - dx) < .01 && Math.abs(b[1] - c.boxes[k][1] - dy) < .01 && b[2] === c.boxes[k][2] && b[3] === c.boxes[k][3])) shift = { dx, dy };
    }
    /* Sides are kept while the old route is still clear. One that runs through a box is chosen again. */
    const keepSides = c && shift && (it.style !== 'ortho' || !c.result?.paths || !blockedBy(shift.dx || shift.dy ? shiftRes(c.result, shift.dx, shift.dy) : c.result, it, vis, vb)) && c.bsig === it.bsig && c.sides?.length === it.ends.length;
    it.cached = c; it.shift = keepSides ? shift : null; it.boxes = boxes;
    it.ends.forEach((en, k) => {
      /* A wire into a Ranges box meets the row it supplies. */
      const y = ranged && it.kind === 'edge' && en.idx === 1 && !en.remapped && !(it.hand && it.hand.sb !== 'left') ? inputSlotY(ranged, it.e.from, it.e.to, en.box.h) : null;
      en.slot = y === null ? null : y - en.box.h / 2;
      if (y !== null) { en.pinned = true; en.side = 'left'; return; }
      const pin = it.hand ? (k === 0 ? it.hand.sa : it.hand.sb) : (!en.remapped && en.side0);
      en.pinned = !!pin;
      en.side = pin || (keepSides ? c.sides[k] : autoSide(en.box, en.aimBox, en.n));
    });
    it.trial = it.kind === 'edge' && it.style === 'ortho' && !it.hand && !isDragging && !it.wps.length && it.ends.some(en => !en.pinned) && !(keepSides && !c.provisional);
  }
  /* Wires into one Ranges box each turn at their own distance from it, so none seem to join. */
  if (ranged) {
    const sets = new Map();
    for (const it of items) for (const en of it.ends) { en.stub = 0; if (en.slot != null) { if (!sets.has(en.nid)) sets.set(en.nid, []); sets.get(en.nid).push({ en, y: en.box.y + en.box.h / 2 + en.slot, sy: en.aim.y, gap: en.box.x - en.aimBox.x - en.aimBox.w }); } }
    for (const list of sets.values()) {
      const down = list.filter(x => x.y > x.sy + 1).sort((p, q) => p.y - q.y), up = list.filter(x => x.y < x.sy - 1).sort((p, q) => q.y - p.y), turn = [...down, ...up];
      const gap = Math.min(...list.map(x => x.gap > 0 ? x.gap : Infinity)), step = clamp((gap - 2 * STUB) / turn.length, 4, LANE + 2);
      turn.forEach((x, i) => { x.en.stub = STUB + 6 + i * step; });
    }
  }
  /* Exits are chosen by trying them: each loose end tries its first and second choice of side. */
  for (const it of items) if (it.trial) {
    const ctx = obstacleCtx(it, vis, vb), [A, B] = it.ends;
    const ca = A.pinned ? [A.side] : sideCandidates(A), cb = B.pinned ? [B.side] : sideCandidates(B);
    let best = null;
    for (const sa of ca) for (const sb of cb) {
      const a = { ...A, side: sa }, b = { ...B, side: sb };
      a.port = portPoint(a.n, a.box, sa, 0); b.port = portPoint(b.n, b.box, sb, 0);
      const p = astar(stubOf(a), SIDE_DIR[sa], stubOf(b), (SIDE_DIR[sb] + 2) % 4, ctx, 0);
      let cost = 0; for (let i = 0; i < p.length - 1; i++) { cost += dist(p[i], p[i + 1]); if (i > 0 && dirOf(p[i - 1], p[i]) !== dirOf(p[i], p[i + 1])) cost += BEND; }
      /* A gap too narrow for a proper lead-out is a poor place to join, unless the far end is what faces it. */
      for (const [en, o] of [[a, b], [b, a]]) if (en.slot == null) { const room = roomAt(en); if (room < STUB * 2 && Math.abs(room - (en.side === 'right' ? o.box.x - en.port.x : en.side === 'left' ? en.port.x - o.box.x - o.box.w : en.side === 'bottom' ? o.box.y - en.port.y : en.port.y - o.box.y - o.box.h)) > .6) cost += BEND * 3; }
      if (!best || cost < best.cost - .5) best = { cost, sa, sb };
    }
    A.side = best.sa; B.side = best.sb;
  }
  assignPorts(items.filter(it => it.style !== 'straight' && it.kind !== 'busline'));
  for (const it of items) if (it.kind !== 'busline') for (const en of it.ends) en.port = it.style === 'straight' ? null : portPoint(en.n, en.box, en.side, en.along || 0);

  const toRoute = [];
  for (const it of items) {
    if (it.style !== 'ortho') continue;
    if (it.hand) { it.result = { paths: [{ pts: followHand(it.hand, it.ends[0].port, it.ends[1].port), ea: 0, eb: 1 }], dots: [] }; continue; }
    it.sig = sigOf(it);
    const c = it.cached;
    let res = null;
    if (c && c.sig === it.sig) res = c.result;
    else if (c && it.shift && (it.shift.dx || it.shift.dy) && c.ports?.length === it.ends.length && it.ends.every((en, k) => Math.abs(en.port.x - c.ports[k][0] - it.shift.dx) < .6 && Math.abs(en.port.y - c.ports[k][1] - it.shift.dy) < .6)) res = shiftRes(c.result, it.shift.dx, it.shift.dy);
    if (res && !blockedBy(res, it, vis, vb) && !touchesRects(res, changedZ)) { it.result = res; it.provisional = !!c.provisional && isDragging; continue; }
    toRoute.push(it);
  }
  for (const it of items) if (it.kind === 'busline') it.result = busLineGeom(it);
  const used = [];
  for (const it of items) if ((it.style === 'ortho' || it.kind === 'busline') && it.result) used.push(...resultSegs(it.result, it.width / 2, it.id));
  const span = it => { const a = it.ends[0].port, b = it.ends[1].port; return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); };
  toRoute.sort((a, b) => (a.kind === 'bus') - (b.kind === 'bus') || span(a) - span(b));
  for (const it of toRoute) {
    const ctx = obstacleCtx(it, vis, vb); ctx.used = used;
    it.result = it.kind === 'bus' ? routeBusOrtho(it, ctx) : routeEdgeOrtho(it, ctx);
    it.provisional = isDragging;
    used.push(...resultSegs(it.result, it.width / 2, it.id));
  }
  if (!isDragging && toRoute.length) repairPass(full ? items : toRoute, items, vis, vb);
  if (!isDragging && toRoute.length) orderLanes(items, vis, vb);
  /* Routing a bus may have moved one of its ends to another side, which re-slots that side.
     Settle once: lay the ports out again and re-route anything whose ends no longer meet them. */
  if (toRoute.some(it => it.kind === 'bus')) {
    assignPorts(items.filter(it => it.style !== 'straight' && it.kind !== 'busline'));
    for (const it of items) if (it.style !== 'straight' && it.kind !== 'busline') for (const en of it.ends) en.port = portPoint(en.n, en.box, en.side, en.along || 0);
    const usedAll = items.filter(it => it.style === 'ortho' && it.result);
    for (const it of items) {
      if (it.style !== 'ortho') continue;
      if (it.hand) { it.result = { paths: [{ pts: followHand(it.hand, it.ends[0].port, it.ends[1].port), ea: 0, eb: 1 }], dots: [] }; continue; }
      const off = it.result.paths.some(p => (p.ea >= 0 && dist(p.pts[0], it.ends[p.ea].port) > .6) || (p.eb >= 0 && dist(p.pts[p.pts.length - 1], it.ends[p.eb].port) > .6));
      if (!off) continue;
      const ctx = obstacleCtx(it, vis, vb); ctx.used = usedAll.filter(o => o !== it).flatMap(o => resultSegs(o.result, o.width / 2, o.id));
      it.noTrial = true;
      it.result = it.kind === 'bus' ? routeBusOrtho(it, ctx) : routeEdgeOrtho(it, ctx);
    }
  }

  const dup = new Map();
  for (const it of items) if (it.style === 'straight' && it.kind !== 'bus' && !it.wps.length) { if (!dup.has(it.key)) dup.set(it.key, []); dup.get(it.key).push(it); }
  for (const it of items) {
    if (it.style === 'ortho' || it.kind === 'busline') continue;
    if (it.kind === 'bus') it.result = routeBusFree(it);
    else if (it.style === 'curved') it.result = curvedEdge(it);
    else { const l = it.wps.length ? [it] : (dup.get(it.key) || [it]); it.result = straightEdge(it, l.indexOf(it), l.length); }
  }
  for (const it of items) if (it.style === 'ortho' && !it.hand)
    routeCache.set(it.id, { sig: sigOf(it), bsig: it.bsig, boxes: it.boxes, sides: it.ends.map(en => en.side), ports: it.ends.map(en => [en.port.x, en.port.y]), provisional: !!it.provisional, result: it.result });
  computeHops(items);
  lastRoutes = new Map(items.map(it => [it.id, it]));
  return items;
}
/* Rule 16 of the module router: cables are routed one after another, so the first knows nothing of
   those that follow. Once the drawing exists the worst crossers are asked again with everything
   else in place, and keep the new route only if it crosses less. */
const sigOf = it => JSON.stringify([it.width, it.ends.map(en => [en.port.x, en.port.y, en.side, ...(en.stub ? [en.stub] : [])]), it.wps, it.e?.hub || null]);
function repairPass(cands, items, vis, vb) {
  const ortho = items.filter(it => it.style === 'ortho' && it.result);
  const segs = new Map(ortho.map(it => [it, resultSegs(it.result, it.width / 2, it.id)]));
  const crossOf = it => { let n = 0; const s = segs.get(it); for (const o of ortho) if (o !== it) n += crossCount(s, segs.get(o)); return n; };
  const pool = cands.filter(it => it.style === 'ortho' && !it.hand && it.result);
  for (let round = 0; round < 2; round++) {
    const ranked = pool.map(it => [it, crossOf(it)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 12);
    if (!ranked.length) return;
    let better = false;
    for (const [it] of ranked) {
      const before = crossOf(it); if (!before) continue;
      const old = it.result, oldSegs = segs.get(it);
      const ctx = obstacleCtx(it, vis, vb); ctx.used = ortho.filter(o => o !== it).flatMap(o => segs.get(o));
      it.result = it.kind === 'bus' ? routeBusOrtho(it, ctx) : routeEdgeOrtho(it, ctx);
      segs.set(it, resultSegs(it.result, it.width / 2, it.id));
      if (crossOf(it) < before) better = true; else { it.result = old; segs.set(it, oldSegs); }
    }
    if (!better) return;
  }
}
/* Connections that share a corridor run in parallel lanes, but the router places them one after
   another, so two can swap sides inside the corridor and cross on the way in or out. Here each group
   of parallel runs is put in order: a run that turns towards one side at its end takes the lane on
   that side. Only inner runs move (never the lead-outs), each lane keeps its spacing, and the new
   order is kept only when the drawing has fewer crossings and every moved run stays clear of boxes. */
function orderLanes(items, vis, vb) {
  const ortho = items.filter(it => (it.style === 'ortho' || it.kind === 'busline') && it.result);
  const movable = ortho.filter(it => it.kind === 'edge' && !it.hand && it.result.paths.length === 1);
  const runs = [];
  for (const it of movable) {
    const q = it.result.paths[0].pts;
    for (let i = 1; i <= q.length - 3; i++) {
      const a = q[i], b = q[i + 1], h = Math.abs(a.y - b.y) < .5, v = Math.abs(a.x - b.x) < .5;
      if (h === v) continue;
      const ax = h ? 'y' : 'x', al = h ? 'x' : 'y', lo = Math.min(a[al], b[al]), hi = Math.max(a[al], b[al]);
      if (hi - lo < 20) continue;
      /* Which way the line turns at each end of the run: -1 towards smaller x or y, +1 towards larger. */
      const loEnd = a[al] < b[al] ? i : i + 1, nb = k => k === i ? q[i - 1] : q[i + 2];
      const turnLo = Math.sign(nb(loEnd)[ax] - q[loEnd][ax]), turnHi = Math.sign(nb(loEnd === i ? i + 1 : i)[ax] - q[loEnd === i ? i + 1 : i][ax]);
      runs.push({ it, i, h, ax, c: a[ax], lo, hi, turnLo, turnHi });
    }
  }
  if (runs.length < 2) return;
  const par = runs.map((_, k) => k), find = k => { while (par[k] !== k) k = par[k] = par[par[k]]; return k; };
  for (let x = 0; x < runs.length; x++) for (let y = x + 1; y < runs.length; y++) {
    const A = runs[x], B = runs[y];
    if (A.h !== B.h || A.it === B.it) continue;
    const gap = LANE + (A.it.width + B.it.width) / 2 + 3;
    if (Math.abs(A.c - B.c) > gap || Math.abs(A.c - B.c) < .5) continue;
    if (Math.min(A.hi, B.hi) - Math.max(A.lo, B.lo) < 20) continue;
    par[find(y)] = find(x);
  }
  const groups = new Map();
  runs.forEach((r, k) => { const g = find(k); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(r); });
  const segsOf = new Map(ortho.map(it => [it, resultSegs(it.result, it.width / 2, it.id)]));
  for (const group of groups.values()) {
    if (group.length < 2 || group.length > 8 || new Set(group.map(r => r.it)).size < group.length) continue;
    group.sort((a, b) => a.c - b.c);
    /* vote(A, B) > 0: A should take the lower lane (smaller x or y). */
    const vote = (A, B) => {
      let v = 0;
      if (Math.abs(A.lo - B.lo) >= 1) { const inner = A.lo > B.lo ? A : B, t = inner.turnLo; if (t) v += (inner === A ? 1 : -1) * (t < 0 ? 1 : -1); }
      if (Math.abs(A.hi - B.hi) >= 1) { const inner = A.hi < B.hi ? A : B, t = inner.turnHi; if (t) v += (inner === A ? 1 : -1) * (t < 0 ? 1 : -1); }
      return v;
    };
    const bad = order => { let n = 0; for (let x = 0; x < order.length; x++) for (let y = x + 1; y < order.length; y++) if (vote(order[x], order[y]) < 0) n++; return n; };
    let best = group, bestBad = bad(group);
    if (!bestBad) continue;
    if (group.length <= 6) {
      const perm = (rest, acc) => { if (!rest.length) { const b = bad(acc); if (b < bestBad) { bestBad = b; best = acc; } return; } rest.forEach((r, k) => perm(rest.filter((_, j) => j !== k), [...acc, r])); };
      perm(group, []);
    } else {
      const wins = r => group.reduce((s, o) => s + (o === r ? 0 : Math.sign(vote(r, o))), 0);
      best = [...group].sort((a, b) => wins(b) - wins(a) || a.c - b.c); bestBad = bad(best);
    }
    if (best === group || best.every((r, k) => r === group[k])) continue;
    /* Try it: move each run to its new lane, check the result, keep it only if it is better. */
    const slots = group.map(r => r.c), before = new Map(group.map(r => [r.it, r.it.result]));
    let ok = true;
    const touched = [];
    best.forEach((r, k) => {
      if (!ok || Math.abs(slots[k] - r.c) < .5) return;
      const q = r.it.result.paths[0].pts.map(p => ({ ...p })), i = r.i, v = slots[k];
      q[i][r.ax] = v; q[i + 1][r.ax] = v;
      for (const [m, n, lead] of [[i - 1, i, i - 1 === 0], [i + 2, i + 1, i + 2 === q.length - 1]]) {
        const old = r.it.result.paths[0].pts, was = old[n][r.ax] - old[m][r.ax], now = q[n][r.ax] - q[m][r.ax];
        if (Math.sign(was) !== Math.sign(now) || Math.abs(now) < (lead ? 8 : 6)) ok = false;
      }
      const skip = new Set(r.it.ends.flatMap(en => [en.nid, ...ancestors(byId(en.nid)).map(a => a.id)]));
      const rects = vis.filter(n => !skip.has(n.id)).map(n => vb.get(n.id)).concat(zonesOf('keepout'));
      for (let j = i - 1; j <= i + 1; j++) for (const rc of rects) if (segHitsRect(q[j], q[j + 1], rc, 2)) ok = false;
      r.it.result = { ...r.it.result, paths: [{ ...r.it.result.paths[0], pts: q }] };
      touched.push(r.it);
    });
    const restore = () => { for (const [it, res] of before) it.result = res; };
    if (!ok || !touched.length) { restore(); continue; }
    const after = new Map(touched.map(it => [it, resultSegs(it.result, it.width / 2, it.id)]));
    const segs = it => after.get(it) || segsOf.get(it);
    /* No moved run may land on top of another line. */
    const collinear = (a, b) => a.h === b.h && Math.abs(a.c - b.c) < 2 && Math.min(a.hi, b.hi) - Math.max(a.lo, b.lo) > 1;
    for (const it of touched) for (const o of ortho) if (o !== it) for (const a of segs(it)) for (const b of segs(o)) if (collinear(a, b)) ok = false;
    const crossings = pick => { let n = 0; const done = new Set();
      for (const it of touched) { done.add(it); for (const o of ortho) if (!done.has(o) || o === it) { if (o !== it) n += crossCount(pick(it), pick(o)); } }
      return n; };
    if (ok && crossings(segs) < crossings(it => segsOf.get(it))) { for (const it of touched) segsOf.set(it, after.get(it)); }
    else restore();
  }
}
function computeHops(items) {
  const vs = [];
  items.forEach((it, idx) => { if (it.style !== 'ortho' && it.kind !== 'busline') return;
    for (const p of it.result.paths) { const q = p.pts; for (let i = 0; i < q.length - 1; i++) if (Math.abs(q[i].x - q[i + 1].x) < .5 && Math.abs(q[i].y - q[i + 1].y) > .5) vs.push({ idx, x: q[i].x, lo: Math.min(q[i].y, q[i + 1].y), hi: Math.max(q[i].y, q[i + 1].y) }); } });
  items.forEach((it, idx) => {
    for (const p of it.result.paths) {
      p.hops = null;
      if (!doc.hops || it.style !== 'ortho' || it.width) continue;
      const q = p.pts;
      for (let i = 0; i < q.length - 1; i++) { const a = q[i], b = q[i + 1]; if (Math.abs(a.y - b.y) >= .5) continue;
        const lo = Math.min(a.x, b.x), hi = Math.max(a.x, b.x);
        const xs = vs.filter(v => v.idx < idx && v.x > lo + 1 && v.x < hi - 1 && a.y > v.lo + 1 && a.y < v.hi - 1).map(v => v.x);
        if (xs.length) (p.hops || (p.hops = []))[i] = xs; }
    }
  });
}
/* The routes go into saved and exported files, so a diagram opens exactly as it was left. */
function cacheForDoc() {
  if (view.exploded) return {};
  const o = {};
  for (const [id, c] of routeCache) if (lastRoutes.has(id) && !c.provisional)
    o[id] = { sig: c.sig, bsig: c.bsig, boxes: c.boxes, sides: c.sides, ports: c.ports, result: { paths: c.result.paths.map(p => ({ pts: p.pts.map(q => ({ x: q.x, y: q.y })), ea: p.ea, eb: p.eb, tee: p.tee || null })), dots: c.result.dots } };
  return o;
}

