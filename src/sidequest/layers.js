/* ------------------------------------------------------------------ layers to switch while presenting
   s.c.layers = [{ id, name, boxes, links, plan, off }]: named parts of a slide with a switch each.
   `off` is how a layer starts. Something in two layers shows while either is on; something in none
   always shows. A connection goes with the boxes at its ends. A floor plan brings its own layers. */
const layersOf = s => s?.c.layers || [];
const layerOn = (s, l, opt) => { const v = kvLive(s, opt).lay; return v && l.id in v ? v[l.id] : !l.off; };
/* Layers a slide could have: each group, each kind of connection, each layer of a floor plan. */
function layerIdeas(s) {
  const dg = s.c.diagram, out = [], dia = ['diagram', 'diagram-notes'].includes(s.template), inside = g => dg.boxes.filter(b => b !== g && b.x >= g.x - 2 && b.y >= g.y - 2 && b.x + b.w <= g.x + g.w + 2 && b.y + b.h <= g.y + g.h + 2).map(b => b.id);
  if (dia) {
    for (const g of dg.boxes) if (g.shape === 'group') out.push({ key: 'g' + g.id, name: g.label || 'Group', boxes: [g.id, ...inside(g)], links: [] });
    const kinds = new Map(); for (const l of dg.links) { const n = l.kind || l.label; if (n) (kinds.get(n) || kinds.set(n, []).get(n)).push(l.id); } for (const [name, links] of kinds) out.push({ key: 'k' + name, name, boxes: [], links });
  }
  for (const it of itemsOf(s)) if (it.kind === 'plan') for (const l of it.pic?.layers || []) out.push({ key: 'p' + it.id + l.name, name: l.name, boxes: [], links: [], plan: { item: it.id, name: l.name } });
  return out;
}
function applyLayers(el, s, opt) {
  const L = layersOf(s); if (!L.length) return; const on = new Map(), put = (k, v) => on.set(k, on.get(k) || v);
  for (const l of L) { const v = layerOn(s, l, opt); for (const b of l.boxes || []) put('b' + b, v); for (const k of l.links || []) put('l' + k, v); if (l.plan) put('p' + l.plan.item + '/' + l.plan.name, v); }
  const off = k => on.get(k) === false, cls = (q, v) => { for (const x of el.querySelectorAll(q)) x.classList.toggle('lay-off', v); }, E = CSS.escape;
  for (const b of s.c.diagram.boxes) cls(`[data-bid="${E(b.id)}"]`, off('b' + b.id));
  for (const v of el.querySelectorAll('.dvenn')) v.classList.toggle('lay-off', v.dataset.of.split(' ').some(b => off('b' + b)));
  for (const l of s.c.diagram.links) cls(`[data-lid="${E(l.id)}"],[data-pl="${E(l.id)}"]`, off('l' + l.id) || off('b' + l.from) || off('b' + l.to));
  for (const it of itemsOf(s)) if (it.kind === 'plan') for (const l of it.pic?.layers || []) cls(`[data-kid="${E(it.id)}"] [data-plan-layer="${E(l.name)}"]`, off('p' + it.id + '/' + l.name));
  el.querySelector('.dg')?.classList.toggle('lay-fade', s.c.layerOff === 'fade');
  for (const b of el.querySelectorAll('.lay [data-lay]')) b.setAttribute('aria-pressed', String(!!L.find(l => l.id === b.dataset.lay && layerOn(s, l, opt))));
}
function paintLayers(s) { for (const el of kindRoots(s)) if (el.matches('.slide')) applyLayers(el, s, { present: true }); }
const layersHTML = (s, opt) => !layersOf(s).length || !(opt.edit || opt.present && !AUDIENCE) ? '' : `<div class="lay kc" role="group" aria-label="Layers">${layersOf(s).map(l => `<button type="button" data-lay="${l.id}" aria-pressed="true"><i></i>${esc(l.name)}</button>`).join('')}${opt.edit ? '<button type="button" class="lay-edit" data-lay-edit>Layers…</button>' : ''}</div>`;
presentEl.addEventListener('click', e => { const b = e.target.closest('[data-lay]'), s = b && S(PR.id); if (!s || AUDIENCE) return; e.stopPropagation(); const l = layersOf(s).find(x => x.id === b.dataset.lay); if (l) setKv(s, { lay: { ...kv(s).lay, [l.id]: !layerOn(s, l) } }); b.blur(); }, true);

/* ---- choosing them, beside the slide */
function openLayers(at) {
  const s = slideOf(), el = document.createElement('div'); el.className = 'layers-edit'; if (!s) return;
  const same = (l, i) => i.plan ? l.plan?.item === i.plan.item && l.plan?.name === i.plan.name : JSON.stringify([l.boxes, l.links]) === JSON.stringify([i.boxes, i.links]);
  const paint = () => {
    const L = layersOf(s), ideas = layerIdeas(s).filter(i => !L.some(l => same(l, i)));
    el.innerHTML = `<h5>Switches on this slide</h5>${L.map(l => `<div class="le-row" data-id="${l.id}"><input data-name value="${esc(l.name)}" aria-label="Layer name" maxlength="40"><label title="How it starts when the slide opens"><input type="checkbox" data-start${l.off ? '' : ' checked'}> on at first</label>${l.plan ? '' : '<button type="button" data-pick>Parts…</button>'}<button type="button" data-x aria-label="Remove ${esc(l.name)}">×</button></div>`).join('') || '<p class="hint">None yet. A switch shows or hides one part of the slide while you present.</p>'}
      ${ideas.length ? `<h5>Add one</h5><div class="le-ideas">${ideas.map((i, k) => `<button type="button" data-idea="${k}">＋ ${esc(i.name)}</button>`).join('')}</div>` : ''}<div class="btns">${['diagram', 'diagram-notes'].includes(s.template) ? '<button type="button" class="btn sm" data-own>＋ Choose the boxes myself</button>' : ''}</div>
      ${L.some(l => !l.plan) ? `<label class="chk"><input type="checkbox" data-fade${s.c.layerOff === 'fade' ? ' checked' : ''}> Fade parts that are off instead of hiding them</label>` : ''}`; el.ideas = ideas;
  };
  el.onclick = e => {
    const b = e.target.closest('button'), id = b?.closest('[data-id]')?.dataset.id; if (!b) return; e.stopPropagation();
    if (b.dataset.idea) { const { key, ...i } = el.ideas[+b.dataset.idea]; mutate(() => { (s.c.layers ??= []).push({ id: uid('y'), ...clone(i) }); }); paint(); UI.place(); }
    else if ('x' in b.dataset) { mutate(() => { s.c.layers = s.c.layers.filter(l => l.id !== id); if (!s.c.layers.length) { delete s.c.layers; delete s.c.layerOff; } }); paint(); }
    else if ('own' in b.dataset) { const l = { id: uid('y'), name: 'Layer ' + (layersOf(s).length + 1), boxes: st.edSel?.startsWith('b:') ? [st.edSel.slice(2)] : [], links: [] }; mutate(() => { (s.c.layers ??= []).push(l); }); UI.close(); pickLayer(l.id); }
    else if ('pick' in b.dataset) { UI.close(); pickLayer(id); }
  };
  el.onchange = e => { e.stopPropagation(); const l = layersOf(s).find(x => x.id === e.target.closest('[data-id]')?.dataset.id); mutate(() => { if ('fade' in e.target.dataset) { if (e.target.checked) s.c.layerOff = 'fade'; else delete s.c.layerOff; } else if ('name' in e.target.dataset) l.name = e.target.value.trim() || l.name; else if (e.target.checked) delete l.off; else l.off = true; }); };
  paint(); UI.open(at, el, { width: 400, label: 'Layers' });
}
/* Tapping boxes and connections puts them in the layer or takes them out, until Done. */
function pickLayer(id) { st.layerPick = id; st.edSel = null; renderEditor(); renderInspector(); const l = layersOf(slideOf()).find(x => x.id === id); toastAct(`Tap the boxes and connections in “${l?.name}”`, 'Done', () => { st.layerPick = null; render(); }); }
function layerPress(e, s) {
  const l = st.layerPick && layersOf(s).find(x => x.id === st.layerPick); if (!l) { st.layerPick = null; return false; }
  const b = e.target.closest('.dbox')?.dataset.bid, k = !b && (e.target.closest('[data-link]')?.dataset.link || e.target.closest('[data-pl]')?.dataset.pl); if (!b && !k) { st.layerPick = null; renderEditor(); return true; }
  e.preventDefault(); const list = b ? 'boxes' : 'links', id = b || k; mutate(() => { l[list] = (l[list] || []).includes(id) ? l[list].filter(x => x !== id) : [...(l[list] || []), id]; }); return true;
}
function markLayerPick(el, s) { const l = st.layerPick && layersOf(s).find(x => x.id === st.layerPick); if (!l) return; el.querySelector('.dg')?.classList.add('lay-picking'); for (const b of l.boxes || []) el.querySelector(`[data-bid="${CSS.escape(b)}"]`)?.classList.add('lay-in'); for (const k of l.links || []) for (const x of el.querySelectorAll(`[data-lid="${CSS.escape(k)}"],[data-pl="${CSS.escape(k)}"]`)) x.classList.add('lay-in'); }
function layerChip(e, s) {
  if (e.target.closest('[data-lay-edit]')) { e.preventDefault(); openLayers(e.target.closest('[data-lay-edit]')); return true; }
  const b = e.target.closest('[data-lay]'), l = b && layersOf(s).find(x => x.id === b.dataset.lay); if (!l) return false; e.preventDefault(); mutate(() => { if (l.off) delete l.off; else l.off = true; }); return true;
}

/* ------------------------------------------------------------------ a floor plan on a slide
   Drawn by Floorplan itself, in a page out of sight, and copied into the presentation. When the plan
   changes in Floorplan the slide follows. */
const PlanLink = (() => {
  let frame = null, ready = null, n = 0; const waiting = new Map();
  addEventListener('message', e => { if (!frame || e.source !== frame.contentWindow || !e.data?.floorplan) return; if (e.data.ready) { ready.ok(); return; } const w = waiting.get(e.data.n); if (w) { waiting.delete(e.data.n); e.data.error ? w.no(Error(e.data.error)) : w.ok(e.data); } });
  async function ask(q) {
    if (!/^(https?|capacitor|app):/.test(location.protocol)) throw Error('Floor plans can be added where Side quest and Floorplan are served together.');
    if (!frame) { frame = document.createElement('iframe'); frame.hidden = true; frame.title = 'Floorplan'; frame.src = appPage('../floorplan/') + '?picture'; ready = Promise.withResolvers ? (r => ({ p: r.promise, ok: r.resolve }))(Promise.withResolvers()) : (() => { let ok; const p = new Promise(r => { ok = r; }); return { p, ok }; })(); document.body.append(frame); }
    const slow = new Promise((_, no) => setTimeout(() => no(Error('Floorplan did not answer.')), 8000)); await Promise.race([ready.p, slow]);
    return Promise.race([new Promise((ok, no) => { waiting.set(++n, { ok, no }); frame.contentWindow.postMessage({ floorplan: 1, n, ...q }, location.origin); }), slow]);
  }
  return { list: async () => (await ask({})).list, picture: async id => { const p = (await ask({ get: id })).picture; p.base = p.base.replaceAll('id="grid"', 'id="fp-grid"').replaceAll('url(#grid)', 'url(#fp-grid)').replaceAll('var(--beside)', 'currentColor'); for (const l of p.layers) l.svg = l.svg.replaceAll('var(--beside)', 'currentColor'); return cleanPic(p); } };
})();
ITEMS.plan = {
  name: 'Floor plan',
  html: (s, it) => { const p = it.pic; return p ? `<svg class="planpic" viewBox="${p.x} ${p.y} ${p.w} ${p.h}" role="img" aria-label="${esc(p.title)}">${p.base}${p.layers.map(l => `<g data-plan-layer="${esc(l.name)}">${l.svg}</g>`).join('')}</svg>` : ''; },
  edit: (s, it) => openFloorplan(it.pic.plan), bar: () => uiBtn('layers', 'Layers') + uiBtn('open', 'Open in Floorplan'), act: (k, at, s, it) => k === 'layers' ? openLayers(at) : openFloorplan(it.pic.plan),
  menu: (s, it) => [{ label: 'Open in Floorplan', d: 'double-click', fn: () => openFloorplan(it.pic.plan) }, { label: 'Layers to switch…', fn: () => openLayers(slideSelEl()) }, { label: 'Update from Floorplan', fn: () => updatePlans(true) }],
  panel: (s, it) => `<p class="hint">${esc(it.pic?.title || '')}, copied from Floorplan. It follows the plan when that changes in this browser. Its layers can be switches while presenting.</p>`
};
function openFloorplan(id) { if (!flushDeck()) return; ls.set('floorplan.current', id); const url = appPage('../floorplan/'); if (nativeApp) location.href = url; else if (!window.open(url, 'floorplan')) location.href = url; }
async function planPicker(at) {
  let list; try { list = await PlanLink.list(); } catch (e) { toast(e.message); return; }
  openMenu(at, [{ h: 'Floor plan from Floorplan' }, ...list.map(p => ({ label: p.title, d: p.example ? 'example' : '', fn: () => addPlan(p.id) }))]);
}
async function addPlan(id) {
  let pic; try { pic = await PlanLink.picture(id); } catch (e) { toast(e.message); return; } const s = slideOf(); if (!s) return;
  const busy = plotsOf(s).length || itemsOf(s).length || s.c.body?.trim() || ['diagram', 'diagram-notes'].includes(s.template) && s.c.diagram.boxes.length, room = busy ? { w: 684, h: 610 } : { w: 1408, h: 610 }, k = Math.min(room.w / pic.w, room.h / pic.h), w = Math.round(pic.w * k), h = Math.round(pic.h * k);
  const it = { id: uid('i'), kind: 'plan', w, h, pic, ...(busy ? itemSpot(s, w, h) : { x: Math.round((W - w) / 2), y: 226 + Math.round((610 - h) / 2) }) };
  mutate(() => { if (!busy && s.template === 'bullets') s.template = 'diagram'; if (['', 'New slide'].includes(s.c.title)) s.c.title = pic.title; (s.c.items ??= []).push(it); for (const l of pic.layers) (s.c.layers ??= []).push({ id: uid('y'), name: l.name, boxes: [], links: [], plan: { item: it.id, name: l.name } }); st.edSel = 'k:' + it.id; });
}
async function updatePlans(said) {
  if (VIEWER || AUDIENCE || !deck) return; const all = deck.scenes.flatMap(s => itemsOf(s).filter(i => i.kind === 'plan').map(i => [s.id, i.id, i.pic.plan])), got = new Map(); let n = 0; if (!all.length) return;
  for (const [, , id] of all) if (!got.has(id)) try { got.set(id, await PlanLink.picture(id)); } catch (_) { got.set(id, null); }
  const todo = all.filter(([sid, iid, id]) => got.get(id) && JSON.stringify(got.get(id)) !== JSON.stringify(itemById(S(sid), iid)?.pic)); if (todo.length) mutate(() => { for (const [sid, iid, id] of todo) { const it = itemById(S(sid), iid); if (!it) continue; const was = it.pic, now = got.get(id); it.h = Math.round(it.w * now.h / now.w); it.pic = now; n++; for (const l of now.layers) if (!was.layers.some(x => x.name === l.name) && layersOf(S(sid)).some(x => x.plan?.item === iid)) S(sid).c.layers.push({ id: uid('y'), name: l.name, boxes: [], links: [], plan: { item: iid, name: l.name } }); } });
  if (n) toast('The floor plan is updated from Floorplan'); else if (said) toast('It is the same as in Floorplan');
}
let planWait = 0;
addEventListener('storage', e => { if (!e.key?.startsWith('floorplan.plan.')) return; clearTimeout(planWait); const go = () => { if (PR.on || edDrag || typingNow()) planWait = setTimeout(go, 1500); else updatePlans(); }; planWait = setTimeout(go, 700); });
