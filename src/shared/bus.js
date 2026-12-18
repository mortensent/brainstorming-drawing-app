const BUSL = { over: 36, drop: 50, next: 170, gap: 300 };
/* One end of a bus line (a = start, left or top; b = finish): plain, terminated, an arrow, a dot, or
   a device: a box at the end that the line runs into (a controller, a gateway, a node with the
   terminator built in). Older drawings have one setting for both ends. */
function busEnd(e, k) {
  const b = e.bus || {}, o = b.ends?.[k] || {}, cap = o.cap || b.cap || 'none';
  const node = cap === 'device' && o.node && endNodes(e).includes(o.node) && byId(o.node) ? o.node : null;
  return { cap: cap === 'device' && !node ? 'none' : cap, node, term: cap === 'device' && !!o.term };
}
const busTerminated = e => ['a', 'b'].every(k => { const x = busEnd(e, k); return x.cap === 'term' || (x.cap === 'device' && x.term); });
function busLineGeom(it) {
  const e = it.e, bus = e.bus || {}, devA = busEnd(e, 'a').node, devB = busEnd(e, 'b').node;
  const DEV = it.ends.filter(en => en.nid === devA || en.nid === devB), E = it.ends.filter(en => !DEV.includes(en)), cs = it.ends.map(en => ctr(en.box));
  let axis = bus.axis;
  if (!axis) {
    if (E.length >= 2) { const xs = cs.map(c => c.x), ys = cs.map(c => c.y); axis = Math.max(...xs) - Math.min(...xs) >= Math.max(...ys) - Math.min(...ys) ? 'h' : 'v'; }
    else axis = 'h';
  }
  const H = axis === 'h', perp = b => H ? [b.y, b.y + b.h] : [b.x, b.x + b.w];
  let pos = bus.pos;
  /* a device at an end sets the line's level: the line runs into its middle */
  if (pos == null && DEV.length) pos = snap(H ? ctr(DEV[0].box).y : ctr(DEV[0].box).x);
  if (pos == null) {
    if (!E.length) pos = 0;
    else {
      /* Candidates: just clear of each box, mid-way between boxes, and the median centre. The
         cost is the total length of the drops; a line through or hugging a box is ruled out. */
      const spans = E.map(en => perp(en.box)), cands = new Set();
      for (const [lo, hi] of spans) { cands.add(lo - 40); cands.add(hi + 40); for (const [lo2] of spans) if (lo2 - hi > 60) cands.add((hi + lo2) / 2); }
      const med = cs.map(c => H ? c.y : c.x).sort((a, b) => a - b); cands.add(med[Math.floor(med.length / 2)]);
      let best = null;
      for (const v of cands) {
        let cost = 0, clear = Infinity;
        for (const [lo, hi] of spans) { if (v > lo - 24 && v < hi + 24) cost += 1e5; const d = v <= lo ? lo - v : v - hi; cost += Math.max(0, d); clear = Math.min(clear, Math.abs(d)); }
        cost -= Math.min(clear, 200) * .01;
        if (!best || cost < best.cost - .001) best = { v, cost };
      }
      pos = snap(best.v);
    }
  }
  const paths = [], feet = [];
  E.forEach(en => {
    const k = it.ends.indexOf(en), b = en.box, [lo, hi] = perp(b), sg = (H ? b.y + b.h / 2 : b.x + b.w / 2) < pos ? -1 : 1;
    if (pos > lo && pos < hi) { feet.push({ along: H ? b.x + b.w / 2 : b.y + b.h / 2, sg, k }); return; }
    en.side = H ? (sg < 0 ? 'bottom' : 'top') : (sg < 0 ? 'right' : 'left');
    en.port = portPoint(en.n, b, en.side, 0);
    const foot = H ? { x: en.port.x, y: pos } : { x: pos, y: en.port.y };
    paths.push({ pts: [en.port, foot], ea: k, eb: -1, drop: true });
    feet.push({ along: H ? foot.x : foot.y, sg, k });
  });
  const al = feet.map(f => f.along);
  let a, b;
  if (al.length) { const lo = Math.min(...al), hi = Math.max(...al); a = bus.a != null ? Math.min(bus.a, lo - 16) : lo - BUSL.over; b = bus.b != null ? Math.max(bus.b, hi + 16) : hi + BUSL.over; }
  else { a = bus.a ?? -100; b = bus.b ?? 100; }
  /* devices at the ends: level with the line, it runs straight into the side facing it; otherwise
     the line ends above (or beside) the box and drops into it */
  for (const en of DEV) {
    const bx = en.box, start = en.nid === devA, [lo, hi] = perp(bx), c = ctr(bx);
    if (pos > lo + 4 && pos < hi - 4) {
      en.side = H ? (start ? 'right' : 'left') : (start ? 'bottom' : 'top');
      const edge = H ? (start ? bx.x + bx.w : bx.x) : (start ? bx.y + bx.h : bx.y);
      en.port = H ? { x: edge, y: pos } : { x: pos, y: edge };
      if (start) a = edge; else b = edge;
      feet.push({ along: edge, sg: 0, k: it.ends.indexOf(en), dev: true });
    } else {
      const sg = (H ? c.y : c.x) < pos ? -1 : 1, along = H ? c.x : c.y;
      en.side = H ? (sg < 0 ? 'bottom' : 'top') : (sg < 0 ? 'right' : 'left');
      en.port = portPoint(en.n, bx, en.side, 0);
      if (start) a = along; else b = along;
      paths.push({ pts: [en.port, H ? { x: along, y: pos } : { x: pos, y: along }], ea: it.ends.indexOf(en), eb: -1, drop: true });
      feet.push({ along, sg, k: it.ends.indexOf(en), dev: true });
    }
  }
  const A = H ? { x: a, y: pos } : { x: pos, y: a }, B = H ? { x: b, y: pos } : { x: pos, y: b };
  for (const p of paths) p.tee = { a: A, b: B };
  it.bl = { axis, H, pos, a, b, A, B, feet };
  return { paths: [{ pts: [A, B], ea: -1, eb: -1, spine: true }, ...paths], dots: [] };
}
function busLabelPoint(it) {
  const { H, pos, a, b, feet } = it.bl, stops = [a, ...feet.map(f => f.along).sort((x, y) => x - y), b];
  let best = [a, b];
  for (let i = 0; i < stops.length - 1; i++) if (stops[i + 1] - stops[i] > best[1] - best[0]) best = [stops[i], stops[i + 1]];
  const m = (best[0] + best[1]) / 2;
  return H ? { x: m, y: pos, u: { x: 1, y: 0 }, n: { x: 0, y: 1 } } : { x: pos, y: m, u: { x: 0, y: 1 }, n: { x: -1, y: 0 } };
}
