/* ------------------------------------------------------------------ the open list: changing it, going back, saving it */
window.STEP_DIR = '../sidequest/step/';
const QS = new URLSearchParams(location.search), AUDIENCE = false, PR = { on: false }, session = null, TWIN = { on: false, touch() {} }, restoreView = () => {}, matchReverse = () => {};   /* what the 3D viewer asks of Side quest */
let doc = null, C = null, sel = null, view = 'list', from = null, dirty = false, saveT = 0, stored = null;
const shut = new Set(), past = [], ahead = [], KEEP = ['title', 'pn', 'rev', 'build', 'spare', 'cur', 'leadMax', 'cols', 'extra', 'rows', 'model', 'revs'];
const rowAt = id => doc.rows.findIndex(r => r.id === id), row = id => doc.rows.find(r => r.id === id), snap = () => JSON.stringify(Object.fromEntries(KEEP.map(k => [k, doc[k]])));
const status = t => { const e = $('#saved'); if (e.textContent !== t) e.textContent = t; };
const setSaved = doc => { stored = ls.get(BomShelf.KEY + doc.id); };

function mutate(fn) { past.push(snap()); if (past.length > 80) past.shift(); ahead.length = 0; fn(); changed(); }
function touch() { dirty = true; if (doc.example) { delete doc.example; delete doc.about; } status('Saving…'); clearTimeout(saveT); if (Screens.near) saveNow(); /* the other window has the same list open: never leave it with an older one */ else saveT = setTimeout(saveNow, Screens.apart ? 40 : 500); }
function changed() { touch(); recount(); paint(); Screens.paint(); }
function go(a, b) { if (!a.length) return; const m = doc.model?.fileId; b.push(snap()); const s = JSON.parse(a.pop()); for (const k of KEEP) if (s[k] === undefined) delete doc[k]; else doc[k] = s[k]; if (sel && rowAt(sel) < 0) sel = null; titleNow(); changed(); if (doc.model?.fileId !== m) Model.show(); if (!document.activeElement?.closest('#bar')) focusTable(); }
const undo = () => go(past, ahead), redo = () => go(ahead, past);
function recount() { C = Bom.calc(doc); Model.match(); Checks.stale = true; }

function saveNow() {
  clearTimeout(saveT); saveT = 0; if (!doc || !dirty) return true; if (!doc.rows.length && !doc.model && !ls.get(BomShelf.KEY + doc.id)) { status(''); return true; }
  doc.updated = Date.now(); try { BomShelf.save(doc); setSaved(doc); ls.set('partlist.current', doc.id); checkpoint('partlist', doc); saveAlert(); dirty = false; status('Saved'); if (Pair.both) Pair.soon(30); return true; } catch (e) { saveAlert('Not saved. ' + e.message, () => backup(), saveNow); status('Not saved'); return false; }
}
addEventListener('pagehide', saveNow); addEventListener('beforeunload', e => { if (!saveNow()) { e.preventDefault(); e.returnValue = ''; } }); document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });
/* The same list open in two tabs: the other one's save shows here, unless there is unsaved work. */
addEventListener('storage', e => {
  if (e.key === BomShelf.INDEX) Gallery.paint(); if (!doc || e.key !== BomShelf.KEY + doc.id || e.newValue === stored || !e.newValue) return;
  const take = () => { const d = BomShelf.load(doc.id); if (d) { dirty = false; openList(d, true); } }; if (dirty) toastAct('This list was also changed in another tab', 'Show that version', take); else take();
});

function openList(d, same) {
  if (doc && doc !== d && !same) saveNow(); clearTimeout(saveT); saveT = 0; UI.close(); const m = doc?.model?.fileId, was = same && doc ? snap() : null; doc = clone(d); if (was && was !== snap()) { past.push(was); ahead.length = 0; } if (same && sel && rowAt(sel) < 0) sel = null; /* undo goes back over what the other screen did too */ if (!same) { $('#toast').classList.remove('show'); Panel.free(); sel = null; shut.clear(); past.length = ahead.length = 0; view = 'list'; } dirty = false; setSaved(doc); if (ls.get(BomShelf.KEY + doc.id)) ls.set('partlist.current', doc.id); recount(); titleNow(); status(''); Gallery.close(); paint(); Screens.paint(); if (!same || m !== doc.model?.fileId) Model.show(); if (!same) Screens.opened();
}
const freeName = t => { const have = new Set(BomShelf.list().map(x => x.title)); if (!have.has(t)) return t; let n = 2; while (have.has(`${t} ${n}`)) n++; return `${t} ${n}`; };
function copyList(d, title) { const q = clone(d); q.id = BomShelf.blank('').id; q.title = title; q.updated = Date.now(); delete q.example; delete q.about; return q; }
/* The example comes with a model, which is made the first time it is opened. */
async function openExample(d) { const q = copyList(d, freeName(d.title)); if (d.id === 'ex-unit') q.model = { fileId: 'example-motor-unit', name: 'Motor drive unit.step', pic: BomExample.pic }; openList(q); dirty = true; saveNow(); }
FILES.made['example-motor-unit'] = () => new Blob([BomExample.step()], { type: 'model/step' });
const examples = () => [{ ...BomExample.doc(), id: 'ex-unit', model: { pic: BomExample.pic } }];
const titleNow = () => { const i = $('#title'); if (document.activeElement !== i) i.value = doc.title; i.style.width = clamp(i.value.length + 2, 8, 34) + 'ch'; document.title = doc.title + ' · Partlist'; };
