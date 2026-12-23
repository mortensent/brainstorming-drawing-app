/* ------------------------------------------------------------------ inspector events */
const insp = $('#insp');
insp.addEventListener('input', e => {
  const el = e.target, s = S(st.sel); if (!s || el.tagName === 'SELECT' || el.type === 'checkbox') return;
  if (el.dataset.c) { s.c[el.dataset.c] = el.value; changed(true); refreshSoft(); }
  else if (el.dataset.f === 'title') { s.c.title = el.value; changed(true); refreshSoft(); }
  else if (el.dataset.f === 'dlabel') { s.detours[+el.dataset.i].label = el.value; changed(true); refreshSoft(); }
  else if (el.dataset.f === 'dname') { const d = s.detours[+el.dataset.i]; if (hubOwn(s, d)) { S(d.to).c.title = el.value; d.label = ''; } else d.label = el.value; changed(true); refreshSoft(); }
  else if (el.dataset.f === 'dsub') { const d = s.detours[+el.dataset.i]; S(d.to).c.sub = el.value; changed(true); refreshSoft(); }
  else if (el.dataset.b) { const b = s.c.diagram.boxes.find(x => 'b:' + x.id === st.edSel); if(el.dataset.b==='label')renameSlideBlock(s,b,el.value);else b[el.dataset.b] = el.value; changed(true); refreshSoft(); }
  else if (el.dataset.l) { const l = s.c.diagram.links.find(x => 'l:' + x.id === st.edSel); l[el.dataset.l] = el.value; if (el.dataset.l === 'label') l.kind = el.value;
    if (el.dataset.l === 'detail' && l.signals) {
      const prior = l.signals;
      l.signals = slideSignals({...l,signals:null}).map(x => ({...x,id:prior.find(y=>y.name === x.name)?.id}));
    }
    changed(true); refreshSoft(); }
  else if (el.dataset.dv && el.tagName !== 'SELECT') { const [o, k] = el.dataset.dv.split('.'); s.c[o] = { ...(s.c[o] || {}), [k]: el.value }; changed(true); refreshSoft(); }
  else if (el.dataset.viewName !== undefined) {
    s.c.doc.views[+el.dataset.viewName].name = el.value;
    const label = document.querySelector('#edbox [data-saved-view="' + el.dataset.viewName + '"]');
    if (label) label.textContent = el.value;
    changed(true);
  }
  else if (el.dataset.dvmarkName) { const o = el.dataset.dvmarkName; s.c[o].marks[+el.dataset.i].name = el.value; changed(true); refreshSoft(); }
  else if (el.dataset.dvmarkPage !== undefined) { s.c.doc.marks[+el.dataset.i].page = Math.max(1, +el.value || 1); changed(true); refreshSoft(); }
  else if (el.dataset.ch) { s.c.chart = { ...(s.c.chart || {}), [el.dataset.ch]: el.value }; changed(true); refreshSoft(); }
});
insp.addEventListener('change', e => { if (e.target.matches('[data-deck-motion]')) { const on = e.target.checked; mutate(() => { if (on) delete deck.mapmotion; else deck.mapmotion = 'off'; }); drawMotion(); } });
insp.addEventListener('change', e => { const el = e.target; if (el.dataset.deck === 'budget') mutate(() => { const v = Math.max(0, +el.value || 0); if (v) deck.budget = v; else delete deck.budget; }); });
insp.addEventListener('focusin', e => { if (e.target.matches('input,textarea')) undoStack.push(JSON.stringify(deck)); });
function refreshSoft() { if (st.view === 'map') renderMap(); else renderEditor(); renderOutline(); }
insp.addEventListener('change', e => {
  const el = e.target, s = S(st.sel); if (!s) return;
  if (el.tagName === 'SELECT' && el.dataset.dv) { const [o, k] = el.dataset.dv.split('.'); mutate(() => { s.c[o] = { ...(s.c[o] || {}), [k]: el.value }; }); return; }
  if (el.tagName === 'SELECT' && el.dataset.dvmap) { mutate(() => { s.c.signal = { ...(s.c.signal || {}), map: { ...(s.c.signal?.map || {}), [el.dataset.dvmap]: el.value === '' ? '' : +el.value } }; }); return; }
  if (el.type === 'checkbox' && el.dataset.ch) { mutate(() => { s.c.chart = { ...(s.c.chart || {}), [el.dataset.ch]: el.checked }; }); return; }
  if (el.type === 'checkbox') { if (el.dataset.l) { const l = s.c.diagram.links.find(x => 'l:' + x.id === st.edSel); mutate(() => { l.arrow = el.checked; l.direction = el.checked ? 'end' : 'none'; }); } else mutate(() => { s[el.dataset.f] = el.checked; }); return; }
  if (el.dataset.f === 'time') { const v = parseD(el.value); if (isNaN(v)) { toast('A time like 1:30, 90s or 2m'); renderInspector(); return; } mutate(() => { if (v) s.time = v; else delete s.time; }); return; }
  if (el.tagName !== 'SELECT') return;
  const f = el.dataset.f, i = +el.dataset.i;
  if (f === 'level') { mutate(() => { s.level = el.value; }); return; }
  if (f === 'dkind' || f === 'drejoin') { setQuestKind(s, s.detours[i], f === 'dkind' ? el.value : 'alt', f === 'drejoin' ? el.value : null); return; }
  mutate(() => {
    if (f === 'next') {
      s.next = el.value || null;
      /* Pointing a side quest's last scene somewhere decides its kind: the next slide makes it a stub, further on a detail path. */
      const q = A.quest.get(s.id), T = A.T; if (q && q.step === q.steps.length - 1 && s.next && A.tIdx.has(s.next)) q.detour.kind = s.next === q.from.next ? 'stub' : A.tIdx.get(s.next) > A.tIdx.get(q.from.id) + 1 ? 'alt' : q.detour.kind;
    } else if (f === 'dto') s.detours[i].to = el.value; else if (f === 'danchor') s.detours[i].anchor = el.value || null;
  });
});
insp.addEventListener('click', function inspectorClick(e) {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const s = S(st.sel), v = b.dataset.v, act = b.dataset.act, dg = s?.c.diagram;
  const box = st.edSel?.startsWith('b:') ? dg?.boxes.find(x => 'b:' + x.id === st.edSel) : null, link = st.edSel?.startsWith('l:') ? dg?.links.find(x => 'l:' + x.id === st.edSel) : null;
  switch (act) {
    case 'tpl': mutate(() => { s.template = v; }); break;
    case 'trans': mutate(() => { s.transition = v; }); previewInto(s); break;
    case 'prev-into': previewInto(s); break;
    case 'lb-edit': editInLinkboard(s); break;
    case 'lbv-mode': setLbView(s, { mode: v }); break;
    case 'lbv-rest': setLbView(s, { rest: v }); break;
    case 'lbv-frame': setLbView(s, { frame: v }); break;
    case 'lbv-group': setLbView(s, { mode: 'part', groups: toggleIn(s.c.lbView?.groups, v) }); break;
    case 'lbv-tag': setLbView(s, { mode: 'part', tags: toggleIn(s.c.lbView?.tags, v) }); break;
    case 'lbv-node': setLbView(s, { nodes: toggleIn(s.c.lbView?.nodes, v) }); break;
    case 'lbv-pick': st.lbPick = !st.lbPick; if (st.lbPick && s.c.lbView?.mode !== 'part') setLbView(s, { mode: 'part' }); else render(); toast(st.lbPick ? 'Click boxes on the slide to add them to the view, or take them out; click Picking again to stop' : 'Done picking'); break;
    case 'lbv-refresh': refreshLbView(s); break;
    case 'lbv-next': nextView(s); break;
    case 'img-bg': { const im = imgById(s, st.edSel?.slice(2)); if (im) openImageTool(s, im); break; }
    case 'img-replace': pickImage(st.edSel?.slice(2)); break;
    case 'img-orig': imgRestore(imgById(s, st.edSel?.slice(2))); break;
    case 'img-tint': { const im = imgById(s, st.edSel?.slice(2)); if (im) mutate(() => { im.tint = v; }); break; }
    case 'img-z': { const im = imgById(s, st.edSel?.slice(2)); if (im) mutate(() => { im.z = v; }); break; }
    case 'img-fit': { const im = imgById(s, st.edSel?.slice(2)); if (im) mutate(() => { const r = im.h / im.w; im.w = W - 192; im.h = Math.round(im.w * r); im.x = 96; im.y = Math.max(0, Math.round((H - im.h) / 2 + 40)); }); break; }
    case 'img-del': deleteEdSel(); break;
    case 'dg-fit': dgFit(s, 'fit'); break;
    case 'dg-centre': dgFit(s, 'centre'); break;
    case 'dg-grow': dgFit(s, 'grow'); break;
    case 'dg-shrink': dgFit(s, 'shrink'); break;
    case 'dg-del': deleteDiagram(s); break;
    case 'dv-src': mutate(() => { s.c.signal = { ...(s.c.signal || {}), source: v }; }); break;
    case 'dv-proto': mutate(() => { const ex = { i2c: '0x48 W 0x01 0xA5\n0x48 R 0x3C 0x9A', uart: '"Hello, CAN"', spi: 'MOSI: 9F 00 00 00\nMISO: FF EF 40 18', raw: 'CLK: 0101010101010101\nDATA: 0011110000111100', can: '0x210: 01 00\nfd brs 0x18FF50E5: 00 11 22 33 44 55 66 77 88 99 AA BB', analog: 'V_3V3 (V): ramp 0..3.3 + ripple 0.08 8kHz\nI_LOAD (A): pulse 0.1..1.4 1.5kHz\nV_RING (V): damped 1.6 4kHz' }, was = s.c.signal || {};
      s.c.signal = { ...was, proto: v, text: !was.text || Object.values(ex).includes(was.text) ? ex[v] : was.text, rate: { i2c: '100k', uart: '115200', spi: '1M', raw: '1k', analog: '500k', can: '500k / 2M' }[v] }; }); break;
    case 'can-pb-example': mutate(() => { s.c.signal = { ...(s.c.signal || {}), pbLen: 'prefix', pbType: 'MotorStatus',
      pbSchema: 'syntax = "proto3";\nmessage MotorStatus {\n  enum State { IDLE = 0; RUN = 1; FAULT = 2; }\n  uint32 rpm = 1;\n  sint32 current_ma = 2;\n  float temp_c = 3;\n  State state = 4;\n}',
      text: (s.c.signal?.text || '').includes('0D 08 DC 0B') ? s.c.signal.text : ((s.c.signal?.text || '').trim() + '\nfd brs 0x18FF50E5: 0D 08 DC 0B 10 DF 12 1D 00 00 26 42 20 01').trim() }; }); break;
    case 'dv-dec': mutate(() => { s.c.signal = { ...(s.c.signal || {}), decoder: v, rate: v === 'uart' ? (s.c.signal?.rate || '115200') : s.c.signal?.rate }; }); break;
    case 'dv-pbfmt': mutate(() => { s.c.proto = { ...(s.c.proto || {}), format: v }; }); break;
    case 'dv-release': chooseReleases(s); break;
    case 'dv-view-save': saveViewerPosition(s); break;
    case 'dv-view-del': mutate(() => { s.c.doc.views.splice(+b.dataset.i,1); }); break;
    case 'dv-step-source': mutate(() => { s.c.doc.useLink = !s.c.doc.useLink; }); break;
    case 'dv-step-compare': (async () => { const f = await pickFile('.step,.stp'); if (!f) return;
      const id = await FILES.put(f);
      mutate(() => { s.c.doc = { ...(s.c.doc || {}), compareFileId: id, compareName: f.name, useLink: false }; });
      toast(`Comparing against ${f.name}`); })(); break;
    case 'dv-step-compare-del': mutate(() => { if (s.c.doc) { delete s.c.doc.compareFileId; delete s.c.doc.compareName; } }); break;
    case 'dv-file': (async () => { const o = v, f = await pickFile(o === 'signal' ? '.csv,text/csv' : o === 'proto' ? '' : ''); if (!f) return;
      if (o === 'doc' && /\.zip$/i.test(f.name)) return chooseReleases(s,f);
      const id = await FILES.put(f);
      mutate(() => { s.c[o] = { ...(s.c[o] || {}), fileId: id, name: f.name, size: f.size, type: f.type, ...(o === 'doc' ? { useLink:false, views:[], review:false, sources:[], marks:[] } : {}), ...(o === 'signal' ? { source: 'capture' } : {}), ...(o === 'proto' && !['delimited', 'single'].includes(s.c.proto?.format) ? { format: 'delimited' } : {}) }; });
      toast(`${f.name} (${fmtSize(f.size)}) is kept with this presentation`); })(); break;
    case 'dv-file-del': mutate(() => { s.c[v] = { ...(s.c[v] || {}), fileId: null, name: '', size: 0, compareFileId: null, compareName: '', views:[], review:false, sources:[] }; }); break;
    case 'dv-mark-add': { const sid = s.id, vv = DVV.get(sid) || {}, o = v, list = [...(s.c[o]?.marks || [])];
      if (o === 'signal') { if (vv.t0 == null) { toast('Open the slide in the editor and frame the moment first'); break; } list.push({ name: 'Waypoint ' + (list.length + 1), t0: vv.t0, t1: vv.t1 }); }
      else if (o === 'proto') list.push({ name: 'Message ' + ((vv.sel ?? 0) + 1), i: vv.sel ?? 0 });
      else list.push({ name: 'Page ' + (list.length + 1), page: list.length + 1 });
      mutate(() => { s.c[o] = { ...(s.c[o] || {}), marks: list }; }); break; }
    case 'dv-mark-del': mutate(() => { s.c[v].marks.splice(+b.dataset.i, 1); }); break;
    case 'ch-type': mutate(() => { s.c.chart = { ...(s.c.chart || {}), type: v }; }); break;
    case 'lb-unlink': unlinkLinkboard(s); break;
    case 'lb-pick': importMenu(b); break;
    case 'theme': mutate(() => { deck.theme = v; }); break;
    case 'rehearse': rehearse(st.view === 'map' && s ? s.id : firstSlide()); break;
    case 'takes-clear': mutate(() => { deck.scenes.forEach(x => { delete x.takes; delete x.returnTakes; }); }); toast('Rehearsal times forgotten'); break;
    case 'takes-clear1': mutate(() => { delete s.takes; delete s.returnTakes; }); break;
    case 'handout': { const r = lastRun(); if (r) openHandout(r); break; }
    case 'add-quest': addQuest(s.id, null, 'stub', { stay: true }); break;
    case 'add-alt': addQuest(s.id, null, 'alt', { stay: true }); break;
    case 'dmup': moveDetour(s, +b.dataset.i, +b.dataset.i - 1); break;
    case 'ddown': moveDetour(s, +b.dataset.i, +b.dataset.i + 1); break;
    case 'dopen': { const d = s.detours[+b.dataset.i]; if (S(d?.to)) { st.sel = d.to; st.edSel = null; render(); } break; }
    case 'add-next': addAfter(s.id); break;
    case 'add-main': { const q = A.quest.get(s.id); if (q) { addAfter(q.from.id); toast('New main-path scene after ' + sceneName(q.from)); } break; }
    case 'prev-detour': { const d = s.detours[+b.dataset.i], t = d && S(d.to); if (t) previewMove(s, t, 'detour', d); break; }
    case 'prev-next': { const t = S(s.next); if (t) previewMove(s, t, 'next'); break; }
    case 'add-detour': mutate(() => { s.detours.push({ id: uid('d'), to: '', label: 'Detour', anchor: null }); }); break;
    case 'ddel': mutate(() => { s.detours.splice(+b.dataset.i, 1); }); break;
    case 'edit': st.view = 'scene'; render(); break;
    case 'dup': dupScene(s); break;
    case 'present-here': present(s.id); break;
    case 'density': mutate(() => { deck.density = v; }); break;
    case 'signposts': mutate(() => { deck.signposts = v; }); break;
    case 'interactive': mutate(() => { deck.interactive = v; }); break;
    case 'mapmoves': mutate(() => { deck.mapmoves = v; }); break;
    case 'mapbg': mutate(() => { deck.mapbg = v; }); break;
    case 'mapimg': pickMapImage(); break;
    case 'mapimg-del': mutate(() => { deck.mapimg = null; if (deck.mapbg === 'image') deck.mapbg = 'islands'; }); break;
    case 'del': deleteScene(s.id); break;
    case 'bcolor': mutate(() => { box.color = v; }); break;
    case 'bend-left': case 'bend-right': if (box?.shape === 'bar') setBarEnd(s, box, act.slice(5), v); break;
    case 'bshape': mutate(() => { box.shape = v; if (v === 'bar') { box.h = 12; box.w = Math.max(box.w, 600); } else if (v === 'term') { box.w = 22; box.h = 44; } else if (box.h < 60) { box.h = 110; box.w = 240; } if (v === 'circle') box.h = box.w = Math.max(box.w, box.h); }); break;
    case 'bdel': deleteEdSel(); break;
    case 'quest-from-box': addQuest(s.id, box); st.view = 'scene'; render(); break;
    case 'lcolor': mutate(() => { link.color = v; }); break;
    case 'lstyle': mutate(() => { link.style = v; }); break;
    case 'lflip': mutate(() => { [link.from, link.to] = [link.to, link.from]; }); break;
    case 'ldel': deleteEdSel(); break;
  }
});

