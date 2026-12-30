/* ------------------------------------------------------------------ the 3D model beside the list */
const Model = (() => {
  const box = $('#model'); let frame = null, model = null, m3 = null, said = '', at = '';
  const none = () => `<div class="m-none"><b>No 3D model yet</b><p>Drop a STEP file here to see each part of the list in 3D, and to check the list against it.</p><button type="button" data-m="pick">Choose a STEP file…</button></div>`;
  /* What the model says about the list has to be found again when either changes. */
  function match() {
    if (!model) { m3 = null; return; } m3 = Bom.match3d(doc, model); let n = 0; doc.rows.forEach((r, i) => { const est = Bom.kidsOf(doc.rows, i) || Number.isFinite(r.mass) ? undefined : Bom.estimate(r, m3, model); if (est !== r.est) { if (est === undefined) delete r.est; else r.est = est; n++; } }); if (n) { C = Bom.calc(doc); if (ls.get(BomShelf.KEY + doc.id)) { dirty = true; clearTimeout(saveT); saveT = setTimeout(saveNow, 500); } }
  }
  async function show() {
    const m = doc.model; model = m3 = null; frame = null; said = ''; at = m?.fileId || ''; if (!m) { box.innerHTML = none(); paint(); return; }
    const url = await FILES.url(m.fileId), blob = await FILES.get(m.fileId); if (at !== doc.model?.fileId) return; if (!blob) { said = 'failed'; Checks.stale = true; box.innerHTML = `<div class="m-none"><b>The 3D model is not in this browser</b><p>${esc(m.name)} was kept on another device. Drop it here again.</p><button type="button" data-m="pick">Choose a STEP file…</button></div>`; paint(); return; }
    if (Screens.part === 'list') { box.innerHTML = Screens.away(); read(m, blob); return; }
    const f = document.createElement('iframe'); f.className = 'step-view'; f.title = '3D model of ' + doc.title; f.dataset.file = m.fileId; box.innerHTML = '<div class="m-top"></div>'; box.append(f); frame = f; top();
    f.onBody = i => { if (f.quiet || !m3) return; const ids = i == null ? null : m3.byMesh.get(Array.isArray(i) ? i[0] : i), k = ids ? (ids.indexOf(sel) + 1) % ids.length : 0; if (i != null && !ids) { const g = m3.extra.find(g => g.meshes.includes(Array.isArray(i) ? i[0] : i)); if (g) { choose(null); Panel.extra(g); return; } } choose(ids?.[k] || null, 'model'); };
    f.onReady = v => { const d = f.contentDocument; d.body.classList.add('plain'); d.head.insertAdjacentHTML('beforeend', '<style>.plain header{padding:5px 8px;gap:4px 6px}.plain header label:has([data-explode]){margin-left:8px}.plain :is(header button,header label){font-size:13.5px}.plain header>:not([data-v],label:has([data-explode]),label:has([data-xray]),label:has([data-secon]),[data-axis],[data-sec],[data-t]){display:none}.plain header:not(:has([data-secon]:checked)) :is([data-axis],[data-sec]){display:none}.dark header{background:#171b22;color:#e9ecf2;border-color:#2a313c}.dark header :is(button,select):not(.on){background:#20252d;color:#e9ecf2;border-color:#39424f}</style>'); theme(); light(); setTimeout(picture, 400); };
    f.addEventListener('stepfailed', () => { frame = null; said = 'failed'; Checks.stale = true; paint(); }); mountStep(f, { fileId: m.fileId, name: m.name }, url);
    read(m, blob);
  }
  async function read(m, blob) { try { const got = await readStep({ id: m.fileId, name: m.name, blob }, false); if (at !== doc.model?.fileId) return; model = got; match(); Checks.stale = true; paint(); } catch (_) { said = 'failed'; Checks.stale = true; paint(); } }
  /* A small picture for the list of lists, and for slides being edited. */
  function picture() { const v = frame?.stepViewer; if (!v || doc.model?.pic || sel) return; try { const c = v.picture(), k = Math.min(1, 480 / c.width), o = document.createElement('canvas'); o.width = c.width * k; o.height = c.height * k; o.getContext('2d').drawImage(c, 0, 0, o.width, o.height); doc.model.pic = o.toDataURL('image/jpeg', .8); if (ls.get(BomShelf.KEY + doc.id)) { dirty = true; saveNow(); } } catch (_) {} }
  const top = () => { const t = $('.m-top', box); if (t) t.innerHTML = `<b title="${esc(doc.model.name)}">${esc(doc.model.name)}</b>${nativeApp || Screens.SOLO ? '' : '<button type="button" data-m="out" aria-label="Show the model in its own window" title="In its own window"><svg viewBox="0 0 16 16"><path d="M9.5 2.5h4v4M13.5 2.5L8 8M7 3.500H3.500a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V9"/></svg></button>'}<button type="button" data-m="more" aria-label="More for the model" aria-haspopup="menu">⋯</button>`; };
  function light(ids = sel ? [sel] : []) { const v = frame?.stepViewer; if (!v) return; const mesh = m3 ? [...new Set(ids.flatMap(id => Bom.meshesOf(doc, m3, id)))] : [], k = mesh.join(); if (frame.lit === k) return; frame.lit = k; frame.quiet = true; v.light(mesh); frame.quiet = false; }
  const lightBodies = mesh => { const v = frame?.stepViewer; if (v) { frame.lit = mesh.join(); frame.quiet = true; v.light(mesh); frame.quiet = false; } };
  const zoom = () => { const v = frame?.stepViewer; if (v && m3 && sel) { frame.quiet = true; v.light(Bom.meshesOf(doc, m3, sel), { zoom: true }); frame.quiet = false; } };
  async function take(file) {
    if (!/\.(step|stp)$/i.test(file.name)) { toast('The 3D model has to be a STEP file'); return; } const had = doc.rows.length, fileId = await FILES.put(file); mutate(() => { doc.model = { fileId, name: file.name }; }); show(); if (!had) fromIt(true);
  }
  /* A list made from what is in the model. */
  async function fromIt(first) {
    const m = doc.model; let got; try { got = await readStep({ id: m.fileId, name: m.name, blob: await FILES.get(m.fileId) }, false); } catch (e) { toast(e.message); return; } if (m !== doc.model && m.fileId !== doc.model?.fileId) return; const made = Bom.fromModel(got); if (!made.rows.length) return;
    const put = () => { mutate(() => { doc.rows = made.rows; sel = null; if (/^Untitled/.test(doc.title)) { doc.title = freeName(made.title || m.name.replace(/\.(step|stp)$/i, '')); titleNow(); } }); model = got; recount(); paint(); toast(`${plural(made.rows.length, 'line')} made from the model`); }; if (first || !doc.rows.length) put(); else if (confirm('Replace the lines of this list with what is in the model?')) put();
  }
  const pick = () => { const i = document.createElement('input'); i.type = 'file'; if (!nativeApp) i.accept = '.step,.stp'; i.onchange = () => i.files[0] && take(i.files[0]); i.click(); };
  const items = () => [...Screens.menu(), { label: 'Replace the model…', d: 'a newer STEP file', fn: pick }, { label: 'Make the list from the model', fn: () => fromIt() }, { label: 'Download the model', fn: async () => downloadBlob(doc.model.name, await FILES.get(doc.model.fileId)) }, { sep: true }, { label: 'Remove the model', fn: () => { mutate(() => { delete doc.model; for (const r of doc.rows) delete r.est; }); show(); } }];
  box.addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b) ({ pick, out: Screens.popOut, back: Screens.back, more: () => menuOn(b, items()) })[b.dataset.m](); });
  box.addEventListener('dblclick', e => { if (e.target.closest('.m-top') && !e.target.closest('button') && !nativeApp && !Screens.SOLO) Screens.popOut(); });
  box.addEventListener('contextmenu', e => { if (e.target.closest('.m-top')) { e.preventDefault(); openMenu({ x: e.clientX, y: e.clientY }, items()); } });
  const away = () => { if (Screens.part === 'list' && doc?.model && !frame && said !== 'failed') box.innerHTML = Screens.away(); };
  /* The viewer takes its colours from the page. */
  const theme = () => { const d = frame?.contentDocument; if (d?.documentElement) { d.documentElement.style.colorScheme = isDark() ? 'dark' : 'light'; d.body.classList.toggle('dark', isDark()); } };
  return { show, away, match, theme, light, lightBodies, zoom, take, fromIt, pick, get m3() { return m3; }, get ready() { return !!model; }, get viewer() { return frame?.stepViewer; }, get waiting() { return !!doc.model && !model && said !== 'failed'; }, get failed() { return said === 'failed'; } };
})();
const Checks = { stale: true, list: [], get all() { if (this.stale) { this.list = Bom.checks(doc, Model.m3).filter(c => c.k !== 'mass' || !Model.waiting); this.stale = false; } return this.list; }, of(id) { return this.all.filter(c => c.id === id); } };
