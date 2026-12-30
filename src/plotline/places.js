/* ---- a project in a file or on the server. See shared/places.js. */
Places.start({
  kind: 'plotline', anchor: () => $('#saved'), id: () => doc && ls.get(PlotShelf.KEY + doc.id) ? doc.id : null, title: () => doc.title, busy: () => !!UI.popup,
  own: async () => { adopt(); dirty = true; return await save() && ls.get(PlotShelf.KEY + doc.id) ? doc.id : (toast('Add some data first'), null); },
  flush: async () => await save() !== false, check: d => PlotShelf.check(d), write: d => PlotShelf.save(d), open: id => openProject(PlotShelf.load(id)),
});
/* The connection to a tablet or a laptop. See shared/pair.js. */
const Pair = makePair({
  page: 'plotline', chip(el) { $('#bar').insertBefore(el, $('#share')); }, at: () => ({ plot: doc.current, over: Overview.on, tab: Plotter.ui.tab }),
  to(at) { if (at.plot !== doc.current && doc.plots.some(p => p.id === at.plot)) showPlot(at.plot); if (at.over) Overview.open(); else if (at.tab) { Plotter.ui.tab = at.tab; Plotter.draw(); } },
});
