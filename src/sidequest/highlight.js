/* ------------------------------------------------------------------ one thing, lit in every view of it
   A box in a diagram, a curve on a plot, a participant in a sequence, a part in a list: when two of
   them on the same slide carry the same name, pointing at one lights the other and dims the rest.
   "Motor" also finds "Motor current"; a box can be given other names it goes by. Where a plot has its
   reading line on, the boxes show what they measured at that moment, and ▶ replays the run-up to it. */
const hxNorm = t => String(t || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const hxStarts = (a, b) => a.length > 2 && b.startsWith(a + ' ');
const hxSame = (a, b) => a === b || hxStarts(a, b) || hxStarts(b, a);
const boxNames = b => [b.label, ...String(b.also || '').split(',')].map(t => hxNorm(fillText(t || ''))).filter(Boolean);
const hxSlide = () => pbox?.querySelector(':scope > .slide:last-of-type');
/* Everything on the slide that has a name: { view, names, el | trace }. */
function hxTargets(slide, s) {
  const out = [], by = new Map(s.c.diagram.boxes.map(b => [b.id, b]));
  for (const el of slide.querySelectorAll('.dbox[data-bid]')) { const b = by.get(el.dataset.bid); if (b && !b.ghost && b.shape !== 'group') out.push({ view: 'dg', names: boxNames(b), el }); }
  for (const el of slide.querySelectorAll('[data-hx]')) { const v = el.closest('.sq,.tr,.tr-radar,.bomv,.planpic'), names = el.dataset.hx.split('|').map(hxNorm).filter(Boolean); if (names.length) out.push({ view: v?.classList[0]?.replace('tr-radar', 'tr') || 'other', names, el }); }
  for (const r of livePlots.values()) if (r.s.id === s.id && r.gd.isConnected && r.C) for (const q of r.C.S) out.push({ view: 'p' + r.p.id, names: [hxNorm(q.name)], plot: r, col: q.col, group: q.group });
  return out;
}
/* The names on this slide that more than one view shows. A full match in a view beats a partial one. */
function hxFind(all, names) {
  const hit = new Set(), views = new Map(); for (const t of all) (views.get(t.view) || views.set(t.view, []).get(t.view)).push(t);
  let n = 0; for (const list of views.values()) { const full = list.filter(t => t.names.some(a => names.includes(a))), use = full.length ? full : list.filter(t => t.names.some(a => names.some(b => hxSame(a, b)))); if (use.length) n++; for (const t of use) hit.add(t); }
  return n > 1 ? { hit, views: new Set([...hit].map(t => t.view)) } : null;
}
function litTraces(r, on) {
  for (const el of r.gd.querySelectorAll('.cartesianlayer .trace,.legend .traces')) { const d = el.__data__, t = (Array.isArray(d) ? Array.isArray(d[0]) ? d[0][0] : d[0] : d)?.trace, m = t?.meta; el.style.opacity = !on || !m || m.curve || on.some(q => q.col === m.col && (q.group ?? '') === (m.group ?? '')) ? '' : '.16'; }
}
function relight() {
  const slide = PR.on && hxSlide(), s = slide && S(slide.dataset.sid); if (!s || deck.interactive === 'off') return;
  const lit = KV.get(s.id)?.lit, all = lit || slide.querySelector('.hx-dim') || slide.dataset.hx ? hxTargets(slide, s) : null; if (!all) return;
  const got = lit ? hxFind(all, lit) : null; slide.dataset.hx = got ? '1' : '';
  for (const t of all) if (t.el) { t.el.classList.toggle('hx-on', !!got?.hit.has(t)); t.el.classList.toggle('hx-dim', !!got && got.views.has(t.view) && !got.hit.has(t)); }
  for (const r of livePlots.values()) if (r.s.id === s.id) { const mine = got && [...got.hit].filter(t => t.plot === r); litTraces(r, mine?.length ? mine : null); }
  slide.querySelector('.dg')?.classList.toggle('hx-links', !!got?.views.has('dg')); bomLit?.(slide, s, got);
}
function setLit(s, names) { const v = kv(s), a = JSON.stringify(v.lit || null), b = JSON.stringify(names || null); if (a === b) return; if (names) v.lit = names; else delete v.lit; relight(); sendKind(s.id); }
/* What is under the pointer, when it has a match somewhere else on the slide. */
function hxAt(t, slide, s) {
  const b = t.closest('.dbox[data-bid]'), h = t.closest('[data-hx]'), k = t.closest('.legend .traces'); let names = null;
  if (b) { const q = s.c.diagram.boxes.find(x => x.id === b.dataset.bid); names = q && q.shape !== 'group' ? boxNames(q) : null; } else if (h) names = h.dataset.hx.split('|').map(hxNorm).filter(Boolean);
  else if (k) { const r = [...livePlots.values()].find(r => r.gd.contains(k)), m = k.__data__?.[0]?.trace?.meta, q = r?.C?.S.find(x => x.col === m?.col && (x.group ?? '') === (m?.group ?? '')); names = q ? [hxNorm(q.name)] : null; }
  return names?.length && hxFind(hxTargets(slide, s), names) ? names : null;
}
let hxLast = null;
function hxPoint(e) {
  if (!PR.on || AUDIENCE || TV.on || PR.busy || live.tool || deck.interactive === 'off' || e.buttons) return; const slide = hxSlide(), s = slide && S(slide.dataset.sid); if (!s || e.target === hxLast) return; hxLast = e.target;
  if (!slide.contains(e.target)) { if (KV.get(s.id)?.lit && !kv(s).hold) setLit(s, null); return; } if (kv(s).hold) return; setLit(s, hxAt(e.target, slide, s));
}
presentEl.addEventListener('pointermove', e => { if (e.pointerType !== 'touch') hxPoint(e); });
/* On a touch screen, and to keep something lit: with Explore on, a tap lights it until the next tap. */
presentEl.addEventListener('click', e => {
  if (!PR.on || AUDIENCE || !PR.inter || TV.on || e.target.closest('.kc')) return; const slide = hxSlide(), s = slide && S(slide.dataset.sid); if (!s || !slide.contains(e.target)) return;
  const n = hxAt(e.target, slide, s), v = kv(s); if (n && !(v.hold && JSON.stringify(n) === JSON.stringify(v.lit))) { v.hold = 1; setLit(s, n); if (!e.target.closest('.dbox')) e.stopPropagation(); } else if (v.hold) { delete v.hold; setLit(s, null); if (!e.target.closest('.dbox')) e.stopPropagation(); }
}, true);

/* ---- the reading line of a plot, followed by everything else on the slide */
const readsOn = s => [...livePlots.values()].filter(r => r.s.id === s.id && r.p.read && r.C && r.gd.isConnected && r.gd._fullLayout?.xaxis);
const seriesAt = (r, q) => { const v = PlotKit.valueAt(q, r.v.at); return v && Number.isFinite(v[0]) ? v[0] : null; };
function linkReading(r) {
  const s = r.s, slide = hxSlide(); if (!slide || slide.dataset.sid !== s.id || r.v.at == null || !r.C) return; const unit = q => (q.C.X?.unit || '') + '|' + q.C.xk;
  for (const o of readsOn(s)) if (o !== r && unit(o) === unit(r) && o.v.at !== r.v.at) { o.v.at = r.v.at; readLine(o); }
  let html = ''; const boxed = new Set(), dg = slide.querySelector('.dg'), all = readsOn(s).flatMap(o => o.C.S.map(q => ({ o, q, n: hxNorm(q.name) })));
  if (dg && deck.interactive !== 'off') for (const b of s.c.diagram.boxes) { if (b.ghost || b.shape === 'group') continue; const names = boxNames(b), full = all.filter(x => names.includes(x.n)), hit = full.length ? full : all.filter(x => names.some(n => hxStarts(n, x.n))); const L = hit.slice(0, 3).map(x => [x, seriesAt(x.o, x.q)]).filter(x => x[1] !== null); for (const [x] of L) boxed.add(x.q); if (L.length) html += `<div class="hx-val" style="left:${b.x + b.w / 2}px;top:${b.y + b.h}px">${L.map(([x, v]) => `<span style="--c:${x.q.color}"><b>${tidyNum(v)}</b> ${esc(x.q.unit || '')}</span>`).join('')}</div>`; }
  if (dg) { let at = dg.querySelector(':scope > .hx-vals'); if (html && !at) { at = document.createElement('div'); at.className = 'hx-vals'; dg.append(at); } if (at && at.innerHTML !== html) at.innerHTML = html; }
  seqFollow(slide, s, r.v.at, r.C.X?.unit || '');
  for (const o of readsOn(s)) if (o === r || unit(o) === unit(r)) {
    const L = o.gd._fullLayout, box = o.gd.parentElement.querySelector(':scope > .spl-read'); if (!box) continue; box.querySelectorAll('.spl-ahead,.spl-play').forEach(x => x.remove());
    /* what the boxes already say does not have to lie on top of the curves as well */
    if (o.C.S.every(q => boxed.has(q) || o.v.hid?.includes(traceKey({ meta: { col: q.col, group: q.group } })))) box.querySelector('.spl-vals')?.remove();
    if (r.v.play) { const x = L.xaxis.d2p(o.v.at), d = document.createElement('div'); d.className = 'spl-ahead'; Object.assign(d.style, { left: L.xaxis._offset + x + 'px', top: L.yaxis._offset + 'px', width: Math.max(0, L.xaxis._length - x) + 'px', height: L.yaxis._length + 'px' }); box.prepend(d); }
    if (!AUDIENCE && (o === r || !r.v.play)) { const b = document.createElement('button'); b.type = 'button'; b.className = 'spl-play'; b.textContent = o.v.play ? '❚❚' : '▶'; b.title = o.v.play ? 'Stop' : 'Replay up to the line'; b.setAttribute('aria-label', b.title); b.style.cssText = `left:${L.xaxis._offset}px;top:${L.height - 17 * L.font.size / 13}px;font-size:${L.font.size}px`; b.onpointerdown = e => { e.preventDefault(); e.stopPropagation(); playRead(o); }; b.onclick = e => { e.stopPropagation(); if (!e.detail) playRead(o); }; box.append(b); }
  }
}
const readLine = r => reading(r.gd, r.C, r.v, r.p.type, AUDIENCE ? null : () => { readsOn(r.s).forEach(stopRead); sendPlot(r); linkReading(r); });
function stopRead(r) { cancelAnimationFrame(r.playing); r.playing = 0; delete r.v.play; }
/* Replays from the left edge of what is on show to where the line was put, as fast as the whole view takes eight seconds. */
function playRead(r) {
  if (r.v.play) { stopRead(r); r.v.at = r.v.goal ?? r.v.at; delete r.v.goal; readingOn(r); sendPlot(r); return; }
  const X = r.gd._fullLayout.xaxis, log = X.type === 'log', a = Math.min(X.p2d(0), X.p2d(X._length)), b = Math.max(X.p2d(0), X.p2d(X._length)), f = v => log ? Math.log10(v) : v, g = v => log ? 10 ** v : v, first = f(Math.max(a, Math.min(...r.C.S.map(q => q.x[0]).filter(v => !log || v > 0)))), goal = r.v.at <= g(first + (f(b) - first) * .02) ? Math.min(b, Math.max(...r.C.S.map(q => q.x.at(-1)))) : r.v.at, ms = Math.max(900, 8000 * (f(goal) - first) / (f(b) - f(a) || 1)); let t0 = 0;
  r.v.play = 1; r.v.goal = goal; const run = t => { if (!r.gd.isConnected || !r.v.play) return; t0 ||= t; const k = Math.min(1, (t - t0) / ms); r.v.at = k === 1 ? goal : +g(first + (f(goal) - first) * k).toPrecision(9); if (k === 1) { stopRead(r); delete r.v.goal; } readingOn(r); sendPlot(r); if (k < 1) r.playing = requestAnimationFrame(run); }; r.playing = requestAnimationFrame(run);
}
function seqFollow(slide, s, at, unit) { const svg = slide.querySelector('.sq'), q = s.c.seq; if (!svg || !q || (kvLive(s).view || q.view) !== 'time' || (q.unit || '') !== unit) return; svg.querySelector('.sq-read')?.remove(); const x = timeX(q, at); if (x >= 350 && x <= 1490) svg.insertAdjacentHTML('beforeend', `<path class="sq-cursor sq-read" d="M${x} 230V${240 + Math.min(150, 520 / Math.max(1, q.lanes.length)) * q.lanes.length}"/>`); }
