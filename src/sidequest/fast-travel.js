/* ------------------------------------------------------------------ fast travel: pull back to the map
   G (or M, a pinch on the slide, or a trackpad pinch) pulls the camera out of the slide: it shrinks
   into its card on the live map. Point at a scene, tap it, or step with the arrow keys; Enter or a
   click dives into it. Esc dives back into the scene you left. The audience window follows. */
const TV = { on: false, el: null, world: null, cam: null, target: null, busy: false, pan: null, panned: 0 };
const camT = c => `translate(${c.x}px,${c.y}px) scale(${c.k})`;
const focusCam = s => { const k = W / CW; return { k, x: -s.x * k, y: -s.y * k }; };
const tvMinK = () => fitK(mapBounds(), W, H) * .9;
const clampTv = c => clampCam(c, W, H, mapBounds(), tvMinK(), 2.4);
function overviewCam(s) {
  const xs = deck.scenes.map(x => x.x), ys = deck.scenes.map(x => x.y);
  const x0 = Math.min(...xs) - 70, y0 = Math.min(...ys) - 110, x1 = Math.max(...xs) + CW + 70, y1 = Math.max(...ys) + CH + 120;
  /* Fit between the title at the top and the preview strip at the bottom. */
  const top = 96, ah = H - top - 240;
  let k = Math.min(1, (W - 60) / (x1 - x0), ah / (y1 - y0));
  if (k >= .34) return clampTv({ k, x: (W - (x1 - x0) * k) / 2 - x0 * k, y: top + (ah - (y1 - y0) * k) / 2 - y0 * k });
  k = .34; return clampTv({ k, x: W / 2 - (s.x + CW / 2) * k, y: top + ah / 2 - (s.y + CH / 2) * k });
}
function mountTravel() {
  TV.el?.remove();
  const path = [...PR.hist.map(h => h.id), PR.id], walked = new Set(path), L = bgLook(), el = document.createElement('div');
  el.className = 'travel' + (L.dark || L.style === 'off' ? ' bgdark' : '') + (AUDIENCE ? ' follow' : ''); el.style.background = L.style === 'off' ? '#05070c' : L.outer; roadVars(el, L.style === 'off' ? {} : L);
  el.innerHTML = `<div class="tvworld">${backdropHTML()}${mapEdgesSVG({ path, present: true })}<svg class="medges tvline" width="1" height="1"><path pathLength="100"/></svg>${deck.scenes.filter(s => !s.hidden).map(s => cardHTML(s, { walked, here: PR.id, present: true })).join('')}</div>
    <div class="tvhead"><b>${esc(deck.title)}</b><span>Point or use the arrow keys · Enter or click to fly there · Esc to go back in · / to search</span></div><div class="tvinfo"></div>`;
  pbox.appendChild(el); TV.el = el; TV.world = el.querySelector('.tvworld'); TV.lastK = 0;
}
function applyTv(send = true) {
  if (!TV.world) return;
  TV.world.style.transform = camT(TV.cam); markMoving(TV.el);
  drawMotion();
  if (TV.cam.k !== TV.lastK) { TV.lastK = TV.cam.k; tvIK(); }
  const p = TV.el.querySelector('.tvline path'); if (p) p.style.strokeWidth = 5 / TV.cam.k;
  if (send) tvSend();
}
function tvIK() { if (!TV.world) return; const v = 1 / TV.cam.k; setCounterScale(TV.world, '.ml,.star,.mlabel,.mcard.here,.mcard.tgt>.thumb', '--ik', v); }
function tvTarget(id, send = true) {
  const s = S(id), h = S(PR.id); if (!s || !TV.el) return;
  TV.target = id;
  TV.el.querySelectorAll('.mcard.tgt').forEach(e => e.classList.remove('tgt'));
  TV.el.querySelector(`[data-card="${id}"]`)?.classList.add('tgt'); tvIK();
  const p = TV.el.querySelector('.tvline path');
  if (id === PR.id) p.setAttribute('d', '');
  else {
    const a = { x: h.x + CW / 2, y: h.y + CH / 2 }, b = { x: s.x + CW / 2, y: s.y + CH / 2 }, dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, bend = Math.min(len * .28, 280);
    let nx = dy / len, ny = -dx / len; if (ny > 0 || (!ny && nx < 0)) { nx = -nx; ny = -ny; }
    p.setAttribute('d', `M${a.x},${a.y} Q${(a.x + b.x) / 2 + nx * bend},${(a.y + b.y) / 2 + ny * bend} ${b.x},${b.y}`);
  }
  const a = A || reA(), q = a.quest.get(s.id), nx2 = visibleNext(s.next), here = id === PR.id;
  const kind = a.tIdx.has(s.id) ? `Main path · slide ${trunkNo(s.id)} of ${trunkLen()}` : q ? `Side quest · ${esc(q.name)} · step ${q.step + 1} of ${q.steps.length}` : 'Not reachable from the start';
  const paths = [nx2 ? `<div><i style="--qc:${a.quest.get(nx2.id)?.color || '#6366f1'}">→</i>${esc(sceneName(nx2))}</div>` : '<div><i style="--qc:#475569">■</i>End of the talk</div>',
    ...s.detours.map((d, i) => S(d.to) ? `<div><i style="--qc:${a.quest.get(d.to)?.color || '#818cf8'}">${i + 1}</i>${esc(d.label || sceneName(S(d.to)))}</div>` : '')].join('');
  const sl = makeSlide(s, { at: s.id, present: true }); sl.style.transform = `scale(${336 / W})`;
  const inf = TV.el.querySelector('.tvinfo'); inf.style.setProperty('--qc', q?.color || (a.tIdx.has(s.id) ? '#818cf8' : '#64748b'));
  inf.innerHTML = `<div class="tvpv">${sl.outerHTML}</div><div class="tvtx"><div class="k">${s.key ? '★ ' : ''}${kind}</div><h3>${esc(sceneName(s))}</h3><div class="pp">${paths}</div>
    ${TV.touch && !AUDIENCE ? `<button data-tvgo="${s.id}">${here ? 'Back into this slide' : 'Fly here'}</button>` : `<div class="go">${here ? 'You are here · Enter or Esc to go back in' : 'Enter or click to fly here'}</div>`}</div>`;
  if (send) tvSend();
}
let tvQ = false;
function tvSend() { if (AUDIENCE || !bc || tvQ) return; tvQ = true; requestAnimationFrame(() => { tvQ = false; if (TV.on) bc.postMessage({ t: 'tv', op: 'cam', cam: TV.cam, target: TV.target }); }); }
async function tvAnim(to, ms) {
  const a = TV.world.animate([{ transform: camT(TV.cam) }, { transform: camT(to) }], { duration: ms, easing: EASE, fill: 'forwards' });
  /* a timer backs up the animation's own finish, which never comes in a hidden window (an audience window behind others) */
  await Promise.race([a.finished, new Promise(r => setTimeout(r, ms + 150))]).catch(() => {}); TV.cam = to; applyTv(false); a.cancel();
}
async function openTravel(remote) {
  if (TV.on || PR.busy || !pbox || (AUDIENCE && !remote)) return; if (!remote) TWIN.going();
  closeOverlays(); PR.pin = PR.hl = null; applyHL(); if (!AUDIENCE) bc?.postMessage({ t: 'hl', hl: null, inter: PR.inter });
  resetLive(); TV.on = true; TV.busy = true; presentEl.classList.add('traveling');
  mountTravel(); const s = S(PR.id); TV.cam = focusCam(s); TV.el.classList.add('opening'); applyTv(false); tvTarget(PR.id, false);
  if (!AUDIENCE && !remote) bc?.postMessage({ t: 'tv', op: 'open' });
  const wide = overviewCam(s); paintMotion(motionHost(), wide); wakeMotion();
  try { await tvAnim(wide, 950); } finally { TV.busy = false; TV.el?.classList.remove('opening'); if (TV.pend) { const m = TV.pend; TV.pend = null; tvRemote(m); } }
  if (!remote) tvSend();
}
function tvRemote(m) { if (!TV.on) return; TV.cam = m.cam; applyTv(false); if (m.target !== TV.target) tvTarget(m.target, false); }
function closeTravel() { TV.el?.remove(); TV.el = TV.world = null; TV.on = TV.busy = false; TV.pan = null; presentEl.classList.remove('traveling'); }
/* Dive: the camera falls into the card until it fills the screen, and the card becomes the slide. */
async function diveTo(id, remote) {
  if (!TV.on || TV.busy || !remote && !routeAllowed(id,"jump")) return; const to = S(id); if (!to) return; if (!remote) TWIN.going();
  if (!AUDIENCE && !remote) bc?.postMessage({ t: 'tv', op: 'dive', id: to.hidden ? PR.shown : id });
  TV.busy = true; tvTarget(id, false); TV.el.classList.add('diving'); TV.el.classList.remove('follow');
  try {
    await tvAnim(focusCam(to), id === PR.id ? 750 : 1000);
    if (id !== PR.id) {
      PR.hist.push({ id: PR.id, tr: { kind: 'fly' } }); logVisit(); trackHidden(S(PR.id), to, 'jump'); if (!AUDIENCE && !to.hidden) { if (S(PR.id).hidden) bc?.postMessage({ t: 'go', to: id, tr: { kind: 'fade' }, from: PR.shown }); PR.shown = id; } PR.id = PR.built = id; PR.buildStep = 0; if (TWIN.sim) arriveValues(to, 'jump'); rehearseHud();
      const cur = pbox.querySelector(':scope > .slide'), nx = makeSlide(to, { num: slideNum(to), at: to.id, present: true });
      cur ? cur.replaceWith(nx) : pbox.prepend(nx); applyBuildState(nx); hud();
    }
    await TV.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 230, fill: 'forwards' }).finished;
  } finally { closeTravel(); mountPlots(); }
}
function tvReveal(s) {
  const k = TV.cam.k, x = TV.cam.x + s.x * k, y = TV.cam.y + s.y * k, m = 70;
  if (x > m && y > 100 && x + CW * k < W - m && y + CH * k < H - 250) return;
  TV.busy = true; tvAnim(clampTv({ k, x: W / 2 - (s.x + CW / 2) * k, y: 96 + (H - 336) / 2 - (s.y + CH / 2) * k }), 420).finally(() => { TV.busy = false; tvSend(); });
}
/* Arrow keys: the nearest scene that way, favouring ones straight ahead. */
function tvMove(dx, dy) {
  const a = S(TV.target) || S(PR.id), ax = a.x + CW / 2, ay = a.y + CH / 2; let best = null, bs = Infinity;
  for (const s of deck.scenes) {
    if (s === a || s.hidden) continue; const vx = s.x + CW / 2 - ax, vy = s.y + CH / 2 - ay, along = vx * dx + vy * dy, perp = Math.abs(vx * dy - vy * dx);
    if (along <= 10 || perp > along * 2.5) continue; const sc = along + perp * 2; if (sc < bs) { bs = sc; best = s; }
  }
  if (best) { tvTarget(best.id); tvReveal(best); }
}
function tvCycle(dir) {
  const shown = A.T.filter(s => !s.hidden), ks = shown.filter(s => s.key), list = ks.length ? ks : shown; if (!list.length) return;
  const i = list.findIndex(s => s.id === TV.target), n = list[i < 0 ? (dir > 0 ? 0 : list.length - 1) : (i + dir + list.length) % list.length];
  tvTarget(n.id); tvReveal(n);
}
function tvZoom(f, cx = W / 2, cy = H / 2) { const c = TV.cam, k = clamp(c.k * f, tvMinK(), 2.4), g = k / c.k; TV.cam = clampTv({ k, x: cx - (cx - c.x) * g, y: cy - (cy - c.y) * g }); applyTv(); }
const tvPZ = { get: () => { const s = stageScale(pbox); return { k: TV.cam.k * s, x: TV.cam.x * s, y: TV.cam.y * s }; },
  set: t => { const s = stageScale(pbox); TV.cam = clampTv({ k: t.k / s, x: t.x / s, y: t.y / s }); applyTv(); },
  origin: () => { const r = pbox.getBoundingClientRect(); return { x: r.left, y: r.top }; },
  get min() { return tvMinK() * stageScale(pbox); }, get max() { return 2.4 * stageScale(pbox); },
  off: () => !TV.on || TV.busy || AUDIENCE, cancel: () => { TV.pan = null; } };
panZoom($('#pstage'), tvPZ);
$('#pstage').addEventListener('pointerdown', e => { if (!TV.on || TV.busy || AUDIENCE || e.button !== 0) return; TV.touch = e.pointerType === 'touch'; TV.pan = { sx: e.clientX, sy: e.clientY, c: { ...TV.cam }, moved: false, pt: e.pointerType }; });
addEventListener('pointermove', e => {
  if (!TV.on || AUDIENCE) return;
  if (TV.pan) {
    const dx = e.clientX - TV.pan.sx, dy = e.clientY - TV.pan.sy;
    if (TV.pan.moved || Math.hypot(dx, dy) > (TV.pan.pt === 'mouse' ? 4 : 9)) { const s = stageScale(pbox); TV.pan.moved = true; TV.cam = clampTv({ ...TV.pan.c, x: TV.pan.c.x + dx / s, y: TV.pan.c.y + dy / s }); applyTv(); }
    return;
  }
  if (TV.busy || e.pointerType === 'touch') return;
  if (TV.touch) { TV.touch = false; tvTarget(TV.target, false); }
  const c = e.target.closest?.('.travel [data-card]'); if (c && c.dataset.card !== TV.target) tvTarget(c.dataset.card);
});
addEventListener('pointerup', () => { if (TV.pan?.moved) TV.panned = Date.now(); TV.pan = null; });
function tvClick(e) {
  if (TV.busy || Date.now() - TV.panned < 250) return;
  const g = e.target.closest('[data-tvgo]'); if (g) { diveTo(g.dataset.tvgo); return; }
  const c = e.target.closest('[data-card]'); if (!c) return;
  /* With a mouse the card under the pointer is already chosen: go. A finger or pen chooses first. */
  const id = c.dataset.card;
  if (id === TV.target || (e.pointerType || 'mouse') === 'mouse') diveTo(id); else tvTarget(id);
}
function tvKey(e) {
  const k = e.key;
  if (k === 'ArrowRight') tvMove(1, 0); else if (k === 'ArrowLeft') tvMove(-1, 0); else if (k === 'ArrowUp') tvMove(0, -1); else if (k === 'ArrowDown') tvMove(0, 1);
  else if (k === 'Enter' || k === ' ') diveTo(TV.target);
  else if (k === 'Escape' || k === 'Backspace' || /^[gGmM]$/.test(k)) diveTo(PR.id);
  else if (k === 'Tab') tvCycle(e.shiftKey ? -1 : 1);
  else if (k === 'Home') { const s = S(firstSlide()); if (s) { tvTarget(s.id); tvReveal(s); } }
  else if (k === '/') openPalette();
  else if (k === '+' || k === '=') tvZoom(1.25); else if (k === '-' || k === '_') tvZoom(.8); else if (k === '0') { TV.cam = overviewCam(S(PR.id)); applyTv(); }
  else if (k === 'f' || k === 'F') { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.(); return; }
  else return;
  e.preventDefault();
}
/* On the slide: pinching in (two fingers, or a trackpad pinch) pulls back to the map. */
const pinch = new Map(); let pinch0 = 0;
const pinchD = () => { const [a, b] = [...pinch.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
$('#pstage').addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') return; pinch.set(e.pointerId, { x: e.clientX, y: e.clientY }); pinch0 = pinch.size === 2 ? pinchD() : 0; }, true);
$('#pstage').addEventListener('pointermove', e => {
  if (!pinch.has(e.pointerId)) return; pinch.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch0 && !TV.on && !AUDIENCE && pinchD() / pinch0 < .72) { pinch0 = 0; sw = null; noClickUntil = Date.now() + 700; openTravel(); }
}, true);
const pinchUp = e => { pinch.delete(e.pointerId); if (pinch.size < 2) pinch0 = 0; };
$('#pstage').addEventListener('pointerup', pinchUp, true); $('#pstage').addEventListener('pointercancel', pinchUp, true);
$('#pstage').addEventListener('wheel', e => { if (TV.on || AUDIENCE || !PR.on || !e.ctrlKey) return; e.preventDefault(); if (e.deltaY > 2) openTravel(); }, { passive: false });
$('#present').addEventListener('pointermove', e => { if (e.target.closest('#minimap') && e.pointerType !== 'touch') peekAt(e, { travel: true, dark: true }); else if (peekId && !$('#peek').classList.contains('touch')) hidePeek(); });
document.addEventListener('click', e => { const g = e.target.closest('[data-peekgo]'); if (g) { const id = g.dataset.peekgo; closeOverlays(); jump(id); } });

