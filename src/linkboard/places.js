/* ---- a drawing in a file or on the server. See shared/places.js. */
function drawingOk(d) {
  migrate(d, 'drawing');
  if (!Array.isArray(d.edges) || !Array.isArray(d.tags) || d.nodes.some(n => !Number.isFinite(n.x) || !Number.isFinite(n.y)) || [...d.nodes, ...d.edges, ...d.tags].some(x => !x || typeof x.id !== 'string' || !/^[a-z0-9_.:-]+$/i.test(x.id))) throw Error('This drawing is damaged');
}
/* The connection to a tablet or a laptop: shared/pair.js. */
let Pair = null;
function startPlaces() {
  if (!EDIT || EMBEDDED || store !== LocalStore) return;
  Places.start({
    kind: 'drawing', anchor: () => $('#save-state'), id: () => doc?.id, title: () => doc.title, own: () => doc.id, check: drawingOk, busy: () => !!$('#drawing-presentation'),
    flush: async () => { for (let n = 0; n < 4; n++) if (!saveT && !saveFailed && n || await saveNow()) return true; return false; },
    write: d => LocalStore.save(d), open: async id => loadDoc(await store.load(id), { fit: doc?.id !== id }),
  });
  const see = () => { const r = stageRect(); return { x: (r.width / 2 - view.tx) / view.k, y: (r.height / 2 - view.ty) / view.k, w: r.width / view.k, h: r.height / view.k }; };
  Pair = makePair({
    page: 'linkboard', presenting: () => !!$('#drawing-presentation'), chip(el) { el.classList.add('tb'); $('#actions').insertBefore(el, $('#blocks-present')); },
    at: () => ({ see: see(), sel: [...view.sel], raw: [view.tx, view.ty, view.k] }),
    to(at, exact) {
      const go = () => { if (exact) [view.tx, view.ty, view.k] = at.raw; else if (at.see) { const r = stageRect(); view.k = Math.max(.1, Math.min(3, r.width / at.see.w, r.height / at.see.h)); view.tx = r.width / 2 - at.see.x * view.k; view.ty = r.height / 2 - at.see.y * view.k; } glideId++; applyTransform(); };
      for (const id of at.sel || []) if (byId(id) || edgeById(id)) view.sel.add(id); render(); if (exact) go(); else requestAnimationFrame(() => requestAnimationFrame(go)); /* after it has been fitted to the screen */
    }
  });
}
