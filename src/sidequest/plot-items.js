/* ------------------------------------------------------------------ placing and changing plots on a slide */
const plotSel = s => st.edSel?.startsWith('p:') ? plotById(s, st.edSel.slice(2)) : null;
const PLOT_FULL = { x: 96, y: 226, w: 1408, h: 610 };
/* Plots that still sit where they were put share the space evenly with a new one: halves, then quarters. */
const PLOT_TILES = { 1: [PLOT_FULL], 2: [96, 820].map(x => ({ x, y: 226, w: 684, h: 610 })), 4: [[96, 226], [820, 226], [96, 541], [820, 541]].map(([x, y]) => ({ x, y, w: 684, h: 295 })) };
function shareSpace(s) {
  const have = plotsOf(s), n = have.length + 1, to = PLOT_TILES[n < 3 ? n : 4], at = p => Object.values(PLOT_TILES).flat().some(q => ['x', 'y', 'w', 'h'].every(k => q[k] === p[k]));
  return s.template === 'chart' && have.length && n < 5 && have.every(at) ? to : null;
}
/* Somewhere with room: the whole slide if it is empty, else the half with the least on it. */
function plotSpace(s) {
  const share = shareSpace(s); if (share) return { ...share[plotsOf(s).length] };
  const c = s.c, dg = ['diagram', 'diagram-notes'].includes(s.template), taken = [...plotsOf(s), ...itemsOf(s), ...(c.images || []).filter(i => i.z !== 'back'), ...(dg ? c.diagram.boxes : [])].map(q => [q.x, q.y, q.x + q.w, q.y + q.h]); if (c.body && s.template === 'bullets') taken.push([96, 226, 900, 800]); if (dg && s.template === 'diagram-notes') taken.push([1010, 180, 1504, 800]);
  if (['document', 'signal', 'proto', 'wipe', 'firmware', 'values', 'questions', 'compare', 'agenda', 'stat', 'quote', 'title', 'section'].includes(s.template) || kindOf(s)) taken.push([96, 226, kindOf(s) ? 640 : 900, 800]);
  const spots = [PLOT_FULL, { x: 820, y: 226, w: 684, h: 610 }, { x: 96, y: 226, w: 684, h: 610 }, { x: 820, y: 226, w: 684, h: 295 }, { x: 820, y: 541, w: 684, h: 295 }, { x: 96, y: 541, w: 684, h: 295 }, { x: 96, y: 541, w: 1408, h: 295 }], lap = q => taken.reduce((n, t) => n + Math.max(0, Math.min(q.x + q.w, t[2]) - Math.max(q.x, t[0])) * Math.max(0, Math.min(q.y + q.h, t[3]) - Math.max(q.y, t[1])), 0) / (q.w * q.h);
  return { ...spots.map(q => [q, lap(q)]).reduce((m, q) => q[1] < m[1] - .02 ? q : m)[0] };
}
const addPlot = (books, s = slideOf()) => { if (s) Plotter.open(s, null, books); };
const editPlot = (s, p) => plotlineOf(p) ? showInPlotline(s, p.link) : Plotter.open(s, p), tracePicture = im => PlotTrace.open(im.orig || im.src, book => addPlot([book]));
function plotFill(s, p) { const r = p.w / p.h, big = p.w >= PLOT_FULL.w - 20 && p.h >= PLOT_FULL.h - 20; mutate(() => Object.assign(plotById(slideOf(), p.id), big ? { x: 0, y: 0, w: W, h: H } : PLOT_FULL)); }
/* Another copy of the data the plot uses, or another file, keeping the plot as it is set up. */
function replaceData(s, p) { pickDataFiles(b => Plotter.open(s, p, b)); }
function plotMenu(s, p) {
  const d = deck.data?.[p.data], live = !!d?.files, me = () => plotById(slideOf(), p.id);
  return [{ h: 'Plot of ' + plotName(p) }, ...(d?.fn ? [{ label: 'Edit the formula…', d: 'and its sliders', fn: () => openFormula(slideSelEl(), s, p.data) }] : []), ...plotlineItems(s, p), { label: 'Source line…', d: 'file, date, conditions', fn: () => sourcePop(slideSelEl(), s, p) },
    ...(live ? [{ label: PlotFolder.newer(d) ? 'Refresh: the file has changed' : 'Refresh from the data folder', fn: () => PlotFolder.refresh([p.data]) }, { label: (d.auto ? '✓ ' : '') + 'Keep up to date by itself', fn: () => mutate(() => { const q = deck.data[p.data]; if (q.auto) delete q.auto; else q.auto = true; }) }] : []), { sep: true },
    { label: p.w >= PLOT_FULL.w - 20 && p.w < W ? 'Fill the whole slide' : 'Fill under the title', fn: () => plotFill(s, p) }, { label: p.z === 'back' ? 'Bring in front of the text' : 'Send behind the text', fn: () => mutate(() => { const q = me(); q.z = q.z === 'back' ? 'front' : 'back'; }) }, { sep: true },
    { label: 'Copy', d: 'Ctrl+C', fn: () => copyNow() }, { label: 'Duplicate', d: 'Ctrl+D', fn: dupPlot }, { label: 'Save as a recipe…', d: 'same plot for the next file', fn: () => askRecipe(p) }, { label: 'Download the data', d: 'CSV', fn: () => downloadData(p) }, { sep: true }, { label: 'Delete', d: 'Del', fn: deleteEdSel }];
}
function askRecipe(p, at) { floatInput(at || (r => ({ x: r ? r.left + 20 : 300, y: r ? r.top + 20 : 200 }))(slideSelRect()), p.recipe || plotName(p), 'Recipe name', n => { n = n.trim(); if (!n) return; Recipes.save(p, n); toast(`Saved “${n}”. A file with the same headings gets this plot`); }); }
/* Where a plot's numbers came from, without opening the plot editor. */
function sourcePop(at, s, p) {
  const el = document.createElement('div'); el.className = 'src-pop'; el.innerHTML = `<h5>Source line</h5>${sourceForm(p)}<p class="hint">Shown small under the plot, on slides and in handouts.</p>`; const me = () => plotById(S(s.id), p.id), on = el.querySelector('[data-src=on]'); if (!p.source) { on.checked = true; el.querySelector('.src-more').hidden = false; }
  el.onchange = e => { e.stopPropagation(); el.querySelector('.src-more').hidden = !on.checked; softly(() => { const q = me(); if (q) readSource(q, el); }); renderEditor(); };
  UI.open(at, el, { width: 340, label: 'Source line' }); if (!p.source) mutate(() => readSource(me(), el));
}
const plotBarButtons = (s, p) => `<span class="ui-name">Plot</span>` + (plotlineOf(p) ? uiBtn('plotedit', 'Edit in Plotline') : uiBtn('plotedit', 'Edit plot') + uiBtn('plotdata', 'Replace data', 'Use another file and keep this plot')) + (PlotFolder.newer(deck.data?.[p.data]) ? uiBtn('plotnew', 'Refresh', 'The file in the data folder has changed') : '') + (deck.data?.[p.data]?.fn ? uiBtn('fx', 'Edit the formula') : '') + uiBtn('plotfill', 'Fill slide');
function plotDetails(s, p) {
  const d = deck.data?.[p.data], t = dataTable(d, p.sheet), C = t?.cols.length ? partsC(plotParts(p)) : null;
  return `<div class="sec"><h4>Plot <small>${esc(PlotKit.typeOf(p.type).name)}, ${Math.round(p.w)} × ${Math.round(p.h)}</small></h4>
    <div class="btns" style="margin-top:0"><button class="btn sm primary" data-act="plot" data-v="edit">${plotlineOf(p) ? 'Edit in Plotline' : 'Edit plot…'}</button>${plotlineOf(p) ? '' : '<button class="btn sm" data-act="plot" data-v="data">Replace data…</button>'}</div>
    <p class="hint">${esc(C ? PlotKit.sentence(C, p.type) : 'The data for this plot is missing.')}</p>
    <div class="fld"><span>Data</span><b>${esc(d ? dataName(d) + (p.sheet && d.sheets.length > 1 ? ', ' + p.sheet : '') : 'Missing')}</b></div><p class="hint" style="margin-top:2px">${t ? `${t.n.toLocaleString()} rows, ${t.cols.length} columns, copied into this presentation${d.files ? ' from the data folder' : ''}.` : ''}</p>
    ${d?.files ? `<label class="chk"><input type="checkbox" data-plot-auto${d.auto ? ' checked' : ''}> Refresh by itself when the file changes</label>` : ''}
    <div class="fld"><span>Layer</span>${segH('plot-z', p.z || 'front', [['front', 'In front'], ['back', 'Behind the text']])}</div>
    <div class="btns"><button class="btn sm" data-act="plot" data-v="recipe">Save as a recipe…</button><button class="btn sm" data-act="plot" data-v="csv">Download data</button><button class="btn sm danger" data-act="plot" data-v="del">Delete</button></div>
    <p class="hint">Drag to move it, drag the corner to resize it (Shift keeps its shape). Keep the same plot on the next slide and it morphs there.</p></div>`;
}
function plotAct(s, v, b) { const p = plotSel(s); if (!p) return; ({ edit: () => editPlot(s, p), data: () => replaceData(s, p), recipe: () => { const r = b.getBoundingClientRect(); askRecipe(p, { x: r.left, y: r.top - 50 }); }, csv: () => downloadData(p), del: deleteEdSel })[v]?.(); }
insp.addEventListener('change', e => { if (e.target.matches('[data-plot-auto]')) { const p = plotSel(slideOf()), on = e.target.checked; if (p) mutate(() => { const d = deck.data[p.data]; if (on) d.auto = true; else delete d.auto; }); } });

/* ---- copy, paste, duplicate. A plot carries its numbers with it. */
const dataFor = plots => { const ids = new Set(plots.flatMap(p => plotDataIds(p))); return Object.fromEntries([...ids].filter(id => deck.data?.[id]).map(id => [id, clone(deck.data[id])])); };
/* Adds copied data to this presentation. The same numbers are not kept twice. Returns old id → new id. */
function mergeData(data) {
  const to = new Map(), fresh = []; for (const [id, d] of Object.entries(data || {})) { const same = d2 => d2 && JSON.stringify([d2.sheets, d2.fileId, d2.prep]) === JSON.stringify([d.sheets, d.fileId, d.prep]), have = Object.entries(deck.data || {}).find(([, d2]) => same(d2)); if (have) { to.set(id, have[0]); continue; } const n = deck.data?.[id] ? uid('d') : id; (deck.data ??= {})[n] = { ...clone(d), id: n }; to.set(id, n); fresh.push(n); }
  for (const n of fresh) moveRefs(deck.data[n], to); return to;
}
function moveData(plots, to) { for (const p of plots) { if (to.has(p.data)) p.data = to.get(p.data); for (const w of [...(p.swap || []), ...(p.over || [])]) if (to.has(w.d)) w.d = to.get(w.d); for (const c of p.curves || []) if (c.plot && to.has(c.plot.data)) c.plot.data = to.get(c.plot.data); } }
function pastePlots(c, s) {
  mutate(() => { const list = clone(c.plots); moveData(list, mergeData(c.data)); for (const p of list) { if (plotById(s, p.id)) { p.id = uid('p'); p.x = clamp(p.x + 40, 0, Math.max(0, W - p.w)); p.y = clamp(p.y + 40, 0, Math.max(0, H - p.h)); } (s.c.plots ??= []).push(p); st.edSel = 'p:' + p.id; } }); toast('Plot pasted');
}
function dupPlot() { const p = plotSel(slideOf()); if (p) pastePlots({ plots: [clone(p)], data: {} }, slideOf()); }

/* ---- dropped on the slide */
$('#scene').addEventListener('drop', e => { const f = [...(e.dataTransfer?.files || [])].filter(x => PlotData.canRead(x.name)); if (!f.length || VIEWER || Plotter.on) return; e.preventDefault(); const el = e.target.closest?.('.splot'), s = slideOf(); readBooks(f).then(b => { if (b.length && s) Plotter.open(s, el ? plotById(s, el.dataset.pid) : null, b); }); });

/* ---- the Chart slides of earlier versions become plots */
const CHART_TYPES = { line: 'both', area: 'area', bar: 'bars', scatter: 'points' };
const OLD_CHART = 'Month,Plan,Actual\nJan,10,8\nFeb,20,17\nMar,30,31\nApr,40,38\nMay,50,55\nJun,60,63';   /* every slide of those versions carried this sample */
function chartToPlot(d, s) {
  const ch = s.c.chart; if (!ch) return; if (s.template !== 'chart') { if (!ch.data?.trim() || ch.data === OLD_CHART) delete s.c.chart; return; } delete s.c.chart; if (!ch.data?.trim() || plotsOf(s).length) return;
  const rows = PlotData.parseCsv(ch.data).filter(r => r.some(c => c !== '')), unit = (ch.unit || '').trim(), number = c => /\{[^}]+\}/.test(c) || Number.isFinite(PlotData.num(c)); if (!rows.length) return;
  const headed = rows[0].slice(1).some(c => !number(c)), head = headed ? rows.shift() : rows[0].map((_, i) => i ? `Series ${i}` : ''), wide = Math.max(head.length, ...rows.map(r => r.length)); if (wide < 2) return;
  while (head.length < wide) head.push(`Series ${head.length}`); head[0] ||= ch.x || (rows.every(r => number(r[0])) ? 'X' : 'Name'); const tag = h => unit && !/[([]/.test(h) ? `${h} (${unit})` : h;
  const id = 'd' + s.id, text = PlotData.toText([[head[0], ...head.slice(1).map((h, i) => tag(h || `Series ${i + 1}`))], ...rows]), t = PlotData.tabulate(PlotData.toRows(text.replace(/\{[^}\t\n]+\}/g, '1'))); if (!t.cols.length) return;
  const own = t.cols[1]?.unit || unit, type = ch.type === 'line' && t.n > 40 ? 'line' : CHART_TYPES[ch.type || 'line'] || 'both', ax = { ...(ch.x && { x: { title: ch.x } }), y: { ...(ch.y && { title: ch.y + (own && !ch.y.includes(own) ? ` (${own})` : '') }), ...(ch.zero !== false && { zero: true }) } };
  (d.data ??= {})[id] = { id, name: (s.c.title || 'Chart').slice(0, 60), from: 'chart', sheets: [{ name: '', text }] }; s.c.plots = [{ id: 'p' + s.id, ...PLOT_FULL, data: id, sheet: '', type, cols: t.cols.map(c => c.name), roles: t.cols.map((c, i) => i ? 'y' : 'x'), errOf: {}, opt: { ax } }];
}
plotFolderCheck();
