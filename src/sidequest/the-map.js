/* ------------------------------------------------------------------ the map */
const THUMBS = new Map();
function thumbHTML(s, num, at) {
  /* the agenda and the questions hub depend on the rest of the deck, so they are always rebuilt */
  const a = A || reA(), live = s.template === 'agenda' || s.template === 'questions';
  const key = live ? null : [deck.theme, deck.signposts, num, at || '', s.template, JSON.stringify(s.c), JSON.stringify(s.buttons || ''), valueStamp(), s.detours.map(d => d.to + d.anchor + d.label + (a.quest.get(d.to)?.color || '') + (a.quest.get(d.to)?.kind || '')).join()].join('\u0001');
  const ck = s.id + '|' + num + '|' + (at || ''); if (key && THUMBS.get(ck)?.key === key) return THUMBS.get(ck).html;
  const el = makeSlide(s, { num, at }); el.style.transform = `scale(${CW / W})`; const html = el.outerHTML;
  if (key) { THUMBS.set(ck, { key, html }); if (THUMBS.size > 400) THUMBS.delete(THUMBS.keys().next().value); }
  return html;
}
function foldBadge(s, opt) {
  const n = opt.fold && foldsQuests() ? questsFrom(s).length : 0; if (!n) return '';
  const open = st.unfold?.has(s.id);
  return `<button class="qfold" data-fold="${s.id}" aria-expanded="${!!open}">${open ? '−' : '＋'} ${n} side quest${n > 1 ? 's' : ''}</button>`;
}
function cardHTML(s, opt = {}) {
  const a = A || reA(), q = a.quest.get(s.id), inT = a.tIdx.has(s.id);
  const cls = ['mcard', inT ? 'trunk' : 'quest', st.sel === s.id && !opt.fly && !opt.present ? 'sel' : '', opt.walked?.has(s.id) ? 'walked' : '', opt.here === s.id ? 'here' : '', s.hidden ? 'hid' : ''].join(' ');
  const miniHTML = thumbHTML(s, opt.fly ? slideNum(s) : '', opt.at);
  const adds = !opt.fly && !opt.present && !VIEWER ? `<button class="cadd nx" data-cadd="next" data-tip="${inT ? 'Next scene' : 'Next in this side quest'}" title="${inT ? 'Add the next scene on the main path' : 'Add the next scene in this side quest'}">+</button>${inT ? '<button class="cadd sq" data-cadd="quest" data-tip="Side quest" title="Add a side quest from this scene (right-click for a detail path)">+</button>' : ''}` : '';
  return `<div class="${cls}" data-card="${s.id}" style="left:${s.x}px;top:${s.y}px;${q ? `--qc:${q.color}` : ''}">${adds}${s.key ? '<div class="star">★</div>' : ''}${q && q.step === 0 && !opt.fly ? `<div class="qtag">${esc(q.name)} · ${fmtM(questCost(q).add, true)}</div>` : ''}<div class="thumb">${miniHTML}</div>${foldBadge(s, opt)}${opt.fly ? '' : `<div class="ml"><span class="num">${slideNum(s)}</span><span class="t">${esc(sceneName(s))}</span>${(a.issues.get(s.id) || []).length ? '<span title="Needs attention" style="color:#f59e0b">⚠</span>' : ''}${opt.present ? '' : (x => `<span class="tm${x.src === 'guess' ? ' g' : ''}">${fmtM(x.v)}</span>`)(secs(s))}</div>`}</div>`;
}
const mapMid = () => { const xs = deck.scenes.map(s => s.x); return (Math.min(...xs) + Math.max(...xs) + CW) / 2; };
function curve(a, b) {
  const ax = a.x + CW / 2, ay = a.y + CH / 2, bx = b.x + CW / 2, by = b.y + CH / 2;
  if (Math.abs(by - ay) < CH * .8) { const p = { x: a.x + (bx > ax ? CW : 0), y: ay }, q = { x: b.x + (bx > ax ? 0 : CW), y: by }, dx = (q.x - p.x) / 2; return { d: `M${p.x},${p.y} C${p.x + dx},${p.y} ${q.x - dx},${q.y} ${q.x},${q.y}`, mx: (p.x + q.x) / 2, my: (p.y + q.y) / 2, c: [p, { x: p.x + dx, y: p.y }, { x: q.x - dx, y: q.y }, q] }; }
  if (Math.abs(bx - ax) < CW * .5 && Math.abs(by - ay) > CH * 2) {
    const right = ax >= mapMid(), sx = right ? CW : 0, out = right ? 150 : -150, p = { x: a.x + sx, y: ay }, q = { x: b.x + sx, y: by };
    return { d: `M${p.x},${p.y} C${p.x + out},${p.y} ${q.x + out},${q.y} ${q.x},${q.y}`, mx: p.x + out * .75, my: (p.y + q.y) / 2, c: [p, { x: p.x + out, y: p.y }, { x: q.x + out, y: q.y }, q] };
  }
  const down = by > ay, p = { x: ax, y: down ? a.y + CH + 34 : a.y }, q = { x: bx, y: down ? b.y : b.y + CH + 34 }, dy = (q.y - p.y) / 2;
  return { d: `M${p.x},${p.y} C${p.x},${p.y + dy} ${q.x},${q.y - dy} ${q.x},${q.y}`, mx: (p.x + q.x) / 2, my: (p.y + q.y) / 2, c: [p, { x: p.x, y: p.y + dy }, { x: q.x, y: q.y - dy }, q] };
}
function mapEdgesSVG(opt = {}) {
  const a = A || reA(); let s = '', labels = '';
  const walkedPairs = new Set(); if (opt.path) for (let i = 0; i < opt.path.length - 1; i++) walkedPairs.add(opt.path[i] + '>' + opt.path[i + 1]);
  for (const sc of deck.scenes) {
    const edges = [], nx = opt.present ? visibleNext(sc.next) : S(sc.next);
    if (opt.present && sc.hidden) continue;
    if (nx) edges.push({ to: nx, kind: a.tIdx.has(sc.id) && a.tIdx.has(sc.next) ? 'trunk' : 'quest', rj: a.quest.has(sc.id) && a.tIdx.has(sc.next), label: routeBranches(sc).find(b => b.to === sc.next)?.label, route: true });
    sc.detours.forEach((d, i) => { if (S(d.to) && !(opt.present && S(d.to).hidden)) edges.push({ to: S(d.to), kind: 'quest', label: d.label, i }); });
    for (const d of pathsOut(sc)) if (d.route && !(opt.present && S(d.to).hidden)) edges.push({ to: S(d.to), kind: 'quest', label: d.label, route: true });
    for (const e of edges) {
      if (opt.fold && (folded(sc.id) || folded(e.to.id))) continue;
      const qi = a.quest.get(e.to.id) || a.quest.get(sc.id), c = curve(sc, e.to), qc = qi?.color || '#94a3b8';
      if (e.kind === 'trunk') s += `<path class="me under" d="${c.d}"/>`;
      s += `<path class="me ${e.kind}${e.kind === 'quest' && qi?.kind === 'alt' ? ' alt' : ''}${walkedPairs.has(sc.id + '>' + e.to.id) ? ' walked' : ''}" style="--qc:${qc}" d="${c.d}"/>`;
      if (!opt.fly && e.label) labels += `<div class="mlabel"${opt.present || e.route ? '' : ` data-dl="${sc.id}|${e.i}" title="Double-click to rename"`} style="left:${c.mx}px;top:${c.my}px;--qc:${qc}">${esc(e.label)}</div>`;
      if (!opt.fly && e.rj) labels += `<div class="mlabel rj" style="left:${c.mx}px;top:${c.my}px">rejoins</div>`;
    }
  }
  return `<svg class="medges" width="1" height="1">${s}</svg>${labels}`;
}
function moveCardLive(s) {
  const mc = $('#mcontent'), el = mc.querySelector(`[data-card="${s.id}"]`); if (!el) { renderMap(); return; }
  el.style.left = s.x + 'px'; el.style.top = s.y + 'px';
  mc.querySelectorAll(':scope > .medges, :scope > .mlabel').forEach(x => x.remove()); mc.insertAdjacentHTML('afterbegin', mapEdgesSVG());
}
function renderMap() {
  reA();
  syncBackdrop();
  if (st.sel) for (let q = A.quest.get(st.sel), n = 0; q && n < 9; q = A.quest.get(q.from.id), n++) (st.unfold ??= new Set()).add(q.from.id);
  $('#mcontent').innerHTML = mapEdgesSVG({ fold: true }) + deck.scenes.filter(s => !folded(s.id)).map(s => cardHTML(s, { fold: true })).join('');
  lastMk = 0; applyMapT(); renderBar(); wakeMotion();
}
/* While the map is being moved it is treated as one picture (moved and scaled by the graphics
   card); a moment after it stops, it is drawn sharp again. */
let movingT = 0;
function markMoving(el) { if (!el) return; el.classList.add('moving'); clearTimeout(el._mv); el._mv = setTimeout(() => el.classList.remove('moving'), 180); }
/* The few things that stay the same size on screen whatever the zoom get the factor directly, and
   only when the zoom changes: setting it on the whole map would restyle every card's slide. */
let lastMk = 0;
function setCounterScale(root, sel, name, v, force) { root?.querySelectorAll(sel).forEach(e => e.style.setProperty(name, v)); }
function applyMapT() {
  if (bgStyle() !== 'off' && mapEl.clientWidth) {
    /* The side panels float over the map, so the world's edge may slide under them: the clamp
       allows that much slack, and Fit can centre the scenes between the panels. */
    const b0 = mapBounds(), k0 = st.mt.k, l = 20, r = 20;
    const b = { x0: b0.x0 - l / k0, x1: b0.x1 + r / k0, y0: b0.y0 - 70 / k0, y1: b0.y1 + 90 / k0 };
    st.mt = clampCam(st.mt, mapEl.clientWidth, mapEl.clientHeight, b, fitK(b0, Math.max(300, mapEl.clientWidth - l - r), mapEl.clientHeight) * .8, 2.5);
  }
  $('#mworld').style.transform = `translate(${st.mt.x}px,${st.mt.y}px) scale(${st.mt.k})`; markMoving(mapEl);
  if (st.mt.k !== lastMk) { lastMk = st.mt.k; setCounterScale($('#mcontent'), '.cadd', '--mk', 1 / st.mt.k); zoomLabel(); }
  drawMotion();
}
function applyEdT() { const h = $('#edhost'); if (h) h.style.transform = `translate(${st.ez.x}px,${st.ez.y}px) scale(${st.ez.k})`; zoomLabel(); }
function zoomLabel() { const z = $('#zlbl'); if (z) z.textContent = Math.round((st.view === 'scene' ? st.ez.k : st.mt.k) * 100) + '%'; }
/* Fit the talk, but never so small that the slides cannot be read: a long talk opens at its start
   (or on the selected slide) and Overview shows all of it. */
function fitMap(all) {
  const r = $('#map').getBoundingClientRect(), seen = all === true ? deck.scenes : deck.scenes.filter(s => !folded(s.id));
  if (!seen.length) { renderMap(); return; }
  const xs = seen.map(s => s.x), ys = seen.map(s => s.y);
  const x0 = Math.min(...xs) - 40, y0 = Math.min(...ys) - 60, x1 = Math.max(...xs) + CW + 40, y1 = Math.max(...ys) + CH + 70;
  const top = innerWidth <= 760 ? 122 : 72, aw = r.width - 24, ah = r.height - top - 84;
  let k = Math.min(1.1, aw / (x1 - x0), ah / (y1 - y0)), x = 12 + (aw - (x1 - x0) * k) / 2 - x0 * k, y = top + (ah - (y1 - y0) * k) / 2 - y0 * k;
  if (all !== true && k < .55) {
    k = Math.min(.8, Math.max(.55, aw / (x1 - x0))); const at = S(st.sel) || S(deck.start) || seen[0], w = (x1 - x0) * k, h = (y1 - y0) * k;
    x = w <= aw ? 12 + (aw - w) / 2 - x0 * k : clamp(r.width / 2 - (at.x + CW / 2) * k, 12 + aw - x1 * k, 12 - x0 * k);
    y = h <= ah ? top + (ah - h) / 2 - y0 * k : clamp(top + ah / 2 - (at.y + CH / 2) * k, top + ah - y1 * k, top - y0 * k);
  }
  st.mt = { k, x, y };
  renderMap();
}
/* Long talks fold their side quests away until they are opened from the slide they leave. */
const foldsQuests = () => deck.scenes.length > 12;
function folded(id) {
  if (!foldsQuests()) return false;
  const q = A?.quest.get(id); if (!q) return false;
  return !st.unfold?.has(q.from.id) || folded(q.from.id);
}
function questsFrom(s) { return [...pathsOut(s).map(d => A.quest.get(d.to)).filter(q => q && q.from === s), ...nestedQuests(s)]; }
/* Tidy: the trunk reads along one row and back along the next, like a road. Side quests sit under
   the slide they leave, in lanes that never overlap. */
function autoLayout() {
  reA();
  const GAP = 330, LANE = 250, T = A.T, cols = T.length <= 6 ? Math.max(1, T.length) : 5, width = (cols - 1) * GAP + CW;
  const placed = new Set(T.map(s => s.id)), col = i => { const r = Math.floor(i / cols), c = i % cols; return r % 2 ? cols - 1 - c : c; };
  let y = 0;
  for (let r = 0; r * cols < T.length; r++) {
    const row = T.slice(r * cols, (r + 1) * cols), lanes = [];
    row.forEach((s, i) => { s.x = col(r * cols + i) * GAP; s.y = y; });
    for (const b of row) for (const info of [...pathsOut(b).map(d => A.quest.get(d.to)), ...nestedQuests(b)]) {
      if (!info || placed.has(info.steps[0]?.id)) continue;
      const steps = info.steps.filter(x => !placed.has(x.id)); if (!steps.length) continue;
      const len = steps.length * 290 - 290, left = b.x + 20 + len > width + 60, x0 = left ? b.x - 20 - len : b.x + 20, x1 = x0 + len + CW;
      let n = 0; while (lanes[n]?.some(([a, c]) => a < x1 + 30 && c > x0 - 30)) n++;
      (lanes[n] ??= []).push([x0, x1]);
      steps.forEach((x, j) => { x.x = left ? b.x - 20 - j * 290 : x0 + j * 290; x.y = y + LANE * (n + 1); placed.add(x.id); });
    }
    y += CH + 110 + lanes.length * LANE;
  }
  let stray = 0; for (const s of deck.scenes) if (!placed.has(s.id)) { s.x = stray++ * 290; s.y = y + 60; }
}
/* Talks still in the old single long row are rewrapped when opened. Hand-placed maps are kept. */
function oldRow(d) {
  let s = d.scenes.find(x => x.id === d.start), i = 0; const seen = new Set();
  while (s && !seen.has(s.id)) { if (s.x !== i * 330 || s.y !== 0) return false; seen.add(s.id); i++; s = d.scenes.find(x => x.id === s.next); }
  return i > 6;
}
