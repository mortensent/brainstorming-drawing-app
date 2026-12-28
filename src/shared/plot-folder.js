/* ------------------------------------------------------------------ the data folder on the server
   CSV and Excel files in one folder on the server can be plotted from any device. The numbers are
   still copied into the presentation; when a file changes, its plots offer to refresh, or refresh by
   themselves if asked to. Without the server (an exported file, the tablet offline) this stays quiet.
   deck.data[id].files = [{ path, mtime }]   the folder files a data set was read from */
const PlotFolder = (() => {
  let files = null, folder = '', job = null;
  const url = p => '/api/data' + (p ? '/' + p.split('/').map(encodeURIComponent).join('/') : ''), served = hosted && !VIEWER;
  /* The files in the folder, newest first; null when there is no server to ask. */
  function list() {
    if (!served) return Promise.resolve(null);
    return job ||= fetch(url(), { cache: 'no-store' }).then(async r => { if (!r.ok || !/json/.test(r.headers.get('Content-Type') || '')) throw Error(); const j = await r.json(); files = j.files; folder = j.folder; return files; }).catch(() => files = null).finally(() => { job = null; });
  }
  async function open(path) {
    const r = await fetch(url(path), { cache: 'no-store' }); if (!r.ok) throw Error(r.status === 404 ? `${path} is not in the data folder any more` : 'The data folder did not answer');
    return { name: path.split('/').at(-1), path, sheets: await PlotData.readFile(path, await r.blob()), files: [{ path, mtime: +r.headers.get('X-Mtime') || 0 }] };
  }
  const entry = path => files?.find(f => f.path === path), newer = d => !!d?.files?.some(f => { const e = entry(f.path); return e && e.mtime !== f.mtime; });
  /* Reads a data set again. A set made of picked columns is put together again from its files. */
  async function read(d) {
    if (!d.parts) return open(d.files[0].path); const books = new Map(); for (const f of d.files) books.set(f.path, await open(f.path));
    const sheets = joinParts(d.parts, q => { const b = q.path ? books.get(q.path) : null; const text = b ? sheetIn(b.sheets, q.sheet)?.text : null; return text == null ? q.text != null ? tableFrom(q.text) : null : tableFrom(text); });
    return { sheets, files: [...books.values()].flatMap(b => b.files) };
  }
  async function refresh(ids, quiet) {
    const got = new Map(), bad = [], dropIds = [];
    for (const id of ids) {
      const d = deck.data?.[id]; if (!d?.files) continue;
      const sh = deck.scenes.flatMap(plotsOf).find(p => p.data === id)?.sheet || '';
      try { const n = await read(d); if (d.link) n.sheets = [sheetIn(n.sheets, d.link.sheet)]; const was = dataTable(d, sh), next = await packData({ ...d, fileId: undefined, ...n, name: d.name }); if (quiet && d.fileId && d.fileId !== next.fileId) dropIds.push(d.fileId); got.set(id, [next, was?.n, sh]); } catch (e) { bad.push(e.message); }
    }
    if (got.size) {
      const put = () => { for (const [id, [d]] of got) if (deck.data?.[id]) { if (!d.fileId) delete d.fileId; deck.data[id] = d; if (typeof Links !== 'undefined') Links.spread(id); } }; if (quiet) { put(); changed(PR.on); setTimeout(() => { for (const oldId of dropIds) if (!PlotShelf.uses(oldId)) { bigData.delete(oldId); FILES.mem.delete(oldId); vaultOp('delete', oldId).catch(() => {}); } }, 1000); } else mutate(put); if (PR.on) repaintPlots();
      const [id, [d, was, sh]] = [...got][0], t = dataTable(d, sh), lost = [...new Set(deck.scenes.flatMap(s => plotsOf(s).filter(p => got.has(p.data)).flatMap(p => { const q = dataTable(deck.data[p.data], p.sheet); return q ? bindPlot(p, q).missing : []; })))];
      if (!quiet || lost.length) toast(lost.length ? `Refreshed, but ${lost.slice(0, 3).join(', ')} ${lost.length > 1 ? 'are' : 'is'} no longer in the file` : got.size > 1 ? `Refreshed ${got.size} files` : `Refreshed ${dataName(d)}${t ? `: ${t.n.toLocaleString()} rows${was != null && was !== t.n ? `, was ${was.toLocaleString()}` : ''}` : ''}`);
    }
    if (bad.length) toast(bad[0]);
  }
  return { list, open, read, newer, refresh, entry, served, get files() { return files; }, get folder() { return folder; } };
})();

/* ---- columns picked from several sheets become one table laid out X Y ± X Y ±, so runs with
   different X values sit side by side. parts = [{ path | text, sheet, label, cols: [names] }], X first. */
function joinParts(parts, table) {
  const cols = [], many = parts.length > 1;
  for (const q of parts) { const t = table(q); if (!t) continue; const free = new Map(); t.cols.forEach(c => (free.get(c.name) || free.set(c.name, []).get(c.name)).push(c)); q.cols.forEach((n, i) => { const c = free.get(n)?.shift(); if (c) cols.push(i && many ? { ...c, name: `${c.name} ${q.label}` } : c); }); }
  return [{ name: '', text: PlotData.fromColumns(cols) }];
}

/* ------------------------------------------------------------------ recipes
   How a plot was set up, kept in this browser under a name: the columns it needs and their roles,
   the graph type, styling, fits and outlier rules. A file with the same headings gets the same plot. */
const Recipes = {
  all() { try { return JSON.parse(ls.get('sidequest.recipes') || '[]'); } catch (_) { return []; } },
  keep(list) { if (!ls.set('sidequest.recipes', JSON.stringify(list))) toast('This browser could not save the recipe (storage full?)'); },
  make(p, name) { const { type, cols, roles, errOf, read } = p, opt = clone(p.opt || {}); delete opt.box; return { id: uid('r'), name, type, cols, roles, errOf, opt, ...(read && { read }), at: Date.now() }; },
  save(p, name) { const list = this.all().filter(r => r.name !== name); list.unshift(this.make(p, name)); this.keep(list); },
  drop(id) { this.keep(this.all().filter(r => r.id !== id)); },
  needs: r => r.cols.filter((n, i) => r.roles[i] !== '-'),
  fits(r, t) { const free = t.cols.map(c => c.name); return this.needs(r).every(n => { const i = free.indexOf(n); if (i >= 0) free[i] = null; return i >= 0; }); },
  /* The recipe that uses the most of these columns, the latest first. */
  match(t) { return this.all().filter(r => this.fits(r, t)).sort((a, b) => this.needs(b).length - this.needs(a).length)[0] || null; },
  apply(p, r, t) { const b = bindPlot({ cols: r.cols, roles: r.roles, errOf: r.errOf, opt: clone(r.opt) }, t); Object.assign(p, { type: r.type, cols: t.cols.map(c => c.name), roles: b.roles, errOf: b.errOf, opt: b.opt, read: !!r.read }); },
};
