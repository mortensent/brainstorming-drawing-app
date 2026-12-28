/* ------------------------------------------------------------------ plots: what both apps share
   Reading a table, matching a plot to its columns, drawing it live or as a still picture, moving
   between views of it, and reading values along its curves. Side quest puts plots on slides;
   Plotline is where data and plots are made. Each app supplies its own plotLook() (colours),
   plotsArrived() (a data file has been read) and PLOTLY_SRC.

   data[id] = { id, name, from, sheets: [{ name, text }] }   text: one line a row, tabs between
              or { fileId, sheets: [{ name }] } when it is too big to sit in the document
              prep: { sheet name: [steps] }   changes made to a sheet; the text stays as it was read */
const PLOT_CONFIG = { displaylogo: false, showTips: false, showSendToCloud: false, plotlyServerURL: '', scrollZoom: true, doubleClick: 'reset', modeBarButtonsToRemove: ['lasso2d', 'select2d', 'toImage'] };
const plotsOf = s => s?.c.plots || [], plotById = (s, id) => plotsOf(s).find(p => p.id === id), hasPlots = d => d.scenes.some(s => plotsOf(s).length);
const PLOT_BAR = 58, stillMotion = matchMedia('(prefers-reduced-motion: reduce)');

/* ---- Plotly itself: 4.6 MB, read the first time a plot is shown, and packed into exported files */
let plotlyJob = null;
function getPlotly() {
  if (window.Plotly) return Promise.resolve(window.Plotly);
  return plotlyJob ||= new Promise((ok, no) => {
    const packed = $('#plotly-asset')?.textContent, el = document.createElement('script');
    el.onload = () => window.Plotly ? ok(window.Plotly) : no(Error('The graph library did not start')); el.onerror = () => no(Error('The graph library could not be loaded'));
    el.src = packed ? URL.createObjectURL(new Blob([JSON.parse(packed)], { type: 'text/javascript' })) : PLOTLY_SRC; document.head.append(el);
  }).catch(e => { plotlyJob = null; throw e; });
}
async function plotlySource() { const packed = $('#plotly-asset')?.textContent; if (packed) return JSON.parse(packed); const r = await fetch(PLOTLY_SRC); if (!r.ok) throw Error('Could not load the graph library'); return r.text(); }

/* ---- the numbers */
const hashes = new Map(), textHash = t => { let h = hashes.get(t); if (h) return h; let a = 0x811c9dc5, b = 5381; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b, 33) + c | 0; } h = (a >>> 0).toString(36) + (b >>> 0).toString(36) + t.length.toString(36); if (hashes.size > 300) hashes.clear(); hashes.set(t, h); return h; };
const tableCache = new Map();
function tableFrom(text, grid) {
  const key = textHash(text) + (grid ? 'g' : ''); let t = tableCache.get(key);
  if (!t) { t = PlotData[grid ? 'tidy' : 'tabulate'](PlotData.toRows(text)); t.key = key; if (tableCache.size > 60) tableCache.delete(tableCache.keys().next().value); tableCache.set(key, t); }
  return t;
}
const bigData = new Map();
/* The sheets of a data set, or null while a big one is still being read. */
function sheetsOf(d) {
  if (!d.fileId) return d.sheets || []; const got = bigData.get(d.fileId); if (Array.isArray(got)) return got;
  if (!got) bigData.set(d.fileId, FILES.get(d.fileId).then(async b => { if (!b) throw Error('missing'); bigData.set(d.fileId, JSON.parse(await b.text())); }).catch(() => bigData.set(d.fileId, [])).then(() => plotsArrived()));
  return null;
}
const sheetIn = (list, name) => list.find(q => q.name === name) || list[0];
/* A table with today's values in it, null while it loads, undefined when it is not there. */
function dataTable(d, sheet, from) { if (!d) return undefined; const list = sheetsOf(d); if (!list) return null; const sh = sheetIn(list, sheet); return sh ? sheetTable(d, sh, undefined, from) : undefined; }
/* A sheet as it stands after the changes made to it. `grid` marks a sheet this app wrote. A change may
   bring in another table, which `from` finds by its id. */
const prepOf = (d, name) => d.prep?.[name || ''] || []; let within = 0;
/* Data worked out from a formula takes its numbers from the shared values, or from those it was last given. */
const fnText = d => Curves.text(d.fn, n => { const v = typeof valueNumber === 'function' ? valueNumber(n) : undefined; return v ?? d.fn.vars?.[n]; });
function sheetTable(d, sh, upto, from = id => deck.data?.[id]) {
  const raw = tableFrom(d.fn ? fnText(d) : fillData(sh.text), sh.grid), steps = prepOf(d, sh.name); if (!steps.length) return raw;
  return PlotPrep.run(raw, steps, upto, (id, s) => { if (within > 5) return undefined; within++; try { return dataTable(from(id), s, from); } finally { within--; } });
}
const IN_DECK = 40000;
/* Big tables go beside the deck, where attachments are kept, so saving stays quick. */
async function packData(d) {
  if (d.fileId || !d.sheets?.length || d.sheets.reduce((n, q) => n + q.text.length, 0) <= IN_DECK) return d;
  const sheets = d.sheets, fileId = await FILES.put(new Blob([JSON.stringify(sheets)], { type: 'application/json' })); bigData.set(fileId, sheets);
  return { ...d, fileId, sheets: sheets.map(({ text, ...q }) => q) };
}
const dataName = d => String(d?.name || 'Data').replace(/\.(csv|tsv|txt|dat|asc|prn|xlsx|xlsm)$/i, '');
/* What a table is called beside others from the same data: “Test run › Keep Speed 1 to 5” by its last part. */
const shortName = (d, sheet) => { const n = sourceName(d, sheet), i = n.indexOf(' › '); return i < 0 ? n : n.slice(i + 3); };
const sourceName = (d, sheet) => sheet && d && (d.sheets?.length || 0) > 1 ? sheet : dataName(d);
/* Data no plot uses is left out when a deck is opened, never while it is being edited, so undo works. */
function tidyData(d) {
  const used = new Set(); for (const s of d.scenes) for (const p of plotsOf(s)) for (const id of plotDataIds(p, d.data)) used.add(id); for (const s of d.scenes) if (s.c?.fnData) used.add(s.c.fnData);
  if (d.data) for (const id of Object.keys(d.data)) if (!used.has(id)) delete d.data[id]; if (d.data && !Object.keys(d.data).length) delete d.data;
  if (d.boms) { const on = new Set([...d.scenes.map(s => s.c?.bom?.id), ...(d.values || []).map(v => v.calc?.bom)]); for (const id of Object.keys(d.boms)) if (!on.has(id)) delete d.boms[id]; if (!Object.keys(d.boms).length) delete d.boms; }
}

/* ---- roles are kept by column name, so a file with its columns in another order still fits */
function bindPlot(p, t) {
  const now = t.cols.map(c => c.name), was = p.cols || now, opt = p.opt || {}; if (was.length === now.length && was.every((n, i) => n === now[i])) return { roles: p.roles, errOf: p.errOf || {}, opt, missing: [] };
  const free = new Map(), to = Array(was.length).fill(-1), roles = now.map(() => '-'); now.forEach((n, i) => (free.get(n) || free.set(n, []).get(n)).push(i));
  was.forEach((n, i) => { if (free.get(n)?.length) to[i] = free.get(n).shift(); });
  const taken = new Set(to); if (was.length === now.length) was.forEach((n, i) => { if (to[i] < 0 && !taken.has(i)) { to[i] = i; taken.add(i); } });
  to.forEach((j, i) => { if (j >= 0) roles[j] = p.roles[i]; });
  const keep = (o, val = v => v) => Object.fromEntries(Object.entries(o || {}).filter(([k]) => to[k] >= 0).map(([k, v]) => [to[k], val(v)]));
  return { roles, errOf: Object.fromEntries(Object.entries(keep(p.errOf, v => to[v])).filter(([, v]) => v >= 0)), opt: { ...opt, col: keep(opt.col) }, missing: was.filter((n, i) => to[i] < 0 && p.roles[i] !== '-') };
}
/* Every data set a plot needs, those of the plots it borrows curves from included. */
function plotDataIds(p, data = deck.data) {
  const out = new Set(), add = id => { if (!id || out.has(id)) return; out.add(id); for (const steps of Object.values(data?.[id]?.prep || {})) for (const s of steps) if (s.d) add(s.d); };
  for (const id of [p.data, ...(p.swap || []).map(w => w.d), ...(p.over || []).map(w => w.d), ...(p.curves || []).flatMap(c => c.plot ? [c.plot.data] : [])]) add(id); return [...out];
}
/* Tables brought in by a change keep being found after their ids have changed. */
const moveRefs = (d, to) => { for (const steps of Object.values(d.prep || {})) for (const s of steps) if (to.has(s.d)) s.d = to.get(s.d); return d; };
const plotSources = p => [{ d: p.data, s: p.sheet }, ...(p.swap || [])];

/* ---- lines from other tables drawn on the same axes: p.over = [{ d, s, x, y, e: [[column, role]], axis, opt }]
   Their columns are put after the plot's own, each Y with an X of its own, as roles allow, so fits,
   outliers, the key and the axes treat them like any other line. */
const OVER_TYPES = ['bars', 'hbar', 'combo', 'panels', 'hist'], canOver = p => !p.roles.includes('z') && (PlotKit.typeOf(p.type).xy && p.type !== 'stack' || OVER_TYPES.includes(p.type));
const overCols = new WeakMap(), overCol = c => overCols.get(c) || overCols.set(c, { ...c, over: true }).get(c);
/* Whether a column can share the X axis: the same kind, and the same unit where both have one. */
const sameX = (a, b) => a.kind === b.kind && (!a.unit || !b.unit || PlotPrep.unitKey(a.unit) === PlotPrep.unitKey(b.unit));
function addOver(p, q, get) {
  if (!p.over?.length || !canOver(p)) return q; const X0 = q.t.cols[q.roles.indexOf('x')], cols = [...q.t.cols], roles = [...q.roles], opt = { ...q.opt, col: { ...q.opt.col } }, keys = [], at = [], lost = []; let n = q.t.n;
  for (const [i, w] of p.over.entries()) {
    const d = get(w.d), t = dataTable(d, w.s, get), find = name => t?.cols.find(c => c.name === name); if (t === null) return { wait: true }; const y = find(w.y), x = X0 && find(w.x); if (!y || X0 && (!x || !sameX(X0, x))) { lost.push(i); continue; }
    if (x) { cols.push(x); roles.push('x'); } const col = cols.push(overCol(y)) - 1; roles.push(w.axis === 'y2' ? 'y2' : 'y'); at.push({ i, col }); opt.col[col] = { ...w.opt, name: w.opt?.name || `${w.y}, ${shortName(d, w.s)}` }; for (const [name, r] of w.e || []) { const e = find(name); if (e) { cols.push(e); roles.push(r); } } n = Math.max(n, t.n); keys.push([t.key, w]);
  }
  return at.length ? { ...q, own: q, t: { ...q.t, cols, n, key: q.t.key + textHash(JSON.stringify(keys)) }, roles, opt, over: at, lost } : { ...q, lost };
}

/* ---- colours from the slide's theme */
const rgbOf = c => { c = String(c).trim(); const m = /^#([0-9a-f]{3,8})$/i.exec(c); if (m) { let h = m[1]; if (h.length < 6) h = [...h].map(x => x + x).join(''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)).concat(1); } const n = (c.match(/[\d.]+/g) || [0, 0, 0]).map(Number); return [n[0], n[1], n[2], n[3] ?? 1]; };
const mixRgb = (a, b, t) => '#' + [0, 1, 2].map(i => Math.round(a[i] + (b[i] - a[i]) * t).toString(16).padStart(2, '0')).join('');
const okLab = c => { const [r, g, b] = rgbOf(c).map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4), l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b); return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s]; };
const apart = (a, b) => Math.hypot(...okLab(a).map((v, i) => v - okLab(b)[i]));

/* ---- everything needed to draw one plot */
const fillDeep = o => typeof o === 'string' ? fillText(o) : Array.isArray(o) ? o.map(fillDeep) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, fillDeep(v)])) : o;
const plotFs = p => clamp(16 + p.w / 230, 17, 23) * ({ s: .84, l: 1.2 }[p.opt?.size] || 1);
function plotParts(p, v = {}, o = {}) {
  const src = plotSources(p)[v.src || 0] || plotSources(p)[0], d = o.data?.(src.d) || deck.data?.[src.d], t = dataTable(d, src.s, id => o.data?.(id) || deck.data?.[id]);
  if (t === null) return { wait: true }; if (t === undefined || !t.cols.length) return { why: d ? 'This sheet is empty' : 'The data for this plot is missing' };
  const b0 = bindPlot(p, t), b = addOver(p, { t, ...b0, opt: deck.values?.length ? fillDeep(b0.opt) : b0.opt }, id => o.data?.(id) || deck.data?.[id]); if (b.wait) return b; const opt = b.opt, q = { p, src, ...b, look: o.look || plotLook(), type: p.type, fs: o.fs || plotFs(p), extra: o.plain ? [] : curvesFor(p, o) };
  if (p.swap?.length && !o.plain) q.span = sharedSpan(p, o);
  q.sig = JSON.stringify([q.t.key, q.roles, q.errOf, q.type, opt, q.look.key, q.fs, q.extra.map(e => e.sig), q.span || 0, !!p.read]); return q;
}
const partsC = q => PlotKit.readRoles(q.t, q.roles, q.errOf, q.look, q.opt);
/* Every sheet a plot can switch to is drawn on the same axes, so a change in height is a change in the data. */
const worked = new Map(), workOnce = (key, make) => { let v = worked.get(key); if (v === undefined) { v = make(); if (worked.size > 200) worked.delete(worked.keys().next().value); worked.set(key, v); } return v; };
function sharedSpan(p, o) {
  const T = PlotKit.typeOf(p.type), bars = ['bars', 'combo'].includes(p.type); if (!T.xy && !bars || ['stack', 'area'].includes(p.type)) return null;
  const all = plotSources(p).map((_, i) => plotParts(p, { src: i }, { ...o, plain: true })); return workOnce('span' + all.map(q => q.sig).join(), () => spanOf(p, all, bars));
}
function spanOf(p, all, bars) {
  const out = {}, put = (k, lo, hi) => { const r = out[k] ||= [Infinity, -Infinity]; if (lo < r[0]) r[0] = lo; if (hi > r[1]) r[1] = hi; };
  all.forEach(q => { if (!q.t) return; const C = partsC(q); for (const s of C.S) { s.y.forEach((y, k) => put(s.axis, y - (s.em?.[k] || 0), y + (s.ep?.[k] || 0))); if (C.xk === 'num') s.x.forEach(x => put('x', x, x)); } });
  for (const [k, r] of Object.entries(out)) { const logd = p.opt?.ax?.[k]?.log, w = r[1] - r[0] || 1; if (logd) { if (!(r[0] > 0)) { delete out[k]; continue; } out[k] = [r[0] / 1.15, r[1] * 1.15]; } else out[k] = k !== 'x' && (bars || p.opt?.ax?.[k]?.zero) ? [Math.min(0, r[0] - w * .05), r[1] + w * .06] : [r[0] - w * (k === 'x' ? .02 : .06), r[1] + w * (k === 'x' ? .02 : .08)]; }
  return out;
}
/* Fitted curves borrowed from other plots. They follow the plot they come from. */
const findPlot = (pid, sid) => { const at = S(sid), p = at && plotById(at, pid); if (p) return p; for (const s of deck.scenes) { const q = plotById(s, pid); if (q) return q; } return null; };
function curvesFor(p, o) {
  return (p.curves || []).flatMap((c, i) => { const from = o.plot?.(c.pid) || findPlot(c.pid, c.sid) || c.plot; if (!from || from.id === p.id) return []; const q = plotParts({ ...from, over: undefined }, {}, { ...o, look: undefined, plain: true, fs: 13 }); if (!q.t) return [];
    const hit = workOnce('fit' + JSON.stringify([q.sig, c.col, c.group]), () => { const C0 = partsC(q), s = C0.S.find(x => q.t.cols[x.col].name === c.col && (c.group == null || x.group === c.group)) || null; return s ? { s, xa: C0.xa } : null; }); const s = hit?.s; if (!s?.fit || s.fit.bad) return [];
    return [{ key: c.pid + i, name: c.name || `Fit of ${s.name}${dataName(deck.data?.[from.data]) && from.data !== p.data ? ', ' + sourceName(deck.data?.[from.data], from.sheet) : ''}`, f: s.fit.f, lo: s.fit.lo, hi: s.fit.hi, unit: s.unit, color: c.color, xa: hit.xa, sig: [c, s.fit.par.map(x => x.v), s.fit.lo, s.fit.hi, s.fit.eq] }]; });
}
const stepNames = p => ['Everything', ...p.steps.map((x, i) => x.name || `View ${i + 1}`)];
/* ---- where the numbers came from, on one line under the plot: p.source = { file, note } */
const PLOT_SRC = 34, dayOf = ms => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
function dataFrom(d) {
  if (!d || ['example', 'paste', 'chart', 'formula', 'trace'].includes(d.from) && !d.files?.length) return d?.fn ? 'Calculated' : d?.from === 'example' ? 'Example data' : '';
  const f = d.files || [], one = f[0]; return f.length > 1 ? `${f.length} files, latest ${dayOf(Math.max(...f.map(x => x.mtime)))}` : one ? `${one.path.split('/').at(-1)}, ${dayOf(one.mtime)}` : `${d.name || ''}${d.when ? ', ' + dayOf(d.when) : ''}`;
}
function sourceText(p, data = deck.data) { const q = p.source; if (!q) return ''; const file = q.file === false ? '' : [...new Set([...plotSources(p), ...(p.over || [])].map(w => dataFrom(data?.[w.d])).filter(Boolean))].join('; '), note = fillText(q.note || '').trim(); return [file && 'Source: ' + file, note].filter(Boolean).join('. '); }
const sourceForm = p => `<label class="chk"><input type="checkbox" data-src="on"${p.source ? ' checked' : ''}> Source line under the plot</label><div class="src-more"${p.source ? '' : ' hidden'}><label>Test conditions<input data-src="note" value="${esc(p.source?.note || '')}" placeholder="25 °C, 48 V supply, run 14" maxlength="160"></label><label class="chk"><input type="checkbox" data-src="file"${p.source?.file === false ? '' : ' checked'}> File name and date</label></div>`;
/* Changes the plot from what the form above says. */
function readSource(p, el) { const g = k => el.querySelector(`[data-src=${k}]`), on = g('on').checked, note = g('note').value.trim(); if (!on) { delete p.source; return; } p.source = { ...(note && { note }), ...(!g('file').checked && { file: false }) }; }

const plotBar = p => (p.steps?.length || 0) + (p.swap?.length || 0) > 0, plotSize = p => [Math.round(p.w), Math.round(p.h - (plotBar(p) ? PLOT_BAR : 0) - (sourceText(p) ? PLOT_SRC : 0))];
function plotFigure(q, o = {}) {
  const C = partsC(q), why = PlotKit.typeOf(q.type).need(C); if (why) return { why, C };
  const f = PlotKit.figure(q.type, C, q.look, q.opt, { fs: q.fs, extra: q.extra, span: q.span, win: o.win, size: o.size || plotSize(q.p) }), k = q.fs / 13; f.read = !!q.p.read && PlotKit.canRead(q.type, C);
  if (f.read) { f.layout.margin.b += 30 * k; f.layout.hovermode = 'closest'; } f.layout.uirevision = JSON.stringify([q.type, q.roles, q.opt.ax]); f.layout.margin.r += 6; return { f, C };
}

/* ---- stills: drawn one at a time when nothing else is going on, newest wanted first */
const stills = new Map(), lastStill = new Map(), stillJobs = []; let stillBusy = null, stillFont, keepStills = false;
const BLANK = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="16" height="9"/%3E';
/* A picture cannot use the page's fonts, so the letters travel inside it. Without them it falls back to the system's. */
const getStillFont = () => stillFont ||= (async () => { const r = await fetch('https://fonts.googleapis.com/css2?family=Inter:wght@400..700&display=swap'), css = await r.text(), m = /\/\* latin \*\/[^}]*url\((https:[^)]+\.woff2)\)/.exec(css); return m ? `<style>@font-face{font-family:Inter;font-weight:400 700;src:url(${await blobToDataURL(await (await fetch(m[1])).blob())}) format("woff2")}</style>` : ''; })().catch(() => '');
function wantStill(key, make) { if (stills.has(key)) return; const i = stillJobs.findIndex(j => j.key === key); if (i >= 0) stillJobs.push(stillJobs.splice(i, 1)[0]); else stillJobs.push({ key, make, keep: keepStills }); stillBusy ||= drawStills(); }
async function drawStills() {
  await new Promise(r => setTimeout(r, 0));
  while (stillJobs.length) {
    while (PR.busy) await new Promise(r => setTimeout(r, 120));
    const j = stillJobs.pop(); if (!j || stills.has(j.key) || !j.keep && !$(`[data-still="${j.key}"]`)) continue; let got;
    try { const P = await getPlotly(), { f, C, why, w, h, type, small } = j.make(); if (why) got = { why }; else { const [u, font] = await Promise.all([P.toImage({ data: f.data, layout: { ...f.layout, width: w, height: h }, config: PLOT_CONFIG }, { format: 'svg', width: w, height: h }), small ? '' : getStillFont()]); got = { svg: decodeURIComponent(u.slice(u.indexOf(',') + 1)).replace(/>/, () => '>' + font), alt: small ? '' : PlotKit.sentence(C, type) }; got.url = URL.createObjectURL(new Blob([got.svg], { type: 'image/svg+xml' })); } }
    catch (e) { console.warn('plot', e); got = { why: String(e.message || 'This plot could not be drawn').slice(0, 160) }; }
    if (stills.size > 240) dropStill();
    stills.set(j.key, got); for (const el of $$(`[data-still="${j.key}"]`)) putStill(el, got); await new Promise(r => setTimeout(r, 0));
  }
  stillBusy = null;
}
/* The oldest picture that is on the page nowhere makes room for a new one. */
function dropStill() {
  for (const [k, { url }] of stills) { if (url && $(`img[src="${url}"]`)) continue; stills.delete(k); if (!url) return; URL.revokeObjectURL(url); for (const [id, u] of lastStill) if (u === url) lastStill.delete(id); for (const [id, t] of THUMBS) if (t.html.includes(url)) THUMBS.delete(id); return; }
}
const stillsReady = async () => { while (stillBusy) await stillBusy; };
/* A page that leaves this window needs its plots drawn beforehand and carried inside it. */
async function drawAllStills(page) { for (const d of Object.values(deck.data || {})) if (d.fileId) { sheetsOf(d); await bigData.get(d.fileId); } keepStills = true; try { page(); } finally { keepStills = false; } await stillsReady(); }
function stillsInside(html) { const svg = new Map([...stills.values()].filter(g => g.url).map(g => [g.url, g.svg])); return html.replace(/src="(blob:[^"]+)"/g, (all, u) => svg.has(u) ? `src="data:image/svg+xml,${encodeURIComponent(svg.get(u)).replace(/'/g, '%27')}"` : all); }
function putStill(el, got) { el.removeAttribute('data-still'); if (el.tagName === 'IMG') { el.src = got.url || BLANK; return; } const img = el.querySelector('img'), msg = el.querySelector('.spl-msg'); if (got.url) { img.src = got.url; img.alt = got.alt; img.hidden = false; msg.textContent = ''; const id = el.parentElement.dataset.pid; if (id) lastStill.set(id, got.url); } else { img.hidden = true; msg.textContent = got.why; } }
/* A small picture of a graph type, for the lists to choose from. */
const thumbImg = (key, make, alt = '', w = 280, h = 176) => { key = textHash('t' + key); const got = stills.get(key); if (!got) wantStill(key, () => ({ f: make(), w, h, small: true })); return `<img alt="${esc(alt)}" draggable="false" src="${got?.url || BLANK}"${got ? '' : ` data-still="${key}"`}>`; };

/* ---- the view of a live plot: ranges, camera, hidden lines */
const traceKey = d => d.meta ? [d.meta.col, d.meta.group ?? '', d.meta.fit ? 'fit' : d.meta.outlier ? 'out' : d.meta.extra ? 'x' : '', d.meta.curve ?? ''].join('|') : d.name || '';
const axesIn = L => Object.keys(L).filter(k => /^[xy]axis\d*$/.test(k) && L[k]?.range);
/* The part of the plot on show: axis ranges, or where a 3D plot is seen from. */
function frameOf(gd) { const L = gd._fullLayout; if (L.scene) return { cam: structuredClone(gd.layout.scene?.camera || L.scene.camera) }; const k = axesIn(L); return k.length ? { r: Object.fromEntries(k.map(a => [a, [...L[a].range]])) } : {}; }
const sameFrame = (a, b) => JSON.stringify([a.r, a.cam], (k, v) => typeof v === 'number' ? +v.toPrecision(5) : v) === JSON.stringify([b.r, b.cam], (k, v) => typeof v === 'number' ? +v.toPrecision(5) : v);
function withView(f, v) {
  if (v.r) for (const [a, r] of Object.entries(v.r)) if (f.layout[a]) f.layout[a] = { ...f.layout[a], range: [...r], autorange: false }; if (v.cam && f.layout.scene) f.layout.scene = { ...f.layout.scene, camera: v.cam };
  if (v.hid?.length) f.data = f.data.map(d => v.hid.includes(traceKey(d)) ? { ...d, visible: 'legendonly' } : d); return f;
}
const winOf = (C, v, logx) => { const r = v.r?.xaxis; return r && C.xa ? r.map(x => C.xk === 'num' ? (logx ? 10 ** x : x) : C.xa.to(x)).sort((a, b) => a - b) : undefined; };
/* Draws a plot into a live graph. `o.config` and `o.parts` are used by the plot editor. */
async function drawPlot(gd, q, v, o = {}) {
  const P = await getPlotly(); const size = o.w && [o.w, o.h]; let made = plotFigure(q, { size }); if (made.why) return made; const long = made.C.S.some(s => s.y.length > 3000); if (long && v.r) made = plotFigure(q, { size, win: winOf(made.C, v, !!q.opt?.ax?.x?.log) });
  const f = withView(made.f, v); Object.assign(f.layout, { width: o.w, height: o.h, ...(o.w ? {} : { autosize: true }) }); gd.quiet = true; await P.react(gd, f.data, f.layout, { ...PLOT_CONFIG, ...o.config }); gd.quiet = false; gd.long = long && PlotKit.typeOf(q.type).xy; return made;
}

/* A name in the key hides its line, with the band, fit and outliers that belong to it. */
function keyClicks(gd, after) {
  const mine = d => { const m = d.meta; if (!m) return q => q === d; if (m.curve) return q => q.meta?.curve === m.curve; if (m.outlier) return q => q.meta?.outlier; if (m.masked) return q => q.meta?.masked; const own = q => q.meta && q.meta.col === m.col && q.meta.group === m.group; return m.fit ? q => own(q) && q.meta.extra && !q.meta.outlier && !q.meta.masked : own; };
  gd.on('plotly_legendclick', e => { const d = gd.data[e.curveNumber], same = mine(d), idx = gd.data.flatMap((q, i) => same(q) ? [i] : []), off = d.visible !== 'legendonly'; window.Plotly.restyle(gd, { visible: off ? 'legendonly' : true }, idx).then(() => after?.(gd.data.filter(q => q.visible === 'legendonly').map(traceKey))); return false; }); gd.on('plotly_legenddoubleclick', () => false);
}
/* Move to another view of the same plot: a saved step, or what the presenter just did. */
async function showView(gd, r0, v, ms = 650) {
  const P = await getPlotly(); if (!gd._fullLayout) return; const L = gd._fullLayout; gd.quiet = true;
  try {
    const hid = v.hid || [], want = gd.data.map(d => hid.includes(traceKey(d)) ? 'legendonly' : true); if (gd.data.some((d, i) => (d.visible === 'legendonly') !== (want[i] === 'legendonly'))) await P.restyle(gd, { visible: want });
    const to = v.cam || v.r ? v : r0 || {}; if (L.scene && to.cam) await P.relayout(gd, { 'scene.camera': to.cam });
    if (to.r) {
      const part = Object.entries(to.r).filter(([a]) => L[a]), flat = part.every(([a]) => ['linear', 'log', 'date'].includes(L[a].type)); if (stillMotion.matches || gd.long || document.hidden) ms = 0;
      if (flat && ms) await P.animate(gd, { layout: Object.fromEntries(part.map(([a, r]) => [a, { range: r }])) }, { transition: { duration: ms, easing: 'cubic-in-out' }, frame: { duration: ms, redraw: false }, mode: 'immediate' }).catch(() => {});
      await P.relayout(gd, Object.fromEntries(part.flatMap(([a, r]) => [[a + '.range', r], [a + '.autorange', false]])));
    } else if (!to.cam && axesIn(L).length) {
      await P.relayout(gd, Object.fromEntries(axesIn(L).map(a => [a + '.autorange', true])));
    }
  } finally { gd.quiet = false; }
}

/* ---- reading a value anywhere along the curves: a line across them, a handle below, the numbers beside it */
const tidyNum = v => { const n = +v.toPrecision(4), a = Math.abs(n); return a && (a >= 1e7 || a < 1e-4) ? PlotFit.fmt(n, 4) : n.toLocaleString('en-GB', { maximumFractionDigits: 8 }); };
function reading(gd, C, v, type, moved) {
  let o = gd.parentElement.querySelector(':scope > .spl-read'); const L = gd._fullLayout; if (!L?.xaxis?._length || !PlotKit.canRead(type, C)) { o?.remove(); return; }
  if (!o) { o = document.createElement('div'); o.className = 'spl-read'; gd.after(o); } const had = o.contains(document.activeElement); o.innerHTML = '';
  const X = L.xaxis, Y = L.yaxis, x0 = X._offset, y0 = Y._offset, w = X._length, h = Y._length, k = L.font.size / 13, add = (cls, css, html = '', tag = 'div') => { const d = document.createElement(tag); d.className = cls; Object.assign(d.style, css); d.innerHTML = html; o.append(d); return d; }, px = n => n + 'px';
  const lo = X.p2d(0), hi = X.p2d(w), a = Math.min(lo, hi), b = Math.max(lo, hi); if (v.at == null) { const s = C.S[0]; v.at = s.x[Math.round((s.x.length - 1) * .45)]; }
  const at = clamp(v.at, a, b), cx = X.d2p(at), step = 10 ** Math.floor(Math.log10((b - a) / 100)) || 1, rows = [];
  add('spl-cut', { left: px(x0 + cx), top: px(y0), height: px(h) });
  const dot = (y, ax, col) => { const A = ax === 'y2' && L.yaxis2 ? L.yaxis2 : Y, py = A.d2p(y); if (py >= 0 && py <= h) add('spl-pt', { left: px(x0 + cx), top: px(y0 + py), background: col }); };
  for (const s of C.S.slice(0, 6)) { if (v.hid?.includes(traceKey({ meta: { col: s.col, group: s.group } }))) continue; const m = s.o.marks === 'points' || type === 'points' ? null : PlotKit.valueAt(s, at), F = s.fit && !s.fit.bad && (s.o.fit?.ext || at >= s.fit.lo && at <= s.fit.hi) ? s.fit.f(C.xa.to(at)) : null; if (m) dot(m[0], s.axis, s.color); else if (F != null) dot(F, s.axis, s.color); if (m || F != null) rows.push(`<i style="background:${s.color}"></i>${esc(s.name)} <b>${m ? tidyNum(m[0]) + (m[1] ? ` ± ${+m[1].toPrecision(2)}` : '') : tidyNum(F)}</b> ${esc(s.unit)}${m && F != null ? `, fit <b>${tidyNum(F)}</b>` : m ? '' : ' (fit)'}`); }
  for (const d of gd.data) if (d.meta?.curve && d.showlegend && d.visible !== 'legendonly') { const y = d.x.length && at >= d.x[0] && at <= d.x.at(-1) ? PlotKit.valueAt({ x: d.x, y: d.y }, at) : null; if (y) { dot(y[0], d.yaxis === 'y2' ? 'y2' : 'y', d.line.color); rows.push(`<i style="background:${d.line.color}"></i>${d.name} <b>${tidyNum(y[0])}</b>`); } }
  if (rows.length) { const card = add('spl-vals', { fontSize: px(L.font.size) }, rows.join('<br>')), cw = card.offsetWidth, ch = card.offsetHeight, on = [];
    /* beside the line, where it covers the fewest readings */
    for (const s of C.S.slice(0, 6)) { const A = s.axis === 'y2' && L.yaxis2 ? L.yaxis2 : Y, n = Math.max(1, Math.floor(s.x.length / 300)); for (let i = 0; i < s.x.length; i += n) on.push([X.d2p(s.x[i]), A.d2p(s.y[i])]); }
    const g = gd.getBoundingClientRect(), z = g.width / gd.offsetWidth || 1, notes = [...gd.querySelectorAll('.infolayer .annotation .bg')].map(n => n.getBoundingClientRect()).map(n => [(n.left - g.left) / z - x0, (n.top - g.top) / z - y0, (n.right - g.left) / z - x0, (n.bottom - g.top) / z - y0]), over = (x, y) => notes.reduce((t, n) => t + Math.max(0, Math.min(x + cw, n[2]) - Math.max(x, n[0])) * Math.max(0, Math.min(y + ch, n[3]) - Math.max(y, n[1])), 0) / (cw * ch) * 1e3;
    const spots = [cx + 14 * k, cx - 14 * k - cw].flatMap((x, i) => [8 * k, h - ch - 8 * k, (h - ch) / 2, h * .26 - ch / 2, h * .74 - ch / 2].map(y => [x, y, (x < 0 || x + cw > w ? 1e6 : 0) + over(x, y) + i * .4 + on.filter(q => q[0] > x - 6 && q[0] < x + cw + 6 && q[1] > y - 6 && q[1] < y + ch + 6).length])), best = spots.reduce((m, q) => q[2] < m[2] ? q : m);
    card.style.left = px(x0 + clamp(best[0], -x0, w + 20 * k - cw)); card.style.top = px(y0 + best[1]); }
  const btn = add('spl-hand', { left: px(x0 + cx), top: px(L.height - 17 * k), fontSize: px(L.font.size) }, `${tidyNum(at)} ${esc(C.X?.unit || '')}`, 'button'); btn.type = 'button'; if (!moved) { btn.tabIndex = -1; return; } btn.setAttribute('aria-label', `Read at ${btn.textContent}. Arrow keys move it.`); if (had) btn.focus({ preventScroll: true });
  const logX = X.type === 'log', to = n => { v.at = logX ? +n.toPrecision(4) : +(Math.round(n / step) * step).toPrecision(8); reading(gd, C, v, type, moved); moved(); };
  btn.onpointerdown = e => { e.preventDefault(); e.stopPropagation(); const mv = m => { const q = gd.getBoundingClientRect(); to(X.p2d(clamp((m.clientX - q.left) * gd.offsetWidth / q.width - x0, 0, w))); }, up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); }; addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up); };
  btn.onkeydown = e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); to(logX ? X.p2d(clamp(cx + d * Math.max(3, w / 80), 0, w)) : at + d * step * 2); } };
}

/* ---- files, pasted cells and names */
function pickDataFiles(then) { const i = document.createElement('input'); i.type = 'file'; i.multiple = true; if (!window.Capacitor?.isNativePlatform?.()) i.accept = '.csv,.tsv,.txt,.dat,.asc,.prn,.xlsx,.xlsm';   /* Android greys out kinds it has no name for */ i.onchange = () => i.files.length && readBooks([...i.files]).then(b => b.length && then(b)); i.click(); }
async function readBooks(files) {
  const out = [], bad = []; for (const f of files) try { out.push({ name: f.name, from: 'file', ...(f.lastModified && { when: f.lastModified }), sheets: await PlotData.readFile(f.name, f) }); } catch (e) { bad.push(`${f.name}: ${e.message}`); }
  if (bad.length) toast(bad[0]); return out;
}
/* Cells copied from a spreadsheet: at least two rows and two columns, with numbers in them. */
function cellsIn(text) { if (!text || !/[\t,;]/.test(text) || !/\n./.test(text)) return null; const rows = PlotData.parseCsv(text), t = PlotData.tabulate(rows); return t.cols.length > 1 && t.n > 1 && t.cols.some(c => c.kind === 'num') && t.cols.filter(c => c.kind === 'num').length >= t.cols.length / 3 ? { name: 'Pasted cells', from: 'paste', sheets: [{ name: '', text: PlotData.toText(rows) }] } : null; }
function plotName(p) { const t = dataTable(deck.data?.[p.data], p.sheet), y = (p.cols || []).filter((n, i) => ['y', 'y2', 'z'].includes(p.roles[i])).slice(0, 2).join(', '); return p.name || y || (t ? sourceName(deck.data[p.data], p.sheet) : 'Plot'); }
function downloadData(p) { const d = deck.data?.[p.data], t = dataTable(d, p.sheet); if (!t) { toast('The data is still loading'); return; } const q = c => /[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c; download(sourceName(d, p.sheet) + '.csv', PlotData.toRows(PlotPrep.toText(t)).map(r => r.map(q).join(',')).join('\r\n'), 'text/csv'); }
