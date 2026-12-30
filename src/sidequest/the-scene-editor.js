/* ------------------------------------------------------------------ the scene editor */
let edK = 1;
function renderEditor() {
  const s = S(st.sel) || A.T[0]; if (!s) return; if (st.lbPickFor && st.lbPickFor !== s.id) st.lbPick = false; st.lbPickFor = s.id; st.sel = s.id;
  const host = $('#edhost'), wrap = host.parentElement.getBoundingClientRect();
  host.innerHTML = '<div class="stagebox" id="edbox"></div>';
  const box = $('#edbox'); edK = fitStage(host, box, wrap.width - 20, wrap.height - 20);
  box.appendChild(makeSlide(s, { edit: true, num: slideNum(s), at: s.id }));
  applyEdT(); mountLiveFields(); placeAroundSlide(); renderBar();
}
function edBoxAt(e) { return e.target.closest('.dbox'); }
function edPoint(e) { const r = $('#edbox').getBoundingClientRect(), k = r.width / W || edK; return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k }; }
let edDrag = null;
let edTap = null;
document.addEventListener('pointerdown', e => {
  if (st.view !== 'scene' || PR.on || !e.target.closest('#edbox')) return;
  if (e.pointerType === 'pen' && (e.button === 5 || (e.buttons & 32))) { eraseEd(e); return; }
  if (e.button !== 0) return;
  const s = S(st.sel), dg = s.c.diagram, p = edPoint(e);
  if (st.edConnect) {
    const to = edBoxAt(e)?.dataset.bid, from = st.edConnect; e.preventDefault();
    if (!to) { st.edConnect = null; toast('Connecting stopped'); return; }
    if (from === '?' || from === to) { st.edConnect = to; st.edSel = 'b:' + to; renderEditor(); renderInspector(); toast('Now tap the box to connect to'); return; }
    st.edConnect = null; connectBoxes(s, from, to, e); return;
  }
  const hnd = e.target.closest('.dhandle');
  if (hnd) { edDrag = { type: 'link', from: edBoxAt(e).dataset.bid, p }; e.preventDefault(); return; }
  if (kindPress(e, s, p)) return;
  const ih = e.target.closest('.ihandle'), iEl = e.target.closest('.simg');
  if (iEl) {
    const im = imgById(s, iEl.dataset.iid), now = Date.now(); if (!im) return; e.preventDefault();
    if (!ih && edTap && edTap.id === 'i' + im.id && now - edTap.t < 420) { edTap = null; openImageTool(s, im); return; }
    edTap = { id: 'i' + im.id, t: now }; st.edSel = 'i:' + im.id;
    edDrag = { type: ih ? 'iresize' : 'imove', im, x0: im.x, y0: im.y, w0: im.w, h0: im.h, p, moved: false, sx: e.clientX, sy: e.clientY, pt: e.pointerType };
    renderEditor(); renderInspector(); return;
  }
  const pEl = e.target.closest('.splot');
  if (e.target.closest('[data-plot-add]')) { e.preventDefault(); addPlot(); return; }
  if (pEl) {
    const pl = plotById(s, pEl.dataset.pid), now = Date.now(); if (!pl) return; e.preventDefault();
    if (e.target.closest('[data-plot-refresh]')) { PlotFolder.refresh(plotSources(pl).map(x => x.d)); return; }
    if (!ih && edTap && edTap.id === 'p' + pl.id && now - edTap.t < 420) { edTap = null; editPlot(s, pl); return; }
    edTap = { id: 'p' + pl.id, t: now }; st.edSel = 'p:' + pl.id;
    edDrag = { type: ih ? 'presize' : 'pmove', im: pl, x0: pl.x, y0: pl.y, w0: pl.w, h0: pl.h, p, moved: false, sx: e.clientX, sy: e.clientY, pt: e.pointerType };
    renderEditor(); renderInspector(); return;
  }
  const dgh = e.target.closest('[data-dgh]'), dgf = !dgh && e.target.closest('[data-dgframe]');
  if (dgh || dgf) {
    e.preventDefault(); const f = dgBounds(dg), c = dgh?.dataset.dgh;
    const ax = c ? (c.includes('w') ? f.x + f.w : f.x) : 0, ay = c ? (c.includes('n') ? f.y + f.h : f.y) : 0;
    st.edSel = 'dg'; edDrag = { type: c ? 'dgscale' : 'dgmove', src: clone(dg), f, ax, ay, p, moved: false, sx: e.clientX, sy: e.clientY, pt: e.pointerType };
    renderEditor(); renderInspector(); return;
  }
  if (s.template === 'questions' && e.target.closest('.choices')) {
    if (e.target.closest('[data-hubadd]')) { e.preventDefault(); lpAt = Date.now(); openMenu(pt(e), [{ h: 'Add a choice: a stub that is…' }, ...[['bullets', 'Points'], ['diagram', 'A diagram'], ['chart', 'A plot', 'from a CSV or Excel file'], ['document', 'A document', 'PDF, 3D STEP model or Altium link'], ['signal', 'Signals', 'bytes decoded, or a logic capture'], ['proto', 'Protobuf messages', 'saved data, browsed'], ['stat', 'A big number']].map(([tp, l, dd]) => ({ label: l, d: dd || '', fn: () => hubAdd(s, tp) }))]); return; }
    const ch = e.target.closest('.choice[data-choice]');
    if (ch) {
      const i = ch.dataset.choice;
      if (e.ctrlKey || e.metaKey) { e.preventDefault(); followChoice(s, i); return; }
      if (i === 'next') { e.preventDefault(); focusField('[data-f="next"]'); return; }
      const ct = e.target.closest('[data-ct]'), cs = e.target.closest('[data-cs]');
      if (ct || cs) { if ((ct || cs).isContentEditable) return; e.preventDefault(); (ct ? hubEditTitle : hubEditSub)(s, +i, ct || cs); return; }
      e.preventDefault(); hubDrag = { i: +i, el: ch, sx: e.clientX, sy: e.clientY, moved: false, to: +i }; return;
    }
  }
  const qmark = e.target.closest('.sqb,.sqt,.choice[data-choice]');
  if (qmark && (e.ctrlKey || e.metaKey)) { e.preventDefault(); followChoice(s, qmark.dataset.choice); return; }
  if (qmark) { e.preventDefault(); const i = qmark.dataset.choice; i === 'next' ? focusField('[data-f="next"]') : focusField(`[data-f="dlabel"][data-i="${i}"]`); return; }
  const pill = e.target.closest('.dpill');
  if (pill) { const id = pill.dataset.pl, now = Date.now(); if (edTap && edTap.id === 'l' + id && now - edTap.t < 420) { edTap = null; const el = $(`#edbox [data-pl="${id}"]`); if (el) startTextEdit(el); e.preventDefault(); return; } edTap = { id: 'l' + id, t: now }; st.edSel = 'l:' + id; renderEditor(); renderInspector(); e.preventDefault(); return; }
  const vn = e.target.closest('.dvenn'); if (vn) { if (!e.target.isContentEditable) { e.preventDefault(); editVennName(s, vn.dataset.vn); } return; }
  const bEl = edBoxAt(e);
  if (bEl && st.lbPick && s.c.lb) { e.preventDefault(); setLbView(s, { mode: 'part', nodes: toggleIn(s.c.lbView?.nodes, bEl.dataset.bid) }); return; }
  if (bEl) {
    const b = dg.boxes.find(x => x.id === bEl.dataset.bid), now = Date.now();
    /* Double-tap is told apart here: the box is redrawn on the first tap, and pens and fingers
       rarely produce a browser double-click. */
    if (edTap && edTap.id === b.id && now - edTap.t < 420) { edTap = null; e.preventDefault(); const vat = vennAt(dg, b, p); if (vat) { editVennName(s, vat); return; } const lab = $(`#edbox [data-bid="${b.id}"] .dl1`); if (lab) startTextEdit(lab, b.id); return; }
    edTap = { id: b.id, t: now };
    st.edSel = 'b:' + b.id; edDrag = { type: 'move', b, x0: b.x, y0: b.y, p, moved: false, sx: e.clientX, sy: e.clientY, pt: e.pointerType }; renderEditor(); renderInspector();
    e.preventDefault(); return;
  }
  const lk = e.target.closest('[data-link]');
  if (lk) { st.edSel = 'l:' + lk.dataset.link; renderEditor(); renderInspector(); return; }
  const tx = e.target.closest('.stext');
  if (tx) { if (tx.isContentEditable) return; startTextEdit(tx); return; }
  const li = e.target.closest('[data-list]');
  if (li) { if (li.isContentEditable) return; startListEdit(li); return; }
  if (e.target.closest('.agenda')) { toast('The agenda lists the main-path slides marked ★ key point'); return; }
  if (st.edSel) { st.edSel = null; renderEditor(); renderInspector(); }
});
document.addEventListener('pointermove', e => {
  if (hubDrag) {
    if (!hubDrag.moved && Math.hypot(e.clientX - hubDrag.sx, e.clientY - hubDrag.sy) < 6) return;
    hubDrag.moved = true; hubDrag.el.classList.add('dragging');
    const over = document.elementFromPoint(e.clientX, e.clientY)?.closest('#edbox .choice[data-choice]');
    $$('#edbox .choice.drop').forEach(x => x.classList.remove('drop'));
    if (over && over.dataset.choice !== 'next') { hubDrag.to = +over.dataset.choice; if (over !== hubDrag.el) over.classList.add('drop'); }
    return;
  }
  if (!edDrag) return;
  const p = edPoint(e), s = S(st.sel);
  if (edDrag.type === 'dgmove' || edDrag.type === 'dgscale') {
    if (!edDrag.moved && Math.hypot(e.clientX - edDrag.sx, e.clientY - edDrag.sy) < (edDrag.pt === 'mouse' ? 3 : 7)) return;
    if (!edDrag.moved) { remember(); edDrag.moved = true; }
    const d = edDrag, dg = s.c.diagram;
    if (d.type === 'dgmove') dgTransform(dg, d.src, 0, 0, 1, Math.round((p.x - d.p.x) / 10) * 10, Math.round((p.y - d.p.y) / 10) * 10);
    else { const k = clamp(Math.max(Math.abs(p.x - d.ax) / (d.f.w || 1), Math.abs(p.y - d.ay) / (d.f.h || 1)), .15, 5); dgTransform(dg, d.src, d.ax, d.ay, k); }
    renderEditor(); return;
  }
  if (edDrag.type === 'imove' || edDrag.type === 'iresize') {
    if (!edDrag.moved && Math.hypot(e.clientX - edDrag.sx, e.clientY - edDrag.sy) < (edDrag.pt === 'mouse' ? 3 : 7)) return;
    if (!edDrag.moved) { remember(); edDrag.moved = true; edTap = null; }
    const d = edDrag, im = d.im;
    if (d.type === 'imove') { im.x = Math.round((d.x0 + p.x - d.p.x) / 10) * 10; im.y = Math.round((d.y0 + p.y - d.p.y) / 10) * 10; }
    else { const nw = Math.max(40, d.w0 + p.x - d.p.x); im.w = Math.round(nw); im.h = Math.round(e.shiftKey ? Math.max(30, d.h0 + p.y - d.p.y) : nw * d.h0 / d.w0); }
    renderEditor(); return;
  }
  if (edDrag.type === 'pmove' || edDrag.type === 'presize') {
    if (!edDrag.moved && Math.hypot(e.clientX - edDrag.sx, e.clientY - edDrag.sy) < (edDrag.pt === 'mouse' ? 3 : 7)) return;
    if (!edDrag.moved) { remember(); edDrag.moved = true; edTap = null; }
    const d = edDrag, pl = d.im, snap = v => Math.round(v / 10) * 10, dx = p.x - d.p.x, dy = p.y - d.p.y;
    if (d.type === 'pmove') { pl.x = clamp(snap(d.x0 + dx), 60 - pl.w, W - 60); pl.y = clamp(snap(d.y0 + dy), 60 - pl.h, H - 60); }
    else { pl.w = clamp(snap(d.w0 + dx), 200, W); pl.h = e.shiftKey ? Math.round(pl.w * d.h0 / d.w0) : clamp(snap(d.h0 + dy), 140, H); }
    renderEditor(); return;
  }
  if (edDrag.type === 'move') {
    if (!edDrag.moved && Math.hypot(e.clientX - edDrag.sx, e.clientY - edDrag.sy) < (edDrag.pt === 'mouse' ? 3 : 7)) return;
    if (!edDrag.moved) { remember(); edDrag.moved = true; edTap = null; }
    edDrag.b.x = Math.round((edDrag.x0 + p.x - edDrag.p.x) / 10) * 10; edDrag.b.y = Math.round((edDrag.y0 + p.y - edDrag.p.y) / 10) * 10;
    renderEditor();
  } else {
    let tmp = $('#edtmp'); const svgEl = $('#edbox .dlinks');
    if (!tmp && svgEl) { svgEl.insertAdjacentHTML('beforeend', '<path id="edtmp" class="edtmp"/>'); tmp = $('#edtmp'); }
    const b = s.c.diagram.boxes.find(x => x.id === edDrag.from); tmp?.setAttribute('d', `M${b.x + b.w},${b.y + b.h / 2} L${p.x},${p.y}`);
  }
});
document.addEventListener('pointerup', e => {
  if (hubDrag) {
    const d = hubDrag, s = S(st.sel); hubDrag = null; $$('#edbox .choice.drop,#edbox .choice.dragging').forEach(x => x.classList.remove('drop', 'dragging'));
    if (d.moved) moveDetour(s, d.i, d.to); else focusField(`[data-f="dname"][data-i="${d.i}"]`);
    return;
  }
  if (!edDrag) return;
  const d = edDrag; edDrag = null;
  if (['move', 'imove', 'iresize', 'pmove', 'presize', 'dgmove', 'dgscale'].includes(d.type)) { if (d.moved) changed(); else if (d.type.startsWith('dg')) renderInspector(); return; }
  $('#edtmp')?.remove();
  const tEl = document.elementFromPoint(e.clientX, e.clientY)?.closest('.dbox');
  if (tEl && tEl.dataset.bid !== d.from) connectBoxes(S(st.sel), d.from, tEl.dataset.bid, e);
});
function connectBoxes(s, from, to, at) {
  const el = $(`#edbox .dbox[data-bid="${CSS.escape(to)}"]`), r = el?.getBoundingClientRect(), row = s.c.diagram.logic && r && at && dropOnRange(s.c.diagram.logic, from, to, (at.clientX - r.x) / r.width, (at.clientY - r.y) / r.height);
  if (row) { st.edSel = 'b:' + to; rewireSlide(s, to, row.ids, row.roles); toast(row.note); return; }
  mutate(() => { const l = { id: uid('l'), from, to, label: '', color: 'slate' }; s.c.diagram.links.push(l); slideWire(s, l); st.edSel = s.c.diagram.logic?.nodes.some(n => n.id === to) ? 'b:' + to : 'l:' + l.id; });
}
function deleteEdSel() {
  const s = S(st.sel), dg = s?.c.diagram; if (!s || !st.edSel) return;
  if (st.edSel === 'dg') { deleteDiagram(s); return; }
  if (kindDelete(s)) return;
  if (st.edSel.startsWith('i:')) { const id = st.edSel.slice(2); mutate(() => { s.c.images = s.c.images.filter(x => x.id !== id); st.edSel = null; }); return; }
  if (st.edSel.startsWith('p:')) { const id = st.edSel.slice(2); mutate(() => { s.c.plots = plotsOf(s).filter(x => x.id !== id); if (!s.c.plots.length) delete s.c.plots; st.edSel = null; }); return; }
  mutate(()=>removeSlideItem(s,st.edSel));
}
function eraseEd(e) {
  if (VIEWER) return;
  const s=S(st.sel), b=e.target.closest('[data-bid]'), l=e.target.closest('[data-link]');
  if(!b&&!l)return;
  mutate(()=>removeSlideItem(s,b?'b:'+b.dataset.bid:'l:'+l.dataset.link));
  toast('Erased · Ctrl+Z to undo');
}
function startTextEdit(el, boxId) {
  const s = S(st.sel); if (!s) return;
  rawTokens(el); el.contentEditable = 'true'; el.classList.add('inl'); el.focus();
  const range = document.createRange(); range.selectNodeContents(el); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
  const finish = () => { el.contentEditable = 'false'; const v = el.textContent.trim();
    mutate(() => { if (boxId) { const b = s.c.diagram.boxes.find(x => x.id === boxId); if (b) renameSlideBlock(s,b,v); } else if (el.dataset.pl) { const l = s.c.diagram.links.find(x => x.id === el.dataset.pl); if (l) l.label = v; } else { const k = el.dataset.field; s.c[k] = k === 'cite' ? v.replace(/^[—–-]\s*/, '') : v; } }); };
  el.addEventListener('blur', finish, { once: true });
  el.addEventListener('keydown', ev => { if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); el.blur(); } if (ev.key === 'Escape') { el.blur(); } ev.stopPropagation(); });
}
/* A list on the slide (points, a comparison column) edited in place: one line per point. */
function startListEdit(el) {
  const s = S(st.sel), k = el.dataset.list; if (!s || !k) return;
  rawTokens(el); el.querySelector('li.ph')?.remove(); if (!el.querySelector('li')) el.innerHTML = '<li><br></li>';
  el.contentEditable = 'true'; el.classList.add('inl'); el.focus();
  const r = document.createRange(); r.selectNodeContents(el.lastElementChild); r.collapse(false); const g = getSelection(); g.removeAllRanges(); g.addRange(r);
  el.addEventListener('blur', () => { el.contentEditable = 'false'; el.classList.remove('inl'); const v = [...el.querySelectorAll('li')].map(x => x.textContent.trim()).filter(Boolean).join('\n'); if (v !== (s.c[k] || '')) mutate(() => { s.c[k] = v; }); else renderEditor(); }, { once: true });
  el.addEventListener('keydown', ev => { if (ev.key === 'Escape' || (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey))) { ev.preventDefault(); el.blur(); } ev.stopPropagation(); });
}
/* Plain text edited where it sits (a card's title on the map, a name in the outline). */
function inlineEdit(el, text, commit, o = {}) {
  if (!el) return; el.textContent = text; el.contentEditable = 'true'; el.classList.add('inl'); if (o.ph) el.dataset.ph = o.ph; el.focus();
  const r = document.createRange(); r.selectNodeContents(el); const g = getSelection(); g.removeAllRanges(); g.addRange(r);
  let cancel = false, then = null;
  el.addEventListener('blur', () => { el.contentEditable = 'false'; el.classList.remove('inl'); const v = el.textContent.trim();
    if (cancel) { o.cancel ? o.cancel() : render(); return; }
    if (v !== text) commit(v); else render();
    then?.(); }, { once: true });
  el.addEventListener('keydown', ev => {
    if (ev.key === 'Enter') { ev.preventDefault(); el.blur(); }
    else if (ev.key === 'Tab' && o.tab) { ev.preventDefault(); then = () => o.tab(ev.shiftKey); el.blur(); }
    else if (ev.key === 'Escape') { cancel = true; el.blur(); }
    ev.stopPropagation(); });
  el.addEventListener('pointerdown', ev => ev.stopPropagation());
}
/* Jump to the place in the side panel where something is edited, and light it up. */
function focusField(sel) {
  if (st.view !== 'scene' && !$('#insp ' + sel)) { st.view = 'scene'; render(); }
  if (st.edSel && !$('#insp ' + sel)) { st.edSel = null; render(); }
  const el = $('#insp ' + sel); if (!el) return false;
  UI.reveal(el); if (!detailsOpen()) { $('#right').classList.add('drawer-open'); settle(); }
  el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.focus({ preventScroll: true }); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
  return true;
}
/* Double-clicking something on a map card opens the scene with that thing being edited. */
function openEditorAt(s, t) {
  st.sel = s.id; st.view = 'scene'; st.edSel = null;
  const sl = t?.closest?.('.slide'), fld = sl && t.closest('[data-field]')?.dataset.field, list = sl && t.closest('[data-list]')?.dataset.list, bid = sl && !t.closest('.sqb') && t.closest('[data-bid]')?.dataset.bid;
  if (bid) st.edSel = 'b:' + bid;
  render();
  if (fld) { const el = $(`#edbox [data-field="${fld}"]`); if (el) startTextEdit(el); }
  else if (list) { const el = $(`#edbox [data-list="${list}"]`); if (el) startListEdit(el); }
  else if (bid) { const lab = $(`#edbox [data-bid="${bid}"] .dl1`); if (lab) startTextEdit(lab, bid); }
}
const renameScene = s => inlineEdit($(`#mcontent [data-card="${s.id}"] .ml .t`), s.c.title || '', v => mutate(() => { s.c.title = v; }));
/* ---- sketching the talk on the map
   Each card's blue + adds the next scene on its path (the main path, or inside a side quest); a
   main-path card's amber + adds a side quest from it, starting from the whole slide (link it to a
   box later in the inspector). The new card is named straight away: type, then Enter to finish,
   Tab to add the next one after it (Shift+Tab: a side quest from it), Esc to take it back. */
function sketchAdd(id, what, kind = 'stub') {
  const s = S(id); if (!s) return;
  let n;
  if (what === 'next') { mutate(() => { n = blankScene('bullets', { title: '' }); insertAfter(s, n); }); }
  else n = addQuest(id, null, kind, { sketch: true });
  if (!n) return;
  const isQuest = what !== 'next';
  requestAnimationFrame(() => {
    showCard(n);
    inlineEdit($(`#mcontent [data-card="${n.id}"] .ml .t`), '', v => mutate(() => {
      n.c.title = v;
      for (const x of deck.scenes) for (const d of x.detours) if (d.to === n.id && !d.label) d.label = v;
    }), { ph: isQuest ? 'Name the side quest' : 'Name this slide', cancel: () => { if (!n.c.title) { undo(); toast('Taken back'); } else render(); },
      tab: back => { const x = S(n.id); if (!x) return; if (back && A.tIdx.has(x.id)) sketchAdd(x.id, 'quest'); else sketchAdd(x.id, 'next'); } });
  });
}
/* Pan the map just enough to bring a card into view between the panels. */
const showCard = n => onShownMap(() => cardInView(n));
function cardInView(n) {
  const r = mapEl.getBoundingClientRect(), k = st.mt.k, l = innerWidth > 1100 ? 300 : 20, rr = innerWidth > 820 ? 360 : 20;
  const x0 = r.left + st.mt.x + (n.x - 40) * k, x1 = r.left + st.mt.x + (n.x + CW + 70) * k, y0 = r.top + st.mt.y + (n.y - 40) * k, y1 = r.top + st.mt.y + (n.y + CH + 90) * k;
  let dx = 0, dy = 0;
  if (x1 > innerWidth - rr) dx = innerWidth - rr - x1; if (x0 + dx < l) dx = l - x0;
  if (y1 > innerHeight - 90) dy = innerHeight - 90 - y1; if (y0 + dy < 70) dy = 70 - y0;
  if (dx || dy) { st.mt.x += dx; st.mt.y += dy; applyMapT(); }
}
/* A choice on a hub belongs to the hub when it leads into a side quest that starts here: then its
   title is the stub's title and its subtitle the stub's subtitle. A jump to another scene keeps a
   label of its own. */
function hubOwn(s, d) { const info = (A || reA()).quest.get(d.to); return !!info && info.step === 0 && info.from === s && !!S(d.to); }
function hubEditTitle(s, i, el) {
  const d = s.detours[i], t = S(d.to), own = hubOwn(s, d);
  inlineEdit(el, d.label || sceneName(t), v => mutate(() => { if (own) { t.c.title = v; d.label = ''; } else d.label = v; }),
    { ph: 'Name this choice', tab: back => { const c = $(`#edbox .choice[data-choice="${back ? i - 1 : i}"] ${back ? '[data-ct]' : '[data-cs]'}`); if (c) (back ? hubEditTitle : hubEditSub)(S(st.sel), back ? i - 1 : i, c); } });
}
function hubEditSub(s, i, el) {
  const d = s.detours[i], t = S(d.to);
  inlineEdit(el, t.c.sub || '', v => mutate(() => { t.c.sub = v; }),
    { ph: 'Add a subtitle', tab: back => { if (back) { const c = $(`#edbox .choice[data-choice="${i}"] [data-ct]`); if (c) hubEditTitle(S(st.sel), i, c); return; }
      const c = $(`#edbox .choice[data-choice="${i + 1}"] [data-ct]`); if (c) hubEditTitle(S(st.sel), i + 1, c); else hubAdd(S(st.sel)); } });
}
function hubAdd(s, tpl) {
  const n = addQuest(s.id, null, 'stub', { sketch: true, stay: true, tpl }); if (!n) return;
  if (st.view !== 'scene') return;
  requestAnimationFrame(() => { const i = s.detours.findIndex(d => d.to === n.id), el = $(`#edbox .choice[data-choice="${i}"] [data-ct]`); if (el) hubEditTitle(s, i, el); });
}
function moveDetour(s, from, to) {
  if (from === to || to < 0 || to >= s.detours.length) return;
  mutate(() => { const [d] = s.detours.splice(from, 1); s.detours.splice(to, 0, d); });
  toast(`Choice moved to ${to + 1}: it is now key ${to + 1} when presenting`);
}
let hubDrag = null;
/* Ctrl+click (Cmd+click) on a choice, badge or tab opens the slide it leads to. */
function followChoice(s, i) {
  const to = i === 'next' ? s.next : s.detours[+i]?.to, t = S(to); if (!t) return;
  st.sel = t.id; st.edSel = null; st.view = 'scene'; render(); toast(`Opened ${slideNum(t)} · ${sceneName(t)} (← in the toolbar goes back along the path)`);
}
/* What is at one end of a bus: a terminator box just past it, a device connected end-on, or nothing. */
function barEnd(dg, bar, side) {
  const my = bar.y + bar.h / 2, ex = side === 'left' ? bar.x : bar.x + bar.w;
  const term = dg.boxes.find(t => t.shape === 'term' && Math.abs(t.x + t.w / 2 - ex) < 50 && Math.abs(t.y + t.h / 2 - my) < 40);
  const dev = dg.links.map(l => l.from === bar.id ? l.to : l.to === bar.id ? l.from : null).map(id => dg.boxes.find(x => x.id === id)).find(o => o && o.shape !== 'term' && o.y < my && o.y + o.h > my && (side === 'left' ? o.x + o.w <= bar.x + 4 : o.x >= bar.x + bar.w - 4));
  return { kind: dev ? 'device' : term ? 'term' : 'plain', term, dev };
}
function setBarEnd(s, bar, side, kind) {
  const dg = s.c.diagram, now = barEnd(dg, bar, side), my = bar.y + bar.h / 2, left = side === 'left';
  if (kind === now.kind) return;
  let made = null;
  mutate(() => {
    if (now.term && kind !== 'term') dg.boxes = dg.boxes.filter(x => x !== now.term);
    if (now.dev && kind !== 'device') dg.links = dg.links.filter(l => !((l.from === bar.id && l.to === now.dev.id) || (l.to === bar.id && l.from === now.dev.id)));
    if (kind === 'term') dg.boxes.push({ id: uid('b'), label: '', shape: 'term', color: 'amber', x: Math.round(left ? bar.x - 30 : bar.x + bar.w + 8), y: Math.round(my - 22), w: 22, h: 44 });
    if (kind === 'device') {
      /* a device at the end: a new box level with the line, just past the end, connected end-on */
      const w = 220, h = 110, x = left ? bar.x - 40 - w : bar.x + bar.w + 40;
      if (x < 0 || x + w > W) { const shift = x < 0 ? -x + 20 : W - 20 - (x + w); bar.x += left ? shift : 0; bar.w -= Math.abs(shift); }
      made = { id: uid('b'), label: 'Controller', sub: '', shape: 'rounded', color: bar.color || 'slate', w, h, x: Math.round(left ? bar.x - 40 - w : bar.x + bar.w + 40), y: Math.round(my - h / 2) };
      dg.boxes.push(made); dg.links.push({ id: uid('l'), from: made.id, to: bar.id, label: '', color: bar.color || 'slate', arrow: false });
      st.edSel = 'b:' + made.id;
    }
  });
  if (made) { const lab = $(`#edbox [data-bid="${made.id}"] .dl1`); if (lab) startTextEdit(lab, made.id); toast('Device added at the end of the bus: name it, and say in its detail if the terminator is built in'); }
}
function addBox(shape = 'rounded') {
  const s = S(st.sel); if (!['diagram', 'diagram-notes'].includes(s.template)) mutate(() => { s.template = 'diagram'; });
  const n = s.c.diagram.boxes.length;
  const b = shape === 'group' ? { id: uid('b'), label: 'Group', shape, color: 'slate', x: 120, y: 260, w: 640, h: 420 }
    : shape === 'bar' ? { id: uid('b'), label: 'Bus', shape, color: 'violet', x: 200, y: 560, w: 1200, h: 12 }
    : { id: uid('b'), label: 'New box', shape, color: Object.keys(PAL)[(n + 8) % 12], x: 200 + (n % 4) * 300, y: 300 + Math.floor(n / 4) * 180, w: 240, h: 110 };
  mutate(() => { s.c.diagram.boxes.push(b); st.edSel = 'b:' + b.id; });
}
function sceneBefore(s) { const a = reA(); if (a.tIdx.has(s.id)) return a.T[a.tIdx.get(s.id) - 1] || null; const q = a.quest.get(s.id); if (!q) return null; return q.step ? q.steps[q.step - 1] : q.from; }

