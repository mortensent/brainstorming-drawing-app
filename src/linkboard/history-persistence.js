/* ------------------------------------------------------------------ history & persistence */
function pushUndo() { if ($('#toast').matches('.show.offers-undo')) $('#toast').classList.remove('show'); undoStack.push(JSON.stringify(doc)); if (undoStack.length > 200) undoStack.shift(); redoStack.length = 0; }
function mutate(fn, key, opts = {}) {
  const now = Date.now();
  if (!(key && key === lastKey && now - lastTime < 1500)) pushUndo();
  lastKey = key || null; lastTime = now;
  fn(); changed(opts);
}
function changed(opts = {}) {
  promoteRemainingInputs();
  identifySignals(doc);
  doc.updated = Date.now();
  if (opts.fromInspector) { renderCanvas(); renderLegend(); renderPalette(); renderTop(); } else render();
  if (typeof collabBroadcastDoc === 'function') collabBroadcastDoc();
  scheduleSave(); notifyHost();
}
function stepBack(from, to, word) { if (!from.length) return; const was = docItems(); to.push(JSON.stringify(doc)); doc = JSON.parse(from.pop()); lastKey = null; pruneSel(); render(); scheduleSave(); showChanges(was, word); }
function undo() { stepBack(undoStack, redoStack, 'Undone'); }
function redo() { stepBack(redoStack, undoStack, 'Redone'); }
function pruneSel() { for (const id of [...view.sel]) if (!byId(id) && !edgeById(id) && !tagById(id) && !zoneById(id)) view.sel.delete(id); }
const zoneById = id => (doc.zones || []).find(z => z.id === id);
const normRect = (a, b) => ({ x: snap(Math.min(a.x, b.x)), y: snap(Math.min(a.y, b.y)), w: snap(Math.abs(a.x - b.x)), h: snap(Math.abs(a.y - b.y)) });
let saveT = null;
function scheduleSave() {
  if (!EDIT) return;
  clearTimeout(saveT); saveT = setTimeout(saveNow, 400); $('#save-state').textContent = 'Saving…';
}
let saveFailed = false, saveSerial = 0;
async function saveNow() {
  clearTimeout(saveT); saveT = null;
  if (!EDIT || !doc) return true;
  const serial = ++saveSerial, current = doc;
  const data = {...doc, layoutCache: cacheForDoc()};
  if (store === LocalStore) checkpoint('drawing',data);
  try {
    const pending = store.save(data);
    if (pending) await pending;
    if (current !== doc || serial !== saveSerial || saveT) return false;
    ls.set('linkboard.current', doc.id);
    $('#save-state').textContent = 'Saved'; saveFailed = false; saveAlert();
    return true;
  } catch (err) {
    if (current === doc && serial === saveSerial) {
      saveFailed = true; $('#save-state').textContent = 'Not saved';
      saveAlert('Drawing not saved. ' + err.message, downloadJSON, saveNow);
    }
    return false;
  }
}
const hostOrigin = CONFIG.hostOrigin || location.origin;
function notifyHost() {
  if (window.parent !== window && /^https?:\/\//.test(hostOrigin))
    window.parent.postMessage({source:'linkboard',type:'change',doc}, hostOrigin);
}
function loadDoc(d, { fit = true } = {}) {
  doc = normalize(JSON.parse(JSON.stringify(d)));
  routeCache = new Map(Object.entries(doc.layoutCache || {})); delete doc.layoutCache; lastZones = null;
  /* Wires between logic boxes used to lose their arrow when drawn with the pen. Direction matters
     there, so put it back once; taking an arrow off later is respected. */
  if (!doc.logicArrows) { for (const e of doc.edges) if (e.arrow === 'none' && !e.logicOff && !e.tag && byId(e.from)?.logic && byId(e.to)?.logic) e.arrow = 'end'; doc.logicArrows = true; }
  stopEventTimer();
  view.hidePower = false; view.budget = null; view.trace = null; view.netHi = null; view.exploded = null; view.eventPlay = null; view.sel.clear(); view.focusTag = null; view.pendingFrom = null;
  undoStack.length = 0; redoStack.length = 0; lastKey = null; roomMade = null; document.querySelector('#toast.offers-undo')?.classList.remove('show');
  render(); if (fit) requestAnimationFrame(fitView);
  if (EDIT) ls.set('linkboard.current', doc.id);
}

