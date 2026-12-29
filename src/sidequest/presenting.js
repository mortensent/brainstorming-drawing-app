/* ------------------------------------------------------------------ presenting */
const PR = { on: false, id: null, hist: [], t0: 0, arr: 0, run: null, pauseAt: 0, busy: false, panel: false, inter: false, hl: null, pin: null, buildStep: 0, built: null, mt: { k: 1, x: 0, y: 0 } };
const presentEl = $('#present'), player = $('#player');
let pbox = null;
function present(startId, opt = {}) {
  TWIN.starting?.();
  reA(); PR.on = true; PR.id = startId; PR.built = null; PR.hist = []; PR.qaMs = PR.qaStart = 0; PR.t0 = PR.arr = Date.now(); PR.pauseAt = 0; PR.panel = PR.panel && !AUDIENCE;
  PV.clear(); if (!AUDIENCE) { PZ.clear(); KV.clear(); }
  for (const s of deck.scenes) if (s.c.doc?.views?.length) DVV.delete(s.id);
  PR.run = AUDIENCE ? null : { rehearse: !!opt.rehearse, at: Date.now(), budget: deck.budget || 0, visits: [] };
  presentEl.classList.toggle('rehearsing', !!opt.rehearse); presentEl.classList.remove('paused');
  PR.inter = deck.interactive === 'on'; PR.hl = PR.pin = null; hidePeek(); $('#menu').style.display = 'none';
  UI.close(); UI.select(''); $('#app').style.visibility = 'hidden';   // nothing behind the slide needs drawing
  presentEl.classList.add('on'); presentEl.classList.toggle('panel', PR.panel); presentEl.classList.toggle('inter', PR.inter);
  PR.back = null; PR.shown = visibleNext(startId)?.id || firstSlide(); if (!AUDIENCE && TWIN.sim) loadValues(); startDecisionSession(); if (TWIN.sim) arriveValues(S(startId)); startMeeting(); layoutPlayer(); showNow(); rehearseHud();
  bc?.postMessage({ t: 'state', id: AUDIENCE ? PR.id : PR.shown, deck }); stepDecisions(); if (!AUDIENCE) sendValues();
  TWIN.began?.();
  if (!AUDIENCE && !TWIN.full?.() && document.documentElement.requestFullscreen && !VIEWER) document.documentElement.requestFullscreen().catch(() => {});
}
function exitPresent() {
  if (AUDIENCE) return; const elsewhere = TWIN.on && TWIN.screen; TWIN.leave?.();   // the tablet keeps the times of a talk on both
  const run = elsewhere ? null : PR.run; if (elsewhere) PR.run = null; if (run) { logVisit(); PR.run = null; PR.pauseAt = 0; if (VAL.set.size) run.values = [...VAL.set]; }
  stopDecisionSession(); resetLive(); PR.on = false; mountPlots(); closeTravel(); bc?.postMessage({ t: 'values', set: [], calc: [] }); presentEl.classList.remove('on', 'panel', 'black', 'rehearsing', 'paused'); closeOverlays(); rehearseHud();
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  $('#app').style.visibility = '';
  st.sel = PR.id; TWIN.ended?.(); render();
  /* what was shown, and for how long, is kept for the handout; a rehearsal asks whether to keep its times */
  if (run && run.visits.length) {
    const n = new Set(run.visits.map(v => v.id)).size;
    if (run.rehearse || n >= 2) saveRun({ ...run, title: deck.title });
    if (run.rehearse) rehearsalSummary(run);
    else if (meetingNotes().some(x => x.at >= run.at))
      toastAct('Questions and notes from this presentation', 'Review & export', reviewMeeting);
    else if (n >= 3) toastAct('Done. A handout of the talk you just gave?', 'Make handout', () => openHandout(run));
  }
}
function layoutPlayer() {
  const r = $('#pstage').getBoundingClientRect();
  player.innerHTML = '<div class="stagebox" id="pbox"></div>'; pbox = $('#pbox');
  fitStage(player, pbox, r.width, r.height); mountLive();
}
/* Points that appear one at a time. Those still to come are left out for the audience, and grey for a presenter who has
   a view of their own. */
const buildItems = slide => [...slide?.querySelectorAll('.pts li, .cards > div, .cols > div') || []];
function applyBuildState(slide = pbox?.querySelector(':scope > .slide:last-of-type')) {
  const s = S(PR.id); if (!s || !slide || !s.c?.builds) return;
  syncBack(); if (!AUDIENCE) paintNext(); const own = !AUDIENCE && !TWIN.screen && (TWIN.on || audienceLive);
  buildItems(slide).forEach((el, i) => { const later = i > PR.buildStep; el.style.opacity = !later ? '' : AUDIENCE || TWIN.screen ? '0' : own ? '.4' : '0.08'; el.style.filter = later && own ? 'grayscale(1)' : ''; el.style.transition = 'opacity .25s'; });
}
/* How many points are still to come on this slide. */
const pointsLeft = () => S(PR.id)?.c?.builds ? Math.max(0, buildItems(pbox?.querySelector(':scope > .slide:last-of-type')).length - 1 - PR.buildStep) : 0;
function setBuild(n) { PR.buildStep = n; applyBuildState(); bc?.postMessage({ t: 'build', n }); }
function showNow() {
  if (PR.built !== PR.id) { PR.built = PR.id; PR.buildStep = 0; }
  if (live.pin != null) showPullout();
  pbox.innerHTML = ''; const s = S(PR.id); pbox.appendChild(makeSlide(s, { num: slideNum(s), at: s.id, present: true })); hud(); applyHL(); applyBuildState(); mountPlots();
  if (TV.on) { mountTravel(); TV.busy = false; TV.cam = clampTv(TV.cam); applyTv(false); tvTarget(TV.target || PR.id, false); }
}
/* From search or the presenter's minimap: dive if the map is out, otherwise fly. */
const travelTo = id => TV.on ? (TV.busy ? null : diveTo(id)) : jump(id);
/* `far` is set when the other device moved: the transition it chose. */
async function go(toId, how, detour, focus, far) {
  if (PR.busy || !toId || !far && !routeAllowed(toId,how)) return;
  const from = S(PR.id), to = S(toId); if (!to || TWIN.on && TWIN.screen && !TWIN.lead && to.hidden) return;
  if (!far) TWIN.going(); const last = how === 'back' ? PR.hist[PR.hist.length - 1]?.tr : null;
  const tr = far?.tr || pickTransition(from, to, how, detour, last);
  if (TV.on) closeTravel();
  resetLive(); PR.busy = true; closeOverlays(); PR.hl = PR.pin = null; applyHL();
  if (!AUDIENCE) { trackHidden(from, to, how); if (!to.hidden) { bc?.postMessage({ t: 'go', to: toId, tr: from.hidden ? { kind: 'fade' } : tr, from: PR.shown || from.id, focus, how }); PR.shown = toId; } if (TWIN.sim) arriveValues(to, how); }
  forgetViews(to.id); DVV.delete(to.id);
  if(focus) DVV.set(to.id,{...focus});
  const cur = pbox.querySelector(':scope > .slide'), nxt = makeSlide(to, { num: slideNum(to), at: to.id, present: true });
  if (how === 'back') PR.hist.pop(); else PR.hist.push({ id: from.id, tr });
  logVisit(); PR.id = PR.built = toId; PR.buildStep = 0; hud(); rehearseHud(); applyBuildState(nxt);
  try { await runTransition(pbox, cur, nxt, tr, from, to); } finally {
    PR.busy = false;
    applyBuildState(); mountPlots();
    pbox?.querySelectorAll('.probe-back,.probe-match').forEach(el=>el.disabled=false);
  }
}
const goNext = () => {
  const s = S(PR.id);
  if (s?.c?.builds) {
    if (PR.busy) return;
    if (PR.buildStep < buildItems(pbox?.querySelector(':scope > .slide')).length - 1) { setBuild(PR.buildStep + 1); return; }
  }
  if (kindStep(1) || plotStep(1)) return;
  const next = nextScene(s); if (next) go(next.id, s.hidden && PR.back === next.id ? 'return' : 'next'); else toast('End of the presentation');
};
const goDetour = i => { const d = S(PR.id).detours[i]; if (d && S(d.to)) go(d.to, 'detour', d); };
const goBack = () => {
  const s = S(PR.id); if (plotStep(-1) || kindStep(-1)) return;
  if (s?.c?.builds && PR.buildStep > 0) { if (!PR.busy) setBuild(PR.buildStep - 1); return; }
  const h = PR.hist[PR.hist.length - 1]; if (h) go(h.id, 'back');
};
function openRadialKeys() {
  const keys = deck.scenes.filter(x => x.key && !x.hidden);
  if (!keys.length) { toast('No key-point slides marked in this deck'); return; }
  const o = $('#pchoose');
  const R = 170;
  o.innerHTML = `<div class="radial-kp" style="position:relative;width:440px;height:440px;margin:auto"><div style="position:absolute;inset:0;display:grid;place-items:center;pointer-events:none"><div style="background:rgba(15,23,42,.88);color:#fff;padding:10px 16px;border-radius:99px;font:600 13px var(--font)">Key points (Esc)</div></div>${keys.map((k, i) => {
    const ang = (i / keys.length) * Math.PI * 2 - Math.PI / 2;
    const x = 220 + Math.cos(ang) * R, y = 220 + Math.sin(ang) * R;
    return `<button class="rkp-btn" data-rkp="${k.id}" style="position:absolute;left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;transform:translate(-50%,-50%);padding:8px 14px;border-radius:99px;border:1px solid rgba(255,255,255,.25);background:rgba(30,41,59,.94);color:#fff;font:600 13px var(--font);cursor:pointer;white-space:nowrap;max-width:170px;overflow:hidden;text-overflow:ellipsis">★ ${esc(sceneName(k))}</button>`;
  }).join('')}</div>`;
  o.querySelectorAll('[data-rkp]').forEach(b => b.onclick = () => { closeOverlays(); travelTo(b.dataset.rkp); });
  o.classList.add('on');
}
const jump = id => { if (id !== PR.id) go(id, 'jump'); };
function hud() {
  reA();setupDecisionRoutes();
  const s = S(PR.id), q = A.quest.get(s.id);
  $('#phud').innerHTML = `<div class="hud prog"><i style="width:${100 - (PR.progress ?? 100)}%"></i></div>
    <div class="hud questbar${q ? ' on' : ''}" style="--qc:${q?.color || '#818cf8'}"><span class="qd"></span>${q ? `${kindName(q)} · ${esc(q.name)} <small>${q.step + 1}/${q.steps.length} · ${q.kind === 'alt' ? 'rejoins at' : 'back to'} ${esc(sceneName(q.rejoin))}</small>` : ''}</div>
    <div class="hud ibadge">Exploring the diagram · I to stop</div>`;
  if (!AUDIENCE) updateMeeting();
  if (PR.panel) renderPanel();
}
function thumb(s, w = 112) { const el = makeSlide(s, { at: s.id }); el.style.transform = `scale(${w / W})`; return el.outerHTML.replace(/<(\/?)button\b/g, '<$1span'); /* it goes inside a button, and those cannot be nested */ }
function renderPanel() {
  const s = S(PR.id), q = A.quest.get(s.id), next = nextScene(s), p = pace();
  $('#ppanel').innerHTML = `${TWIN.row?.() || ''}<div class="ps" id="ptime"><h5>Elapsed <span>${slideNum(s)} · ${esc(sceneName(s))} · ${fmtM(slideT(s))}</span></h5><div class="timer">${fmtM(p.el)}</div><div class="pfin">${finishLine(p)}</div></div>
    <div class="ps"><h5>Paths from here</h5>
      ${next ? `<button class="pgo" data-pgo="next" data-to="${next.id}" style="--qc:${A.quest.get(next.id)?.color || '#818cf8'}"><div class="pth">${thumb(next)}</div><div><span class="pk">→</span><b>${esc(sceneName(next))}</b><small>${q && A.tIdx.has(next.id) ? 'Rejoin the main path' : 'Continue'}</small></div></button>` : '<p style="color:#8d96a7;margin:0">End of the talk.</p>'}
      ${s.detours.map((d, i) => { const t = S(d.to), qi = A.quest.get(d.to); return t ? `<button class="pgo" data-pgo="${i}" style="--qc:${qi?.color || '#818cf8'}"><div class="pth">${thumb(t)}</div><div><span class="pk">${i + 1}</span><b>${esc(d.label || sceneName(t))}</b><small>${qi ? esc(kindName(qi) + ' · ' + questNote(qi)) : 'Detour'}</small>${costNote(qi, p)}</div></button>` : ''; }).join('')}</div>
    <div class="ps"><h5>Notes</h5><div class="notes">${esc(fillText(s.c.notes) || '—')}</div></div>
    <div class="ps"><h5>Map <span>click to fly</span></h5><div class="minimap" id="minimap"></div></div>
    <div class="ps"><div class="pbtns"><button data-pcmd="map">Pull back to map (G)</button><button data-pcmd="search">Search (/)</button><button data-pcmd="black">Black (B)</button>${TWIN.on ? '' : '<button data-pcmd="audience">Audience window</button>'}<button data-pcmd="exit">Exit (Esc)</button></div></div>`;
  const mm = $('#minimap'), r = mm.getBoundingClientRect(), xs = deck.scenes.map(x => x.x), ys = deck.scenes.map(x => x.y);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), k = Math.min((r.width - 16) / (Math.max(...xs) + CW - x0), (r.height - 16) / (Math.max(...ys) + CH - y0));
  const walked = new Set(PR.hist.map(h => h.id));
  mm.innerHTML = `<svg width="${r.width}" height="${r.height}">${deck.scenes.flatMap(a => [a.next, ...pathsOut(a).map(d => d.to)].filter(Boolean).map(b => S(b)).filter(Boolean).map(b => `<line x1="${8 + (a.x - x0 + CW / 2) * k}" y1="${8 + (a.y - y0 + CH / 2) * k}" x2="${8 + (b.x - x0 + CW / 2) * k}" y2="${8 + (b.y - y0 + CH / 2) * k}" stroke="${A.quest.get(b.id)?.color || '#6366f1'}" stroke-width="2" opacity=".6"/>`)).join('')}
    ${deck.scenes.map(a => `<rect data-pjump="${a.id}" x="${8 + (a.x - x0) * k}" y="${8 + (a.y - y0) * k}" width="${CW * k}" height="${CH * k}" rx="3" fill="${a.id === PR.id ? '#fbbf24' : walked.has(a.id) ? '#10b981' : A.quest.get(a.id)?.color || '#6366f1'}" opacity="${a.id === PR.id || walked.has(a.id) ? 1 : .55}" style="cursor:pointer"><title>${esc(sceneName(a))}</title></rect>`).join('')}</svg>`;
}
