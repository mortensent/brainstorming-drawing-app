/* ------------------------------------------------------------------ the list on one screen, the 3D model on another
   The model can have a window of its own on this computer, or be on the tablet or laptop that is connected. Either way
   the same few messages go across: which line is chosen, and which parts are lit. The list itself is not sent here: a
   window sees the other one's save, and a connected device gets each change through shared/pair.js.
     part   what this page shows: 'both', the 'list', or the 'model' with the chosen line below it
     SOLO   this page is the model's own window: it was opened by a page with the list, and closes with it */
const Screens = (() => {
  const SOLO = QS.get('screen') === 'model', by = QS.get('by'), air = 'BroadcastChannel' in window ? new BroadcastChannel('partlist') : null, strip = $('#solo'), work = $('#work'); let me = null, part = SOLO ? 'model' : 'both', mate = null, far = false, wish = null, hearing = false, last = '', going = 0, asking = false;
  try { me = SOLO ? 'solo' + Math.random().toString(36).slice(2) : sessionStorage.getItem('partlist.me') || 'p' + Math.random().toString(36).slice(2); if (!SOLO) sessionStorage.setItem('partlist.me', me); } catch { me = 'p' + Math.random().toString(36).slice(2); }
  const post = m => air?.postMessage({ from: me, to: SOLO ? by : mate, ...m }), device = () => Pair.other;

  /* ---- what is chosen, both ways */
  function tell(m) { if (hearing || !doc) return; const t = JSON.stringify(m); if (t === last) return; last = t; if (mate || SOLO) post({ ...m, list: doc.id }); Pair.say(m); }
  const chose = ids => { strip.hidden || paint(); tell({ t: 'sel', id: sel, ...(ids && { ids }) }); }, extra = g => { paint(g); tell({ t: 'extra', name: g.name }); };
  function hear(m) {
    if (!doc) return; hearing = true; last = '';
    try {
      if (m.t === 'sel') { if (m.id && !row(m.id)) return; if (m.id !== sel || !m.ids) choose(m.id, 'mate'); if (m.ids) Model.light(m.ids); paint(); }
      else if (m.t === 'extra') { const g = Model.m3?.extra.find(g => g.name === m.name); if (g) { choose(null); Panel.extra(g); paint(g); } }
    } finally { hearing = false; }
  }

  /* ---- what this page shows. The model is not drawn where it is not seen; what it says about the list is still known. */
  function show(p) { if (part === p) return; part = p; layout(); if (doc) { Model.show(); Panel.paint(); } paint(); }
  function layout() { work.dataset.part = part; document.body.classList.toggle('only-model', part === 'model'); strip.hidden = part !== 'model'; }
  const away = () => `<div class="m-away"><span>The 3D model is ${mate ? 'in its own window' : `on the ${device() || 'other device'}`}</span><button type="button" data-m="back">Show it here</button></div>`;
  function back() { if (mate) post({ t: 'close' }); mate = null; far = false; wish = null; show('both'); }

  /* ---- a window on this computer */
  function popOut() {
    if (!saveNow()) return; let at = null; try { at = JSON.parse(ls.get('partlist.window')); } catch {} const w = at?.w || Math.min(1100, screen.availWidth * .6), h = at?.h || Math.min(820, screen.availHeight * .8), url = `${location.pathname}?list=${encodeURIComponent(doc.id)}&screen=model&by=${encodeURIComponent(me)}`;
    const win = window.open(url, 'partlist-model', `popup,width=${Math.round(w)},height=${Math.round(h)}${at && Number.isFinite(at.x) ? `,left=${at.x},top=${at.y}` : ''}`); if (!win) toast('The browser stopped the new window. Allow pop-up windows for this page, then try again'); else win.focus();
  }
  if (air) air.onmessage = ({ data: m }) => {
    if (SOLO) {
      if (m.from !== by) return; clearTimeout(going); if (m.t === 'close') { placed(); close(); } else if (m.t === 'bye') going = setTimeout(close, 4000); /* it may only be loading again */ else if (m.t === 'where') post({ t: 'hi', list: doc.id }); else if (m.t === 'list') { const d = BomShelf.load(m.list); if (d && d.id !== doc.id) openList(d); } else if (m.list === doc?.id) hear(m); return;
    }
    if (m.to !== me) return; if (m.t === 'hi') { mate = m.from; far = false; if (m.list !== doc.id) post({ t: 'list', list: doc.id }); show('list'); Model.away(); last = ''; if (sel) tell({ t: 'sel', id: sel }); } else if (m.from !== mate) return; else if (m.t === 'bye') { mate = null; show('both'); } else if (m.list === doc.id) hear(m);
  };
  /* Where that window is, for the next time. Asked while it is open: once it closes it has no place any more. */
  function placed() { if (document.hidden || screenX < -20000) return; const app = !!window.desktop, t = JSON.stringify({ x: screenX, y: screenY, w: app ? outerWidth : innerWidth, h: app ? outerHeight : innerHeight }); if (t !== ls.get('partlist.window')) ls.set('partlist.window', t); }
  if (SOLO) { setInterval(placed, 1000); addEventListener('resize', placed); }
  function begin() { if (SOLO) post({ t: 'hi', list: doc.id }); else air?.postMessage({ from: me, t: 'where' }); }
  addEventListener('pagehide', () => { air?.postMessage({ from: me, to: SOLO ? by : mate, t: 'bye' }); });

  /* ---- the tablet or the laptop that is connected. Both have the list open; each shows its part of it. */
  function share(there, here) { wish = here; if (mate) back(); wish = here; Pair.handOver(null, { part: there }); }
  let lone = 0;
  function pairChanged() {
    if (SOLO) return; if (Pair.both === (doc && `partlist/${doc.id}`)) { clearTimeout(lone); lone = 0; if (wish) { far = true; const p = wish; wish = null; show(p); Model.away(); last = ''; tell({ t: 'sel', id: sel }); } return; }
    if (far && !lone) lone = setTimeout(() => { lone = 0; if (far) { far = false; show('both'); } }, Pair.active && !Pair.on ? 12000 : 1500); /* out of reach for a moment is no reason to change */
  }
  const arrive = p => { if (['list', 'model'].includes(p)) { far = true; show(p); Model.away(); } };
  /* What the menu of the model offers. */
  const menu = () => part === 'both' ? [!nativeApp && { label: 'Show it in its own window', d: 'or double-click its name', fn: popOut }, Pair.on && { label: `Show it on the ${device()}`, d: 'the list stays here', fn: () => share('model', 'list') }, Pair.on && { label: `Show the list on the ${device()}`, d: 'the model stays here', fn: () => share('list', 'model') }, (!nativeApp || Pair.on) && { sep: true }].filter(Boolean) : [];

  /* ---- the chosen line, below a model that has the screen to itself */
  function paint(g) {
    if (part !== 'model' || !doc) return; const i = sel ? rowAt(sel) : -1, q = C?.R[i], r = q?.r, up = []; for (let u = q ? q.up : -1; u >= 0; u = C.R[u].up) up.unshift(Bom.label(C.R[u].r)); const was = strip.querySelector('input'), typed = was && strip.dataset.id === (sel || '') ? [was.value, document.activeElement === was] : null; strip.dataset.id = sel || '';
    const say = r && (asking || typed?.[0] || ['ask', 'fix'].includes(r.st)); strip.innerHTML = `<div class="s-what">${r ? `<b>${esc(Bom.label(r))}</b><small>${esc([up.join(' › '), `${Bom.say.qty(q.ext)} in all`, r.mpn].filter(Boolean).join(' · '))}</small>` : g ? `<b>${esc(g.name)}</b><small>In the model, but not in the list</small>` : `<b>${esc(doc.title)}</b><small>Choose a part here, or a line in the list</small>`}</div>
      ${r ? `<div class="judge" role="group" aria-label="Review">${[['ok', '✓ OK'], ['ask', '? Question'], ['fix', '✎ Change needed']].map(([k, l]) => `<button type="button" data-st="${k}" class="${k}" aria-pressed="${r.st === k}">${l}</button>`).join('')}</div>` : ''}${SOLO ? '' : '<button type="button" class="s-both" data-both>Show the list too</button>'}
      ${say ? `<form><input name="t" placeholder="Remark for the review" aria-label="Remark for the review" autocomplete="off"><button type="submit">Add</button>${r.say?.length ? `<small>${esc(r.say.at(-1).t)}</small>` : ''}</form>` : ''}`; const now = strip.querySelector('input'); if (now && typed) now.value = typed[0]; if (now && (asking || typed?.[1])) now.focus(); asking = false;
  }
  const ask = () => { if (part !== 'model') return false; asking = true; paint(); return true; };
  strip.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if ('both' in b.dataset) back(); else if (b.dataset.st) { const k = b.dataset.st, on = row(sel).st === k; if (!on && k !== 'ok') asking = true; setState(sel, on ? null : k); } });
  strip.addEventListener('submit', e => { e.preventDefault(); const i = e.target.t, t = i.value.trim(); if (!t || !sel) return; i.value = ''; remark(sel, t); });
  layout();
  return { SOLO, begin, chose, extra, paint, ask, menu, popOut, back, away, share, hear, arrive, pairChanged, opened() { if (mate && doc) post({ t: 'list', list: doc.id }); }, get part() { return part; }, get near() { return !!mate || SOLO; }, get apart() { return !!mate || SOLO || far; } };
})();
