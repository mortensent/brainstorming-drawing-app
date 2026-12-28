/* ------------------------------------------------------------------ plots on slides
   A plot is an item on a slide, like a picture: s.c.plots holds its place, the graph type, what
   each column is, and its styling. The numbers live once in deck.data, so several plots share
   them and an exported file carries them. Small copies of a slide (map, strip, handout, the
   editor) show a still drawing; the slide being presented gets the live Plotly graph.
   The numbers themselves, and everything about drawing them, are in shared/plot-core.js. */
const PLOTLY_SRC = 'plotly/plotly.min.js';

/* ---- colours from the slide's theme */
const looks = new Map();
/* The theme's two accents lead, then the standard colours that are not close to one already in use. */
function plotLook() {
  const key = deck.theme + '|' + brandStyle(); if (looks.has(key)) return looks.get(key);
  const el = document.createElement('div'); el.className = `slide th-${deck.theme}`; el.style.cssText = brandStyle() + ';display:none'; document.body.append(el);
  const css = getComputedStyle(el), v = n => css.getPropertyValue('--s-' + n).trim(), bg = rgbOf(v('bg')), ink = rgbOf(v('ink')), over = c => { const q = rgbOf(c); return mixRgb(bg, q, q[3]); }, th = okLab(v('bg'))[0] < .55 ? 'dark' : 'light';
  const base = PlotKit.look(th), hues = []; for (const c of [over(v('accent')), over(v('accent2')), ...base.hues]) if (hues.length < 8 && hues.every(h => apart(h, c) > .11) && Math.abs(okLab(c)[0] - okLab(over(v('bg')))[0]) > .16 && (apart(c, over(v('ink'))) > .1 || c === over(v('accent')))) hues.push(c);
  const a = rgbOf(over(v('accent'))), end = th === 'dark' ? [255, 255, 255] : [0, 0, 0];
  const L = PlotKit.look(th, { key, hues, ramp: [mixRgb(bg, a, .1), mixRgb(bg, a, .5), mixRgb(a, a, 0), mixRgb(a, end, .38), mixRgb(a, end, .72)], ink: over(v('ink')), mu: over(v('muted')), grid: mixRgb(bg, ink, .13), axis: mixRgb(bg, ink, .38), sf: over(v('box')), bg: over(v('bg')), off: mixRgb(bg, ink, .45) }); el.remove();
  if (looks.size > 30) looks.clear(); looks.set(key, L); return L;
}

/* A data file has arrived: draw what was waiting for it. */
function plotsArrived() { if (!deck) return; plotlinePicker.paint?.(); if (PR.on) { for (const r of livePlots.values()) drawLive(r); } if (Plotter.on) Plotter.arrived(); else if (!PR.on) render(); }

/* What the small pictures of a slide depend on besides the slide itself: the numbers, and plots that lend a curve. */
const dataStamp = id => { const d = deck.data?.[id]; return !d ? '' : d.fn ? textHash(JSON.stringify([d.fn, d.prep || 0])) : d.fileId ? d.fileId + Array.isArray(bigData.get(d.fileId)) + (d.prep ? textHash(JSON.stringify(d.prep)) : '') : d.sheets.map(q => textHash(q.text)).join() + (d.prep ? textHash(JSON.stringify(d.prep)) : ''); };
function plotStamp(s) { return plotsOf(s).map(p => [...plotDataIds(p).map(dataStamp), ...(p.curves || []).map(c => { const f = findPlot(c.pid, c.sid); return f ? JSON.stringify([f.roles, f.opt, f.sheet]) + dataStamp(f.data) : ''; })].join()).join('|'); }

/* ---- the item on the slide */
const chipRow = (kind, list, on) => `<span class="spl-seg" role="group">${list.map((n, i) => `<button type="button" tabindex="-1" data-${kind}="${i}" aria-pressed="${i === on}">${esc(n)}</button>`).join('')}</span>`;
function plotBarHTML(p, v = {}) { return !plotBar(p) ? '' : `<div class="spl-bar">${p.swap?.length ? chipRow('psrc', plotSources(p).map(x => x.name || sourceName(deck.data?.[x.d], x.s)), v.src || 0) : ''}${p.steps?.length ? chipRow('pstep', stepNames(p), v.step || 0) : ''}</div>`; }
function plotInner(p) {
  const q = plotParts(p), [w, h] = plotSize(p), msg = (t, x = '') => `<div class="spl-in"${x}><img alt="" draggable="false"${lastStill.has(p.id) && x ? ` src="${lastStill.get(p.id)}"` : ' hidden'}><span class="spl-msg">${esc(t)}</span></div>`;
  if (q.wait) return msg('Reading the data…'); if (q.why) return msg(q.why);
  const key = textHash(q.sig + w + 'x' + h), got = stills.get(key); if (got?.url) { lastStill.set(p.id, got.url); return `<div class="spl-in"><img src="${got.url}" alt="${esc(got.alt)}" draggable="false"><span class="spl-msg"></span></div>`; }
  if (got) return msg(got.why); if (edDrag?.type !== 'presize') wantStill(key, () => ({ ...plotFigure(q), w, h, type: q.type })); return msg(lastStill.has(p.id) ? '' : 'Drawing the plot…', ` data-still="${key}"`);
}
function plotHTML(s, p, opt = {}) {
  const sel = opt.edit && st.edSel === 'p:' + p.id, d = deck.data?.[p.data];
  const src = sourceText(p);
  return `<div class="splot${p.z === 'back' ? ' back' : ''}${sel ? ' sel' : ''}${src ? ' has-src' : ''}" data-mid="p:${p.id}" data-pid="${p.id}" data-psid="${s.id}" style="left:${p.x}px;top:${p.y}px;width:${p.w}px;height:${p.h}px">${plotInner(p)}${src ? `<div class="spl-src" title="${esc(src)}">${esc(src)}</div>` : ''}${plotBarHTML(p, opt.present ? PV.get(s.id + '/' + p.id) : {})}${opt.edit && !VIEWER ? `${PlotFolder.newer(d) ? '<button type="button" class="spl-new" data-plot-refresh>The file has changed. Refresh</button>' : ''}<div class="ihandle" title="Drag to resize"></div>` : ''}</div>`;
}
const plotsHTML = (s, front, opt) => plotsOf(s).filter(p => (p.z === 'back') !== front).map(p => plotHTML(s, p, opt)).join('');
const plotPlaceholder = edit => `<div class="splot-none"${edit ? ' data-plot-add' : ''}>${edit ? '<b>Add a plot</b><span>Drop a CSV or Excel file here, paste cells, or click to choose data</span>' : ''}</div>`;

/* ---- live plots, while presenting. PV is what the presenter has done to each: sheet, step, zoom, hidden lines, reading. */
const PV = new Map(), livePlots = new Map(), pvKey = (s, p) => s.id + '/' + p.id, viewOf = (s, p) => PV.get(pvKey(s, p)) || PV.set(pvKey(s, p), {}).get(pvKey(s, p));
const forgetViews = sid => { for (const k of [...PV.keys()]) if (k.startsWith(sid + '/')) PV.delete(k); kindLeft(sid); };

function mountPlots() {
  for (const [k, r] of livePlots) if (!r.gd.isConnected) { window.Plotly?.purge(r.gd); livePlots.delete(k); }
  const slide = pbox?.querySelector(':scope > .slide:last-of-type'), s = slide && S(slide.dataset.sid); if (!s || !PR.on) return;
  for (const p of plotsOf(s)) { const el = slide.querySelector(`[data-pid="${CSS.escape(p.id)}"]`), k = pvKey(s, p); if (!el || livePlots.get(k)?.gd.isConnected) continue; const gd = document.createElement('div'); gd.className = 'spl-live'; el.querySelector('.spl-in').append(gd); const r = { k, s, p, el, gd, v: viewOf(s, p) }; livePlots.set(k, r); drawLive(r); }
}
async function drawLive(r) {
  const q = plotParts(r.p, r.v), [w, h] = plotSize(r.p); if (q.wait || q.why) return; r.sig = q.sig + (r.v.src || 0);
  try { const n = r.v.src || 0, fn = deck.data?.[plotSources(r.p)[n]?.d]?.fn, hold = fn && !r.v.r && r.hold?.[n], got = await drawPlot(r.gd, q, hold ? { ...r.v, r: hold } : r.v, { w, h, config: AUDIENCE ? { staticPlot: false, displayModeBar: false } : {} }); if (!r.gd.isConnected || got.why) return; r.C = got.C; r.start ||= {}; if (fn && !r.v.r) await holdAxes(r, n); r.start[n] ||= r.v.r || r.v.cam ? null : frameOf(r.gd); if (!r.hooked) hookLive(r); r.el.classList.add('live'); readingOn(r); }
  catch (e) { console.warn('plot', e); }
}
/* A curve from a formula moves when a value does, so its axes stay where they are. They only grow, when the curve would leave them. */
async function holdAxes(r, n) {
  const L = r.gd._fullLayout, H = (r.hold ||= {})[n]; if (L.scene) return; if (!H) { r.hold[n] = frameOf(r.gd).r; return; } const grown = {};
  for (const [a, [lo, hi]] of Object.entries(H)) {
    const ax = L[a], log = ax?.type === 'log'; if (!ax || !log && ax.type !== 'linear' || lo > hi) continue; let p = Infinity, q = -Infinity; for (const d of r.gd.data) if (d.visible !== 'legendonly' && (d[a[0] + 'axis'] || a[0]) === ax._id) for (let v of d[a[0]] || []) if (typeof v === 'number' && Number.isFinite(v) && (!log || v > 0)) { if (log) v = Math.log10(v); if (v < p) p = v; if (v > q) q = v; }
    const pad = a[0] === 'x' ? 0 : .06 * Math.max(q - p, 0), to = [p < lo ? p - pad : lo, q > hi ? q + pad : hi]; if (to[0] !== lo || to[1] !== hi) grown[a] = to;
  }
  if (!Object.keys(grown).length) return; Object.assign(H, grown); r.start[n] = { r: structuredClone(H) }; r.gd.quiet = true; await window.Plotly.relayout(r.gd, Object.fromEntries(Object.entries(grown).map(([a, v]) => [a + '.range', v]))); r.gd.quiet = false;
}
function hookLive(r) {
  r.hooked = true; const { gd } = r;
  gd.on('plotly_relayout', e => { if (gd.quiet || AUDIENCE) return; const keys = Object.keys(e).join(); if (!/range|camera/.test(keys)) return; const f = frameOf(gd), first = r.start?.[r.v.src || 0]; if (/autorange/.test(keys) || first && sameFrame(f, first)) { delete r.v.r; delete r.v.cam; } else Object.assign(r.v, f); if (gd.long) { clearTimeout(r.finer); r.finer = setTimeout(() => gd.isConnected && drawLive(r), 140); } sendPlot(r); });
  gd.on('plotly_afterplot', () => readingOn(r)); keyClicks(gd, hid => { r.v.hid = hid; sendPlot(r); });
  if (!AUDIENCE) { gd.on('plotly_hover', e => sendPlot(r, e.points.map(p => ({ curveNumber: p.curveNumber, pointNumber: p.pointNumber })))); gd.on('plotly_unhover', () => sendPlot(r, [])); }
}

async function plotTo(s, p, change, ms) {
  const v = viewOf(s, p), was = v.src || 0; for (const k of ['r', 'cam', 'hid']) if (change.step != null) delete v[k]; Object.assign(v, change); const r = livePlots.get(pvKey(s, p)); if (!r) return;
  r.el.querySelectorAll('[data-psrc]').forEach((b, i) => b.setAttribute('aria-pressed', i === (v.src || 0))); r.el.querySelectorAll('[data-pstep]').forEach((b, i) => b.setAttribute('aria-pressed', i === (v.step || 0)));
  if ((v.src || 0) !== was) await drawLive(r); await showView(r.gd, r.start?.[v.src || 0] || r.start?.[was], v, ms); if (gdLong(r)) drawLive(r); readingOn(r);
}
const gdLong = r => r.gd.long && r.v.r;
function stepTo(s, p, i) { const x = p.steps[i - 1]; const to = { step: i, src: x?.src ?? viewOf(s, p).src ?? 0, ...(x?.r && { r: structuredClone(x.r) }), ...(x?.cam && { cam: structuredClone(x.cam) }), ...(x?.hid && { hid: [...x.hid] }), ...(x?.at != null && { at: x.at }) }; plotTo(s, p, to); sendPlot({ k: pvKey(s, p), v: viewOf(s, p) }); syncBack(); }
/* → walks through a plot's steps before it leaves the slide, and ← walks back. */
function plotStep(dir) {
  const s = S(PR.id); if (AUDIENCE || PR.busy || !s) return false; const list = plotsOf(s).filter(p => p.steps?.length); if (dir < 0) list.reverse();
  for (const p of list) { const at = viewOf(s, p).step || 0; if (dir > 0 ? at < p.steps.length : at > 0) { stepTo(s, p, at + dir); return true; } } return false;
}
const plotStepped = () => plotsOf(S(PR.id)).some(p => p.steps?.length && (PV.get(PR.id + '/' + p.id)?.step || 0) > 0);
const syncBack = () => { if (!AUDIENCE && $('#prevMeeting')) $('#prevMeeting').disabled = !PR.hist.length && !PR.buildStep && !plotStepped() && !kindStepped(); };
presentEl.addEventListener('click', e => {
  const b = e.target.closest('.spl-bar button'), el = b?.closest('.splot'); if (!b || AUDIENCE) return; e.stopPropagation(); const s = S(el.dataset.psid), p = plotById(s, el.dataset.pid); if (!p || PR.busy) return;
  if (b.dataset.pstep) stepTo(s, p, +b.dataset.pstep); else { plotTo(s, p, { src: +b.dataset.psrc }); sendPlot({ k: pvKey(s, p), v: viewOf(s, p) }); }
}, true);
/* A shared value changed: plots that use it are drawn again. */
function repaintPlots() { for (const r of livePlots.values()) { if (!r.gd.isConnected) continue; const q = plotParts(r.p, r.v); if (q.sig && q.sig + (r.v.src || 0) !== r.sig) drawLive(r); } }

/* ---- the audience window shows the same view */
let plotMail = new Map();
function sendPlot(r, hover) { if (AUDIENCE || !bc) return; if (!plotMail.size) requestAnimationFrame(() => { for (const [k, m] of plotMail) bc.postMessage({ t: 'plot', k, v: structuredClone(m.v), h: m.h }); plotMail = new Map(); }); plotMail.set(r.k, { v: r.v, h: hover ?? plotMail.get(r.k)?.h }); }
const sendPlots = () => { for (const [k, v] of PV) if (k.startsWith(PR.id + '/')) sendPlot({ k, v }); };
async function receivePlot(m) {
  const r = livePlots.get(m.k), was = PV.get(m.k) || {}, v = m.v; if (!r) { PV.set(m.k, v); return; }
  const src = (was.src || 0) !== (v.src || 0), moved = JSON.stringify([was.r, was.cam, was.hid]) !== JSON.stringify([v.r, v.cam, v.hid]), step = (was.step || 0) !== (v.step || 0); for (const k of Object.keys(was)) delete was[k]; Object.assign(was, v); PV.set(m.k, was); r.v = was;
  r.el.querySelectorAll('[data-psrc]').forEach((b, i) => b.setAttribute('aria-pressed', i === (v.src || 0))); r.el.querySelectorAll('[data-pstep]').forEach((b, i) => b.setAttribute('aria-pressed', i === (v.step || 0)));
  if (src) await drawLive(r); else if (moved) await showView(r.gd, r.start?.[v.src || 0], v, step ? 650 : 0); readingOn(r);
  if (m.h) try { m.h.length ? window.Plotly.Fx.hover(r.gd, m.h) : window.Plotly.Fx.unhover(r.gd); } catch (_) { /* the point is outside this window's view */ }
}

const readingOn = r => { if (r.p.read && r.C) { readLine(r); linkReading(r); } };

/* ---- plots whose file in the data folder has changed offer to refresh, or do so by themselves */
const plotFolderCheck = () => {
  const { newer, list, refresh, entry, served } = PlotFolder, told = new Set();
  const usedIds = () => { const used = new Set(); for (const s of deck.scenes) for (const p of plotsOf(s)) for (const w of plotSources(p)) used.add(w.d); return [...used].filter(id => deck.data?.[id]?.files); };
  async function check() {
    if (!served || document.hidden || !deck || AUDIENCE || Plotter.on || PR.busy) return; const ids = usedIds(); if (!ids.length) return; const had = ids.filter(id => newer(deck.data[id])).length; if (!(await list())) return;
    const stale = ids.filter(id => newer(deck.data[id])), auto = stale.filter(id => deck.data[id].auto); if (auto.length) await refresh(auto, true); if (PR.on) return;
    const ask = stale.filter(id => !deck.data[id].auto); if (ask.length !== had && st.view === 'scene' && !edDrag && !typingNow()) renderEditor();
    const fresh = ask.filter(id => deck.data[id].files.some(f => { const e = entry(f.path), k = f.path + e?.mtime; return e && e.mtime !== f.mtime && !told.has(k) && told.add(k); })); if (fresh.length) toastAct(fresh.length > 1 ? `${fresh.length} data files have changed` : `${dataName(deck.data[fresh[0]])} has changed in the data folder`, 'Refresh', () => refresh(ask));
  }
  if (served) { setInterval(check, 15000); setTimeout(check, 1500); document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); }); }
  Object.assign(PlotFolder, { check, usedIds });
};
