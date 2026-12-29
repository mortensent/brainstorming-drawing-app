/* ---- a list in a file or on the server. See shared/places.js. */
if (!Screens.SOLO) Places.start({
  kind: 'partlist', anchor: () => $('#saved'), id: () => doc && kept() ? doc.id : null, title: () => doc.title,
  own: () => { dirty = true; return saveNow() && kept() ? doc.id : (toast('Add a line first'), null); },
  flush: () => saveNow(), check: d => BomShelf.check(d), write: d => BomShelf.save(d), open: id => openList(BomShelf.load(id), id === doc?.id),
});
/* The connection to a tablet or a laptop. See shared/pair.js. */
const Pair = makePair({
  page: 'partlist', off: Screens.SOLO, chip(el) { $('#bar').insertBefore(el, $('#share')); }, at: () => ({ sel, view, part: null }), using: () => editing || document.activeElement === $('#title'), hear: m => Screens.hear(m), pairOpen: () => Screens.pairChanged(),
  to(at, exact) { if (at.view && at.view !== view) setView(at.view); if (at.sel && row(at.sel) && !exact) choose(at.sel, 'mate'); if (at.part) Screens.arrive(at.part); },
});
