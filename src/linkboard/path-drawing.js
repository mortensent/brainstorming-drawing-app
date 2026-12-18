/* ------------------------------------------------------------------ path drawing */
function polyPath(p, r, hops) {
  if (!p || p.length < 2) return '';
  let d = `M${r1(p[0].x)},${r1(p[0].y)}`;
  const cr = i => Math.min(r, dist(p[i - 1], p[i]) / 2, dist(p[i], p[i + 1]) / 2);
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i], b = p[i + 1], u = unit(a, b), len = dist(a, b);
    const rs = i > 0 ? cr(i) : 0, re = i + 1 < p.length - 1 ? cr(i + 1) : 0;
    if (hops && hops[i] && Math.abs(u.y) < .01) {
      let lastT = -Infinity;
      for (const t of hops[i].map(x => (x - a.x) * u.x).filter(t => t > rs + HOP && t < len - re - HOP).sort((m, n) => m - n)) {
        if (t - HOP < lastT + 1) continue;
        d += ` L${r1(a.x + u.x * (t - HOP))},${r1(a.y)} A${HOP},${HOP} 0 0 ${u.x > 0 ? 1 : 0} ${r1(a.x + u.x * (t + HOP))},${r1(a.y)}`; lastT = t + HOP;
      }
    }
    if (re > 0) { const v = unit(b, p[i + 2]); d += ` L${r1(b.x - u.x * re)},${r1(b.y - u.y * re)} Q${r1(b.x)},${r1(b.y)} ${r1(b.x + v.x * re)},${r1(b.y + v.y * re)}`; }
    else d += ` L${r1(b.x)},${r1(b.y)}`;
  }
  return d;
}
function offsetPoly(p, o) {
  const n = []; for (let i = 0; i < p.length - 1; i++) { const u = unit(p[i], p[i + 1]); n.push({ x: -u.y, y: u.x }); }
  const out = [{ x: p[0].x + n[0].x * o, y: p[0].y + n[0].y * o }];
  for (let i = 1; i < p.length - 1; i++) {
    const n1 = n[i - 1], n2 = n[i], P1 = { x: p[i].x + n1.x * o, y: p[i].y + n1.y * o }, P2 = { x: p[i].x + n2.x * o, y: p[i].y + n2.y * o };
    const d1 = { x: n1.y, y: -n1.x }, d2 = { x: n2.y, y: -n2.x }, cr = d1.x * d2.y - d1.y * d2.x;
    if (Math.abs(cr) < 1e-6) { out.push(P1); continue; }
    const k = ((P2.x - P1.x) * d2.y - (P2.y - P1.y) * d2.x) / cr;
    out.push({ x: P1.x + d1.x * k, y: P1.y + d1.y * k });
  }
  const L = p.length - 1; out.push({ x: p[L].x + n[L - 1].x * o, y: p[L].y + n[L - 1].y * o });
  return out;
}
const offsetSamples = (sm, o) => sm.map((p, i) => { const u = unit(sm[Math.max(0, i - 1)], sm[Math.min(sm.length - 1, i + 1)]); return { x: p.x - u.y * o, y: p.y + u.x * o }; });
const bezD = segs => `M${r1(segs[0][0].x)},${r1(segs[0][0].y)} ` + segs.map(([, b, c, d]) => `C${r1(b.x)},${r1(b.y)} ${r1(c.x)},${r1(c.y)} ${r1(d.x)},${r1(d.y)}`).join(' ');
const pathD = (p, rad) => p.bez ? bezD(p.bez) : polyPath(p.pts, rad, p.hops);
/* One line of a fanned-out bundle. A branch's line for signal i stops on the trunk's line for
   signal i, so each conductor tees into its own conductor. */
function offsetLine(p, o, rad) {
  if (p.bez) return { d: polyPath(offsetSamples(p.pts, o), 0) };
  const q = offsetPoly(p.pts, o);
  let tee = null;
  if (p.tee) {
    const u = unit(p.tee.a, p.tee.b), nT = { x: -u.y, y: u.x }, last = q[q.length - 1];
    if (Math.abs(p.tee.a.y - p.tee.b.y) < .5) last.y = p.tee.a.y + nT.y * o; else last.x = p.tee.a.x + nT.x * o;
    tee = { ...last };
  }
  return { d: polyPath(q, rad), tee };
}
function labelPoint(p) {
  let pt = null, u = { x: 1, y: 0 };
  const s = p.pts;
  if (p.bez) {
    let tot = 0; for (let i = 1; i < s.length; i++) tot += dist(s[i - 1], s[i]);
    let acc = 0;
    for (let i = 1; i < s.length; i++) { const l = dist(s[i - 1], s[i]);
      if (acc + l >= tot / 2) { const f = (tot / 2 - acc) / (l || 1); pt = { x: s[i - 1].x + (s[i].x - s[i - 1].x) * f, y: s[i - 1].y + (s[i].y - s[i - 1].y) * f }; u = unit(s[i - 1], s[i]); break; }
      acc += l; }
  } else {
    let bi = 0, bl = -1;
    for (let i = 0; i < s.length - 1; i++) { const l = dist(s[i], s[i + 1]) * (s.length > 2 && (i === 0 || i === s.length - 2) ? .5 : 1); if (l > bl) { bl = l; bi = i; } }
    pt = { x: (s[bi].x + s[bi + 1].x) / 2, y: (s[bi].y + s[bi + 1].y) / 2 }; u = unit(s[bi], s[bi + 1]);
  }
  if (!pt) pt = s[0];
  return { x: pt.x, y: pt.y, u, n: { x: -u.y, y: u.x } };
}
function pillSVG(attrs, cls, x, y, name, color, count, sub, sel, vert, flag) {
  const W = name.length * 6.4 + 28 + (count ? 20 : 0);
  let s = `<g class="pill${sel ? ' sel' : ''}${cls}" ${attrs} transform="translate(${r1(x)},${r1(y)})">`;
  s += `<rect class="pbg pf-${color} ps-${color}" x="${r1(-W / 2)}" y="-11" width="${r1(W)}" height="22" rx="11"/>`;
  s += `<circle class="t-${color}" cx="${r1(-W / 2 + 11)}" cy="0" r="3"/><text class="pt-${color}" x="${r1(-W / 2 + 19)}" y="4">${esc(name)}</text>`;
  if (count) s += `<rect class="t-${color}" x="${r1(W / 2 - 24)}" y="-7.5" width="18" height="15" rx="7.5"/><text class="cnt-t" x="${r1(W / 2 - 15)}" y="3.5" text-anchor="middle">${count}</text>`;
  if (flag) s += `<g class="flag ${flag}" transform="translate(${r1(W / 2 + 2)},-9)"><circle r="6.5"/><text y="3.3" text-anchor="middle">!</text></g>`;
  if (sub) s += vert ? `<text class="elabel" x="${r1(W / 2 + 6)}" y="4">${esc(sub)}</text>` : `<text class="elabel" x="0" y="25" text-anchor="middle">${esc(sub)}</text>`;
  return s + '</g>';
}
function endLabels(it) {
  let s = '';
  const put = (p, q, text) => {
    const u = unit(p, q); let x, y, anchor = 'start';
    if (Math.abs(u.x) >= Math.abs(u.y)) { x = p.x + u.x * 10; y = p.y - 7; anchor = u.x > 0 ? 'start' : 'end'; }
    else { x = p.x + 7; y = p.y + u.y * 14 + (u.y > 0 ? 4 : 0); }
    return `<text class="endlbl" x="${r1(x)}" y="${r1(y)}" text-anchor="${anchor}">${esc(text)}</text>`;
  };
  it.ends.forEach((en, k) => {
    if (!en.label || en.remapped) return;
    const p = it.result.paths.find(q => q.ea === k || q.eb === k); if (!p) return;
    const g = p.pts;
    s += p.ea === k ? put(g[0], g[Math.min(2, g.length - 1)], en.label) : put(g[g.length - 1], g[Math.max(0, g.length - 3)], en.label);
  });
  return s;
}
/* Handles on the selected connection: a grip on every elbow run, or bend points for curved and
   straight lines. */
function segHandles(it) {
  const p = it.result.paths[0].pts; let s = '';
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i], b = p[i + 1], L = dist(a, b); if (L < 26) continue;
    const h = Math.abs(a.y - b.y) < .5, f = (i === 0 || i === p.length - 2) ? .5 : .3, m = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
    s += `<rect class="segh ${h ? 'h' : 'v'}" data-seg="${it.id}:${i}" x="${r1(m.x - (h ? 11 : 4))}" y="${r1(m.y - (h ? 4 : 11))}" width="${h ? 22 : 8}" height="${h ? 8 : 22}" rx="4"><title>${i === 0 || i === p.length - 2 ? 'Drag to pull a bend into this run' : 'Drag to move this run'}</title></rect>`;
  }
  return s;
}
function wpHandles(it) {
  const e = it.e, mids = [], p0 = it.result.paths[0];
  const along = (a, b, f) => ({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, l: dist(a, b) });
  if (p0.bez) p0.bez.forEach(sg => mids.push({ ...bez(sg, .3), l: dist(sg[0], sg[3]) }));
  else for (let k = 0; k < p0.pts.length - 1; k++) mids.push(along(p0.pts[k], p0.pts[k + 1], .3));
  let s = '';
  mids.forEach((m, k) => { if (m && m.l > 40) s += `<g class="wpadd" data-wpadd="${e.id}:${k}" transform="translate(${r1(m.x)},${r1(m.y)})"><title>Drag to add a bend point</title><circle r="7"/><path d="M-3.5,0H3.5M0,-3.5V3.5"/></g>`; });
  it.wps.forEach((p, i) => { s += `<circle class="wp" data-wp="${e.id}:${i}" cx="${p.x}" cy="${p.y}" r="6"><title>Drag to move · double-click to remove</title></circle>`; });
  return s;
}
function edgesSVG(items, focusEdges) {
  aggMap = new Map();
  let lines = '', pills = '', extra = '';
  const placedPills = [];
  const obsBoxes = doc.nodes.filter(n => !isHidden(n) && !isContainer(n)).map(box);
  const hitsRect = (r, o) => r.x < o.x + o.w && r.x + r.w > o.x && r.y < o.y + o.h && r.y + r.h > o.y;
  const placePill = (px, py, pw, lp) => {
    const score = (cx, cy) => {
      const r = { x: cx - pw / 2 - 4, y: cy - 13, w: pw + 8, h: 26 };
      let pen = 0;
      for (const o of placedPills) if (hitsRect(r, o)) pen += 100;
      for (const b of obsBoxes) if (hitsRect(r, b)) pen += 40;
      return pen;
    };
    let best = { x: px, y: py, s: score(px, py) };
    if (best.s > 0) {
      const cands = [
        [px + lp.n.x * 26, py + lp.n.y * 26], [px - lp.n.x * 26, py - lp.n.y * 26],
        [px + lp.u.x * 36, py + lp.u.y * 36], [px - lp.u.x * 36, py - lp.u.y * 36],
        [px + lp.n.x * 52, py + lp.n.y * 52], [px - lp.n.x * 52, py - lp.n.y * 52],
      ];
      for (const [cx, cy] of cands) {
        const s = score(cx, cy);
        if (s < best.s) { best = { x: cx, y: cy, s }; if (s === 0) break; }
      }
    }
    placedPills.push({ x: best.x - pw / 2 - 4, y: best.y - 13, w: pw + 8, h: 26 });
    return best;
  };
  const one = view.sel.size === 1 ? [...view.sel][0] : null, selNode = one && byId(one) ? one : null;
  const touches = it => it.ends.some(en => en.nid === selNode);
  const anyTouch = !view.traced && selNode && items.some(touches);
  for (const it of items) {
    const res = it.result; if (!res || !res.paths.length) continue;
    const faint = anyTouch && !touches(it) ? ' faint' : '', rad = it.style === 'ortho' ? CORNER : 0;
    const main = res.paths[0], lp = it.kind === 'busline' ? busLabelPoint(it) : labelPoint(main);
    if (it.kind === 'agg') {
      aggMap.set(it.id, it);
      const muted = focusEdges && !it.edges.some(e => focusEdges.has(e.id)) ? ' dim' : '';
      lines += `<g class="edge agg${faint}${muted}" data-agg="${it.id}">` + res.paths.map(p => { const d = pathD(p, rad); return `<path class="hit" d="${d}"/><path class="line" stroke-width="3" d="${d}"/>`; }).join('') + '</g>';
      pills += pillSVG(`data-agg="${it.id}"`, faint + muted, lp.x, lp.y, `${it.edges.length} links`, 'slate', 0, '', false);
      continue;
    }
    const e = it.e, tag = tagOf(e), col = tag?.color || 'slate', N = tag?.signals.length || 0, exp = isExploded(e);
    const trunk=it.kind==='bus' && it.edges;
    if(trunk) aggMap.set(it.id,it);
    const active = view.traced?.links.get(e.id);
    const lane = i => !active ? '' : active.has(i) ? ' traced' : ' quiet';
    const sel = view.sel.has(e.id), dim = focusEdges && !(trunk?it.edges.some(x=>focusEdges.has(x.id)):focusEdges.has(e.id)) ? ' dim' : '';
    const ms = ` marker-start="url(#ah-${col})"`, me = ` marker-end="url(#ah-${col})"`;
    const mk = p => it.kind === 'busline'
      ? (p.spine ? (busEnd(e, 'a').cap === 'arrow' ? ms : '') + (busEnd(e, 'b').cap === 'arrow' ? me : '') : (arrowAt(e, it.ends[p.ea].idx) ? ms : '') + (e.arrow === 'both' ? me : ''))
      : (p.ea >= 0 && arrowAt(e, it.ends[p.ea].idx) ? ms : '') + (p.eb >= 0 && arrowAt(e, it.ends[p.eb].idx) ? me : '');
    lines += `<g class="edge${sel ? ' sel' : ''}${dim}${faint}${it.kind === 'bus' ? ' bus' : ''}" ${trunk?'data-agg':'data-edge'}="${e.id}">`;
    const sw = flowWidth(trunk || [e]) ?? (tag ? 1.75 + Math.min(N, 8) * .45 : 1.75);
    for (const p of res.paths) {
      const d = pathD(p, rad);
      const sp = p.spine ? ` data-spine="${e.id}"` : '';
      if (!exp) { lines += `<path class="hit"${sp} d="${d}"/><path class="line ${e.style} s-${col}" stroke-width="${r1(sw)}" d="${d}"${mk(p)}/>`; continue; }
      const half = (N - 1) / 2 * SP;
      lines += `<path class="hit"${sp} style="stroke-width:${N * SP + 10}px" d="${d}"/>`;
      for (let i = 0; i < N; i++) { const L = offsetLine(p, i * SP - half, rad);
        lines += `<path class="line ${e.style} s-${col}${lane(i)}" stroke-width="1.5" d="${L.d}"${mk(p)}/>`;
        if (L.tee) lines += `<circle class="teedot t-${col}${lane(i)}" cx="${r1(L.tee.x)}" cy="${r1(L.tee.y)}" r="2.4"/>`; }
    }
    for (const j of res.dots) if (!exp || !res.paths.some(p => p.tee)) lines += `<circle class="jdot t-${col}" cx="${r1(j.x)}" cy="${r1(j.y)}" r="${r1(4.5 + Math.min(N, 8) * .3)}"/>`;
    if (exp) tag.signals.forEach((sg, i) => { const o = i * SP - (N - 1) / 2 * SP, al = (i - (N - 1) / 2) * 24;
      lines += `<text class="siglbl${lane(i)}" x="${r1(lp.x + lp.n.x * o + lp.u.x * al)}" y="${r1(lp.y + lp.n.y * o + lp.u.y * al + 3.5)}" text-anchor="middle">${esc(sg.name)}</text>`; });
    if (it.kind === 'busline') lines += busCaps(it, col, N, exp);
    lines += endLabels(it) + '</g>';
    if (EDIT && !trunk) for (const j of res.dots) extra += `<circle class="jhit${sel ? ' on' : ''}" data-junction="${e.id}" cx="${r1(j.x)}" cy="${r1(j.y)}" r="9"><title>Drag to place the junction · double-click to let the router place it</title></circle>`;
    const name = trunk?trunkLabel(it):budgetBadges?.wires?.get(e.id)?.label || (tag ? tag.name : e.label);
    if (name) {
      let px = lp.x, py = lp.y;
      if (exp) { const o = (N - 1) / 2 * SP + 20; px -= lp.n.x * o; py -= lp.n.y * o; }
      if (res.dots.some(j => Math.hypot(j.x - px, j.y - py) < 40)) { const sh = name.length * 3.2 + 40; px += lp.u.x * sh; py += lp.u.y * sh; }
      const pw = name.length * 6.4 + 28 + (N > 1 && !exp ? 20 : 0);
      const best = placePill(px, py, pw, lp);
      pills += pillSVG(`${trunk?'data-agg':'data-pill'}="${e.id}"`, dim + faint, best.x, best.y, name, tag ? col : 'slate', N > 1 && !exp ? N : 0, tag ? e.label : '', sel, Math.abs(lp.u.y) > Math.abs(lp.u.x), worst(lastChecks.byEdge.get(e.id)));
    } else { const fl = worst(lastChecks.byEdge.get(e.id)); if (fl) pills += `<g class="flag ${fl}" transform="translate(${r1(lp.x)},${r1(lp.y)})"><circle r="7.5"/><text y="3.6" text-anchor="middle">!</text></g>`; }
    if (sel && EDIT && view.sel.size === 1 && it.kind === 'busline') extra += busHandles(it);
    else if (sel && EDIT && view.sel.size === 1 && it.kind === 'edge') extra += it.style === 'ortho' ? segHandles(it) : wpHandles(it);
  }
  return `<g class="lines">${lines}</g><g class="pills">${pills}</g>${extra}`;
}
let markersDone = false;
function ensureMarkers() {
  if (markersDone) return; markersDone = true;
  let m = '';
  for (const c of COLORS) m += `<marker id="ah-${c}" viewBox="0 0 12 12" refX="11" refY="6" markerWidth="12" markerHeight="12" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path class="t-${c}" d="M1,1.5 L11,6 L1,10.5 L3.5,6z"/></marker>`;
  $('#defs').insertAdjacentHTML('beforeend', m);
}
let rafId = 0;
function scheduleCanvas() { if (!rafId) rafId = requestAnimationFrame(() => { rafId = 0; renderCanvas(); }); }
function zoneSVG(z) {
  const sel = view.sel.has(z.id);
  return `<g class="zone z-${z.kind}${sel ? ' sel' : ''}" data-zone="${z.id}"><rect class="zr" x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" rx="8"/><text class="zl" x="${z.x + 9}" y="${z.y + 16}">${z.kind === 'channel' ? 'Routing channel' : 'Keep-out'}</text>${sel ? `<rect class="rz" data-zresize="${z.id}" x="${z.x + z.w - 3.5}" y="${z.y + z.h - 3.5}" width="7" height="7" rx="2"/>` : ''}</g>`;
}

function renderLegend() {
  const el = $('#legend'), counts = new Map();
  for (const e of doc.edges) if (e.tag && visibleConnection(e)) counts.set(e.tag, (counts.get(e.tag) || 0) + 1);
  if (!counts.size) { el.style.display = 'none'; return; }
  el.style.display = '';
  el.className = view.legendOpen ? '' : 'closed';
  let h = `<div class="lh" data-cmd="legend-toggle">Legend <span>${view.focusTag ? 'click again to clear' : counts.size + ' tags'} ${view.legendOpen ? '▾' : '▸'}</span></div>`;
  for (const [id, c] of [...counts].sort((a, b) => b[1] - a[1])) {
    const t = tagById(id); if (!t) continue;
    const dash = t.style === 'dashed' ? 'dashed' : t.style === 'dotted' ? 'dotted' : 'solid';
    h += `<div class="li${view.focusTag === id ? ' on' : ''}" data-focus="${id}"><span class="ls" style="border-top-style:${dash};border-color:var(--c-${t.color})"></span>${esc(t.name)}<span class="ct">${c}</span></div>`;
  }
  el.innerHTML = h;
}

function renderTop() {
  if (EDIT) { const ti = $('#doc-title'); if (document.activeElement !== ti) ti.value = doc.title; }
  $('#doc-title-ro').textContent = doc.title;
  document.title = doc.title + ' · Linkboard';
  appEl.classList.toggle('mode-edit', EDIT); appEl.classList.toggle('mode-view', !EDIT);
  for (const t of ['select', 'box', 'connect', 'zone', 'busline']) appEl.classList.toggle('tool-' + t, view.tool === t);
  document.querySelectorAll('[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === view.tool));
  $('[data-cmd="undo"]').disabled = !undoStack.length;
  $('[data-cmd="redo"]').disabled = !redoStack.length;
  $('[data-cmd="delete"]').disabled = !view.sel.size;
  $('[data-cmd="detail"]').classList.toggle('on', view.explodeAll);
  const power=$('[data-cmd="power-visibility"]');
  power.setAttribute('aria-pressed',String(!view.hidePower));
  power.title=view.hidePower?'Show power connections':'Hide power connections';
  power.querySelector('span').textContent=view.hidePower?'Power hidden':'Power';
  power.classList.toggle('on',!view.hidePower);
  const cc = $('#checks-cnt'), cb = $('#checks-btn'); cc.textContent = lastChecks.errors + lastChecks.warnings || '';
  cb.classList.toggle('has-err', lastChecks.errors > 0); cb.classList.toggle('has-warn', !lastChecks.errors && lastChecks.warnings > 0);
  const hint = $('#hint');
  if (!EDIT) hint.textContent = 'Hover or tap a connection tag to see its signals · drag to pan · pinch or scroll to zoom';
  else if (view.tool === 'box' && view.newPart) hint.textContent = `Click the canvas to place “${partById(view.newPart)?.name || 'part'}” · Esc to stop`;
  else if (view.tool === 'box') hint.textContent = `Click the canvas to place a ${SHAPES.find(s => s[0] === view.newShape)?.[1].split(' /')[0].toLowerCase()} — click inside a box to nest it · Esc to stop`;
  else if (view.tool === 'busline') hint.textContent = 'Drag on the canvas to draw a bus line, then click ＋ beside it to add boxes · Esc to stop';
  else if (view.tool === 'zone') hint.textContent = view.zoneKind === 'keepout' ? 'Drag on the canvas to draw a keep-out — no connection may pass through it · Esc to stop' : 'Drag on the canvas to draw a routing channel — connections nearby gather into it · Esc to stop';
  else if (view.tool === 'connect' && view.branchFor) hint.textContent = 'Tap the box to branch the selected connection to · Esc to cancel';
  else if (view.tool === 'connect') hint.textContent = view.pendingFrom ? 'Now tap the box to connect to · Esc to cancel' : `Tap a box, then another to connect${view.activeTag ? ' with ' + activeTagName() : ''} · or drag between them`;
  else hint.textContent = '';
}
function activeTagName() { const a = view.activeTag; if (!a) return ''; return a.kind === 'tpl' ? TPL.get(a.id)?.name : tagById(a.id)?.name; }

