/* ------------------------------------------------------------------ plots that come from Plotline
   A plot put on a slide from a Plotline project stays the same as the one there: p.link says which
   plot it is and which version was copied. Where it sits on the slide, and its size, belong to the
   slide. Everything it needs is copied into the presentation, so it presents and exports without Plotline. */
const plotlineOf = p => p?.link && !VIEWER && !AUDIENCE ? PlotShelf.at(p.link.doc + ':' + p.link.plot) : null;
const fromShelf = (d, p) => { const c = PlotShelf.copyOf(d, p); return { ...c, link: { doc: d.id, plot: p.id, v: PlotShelf.version(c), at: d.updated } }; };

function putFromShelf(ref, s) {
  const at = PlotShelf.at(ref); if (!at || !s) { toast('That plot is not in Plotline any more'); return; } const c = fromShelf(at.d, at.p);
  mutate(() => {
    const list = s.c.plots ??= [], share = shareSpace(s), spot = share ? share[list.length] : plotSpace(s), p = { ...c.plot, x: spot.x, y: spot.y, w: spot.w, h: spot.h, link: c.link }; if (list.some(q => q.id === p.id)) p.id = uid('p'); delete p.z;
    if (share) list.forEach((x, k) => Object.assign(x, share[k])); Object.assign(deck.data ??= {}, c.data); list.push(p); st.sel = s.id; st.view = 'scene'; st.edSel = 'p:' + p.id;
  });
}
/* Copies of plots that have since changed in Plotline are brought up to date. */
function syncPlotline(quiet) {
  if (VIEWER || AUDIENCE || !deck) return; const seen = new Map(), todo = [];
  for (const s of deck.scenes) for (const p of plotsOf(s)) { const at = plotlineOf(p); if (!at || at.d.updated < p.link.at) continue; /* a presentation from another device can carry a newer plot */ const k = at.d.id + ':' + at.p.id, c = seen.get(k) || seen.set(k, fromShelf(at.d, at.p)).get(k); if (c.link.v !== p.link.v) todo.push([s, p, c]); }
  if (!todo.length) return; const put = () => { for (const [s, p, c] of todo) { const q = plotById(S(s.id), p.id); if (!q) continue; for (const k of Object.keys(q)) if (!PlotShelf.OWN.includes(k)) delete q[k]; Object.assign(q, Object.fromEntries(Object.entries(clone(c.plot)).filter(([k]) => !PlotShelf.OWN.includes(k))), { link: { ...c.link } }); Object.assign(deck.data ??= {}, clone(c.data)); } };
  if (quiet) { put(); changed(); } else mutate(put); toast(todo.length > 1 ? `${todo.length} plots updated from Plotline` : `The plot on slide ${slideNum(todo[0][0])} is updated from Plotline`);
}
let plotlineWait = 0;
addEventListener('storage', e => { if (!e.key?.startsWith(PlotShelf.KEY) || !e.newValue) return; clearTimeout(plotlineWait); const go = () => { if (PR.on || Plotter.on || edDrag || typingNow()) plotlineWait = setTimeout(go, 1200); else syncPlotline(); }; plotlineWait = setTimeout(go, 60); });

function openPlotline(query = '') {
  if (!flushDeck()) return; const url = appPage('../plotline/') + query; if (nativeApp) { location.href = url; return; } if (!window.open(url, 'plotline')) location.href = url;
}
const showInPlotline = (s, link) => openPlotline(`?plot=${encodeURIComponent(link.doc + ':' + link.plot)}&from=${encodeURIComponent(deck.id + ':' + s.id)}`);
/* A plot made on a slide moves to Plotline, as a project of its own, and the slide keeps following it. */
function toPlotline(s, p) {
  const q = clone(p), to = new Map(), d = PlotShelf.blank(plotName(p)); delete q.link; delete q.z; q.curves = (q.curves || []).flatMap(c => { const f = findPlot(c.pid, c.sid) || c.plot; if (!f) return []; const { curves, steps, swap, over, link, ...own } = clone(f); return [{ ...c, plot: own }]; }); if (!q.curves.length) delete q.curves;
  for (const id of new Set(plotDataIds(q))) if (deck.data?.[id]) { const n = uid('d'); to.set(id, n); d.data[n] = { ...clone(deck.data[id]), id: n }; } for (const x of Object.values(d.data)) moveRefs(x, to); moveData([q], to); q.name = plotName(p); d.plots = [q]; d.current = q.id;
  try { PlotShelf.save(d); } catch (e) { toast('Not moved to Plotline. ' + e.message); return; } const link = { doc: d.id, plot: q.id, v: '' };
  mutate(() => { plotById(S(s.id), p.id).link = link; }); syncPlotline(true); showInPlotline(s, link);
}
/* The slide's own copy again, with its own data, so other slides do not change with it. */
function unlinkPlot(s, p, then) {
  mutate(() => { const q = plotById(S(s.id), p.id), to = new Map(); delete q.link; for (const id of new Set(plotDataIds(q))) if (deck.data?.[id]) { const n = uid('d'); to.set(id, n); deck.data[n] = { ...clone(deck.data[id]), id: n }; } for (const n of to.values()) moveRefs(deck.data[n], to); moveData([q], to); }); then?.(plotById(S(s.id), p.id));
}
const plotlineItems = (s, p) => plotlineOf(p)
  ? [{ label: 'Edit in Plotline', d: 'double-click', fn: () => showInPlotline(s, p.link) }, { label: 'Edit only on this slide…', d: 'stops following it', fn: () => unlinkPlot(s, p, q => Plotter.open(S(s.id), q)) }]
  : [{ label: 'Edit plot…', d: 'double-click', fn: () => editPlot(s, p) }, { label: 'Replace the data…', d: 'another file, same plot', fn: () => replaceData(s, p) }, { label: 'Move to Plotline', d: 'to reuse and work on', fn: () => toPlotline(s, p) }];

/* Every plot in Plotline, in the colours of this presentation. */
function plotlinePicker(at) {
  const s = slideOf(), p = UI.open(at, '<div class="pk-top"><input class="ui-search" data-focus placeholder="Search your plots" aria-label="Search your plots" autocomplete="off"><button type="button" data-open>Open Plotline</button></div><div class="pk-list"></div>', { width: 620, label: 'Plots from Plotline', cls: 'pk-pop' }); if (!p) return; if (!s) { UI.close(); toast('Select a slide first'); return; }
  const input = p.querySelector('input'), list = p.querySelector('.pk-list'), paint = () => { const c = PlotShelf.cards(input.value); list.innerHTML = c.slice(0, 60).map(({ d, p, name }) => `<button type="button" data-ref="${esc(d.id + ':' + p.id)}"><span class="pk-pic" style="background:${plotLook().bg}">${PlotShelf.picture(d, p)}</span><b>${esc(name)}</b><small>${esc(d.title)}</small></button>`).join('') || `<p class="ui-none">${input.value ? 'No plot has that name.' : 'No plots yet. Make them in Plotline and they appear here.'}</p>`; UI.place(); };
  input.oninput = paint; paint(); plotlinePicker.paint = () => p.isConnected && paint(); p.onclick = e => { const b = e.target.closest('button'); if (!b) return; UI.close(); if (b.dataset.ref) putFromShelf(b.dataset.ref, s); else openPlotline(); };
}

/* Plotline's "Add to presentation" opens the presentation with the plot to add in the address, unless
   it is open in a tab already: then the plot is sent there. */
function takePlot(ref, onto) {
  const at = PlotShelf.at(ref); if (!at) { toast('That plot is not in Plotline any more'); return; } if (S(onto)) { putFromShelf(ref, S(onto)); return; }
  const c = fromShelf(at.d, at.p), last = A.T[A.T.length - 1], n = blankScene('chart', { title: PlotShelf.nameOf(at.d, at.p), plots: [{ ...c.plot, ...PLOT_FULL, link: c.link }] });
  mutate(() => { Object.assign(deck.data ??= {}, c.data); insertAfter(last, n); st.sel = n.id; st.view = 'scene'; st.edSel = 'p:' + n.c.plots[0].id; }); toast('Added as a new slide at the end');
}
function plotFromAddress() {
  const ref = QS.get('addplot'); if (!ref || VIEWER || AUDIENCE || EMB) return; const url = new URL(location.href); for (const k of ['addplot', 'onto', 'presentation', 'scene']) url.searchParams.delete(k); history.replaceState(null, '', url);
  if (QS.get('presentation') === 'new') loadDeck(blankDeck()); takePlot(ref, QS.get('onto'));
}
addEventListener('storage', e => { if (e.key !== 'plotline.send' || !e.newValue || VIEWER || AUDIENCE || !deck || PR.on || Plotter.on) return; let m; try { m = JSON.parse(e.newValue); } catch (_) { return; } if (m.deck !== deck.id) return; ls.set('plotline.sent', m.n); takePlot(m.ref, m.onto); flushDeck(); });
