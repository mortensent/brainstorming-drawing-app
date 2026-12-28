/* ---- a project in a file or on the server. See shared/places.js. */
Places.start({
  kind: 'plotline', anchor: () => $('#saved'), id: () => doc && ls.get(PlotShelf.KEY + doc.id) ? doc.id : null, title: () => doc.title, busy: () => !!UI.popup,
  own: async () => { adopt(); dirty = true; return await save() && ls.get(PlotShelf.KEY + doc.id) ? doc.id : (toast('Add some data first'), null); },
  flush: async () => await save() !== false, check: d => PlotShelf.check(d), write: d => PlotShelf.save(d), open: id => openProject(PlotShelf.load(id)),
});
