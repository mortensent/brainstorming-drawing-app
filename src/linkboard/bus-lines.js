/* ------------------------------------------------------------------ bus lines
   A bus line is a straight backbone, horizontal or vertical, that boxes hang off on either side
   with short perpendicular drops: a CAN bus, a power rail, a backplane, a shaft with parts on
   it, a timeline with tasks off it. Its position is chosen to keep drops short and clear of the
   boxes, until a person drags it; its length follows the outermost drops unless they drag the
   ends. Each box drops from the side that faces the line, at its own centre. */
/* @inline shared/bus.js */
/* ＋ spots on each side of a selected bus line: past each end, and in wide gaps between boxes. */
function busSpots(it) {
  const { H, pos, a, b, feet } = it.bl, spots = [];
  const inBox = q => doc.nodes.some(n => !isHidden(n) && !isContainer(n) && (() => { const r = box(n); return q.x > r.x - 8 && q.x < r.x + r.w + 8 && q.y > r.y - 8 && q.y < r.y + r.h + 8; })());
  for (const sg of [-1, 1]) {
    const own = feet.filter(f => f.sg === sg).map(f => f.along).sort((x, y) => x - y);
    const base = own.length ? own : feet.map(f => f.along).sort((x, y) => x - y);
    const list = [];
    if (!base.length) list.push((a + b) / 2);
    else {
      list.push(base[0] - BUSL.next, base[base.length - 1] + BUSL.next);
      for (let i = 0; i < base.length - 1; i++) if (base[i + 1] - base[i] >= BUSL.gap) list.push((base[i] + base[i + 1]) / 2);
      if (!own.length) for (const v of base) list.push(v);
    }
    for (const v of list) { const q = H ? { x: v, y: pos + sg * 26 } : { x: pos + sg * 26, y: v }; if (!inBox(q)) spots.push({ sg, along: v, q }); }
  }
  return spots;
}
function busHandles(it) {
  const { H, a, b, pos } = it.bl, id = it.e.id; let s = '';
  for (const sp of busSpots(it)) s += `<g class="busplus" data-busplus="${id}:${sp.sg}:${r1(sp.along)}" transform="translate(${r1(sp.q.x)},${r1(sp.q.y)})"><title>Add a box here</title><circle r="9"/><path d="M-4,0H4M0,-4V4"/></g>`;
  for (const [k, v] of [['a', a], ['b', b]]) { if (busEnd(it.e, k).node) continue; const q = H ? { x: v, y: pos } : { x: pos, y: v }; s += `<circle class="busend" data-busend="${id}:${k}" cx="${r1(q.x)}" cy="${r1(q.y)}" r="6"><title>Drag to lengthen or shorten the line</title></circle>`; }
  return s;
}
/* @inline shared/caps.js */
function addBoxOnBus(eid, sg, along) {
  const e = edgeById(eid), it = lastRoutes.get(eid); if (!e || !it?.bl) return;
  const { H, pos, axis } = it.bl, shape = view.newShape, big = ['ellipse', 'diamond', 'hexagon', 'triangle'].includes(shape);
  const w = shape === 'gear' ? 110 : 150, h = shape === 'gear' ? 110 : big ? 90 : 60;
  const at = v => H ? { x: v, y: pos + sg * (BUSL.drop + h / 2) } : { x: pos + sg * (BUSL.drop + w / 2), y: v };
  const free = c => !doc.nodes.some(n => { if (isHidden(n) || isContainer(n)) return false; const b = box(n); return c.x - w / 2 - 16 < b.x + b.w && c.x + w / 2 + 16 > b.x && c.y - h / 2 - 16 < b.y + b.h && c.y + h / 2 + 16 > b.y; });
  let c = at(along);
  for (let k = 1; k < 40 && !free(c); k++) c = at(along + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 30);
  const parent = containerAt(c);
  const part = view.newPart && partById(view.newPart), tk = typeKeyOfTag(tagOf(e));
  if(part?.system) return toast('Place the subsystem on the canvas first, then connect its ports.');
  const n = part ? { ...nodeFromPart(part, c) } : { id: uid('n'), name: 'New box', shape, color: view.newColor, w, h, x: snap(c.x - w / 2), y: snap(c.y - h / 2), props: [], notes: '',
    ports: tk && familyOf(tk) !== null ? [{ id: slugId(typeName(tk)), name: typeName(tk), type: tk, dir: isPowerType(tk) ? 'in' : 'bidir' }] : [] };
  n.parent = parent && !parent.collapsed && isContainer(parent) ? parent.id : null;
  mutate(() => {
    doc.nodes.push(n); if (n.parent) growToFit(n);
    /* The line stays where it is: adding a box hangs it off the line, it does not move the line. */
    e.bus = { ...(e.bus || {}), axis, pos };
    e.taps = [...(e.taps || []), { node: n.id, side: null, label: '', port: bestPort(n, tk)?.id || null }];
    view.sel = new Set([e.id]);
  });
  inlineRename(n.id, true);
}
/* Choosing Device for an end adds a new box there (named Controller, ready to rename), level with
   the line just past the end. The drop-down under it can make any box on the line the device instead. */
function setBusEnd(e, k, cap) {
  const it = lastRoutes.get(e.id), bl = it?.bl;
  const prev = busEnd(e, k);
  if (cap !== 'device') { mutate(() => { const ends = { ...(e.bus?.ends || {}) }; ['a', 'b'].forEach(x => { if (!ends[x]) ends[x] = { cap: busEnd(e, x).cap === 'device' ? 'none' : busEnd(e, x).cap }; }); ends[k] = { cap }; e.bus = { ...(e.bus || {}), ends }; }); return; }
  if (prev.node || !bl) return;
  let nid = null, fresh = null;
  { const c = bl.H ? { x: k === 'a' ? bl.a - 120 : bl.b + 120, y: bl.pos } : { x: bl.pos, y: k === 'a' ? bl.a - 90 : bl.b + 90 };
    fresh = { id: uid('n'), name: 'Controller', shape: 'chip', color: tagOf(e)?.color || 'blue', w: 150, h: 60, x: snap(c.x - 75), y: snap(c.y - 30), props: [], notes: '', ports: [], parent: null }; nid = fresh.id; }
  mutate(() => {
    if (fresh) { doc.nodes.push(fresh); e.taps = [...(e.taps || []), { node: fresh.id, side: null, label: '', port: bestPort(fresh, typeKeyOfTag(tagOf(e)))?.id || null }]; }
    const ends = { ...(e.bus?.ends || {}) }; ['a', 'b'].forEach(x => { if (!ends[x]) ends[x] = { cap: busEnd(e, x).cap, ...(busEnd(e, x).node ? { node: busEnd(e, x).node, term: busEnd(e, x).term } : {}) }; });
    ends[k] = { cap: 'device', node: nid, term: e.bus?.cap === 'term' || prev.cap === 'term' };
    e.bus = { ...(e.bus || {}), ends, axis: bl.axis, pos: bl.pos };
    placeBusDevice(e, k);
  });
  if (fresh) inlineRename(fresh.id, true); else toast(`${byId(nid)?.name} is now the ${k === 'a' ? 'start' : 'end'} of the line`);
}
/* Move an end device level with the line, just past that end (called inside mutate). */
function placeBusDevice(e, k) {
  const it = lastRoutes.get(e.id), bl = it?.bl, n = byId(e.bus?.ends?.[k]?.node); if (!bl || !n) return;
  const others = (it.ends || []).filter(en => en.nid !== n.id && en.nid !== e.bus?.ends?.[k === 'a' ? 'b' : 'a']?.node).map(en => bl.H ? [en.box.x, en.box.x + en.box.w] : [en.box.y, en.box.y + en.box.h]);
  const lo = others.length ? Math.min(...others.map(r => r[0])) : bl.a + BUSL.over, hi = others.length ? Math.max(...others.map(r => r[1])) : bl.b - BUSL.over;
  if (bl.H) { n.y = snap(bl.pos - n.h / 2); n.x = snap(k === 'a' ? Math.min(n.x, lo - 60 - n.w) : Math.max(n.x, hi + 60)); }
  else { n.x = snap(bl.pos - n.w / 2); n.y = snap(k === 'a' ? Math.min(n.y, lo - 60 - n.h) : Math.max(n.y, hi + 60)); }
  e.bus = { ...(e.bus || {}), a: null, b: null };
}
function createBusLine(p0, p1) {
  const dx = p1.x - p0.x, dy = p1.y - p0.y, H = Math.abs(dx) >= Math.abs(dy);
  mutate(() => {
    const e = { id: uid('e'), from: null, to: null, taps: [], route: 'bus', tag: null, style: 'solid', arrow: 'none', label: '', note: '', waypoints: [],
      bus: { axis: H ? 'h' : 'v', pos: snap(H ? p0.y : p0.x), a: snap(H ? Math.min(p0.x, p1.x) : Math.min(p0.y, p1.y)), b: snap(H ? Math.max(p0.x, p1.x) : Math.max(p0.y, p1.y)), cap: 'none' } };
    applyTag(e, resolveActiveTag()); e.arrow = 'none';
    if (tagOf(e)?.cat === 'Communications') e.bus.cap = 'term';
    doc.edges.push(e); view.sel = new Set([e.id]);
  });
  toast('Bus line drawn — click a ＋ beside it to add a box');
}

