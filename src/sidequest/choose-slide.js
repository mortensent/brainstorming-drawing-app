/* ------------------------------------------------------------------ the next slide, chosen by a box
   scene.route = {graph, node, to: {outcome: scene id}}. An outcome is a dropdown option's id, or
   on/off for a yes/no box. One without a slide follows the scene's normal Continue. */
function routeOutcomes(g, id, seen = new Set()) {
  const n = g?.nodes.find(x => x.id === id), op = n?.logic.op; if (!n || seen.has(id)) return null;
  seen.add(id); const from = () => g.links.find(l => l.to === id)?.from;
  if (op === 'choice') return Decisions.create(g).rowsOf(id).map(r => ({ key: r.id, text: r.text }));
  if (op === 'label') return routeOutcomes(g, from(), seen);
  if (op === 'status') return [{ key: 'on', text: String(n.logic.yes ?? 'On') }, { key: 'off', text: String(n.logic.no ?? 'Off') }];
  if (op === 'ranges') { const run = Decisions.create(g), named = (row, rule) => { const w = run.wordOf(id, row); return { key: row, text: w ? w + ' (' + rule + ')' : rule[0].toUpperCase() + rule.slice(1) }; }; return [...Decisions.bands(n.logic).map(b => named(b.id, run.bandText(id, b.id))), named('else', 'otherwise')]; }
  return Decisions.type(op) === 'boolean' && !['button', 'pulse'].includes(op) ? [{ key: 'on', text: 'On' }, { key: 'off', text: 'Off' }] : null;
}
function routeOutcome(run, id, seen = new Set()) {
  const op = run?.nodes.get(id)?.logic.op; if (!op || seen.has(id) || run.errors.has(id)) return null;
  seen.add(id); if (op === 'choice') return run.row(id)?.id ?? null;
  if (op === 'label') return routeOutcome(run, run.inputs.get(id)[0], seen);
  if (op === 'ranges') return run.band(id);
  const v = run.values.get(op === 'status' ? run.inputs.get(id)[0] : id); return typeof v === 'boolean' ? v ? 'on' : 'off' : null;
}
/* Where Continue leads right now. Outside a presentation that is the normal next slide. */
function nextScene(s) {
  const r = s.route, key = r && PR.on ? outcomeOf(r) : null;
  if (PR.on && s.hidden && S(PR.back)) return S(PR.back);
  return (key !== null && S(r.to[key])) || visibleNext(s.next);
}
/* Slides a route can lead to, one entry per slide, shaped like side quests so the map, the
   outline, timings and the handout treat them as paths. */
function routeBranches(s) {
  const r = s.route; if (!r) return [];
  const list = longOutcomes(r) || [], out = [];
  for (const o of list) {
    const to = r.to[o.key]; if (!S(to)) continue;
    const same = out.find(b => b.to === to); if (same) same.label += ', ' + (o.long || o.text); else out.push({ id: 'r:' + o.key, to, label: o.long || o.text, anchor: null, route: true });
  }
  return out;
}
const pathsOut = s => s.route ? [...s.detours, ...routeBranches(s).filter(b => b.to !== s.next && !s.detours.some(d => d.to === b.to))] : s.detours;
const nestedQuests = s => [...A.quest.values()].filter(q => q.nested && q.step === 0 && q.from === s);
function dropRoutes(ids, follow) {
  for (const x of deck.scenes) if (x.route) for (const [k, to] of Object.entries(x.route.to)) if (ids.has(to)) { const n = follow?.(to); if (n) x.route.to[k] = n; else delete x.route.to[k]; }
}
/* A new slide for one outcome. It comes back wherever the other choices do. */
function newRouteScene(s, text) {
  const chosen = new Set(Object.values(s.route.to)), after = S(s.next), back = after && chosen.has(after.id) ? after.next : s.next;
  const n = blankScene('bullets', { title: text }); n.next = back || null; n.x = s.x + 40; n.y = questSpot(s, n.x);
  deck.scenes.push(n); return n.id;
}
function setRoute(s, ref, key, value) {
  mutate(() => {
    if (!s.route || s.route.graph !== ref.graph || s.route.node !== ref.node) s.route = { ...ref, to: {} };
    const list = outcomesOf(ref) || [];
    if (key === '*') { for (const o of list) if (!S(s.route.to[o.key])) s.route.to[o.key] = newRouteScene(s, o.text); }
    else if (value === '+') s.route.to[key] = newRouteScene(s, list.find(o => o.key === key)?.text || 'New slide');
    else if (value) s.route.to[key] = value; else delete s.route.to[key];
    const live = new Set(list.map(o => o.key)); for (const k of Object.keys(s.route.to)) if (!live.has(k)) delete s.route.to[k];
    if (!Object.keys(s.route.to).length) delete s.route;
  });
}
const chooserOf = ref => ref.graph === 'values' ? valueById(ref.node) : decisionGraphs().get(ref.graph)?.nodes.find(x => x.id === ref.node);
function routeEditor(sid, ref) {
  const el = document.createElement('div'); el.className = 'route-edit';
  const paint = () => {
    const s = S(sid), n = chooserOf(ref), list = outcomesOf(ref);
    if (!s || !n || !list) { el.innerHTML = '<p>What chose the next slide is gone. Continue is used instead.</p>'; return; }
    const on = s.route?.graph === ref.graph && s.route.node === ref.node, to = on ? s.route.to : {}, others = deck.scenes.filter(x => x.id !== s.id);
    const other = s.route && !on && chooserOf(s.route);
    el.innerHTML = (other ? `<p>${esc(other.name)} chooses the next slide now. Picking one here replaces it.</p>` : '') +
      list.map(o => `<label><span>${esc(o.text)}</span><select data-out="${esc(o.key)}" aria-label="Slide for ${esc(o.text)}"><option value="">Same as anything else</option>${others.map(x => `<option value="${x.id}"${to[o.key] === x.id ? ' selected' : ''}>${esc(slideNum(x) + ' · ' + sceneName(x))}</option>`).join('')}<option value="+">＋ New slide</option></select></label>`).join('') +
      `<label class="else"><span>Anything else</span><select data-else aria-label="Slide for anything else">${opts(s.next, others, '— end of talk —')}</select></label><div class="btns">` +
      (list.some(o => !S(to[o.key])) ? '<button class="btn sm" data-all>＋ A new slide for each</button>' : '') + (on ? '<button class="btn sm" data-clear>Stop choosing</button>' : '') + '</div>';
  };
  el.addEventListener('change', e => {
    e.stopPropagation(); const s = S(sid), t = e.target;
    if (t.dataset.out !== undefined) setRoute(s, ref, t.dataset.out, t.value); else if ('else' in t.dataset) mutate(() => { s.next = t.value || null; });
    paint();
  });
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; e.stopPropagation(); const s = S(sid);
    if ('all' in b.dataset) setRoute(s, ref, '*'); else mutate(() => { delete s.route; });
    paint();
  });
  paint(); return el;
}
function openRouteEditor(at, s, id) {
  const g = s.c.diagram.logic, n = g.nodes.find(x => x.id === id), el = document.createElement('div');
  el.innerHTML = `<h5>${esc(n.name)} chooses the next slide</h5>`; el.append(routeEditor(s.id, { graph: g.id, node: id }));
  UI.open(at, el, { width: 340, label: 'Next slide' });
}
const routedBy = (s, id) => !!s.route && s.route.graph === s.c.diagram?.logic?.id && s.route.node === id;
/* In Details, any value or drawing in the deck can choose, so an answer given early can steer a later slide. */
function slideRoute(s) {
  if (VIEWER || AUDIENCE) return; let host = $('#insp .decision-config');
  const list = (deck.values || []).filter(v => valueOutcomes(v.id)).map(v => [JSON.stringify(['values', v.id]), 'Value · ' + v.name]); for (const [id, g] of decisionGraphs()) for (const n of g.nodes) if (routeOutcomes(g, n.id) && (!valueById(n.logic.shared) || s.route?.node === n.id)) list.push([JSON.stringify([id, n.id]), (id === s.c.diagram?.logic?.id ? '' : (g.title || id) + ' · ') + n.name]);
  if (!list.length && !s.route) return;
  if (!host) { host = document.createElement('div'); host.className = 'sec decision-config'; host.dataset.uiTab = 'Live'; host.innerHTML = '<h4>Next slide</h4>'; $('#insp').append(host); }
  const cur = s.route ? JSON.stringify([s.route.graph, s.route.node]) : '', box = document.createElement('div'); box.className = 'route-host';
  if (cur && !list.some(([k]) => k === cur)) list.push([cur, 'Missing box']);
  box.innerHTML = `<label><span>Next slide chosen by</span><select data-route-by aria-label="Next slide chosen by"><option value="">Always Continue</option>${list.map(([k, l]) => `<option value="${esc(k)}"${k === cur ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  const show = v => { box.querySelector('.route-edit')?.remove(); if (v) { const [graph, node] = JSON.parse(v); box.append(routeEditor(s.id, { graph, node })); } };
  box.querySelector('select').onchange = e => { e.stopPropagation(); if (!e.target.value && S(s.id).route) mutate(() => { delete S(s.id).route; }); else show(e.target.value); };
  show(cur); host.append(box);
}
function paintNext() {
  const go = $('#meetingBar .go'), s = S(PR.id); if (!go || !s) return;
  const next = nextScene(s), left = pointsLeft(), text = left ? (left === 1 ? 'Last point ›' : `Next point, ${left} to come ›`) : next ? 'Next: ' + sceneName(next) + ' ›' : 'End of talk';
  if (go.textContent !== text) go.textContent = text; go.disabled = !next && !left;
  const p = s.route && $('#ppanel [data-pgo="next"]'); if (p && next && p.dataset.to !== next.id) renderPanel();
  phoneDesk();
}
