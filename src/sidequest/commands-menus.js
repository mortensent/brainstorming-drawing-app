/* ------------------------------------------------------------------ commands, menus */
let menuFns = [], lastGo = null;
function openMenu(anchor, items) {
  const m = $('#menu'); menuFns = [];
  m.innerHTML = items.map(it => it.sep ? '<div class="sep"></div>' : it.h ? `<div class="mh">${esc(it.h)}</div>` : (menuFns.push(it.fn), `<button class="mi" data-mi="${menuFns.length - 1}">${esc(it.label)}${it.d ? `<span class="d">${esc(it.d)}</span>` : ''}</button>`)).join('');
  m.style.display = 'block'; const r = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: anchor.x, bottom: anchor.y };
  m.style.left = Math.max(8, Math.min(r.left, innerWidth - m.offsetWidth - 8)) + 'px'; m.style.top = Math.max(8, Math.min(r.bottom + 6, innerHeight - m.offsetHeight - 8)) + 'px';
}
document.addEventListener('click', e => {
  if (Date.now() - lpAt < 800 && !e.target.closest('#menu')) return;   // the click that ends a long press
  const mi = e.target.closest('#menu [data-mi]'); if (mi) { $('#menu').style.display = 'none'; menuFns[+mi.dataset.mi]?.(); return; }
  if (!e.target.closest('#menu')) $('#menu').style.display = 'none';
  const vb = e.target.closest('[data-view]'); if (vb) { st.view = vb.dataset.view; if (st.view === 'scene' && !st.sel) st.sel = A.T[0]?.id; render(); if (st.view === 'map') requestAnimationFrame(fitMap); return; }
  const go = e.target.closest('[data-go]');
  if (go) { const id = go.dataset.go, now = Date.now(), dbl = lastGo && lastGo.id === id && now - lastGo.t < 420; lastGo = dbl ? null : { id, t: now }; st.sel = id; st.edSel = null; render(); if (dbl) { const sc = S(id); inlineEdit($(`#outline [data-go="${id}"] .t`), sc.c.title || '', v => mutate(() => { sc.c.title = v; })); } return; }
  const c = e.target.closest('[data-cmd]'); if (c) command(c.dataset.cmd, c, e);
});
function command(cmd, el, ev) {
  const s = S(st.sel);
  switch (cmd) {
    case "journey-panel": case "details-panel": {
      const panel = el.getAttribute("aria-controls");
      for (const side of ["left", "right"]) {
        const p = document.getElementById(side);
        p.classList.toggle("drawer-open", panel === side && !p.classList.contains("drawer-open"));
      }
      if (Phone.on && st.view === 'scene') renderEditor();
      break;
    }
    case 'undo': undo(); break;
    case 'add-after': if (s) addAfter(s.id); else toast('Select a scene first'); break;
    case 'add-quest': if (s) addQuest(s.id); else toast('Select a scene first'); break;
    case 'toggle-key': if (s) mutate(() => { s.key = !s.key; }); break;
    case 'edit-scene': if (s) { st.view = 'scene'; render(); } break;
    case 'present-here': if (s) present(s.id); break;
    case 'audience-window': presenterCmd('audience'); break;
    case 'present-start': present(ev?.shiftKey && s ? s.id : deck.start); break;
    case 'rehearse': rehearse(ev?.shiftKey && s ? s.id : deck.start); break;
    case 'layout': mutate(autoLayout); fitMap(); break;
    case 'mz-in': zoomStep(1.25); break;
    case 'mz-out': zoomStep(1 / 1.25); break;
    case 'mz-fit': zoomFit(); break;
    case 'ed-box': addBox(); break;
    case 'ed-group': addBox('group'); break;
    case 'ed-bar': addBox('bar'); break;
    case 'ed-copy-prev': { const p = sceneBefore(s); if (!p) { toast('This is the first scene on its path'); break; } mutate(() => { s.c.diagram = JSON.parse(JSON.stringify(p.c.diagram)); if (!['diagram', 'diagram-notes'].includes(s.template)) s.template = 'diagram'; }); toast('Diagram continued from “' + sceneName(p) + '”: move boxes and they will morph'); break; }
    case 'ed-import': importMenu(el); break;
    case 'ed-lb': editInLinkboard(s); break;
    case 'ed-image': if (s) pickImage(); break;
    case 'ed-chart': if (s) { if (s.template !== 'chart') mutate(() => { s.template = 'chart'; }); focusField('[data-ch="data"]'); } break;
    case 'open-lb': window.open('../index.html', 'linkboard'); break;
    case 'ed-preview': previewInto(s); break;
    case 'ed-prev': { const p = sceneBefore(s); if (p) { st.sel = p.id; st.edSel = null; render(); } break; }
    case 'ed-next': if (s?.next) { st.sel = s.next; st.edSel = null; render(); } break;
    case 'theme-menu': themeMenu(el); break;
    case 'app-theme': { const r = document.documentElement, cur = r.dataset.theme || 'auto', nx = cur === 'auto' ? 'dark' : cur === 'dark' ? 'light' : 'auto'; if (nx === 'auto') delete r.dataset.theme; else r.dataset.theme = nx; toast('App: ' + nx); break; }
    case 'library': openLibrary(); break;
    case 'fork': copyDeck(deck); break;
    case 'new-menu-old': openMenu(el, [{ h: 'Start a presentation' }, { label: 'Design review', d: 'sample with side quests', fn: () => loadDeck(sampleDeck()) }, { label: 'Product pitch', d: 'outline', fn: () => loadDeck(pitchDeck()) }, { label: 'Project update', d: 'outline', fn: () => loadDeck(updateDeck()) }, { label: 'Blank', fn: () => loadDeck(blankDeck()) }]); break;
    case 'export-menu': openMenu(el, [{ h: 'Share' }, { label: 'Presentation file (HTML)', d: 'present anywhere, map included', fn: () => exportHTML('view') }, { label: 'Editable file (HTML)', d: 'opens in the editor', fn: () => exportHTML('edit') }, { label: 'Questions & actions', d: 'Review or export private meeting notes', fn: () => reviewMeeting() }, { h: 'Handout' }, ...(() => { const r = lastRun(); return r ? [{ label: 'The talk you gave', d: `${r.rehearse ? 'rehearsed' : 'given'} ${new Date(r.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}: your route, the rest after it`, fn: () => openHandout(r) }] : [{ label: 'The talk you gave', d: 'present first: the handout follows your route', fn: () => toast('Present the talk (or rehearse it) and the handout follows the route you took') }]; })(), { label: 'The whole deck', d: 'the main path, then every side quest', fn: () => openHandout(wholeDeckRun()) }, { sep: true }, {label:'Portable backup (JSON)',d:'includes all attachments',fn:() => exportHTML('json')},
      {label:'Attachments and storage…',fn:showAssets},
      {label:'Recovery copies…',fn:() => recoverCopies('deck',loadDeck)}]); break;
  }
}
$('#deck-title').addEventListener('input', e => { deck.title = e.target.value; if (deck.demo && !VIEWER) forkDemo(true); changed(true); });
function importMenu(el) {
  let idx = []; try { idx = JSON.parse(ls.get('linkboard.index') || '[]'); } catch (_) {}
  if (!idx.length) { toast('No Linkboard diagrams saved in this browser yet'); return; }
  openMenu(el, [{ h: 'Use a Linkboard drawing on this slide' }, ...idx.slice(0, 12).map(d => ({ label: d.title || 'Untitled', fn: () => importLinkboard(d.id) }))]);
}
/* A Linkboard diagram scaled into the slide: boxes keep their ids (so later scenes can morph
   them), containers become group frames, and tags become labelled connections. */
/* A Linkboard diagram scaled into the slide: boxes keep their ids (so later scenes can morph
   them), containers become group frames, tags become labelled connections whose signals are the
   detail shown when the audience explores the diagram. */
/* ---- views of one drawing
   A slide linked to a Linkboard drawing can show all of it or a part: any groups (with what is
   inside them), any signal tags (with the boxes they join) and any boxes picked by hand. The rest
   is faded for context or hidden, and the slide either zooms to the part or keeps the whole
   drawing in frame. Boxes keep their ids, so moving between two views of the same drawing morphs
   like a camera move. */
const lbViewOn = v => v?.mode === 'part' && ((v.groups || []).length + (v.tags || []).length + (v.nodes || []).length) > 0;
