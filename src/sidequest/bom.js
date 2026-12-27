/* ------------------------------------------------------------------ parts lists on slides
   deck.boms[id] is a copy of a list from Partlist, with its 3D model, and follows it when it changes
   there. s.c.bom = { id, show: 'both' | 'list' | '3d', cols: ['cost', …], shut: [row ids] }. Pointing at a
   line lights its part in the model and in every other view on the slide; choosing one keeps it lit. */
const bomOf = s => deck.boms?.[s?.c.bom?.id] || null, BOM_PICK = ['qty', 'mass', 'cost', 'lead', 'mat', 'mfr', 'mpn', 'sup', 'spn', 'make', 'refs'];
const bomCols = (s, b) => { const used = Bom.used(b); return (s.c.bom.cols || ['mass', 'cost'].filter(k => used.includes(k))).filter(k => k === 'mass' || used.includes(k)); };
const bomShut = (s, opt) => new Set(kvLive(s, opt).shut || s.c.bom.shut || []);
/* The rows on show: what is inside a closed assembly is left out. */
function bomRows(s, b, opt) { const shut = bomShut(s, opt), out = []; let skip = Infinity; b.rows.forEach((r, i) => { if (r.l > skip) return; skip = Infinity; const kids = Bom.kidsOf(b.rows, i) > 0; if (kids && shut.has(r.id)) skip = r.l; out.push({ r, i, kids, shut: shut.has(r.id) }); }); return out; }
function bomTable(s, opt) {
  const b = bomOf(s), C = Bom.calc(b), cols = bomCols(s, b), list = bomRows(s, b, opt), h = clamp(546 / Math.max(list.length, 1), 27, 50), fs = clamp(h * .5, 15.5, 24), sel = kvLive(s, opt).sel, T = C.total, num = k => ['qty', 'mass', 'cost', 'lead'].includes(k);
  const cell = (k, q) => k === 'qty' ? Bom.say.qty(q.ext) : ['mass', 'cost'].includes(k) ? Bom.say[k](q[k], b) : k === 'lead' ? q.lead < 0 ? '' : Bom.say.lead(q.lead) : Bom.show(k, q.r, b);
  return `<div class="bom-t kc" style="--rh:${h.toFixed(1)}px;--fs:${fs.toFixed(1)}px"><table><thead><tr><th>${esc(b.pn ? `${b.pn} ${b.title}` : b.title)}${b.rev ? ` <small>rev ${esc(b.rev)}</small>` : ''}</th><th class="n">Qty</th>${cols.map(k => `<th class="${num(k) ? 'n' : ''}">${esc(k === 'mass' ? 'Mass each' : Bom.col(k).name)}</th>`).join('')}</tr></thead>
    <tbody>${list.map(({ r, i, kids, shut }) => { const q = C.R[i]; return `<tr data-row="${r.id}" data-hx="${esc([Bom.label(r), r.pn, r.name].filter(Boolean).join('|'))}" class="${kids ? 'asm' : ''}${sel === r.id ? ' sel' : ''}${r.out ? ' out' : ''}"><td style="--l:${r.l}">${kids ? `<button type="button" class="tw" data-tw="${r.id}" aria-expanded="${!shut}" aria-label="${shut ? 'Open' : 'Close'} ${esc(Bom.label(r))}"></button>` : '<i class="tw"></i>'}${r.pn ? `<b>${esc(r.pn)}</b> ` : ''}${esc(r.name || '')}</td><td class="n">${esc(cell('qty', q))}</td>${cols.map(k => `<td class="${num(k) ? 'n' : ''}">${esc(cell(k, q))}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div>
    <div class="bom-sum">${[`${T.kinds} different parts, ${Bom.say.qty(T.parts)} in all`, cols.includes('mass') && T.mass ? `<b>${esc(Bom.say.mass(T.mass))}</b>${T.massMiss ? ` without ${T.massMiss} lines` : ''}` : '', cols.includes('cost') && T.cost ? `<b>${esc(Bom.say.cost(T.cost, b))}</b>${T.costMiss ? ` without ${T.costMiss} line${T.costMiss > 1 ? 's' : ''}` : ''}` : '', cols.includes('lead') && T.lead >= 0 ? `longest lead time <b>${esc(Bom.say.lead(T.lead))}</b>` : ''].filter(Boolean).map(t => `<span>${t}</span>`).join('')}</div>`;
}
KINDS.bom = {
  html(s, opt) {
    const b = bomOf(s); if (!b) return `<div class="splot-none"${opt.edit ? ' data-bom-add' : ''}>${opt.edit ? '<b>Choose a parts list</b><span>Click to pick one from Partlist, with its 3D model if it has one</span>' : ''}</div>`;
    const show = b.model ? s.c.bom.show || 'both' : 'list', live = opt.present && PR.on;
    return `<div class="bomv ${show}">${show === '3d' ? '' : `<div class="bom-l">${bomTable(s, opt)}</div>`}${show === 'list' ? '' : `<div class="bom-3 kc"${live ? ' data-live' : ''}>${b.model.pic ? `<img src="${b.model.pic}" alt="3D model of ${esc(b.title)}" draggable="false">` : `<span>3D model<br>${esc(b.model.name)}</span>`}</div>`}</div>`;
  },
  setup(s) { if (s.c.bom) return; const have = Object.keys(deck.boms || {}), own = BomShelf.list().filter(x => !x.example); if (have.length) s.c.bom = { id: have.at(-1) }; else if (own.length) { const d = BomShelf.load(own[0].id); if (d) bomPut(s, d); } if (bomOf(s) && ['', 'New slide'].includes(s.c.title)) s.c.title = bomOf(s).title; },
  paint(el, s) { const at = el.querySelector('.bom-l'); if (!at) return; const v = kv(s), k = JSON.stringify([v.shut, s.c.bom, bomVersion(bomOf(s))]); if (at.dataset.was !== undefined && at.dataset.was !== k) { const y = at.querySelector('.bom-t').scrollTop; at.innerHTML = bomTable(s, { present: true }); kindGuard(at); at.querySelector('.bom-t').scrollTop = y; } at.dataset.was = k; for (const r of at.querySelectorAll('[data-row]')) r.classList.toggle('sel', v.sel === r.dataset.row); bomLight(el, s); },
  mount(el, s, edit) {
    if (edit) return; const box = el.querySelector('.bom-3[data-live]'), t = el.querySelector('.bom-l'); if (t) t.dataset.was = JSON.stringify([kv(s).shut, s.c.bom, bomVersion(bomOf(s))]);
    if (!AUDIENCE) t?.addEventListener('click', e => { e.stopPropagation(); const w = e.target.closest('[data-tw]'), r = e.target.closest('[data-row]'); if (w) { const shut = bomShut(s, { present: true }); shut.has(w.dataset.tw) ? shut.delete(w.dataset.tw) : shut.add(w.dataset.tw); setKv(s, { shut: [...shut] }); } else if (r) setKv(s, { sel: kv(s).sel === r.dataset.row ? undefined : r.dataset.row, lit: undefined }); });
    if (box) bomFrame(box, bomOf(s), { pick: id => { if (AUDIENCE) return; setKv(s, { sel: id || undefined }); t?.querySelector(`[data-row="${CSS.escape(id || '')}"]`)?.scrollIntoView({ block: 'nearest' }); }, ready: () => bomLight(el, s) });
  },
  press(e, s) { const b = e.target.closest('[data-bom-add]'), w = e.target.closest('#edbox [data-tw]'); if (b) { e.preventDefault(); pickBom(b); return true; } if (w) { e.preventDefault(); mutate(() => { const c = s.c.bom, id = w.dataset.tw; c.shut = (c.shut || []).includes(id) ? c.shut.filter(x => x !== id) : [...(c.shut || []), id]; if (!c.shut.length) delete c.shut; }); return true; } if (e.target.closest('#edbox .bomv')) { e.preventDefault(); if (twice('bom')) openPartlist(s.c.bom.id, s); else pickPart('bom'); return true; } return false; },
  bar: (s) => bomOf(s) ? '<span class="ui-name">Parts list</span>' + uiBtn('open', 'Open in Partlist') + (bomOf(s).model ? uiBtn('show', { both: 'List and 3D', list: 'List only', '3d': '3D only' }[s.c.bom.show || 'both'] + ' ▾') : '') + uiBtn('cols', 'Columns ▾') : '',
  act(k, at, s) { if (k === 'open') openPartlist(s.c.bom.id, s); else if (k === 'show') openMenu(at, [['both', 'List and 3D'], ['list', 'List only'], ['3d', '3D only']].map(([v, l]) => ({ label: l, d: (s.c.bom.show || 'both') === v ? '✓' : '', fn: () => mutate(() => { s.c.bom.show = v; }) }))); else if (k === 'cols') bomColumns(at, s); },
  drop: s => mutate(() => { delete s.c.bom; st.edSel = null; }),
  menu: (e, s) => e.target.closest('#edbox .bomv') ? [{ h: 'Parts list' }, { label: 'Open in Partlist', d: 'double-click', fn: () => openPartlist(s.c.bom.id, s) }, { label: 'Columns…', fn: () => bomColumns($('#edbox .bomv'), s) }, { label: 'Use another list…', fn: () => pickBom($('#edbox .bomv')) }, { sep: true }, ...(e.target.closest('tr[data-row]') ? [{ label: 'New slide about this part', d: 'with its details', fn: () => bomPartSlide(s, e.target.closest('tr[data-row]').dataset.row) }] : [])] : null,
  panel(s) {
    const el = document.createElement('div'), b = bomOf(s); if (!b) { el.innerHTML = '<h4>Parts list</h4><p class="hint">Lists are kept in Partlist, where assemblies are reviewed.</p>'; return el; } const T = Bom.calc(b).total, has = w => (deck.values || []).some(v => v.calc?.t === 'bom' && v.calc.bom === b.id && v.calc.what === w);
    el.innerHTML = `<h4>Parts list</h4><p class="hint">${esc(b.title)}${b.rev ? `, revision ${esc(b.rev)}` : ''}, copied from Partlist. It follows the list there.</p><p class="fld-l">Use a total anywhere, as a shared value</p>${Object.entries(BOM_WHAT).map(([k, w]) => `<label class="chk"><input type="checkbox" data-what="${k}"${has(k) ? ' checked' : ''}> ${w.name}, ${esc(w.say(T, b) || 'not known')}</label>`).join('')}`;
    el.onchange = e => { e.stopPropagation(); const w = e.target.dataset.what, on = e.target.checked; mutate(() => { if (on) (deck.values ??= []).push({ id: uid('v'), name: newValueName(BOM_WHAT[w].name), kind: 'number', value: 0, unit: BOM_WHAT[w].unit(b), calc: { t: 'bom', bom: b.id, what: w } }); else { const v = deck.values.find(v => v.calc?.t === 'bom' && v.calc.bom === b.id && v.calc.what === w); if (v) dropValue(v); } VAL.index = null; }); if (on) toast('Text and requirements can now use it'); }; return el;
  },
  stamp: s => bomOf(s) ? s.c.bom.id + bomVersion(bomOf(s)) : '', pack: s => bomOf(s) ? { boms: { [s.c.bom.id]: bomOf(s) } } : {}
};
const BOM_WHAT = { mass: { name: 'Total mass', unit: () => 'kg', say: T => Bom.say.mass(T.mass) }, cost: { name: 'Total cost', unit: b => b.cur || '£', say: (T, b) => Bom.say.cost(T.cost, b) }, lead: { name: 'Longest lead time', unit: () => 'weeks', say: T => Bom.say.lead(T.lead) }, parts: { name: 'Number of parts', unit: () => '', say: T => Bom.say.qty(T.parts) } };
CALC.bom = { of: v => 'the parts list ' + (deck.boms?.[v.calc.bom]?.title || ''), get: v => { const b = deck.boms?.[v.calc.bom], x = b && Bom.calc(b).total[v.calc.what]; return Number.isFinite(x) ? x : undefined; } };

/* ---- the model, live. The same frame shows it here and in Partlist. */
const bomModels = new Map(), bomVersion = b => b ? (b.v ||= BomShelf.version(b)) : '';
/* What the model says about a list: which bodies belong to which line. */
async function bomMatch(b) { const k = b.model.fileId + bomVersion(b); if (!bomModels.has(k)) { if (bomModels.size > 6) bomModels.delete(bomModels.keys().next().value); bomModels.set(k, (async () => { const blob = await FILES.get(b.model.fileId); if (!blob) throw Error('The 3D model is missing'); const model = await readStep({ id: b.model.fileId, name: b.model.name, blob }, false); return { model, m3: Bom.match3d(b, model) }; })().catch(e => { bomModels.delete(k); throw e; })); } return bomModels.get(k); }
async function bomFrame(box, b, { pick, ready }) {
  const url = await FILES.url(b.model.fileId); if (!box.isConnected) return; if (!url) { box.insertAdjacentHTML('beforeend', '<em>The 3D model is not in this browser</em>'); return; } const f = document.createElement('iframe'); f.className = 'step-view'; f.title = '3D model of ' + b.title; f.dataset.file = b.model.fileId; const fail = () => { f.remove(); box.classList.remove('live'); };
  f.onBody = async i => { if (f.quiet) return; const { m3 } = await bomMatch(b); const ids = i == null ? null : m3.byMesh.get(Array.isArray(i) ? i[0] : i); pick(ids?.[0] || null); };
  f.onReady = v => { const doc = f.contentDocument; doc.body.classList.add('plain'); doc.head.insertAdjacentHTML('beforeend', '<style>.plain header{padding:6px 10px}.plain header>:not([data-v=iso],[data-v=front],[data-v=top],label:has([data-explode]),label:has([data-xray])){display:none}.plain .axes-hint{display:none}</style>'); box.classList.add('live'); f.bom = b; ready?.(v); }; f.addEventListener('stepfailed', fail); box.append(f); mountStep(f, { fileId: b.model.fileId, name: b.model.name }, url);
}
/* Lights in the model what is chosen in the list, or lit from another view. */
async function bomLight(el, s, ids) {
  const f = el.querySelector('iframe.step-view'), b = bomOf(s); if (!f?.stepViewer || !b) return; const v = KV.get(s.id) || {}, want = ids?.length ? ids : v.sel ? [v.sel] : [], key = want.join(); if (f.lit === key) return; f.lit = key;
  let mesh = []; if (want.length) try { const { m3 } = await bomMatch(b); mesh = [...new Set(want.flatMap(id => Bom.meshesOf(b, m3, id)))]; } catch (_) { return; } if (f.lit !== key || !f.isConnected) return; f.quiet = true; f.stepViewer.light(mesh); f.quiet = false;
}
function bomLit(slide, s, got) { if (s.template !== 'bom') return; bomLight(slide, s, got ? [...got.hit].map(t => t.el?.dataset?.row).filter(Boolean) : null); }

/* ---- choosing one, and keeping up with Partlist */
function bomPut(s, d) { (deck.boms ??= {})[d.id] = { ...BomShelf.forDeck(d), v: BomShelf.version(d) }; s.c.bom = { ...s.c.bom, id: d.id }; }
function pickBom(at) {
  const list = BomShelf.list(), put = d => { if (!d) { toast('That list could not be read'); return; } mutate(() => { const s = slideOf(); bomPut(s, d); if (['', 'New slide'].includes(s.c.title)) s.c.title = d.title; }); };
  openMenu(at, [{ h: 'Parts lists in Partlist' }, ...list.slice(0, 12).map(x => ({ label: x.title, d: `${x.lines} lines${x.model ? ', 3D' : ''}`, fn: () => put(BomShelf.load(x.id)) })), ...(list.length ? [{ sep: true }] : []), { label: 'Open Partlist', d: list.length ? '' : 'to make one', fn: () => openPartlist() }]);
}
/* A list that came with the presentation is put in Partlist when it is opened there. */
function openPartlist(id, s) { if (!flushDeck()) return; const own = deck.boms?.[id]; if (own && !BomShelf.load(id)) try { const { v, ...b } = own; BomShelf.save({ ...BomShelf.blank(b.title), ...clone(b), updated: Date.now() }); own.v = BomShelf.version(BomShelf.load(id)); } catch (_) { /* no room: it opens on the lists that are there */ } const url = appPage('../partlist/') + (id && BomShelf.load(id) ? `?list=${encodeURIComponent(id)}${s ? '&from=' + encodeURIComponent(deck.id + ':' + s.id) : ''}` : ''); if (nativeApp) { location.href = url; return; } if (!window.open(url, 'partlist')) location.href = url; }
function bomColumns(at, s) {
  const b = bomOf(s), used = Bom.used(b), all = BOM_PICK.filter(k => k !== 'qty' && (k === 'mass' || used.includes(k))), el = document.createElement('div'); el.innerHTML = `<h5>Columns</h5>${all.map(k => `<label class="chk"><input type="checkbox" value="${k}"${bomCols(s, b).includes(k) ? ' checked' : ''}> ${Bom.col(k).name}</label>`).join('')}`;
  el.onchange = e => { e.stopPropagation(); mutate(() => { S(s.id).c.bom.cols = [...el.querySelectorAll('input:checked')].map(i => i.value); }); }; UI.open(at, el, { width: 250, label: 'Columns' });
}
function bomPartSlide(s, id) { const b = bomOf(s), i = b.rows.findIndex(r => r.id === id), r = b.rows[i], q = Bom.calc(b).R[i], body = Bom.used(b).filter(k => !['pn', 'name'].includes(k)).map(k => { const v = ['cost', 'mass'].includes(k) ? Bom.say[k](q[k], b) : Bom.show(k, r, b); return v ? `${k.startsWith('x:') ? k.slice(2) : Bom.col(k).name}: ${v}` : ''; }).filter(Boolean).join('\n'), n = blankScene('bullets', { title: Bom.label(r), body }); mutate(() => { insertAfter(s, n); st.sel = n.id; }); }
function syncPartlist(quiet) {
  if (VIEWER || AUDIENCE || !deck?.boms) return; const todo = Object.keys(deck.boms).map(id => [id, BomShelf.load(id)]).filter(([id, d]) => d && BomShelf.version(d) !== bomVersion(deck.boms[id])); if (!todo.length) return;
  const put = () => { for (const [id, d] of todo) deck.boms[id] = { ...BomShelf.forDeck(d), v: BomShelf.version(d) }; VAL.index = null; }; if (quiet) { put(); changed(); } else mutate(put); toast(`“${todo[0][1].title}” is updated from Partlist`);
}
let bomWait = 0;
addEventListener('storage', e => { if (!e.newValue || !e.key?.startsWith(BomShelf.KEY)) return; clearTimeout(bomWait); const go = () => { if (PR.on || edDrag || typingNow() || Plotter.on) bomWait = setTimeout(go, 1500); else syncPartlist(); }; bomWait = setTimeout(go, 200); });
/* Partlist's "Add to presentation" opens the presentation with the list in the address. */
function takeBom(id) { const d = BomShelf.load(id); if (!d) { toast('That list is not in Partlist any more'); return; } const n = blankScene('bom', { title: d.title }); mutate(() => { bomPut({ c: n.c }, d); insertAfter(A.T[A.T.length - 1], n); st.sel = n.id; st.view = 'scene'; }); toast('Added as a new slide at the end'); }
function bomFromAddress() { const id = QS.get('addbom'); if (!id || VIEWER || AUDIENCE || EMB) return; const url = new URL(location.href); for (const k of ['addbom', 'presentation', 'scene']) url.searchParams.delete(k); history.replaceState(null, '', url); if (QS.get('presentation') === 'new') loadDeck(blankDeck()); takeBom(id); }
addEventListener('storage', e => { if (e.key !== 'partlist.send' || !e.newValue || VIEWER || AUDIENCE || !deck || PR.on || Plotter.on) return; let m; try { m = JSON.parse(e.newValue); } catch (_) { return; } if (m.deck !== deck.id) return; ls.set('partlist.sent', m.n); takeBom(m.id); flushDeck(); });
