/* ------------------------------------------------------------------ toolbar, palette & menus */
document.addEventListener('click', e => {
  if (Date.now() - lpFired < 800 && !e.target.closest('#menu')) return;   // the click that ends a long press
  const tb = e.target.closest('[data-tool]');
  if (tb) { setTool(tb.dataset.tool); return; }
  const lt = e.target.closest('[data-ltab]');
  if (lt) { view.ltab = lt.dataset.ltab; ls.set('linkboard.ltab', view.ltab); renderPalette(); return; }
  const pdel = e.target.closest('[data-part-del]');
  if (pdel) { const id = pdel.dataset.partDel, p = partById(id); if (p && confirm(`Remove “${p.name}” from the parts library? Boxes already placed keep their copy.`)) { saveUserParts(userParts().filter(x => x.id !== id)); renderParts(); } return; }
  const pt = e.target.closest('[data-part]');
  if (pt && pt.closest('#part-list')) { view.newPart = view.newPart === pt.dataset.part && view.tool === 'box' ? null : pt.dataset.part; setTool(view.newPart ? 'box' : 'select'); hidePanelsSm(); return; }
  const sh = e.target.closest('[data-shape]');
  if (sh) { view.newPart = null; view.newShape = sh.dataset.shape; setTool(view.tool === 'box' && sh.classList.contains('on') ? 'select' : 'box'); hidePanelsSm(); return; }
  const co = e.target.closest('#color-row [data-color]');
  if (co) { view.newColor = co.dataset.color; const ns = [...view.sel].map(byId).filter(Boolean); if (ns.length) mutate(() => ns.forEach(n => { n.color = view.newColor; })); else renderPalette(); return; }
  const ti = e.target.closest('[data-tpl],[data-tag]');
  if (ti && ti.closest('#tag-groups')) { pickTag(ti.dataset.tpl ? { kind: 'tpl', id: ti.dataset.tpl } : { kind: 'tag', id: ti.dataset.tag }, ti); return; }
  const fo = e.target.closest('[data-focus]');
  if (fo) { view.trace = null; view.netHi = null; view.focusTag = view.focusTag === fo.dataset.focus ? null : fo.dataset.focus; renderCanvas(); renderLegend(); renderInspector(); return; }
  const mi = e.target.closest('#menu [data-mi]');
  if (mi) { const fn = menuFns[+mi.dataset.mi]; const del = e.target.closest('[data-del]'); closeMenu(); fn && fn(!!del); return; }
  const c = e.target.closest('[data-cmd]');
  if (c) command(c.dataset.cmd, c);
  else if (!e.target.closest('#menu,#canvas')) closeMenu();
});
$('#left').addEventListener('toggle', e => { const d = e.target; if (d.dataset?.cat && !view.search) d.open ? openCats.add(d.dataset.cat) : openCats.delete(d.dataset.cat); }, true);
$('#tag-search').addEventListener('input', e => { view.search = e.target.value; renderPalette(); });
$('#part-search').addEventListener('input', e => { partSearch = e.target.value; renderParts(); });
$('#left').addEventListener('toggle', e => { const d = e.target; if (d.dataset?.pcat && !partSearch) d.open ? openPartCats.add(d.dataset.pcat) : openPartCats.delete(d.dataset.pcat); }, true);
$('#parts-in').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { const list = JSON.parse(await f.text()); if (!Array.isArray(list)) throw new Error('not a parts list');
    const mine = userParts(), ids = new Set(allParts().map(p => p.id)); let n = 0;
    for (const p of list) if (p && p.name) { const q = { ...p, builtin: undefined, id: ids.has(p.id) ? uid('p') : (p.id || uid('p')) }; if(!/^[a-zA-Z0-9_-]+$/.test(q.id)) q.id=uid("p"); ids.add(q.id); mine.push(q.system?importSystem(q):q); n++; }
    if (!saveUserParts(mine)) return; renderParts(); toast(`Imported ${n} part${n === 1 ? '' : 's'}`);
  } catch (err) { toast('Could not import: ' + err.message); }
});
$('#doc-title').addEventListener('input', e => mutate(() => { doc.title = e.target.value || 'Untitled diagram'; }, 'title', { fromInspector: true }));
$('#doc-title').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); e.stopPropagation(); });

function setTool(t) { view.tool = t; view.pendingFrom = null; if (t !== 'connect') view.branchFor = null; renderTop(); renderPalette(); renderCanvas(); }
function pickTag(a, anchor) {
  if (a.kind === 'tpl' && a.id === 'pwr-dc') {
    askVolts(anchor || { x: innerWidth / 2 - 110, y: innerHeight / 3 }, v => { let id; mutate(() => { id = ensureDcTag(v); }); pickTag({ kind: 'tag', id }); });
    return;
  }
  const es = [...view.sel].map(edgeById).filter(Boolean);
  if (es.length) {
    mutate(() => { const id = a.kind === 'tpl' ? ensureTagFromTemplate(a.id) : a.id; es.forEach(e => applyTag(e, id)); view.activeTag = { kind: 'tag', id }; });
    toast(`Applied ${activeTagName()} to ${es.length} connection${es.length > 1 ? 's' : ''}`);
  } else {
    const same = view.activeTag && view.activeTag.kind === a.kind && view.activeTag.id === a.id;
    view.activeTag = same ? null : a;
    if (!same && view.tool !== 'connect') setTool('connect'); else { renderPalette(); renderTop(); }
    if (!same) { toast(`New connections will use ${activeTagName()}`); hidePanelsSm(); }
  }
}
/* Opened from a Side quest slide: Done saves and goes back to it (the slide picks the change up
   from browser storage the moment it is saved). */
async function backToSlide() {
  if (!(await saveNow())) return;
  try { if (window.opener && !window.opener.closed) { window.opener.focus(); window.close(); return; } } catch (_) {}
  location.href = appPage('sidequest/') + '?scene=' + encodeURIComponent(QS.get('scene') || '');
}
function command(cmd, el) {
  switch (cmd) {
    case 'draw-ink': if (EDIT) openInkNotes(true); break;
    case 'pen-mode': if (EDIT) setPenMode(!penOn()); break;
    case 'ink-notes': openInkNotes(); break;
    case 'sq-back': backToSlide(); break;
    case 'undo': undo(); break;
    case 'redo': redo(); break;
    case 'delete': deleteSel(); break;
    case 'zoom-in': zoomCenter(1.2); break;
    case 'zoom-out': zoomCenter(1 / 1.2); break;
    case 'zoom-reset': { const r = stageRect(); zoomAt(r.width / 2, r.height / 2, 1 / view.k); break; }
    case 'fit': fitView(); break;
    case 'jump': openJumpPalette(); break;
    case 'menu-view': {
      const selCont = [...view.sel].map(byId).find(n => n && isContainer(n));
      const setFlt = f => { view.filter = f; render(); };
      openMenu(el, [
        { label: (view.minimap ? '✓ ' : '') + 'Minimap', d: 'M', fn: toggleMinimap },
        { label: 'Search & jump to…', d: 'Ctrl+K', fn: openJumpPalette },
        { sep: true },
        { h: 'Perspective / layer filter' },
        { label: 'All layers', cur: !view.filter, fn: () => setFlt(null) },
        { label: 'Electrical (Power, Comms, Signals)', cur: view.filter?.cat === 'Electrical', fn: () => setFlt({ cat: 'Electrical' }) },
        { label: 'Power only', cur: view.filter?.cat === 'Power', fn: () => setFlt({ cat: 'Power' }) },
        { label: 'Communications only', cur: view.filter?.cat === 'Communications', fn: () => setFlt({ cat: 'Communications' }) },
        { label: 'Mechanical only', cur: view.filter?.cat === 'Mechanical', fn: () => setFlt({ cat: 'Mechanical' }) },
        { label: 'Project only', cur: view.filter?.cat === 'Project', fn: () => setFlt({ cat: 'Project' }) },
        ...(selCont ? [{ sep: true }, { label: `Isolate “${selCont.name}”`, cur: view.filter?.subsystem === selCont.id, fn: () => setFlt({ subsystem: selCont.id }) }, { label: `Drill into “${selCont.name}”`, fn: () => drillInto(selCont.id) }] : []),
      ]);
      break;
    }
    case 'power-visibility': togglePowerVisibility(); break;
    case 'detail': view.explodeAll = !view.explodeAll; if (!view.explodeAll) doc.edges.forEach(e => { e.expanded = false; }); renderCanvas(); renderTop(); renderInspector(); break;
    case 'summary': openSummary(); break;
    case 'checks': openChecks(); break;
    case 'parts-export': download('linkboard-parts.json', JSON.stringify(userParts(), null, 2), 'application/json'); break;
    case 'parts-import': $('#parts-in').click(); break;
    case 'system-save': saveSystem(); break;
    case 'iface-mgr': openInterfaces(); break;
    case 'part-new': openPartEditor(null); break;
    case 'theme': cycleTheme(); break;
    case 'legend-toggle': if (view.focusTag) view.focusTag = null; else view.legendOpen = !view.legendOpen; renderCanvas(); renderLegend(); break;
    case 'clear-active': view.activeTag = null; renderPalette(); renderTop(); break;
    case 'new-tag': newTag(); break;
    case 'close-dlg': $('#dlg').close(); break;
    case 'toggle-left': if (innerWidth <= 900) { appEl.classList.toggle('show-left'); appEl.classList.remove('show-right'); } else appEl.classList.toggle('no-left'); break;
    case 'toggle-right': if (innerWidth <= 900) { appEl.classList.toggle('show-right'); appEl.classList.remove('show-left'); } else appEl.classList.toggle('no-right'); break;
    case 'menu-route': openMenu(el, [
      {label:'Shared power buses',cur:!doc.separatePower,d:doc.separatePower?'Off':'On',fn:()=>mutate(()=>{doc.separatePower=!doc.separatePower;})},
      { h: 'Default route for connections' },
      { label: 'Elbow', d: 'right angles, avoids boxes', cur: doc.routing === 'ortho', fn: () => mutate(() => { doc.routing = 'ortho'; }) },
      { label: 'Curved', d: 'smooth, fans from sides', cur: doc.routing === 'curved', fn: () => mutate(() => { doc.routing = 'curved'; }) },
      { label: 'Straight', d: 'centre to centre', cur: doc.routing === 'straight', fn: () => mutate(() => { doc.routing = 'straight'; }) },
      { label: (doc.hops ? '✓ ' : '') + 'Line jumps at crossings', fn: () => mutate(() => { doc.hops = !doc.hops; }) },
      { sep: true },
      { h: 'Steer the routes' },
      { label: 'Draw a routing channel', d: 'connections gather into it', fn: () => { view.zoneKind = 'channel'; setTool('zone'); } },
      { label: 'Draw a keep-out', d: 'nothing passes through', fn: () => { view.zoneKind = 'keepout'; setTool('zone'); } },
      { sep: true },
      { label: 'Tidy all routes', d: 'route afresh, keep hand edits', fn: () => { forceFull = true; render(); toast('All routes worked out afresh (hand edits kept)'); } },
      { label: 'Auto-layout (left → right)', d: 'layered hierarchical layout', fn: () => autoLayout(view.drillId || null, 'LR') },
      { label: 'Auto-layout (top → bottom)', d: 'layered vertical layout', fn: () => autoLayout(view.drillId || null, 'TB') },
      { label: 'Reset hand edits', d: 'runs, bends and junctions', fn: () => mutate(() => doc.edges.forEach(x => { x.waypoints = []; x.path = null; x.hub = null; })) },
    ]); break;
    case 'download-json': downloadJSON(); break;
    case 'menu-new': openMenu(el, [
      { h: 'Start from' },
      { label: 'Blank diagram', fn: () => newDoc(blankDoc()) },
      { label: 'PCB / electronics example', d: 'power, I2C, SPI, CAN', fn: () => newDoc(examplePCB()) },
      { label: 'Trace a signal', d: 'I²C through two connectors', fn: () => newDoc(exampleTrace()) },
      { label: 'Follow the event', d: 'button → MCU → CAN → motor', fn: async () => { if (await newDoc(exampleEvents())) startEvent(doc.events[0].id, false); } },
      {label:'Battery duty cycle',d:'profiles, power flow and runtime',fn:async()=>{if(await newDoc(exampleProfiles())) {view.budget={k:'rails',i:1,profile:'Normal',flow:'watts'};render();}}},
      {label:'Power and signals',d:'one sensor, two supplies',fn:async()=>{if(await newDoc(exampleMixedRails())) {view.budget={k:'rails',i:2};view.sel.add(doc.nodes.at(-1).id);render();}}},
      { label: '48 V DC distribution', d: 'regulators, devices and estimated loads', fn: async () => { if(await newDoc(exampleDistribution())) openBudget('rails',2); } },
      { label: 'Cascaded supplies', d: '12 V → 5 V → 3.3 V', fn: async () => { if(await newDoc(exampleRails())) openBudget('rails'); } },
      { label: 'Engineering budget', d: 'sensor module loads and limits', fn: async () => { if(await newDoc(exampleBudget())) openBudget(); } },
      { label: 'Revision comparison', d: 'two sensor module revisions', fn: async () => { if (await saveNow()) exampleRevisions().catch(e=>toast(e.message)); } },
      { label: 'Mechanical drivetrain example', d: 'gears, couplings, bolts', fn: () => newDoc(exampleMech()) },
      { label: 'Project plan example', d: 'tasks, tests, hours', fn: () => newDoc(examplePM()) },
      { label: 'CAN network example', d: 'bus line, terminated', fn: () => newDoc(exampleCAN()) },
      { sep: true },
      { label: 'From an Altium release…', d: 'netlist and BOM, or the release .zip', fn: () => openReleaseImport() },
      { label: 'Import KiCad / Mermaid…', d: '.net netlist or Mermaid flowchart', fn: openImportDialog },
      { label: 'Board overview example', d: 'a 24 V motor controller release', fn: () => openReleaseImport(SAMPLE_RELEASE) },
      { label: 'Open file…', d: '.json or exported .html', fn: () => $('#file-in').click() },
    ]); break;
    case 'events': openEvents(); break;
    case 'annotations': openAnnotationsDialog(); break;
    case 'budget': openBudget(); break;
    case 'revisions': openRevisions().catch(e=>toast(e.message)); break;
    case 'menu-drafts': openDrafts(el); break;
    case 'menu-share': openMenu(el, [
      { h: 'Standalone HTML file' },
      { label: 'Export view-only HTML', d: 'pan, zoom, hover details', fn: () => exportHTML('view') },
      { label: 'Export editable HTML', d: 'full editor + this diagram', fn: () => exportHTML('edit') },
      { label: 'Create share link…', d: 'viewer, commenter or editor', fn: openShareLinkDialog },
      { label: 'Generate Side quest presentation', d: 'progressive walkthrough slides', fn: () => { const selCont = [...view.sel].map(byId).find(n => n && isContainer(n)); generatePresentation(selCont?.id || null); } },
      { sep: true },
      { h: 'Data' },
      { label: 'Export BOM (CSV)', d: 'parts, quantities, cost & mass', fn: exportBomCSV },
      { label: 'Export netlist (CSV)', d: 'nets, signals, ports & pins', fn: exportNetlistCSV },
      { label: 'Export netlist (JSON)', d: 'structured netlist data', fn: exportNetlistJSON },
      { sep: true },
      { label:'Presentation attachments…', fn:() => attachmentInventory() },
      { label:'Recovery copies…', fn:() => recoverCopies('drawing',newDoc) },
      { label: 'Download JSON', fn: downloadJSON },
      { label: 'Download with evidence', d: 'drawing JSON including attached files', fn: () => evidenceArchive().catch(e=>toast(e.message)) },
      { label: 'Copy JSON to clipboard', fn: () => { if (!navigator.clipboard) { toast('Clipboard needs https — use Download JSON'); return; } navigator.clipboard.writeText(JSON.stringify(doc, null, 2)).then(() => toast('JSON copied'), () => toast('Clipboard not available')); } },
      { sep: true },
      { h: 'Images and documents' },
      { label: 'Export image or PDF…', d: 'PNG, PDF, SVG', fn: openExport },
    ]); break;
  }
}
let menuFns = [];
function openMenu(anchor, items) {
  const m = $('#menu'); menuFns = [];
  m.innerHTML = items.map(it => {
    if (it.sep) return '<div class="sep"></div>';
    if (it.h) return `<div class="mh">${esc(it.h)}</div>`;
    menuFns.push(it.fn);
    return `<button class="mi${it.cur ? ' cur' : ''}" data-mi="${menuFns.length - 1}">${esc(it.label)}${it.d ? `<span class="d">${esc(it.d)}</span>` : ''}${it.del ? '<span class="del" data-del title="Delete">✕</span>' : ''}</button>`;
  }).join('');
  m.style.display = 'block';
  const r = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: anchor.x, bottom: anchor.y }, mw = m.offsetWidth;
  m.style.left = Math.max(8, Math.min(r.left, innerWidth - mw - 8)) + 'px'; m.style.top = Math.max(8,Math.min(r.bottom + 6,innerHeight - m.offsetHeight - 8)) + 'px';
}
function closeMenu() { $('#menu').style.display = 'none'; }
async function openDrafts(el) {
  const list = await store.list().catch(() => []);
  openMenu(el, [{ h: 'Saved in ' + (CONFIG.storage === 'rest' ? 'database' : 'this browser') },
    ...list.map(d => ({ label: d.title || 'Untitled', cur: d.id === doc.id, d: d.id === doc.id ? 'open' : timeAgo(d.updated), del: true,
      fn: async del => {
        if (del) { if (d.id === doc.id) { toast('This is the open diagram — open another first'); return; } if (confirm(`Delete “${d.title}”?`)) { await store.remove(d.id); toast('Draft deleted'); } return; }
        if (!(await saveNow())) return; const x = await store.load(d.id); if (x) { try { loadDoc(x); } catch(e) { toast(e.message); } }
      } })),
    { sep: true }, { label: 'Duplicate this diagram', fn: () => newDoc({ ...JSON.parse(JSON.stringify(doc)), id: uid('d'), title: doc.title + ' (copy)' }) }]);
}
const timeAgo = t => { if (!t) return ''; const s = (Date.now() - t) / 1000; return s < 60 ? 'just now' : s < 3600 ? Math.floor(s / 60) + 'm ago' : s < 86400 ? Math.floor(s / 3600) + 'h ago' : Math.floor(s / 86400) + 'd ago'; };
async function newDoc(d) { if (EDIT && !(await saveNow())) return false; loadDoc(d); scheduleSave(); return true; }

