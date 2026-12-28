/* ------------------------------------------------------------------ all plots
   Every plot in every project, as pictures, with finished examples to start from. It is also the way
   from here into a presentation. */
const Gallery = (() => {
  const el = $('#gallery'), body = $('#gal-body'), find = $('#gal-find'); let on = false;
  const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); };
  const get = id => id.startsWith('ex-') ? PlotExamples.list().find(d => d.id === id) : PlotShelf.load(id);
  function block(d, words) {
    const own = !d.id.startsWith('ex-'), hit = p => { const x = `${PlotShelf.nameOf(d, p)} ${PlotKit.typeOf(p.type).name} ${p.cols.join(' ')}`.toLowerCase(), all = (d.title + ' ' + (d.about || '')).toLowerCase(); return words.every(w => x.includes(w) || all.includes(w)); }, plots = d.plots.filter(hit); if (words.length && !plots.length) return '';
    return `<section class="g-doc" data-doc="${esc(d.id)}"><header><button type="button" class="g-name" data-open="${esc(d.id)}">${esc(d.title)}</button><small>${own ? ago(d.updated) : esc(d.about || '')}${d.id === doc?.id ? ', open now' : ''}</small><button type="button" class="g-more" data-more="${esc(d.id)}" aria-label="More for ${esc(d.title)}" aria-haspopup="menu">⋯</button></header>
      <div class="g-cards">${plots.map(p => `<div class="g-card" data-plot="${esc(p.id)}"><button type="button" class="g-pic" data-open="${esc(d.id)}" data-p="${esc(p.id)}" style="background:${plotLook().bg}">${PlotShelf.picture(d, p)}</button><div><b>${esc(PlotShelf.nameOf(d, p))}</b><small>${esc(PlotKit.typeOf(p.type).name)}</small><button type="button" class="g-more" data-more="${esc(d.id)}" data-p="${esc(p.id)}" aria-label="More for ${esc(PlotShelf.nameOf(d, p))}" aria-haspopup="menu">⋯</button></div></div>`).join('') || '<p>No plots in it yet.</p>'}</div></section>`;
  }
  function paint() {
    if (!on) return; const words = find.value.toLowerCase().split(/\s+/).filter(Boolean), top = body.scrollTop, all = PlotShelf.list().map(x => PlotShelf.load(x.id)).filter(Boolean), mine = all.filter(d => !d.example).map(d => block(d, words)).join(''), kept = [...all.filter(d => d.example), ...PlotExamples.list()].map(d => block(d, words)).join('');
    body.innerHTML = (mine ? `<h2>Your plots</h2><div class="g-docs">${mine}</div>` : !words.length ? '<div class="g-hello"><h2>Data in, plots out</h2><p>Open a CSV or Excel file, paste cells, or start from an example below. Change the numbers as you like: the file you opened stays as it was, and every change can be edited later.</p></div>' : '') + (kept ? `<h2>Examples</h2><div class="g-docs">${kept}</div>` : '') || '<p class="g-none">Nothing matches.</p>'; body.scrollTop = top;
  }
  function open() { on = true; if (doc) saveNow(); el.hidden = false; $('#work').inert = $('#bar').inert = true; paint(); $('#gal-close').hidden = !doc; if (matchMedia('(pointer:fine)').matches) find.focus({ preventScroll: true }); }
  function close() { if (!on) return false; on = false; el.hidden = true; $('#work').inert = $('#bar').inert = false; body.innerHTML = ''; return true; }
  const go = (id, p) => { const d = get(id); if (!d) { toast('That project is not here any more'); paint(); return; } if (id === doc?.id) { close(); if (p && doc.plots.some(q => q.id === p)) showPlot(p); return; } id.startsWith('ex-') || d.example ? openExample(d, p) : openProject(d, p); };
  function drop(id) {
    const raw = ls.get(PlotShelf.KEY + id), d = get(id), was = doc?.id === id; if (!d) return; if (was) { saveNow(); doc = null; dirty = false; } PlotShelf.remove(id); if (was) { ls.del('plotline.current'); openProject(PlotShelf.blank('Untitled project')); open(); } paint();
    toastAct(`Deleted “${d.title}”`, 'Bring it back', () => { try { PlotShelf.save(d); if (raw) ls.set(PlotShelf.KEY + id, raw); } catch (e) { toast(e.message); } paint(); });
  }
  function menu(at, id, p) {
    const d = get(id); if (!d) return; const ex = id.startsWith('ex-'), plot = d.plots.find(q => q.id === p);
    menuOn(at, plot ? [{ h: PlotShelf.nameOf(d, plot) }, { label: 'Open', fn: () => go(id, p) }, { label: 'Add to a presentation…', fn: () => { const q = ex ? openExample(d, p) : d; const n = ex ? q.current : p; if (ex) { touch(); } addMenu(ex ? $('#share') : at, q.id, n); } }, { label: 'Copy plot', d: 'paste in Side quest', fn: () => { copyPlot(d, plot); } }]
      : [{ h: d.title }, { label: ex ? 'Open a copy' : 'Open', fn: () => go(id) }, !ex && { label: 'Duplicate', fn: () => { PlotShelf.save(copyProject(d, freeName(d.title + ' (copy)'))); paint(); } }, !ex && (d.example ? { label: 'Move back to your plots', fn: () => { delete d.example; PlotShelf.save(d); paint(); } } : { label: 'Keep a copy as an example', d: 'opens as a copy', fn: () => { keepExample(d); paint(); } }), !ex && { label: 'Download a backup', fn: () => backup(d) }, !ex && { sep: true }, !ex && { label: 'Delete', fn: () => drop(id) }]);
  }
  find.oninput = paint; $('#gal-close').onclick = close; $('#gal-new').onclick = () => blankProject(); $('#gal-open').onclick = () => pickDataFiles(b => { blankProject(); takeBooks(b); });
  body.addEventListener('click', e => { const m = e.target.closest('[data-more]'), b = e.target.closest('[data-open]'); if (m) menu(m, m.dataset.more, m.dataset.p); else if (b) go(b.dataset.open, b.dataset.p); });
  body.addEventListener('contextmenu', e => { const c = e.target.closest('.g-card,.g-doc'); if (!c) return; e.preventDefault(); menu({ x: e.clientX, y: e.clientY }, c.closest('.g-doc').dataset.doc, c.dataset.plot); });
  return { open, close, paint, drop, go, get on() { return on; } };
})();
