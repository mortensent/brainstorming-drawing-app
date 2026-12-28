/* ------------------------------------------------------------------ toast + boot */
let toastT; function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.remove('act'); t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2800); }
function toastAct(m, label, fn) {
  const t = $('#toast'); t.innerHTML = `${esc(m)} <button>${esc(label)}</button><button class="x" title="Close">✕</button>`; t.classList.add('show', 'act'); clearTimeout(toastT);
  t.querySelector('button').onclick = () => { t.classList.remove('show'); fn(); }; t.querySelector('.x').onclick = () => t.classList.remove('show');
  toastT = setTimeout(() => t.classList.remove('show'), 9000);
}
function boot() {
  if (EMB) migrate(EMB,'deck');
  if (EMB?._files) unpackFiles(EMB, !VIEWER && !AUDIENCE).then(status => {
    if (status.includes(false)) { dirty = true; flushDeck(); }
  });
  let d = EMB || (!AUDIENCE && !VIEWER && QS.get('presentation') ? LIB.load(QS.get('presentation')) : null);
  if (EMB && !VIEWER && !AUDIENCE) { const mine = LIB.load(EMB.id); if (mine && (mine.updatedAt || 0) >= 0) { d = mine; } }
  const demo = !d && DEMOS.find(m => m.key === QS.get('demo'));
  if (demo) {
    d = demoDeck(demo.key);
    const url = new URL(location.href);
    url.searchParams.delete('demo');
    url.searchParams.delete('slide');
    history.replaceState(null,'',url);
  }
  if (!d) {
    /* the one deck saved before there was a library becomes the first entry in it */
    const old = ls.get('sidequest.deck');
    if (old) { try { const o = JSON.parse(old); o.id = o.id && !String(o.id).startsWith('demo-') ? o.id : uid('k'); delete o.demo; if (LIB.save(o)) ls.del('sidequest.deck'); } catch (_) {} }
    const cur = ls.get('sidequest.current');
    if (cur?.startsWith('demo:')) d = demoDeck(cur.slice(5)); else if (cur) d = LIB.load(cur);
    if (!d) d = demoDeck(DEMOS[0].key);
  }
  deck = normalize(d); syncStubs(); reA();
  if (AUDIENCE) document.body.classList.add('aud');
  if (AUDIENCE) { dvObserver.observe($('#player'), { childList: true, subtree: true }); document.title = deck.title + ' · audience'; $('#app').style.display = 'none'; present(firstSlide()); bc?.postMessage({ t: 'hello' }); return; }
  if (VIEWER) $('#app').classList.add('viewer');
  dvObserver.observe($('#edhost'), { childList: true, subtree: true }); dvObserver.observe($('#player'), { childList: true, subtree: true });
  const want = QS.get('scene') || (demo && A.T[Number(QS.get('slide')) - 1]?.id); if (want && S(want)) { st.sel = want; st.view = 'scene'; }
  render(); syncDemoChip(); setupApps(); requestAnimationFrame(fitMap); syncPlotline(true); syncPartlist(true); plotFromAddress(); bomFromAddress(); startPlaces();
}
addEventListener('pagehide',flushDeck);
addEventListener('beforeunload',e => { if (!flushDeck()) { e.preventDefault(); e.returnValue = ''; } });
window.SideQuest = { get deck() { return deck; }, present, rehearse, exit: exitPresent, lastRun, handoutHTML, wholeDeckRun, go: id => jump(id), openDemo: k => openDeck(demoDeck(k)), library: () => LIB.list() };
try { boot(); } catch (e) {
  toast(e.message);
  if (!VIEWER && !AUDIENCE) {
    deck = normalize(blankDeck()); syncStubs(); reA(); render(); setupApps();
    dvObserver.observe($('#edhost'), {childList:true,subtree:true});
    dvObserver.observe($('#player'), {childList:true,subtree:true});
    recoverCopies('deck',loadDeck);
  }
}
if (!EMB && !AUDIENCE && !VIEWER && QS.get('review'))
  receiveReview(QS.get('review')).catch(e=>toast(e.message));
if(!EMB && !AUDIENCE && !VIEWER && QS.get('probe') && deck.id===QS.get('presentation')) {
  const scene=S(QS.get('scene')), p=scene?.c.probes?.find(x=>x.key===QS.get('probe'));
  if(p && S(p.target)) {
    present(scene.id);
    openProbe(p);
  } else toast('This viewer link is no longer available');
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) flushDeck();
});
