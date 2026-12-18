/* ------------------------------------------------------------------ signals on the canvas
   Everything about a connection's signals is reached from the connection itself: right-click a line
   for the signals it carries, its nets and a breakout; right-click one lane of a fanned-out bundle
   for that signal; click a signal's name to highlight its net and double-click to name it.
   Double-click a breakout to see and change how its conductors join. */

/* The signal under the pointer on a fanned-out bundle, from the lane's offset to the route. */
function laneAt(eid, w) {
  const it = lastRoutes.get(eid), e = edgeById(eid);
  if (!it?.result || !e || !isExploded(e)) return null;
  const list = sigs(e), N = list.length, half = (N - 1) / 2 * SP;
  let best = null;
  for (const p of it.result.paths) for (let i = 0; i < p.pts.length - 1; i++) {
    const a = p.pts[i], b = p.pts[i + 1], L = dist(a, b); if (L < 1) continue;
    const u = unit(a, b), t = (w.x - a.x) * u.x + (w.y - a.y) * u.y, o = -(w.x - a.x) * u.y + (w.y - a.y) * u.x;
    const miss = Math.max(0, -t, t - L) + Math.max(0, Math.abs(o) - half - SP / 2);
    if (miss > 6 || (best && miss >= best.miss)) continue;
    const k = clamp(Math.round((o + half) / SP), 0, N - 1);
    if (laneSkipped(it, p, list[k])) continue;
    best = { miss, s: list[k] };
  }
  return best?.s || null;
}
const reopen = fn => setTimeout(fn, 0);
function toggleOmit(e, s, node = null) {
  const on = !omittedAt(e, s.id, node);
  if (on && !node && sigs(e).length <= 1) { toast('A connection carries at least one signal. Delete it instead.'); return false; }
  mutate(() => {
    const list = (e.omit || []).filter(o => !(o.signalId === s.id && (o.node || null) === node));
    if (on) list.push(node ? { signalId: s.id, node } : { signalId: s.id });
    if (list.length) e.omit = list; else delete e.omit;
  });
  return true;
}
/* Signals carried: a check list that stays open while you tick. */
function carriedMenu(e, anchor, node = null) {
  const t = tagOf(e); if (!t) return;
  const nm = node && byId(node)?.name;
  const list = node ? sigs(e) : t.signals;
  openMenu(anchor, [{ h: node ? `Signals at ${nm}` : 'Signals this connection carries' },
    ...list.map(s => { const on = !omittedAt(e, s.id, node); return { label: `${on ? '☑' : '☐'}  ${s.name}`, d: s.detail, fn: () => { if (toggleOmit(e, s, node)) reopen(() => carriedMenu(e, anchor, node)); } }; }),
    { sep: true }, { label: 'Done', fn: () => {} }]);
}
function endPickMenu(e, anchor) {
  openMenu(anchor, [{ h: 'Which box leaves signals out?' }, ...endsOf(e).map(en => {
    const left = sigs(e).filter(s => omittedAt(e, s.id, en.node)).length;
    return { label: byId(en.node)?.name || 'Box', d: left ? `${left} left out ›` : '›', fn: () => reopen(() => carriedMenu(e, anchor, en.node)) };
  })]);
}
function dirMenu(t, s, anchor) {
  const cur = sigDir(t, s);
  openMenu(anchor, [{ h: `${s.name}: direction, for every ${t.name} connection` },
    ...SIG_DIRS.map(([v, l]) => ({ label: l, cur: cur === v, d: v === 'out' ? 'first end drives it' : v === 'in' ? 'the other end drives it' : '', fn: () => mutate(() => { s.dir = v; }) }))]);
}
function netsOfMenu(e, anchor) {
  const N = computeNets();
  openMenu(anchor, [{ h: 'Nets on this connection' }, ...sigs(e).map(s => {
    const net = N.byRow.get(rowKeyOf(e, s));
    return { label: s.name, d: net ? net.name + (net.named ? '' : ' (unnamed)') : '', fn: () => highlightNet(rowKeyOf(e, s)) };
  })]);
}
/* Items for one signal: the lane or label that was right-clicked. */
function signalItems(e, s, anchor) {
  const t = tagOf(e), key = rowKeyOf(e, s), net = conductive(t) && computeNets().byRow.get(key), items = [{ h: `${s.name}${net ? ' · net ' + net.name : ''}` }];
  if (net) items.push({ label: view.netHi && view.traced?.seen.has(key) ? 'Stop highlighting' : 'Highlight net', d: 'click', fn: () => view.netHi && view.traced?.seen.has(key) ? clearNet() : highlightNet(key) });
  if (net && EDIT) items.push({ label: net.explicit ? 'Rename net…' : 'Name this net…', d: 'double-click', fn: () => promptNetName(key, anchor) });
  if (EDIT && conductive(t)) items.push({ label: 'Direction', d: (SIG_DIRS.find(x => x[0] === sigDir(t, s))?.[1] || '') + ' ›', fn: () => reopen(() => dirMenu(t, s, anchor)) });
  if (EDIT) items.push({ label: `Leave ${s.name} out of this connection`, fn: () => toggleOmit(e, s) });
  return items;
}
function connectionMenuItems(e, w, anchor) {
  const t = tagOf(e), items = [], lane = laneAt(e.id, w);
  if (lane) items.push(...signalItems(e, lane, anchor), { sep: true });
  if (!t?.signals.length) return items;
  items.push({ label: isExploded(e) ? 'Hide signals' : 'Show signals', d: 'double-click', fn: () => toggleExpand(e.id) });
  if (EDIT) items.push({ label: 'Signals carried', d: `${sigs(e).length} of ${t.signals.length} ›`, fn: () => reopen(() => carriedMenu(e, anchor)) });
  if (EDIT && endsOf(e).length > 2) items.push({ label: 'Signals at one box', d: '›', fn: () => reopen(() => endPickMenu(e, anchor)) });
  if (conductive(t)) items.push({ label: 'Nets', d: '›', fn: () => reopen(() => netsOfMenu(e, anchor)) });
  if (EDIT && conductive(t) && endsOf(e).length === 2 && routeOf(e) !== 'bus' && sigs(e).length > 1 && !isBreakout(e.from) && !isBreakout(e.to))
    items.push({ label: 'Add breakout here', d: 'split the bundle', fn: () => addBreakout(e, w) });
  return items;
}

/* ------------------------------------------------------------------ breakouts
   A breakout splits a bundle: the bundle arrives on one side, and thinner connections leave with
   some of its signals. Conductors join by name (5V to 5V, TX to TX) unless the wiring says otherwise. */
const BREAKOUT_W = 16;
function breakoutNode(pt, n) {
  const h = Math.max(56, n * SP + 22), parent = containerAt(pt);
  return { id: uid('n'), name: 'Breakout', shape: 'breakout', color: 'slate', x: snap(pt.x - BREAKOUT_W / 2), y: snap(pt.y - h / 2), w: BREAKOUT_W, h,
    parent: parent && !parent.collapsed ? parent.id : null, props: [], notes: '', ports: [] };
}
function addBreakout(e, w) {
  const bo = breakoutNode(w, sigs(e).length), to = e.to;
  mutate(() => {
    doc.nodes.push(bo); if (bo.parent) growToFit(bo);
    const tail = { ...JSON.parse(JSON.stringify(e)), id: uid('e'), from: bo.id, fromSide: null, fromLabel: '', fromPort: null,
      waypoints: [], path: null, hub: null, pinMap: (e.pinMap || []).filter(m => m.node === to) };
    if (!tail.pinMap.length) delete tail.pinMap;
    Object.assign(e, { to: bo.id, toSide: null, toLabel: '', toPort: null, waypoints: [], path: null });
    if (e.pinMap) { e.pinMap = e.pinMap.filter(m => m.node !== to); if (!e.pinMap.length) delete e.pinMap; }
    if (e.omit) e.omit = e.omit.filter(o => !o.node || o.node !== to);
    if (tail.omit) tail.omit = tail.omit.filter(o => !o.node || o.node === to);
    doc.edges.push(tail);
    view.sel = new Set([bo.id]);
  });
  toast('Breakout added. Draw a connection from it to split signals off; double-click it to see the wiring.');
}

/* The wiring of one breakout: every conductor that reaches it, and what it joins. */
function breakoutRows(id) {
  const graph = traceGraph(doc.edges, sigs, { breakout: isBreakout }), ends = graph.at.get(id) || [];
  const items = ends.map(end => {
    const row = graph.rows.get(end.key);
    const far = endsOf(row.edge).filter(x => x.node !== id).map(x => byId(x.node)?.name).filter(Boolean).join(', ');
    return { end, row, far, label: `${tagOf(row.edge)?.name || 'Connection'} · ${row.signal.name}`, group: `${tagOf(row.edge)?.name || 'Connection'} ↔ ${far || '…'}` };
  });
  for (const x of items) x.others = items.filter(o => endsJoin(x.end, o.end));
  return { graph, ends: items };
}
function setBreakoutPin(id, item, choice, all) {
  const e = item.row.edge, sid = item.row.signal.id;
  const write = (edge, signalId, pin) => {
    edge.pinMap = (edge.pinMap || []).filter(m => !(m.node === id && m.signalId === signalId));
    if (pin) edge.pinMap.push({ node: id, port: '', signalId, pinId: pin });
    if (!edge.pinMap.length) delete edge.pinMap;
  };
  mutate(() => {
    if (choice === 'auto') {
      const mates = all.filter(x => x !== item && x.end.pin && x.end.pin === item.end.pin);
      write(e, sid, null);
      if (mates.length === 1) write(mates[0].row.edge, mates[0].row.signal.id, null);
    } else if (choice === 'none') write(e, sid, 'x' + uid('').slice(-6));
    else {
      const other = all[+choice]; if (!other) return;
      const pin = other.end.pin || 'j' + uid('').slice(-6);
      write(e, sid, pin);
      if (!other.end.pin) write(other.row.edge, other.row.signal.id, pin);
    }
  });
}
function renderBreakoutPop() {
  let pop = $('#bo-pop');
  const n = view.boPop && byId(view.boPop);
  if (!n || !isBreakout(n.id)) { if (pop) pop.hidden = true; view.boPop = null; return; }
  if (!pop) { pop = document.createElement('div'); pop.id = 'bo-pop'; pop.className = 'float'; document.body.appendChild(pop); }
  const { ends } = breakoutRows(n.id), groups = new Map();
  ends.forEach((x, i) => { x.i = i; if (!groups.has(x.group)) groups.set(x.group, []); groups.get(x.group).push(x); });
  const joinText = x => x.others.length ? x.others.map(o => `${esc(o.row.signal.name)} <small>to ${esc(o.far)}</small>`).join(', ') : '<span class="bo-stop">stops here</span>';
  const options = x => [`<option value="auto"${!x.end.pin ? ' selected' : ''}>By name</option>`,
    ...ends.filter(o => o.row.edge !== x.row.edge).map(o => `<option value="${o.i}"${x.end.pin && o.end.pin === x.end.pin ? ' selected' : ''}>${esc(o.label)}</option>`),
    `<option value="none"${x.end.pin && !x.others.length ? ' selected' : ''}>Nothing: stops here</option>`].join('');
  pop.innerHTML = `<div class="bo-h"><b>${esc(n.name)}</b><span>wiring</span><button class="x" data-bo-close title="Close (Esc)">✕</button></div>
    ${ends.length ? [...groups].map(([g, xs]) => `<div class="bo-g">${esc(g)}</div>${xs.map(x => `<div class="bo-r"><span class="bo-s">${esc(x.row.signal.name)}</span><span class="bo-j">${x.others.length ? '↔ ' : ''}${joinText(x)}</span>
      ${EDIT ? `<select data-bo-pin="${x.i}" aria-label="Join ${esc(x.label)} to">${options(x)}</select>` : ''}</div>`).join('')}`).join('')
      : '<p class="hint-sm">Nothing reaches this breakout yet. Connect a bundle to one side and its parts to the other.</p>'}
    <p class="hint-sm">Signals join by name: 5V to 5V, TX to TX. Pick another to cross-wire one, or Nothing to stop it here.</p>`;
  pop.hidden = false;
  placeBreakoutPop();
  pop.onchange = ev => { const s = ev.target.closest('[data-bo-pin]'); if (s) setBreakoutPin(n.id, ends[+s.dataset.boPin], s.value, ends); };
  pop.onclick = ev => { if (ev.target.closest('[data-bo-close]')) { view.boPop = null; renderBreakoutPop(); } };
}
function placeBreakoutPop() {
  const pop = $('#bo-pop'), n = view.boPop && byId(view.boPop); if (!pop || pop.hidden || !n) return;
  const r = stageRect(), b = box(n), x = r.left + view.tx + (b.x + b.w) * view.k + 14, y = r.top + view.ty + b.y * view.k;
  pop.style.left = Math.max(8, Math.min(x, innerWidth - pop.offsetWidth - 8)) + 'px';
  pop.style.top = Math.max(70, Math.min(y, innerHeight - pop.offsetHeight - 8)) + 'px';
}
function openBreakoutWiring(id) { view.boPop = id; view.sel = new Set([id]); render(); }
document.addEventListener('pointerdown', ev => { if (view.boPop && !ev.target.closest?.('#bo-pop') && !ev.target.closest?.(`[data-node="${view.boPop}"]`)) { view.boPop = null; renderBreakoutPop(); } }, true);
document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && view.boPop) { view.boPop = null; renderBreakoutPop(); } }, true);
