/* ------------------------------------------------------------------ the plot editor
   Files, the sheet with a role on every heading, the plot as it will look on a slide, and a strip of
   graph types drawn from the same data. In Side quest it is a window over the slide: it works on a copy
   of the plot, and Done puts it on the slide as one step that can be undone. In Plotline it is the page
   itself: `host` keeps the project, draws the table and adds its own tools, and every change is kept. */
const Plotter = (() => {
  const { num, ROLE, ERR, guess } = PlotData, { TYPES, typeOf, bestType, tint, canFit, canMark, canRead } = PlotKit, { MODELS, fmt, pm } = PlotFit;
  const el = document.createElement('section'); el.id = 'plotter'; el.hidden = true; el.tabIndex = -1; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Plot editor'); document.body.append(el);
  const q$ = (s, r = el) => r.querySelector(s), q$$ = (s, r = el) => [...r.querySelectorAll(s)], plural = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? '' : 's'}`, nf = v => PlotFit.fmt(v, 4), phone = () => innerWidth < 860;
  const SHORT = ['doubley', 'line', 'points', 'both', 'band', 'heat', 'contour', 'surface', 'polar', 'box', 'bars', 'hbar', 'panels', 'combo', 'violin', 'hist', 'strip', 'pareto', 'donut', 'fall', 'stack', 'step', 'cumul', 'bubble', 'pts3', 'area', 'smooth', 'density', 'splom', 'sbar', 'tree', 'sankey', 'smith', 'line3', 'parco', 'table'];
  const HOW = { file: 'Opened now', paste: 'Opened now', folder: 'Data folder', deck: 'In this presentation', example: 'Examples' };
  let P = null, scene = null, orig = null, sized = null, rs = 0, books = [], v = {}, past = [], future = [], u = {}, gd = null, C = null, parts = null, turn = 0, job = Promise.resolve(), popPaint = null, last = null, serial = 0, start = null, noteFn = null, host = null, held = false;
  const book = key => books.find(b => b.key === key), look = { data: id => book(id)?.d, plot: id => id === P?.id ? P : null }, T = () => { const t = P?.data && dataTable(book(P.data)?.d, P.sheet); return t?.cols.length ? t : null; };
  const seg = (name, list, val, x = '') => `<span class="seg" role="group" data-seg="${name}"${x}>${list.map(([k, n]) => `<button type="button" data-v="${k}" aria-pressed="${String(val) === String(k)}">${n}</button>`).join('')}</span>`;

  /* ---- opening and closing */
  function addBook(b, group) { if (host) { const id = host.add(b, group); shelve(); return book(id); } const have = b.path && books.find(x => x.path === b.path && x.d); const k = have || { key: 'n' + ++serial, group, name: b.name, path: b.path }; k.d = { id: k.key, name: b.name, from: b.from || group, sheets: b.sheets, ...(b.when && { when: b.when }), ...(b.files && { files: b.files }), ...(b.parts && { parts: b.parts }) }; k.group = group; if (!have) books.unshift(k); return k; }
  function open(s, p, given) {
    if (VIEWER || Plotter.on) return; UI.close(); scene = s; orig = p; v = {}; past = []; future = []; u = { sel: new Set(), pick: new Set(), find: 'files', q: '', tab: p ? 'graph' : 'data', fits: false, fam: '' }; books = []; C = parts = null; start = null;
    for (const [id, d] of Object.entries(deck.data || {})) books.push({ key: id, group: 'deck', name: d.name, path: d.files?.length === 1 && !d.parts ? d.files[0].path : undefined, d });
    PlotData.examples.forEach((x, i) => books.push({ key: 'e' + i, group: 'example', name: x.name, d: { id: 'e' + i, name: x.name, from: 'example', sheets: x.sheets } }));
    P = p ? clone(p) : { id: uid('p'), ...plotSpace(s), data: null, sheet: '', type: 'line', cols: [], roles: [], errOf: {}, opt: {} };
    borrow();
    Plotter.on = true; el.hidden = false; document.body.classList.add('plotting'); $('#app').inert = true; frame(); note(''); const first = (given || []).map(b => addBook(b, b.from === 'paste' ? 'paste' : 'file'))[0];
    if (first) use(first.key, first.d.sheets[0].name); else if (P.data) { u.table = true; draw(); const t0 = T(); if (t0?.usDates?.length) note(`Warning: ${t0.usDates.join(', ')} looks like US MM/DD/YYYY dates — left as text, check before plotting`); } else draw(); el.focus({ preventScroll: true });
    PlotFolder.list().then(f => { if (!f || !Plotter.on) return; for (const x of f) if (!books.some(b => b.path === x.path)) books.push({ key: 'f:' + x.path, group: 'folder', name: x.path, path: x.path, size: x.size }); drawFiles(); });
  }
  /* In Plotline: `h` keeps the project. show() puts one of its plots on the page. */
  function embed(h) { host = h; HOW.deck = 'In this project'; HOW.example = 'Example data'; u = { sel: new Set(), pick: new Set(), find: 'files', q: '', tab: 'graph', fits: false, fam: '', list: false }; Plotter.on = true; el.hidden = false; el.removeAttribute('role'); el.removeAttribute('aria-modal'); el.classList.add('page'); h.root.append(el); frame(); refolder(); }
  function shelve() {
    const kept = books.filter(b => b.group === 'folder'); books = Object.entries(deck.data || {}).map(([id, d]) => ({ key: id, group: 'deck', name: d.name, path: d.files?.length === 1 && !d.parts ? d.files[0].path : undefined, d }));
    PlotData.examples.forEach((x, i) => books.push({ key: 'e' + i, group: 'example', name: x.name, d: { id: 'e' + i, name: x.name, from: 'example', sheets: x.sheets } })); for (const b of kept) if (!books.some(x => x.path === b.path)) books.push(b);
  }
  const refolder = () => PlotFolder.list().then(f => { if (!f || !Plotter.on) return; books = books.filter(b => b.group !== 'folder'); for (const x of f) if (!books.some(b => b.path === x.path)) books.push({ key: 'f:' + x.path, group: 'folder', name: x.path, path: x.path, size: x.size }); drawFiles(); });
  function show(p) { P = p; C = parts = null; u.sel.clear(); u.masking = false; forgetView(); v = {}; shelve(); borrow(); rebind(); draw(); }
  /* The table under a plot has changed: its columns keep their roles by name. */
  function rebind() { const t = T(); if (!t) return; if (!P.cols.length) P.cols = t.cols.map(c => c.name); else { const b = bindPlot(P, t); if (b.roles !== P.roles) Object.assign(P, { cols: t.cols.map(c => c.name), roles: b.roles, errOf: b.errOf, opt: b.opt }); } if (P.roles.some(r => ['y', 'y2', 'z'].includes(r))) recheck(P); }
  const borrow = () => { P.on = {}; for (const x of deck.scenes) for (const o of plotsOf(x)) for (const c of o.curves || []) if (c.pid === P.id) (P.on[o.id] ||= []).push([c.col, c.group ?? null]); };
  /* This plot's fitted curves, drawn on the other plots that were ticked. */
  function lend(out, on, sid) { for (const x of deck.scenes) for (const o of plotsOf(x)) { if (o.id === out.id) continue; const rest = (o.curves || []).filter(c => c.pid !== out.id), mine = (on[o.id] || []).map(([col, group]) => ({ ...(o.curves || []).find(c => c.pid === out.id && c.col === col && (c.group ?? null) === group), sid, pid: out.id, col, ...(group != null && { group }) })); if (rest.length + mine.length) o.curves = [...rest, ...mine]; else delete o.curves; } }
  function close() { if (host) return; Plotter.on = false; turn++; if (gd) window.Plotly?.purge(gd); gd = null; el.hidden = true; el.innerHTML = ''; document.body.classList.remove('plotting'); $('#app').inert = false; UI.close(); popPaint = null; }
  function cancel() { const edits = orig ? past.length : u.touched, keep = { scene, orig, P: clone(P), books }; close(); if (!edits) return; toastAct('Changes to the plot were dropped', 'Bring them back', () => { open(keep.scene, keep.orig); P = keep.P; books = keep.books; past = [JSON.stringify(P)]; draw(); }); }
  async function done() {
    if (!T()) { cancel(); return; } const out = clone(P), on = out.on || {}, t = T(), fresh = new Map(); delete out.on; delete out.link; out.cols = t.cols.map(c => c.name); if (!out.steps?.length) delete out.steps; if (!out.swap?.length) delete out.swap; if (!out.curves?.length) delete out.curves;
    for (const q of [out.data, ...(out.swap || []).map(w => w.d)]) if (!deck.data?.[q] && !fresh.has(q)) { const id = uid('d'), d = book(q).d; fresh.set(q, await packData({ ...clone(d), id })); }
    const s = S(scene.id); close(); if (!s) return;
    mutate(() => {
      const to = new Map(); for (const [k, d] of fresh) { (deck.data ??= {})[d.id] = d; to.set(k, d.id); } moveData([out], to); const list = s.c.plots ??= [], i = list.findIndex(x => x.id === out.id); if (i < 0) { const share = shareSpace(s); if (share) [...list, out].forEach((x, k) => Object.assign(x, share[k])); }
      i < 0 ? list.push(out) : list[i] = { ...out, x: list[i].x, y: list[i].y, w: list[i].w, h: list[i].h, ...(list[i].z && { z: list[i].z }) };
      lend(out, on, s.id);
      st.sel = s.id; st.view = 'scene'; st.edSel = 'p:' + out.id;
    });
  }

  /* ---- one place where the copy changes */
  function edit(fn, o = {}) { if (!o.auto) u.touched = true; if (!held) { past.push(snap()); if (past.length > 100) past.shift(); future = []; } fn(P); if (host && P.on) lend(P, P.on, P.id); if (!o.keepView) forgetView(); host?.changed(); draw(o); }
  const snap = () => host ? host.snap() : JSON.stringify(P), restore = s => { if (!host) { P = JSON.parse(s); return; } P = host.restore(s); shelve(); borrow(); rebind(); };
  /* Several changes that are undone together. */
  function once(fn) { if (held) return fn(); past.push(snap()); if (past.length > 100) past.shift(); future = []; held = true; try { return fn(); } finally { held = false; } }
  function step(from, to) { if (!from.length) return; to.push(snap()); restore(from.pop()); u.sel.clear(); forgetView(); host?.changed(); draw(); }
  const forgetView = () => { delete v.r; delete v.cam; delete v.hid; v.step = 0; start = null; };
  const opts = col => ({ ...P.opt.all, ...P.opt.col?.[col] });
  function setOpt(o, col, k, x) { const put = (q = {}) => { const n = { ...q, [k]: x }; if (x === undefined) delete n[k]; return n; }; if (col == null) { o.all = put(o.all); for (const i of Object.keys(o.col || {})) { delete o.col[i][k]; } } else o.col = { ...o.col, [col]: put(o.col?.[col]) }; }
  const setAx = (k, o) => edit(p => { p.opt.ax = { ...p.opt.ax, [k]: { ...p.opt.ax?.[k], ...o } }; });
  const readNow = (p = P, t = T()) => PlotKit.readRoles(t, p.roles, p.errOf, plotLook(), p.opt, true);
  const recheck = p => { const c = readNow(p); if (typeOf(p.type).need(c) && (c.S.length || c.Z)) p.type = bestType(c); };
  function setRole(cols, r) {
    edit(p => { for (const i of cols) { if (['z', 'g', 'l', 's'].includes(r)) p.roles = p.roles.map(x => x === r ? '-' : x); if (r === 'x' && cols.length === 1 && p.roles.filter(x => x === 'x').length === 1) p.roles = p.roles.map(x => x === 'x' ? '-' : x); p.roles[i] = r; delete p.errOf[i]; } delete p.steps; recheck(p); });
  }
  function note(text, label, fn) { if (host) { host.note(text, label, fn); return; } const n = q$('.pl-note'); if (!n) return; n.innerHTML = text ? `<span>${esc(text)}</span>${label ? `<button type="button" data-do="note">${esc(label)}</button>` : ''}` : ''; noteFn = fn; }

  /* ---- choosing data. The same headings keep the plot as it is; others start afresh, or from a recipe. */
  async function choose(key, sheet) { const b = book(key); if (!b) return; if (!b.d) { note(`Reading ${b.name}…`); try { const got = await PlotFolder.open(b.path); if (!Plotter.on) return; b.d = { id: key, from: 'folder', ...got }; delete b.d.path; note(''); } catch (e) { note(e.message); return; } } sheet ??= b.d.sheets[0].name; if (host) { const d = b.d, was = b.group; once(() => place(was === 'deck' ? key : addBook({ name: d.name, from: was, sheets: d.sheets, files: d.files }, was).key, sheet)); if (was === 'folder') b.d = undefined; } else use(key, sheet); }
  /* Opened data goes to the plot being edited, or in Plotline to a plot of its own. */
  const place = (key, sheet, how) => host ? host.open(key, sheet, how) : use(key, sheet, how), together = fn => host ? once(fn) : fn();
  function use(key, sheet, how) {
    const b = book(key), t = dataTable(b.d, sheet); if (t === null) { u.wait = [key, sheet]; note('Reading the data…'); return; } if (!t?.cols.length) { note('This sheet has no rows to plot'); return; } let said = '';
    edit(p => {
      const had = p.data && p.cols.length, bound = had && how !== 'fresh' ? bindPlot(p, t) : null; if (p.data !== key || p.sheet !== sheet) { delete p.swap; delete p.steps; } p.data = key; p.sheet = sheet;
      if (bound && !bound.missing.length && p.roles.some(r => r !== '-')) { Object.assign(p, { cols: t.cols.map(c => c.name), roles: bound.roles, errOf: bound.errOf, opt: bound.opt }); recheck(p); return; }
      const r = how === 'fresh' ? null : Recipes.match(t); if (r) { Recipes.apply(p, r, t); said = r.name; return; }
      Object.assign(p, { cols: t.cols.map(c => c.name), roles: b.d.roles?.length === t.cols.length ? [...b.d.roles] : guess(t), errOf: {}, opt: { ...(p.opt.size && { size: p.opt.size }) } }); delete p.read; delete p.curves; p.type = bestType(readNow(p, t)); if (had && how !== 'fresh') said = '\0';
    }, { auto: true });
    u.table = true; if (t.usDates?.length) note(`Warning: ${t.usDates.join(', ')} looks like US MM/DD/YYYY dates — left as text, check before plotting`); else if (said === '\0') (orig || u.touched) && note('These headings are different, so the plot starts afresh', 'Undo', () => step(past, future)); else if (said) note(`Set up from your recipe “${said}”`, 'Start afresh', () => use(key, sheet, 'fresh')); else note('');
  }
  async function take(files) { const b = await readBooks(files); if (!b.length || !Plotter.on) return; together(() => { const k = b.map(x => addBook(x, 'file'))[0]; place(k.key, k.d.sheets[0].name); }); }
  function takeText(text) { const c = cellsIn(text); if (!c) { note('That is not a table: copy at least two rows and two columns, headings included'); return false; } together(() => { const k = addBook({ ...c, name: `Pasted cells ${1 + books.filter(b => b.group === 'paste' || b.d?.from === 'paste').length}` }, 'paste'); place(k.key, ''); }); return true; }
  function arrived() { host?.arrived(); if (u.wait) { const w = u.wait; u.wait = null; use(...w); } else draw(); }

  /* ---- the frame */
  function frame() {
    const ic = d => `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
    el.innerHTML = `${host ? '' : `<header class="pl-top"><b>${orig ? 'Edit plot' : 'New plot'}</b><span class="pl-note" role="status"></span><button type="button" data-do="undo" title="Undo (Ctrl+Z)" aria-label="Undo">${ic('M6 3 2.5 6.5 6 10M3 6.5h6.5a4 4 0 0 1 0 8H7')}</button><button type="button" data-do="redo" title="Redo (Ctrl+Shift+Z)" aria-label="Redo">${ic('M10 3l3.5 3.5L10 10M13 6.5H6.5a4 4 0 0 0 0 8H9')}</button><button type="button" data-do="recipes" aria-haspopup="dialog">Recipes ▾</button><button type="button" data-do="cancel">Cancel</button><button type="button" class="main" data-do="done">${orig ? 'Done' : 'Add to slide'}</button></header>`}
      <div class="pl-tabs">${seg('tab', host ? [['cols', 'Table'], ['graph', 'Graph']] : [['data', 'Data'], ['cols', 'Columns'], ['graph', 'Graph']], u.tab)}</div>
      <div class="pl-main">${host ? '<div class="pg-side"><div class="pg-row" data-row="tables"></div><aside class="pl-files" aria-label="Data"></aside><div class="pl-cols"></div><div class="pg-foot"></div></div>' : '<aside class="pl-files" aria-label="Data"></aside><div class="pl-cols"></div>'}<div class="pl-wall" hidden></div>${host ? '<div class="pg-split" role="separator" aria-orientation="vertical" aria-label="Width of the table" tabindex="0" title="Drag to resize. Double-click for equal halves"></div>' : ''}<div class="pl-view">${host ? '<div class="pg-row" data-row="plots"></div>' : ''}<div class="pl-tools"></div><div class="pl-stage"><div class="pl-slide"><div class="pl-gd"></div></div><p class="pl-msg"></p><p class="pl-src" hidden></p></div><p class="pl-say"></p><div class="pl-steps"></div></div></div>
      <div class="pl-strip" aria-label="Graph types"></div><div class="pl-drop" hidden><b>Drop to open</b></div>`;
    gd = q$('.pl-gd'); axisClicks(); sized?.disconnect(); sized = new ResizeObserver(([e]) => { if (Math.abs(e.contentRect.width - u.sw) > 3 || Math.abs(e.contentRect.height - u.sh) > 3) { clearTimeout(rs); rs = setTimeout(() => Plotter.on && drawStage(), 60); } }); sized.observe(q$('.pl-stage'));
  }
  function draw(o = {}) {
    if (!Plotter.on) return; el.dataset.tab = u.tab; el.classList.toggle('empty', !T()); q$$('.pl-tabs button').forEach(b => { b.setAttribute('aria-pressed', b.dataset.v === u.tab); b.disabled = b.dataset.v !== 'data' && !T(); });
    if (!host) { q$('[data-do=undo]').disabled = !past.length; q$('[data-do=redo]').disabled = !future.length; q$('[data-do=done]').disabled = !T(); } const t = T(); parts = t ? plotParts(P, v, look) : null; C = parts?.t ? partsC(parts) : null;
    drawFiles(); drawCols(); drawTools(); drawStage(); if (!o.quick) drawTypes(); popPaint?.(); host?.drawn();
  }

  /* ---- files, or columns by name */
  function drawFiles() {
    const w = q$('.pl-files'); if (!w) return; const top = q$('.pl-list', w)?.scrollTop || 0; if (host && T() && !u.shelf) { w.innerHTML = ''; return; } const typing = document.activeElement?.matches?.('.pl-q') ? document.activeElement.selectionStart : null;
    w.innerHTML = `${seg('find', [['files', 'Files'], ['cols', 'Columns']], u.find)}${u.find === 'files' ? `<div class="pl-get"><button type="button" data-do="file">Open a file…</button><button type="button" data-do="paste">Paste cells…</button><button type="button" data-do="trace">Read a graph from a picture…</button>${host ? '<button type="button" data-h="blank">Type in a new table</button>' : ''}</div>` : `<input type="search" class="pl-q" placeholder="Column, unit or file" aria-label="Search columns" value="${esc(u.q)}">`}<div class="pl-list">${u.find === 'files' ? fileList() : colList()}</div>${u.find === 'cols' ? `<button type="button" class="main pl-join" data-do="join"${u.pick.size ? '' : ' disabled'}>${u.pick.size ? `Use ${u.pick.size === 1 ? 'this column' : `these ${u.pick.size} columns`}` : 'Tick the columns to use'}</button>` : ''}`;
    q$('.pl-list', w).scrollTop = top; if (typing != null) { const q = q$('.pl-q', w); q.focus(); q.setSelectionRange(typing, typing); }
  }
  function fileList() {
    const groups = [...new Set(Object.values(HOW))].filter(h => !host || h !== HOW.deck).map(h => [h, books.filter(b => HOW[b.group] === h)]), mine = !host && books.some(b => b.group !== 'example'), short = n => esc(n.replace(/^.*\//, m => m));
    return groups.map(([h, list]) => {
      if (!list.length) return h === 'Data folder' && PlotFolder.folder && !PlotFolder.files?.length ? `<h4>${h}</h4><p>Empty. Put CSV or Excel files in <code>${esc(PlotFolder.folder)}</code> on the server and they appear here.</p>` : '';
      const rows = list.map(b => { const sh = b.d?.sheets || [], on = b.key === P.data, chg = b.d?.files && PlotFolder.newer(b.d); return `<button type="button" data-book="${esc(b.key)}" aria-pressed="${on && sh.length < 2}">${short(b.name)}${chg ? '<small>changed since it was copied</small>' : ''}</button>` + (chg ? `<button type="button" class="sub" data-reload="${esc(b.key)}">↻ Refresh from data folder</button>` : '') + (sh.length > 1 ? sh.map(x => `<button type="button" class="sub" data-book="${esc(b.key)}" data-sheet="${esc(x.name)}" aria-pressed="${on && x.name === P.sheet}">${esc(x.name)}</button>`).join('') : ''); }).join('');
      return h === 'Examples' && mine ? `<details${u.ex || list.some(b => b.key === P.data) ? ' open' : ''} data-ex><summary>${h}</summary>${rows}</details>` : `<h4>${h}</h4>${rows}`;
    }).join('');
  }
  const spark = c => { if (c.kind !== 'num') return `<small>${c.kind === 'text' ? plural(c.uniq, 'name') : c.time ? 'times' : 'dates'}</small>`; const k = Math.max(1, Math.floor(c.nums.length / 60)), a = c.nums.filter((x, i) => i % k === 0 && Number.isFinite(x)), h = c.hi - c.lo || 1; return `<svg class="spark" viewBox="0 0 100 26" preserveAspectRatio="none" aria-hidden="true"><polyline fill="none" stroke="currentColor" stroke-width="1.5" vector-effect="non-scaling-stroke" points="${a.map((x, i) => `${(i / (a.length - 1 || 1) * 100).toFixed(1)},${(23 - (x - c.lo) / h * 20).toFixed(1)}`).join(' ')}"/></svg>`; };
  const span = c => c.kind === 'num' ? `${nf(c.lo)} to ${nf(c.hi)}${c.unit ? ' ' + c.unit : ''}` : c.kind === 'text' ? plural(c.uniq, 'name') : c.time ? 'times' : 'dates';
  const sheetsAll = () => books.flatMap(b => b.d ? (sheetsOf(b.d) || []).map(x => ({ b, sheet: x.name, t: sheetTable(b.d, x) })) : []);
  function colList() {
    const words = u.q.toLowerCase().split(/\s+/).filter(Boolean), out = []; let unread = 0;
    for (const { b, sheet, t } of sheetsAll()) t.cols.forEach((c, i) => { const id = JSON.stringify([b.key, sheet, i]); if (u.pick.has(id) || words.every(w => `${c.name} ${c.unit} ${b.name} ${sheet}`.toLowerCase().includes(w))) out.push([id, c, b.d.sheets.length > 1 ? `${sheet}, ${b.name}` : b.name]); });
    const more = books.filter(b => !b.d); if (more.length && !u.reading) readFolder(more); if (more.length) unread = more.length;
    return (unread ? `<p>Reading ${plural(unread, 'file')} in the data folder…</p>` : '') + (out.slice(0, 200).map(([id, c, from]) => `<label><input type="checkbox" data-pickcol="${esc(id)}"${u.pick.has(id) ? ' checked' : ''}><span><b>${esc(c.name)}</b><small>${esc(span(c))}</small><small>${esc(from)}</small></span>${spark(c)}</label>`).join('') || (unread ? '' : '<p>No column has that name.</p>'));
  }
  async function readFolder(list) { u.reading = true; for (const b of list) { if (!Plotter.on || u.find !== 'cols') break; try { const got = await PlotFolder.open(b.path); b.d = { id: b.key, from: 'folder', ...got }; delete b.d.path; } catch (_) { books = books.filter(x => x !== b); } if (Plotter.on) drawFiles(); } u.reading = false; }
  /* Ticked columns become one table: each sheet's X, then its columns, each followed by its error column. */
  function join() {
    const by = new Map(); for (const id of u.pick) { const [k, sheet, i] = JSON.parse(id), key = JSON.stringify([k, sheet]); (by.get(key) || by.set(key, []).get(key)).push(i); }
    const list = [], roles = [], units = [], files = new Map();
    for (const [key, cols] of by) {
      const [k, sheet] = JSON.parse(key), b = book(k), t = dataTable(b.d, sheet), g = guess(t), xi = Math.max(0, g.indexOf('x')), used = [xi]; roles.push('x');
      cols.sort((a, c) => a - c).filter(i => i !== xi).forEach(i => { const c = t.cols[i], er = ERR.includes(g[i]); if (er && cols.includes(i - 1)) return; if (!units.includes(c.unit)) units.push(c.unit); used.push(i); roles.push(c.kind === 'text' ? 'g' : ['y', 'y2'][units.indexOf(c.unit)] || '-'); if (ERR.includes(g[i + 1])) { used.push(i + 1); roles.push(g[i + 1]); } });
      const path = b.d.files?.length === 1 && !b.d.parts ? b.d.files[0].path : null; if (path) files.set(path, b.d.files[0]); list.push({ ...(path ? { path } : { text: PlotData.fromColumns(used.map(i => t.cols[i])) }), sheet, label: sourceName(b.d, sheet), cols: used.map(i => t.cols[i].name), key: k });
    }
    together(() => { const n = books.filter(b => b.d?.parts).length + 1, b = addBook({ name: `Picked columns${n > 1 ? ' ' + n : ''}`, from: 'join', sheets: joinParts(list, q => dataTable(book(q.key).d, q.sheet)), parts: list.map(({ key, ...q }) => q), ...(files.size && { files: [...files.values()] }) }, 'file');
    b.d.roles = roles; u.pick.clear(); u.find = 'files'; u.tab = phone() ? 'cols' : u.tab; place(b.key, '', 'fresh'); delete b.d.roles; });
  }

  /* ---- a role on every heading, or a list of columns */
  const hueOf = i => { if (!C) return null; const y = ['y', 'y2'].includes(C.roles[i]) ? i : ERR.includes(C.roles[i]) ? C.yFor(i) : null; return y == null ? null : C.G ? '#7a8699' : C.S.find(s => s.col === y)?.color || null; };
  const hue = i => { const h = hueOf(i), r = P.roles[i], e = ERR.includes(r); return h ? `--rl:${e ? tint(h, .4) : h};--rb:${tint(h, e ? .12 : .24)};--rc:var(--ink)` : r === '-' ? '' : '--rl:var(--muted);--rb:var(--ink2);--rc:var(--surface)'; };
  const under = i => C && ERR.includes(P.roles[i]) && C.yFor(i) != null ? `for ${C.c[C.yFor(i)].name}` : '';
  const asList = () => u.list ?? (phone() || (T()?.cols.length || 0) > 12);
  const errSel = i => `<select data-err="${i}" aria-label="Kind of error">${[['e', 'both ways'], ['ep', 'upwards only'], ['em', 'downwards only'], ['ex', 'both ways along X']].map(([k, n]) => `<option value="${k}"${P.roles[i] === k ? ' selected' : ''}>${n}</option>`).join('')}</select>`;
  const errOn = i => { const ys = P.roles.flatMap((r, k) => ['y', 'y2'].includes(r) ? [k] : []); return ys.length < 2 || P.roles[i] === 'ex' && ys.length < 2 ? '' : ` of <select data-erron="${i}" aria-label="Column it belongs to">${ys.map(k => `<option value="${k}"${C?.yFor(i) === k ? ' selected' : ''}>${esc(T().cols[k].name)}</option>`).join('')}</select>`; };
  function drawCols() {
    const w = q$('.pl-cols'), t = T(); if (!t && P.data && dataTable(book(P.data)?.d, P.sheet) === null) { w.innerHTML = '<div class="pl-empty"><p>Reading the data…</p></div>'; host?.table(null); return; } if (!t) { w.innerHTML = `<div class="pl-empty"><h3>Choose the data to plot</h3><p>${host ? 'Drop a CSV or Excel file anywhere here, copy cells in a spreadsheet and press Ctrl+V, or start from one of these.' : 'Pick a file on the left, drop a CSV or Excel file here, or copy cells in a spreadsheet and press Ctrl+V.'}</p></div>`; host?.table(null); return; }
    const keep = q$('.pl-scroll', w), pos = keep && [keep.scrollLeft, keep.scrollTop], f = document.activeElement, focus = w.contains(f) && (f.dataset.c != null ? `th[data-c="${f.dataset.c}"]` : f.dataset.r ? `[data-i="${f.dataset.i}"][data-r="${f.dataset.r}"]` : ''), b = book(P.data), list = asList(), sh = sourceName(b.d, P.sheet);
    if (host) {
      w.innerHTML = `${host.meta(t, seg('list', [['', 'Table'], ['1', 'Roles']], list ? '1' : ''))}<div class="pl-scroll" tabindex="${list ? -1 : 0}">${list ? roleList(t) : ''}</div>`; const sc = q$('.pl-scroll', w); host.table(list ? null : sc, t, { head: (c, i) => headCell(t, c, i), off: i => P.roles[i] === '-', sel: u.sel }); if (pos && list === u.was && u.shown === P.data + P.sheet) [sc.scrollLeft, sc.scrollTop] = pos; u.was = list; u.shown = P.data + P.sheet; if (!list && u.sel.size) roleBar(w); if (focus) q$(focus, w)?.focus({ preventScroll: true }); return;
    }
    w.innerHTML = `<div class="pl-meta"><b>${esc(sh)}</b><span>${plural(t.n, 'row')}, ${plural(t.cols.length, 'column')}${t.skipped.length ? `, ${plural(t.skipped.length, 'line')} of notes above` : ''}</span>${seg('list', [['', 'Table'], ['1', 'List']], list ? '1' : '')}</div><div class="pl-scroll" tabindex="-1">${list ? roleList(t) : roleTable(t)}</div>`;
    const sc = q$('.pl-scroll', w); if (pos && list === u.was) [sc.scrollLeft, sc.scrollTop] = pos; u.was = list; if (!list && u.sel.size) roleBar(w); if (focus) q$(focus, w)?.focus({ preventScroll: true });
  }
  /* The first click draws the table again, and a browser sends no double-click to what is gone: so it is timed here. */
  let lastClick = ['', 0]; const twice = k => { const hit = lastClick[0] === k && performance.now() - lastClick[1] < 420; lastClick = hit ? ['', 0] : [k, performance.now()]; return hit; };
  const headCell = (t, c, i) => `<th scope="col" class="c ${u.sel.has(i) ? 'sel ' : ''}" data-c="${i}" tabindex="0" style="${hue(i)}"><span class="role">${ROLE[P.roles[i]] || ROLE['-']}</span><span class="nm">${esc(c.name)}</span><small>${esc(under(i) || c.unit || '\u00a0')}</small></th>`;
  function roleTable(t) {
    const max = Math.min(t.n, 200), z = f => t.cols.map(f).join(''), off = i => P.roles[i] === '-' ? 'off ' : '', sel = i => u.sel.has(i) ? 'sel ' : '';
    return `<table><thead><tr><th class="n"></th>${z((c, i) => headCell(t, c, i))}</tr></thead><tbody>${Array.from({ length: max }, (_, r) => `<tr><td class="n">${r + 1}</td>${z((c, i) => `<td class="${c.kind === 'num' ? '' : 't '}${off(i)}${sel(i)}">${esc(c.vals[r])}</td>`)}</tr>`).join('')}</tbody></table>${t.n > max ? `<p>First ${max} of ${t.n.toLocaleString()} rows</p>` : ''}`;
  }
  const ROLES = [['x', 'X'], ['y', 'Y1'], ['y2', 'Y2'], ['e', '±'], ['z', 'Z'], ['g', 'Group'], ['l', 'Label'], ['s', 'Size'], ['-', 'Off']];
  const roleList = t => t.cols.map((c, i) => { const er = ERR.includes(P.roles[i]); return `<div class="rl" style="${hue(i)}"><span class="${P.roles[i] === '-' ? 'off' : ''}"><b>${esc(c.name)}</b><small>${esc(under(i) || span(c))}</small></span><span>${spark(c)}</span><span class="seg" role="group" aria-label="Role of ${esc(c.name)}">${ROLES.map(([r, n]) => `<button type="button" data-i="${i}" data-r="${r}" aria-pressed="${r === 'e' ? er : P.roles[i] === r}">${n}</button>`).join('')}</span>${er ? `<span class="err">Error ${errSel(i)}${errOn(i)}</span>` : ''}</div>`; }).join('');
  function roleBar(w) {
    const sel = [...u.sel].sort((a, b) => a - b), one = sel.length === 1 ? P.roles[sel[0]] : null, th = q$(`th[data-c="${sel[0]}"]`, w), b = document.createElement('div'); if (!th) return; b.className = 'pl-bar';
    b.innerHTML = [['x', 'X', 'X'], ['y', 'Y1', '1'], ['y2', 'Y2', '2'], ['e', '± Error', 'E'], ['z', 'Z', 'Z'], ['g', 'Group', 'G'], ['l', 'Label', 'L'], ['s', 'Size', 'S'], ['-', 'Not used', 'Del']].map(([r, n, k]) => `<button type="button" data-role="${r}" aria-pressed="${r === 'e' ? ERR.includes(one) : one === r}">${n}${n === k ? '' : `<kbd>${k}</kbd>`}</button>`).join('') + (ERR.includes(one) ? `<i></i><label>${errSel(sel[0])}${errOn(sel[0])}</label>` : '') + (sel.at(-1) < T().cols.length - 1 && (sel.length > 1 || one !== 'x' && one !== '-') ? '<i></i><button type="button" data-do="repeat" title="Give the columns to the right the same roles, over and over">Repeat to the right</button>' : '') + (host && sel.length === 1 ? '<i></i><button type="button" data-h="column" aria-haspopup="menu">Column ▾</button>' : '');
    w.append(b); const a = th.getBoundingClientRect(), r = w.getBoundingClientRect(); b.style.top = a.bottom - r.top + 8 + 'px'; b.style.left = clamp(a.left - r.left, 8, Math.max(8, r.width - b.offsetWidth - 8)) + 'px';
  }
  function repeat() { const sel = [...u.sel].sort((a, b) => a - b), end = sel.at(-1); edit(p => { const was = sel.map(i => p.roles[i]); for (let i = end + 1; i < p.roles.length; i++) if (T().cols[i].kind === 'num') { p.roles[i] = was[(i - end - 1) % was.length]; delete p.errOf[i]; } recheck(p); }); }
  function pickHead(i, e) { if (e.shiftKey && u.last != null) { u.sel.clear(); for (let k = Math.min(u.last, i); k <= Math.max(u.last, i); k++) u.sel.add(k); } else if (e.ctrlKey || e.metaKey) u.sel.has(i) ? u.sel.delete(i) : u.sel.add(i); else if (u.sel.size === 1 && u.sel.has(i)) u.sel.clear(); else u.sel = new Set([i]); u.last = i; drawCols(); q$(`th[data-c="${i}"]`)?.focus({ preventScroll: true }); }

  /* ---- the tools above the plot */
  const fitted = () => (C?.S || []).filter(s => s.fit && !s.fit.bad), flagged = () => (typeOf(P.type).spread || P.type === 'hist' ? C?.raw || [] : C?.S || []).reduce((n, s) => n + (s.o.out?.by && !s.why ? s.flags.length || s.hid || 0 : 0) + (s.masked?.length || 0), 0);
  function drawTools() {
    const w = q$('.pl-tools'), all = P.opt?.all || {}; if (!C) { w.innerHTML = ''; return; } const xy = typeOf(P.type).xy, f = fitted(), hasErr = C.roles.some(r => ERR.includes(r)) || C.dup, F = canFit(P.type, C), M = canMark(P.type, C), outs = (C.raw || []).some(s => s.o.out?.by || s.o.out?.mask?.length);
    w.innerHTML = `<b>${typeOf(P.type).name}</b>${xy || ['bars', 'hbar', 'combo'].includes(P.type) ? `<label>Error bars</label>${seg('err', [['bars', 'Bars'], ...(xy ? [['band', 'Band']] : []), ['none', 'Off']], all.err || 'bars')}${hasErr ? '' : `<label>± <input type="number" data-k="pct" min="0" max="100" step="any" value="${all.pct || ''}" placeholder="0" aria-label="Percent error"> %</label>`}` : ''}${F ? `<button type="button" data-do="fit" aria-pressed="${!!f.length}" aria-haspopup="dialog">${f.length ? `Fit: ${f.length > 1 && f.some(s => s.fit.model !== f[0].fit.model) ? f.length + ' curves' : esc(f[0].fit.low)}` : 'Fit a curve'} ▾</button>` : ''}${M ? `<button type="button" data-do="out" aria-pressed="${outs}" aria-haspopup="dialog">${outs ? plural(flagged(), 'outlier') : 'Outliers'} ▾</button>` : ''}${canRead(P.type, C) ? `<label class="chk"><input type="checkbox" data-k="read"${P.read ? ' checked' : ''}> Read values</label>` : ''}<button type="button" data-do="swap" aria-pressed="${!!P.swap?.length}" aria-haspopup="dialog">Switch data ▾</button><button type="button" data-do="more" aria-haspopup="dialog">Labels ▾</button>`;
  }

  /* ---- the plot, at the size it has on the slide */
  function drawStage() {
    const me = ++turn, L = plotLook(), stage = q$('.pl-stage'), box = q$('.pl-slide'), msg = q$('.pl-msg'), say = q$('.pl-say'); stage.style.setProperty('--bg', L.bg); stage.style.setProperty('--ink-s', L.ink);
    const why = !T() ? '' : parts.why || typeOf(P.type).need(C); msg.textContent = !T() ? '' : why ? (C?.S.length || C?.Z ? `${typeOf(P.type).name}: ${why.replace(/^./, c => c.toLowerCase())}` : 'Give at least one column the Y1 role to see a plot') : ''; box.hidden = !T() || !!why; say.textContent = T() && !why ? PlotKit.sentence(C, P.type) : ''; const src = q$('.pl-src'); src.textContent = T() && !why ? sourceText(P, { [P.data]: book(P.data)?.d, ...Object.fromEntries((P.swap || []).map(w => [w.d, book(w.d)?.d])) }) : ''; src.hidden = !src.textContent; drawSteps(); if (box.hidden) return;
    const r = stage.getBoundingClientRect(); u.sw = r.width; u.sh = r.height; const pw = Math.max(120, r.width - 24), ph = Math.max(120, r.height - 20), [w0, hs] = plotSize(P), h0 = host && !P.opt?.size ? Math.max(hs, Math.min(w0 * ph / pw, w0 * (phone() ? 1.05 : .74))) : hs; let w = w0, h = h0, k = Math.min(pw / w, ph / h, 1.3), q = parts; if (plotFs(P) * k < 10) { q = plotParts(P, v, { ...look, fs: 11.5 }); k = 1; w = Math.round(pw); h = Math.round(Math.min(ph, Math.max(240, pw / w0 * h0))); }
    Object.assign(box.style, { width: w + 'px', height: h + 'px', transform: `translate(-50%,-50%) scale(${k})` }); u.k = k;
    job = job.then(async () => {
      if (me !== turn || !gd) return; try { const got = await drawPlot(gd, q, v, { w, h, config: { edits: { annotationPosition: true }, displayModeBar: phone() ? false : 'hover' } }); if (!gd || got.why) return; if (!gd.hooked) hook(); if (me !== turn) return; start ||= frameOf(gd); last = got.C; if (P.read) reading(gd, last, v, P.type, () => {}); else q$('.spl-read')?.remove(); }
      catch (e) { console.warn('plot', e); if (gd) msg.textContent = String(e.message || e).slice(0, 160); }
    });
  }
  function hook() {
    gd.hooked = true; if (host) { gd.on('plotly_hover', e => { const r = e.points[0]?.customdata; host.row(Number.isInteger(r) ? r : null); }); gd.on('plotly_unhover', () => host.row(null)); }
    gd.on('plotly_click', e => {
      const pt = e.points[0], d = pt?.data, col = d?.meta?.col;
      if (u.masking && col != null && !d?.meta?.curve && !d?.meta?.fit && d.yaxis !== 'y3' && (u.maskCol == null || col === u.maskCol)) {
        const x = C?.xa ? C.xa.to(pt.x) : pt.pointIndex, y = pt.y; if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        const target = u.maskCol ?? (perCol(C.S).length > 1 ? col : null);
        edit(q => { const cur = { ...(target == null ? q.opt.all?.out : { ...q.opt.all?.out, ...q.opt.col?.[target]?.out }) }, list = [...(cur.mask || [])]; const idx = list.findIndex(([mx, my]) => Math.abs(mx - x) <= 1e-6 * Math.max(1, Math.abs(mx)) && Math.abs(my - y) <= 1e-6 * Math.max(1, Math.abs(my))); if (idx >= 0) list.splice(idx, 1); else list.push([x, y]); if (list.length) cur.mask = list; else delete cur.mask; setOpt(q.opt, target, 'out', cur.by || cur.mask?.length ? cur : undefined); }, { keepView: true });
        return;
      }
      if (host && Number.isInteger(pt?.customdata)) host.row(pt.customdata, true);
      if (d?.meta?.curve) curvePop(e.event, d.meta.curve); else if (col != null && (typeOf(P.type).xy || ['bars', 'hbar', 'sbar', 'combo', 'hist', 'cumul', 'box', 'violin', 'strip', 'panels'].includes(P.type))) linePop(e.event, col);
    });
    gd.on('plotly_afterplot', () => { if (P?.read && last) reading(gd, last, v, P.type, () => {}); }); keyClicks(gd, hid => { v.hid = hid; drawSteps(); });
    gd.on('plotly_relayout', e => { if (gd.quiet || !P) return; const keys = Object.keys(e).join(); if (/annotations\[\d+\]\.[xy]/.test(keys)) { const a = gd.layout.annotations?.[0]; if (a) edit(p => { p.opt.box = { x: +clamp(a.x, 0, 1).toFixed(3), y: +clamp(a.y, 0, 1).toFixed(3) }; }, { keepView: true, quick: true }); return; } if (!/range|camera/.test(keys)) return; const f = frameOf(gd); v.step = -1; if (/autorange/.test(keys) || start && sameFrame(f, start)) { delete v.r; delete v.cam; v.step = 0; } else Object.assign(v, f); drawSteps(); popPaint?.(); if (gd.long) { clearTimeout(u.finer); u.finer = setTimeout(() => Plotter.on && drawStage(), 160); } });
    gd.on('plotly_clickannotation', e => { const r = q$('.pl-slide').getBoundingClientRect(); boxPop({ x: e.event?.clientX ?? r.left + 60, y: e.event?.clientY ?? r.top + 60 }); });
  }

  /* ---- views to step through while presenting */
  const canStep = () => !!C && (gd?._fullLayout?.xaxis || gd?._fullLayout?.scene || typeOf(P.type).xy || typeOf(P.type).d3), moved = () => !!(v.r || v.cam || v.hid?.length);
  function drawSteps() {
    const w = q$('.pl-steps'); if (!w) return; if (!T() || !C) { w.innerHTML = ''; return; } const names = P.steps?.length ? stepNames(P) : [];
    w.innerHTML = names.map((n, i) => `<button type="button" data-step="${i}" aria-pressed="${i === (v.step ?? 0)}"${i ? ' title="Click again to rename, update or remove it"' : ''}>${i ? i + '. ' : ''}${esc(n)}</button>`).join('') + (moved() && canStep() ? `<button type="button" class="main" data-do="keep">＋ Save this view as a step</button>${v.r && typeOf(P.type).xy ? '<button type="button" data-do="base">Start with this view</button>' : ''}<button type="button" data-do="reset">Back to everything</button>` : names.length ? '' : `<span>${typeOf(P.type).d3 ? 'Turn or zoom the plot to save views to step through.' : canStep() ? 'Click a line or an axis to change it. Drag across the plot to zoom, then save the view as a step.' : 'Point at the plot to read it.'}</span>`);
  }
  async function goStep(i) { const x = P.steps?.[i - 1]; for (const k of ['r', 'cam', 'hid']) delete v[k]; Object.assign(v, { step: i }, x?.r && { r: clone(x.r) }, x?.cam && { cam: clone(x.cam) }, x?.hid && { hid: [...x.hid] }, x?.at != null && { at: x.at }); drawSteps(); if (gd?._fullLayout) await showView(gd, start, v); if (P?.read && last) reading(gd, last, v, P.type, () => {}); }
  const tidyView = r => Object.fromEntries(Object.entries(r).map(([k, a]) => [k, a.map(x => typeof x === 'number' ? +x.toPrecision(6) : x)]));
  const viewNow = () => ({ ...(v.r && { r: tidyView(v.r) }), ...(v.cam && { cam: clone(v.cam) }), ...(v.hid?.length && { hid: [...v.hid] }), ...(P.read && v.at != null && { at: v.at }) });
  function keepStep() { const n = (P.steps?.length || 0) + 1; edit(p => { p.steps = [...(p.steps || []), { name: `View ${n}`, ...viewNow() }]; v.step = n; }, { keepView: true, quick: true }); stepPop(q$(`[data-step="${n}"]`), n); }
  const at = e => ({ x: e.clientX, y: e.clientY }), pop = (a, html, o = {}) => {
    /* The button it hangs from is drawn again on every change, so it is looked up each time. */
    const sel = a.dataset && (a.dataset.h ? `[data-h="${a.dataset.h}"]${a.dataset.i ? `[data-i="${a.dataset.i}"]` : ''}` : a.dataset.do ? `[data-do="${a.dataset.do}"]` : a.dataset.step ? `[data-step="${a.dataset.step}"]` : ''), key = sel || ''; if (key && shut[0] === key && Date.now() - shut[1] < 350) { shut = ['', 0]; return null; }
    return UI.open(sel && a.nodeType ? { getBoundingClientRect: () => (a.isConnected ? a : q$(sel) || a).getBoundingClientRect(), focus: () => q$(sel)?.focus() } : a, html, { width: 380, cls: 'pl-pop', ...o, onclose: () => { if (u.masking) { u.masking = false; note(''); } popPaint = null; shut = [key, Date.now()]; } });
  };
  let shut = ['', 0];
  function stepPop(a, i) {
    const p = pop(a, `<label>Name<input data-focus data-k="name" value="${esc(P.steps[i - 1].name)}"></label><div class="row"><button type="button" data-a="set">Use the view on show</button><button type="button" data-a="up"${i < 2 ? ' disabled' : ''}>Earlier</button><button type="button" data-a="del">Remove</button></div>`, { width: 330, label: 'Step' }); if (!p) return; const inp = q$('input', p); inp.select();
    inp.onchange = () => edit(q => { q.steps[i - 1].name = inp.value.trim() || `View ${i}`; }, { keepView: true, quick: true }); inp.onkeyup = e => { if (e.key === 'Enter') UI.close(); };
    p.onclick = e => { const k = e.target.dataset.a; if (!k) return; UI.close(); if (k === 'set') edit(q => { q.steps[i - 1] = { name: q.steps[i - 1].name, ...viewNow() }; }, { keepView: true, quick: true }); if (k === 'up') { edit(q => q.steps.splice(i - 2, 0, ...q.steps.splice(i - 1, 1)), { keepView: true, quick: true }); v.step = i - 1; drawSteps(); } if (k === 'del') { edit(q => { q.steps.splice(i - 1, 1); if (!q.steps.length) delete q.steps; }, { quick: true }); } };
  }

  /* ---- clicking a line or an axis */
  const lineOf = col => (C?.S || []).find(s => s.col === col) || C?.raw.find(s => s.col === col);
  function linePop(ev, col) {
    const c = T().cols[col], xy = typeOf(P.type).xy, two = xy || P.type === 'combo'; const p = pop(at(ev), '', { width: 372, label: c.name }); if (!p) return;
    popPaint = () => {
      if (document.activeElement?.closest?.('.pl-pop') && document.activeElement.matches('input')) return; const o = opts(col), s = lineOf(col), L = plotLook(); if (!s) { UI.close(); return; }
      p.innerHTML = `${C.G ? `<h5>${esc(c.name)}, one per ${esc(C.G.name)}</h5>` : `<label>Name in the key<input data-k="name" value="${esc(o.name || c.name)}"></label><div class="sws">${L.hues.map((h, i) => `<button type="button" class="sw" data-c="${i}" style="--c:${h}" aria-label="Colour ${i + 1}" aria-pressed="${s.color === h}"></button>`).join('')}</div>`}
        ${xy ? `<div class="fldr"><span>Draw as</span>${seg('marks', [['line', 'Line'], ['points', 'Points'], ['both', 'Both']], o.marks || ({ line: 'line', points: 'points', both: 'both', smooth: 'line', step: 'line', band: 'line', doubley: 'line', area: 'line', bubble: 'points' })[P.type])}</div><div class="fldr"><span>Error bars</span>${seg('err', [['bars', 'Bars'], ['band', 'Band'], ['none', 'Off']], o.err || 'bars')}</div>` : ''}
        <div class="row">${two ? `<button type="button" data-a="side">Move to the ${P.roles[col] === 'y' ? 'right' : 'left'} axis</button>` : ''}${canFit(P.type, C) ? '<button type="button" data-a="fit">Fit a curve…</button>' : ''}${canMark(P.type, C) ? '<button type="button" data-a="out">Outliers…</button>' : ''}</div>`;
      const n = q$('[data-k=name]', p); if (n) n.onchange = () => edit(q => setOpt(q.opt, col, 'name', n.value.trim() || undefined), { keepView: true });
    }; popPaint(); UI.place();
    p.onclick = e => { const b = e.target.closest('button'); if (!b) return; const sg = b.closest('[data-seg]')?.dataset.seg; if (sg) edit(q => setOpt(q.opt, col, sg, b.dataset.v), { keepView: true }); else if (b.dataset.c) edit(q => setOpt(q.opt, col, 'color', +b.dataset.c), { keepView: true }); else { const r = p.getBoundingClientRect(), a = { x: r.left, y: r.top }; UI.close(); if (b.dataset.a === 'side') setRole([col], P.roles[col] === 'y' ? 'y2' : 'y'); else (b.dataset.a === 'fit' ? fitPop : outPop)(a, col); } };
  }
  function axisAt(e) {
    const L = gd?._fullLayout; if (!L?.xaxis?._length || !L.yaxis || typeOf(P.type).d3) return null; const a = gd.getBoundingClientRect(), k = a.width / gd.offsetWidth || 1, x = (e.clientX - a.left) / k, y = (e.clientY - a.top) / k, W0 = gd.offsetWidth, H0 = gd.offsetHeight;
    const X = L.xaxis, Y = L.yaxis, l = X._offset, r = l + X._length, t = Y._offset, b = t + Y._length, foot = P.read && canRead(P.type, C) ? 30 * L.font.size / 13 : 0; if (x < l && y > t && y < b) return ['y', 0, t, l, Y._length]; if (L.yaxis2?.side === 'right' && x > r && y > t && y < b) return ['y2', r, t, W0 - r, Y._length]; if (y > b && y < H0 - foot && x > l && x < r) return ['x', l, b, X._length, H0 - foot - b]; return null;
  }
  function axisClicks() {
    const box = q$('.pl-slide'), hl = document.createElement('div'); hl.className = 'pl-ax'; hl.hidden = true; box.append(hl); let from = null;
    box.onpointermove = e => { const k = from ? null : axisAt(e); hl.hidden = !k; if (k) Object.assign(hl.style, { left: k[1] + 2 + 'px', top: k[2] + 'px', width: k[3] - 4 + 'px', height: k[4] - 2 + 'px' }); }; box.onpointerleave = () => { hl.hidden = true; };
    box.addEventListener('pointerdown', e => { const hit = axisAt(e), up = z => { removeEventListener('pointerup', up, true); from = null; if (hit && Math.hypot(z.clientX - e.clientX, z.clientY - e.clientY) < 5) setTimeout(() => axisPop(hit[0], z), 0); }; from = hit; addEventListener('pointerup', up, true); }, true);
  }
  function axisPop(k, ev) {
    const a = P.opt.ax?.[k] || {}, L = gd._fullLayout, ax = { x: L.xaxis, y: L.yaxis, y2: L.yaxis2 }[k], text = a.title ?? (ax.title.text || '').replace(/<[^>]*>|●/g, '').trim(), n = ['linear', 'log'].includes(ax.type);
    const p = pop(at(ev), `<label>Axis title<input data-focus data-k="title" value="${esc(text)}"></label>${n ? `<div class="fldr"><span>Scale</span>${seg('log', [['', 'Even'], ['1', 'Log']], a.log ? '1' : '')}</div><div class="fldr"><span>From</span><input data-k="lo" inputmode="decimal" value="${a.lo ?? ''}" placeholder="auto" aria-label="From"><span>to</span><input data-k="hi" inputmode="decimal" value="${a.hi ?? ''}" placeholder="auto" aria-label="To"></div>${k === 'x' ? '' : `<label class="chk"><input type="checkbox" data-k="zero"${a.zero ? ' checked' : ''}> Start at zero</label>`}` : ''}`, { width: 330, label: 'Axis' }); if (!p) return;
    const val = x => { const n2 = num(x.value.trim()); return x.value.trim() === '' || !Number.isFinite(n2) ? null : n2; };
    p.onchange = e => { const x = e.target, f = x.dataset.k; if (f === 'title') setAx(k, { title: x.value }); else if (f === 'zero') setAx(k, { zero: x.checked }); else if (f) setAx(k, { lo: val(q$('[data-k=lo]', p)), hi: val(q$('[data-k=hi]', p)) }); };
    p.onclick = e => { const b = e.target.closest('[data-seg] button'); if (b) { setAx(k, { log: b.dataset.v }); q$$('[data-seg] button', p).forEach(x => x.setAttribute('aria-pressed', x === b)); } };
  }

  /* ---- fitting. These windows open beside the plot, so each change is seen on it. */
  const beside = a => phone() || u.wall ? a : { getBoundingClientRect: () => { const r = q$('.pl-view').getBoundingClientRect(), t = q$('.pl-tools').getBoundingClientRect(); return { left: r.left - 440, bottom: t.bottom - 4, top: t.top, width: 0 }; }, focus: () => q$('[data-do=fit],[data-do=out]')?.focus(), dataset: a.dataset };
  const whose = (col, list) => list.length > 1 ? `<label>For<select data-k="col"><option value="">Every line</option>${list.map(s => `<option value="${s.col}"${s.col === col ? ' selected' : ''}>${esc(s.base)}</option>`).join('')}</select></label>` : '', perCol = list => [...new Map(list.map(s => [s.col, s])).values()];
  const MODEL_GROUPS = [['Lines', ['line', 'poly2', 'poly3', 'poly4', 'poly5']], ['Curves', ['exp', 'power', 'log', 'sat', 'logistic', 'sine']], ['Peaks', ['gauss', 'lorentz']], ['Other', ['avg', 'own']]];
  const others = () => deck.scenes.flatMap(x => plotsOf(x).filter(o => o.id !== P.id).map(o => { const q = plotParts(o, {}, { plain: true, fs: 13 }); return q.t ? { s: x, p: o, C: partsC(q) } : null; })).filter(o => o && canFit(o.p.type, o.C));
  const plotLabel = o => `${slideNum(o.s)} ${sceneName(o.s)}${plotsOf(o.s).length > 1 ? ': ' + plotName(o.p) : ''}`;
  function fitPop(a, col = null) {
    const p = pop(beside(a), '', { width: 430, label: 'Fit a curve' }); if (!p) return; let sel = col; const F = () => sel == null ? P.opt.all?.fit || (perCol(C.S).length === 1 ? opts(C.S[0].col).fit : null) || {} : opts(sel).fit || {}, set = (o, more) => edit(q => { const n = { ...F(), ...o }; for (const k of Object.keys(n)) if (n[k] == null || n[k] === '' || n[k] === false) delete n[k]; setOpt(q.opt, sel, 'fit', n.model ? n : sel == null ? undefined : { model: '' }); }, { keepView: true, ...more });
    popPaint = () => {
      if (!C || !canFit(P.type, C)) { UI.close(); return; } const act = document.activeElement, key = p.contains(act) && act.dataset.k; if (act?.matches('input[type=text],input:not([type])') && key && act.dataset.dirty) return; const f = F(), lines = perCol(C.S), mine = C.S.filter(s => sel == null || s.col === sel), m = MODELS[f.model], unit = C.xa?.unit || '', avg = f.model === 'avg', rest = others(), from = rest.flatMap(o => perCol(o.C.S).flatMap(s => s.fit && !s.fit.bad ? [{ ...o, col: s.base }] : [])), top = p.scrollTop;
      p.innerHTML = `${whose(sel, lines)}<label>Curve<select data-k="model" data-focus><option value="">None</option>${MODEL_GROUPS.map(([g, l]) => `<optgroup label="${g}">${l.map(k => `<option value="${k}"${f.model === k ? ' selected' : ''}>${esc(MODELS[k].name)}</option>`).join('')}</optgroup>`).join('')}</select></label>
        ${f.model === 'own' ? `<label>y =<input data-k="expr" value="${esc(f.expr || '')}" placeholder="a*exp(-x/t) + c" spellcheck="false"></label><p>Use x and any names for the numbers to find. sqrt, exp, ln, log, sin, cos, abs and pi work.</p>` : m && !avg ? `<p>${esc(m.eq)}</p>` : ''}
        ${m ? `${mine.map(s => results(s, f, sel, mine.length)).join('')}
        ${avg ? `<div class="fldr"><span>Each point averages</span><input data-k="span" inputmode="numeric" value="${f.span || ''}" placeholder="5" aria-label="Number of readings"><span>readings</span></div>` : ''}
        <div class="fldr"><span>Fit from</span><input data-k="from" inputmode="decimal" value="${f.from ?? ''}" placeholder="start" aria-label="Fit from"><span>to</span><input data-k="to" inputmode="decimal" value="${f.to ?? ''}" placeholder="end" aria-label="Fit to"><span>${esc(unit)}</span>${v.r?.xaxis && C.xa ? '<button type="button" data-a="shown">Part on show</button>' : ''}</div>
        ${avg ? '' : `<label class="chk"><input type="checkbox" data-k="ci"${f.ci ? ' checked' : ''}> Show the 95% confidence band</label><label class="chk"><input type="checkbox" data-k="ext"${f.ext ? ' checked' : ''}> Draw the curve across the whole plot</label>${mine.some(s => s.ep) ? `<label class="chk"><input type="checkbox" data-k="weight"${f.weight ? ' checked' : ''}> Points with small error bars count for more</label>` : ''}${!C.S.some(s => s.axis === 'y2') && typeOf(P.type).xy && !['panels', 'stack', 'area'].includes(P.type) ? `<label class="chk"><input type="checkbox" data-k="res"${P.opt.res ? ' checked' : ''}> Show residuals underneath</label>` : ''}`}
        ${P.swap?.length && !avg ? swapFits(sel) : ''}
        <div class="fldr"><span>Results on the plot</span>${seg('facts', [['full', 'Full'], ['short', 'Short'], ['off', 'Off']], P.opt.facts || 'full')}</div>
        ${rest.length ? `<h5>Also show this curve on</h5><div class="pl-ticks">${rest.map(o => `<label class="chk"><input type="checkbox" data-on="${esc(o.p.id)}"${mine.every(s => (P.on[o.p.id] || []).some(c => c[0] === s.base && (c[1] ?? null) === (s.group ?? null))) ? ' checked' : ''}> ${esc(plotLabel(o))}</label>`).join('')}</div>` : ''}
        <div class="row"><button type="button" data-a="copy">Copy the results</button><button type="button" data-a="points">Copy the curve as cells</button></div>` : ''}
        ${from.length ? `<h5>Show curves from other plots here</h5><div class="pl-ticks">${from.map((o, i) => `<label class="chk"><input type="checkbox" data-from="${i}"${(P.curves || []).some(c => c.pid === o.p.id && c.col === o.col) ? ' checked' : ''}> ${esc(o.col)}, ${esc(plotLabel(o))}</label>`).join('')}</div>` : ''}`;
      p.scrollTop = top; p.from = from; if (key) q$(`[data-k="${key}"]`, p)?.focus({ preventScroll: true }); UI.place();
    }; popPaint(); q$('[data-focus]', p)?.focus({ preventScroll: true });
    p.oninput = e => { if (e.target.matches('input:not([type=checkbox])')) e.target.dataset.dirty = '1'; };
    p.onchange = e => {
      const x = e.target, k = x.dataset.k; delete x.dataset.dirty; const n = x.value.trim() === '' ? null : num(x.value);
      if (k === 'col') { sel = x.value === '' ? null : +x.value; popPaint(); } else if (k === 'model') set({ model: x.value, fix: null, start: null, ...(x.value === 'own' && !F().expr && { expr: 'a*exp(-x/t) + c' }) }); else if (k === 'expr') set({ expr: x.value, fix: null }); else if (['from', 'to', 'span'].includes(k)) set({ [k]: Number.isFinite(n) ? n : null }); else if (['ci', 'ext', 'weight'].includes(k)) set({ [k]: x.checked }); else if (k === 'res') edit(q => { if (x.checked) q.opt.res = true; else delete q.opt.res; }, { keepView: true, quick: true });
      else if (x.dataset.fix) { const fix = { ...F().fix }; Number.isFinite(n) ? fix[x.dataset.fix] = n : delete fix[x.dataset.fix]; set({ fix: Object.keys(fix).length ? fix : null }); }
      else if (x.dataset.on) edit(q => { const id = x.dataset.on, mine = C.S.filter(s => sel == null || s.col === sel).map(s => [s.base, s.group ?? null]), same = (c, m) => c[0] === m[0] && (c[1] ?? null) === m[1], rest = (q.on[id] || []).filter(c => !mine.some(m => same(c, m))); q.on[id] = x.checked ? [...rest, ...mine] : rest; }, { keepView: true, quick: true });
      else if (x.dataset.from) edit(q => { const o = p.from[+x.dataset.from], rest = (q.curves || []).filter(c => !(c.pid === o.p.id && c.col === o.col)); q.curves = x.checked ? [...rest, ...o.C.S.filter(s => s.base === o.col && s.fit && !s.fit.bad).map(s => ({ sid: o.s.id, pid: o.p.id, col: o.col, ...(s.group != null && { group: s.group }) }))] : rest; }, { keepView: true, quick: true });
    };
    p.onclick = e => {
      const b = e.target.closest('button'); if (!b) return; const sg = b.closest('[data-seg]')?.dataset.seg, k = b.dataset.a, S1 = C.S.filter(s => (sel == null || s.col === sel) && s.fit && !s.fit.bad); if (sg === 'facts') { edit(q => { q.opt.facts = b.dataset.v; }, { keepView: true, quick: true }); return; }
      if (k === 'shown') { const r = winOf(C, v, !!P.opt?.ax?.x?.log); set({ from: +r[0].toPrecision(5), to: +r[1].toPrecision(5) }); }
      if (k === 'copy') { toSystemClipboard(S1.map(s => [s.name, ...PlotKit.facts(s)].join('\n') + '\n' + s.fit.par.map(q => [q.k, q.v, q.fixed ? 'held' : q.se, q.unit].join('\t')).join('\n')).join('\n\n')); note('Results copied'); }
      if (k === 'points') { const xs = S1.map(s => Array.from({ length: 101 }, (_, i) => s.fit.lo + (s.fit.hi - s.fit.lo) * i / 100)); toSystemClipboard([S1.flatMap(s => [C.xa.from ? `x (${C.xa.unit})` : PlotData.heading(C.X || { name: 'x', unit: '' }), `Fit of ${s.name}${s.unit ? ` (${s.unit})` : ''}`]).join('\t'), ...Array.from({ length: 101 }, (_, i) => S1.flatMap((s, j) => [+xs[j][i].toPrecision(8), +s.fit.f(xs[j][i]).toPrecision(8)]).join('\t'))].join('\n')); note('101 points along the curve copied: paste them into a spreadsheet'); }
      if (b.dataset.hold) { const s = S1.find(q => q.fit.par.some(z => z.k === b.dataset.hold)), z = s?.fit.par.find(q => q.k === b.dataset.hold), fix = { ...F().fix }; if (b.dataset.hold in fix) delete fix[b.dataset.hold]; else if (z) fix[b.dataset.hold] = +z.v.toPrecision(4); set({ fix: Object.keys(fix).length ? fix : null }); }
    };
  }
  function swapFits(sel) {
    const rows = plotSources(P).map((src, i) => { const q = plotParts(P, { src: i }, { ...look, plain: true, fs: 13 }); if (!q.t) return null; const s = partsC(q).S.find(x => (sel == null || x.col === sel) && x.fit && !x.fit.bad); return s ? [src.name || sourceName(book(src.d)?.d, src.s), s.fit] : null; }).filter(Boolean);
    if (rows.length < 2) return '';
    return `<h5>Across switched sheets</h5><table class="par"><tbody>${rows.map(([nm, F]) => `<tr><th>${esc(nm)}</th><td>${F.par.map(q => `${esc(q.k)} = ${esc(q.fixed ? fmt(q.v) : pm(q.v, q.se))}`).join(', ')}${F.r2 != null ? `, R² ${F.r2.toFixed(3)}` : ''}</td></tr>`).join('')}</tbody></table>`;
  }
  function results(s, f, sel, n) {
    const F = s.fit; if (!F) return ''; const head = n > 1 ? `<h5><i style="background:${s.color}"></i>${esc(s.name)}</h5>` : ''; if (F.bad) return `${head}<p class="bad">${esc(F.bad)}</p>`; if (!F.par.length) return `${head}<p>${esc(F.eq)}, ${plural(F.n, 'point')}</p>`;
    return `${head}<table class="par"><tbody>${F.par.map(q => `<tr><th>${esc(q.k)}</th><td>${q.fixed && n === 1 ? `<input data-k="fix-${esc(q.k)}" data-fix="${esc(q.k)}" value="${+q.v.toPrecision(6)}" aria-label="Value of ${esc(q.k)}">` : esc(q.fixed ? fmt(q.v) : pm(q.v, q.se))} ${esc(q.unit)}</td><td>${n === 1 ? `<button type="button" data-hold="${esc(q.k)}" aria-pressed="${!!q.fixed}" title="Keep this number and fit the others">${q.fixed ? 'Held' : 'Hold'}</button>` : ''}</td></tr>`).join('')}</tbody></table><p>${[F.r2 != null && `R² ${F.r2.toFixed(4)}`, `points sit ${fmt(F.rmse, 3)}${s.unit ? ' ' + esc(s.unit) : ''} (1 SD) from the curve`, plural(F.n, 'point')].filter(Boolean).join(', ')}</p>${F.loose ? '<p class="bad">These points do not settle every number of this curve. Hold one of them, or choose a curve with fewer.</p>' : ''}`;
  }
  /* A curve that came from another plot. */
  function curvePop(ev, key) {
    const i = (P.curves || []).findIndex((c, k) => c.pid + k === key), c = P.curves?.[i]; if (!c) return; const L = plotLook(), name = parts.extra.find(e => e.key === key)?.name || ''; const p = pop(at(ev), `<label>Name in the key<input data-k="name" value="${esc(name)}"></label><div class="sws">${L.hues.map((h, k) => `<button type="button" class="sw" data-c="${k}" style="--c:${h}" aria-label="Colour ${k + 1}"></button>`).join('')}</div><div class="row"><button type="button" data-a="del">Take this curve off</button></div>`, { width: 330, label: 'Curve' }); if (!p) return;
    q$('input', p).onchange = e => edit(q => { q.curves[i].name = e.target.value.trim(); if (!q.curves[i].name) delete q.curves[i].name; }, { keepView: true, quick: true }); p.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.c) edit(q => { q.curves[i].color = +b.dataset.c; }, { keepView: true, quick: true }); else { UI.close(); edit(q => { q.curves.splice(i, 1); }, { keepView: true, quick: true }); } };
  }
  function boxPop(a) { const p = pop(a, `<div class="fldr"><span>Results on the plot</span>${seg('facts', [['full', 'Full'], ['short', 'Short'], ['off', 'Off']], P.opt.facts || 'full')}</div><div class="row"><button type="button" data-a="auto">Put it in the emptiest corner</button></div><p>Drag the box to move it.</p>`, { width: 330, label: 'Results' }); if (p) p.onclick = e => { const b = e.target.closest('button'); if (!b) return; UI.close(); edit(q => { if (b.dataset.v) q.opt.facts = b.dataset.v; else delete q.opt.box; }, { keepView: true, quick: true }); }; }

  /* ---- outliers */
  function outPop(a, col = null) {
    const p = pop(beside(a), '', { width: 430, label: 'Outliers' }); if (!p) return; let sel = col; const all = () => typeOf(P.type).spread || P.type === 'hist' ? C.raw : C.S, O = () => sel == null ? P.opt.all?.out || (perCol(all()).length === 1 ? opts(all()[0].col).out : null) || {} : opts(sel).out || {}, set = o => edit(q => { const kept = sel == null ? Object.entries(q.opt.col || {}).filter(([, v]) => v.out?.mask?.length).map(([i, v]) => [i, v.out.mask]) : []; const n = { ...O(), ...o }; for (const k of Object.keys(n)) if (n[k] == null || n[k] === '' || n[k] === false || Array.isArray(n[k]) && !n[k].length) delete n[k]; setOpt(q.opt, sel, 'out', n.by || n.mask?.length ? n : sel == null ? undefined : { by: '' }); for (const [i, mask] of kept) setOpt(q.opt, i, 'out', { ...(q.opt.all?.out || {}), mask }); }, { keepView: true });
    popPaint = () => {
      if (!C || !canMark(P.type, C)) { UI.close(); return; } const act = document.activeElement, key = p.contains(act) && act.dataset.k; if (key && act.dataset.dirty) return; const o = O(), F = canFit(P.type, C), mine = all().filter(s => sel == null || s.col === sel), hasFit = mine.some(s => s.fit && !s.fit.bad), t = T(), top = p.scrollTop, k = o.k ?? (o.by === 'z' ? 3.5 : 3), unit = mine[0]?.unit || 'value';
      const found = mine.flatMap(s => s.flags.map(i => [s, s.x[i], s.y[i]])), n = mine.reduce((m, s) => m + (s.flags.length || s.hid || 0), 0), nMask = mine.reduce((m, s) => m + (s.masked?.length || 0), 0);
      p.innerHTML = `${whose(sel, perCol(all()))}<div class="fldr"><span>Find them by</span>${seg('by', [['', 'Off'], ...(F ? [['fit', 'Distance from the fit']] : []), ['z', 'Modified z-score']], o.by || '')}</div>
        ${o.by === 'fit' && !hasFit ? `<p class="bad">This needs a fitted curve.</p><div class="row"><button type="button" data-a="line">Fit a straight line</button><button type="button" data-a="fit">Choose a curve…</button></div>` : ''}
        ${o.by === 'fit' ? `<div class="fldr"><span>Further than</span><input data-k="k" inputmode="decimal" value="${k}" aria-label="Threshold"><select data-k="unit" aria-label="Measured in">${[['sd', 'SD of the fit'], ['abs', unit], ['pct', '% of the fit']].map(([q, l]) => `<option value="${q}"${(o.unit || 'sd') === q ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>` : ''}
        ${o.by === 'z' ? `<div class="fldr"><span>Score above</span><input data-k="k" inputmode="decimal" value="${k}" aria-label="Threshold"></div>${hasFit ? `<div class="fldr"><span>Scored on</span>${seg('of', [['fit', 'Distance from the fit'], ['values', 'The readings']], o.of || 'fit')}</div>` : ''}<p>Modified z-score: 0.6745 × distance from the median ÷ the median distance. One wild reading cannot hide itself. 3.5 is the usual limit.${C.xk === 'text' && C.dup ? ` Each ${esc(C.X.name.toLowerCase())} is scored on its own.` : ''}</p>` : ''}
        ${typeOf(P.type).xy || P.type === 'points' ? `<div class="row"><button type="button" data-a="mask" aria-pressed="${!!u.masking}">${u.masking ? 'Done masking' : 'Click points on plot to mask'}</button>${nMask ? `<button type="button" data-a="unmask">Clear ${nMask} masked</button>` : ''}</div>` : ''}
        ${o.by || nMask ? `<div class="fldr"><span>Then</span>${seg('show', [['mark', 'Ring them'], ['hide', 'Take them off the plot']], o.show || 'mark')}</div>${o.by && hasFit ? `<label class="chk"><input type="checkbox" data-k="refit"${o.refit ? ' checked' : ''}> Leave them out of the fit and fit again</label>` : o.by && C.dup ? `<label class="chk"><input type="checkbox" data-k="refit"${o.refit ? ' checked' : ''}> Leave them out of the averages</label>` : ''}
          ${o.by ? `<h5>${mine.every(s => s.why) ? '' : n ? plural(n, 'outlier') : 'No outliers at this limit'}</h5>${found.length ? `<table class="par"><tbody>${found.slice(0, 8).map(([s, x, y]) => `<tr><th><i style="background:${s.color}"></i>${esc(s.name)}</th><td>${esc(typeof x === 'number' ? fmt(x) : x)} ${esc(C.X?.unit || '')}</td><td>${fmt(y)} ${esc(s.unit)}</td></tr>`).join('')}</tbody></table>${found.length > 8 ? `<p>and ${found.length - 8} more</p>` : ''}` : ''}` : ''}` : ''}`;
      p.scrollTop = top; if (key) q$(`[data-k="${key}"]`, p)?.focus({ preventScroll: true }); UI.place();
    }; popPaint();
    p.oninput = e => { if (e.target.dataset.k === 'k') e.target.dataset.dirty = '1'; };
    p.onchange = e => { const x = e.target, k = x.dataset.k; delete x.dataset.dirty; if (k === 'col') { sel = x.value === '' ? null : +x.value; u.maskCol = sel; popPaint(); } else if (k === 'k') { const n = num(x.value); set({ k: n > 0 ? n : null }); } else if (k === 'unit') set({ unit: x.value, k: x.value === 'sd' ? 3 : x.value === 'pct' ? 10 : +(3 * (C.S.find(s => (sel == null || s.col === sel) && s.fit && !s.fit.bad)?.fit.rmse || 1)).toPrecision(2) }); else if (k === 'refit') set({ refit: x.checked }); };
    p.onclick = e => { const b = e.target.closest('button'); if (!b) return; const sg = b.closest('[data-seg]')?.dataset.seg; if (sg === 'by') set({ by: b.dataset.v, k: null, unit: null, ...(b.dataset.v === '' && { refit: null, of: null }) }); else if (sg) set({ [sg]: b.dataset.v }); else if (b.dataset.a === 'mask') { u.masking = !u.masking; u.maskCol = sel; note(u.masking ? 'Click any point on the plot to mask or unmask it from the fit' : ''); popPaint(); } else if (b.dataset.a === 'unmask') edit(q => { for (const s of all().filter(x => sel == null || x.col === sel)) { const cur = q.opt.col?.[s.col]?.out; if (cur?.mask) { delete cur.mask; if (!cur.by) delete q.opt.col[s.col].out; } } if (sel == null && q.opt.all?.out?.mask) { delete q.opt.all.out.mask; if (!q.opt.all.out.by) delete q.opt.all.out; } }, { keepView: true }); else if (b.dataset.a === 'line') edit(q => setOpt(q.opt, sel, 'fit', { model: 'line' }), { keepView: true }); else if (b.dataset.a === 'fit') { const r = p.getBoundingClientRect(); UI.close(); fitPop({ x: r.left, y: r.top }, sel); } };
  }

  /* ---- buttons on the plot that show the same graph from another sheet */
  function twins() { const t = T(), need = P.cols.length ? P.cols.filter((n, i) => P.roles[i] !== '-') : [], fits = x => { const free = x.cols.map(c => c.name); return need.every(n => { const i = free.indexOf(n); if (i >= 0) free[i] = null; return i >= 0; }) || x.cols.length === t.cols.length && x.cols.every((c, i) => P.roles[i] === '-' || c.kind === t.cols[i].kind && c.unit === t.cols[i].unit); };
    return sheetsAll().filter(({ b, sheet, t: x }) => !(b.key === P.data && sheet === P.sheet) && (b.key === P.data || b.group !== 'example' || book(P.data)?.group === 'example') && x.cols.length && fits(x) && (b.key === P.data || need.every(n => x.cols.some(c => c.name === n)))); }
  function swapPop(a) {
    const list = twins(), has = q => (P.swap || []).find(w => w.d === q.b.key && w.s === q.sheet), p = pop(a, '', { width: 380, label: 'Switch the data' }); if (!p) return;
    popPaint = () => { p.innerHTML = list.length ? `<p>Buttons on the plot show the same graph from another sheet, on the same axes.</p><div class="pl-ticks"><label class="chk"><input type="checkbox" checked disabled> ${esc(sourceName(book(P.data).d, P.sheet))}</label>${list.map((q, i) => `<label class="chk"><input type="checkbox" data-i="${i}"${has(q) ? ' checked' : ''}> ${esc(sourceName(q.b.d, q.sheet))}${q.b.key === P.data ? '' : ` <small>${esc(q.b.name)}</small>`}</label>`).join('')}</div>` : '<p>No other open sheet has the same headings. Open the file with the other run or batch first, and it appears here.</p>'; UI.place(); }; popPaint();
    p.onchange = e => { const q = list[+e.target.dataset.i]; if (!q) return; edit(d => { d.swap = e.target.checked ? [...(d.swap || []), { d: q.b.key, s: q.sheet, name: sourceName(q.b.d, q.sheet) }] : d.swap.filter(w => !(w.d === q.b.key && w.s === q.sheet)); }, { quick: true }); };
  }
  function morePop(a) {
    const p = pop(a, `<label>Title above the plot<input data-k="title" value="${esc(P.opt.title || '')}" placeholder="None"></label><div class="fldr"><span>Text size</span>${seg('size', [['s', 'Small'], ['', 'Normal'], ['l', 'Large']], P.opt.size || '')}</div><label class="chk"><input type="checkbox" data-k="key"${P.opt.key === false ? '' : ' checked'}> Key, when there is more than one line</label>${host ? `<div class="fldr"><span>Shape</span>${seg('shape', SHAPES.map(([k, n]) => [k, n]), SHAPES.find(q => q[2] === P.w && q[3] === P.h)?.[0])}</div>` : ''}${sourceForm(P)}<p>Click an axis on the plot to change its title, scale or limits, and a line for its name and colour.</p>`, { width: host ? 400 : 340, label: 'Labels' }); if (!p) return;
    p.onchange = e => { if (e.target.dataset.src) { q$('.src-more', p).hidden = !q$('[data-src=on]', p).checked; edit(q => readSource(q, p), { quick: true, keepView: true }); return; } const k = e.target.dataset.k; if (k === 'title') edit(q => { q.opt.title = e.target.value.trim(); if (!q.opt.title) delete q.opt.title; }, { quick: true, keepView: true }); else if (k === 'key') edit(q => { if (e.target.checked) delete q.opt.key; else q.opt.key = false; }, { quick: true, keepView: true }); };
    p.onclick = e => { const b = e.target.closest('[data-seg] button'); if (!b) return; const wide = b.closest('[data-seg]').dataset.seg === 'shape' && SHAPES.find(q => q[0] === b.dataset.v); edit(q => { if (wide) Object.assign(q, { w: wide[2], h: wide[3] }); else if (b.dataset.v) q.opt.size = b.dataset.v; else delete q.opt.size; }, { quick: true, keepView: true }); q$$('button', b.closest('[data-seg]')).forEach(x => x.setAttribute('aria-pressed', x === b)); };
  }
  const SHAPES = [['wide', 'Wide', 1408, 610], ['half', 'Half a slide', 684, 610], ['square', 'Square', 610, 610], ['full', 'Whole slide', 1600, 900]];
  function recipePop(a) {
    const p = pop(a, '', { width: 390, label: 'Recipes' }), t = T(); if (!p) return;
    const paint = () => { const list = Recipes.all().map(r => ({ r, ok: t && Recipes.fits(r, t) })).sort((x, y) => y.ok - x.ok); p.innerHTML = `<p>A recipe keeps the columns, graph, styling, fits and outlier limits. A file with the same headings then gets the same plot.</p>${t ? `<form class="fldr"><input data-k="name" value="${esc(P.recipe || (C && plotName({ ...P, data: null })) || '')}" placeholder="Name" aria-label="Recipe name"><button class="main">Save this one</button></form>` : ''}${list.length ? `<div class="pl-recipes">${list.map(({ r, ok }) => `<div><button type="button" data-use="${r.id}"${ok ? '' : ' disabled'}><b>${esc(r.name)}</b><small>${esc(typeOf(r.type).name)}: ${esc(Recipes.needs(r).slice(0, 4).join(', '))}${ok ? '' : t ? ', not all in this sheet' : ''}</small></button><button type="button" data-drop="${r.id}" aria-label="Forget ${esc(r.name)}">✕</button></div>`).join('')}</div>` : ''}<div class="row">${list.length ? '<button type="button" data-a="exp">Export JSON</button>' : ''}<button type="button" data-a="imp">Import JSON…</button></div>`; UI.place(); }; paint();
    p.onsubmit = e => { e.preventDefault(); const n = q$('[data-k=name]', p).value.trim(); if (!n) return; Recipes.save({ ...P, cols: t.cols.map(c => c.name) }, n); P.recipe = n; note(`Saved “${n}”`); UI.close(); };
    p.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.a === 'exp') { download('sidequest-recipes.json', JSON.stringify(Recipes.all(), null, 2), 'application/json'); note('Recipes exported'); return; }
      if (b.dataset.a === 'imp') { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json'; i.onchange = async () => { const f = i.files[0]; if (!f) return; try { const got = JSON.parse(await f.text()); if (!Array.isArray(got)) throw Error('Not a recipes file'); const ok = got.filter(r => r && typeof r.name === 'string' && typeof r.type === 'string' && Array.isArray(r.cols) && Array.isArray(r.roles)); if (!ok.length) throw Error('No valid recipes in file'); const names = new Set(ok.map(r => r.name)), merged = [...ok.map(r => ({ ...r, id: r.id || uid('r') })), ...Recipes.all().filter(r => !names.has(r.name))]; Recipes.keep(merged); paint(); note(`Imported ${plural(ok.length, 'recipe')}`); } catch (err) { note(err.message); } }; i.click(); return; }
      if (b.dataset.drop) { Recipes.drop(b.dataset.drop); paint(); return; }
      if (b.dataset.use) { const r = Recipes.all().find(x => x.id === b.dataset.use); UI.close(); edit(q => { Recipes.apply(q, r, t); q.recipe = r.name; }); }
    };
  }

  /* ---- graph types: a strip of the ones that fit, and a wall of all of them */
  function tile(t) {
    const no = t.need(C), key = JSON.stringify(no ? ['x', t.id, parts.look.key] : [parts.t.key, P.roles, P.errOf, t.id, plotLook().key, (({ all, col }) => { const strip = o => { const { fit, out, ...r } = o || {}; return r; }; return [strip(all), Object.entries(col || {}).map(([k, o]) => [k, strip(o)])]; })(P.opt)]), L = plotLook();
    const make = () => { if (no) { const x = PlotData.picture(t.ex); return PlotKit.mini(t.id, x.t, x.roles, {}, L, {}); } return PlotKit.mini(t.id, parts.t, parts.roles, parts.errOf, L, parts.opt); };
    return `<button type="button" class="tile${no ? ' no' : ''}" data-g="${t.id}" aria-pressed="${t.id === P.type}">${thumbImg(key, make)}<span>${t.name}${no ? `<small>${no}</small>` : ''}</span></button>`;
  }
  function drawTypes() {
    const w = q$('.pl-strip'), wall = q$('.pl-wall'); el.style.setProperty('--bg', plotLook().bg); el.classList.toggle('walled', !!u.wall && !!T()); wall.hidden = !(u.wall && C); if (!C) { w.innerHTML = ''; wall.innerHTML = ''; return; } const left = w.scrollLeft, top = wall.scrollTop;
    const ok = SHORT.map(typeOf).filter(t => !t.need(C)), show = ok.slice(0, 14); if (!show.some(t => t.id === P.type)) show.splice(-1, 1, typeOf(P.type));
    w.innerHTML = [...show].reverse().map(tile).reverse().join('') + `<button type="button" class="tile all" data-do="wall">${u.wall ? 'Close the list' : `All ${TYPES.length} types`}</button>`; w.scrollLeft = left;
    if (!wall.hidden) { const fams = [...new Set(TYPES.map(t => t.fam))]; wall.innerHTML = `<div class="pl-wtop">${seg('fam', [['', 'All'], ...fams.map(f => [f, f])], u.fam)}<label class="chk"><input type="checkbox" data-k="fits"${u.fits ? ' checked' : ''}> Only what fits my data</label></div><div class="tiles">${TYPES.filter(t => (!u.fam || t.fam === u.fam) && (!u.fits || !t.need(C))).sort((x, y) => !!x.need(C) - !!y.need(C)).map(tile).join('')}</div>`; wall.scrollTop = top; }
  }
  function pickType(id) { const no = typeOf(id).need(C); if (no) { note(`${typeOf(id).name}: ${no.replace(/^./, c => c.toLowerCase())}`); return; } edit(p => { p.type = id; if (p.steps && !typeOf(id).xy && !typeOf(id).d3) delete p.steps; }); q$(`.pl-strip [data-g="${id}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  async function reloadBook(key) {
    const b = book(key); if (!b?.d?.files) return; note(`Refreshing ${b.name}…`);
    try {
      if (deck.data?.[key]) { await PlotFolder.refresh([key]); b.d = deck.data[key]; }
      else { const n = await PlotFolder.read(b.d); b.d = { ...b.d, ...n }; }
      if (!Plotter.on) return; note(''); if (host) { shelve(); rebind(); draw(); } else if (P.data === key) use(key, P.sheet); else drawFiles();
    } catch (e) { note(e.message); }
  }

  /* ---- events */
  el.addEventListener('click', e => {
    const own = host && e.target.closest('[data-h]'); if (own) { host.act(own.dataset.h, own, e); return; }
    const b = e.target.closest('button,th.c'); if (!b) { if (u.sel.size && !e.target.closest('.pl-bar')) { u.sel.clear(); drawCols(); } return; } const d = b.dataset, sg = b.closest('[data-seg]')?.dataset.seg;
    if (u.sel.size && !b.closest('.pl-cols')) { u.sel.clear(); drawCols(); }
    if (sg) { const k = d.v; if (sg === 'tab') { u.tab = k; draw(); } else if (sg === 'find') { u.find = k; drawFiles(); if (k === 'cols') q$('.pl-q')?.focus(); } else if (sg === 'list') { u.list = !!k; u.sel.clear(); drawCols(); } else if (sg === 'fam') { u.fam = k; drawTypes(); } else if (sg === 'err') edit(p => setOpt(p.opt, null, 'err', k), { keepView: true }); return; }
    if (d.reload) { reloadBook(d.reload); return; }
    if (d.book != null) { choose(d.book, d.sheet); return; } if (d.g) { pickType(d.g); return; } if (d.r) { setRole([+d.i], d.r); return; } if (d.role) { setRole([...u.sel], d.role); return; } if (d.c != null && b.matches('th')) { const plain = host && !e.shiftKey && !e.ctrlKey && !e.metaKey; if (plain && twice('h' + d.c)) { u.sel.clear(); drawCols(); host.act('rename', { x: e.clientX, y: e.clientY }, e, +d.c); } else pickHead(+d.c, e); return; }
    if (d.step != null) { const i = +d.step; if (i && i === v.step) stepPop(b, i); else goStep(i); return; }
    ({ undo: () => step(past, future), redo: () => step(future, past), cancel, done, recipes: () => recipePop(b), file: () => pickDataFiles(list => { together(() => { const k = list.map(x => addBook(x, 'file'))[0]; place(k.key, k.d.sheets[0].name); }); }), paste: () => pastePop(b), trace: () => PlotTrace.open(null, bk => { together(() => { const k = addBook(bk, 'file'); place(k.key, ''); }); }), join, repeat, note: () => { const f = noteFn; note(''); f?.(); }, fit: () => fitPop(b), out: () => outPop(b), swap: () => swapPop(b), more: () => morePop(b), wall: () => { u.wall = !u.wall; drawTypes(); drawStage(); },
      keep: keepStep, reset: () => goStep(0), base: () => { const r = v.r; edit(p => { p.opt.ax = { ...p.opt.ax }; for (const [k, a] of [['x', 'xaxis'], ['y', 'yaxis'], ['y2', 'yaxis2']]) if (r[a] && r[a].every(x => typeof x === 'number')) p.opt.ax[k] = { ...p.opt.ax[k], ...(([lo, hi]) => ({ lo: +lo.toPrecision(4), hi: +hi.toPrecision(4) }))(p.opt.ax[k]?.log ? r[a].map(x => 10 ** x) : r[a]) }; }); } })[d.do]?.();
  });
  function pastePop(a) { const p = pop(a, '<p>Copy cells in Excel, Sheets or Origin, headings included, and paste them here.</p><textarea rows="7" data-focus spellcheck="false" aria-label="Cells"></textarea><div class="row"><button type="button" class="main">Use these cells</button></div>', { width: 420, label: 'Paste cells' }); if (!p) return; const t = q$('textarea', p), go = () => { if (takeText(t.value)) UI.close(); }; t.onpaste = () => setTimeout(go, 0); q$('button', p).onclick = go; }
  el.addEventListener('change', e => { const x = e.target, k = x.dataset.k; if (x.dataset.err) setRole([+x.dataset.err], x.value); else if (x.dataset.erron) edit(p => { p.errOf[+x.dataset.erron] = +x.value; }); else if (x.dataset.pickcol) { x.checked ? u.pick.add(x.dataset.pickcol) : u.pick.delete(x.dataset.pickcol); drawFiles(); } else if (k === 'pct') edit(p => setOpt(p.opt, null, 'pct', Math.max(0, +x.value || 0) || undefined), { keepView: true }); else if (k === 'read') edit(p => { if (x.checked) p.read = true; else delete p.read; }, { keepView: true, quick: true }); else if (k === 'fits') { u.fits = x.checked; drawTypes(); } });
  el.addEventListener('input', e => { if (e.target.matches('.pl-q')) { u.q = e.target.value; drawFiles(); } });
  el.addEventListener('toggle', e => { if (e.target.matches('[data-ex]')) u.ex = e.target.open; }, true);
  el.addEventListener('contextmenu', e => { const th = e.target.closest('th.c'); if (!th) return; e.preventDefault(); const i = +th.dataset.c; if (!u.sel.has(i)) u.sel = new Set([i]); u.last = i; drawCols(); host?.act('column', { x: e.clientX, y: e.clientY }, e); });
  addEventListener('keydown', e => {
    if (!Plotter.on || PlotTrace.on || e.target.closest?.('.ui-pop,#menu,#float-input,dialog') || host?.key(e)) return; const typing = e.target.matches?.('input:not([type=checkbox]),textarea,select'), th = e.target.closest?.('th.c'), key = e.key.toLowerCase(); e.stopImmediatePropagation();
    if ((e.ctrlKey || e.metaKey) && !typing && (key === 'z' || key === 'y')) { e.preventDefault(); key === 'y' || e.shiftKey ? step(future, past) : step(past, future); return; } if ((e.ctrlKey || e.metaKey) && key === 'enter' && !host) { e.preventDefault(); done(); return; }
    if (e.key === 'Escape') { if (UI.close()) return; if (u.sel.size) { u.sel.clear(); drawCols(); } else if (u.wall) { u.wall = false; drawTypes(); drawStage(); } else if (host) { if (u.shelf) { u.shelf = false; draw(); } } else if (!past.length) cancel(); return; }
    if (e.target.matches?.('.spl-hand')) { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) e.target.onkeydown?.(e); return; }
    if (th && !e.ctrlKey && !e.metaKey && !e.altKey) { const i = +th.dataset.c, r = { x: 'x', y: 'y', 1: 'y', 2: 'y2', e: 'e', z: 'z', g: 'g', l: 'l', s: 's', delete: '-', backspace: '-' }[key]; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickHead(i, e); } else if (r) { e.preventDefault(); setRole(u.sel.size ? [...u.sel] : [i], r); } else if (/^Arrow(Left|Right)$/.test(e.key)) { e.preventDefault(); q$(`th[data-c="${i + (e.key === 'ArrowLeft' ? -1 : 1)}"]`)?.focus(); } }
  }, true);
  addEventListener('paste', e => { if (!Plotter.on || PlotTrace.on || e.target.closest?.('input,textarea') || host?.paste(e)) return; e.stopImmediatePropagation(); const f = [...e.clipboardData.files]; if (f.some(x => x.type.startsWith('image/')) && !e.clipboardData.getData('text/plain')) { PlotTrace.open(f[0], bk => { together(() => { const k = addBook(bk, 'file'); place(k.key, ''); }); }); return; } e.preventDefault(); if (f.length && f.some(x => PlotData.canRead(x.name))) take(f); else takeText(e.clipboardData.getData('text/plain')); }, true);
  for (const n of ['copy', 'cut']) addEventListener(n, e => { if (Plotter.on && !forcedCopy) { if (host) host.copy(e); e.stopImmediatePropagation(); } }, true);
  const drop = on => { const d = q$('.pl-drop'); if (d) d.hidden = !on; };
  el.addEventListener('dragover', e => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); drop(true); } }); el.addEventListener('dragleave', e => { if (!el.contains(e.relatedTarget)) drop(false); });
  el.addEventListener('drop', e => { e.preventDefault(); drop(false); const f = [...(e.dataTransfer?.files || [])], pic = f.find(x => x.type.startsWith('image/')); if (pic) PlotTrace.open(pic, bk => { together(() => { const k = addBook(bk, 'file'); place(k.key, ''); }); }); else if (f.length) take(f); });
  addEventListener('resize', () => { if (Plotter.on) drawCols(); });
  return { on: false, twice, open, close, arrived, embed, show, shelve, rebind, edit, once, draw, use, take, takeText, pop, seg, recipePop, undo: () => step(past, future), redo: () => step(future, past), forget: () => { past = []; future = []; }, table: T, get canUndo() { return past.length > 0; }, get canRedo() { return future.length > 0; }, get ui() { return u; }, get draft() { return P; }, get books() { return books; }, get view() { return v; }, get graph() { return gd; }, get read() { return C; } };
})();
