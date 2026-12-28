/* ------------------------------------------------------------------ another graph of a table, and all of them at once */

/* ---- a window for one more graph: what goes on each axis, with the graph as it would look */
function newGraph(at, id = Plotter.draft.data, sheet = sheetName(id, Plotter.draft.sheet)) {
  const t = id && dataTable(doc.data[id], sheet); if (!t?.cols.length) { toast(t === null ? 'The table is still being read' : 'Add some data first'); return; }
  const G = PlotData.guess(t), isErr = i => PlotData.ERR.includes(G[i]), own = plotsOn(id, sheet), used = new Set(own.flatMap(p => p.cols.filter((n, i) => ['y', 'y2', 'z'].includes(p.roles[i])))), like = own.find(p => p.id === doc.current) || own[0], nums = t.cols.flatMap((c, i) => c.kind === 'num' && !isErr(i) ? [i] : []), all = t.cols.flatMap((c, i) => isErr(i) ? [] : [i]);
  let x = like ? t.cols.findIndex(c => c.name === like.cols[like.roles.indexOf('x')]) : G.indexOf('x'), type = '', w = 0; const free = nums.filter(i => i !== x); let y = free.find(i => !used.has(t.cols[i].name)) ?? free[0] ?? nums[0], y2 = -1; if (x === y) x = -1;
  const p = Plotter.pop(at, '', { width: 520, label: 'Another graph', cls: 'pl-pop pg-new' }); if (!p) return;
  const rolesNow = () => { const r = t.cols.map(() => '-'), put = (i, k) => { if (i < 0) return; r[i] = k; for (let e = i + 1; k !== 'x' && isErr(e) && r[e] === '-'; e++) r[e] = G[e]; }; put(x, 'x'); put(y, 'y'); put(y2, 'y2'); return r; };
  const make = () => { const roles = rolesNow(), C = PlotKit.readRoles(t, roles, {}, plotLook(), {}, true), fits = id => !PlotKit.typeOf(id).need(C); if (!type || !fits(type)) type = PlotKit.bestType(C); return { q: { ...nothing(), id: 'new', data: id, sheet, cols: t.cols.map(c => c.name), roles, type }, fits }; };
  const pick = (k, name, list, v, none) => `<label><span>${name}</span><select data-k="${k}">${none ? `<option value="-1">${none}</option>` : ''}${list.map(i => `<option value="${i}"${i === v ? ' selected' : ''}>${esc(PlotData.heading(t.cols[i]))}</option>`).join('')}</select></label>`;
  const paint = () => {
    const { q, fits } = make(), on = document.activeElement?.dataset?.k, some = ['doubley', 'line', 'points', 'both', 'bars', 'area', 'hist', 'box', 'step', 'combo', 'smooth'].filter(fits), show = [...new Set([type, ...some])].slice(0, 6).sort((a, b) => some.indexOf(a) - some.indexOf(b)), L = plotLook();
    p.style.setProperty('--bg', L.bg); p.innerHTML = `<h4>Another graph of ${esc(sourceName(doc.data[id], sheet))}</h4><div class="shot">${PlotShelf.picture(doc, q, undefined, .46)}</div>${pick('x', 'Along the bottom', all, x, 'Reading number')}${pick('y', 'Left axis', nums, y)}${pick('y2', 'Right axis', nums.filter(i => i !== y), y2, 'Nothing')}<div class="kinds">${show.map(k => `<button type="button" class="tile" data-g="${k}" aria-pressed="${k === type}">${thumbImg(JSON.stringify(['new', t.key, q.roles, k, L.key]), () => PlotKit.mini(k, t, q.roles, {}, L, {}))}<span>${PlotKit.typeOf(k).name}</span></button>`).join('')}</div><div class="row"><button type="button" class="main" data-make>Make the graph</button></div>`; if (on) $(`[data-k=${on}]`, p)?.focus({ preventScroll: true }); if (w++ < 1) UI.place();
  };
  paint(); UI.place(); $('[data-make]', p).focus({ preventScroll: true });
  p.onchange = e => { const k = e.target.dataset.k, v = +e.target.value, was = { x, y, y2 }[k]; if (k === 'x') { x = v; if (y === v) y = was >= 0 && nums.includes(was) ? was : nums.find(i => i !== v) ?? v; if (y2 === v) y2 = -1; } else if (k === 'y') { y = v; if (x === v) x = was; if (y2 === v) y2 = -1; } else { y2 = v; if (x === v) x = -1; type = ''; } paint(); };
  p.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; if (b.dataset.g) { type = b.dataset.g; paint(); $(`[data-g="${type}"]`, p)?.focus({ preventScroll: true }); return; } if (!b.hasAttribute('data-make')) return; const { q } = make(); UI.close(); if (narrow()) Plotter.ui.tab = 'graph';
    Plotter.once(() => { ghost = null; const { id: _, ...rest } = q, g = { ...rest, id: uid('p') }; if (plotsOn(g.data, sheet).some(o => plotName(o) === plotName(g))) { const s = `${plotName(g)} against ${x < 0 ? 'reading number' : t.cols[x].name}`; g.name = plotsOn(g.data, sheet).some(o => plotName(o) === s) ? `${s} (${PlotKit.typeOf(g.type).name.toLowerCase()})` : s; } doc.plots.push(g); touch(); showPlot(g.id); });
  };
}

/* ---- the overview: every table with its graphs. An arrow is drawn only where a table was turned into a
   new one, by a spectrum or a summary; filters and added columns are listed with the table they are in. */
const Overview = (() => {
  const el = $('#overview'); let on = false; const shape = s => !s.off && PlotPrep.STEPS[s.k]?.shape, js = JSON.stringify, keyOf = (id, s) => id + '|' + s;
  const textOf = (d, s) => { const sh = sheetIn(d.sheets, s); return d.fileId ? d.fileId + '|' + s : sh?.text; };
  /* The step that made a table into something new, and the table it was made from where that is in the project too. */
  function born(d, s) {
    const steps = prepOf(d, s), had = new Set((Links.rawOf(d) ? d.link.seen : []).map(q => js(q))), i = steps.findIndex(q => shape(q) && !had.has(js(q))); if (i < 0) return null; const home = Links.parentOf(d) || Links.rawOf(d);
    if (home) return { i, from: keyOf(home.id, sheetName(home.id, Links.parentOf(d) ? d.link.at : d.link.sheet)) }; const raw = textOf(d, s); if (!raw) return { i, from: null }; for (const q of Object.values(doc.data)) for (const sh of q.sheets) if ((q !== d || sh.name !== s) && textOf(q, sh.name) === raw && !prepOf(q, sh.name).some(shape)) return { i, from: keyOf(q.id, sh.name) }; return { i, from: null };
  }
  const colours = p => { const q = p && plotParts(p); if (!q?.t) return {}; const C = partsC(q), out = {}; q.roles.forEach((r, i) => { const c = q.t.cols[i]; if (!c || q.over && i >= q.own.t.cols.length) return; if (r === 'x') out[c.name] = 'var(--ink2)'; else if (r !== '-') out[c.name] = C.G && ['y', 'y2'].includes(r) ? '#7a8699' : C.S.find(s => s.col === (PlotData.ERR.includes(r) ? C.yFor(i) : i))?.color || 'var(--muted)'; }); return out; };
  const pretty = x => x.replace(/[[\]]/g, '').replace(/\s*\*\s*/g, ' × ').replace(/\bpi\b/g, 'π');
  function tableCard(n) {
    const t = dataTable(n.d, n.s), p = n.plots.find(q => q.id === doc.current) || n.plots[0], hue = colours(p), linked = !!Links.rawOf(n.d), steps = prepOf(n.d, n.s).filter(s => !s.off), made = new Map(steps.filter(s => s.k === 'calc').map(s => [s.name, s.expr])), rest = steps.filter(s => s.k !== 'calc' && !shape(s)).map(PlotPrep.say), at = `data-d="${esc(n.d.id)}" data-s="${esc(n.s)}"`;
    return `<div class="ov-t" ${at}><button type="button" class="nm" data-o="table" ${at} title="Open the table">${linked ? '<i class="from" aria-label="linked">↳</i>' : ''}${esc(linked ? Links.short(n.d) : sourceName(n.d, n.s))}${dotOf(n.d)}</button><small>${t ? plural(t.n, 'row') : 'Reading…'}</small>${t ? `<ul>${t.cols.slice(0, 12).map(c => `<li class="${hue[c.name] ? '' : 'dim'}" style="--c:${hue[c.name] || 'transparent'}">${esc(c.name)}${made.has(c.name) ? `<small>= ${esc(pretty(made.get(c.name)))}</small>` : ''}</li>`).join('')}${t.cols.length > 12 ? `<li class="dim" style="--c:transparent">and ${t.cols.length - 12} more</li>` : ''}</ul>` : ''}${rest.length ? `<small class="did">${rest.slice(0, 3).map(esc).join('<br>')}${rest.length > 3 ? `<br>and ${rest.length - 3} more` : ''}</small>` : ''}<button type="button" class="add" data-o="new" ${at}>＋ Graph</button></div>`;
  }
  const graphCard = p => `<div class="ov-g${p.id === doc.current && !ghost ? ' on' : ''}" data-p="${esc(p.id)}"><header><button type="button" class="nm" data-o="pick" aria-pressed="${p.id === doc.current && !ghost}">${esc(plotName(p))}</button><button type="button" data-o="open">Open</button><button type="button" data-o="more" aria-label="More for ${esc(plotName(p))}" aria-haspopup="menu">⋯</button></header><div class="pic">${PlotShelf.picture(doc, p, undefined, .62)}</div></div>`;
  /* What went in and what came out, small: a line for readings, bars for a summary, sizes for a change of shape. */
  function small(t, c, bars, tops = bars) {
    const v = (c?.nums || []).filter(Number.isFinite); if (v.length < 2) return ''; const n = bars ? Math.min(12, v.length) : 70, k = Math.max(1, v.length / n), a = Array.from({ length: Math.min(n, v.length) }, (_, i) => { const w = v.slice(Math.floor(i * k), Math.max(Math.floor(i * k) + 1, Math.floor((i + 1) * k))); return i % 2 || tops ? Math.max(...w) : Math.min(...w); }), lo = bars ? Math.min(0, ...a) : Math.min(...a), h = Math.max(...a) - lo || 1, X = i => i / (a.length - (bars ? 0 : 1)) * 64, Y = q => 30 - (q - lo) / h * 28;
    return `<svg viewBox="0 0 64 32" aria-hidden="true">${bars ? a.map((q, i) => `<rect x="${(X(i) + .8).toFixed(1)}" y="${Y(q).toFixed(1)}" width="${(64 / a.length - 1.6).toFixed(1)}" height="${(31 - Y(q)).toFixed(1)}"/>`).join('') : `<polyline points="${a.map((q, i) => `${X(i).toFixed(1)},${Y(q).toFixed(1)}`).join(' ')}"/>`}</svg>`;
  }
  function turn(n) {
    const steps = prepOf(n.d, n.s), s = steps[n.i], list = sheetsOf(n.d), sh = list && sheetIn(list, n.s), a = sh && sheetTable(n.d, sh, n.i), b = sh && sheetTable(n.d, sh, n.i + 1); if (!s) return ''; const find = (t, r) => t?.cols[PlotPrep.find(t.cols, r)], num = t => t?.cols.find((c, i) => i && c.kind === 'num'), dims = t => t ? `<em>${t.n.toLocaleString('en-GB')} × ${t.cols.length}</em>` : '';
    const pics = s.k === 'spec' ? [small(a, find(a, s.c)), small(b, b?.cols[1], false, true)] : s.k === 'group' ? [small(a, find(a, s.vals?.[0])), small(b, num(b), true)] : [dims(a), dims(b)];
    return `<div class="ov-turn"><button type="button" data-o="turn" data-d="${esc(n.d.id)}" data-s="${esc(n.s)}" data-i="${n.i}" title="Open this step"><b>${esc(PlotPrep.STEPS[s.k].name)}</b><span>${pics[0] || dims(a)}<s>→</s>${pics[1] || dims(b)}</span><small>${esc(PlotPrep.say(s))}</small></button></div>`;
  }
  const count = n => n.plots.length + n.kids.reduce((m, k) => m + count(k) + .8, 0), CARD = 440, most = n => 190 + n.plots.length * (CARD + 12) + (n.i != null ? 220 : 0) + (n.kids.length ? Math.max(...n.kids.map(most)) : 0), wide = n => 170 + n.plots.length * 300 + (n.i != null ? 190 : 0) + Math.max(0, ...n.kids.map(wide));
  const part = n => `${n.i != null ? turn(n) : ''}${tableCard(n)}${n.plots.length ? `<div class="ov-gs">${n.plots.map(graphCard).join('')}</div>` : ''}${n.kids.length ? `<div class="ov-kids">${n.kids.map(k => `<div class="ov-row">${part(k)}</div>`).join('')}</div>` : ''}`;
  function nodes() {
    const all = new Map(Links.ordered().map(t => [keyOf(t.d.id, t.s), { d: t.d, s: t.s, plots: plotsOn(t.d.id, t.s), kids: [] }])), live = new Set([...all].filter(([, n]) => n.plots.length).map(([k]) => k)), out = [];
    for (const k of [...live]) { const n = all.get(k), b = born(n.d, n.s); if (!b) continue; n.i = b.i; if (b.from && all.has(b.from) && b.from !== k) { n.up = b.from; live.add(b.from); } }
    for (const [k, n] of all) if (live.has(k)) n.up ? all.get(n.up).kids.push(n) : out.push(n); return { out, idle: [...all].filter(([k]) => !live.has(k)).map(([, n]) => n) };
  }
  function paint() {
    if (!on || !doc) return; const top = el.scrollTop, f = document.activeElement, was = el.contains(f) && f.dataset.o ? `${f.closest('[data-p]') ? `[data-p="${f.closest('[data-p]').dataset.p}"] ` : ''}[data-o=${f.dataset.o}]${f.dataset.d ? `[data-d="${f.dataset.d}"][data-s="${f.dataset.s}"]` : ''}` : '', { out, idle } = nodes(), files = new Map(); el.style.setProperty('--bg', plotLook().bg);
    for (const n of out) { const r = Links.rawOf(n.d) || n.d, h = r.sheets.length > 1 || r.files?.length ? r.name : dataName(r); (files.get(r.id) || files.set(r.id, { h, l: [] }).get(r.id)).l.push(n); }
    el.innerHTML = `${[...files.values()].map(({ h, l }) => { const w = l.reduce((m, n) => m + wide(n) + 14, 0); return `<section style="flex:${l.reduce((m, n) => m + count(n) + .6, 0).toFixed(1)} 1 ${Math.min(w, 1200)}px;max-width:min(100%,${l.reduce((m, n) => m + most(n) + 14, 0)}px)"><h2>${esc(h)}</h2><div class="ov-band">${l.map(n => `<div class="ov-f" style="flex:${(count(n) + .6).toFixed(1)} 1 ${Math.min(wide(n), 1200)}px;max-width:min(100%,${most(n)}px)">${part(n)}</div>`).join('')}</div></section>`; }).join('')}${idle.length ? `<div class="ov-idle"><span>No graph yet:</span>${idle.map(n => `<button type="button" data-o="new" data-d="${esc(n.d.id)}" data-s="${esc(n.s)}">＋ ${esc(Links.rawOf(n.d) ? Links.short(n.d) : sourceName(n.d, n.s))}</button>`).join('')}</div>` : ''}`;
    el.scrollTop = top; if (was) $(was, el)?.focus({ preventScroll: true });
  }
  function open() { if (on || !Plotter.table()) return; on = true; UI.close(); Plotter.ui.sel.clear(); el.hidden = false; $('#plotter').inert = true; Plotter.draw({ quick: true }); }
  function close() { if (!on) return false; on = false; el.hidden = true; el.innerHTML = ''; $('#plotter').inert = false; if (doc) host.drawn(); return true; }
  const choose = id => { if (doc.current === id && !ghost) return; ghost = null; doc.current = id; Plotter.show(current()); later(); }, go = id => { if (narrow()) Plotter.ui.tab = 'graph'; showPlot(id); };
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-o]'), g = e.target.closest('.ov-g'), o = b?.dataset.o; if (o === 'more') { const p = doc.plots.find(q => q.id === g.dataset.p), r = b.getBoundingClientRect(); choose(p.id); plotMenu({ x: r.left, y: r.bottom }, p); return; } if (o === 'open') { go(g.dataset.p); return; }
    if (g) { if (Plotter.twice('o' + g.dataset.p)) go(g.dataset.p); else choose(g.dataset.p); return; } if (!b) return; const { d, s } = b.dataset; if (o === 'new') { newGraph(b, d, s); return; } if (narrow()) Plotter.ui.tab = 'cols'; showTable(d, s);
    if (o === 'turn') { const a = $('[data-h=steps]'); if (a) Prep.form(a, null, +b.dataset.i); }
  });
  el.addEventListener('contextmenu', e => { const g = e.target.closest('.ov-g'), t = e.target.closest('.ov-t'); if (!g && !t) return; e.preventDefault(); const at = { x: e.clientX, y: e.clientY }; g ? plotMenu(at, doc.plots.find(p => p.id === g.dataset.p)) : tableMenu(at, t.dataset.d, t.dataset.s); });
  return { open, close, paint, get on() { return on; } };
})();
