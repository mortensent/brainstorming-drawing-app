/* ---- a presentation in a file or on the server. See shared/places.js. */
function startPlaces() {
  if (EMB || AUDIENCE || VIEWER) return;
  Places.start({
    kind: 'deck', anchor: () => $('#titlebar [data-cmd=menu-file]'), id: () => deck.demo || TWIN.guest ? null : deck.id, title: () => deck.title, busy: () => PR.on || Plotter.on || !!edDrag,
    own: () => { if (deck.demo) copyDeck(deck, true); dirty = true; return flushDeck() && deck.id; },
    flush: () => flushDeck(), check: d => { migrate(d, 'deck'); delete d.demo; normalize(clone({ ...d, _files: undefined })); },
    write: d => { const was = ls.get('sidequest.current'); if (!LIB.save(d)) throw Error('This app has no room left. Delete a presentation you no longer need'); if (was) ls.set('sidequest.current', was); },
    open: id => { const { sel, view } = st, same = deck.id === id; if (!openDeck(LIB.load(id))) throw Error('It could not be opened'); closeLibrary(); if (same && S(sel)) { st.sel = sel; st.view = view; render(); } },
  });
}
