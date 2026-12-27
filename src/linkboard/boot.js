/* ------------------------------------------------------------------ boot */
async function boot() {
  injectColorCSS();
  applyTheme(ls.get('linkboard.theme'));
  view.ltab = 'shapes';
  if (EMBEDDED && Array.isArray(EMBEDDED.nodes)) {
    if (!EDIT) loadDoc(EMBEDDED);
    else {
      const local = await store.load(EMBEDDED.id).catch(() => null);
      if (local && (local.updated || 0) > (EMBEDDED.updated || 0)) {
        loadDoc(local);
        toast('Opened your saved edits of this file', { label: 'Use file version', fn: () => { loadDoc(EMBEDDED); scheduleSave(); } });
      } else { loadDoc(EMBEDDED); scheduleSave(); }
    }
  } else if (EDIT && Object.hasOwn(LIVE_EXAMPLES, QS.get('example') || '')) {
    loadDoc(LIVE_EXAMPLES[QS.get('example')][2]()); scheduleSave(); sayPresent();
    history.replaceState(null,'','?doc='+encodeURIComponent(doc.id));
  } else if (EDIT && QS.get('example') === 'events') {
    loadDoc(exampleEvents()); scheduleSave(); startEvent(doc.events[0].id, false);
    history.replaceState(null,'','?doc='+encodeURIComponent(doc.id));
  } else if (EDIT && QS.get('example') === 'revisions') {
    await exampleRevisions();
  } else if (EDIT && QS.get('example') === 'runtime') {
    loadDoc(exampleProfiles()); scheduleSave(); view.budget={k:'rails',i:1,profile:'Normal',flow:'watts'}; render();
    history.replaceState(null,'','?doc='+encodeURIComponent(doc.id));
  } else if (EDIT && QS.get('example') === 'power') {
    loadDoc(exampleMixedRails()); scheduleSave(); view.budget={k:'rails',i:2};
    view.sel.add(doc.nodes.at(-1).id); render();
    history.replaceState(null,'','?doc='+encodeURIComponent(doc.id));
  } else if (EDIT && QS.get('example') === 'distribution') {
    loadDoc(exampleDistribution()); scheduleSave(); openBudget('rails',2);
    history.replaceState(null,'','?doc='+encodeURIComponent(doc.id));
  } else if (EDIT && QS.get('example') === 'rails') {
    loadDoc(exampleRails()); scheduleSave(); openBudget('rails');
    history.replaceState(null,'','?doc='+encodeURIComponent(doc.id));
  } else if (EDIT && QS.get('example') === 'budget') {
    loadDoc(exampleBudget()); scheduleSave(); openBudget();
    history.replaceState(null,'','?doc='+encodeURIComponent(doc.id));
  } else if (QS.get('example') === 'trace') {
    loadDoc(exampleTrace());
    view.sel.add(doc.edges[0].id);
    view.trace = {start:JSON.stringify([doc.edges[0].id,doc.tags[0].signals.find(x=>x.name === 'SDA').id]),choices:[]};
    render();
    if (EDIT) {
      scheduleSave();
      const url = new URL(location.href);
      url.searchParams.delete('example');
      url.searchParams.set('doc',doc.id);
      history.replaceState(null,'',url);
    }
  } else {
    const want = QS.get('doc'), cur = want || ls.get('linkboard.current');
    const d = cur ? await store.load(cur).catch(() => null) : null;
    if (want && !d) toast('That drawing was not found in this browser');
    loadDoc(d || examplePCB());
    if (!d && EDIT) scheduleSave();
  }
  if (QS.get('from') === 'sidequest' && EDIT) {
    const b = $('#sqback'); b.hidden = false; b.textContent = `✓ Done · back to slide ${QS.get('n') || ''}`.trim();
    toast(`Drawing for slide ${QS.get('n') || ''} of “${QS.get('deck') || 'your presentation'}”: every save updates the slide`);
  }
  setupApps(); wirePartEditor(); showPenMode(); syncNativePen(); startPlaces();
  window.addEventListener('resize', () => UI.placeBar());
}
boot().catch(e => {
  toast('Could not open drawing. ' + e.message);
  loadDoc(blankDoc());
  recoverCopies('drawing',newDoc);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && saveT) saveNow();
});
