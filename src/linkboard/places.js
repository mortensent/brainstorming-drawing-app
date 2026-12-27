/* ---- a drawing in a file or on the server. See shared/places.js. */
function drawingOk(d) {
  migrate(d, 'drawing');
  if (!Array.isArray(d.edges) || !Array.isArray(d.tags) || d.nodes.some(n => !Number.isFinite(n.x) || !Number.isFinite(n.y)) || [...d.nodes, ...d.edges, ...d.tags].some(x => !x || typeof x.id !== 'string' || !/^[a-z0-9_.:-]+$/i.test(x.id))) throw Error('This drawing is damaged');
}
function startPlaces() {
  if (!EDIT || EMBEDDED || store !== LocalStore) return;
  Places.start({
    kind: 'drawing', anchor: () => $('#save-state'), id: () => doc?.id, title: () => doc.title, own: () => doc.id, check: drawingOk, busy: () => !!$('#drawing-presentation'),
    flush: async () => { for (let n = 0; n < 4; n++) if (!saveT && !saveFailed && n || await saveNow()) return true; return false; },
    write: d => LocalStore.save(d), open: async id => loadDoc(await store.load(id)),
  });
}
