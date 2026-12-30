/* ------------------------------------------------------------------ the shell
   The drawing fills the window. Actions sit beside the selection, everything that can be added is
   behind Insert, and Details opens on request. Rarely used tools live in short menus and Find. */

const shapeName = l => l.split(' /')[0].replace('Parallelogram', 'Slanted');
/* ---- Details */
const NODE_TABS = [['Basics', /^(Name|Inside|Icon|Shape|Colour|Properties|Alternative designs|Box|Part library)/], ['Electrical', /^(Trace signal|Power rail|Device|Input|Supply|Load|Ports|Interface definition|Engineering values|Group limits|Connections)/], ['Work', /^(Project|Owner|Hours|Status|Due|Start|Planned|Risk)/], ['Notes', /^(Notes|Review notes|Evidence)/]];
const EDGE_TABS = [['Basics', /^(Connection(?! type ·)|Bus|Label|Arrows|Line$|Add a box)/], ['Route', /^(Route|Leaves from|Arrives at|Direction|Left end|Right end|Top end|Bottom end|Branches|On this line)/], ['Signals', /^(Trace signal|Connection type ·|Signals|Pin mapping|Port at|Start label|End label|Show signals|Interface definition|Name|Category|Extends|Speed|Voltage|Gear|Colour|Notes on this type)/], ['Notes', /^(Notes|Review notes|Physical|Evidence)/]];
const DOC_TABS = [['Drawing', /^(Diagram|Title|Description)/], ['Scenarios', /^$/], ['Routes', /^(Connections|Default route|Line jumps|Routing settings|Show port names)/], ['Plan', /^(Plan|Project start)/], ['Connection types', /^Connection types in/]];
let tracing = false;
function arrangeDetails(ids) {
  /* Starting a trace opens it. Its steps and pins are in Details. */
  if (view.trace && !tracing) { UI.openTab(byId(ids[0]) ? 'node' : 'edge', byId(ids[0]) ? 'Electrical' : 'Signals'); setTimeout(() => showPanel('right'), 0); }
  tracing = !!view.trace;
  const id = ids.length === 1 ? ids[0] : ids.length ? 'many' : 'doc', n = byId(id), e = edgeById(id);
  insp.querySelector('.scenario-editor')?.setAttribute('data-ui-tab', 'Scenarios');
  insp.querySelectorAll('.tips').forEach(x => x.closest('.sec')?.remove());
  if (EDIT) {
    /* Colour, shape and the first actions are already beside the box. */
    if (n || e) insp.querySelectorAll('.btns').forEach(b => { b.querySelectorAll(':scope>[data-act=dup],:scope>[data-act=del]').forEach(x => x.remove()); if (!b.children.length) b.remove(); });
    if (n?.logic) insp.querySelectorAll('.block-editor').forEach(b => b.dataset.uiTab = 'Basics');
    if (n && !n.logic) insp.querySelectorAll('.block-editor').forEach(b => b.remove());
    if (n) insp.querySelector('.mini-shapes')?.closest('.fld').remove(), [...insp.querySelectorAll('.fld>.swatches')].forEach(s => { if (s.querySelector('[data-act=color]')) s.closest('.fld').remove(); });
    UI.organise(insp, { kind: n ? 'node' : e ? 'edge' : id, id, tabs: n ? NODE_TABS : e ? EDGE_TABS : id === 'doc' ? DOC_TABS : [['Details', /./]], always: /^(Name|Title|Connection type$|Label|Description)/ });
  }
  Phone.title(n ? n.name : e ? tagOf(e)?.name || e.label || 'Connection' : tagById(id)?.name || (ids.length > 1 ? ids.length + ' selected' : ids.length ? 'Details' : doc.title));
}
const detailsOpen = () => appEl.classList.contains('show-right');
function showPanel(side) {
  const opening = side === 'right' && !detailsOpen();
  appEl.classList.add('show-' + side); if (side === 'right') appEl.classList.remove('show-left');
  if (opening) makeRoom();
  UI.placeBar();
}
function hideDetails() { if (!detailsOpen()) return; appEl.classList.remove('show-right'); giveRoomBack(); UI.placeBar(); }
function hidePanelsSm() { appEl.classList.remove('show-left'); if (!Phone.pinned) hideDetails(); UI.placeBar(); }
function openProperties(tab) {
  UI.close();
  if (typeof tab === 'string') { UI.openTab(view.sel.size ? byId([...view.sel][0]) ? 'node' : 'edge' : 'doc', tab); renderInspector(); }
  showPanel('right'); insp.parentElement.scrollTop = 0;
  const id = [...view.sel][0], el = id && layer.querySelector('[data-node="' + CSS.escape(id) + '"]');
  if (!el || !Phone.on) return;
  requestAnimationFrame(() => {   // keep the box above the sheet
    const r = el.getBoundingClientRect(), bottom = innerHeight - $('#right').offsetHeight - 12, top = $('#titlebar').getBoundingClientRect().bottom + 14; let dy = 0;
    if (r.bottom > bottom) dy = bottom - r.bottom; if (r.top + dy < top) dy = top - r.top;
    if (dy) { view.ty += dy; applyTransform(); }
  });
}
Phone.init({ panel: $('#right'), open: openProperties, close: hideDetails, refresh: () => render(),
  pinned: () => ls.get('linkboard.pin') === '1', pin: on => { ls.set('linkboard.pin', on ? '1' : '0'); if (on) showPanel('right'); } });
if (Phone.pinned) showPanel('right');

/* ---- the bar beside the selection */
const typeShapes = () => SHAPES.map(([id, label]) => ({ id, label: shapeName(label), icon: `<svg viewBox="-5 -4 42 30" class="f-${view.newColor}"><g class="node">${shapeSVG(id, 32, 22)}</g></svg>` }));
function pickBoxType(at, n) {
  const preview = shape => { typePreview = shape && { id: n.id, shape }; renderCanvas(); };
  boxTypeStrip(at, { shapes: typeShapes(), current: { shape: n.shape, op: n.logic?.op }, recent: ls.get('linkboard.types'), preview,
    box: selectionRect, remember: list => ls.set('linkboard.types', list),
    pickShape: s => { if (n.logic) setDrawingLogic(n.id, null, true); mutate(() => { n.shape = s; }); },
    pickBlock: op => setDrawingLogic(n.id, blockConfig(op), true) });
}
function colourPop(at, current, pick) {
  const p = UI.open(at, `<div class="ui-swatches">${COLORS.map(c => `<button data-c="${c}" class="${c === current ? 'on' : ''}" aria-label="${c}" style="--c:var(--c-${c})"><i></i></button>`).join('')}</div>`, { label: 'Colour' });
  if (p) p.onclick = e => { const b = e.target.closest('[data-c]'); if (b) { UI.close(); pick(b.dataset.c); } };
}
function actPop(at, html, label) { const p = UI.open(at, html, { width: 300, label }); p?.addEventListener('click', e => { if (e.target.closest('[data-act]')) { inspectorClick(e); UI.close(); } }); }
function notePop(at, type, id) {
  const p = UI.open(at, `<textarea class="ui-search" data-focus rows="3" placeholder="Write a note, question or risk" aria-label="Note"></textarea>
    <div class="btns" style="margin-top:8px"><select class="block-picker" aria-label="Kind">${Object.entries(ANN_META).map(([k, m]) => `<option value="${k}">${esc(m.label)}</option>`).join('')}</select><button class="btn sm" data-ink>✎ Handwrite</button><button class="btn sm primary" data-add style="margin-left:auto">Add</button></div>`, { width: 320, label: 'Add a note' });
  if (!p) return;
  const kind = () => p.querySelector('select').value;
  p.querySelector('[data-add]').onclick = () => { const t = p.querySelector('textarea').value.trim(), k = kind(); UI.close(); if (t) { addAnnotation(type, id, k, t); toast('Note added. It is under Details › Notes.'); } };
  p.querySelector('[data-ink]').onclick = () => { const k = kind(); UI.close(); writeReviewNote(type, id, k); };
}
function selectionBar() {
  const ids = [...view.sel];
  if (!EDIT || !ids.length || view.tool === 'zone' || document.querySelector('#drawing-presentation')) { UI.select(''); return; }
  const n = ids.length === 1 && byId(ids[0]), e = ids.length === 1 && edgeById(ids[0]), z = ids.length === 1 && zoneById(ids[0]), ns = ids.map(byId).filter(Boolean);
  if (ids.length === 1 && !n && !e && !z) { UI.select(''); return; }
  const btn = (k, label, title = '', x = '') => `<button type="button" data-bar="${k}" title="${esc(title || label)}" ${x}>${label}</button>`, sep = '<i class="ui-sep"></i>';
  const dot = c => btn('colour', `<i class="ui-dot" style="--c:var(--c-${c})"></i>`, 'Colour'), tail = sep + btn('details', 'Details', 'Everything about this', `aria-pressed="${detailsOpen()}"`) + btn('more', '⋯', 'More actions');
  let html, quick = null;
  if (n) {
    quick = n.logic && quickValue(Decisions.model(doc), n.id);
    const shape = SHAPES.find(s => s[0] === n.shape)?.[1] || 'Box';
    const icon = n.logic ? esc(BLOCK_ICONS[n.logic.op] || '') : `<svg viewBox="-5 -4 42 30" class="f-${n.color}"><g class="node">${shapeSVG(n.shape, 32, 22)}</g></svg>`;
    html = `<span class="ui-name">${esc(n.name)}</span>` + btn('type', `${icon} ${esc(n.logic ? Decisions.names[n.logic.op] : shapeName(shape))} ▾`, 'Box type') + (quick?.html || '') + dot(n.color)
      + (!n.logic && !isContainer(n) && doc.edges.some(x => isPowerType(typeKeyOfTag(tagOf(x)))) ? btn('rail', 'Rail ▾', 'Power rail') : '') + btn('connect', 'Connect', 'Then tap the other box') + btn('note', 'Note') + tail;
  } else if (e) {
    const t = tagOf(e);
    html = `<span class="ui-name">${esc(t?.name || 'Connection')}</span>` + btn('tag', `<i class="ui-dot" style="--c:var(--c-${t?.color || 'slate'})"></i> ${esc(t?.name || 'Connection type')} ▾`, 'What this connection carries') + btn('line', 'Line ▾', 'Line, arrows and route')
      + ((e.taps || []).length || routeOf(e) === 'bus' ? btn('branch', 'Add box', 'Then tap the box to add') : btn('swap', '⇄', 'Reverse direction')) + btn('note', 'Note') + tail;
  } else if (z) html = `<span class="ui-name">Routing area</span>` + btn('zone', z.kind === 'channel' ? 'Channel' : 'Keep-out', 'Switch between channel and keep-out') + btn('delete', 'Delete');
  else html = `<span class="ui-name">${ids.length} selected</span>` + (ns.length ? dot(view.newColor) : '') + (ns.length > 1 ? btn('align', 'Align ▾') + btn('bus', 'Join on a bus') : '') + (vennOffered() ? btn('venn', 'Convert to Venn', 'Mix the colours where the shapes overlap, and name the overlaps') : '') + (ns.length < ids.length ? btn('line', 'Line ▾') : '') + (ns.length ? btn('dup', 'Duplicate') : '') + btn('delete', 'Delete') + btn('more', '⋯', 'More actions');
  UI.select(ids.join(), html, root => {
    quick?.bind(root, logic => setDrawingLogic(n.id, logic, false));
    root.onclick = ev => { const b = ev.target.closest('[data-bar]'); if (b) barAction(b.dataset.bar, b, { ids, n, e, z, ns }); };
  }, selectionRect, selectionAround);
}
function selectionRect() {
  const rs = [...view.sel].map(id => layer.querySelector(`[data-node="${CSS.escape(id)}"]`) || layer.querySelector(`[data-pill="${CSS.escape(id)}"]`) || layer.querySelector(`[data-edge="${CSS.escape(id)}"] .line`) || layer.querySelector(`[data-zone="${CSS.escape(id)}"]`)).filter(Boolean).map(x => x.getBoundingClientRect());
  if (!rs.length) return null;
  const left = Math.min(...rs.map(r => r.left)), top = Math.min(...rs.map(r => r.top)), right = Math.max(...rs.map(r => r.right)), bottom = Math.max(...rs.map(r => r.bottom));
  return { left, top, right, bottom, width: right - left };
}
function barAction(k, b, { ids, n, e, z, ns }) {
  switch (k) {
    case 'type': pickBoxType(b, n); break;
    case 'colour': colourPop(b, n?.color, c => { view.newColor = c; mutate(() => ns.forEach(x => { x.color = c; })); }); break;
    case 'rail': boxRailMenu([n], b); break;
    case 'connect': setTool('connect'); view.pendingFrom = n.id; renderCanvas(); renderTop(); toast('Now tap the box to connect to'); break;
    case 'note': notePop(b, n ? 'node' : 'edge', ids[0]); break;
    case 'tag': openInsert('tags'); break;
    case 'branch': view.branchFor = e.id; setTool('connect'); toast('Tap the box to add'); break;
    case 'swap': mutate(() => { const [x, y, ...r] = endsOf(e); setEnds(e, [y, x, ...r]); }); break;
    case 'line': { const s = e || edgeById(ids.find(edgeById)), bus = routeOf(s) === 'bus';
      actPop(b, `<div class="fld"><span>Line</span>${seg('style', s.style, [['solid', lineIcon('solid', 'none')], ['dashed', lineIcon('dashed', 'none')], ['dotted', lineIcon('dotted', 'none')]])}</div>
        <div class="fld"><span>Arrows</span>${seg('arrow', s.arrow, [['none', lineIcon('solid', 'none')], ['end', lineIcon('solid', 'end')], ['both', lineIcon('solid', 'both')]])}</div>
        <div class="fld"><span>Route</span>${seg('route', s.route || '', [...(bus ? [] : [['', 'Default']]), ...ROUTE_OPTS, BUS_OPT])}</div>`, 'Line'); break; }
    case 'align': actPop(b, `<div class="fld"><span>Align and arrange</span>${alignButtons()}</div>`, 'Align'); break;
    case 'bus': makeBus(ns); break;
    case 'venn': toVenn(); break;
    case 'zone': mutate(() => { z.kind = z.kind === 'channel' ? 'keepout' : 'channel'; }); break;
    case 'dup': duplicateSel(); break;
    case 'delete': deleteSel(); break;
    case 'details': if (detailsOpen()) { if (Phone.pinned) ls.set('linkboard.pin', '0'); hideDetails(); render(); } else { openProperties(); selectionBar(); } break;
    case 'more': { const r = b.getBoundingClientRect(), t = layer.querySelector(`[data-node="${CSS.escape(ids[0])}"],[data-edge="${CSS.escape(ids[0])}"]`); canvasMenu({ target: t || svg, clientX: r.left, clientY: r.bottom + 6 }); break; }
  }
}

/* ---- Insert */
let insertAll = false;
function renderInsert() {
  const q = $('#ins-search').value.trim().toLowerCase();
  const card = ([s, l]) => `<button class="shape-btn" draggable="true" data-shape="${s}" title="${esc(l)}: click to add, or drag onto the drawing">${shapeIcon(s, 32, s === 'pill' ? 13 : 22)}${esc(shapeName(l))}</button>`;
  const shapes = SHAPES.filter(([s, l]) => !q || (l + ' shape box').toLowerCase().includes(q));
  const extra = [['busline', '⟂', 'Bus line', 'bus line network trunk'], ['example', '▶', 'Example', 'decision example logic scenario'], ['system', '▣', 'Save selection as a part', 'save subsystem part library']].filter(([k, , l, w]) => q ? (l + w).toLowerCase().includes(q) : k !== 'system' || view.sel.size)
    .map(([k, i, l]) => `<button data-insert="${k}"${k === 'example' ? ' data-example' : ''}><b>${i}</b>${l}</button>`).join('');
  $('#ins-shapes').innerHTML = shapes.length ? `<h5 class="ins-h5">Shapes</h5><div class="ui-grid" id="shape-grid">${(q || insertAll ? shapes : shapes.slice(0, 9)).map(card).join('')}${q || insertAll ? '' : '<button data-more-shapes><b>…</b>All shapes</button>'}${q ? '' : extra}</div>` : '';
  $('#ins-blocks').innerHTML = blockGrid(q, '', false, true);
  $('#ins-more').innerHTML = q && extra ? `<div class="ui-grid" style="margin-top:6px">${extra}</div>` : '';
}
function openInsert(tab = 'shapes') {
  UI.close(); closeMenu();
  view.ltab = tab; insertAll = false;
  if (tab === 'shapes') { $('#ins-search').value = ''; partSearch = ''; }
  appEl.classList.add('show-left'); appEl.classList.toggle('insert-types', tab !== 'shapes');
  if (Phone.on) appEl.classList.remove('show-right');
  renderPalette(); $('#left').scrollTop = 0;
  if (!Phone.on) $(tab === 'shapes' ? '#ins-search' : tab === 'tags' ? '#tag-search' : '#sig-new-name').focus({ preventScroll: true });
}
$('#ins-search').addEventListener('input', e => { partSearch = e.target.value; renderInsert(); renderParts(); });
$('#left').addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); appEl.classList.remove('show-left'); if (view.armSig) { view.armSig = null; renderPalette(); renderTop(); } } });
document.addEventListener('pointerdown', e => { if (appEl.classList.contains('show-left') && !e.target.closest('#left,#sel-bar,[data-cmd=insert],dialog,#menu,.ui-pop')) appEl.classList.remove('show-left'); }, true);
/* An empty spot near the middle of what is on screen. */
function freeSpot(w, h) {
  const m = insets(), r = stageRect(), c = toWorld(r.left + m.l + (r.width - m.l - m.r) / 2, r.top + m.t + (r.height - m.t - m.b) / 2);
  const taken = p => doc.nodes.some(b => !isHidden(b) && !(isContainer(b) && p.x > b.x && p.y > b.y && p.x + w < b.x + b.w && p.y + h < b.y + b.h) && b.x < p.x + w + 12 && p.x < b.x + b.w + 12 && b.y < p.y + h + 12 && p.y < b.y + b.h + 12);
  const wires = [...layer.querySelectorAll('.edge .line')].flatMap(l => { const n = l.getTotalLength?.() || 0, k = Math.min(60, Math.ceil(n / 14)); return Array.from({ length: k + 1 }, (_, j) => l.getPointAtLength(n * j / (k || 1))); });
  const crossed = p => wires.some(q => q.x > p.x - 8 && q.x < p.x + w + 8 && q.y > p.y - 8 && q.y < p.y + h + 8);
  for (const clear of [true, false]) for (let i = 0; i < 400; i++) { const a = i * 2.4, d = 26 * Math.sqrt(i), p = { x: snap(c.x + d * Math.cos(a) - w / 2), y: snap(c.y + d * Math.sin(a) * .7 - h / 2) }; if (!taken(p) && !(clear && crossed(p))) return p; }
  return { x: snap(c.x), y: snap(c.y) };
}
function insertThing(kind, id) {
  appEl.classList.remove('show-left');
  if (kind === 'block') { placeDrawingBlock(id); return; }
  const part = kind === 'part' && partById(id), big = part?.system?.nodes.find(n => !n.parent), w = big?.w || part?.w || 150, h = big?.h || part?.h || 90, p = freeSpot(w, h);
  if (kind === 'shape') view.newShape = id;
  placeBox({ x: p.x + w / 2, y: p.y + h / 2 }, kind === 'shape' ? id : view.newShape, { part: part ? id : null });
  const made = byId([...view.sel][0]), box = made && layer.querySelector(`[data-node="${CSS.escape(made.id)}"]`)?.getBoundingClientRect();
  if (box && (box.right > innerWidth - 10 || box.bottom > innerHeight - 80 || box.left < 10 || box.top < 64)) fitView();
}
$('#left').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.hasAttribute('data-all-blocks')) { $('#ins-blocks').innerHTML = blockGrid('', '', true, true); return; }
  if (b.hasAttribute('data-more-shapes')) { insertAll = true; renderInsert(); return; }
  if (b.dataset.block) insertThing('block', b.dataset.block);
  else if (b.dataset.insert === 'busline') { appEl.classList.remove('show-left'); setTool('busline'); }
  else if (b.dataset.insert === 'example') { appEl.classList.remove('show-left'); logicExample(); }
  else if (b.dataset.insert === 'system') { appEl.classList.remove('show-left'); saveSystem(); }
});

/* ---- Find: everything on the drawing and every command */
const COMMANDS = [
  ['Insert a shape, part or logic box', 'insert'], ['Edit the drawing title, routes and plan', 'drawing', 'Details'], ['Scenarios', 'scenarios', 'Details'], ['Convert to Venn diagram', 'venn', 'Selection'],
  ['Checks', 'checks', 'Tools'], ['Review notes', 'annotations', 'Tools'], ['Engineering budgets', 'budget', 'Tools'], ['Plan, hours and timeline', 'summary', 'Tools'], ['Event walkthrough', 'events', 'Tools'], ['Interface library', 'iface-mgr', 'Tools'], ['Save selection as a part', 'system-save', 'Tools'],
  ['Show or hide power connections', 'power-visibility', 'View'], ['Show individual signals', 'detail', 'View'], ['Connection types', 'types', 'View'], ['Signals', 'signals', 'View'], ['Minimap', 'minimap', 'View'], ['Filter layers', 'menu-filter', 'View'], ['Fit to screen', 'fit', 'View'], ['Light or dark theme', 'theme', 'View'],
  ['Tidy routes and arrange automatically', 'menu-route', 'Tools'], ['New drawing', 'menu-new', 'File'], ['Open a saved drawing', 'menu-drafts', 'File'], ['Compare revisions', 'revisions', 'File'], ['Recovery copies', 'recover', 'File'], ['Import from Altium, KiCad or Mermaid', 'menu-import', 'File'],
  ['Share a link', 'share-link', 'Share'], ['Export image or PDF', 'export', 'Share'], ['Export BOM or netlist', 'menu-data', 'Share'], ['Turn into slides', 'slides', 'Share'],
  ['Draw over the diagram', 'draw-ink', 'Pen'], ['Pen editing', 'pen-mode', 'Pen'], ['Notes page', 'ink-notes', 'Pen'], ['Undo', 'undo'], ['Redo', 'redo'],
];
const VIEW_COMMANDS = new Set(['summary', 'events', 'annotations', 'detail', 'fit', 'theme', 'minimap', 'power-visibility', 'menu-filter', 'ink-notes', 'checks']);
function findAnything() {
  const at = $('[data-cmd=jump]');
  UI.finder(at, 'Find a box, signal or command', q => {
    const cmds = COMMANDS.filter(([l, c]) => (EDIT || VIEW_COMMANDS.has(c)) && l.toLowerCase().includes(q)).map(([label, c, kind]) => ({ label, kind: kind || 'Command', fn: () => command(c, at) }));
    const things = collectJumpItems(q).map(it => ({ label: it.label, kind: it.kind, fn: () => { jumpItems = [it]; executeJump(0); } }));
    return q ? [...cmds.slice(0, 6), ...things, ...cmds.slice(6)] : [...things.slice(0, 5), ...cmds];
  });
}
