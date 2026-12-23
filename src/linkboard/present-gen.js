/* ------------------------------------------------------------------ automatic presentation generation
   Turns a selected subsystem container (or the whole diagram, plus any Follow-the-event
   walkthroughs) into a progressive, morphing Side quest presentation. */
async function generatePresentation(rootId = null, eventId = null) {
  if (!/^https?:$/.test(location.protocol)) {
    toast('Open Linkboard on the shared host to generate a Side quest presentation.');
    return;
  }
  if (!doc.nodes.length) {
    toast('Add some boxes to the diagram first.');
    return;
  }
  const root = rootId ? byId(rootId) : null;
  if (rootId && (!root || !isContainer(root))) {
    toast('Select a container with contents to generate a subsystem presentation.');
    return;
  }
  if (EDIT && !(await saveNow())) return;
  const win = presentationTarget();
  if (!win) {
    toast('Allow pop-ups to open Side quest.');
    return;
  }
  const id = uid('review');
  const snapshot = JSON.parse(JSON.stringify(doc));
  snapshot.layoutCache = cacheForDoc();
  const payload = {
    id,
    type: 'walkthrough',
    title: root ? root.name : doc.title,
    doc: snapshot,
    rootId: root ? root.id : null,
    eventId: eventId || null,
    checks: lastChecks.all.filter(p => !p.accepted).map(p => p.msg),
  };
  revisionOp('reviews', 'add', payload)
    .then(() => { win.location.href = new URL(appPage('sidequest/') + '?review=' + id, location.href).href; })
    .catch(e => { if (!nativeApp) win.close(); toast('Could not open presentation. ' + e.message); });
}
