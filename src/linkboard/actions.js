/* ------------------------------------------------------------------ actions */
function deleteSel(word) {
  if (!view.sel.size || !EDIT) return;
  const going = [...view.sel].flatMap(id => byId(id) ? [byId(id), ...descendants(id)] : []), before = { edges: doc.edges.length, zones: doc.zones.length, tags: doc.tags.length };
  mutate(() => {
    const kill = new Set();
    for (const id of view.sel) { if (byId(id)) { kill.add(id); descendants(id).forEach(d => kill.add(d.id)); } }
    doc.nodes = doc.nodes.filter(n => !kill.has(n.id));
    doc.edges = doc.edges.filter(e => {
      if (view.sel.has(e.id)) return false;
      const left = endsOf(e).filter(x => !kill.has(x.node));
      if (left.length < 2 && !e.bus) return false;
      if (left.length < 2 + (e.taps || []).length) setEnds(e, left);
      return true;
    });
    doc.zones = doc.zones.filter(z => !view.sel.has(z.id));
    for (const id of view.sel) if (tagById(id)) { doc.tags = doc.tags.filter(t => t.id !== id); doc.edges.forEach(e => { if (e.tag === id) e.tag = null; }); }
    view.sel.clear();
  });
  const said = describeDelete([...new Set(going)], before, typeof word === 'string' ? word : 'Deleted');
  if (said) { toast(said, { label: 'Undo', fn: undo }); $('#toast').classList.add('offers-undo'); }
}
function duplicateSel() {
  const roots = [...view.sel].map(byId).filter(Boolean).filter(n => !ancestors(n).some(a => view.sel.has(a.id)));
  if (!roots.length) return;
  mutate(() => {
    const map = new Map(), all = roots.flatMap(r => [r, ...descendants(r.id)]);
    for (const n of all) map.set(n.id, uid('n'));
    const copies = all.map(n => ({ ...JSON.parse(JSON.stringify(n)), id: map.get(n.id), x: n.x + 30, y: n.y + 30, parent: map.get(n.parent) || n.parent }));
    copies.forEach(c => { if (roots.some(r => map.get(r.id) === c.id)) c.name = c.name + ' copy'; });
    newVennIds(copies);
    doc.nodes.push(...copies);
    const sh = p => ({ x: p.x + 30, y: p.y + 30 });
    const sv = v => v == null ? v : v + 30;
    for (const e of doc.edges.slice()) if (endNodes(e).length && endNodes(e).every(id => map.has(id))) doc.edges.push({ ...JSON.parse(JSON.stringify(e)), id: uid('e'), from: map.get(e.from) || null, to: map.get(e.to) || null, bus: e.bus ? { ...e.bus, pos: sv(e.bus.pos), a: sv(e.bus.a), b: sv(e.bus.b) } : undefined,
      pinMap:e.pinMap?.filter(m=>map.has(m.node)).map(m=>({...m,node:map.get(m.node)})),
      omit:e.omit?.filter(o=>!o.node || map.has(o.node)).map(o=>o.node ? {...o,node:map.get(o.node)} : {...o}),
      taps: (e.taps || []).map(t => ({ ...t, node: map.get(t.node) })), waypoints: (e.waypoints || []).map(sh), hub: e.hub ? sh(e.hub) : null, path: e.path ? { ...e.path, pts: e.path.pts.map(sh) } : null });
    copies.forEach(c => { if (c.parent) growToFit(c); });
    view.sel = new Set(roots.map(r => map.get(r.id)));
  });
}
function addTap(eid, nid) {
  const e = edgeById(eid); if (!e) return;
  if (endNodes(e).includes(nid)) { toast('That box is already on this connection'); render(); return; }
  mutate(() => { const p = bestPort(byId(nid), typeKeyOfTag(tagOf(e))); e.taps = [...(e.taps || []), { node: nid, side: null, label: '', port: p?.id || null }]; e.path = null; view.sel = new Set([e.id]); });
  toast(`Branched ${tagOf(e)?.name || 'the connection'} to “${byId(nid).name}”`);
}
function makeBus(ns) {
  if (ns.length < 2) return;
  mutate(() => {
    const e = { id: uid('e'), from: ns[0].id, to: ns[1].id, taps: ns.slice(2).map(n => ({ node: n.id, side: null, label: '' })), tag: null, style: 'solid', arrow: 'none', label: '', note: '', waypoints: [], route: 'bus', bus: { cap: 'none' } };
    applyTag(e, resolveActiveTag()); e.arrow = 'none';
    if (tagOf(e)?.cat === 'Communications') e.bus.cap = 'term';
    doc.edges.push(e); view.sel = new Set([e.id]);
  });
}
/* Connecting two boxes. With a tag chosen, the best port of that type is used at each end. With
   none, the ports decide: one shared type is used straight away, several are offered as a choice,
   and none at all still draws the connection for the checks to explain. */
function createEdge(from, to, at, fromPort = null, toPort = null) {
  if (from === to) return;
  if (byId(to)?.logic?.op === 'ranges' && at) {
    const r = layer.querySelector(`.node[data-node="${CSS.escape(to)}"] .body`)?.getBoundingClientRect(), row = r && dropOnRange(Decisions.model(doc), from, to, (at.x - r.x) / r.width, (at.y - r.y) / r.height);
    if (row) { view.sel = new Set([to]); rewireDrawing(to, row.ids, row.roles); toast(row.note); return; }
  }
  const a = byId(from), b = byId(to);
  if (fromPort || toPort) {
    const pa = a.ports?.find(p => p.id === fromPort) || null;
    const pb = b.ports?.find(p => p.id === toPort) || null;
    const k = pa?.type || pb?.type || null;
    const useTag = !view.activeTag && k ? { k, pa: pa || { id: null }, pb: pb || { id: null } } : null;
    makeEdge(from, to, view.activeTag ? 'active' : null, useTag, fromPort, toPort);
    return;
  }
  if (!view.activeTag && a.ports?.length && b.ports?.length) {
    const ch = connectChoices(a, b);
    if (ch.length > 1 && at) { openMenu(at, [{ h: 'Connect as' }, ...ch.map(c => ({ label: typeName(c.k), d: `${c.pa.name} → ${c.pb.name}`, fn: () => makeEdge(from, to, null, c) }))]); return; }
    if (ch.length) { makeEdge(from, to, null, ch[0]); toast(`Connected as ${typeName(ch[0].k)}: ${a.name} · ${ch[0].pa.name} → ${b.name} · ${ch[0].pb.name}`); return; }
  }
  makeEdge(from, to, resolveActiveTag ? 'active' : null, null);
}
const dcVoltsOfChoice = c => { const src = c.pa.dir === 'out' ? c.pa : c.pb.dir === 'out' ? c.pb : null; return (src || c.pa).volts || c.pb.volts || ''; };
function makeEdge(from, to, useActive, choice, explicitFromPort = null, explicitToPort = null) {
  mutate(() => { view.sel = new Set([addEdge(from, to, choice, explicitFromPort, explicitToPort).id]); });
}
function addEdge(from, to, choice, explicitFromPort, explicitToPort) {
  const e = { id: uid('e'), from, to, tag: null, style: 'solid', arrow: takePenEdgeArrow() || 'end', label: '', note: '', fromPort: explicitFromPort || choice?.pa?.id || null, toPort: explicitToPort || choice?.pb?.id || null };
  applyTag(e, choice ? (choice.k === 'pwr-dc' ? ensureDcTag(dcVoltsOfChoice(choice)) : tagIdForType(choice.k)) : resolveActiveTag());
  if (explicitFromPort) e.fromPort = explicitFromPort;
  if (explicitToPort) e.toPort = explicitToPort;
  doc.edges.push(e);
  return e;
}
/* A wire let go over empty space makes the box it was meant for, as one step to undo. */
function connectToNew(from, fromPort, w) {
  const a = byId(from), A = box(a), c = ctr(A), across = Math.abs(w.x - c.x) >= Math.abs(w.y - c.y);
  if (Math.hypot(w.x - c.x, w.y - c.y) < Math.max(A.w, A.h) * .7) { renderCanvas(); return; }
  const n = plainBox({ x: w.x + (across ? (w.x > c.x ? 75 : -75) : 0), y: w.y + (across ? 0 : w.y > c.y ? 30 : -30) }, view.newShape === 'rect' ? 'rect' : 'rounded');
  mutate(() => { doc.nodes.push(n); if (n.parent) growToFit(n); addEdge(from, n.id, null, fromPort, null); view.sel = new Set([n.id]); });
  view.tool = 'select'; view.pendingFrom = null; render();
  inlineRename(n.id, true);
}
function containerAt(pt, exclude = new Set()) {
  let best = null;
  for (const n of doc.nodes) {
    if (exclude.has(n.id) || isHidden(n) || inVenn(n)) continue;
    const b = box(n);
    if (pt.x >= b.x && pt.x <= b.x + b.w && pt.y >= b.y && pt.y <= b.y + b.h) {
      if (!best || depth(n) > depth(best) || (depth(n) === depth(best) && b.w * b.h < best.w * best.h)) best = n;
    }
  }
  return best;
}
/* Placing a box. keep: the shape or part stays picked, so each click places another (Esc stops);
   a box dragged from the palette or made by double-click places just one. */
function placeBox(pt, shape = view.newShape, { part: partId = view.newPart, keep = false } = {}) {
  const parent = containerAt(pt);
  const part = partId && partById(partId);
  const after = () => { if (keep) { view.tool = 'box'; view.newPart = part ? part.id : null; view.newShape = shape; } else { view.tool = 'select'; view.newPart = null; } };
  if (part?.system) { placeSystem(part, pt, parent); if (keep) { after(); render(); } return; }
  if (part) {
    const n = nodeFromPart(part, pt); n.parent = parent && !parent.collapsed ? parent.id : null;
    mutate(() => { doc.nodes.push(n); if (n.parent) growToFit(n); view.sel = new Set([n.id]); });
    after(); render();
    inlineRename(n.id, true);
    return;
  }
  if (shape === 'breakout') {
    const n = breakoutNode(pt, 3);
    mutate(() => { doc.nodes.push(n); if (n.parent) growToFit(n); view.sel = new Set([n.id]); });
    after(); render(); if (!keep) toast('Breakout placed: connect a bundle to one side and its parts to the other.'); return;
  }
  const n = plainBox(pt, shape, parent);
  mutate(() => { doc.nodes.push(n); if (n.parent) growToFit(n); view.sel = new Set([n.id]); });
  after(); render();
  inlineRename(n.id, true);
}
function plainBox(pt, shape, parent = containerAt(pt)) {
  const big = ['ellipse', 'diamond', 'gear', 'hexagon', 'triangle'].includes(shape);
  const n = { id: uid('n'), name: 'New box', shape, color: view.newColor, x: 0, y: 0, w: shape === 'gear' ? 110 : big ? 150 : 150, h: shape === 'gear' ? 110 : big ? 90 : 60, parent: parent && !parent.collapsed ? parent.id : null, props: [], notes: '' };
  n.x = snap(pt.x - n.w / 2); n.y = snap(pt.y - n.h / 2);
  return n;
}
function inlineRename(id, selectAll) {
  const n = byId(id); if (!n || !EDIT) return;
  const b = box(n), inp = $('#rename'), cont = isContainer(n);
  bringIntoView(b);
  const w = Math.max(120, (cont ? Math.min(b.w, 260) : b.w) * view.k);
  inp.style.width = w + 'px';
  inp.style.left = (view.tx + (cont ? b.x + 8 : b.x + b.w / 2) * view.k - (cont ? 0 : w / 2)) + 'px';
  inp.style.top = (view.ty + (cont ? b.y : b.y + b.h / 2) * view.k - 15) + 'px';
  inp.style.textAlign = cont ? 'left' : 'center';
  inp.value = n.name; inp.style.display = 'block'; inp.dataset.id = id;
  inp.focus({ preventScroll: true }); if (selectAll) inp.select();
}
$('#rename').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') { e.target.dataset.id = ''; e.target.blur(); } e.stopPropagation(); });
$('#rename').addEventListener('blur', e => {
  const inp = e.target, n = inp.dataset.id && byId(inp.dataset.id); inp.style.display = 'none';
  if (n && inp.value.trim() && inp.value !== n.name) mutate(() => { n.name = inp.value.trim(); });
});

/* ------------------------------------------------------------------ view ops */
function stageRect() { return svg.getBoundingClientRect(); }
function toWorld(cx, cy) { const r = stageRect(); return { x: (cx - r.left - view.tx) / view.k, y: (cy - r.top - view.ty) / view.k }; }
function zoomAt(sx, sy, f) {
  glideId++;
  const k2 = Math.min(4, Math.max(.12, view.k * f)); const r = k2 / view.k;
  view.tx = sx - (sx - view.tx) * r; view.ty = sy - (sy - view.ty) * r; view.k = k2; applyTransform();
}
function zoomCenter(f) { const r = stageRect(); zoomAt(r.width / 2, r.height / 2, f); }
function insets() {
  return { l: 16, r: innerWidth > 640 && appEl.classList.contains('show-right') ? 332 : 16, t: innerWidth <= 640 ? 76 : innerWidth <= 760 ? 124 : 76, b: EDIT ? 80 : 24 };
}
function fitView() {
  glideId++;
  const ns = doc.nodes.filter(n => !isHidden(n)); const r = stageRect(), m = insets();
  const aw = Math.max(120, r.width - m.l - m.r), ah = Math.max(120, r.height - m.t - m.b);
  const bs = ns.map(box).concat(diagramInkBoxes());
  if (!bs.length || !r.width) { view.tx = m.l + aw / 2; view.ty = m.t + ah / 2; view.k = 1; applyTransform(); return; }
  const x0 = Math.min(...bs.map(b => b.x)) - 30, y0 = Math.min(...bs.map(b => b.y)) - 40;
  const x1 = Math.max(...bs.map(b => b.x + b.w)) + 30, y1 = Math.max(...bs.map(b => b.y + b.h)) + 30;
  view.k = Math.min(1.4, aw / (x1 - x0), ah / (y1 - y0));
  view.tx = m.l + (aw - (x1 - x0) * view.k) / 2 - x0 * view.k;
  view.ty = m.t + (ah - (y1 - y0) * view.k) / 2 - y0 * view.k;
  applyTransform();
}

