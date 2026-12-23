/* ------------------------------------------------------------------ arranging slides
   The main path is an order of slides; everything else hangs off it. Moving a slide keeps to
   three rules, so a talk can never be arranged into a loop:
   - side quests travel with the slide they leave from;
   - a side quest that adds slides comes back to whatever slide now follows its start;
   - a path that replaces slides is tied to the slides it replaces. Moving its start takes them
     along, and it always rejoins after the last of them, so its end cannot come before its start. */

/* Every place where a path leaves off: its last slide, where it started and the main-path slides it replaces. */
function pathEnds(a = A) {
  const out = [];
  for (const [id, q] of a.quest) {
    const x = S(id), b = a.tIdx.get(q.from.id), to = S(x.next), n = a.T.length;
    if (to && !a.tIdx.has(to.id)) continue;
    const end = to ? a.tIdx.get(to.id) : q.kind === 'alt' && !q.nested ? n : b === n - 1 ? n : -1;
    if (end > b) out.push({ x, q, b, swaps: a.T.slice(b + 1, end) });
  }
  return out;
}
/* The main-path slides that move together when s is moved: [first, one past the last]. */
function moveGroup(s, ends = pathEnds()) {
  const i = A.tIdx.get(s.id); let e = i + 1;
  for (let k = i; k < e; k++) for (const p of ends) if (p.b === k) e = Math.max(e, k + 1 + p.swaps.length);
  return [i, e];
}
/* The paths that would skip the group if it were dropped in front of main-path slide `at`. */
function joinsAt(at, [i, e], ends = pathEnds()) {
  const inGroup = k => k >= i && k < e;
  return ends.filter(p => {
    if (inGroup(p.b)) return false;
    const rest = p.swaps.map((_, j) => p.b + 1 + j).filter(k => !inGroup(k)), last = rest[rest.length - 1];
    return rest.length > 0 && at > p.b && (at <= last || at === last + 1 && rest.length < p.swaps.length);
  });
}
const overlapping = () => deck.scenes.some((a, i) => deck.scenes.slice(i + 1).some(b => Math.abs(a.x - b.x) < CW && Math.abs(a.y - b.y) < CH));
/* A tidy map stays tidy. A hand-placed one keeps its places: the slides swap them, taking their side quests along. */
function replaceOnMap(was, tidy, crowded) {
  reA(); if (tidy) { autoLayout(); return; }
  was.T.forEach((o, k) => { const s = A.T[k], p = was.at.get(o.id); s.x = p.x; s.y = p.y; });
  for (const [id, q] of A.quest) { const x = S(id), p = was.at.get(id), f = was.at.get(q.from.id); x.x = p.x + q.from.x - f.x; x.y = p.y + q.from.y - f.y; }
  if (!crowded && overlapping()) autoLayout();
}
function mapPlaces() {
  const at = new Map(deck.scenes.map(s => [s.id, { x: s.x, y: s.y }])), back = () => deck.scenes.forEach(s => Object.assign(s, at.get(s.id)));
  autoLayout(); const tidy = deck.scenes.every(s => s.x === at.get(s.id).x && s.y === at.get(s.id).y); back();
  return { was: { T: A.T.slice(), at }, tidy, crowded: overlapping() };
}
/* Move a main-path slide in front of the one now at index `at` (at = the length puts it last). */
function moveSlide(id, at) {
  reA(); const s = S(id), T = A.T, ends = pathEnds(), [i, e] = moveGroup(s, ends);
  if (at >= i && at <= e) return false;
  const group = T.slice(i, e), rest = [...T.slice(0, i), ...T.slice(e)], to = at > i ? at - group.length : at;
  const order = [...rest.slice(0, to), ...group, ...rest.slice(to)], pos = new Map(order.map((x, k) => [x.id, k])), tail = T[T.length - 1].next, notes = [];
  const jumps = T.flatMap(b => b.route ? routeBranches(b).filter(r => A.tIdx.get(r.to) > A.tIdx.get(b.id) && pos.get(r.to) < pos.get(b.id)).map(r => `“${r.label}” now goes back to slide ${pos.get(r.to) + 1}`) : []);
  mutate(() => {
    const places = mapPlaces(), last = order[order.length - 1];
    order.forEach((x, k) => { x.next = order[k + 1]?.id || null; });
    if (tail) { const loop = tail === deck.start ? order[0].id : tail; if (loop !== last.id) last.next = loop; }
    deck.start = order[0].id;
    for (const p of ends) {
      const f = pos.get(p.q.from.id), carried = group.includes(p.q.from), stay = p.swaps.filter(x => carried || !group.includes(x));
      let end = f;
      if (stay.length) { end = Math.max(...stay.map(x => pos.get(x.id))); if (!carried && stay.length < p.swaps.length && order[end + 1] === group[0]) end += group.length; }
      else if (p.swaps.length && !p.q.route) { p.q.detour.kind = 'stub'; notes.push(`“${p.q.name}” no longer replaces anything, so it is now an ordinary side quest`); }
      p.x.next = order[end + 1]?.id || null;
    }
    syncStubs(); replaceOnMap(places.was, places.tidy, places.crowded); st.sel = id;
  });
  const n = group.length, k = pos.get(id) + 1;
  toastAct([n > 1 ? `Moved ${n} slides to ${k}–${k + n - 1}` : `Moved to slide ${k}`, ...notes, ...jumps].join('. '), 'Undo', undoThis());
  return true;
}
/* Undo for a message on screen: it only takes back the change it is about. */
const undoThis = () => { const top = undoStack[undoStack.length - 1]; return () => { if (undoStack[undoStack.length - 1] === top) undo(); }; };
const questOwn = q => q.steps.filter(x => A.quest.get(x.id).steps === q.steps);
/* Reorder the slides inside a side quest. Its start and where it comes back stay put. */
function moveQuestSlide(id, at) {
  reA(); const q = A.quest.get(id), own = questOwn(q), i = own.findIndex(x => x.id === id); if (at === i || at === i + 1) return false;
  const order = own.filter(x => x.id !== id); order.splice(at > i ? at - 1 : at, 0, own[i]);
  mutate(() => {
    const first = own[0].id, tail = own[own.length - 1].next, spots = own.map(x => ({ x: x.x, y: x.y })), pos = new Map(order.map((x, k) => [x.id, k]));
    const branches = own.flatMap(x => routeBranches(x).map(b => { let l = S(b.to), n = 0; while (l && !pos.has(l.next) && !A.tIdx.has(l.next) && S(l.next) && n++ < deck.scenes.length) l = S(l.next); return l && !pos.has(l.id) && pos.has(l.next) ? [x, l] : null; }).filter(Boolean));
    for (const x of deck.scenes) if (!pos.has(x.id)) {
      if (x.next === first) x.next = order[0].id;
      for (const d of x.detours) if (d.to === first) d.to = order[0].id;
      if (x.route) for (const [k, v] of Object.entries(x.route.to)) if (v === first) x.route.to[k] = order[0].id;
    }
    order.forEach((x, k) => { x.next = order[k + 1]?.id || tail; Object.assign(x, spots[k]); });
    for (const [x, l] of branches) if (pos.get(l.next) <= pos.get(x.id)) l.next = x.next;
    st.sel = id;
  });
  return true;
}
/* One step earlier (-1) or later (1), or null when it is already at that end. */
function stepSlide(s, dir) {
  if (A.tIdx.has(s.id)) { const [i, e] = moveGroup(s), at = dir < 0 ? i - 1 : e + 1; return at < 0 || at > A.T.length ? null : () => moveSlide(s.id, at); }
  const q = A.quest.get(s.id); if (!q) return null;
  const own = questOwn(q), i = own.indexOf(s), at = dir < 0 ? i - 1 : i + 2; return at < 0 || at > own.length ? null : () => moveQuestSlide(s.id, at);
}
const stepItems = (s, up = 'Move up', down = 'Move down') => [[-1, up, 'Alt+↑'], [1, down, 'Alt+↓']].flatMap(([d, label, k]) => { const fn = stepSlide(s, d); return fn ? [{ label, d: k, fn }] : []; });

/* Deleting a slide that side quests leave from: they move to the main-path slide before it. */
function rehangQuests(s, a) {
  const i = a.tIdx.get(s.id), host = i === undefined ? a.quest.get(s.id)?.from : a.T[i - 1] || a.T[i + 1];
  const own = questsFrom(s).length ? pathsOut(s).filter(d => { const q = a.quest.get(d.to); return q && q.step === 0 && (q.from === s || q.nested); }) : [];
  if (!host || !own.length) return null;
  return { host, n: own.length, move() {
    for (const d of own) if (!host.detours.some(x => x.to === d.to)) {
      const q = a.quest.get(d.to), swaps = q.skipped.filter(x => x !== host);
      host.detours.push({ id: d.route ? uid('d') : d.id, to: d.to, label: d.label, anchor: null, kind: q.kind === 'alt' && swaps.length ? 'alt' : 'stub' });
    }
  } };
}
/* The bin on a thumbnail: straight away for a plain slide, a choice when side quests hang off it. */
function binSlide(s, at) {
  const own = questsFrom(s), n = own.reduce((t, q) => t + q.steps.length, 0); if (!own.length) { deleteScene(s.id); return; }
  const many = own.length > 1, i = A.tIdx.get(s.id), host = i === undefined ? A.quest.get(s.id)?.from : A.T[i - 1] || A.T[i + 1];
  openMenu(at, [{ h: `Delete “${sceneName(s)}”` }, ...(host ? [{ label: `Keep its side quest${many ? 's' : ''}`, d: `moves to slide ${slideNum(host)}`, fn: () => deleteScene(s.id) }] : []),
    { label: `Delete its side quest${many ? 's' : ''} too`, d: `${n + 1} slides`, fn: () => deleteScene(s.id, { withQuests: true }) }]);
}

/* ---- dragging in the list. A mouse drags the slide itself; a finger or pen uses the grip, so a swipe still scrolls. */
const ROW_TOOLS = '<button type="button" class="grip" title="Drag to reorder" aria-label="Drag to reorder">⠿</button><button type="button" class="bin" title="Delete this slide" aria-label="Delete this slide">✕</button>';
let rowDrag = null, rowDragEnd = 0, inStrip = false;
function dropAt(d, y) {
  const rows = $$('#outline .oli[data-go]'), box = r => r.getBoundingClientRect();
  if (d.quest) {
    const own = d.own.map(x => rows.find(r => r.dataset.go === x.id)).map(box); let at = own.findIndex(r => y < r.top + r.height / 2); if (at < 0) at = own.length;
    return { at, on: own[Math.min(at, own.length - 1)], y: at < own.length ? own[at].top : own[own.length - 1].bottom, same: at === d.i || at === d.i + 1 };
  }
  const units = []; for (const r of rows) { if (r.closest('.falt')) continue; if (A.tIdx.has(r.dataset.go)) units.push({ top: box(r).top, bottom: box(r).bottom, el: r }); else if (A.quest.has(r.dataset.go)) units[units.length - 1].bottom = box(r).bottom; }
  let at = units.findIndex(u => y < (u.top + u.bottom) / 2); if (at < 0) at = units.length;
  return { at, on: box(units[Math.min(at, units.length - 1)].el), y: at < units.length ? units[at].top : units[units.length - 1].bottom, same: at >= d.group[0] && at <= d.group[1], joins: joinsAt(at, d.group, d.ends) };
}
function startRowDrag(d) {
  const s = S(d.id), q = A.quest.get(s.id); d.on = true; d.quest = !A.tIdx.has(s.id);
  let ids = [s.id];
  if (d.quest) { d.own = questOwn(q); d.i = d.own.indexOf(s); }
  else { d.ends = pathEnds(); d.group = moveGroup(s, d.ends); const g = A.T.slice(...d.group); ids = deck.scenes.filter(x => g.includes(x) || g.includes(A.quest.get(x.id)?.from)).map(x => x.id); d.side = ids.length - g.length; }
  $$('#outline .oli[data-go]').forEach(r => r.classList.toggle('moving-row', ids.includes(r.dataset.go)));
  d.line = Object.assign(document.createElement('div'), { className: 'drop-line' }); d.tag = Object.assign(document.createElement('div'), { className: 'drag-tag' });
  $('#outline').append(d.line); document.body.append(d.tag); document.body.classList.add('row-dragging'); hidePeek(); $('#menu').style.display = 'none';
  const scroll = () => { if (rowDrag !== d) return; const o = $('#outline'), r = o.getBoundingClientRect(), v = d.y < r.top + 44 ? -9 : d.y > r.bottom - 44 ? 9 : 0; if (v) { o.scrollTop += v; paintRowDrag(d); } requestAnimationFrame(scroll); }; scroll();
}
function paintRowDrag(d) {
  const o = $('#outline'), t = d.drop = dropAt(d, d.y), n = d.quest ? 1 : d.group[1] - d.group[0];
  d.line.hidden = t.same; d.line.style.top = t.y - o.getBoundingClientRect().top + o.scrollTop - 3 + 'px'; d.line.style.left = t.on.left - o.getBoundingClientRect().left + 'px'; d.line.style.width = t.on.width + 'px';
  d.tag.innerHTML = `<b>${esc(sceneName(S(d.id)))}</b>` + [n > 1 ? `with the ${n - 1} slide${n > 2 ? 's' : ''} its detail path replaces` : '', d.side ? `${d.side} side-quest slide${d.side > 1 ? 's' : ''} come${d.side > 1 ? '' : 's'} along` : '', !t.same && t.joins?.length ? `“${t.joins[0].q.name}” will skip it here` : ''].filter(Boolean).map(x => `<span>${esc(x)}</span>`).join('');
  d.tag.style.left = Math.min(d.x + 16, innerWidth - d.tag.offsetWidth - 8) + 'px'; d.tag.style.top = clamp(d.y + 12, 8, innerHeight - d.tag.offsetHeight - 8) + 'px';
}
function endRowDrag(drop) {
  const d = rowDrag; rowDrag = null; if (!d?.on) return;
  d.line.remove(); d.tag.remove(); document.body.classList.remove('row-dragging'); $$('.moving-row').forEach(r => r.classList.remove('moving-row')); rowDragEnd = Date.now();
  if (drop && d.drop && !d.drop.same) d.quest ? moveQuestSlide(d.id, d.drop.at) : moveSlide(d.id, d.drop.at);
}
$('#outline').addEventListener('pointerdown', e => {
  const row = e.target.closest('.oli[data-go]'), grip = e.target.closest('.grip');
  if (VIEWER || !row || e.button !== 0 || e.target.closest('.bin,input,[contenteditable=true]') || !(grip || e.pointerType === 'mouse')) return;
  if (!A.tIdx.has(row.dataset.go) && !A.quest.has(row.dataset.go)) return;
  rowDrag = { id: row.dataset.go, x0: e.clientX, y0: e.clientY, pid: e.pointerId };
});
addEventListener('pointermove', e => {
  const d = rowDrag; if (!d || e.pointerId !== d.pid) return; d.x = e.clientX; d.y = e.clientY;
  if (!d.on) { if (Math.hypot(d.x - d.x0, d.y - d.y0) < 6) return; startRowDrag(d); }
  e.preventDefault(); paintRowDrag(d);
});
addEventListener('pointerup', e => { if (rowDrag?.pid === e.pointerId) endRowDrag(true); });
addEventListener('pointercancel', e => { if (rowDrag?.pid === e.pointerId) endRowDrag(false); });
/* The click that ends a drag is not a click on a slide; the bin and grip are not either. */
$('#outline').addEventListener('click', e => {
  const row = e.target.closest('.oli[data-go]'), bin = e.target.closest('.bin');
  if (Date.now() - rowDragEnd < 250) { e.stopPropagation(); return; }
  if (bin && Date.now() - lpAt > 800) { e.stopPropagation(); binSlide(S(row.dataset.go), bin); }
});
addEventListener('pointerdown', e => { inStrip = !!e.target.closest?.('#left'); }, true);
/* With the list in use, Delete and Alt+arrows act on the slide rather than on what is on it. */
addEventListener('keydown', e => {
  if (rowDrag?.on && e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); endRowDrag(false); return; }
  if (VIEWER || AUDIENCE || PR.on || e.target.closest?.('input,textarea,select,[contenteditable=true]')) return;
  const s = S(st.sel); if (!s) return;
  if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); e.stopImmediatePropagation(); stepSlide(s, e.key === 'ArrowUp' ? -1 : 1)?.(); }
  else if (inStrip && st.view === 'scene' && !st.edSel && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); e.stopImmediatePropagation(); binSlide(s, $(`#outline [data-go="${s.id}"]`) || $('#left')); }
}, true);
