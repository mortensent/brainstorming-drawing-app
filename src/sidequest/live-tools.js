/* Keep all public drawing coordinates in slide space, independent of window size. */
const live = {tool:'', mode:'pen', pad:[], white:true, radius:155, spot:null, pin:null};
function canvasPoint(c,e) {
  const r = c.getBoundingClientRect();
  return [Math.round((e.clientX-r.left)*c.width/r.width),Math.round((e.clientY-r.top)*c.height/r.height)];
}
function drawMarks(c,marks) {
  const ctx = c.getContext('2d');
  ctx.clearRect(0,0,c.width,c.height);
  ctx.lineWidth = 5; ctx.lineCap = ctx.lineJoin = 'round'; ctx.font = '36px system-ui';
  for (const m of marks) {
    const [x,y] = m.points[0], [u,v] = m.points.at(-1);
    ctx.strokeStyle = ctx.fillStyle = m.color || '#2454cd';
    ctx.beginPath(); ctx.moveTo(x,y);
    if (m.type === 'text') ctx.fillText(m.text,x,y);
    else if (m.type === 'box') ctx.rect(x,y,u-x,v-y);
    else if (m.type === 'arrow') {
      const a = Math.atan2(v-y,u-x);
      ctx.lineTo(u,v);
      for (const theta of [a-.5,a+.5]) { ctx.moveTo(u,v); ctx.lineTo(u-26*Math.cos(theta),v-26*Math.sin(theta)); }
    } else {
      ctx.lineTo(x+.1,y);
      for (const p of m.points) ctx.lineTo(...p);
    }
    ctx.stroke();
  }
}
function bindDrawing(c,mode,marks,paint) {
  let mark, pointer;
  c.onpointerdown = e => {
    if (mark || e.button || !mode()) return;
    e.stopPropagation(); e.preventDefault();
    const p = canvasPoint(c,e);
    if (mode() === 'text') {
      const d = meetingDialog('<header>Place text<button data-dismiss>×</button></header><form><input autofocus required placeholder="Type on scratchpad"><button>Add</button></form>');
      $('form',d).onsubmit = ev => {
        ev.preventDefault(); marks.push({type:'text',text:$('input',d).value,points:[p]}); d.close(); paint();
      };
      return;
    }
    pointer = e.pointerId; c.setPointerCapture(pointer);
    mark = {type:mode(), points:[p]}; marks.push(mark); paint();
  };
  c.onpointermove = e => {
    if (!mark || pointer !== e.pointerId) return;
    if (mark.type !== 'pen') mark.points.length = 1;
    mark.points.push(canvasPoint(c,e)); paint();
  };
  c.onlostpointercapture = e => { if (pointer === e.pointerId) mark = null; };
}
function mountLive() {
  const c = document.createElement('canvas');
  c.id = 'liveCanvas'; c.width = W; c.height = H; player.append(c);
  if (!AUDIENCE) {
    bindDrawing(c, () => live.tool === 'pad' && live.mode, live.pad, paintLive);
    c.onclick = e => e.stopPropagation();
    c.oncontextmenu = e => { e.stopPropagation(); e.preventDefault(); };
    let origin;
    c.addEventListener('pointerdown', e => {
      if (live.tool === 'pad') return;
      e.stopPropagation();
      if (live.tool !== 'spot') return;
      c.setPointerCapture(e.pointerId);
      origin = canvasPoint(c,e);
    });
    c.addEventListener('pointermove', e => {
      if (live.tool !== 'spot' || TWIN.on && !TWIN.lead || (live.lock && !origin)) return;
      const [x,y] = canvasPoint(c,e);
      live.spot = origin ? [...origin,x-origin[0],y-origin[1]] : [x,y];
      paintLive();
    });
    c.onpointerup = e => {
      if (!origin) return;
      const [x,y] = canvasPoint(c,e), dx = x-origin[0], dy = y-origin[1];
      if (Math.abs(dx)>8 && Math.abs(dy)>8) { live.lock = true; live.spot = [...origin,dx,dy]; }
      else { live.lock = !live.lock; live.spot = [x,y]; }
      origin = null; paintLive();
    };
    c.onpointercancel = () => { origin = null; };
    c.onwheel = e => {
      if (live.tool !== 'spot') return;
      e.preventDefault(); e.stopPropagation();
      live.radius = clamp(live.radius - Math.sign(e.deltaY)*20,45,620); paintLive();
    };
  }
  renderLive();
}
function renderLive() {
  const c = $('#liveCanvas');
  if (!c) return;
  c.style.pointerEvents = live.tool && !AUDIENCE ? 'auto' : 'none';
  c.style.background = live.tool === 'pad' && live.white ? 'white' : '';
  const ctx = c.getContext('2d');
  ctx.clearRect(0,0,W,H);
  if (live.tool === 'pad') drawMarks(c,live.pad);
  if (live.tool === 'spot') {
    const [x,y,w,h] = live.spot;
    ctx.fillStyle = 'rgba(3,7,18,.76)'; ctx.fillRect(0,0,W,H);
    ctx.save(); ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = '#000';
    ctx.beginPath();
    if (w && h) ctx.rect(x,y,w,h); else ctx.arc(x,y,live.radius,0,Math.PI*2);
    ctx.fill(); ctx.restore();
  }
  if (AUDIENCE) return;
  $('#padTools').hidden = live.tool !== 'pad';
  $('#padBG').textContent = live.white ? 'Show slide' : 'White background';
  for (const b of $$('[data-tool]',meetingBar)) b.setAttribute('aria-pressed',b.dataset.tool === live.tool);
  for (const b of $$('[data-mode]',meetingBar)) b.setAttribute('aria-pressed',b.dataset.mode === live.mode);
}
function sendLive() {
  if (AUDIENCE || !PR.on) return;
  const {tool,white,radius,spot,pin,expanded,scroll,lock} = live;
  bc?.postMessage({t:'live',tool,white,radius,spot,pin,expanded,scroll,lock,pad:tool === 'pad' ? live.pad : []});
}
function receiveLive(m) {
  if (m.ink) return receiveInk(m.ink);
  if (m.scrollOnly) { live.scroll = m.scrollOnly; restorePulloutScroll(); return; }
  Object.assign(live,{tool:m.tool,white:m.white,radius:m.radius,spot:m.spot,pin:m.pin,expanded:m.expanded,scroll:m.scroll,lock:m.lock});
  if (m.pad) live.pad.splice(0, live.pad.length, ...m.pad);   // the drawing canvas holds on to this very list
  renderLive(); showPullout();
}
let liveFrame;
function paintLive() {
  if (!liveFrame) liveFrame = requestAnimationFrame(() => { liveFrame = 0; renderLive(); sendLive(); });
}
function resetLive() {
  live.tool = ''; live.lock = false; live.pin = null;
  PINK.strokes = []; PINK.laser = PINK.cur = PINK.start = null;
  if (PINK.canvas) pinkKick();
  $('#pulloutCard')?.remove();
  if (!AUDIENCE) bc?.postMessage({t:'live', ink:{clear:true}});
  renderLive(); sendLive();
}
function selectLive(tool) {
  if (PR.busy) return;
  wakeMeetingBar();
  const next = live.tool === tool ? '' : tool;
  resetLive(); live.tool = next; live.spot = [W/2,H/2];
  renderLive(); sendLive();
}
// A short press toggles. Holding the key temporarily enables the tool.
let heldTool;
document.addEventListener('keyup', e => {
  if (heldTool?.key !== e.key.toLowerCase()) return;
  if (PR.on && !AUDIENCE && performance.now() - heldTool.at > 350 && live.tool === heldTool.tool && !live.lock) resetLive();
  heldTool = null;
});
function liveKey(e) {
  if (e.altKey || e.ctrlKey || e.metaKey) return false;
  const k = e.key.toLowerCase(), tool = {s:'spot',d:'ink',x:'pad'}[k];
  if (k === 'escape' && (live.tool || live.pin != null)) resetLive();
  else if (k === 'n') { if (!e.repeat) captureMeeting(); }
  else if (tool) {
    if (!e.repeat) {
      selectLive(tool);
      if (tool !== 'pad') heldTool = {key:k,tool,at:performance.now()};
    }
  }
  else return false;
  e.preventDefault(); return true;
}
if (!AUDIENCE) {
  for (const b of $$('[data-tool]',meetingBar)) b.onclick = () => selectLive(b.dataset.tool);
  for (const b of $$('[data-mode]',meetingBar)) b.onclick = () => { live.mode = b.dataset.mode; renderLive(); };
  $('#padBG').onclick = () => { live.white = !live.white; paintLive(); };
  $('#padUndo').onclick = () => { live.pad.pop(); paintLive(); };
  $('#padClear').onclick = () => { live.pad.length = 0; paintLive(); };
  $('#padSave').onclick = () => {
    if (!live.pad.length) return toast('Draw or type on the scratchpad first');
    renderLive();
    meetingNotes().push({...slideStamp(),kind:'Note',text:'Scratchpad',image:$('#liveCanvas').toDataURL()});
    if (persistMeeting()) toast('Sketch saved to meeting notes');
  };
}
