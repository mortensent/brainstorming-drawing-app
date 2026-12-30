/* ------------------------------------------------------------------ the open guide: changing it, going back, saving it */
let doc = null, dirty = false, saveT = 0, stored = null, ticks = {};
const past = [], ahead = [], KEEP = ['title', 'list', 'secs', 'front'], Views = {}; let lastKey = '', lastAt = 0;
const sec = id => doc && typeof id === 'string' && Guide.has(doc, id) ? doc.secs[id] : null, mains = () => Guide.mains(doc), kids = id => Guide.kids(doc, id);
const snap = () => JSON.stringify(Object.fromEntries(KEEP.map(k => [k, doc[k]]))), kept = () => !!ls.get(Guide.KEY + doc.id), empty = () => !doc.list.some(i => { const s = doc.secs[i]; return s.t || s.g || s.md; });
const status = t => { const e = $('#saved'); if (e.textContent !== t) e.textContent = t; };
const tell = (what, id) => { for (const v of Object.values(Views)) v.update?.(what, id); $('#undo').disabled = !past.length; $('#redo').disabled = !ahead.length; };

/* change(fn) alters the guide in one step that can be undone. Typing in one place counts as one step until there is a pause. */
function change(fn, key = '', id) { const now = Date.now(); if (!key || key !== lastKey || now - lastAt > 1200) past.push(snap()); if (past.length > 80) past.shift(); ahead.length = 0; lastKey = key; lastAt = now; const r = fn(doc); touch(); tell(key ? 'text' : 'all', id); return r; }
function touch() { dirty = true; status('Saving…'); clearTimeout(saveT); saveT = setTimeout(saveNow, 500); }
function put(json) { const s = JSON.parse(json); for (const k of KEEP) if (s[k] === undefined) delete doc[k]; else doc[k] = s[k]; lastKey = ''; titleNow(); touch(); tell('undo'); }
function go(a, b) { if (!a.length) return; b.push(snap()); put(a.pop()); }
const undo = () => go(past, ahead), redo = () => go(ahead, past);
/* Takes back the last step as if it had never been: a new box that was left empty. */
const never = () => { if (past.length) put(past.pop()); };

function saveNow() {
  clearTimeout(saveT); saveT = 0; if (!doc || !dirty) return true; if (empty() && !kept()) { status(''); return true; }
  doc.updated = Date.now(); try { Guide.save(doc); stored = ls.get(Guide.KEY + doc.id); ls.set('guidebook.current', doc.id); checkpoint('guide', doc); saveAlert(); dirty = false; status('Saved'); if (Pair.both) Pair.soon(30); return true; } catch (e) { saveAlert('Not saved. ' + e.message, () => saveFile(), saveNow); status('Not saved'); return false; }
}
addEventListener('pagehide', saveNow); addEventListener('beforeunload', e => { if (!saveNow()) { e.preventDefault(); e.returnValue = ''; } }); document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });
/* The same guide open in two tabs: the other one's save shows here, unless there is unsaved work. */
addEventListener('storage', e => {
  if (e.key === Guide.INDEX) Gallery.paint(); if (!doc || e.key !== Guide.KEY + doc.id || e.newValue === stored || !e.newValue) return;
  const take = () => { const d = Guide.load(doc.id); if (d) { dirty = false; openGuide(d, true); } }; if (dirty) toastAct('This guide was also changed in another tab', 'Show that version', take); else take();
});

function openGuide(d, same) {
  if (doc && !same) saveNow(); clearTimeout(saveT); saveT = 0; UI.close(); const was = same && doc ? snap() : null; doc = clone(d); lastKey = ''; dirty = false; stored = ls.get(Guide.KEY + doc.id);
  if (was && was !== snap()) { past.push(was); ahead.length = 0; } if (!same) { past.length = ahead.length = 0; $('#toast').classList.remove('show'); forget(); try { ticks = JSON.parse(ls.get('guidebook.ticks.' + doc.id)) || {}; } catch (_) { ticks = {}; } }
  if (kept()) ls.set('guidebook.current', doc.id); titleNow(); status(''); Gallery.close(); if (same) tell('undo'); else show();
}
const freeName = t => { const have = new Set(Guide.list().map(x => x.title)); if (!have.has(t)) return t; let n = 2; while (have.has(`${t} ${n}`)) n++; return `${t} ${n}`; };
function copyGuide(d, title) { const q = clone(d); q.id = Guide.fresh(); q.title = title; delete q.about; return q; }
/* Opens a guide that is not among the kept ones yet, and keeps it. */
function openNew(d) { openGuide(d); dirty = true; saveNow(); }
const titleNow = () => { const i = $('#title'); if (document.activeElement !== i) i.value = doc.title; i.style.width = clamp(i.value.length + 2, 8, 40) + 'ch'; document.title = doc.title + ' · Guidebook'; };
/* What has been ticked is this reader's, not the guide's: it stays in this browser and is not sent anywhere. */
function tick(k, on) { ticks[k] = on; ls.set('guidebook.ticks.' + doc.id, JSON.stringify(ticks)); }
function clearTicks() { ticks = {}; ls.del('guidebook.ticks.' + doc.id); tell('all'); toast('All ticks are cleared'); }
