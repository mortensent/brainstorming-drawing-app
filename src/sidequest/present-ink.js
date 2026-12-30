/* ------------------------------------------------------------------ presenting with a pen
   A hovering pen shows a laser dot. Drawing with the pen leaves ink that fades a few seconds
   after the pen lifts, so you can circle a point without changing the slide. A pen tap still
   moves on, and the side button still takes a side quest. */
const PINK = { canvas: null, strokes: [], cur: null, far: null /* one that is arriving */, start: null, laser: null, laserT: 0, raf: 0 };
const PINK_HOLD = 2600, PINK_FADE = 1000;
const pinkPresenting = () => presentEl.classList.contains('on') && !AUDIENCE;
const pinkSkip = t => t.closest?.('.splot,.dv,.kc,.vals,.pzon .dbox,.pzbar,.ovl,#minimap,button,a,input,textarea,select,[data-probe],[data-choice],[data-pchoice],[data-pgo],[data-pjump],.wipe-wrap');
function pinkCanvas() {
  if (!PINK.canvas) {
    PINK.canvas = document.createElement('canvas');
    PINK.canvas.id = 'pink'; PINK.canvas.setAttribute('aria-hidden', 'true');
    presentEl.append(PINK.canvas);
  }
  return PINK.canvas;
}
function pinkFrame() {
  PINK.raf = 0;
  const c = pinkCanvas(), dpr = devicePixelRatio || 1, ctx = c.getContext('2d');
  if (c.width !== Math.round(innerWidth * dpr) || c.height !== Math.round(innerHeight * dpr)) {
    c.width = Math.round(innerWidth * dpr); c.height = Math.round(innerHeight * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, innerWidth, innerHeight);
  if (!PR.on) { PINK.strokes = []; PINK.laser = null; return; }
  const now = performance.now();
  PINK.strokes = PINK.strokes.filter(s => !s.end || now - s.end < PINK_HOLD + PINK_FADE);
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const s of PINK.strokes) {
    ctx.globalAlpha = s.end ? clamp(1 - (now - s.end - PINK_HOLD) / PINK_FADE, 0, 1) : 1;
    ctx.strokeStyle = '#ff3b4f'; ctx.shadowColor = 'rgba(255,59,79,.7)'; ctx.shadowBlur = 8;
    for (let i = 1; i < s.pts.length; i++) {
      const a = s.pts[i - 1], b = s.pts[i];
      ctx.lineWidth = 2.5 + (a[2] + b[2]) * 2.5;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }
  }
  const laserOn = PINK.laser && now - PINK.laserT < 900;
  if (laserOn) {
    ctx.globalAlpha = 1; ctx.shadowColor = 'rgba(255,40,60,.95)'; ctx.shadowBlur = 18; ctx.fillStyle = '#ff2a3c';
    ctx.beginPath(); ctx.arc(PINK.laser[0], PINK.laser[1], 7, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1; ctx.shadowBlur = 0;
  if (PINK.strokes.length || laserOn) PINK.raf = requestAnimationFrame(pinkFrame);
}
const pinkKick = () => { if (!PINK.raf) PINK.raf = requestAnimationFrame(pinkFrame); };
const pinkPoint = e => [e.clientX, e.clientY, e.pressure > 0 ? e.pressure : .5];
pstage.addEventListener('pointerdown', e => {
  if (!pinkPresenting() || (live.tool ? live.tool !== 'ink' : e.pointerType !== 'pen') || e.button !== 0 || TV.on || pinkSkip(e.target)) return;
  if (live.tool === 'ink' && e.target === $('#liveCanvas') && e.isTrusted) e.target.setPointerCapture(e.pointerId);
  PINK.start = { sent:0, id: e.pointerId, x: e.clientX, y: e.clientY, pts: [pinkPoint(e)] };
  PINK.laser = null;
}, true);
addEventListener('pointermove', e => {
  if (!pinkPresenting() || document.querySelector('dialog[open]') || (live.tool ? live.tool !== 'ink' : e.pointerType !== 'pen')) return;
  const s = PINK.start;
  if (s && e.pointerId === s.id) {
    const list = e.getCoalescedEvents?.();
    for (const c of list?.length ? list : [e]) s.pts.push(pinkPoint(c));
    if (!PINK.cur && Math.hypot(e.clientX - s.x, e.clientY - s.y) > 7) { PINK.cur = { pts: s.pts, end: 0 }; PINK.strokes.push(PINK.cur); sw = null; }
    if (PINK.cur) { pinkKick(); sendInk(); }
    return;
  }
  if (!e.buttons && !TV.on && e.target.closest?.('#player')) { PINK.laser = [e.clientX, e.clientY]; PINK.laserT = performance.now(); pinkKick(); sendInk(); }
}, true);
function pinkUp(e) {
  if (!PINK.start || e.pointerId !== PINK.start.id) return;
  // An inked stroke is not a tap or a swipe.
  if (PINK.cur) { PINK.cur.end = performance.now(); noClickUntil = Date.now() + 450; sw = null; }
  sendInk(true); PINK.start = PINK.cur = null; pinkKick();
}
addEventListener('pointerup', pinkUp, true);
addEventListener('pointercancel', pinkUp, true);
presentEl.addEventListener('pointerleave', e => { if (e.pointerType === 'pen') { PINK.laser = null; pinkKick(); } });

/* Stream only new points, relative to the actual slide on each display. */
function sendInk(end = false) {
  if (!bc || (!PINK.cur && !PINK.laser)) return;
  const r = player.getBoundingClientRect();
  const project = ([x,y,p]) => [(x-r.left)/r.width,(y-r.top)/r.height,p];
  const s = PINK.start, ink = {end};
  if (PINK.laser) ink.laser = project(PINK.laser);
  else {
    ink.start = !s.sent; ink.pts = s.pts.slice(s.sent).map(project); s.sent = s.pts.length;
  }
  bc.postMessage({t:'live',ink});
}
function receiveInk(m) {
  if (m.clear) {
    PINK.strokes = []; PINK.cur = PINK.far = PINK.laser = null;
    if (PINK.canvas) pinkKick();
    return;
  }
  const r = player.getBoundingClientRect();
  const project = ([x,y,p]) => [r.left+x*r.width,r.top+y*r.height,p];
  if (m.laser) { PINK.laser = project(m.laser); PINK.laserT = performance.now(); }
  else {
    PINK.laser = null;
    if (m.start || !PINK.far) {
      PINK.far = {pts:[],end:0}; PINK.strokes.push(PINK.far);
    }
    PINK.far.pts.push(...m.pts.map(project));
    if (m.end) { PINK.far.end = performance.now(); PINK.far = null; }
  }
  pinkKick();
}
