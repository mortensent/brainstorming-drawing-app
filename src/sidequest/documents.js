const DOCKIND = n => { const x = String(n || '').toLowerCase(); return /\.lbreview\.html$/.test(x) ? 'drawingReview' : /\.pcbreview\.html$/.test(x) ? 'review' : /\.pdf$/.test(x) ? 'pdf' : /\.(mp4|webm|mov|m4v|ogv)$/.test(x) ? 'video' : /\.(png|jpe?g|gif|webp|svg)$/.test(x) ? 'image' : /\.(txt|csv|json|md|log|xml|ya?ml|h|c|cpp|py|js|ts)$/.test(x) ? 'text' : /\.(step|stp)$/.test(x) ? 'step' : /\.(pcbdoc|schdoc|prjpcb|outjob|zip)$/.test(x) ? 'altium' : 'file'; };
const DOCNAME = { drawingReview:'Drawing comparison', review: 'PCB comparison', pdf: 'PDF', video: 'Video', image: 'Picture', text: 'Text', step: '3D model (STEP)', altium: 'Altium release', file: 'File' };
async function docInner(s, v) {
  const g = s.c.doc || {}, k = g.fileId ? DOCKIND(g.name) : null, page = v.page || 1;
  const marks = (g.marks || []).length ? `<div class="dvbar"><div class="dvmarks">${g.marks.map((m, i) => `<button class="dvmark${m.page === page ? ' on' : ''}" data-dvmark="${i}">${esc(m.name)}</button>`).join('')}</div>${g.url ? `<a class="dvopen" href="${esc(g.url)}" target="_blank" rel="noopener">Open ↗</a>` : ''}</div>` : (g.url ? `<div class="dvbar"><div class="dvmarks"><span class="dvhint">${esc(g.url)}</span></div><a class="dvopen" href="${esc(g.url)}" target="_blank" rel="noopener">Open in a new tab ↗</a></div>` : '');
  if (k === 'step' && !(g.url && g.useLink)) {
    const u = await FILES.url(g.fileId);
    if (u) return `${viewBar(g)}<iframe class="dvframe step-view" title="STEP · ${esc(g.name)}" data-file="${esc(g.fileId)}"></iframe>`;
    if (!g.url) return '<div class="dvmsg">The STEP file is missing. Attach the model again.</div>';
  }
  if (g.url && !(k === 'review' && !g.useLink)) return `${marks}<iframe class="dvframe" src="${esc(g.url)}" referrerpolicy="no-referrer" allow="fullscreen"></iframe>`;
  if (!g.fileId) return '<div class="dvmsg">Choose a PDF, picture, STEP model or text file in Details, or paste a viewer link.</div>';
  const u = await FILES.url(g.fileId); if (!u) return '<div class="dvmsg">The file is not in this browser</div>';
  if (k === 'review' || k === 'drawingReview') {
    // Portable comparisons run in an opaque origin, without the deck's storage.
    const source = await (await FILES.get(g.fileId)).text();
    const policy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">`;
    return `${viewBar(g)}<iframe class="dvframe pcb-review" title="${esc(g.name)}" sandbox="allow-scripts" srcdoc="${esc(policy + source)}"></iframe>`;
  }
  if (k === 'pdf') return `${marks}<iframe class="dvframe" src="${u}#page=${page}&view=FitH" title="${esc(g.name)}"></iframe>`;
  if (k === 'video') return `${marks}<video class="dvvid" src="${u}" controls playsinline style="width:100%;height:100%;object-fit:contain;background:#000"></video>`;
  if (k === 'image') return `${marks}<img class="dvimg" src="${u}" alt="${esc(g.name)}">`;
  if (k === 'text') { const t = await (await FILES.get(g.fileId)).text(); return `${marks}<pre class="dvtext">${esc(t.slice(0, 200000))}</pre>`; }
  return `${marks}<div class="dvfile"><div class="dvfi">${k === 'step' ? '⬡' : k === 'altium' ? '▦' : '▤'}</div><b>${esc(g.name)}</b><span>${DOCNAME[k]} · ${fmtSize(g.size || 0)}</span><p>${k === 'altium' ? 'Give its viewer link from the Releases program in Details to show it here.' : 'This kind of file cannot be shown in the browser.'}</p><a class="dvopen" href="${u}" download="${esc(g.name)}">Download</a></div>`;
}

/* ================================================================ putting a viewer on the slide */
/* what a slide card or thumbnail shows: a still, cheap stand-in */
function dvStatic(s) {
  const t = s.template;
  if (t === 'document') { const g = s.c.doc || {}, k = g.url && !(g.fileId && ['review','step'].includes(DOCKIND(g.name)) && !g.useLink) ? 'link' : g.fileId ? DOCKIND(g.name) : null; return `<div class="dvfile still"><div class="dvfi">${k === 'pdf' ? 'PDF' : k === 'step' ? '⬡' : k === 'altium' ? '▦' : k === 'link' ? '↗' : '▤'}</div><b>${esc(g.name || (g.url ? g.url.replace(/^https?:\/\//, '').slice(0, 60) : 'Document'))}</b><span>${k ? (k === 'link' ? 'Viewer page' : DOCNAME[k] || 'File') : 'nothing chosen yet'}</span></div>`; }
  if (t === 'signal') { const g = s.c.signal || {}; if (g.source !== 'capture') { try { const d = g.proto === 'analog' ? synthAnalog(g.text || '', parseRate(g.rate, 500e3)) : g.proto === 'uart' ? synthUART(g.text || '', parseRate(g.rate, 115200)) : g.proto === 'spi' ? synthSPI(g.text || '', parseRate(g.rate, 1e6)) : g.proto === 'raw' ? synthRaw(g.text || '', parseRate(g.rate, 1e3)) : synthI2C(g.text || '', parseRate(g.rate, 1e5)); const dc = d.dec; d.ann = !dc ? [] : dc.kind === 'i2c' ? decodeI2C(d.chans, dc.sda, dc.scl) : dc.kind === 'uart' ? decodeUART(d.chans, dc.rx, dc.baud) : decodeSPI(d.chans, dc); return signalInner(s, d, {}); } catch (_) {} }
    return `<div class="dvfile still"><div class="dvfi">⎍</div><b>${esc(g.name || 'Logic capture')}</b><span>${g.fileId ? 'capture' : 'nothing chosen yet'}</span></div>`; }
  if (t === 'proto') { const g = s.c.proto || {}; return `<div class="dvfile still"><div class="dvfi">{ }</div><b>${esc(g.type || 'Protobuf messages')}</b><span>${esc(g.name || (g.text ? 'pasted messages' : 'nothing chosen yet'))}</span></div>`; }
  return '';
}
/* fill a live viewer (slide being presented or edited) */
async function dvDraw(el, send = true) {
  const sid = el.dataset.sid, s = S(sid); if (!s) return;
  const v = DVV.get(sid) || {}, t = s.template;
  let html;
  if (t === 'signal') { const d = await signalData(s); if (d && v.t0 == null) { v.t0 = 0; v.t1 = d.T; } html = signalInner(s, d, v); }
  else if (t === 'proto') { const d = await protoData(s); html = protoInner(s, d, v); }
  else if (t === 'document') {
    const key = JSON.stringify([s.c.doc, v.page]);
    if (el.dataset.dockey === key) {
      const frame = el.querySelector('iframe.step-view,iframe.pcb-review');
      if (frame) restoreView(frame);
      if (send) dvSend(sid);
      return;
    }
    el.dataset.dockey = key;
    html = await docInner(s,v);
    if (el.dataset.dockey !== key) return;
  }
  if (!el.isConnected) return;
  const q = el.querySelector('[data-dvq]'), focused = q && document.activeElement === q, caret = q?.selectionStart;
  el.innerHTML = html; el.classList.add('live');
  reverseProbes(el,s);
  const frame = el.querySelector('iframe.step-view');
  if (frame) mountStep(frame, s.c.doc, await FILES.url(s.c.doc.fileId));
  if (focused) { const n = el.querySelector('[data-dvq]'); n?.focus(); n?.setSelectionRange(caret, caret); }
  const L = el.querySelector('[data-pblist]'); if (L) { L.scrollTop = parseFloat(L.style.getPropertyValue('--top')) || 0; L.addEventListener('scroll', () => { const vv = DVV.get(sid) || {}; vv.scroll = L.scrollTop; DVV.set(sid, vv); clearTimeout(L._t); L._t = setTimeout(() => dvDraw(el), 60); }, { passive: true }); }
  DVV.set(sid, v); if (send) dvSend(sid);
}
/* viewers appear whenever a slide is put on the stage or in the editor */
const dvObserver = new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) for (const el of [n, ...n.querySelectorAll?.('.dv') || []]) if (el.classList?.contains('dv') && liveDV(el) && !el.classList.contains('live')) dvDraw(el, false); });
/* animate the signal view to a span */
function dvGo(el, t0, t1) {
  const sid = el.dataset.sid, v = DVV.get(sid) || {}, a0 = v.t0, a1 = v.t1, st0 = performance.now();
  const step = n => { const k = Math.min(1, (n - st0) / 450), e = k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2; v.t0 = a0 + (t0 - a0) * e; v.t1 = a1 + (t1 - a1) * e; DVV.set(sid, v); dvDraw(el, k === 1); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
function dvMatch(el, dir) {
  const sid = el.dataset.sid, s = S(sid), v = DVV.get(sid) || {}, d = DVD.get(sid)?.data; if (!d || !v.q) return;
  const q = v.q.toLowerCase();
  /* the next (or previous) match after the current one, wrapping round */
  const step = (hits, cur) => dir > 0 ? (hits.find(h => h > cur) ?? hits[0]) : ([...hits].reverse().find(h => h < cur) ?? hits[hits.length - 1]);
  if (s.template === 'signal') { const hits = d.ann.map((a, i) => i).filter(i => (d.ann[i].text + ' ' + (d.ann[i].detail || '')).toLowerCase().includes(q)); if (!hits.length) { dvDraw(el); return; }
    const i = step(hits, v.match ?? (dir > 0 ? -1 : Infinity)), a = d.ann[i], w = Math.min(v.t1 - v.t0, Math.max((a.t1 - a.t0) * 8, (v.t1 - v.t0) / 4));
    v.match = i; DVV.set(sid, v); dvGo(el, (a.t0 + a.t1) / 2 - w / 2, (a.t0 + a.t1) / 2 + w / 2); }
  else if (s.template === 'proto') { const hits = d.msgs.filter(x => x.flat.toLowerCase().includes(q)).map(x => x.i); if (!hits.length) { dvDraw(el); return; }
    v.sel = step(hits, v.sel ?? (dir > 0 ? -1 : Infinity)); v.scroll = null; DVV.set(sid, v); dvDraw(el); }
}
let dvDrag = null;
document.addEventListener('pointerdown', e => {
  const el = liveDV(e.target); if (!el || e.button !== 0) return;
  if(e.target.closest('.probe-back,.probe-match')) { e.stopPropagation(); return; }
  const sid = el.dataset.sid, s = S(sid), v = DVV.get(sid) || {};
  const channel=e.target.closest('[data-channel]');
  if(channel) {
    e.stopPropagation(); e.preventDefault();
    v.channel=channel.dataset.channel;
    DVV.set(sid,v); dvDraw(el); return;
  }
  if (e.target.closest('input,iframe,a,.pblist,.dvtext,.pbdet')) { e.stopPropagation(); if (e.target.closest('[data-pbrow]')) { v.sel = +e.target.closest('[data-pbrow]').dataset.pbrow; DVV.set(sid, v); dvDraw(el); } return; }
  e.stopPropagation(); e.preventDefault();
  el.querySelector('[data-dvq]:focus')?.blur();
  v.hover = null;
  const saved = e.target.closest('[data-saved-view]');
  if (saved) {
    delete v.pcbKey; delete v.body;
    v.viewId = s.c.doc.views[+saved.dataset.savedView].id;
    DVV.set(sid,v);
    dvDraw(el);
    return;
  }
  const mk = e.target.closest('[data-dvmark]'); if (mk) { const m = (s.template === 'signal' ? s.c.signal : s.template === 'proto' ? s.c.proto : s.c.doc)?.marks?.[+mk.dataset.dvmark]; if (!m) return;
    if (s.template === 'signal') dvGo(el, m.t0, m.t1); else if (s.template === 'proto') { v.sel = m.i; v.scroll = null; DVV.set(sid, v); dvDraw(el); } else { v.page = m.page; DVV.set(sid, v); dvDraw(el); } return; }
  const stp = e.target.closest('[data-dvstep]'); if (stp) { dvMatch(el, +stp.dataset.dvstep); return; }
  if (e.target.closest('[data-dvfit]')) { const d = DVD.get(sid)?.data; if (d) dvGo(el, 0, d.T); return; }
  if (s.template !== 'signal') return;
  const svg = el.querySelector('.dvsvg'); if (!svg) return; const r = svg.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * 1408, d = DVD.get(sid)?.data; if (!d) return;
  if (e.target.closest('[data-dvov]') || (e.clientY - r.top) / r.height * 610 > 570) { const ctr = clamp((px - 112) / (1408 - 128), 0, 1) * d.T, w = v.t1 - v.t0; v.t0 = ctr - w / 2; v.t1 = ctr + w / 2; DVV.set(sid, v); dvDraw(el); dvDrag = { el, ov: true, r, d }; return; }
  dvDrag = { el, x: e.clientX, t0: v.t0, t1: v.t1, r };
}, true);
document.addEventListener('pointermove', e => {
  if (dvDrag) { const { el } = dvDrag, sid = el.dataset.sid, v = DVV.get(sid) || {};
    if (dvDrag.ov) { const px = (e.clientX - dvDrag.r.left) / dvDrag.r.width * 1408, ctr = clamp((px - 112) / (1408 - 128), 0, 1) * dvDrag.d.T, w = v.t1 - v.t0; v.t0 = ctr - w / 2; v.t1 = ctr + w / 2; }
    else { const dt = (e.clientX - dvDrag.x) / dvDrag.r.width * 1408 / (1408 - 128) * (dvDrag.t1 - dvDrag.t0); v.t0 = dvDrag.t0 - dt; v.t1 = dvDrag.t1 - dt; }
    DVV.set(sid, v); dvDraw(el); return; }
  const el = liveDV(e.target); if (!el || e.pointerType === 'touch' || S(el.dataset.sid)?.template !== 'signal') return;
  const sid = el.dataset.sid, v = DVV.get(sid) || {}, d = DVD.get(sid)?.data, svg = el.querySelector('.dvsvg'); if (!d || !svg) return;
  const r = svg.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * 1408, t = v.t0 + (px - 112) / (1408 - 128) * (v.t1 - v.t0);
  const py = (e.clientY - r.top) / r.height * 610, inRow2 = d.row2y && py >= d.row2y[0] && py <= d.row2y[1];
  const hv = px > 112 && e.clientY >= r.top && e.clientY <= r.bottom ? d.ann.findIndex(a => a.kind !== 'start' && a.kind !== 'stop' && !!inRow2 === (a.row === 2) && a.t0 <= t && a.t1 >= t) : -1, nv = hv < 0 ? null : hv;
  const nt = d.chans.some(c => c.analog) && px > 112 && px < 1392 && e.clientY >= r.top && e.clientY <= r.bottom ? t : null;
  if (nv !== v.hover || nt !== v.hoverT) { v.hover = nv; v.hoverT = nt; DVV.set(sid, v); dvDraw(el, false); }
}, true);
document.addEventListener('pointerup', e => { if (dvDrag) { dvDrag = null; noClickUntil = Date.now() + 250; e.stopPropagation(); } }, true);
document.addEventListener('wheel', e => {
  const el = liveDV(e.target); if (!el || S(el.dataset.sid)?.template !== 'signal' || e.ctrlKey && !PR.on) return;
  if (!PR.on && st.view !== 'scene') return;
  e.preventDefault(); e.stopPropagation();
  const sid = el.dataset.sid, v = DVV.get(sid) || {}, svg = el.querySelector('.dvsvg'); if (!svg || v.t0 == null) return;
  const r = svg.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * 1408, f = e.deltaY > 0 ? 1.25 : 1 / 1.25, c = v.t0 + clamp((px - 112) / (1408 - 128), 0, 1) * (v.t1 - v.t0);
  if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { const dt = e.deltaX / 1000 * (v.t1 - v.t0); v.t0 += dt; v.t1 += dt; } else { v.t0 = c - (c - v.t0) * f; v.t1 = c + (v.t1 - c) * f; }
  DVV.set(sid, v); dvDraw(el);
}, { passive: false, capture: true });
document.addEventListener('dblclick', e => { const el = liveDV(e.target); if (!el || S(el.dataset.sid)?.template !== 'signal') return; const d = DVD.get(el.dataset.sid)?.data; if (d) dvGo(el, 0, d.T); }, true);
document.addEventListener('input', e => { const q = e.target.closest?.('[data-dvq]'); if (!q) return; const el = liveDV(q); if (!el) return; const v = DVV.get(el.dataset.sid) || {}; v.q = q.value; v.match = null; DVV.set(el.dataset.sid, v); dvDraw(el); }, true);
document.addEventListener('keydown', e => { const q = e.target.closest?.('[data-dvq]'); if (!q) return; if (e.key === 'Enter') { e.preventDefault(); dvMatch(liveDV(q), e.shiftKey ? -1 : 1); } else if (e.key === 'Escape') q.blur(); }, true);


// Keep slide navigation working after a board interaction.
window.addEventListener('message', e => {
  if (!PR.on || AUDIENCE || e.origin !== 'null' || e.data?.type !== 'pcb-navigation') return;
  const frame = document.querySelector('#pbox iframe.pcb-review');
  if (!frame || frame.contentWindow !== e.source || !['ArrowRight','ArrowLeft','Escape',' '].includes(e.data.key)) return;
  document.dispatchEvent(new KeyboardEvent('keydown', {key:e.data.key, cancelable:true}));
});

function viewBar(g) {
  return g.views?.length ? `<div class="dvbar"><div class="dvmarks">${g.views.map((m,i) =>
    `<button class="dvmark" data-saved-view="${i}">${esc(m.name)}</button>`).join('')}</div></div>` : '';
}
function restoreView(frame) {
  const el = frame.closest('.dv');
  if (!el) return;
  const g = S(el.dataset.sid)?.c.doc;
  const key=DVV.get(el.dataset.sid)?.pcbKey;
  if(key && frame.classList.contains('pcb-review')) {
    if(!frame.pcbReady) return;
    el.querySelectorAll('[data-saved-view]').forEach(b=>b.classList.remove('on'));
    if(g.views?.[0]?.state) frame.contentWindow.postMessage({type:'restore',state:g.views[0].state},'*');
    if(frame.probes) frame.contentWindow.postMessage({type:'probe',key},'*');
    else {
      frame.pendingProbe=key;
      frame.contentWindow.postMessage({type:'snapshot'},'*');
    }
    return;
  }
  frame.pendingProbe=null;
  const body=DVV.get(el.dataset.sid)?.body;
  if(frame.stepViewer && (Number.isInteger(body) || Array.isArray(body))) {
    el.querySelectorAll('[data-saved-view]').forEach(b=>b.classList.remove('on'));
    frame.stepViewer.focusBody?.(body); return;
  }
  if (!g?.views?.length) return;
  const choice = DVV.get(el.dataset.sid)?.viewId;
  const m = g.views.find(x => x.id === choice) || g.views[0];
  el.querySelectorAll('[data-saved-view]').forEach((b,i) => b.classList.toggle('on',g.views[i] === m));
  if (frame.stepViewer) frame.stepViewer.restore?.(m.state);
  else if (frame.classList.contains('pcb-review')) frame.contentWindow.postMessage({type:'restore',state:m.state},'*');
}
function recordView(frame,state) {
  const s = S(frame.closest('.dv').dataset.sid);
  if (!state || s?.id !== st.sel || PR.on || VIEWER || AUDIENCE) return;
  const name = prompt('Name this view', 'View ' + ((s.c.doc.views?.length || 0) + 1))?.trim();
  if (!name) return;
  const id = uid('v');
  DVV.set(s.id,{viewId:id});
  mutate(() => { (s.c.doc.views ||= []).push({id,name,state}); });
}
function saveViewerPosition(s) {
  const frame = document.querySelector('#edbox iframe.step-view, #edbox iframe.pcb-review');
  if (!frame || frame.closest('.dv').dataset.sid !== s.id) return toast('Open this slide in the slide editor first.');
  if (frame.stepViewer?.snapshot) recordView(frame,frame.stepViewer.snapshot());
  else if (frame.pcbReady) {
    frame.savingView = true;
    frame.contentWindow.postMessage({type:'snapshot'},'*');
  } else toast('Wait for the viewer to finish loading.');
}
window.addEventListener('message', e => {
  if (e.origin !== 'null' || !['pcb-ready','pcb-view','pcb-picked'].includes(e.data?.type)) return;
  const frame = [...document.querySelectorAll('iframe.pcb-review')].find(f => f.contentWindow === e.source);
  if (!frame) return;
  if (e.data.type === 'pcb-ready') {
    frame.probes=!!e.data.probes;
    frame.pcbReady = true;
    restoreView(frame);
    const sid = frame.closest('#pbox > .slide')?.dataset.sid; if ((AUDIENCE || TWIN.on && !TWIN.lead) && BOARDS.has(sid)) receiveBoard({ sid, s: BOARDS.get(sid) });
  } else if (e.data.type==='pcb-picked') {
    matchReverse(frame.closest('.dv'),e.data.key);
  } else if(frame.pendingProbe) {
    const key=frame.pendingProbe; frame.pendingProbe=null;
    const state={...e.data.state,comp:key.startsWith('part:')?key.slice(5):null,net:key.startsWith('net:')?key.slice(4):null};
    frame.contentWindow.postMessage({type:'restore',state},'*');
  } else if (frame.savingView) {
    frame.savingView = false;
    recordView(frame,e.data.state);
  } else if (frame.telling) {
    frame.telling = false; const text = JSON.stringify(e.data.state), sid = frame.closest('#pbox > .slide')?.dataset.sid;
    if (sid && text !== frame.told && watched()) { frame.told = text; bc.postMessage({ t: 'board', sid, s: e.data.state }); }
  }
});
/* A board viewer keeps to itself, so it is asked now and then what it shows, while somebody follows. */
const BOARDS = new Map(), watched = () => PR.on && !AUDIENCE && (audienceLive || TWIN.on && TWIN.lead), boardOn = () => pbox?.querySelector('iframe.pcb-review');
if (!AUDIENCE && !VIEWER) setInterval(() => { const f = watched() && boardOn(); if (f?.pcbReady && !f.savingView && !f.pendingProbe) { f.telling = true; f.contentWindow.postMessage({ type: 'snapshot' }, '*'); } }, 250);
function receiveBoard(m) { BOARDS.set(m.sid, m.s); const f = boardOn(); if (f?.pcbReady && f.closest('.slide').dataset.sid === m.sid) { f.told = JSON.stringify(m.s); f.contentWindow.postMessage({ type: 'restore', state: m.s }, '*'); } }
addEventListener('blur', () => setTimeout(() => { if (document.activeElement?.matches?.('iframe.pcb-review')) TWIN.touch(); }));
