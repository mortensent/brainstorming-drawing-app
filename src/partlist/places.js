/* ---- a list in a file or on the server. See shared/places.js. */
Places.start({
  kind: 'partlist', anchor: () => $('#saved'), id: () => doc && kept() ? doc.id : null, title: () => doc.title,
  own: () => { dirty = true; return saveNow() && kept() ? doc.id : (toast('Add a line first'), null); },
  flush: () => saveNow(), check: d => BomShelf.check(d), write: d => BomShelf.save(d), open: id => openList(BomShelf.load(id)),
});
