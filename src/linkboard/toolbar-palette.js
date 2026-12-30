/* ------------------------------------------------------------------ toolbar, palette & menus */
document.addEventListener('click', e => {
  if (Date.now() - lpFired < 800 && !e.target.closest('#menu')) return;   // the click that ends a long press
  const tb = e.target.closest('[data-tool]');
  if (tb) { setTool(tb.dataset.tool); return; }
  const lt = e.target.closest('[data-ltab]');
  if (lt) { openInsert(lt.dataset.ltab); return; }
  const pdel = e.target.closest('[data-part-del]');
  if (pdel) { const id = pdel.dataset.partDel, p = partById(id); if (p && confirm(`Remove “${p.name}” from the parts library? Boxes already placed keep their copy.`)) { saveUserParts(userParts().filter(x => x.id !== id)); renderParts(); } return; }
  const pt = e.target.closest('[data-part]');
  if (pt && pt.closest('#part-list')) { insertThing('part', pt.dataset.part); return; }
  const sh = e.target.closest('[data-shape]');
  if (sh) { insertThing('shape', sh.dataset.shape); return; }
  const ti = e.target.closest('[data-tpl],[data-tag]');
  if (ti && ti.closest('#tag-groups')) { pickTag(ti.dataset.tpl ? { kind: 'tpl', id: ti.dataset.tpl } : { kind: 'tag', id: ti.dataset.tag }, ti); return; }
  const fo = e.target.closest('[data-focus]');
  if (fo) { view.trace = null; view.netHi = null; view.focusTag = view.focusTag === fo.dataset.focus ? null : fo.dataset.focus; renderCanvas(); renderLegend(); renderInspector(); return; }
  const mi = e.target.closest('#menu [data-mi]');
  if (mi) { const fn = menuFns[+mi.dataset.mi]; const del = e.target.closest('[data-del]'); closeMenu(); fn && fn(!!del); return; }
  const c = e.target.closest('[data-cmd]');
  if (c) command(c.dataset.cmd, c);
  else if (!e.target.closest('#menu,#canvas,#sel-bar')) closeMenu();
});
$('#left').addEventListener('toggle', e => { const d = e.target; if (d.dataset?.cat && !view.search) d.open ? openCats.add(d.dataset.cat) : openCats.delete(d.dataset.cat); }, true);
$('#tag-search').addEventListener('input', e => { view.search = e.target.value; renderPalette(); });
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
  if ([...view.sel].some(edgeById) || view.activeTag?.id !== a.id) appEl.classList.remove('show-left');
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
    if (!same) toast(`New connections will use ${activeTagName()}`);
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
    case 'venn': if (EDIT) { if (vennOffered()) toVenn(); else toast('Select two or more shapes first'); } break;
    case 'delete': deleteSel(); break;
    case 'zoom-in': zoomCenter(1.2); break;
    case 'zoom-out': zoomCenter(1 / 1.2); break;
    case 'zoom-reset': { const r = stageRect(); zoomAt(r.width / 2, r.height / 2, 1 / view.k); break; }
    case 'fit': fitView(); break;
    case 'jump': findAnything(); break;
    case 'menu-view': openMenu(el, [
      { label: 'Power connections', cmd: 'power-visibility', cur: !view.hidePower, d: view.hidePower ? 'hidden' : 'shown' },
      { label: 'Individual signals', cmd: 'detail', cur: view.explodeAll, d: view.explodeAll ? 'shown' : 'bundled' },
      { label: 'Minimap', cmd: 'minimap', cur: view.minimap, d: 'M' },
      { label: 'Filter layers', cmd: 'menu-filter', cur: !!view.filter, d: '›' },
      ...(EDIT ? [{ label: 'Connection types', cmd: 'types', d: 'and signals' }] : []),
      { sep: true }, { label: 'Theme', cmd: 'theme', d: ls.get('linkboard.theme') || 'auto' }]); break;
    case 'menu-filter': {
      const selCont = [...view.sel].map(byId).find(n => n && isContainer(n)), setFlt = f => { view.filter = f; render(); };
      openMenu(el, [{ h: 'Show only' }, { label: 'Everything', cur: !view.filter, fn: () => setFlt(null) },
        ...['Electrical', 'Power', 'Communications', 'Mechanical', 'Project'].map(c => ({ label: c, cur: view.filter?.cat === c, fn: () => setFlt({ cat: c }) })),
        ...(selCont ? [{ sep: true }, { label: `Only “${selCont.name}”`, cur: view.filter?.subsystem === selCont.id, fn: () => setFlt({ subsystem: selCont.id }) }] : [])]); break; }
    case 'menu-tools': { const c = lastChecks.errors + lastChecks.warnings, q = (doc.annotations || []).filter(a => a.status !== 'resolved').length;
      openMenu(el, [{ label: 'Checks', cmd: 'checks', d: c ? c + ' to look at' : 'all clear' }, { label: 'Review notes', cmd: 'annotations', d: q ? q + ' open' : '' }, { label: 'Engineering budgets', cmd: 'budget', d: 'power, cost, mass' }, { label: 'Plan and hours', cmd: 'summary' }, { label: 'Event walkthrough', cmd: 'events' },
        ...(EDIT ? [{ sep: true }, ...(doc.nodes.some(n => n.logic) ? [{ label: 'Scenarios', cmd: 'scenarios', d: String(doc.logicScenarios?.length || '') }] : []), { label: 'Tidy and arrange', cmd: 'menu-route', d: '›' }] : [])]); break; }
    case 'menu-more': { const c = lastChecks.errors + lastChecks.warnings; openMenu(el, [...(EDIT ? [{ label: 'Undo', cmd: 'undo' }, { label: 'Redo', cmd: 'redo' }, { sep: true }] : []), { label: 'View', cmd: 'menu-view', d: '›' }, { label: 'Tools', cmd: 'menu-tools', d: (c ? c + ' to look at ' : '') + '›' }, EDIT ? { label: 'Share', cmd: 'menu-share', d: '›' } : { label: 'Download', cmd: 'download-json' }]); break; }
    case 'menu-pen': openMenu(el, [{ label: 'Edit with the pen', cmd: 'pen-mode', cur: penOn(), d: penOn() ? 'on' : 'gestures' }, { label: 'Draw on the diagram', cmd: 'draw-ink' }, { label: 'Notes page', cmd: 'ink-notes' }]); break;
    case 'menu-file': openMenu(el, [{ label: 'New drawing', cmd: 'menu-new', d: '›' }, { label: 'Open', cmd: 'menu-drafts', d: '›' }, { label: 'Import', cmd: 'menu-import', d: 'Altium, KiCad… ›' }, { sep: true }, ...Places.menu(), ...(Places.on ? [{ sep: true }] : []), { label: 'Drawing settings', cmd: 'drawing' }, { label: 'Compare revisions', cmd: 'revisions' }, { label: 'Recovery copies', cmd: 'recover' }]); break;
    case 'menu-import': openMenu(el, [{ label: 'Altium release', d: 'netlist and BOM, or .zip', fn: () => openReleaseImport() }, { label: 'KiCad or Mermaid', d: '.net or flowchart', fn: openImportDialog }, { label: 'Linkboard file', d: '.json or exported .html', fn: () => $('#file-in').click() }]); break;
    case 'menu-data': openMenu(el, [{ label: 'BOM (CSV)', fn: exportBomCSV }, { label: 'Netlist (CSV)', fn: exportNetlistCSV }, { label: 'Netlist (JSON)', fn: exportNetlistJSON }, { sep: true }, { label: 'Drawing file (JSON)', fn: downloadJSON }, { label: 'Drawing with attachments', fn: () => evidenceArchive().catch(e => toast(e.message)) },
      { label: 'Copy as JSON', fn: () => { if (!navigator.clipboard) { toast('Clipboard needs https. Use the drawing file instead.'); return; } navigator.clipboard.writeText(JSON.stringify(doc, null, 2)).then(() => toast('JSON copied'), () => toast('Clipboard not available')); } }, { label: 'Attachments and storage', fn: () => attachmentInventory() }]); break;
    case 'menu-parts': openMenu(el, [{ label: 'Save selection as a part', cmd: 'system-save' }, { label: 'Export library', cmd: 'parts-export' }, { label: 'Import library…', cmd: 'parts-import' }, { label: 'Interface library', cmd: 'iface-mgr' }]); break;
    case 'insert': if (appEl.classList.contains('show-left')) appEl.classList.remove('show-left'); else openInsert(); break;
    case 'types': openInsert('tags'); break;
    case 'signals': openInsert('signals'); break;
    case 'minimap': toggleMinimap(); break;
    case 'drawing': view.sel.clear(); render(); openProperties('Drawing'); break;
    case 'scenarios': view.sel.clear(); render(); openProperties('Scenarios'); break;
    case 'recover': recoverCopies('drawing', newDoc); break;
    case 'share-link': openShareLinkDialog(); break;
    case 'export': openExport(); break;
    case 'slides': { const c = [...view.sel].map(byId).find(n => n && isContainer(n)); generatePresentation(c?.id || null); break; }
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
    case 'toggle-left': appEl.classList.remove('show-left'); break;
    case 'toggle-right': detailsOpen() ? Phone.close() : openProperties(); break;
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
      { label: 'Blank drawing', fn: () => newDoc(blankDoc()) },
      { label: 'From an example', d: '›', fn: () => setTimeout(() => command('menu-examples', el), 0) },
      { label: 'Duplicate this drawing', fn: () => newDoc({ ...JSON.parse(JSON.stringify(doc)), id: uid('d'), title: doc.title + ' (copy)' }) },
    ]); break;
    case 'menu-examples': openMenu(el, [
      { h: 'Interactive' },
      ...Object.values(LIVE_EXAMPLES).map(([label, d, make]) => ({ label, d, fn: async () => { if (await newDoc(make())) sayPresent(); } })),
      { h: 'Drawings and plans' },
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
      { label: 'Board overview', d: 'a 24 V motor controller release', fn: () => openReleaseImport(SAMPLE_RELEASE) },
    ]); break;
    case 'events': openEvents(); break;
    case 'annotations': openAnnotationsDialog(); break;
    case 'budget': openBudget(); break;
    case 'revisions': openRevisions().catch(e=>toast(e.message)); break;
    case 'menu-drafts': openDrafts(el); break;
    case 'menu-share': openMenu(el, [
      ...(window.desktop ? [] : [{ label: 'Share link', cmd: 'share-link', d: 'view, comment or edit' }]), /* the Windows app has no address to share */
      { label: 'Image or PDF', cmd: 'export' },
      { label: 'Web page', d: 'pan, zoom and details', fn: () => exportHTML('view') },
      { label: 'Editable web page', d: 'includes the editor', fn: () => exportHTML('edit') },
      { label: 'Turn into slides', cmd: 'slides' },
      { label: 'Data files', cmd: 'menu-data', d: 'BOM, netlist, JSON ›' },
    ]); break;
  }
}
let menuFns = [];
function openMenu(anchor, items) {
  UI.close();
  const m = $('#menu'); menuFns = [];
  m.innerHTML = items.map(it => {
    if (it.sep) return '<div class="sep"></div>';
    if (it.h) return `<div class="mh">${esc(it.h)}</div>`;
    menuFns.push(it.cmd ? () => setTimeout(() => command(it.cmd, anchor), 0) : it.fn);
    return `<button class="mi${it.cur ? ' cur' : ''}" data-mi="${menuFns.length - 1}"${it.cmd ? ` data-menu="${it.cmd}"` : ''}>${esc(it.label)}${it.d ? `<span class="d">${esc(it.d)}</span>` : ''}${it.del ? '<span class="del" data-del title="Delete">✕</span>' : ''}</button>`;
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

