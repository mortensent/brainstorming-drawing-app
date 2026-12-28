/* ------------------------------------------------------------------ your presentations
   Each presentation is saved on its own in this browser (sidequest.deck.<id>), with a list of
   them (sidequest.library). The examples are not saved: they are built from code each time, and
   the first edit to one turns it into your own copy, so an example can never be spoiled. */
const LIB = {
  list() { try { return JSON.parse(ls.get('sidequest.library') || '[]'); } catch (_) { return []; } },
  load(id) { try { return JSON.parse(ls.get('sidequest.deck.' + id) || 'null'); } catch (_) { return null; } },
  save(d) {
    if (d.demo) return true;
    checkpoint('deck',d);
    try {
      saveIndexed('sidequest.deck.' + d.id,d,'sidequest.library',{id:d.id,title:d.title,theme:d.theme,updated:Date.now(),n:d.scenes.length,from:d.from});
      ls.set('sidequest.current',d.id);
      if (fileIds(d).some(id => FILES.pending.has(id))) throw Error('An attachment is only in memory.');
      saveAlert(); return true;
    } catch (e) {
      saveAlert('Presentation not fully saved. ' + e.message, () => exportHTML('edit'), retryDeck);
      return false;
    }
  },
  remove(id) { ls.del('sidequest.deck.' + id); ls.set('sidequest.library', JSON.stringify(LIB.list().filter(x => x.id !== id))); },
};
let forked = null;
/* "Title (copy)", then "Title (copy 2)" and so on, never "(copy) (copy)". */
function copyName(t) { const base = String(t || 'Untitled').replace(/ \(copy(?: \d+)?\)$/, ''), have = new Set(LIB.list().map(x => x.title)); let n = 1, name = base + ' (copy)'; while (have.has(name)) name = `${base} (copy ${++n})`; return name; }
const demoTitle = key => { const m = DEMOS.find(x => x.key === key); return m ? (m.title ||= m.make().title) : ''; };
function forkDemo(named) {
  const key = deck.demo; delete deck.demo;
  /* renaming an example names your copy: no "(copy)" on a name you just typed */
  Object.assign(deck, { from: key, seed: deck.seed || deck.id, id: uid('k'), title: named ? deck.title : copyName(deck.title) });
  forked = { demo: key, id: deck.id, title: deck.title }; if ($('#deck-title').value !== deck.title) $('#deck-title').value = deck.title; syncDemoChip();
  toast(`Your own copy, “${deck.title}”, now holds your changes. The example is unchanged.`);
}
function openDeck(d, opt = {}) {
  if (!flushDeck()) return false;
  let next;
  try { next = normalize(JSON.parse(JSON.stringify(d))); } catch (e) { toast(e.message); return false; }
  deck = next; syncStubs(); undoStack.length = redoStack.length = 0; forked = null;
  st.sel = null; st.edSel = null; st.view = 'map'; DVV.clear(); DVD.clear(); reA();
  if (deck.demo || !opt.save) ls.set('sidequest.current',deck.demo ? 'demo:' + deck.demo : deck.id);
  if (!deck.demo && opt.save) { dirty = true; flushDeck(); }
  syncPlotline(true); syncPartlist(true); render(); syncDemoChip(); $('#library').classList.remove('on'); requestAnimationFrame(fitMap); bc?.postMessage({ t: 'deck', deck }); return !dirty;
}
const loadDeck = d => openDeck(d, { save: true });
function copyDeck(d, quiet) {
  const c = normalize(JSON.parse(JSON.stringify(d))), key = c.demo; delete c.demo;
  Object.assign(c, { from: key || c.from || null, seed: c.seed || c.id, id: uid('k'), title: copyName(c.title) });
  if (openDeck(c, { save: true }) && !quiet) toast(`Opened “${c.title}”: edit and test it freely${key ? ', the example stays as it was' : ''}.`);
}
function syncDemoChip() { const c = $('#demochip'); if (!c) return; c.hidden = !deck.demo || VIEWER; }
const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
/* A slide of another deck, drawn as a thumbnail (the renderer works on the open deck, so it is swapped in briefly). */
function deckThumb(d, w = 300) {
  const keep = deck, keepA = A; deck = d; A = null;
  try { const s = d.scenes.find(x => x.id === d.start) || d.scenes[0]; if (!s) return ''; const el = makeSlide(s, { at: s.id }); el.style.transform = `scale(${w / W})`; return el.outerHTML; }
  catch (_) { return ''; } finally { deck = keep; A = keepA; }
}
function renderLibrary() {
  const mine = LIB.list(), cur = deck.demo ? 'demo:' + deck.demo : deck.id;
  const mineHTML = mine.map(e => { const d = LIB.load(e.id); if (!d) return ''; const nd = normalize(d);
    return `<div class="lcard${cur === e.id ? ' cur' : ''}" data-lopen="${e.id}"><div class="lth">${deckThumb(nd)}</div><div class="lb"><b>${esc(e.title)}</b><small>${nd.scenes.length} slides · ${cur === e.id ? 'open now' : 'edited ' + ago(e.updated)}${e.from ? ` · copied from an example` : ''}</small>
      <div class="la"><button class="btn sm" data-lopen="${e.id}">Open</button><button class="btn sm" data-ldup="${e.id}">Duplicate</button><button class="btn sm danger" data-ldel="${e.id}">Delete</button></div></div></div>`; }).join('');
  const demos = DEMOS.map(m => { const d = normalize(demoDeck(m.key)), q = d.scenes.reduce((a, x) => a + x.detours.length, 0);
    return `<div class="lcard${cur === 'demo:' + m.key ? ' cur' : ''}" data-ldemo="${m.key}"><div class="lth">${deckThumb(d)}</div><div class="lb"><b>${esc(d.title)}</b><small>${d.scenes.length} slides · ${q} side quests${cur === 'demo:' + m.key ? ' · open now' : ''}</small><p>${esc(m.blurb)}</p><div class="tags">${m.tags.map(t => `<span>${esc(t)}</span>`).join('')}</div>
      <div class="la"><button class="btn sm" data-ldemo="${m.key}">Open</button><button class="btn sm primary" data-lcopy="${m.key}">Make a copy to edit</button></div></div></div>`; }).join('');
  const tpls = [...REVIEW_TEMPLATES, ...userTemplates()].map(t => `<div class="lcard" data-ltpl="${t.id}"><div class="lb"><b>${esc(t.name)}</b><p>${esc(t.blurb || '')}</p><div class="tags">${(t.tags || []).map(x => `<span>${esc(x)}</span>`).join('')}</div>
      <div class="la"><button class="btn sm primary" data-ltpl="${t.id}">Use template</button>${t.deck ? `<button class="btn sm danger" data-ltpl-del="${t.id}">Delete</button>` : ''}</div></div></div>`).join('');
  $('#library').innerHTML = `<div class="lbox"><div class="lhead"><h3>Presentations</h3><div class="btns" style="margin:0"><button class="btn sm primary" data-lnew>＋ Blank presentation</button><button class="btn sm" data-lsavetpl>Save current as template</button><button class="btn sm" data-limport>Open a file…</button><button class="btn sm" data-lclose>Close</button></div></div>
    <h4>Your presentations</h4>${mineHTML ? `<div class="lgrid">${mineHTML}</div>` : '<p class="hint">None yet. Make a copy of an example or review template below, or start a blank one. Each is saved separately in this browser.</p>'}
    <h4>Review templates <small>reusable engineering review structures (PDR, CDR, TRR, ECO &amp; your own)</small></h4><div class="lgrid">${tpls}</div>
    <h4>Examples <small>open one to look around or present it; the first edit makes your own copy, so the examples never change</small></h4><div class="lgrid">${demos}</div></div>`;
  fitThumbs();
}
function openLibrary() { $('#library').classList.add('on'); renderLibrary(); }
const fitThumbs = () => $$('#library .lth').forEach(t => { const sl = t.firstElementChild; if (sl) sl.style.transform = `scale(${t.clientWidth / W})`; });
const closeLibrary = () => $('#library').classList.remove('on');
function importDeckFile() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,.html,application/json,text/html';
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return; const t = await f.text(); let d = null;
    try { d = JSON.parse(t); } catch (_) { const m = t.match(/<script id="embedded-deck"[^>]*>([\s\S]*?)<\/script>/); try { d = m && JSON.parse(m[1]); } catch (_) {} }
    if (!d?.scenes?.length) { toast('That file does not hold a Side quest presentation'); return; }
    try {
      migrate(d,'deck');
      if (!flushDeck()) return;
      await unpackFiles(d,true,true);
      for (const id of fileIds(d)) if (!(await FILES.get(id))) {
        toast('Incomplete file. Import a portable backup containing the missing attachments.'); return;
      }
    } catch (e) { toast('Import failed. ' + e.message); return; }
    if (LIB.load(d.id)) d = { ...d, id: uid('k'), seed: d.seed || d.id };
    delete d.demo; if (!openDeck(d, { save: true })) return; closeLibrary(); toast(`Opened “${d.title}” and added it to your presentations`);
  };
  inp.click();
}
$('#library').addEventListener('click', e => {
  if (e.target.id === 'library' || e.target.closest('[data-lclose]')) { closeLibrary(); return; }
  const g = k => e.target.closest(`[data-${k}]`)?.dataset[k];
  let v;
  if ((v = g('ldel'))) { const b = e.target.closest('[data-ldel]'); if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Really delete?'; setTimeout(() => { if (b.isConnected) { b.dataset.sure = ''; b.textContent = 'Delete'; } }, 3000); return; }
    if (!flushDeck()) return; LIB.remove(v); if (deck.id === v) openDeck(demoDeck(DEMOS[0].key)); renderLibrary(); toast('Deleted'); return; }
  if ((v = g('ldup'))) { copyDeck(LIB.load(v)); closeLibrary(); return; }
  if ((v = g('lcopy'))) { copyDeck(demoDeck(v)); closeLibrary(); return; }
  if (g('lsavetpl') !== undefined) { const nm = prompt('Name this reusable template:', deck.title + ' template'); if (nm) saveDeckAsTemplate(nm); return; }
  if ((v = g('ltpl-del'))) { saveUserTemplates(userTemplates().filter(x => x.id !== v)); renderLibrary(); toast('Template removed'); return; }
  if ((v = g('ltpl'))) { startFromTemplate(v); return; }
  if (g('lnew') !== undefined) { const d = blankDeck(); openDeck(d, { save: true }); closeLibrary(); toast('New blank presentation'); return; }
  if (g('limport') !== undefined) { importDeckFile(); return; }
  if ((v = g('lopen'))) { const d = LIB.load(v); if (d) openDeck(d); closeLibrary(); return; }
  if ((v = g('ldemo'))) { openDeck(demoDeck(v)); closeLibrary(); toast('Example opened: present it or explore. Editing makes your own copy'); return; }
});

