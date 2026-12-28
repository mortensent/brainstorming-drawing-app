/* ------------------------------------------------------------------ the open project: showing it, changing it, saving it
   Plots are changed in place. Tables are not: a change puts a new object in doc.data, so an undo step
   can hold on to the old one without copying its numbers. */
const FULL = { x: 96, y: 226, w: 1408, h: 610 };
let ghost = null, from = null, dirty = false, saveT = 0, writing = 0, undone = false, saving = Promise.resolve(), stored = null;   /* ghost: the plot shown for a table nobody has plotted yet */
const shownPlots = () => ghost ? [...doc.plots, ghost] : doc.plots, current = () => ghost || doc.plots.find(p => p.id === doc.current) || null;
const nothing = () => ({ id: 'none', name: '', ...FULL, data: null, sheet: '', type: 'line', cols: [], roles: [], errOf: {}, opt: {} });
const sheetName = (id, name) => sheetIn(doc.data[id]?.sheets || [], name)?.name ?? '';
const bareplot = p => { const { on, ...q } = p; return q; }, plotsOn = (id, sheet) => doc.plots.filter(p => p.data === id && sheetName(id, p.sheet) === sheet);

/* A plot of a table, set up from a recipe if one fits, else by what its columns look like. */
function plotOf(id, sheet) {
  const p = { ...nothing(), id: uid('p'), data: id, sheet }, t = dataTable(doc.data[id], sheet); if (t?.cols.length) setUp(p, t); return p;
}
function setUp(p, t) {
  const r = Recipes.match(t), given = doc.data[p.data]?.roles; if (r && !given) { Recipes.apply(p, r, t); return; }
  p.cols = t.cols.map(c => c.name); p.roles = given?.length === t.cols.length ? [...given] : PlotData.guess(t); p.errOf = {}; p.opt = { ...(p.opt?.size && { size: p.opt.size }), ...(p.opt?.title && { title: p.opt.title }) }; delete p.steps; delete p.read; p.type = PlotKit.bestType(PlotKit.readRoles(t, p.roles, p.errOf, plotLook(), p.opt, true));
}
function showPlot(id) { Overview.close(); ghost = null; doc.current = id; Plotter.ui.shelf = false; Plotter.show(current() || nothing()); later(); }
/* The table on its own tab: with the plot made from it, or a first idea of one that is kept once it is touched. */
function showTable(id, sheet) {
  const mine = plotsOn(id, sheet), p = mine.find(q => q.id === doc.current) || mine[0]; Overview.close(); Plotter.ui.shelf = false; Grid.clear(); if (p) showPlot(p.id); else { ghost = plotOf(id, sheet); Plotter.show(ghost); } Plotter.focus('table');
}
function openTable(id, sheet) { const name = sheetName(id, sheet); if (!plotsOn(id, name).length) { const p = plotOf(id, name); ghost = null; doc.plots.push(p); doc.current = p.id; touch(); } showTable(id, name); Plotter.focus('graph'); }

/* ---- changes */
const adopt = () => { if (ghost) { const p = ghost; ghost = null; doc.plots.push(p); doc.current = p.id; } };
function touch() { adopt(); dirty = true; if (doc.example) { delete doc.example; delete doc.about; } later(); }
function later() { status(dirty ? 'Saving…' : ''); clearTimeout(saveT); saveT = setTimeout(save, 400); }
function mutate(fn) { Plotter.once(() => { fn(); }); touch(); refreshAll(); }
function changed() { touch(); refreshAll(); }
function render() { Plotter.draw(); }
function refreshAll() { Plotter.shelve(); const p = current(); if (!p) { Plotter.show(nothing()); return; } if (Plotter.draft !== p) { Plotter.show(p); return; } Plotter.rebind(); Plotter.draw(); }
function repaintAll() { if (!doc) return; Plotter.draw(); Gallery.paint(); }
let arriveT = 0; function plotsArrived() { clearTimeout(arriveT); arriveT = setTimeout(() => { if (!doc) return; Plotter.arrived(); Gallery.paint(); }, 0); }
const snap = () => ({ title: doc.title, plots: JSON.stringify(doc.plots.map(bareplot)), data: { ...doc.data }, cur: doc.current, at: ghost ? [ghost.data, ghost.sheet] : null });
function restore(s) { undone = true; doc.title = s.title; doc.plots = JSON.parse(s.plots); doc.data = { ...s.data }; doc.current = s.cur; ghost = s.at && doc.data[s.at[0]] ? plotOf(...s.at) : null; if (!ghost && !doc.plots.some(p => p.id === doc.current)) doc.current = doc.plots[0]?.id || null; titleNow(); return current() || nothing(); }

/* A new version of one table, and every plot of it brought along. `renamed` maps old headings to new. */
function setTable(id, change, { sheet, renamed } = {}) {
  const was = doc.data[id], before = sheet != null ? dataTable(was, sheet) : null; mutate(() => {
    adopt(); doc.data[id] = { ...was, ...change }; const now = sheet == null ? null : dataTable(doc.data[id], sheet); if (now) for (const p of plotsOn(id, sheet)) follow(p, before, now, renamed);
    if (now && renamed) for (const p of doc.plots) for (const w of p.over || []) if (w.d === id && w.s === sheet) { w.y = renamed.get(w.y) ?? w.y; if (w.x) w.x = renamed.get(w.x) ?? w.x; }
    if ('sheets' in change || 'fileId' in change) Links.spread(id, renamed); else Links.rename();
  });
}
/* A plot after its table changed: columns keep their roles by name. New ones get the role they look like
   on the plot being worked on, and none on the others. */
function follow(p, before, now, renamed) {
  if (renamed) p.cols = p.cols.map(n => renamed.get(n) ?? n); const isY = r => ['y', 'y2', 'z'].includes(r), had = new Set(p.cols), b = bindPlot(p, now), roles = [...b.roles], hadY = p.roles.some(isY), hadX = p.roles.includes('x'); let fresh = 0;
  if (hadY && !roles.some(isY) || hadX && !roles.includes('x')) { setUp(p, now); return; }
  const fits = new Set(prepOf(doc.data[p.data], p.sheet).filter(s => s.k === 'fit').map(s => s.name)), guess = PlotData.guess(now), units = r => roles.flatMap((x, i) => x === r && !fresh_.has(i) ? [now.cols[i].unit || ''] : []), fresh_ = new Set(); now.cols.forEach((c, i) => { if (!had.has(c.name)) fresh_.add(i); });
  const typed = doc.data[p.data]?.from === 'typed', here = p.id === current()?.id; if (here) for (const i of fresh_) if (typed && now.cols[i].vals.every(v => v === '')) roles[i] = 'y';
  if (here) for (const i of fresh_) { const c = now.cols[i]; if (roles[i] !== '-' || fits.has(c.name)) continue; if (PlotData.ERR.includes(guess[i]) && isY(roles[i - 1])) roles[i] = guess[i]; else if (c.kind === 'num' && guess[i] !== '-' && c.name !== 'Readings' && !p.roles.includes('z') && fresh++ < 2) { const y1 = units('y'), y2 = units('y2'); roles[i] = !y1.length || y1.includes(c.unit || '') ? 'y' : !y2.length || y2.includes(c.unit || '') ? 'y2' : '-'; } }
  /* A fit or outlier limit set for every line is meant for the lines there were, not for a residual added later. */
  const all = b.opt.all; if (here && (all?.fit || all?.out)) { const col = { ...b.opt.col }; for (const i of fresh_) if (isY(roles[i])) col[i] = { ...(all.fit && { fit: { model: '' } }), ...(all.out && { out: { by: '' } }), ...col[i] }; b.opt = { ...b.opt, col }; }
  Object.assign(p, { cols: now.cols.map(c => c.name), roles, errOf: b.errOf, opt: b.opt }); const C = PlotKit.readRoles(now, roles, p.errOf, plotLook(), p.opt, true); if (PlotKit.typeOf(p.type).need(C) || p.type === 'line' && roles.includes('y2') || typed && p.type === 'table') p.type = PlotKit.bestType(C);
}
/* A change that other graphs of the table would show goes into a linked table for this graph alone; true when it did. */
const setSteps = (id, sheet, steps, o = {}) => { if (Links.apart(id, sheet, steps, o.renamed)) return true; const prep = { ...doc.data[id].prep, [sheet]: steps }; if (!steps.length) delete prep[sheet]; setTable(id, { prep: Object.keys(prep).length ? prep : undefined }, { sheet, ...o }); };

/* ---- saving. Big tables go into the browser's file store, once each. */
/* A linked table uses the file of its raw table. */
async function shared(d) { const r = !d.fileId && Links.rawOf(d); if (!r || !d.sheets[0]?.text) return null; const raw = await pack(r); if (!raw.fileId || sheetIn(bigData.get(raw.fileId) || [], d.link.sheet)?.text !== d.sheets[0].text) return null; return { ...d, fileId: raw.fileId, sheets: d.sheets.map(({ text, ...q }) => q) }; }
const packs = new WeakMap(), pack = async d => { let q = packs.get(d); if (!q) { q = await shared(d) || await packData(d); packs.set(d, q); } return q; };
const packed = data => ({ schemaKind: 'plotline', schemaVersion: 1, id: doc.id, title: doc.title, updated: doc.updated, current: doc.current, ...(doc.example && { example: true }), ...(doc.about && { about: doc.about }), data, plots: doc.plots.map(bareplot) });
const status = t => { const e = $('#saved'); if (e.textContent !== t) e.textContent = t; };
function write(d) { try { PlotShelf.save(d); stored = ls.get(PlotShelf.KEY + d.id); ls.set('plotline.current', d.id); checkpoint('plotline', d); saveAlert(); return true; } catch (e) { saveAlert('Not saved. ' + e.message, backup, save); return false; } }
function save() {
  clearTimeout(saveT); saveT = 0; if (!doc || !doc.plots.length && !Object.keys(doc.data).length && !ls.get(PlotShelf.KEY + doc.id)) { status(''); return Promise.resolve(true); } if (dirty) doc.updated = Date.now(); const me = doc; dirty = false; writing++;
  return saving = saving.then(async () => { const data = {}; for (const [id, d] of Object.entries(me.data)) data[id] = await pack(d); writing--; if (me !== doc) return true; const ok = write(packed(data)); dirty ||= !ok; status(!ok ? 'Not saved' : dirty ? 'Saving…' : 'Saved'); return ok; });
}
/* What the plot editor calls after it has changed the plot, or stepped back. */
const hostChanged = () => { if (!undone) { touch(); return; } undone = false; dirty = true; later(); };
/* Leaving the page: there is no time to wait, so a table still on its way to the file store is kept whole. */
function saveNow() { if (!doc || !dirty && !saveT && !writing) return true; clearTimeout(saveT); saveT = 0; if (!doc.plots.length && !Object.keys(doc.data).length) return true; if (dirty) doc.updated = Date.now(); const ok = write(packed(Object.fromEntries(Object.entries(doc.data).map(([id, d]) => [id, packs.get(d) || d])))); if (ok) dirty = false; return ok; }
addEventListener('pagehide', saveNow); addEventListener('beforeunload', e => { if (!saveNow()) { e.preventDefault(); e.returnValue = ''; } }); document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });
/* The same project open in two tabs: the other one's save shows here, unless there is unsaved work. */
addEventListener('storage', e => {
  if (e.key === PlotShelf.INDEX) Gallery.paint(); if (!doc || e.key !== PlotShelf.KEY + doc.id || e.newValue === stored) return; if (!e.newValue) { dirty = true; return; }
  const take = () => { const d = PlotShelf.load(doc.id); if (!d) return; d.current = d.plots.some(p => p.id === doc.current) ? doc.current : d.current; dirty = false; openProject(d); }; if (dirty || UI.popup) toastAct('This project was also changed in another tab', 'Show that version', take); else take();
});

/* ---- opening */
function openProject(d, plotId) {
  if (doc && doc !== d) saveNow(); clearTimeout(saveT); saveT = 0; UI.close(); doc = clone(d); ghost = null; dirty = false; stored = ls.get(PlotShelf.KEY + doc.id); if (plotId && doc.plots.some(p => p.id === plotId)) doc.current = plotId; if (!doc.plots.some(p => p.id === doc.current)) doc.current = doc.plots[0]?.id || null;
  Overview.close(); Plotter.forget(); Grid.clear(); Plotter.ui.shelf = false; const first = Object.keys(doc.data)[0]; if (!doc.current && first) showTable(first, sheetName(first, '')); else Plotter.show(current() || nothing()); titleNow(); status(''); ls.set('plotline.current', doc.id); Gallery.close();
}
const blankProject = () => { openProject(PlotShelf.blank(freeName('Untitled project'))); };
function freeName(t) { const base = t.replace(/ \(copy(?: \d+)?\)$/, ''), have = new Set(PlotShelf.list().map(x => x.title)); if (!have.has(t)) return t; let n = 2, s = t === base ? `${base} 2` : `${base} (copy 2)`; while (have.has(s)) s = t === base ? `${base} ${++n}` : `${base} (copy ${++n})`; return s; }
/* A copy with data of its own, so the two never change together. */
function copyProject(d, title) {
  const q = clone(d), to = new Map(); q.id = uid('g'); q.title = title; delete q.example; delete q.about; q.updated = Date.now(); q.data = {}; for (const [id, x] of Object.entries(d.data)) { const n = uid('d'); to.set(id, n); q.data[n] = { ...clone(x), id: n }; } for (const x of Object.values(q.data)) { moveRefs(x, to); if (x.link) for (const k of ['raw', 'from']) x.link[k] = to.get(x.link[k]) || x.link[k]; }
  const names = new Map(q.plots.map(p => [p.id, uid('p')])); for (const p of q.plots) { p.id = names.get(p.id); if (to.has(p.data)) p.data = to.get(p.data); for (const w of [...(p.swap || []), ...(p.over || [])]) if (to.has(w.d)) w.d = to.get(w.d); for (const c of p.curves || []) { if (names.has(c.pid)) c.pid = c.sid = names.get(c.pid); if (c.plot && to.has(c.plot.data)) c.plot.data = to.get(c.plot.data); } } q.current = names.get(d.current) || q.plots[0]?.id || null; return q;
}
/* An example opens as your own copy, saved once it is changed or used. */
function openExample(d, plotId) { const i = Math.max(0, d.plots.findIndex(p => p.id === plotId)), q = copyProject(d, freeName(d.title)); q.plots.forEach((p, k) => { if (k === i && plotId) q.current = p.id; }); openProject(q); return q; }
const keepExample = d => { const q = copyProject(d, freeName(d.title + ' example')); q.example = true; try { PlotShelf.save(q); toast('Kept with the examples'); } catch (e) { toast(e.message); } };
const titleNow = () => { const i = $('#title'); if (document.activeElement !== i) i.value = doc.title; if (!CSS.supports('field-sizing', 'content')) i.style.width = clamp(i.value.length + 2, 8, 34) + 'ch'; document.title = doc.title + ' · Plotline'; };
