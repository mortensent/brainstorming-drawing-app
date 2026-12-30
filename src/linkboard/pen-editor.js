/* ------------------------------------------------------------------ pen mode
   With a pen, fingers pan and zoom and the pen edits. A pen tap selects and the pen drags only
   selected boxes. Anywhere else, including on an unselected box, the pen draws a gesture: a line from a box to a box wires them (an arrowhead in the stroke sets direction), a
   line from a box onto a wire branches it, a scribble deletes, a loop around boxes selects them,
   a closed shape on empty canvas adds a box, also when it is drawn in several strokes, and a V at a wire's end sets its arrow. The side
   button opens the menu on a tap, lassoes on a drag, and moves selected boxes at quarter speed. */
const PEN_KEY = 'linkboard.penMode';
let penPref = ls.get(PEN_KEY) || 'auto', penActive = penPref === 'on', inkPanelOpen = false;
let penEdgeArrow = null, barrelAt = 0;   // barrelAt: the browser's own context menu after a side-button contact is ignored
const penOn = () => EDIT && penActive;

function setPenMode(on, quiet) {
  penActive = on; penPref = on ? 'on' : 'off'; ls.set(PEN_KEY, penPref);
  showPenMode(); syncNativePen();
  if (!quiet) toast(on ? 'Pen mode on: fingers pan and zoom, the pen edits and draws gestures' : 'Pen mode off: the pen works like a finger');
}
function showPenMode() {
  const b = $('[data-cmd=menu-pen]'); if (!b) return;
  b.classList.toggle('on', penOn()); b.setAttribute('aria-pressed', String(penOn()));
  appEl.classList.toggle('pen-mode', penOn());
}
/* The first pen contact turns pen mode on, unless it was turned off. */
function penNoticed() {
  if (!EDIT || penActive || penPref === 'off') return;
  penActive = true; penPref = 'on'; ls.set(PEN_KEY, 'on');
  showPenMode(); syncNativePen();
  toast('Pen detected. Pen mode is on: fingers pan, the pen edits. Tap Pen to turn it off.');
}
/* Android: side-button contacts never reach the WebView, so the app routes them here. */
function syncNativePen() {
  const p = nativeApp && window.Capacitor?.Plugins?.NotesPen; if (!p) return;
  const mode = inkPanelOpen ? 'notes' : penOn() ? 'editor' : 'off';
  p.setEnabled({ enabled: mode !== 'off', mode }).catch(() => {});
}
/* Hovering pen: outline what a tap would pick, beside the tooltip. */
let penHoverEl = null;
function penHover(el) {
  const t = el?.closest('[data-node],[data-edge],[data-pill]') || null;
  if (t === penHoverEl) return;
  penHoverEl?.classList.remove('pen-hover'); penHoverEl = t; t?.classList.add('pen-hover');
}
let barrelOutside = null;
window.addEventListener('linkboard-barrel-contact', ({ detail: { phase, x, y } }) => {
  const cx = x * innerWidth, cy = y * innerHeight;
  const type = { down: 'pointerdown', move: 'pointermove', up: 'pointerup', cancel: 'pointercancel' }[phase]; if (!type) return;
  let target = svg;
  if (phase === 'down') {
    target = document.elementFromPoint(cx, cy);
    barrelOutside = target && !svg.contains(target) ? target : null;
    if (!target || barrelOutside) return;
  } else if (barrelOutside) {
    // A side-button tap on a menu, panel or dialog clicks it.
    if (phase === 'up' && document.elementFromPoint(cx, cy) === barrelOutside) barrelOutside.click();
    if (phase === 'up' || phase === 'cancel') barrelOutside = null;
    return;
  }
  target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7071, pointerType: 'pen', isPrimary: true,
    clientX: cx, clientY: cy, button: phase === 'down' || phase === 'up' ? 2 : -1, buttons: phase === 'up' || phase === 'cancel' ? 0 : 2, pressure: .5 }));
});

function barrelDown(e) {
  hideTip(); closeMenu(); clearTimeout(lpT); barrelAt = Date.now();
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: 'pen' });
  try { svg.setPointerCapture(e.pointerId); } catch (_) {}
  const w = toWorld(e.clientX, e.clientY), nd = e.target.closest?.('[data-node]');
  const st = { sx: e.clientX, sy: e.clientY, w, moved: false, shift: false, pt: 'pen', barrel: true };
  if (EDIT && nd && view.sel.has(nd.dataset.node) && !view.exploded) drag = { type: 'node', id: nd.dataset.node, fine: .25, ...st };
  else drag = { type: 'barrel', pts: [[w.x, w.y]], ...st };
}
function barrelTap(e) {
  barrelAt = Date.now();
  const target = document.elementFromPoint(e.clientX, e.clientY) || svg;
  canvasMenu({ target: svg.contains(target) ? target : svg, clientX: e.clientX, clientY: e.clientY });
}
function drawPenTrail(d) {
  const k = view.k, pts = d.pts.map(p => r1(p[0]) + ',' + r1(p[1])).join(' ');
  overlay.innerHTML = `<polyline class="pen-trail${d.type === 'barrel' ? ' lasso' : ''}" points="${pts}" style="stroke-width:${r1(2.2 / k)}"/>`;
}
const visibleBoxes = () => doc.nodes.filter(n => !isHidden(n) && !(view.drillId && !inDrillScope(n))).map(n => ({ ...box(n), id: n.id }));
/* A loop drawn with the plain pen selects a box only when most of it is inside. Otherwise the loop
   is a new shape that overlaps the box, as in a Venn diagram. */
const mostlyInside = (b, poly) => { let hits = 0; for (let i = 0; i < 25; i++) if (SmartGeometry.insidePoly([b.x + b.w * (.1 + .2 * (i % 5)), b.y + b.h * (.1 + .2 * Math.floor(i / 5))], poly)) hits++; return hits >= 18; };
function lassoSelect(poly, add, whole) {
  if (poly.length < 3) { render(); return 0; }
  const ids = visibleBoxes().filter(b => whole ? mostlyInside(b, poly) : SmartGeometry.insidePoly([b.x + b.w / 2, b.y + b.h / 2], poly)).map(b => b.id);
  view.sel = new Set([...(add ? view.sel : []), ...ids]);
  render();
  if (ids.length) toast(`Selected ${ids.length} box${ids.length > 1 ? 'es' : ''} · side-button tap for actions`);
  return ids.length;
}
function routePolylines() {
  const out = [];
  for (const [id, it] of lastRoutes) {
    if (!edgeById(id)) continue;
    for (const p of it.result?.paths || []) if (p.pts?.length > 1) out.push({ id, pts: p.pts });
  }
  return out;
}
function nearRoute(pt, pts, tol) {
  for (let i = 1; i < pts.length; i++) if (SmartGeometry.segment(pt, [pts[i - 1].x, pts[i - 1].y], [pts[i].x, pts[i].y]) < tol) return true;
  return false;
}
function edgeAt(pt, tol) {
  let best = null, bd = tol;
  for (const r of routePolylines()) for (let i = 1; i < r.pts.length; i++) {
    const d = SmartGeometry.segment(pt, [r.pts[i - 1].x, r.pts[i - 1].y], [r.pts[i].x, r.pts[i].y]);
    if (d < bd) { bd = d; best = r.id; }
  }
  return best;
}
/* Everything a scribble mostly covers: the innermost boxes, and wires it runs along. */
function scribbleTargets(pts) {
  const tol = 10 / view.k, need = Math.max(3, pts.length * .3);
  const inBox = n => { const b = box(n); return pts.filter(([x, y]) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h).length >= need; };
  const nodes = doc.nodes.filter(n => !isHidden(n) && inBox(n));
  const ids = nodes.filter(n => !nodes.some(o => o !== n && ancestors(o).includes(n))).map(n => n.id);
  const edges = new Set();
  for (const r of routePolylines()) if (pts.filter(p => nearRoute(p, r.pts, tol)).length >= need) edges.add(r.id);
  return [...ids, ...edges];
}
function scribbleOut(pts) {
  const ids = scribbleTargets(pts);
  if (!ids.length) { toast('Scribble over a box or wire to delete it'); render(); return; }
  view.sel = new Set(ids); deleteSel();
  toast(`Scribbled out ${ids.length} item${ids.length > 1 ? 's' : ''} · Ctrl+Z or Undo restores`);
}
/* A scribble that starts on a box drags it while scribbling. Put it back, then delete it. */
function scribbledNode(d) {
  if (!d.trace || SmartGeometry.gesture(d.trace, view.k)?.kind !== 'scribble') return false;
  for (const it of d.items) { it.n.x = it.x0; it.n.y = it.y0; }
  for (const x of d.wpItems) { x.e.waypoints = x.wps; if (x.path) x.e.path = { ...x.e.path, pts: x.path }; if (x.hub) x.e.hub = x.hub; if (x.bus) { const { H, ...bus } = x.bus; x.e.bus = bus; } }
  undoStack.pop();   // the move's own undo entry; deleting records one
  view.sel = new Set([d.id]); deleteSel();
  toast('Scribbled out 1 item · Ctrl+Z or Undo restores');
  return true;
}
function boxFromShape(pts) {
  const s = SmartGeometry.classify(pts, view.k, 24); if (!s) return false;
  placeBox({ x: s.x + s.w / 2, y: s.y + s.h / 2 }, s.shape, { part: null });
  const n = byId([...view.sel][0]);
  if (n && n.name === 'New box') {
    n.w = Math.max(48, snap(s.w)); n.h = Math.max(s.w === s.h ? 48 : 32, snap(s.h));
    n.x = snap(s.x + s.w / 2 - n.w / 2); n.y = snap(s.y + s.h / 2 - n.h / 2);
    if (n.parent) growToFit(n);
    changed(); inlineRename(n.id, true);
  }
  return true;
}
/* A V drawn at a wire's end points the arrow there. */
function arrowFromVee(g) {
  const tol = 28 / view.k;
  let best = null, bd = tol;
  for (const [id, it] of lastRoutes) {
    const e = edgeById(id), p = it.result?.paths?.[0]?.pts;
    if (!e || !p || p.length < 2 || routeOf(e) === 'bus' || e.taps?.length) continue;
    for (const [end, q] of [['to', p.at(-1)], ['from', p[0]]]) {
      const d = Math.hypot(q.x - g.tip[0], q.y - g.tip[1]);
      if (d < bd) { bd = d; best = { e, end }; }
    }
  }
  if (!best) return false;
  const { e, end } = best;
  if (end === 'to' && e.arrow !== 'none') { toast('That end already has an arrow'); render(); return true; }
  mutate(() => {
    if (end === 'to') e.arrow = 'end';
    else if (e.arrow === 'none') { const [a, b, ...r] = endsOf(e); setEnds(e, [b, a, ...r]); e.arrow = 'end'; }
    else e.arrow = 'both';
  });
  toast(e.arrow === 'both' ? 'Arrows at both ends' : 'Arrow added');
  return true;
}
function wireFromLine(l, e) {
  if (!l) return false;
  const unit = 1 / view.k, boxes = visibleBoxes();
  const from = SmartGeometry.attach(l.a, boxes, 40 * unit, unit);
  if (!from) return false;
  const rest = boxes.filter(b => b.id !== from.id);
  let to = SmartGeometry.attach(l.b, rest, 40 * unit, unit);
  if (!to) {
    const onWire = edgeAt(l.b, 12 * unit);
    if (onWire) { addTap(onWire, from.id); return true; }
    if (l.len > 45 * unit) to = SmartGeometry.attach(l.b, rest, 90 * unit, unit);
  }
  if (!to) return false;
  const [a, b] = l.start && !l.end ? [to, from] : [from, to];
  penEdgeArrow = { arrow: l.start && l.end ? 'both' : l.start || l.end || (byId(a.id)?.logic && byId(b.id)?.logic) ? 'end' : 'none', until: Date.now() + 20000 };
  createEdge(a.id, b.id, { x: e.clientX, y: e.clientY });
  return true;
}
function takePenEdgeArrow() {
  const p = penEdgeArrow; penEdgeArrow = null;
  return p && Date.now() < p.until ? p.arrow : null;
}
/* Strokes that mean nothing by themselves wait a moment, in case more strokes close them into a shape. */
const PEN_WAIT = 2000;
let penWaiting = [], penWaitTimer = null;
function showPenWaiting() {
  $('#pen-ink').innerHTML = penWaiting.map(w => `<polyline class="pen-trail waiting" points="${w.pts.map(p => r1(p[0]) + ',' + r1(p[1])).join(' ')}" style="stroke-width:${r1(2.2 / view.k)}"/>`).join('');
}
function dropPenWaiting() { clearTimeout(penWaitTimer); penWaiting = []; showPenWaiting(); }
function waitForMore(pts, hint) {
  penWaiting.push({ pts, hint }); if (penWaiting.length > 8) penWaiting.shift();
  showPenWaiting(); penWaitAgain();
}
function penWaitAgain() {
  clearTimeout(penWaitTimer);
  penWaitTimer = setTimeout(() => {
    if (drag?.pt === 'pen') { penWaitAgain(); return; }   // still drawing the next stroke
    const hint = penWaiting.at(-1)?.hint;
    dropPenWaiting(); if (hint) toast(hint);
  }, PEN_WAIT);
}
function closeWithWaiting(pts) {
  if (!penWaiting.length) return false;
  const hit = SmartGeometry.closeShape([...penWaiting.map(w => w.pts), pts], view.k);
  if (!hit) return false;
  dropPenWaiting();
  return !!lassoSelect(hit.path, false, true) || boxFromShape(hit.path);
}
function penGesture(d, e) {
  if (closeWithWaiting(d.pts)) return;
  const g = SmartGeometry.gesture(d.pts, view.k);
  if (!g) {   // too bent for a wire, such as three sides of a box
    const xs = d.pts.map(p => p[0]), ys = d.pts.map(p => p[1]);
    if (Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * view.k > 12) waitForMore(d.pts);
    render(); return;
  }
  if (g.kind === 'scribble') { scribbleOut(d.pts); return; }
  if (g.kind === 'loop') {
    if (lassoSelect(g.poly, false, true)) return;
    if (boxFromShape(d.pts)) return;
    toast('Loop around boxes to select them, or draw a closed shape, such as a circle or rectangle, to add a box');
    return;
  }
  if (g.kind === 'vee' && arrowFromVee(g)) return;
  const line = g.kind === 'vee' ? g.line : g;
  if (wireFromLine(line, e)) return;
  const fromBox = line && SmartGeometry.attach(line.a, visibleBoxes(), 40 / view.k, 1 / view.k);
  waitForMore(d.pts, fromBox ? 'End the line on or next to another box' : 'Pen gestures: line between boxes, scribble to delete, loop to select');
  render();
}
