/* ------------------------------------------------------------------ dragging from the palette
   Shapes, parts, tags and signals can be dragged straight onto the drawing. A shape or part
   lands where it is dropped (inside a container if dropped in one); a tag applies to the
   connection it is dropped on; a signal goes to the box it is dropped on. Clicking still works,
   and stays picked so each click places another. */
const DND = 'application/x-linkboard';
/* Drop targets are marked with a class, never by redrawing: replacing the element under the
   pointer mid-drag makes the browser cancel the drop. */
let palDrag = null, dropEdgeEl = null, dropBoxEl = null;
const markDrop = (cur, el) => { if (cur !== el) { cur?.classList.remove('droptarget'); el?.classList.add('droptarget'); } return el; };
const palPayload = el => el.dataset.block ? {kind:'block',id:el.dataset.block} : el.dataset.shape ? { kind: 'shape', id: el.dataset.shape } : el.dataset.part ? { kind: 'part', id: el.dataset.part }
  : el.dataset.sigdef ? { kind: 'signal', id: el.dataset.sigdef } : el.dataset.tpl ? { kind: 'tpl', id: el.dataset.tpl } : el.dataset.tag ? { kind: 'tag', id: el.dataset.tag } : null;
$('#left').addEventListener('dragstart', e => {
  const el = e.target.closest?.('[data-block],[data-shape],#part-list [data-part],#tag-groups [data-tpl],#tag-groups [data-tag],#sig-list [data-sigdef]');
  const p = el && EDIT && palPayload(el); if (!p) return;
  palDrag = p; hideTip(); closeMenu(); setTimeout(() => { if (palDrag) appEl.classList.add('pal-dragging'); }, 0);
  e.dataTransfer.setData(DND, JSON.stringify(p)); e.dataTransfer.setData('text/plain', ''); e.dataTransfer.effectAllowed = 'copy';
});
function endPalDrag() {
  palDrag = null; appEl.classList.remove('pal-dragging', 'show-left'); dropEdgeEl = markDrop(dropEdgeEl, null); dropBoxEl = markDrop(dropBoxEl, null);
}
$('#left').addEventListener('dragend', endPalDrag);
function palDropAt(e) {
  const el = document.elementFromPoint(e.clientX, e.clientY);
  return { node: el?.closest('[data-node]')?.dataset.node || null, edgeEl: el?.closest('[data-edge],[data-pill]') || null };
}
svg.addEventListener('dragover', e => {
  if (!palDrag) return;
  e.preventDefault(); e.dataTransfer.dropEffect = 'copy';
  const at = palDropAt(e), tag = palDrag.kind === 'tag' || palDrag.kind === 'tpl';
  const box = palDrag.kind === 'signal' ? at.node : (palDrag.kind === 'shape' || palDrag.kind === 'part') ? containerAt(toWorld(e.clientX, e.clientY))?.id || null : null;
  dropBoxEl = markDrop(dropBoxEl, box ? layer.querySelector(`[data-node="${box}"]`) : null);
  dropEdgeEl = markDrop(dropEdgeEl, tag && at.edgeEl ? layer.querySelector(`[data-edge="${at.edgeEl.dataset.edge || at.edgeEl.dataset.pill}"]`) : null);
});
svg.addEventListener('dragleave', e => { if (palDrag && !svg.contains(e.relatedTarget)) { dropEdgeEl = markDrop(dropEdgeEl, null); dropBoxEl = markDrop(dropBoxEl, null); } });
svg.addEventListener('drop', e => {
  if (!palDrag) return;
  e.preventDefault();
  const p = palDrag, at = palDropAt(e), w = toWorld(e.clientX, e.clientY), anchor = { x: e.clientX, y: e.clientY };
  endPalDrag();
  if (p.kind === 'block') placeDrawingBlock(p.id,w);
  else if (p.kind === 'shape') placeBox(w, p.id, { part: null });
  else if (p.kind === 'part') placeBox(w, view.newShape, { part: p.id });
  else if (p.kind === 'signal') { if (at.node) assignSignal(at.node, p.id); else toast('Drop a signal on a box'); }
  else {
    const eid = at.edgeEl?.dataset.edge || at.edgeEl?.dataset.pill;
    if (!eid || !edgeById(eid)) { toast('Drop a connection type on a connection to apply it'); return; }
    view.sel = new Set([eid]); pickTag({ kind: p.kind, id: p.id }, anchor);
  }
});
