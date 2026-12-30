/* ------------------------------------------------------------------ pointer interaction */
/* Stylus: a palm resting on the screen while the pen is in use is ignored; the barrel button
   right-clicks; the eraser end deletes what it touches; a long press opens the context menu. */
let penSeen = 0, lpT = null, lpFired = 0;
svg.addEventListener('pointerdown', e => {
  if (e.pointerType === 'pen') {
    penSeen = Date.now(); penNoticed();
    for (const [id, p] of pointers) if (p.t === 'touch') pointers.delete(id);
    if (pinch) pinch = null; if (drag?.pt === 'touch') drag = null;
    if (e.button === 5 || (e.buttons & 32)) { eraseAt(e); return; }
    if (e.button === 2 || (e.buttons & 2)) { if (pointers.size || drag) return; barrelDown(e); return; }
  }
  if (e.pointerType === 'touch' && (Date.now() - penSeen < 800 || drag?.pt === 'pen')) return;
  if (pointers.size >= 2) return;
  if (e.button === 2) return;
  hideTip(); closeMenu();
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.pointerType });
  clearTimeout(lpT);
  if (e.pointerType !== 'mouse') { const ev = { target: e.target, clientX: e.clientX, clientY: e.clientY }; lpT = setTimeout(() => { if (drag && !drag.moved && pointers.size === 1) { drag = null; overlay.innerHTML = ''; lpFired = Date.now(); canvasMenu(ev); } }, 550); }
  try { svg.setPointerCapture(e.pointerId); } catch (_) {}
  if (pointers.size === 2) { startPinch(); drag = null; return; }
  const t = e.target, w = toWorld(e.clientX, e.clientY);
  const st = { sx: e.clientX, sy: e.clientY, w, moved: false, shift: e.shiftKey || e.metaKey || e.ctrlKey, pt: e.pointerType };
  const ann = t.closest('[data-ann-target]'); if (ann) { view.sel = new Set([ann.dataset.annTarget]); render(); showPanel('right'); return; }
  const c = t.closest('[data-collapse]'); if (c) { drag = { type: 'tap-collapse', id: c.dataset.collapse, ...st }; return; }
  const sfl = t.closest('[data-sigflag]'); if (sfl) { drag = { type: 'tap-sigflag', id: sfl.dataset.sigflag, ...st }; return; }
  const sgl = t.closest('[data-sig]'); if (sgl) { drag = { type: 'tap-sig', id: sgl.dataset.sig, ...st }; return; }
  const vn = t.closest('[data-venn-name]'); if (vn && EDIT) { drag = { type: 'tap-venn', id: vn.dataset.vennName, ...st }; return; }
  const pill = t.closest('[data-pill]'); if (pill) { drag = { type: 'tap-pill', id: pill.dataset.pill, ...st }; return; }
  const agg = t.closest('[data-agg]'); if (agg) { drag = { type: 'tap-agg', id: agg.dataset.agg, ...st }; return; }
  if (EDIT) {
    const bp = t.closest('[data-busplus]'); if (bp) { const [eid, sg, al] = bp.dataset.busplus.split(':'); drag = { type: 'busplus', id: bp.dataset.busplus, eid, sg: +sg, along: +al, ...st }; return; }
    const be = t.closest('[data-busend]'); if (be) { const [eid, k] = be.dataset.busend.split(':'); drag = { type: 'busend', id: be.dataset.busend, eid, k, ...st }; return; }
    const spn = t.closest('[data-spine]'); if (spn && view.sel.has(spn.dataset.spine) && view.tool === 'select') { drag = { type: 'busmove', id: 'm' + spn.dataset.spine, eid: spn.dataset.spine, ...st }; return; }
    if (view.tool === 'busline' && !t.closest('[data-node]')) { drag = { type: 'busdraw', ...st }; return; }
    const sg = t.closest('[data-seg]'); if (sg) { const [eid, i] = sg.dataset.seg.split(':'); drag = { type: 'seg', id: sg.dataset.seg, eid, i: +i, ...st }; return; }
    const jn = t.closest('[data-junction]'); if (jn) { drag = { type: 'junction', id: 'j' + jn.dataset.junction, eid: jn.dataset.junction, ...st }; return; }
    const zr = t.closest('[data-zresize]'); if (zr) { const z = zoneById(zr.dataset.zresize); drag = { type: 'zresize', id: z.id, z0: { ...z }, ...st }; return; }
    const wp = t.closest('[data-wp]'); if (wp) { const [eid, i] = wp.dataset.wp.split(':'); drag = { type: 'wp', id: wp.dataset.wp, eid, i: +i, ...st }; return; }
    const wa = t.closest('[data-wpadd]'); if (wa) { const [eid, k] = wa.dataset.wpadd.split(':'); drag = { type: 'wpadd', id: wa.dataset.wpadd, eid, i: +k, ...st }; return; }
  }
  if (EDIT) {
    const pp = t.closest('[data-port-node]'); if (pp && EDIT) { drag = { type: 'connect', from: pp.dataset.portNode, fromPort: pp.dataset.portId, ...st }; return; }
    const hd = t.closest('[data-handle]') || nearHandle(e); if (hd) { drag = { type: 'connect', from: hd.dataset.handle, ...st }; return; }
    const rz = t.closest('[data-resize]'); if (rz) { const [rid, corner = 'se'] = rz.dataset.resize.split(':'), n = byId(rid); if (n) { drag = { type: 'resize', id: n.id, corner, x0: n.x, y0: n.y, w0: n.w, h0: n.h, ...st }; return; } }
  }
  const ed = t.closest('[data-edge]'); if (ed) { drag = { type: 'tap-edge', id: ed.dataset.edge, ...st }; return; }
  const nd = t.closest('[data-node]');
  if (nd) {
    const id = nd.dataset.node;
    if (EDIT && view.tool === 'connect') { drag = { type: 'connect', from: id, tapNode: id, ...st }; return; }
    if (EDIT && view.tool === 'box') { drag = { type: 'place', ...st }; return; }
    drag = { type: 'node', id, ...st }; return;
  }
  if (EDIT && view.tool === 'zone') { drag = { type: 'zone-new', ...st }; return; }
  if (EDIT && view.tool === 'busline') { drag = { type: 'busdraw', ...st }; return; }
  const zn = EDIT && t.closest('[data-zone]'); if (zn) { const z = zoneById(zn.dataset.zone); drag = { type: 'zone', id: z.id, z0: { ...z }, ...st }; return; }
  drag = { type: EDIT && view.tool === 'box' ? 'place' : 'pan', tx0: view.tx, ty0: view.ty, ...st };
});
svg.addEventListener('pointermove', e => {
  if (e.pointerType === 'pen') penSeen = Date.now();
  // A rejected palm can still send moves, up and cancel on the SVG.
  if (!pointers.has(e.pointerId)) {
    if (!drag && !pinch && e.pointerType !== 'touch') { updateHover(e); const at = nearHandle(e); layer.querySelectorAll('.handle.near').forEach(h => { if (h !== at) h.classList.remove('near'); }); at?.classList.add('near'); }
    return;
  }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.pointerType });
  if (pinch) { updatePinch(); return; }
  if (!drag) { if (e.pointerType !== 'touch') updateHover(e); return; }
  const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
  if (!drag.moved && Math.hypot(dx, dy) < (drag.pt === 'touch' ? 8 : drag.pt === 'pen' ? 6 : 4)) return;
  const first = !drag.moved; drag.moved = true; clearTimeout(lpT);
  let w = toWorld(e.clientX, e.clientY);
  if (drag.fine) w = { x: drag.w.x + (w.x - drag.w.x) * drag.fine, y: drag.w.y + (w.y - drag.w.y) * drag.fine };
  // Pen mode: fingers only pan; the pen draws gestures where it would have panned.
  if (penOn() && drag.pt === 'touch' && drag.type !== 'pan') drag = { ...drag, type: 'pan', tx0: view.tx - dx, ty0: view.ty - dy };
  // The pen moves only boxes that are already selected, so lines, loops and scribbles can start on a box.
  else if (penOn() && drag.pt === 'pen' && !drag.barrel && (['pan', 'tap-edge', 'tap-pill', 'tap-agg', 'tap-venn', 'place'].includes(drag.type) || (drag.type === 'node' && !view.sel.has(drag.id) && !view.exploded))) drag = { ...drag, type: 'gesture', pts: [[drag.w.x, drag.w.y]] };
  else if (['tap-edge', 'tap-pill', 'tap-agg', 'tap-collapse', 'tap-venn', 'place'].includes(drag.type) || (drag.type === 'node' && (!EDIT || view.exploded))) {
    drag = { ...drag, type: 'pan', tx0: view.tx - dx, ty0: view.ty - dy };
  }
  switch (drag.type) {
    case 'gesture': case 'barrel': drag.pts.push([w.x, w.y]); drawPenTrail(drag); break;
    case 'pan': view.tx = drag.tx0 + dx; view.ty = drag.ty0 + dy; svg.classList.add('panning'); applyTransform(); break;
    case 'node': {
      if (first) { beginMove(drag); prepSnap(drag); }
      if (drag.pt === 'pen' && penOn() && !drag.fine) (drag.trace ||= [[drag.w.x, drag.w.y]]).push([w.x, w.y]);
      const raw = { x: w.x - drag.w.x, y: w.y - drag.w.y };
      let ddx = snap(raw.x), ddy = snap(raw.y); drag.guides = [];
      if (!e.altKey) { const sn = snapMove(drag, raw); ddx = sn.x; ddy = sn.y; drag.guides = sn.guides; }
      for (const it of drag.items) { it.n.x = it.x0 + ddx; it.n.y = it.y0 + ddy; }
      const pb = box(drag.primary);
      const cand = [...doc.nodes].filter(n => !drag.moveSet.has(n.id) && !isHidden(n) && !n.collapsed && !inVenn(n)).filter(n => { const b = box(n); return pb.x >= b.x && pb.y >= b.y && pb.x + pb.w <= b.x + b.w && pb.y + pb.h <= b.y + b.h; });
      cand.sort((a, b) => depth(b) - depth(a) || box(a).w * box(a).h - box(b).w * box(b).h);
      drag.target = cand[0]?.id || null;
      dropTarget = drag.target !== (drag.primary.parent || null) ? drag.target : null;
      const sh = p => ({ x: p.x + ddx, y: p.y + ddy });
      for (const x of drag.wpItems) { x.e.waypoints = x.wps.map(sh); if (x.path) x.e.path = { ...x.e.path, pts: x.path.map(sh) }; if (x.hub) x.e.hub = sh(x.hub);
        if (x.bus) { const B = x.bus, dp = B.H ? ddy : ddx, da = B.H ? ddx : ddy, mv = (v, d) => v == null ? v : v + d; x.e.bus = { ...x.e.bus, pos: mv(B.pos, dp), a: mv(B.a, da), b: mv(B.b, da) }; } }
      scheduleCanvas(); break;
    }
    case 'wpadd': {
      const ed = edgeById(drag.eid); pushUndo(); lastKey = null;
      ed.waypoints = ed.waypoints || []; ed.waypoints.splice(drag.i, 0, { x: snap(w.x), y: snap(w.y) });
      drag.type = 'wp'; scheduleCanvas(); break;
    }
    case 'wp': {
      const ed = edgeById(drag.eid); if (first) { pushUndo(); lastKey = null; }
      ed.waypoints[drag.i] = { x: snap(w.x), y: snap(w.y) }; scheduleCanvas(); break;
    }
    case 'seg': {
      const ed = edgeById(drag.eid), it = lastRoutes.get(drag.eid);
      if (first) { if (!it?.result) break; pushUndo(); lastKey = null; drag.base = it.result.paths[0].pts.map(p => ({ ...p })); drag.sides = [it.ends[0].side, it.ends[1].side]; }
      if (!drag.base) break;
      const sa = drag.base[drag.i], sb = drag.base[drag.i + 1], vertRun = Math.abs(sa.x - sb.x) < .5;
      const sr = e.altKey ? { v: null, guides: [] } : snapRun(drag, (vertRun ? sa.x : sa.y) + (vertRun ? w.x - drag.w.x : w.y - drag.w.y));
      drag.guides = sr.guides;
      ed.path = { pts: dragSegment(drag.base, drag.i, { x: w.x - drag.w.x, y: w.y - drag.w.y }, drag.w, sr.v), sa: drag.sides[0], sb: drag.sides[1] };
      scheduleCanvas(); break;
    }
    case 'junction': {
      const ed = edgeById(drag.eid); if (first) { pushUndo(); lastKey = null; }
      ed.hub = { x: snap(w.x), y: snap(w.y) }; scheduleCanvas(); break;
    }
    case 'zone': case 'zresize': {
      const z = zoneById(drag.id); if (first) { pushUndo(); lastKey = null; view.sel = new Set([z.id]); }
      if (drag.type === 'zone') { z.x = snap(drag.z0.x + w.x - drag.w.x); z.y = snap(drag.z0.y + w.y - drag.w.y); }
      else { z.w = Math.max(40, snap(drag.z0.w + w.x - drag.w.x)); z.h = Math.max(30, snap(drag.z0.h + w.y - drag.w.y)); }
      scheduleCanvas(); break;
    }
    case 'zone-new': case 'busdraw': drag.cur = w; scheduleCanvas(); break;
    case 'busmove': case 'busend': {
      const ed = edgeById(drag.eid), it = lastRoutes.get(drag.eid); if (!it?.bl) break;
      if (first) { pushUndo(); lastKey = null; drag.bl = { ...it.bl }; }
      const H = drag.bl.H, b0 = { axis: drag.bl.axis, pos: drag.bl.pos, a: ed.bus?.a ?? null, b: ed.bus?.b ?? null, cap: ed.bus?.cap || 'none' };
      if (drag.type === 'busmove') ed.bus = { ...b0, pos: snap(drag.bl.pos + (H ? w.y - drag.w.y : w.x - drag.w.x)) };
      else ed.bus = { ...b0, [drag.k]: snap(H ? w.x : w.y) };
      scheduleCanvas(); break;
    }
    case 'resize': {
      if (first) pushUndo();
      const n = byId(drag.id);
      // The opposite corner stays put.
      const c = drag.corner, dx = w.x - drag.w.x, dy = w.y - drag.w.y;
      const nw = Math.max(40, snap(drag.w0 + (c.includes('w') ? -dx : dx))), nh = Math.max(30, snap(drag.h0 + (c.includes('n') ? -dy : dy)));
      if (c.includes('w')) n.x = drag.x0 + drag.w0 - nw;
      if (c.includes('n')) n.y = drag.y0 + drag.h0 - nh;
      n.w = nw; n.h = nh;
      scheduleCanvas(); break;
    }
    case 'connect': {
      if (first) { const src = byId(drag.from), k = view.activeTag ? (view.activeTag.kind === 'tpl' ? view.activeTag.id : typeKeyOfTag(tagById(view.activeTag.id))) : null;
        drag.cands = new Map(); for (const n of doc.nodes) { if (isHidden(n)) continue; const m = mayConnect(src, n, k); if (m !== null) drag.cands.set(n.id, m); } }
      const hitEl = document.elementFromPoint(e.clientX, e.clientY), over = boxUnder(drag.from, hitEl, e);
      const tid = over && !wiresFromInside(drag.from, over) ? over : null, online = hitEl?.closest('[data-edge],[data-pill],[data-junction]');
      $('#hint').textContent = tid ? 'Release to connect' : online ? 'Release to branch this connection into a bus' : 'Release on a box or a line, or in a clear spot to make a new box';
      dropTarget = tid;
      scheduleCanvas();
      overlay.innerHTML = draftWire(byId(drag.from), tid && byId(tid), w, !online);
      break;
    }
  }
});
function beginMove(d) {
  pushUndo(); lastKey = null;
  if (!view.sel.has(d.id)) { if (!d.shift) view.sel.clear(); view.sel.add(d.id); }
  const roots = [...view.sel].map(byId).filter(Boolean).filter(n => !ancestors(n).some(a => view.sel.has(a.id)));
  const all = new Map();
  for (const r of roots) for (const n of [r, ...descendants(r.id)]) all.set(n.id, { n, x0: n.x, y0: n.y });
  d.items = [...all.values()]; d.moveSet = new Set(all.keys()); d.roots = roots; d.primary = byId(d.id);
  d.wpItems = doc.edges.filter(e => endNodes(e).length && endNodes(e).every(id => d.moveSet.has(id)) && (e.waypoints?.length || e.path || e.hub || e.bus))
    .map(e => ({ e, wps: (e.waypoints || []).map(p => ({ ...p })), path: e.path ? e.path.pts.map(p => ({ ...p })) : null, hub: e.hub ? { ...e.hub } : null, bus: e.bus ? { ...e.bus, H: (e.bus.axis || lastRoutes.get(e.id)?.bl?.axis || 'h') === 'h' } : null }));
}
function endPointer(e) {
  if (!pointers.delete(e.pointerId)) return;
  clearTimeout(lpT);
  if (pinch) { if (pointers.size < 2) pinch = null; drag = null; return; }
  svg.classList.remove('panning');
  const d = drag; drag = null; overlay.innerHTML = ''; const hadDrop = dropTarget; dropTarget = null;
  if (!d) return;
  if (e.type === 'pointercancel') { renderCanvas(); return; }
  if (d.barrel && !d.moved) { barrelTap(e); return; }
  const now = Date.now(), tapKey = d.type + ':' + (d.id || d.tapNode || '');
  const dbl = !d.moved && lastTap && lastTap.key === tapKey && now - lastTap.t < 380 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 20;
  lastTap = d.moved ? null : { key: tapKey, t: now, x: e.clientX, y: e.clientY };
  switch (d.type) {
    case 'gesture': penGesture(d, e); break;
    case 'barrel': lassoSelect(d.pts, e.shiftKey); break;
    case 'pan':
      if (!d.moved) {
        if (dbl && EDIT) { lastTap = null; placeBox(d.w, view.newShape, { part: null }); return; }
        if (!d.shift) { view.sel.clear(); view.pendingFrom = null; } render(); hidePanelsSm();
      } else renderCanvas();
      break;
    case 'place': if (!d.moved) placeBox(d.w, view.newShape, { keep: true }); break;
    case 'node':
      if (!d.moved) {
        if (view.armSig && EDIT && !d.shift) { lastTap = null; assignSignal(d.id, view.armSig); return; }
        if (dbl) { lastTap = null; const bn = byId(d.id); if (isBreakout(d.id) && EDIT) openBreakoutWiring(d.id); else if (bn?.ref && (bn.facts || bn.folded)) openReleaseBox(d.id); else if (EDIT && inVenn(bn) && vennOverlapAt(bn.venn.id, d.w)) nameOverlap(bn.venn.id, vennOverlapAt(bn.venn.id, d.w)); else if (EDIT) inlineRename(d.id, true); return; }
        if (d.shift) { view.sel.has(d.id) ? view.sel.delete(d.id) : view.sel.add(d.id); } else view.sel = new Set([d.id]);
        render();
        if(!EDIT)showPanel('right');
      } else {
        if (scribbledNode(d)) break;
        const target = d.target;
        for (const r of d.roots) {
          if (r === d.primary) { if ((r.parent || null) !== target) r.parent = target; }
          else if (r.parent && d.moveSet.has(r.parent)) { /* parent moved too */ }
          else if (r.parent && !containerAt(ctr(box(r)), d.moveSet)) r.parent = null;
        }
        for (const r of d.roots) if (r.parent) growToFit(r);
        if (hadDrop) toast(target ? `Moved into “${byId(target).name}”` : 'Moved to top level');
        lastKey = null; changed();
      }
      break;
    case 'resize': if (d.moved) { const n = byId(d.id); if (n.parent) growToFit(n); changed(); } break;
    case 'connect': {
      if (!d.moved && d.tapNode) {
        if (view.branchFor) { const id = view.branchFor; view.branchFor = null; view.tool = 'select'; addTap(id, d.tapNode); return; }
        if (view.pendingFrom && view.pendingFrom !== d.tapNode) { const f = view.pendingFrom; view.pendingFrom = null; createEdge(f, d.tapNode, { x: e.clientX, y: e.clientY }); }
        else { view.pendingFrom = d.tapNode; view.sel = new Set([d.tapNode]); render(); }
        return;
      }
      const hitEl = document.elementFromPoint(e.clientX, e.clientY), overPort = hitEl?.closest('[data-port-node]'), over = overPort?.dataset.portNode || boxUnder(d.from, hitEl, e);
      if (over && !wiresFromInside(d.from, over)) { createEdge(d.from, over, { x: e.clientX, y: e.clientY }, d.fromPort || null, overPort?.dataset.portId || null); break; }
      const onLine = hitEl?.closest('[data-edge],[data-pill],[data-junction]');
      if (onLine) addTap(onLine.dataset.edge || onLine.dataset.pill || onLine.dataset.junction, d.from);
      else if (d.moved && over !== d.from && svg.contains(hitEl)) connectToNew(d.from, d.fromPort || null, toWorld(e.clientX, e.clientY)); else renderCanvas();
      break;
    }
    case 'wp':
      if (!d.moved) { if (dbl) { lastTap = null; const ed = edgeById(d.eid); mutate(() => { ed.waypoints.splice(d.i, 1); }); } return; }
      changed(); break;
    case 'wpadd': break;
    case 'seg': if (d.moved) { const ed = edgeById(d.eid); if (ed.path) ed.path.pts = orthoFix(ed.path.pts, ed.path.sa === 'left' || ed.path.sa === 'right'); changed(); } break;
    case 'junction':
      if (!d.moved) { if (dbl) { lastTap = null; const ed = edgeById(d.eid); mutate(() => { ed.hub = null; }); } else { view.sel = new Set([d.eid]); render(); } return; }
      changed(); break;
    case 'zone': case 'zresize':
      if (!d.moved) { view.sel = new Set([d.id]); render(); } else changed();
      break;
    case 'busplus': if (!d.moved) addBoxOnBus(d.eid, d.sg, d.along); break;
    case 'busmove': case 'busend': if (d.moved) changed(); else render(); break;
    case 'busdraw': {
      view.tool = 'select';
      if (d.cur && Math.max(Math.abs(d.cur.x - d.w.x), Math.abs(d.cur.y - d.w.y)) >= 60) createBusLine(d.w, d.cur); else render();
      break;
    }
    case 'zone-new': {
      view.tool = 'select';
      const r = d.cur ? normRect(d.w, d.cur) : null;
      if (r && r.w >= 30 && r.h >= 20) mutate(() => { const z = { id: uid('z'), kind: view.zoneKind || 'channel', ...r }; doc.zones.push(z); view.sel = new Set([z.id]); });
      else render();
      break;
    }
    case 'tap-venn': {   // an empty overlap asks for a name on one tap; a named one on two, like a box
      const [vid, key] = d.id.split('|');
      if (dbl || !vennName(vid, key)) { lastTap = null; nameOverlap(vid, vennRegion(vid, key)); break; }
      view.sel = new Set(vennMembers(vid).map(n => n.id)); render(); break;
    }
    case 'tap-edge':
      if (dbl) { lastTap = null; toggleExpand(d.id); return; }
      if (d.shift && EDIT) { view.sel.has(d.id) ? view.sel.delete(d.id) : view.sel.add(d.id); } else view.sel = new Set([d.id]);
      render(); if (!EDIT) showPanel('right');
      break;
    case 'tap-sigflag': {
      const [nid, sid] = d.id.split('|');
      if (dbl && EDIT) { lastTap = null; if (view.focusSig === sid) { view.focusSig = null; render(); } promptSigPin(nid, sid, { x: e.clientX, y: e.clientY }); break; }  // the first click of a double-click highlighted it: undo that
      if (view.armSig && EDIT) { assignSignal(nid, view.armSig); break; }
      focusSignal(sid); break;
    }
    case 'tap-sig': {
      const [eid, sid] = d.id.split('|'), ed = edgeById(eid), s = ed && sigs(ed).find(x => x.id === sid); if (!s) break;
      const key = rowKeyOf(ed, s);
      if (!conductive(tagOf(ed))) { view.sel = new Set([eid]); render(); break; }
      if (dbl && EDIT) { lastTap = null; promptNetName(key, { x: e.clientX, y: e.clientY }); break; }
      if (view.netHi && view.traced?.seen.has(key)) clearNet(); else highlightNet(key);
      break;
    }
    case 'tap-pill': view.sel = new Set([d.id]); toggleExpand(d.id); break;
    case 'tap-agg': { const it = aggMap.get(d.id); if (!it) break; if(it.kind==='bus') { trunkMenu(it,{x:e.clientX,y:e.clientY}); break; } const ids = it.ends.map(en => byId(en.nid)).filter(n => n.collapsed);
      if (EDIT) mutate(() => ids.forEach(n => { n.collapsed = false; })); else { ids.forEach(n => { n.collapsed = false; }); render(); } break; }
    case 'tap-collapse': { const n = byId(d.id); if (EDIT) mutate(() => { n.collapsed = !n.collapsed; }); else { n.collapsed = !n.collapsed; render(); } break; }
  }
}
/* Dropping on the box a wire starts from, or on a container around it, is dropping in clear space. */
const wiresFromInside = (from, over) => over === from || ancestors(byId(from)).some(a => a.id === over);
/* The box a wire is over, or the one it stops just short of. */
function boxUnder(from, el, e) {
  const hit = el?.closest('[data-node]')?.dataset.node;
  if (hit && !wiresFromInside(from, hit) || el?.closest('[data-edge],[data-pill],[data-junction]')) return hit;
  for (const g of layer.querySelectorAll('.node:not(.container)')) { const r = g.querySelector('.body').getBoundingClientRect(); if (!wiresFromInside(from, g.dataset.node) && e.clientX > r.left - 14 && e.clientX < r.right + 14 && e.clientY > r.top - 14 && e.clientY < r.bottom + 14) return g.dataset.node; }
  return hit;
}
/* The connection dot within reach of the mouse or pen. Inside the box the reach is shorter, so the box can still be dragged. */
function nearHandle(e) {
  if (!EDIT || penOn() || view.tool !== 'select' || e.pointerType === 'touch' || e.target.closest('[data-resize],[data-collapse],[data-seg],[data-wp],[data-wpadd],[data-pill]')) return null;
  const inside = e.target.closest('[data-node]'), reach = inside && !inside.matches('.container') ? 9 : 16; let best = null;
  for (const h of layer.querySelectorAll('.node>.handle')) { const r = h.getBoundingClientRect(), d = Math.hypot(r.x + r.width / 2 - e.clientX, r.y + r.height / 2 - e.clientY); if (d < reach && (!best || d < best.d)) best = { h, d }; }
  return best?.h || null;
}
/* The wire being drawn takes the shape it will have, with a ghost of the box a drop here would make. */
function draftWire(a, b, w, ghost) {
  const A = box(a), c = ctr(A), t = b ? ctr(box(b)) : w, H = Math.abs(t.x - c.x) >= Math.abs(t.y - c.y), right = t.x > c.x, down = t.y > c.y;
  const s = H ? { x: right ? A.x + A.w : A.x, y: c.y } : { x: c.x, y: down ? A.y + A.h : A.y }; let e = { ...t };
  if (b) { const B = box(b); e = H ? { x: right ? B.x : B.x + B.w, y: t.y } : { x: t.x, y: down ? B.y : B.y + B.h }; }
  const m = H ? (s.x + e.x) / 2 : (s.y + e.y) / 2, pts = (H ? [s, { x: m, y: s.y }, { x: m, y: e.y }, e] : [s, { x: s.x, y: m }, { x: e.x, y: m }, e]).filter((p, i, all) => !i || dist(p, all[i - 1]) > .5);
  const x = H ? (right ? e.x : e.x - 150) : e.x - 75, y = H ? e.y - 30 : down ? e.y : e.y - 60, room = Math.hypot(w.x - c.x, w.y - c.y) >= Math.max(A.w, A.h) * .7;
  return (pts.length > 1 ? `<path class="temp wiring" d="${polyPath(pts, 8)}" marker-end="url(#ah-indigo)"/>` : '')
    + (ghost && !b && room ? `<rect class="ghost" x="${r1(x)}" y="${r1(y)}" width="150" height="60" rx="8"/><text class="ghost-t" x="${r1(x + 75)}" y="${r1(y + 34)}" text-anchor="middle">New box</text>` : '');
}
function toggleExpand(id) {
  const e = edgeById(id); if (!e || !sigs(e).length) { render(); return; }
  if (view.explodeAll) {
    // Leaving "all signals" mode by clicking one tag: keep the others open and fold just this one.
    view.explodeAll = false;
    const f = () => doc.edges.forEach(x => { if (sigs(x).length) x.expanded = x.id !== id; });
    if (EDIT) mutate(f); else { f(); render(); }
    return;
  }
  if (EDIT) mutate(() => { e.expanded = !e.expanded; }, 'exp:' + id); else { e.expanded = !e.expanded; render(); }
}
svg.addEventListener('pointerup', endPointer);
svg.addEventListener('pointercancel', endPointer);
svg.addEventListener('pointerleave', e => { if (!drag && e.pointerType !== 'touch') hideTip(); });
svg.addEventListener('contextmenu', e => { e.preventDefault(); if (Date.now() - lpFired < 900 || Date.now() - barrelAt < 900) return; canvasMenu(e); });
function eraseAt(e) {
  if (!EDIT) return;
  const t = e.target, nd = t.closest('[data-node]'), ed = t.closest('[data-edge],[data-pill]');
  const id = nd?.dataset.node || ed?.dataset.edge || ed?.dataset.pill; if (!id) return;
  view.sel = new Set([id]); deleteSel('Erased');
}
/* Right-click, the pen's barrel button or a long press. */
function canvasMenu(e) {
  hideTip();
  const t = e.target, w = toWorld(e.clientX, e.clientY);
  const nd = t.closest?.('[data-node]'), ed = t.closest?.('[data-edge],[data-pill]');
  const id = nd?.dataset.node || ed?.dataset.edge || ed?.dataset.pill;
  if (id && !view.sel.has(id)) { view.sel = new Set([id]); render(); }
  const nodes = [...view.sel].filter(x => byId(x)).length, any = view.sel.size > 0 && !!id || nodes;
  const items = [], one = view.sel.size === 1 ? [...view.sel][0] : null, anchor = { x: e.clientX, y: e.clientY };
  lastMenuAnchor = anchor;
  const sigEl = t.closest?.('[data-sig]'), flagEl = t.closest?.('[data-sigflag]');
  if (flagEl) { const [nid, sid] = flagEl.dataset.sigflag.split('|'); sigFlagMenu(nid, sid, anchor); return; }
  if (sigEl) { const [eid, sid] = sigEl.dataset.sig.split('|'), ed0 = edgeById(eid), s = ed0 && sigs(ed0).find(x => x.id === sid); if (s) items.push(...signalItems(ed0, s, anchor), { sep: true }); }
  else if (ed && one && edgeById(one)) { items.push(...connectionMenuItems(edgeById(one), w, anchor)); if (EDIT && conductive(tagOf(edgeById(one)))) items.push({ label: 'Show as flags', d: tagOf(edgeById(one)).rel && doc.edges.filter(x => x.tag === edgeById(one).tag).length > 1 ? 'every line of this bundle' : 'instead of a line', fn: () => edgeToFlags(edgeById(one)) }); }
  if (Phone.on && EDIT && one && (nd || ed)) items.push({ label: 'Details', d: 'everything about this', fn: () => openProperties() });
  if (nd && one && isBreakout(one)) items.push({ label: 'Wiring…', d: 'double-click', fn: () => openBreakoutWiring(one) });
  if (nd && one && byId(one)?.ref && (byId(one).facts || byId(one).folded)) items.push({ label: 'Parts folded in…', d: 'double-click', fn: () => openReleaseBox(one) });
  if (EDIT && nd && one && byId(one)?.rel?.dividers?.length) items.push({ label: 'Threshold reference…', d: `${byId(one).rel.vref.v} V${byId(one).rel.vref.known ? '' : ', assumed'}`, fn: () => floatInput(anchor, String(byId(one).rel.vref.v), 'Threshold reference in volts', v => setReleaseVref(one, parseFloat(v))) });
  if (EDIT && nd && one && byId(one)) items.push(...boxSignalItems(byId(one), anchor));
  if(EDIT && nd) {
    const boxes=[...view.sel].map(byId).filter(Boolean);
    if(boxes.every(n=>!isContainer(n))) items.push({label:'Power rail',d:'›',fn:()=>boxRailMenu(boxes,{x:e.clientX,y:e.clientY})});
  }
  { const vn = t.closest?.('[data-venn-name]'), of = vn ? vennMembers(vn.dataset.vennName.split('|')[0])[0] : nd && byId(nd.dataset.node); if (of) items.push(...vennMenuItems(of, w)); }
  if (nodes === 1 && nd && isContainer(byId(nd.dataset.node))) {
    const inside = [];
    inside.push({ label: view.exploded?.rootId === nd.dataset.node ? 'Collapse exploded view' : 'Explode view', fn: () => toggleExplodeView(nd.dataset.node) });
    inside.push({ label: 'Drill into it', fn: () => drillInto(nd.dataset.node) });
    if (EDIT) inside.push({ label: 'Save as a part', fn: saveSystem });
    if (EDIT) inside.push({ label: 'Present subsystem in Side quest', fn: () => generatePresentation(nd.dataset.node) });
    items.push({ label: 'Container', d: '›', fn: () => setTimeout(() => openMenu(anchor, inside), 0) });
  }
  if(EDIT && nodes>1) items.push({label:'Save subsystem',fn:saveSystem});
  if (nodes) items.push({ label: 'Copy', d: 'Ctrl+C', fn: () => { if (copySel(false)) toast(`Copied ${nodes} box${nodes > 1 ? 'es' : ''}`); } });
  if (nodes && EDIT) items.push({ label: 'Cut', d: 'Ctrl+X', fn: () => copySel(true) }, { label: 'Duplicate', d: 'Ctrl+D', fn: duplicateSel });
  if (EDIT && nd && byId(nd.dataset.node)?.logic?.op === 'choice') items.push({ label: 'Add linked dropdown', d: 'mirrors this one', fn: () => addLinkedDropdown(nd.dataset.node) });
  if (EDIT) items.push({ label: 'Paste here', d: 'Ctrl+V', fn: () => readClip().then(tx => { if (!pasteText(tx, w)) toast('Nothing to paste: copy some boxes first'); }) });
  if ((EDIT || MODE === 'comment') && one && (nd || ed)) items.push({ label: 'Handwritten review note…', d: 'question, decision or risk', fn: () => writeReviewNote(nd ? 'node' : 'edge', one) });
  if (EDIT && nd) items.push({ label: 'Rename', d: isBreakout(nd.dataset.node) ? 'Enter' : 'double-click', fn: () => inlineRename(nd.dataset.node, true) });
  if (EDIT && !id) items.push({ label: 'New box here', d: 'double-click', fn: () => placeBox(w, view.newShape, { part: null }) }, { label: 'New breakout here', fn: () => placeBox(w, 'breakout', { part: null }) });
  if (!id && doc.edges.some(x => conductive(tagOf(x)))) items.push({ label: 'Nets', d: '›', fn: () => setTimeout(() => allNetsMenu(anchor), 0) });
  if (!id) items.push(...releaseCanvasItems());
  if (EDIT && any) items.push({ sep: true }, { label: 'Delete', d: 'Del', fn: deleteSel });
  if (items.length) openMenu(anchor, EDIT && nd && one && byId(one) ? boxMenu(items, byId(one), anchor) : items);
}
/* A box's menu: the changes made most often, then the clipboard, with everything electrical one step in. */
function boxMenu(items, n, at) {
  const take = (...names) => names.flatMap(l => { const i = items.findIndex(x => x.label === l); return i < 0 ? [] : items.splice(i, 1); }), later = f => () => setTimeout(f, 0);
  const paste = take('Paste here').map(x => ({ ...x, label: 'Paste' })), note = take('Handwritten review note…').map(x => ({ label: x.label, fn: x.fn }));
  const top = [...take('Rename'), { label: 'Change type', d: '›', fn: later(() => pickBoxType(at, n)) }, { label: 'Colour', d: '›', fn: later(() => colourPop(at, n.color, c => { view.newColor = c; mutate(() => { n.color = c; }); })) }, ...take('Details'), ...(penOn() ? note.splice(0) : [])];   // with the pen in hand, writing a note comes first
  const own = take('Name this overlap', 'Select whole Venn', 'Separate Venn', 'Container', 'Wiring…', 'Parts folded in…', 'Add linked dropdown'), clip = [...take('Copy', 'Cut'), ...paste, ...take('Duplicate')], gone = take('Delete');
  const rest = [...items.filter(x => !x.sep), ...note];
  return [...top, { sep: true }, ...(own.length ? [...own, { sep: true }] : []), ...clip, { sep: true }, ...(rest.length > 1 ? [{ label: 'Signals, power and notes', d: '›', fn: later(() => openMenu(at, rest)) }] : rest), { sep: true }, ...gone];
}
