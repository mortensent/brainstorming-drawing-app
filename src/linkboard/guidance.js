/* ------------------------------------------------------------------ guidance
   Small answers to what a person just did: what a selection touches, room for Details, what a
   delete took with it, what an undo brought back, and how to begin on an empty drawing. */

/* ---- everything a selection is not connected to steps back */
function selectionReach() {
  if (exporting || view.traced || view.sel.size !== 1 || drag?.moved || view.tool !== 'select') return null;
  const id = [...view.sel][0], e = edgeById(id); if (!e && !byId(id)) return null;
  const own = new Set(e ? [] : [id, ...descendants(id).map(d => d.id)]), edges = e ? [e] : doc.edges.filter(x => endNodes(x).some(n => own.has(n)));
  if (!edges.length) return null;
  const nodes = new Set([...own, ...edges.flatMap(endNodes)]);
  for (const n of [...nodes]) { const b = byId(n); if (b) { nodes.add(visibleId(n)); ancestors(b).forEach(a => nodes.add(a.id)); } }
  return { key: id, nodes, edges: new Set(edges.map(x => x.id)) };
}

/* ---- what the bar beside the selection should keep off */
const screenRect = el => el?.getBoundingClientRect();
function wireSpots(id, into) {
  for (const p of layer.querySelectorAll(`.edge[data-edge="${CSS.escape(id)}"] .line`)) {
    const m = p.getScreenCTM(), n = p.getTotalLength(), step = Math.max(14 / m.a, n / 80);
    for (let i = 0; i <= n; i += step) { const q = p.getPointAtLength(i), x = q.x * m.a + m.e, y = q.y * m.d + m.f; into.push({ left: x - 7, right: x + 7, top: y - 7, bottom: y + 7 }); }
  }
}
function selectionAround() {
  const ids = [...view.sel], hard = [], soft = [], e = ids.length === 1 && edgeById(ids[0]), own = [];
  const body = id => screenRect(layer.querySelector(`[data-node="${CSS.escape(id)}"] .body`));
  if (e) { wireSpots(e.id, own); hard.push(...own); for (const n of endNodes(e)) { const r = body(visibleId(n)); if (r) hard.push(r); } }
  else for (const x of doc.edges.filter(x => endNodes(x).some(n => ids.includes(n))).slice(0, 24)) { wireSpots(x.id, soft); const l = screenRect(layer.querySelector(`[data-pill="${CSS.escape(x.id)}"]`)); if (l) hard.push(l); }
  for (const g of layer.querySelectorAll('.node:not(.container)')) if (!ids.includes(g.dataset.node)) soft.push(screenRect(g.querySelector('.body')));
  layer.querySelectorAll('[data-pill],.node .tab').forEach(p => soft.push(screenRect(p)));
  for (const id of ids) { const r = screenRect(layer.querySelector(`[data-node="${CSS.escape(id)}"] .selbox`)); if (r) own.push(r); }
  if (!own.length) return { hard, soft };
  return { hard, soft, rect: { left: Math.min(...own.map(r => r.left)), top: Math.min(...own.map(r => r.top)), right: Math.max(...own.map(r => r.right)), bottom: Math.max(...own.map(r => r.bottom)) } };
}

/* ---- moving the view */
const calmMotion = matchMedia('(prefers-reduced-motion:reduce)');
let glideId = 0;
function glideTo(to, ms = 240) {
  const from = { tx: view.tx, ty: view.ty, k: view.k }, t0 = performance.now(), run = ++glideId;
  const step = t => {
    if (run !== glideId || drag || pinch) return;
    const p = calmMotion.matches ? 1 : Math.min(1, Math.max(0, (t - t0) / ms)), q = 1 - (1 - p) ** 3;
    for (const k in from) view[k] = from[k] + (to[k] - from[k]) * q;
    applyTransform(); if (p < 1) requestAnimationFrame(step);
  };
  step(t0 + (calmMotion.matches ? ms : 1));
}
const viewNow = () => ({ tx: view.tx, ty: view.ty, k: view.k });
/* Details opens on the right. A drawing that was all in view is refitted beside it; one that is
   zoomed in only slides until the selected box is clear. Closing Details puts the view back,
   unless it has been moved since. */
let roomMade = null;
function makeRoom() {
  if (!doc || Phone.on || roomMade) return;
  const edge = $('#right').offsetLeft, r = stageRect(), from = viewNow(), all = doc.nodes.filter(n => !isHidden(n)).map(box);
  if (!all.length) return;
  const x0 = Math.min(...all.map(b => b.x)) * view.k + view.tx, x1 = Math.max(...all.map(b => b.x + b.w)) * view.k + view.tx, y0 = Math.min(...all.map(b => b.y)) * view.k + view.ty, y1 = Math.max(...all.map(b => b.y + b.h)) * view.k + view.ty;
  if (r.left + x1 <= edge - 12) return;
  let to;
  if (x0 >= -4 && y0 >= 0 && x1 <= r.width + 4 && y1 <= r.height) { fitView(); to = viewNow(); Object.assign(view, from); applyTransform(); if (to.k > from.k) to = null; }
  if (!to) {
    const g = [...view.sel].map(id => screenRect(layer.querySelector(`[data-node="${CSS.escape(id)}"],.edge[data-edge="${CSS.escape(id)}"]`))).filter(Boolean)[0], dx = g ? edge - 24 - g.right : 0;
    if (dx >= 0) return;
    to = { ...from, tx: from.tx + Math.max(dx, Math.min(0, r.left + 16 - g.left)) };
  }
  roomMade = { from, to }; glideTo(to);
}
function giveRoomBack() {
  const was = roomMade; roomMade = null;
  if (was && Math.abs(view.k - was.to.k) < .001 && Math.hypot(view.tx - was.to.tx, view.ty - was.to.ty) < 2) glideTo(was.from);
}
/* A box renamed near the edge comes into view, so the page never has to scroll to its field. */
function bringIntoView(b) {
  if (Phone.on) return;
  const r = stageRect(), m = insets(), x = view.tx + b.x * view.k, y = view.ty + b.y * view.k, w = b.w * view.k, h = b.h * view.k;
  if (w > r.width - m.l - m.r || h > r.height - m.t - m.b) return;
  const dx = Math.max(m.l + 4 - x, 0) || Math.min(r.width - m.r - 4 - x - w, 0), dy = Math.max(m.t - y, 0) || Math.min(r.height - m.b - 10 - y - h, 0);
  if (dx || dy) { view.tx += dx; view.ty += dy; applyTransform(); }
}

/* ---- say what went and show what came back */
const countOf = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
function describeDelete(nodes, before, word) {
  const gone = nodes.filter(n => !byId(n.id)), roots = gone.filter(n => !gone.some(g => g.id === n.parent)), wires = before.edges - doc.edges.length, areas = before.zones - doc.zones.length, types = before.tags - doc.tags.length, parts = [];
  if (roots.length === 1) parts.push(`“${roots[0].name}”`); else if (roots.length) parts.push(countOf(roots.length, 'box', 'boxes'));
  if (gone.length > roots.length) parts.push(`${gone.length - roots.length} inside`);
  if (wires) parts.push(countOf(wires, 'connection'));
  if (areas) parts.push(countOf(areas, 'routing area'));
  if (types) parts.push(countOf(types, 'connection type'));
  return parts.length ? word + ' ' + (parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts.at(-1) : parts[0]) : '';
}
const docItems = () => new Map([...doc.nodes, ...doc.edges].map(x => [x.id, JSON.stringify(x)]));
/* Flashes what an undo or redo changed. A message appears when something came, went or is off screen. */
function showChanges(was, word) {
  const now = [...doc.nodes, ...doc.edges], hit = now.filter(x => was.get(x.id) !== JSON.stringify(x)), gone = [...was.keys()].filter(id => !now.some(x => x.id === id)), back = hit.filter(x => !was.has(x.id));
  let away = 0;
  for (const x of hit) {
    const g = layer.querySelector(`[data-node="${CSS.escape(x.id)}"],.edge[data-edge="${CSS.escape(x.id)}"]`), shape = g?.querySelector('.shape,.line'); if (!shape) continue;
    const r = g.getBoundingClientRect(); if (r.right < 0 || r.bottom < 0 || r.left > innerWidth || r.top > innerHeight) away++;
    const f = shape.cloneNode(true); f.setAttribute('class', 'undo-flash'); for (const a of ['style', 'marker-start', 'marker-end']) f.removeAttribute(a);
    g.append(f); f.addEventListener('animationend', () => f.remove());
  }
  const name = list => { const n = list.filter(x => byId(x.id)); return n.length === 1 ? `“${n[0].name}”` : n.length ? countOf(n.length, 'box', 'boxes') : countOf(list.length, 'connection'); };
  if (back.length) toast(`${word}: ${name(back)} ${back.filter(x => byId(x.id)).length > 1 ? 'are' : 'is'} back`);
  else if (gone.length) toast(`${word}: ${countOf(gone.length, 'item')} removed`);
  else if (away) toast(`${word}: ${name(hit)} changed, off screen`);
}

/* ---- an empty drawing says how to begin */
const START = [['insert', '<rect x="2.5" y="4" width="11" height="8" rx="2"/><path d="M8 6.2v3.6M6.2 8h3.6"/>', 'Add a box', 'Shapes, parts, inputs and logic'], ['menu-import', '<path d="M8 2.5v7M5 6.8 8 9.8l3-3M2.5 13h11"/>', 'Import a design', 'Altium release, KiCad or Mermaid'],
  ['menu-examples', '<rect x="2.5" y="2.5" width="5" height="4" rx="1"/><rect x="8.5" y="9.5" width="5" height="4" rx="1"/><path d="M5 6.5v5h3.5"/>', 'Start from an example', 'Dice, battery life, boards and plans'], ['draw-ink', '<path d="m3 13 1-4 7-7 3 3-7 7z"/>', 'Sketch it by hand', 'Turn pen strokes into boxes']];
function renderStart() {
  let el = $('#start-card'); const on = EDIT && !doc.nodes.length && !doc.edges.length && !doc.diagramInk?.length && view.tool === 'select';
  if (!on) { el?.remove(); return; }
  if (el) return;
  el = document.createElement('section'); el.id = 'start-card'; el.setAttribute('aria-label', 'Start a drawing');
  el.innerHTML = `<h2>Start a drawing</h2><p>${matchMedia('(pointer:coarse)').matches ? 'Or double-tap' : 'Or double-click'} anywhere to add a box.</p><div>${START.map(([cmd, icon, label, more]) => `<button type="button" data-start="${cmd}"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${icon}</svg><span>${label}<small>${more}</small></span></button>`).join('')}</div>`;
  el.onclick = e => { const b = e.target.closest('[data-start]'); if (b) { e.stopPropagation(); command(b.dataset.start, b); } };
  $('#stage').append(el);
}
