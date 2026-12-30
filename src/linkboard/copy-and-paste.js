/* ------------------------------------------------------------------ copy and paste
   A copy is JSON text on the system clipboard, so it reaches other tabs, other diagrams and
   Side quest. A copy is also kept here for the context menu, which cannot read the system
   clipboard over plain http. Plain text pastes as boxes, one per line. */
let clipMem = null;
const typingNow = () => { const a = document.activeElement; return !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable); };
const textSelected = () => { const s = getSelection(); return !!s && !s.isCollapsed && String(s).trim() !== ''; };
function clipOfSel() {
  const roots = [...view.sel].map(byId).filter(Boolean).filter(n => !ancestors(n).some(a => view.sel.has(a.id)));
  if (!roots.length) return null;
  const nodes = roots.flatMap(r => [r, ...descendants(r.id)]), ids = new Set(nodes.map(n => n.id));
  const edges = doc.edges.filter(e => endNodes(e).length && endNodes(e).every(x => ids.has(x)));
  const tagIds = new Set(edges.map(e => e.tag).filter(Boolean));
  return JSON.parse(JSON.stringify({ linkboard: 1, kind: 'boxes', doc: doc.id,
    nodes: nodes.map(n => ({ ...n, parent: ids.has(n.parent) ? n.parent : null, _parent: ids.has(n.parent) ? undefined : n.parent || undefined })), edges, tags: doc.tags.filter(t => tagIds.has(t.id)),
    signals: (doc.signals || []).filter(s => nodes.some(n => n.sigs?.some(a => a.signal === s.id))) }));
}
/* From a menu there is no copy event, so one is raised: over plain http that is the only way
   to reach the system clipboard. */
let forcedCopy = null;
function copySel(cut, viaEvent) {
  const c = clipOfSel(); if (!c) return null;
  const text = JSON.stringify(c); clipMem = text; ls.set('linkboard.clip', text);
  if (!viaEvent) { if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).catch(() => {}); else { forcedCopy = text; try { document.execCommand('copy'); } catch (_) {} forcedCopy = null; } }
  if (cut && EDIT) deleteSel('Cut');
  return text;
}
async function readClip() {
  if (navigator.clipboard?.readText && window.isSecureContext) { try { const t = await navigator.clipboard.readText(); if (t) return t; } catch (_) {} }
  return clipMem || ls.get('linkboard.clip') || '';
}
/* Side quest boxes become Linkboard boxes: slides are 1600 wide, so they are scaled down, and
   a group frame becomes a container for the boxes inside it. */
function fromSideQuest(c) {
  const bs = (c.boxes || []).filter(b => !['bar', 'term'].includes(b.shape)), k = .55, ids = new Set(bs.map(b => b.id));
  const inside = (b, g) => b !== g && b.x >= g.x && b.y >= g.y && b.x + b.w <= g.x + g.w && b.y + b.h <= g.y + g.h;
  const nodes = bs.map(b => ({ id: b.id, name: b.label || 'Box', ...(b.venn ? { venn: b.venn } : {}), shape: b.venn && b.lbShape ? b.lbShape : b.shape === 'circle' ? 'ellipse' : b.shape === 'pill' ? 'pill' : b.shape === 'sticky' ? 'note' : 'rounded', color: COLOR_DEF[b.color] ? b.color : 'slate',
    x: snap(b.x * k), y: snap(b.y * k), w: snap(Math.max(100, b.w * k)), h: snap(Math.max(50, b.h * k)), parent: bs.find(g => g.shape === 'group' && inside(b, g))?.id || null, props: b.sub ? [['Detail', b.sub]] : [], notes: b.info || '', ports: [] }));
  const edges = (c.links || []).filter(l => ids.has(l.from) && ids.has(l.to)).map(l => ({ id: l.id || uid('e'), from: l.from, to: l.to, tag: null, label: l.label || '', style: l.style === 'dashed' ? 'dashed' : 'solid', arrow: l.arrow === false ? 'none' : 'end', note: l.detail || '' }));
  return { linkboard: 1, kind: 'boxes', nodes, edges, tags: [] };
}
function pasteText(text, at) {
  if (!EDIT || !text) return false;
  let c = null; try { c = JSON.parse(text); } catch (_) {}
  if (c && c.sidequest && c.kind === 'boxes') c = fromSideQuest(c);
  if (c && c.linkboard && c.nodes?.length) { pasteData(c, at); return true; }
  if (c && typeof c === 'object') return false;
  const names = String(text).split(/\r?\n/).map(x => x.trim()).filter(Boolean).slice(0, 24); if (!names.length) return false;
  const r = stageRect(), p0 = at || toWorld(r.left + r.width / 2, r.top + r.height / 2), cols = Math.min(4, names.length);
  const nodes = names.map((name, i) => ({ id: uid('n'), name: name.slice(0, 80), shape: view.newShape || 'rounded', color: view.newColor, x: snap(p0.x + (i % cols) * 180 - (cols * 180 - 30) / 2), y: snap(p0.y + Math.floor(i / cols) * 90 - 30), w: 150, h: 60, parent: null, props: [], notes: '', ports: [] }));
  pasteData({ linkboard: 1, nodes, edges: [], tags: [] }, null, true);
  return true;
}
function pasteData(c, at, asIs, system=null) {
  const map = new Map(c.nodes.map(n => [n.id, asIs ? n.id : uid('n')])), roots = [];
  mutate(() => {
    const tmap = new Map();
    for (const t of c.tags || []) {
      const k = typeKeyOfTag(t), same = tagById(t.id);
      const compatibleTag=x=>typeKeyOfTag(x)===k && cleanVolts(x.volts)===cleanVolts(t.volts) &&
        (!system || (x.name===t.name && x.signals.length===t.signals.length && x.signals.every((s,j)=>s.name===t.signals[j].name && s.detail===t.signals[j].detail)));
      const hit = same && compatibleTag(same) ? same : doc.tags.find(compatibleTag);
      if (hit) tmap.set(t.id, hit.id); else { const nt = { ...structuredClone(t), id: uid('t') }; doc.tags.push(nt); tmap.set(t.id, nt.id); }
    }
    /* Signals join by name: pasted boxes go onto the drawing's signal of the same name. */
    const smap = new Map();
    for (const s of c.signals || []) { const hit = (doc.signals ||= []).find(x => x.name.toUpperCase() === String(s.name).toUpperCase()); if (hit) smap.set(s.id, hit.id); else { const ns = { ...structuredClone(s), id: uid('g') }; doc.signals.push(ns); smap.set(s.id, ns.id); } }
    const x0 = Math.min(...c.nodes.map(n => n.x)), y0 = Math.min(...c.nodes.map(n => n.y));
    let dx = 0, dy = 0;
    if (asIs) { /* placed already */ }
    else if (at) { dx = snap(at.x - x0); dy = snap(at.y - y0); }
    else { dx = dy = 30; for (let i = 0; i < 20 && doc.nodes.some(n => c.nodes.some(m => Math.abs(n.x - m.x - dx) < 3 && Math.abs(n.y - m.y - dy) < 3)); i++) { dx += 30; dy += 30; } }
    const sh = p => ({ ...p, x: p.x + dx, y: p.y + dy });
    const copies = c.nodes.map(n => { const o = { ...JSON.parse(JSON.stringify(n)), id: map.get(n.id), x: n.x + dx, y: n.y + dy, parent: map.get(n.parent) || null };
      if(system && !o.parent) { o.parent=system.parent; o.systemId=system.id; }
      if (!o.parent && !at && n._parent && byId(n._parent)) o.parent = n._parent;
      delete o._parent; o.ports = Array.isArray(o.ports) ? o.ports : []; o.props = o.props || [];
      if (o.sigs) { o.sigs = o.sigs.filter(a => smap.has(a.signal)).map(a => ({ ...a, signal: smap.get(a.signal) })); if (!o.sigs.length) delete o.sigs; }
      if (!map.has(n.parent)) roots.push(o.id); return o; });
    newVennIds(copies);
    doc.nodes.push(...copies);
    for (const e0 of c.edges || []) {
      const e = JSON.parse(JSON.stringify(e0)), H = e.bus ? (e.bus.axis || lastRoutes.get(e0.id)?.bl?.axis || 'h') === 'h' : true;
      Object.assign(e, { id: uid('e'), from: map.get(e.from) || null, to: map.get(e.to) || null, tag: tmap.get(e.tag) || null,
        taps: (e.taps || []).map(t => ({ ...t, node: map.get(t.node) })), waypoints: (e.waypoints || []).map(sh), hub: e.hub ? sh(e.hub) : null, path: e.path ? { ...e.path, pts: e.path.pts.map(sh) } : null });
      if (e.pinMap) {
        const prev = c.tags.find(t => t.id === e0.tag), next = tagById(e.tag);
        e.pinMap = e.pinMap.flatMap(m => {
          const sig = prev?.signals?.find(s => s.id === m.signalId);
          const matches = next?.signals?.filter(s => s.name === sig?.name);
          const signalId = next?.signals?.find(s => s.id === m.signalId)?.id || (matches?.length === 1 && matches[0].id);
          return signalId && map.has(m.node) ? [{...m, signalId, node:map.get(m.node)}] : [];
        });
      }
      if (e.omit || e.netNames) {
        const prev = c.tags.find(t => t.id === e0.tag), next = tagById(e.tag);
        const sid = id => { const sig = prev?.signals?.find(s => s.id === id), m = next?.signals?.filter(s => s.name === sig?.name);
          return next?.signals?.find(s => s.id === id)?.id || (m?.length === 1 && m[0].id); };
        if (e.omit) { e.omit = e.omit.flatMap(o => { const s = sid(o.signalId); return s && (!o.node || map.has(o.node)) ? [o.node ? { signalId: s, node: map.get(o.node) } : { signalId: s }] : []; }); if (!e.omit.length) delete e.omit; }
        if (e.netNames) { e.netNames = Object.fromEntries(Object.entries(e.netNames).map(([k, v]) => [sid(k), v]).filter(([k]) => k)); if (!Object.keys(e.netNames).length) delete e.netNames; }
      }
      if (e.bus) { const along = H ? dx : dy, across = H ? dy : dx; e.bus = { ...e.bus, pos: e.bus.pos == null ? e.bus.pos : e.bus.pos + across, a: e.bus.a == null ? e.bus.a : e.bus.a + along, b: e.bus.b == null ? e.bus.b : e.bus.b + along }; }
      e.style = e.style || 'solid'; e.arrow = e.arrow || 'none';
      if (e.from || e.to || e.bus) doc.edges.push(e);
    }
    copies.forEach(n => { if (n.parent) growToFit(n); });
    view.sel = new Set(roots);
  });
  /* Bring the pasted boxes into view if they landed off screen. */
  const ns = roots.map(byId).filter(Boolean); if (!ns.length) return;
  const r = stageRect(), a = toWorld(r.left, r.top), b = toWorld(r.right, r.bottom);
  const bx = { x0: Math.min(...ns.map(n => n.x)), y0: Math.min(...ns.map(n => n.y)), x1: Math.max(...ns.map(n => n.x + n.w)), y1: Math.max(...ns.map(n => n.y + n.h)) };
  if (bx.x1 < a.x || bx.x0 > b.x || bx.y1 < a.y || bx.y0 > b.y) { view.tx = r.width / 2 - (bx.x0 + bx.x1) / 2 * view.k; view.ty = r.height / 2 - (bx.y0 + bx.y1) / 2 * view.k; applyTransform(); }
  toast(`Pasted ${c.nodes.length} box${c.nodes.length > 1 ? 'es' : ''}`);
}
document.addEventListener('copy', e => {
  if (forcedCopy) { e.clipboardData.setData('text/plain', forcedCopy); e.preventDefault(); return; }
  if (typingNow() || textSelected() || $('#dlg').open) return;
  const t = copySel(false, true); if (!t) return;
  e.clipboardData.setData('text/plain', t); e.preventDefault();
  const n = JSON.parse(t).nodes.length; toast(`Copied ${n} box${n > 1 ? 'es' : ''}`);
});
document.addEventListener('cut', e => {
  if (!EDIT || typingNow() || textSelected() || $('#dlg').open) return;
  const t = copySel(true, true); if (!t) return;
  e.clipboardData.setData('text/plain', t); e.preventDefault();
});
document.addEventListener('paste', e => {
  if (!EDIT || typingNow() || $('#dlg').open) return;
  const t = e.clipboardData?.getData('text/plain') || clipMem || '';
  if (pasteText(t, null)) e.preventDefault();
});
svg.addEventListener('wheel', e => {
  e.preventDefault();
  const r = stageRect(), sx = e.clientX - r.left, sy = e.clientY - r.top;
  const mouseLike = e.deltaMode === 1 || (Math.abs(e.deltaY) >= 40 && e.deltaX === 0 && Number.isInteger(e.deltaY));
  if (e.ctrlKey || e.metaKey || mouseLike) zoomAt(sx, sy, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)));
  else { view.tx -= e.deltaX; view.ty -= e.deltaY; applyTransform(); }
  hideTip();
}, { passive: false });
function startPinch() {
  const [a, b] = [...pointers.values()], r = stageRect();
  pinch = { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, m0: { x: (a.x + b.x) / 2 - r.left, y: (a.y + b.y) / 2 - r.top }, k0: view.k, tx0: view.tx, ty0: view.ty };
  overlay.innerHTML = ''; dropTarget = null;
}
function updatePinch() {
  const [a, b] = [...pointers.values()]; if (!a || !b) return; const r = stageRect();
  const d = Math.hypot(a.x - b.x, a.y - b.y), m = { x: (a.x + b.x) / 2 - r.left, y: (a.y + b.y) / 2 - r.top };
  const k = Math.min(4, Math.max(.12, pinch.k0 * d / pinch.d0));
  view.k = k; view.tx = m.x - (pinch.m0.x - pinch.tx0) * (k / pinch.k0); view.ty = m.y - (pinch.m0.y - pinch.ty0) * (k / pinch.k0);
  applyTransform();
}

/* hover tooltip */
function updateHover(e) {
  const t = e.target;
  const el = t.closest('[data-sig],[data-pill],[data-edge],[data-agg],[data-node]');
  penHover(e.pointerType === 'pen' ? el : null);
  if (!el || t.closest('[data-handle],[data-resize],[data-collapse]')) { hideTip(); return; }
  const key = el.dataset.sig ? 's:' + el.dataset.sig : el.dataset.pill ? 'e:' + el.dataset.pill : el.dataset.edge ? 'e:' + el.dataset.edge : el.dataset.agg ? 'a:' + el.dataset.agg : 'n:' + el.dataset.node;
  if (key !== hoverKey) {
    hoverKey = key;
    const [k, id] = [key[0], key.slice(2)];
    const html = k === 's' ? tipSignal(id) : k === 'e' ? tipEdge(edgeById(id)) : k === 'a' ? tipAgg(aggMap.get(id)) : tipNode(byId(id));
    if (!html) { hideTip(); return; }
    const shown = tip.style.display === 'block'; tip.innerHTML = html; tip.style.display = 'block';
    tip.classList.toggle('late', !shown);
  }
  const tw = tip.offsetWidth, th = tip.offsetHeight;
  let x = e.clientX + 16, y = e.clientY + 16;
  /* A box's card stands beside the box, so it never covers what it describes. */
  if (el.dataset.node && !isContainer(byId(el.dataset.node))) {
    const r = el.getBoundingClientRect(); x = r.right + 14; y = Math.min(r.top, innerHeight - th - 90);
    if (x + tw > innerWidth - 8) x = r.left - tw - 14;
    if (x < 8) { x = Math.max(8, Math.min(r.left, innerWidth - tw - 8)); y = r.bottom + 14; }
  } else if (x + tw > innerWidth - 8) x = e.clientX - tw - 12;
  if (y + th > innerHeight - 8) y = e.clientY - th - 12;
  tip.style.left = Math.max(8, x) + 'px'; tip.style.top = Math.max(8, y) + 'px';
}
function hideTip() { hoverKey = null; tip.style.display = 'none'; penHover(null); }
function tipEdge(e) {
  if (!e) return '';
  const t = tagOf(e), col = t?.color || 'slate';
  return `<div class="tt-h"><span class="sw" style="background:var(--c-${col})"></span><b>${esc(t?.name || e.label || 'Connection')}</b>${t?.cat ? `<span class="muted">${esc(t.cat)}</span>` : ''}</div>
    <div class="tt-r">${endsText(e)}</div>${t && e.label ? `<div>${esc(e.label)}</div>` : ''}
    ${t ? sigTable(t, e) : ''}${t?.note ? `<div class="tt-note">${esc(t.note)}</div>` : ''}${e.note ? `<div class="tt-note">${esc(e.note)}</div>` : ''}
    ${(lastChecks.byEdge.get(e.id) || []).length ? problemsHTML(lastChecks.byEdge.get(e.id)) : ''}
    ${t && t.signals.length ? `<div class="tt-hint">Click the name to ${isExploded(e) ? 'hide' : 'show'} signals · right-click for signals, nets and breakouts</div>` : ''}`;
}
function tipSignal(id) {
  const [eid, sid] = id.split('|'), e = edgeById(eid), t = tagOf(e), s = e && sigs(e).find(x => x.id === sid); if (!s) return '';
  const net = conductive(t) && computeNets().byRow.get(rowKeyOf(e, s)), dir = SIG_DIRS.find(x => x[0] === sigDir(t, s))?.[1];
  const ends = endsOf(e).map((en, k) => `${esc(byId(en.node)?.name || '')} · ${esc(k ? farName(s.name) : s.name)}`).join('<br>');
  return `<div class="tt-h"><span class="sw" style="background:var(--c-${t?.color || 'slate'})"></span><b>${esc(s.name)}</b><span class="muted">${esc(t?.name || '')}</span></div>
    ${s.detail ? `<div>${esc(s.detail)}</div>` : ''}${net ? `<div class="tt-r">Net <b>${esc(net.name)}</b>${net.named ? '' : ' (unnamed)'} · ${net.edges.size} connection${net.edges.size === 1 ? '' : 's'}</div>` : ''}
    ${dir && sigDir(t, s) ? `<div class="tt-r">Direction: ${esc(dir)}</div>` : ''}<div class="tt-r">${ends}</div>
    ${net ? `<div class="tt-hint">Click to highlight the net${EDIT ? ' · double-click to name it' : ''} · right-click for more</div>` : ''}`;
}
function tipAgg(it) {
  if(it?.kind==='bus') return `<div class="tt-h"><b>${esc(byId(it.e.from).name)} · ${esc(trunkLabel(it))}</b></div>
    ${it.edges.map(e=>`<div class="tt-r">${esc(byId(e.to).name)} · ${esc(budgetBadges?.wires?.get(e.id)?.label || tagOf(e).name)}</div>`).join('')}
    <div class="tt-hint">Click to select a branch</div>`;
  if (!it) return '';
  return `<div class="tt-h"><b>${it.edges.length} connections</b><span class="muted">collapsed</span></div><div class="tt-r">${esc(byId(it.ends[0].nid)?.name)} ⇄ ${esc(byId(it.ends[1].nid)?.name)}</div>
    <table class="sigs">${it.edges.map(e => { const t = tagOf(e); return `<tr><td><span class="sw" style="background:var(--c-${t?.color || 'slate'})"></span> ${esc(t?.name || e.label || 'Link')}</td><td>${endsText(e)}</td></tr>`; }).join('')}</table>
    <div class="tt-hint">Click to expand the collapsed box</div>`;
}
function tipNode(n) {
  if (!n) return '';
  const cont = isContainer(n), kv = [];
  if (n.owner) kv.push(['Owner', esc(n.owner)]); if (n.hours) kv.push(['Hours', fmtH(+n.hours)]);
  if (cont && hours(n)) kv.push(['Total', fmtH(hours(n))]);
  if (n.status) kv.push(['Status', STATUSES.find(s => s[0] === n.status)?.[1]]); if (n.due) kv.push(['Due', esc(n.due)]);
  for (const [k, v] of n.props || []) if (k || v) kv.push([esc(k), esc(v)]);
  if (n.ports?.length) kv.push(['Ports', `<span class="tt-ports">${n.ports.map(p => `<b>${esc(p.name)}</b><span>${esc(typeName(p.type))}</span><i>${[p.dir !== 'bidir' && p.dir, isPowerType(p.type) && voltsOf(p) && fmtV(voltsOf(p)), p.addr && '@' + esc(p.addr)].filter(Boolean).join(' ')}</i>`).join('')}</span>`]);
  const np = (lastChecks.byNode.get(n.id) || []).concat(...doc.edges.filter(e => endNodes(e).includes(n.id)).map(e => (lastChecks.byEdge.get(e.id) || []).filter(p => p.node === n.id)));
  if (!kv.length && !n.notes && !cont && !np.length) return '';
  return `<div class="tt-h"><span class="sw" style="background:var(--c-${n.color})"></span><b>${esc(n.name)}</b>${cont ? `<span class="muted">${descendants(n.id).length} inside</span>` : ''}</div>
    ${kv.length ? `<dl class="kv">${kv.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>` : ''}${n.notes ? `<div class="tt-note">${esc(n.notes)}</div>` : ''}${np.length ? problemsHTML(np) : ''}`;
}

