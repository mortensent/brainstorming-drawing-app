// One vector page per drawing. Store coordinates in page units so rotation and
// different display densities cannot stretch handwriting.
function openInkNotes(diagram = false) {
  const owner = doc;
  const panel = document.createElement('dialog');
  panel.id = 'ink-notes';
  const title = diagram ? 'Draw' : 'Notes';
  panel.setAttribute('aria-label', diagram ? 'Draw over diagram' : 'Handwritten notes');
  panel.classList.toggle('diagram-mode', diagram);
  panel.innerHTML = `
    <header><strong>${title}</strong><span id="ink-input">Use a pen or mouse</span>
      ${EDIT ? '<button class="tb" id="ink-smart">Smart Ink</button>' : ''}
      <button id="ink-done" class="tb primary">Done</button></header>
    <div class="ink-tools">
      <button class="tb on" id="ink-pen">Pen</button>
      <button class="tb" id="ink-erase">Eraser</button>
      <input type="color" id="ink-color" aria-label="Ink colour" value="${diagram ? '#e3404c' : '#183763'}">
      <input type="range" id="ink-width" aria-label="Pen width" min="1" max="12" value="3">
      <button class="tb" id="ink-text" title="Drag a rectangle around one line of handwriting">To text</button>
      <button class="tb" id="ink-undo">Undo</button>
      <button class="tb" id="ink-redo">Redo</button>
      <button class="tb" id="ink-clear">Clear</button>
    </div>
    ${EDIT ? `<div class="ink-smart-bar" hidden>
      <span>Drag around a sketch or</span><button class="tb" id="ink-all">Convert all</button>
      <label><input id="ink-hold" type="checkbox"> Hold to straighten</label></div>` : ''}
    <div class="ink-paper"><canvas aria-label="Handwriting page"></canvas><div class="ink-selection" hidden></div></div>
    <span class="ink-ring" hidden aria-hidden="true"></span>
    <footer><label><input type="checkbox" id="ink-touch"> Finger drawing</label>
      <span id="ink-status"></span>${diagram ? `<div class="ink-nav"><button id="ink-pan" class="tb">Pan</button><button id="ink-out" class="tb" aria-label="Zoom out">−</button><button id="ink-in" class="tb" aria-label="Zoom in">+</button></div>` : '<button class="tb" id="ink-png">Save PNG</button>'}</footer>`;
  document.body.append(panel);
  const get = selector => panel.querySelector(selector);
  const canvas = get('canvas'), paper = get('.ink-paper'), ctx = canvas.getContext('2d');
  const status = get('#ink-status'), input = get('#ink-input');
  const previous = [], next = [];
  let page = diagram ? null : owner.inkNotes;
  if (page && (!Number.isFinite(page.w) || !Number.isFinite(page.h) || page.w <= 0 || page.h <= 0 ||
      !Array.isArray(page.strokes) || !page.strokes.every(s => Array.isArray(s?.points) &&
        s.points.every(p => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite))))) {
    panel.remove();
    toast('The notes page contains invalid drawing data.');
    return;
  }
  if (diagram && owner.diagramInk != null &&
      (!Array.isArray(owner.diagramInk) || !owner.diagramInk.every(validInkStroke))) {
    panel.remove();
    toast('The drawing contains invalid pen data.');
    return;
  }
  let strokes = diagram ? owner.diagramInk || [] : page?.strokes || [];
  let active = null, eraser = false, edited = false;
  let w, h, scale;
  if (!EDIT) {
    get('.ink-tools').hidden = get('label').hidden = true;
    input.textContent = 'View only';
  }
  if (diagram) {
    view.sel.clear();
    renderCanvas();
    appEl.classList.add('drawing-ink');
  }
  panel.showModal();

  function drawSegment(c, stroke, i) {
    const p = stroke.points[i], last = stroke.points[i - 1] || p;
    c.strokeStyle = stroke.color;
    c.lineWidth = (p[2] + last[2]) / 2;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(last[0], last[1]);
    c.lineTo(p[0], p[1]);
    c.stroke();
  }
  function paint(c) {
    for (const stroke of strokes) {
      for (let i = 0; i < stroke.points.length; i++) drawSegment(c, stroke, i);
    }
  }
  function redraw() {
    ctx.save();
    ctx.resetTransform();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
    paint(ctx);
    updateButtons();
  }
  function updateButtons() {
    get('#ink-undo').disabled = !previous.length;
    get('#ink-redo').disabled = !next.length;
    get('#ink-clear').disabled = !strokes.length;
    if (!diagram) get('#ink-png').disabled = !strokes.length;
  }
  function resize() {
    const width = paper.clientWidth, height = paper.clientHeight;
    if (!width || !height) return;
    if (active) { active.snap = null; finish(active.id, false); }
    w = page?.w || width;
    h = page?.h || height;
    scale = Math.min(width / w, height / h);
    canvas.style.width = w * scale + 'px';
    canvas.style.height = h * scale + 'px';
    canvas.width = Math.round(w * scale * devicePixelRatio);
    canvas.height = Math.round(h * scale * devicePixelRatio);
    updateTransform();
  }
  function updateTransform() {
    ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
    if (diagram) {
      scale = view.k;
      ctx.translate(view.tx, view.ty);
      ctx.scale(scale, scale);
      applyTransform();
    }
    redraw();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(paper);
  resize();

  function commit(before) {
    if (owner !== doc) return;
    if (before) {
      previous.push(before);
      if (previous.length > 100) previous.shift();
      next.length = 0;
    }
    // One diagram undo entry per Notes session, with stroke undo inside Notes.
    if (!edited) { pushUndo(); lastKey = null; edited = true; }
    if (diagram) owner.diagramInk = strokes;
    else owner.inkNotes = page = { w, h, strokes };
    owner.updated = Date.now();
    status.textContent = 'Saving…';
    scheduleSave();
    notifyHost();
    collabBroadcastDoc();
    // Repaint the transparent diagram surface at pen-up. Android WebView can
    // discard its previous backing pixels between separate input gestures.
    if (!diagram && before && strokes.length > before.length) updateButtons();
    else redraw();
  }
  const saveObserver = new MutationObserver(() => {
    if (edited) status.textContent = saveState.textContent;
  });
  const saveState = document.getElementById('save-state');
  saveObserver.observe(saveState, { childList: true });
  let nativeButton = false, mode = 'pen', gesture = null;
  const selection = get('.ink-selection');
  function showTool(erase) {
    get('#ink-pen').classList.toggle('on', !erase && mode === 'pen');
    get('#ink-smart')?.classList.toggle('on',mode === 'smart' || !!get('#ink-hold')?.checked);
    const smartBar = get('.ink-smart-bar');
    if (smartBar) smartBar.hidden = mode !== 'smart' && !get('#ink-hold').checked;
    get('#ink-text').classList.toggle('on', !erase && mode === 'text');
    get('#ink-pan')?.classList.toggle('on', !erase && mode === 'pan');
    get('#ink-erase').classList.toggle('on', erase);
    canvas.style.cursor = erase ? 'cell' : mode === 'pan' ? 'grab' : 'crosshair';
  }
  function tool(erase, nextMode = 'pen') {
    mode = nextMode;
    input.textContent = mode === 'smart' ? 'Select ink' : mode === 'text' ? 'Drag around one handwritten line' : mode === 'pan' ? 'Drag to pan' : erase ? 'Eraser' : 'Use a pen or mouse';
    eraser = erase;
    showTool(eraser || nativeButton);
  }
  function barrelChanged(e) {
    nativeButton = e.detail === true;
    showTool(eraser || nativeButton);
    if (!active) input.textContent = nativeButton ? 'Pen · Eraser' : 'Use a pen or mouse';
  }
  const ring = get('.ink-ring');
  const nativePen = EDIT && nativeApp && window.Capacitor.Plugins?.NotesPen;
  const contactId = Symbol('Android eraser');
  function nativeContact({ detail: { phase, x, y } }) {
    if (!panel.open || panel.querySelector('dialog[open]')) return;
    if (phase === 'cancel') { finish(contactId, true); return; }
    const point = { pointerType:'pen', pointerId:contactId, pressure:0,
      clientX:x * innerWidth, clientY:y * innerHeight };
    if (phase === 'down') {
      const r = canvas.getBoundingClientRect();
      if (point.clientX < r.left || point.clientX > r.right || point.clientY < r.top || point.clientY > r.bottom) return;
      if (active) finish(active.id, active.type === 'touch');
      begin(point, true);
    }
    if (active?.id !== contactId) return;
    sample(point);
    if (phase === 'up') finish(contactId, false);
  }
  if (EDIT && nativeApp) {
    window.addEventListener('linkboard-pen-button', barrelChanged);
    window.addEventListener('linkboard-erase-contact', nativeContact);
    inkPanelOpen = true;
    if (nativePen) nativePen.setEnabled({enabled:true, mode:'notes'}).catch(() => { input.textContent = 'Using WebView pen input'; });
  }
  function smartReview(selected) {
    if (active || gesture || panel.querySelector('dialog[open]')) return;
    if (!selected.length) { input.textContent = 'Draw a sketch first'; return; }
    reviewSmartInk(panel, selected, scale, diagram, {w,h});
  }
  if (EDIT) {
    get('#ink-smart').onclick = () => {
      const hold = get('#ink-hold');
      const wasSmart = mode === 'smart' || hold.checked;
      hold.checked = false;
      tool(false, wasSmart ? 'pen' : 'smart');
    };
    get('#ink-all').onclick = () => smartReview(strokes);
    get('#ink-hold').onchange = e => {
      tool(false, e.target.checked ? 'pen' : 'smart');
      if (e.target.checked) input.textContent = 'Draw and pause';
    };
  }
  get('#ink-pen').onclick = () => tool(false);
  get('#ink-erase').onclick = () => tool(true);
  get('#ink-text').onclick = () => tool(false, 'text');
  if (diagram) {
    get('#ink-pan').onclick = () => tool(false, 'pan');
    const zoom = (factor, x=w/2, y=h/2) => {
      if (active || gesture) return;
      zoomAt(x, y, factor);
      updateTransform();
    };
    get('#ink-out').onclick = () => zoom(1/1.3);
    get('#ink-in').onclick = () => zoom(1.3);
    canvas.onwheel = e => {
      e.preventDefault();
      zoom(Math.exp(-e.deltaY * .0015), e.clientX, e.clientY);
    };
  }
  get('#ink-color').oninput = () => tool(false);
  get('#ink-undo').onclick = () => {
    if (active || !previous.length) return;
    next.push(strokes); strokes = previous.pop(); commit();
  };
  get('#ink-redo').onclick = () => {
    if (active || !next.length) return;
    previous.push(strokes); strokes = next.pop(); commit();
  };
  get('#ink-clear').onclick = () => {
    if (!active && confirm(diagram ? 'Clear all freehand ink on this diagram?' : 'Clear this notes page?')) {
      const before = strokes; strokes = []; commit(before);
    }
  };
  if (!diagram) get('#ink-png').onclick = () => {
    const out = document.createElement('canvas');
    const factor = Math.min(2, 4096 / Math.max(w, h));
    out.width = Math.round(w * factor); out.height = Math.round(h * factor);
    const c = out.getContext('2d');
    c.scale(factor, factor); c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); paint(c);
    out.toBlob(blob => { if (blob) downloadBlob(fileBase() + '-notes.png', blob); });
  };

  function pagePoint(e, rect) {
    return [(e.clientX - rect.left - (diagram ? view.tx : 0)) / scale,
            (e.clientY - rect.top - (diagram ? view.ty : 0)) / scale];
  }
  function sample(e) {
    const { rect, stroke, erase } = active;
    const [x,y] = pagePoint(e, rect).map(v => Math.round(v*10)/10);
    const pen = e.pointerType === 'pen';
    const width = +get('#ink-width').value / (diagram ? scale : 1) * (pen ? .35 + 1.65 * e.pressure : 1);
    const label = erase ? 'Eraser' : pen ? 'Pen · ' + Math.round(e.pressure * 100) + '% pressure' : e.pointerType === 'touch' ? 'Finger' : 'Mouse';
    if (input.textContent !== label) input.textContent = label;
    if (erase) {
      ring.hidden = false;
      ring.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px)';
      // Sweep between reports so a quick pass cannot skip a thin line.
      const [fromX, fromY] = active.lastErase || [x,y];
      active.lastErase = [x,y];
      const steps = Math.max(1, Math.ceil(Math.hypot(x-fromX, y-fromY) * scale / 6));
      const keep = strokes.filter(s => !s.points.some(([a,b,r], i, points) => {
        const [u,v] = points[i-1] || points[i];
        const dx = a-u, dy = b-v;
        const radius = 10/scale + r/2;
        if (Math.max(a,u)+radius < Math.min(x,fromX) || Math.min(a,u)-radius > Math.max(x,fromX) ||
            Math.max(b,v)+radius < Math.min(y,fromY) || Math.min(b,v)-radius > Math.max(y,fromY)) return false;
        for (let j = 1; j <= steps; j++) {
          const px = fromX + (x-fromX)*j/steps - u, py = fromY + (y-fromY)*j/steps - v;
          const t = Math.max(0, Math.min(1, (px*dx + py*dy) / (dx*dx + dy*dy || 1)));
          if (Math.hypot(px-t*dx, py-t*dy) <= radius) return true;
        }
        return false;
      }));
      if (keep.length !== strokes.length) { strokes = keep; redraw(); }
      return;
    }
    const points = stroke.points, last = points.at(-1);
    if (last && last[0] === x && last[1] === y) return;
    points.push([x, y, Math.max(.1, Math.round(width * 10) / 10)]);
    drawSegment(ctx, stroke, points.length - 1);
    if (get('#ink-hold').checked && (!active.pauseAt || Math.hypot(x-active.pauseAt[0],y-active.pauseAt[1])*scale>5)) {
      clearTimeout(active.timer);
      active.pauseAt = [x,y];
      if (active.snap) {
        active.snap = null;
        redraw();
        for (let i=0;i<points.length;i++) drawSegment(ctx,stroke,i);
      }
      active.timer = setTimeout(() => {
        if (active?.stroke !== stroke) return;
        active.snap = SmartGeometry.snapped(stroke,scale);
        if (!active.snap) return;
        redraw();
        for (let i=0;i<active.snap.points.length;i++) drawSegment(ctx,active.snap,i);
        input.textContent = 'Lift to straighten';
      },550);
    }
  }
  function finish(id, cancelled) {
    if (!active || active.id !== id) return;
    const { before, stroke, erase, snap } = active;
    clearTimeout(active.timer);
    active = null;
    ring.hidden = true;
    showTool(eraser || nativeButton);
    if (erase && !eraser && !nativeButton) input.textContent = 'Pen';
    if (cancelled) { strokes = before; redraw(); return; }
    if (!erase && stroke.points.length) strokes = [...strokes, snap || stroke];
    if (strokes !== before) commit(before);
    if (snap) {
      redraw();
      input.textContent = 'Straightened · Convert all when ready';
      // Offer immediate conversion of a held outline and its enclosed writing.
      // Cancel keeps the straightened ink for a later multi-object review.
      if (snap.points.length > 2 && panel.open) {
        const b = inkBounds([snap]);
        const enclosed = strokes.filter(s => s.points.every(([x,y]) =>
          x>=b.x && y>=b.y && x<=b.x+b.w && y<=b.y+b.h));
        smartReview(enclosed);
      }
    }
  }
  function useEraser(e) {
    return eraser || (e.pointerType === 'pen' &&
      (nativeButton || (e.buttons & 34) !== 0 || (e.type === 'pointerdown' && (e.button === 2 || e.button === 5))));
  }
  function begin(e, erase) {
    active = { id:e.pointerId, type:e.pointerType, rect:canvas.getBoundingClientRect(),
      before:strokes, erase, stroke:{ color:get('#ink-color').value, points:[] } };
    showTool(erase);
  }
  function hasContact(e) {
    // Barrel-only hover has no tip bit. A contacting tip can read zero pressure.
    return e.pointerType !== 'pen' || e.pressure > 0 || (e.buttons & 33) !== 0;
  }
  function gestureMove(e) {
    if (mode === 'pan') {
      view.tx = gesture.tx + e.clientX - gesture.x;
      view.ty = gesture.ty + e.clientY - gesture.y;
      updateTransform();
      return;
    }
    Object.assign(selection.style, {
      left:Math.min(gesture.x,e.clientX)+'px', top:Math.min(gesture.y,e.clientY)+'px',
      width:Math.abs(gesture.x-e.clientX)+'px', height:Math.abs(gesture.y-e.clientY)+'px'
    });
    selection.hidden = false;
  }
  function endGesture(e, cancelled) {
    const start = gesture;
    gesture = null;
    selection.hidden = true;
    if (cancelled || !['smart','text'].includes(mode)) return;
    const rect = canvas.getBoundingClientRect();
    const [x0,y0] = pagePoint({clientX:start.x,clientY:start.y},rect);
    const [x1,y1] = pagePoint(e,rect);
    const selected = strokes.filter(s => s.points.some(([x,y]) =>
      x >= Math.min(x0,x1) && x <= Math.max(x0,x1) && y >= Math.min(y0,y1) && y <= Math.max(y0,y1)));
    if (!selected.length) { input.textContent = 'No ink selected. Try again.'; return; }
    if (mode === 'smart') { smartReview(selected); return; }
    const bounds = inkBounds(selected);
    reviewHandwriting(panel, selected, (text, keep) => {
      if (owner !== doc) return;
      const center = diagram ? ctr(bounds) : toWorld(innerWidth/2, innerHeight/2);
      const width = Math.max(150, Math.min(500, text.length*9+36));
      mutate(() => {
        if (!keep) {
          strokes = strokes.filter(s => !selected.includes(s));
          if (diagram) owner.diagramInk = strokes;
          else owner.inkNotes = {w,h,strokes};
        }
        const id = uid('n');
        owner.nodes.push({id, name:text, shape:'note', color:'amber', x:center.x-width/2,
          y:center.y-32, w:width, h:64, props:[], notes:'', ports:[]});
        view.sel = new Set([id]);
      });
      panel.close();
    });
  }
  canvas.oncontextmenu = e => e.preventDefault();
  canvas.onpointerdown = e => {
    if (!EDIT || gesture || (e.pointerType === 'touch' && mode !== 'pan' && !get('#ink-touch').checked)) return;
    const pen = e.pointerType === 'pen';
    if (pen && active?.type === 'touch') finish(active.id, true);
    if (active || (e.button !== 0 && !(pen && (e.button === 2 || e.button === 5)))) return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    if (mode !== 'pen' && !useEraser(e)) {
      gesture = {id:e.pointerId,x:e.clientX,y:e.clientY,tx:view.tx,ty:view.ty};
      return;
    }
    begin(e, useEraser(e));
    // Pressing the barrel button while hovering must never remove ink.
    if (hasContact(e)) sample(e);
  };
  canvas.onpointermove = e => {
    if (gesture?.id === e.pointerId) { gestureMove(e); return; }
    if (active?.id !== e.pointerId) return;
    if (e.pointerType === 'pen') {
      if (!hasContact(e)) return;
      const erase = useEraser(e);
      if (erase !== active.erase) {
        // A button change during contact arrives as a move, not a new down.
        finish(e.pointerId, false);
        begin(e, erase);
        sample(e);
        return;
      }
    }
    const samples = e.getCoalescedEvents?.();
    if (samples?.length) {
      for (const point of samples) if (hasContact(point)) sample(point);
    } else sample(e);
  };
  function endInput(e) {
    const cancelled = e.type !== 'pointerup';
    if (gesture?.id === e.pointerId) endGesture(e, cancelled);
    else finish(e.pointerId, cancelled);
  }
  canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = endInput;
  get('#ink-done').onclick = () => panel.close();
  panel.onclose = () => {
    clearTimeout(active?.timer);
    inkPanelOpen = false; syncNativePen();
    window.removeEventListener('linkboard-erase-contact', nativeContact);
    window.removeEventListener('linkboard-pen-button', barrelChanged);
    observer.disconnect(); saveObserver.disconnect(); panel.remove();
    if (diagram) { appEl.classList.remove('drawing-ink'); render(); }
    if (edited && owner === doc) { renderTop(); if (saveT) saveNow(); }
  };
}
