/* ---- a guide in a file or on the server. See shared/places.js. */
Places.start({
  kind: 'guide', anchor: () => $('#saved'), id: () => doc && kept() ? doc.id : null, title: () => doc.title, busy: () => !!UI.popup || !!Views.create?.dragging || $('#mdd').open,
  own: () => { dirty = true; return saveNow() && kept() ? doc.id : (toast('Write something first'), null); },
  flush: () => saveNow(), check: d => Guide.check(d), write: d => Guide.save(d), open: id => openGuide(Guide.load(id), id === doc?.id),
});
/* The connection to a tablet or a laptop. See shared/pair.js. */
const Pair = makePair({
  page: 'guidebook', chip(el) { $('#bar').insertBefore(el, $('#undo')); }, at: () => ({ mode: mode(), box: Views.read?.at || st.sel }),
  to(at, exact) { if (exact) return; if (at.mode && at.mode !== mode()) setMode(at.mode); if (sec(at.box)) Views.read ? Views.read.goto(at.box, 'now') : Views.create.show(at.box); },
});
