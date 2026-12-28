/* ------------------------------------------------------------------ M2: scale, navigation, drill-down, filters & auto-layout */

/* ---------- Drill-down & view filters ---------- */
function inDrillScope(n) {
  if (!view.drillId) return true;
  if (n.id === view.drillId) return true;
  return ancestors(n).some(a => a.id === view.drillId);
}
function isBoundaryExternal(n) {
  if (!view.drillId || inDrillScope(n)) return false;
  return doc.edges.some(e => {
    const ns = endNodes(e);
    return ns.includes(n.id) && ns.some(id => { const x = byId(id); return x && inDrillScope(x) && x.id !== view.drillId; });
  });
}
function isFilteredHidden(n) {
  if (view.drillId && !inDrillScope(n) && !isBoundaryExternal(n)) return true;
  if (view.filter?.subsystem) {
    const sub = view.filter.subsystem;
    if (n.id !== sub && !ancestors(n).some(a => a.id === sub) && !descendants(sub).some(d => d.id === n.id)) {
      /* Keep boxes connected to the isolated subsystem if dim mode, hide if hide mode */
      if (view.filter.hide) return true;
    }
  }
  return false;
}
function edgeMatchesFilter(e) {
  if (!view.filter) return true;
  const f = view.filter;
  if (f.cat) {
    const t = tagOf(e), cat = t?.cat || TPL.get(t?.src)?.cat || 'Untagged';
    const elec = ['Power', 'Communications', 'Signals'];
    if (f.cat === 'Electrical') { if (!elec.includes(cat)) return false; }
    else if (cat !== f.cat) return false;
  }
  if (f.subsystem) {
    const inside = id => id === f.subsystem || ancestors(byId(id) || {}).some(a => a.id === f.subsystem);
    if (!endNodes(e).some(inside)) return false;
  }
  return true;
}

function drillInto(containerId) {
  const n = byId(containerId);
  if (!n || !isContainer(n)) return;
  if (n.collapsed) mutate(() => { n.collapsed = false; });
  view.drillId = containerId;
  view.sel.clear();
  render();
  fitViewToNodes([n, ...descendants(containerId)]);
  toast(`Drilled into ${n.name} — Esc to go up`);
}
function drillUp() {
  if (!view.drillId) return;
  const cur = byId(view.drillId);
  view.drillId = cur?.parent && isContainer(byId(cur.parent)) ? cur.parent : null;
  render();
  if (view.drillId) fitViewToNodes([byId(view.drillId), ...descendants(view.drillId)]);
  else fitView();
}
function renderDrillBar() {
  const el = $('#drill-bar'); if (!el) return;
  const parts = [];
  if (view.drillId) {
    const cur = byId(view.drillId);
    if (!cur) { view.drillId = null; }
    else {
      const chain = [...ancestors(cur).reverse(), cur];
      parts.push(`<span class="db-crumbs"><button class="db-btn" data-drill="">Diagram</button>${chain.map((c, i) => ` › <button class="db-btn${i === chain.length - 1 ? ' cur' : ''}" data-drill="${c.id}">${esc(c.name)}</button>`).join('')}</span>`);
    }
  }
  if (view.filter?.cat || view.filter?.subsystem) {
    const lbl = [view.filter.cat, view.filter.subsystem ? 'Subsystem: ' + (byId(view.filter.subsystem)?.name || '') : ''].filter(Boolean).join(' · ');
    parts.push(`<span class="db-flt">View: <b>${esc(lbl)}</b> <button class="db-btn" data-filter-clear="1">Reset</button></span>`);
  }
  el.hidden = !parts.length;
  el.innerHTML = parts.join('<span class="vsep"></span>');
}

function fitViewToNodes(nodes) {
  const bs = nodes.filter(Boolean).map(box);
  if (!bs.length) return fitView();
  const x0 = Math.min(...bs.map(b => b.x)) - 48, y0 = Math.min(...bs.map(b => b.y)) - 48;
  const x1 = Math.max(...bs.map(b => b.x + b.w)) + 48, y1 = Math.max(...bs.map(b => b.y + b.h)) + 48;
  const r = stageRect();
  const k = Math.max(0.15, Math.min(2.2, Math.min(r.width / Math.max(1, x1 - x0), r.height / Math.max(1, y1 - y0))));
  view.k = k;
  view.tx = (r.width - (x1 - x0) * k) / 2 - x0 * k;
  view.ty = (r.height - (y1 - y0) * k) / 2 - y0 * k;
  applyTransform();
  renderMinimap();
}

/* ---------- Auto-resize containers ---------- */
function syncAutoContainers() {
  const containers = doc.nodes.filter(n => n.autoResize && isContainer(n) && !n.collapsed)
    .sort((a, b) => depth(b) - depth(a));
  for (const p of containers) {
    const ch = kids(p.id); if (!ch.length) continue;
    const bs = ch.map(box);
    const pad = 26, topPad = 42;
    const x0 = Math.min(...bs.map(b => b.x)) - pad;
    const y0 = Math.min(...bs.map(b => b.y)) - topPad;
    const x1 = Math.max(...bs.map(b => b.x + b.w)) + pad;
    const y1 = Math.max(...bs.map(b => b.y + b.h)) + pad;
    p.x = Math.round(x0); p.y = Math.round(y0);
    p.w = Math.max(160, Math.round(x1 - x0));
    p.h = Math.max(100, Math.round(y1 - y0));
  }
}

/* ---------- Minimap ---------- */
let mmBounds = null, mmDrag = false;
function toggleMinimap() {
  view.minimap = !view.minimap;
  ls.set('linkboard.minimap', view.minimap ? '1' : '0');
  renderMinimap();
}
function renderMinimap() {
  const el = $('#minimap'); if (!el) return;
  if (!view.minimap) { el.hidden = true; return; }
  const vis = doc.nodes.filter(n => !isHidden(n) && !isFilteredHidden(n));
  if (!vis.length) { el.hidden = true; return; }
  el.hidden = false;
  const bs = vis.map(n => ({ n, b: box(n) }));
  const x0 = Math.min(...bs.map(x => x.b.x)) - 80, y0 = Math.min(...bs.map(x => x.b.y)) - 80;
  const x1 = Math.max(...bs.map(x => x.b.x + x.b.w)) + 80, y1 = Math.max(...bs.map(x => x.b.y + x.b.h)) + 80;
  const W = Math.max(1, x1 - x0), H = Math.max(1, y1 - y0);
  mmBounds = { x0, y0, W, H };
  const r = stageRect();
  const vx = -view.tx / view.k, vy = -view.ty / view.k, vw = r.width / view.k, vh = r.height / view.k;
  const rects = bs.map(({ n, b }) => `<rect x="${r1(b.x)}" y="${r1(b.y)}" width="${r1(b.w)}" height="${r1(b.h)}" rx="4" class="mm-n${view.sel.has(n.id) ? ' sel' : ''}" style="fill:var(--c-${n.color})"/>`).join('');
  el.innerHTML = `<svg viewBox="${r1(x0)} ${r1(y0)} ${r1(W)} ${r1(H)}" preserveAspectRatio="xMidYMid meet">${rects}<rect class="mm-vp" x="${r1(vx)}" y="${r1(vy)}" width="${r1(vw)}" height="${r1(vh)}"/></svg>`;
}
function panFromMinimap(ev) {
  const el = $('#minimap'); if (!el || !mmBounds) return;
  const svgEl = el.querySelector('svg'); if (!svgEl) return;
  const rect = svgEl.getBoundingClientRect();
  const sx = Math.min(rect.width / mmBounds.W, rect.height / mmBounds.H);
  const ox = (rect.width - mmBounds.W * sx) / 2, oy = (rect.height - mmBounds.H * sx) / 2;
  const wx = mmBounds.x0 + (ev.clientX - rect.left - ox) / sx;
  const wy = mmBounds.y0 + (ev.clientY - rect.top - oy) / sx;
  const r = stageRect();
  view.tx = r.width / 2 - wx * view.k;
  view.ty = r.height / 2 - wy * view.k;
  applyTransform();
  renderMinimap();
}

/* ---------- Global Search & Jump-to (Ctrl+K) ---------- */
let jumpItems = [], jumpIdx = 0;
function openJumpPalette() {
  if (typeof findAnything === 'function') { findAnything(); return; }
  const boxEl = $('#jump-box'); if (!boxEl) return;
  boxEl.hidden = false;
  const inp = $('#jump-in');
  inp.value = '';
  jumpIdx = 0;
  renderJumpResults('');
  inp.focus();
}
function closeJumpPalette() {
  const boxEl = $('#jump-box'); if (boxEl) boxEl.hidden = true;
}
function collectJumpItems(q) {
  const s = String(q || '').trim().toLowerCase();
  const out = [];
  for (const n of doc.nodes) {
    const props = (n.props || []).map(p => p.join(' ')).join(' ');
    const hay = `${n.name} ${n.notes || ''} ${props} ${n.owner || ''}`.toLowerCase();
    if (!s || hay.includes(s)) out.push({ kind: isContainer(n) ? 'Container' : 'Box', label: n.name, sub: n.parent ? 'in ' + (byId(n.parent)?.name || '') : (n.props?.[0]?.join(': ') || n.shape), id: n.id, act: 'node' });
  }
  const { nets } = computeNets();
  for (const net of nets) {
    if (!s || net.name.toLowerCase().includes(s)) out.push({ kind: 'Net', label: net.name, sub: `${net.nodes.size} boxes`, id: net.key, act: 'net' });
  }
  for (const sig of doc.signals || []) {
    if (!s || sig.name.toLowerCase().includes(s)) out.push({ kind: 'Signal', label: sig.name, sub: `${boxesWith(sig.id).length} boxes`, id: sig.id, act: 'sig' });
  }
  for (const t of doc.tags) {
    if (!s || `${t.name} ${t.cat || ''}`.toLowerCase().includes(s)) out.push({ kind: 'Connection type', label: t.name, sub: t.cat || '', id: t.id, act: 'tag' });
  }
  for (const a of doc.annotations || []) {
    if (!s || `${a.text} ${a.kind}`.toLowerCase().includes(s)) out.push({ kind: 'Review', label: a.text, sub: `${a.kind} · ${a.status}`, id: a.targetId, act: a.targetType === 'edge' ? 'edge' : 'node' });
  }
  return out.slice(0, 30);
}
function renderJumpResults(q) {
  jumpItems = collectJumpItems(q);
  if (jumpIdx >= jumpItems.length) jumpIdx = 0;
  const host = $('#jump-list'); if (!host) return;
  host.innerHTML = jumpItems.length ? jumpItems.map((it, i) => `<button class="ji${i === jumpIdx ? ' on' : ''}" data-ji="${i}"><span class="jk">${esc(it.kind)}</span><b>${esc(it.label)}</b><span class="js">${esc(it.sub)}</span></button>`).join('')
    : '<div class="hint-sm" style="padding:10px">No matches found.</div>';
}
function executeJump(i) {
  const it = jumpItems[i]; if (!it) return;
  closeJumpPalette();
  if (it.act === 'node') {
    const n = byId(it.id); if (!n) return;
    if (view.drillId && !inDrillScope(n)) view.drillId = null;
    for (const a of ancestors(n)) if (a.collapsed) a.collapsed = false;
    view.sel = new Set([n.id]);
    render();
    fitViewToNodes([n]);
  } else if (it.act === 'edge') {
    const e = edgeById(it.id); if (!e) return;
    view.sel = new Set([e.id]);
    render();
    fitViewToNodes(endNodes(e).map(byId).filter(Boolean));
  } else if (it.act === 'net') {
    view.netHi = it.id;
    render();
  } else if (it.act === 'sig') {
    view.focusSig = it.id;
    render();
  } else if (it.act === 'tag') {
    view.focusTag = it.id;
    render();
  }
}

/* ---------- Layered Auto-Layout (Sugiyama-style, recursive for containers) ---------- */
function autoLayout(scopeId = null, dir = 'LR') {
  const LR = dir !== 'TB';
  mutate(() => {
    layoutDiagram(scopeId, dir);
    doc.edges.forEach(e => { e.path = null; e.waypoints = []; });
  });
  forceFull = true;
  render();
  fitView();
  toast(`Auto-laid out (${LR ? 'left → right' : 'top → bottom'})`);
}

// Can also run inside a conversion transaction, scoped to newly created objects.
function layoutDiagram(scopeId, dir, only = null) {
  const LR = dir !== 'TB';
  function layoutScope(parentId) {
    const children = doc.nodes.filter(n => (!only || only.has(n.id)) && (n.parent || null) === parentId);
    if (!children.length) return;
    /* Layout nested containers bottom-up first so their sizes are settled. */
    for (const c of children) {
      if (isContainer(c) && !c.collapsed) {
        layoutScope(c.id);
        const ch = kids(c.id);
        if (ch.length) {
          const bs = ch.map(box);
          const pad = 28, topPad = 44;
          const x0 = Math.min(...bs.map(b => b.x)) - pad, y0 = Math.min(...bs.map(b => b.y)) - topPad;
          const x1 = Math.max(...bs.map(b => b.x + b.w)) + pad, y1 = Math.max(...bs.map(b => b.y + b.h)) + pad;
          c.x = Math.round(x0); c.y = Math.round(y0);
          c.w = Math.max(180, Math.round(x1 - x0)); c.h = Math.max(110, Math.round(y1 - y0));
        }
      }
    }
    const idSet = new Set(children.map(n => n.id));
    const repOf = nid => {
      let cur = byId(nid);
      while (cur && !idSet.has(cur.id)) cur = cur.parent ? byId(cur.parent) : null;
      return cur ? cur.id : null;
    };
    const adj = new Map(children.map(n => [n.id, new Set()]));
    const rev = new Map(children.map(n => [n.id, new Set()]));
    for (const e of doc.edges) {
      const ens = endNodes(e).map(repOf).filter(Boolean);
      if (ens.length < 2) continue;
      const u = ens[0];
      for (let i = 1; i < ens.length; i++) {
        const v = ens[i];
        if (u !== v) { adj.get(u).add(v); rev.get(v).add(u); }
      }
    }
    /* Assign layers via cycle-safe longest path from sources. */
    const rank = new Map();
    const visiting = new Set();
    const dfs = id => {
      if (rank.has(id)) return rank.get(id);
      visiting.add(id);
      let r = 0;
      for (const p of rev.get(id)) {
        if (!visiting.has(p)) r = Math.max(r, dfs(p) + 1);
      }
      visiting.delete(id);
      rank.set(id, r);
      return r;
    };
    for (const n of children) dfs(n.id);
    const layers = new Map();
    for (const n of children) {
      const r = rank.get(n.id) || 0;
      if (!layers.has(r)) layers.set(r, []);
      layers.get(r).push(n);
    }
    const maxR = Math.max(0, ...layers.keys());
    /* Barycenter ordering (2 sweeps) to minimize crossings. */
    for (let sweep = 0; sweep < 2; sweep++) {
      for (let r = 1; r <= maxR; r++) {
        const prev = layers.get(r - 1) || [];
        const pos = new Map(prev.map((n, i) => [n.id, i]));
        (layers.get(r) || []).sort((a, b) => {
          const ba = [...rev.get(a.id)].filter(p => pos.has(p));
          const bb = [...rev.get(b.id)].filter(p => pos.has(p));
          const ma = ba.length ? ba.reduce((s, p) => s + pos.get(p), 0) / ba.length : 1e6;
          const mb = bb.length ? bb.reduce((s, p) => s + pos.get(p), 0) / bb.length : 1e6;
          return ma - mb;
        });
      }
    }
    /* Compute coordinates while shifting descendants of moved containers. */
    const gapMain = 90, gapCross = 52;
    let cursorMain = 80;
    const moveWithKids = (n, nx, ny) => {
      const dx = Math.round(nx - n.x), dy = Math.round(ny - n.y);
      if (!dx && !dy) return;
      n.x += dx; n.y += dy;
      for (const d of descendants(n.id)) { d.x += dx; d.y += dy; }
    };
    for (let r = 0; r <= maxR; r++) {
      const list = layers.get(r) || [];
      const maxThick = Math.max(...list.map(n => LR ? box(n).w : box(n).h), 120);
      let cursorCross = 80;
      for (const n of list) {
        const b = box(n);
        moveWithKids(n, LR ? cursorMain : cursorCross, LR ? cursorCross : cursorMain);
        cursorCross += (LR ? b.h : b.w) + gapCross;
      }
      cursorMain += maxThick + gapMain;
    }
  }
  layoutScope(scopeId);
  if (scopeId) {
    const p = byId(scopeId);
    if (p) {
      const ch = kids(p.id);
      if (ch.length) {
        const bs = ch.map(box);
        const pad = 28, topPad = 44;
        p.x = Math.round(Math.min(...bs.map(b => b.x)) - pad);
        p.y = Math.round(Math.min(...bs.map(b => b.y)) - topPad);
        p.w = Math.max(180, Math.round(Math.max(...bs.map(b => b.x + b.w)) + pad - p.x));
        p.h = Math.max(110, Math.round(Math.max(...bs.map(b => b.y + b.h)) + pad - p.y));
      }
    }
  }
}

function tidySelection() {
  const es = [...view.sel].map(edgeById).filter(Boolean);
  if (!es.length) return;
  mutate(() => { es.forEach(e => { e.path = null; e.waypoints = []; e.hub = null; }); });
  forceFull = true;
  render();
  toast(`Tidied ${es.length} connection${es.length === 1 ? '' : 's'}`);
}

/* Wire M2 UI controls */
view.minimap = ls.get('linkboard.minimap') === '1';
view.drillId = null;
view.filter = null;
$('#drill-bar')?.addEventListener('click', e => {
  const db = e.target.closest('[data-drill]');
  if (db) {
    const id = db.dataset.drill;
    if (!id) { view.drillId = null; render(); fitView(); }
    else drillInto(id);
    return;
  }
  if (e.target.closest('[data-filter-clear]')) { view.filter = null; render(); }
});
$('#minimap')?.addEventListener('pointerdown', e => { mmDrag = true; e.currentTarget.setPointerCapture(e.pointerId); panFromMinimap(e); });
$('#minimap')?.addEventListener('pointermove', e => { if (mmDrag) panFromMinimap(e); });
$('#minimap')?.addEventListener('pointerup', () => { mmDrag = false; });
$('#minimap')?.addEventListener('pointercancel', () => { mmDrag = false; });
$('#jump-in')?.addEventListener('input', e => { jumpIdx = 0; renderJumpResults(e.target.value); });
$('#jump-in')?.addEventListener('keydown', e => {
  if (e.key === 'Escape') { e.preventDefault(); closeJumpPalette(); return; }
  if (e.key === 'ArrowDown') { e.preventDefault(); if (jumpItems.length) { jumpIdx = (jumpIdx + 1) % jumpItems.length; renderJumpResults(e.target.value); } return; }
  if (e.key === 'ArrowUp') { e.preventDefault(); if (jumpItems.length) { jumpIdx = (jumpIdx - 1 + jumpItems.length) % jumpItems.length; renderJumpResults(e.target.value); } return; }
  if (e.key === 'Enter') { e.preventDefault(); executeJump(jumpIdx); }
});
$('#jump-list')?.addEventListener('click', e => {
  const b = e.target.closest('[data-ji]');
  if (b) executeJump(+b.dataset.ji);
});
document.addEventListener('pointerdown', e => {
  const jb = $('#jump-box');
  if (jb && !jb.hidden && !e.target.closest('#jump-box') && !e.target.closest('[data-cmd="jump"]')) closeJumpPalette();
});
