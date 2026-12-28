/* ------------------------------------------------------------------ Plotline's projects, as both apps see them
   A project holds data and the plots made from it. Plotline edits projects; Side quest shows their
   plots in its picker and keeps the ones on slides the same as in the project they came from.
   plotline.doc.<id>   one project: { id, title, data: {id: data set}, plots: [{ id, name, ...plot }] }
   plotline.index      [{ id, title, updated, example, plots: [{ id, name, type }] }], newest first
   A plot on a slide remembers where it came from: link = { doc, plot, v }, v being the version it copied. */
const PlotShelf = (() => {
  const KEY = 'plotline.doc.', INDEX = 'plotline.index', read = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (_) { return null; } };
  const list = () => { const a = read(INDEX); return Array.isArray(a) ? a.filter(x => x && typeof x.id === 'string') : []; };
  /* A project from a file or from storage, or an error that says what is wrong with it. */
  function check(d) {
    const word = x => typeof x === 'string' && /^[\w-]{1,80}$/.test(x);
    if (!d || typeof d !== 'object' || Array.isArray(d) || d.schemaKind !== 'plotline') throw Error('This is not a Plotline project'); if (d.schemaVersion !== 1) throw Error('This project needs a newer version of Plotline');
    if (!word(d.id) || !Array.isArray(d.plots) || !d.data || typeof d.data !== 'object' || Array.isArray(d.data)) throw Error('This project is damaged');
    for (const [id, x] of Object.entries(d.data)) if (!word(id) || !x || !Array.isArray(x.sheets) || x.sheets.some(s => !s || typeof s.name !== 'string' || !x.fileId && typeof s.text !== 'string') || x.fileId && !word(x.fileId) || x.prep && (typeof x.prep !== 'object' || Object.values(x.prep).some(a => !Array.isArray(a)))) throw Error('The data in this project is damaged');
    for (const x of Object.values(d.data)) if (x.link && (!Array.isArray(x.link.seen) || typeof x.link.sheet !== 'string' || !word(x.link.raw) || !word(x.link.from))) delete x.link;
    const seen = new Set(); for (const p of d.plots) { if (p?.over && !Array.isArray(p.over)) delete p.over; if (!p || !word(p.id) || seen.has(p.id) || !word(p.data) || !Array.isArray(p.roles) || !Array.isArray(p.cols)) throw Error('A plot in this project is damaged'); seen.add(p.id); for (const k of ['x', 'y', 'w', 'h']) if (!Number.isFinite(p[k])) Object.assign(p, { x: 96, y: 226, w: 1408, h: 610 }); p.opt ||= {}; p.errOf ||= {}; p.sheet ??= ''; p.type ||= 'line'; }
    d.title = String(d.title || 'Untitled').slice(0, 200); return d;
  }
  const load = id => { const d = read(KEY + id); if (!d) return null; try { return check(d); } catch (_) { return null; } };
  function save(d) { saveIndexed(KEY + d.id, d, INDEX, { id: d.id, title: d.title, updated: d.updated, ...(d.example && { example: true }), plots: d.plots.map(p => ({ id: p.id, name: nameOf(d, p), type: p.type })) }); }
  function remove(id) { localStorage.removeItem(KEY + id); localStorage.setItem(INDEX, JSON.stringify(list().filter(x => x.id !== id))); }
  /* What a plot is called when nobody has named it: its Y columns. */
  const nameOf = (d, p) => p.name || p.cols.filter((n, i) => ['y', 'y2', 'z'].includes(p.roles[i])).slice(0, 2).join(', ') || dataName(d.data[p.data]);
  const at = ref => { const [doc, plot] = String(ref || '').split(':'), d = load(doc), p = d?.plots.find(x => x.id === plot); return p ? { d, p } : null; };
  /* One plot with everything it needs to stand on its own: its tables, and the plots whose curves it borrows. */
  function copyOf(d, p) {
    const q = clone(p); delete q.on; if (q.curves) { q.curves = q.curves.flatMap(c => { const f = d.plots.find(x => x.id === c.pid); if (!f) return c.plot ? [c] : []; const { on, curves, steps, swap, over, ...own } = clone(f); return [{ ...c, plot: own }]; }); if (!q.curves.length) delete q.curves; }
    return { plot: q, data: Object.fromEntries([...new Set(plotDataIds(q, d.data))].filter(id => d.data[id]).map(id => { const { link, ...own } = clone(d.data[id]); return [id, own]; })) };
  }
  const OWN = ['x', 'y', 'w', 'h', 'z', 'id', 'link'], bare = p => Object.fromEntries(Object.entries(p).filter(([k]) => !OWN.includes(k)));
  const version = ({ plot, data }) => textHash(JSON.stringify([bare(plot), Object.values(data).map(({ auto, ...d }) => d)]));
  /* Every project's plots, for the lists to choose from. */
  function cards(q = '') {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean); return list().flatMap(x => { const d = load(x.id); return d ? d.plots.map(p => ({ d, p, name: nameOf(d, p), text: `${nameOf(d, p)} ${d.title} ${PlotKit.typeOf(p.type).name} ${p.cols.join(' ')}`.toLowerCase() })) : []; }).filter(c => words.every(w => c.text.includes(w)));
  }
  /* A picture of a plot that need not be in the open document. */
  function picture(d, p, look, tall) {
    p = { ...p, read: false, opt: { ...p.opt, facts: 'off' } };
    const q = plotParts({ ...p, x: 0, y: 0 }, {}, { data: id => d.data[id], plot: id => d.plots.find(x => x.id === id), look, fs: 12 }); if (q.wait) return `<img alt="" src="${BLANK}">`; if (q.why) return `<span class="pc-none">${esc(q.why)}</span>`;
    const w = 440, h = Math.round(w * (tall || p.h / p.w)), key = textHash(q.sig + w + 'x' + h), got = stills.get(key); if (got?.why) return `<span class="pc-none">${esc(got.why)}</span>`; if (!got) wantStill(key, () => ({ ...plotFigure(q, { size: [w, h] }), w, h, type: q.type })); return `<img alt="" draggable="false" src="${got?.url || BLANK}"${got ? '' : ` data-still="${key}"`}>`;
  }
  /* A big table kept beside the documents may be shared by a project and a slide. */
  const uses = fileId => { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^(plotline\.doc|sidequest\.deck)\./.test(k) && localStorage.getItem(k).includes(fileId)) return true; } return false; };
  const blank = title => ({ schemaKind: 'plotline', schemaVersion: 1, id: uid('g'), title, updated: Date.now(), current: null, data: {}, plots: [] });
  return { KEY, INDEX, OWN, list, load, save, remove, check, at, nameOf, copyOf, version, cards, picture, uses, blank };
})();
