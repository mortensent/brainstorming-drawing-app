/* ------------------------------------------------------------------ side quests while presenting
   Right-click (or a long press) takes the side quest; with more than one it lists them by number. */
function sideOption() {
  const s = S(PR.id), ds = s.detours.map((d, i) => ({ d, i, t: S(d.to) })).filter(x => x.t && x.i < 9);
  if (!ds.length) { toast('No side quest from this slide'); return; }
  if (ds.length === 1) { goDetour(ds[0].i); return; }
  const o = $('#pchoose'), p = pace();
  o.innerHTML = `<div class="choose"><h3>Take a side quest or detail path<small>Press its number or click it · Esc or right-click stays on the main path${p.B ? ` · ${p.slack < 0 ? fmtM(-p.slack) + ' over already' : fmtM(p.slack) + ' spare'}` : ''}</small></h3>${ds.map(x => { const qi = A.quest.get(x.d.to);
    return `<button class="pgo" data-pchoice="${x.i}" style="--qc:${qi?.color || '#818cf8'}"><div class="pth">${thumb(x.t)}</div><div><span class="pk">${x.i + 1}</span><b>${esc(x.d.label || sceneName(x.t))}</b><small>${qi ? esc(kindName(qi) + ' · ' + questNote(qi)) : 'Detour'}</small>${costNote(qi, p)}</div></button>`; }).join('')}</div>`;
  o.classList.add('on');
}

/* ------------------------------------------------------------------ exploring a diagram (I)
   Point at or tap a box or connection: it and what it connects to light up, the rest dims, and a
   card shows its detail. Clicking pins the card; clicking the background unpins, then moves on.
   The audience window mirrors it. */
const hlKeyOf = t => { const b = t?.closest?.('.dbox'); if (b && !t.closest('.sqb')) return { k: 'b', id: b.dataset.bid }; const l = t?.closest?.('[data-link],[data-pl]'); return l ? { k: 'l', id: l.dataset.link || l.dataset.pl } : null; };
const sameHL = (a, b) => (!a && !b) || (a && b && a.k === b.k && a.id === b.id);
function setHL(h) { PR.hl = h; applyHL(); if (!AUDIENCE) bc?.postMessage({ t: 'hl', hl: h, inter: PR.inter }); }
function toggleInter() {
  if (deck.interactive === 'off') { toast('Interactive diagrams are off for this presentation'); return; }
  PR.inter = !PR.inter; PR.pin = null; presentEl.classList.toggle('inter', PR.inter); setHL(null);
  if (PR.inter && !pbox.querySelector('.slide .dg')) toast('Nothing to explore on this slide: try it on a diagram');
}
function applyHL() {
  if (!pbox) return;
  pbox.querySelectorAll('.itip').forEach(x => x.remove());
  const dg = pbox.querySelector('.slide .dg'); if (!dg) return;
  $$('.trace-source',dg).forEach(x=>x.classList.remove('trace-source'));
  dg.classList.remove('dim'); $$('.hl', dg).forEach(x => x.classList.remove('hl'));
  const h = PR.hl, s = S(PR.id); if (!PR.inter || !h || !s) return;
  const D = s.c.diagram, bx = new Map(D.boxes.map(b => [b.id, b])), mark = sel => $$(sel, dg).forEach(x => x.classList.add('hl'));
  let html = '', R = null, qc = PAL.indigo;
  if (h.k === 'b') {
    const b = bx.get(h.id); if (!b) return;
    const ls = D.links.filter(l => !l.ghost && (l.from === b.id || l.to === b.id)), det = s.detours.findIndex(d => d.anchor === b.id && S(d.to));
    mark(`[data-bid="${b.id}"]`); mark(`[data-of~="${CSS.escape(b.id)}"]`); ls.forEach(l => { mark(`[data-lid="${l.id}"]`); mark(`[data-pl="${l.id}"]`); mark(`[data-bid="${l.from === b.id ? l.to : l.from}"]`); });
    qc = PAL[b.color] || PAL.slate; R = b;
    html = `<div class="k">${b.shape === 'group' ? 'Group' : b.shape === 'bar' ? 'Bus' : 'Block'}</div><h4>${esc(b.label || '—')}</h4>${b.sub ? `<div class="sub">${esc(b.sub)}</div>` : ''}${b.info ? `<div class="info">${esc(b.info)}</div>` : ''}
      ${ls.length ? `<ul>${ls.map(l => { const o = bx.get(l.from === b.id ? l.to : l.from); return `<li><b>${esc(l.label || '—')}</b><span>${l.from === b.id ? '→' : '←'} ${esc(o?.label || '')}</span></li>`; }).join('')}</ul>` : ''}
      ${det >= 0 && det < 9 ? `<div class="go">Side quest ${det + 1} · ${esc(s.detours[det].label)}</div>` : ''}`;
  } else {
    const l = D.links.find(x => x.id === h.id), a = l && bx.get(l.from), b = l && bx.get(l.to); if (!a || !b) return;
    mark(`[data-lid="${l.id}"]`); mark(`[data-pl="${l.id}"]`); mark(`[data-bid="${l.from}"]`); mark(`[data-bid="${l.to}"]`);
    qc = PAL[l.color] || PAL.slate; const r = route(a, b); R = { x: r.mx - 20, y: r.my - 20, w: 40, h: 40 };
    const sig = lines(l.detail);
    html = `<div class="k">Connection</div><h4>${esc(l.label || 'Connection')}</h4><div class="sub">${esc(a.label)} ${l.arrow === false ? '—' : '→'} ${esc(b.label)}</div>
      ${sig.length ? `<ul>${sig.map(x => { const m = x.match(/^(.+?)(?:\s+[—–-]\s+|:\s+|\s*\|\s*)(.*)$/); return `<li><b>${esc(m ? m[1] : x)}</b><span>${esc(m ? m[2] : '')}</span></li>`; }).join('')}</ul>` : ''}`;
  }
  const traceCard = slideTrace(D,h,bx,dg);
  html = h.trace && traceCard ? traceCard : html + traceCard;
  html += probeActions(s,h);
  dg.classList.add('dim');
  const tip = document.createElement('div'); tip.className = h.locked ? 'itip locked' : 'itip'; tip.style.setProperty('--qc', qc); tip.innerHTML = html; pbox.appendChild(tip);
  /* Beside, below or above: whichever covers least of what is lit (dimmed boxes matter less). */
  const tw = 440, th = tip.offsetHeight, lit = new Set($$('.dbox.hl', dg).map(e => e.dataset.bid));
  const ov = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  const cy = R.y + R.h / 2 - th / 2, cx = R.x + R.w / 2 - tw / 2;
  const best = [[64,H-th-54],[W-tw-64,H-th-54],[R.x + R.w + 30, cy], [R.x - tw - 30, cy], [cx, R.y + R.h + 30], [cx, R.y - th - 30]].map(([x0, y0]) => {
    const x = clamp(x0, 24, W - tw - 24), y = clamp(y0, 24, H - th - 24), T = { x, y, w: tw, h: th };
    const score = ov(T,{x:0,y:0,w:W,h:196}) * 2 + ov(T, R) * 3 + Math.hypot(cx-x,cy-y) + D.boxes.reduce((a, b) => a + (b.shape === 'group' ? 0 : ov(T, b) * (lit.has(b.id) ? 1 : .15)), 0) + (Math.abs(x - x0) + Math.abs(y - y0)) * 20;
    return { x, y, score };
  }).sort((a, b) => a.score - b.score)[0];
  tip.style.left = best.x + 'px'; tip.style.top = best.y + 'px';
}
const pstage = $('#pstage');
pstage.addEventListener('pointermove', e => { if (!PR.inter || TV.on || AUDIENCE || TWIN.on && !TWIN.lead || e.pointerType === 'touch' || PR.pin || PR.busy) return; const k = hlKeyOf(e.target); if (!sameHL(k, PR.hl)) setHL(k); });
pstage.addEventListener('pointerleave', () => { if (PR.inter && !PR.pin && PR.hl && !(TWIN.on && !TWIN.lead)) setHL(null); });
/* Fingers and pens: swipe to move on or back, long-press for the side quests. */
let noClickUntil = 0, sw = null;
pstage.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' && e.button === 0 && !TV.on && !e.target.closest('.splot,.kc,.vals')) sw = { x: e.clientX, y: e.clientY, t: Date.now() }; });
pstage.addEventListener('pointerup', e => {
  const d = sw; sw = null; if (!d || AUDIENCE || TV.on || pinch.size) return;
  const dx = e.clientX - d.x, dy = e.clientY - d.y;
  if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.4 && Date.now() - d.t < 700) { noClickUntil = Date.now() + 500; dx < 0 ? goNext() : goBack(); }
});
longPress(pstage, ev => { if (AUDIENCE || TV.on || ev.target?.closest?.('.splot,.dv,.kc,.pzon .dbox,.pzbar')) return; noClickUntil = Date.now() + 700; sw = null; sideOption(); });
presentEl.addEventListener('contextmenu', e => {
  e.preventDefault(); if (AUDIENCE || TV.on || Date.now() - lpAt < 900) return;
  if ($('#pchoose').classList.contains('on')) { closeOverlays(); return; }
  if ($('.ovl.on') || PR.busy) return;
  sideOption();
});
let palItems = [], palOn = 0;
function openPalette() {
  $('#palette').classList.add('on'); $('#palq').value = ''; renderPalette(); setTimeout(() => $('#palq').focus(), 0);
}
function renderPalette() {
  const q = $('#palq').value.trim().toLowerCase(), keys = A.T.filter(s => s.key), all = deck.scenes.filter(s => !s.key || !A.tIdx.has(s.id));
  const m = s => !q || sceneName(s).toLowerCase().includes(q) || slideNum(s).includes(q);
  const K = keys.filter(m), O = all.filter(m);
  palItems = [...K, ...O]; palOn = clamp(palOn, 0, Math.max(0, palItems.length - 1));
  const row = (s, i) => `<div class="pi${i === palOn ? ' on' : ''}" data-pal="${i}">${s.key ? '<span class="star">★</span>' : `<span class="sw" style="background:${A.quest.get(s.id)?.color || '#6366f1'}"></span>`}${esc(sceneName(s))}<small>${slideNum(s)}${A.quest.get(s.id) ? ' · ' + esc(A.quest.get(s.id).name) : ''}</small></div>`;
  $('#pall').innerHTML = (K.length ? '<div class="ph">Key points</div>' + K.map((s, i) => row(s, i)).join('') : '') + (O.length ? '<div class="ph">All slides</div>' + O.map((s, i) => row(s, i + K.length)).join('') : '');
}
$('#palq').addEventListener('input', () => { palOn = 0; renderPalette(); });
$('#palq').addEventListener('keydown', e => {
  if (e.key === 'ArrowDown') { palOn++; renderPalette(); e.preventDefault(); } else if (e.key === 'ArrowUp') { palOn--; renderPalette(); e.preventDefault(); }
  else if (e.key === 'Enter') { const s = palItems[palOn]; closeOverlays(); if (s) travelTo(s.id); } else if (e.key === 'Escape') closeOverlays();
  e.stopPropagation();
});
function closeOverlays() { $('#palette').classList.remove('on'); $('#pchoose').classList.remove('on'); hidePeek(); }
presentEl.addEventListener('click', e => {
  if (AUDIENCE || Date.now() < noClickUntil) return;
  const probe=e.target.closest('[data-probe]'); if(probe) return openProbe(S(PR.id).c.probes[+probe.dataset.probe]);
  if (PR.inter && traceCommand(e.target)) return;
  if (TV.on && e.target.closest('#pstage')) { tvClick(e); return; }
  const ch = e.target.closest('[data-choice]'); if (ch) { ch.dataset.choice === 'next' ? goNext() : goDetour(+ch.dataset.choice); return; }
  const pc = e.target.closest('[data-pchoice]'); if (pc) { goDetour(+pc.dataset.pchoice); return; }
  const pg = e.target.closest('[data-pgo]'); if (pg) { pg.dataset.pgo === 'next' ? goNext() : goDetour(+pg.dataset.pgo); return; }
  const pj = e.target.closest('[data-pjump]'); if (pj) { travelTo(pj.dataset.pjump); return; }
  const pal = e.target.closest('[data-pal]'); if (pal) { const s = palItems[+pal.dataset.pal]; closeOverlays(); if (s) travelTo(s.id); return; }
  const pcmd = e.target.closest('[data-pcmd]'); if (pcmd) { presenterCmd(pcmd.dataset.pcmd); return; }
  if (e.target.closest('.ovl')) { if (e.target.id === 'palette' || e.target.id === 'pchoose') closeOverlays(); return; }
  if (pzEat) { const t = pzEat; pzEat = 0; if (Date.now() - t < 400) return; }
  const pz = e.target.closest('[data-pz]'); if (pz) { pzCmd(pz.closest('.slide').dataset.sid, pz.dataset.pz); return; }
  const pw = e.target.closest('[data-pzw]'); if (pw) { const sl = pw.closest('.slide'), z = pzState(sl.dataset.sid); z.wires.splice(+pw.dataset.pzw, 1); z.checked = false; pzDraw(sl); pzSend(sl.dataset.sid); return; }
  if (e.target.closest('.pzon .dbox,.pzbar')) return;
  if (PR.inter && e.target.closest('#pbox')) { const k = hlKeyOf(e.target); if (k) { PR.pin = PR.pin && sameHL(PR.pin, k) ? null : {...k,locked:true}; setHL(PR.pin || k); return; } }
  if (e.target.closest('.splot,.dv,.kc')) return;
  if (live.tool && e.target.closest('#pstage')) return;
  if (e.target.closest('#pstage') && !e.target.closest('.choice')) { if (PR.pin) { PR.pin = null; setHL(null); return; } goNext(); }
});
function presenterCmd(c) {
  if (c === 'map' || c === 'travel') TV.on ? diveTo(PR.id) : openTravel();
  else if (c === 'search') openPalette();
  else if (c === 'black') { presentEl.classList.toggle('black'); bc?.postMessage({ t: 'black', on: presentEl.classList.contains('black') }); }
  else if (c === 'audience') {
    if (!channel) { toast('This browser cannot synchronise the audience window.'); return; }
    const url = new URL(location.href);
    url.search = new URLSearchParams({audience:'1',session});
    if (!window.open(url.href, 'sq-' + session, 'popup,width=1280,height=760')) { toast('Allow pop-ups to open the audience window.'); return; }
    toast('Audience window opened: drag it to the projector and press F there for full screen'); }
  else if (c === 'exit') exitPresent();
  else if (c === 'discussion') toggleQA();
  else if (c === 'pause') togglePause();
  else if (c === 'panel') { PR.panel = !PR.panel; presentEl.classList.toggle('panel', PR.panel); layoutPlayer(); showNow(); }
}
let idleT;
function wakeMeetingBar() {
  presentEl.classList.remove('idle'); clearTimeout(idleT);
  idleT = setTimeout(() => presentEl.classList.add('idle'), 2400);
}
presentEl.addEventListener('pointermove', wakeMeetingBar);
presentEl.addEventListener('pointerdown', wakeMeetingBar);
document.addEventListener('keydown', e => {
  const tag = e.target.tagName; if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target.isContentEditable) return;
  if (PR.on) {
    if (e.target.closest('#meetingBar button,#routeBar button,.splot button,.kc button') && ['Enter',' '].includes(e.key)) return;
    if (AUDIENCE && e.key !== 'f' && e.key !== 'F') return;
    if (!AUDIENCE && !TV.on && !$('.ovl.on') && liveKey(e)) return;
    if (TV.on) { if (!$('.ovl.on')) tvKey(e); else if (e.key === 'Escape') closeOverlays(); return; }
    switch (e.key) {
      case 'ArrowRight': case ' ': case 'PageDown': case 'Enter': e.preventDefault(); goNext(); break;
      case 'ArrowLeft': case 'PageUp': case 'Backspace': e.preventDefault(); goBack(); break;
      case 'm': case 'M': case 'g': case 'G': e.preventDefault(); if ($('.ovl.on')) closeOverlays(); openTravel(); break;
      case '/': e.preventDefault(); openPalette(); break;
      case 'p': case 'P': presenterCmd('panel'); break;
      case 'k': case 'K': openRadialKeys(); break;
      case 'i': case 'I': toggleInter(); break;
      case 'b': case 'B': presenterCmd('black'); break;
      case 'q': case 'Q': toggleQA(); break;
      case 'w': case 'W': presenterCmd('audience'); break;
      case 'h': case 'H': togglePause(); break;
      case 'f': case 'F': document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.(); break;
      case 'Escape': if ($('#menu').style.display === 'block') $('#menu').style.display = 'none'; else if ($('.ovl.on')) closeOverlays(); else exitPresent(); break;
      default: if (/^[1-9]$/.test(e.key)) goDetour(+e.key - 1);
    }
    return;
  }
  if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'z' || e.key.toLowerCase() === 'y')) { e.preventDefault(); e.shiftKey || e.key.toLowerCase() === 'y' ? redo() : undo(); return; }
  if (e.key === 'Delete' || e.key === 'Backspace') {
    if (st.view === 'scene' && st.edSel) deleteEdSel();
    else if (st.view === 'map' && st.sel) deleteScene(st.sel);
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && st.view === 'scene' && S(st.sel)?.c.diagram.boxes.length) { e.preventDefault(); st.edSel = 'dg'; renderEditor(); renderInspector(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') { e.preventDefault(); if (st.view === 'scene' && st.edSel?.startsWith('b:')) dupBox(); else if (st.view === 'scene' && plotSel(S(st.sel))) dupPlot(); else if (S(st.sel)) dupScene(S(st.sel)); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (editKey(e)) return;
  if (e.key === '+' || e.key === '=') { zoomStep(1.25); return; }
  if (e.key === '-' || e.key === '_') { zoomStep(1 / 1.25); return; }
  if (e.key === '0') { zoomFit(); return; }
  if (e.key === 'k' || e.key === 'K') command('toggle-key');
  if (e.key === 'Escape') { if (appsMenu()?.classList.contains('on')) { closeApps(); return; } if ($('#library').classList.contains('on')) { closeLibrary(); return; } if ($('#rehearsal').classList.contains('on')) { $('#rehearsal').classList.remove('on'); return; } if ($('#imgtool').classList.contains('on')) { $('#imgtool').classList.remove('on'); return; } st.edSel = null; render(); }
});
/* Editing shortcuts. They stay out of the way while typing, and while a menu or panel is open. */
const EDIT_KEYS = [['M', 'Map view'], ['S or Enter', 'Slide view of the selected slide'], ['← →', 'Previous / next slide on its path'], ['↓ ↑', 'Into the first side quest / back to where it left'],
  ['P', 'Present from the selected slide'], ['Shift+P', 'Present from the start'], ['R', 'Rehearse from the selected slide'], ['T', 'Preview the transition into the selected slide'],
  ['W', 'Audience window: a second window showing what the audience sees, live'], ['K', 'Key point on or off'], ['Ctrl+D', 'Duplicate'], ['Del', 'Delete'], ['Alt+↑ ↓', 'Move the slide earlier or later'], ['Ctrl+Z', 'Undo'], ['+ − 0', 'Zoom in, out, fit'], ['?', 'This list']];
function setView(v) { if (st.view === v) return; st.view = v; if (v === 'scene' && !S(st.sel)) st.sel = A.T[0]?.id; render(); if (v === 'map') requestAnimationFrame(fitMap); }
function selectScene(s) { if (!s) return; st.sel = s.id; st.edSel = null; render(); if (st.view === 'map') revealOnMap(s); }
/* Keep the selected card on screen when the keyboard moves to it. */
const revealOnMap = s => onShownMap(() => cardOnScreen(s));
function cardOnScreen(s) {
  const r = $('#map').getBoundingClientRect(), l = innerWidth > 1100 ? 290 : 20, rr = innerWidth > 820 ? 344 : 20, k = st.mt.k;
  const x0 = s.x * k + st.mt.x, y0 = s.y * k + st.mt.y, x1 = x0 + CW * k, y1 = y0 + CH * k;
  if (x0 >= l && x1 <= r.width - rr && y0 >= 80 && y1 <= r.height - 90) return;
  st.mt = { k, x: l + (r.width - l - rr) / 2 - (s.x + CW / 2) * k, y: r.height / 2 - (s.y + CH / 2) * k };
  applyMapT();
}
function editKey(e) {
  if ($('#menu').style.display === 'block' || $('#library').classList.contains('on') || document.querySelector('dialog[open]')) return false;
  const k = e.key, s = S(st.sel);
  if (k === 'm' || k === 'M') { setView('map'); return true; }
  if (k === 's' || k === 'S' || (k === 'Enter' && st.view === 'map' && s)) { setView('scene'); return true; }
  if (k === 'p' || k === 'P' || k === 'F5') { e.preventDefault(); present(e.shiftKey || !s ? firstSlide() : s.id); return true; }
  if (k === 'r' || k === 'R') { rehearse(e.shiftKey || !s ? firstSlide() : s.id); return true; }
  if ((k === 't' || k === 'T') && s) { previewInto(s); return true; }
  if (k === 'w' || k === 'W') { presenterCmd('audience'); return true; }
  if (k === '?') { showEditKeys(); return true; }
  if (st.edSel || !s) return false;
  if (k === 'ArrowRight') { e.preventDefault(); selectScene(S(s.next)); return true; }
  if (k === 'ArrowLeft') { e.preventDefault(); selectScene(sceneBefore(s)); return true; }
  if (k === 'ArrowDown') { e.preventDefault(); selectScene(S(s.detours.find(d => S(d.to))?.to)); return true; }
  if (k === 'ArrowUp') { e.preventDefault(); const q = A.quest.get(s.id); selectScene(q ? q.from : null); return true; }
  return false;
}
function showEditKeys() {
  let d = $('#keyhelp');
  if (!d) { d = document.createElement('dialog'); d.id = 'keyhelp'; document.body.appendChild(d); d.addEventListener('click', ev => { if (ev.target === d || ev.target.closest('[data-close]')) d.close(); }); }
  d.innerHTML = `<div class="kh"><h3>Editing shortcuts</h3><dl>${EDIT_KEYS.map(([a, b]) => `<dt><kbd>${esc(a)}</kbd></dt><dd>${esc(b)}</dd>`).join('')}</dl>
    <p>Presenting: Space or → next, ← back, 1–9 side quests, G map, / search, P presenter panel, N question, S spotlight, D fading ink, X scratchpad, W audience window, B black, F full screen, Esc stop.</p><button class="btn" data-close>Close</button></div>`;
  d.showModal();
}
addEventListener('resize', () => { if ($('#library').classList.contains('on')) fitThumbs(); if (PR.on) { layoutPlayer(); showNow(); } else if (st.view === 'scene') renderEditor(); });
/* The audience window follows the presenter: same transitions, nothing else on screen. While
   editing it shows the selected slide as the audience will see it, and plays previews. */
let audienceLive = false, audienceShown = null;
if (AUDIENCE) addEventListener('pagehide', () => bc?.postMessage({ t: 'bye' }));
function audienceFollow() { if (!audienceLive || PR.on || AUDIENCE || !S(st.sel) || audienceShown === st.sel) return; audienceShown = st.sel; bc?.postMessage({ t: 'show', id: st.sel }); }
/* Everything about the moment besides the slide itself, for a window or a device that has just joined. */
function tellAll() {
  const s = S(PR.shown || PR.id); sendValues(); sendLive(); sendDecisions(); sendPlots(); for (const id of KV.keys()) sendKind(id); for (const id of PZ.keys()) pzSend(id); if (DVV.has(s?.id)) dvSend(s.id);
  bc.postMessage({ t: 'progress', pct: PR.progress }); bc.postMessage({ t: 'hl', hl: PR.hl, inter: PR.inter }); bc.postMessage({ t: 'black', on: presentEl.classList.contains('black') });
  if (!S(PR.id).hidden) bc.postMessage({ t: 'build', n: PR.buildStep }); if (s?.c.wipe?.pos != null) bc.postMessage({ t: 'wipe', sid: s.id, pos: s.c.wipe.pos });
}
/* What the presenter did, shown here: in the audience window, and on the other device. */
function follow(m) {
  if (m.t === 'live') receiveLive(m);
  else if (m.t === 'tv') {
    if (m.op === 'open') openTravel(true);
    else if (m.op === 'dive') diveTo(m.id, true);
    else if (m.op === 'cam' && TV.on) { if (TV.busy) TV.pend = m; else tvRemote(m); }   /* arriving mid-move, it is applied when the move ends */
  }
  else if (m.t === 'hl') { PR.inter = !!m.inter; presentEl.classList.toggle('inter', PR.inter); PR.hl = m.hl; if (!AUDIENCE) PR.pin = m.hl?.locked ? m.hl : null; applyHL(); }
  else if (m.t === 'black') presentEl.classList.toggle('black', m.on);
  else if (m.t === 'build') { PR.buildStep = m.n; applyBuildState(); }
  else if (m.t === 'dv') { m.view ? DVV.set(m.sid, m.view) : DVV.delete(m.sid); const el = pbox?.querySelector(`.dv[data-sid="${m.sid}"]`); if (el) dvDraw(el, false); }
  else if (m.t === 'pz') { m.z ? PZ.set(m.sid, m.z) : PZ.delete(m.sid); const sl = pbox?.querySelector(`:scope > .slide[data-sid="${m.sid}"]`); if (sl) pzDraw(sl); }
  else if (m.t === 'plot') receivePlot(m);
  else if (m.t === 'kind') { receiveKind(m); if (!AUDIENCE) syncBack(); }
  else if (m.t === 'cam') receiveCam(m);
  else if (m.t === 'board') receiveBoard(m);
  else if (m.t === 'wipe') { const w = pbox?.querySelector(`.wipe-wrap[data-wipe-sid="${m.sid}"]`); if (w) setWipePos(w, m.pos, false); }
}
if (channel) channel.onmessage = ev => {
  const m = ev.data || {};
  if (AUDIENCE) {
    if (m.t === 'progress') {
      PR.progress = m.pct;
      $('#phud .prog i').style.width = (100 - m.pct) + '%';
    }
    if (m.t === 'decision') receiveDecisions(m);
    if (m.t === 'values') receiveValues(m);
    if (m.t === 'deck' || m.t === 'state') { deck = m.deck || deck; reA(); if(PR.on)startDecisionSession(); }
    if (m.t === 'state') { if (!PR.on) present(m.id); else { PR.id = m.id; showNow(); } }
    if (PR.on) follow(m);
    if (m.t === 'go' && PR.on) { if (TV.on) closeTravel(); const from = S(m.from), to = S(m.to); DVV.delete(m.to); forgetViews(m.to); if(m.focus) DVV.set(m.to,m.focus); PR.hl = null; applyHL(); const cur = pbox.querySelector(':scope > .slide'), nxt = makeSlide(to, { num: slideNum(to), at: to.id, present: true }); PR.id = PR.built = m.to; PR.buildStep = 0; hud(); applyBuildState(nxt); runTransition(pbox, cur, nxt, m.tr, from, to).then(() => { applyBuildState(); mountPlots(); }); }
    if (m.t === 'deck' && PR.on && !PR.busy && !TV.on && S(PR.id)) showNow();
    if (m.t === 'show' && PR.on && !PR.busy && S(m.id)) { if (TV.on) closeTravel(); PR.id = m.id; showNow(); }
  } else if (m.t === 'hello' && PR.on) {
    audienceLive = true;
    channel.postMessage({ t: 'state', id: PR.shown, deck }); tellAll(); applyBuildState();
  } else if (m.t === 'hello') {
    /* opened while editing: it shows the selected slide, follows edits, and plays previews */
    audienceLive = true; audienceShown = st.sel;
    bc.postMessage({ t: 'state', id: S(st.sel) ? st.sel : firstSlide(), deck });
    toast('Audience window connected: it follows the selected slide and plays transition previews');
  } else if (m.t === 'bye') audienceLive = false;
};

