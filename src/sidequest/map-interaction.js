/* ------------------------------------------------------------------ map interaction */
const mapEl = $('#map'); let mDrag = null;
mapEl.addEventListener('pointerdown', e => {
  hidePeek();
  if (e.button !== 0) return;
  const add = e.target.closest('[data-cadd]');
  if (add) { const id = add.closest('[data-card]').dataset.card; e.stopPropagation(); e.preventDefault(); sketchAdd(id, add.dataset.cadd); return; }
  const fold = e.target.closest('[data-fold]');
  if (fold) { const id = fold.dataset.fold, u = st.unfold ??= new Set(); e.preventDefault(); u.has(id) ? u.delete(id) : u.add(id); if (A.quest.get(st.sel)?.from.id === id) st.sel = id; repack(renderMap); return; }
  const card = e.target.closest('[data-card]');
  const dl = e.target.closest('[data-dl]');
  if (dl) { const now = Date.now(), [sid, i] = dl.dataset.dl.split('|'), sc = S(sid); if (lastDl && lastDl.k === dl.dataset.dl && now - lastDl.t < 420) { lastDl = null; inlineEdit(dl, sc.detours[+i].label || '', v => mutate(() => { sc.detours[+i].label = v; })); } else { lastDl = { k: dl.dataset.dl, t: now }; st.sel = sid; renderInspector(); renderOutline(); } e.preventDefault(); return; }
  if (card) { const s = S(card.dataset.card); st.sel = s.id; mDrag = { type: 'card', s, x0: s.x, y0: s.y, sx: e.clientX, sy: e.clientY, moved: false, pt: e.pointerType, tgt: e.target }; renderMap(); renderInspector(); renderOutline(); }
  else { mDrag = { type: 'pan', sx: e.clientX, sy: e.clientY, x0: st.mt.x, y0: st.mt.y, moved: false, pt: e.pointerType }; }
  mapEl.setPointerCapture(e.pointerId);
});
mapEl.addEventListener('pointermove', e => {
  if (!mDrag) return; const dx = e.clientX - mDrag.sx, dy = e.clientY - mDrag.sy;
  if (!mDrag.moved && Math.hypot(dx, dy) < (mDrag.pt === 'mouse' ? 4 : 8)) return;
  if (!mDrag.moved && mDrag.type === 'card') { remember(); heldPlaces = shownPlaces(); bgFrozen = true; }
  mDrag.moved = true;
  if (mDrag.type === 'pan') { st.mt.x = mDrag.x0 + dx; st.mt.y = mDrag.y0 + dy; applyMapT(); UI.placeBar(); }
  else { mDrag.s.x = Math.round((mDrag.x0 + dx / st.mt.k) / 10) * 10; mDrag.s.y = Math.round((mDrag.y0 + dy / st.mt.k) / 10) * 10; moveCardLive(mDrag.s); UI.placeBar(); }
});
mapEl.addEventListener('pointerup', e => {
  const d = mDrag; mDrag = null; if (!d) return;
  if (bgFrozen) { bgFrozen = false; syncBackdrop(); }
  if (d.type === 'card' && d.moved) dropCard(d.s);
  if (d.type === 'card' && !d.moved) {
    /* The card is redrawn on each click, so a double-click is told apart here rather than by the browser. */
    const now = Date.now();
    if (lastCard && lastCard.id === d.s.id && now - lastCard.t < 420) { lastCard = null; if (d.tgt?.closest?.('.ml')) { renderMap(); renameScene(d.s); } else openEditorAt(d.s, d.tgt); return; }
    lastCard0 = d.tgt;
    lastCard = { id: d.s.id, t: now };
  }
  if (d.type === 'pan' && !d.moved) { st.sel = null; render(); }
});
let lastCard = null, lastCard0 = null, lastDl = null;
mapEl.addEventListener('pointermove', e => { if (!mDrag && e.pointerType !== 'touch') peekAt(e, {}); });
mapEl.addEventListener('pointerleave', () => peekAt(null));

/* ------------------------------------------------------------------ pan and zoom
   One helper for the map, the scene editor and the map while presenting: the mouse wheel and
   Ctrl+scroll zoom at the pointer, a trackpad's two-finger scroll pans, two fingers pinch and pan.
   A pinch cancels whatever the first finger had started. */
function zoomAround(o, cx, cy, f) {
  const t = o.get(), O = o.origin(), k2 = clamp(t.k * f, o.min, o.max), g = k2 / t.k;
  o.set({ k: k2, x: (cx - O.x) - (cx - O.x - t.x) * g, y: (cy - O.y) - (cy - O.y - t.y) * g });
}
function panZoom(el, o) {
  const P = new Map(); let pz = null;
  el.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch') return;
    P.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (P.size === 2 && !o.off?.()) { const [a, b] = [...P.values()]; pz = { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, m0: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, t0: { ...o.get() }, O: o.origin() }; o.cancel?.(); e.stopImmediatePropagation(); }
  }, true);
  el.addEventListener('pointermove', e => {
    if (!P.has(e.pointerId)) return; P.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!pz || P.size < 2) return; e.stopImmediatePropagation();
    const [a, b] = [...P.values()], d = Math.hypot(a.x - b.x, a.y - b.y), m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const k2 = clamp(pz.t0.k * d / pz.d0, o.min, o.max), g = k2 / pz.t0.k, O = pz.O;
    o.set({ k: k2, x: (m.x - O.x) - (pz.m0.x - O.x - pz.t0.x) * g, y: (m.y - O.y) - (pz.m0.y - O.y - pz.t0.y) * g });
  }, true);
  const up = e => { if (!P.delete(e.pointerId)) return; if (pz) { e.stopImmediatePropagation(); if (P.size < 2) pz = null; } };
  el.addEventListener('pointerup', up, true); el.addEventListener('pointercancel', up, true);
  el.addEventListener('wheel', e => {
    if (o.off?.() || e.target.closest('.float,.panel')) return;
    e.preventDefault(); hidePeek();
    const mouseLike = e.deltaMode === 1 || (Math.abs(e.deltaY) >= 40 && e.deltaX === 0 && Number.isInteger(e.deltaY));
    if (e.ctrlKey || e.metaKey || mouseLike) zoomAround(o, e.clientX, e.clientY, Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0015)));
    else { const t = o.get(); o.set({ ...t, x: t.x - e.deltaX, y: t.y - e.deltaY }); }
  }, { passive: false });
  return { get active() { return !!pz; } };
}
const mapPZ = { get: () => st.mt, set: t => { st.mt = t; applyMapT(); renderBar(); }, origin: () => { const r = mapEl.getBoundingClientRect(); return { x: r.left, y: r.top }; }, min: .04, max: 2.5,
  cancel: () => { if (mDrag?.type === 'card' && mDrag.moved) dropCard(mDrag.s); mDrag = null; hidePeek(); if (bgFrozen) { bgFrozen = false; syncBackdrop(); } } };
panZoom(mapEl, mapPZ);
const edPZ = { get: () => st.ez, set: t => { st.ez = t; applyEdT(); UI.placeBar(); }, origin: () => { const r = $('#edhost').getBoundingClientRect(); return { x: r.left - st.ez.x, y: r.top - st.ez.y }; }, min: .5, max: 6,
  off: () => st.view !== 'scene', cancel: () => { if (edDrag?.moved) changed(); edDrag = null; edPan = null; $('#edtmp')?.remove(); } };
panZoom($('#scene'), edPZ);
/* Drag the grey around the slide to pan a zoomed slide. */
let edPan = null;
$('#scene').addEventListener('pointerdown', e => { if (e.button !== 0 || e.target.closest('#edbox,.float')) return; edPan = { sx: e.clientX, sy: e.clientY, t: { ...st.ez } }; });
addEventListener('pointermove', e => { if (edPan) edPZ.set({ ...edPan.t, x: edPan.t.x + e.clientX - edPan.sx, y: edPan.t.y + e.clientY - edPan.sy }); });
addEventListener('pointerup', () => { edPan = null; });
const curPZ = () => st.view === 'scene' ? edPZ : mapPZ;
function zoomStep(f) { const el = st.view === 'scene' ? $('#scene .stagewrap') : mapEl, r = el.getBoundingClientRect(); zoomAround(curPZ(), r.left + r.width / 2, r.top + r.height / 2, f); }
function zoomFit() { if (st.view === 'scene') edPZ.set({ k: 1, x: 0, y: 0 }); else fitMap(); }

/* ------------------------------------------------------------------ peek: what a card leads to */
let peekT = null, peekId = null;
function peekHTML(s, o = {}) {
  const a = A || reA(), q = a.quest.get(s.id), inT = a.tIdx.has(s.id), nx = S(s.next);
  const kind = inT ? `Main path · ${s.hidden ? 'hidden' : `scene ${trunkNo(s.id)} of ${trunkLen()}`}` : q ? `${kindName(q)} “${esc(q.name)}” · step ${q.step + 1} of ${q.steps.length}${q.rejoin ? ` · rejoins at ${trunkNo(q.rejoin.id)}` : ''}${q.kind === 'alt' && q.skipped.length ? ` · instead of ${q.skipped.map(x => slideNum(x)).join(', ')}` : ''}` : s.hidden ? 'Hidden slide' : 'Not reachable yet';
  const paths = [nx ? `<div><i style="--qc:${a.quest.get(nx.id)?.color || '#6366f1'}">→</i>${esc(sceneName(nx))}${q && a.tIdx.has(nx.id) ? ' <span style="opacity:.6">· rejoins the main path</span>' : ''}</div>` : '<div><i style="--qc:#64748b">■</i>End of the talk</div>',
    ...routeBranches(s).map(d => `<div><i style="--qc:${a.quest.get(d.to)?.color || '#6366f1'}">⤳</i>${esc(d.label)} → ${esc(sceneName(S(d.to)))}</div>`),
    ...s.detours.map((d, i) => S(d.to) ? `<div><i style="--qc:${a.quest.get(d.to)?.color || '#818cf8'}">${i + 1}</i>${esc(d.label || sceneName(S(d.to)))}${d.anchor ? ' <span style="opacity:.6">· from a box</span>' : ''}</div>` : '')].join('');
  const sl = makeSlide(s, { at: s.id, present: true }); sl.style.transform = `scale(${384 / W})`;
  return `<div class="pv">${sl.outerHTML}</div><div class="pb" style="${q ? `--qc:${q.color}` : ''}"><div class="pt"><span class="num">${slideNum(s)}</span>${s.key ? '<span style="color:var(--gold)">★</span>' : ''}${esc(sceneName(s))}</div>
    <div class="pk">${kind}${o.travel ? (o.touch ? '' : ' · click to fly here') : ''}</div><div class="pp">${paths}</div>${s.c.notes && !o.travel ? `<div class="pn">${esc(fillText(s.c.notes))}</div>` : ''}${o.touch ? `<button class="btn sm primary pgo2" data-peekgo="${s.id}">Fly here</button>` : ''}</div>`;
}
function showPeek(s, r, o = {}) {
  const el = $('#peek'); if (!s) return;
  el.innerHTML = peekHTML(s, o); el.className = 'on' + (o.dark ? ' dark' : '') + (o.touch ? ' touch' : '');
  const w = 384, h = el.offsetHeight;
  let x = r.right + 14; if (x + w > innerWidth - 8) x = r.left - w - 14; if (x < 8) x = clamp(r.left + r.width / 2 - w / 2, 8, innerWidth - w - 8);
  let y = clamp(r.top + r.height / 2 - h / 2, 8, innerHeight - h - 8);
  if (x === clamp(r.left + r.width / 2 - w / 2, 8, innerWidth - w - 8)) y = r.bottom + h + 14 < innerHeight ? r.bottom + 14 : Math.max(8, r.top - h - 14);
  el.style.left = x + 'px'; el.style.top = y + 'px';
}
function hidePeek() { clearTimeout(peekT); peekId = null; const el = $('#peek'); el.className = ''; }
function peekAt(e, o) {
  const c = e?.target.closest?.('[data-card],[data-pjump]'), id = c?.dataset.card || c?.dataset.pjump;
  if (!id) { if (peekId) hidePeek(); return; }
  if (id === peekId) return;
  clearTimeout(peekT); peekId = id;
  const show = () => { if (peekId === id && c.isConnected) showPeek(S(id), c.getBoundingClientRect(), o); };
  if ($('#peek').classList.contains('on')) show(); else peekT = setTimeout(show, 280);
}

/* ------------------------------------------------------------------ pens, fingers, right-click
   A palm resting on the screen while the pen is in use is ignored. A long press with a finger or
   pen does what a right-click does; a pen's barrel button is a right-click already. */
let penAt = 0, lpAt = 0;
document.addEventListener('pointermove', e => { if (e.pointerType === 'pen') penAt = Date.now(); }, true);
document.addEventListener('pointerdown', e => {
  if (e.pointerType === 'pen') penAt = Date.now();
  else if (e.pointerType === 'touch' && Date.now() - penAt < 800) { e.stopImmediatePropagation(); e.preventDefault(); }
}, true);
function longPress(el, fire) {
  let t = null, p0 = null;
  el.addEventListener('pointerdown', e => {
    clearTimeout(t); t = null; if (e.pointerType === 'mouse' || e.button !== 0) return;
    p0 = { x: e.clientX, y: e.clientY }; const ev = { target: e.target, clientX: e.clientX, clientY: e.clientY, pointerType: e.pointerType };
    t = setTimeout(() => { t = null; lpAt = Date.now(); fire(ev); }, 550);
  });
  el.addEventListener('pointermove', e => { if (t && Math.hypot(e.clientX - p0.x, e.clientY - p0.y) > 9) { clearTimeout(t); t = null; } });
  ['pointerup', 'pointercancel'].forEach(k => el.addEventListener(k, () => { clearTimeout(t); t = null; }));
}
const rightClick = (el, fire) => { el.addEventListener('contextmenu', e => { e.preventDefault(); if (Date.now() - lpAt < 900) return; fire(e); }); longPress(el, fire); };
const pt = e => ({ x: e.clientX, y: e.clientY });
rightClick($('#outline'), e => {
  if (VIEWER) return;
  const row = e.target.closest?.('.oli[data-go]'), s = row && S(row.dataset.go); if (!s) return;
  st.sel = s.id; render();
  openMenu(pt(e), sceneMenuItems(s, { rename: () => inlineEdit($(`#outline [data-go="${s.id}"] .t`), s.c.title || '', v => mutate(() => { s.c.title = v; })) }));
});
rightClick(mapEl, e => {
  if (VIEWER) return;
  const qa = e.target.closest?.('[data-cadd="quest"]');
  if (qa) { const id = qa.closest('[data-card]').dataset.card; openMenu(pt(e), [{ h: 'Add from here' }, { label: 'Side quest (stub)', d: 'extra slides, back to the next one', fn: () => sketchAdd(id, 'quest') }, { label: 'Detail path', d: 'instead of the next slides', fn: () => sketchAdd(id, 'quest', 'alt') }]); return; }
  if (mDrag?.type === 'card' && mDrag.moved) dropCard(mDrag.s); mDrag = null; hidePeek();
  const c = e.target.closest?.('[data-card]'), s = c && S(c.dataset.card);
  if (s) { st.sel = s.id; render(); }
  const sel = S(st.sel);
  openMenu(pt(e), s ? [{ h: sceneName(s) }, { label: 'Rename', d: 'double-click the name', fn: () => renameScene(s) }, ...slideLayoutItems(s), { sep: true },
    { label: 'Copy', d: 'Ctrl+C', fn: () => copyNow() }, { label: 'Cut', d: 'Ctrl+X', fn: () => copyNow(true) }, { label: 'Paste after this', d: 'Ctrl+V', fn: pasteFromMenu }, { label: 'Duplicate', d: 'Ctrl+D', fn: () => dupScene(s) }, hideItem(s), { sep: true },
    { label: 'New slide after', fn: () => addAfter(s.id) }, ...stepItems(s, 'Move earlier', 'Move later'), ...(A.tIdx.has(s.id) ? [{ label: 'Detail path from here', fn: () => addQuest(s.id, null, 'alt') }] : []), { sep: true }, { label: 'Delete', d: 'Del', fn: () => deleteScene(s.id) }]
    : [{ label: sel ? `Paste after “${sceneName(sel)}”` : 'Paste', d: 'Ctrl+V', fn: pasteFromMenu }, { label: 'Map backdrop', fn: () => command('deck-map') }, { label: 'Tidy map', fn: () => command('layout') }, { label: 'Fit to screen', d: '0', fn: fitMap }]);
});
rightClick($('#scene'), e => {
  if (VIEWER || !e.target.closest?.('#edbox')) return;
  if (edDrag?.moved) changed(); edDrag = null;
  const s = S(st.sel), bEl = e.target.closest('.dbox'), lk = e.target.closest('[data-link]'), p = edPoint(e);
  if (bEl) { st.edSel = 'b:' + bEl.dataset.bid; renderEditor(); renderInspector(); }
  else if (lk) { st.edSel = 'l:' + lk.dataset.link; renderEditor(); renderInspector(); }
  const box = bEl && s.c.diagram.boxes.find(b => b.id === bEl.dataset.bid);
  if (!bEl && !lk && e.target.closest('[data-dgframe],[data-dgh]')) { st.edSel = 'dg'; renderEditor(); renderInspector(); openMenu(pt(e), dgMenu(s)); return; }
  const own = kindMenu(e, s); if (own) { openMenu(pt(e), own); return; }
  const plEl = e.target.closest('.splot'), pl = plEl && plotById(s, plEl.dataset.pid);
  if (pl) { st.edSel = 'p:' + pl.id; renderEditor(); renderInspector(); openMenu(pt(e), plotMenu(s, pl)); return; }
  const iEl = e.target.closest('.simg');
  if (iEl) { const im = imgById(s, iEl.dataset.iid); st.edSel = 'i:' + im.id; renderEditor(); renderInspector();
    openMenu(pt(e), [{ h: 'Picture' }, { label: 'Remove the background…', d: 'double-click', fn: () => openImageTool(s, im) }, { label: 'Replace…', fn: () => pickImage(im.id) }, { label: 'Read a graph in it…', d: 'makes a plot', fn: () => tracePicture(im) }, ...(im.orig ? [{ label: 'Back to the original', fn: () => imgRestore(im) }] : []), { sep: true },
      { label: im.z === 'back' ? 'Bring in front of the text' : 'Send behind the text', fn: () => mutate(() => { im.z = im.z === 'back' ? 'front' : 'back'; }) }, { label: (im.tint && im.tint !== 'none' ? 'Show its own colours' : 'Paint it in the theme colour'), fn: () => mutate(() => { im.tint = im.tint && im.tint !== 'none' ? 'none' : 'ink'; }) }, { sep: true }, { label: 'Delete', d: 'Del', fn: deleteEdSel }]);
    return; }
  const del = deleteEdSel, tx = !bEl && e.target.closest('.stext,[data-list],.dpill');
  if (tx) {
    const k = tx.dataset.field || tx.dataset.list, pl = tx.dataset.pl;
    openMenu(pt(e), [{ h: pl ? 'Connection label' : 'Text' }, { label: 'Edit here', d: tx.dataset.list ? 'click' : 'click', fn: () => tx.dataset.list ? startListEdit(tx) : startTextEdit(tx) },
      { label: 'Edit in Details', fn: () => { if (pl) { st.edSel = 'l:' + pl; render(); focusField('[data-l="label"]'); } else focusField(`[data-c="${k}"]`) || focusField('[data-f="title"]'); } }, { sep: true },
      { label: 'Stub about this slide', fn: () => addQuest(s.id) }, { label: 'Copy this slide', fn: () => { st.edSel = null; copyNow(); } }, { label: '▶ Present from here', fn: () => present(s.id) }]);
    return;
  }
  openMenu(pt(e), box ? [{ h: box.label || 'Box' }, { label: 'Details', fn: () => openSlideProperties() }, { label: 'Copy', d: 'Ctrl+C', fn: () => copyNow() }, { label: 'Cut', d: 'Ctrl+X', fn: () => copyNow(true) }, { label: 'Paste', d: 'Ctrl+V', fn: pasteFromMenu }, { label: 'Duplicate', d: 'Ctrl+D', fn: dupBox }, ...(s.c.diagram.logic?.nodes.find(n => n.id === box.id)?.logic.op === 'choice' ? [{ label: 'Choose the next slide…', d: 'by the option picked', fn: () => openRouteEditor(slideSelEl(), s, box.id) }, { label: 'Add linked dropdown', d: 'mirrors this one', fn: () => addLinkedSlideDropdown(s, box.id) }] : []),
      { label: 'Rename', d: 'double-tap', fn: () => { const lab = $(`#edbox [data-bid="${box.id}"] .dl1`); if (lab) startTextEdit(lab, box.id); } }, { label: 'Select the whole diagram', d: 'Ctrl+A', fn: () => { st.edSel = 'dg'; renderEditor(); renderInspector(); } }, { sep: true }, { label: 'Side quest from this box', fn: () => { addQuest(s.id, box); st.view = 'scene'; render(); } }, { sep: true }, { label: 'Delete', d: 'Del', fn: del }]
    : lk ? [{ h: 'Connection' }, { label: 'Reverse', fn: () => { const l = s.c.diagram.links.find(x => x.id === lk.dataset.link); mutate(() => { [l.from, l.to] = [l.to, l.from]; }); } }, { label: 'Delete', d: 'Del', fn: del }]
    : [{ label: 'Paste', d: 'Ctrl+V', fn: pasteFromMenu }, { label: 'Add a picture…', fn: () => pickImage() }, { label: 'Add a plot…', d: 'CSV, Excel, cells', fn: () => addPlot() }, ...(PlotShelf.list().length ? [{ label: 'Add a plot from Plotline…', fn: () => plotlinePicker(pt(e)) }] : []), { label: 'New box here', fn: () => { addBox(); const b = s.c.diagram.boxes[s.c.diagram.boxes.length - 1]; b.x = Math.round((p.x - b.w / 2) / 10) * 10; b.y = Math.round((p.y - b.h / 2) / 10) * 10; changed(); } }, { label: 'Copy this slide', fn: () => { st.edSel = null; copyNow(); } }, { label: '✎ Edit the drawing in Linkboard', fn: () => editInLinkboard(s) }, { sep: true }, { label: 'Stub about this slide', d: 'extra slides', fn: () => addQuest(s.id) }, ...(A.tIdx.has(s.id) ? [{ label: 'Detail path from here', fn: () => addQuest(s.id, null, 'alt') }] : []), { label: '▶ Preview the transition into it', d: 'T', fn: () => previewInto(s) }, ...slideLayoutItems(s), { label: 'Theme and logo', d: '›', fn: () => setTimeout(() => themeMenu(pt(e)), 0) }, { sep: true }, { label: '▶ Present from here', fn: () => present(s.id) }]);
});

function dgMenu(s) {
  return [{ h: `Diagram · ${s.c.diagram.boxes.length} boxes` }, { label: 'Fit to the slide', fn: () => dgFit(s, 'fit') }, { label: 'Centre it', fn: () => dgFit(s, 'centre') }, { label: 'Larger', fn: () => dgFit(s, 'grow') }, { label: 'Smaller', fn: () => dgFit(s, 'shrink') }, { sep: true },
    { label: 'Copy', d: 'Ctrl+C', fn: () => copyNow() }, { label: 'Cut', d: 'Ctrl+X', fn: () => copyNow(true) }, { label: '✎ Edit in Linkboard', fn: () => editInLinkboard(s) }, { label: 'Layers to switch while presenting…', fn: () => openLayers($('#edbox [data-dgframe]')) }, { sep: true }, { label: 'Delete the diagram', d: 'Del', fn: () => deleteDiagram(s) }];
}
