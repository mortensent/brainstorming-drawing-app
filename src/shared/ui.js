// The shared shell: popovers, the bar beside a selection, a command finder and
// the organiser behind the Details card. Apps supply content and actions.
const UI = (() => {
  let pop = null, popAt = null, onClose = null, closedAt = null, closedTime = 0;
  function close() {
    if (!pop) return false;
    const p = pop, f = onClose;
    closedAt = null;
    pop = popAt = onClose = null; p.remove(); f?.();
    return true;
  }
  // `at` is an element or {x,y}. Content is HTML or a node. Returns the popover.
  function open(at, content, { width, cls = '', label = '', onclose } = {}) {
    // A second click on the same button closes what the first one opened.
    if (at?.isConnected && at === closedAt && Date.now() - closedTime < 350) { closedAt = null; return null; }
    close();
    pop = document.createElement('div'); pop.className = 'ui-pop ' + cls; popAt = at; onClose = onclose;
    pop.setAttribute('role', 'dialog'); if (label) pop.setAttribute('aria-label', label);
    if (width) pop.style.width = width + 'px';
    if (typeof content === 'string') pop.innerHTML = content; else pop.append(content);
    pop.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') { close(); at?.focus?.(); } });
    document.body.append(pop); place();
    pop.querySelector('[data-focus]')?.focus({ preventScroll: true });
    return pop;
  }
  function place() {
    if (!pop) return;
    // What it was opened from has been drawn again since: stay put, and only keep inside the window.
    if (popAt?.isConnected === false && pop.style.left) {
      const b = pop.getBoundingClientRect(); pop.style.left = Math.max(8, Math.min(b.left, innerWidth - b.width - 8)) + 'px'; pop.style.top = Math.max(8, Math.min(b.top, innerHeight - b.height - 8)) + 'px'; return;
    }
    const r = popAt?.getBoundingClientRect ? popAt.getBoundingClientRect() : { left: popAt?.x || 0, top: popAt?.y || 0, bottom: popAt?.y || 0, width: 0 };
    const h = pop.offsetHeight, w = pop.offsetWidth, below = innerHeight - r.bottom - 16, above = r.top - 16;
    const y = below >= h || below >= above ? r.bottom + 8 : r.top - h - 8;
    pop.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px';
    pop.style.top = Math.max(8, Math.min(y, innerHeight - h - 8)) + 'px';
  }
  // Puts the popover on the side of `bar` that is away from `box`.
  function beside(bar, box) {
    if (!pop) return;
    const h = pop.offsetHeight, over = bar.top - h - 8, under = bar.bottom + 8, up = box ? (box.top + box.bottom) / 2 > bar.top : false;
    const y = up ? (over >= 8 ? over : under) : under + h <= innerHeight - 8 ? under : over;
    pop.style.left = Math.max(8, Math.min(bar.left, innerWidth - pop.offsetWidth - 8)) + 'px'; pop.style.top = Math.max(8, Math.min(y, innerHeight - h - 8)) + 'px';
  }
  document.addEventListener('pointerdown', e => {
    if (!pop || pop.contains(e.target) || e.target.closest('#menu')) return;
    // Only a press on the button itself counts as closing it: choosing something and pressing it again reopens.
    const at = popAt?.contains?.(e.target) ? popAt : null;
    close(); closedAt = at; closedTime = Date.now();
  }, true);
  document.addEventListener('keydown', e => { if (pop && e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); } }, true);
  addEventListener('resize', () => { if (!pop?.contains(document.activeElement)) close(); });

  // ---- the bar beside the selection
  // `rect` gives where the selection is on screen. `around` lists what the bar should keep off:
  // `hard` is the selection's own parts and any text, `soft` is everything else.
  let bar = null, barKey = '', barRect = null, barAround = null, spot = null, settleT = 0;
  function select(key, html, bind, rect, around) {
    if (!bar) {
      bar = document.createElement('div'); bar.id = 'sel-bar'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Selection');
      for (const ev of ['pointerdown', 'dblclick', 'contextmenu', 'wheel']) bar.addEventListener(ev, e => e.stopPropagation());
      bar.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') e.target.blur(); });
      document.body.append(bar);
    }
    if (!html) { bar.hidden = true; barKey = ''; barRect = barAround = spot = null; return; }
    const shown = !bar.hidden && barKey.startsWith(key + '<');
    bar.hidden = false; barRect = rect; barAround = around;
    if (barKey !== key + html) {
      // Keep a field mounted while someone is typing in it.
      if (shown && bar.contains(document.activeElement) && document.activeElement.matches('input')) { placeBar(); return; }
      barKey = key + html; bar.innerHTML = html; bind?.(bar);
    }
    if (!shown) { spot = null; bar.style.transition = ''; }
    placeBar();
    if (!shown && !stillMotion.matches && bar.style.visibility !== 'hidden') bar.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, easing: 'ease-out' });
  }
  const stillMotion = matchMedia('(prefers-reduced-motion:reduce)');
  function room() {
    const card = document.querySelector('#app.show-right #right,#right.drawer-open'), strip = document.querySelector('.strip-on #left')?.getBoundingClientRect();
    return { left: strip?.width ? strip.right + 10 : 8, right: innerWidth - 8 - (card ? card.offsetWidth + 16 : 0), top: 68, foot: innerHeight - 78 };
  }
  // While the view moves, the bar moves with the selection. It looks for the best place once things are still.
  function placeBar() {
    if (!bar || bar.hidden) return;
    if (matchMedia('(max-width:640px)').matches) { bar.style.left = bar.style.top = bar.style.visibility = ''; spot = null; return; }
    const r = barRect?.();
    if (!r || r.bottom < 40 || r.top > innerHeight - 40) { bar.style.visibility = 'hidden'; spot = null; return; }
    bar.style.visibility = '';
    const w = bar.offsetWidth, h = bar.offsetHeight, lim = room(), now = { x0: r.left, x1: r.right, y0: r.top, y1: r.bottom, w, h, ...lim };
    if (!spot) { settle(r, now); return; }
    if (Object.keys(now).every(k => Math.abs(now[k] - spot.at[k]) < 1)) return;
    clearTimeout(settleT);
    // It keeps to the edge it is on, so it stays clear of a box that is being resized.
    const was = spot.at, on = (pos, size, a, b) => pos + size / 2 < was[a] ? now[a] - was[a] : pos + size / 2 > was[b] ? now[b] - was[b] : (now[a] + now[b] - was[a] - was[b]) / 2;
    put(spot.x + on(spot.x, was.w, 'x0', 'x1'), spot.y + on(spot.y, was.h, 'y0', 'y1'), now);
    settleT = setTimeout(() => { bar.style.transition = stillMotion.matches ? '' : 'left .14s ease-out,top .14s ease-out'; spot = null; placeBar(); setTimeout(() => { if (bar) bar.style.transition = ''; }, 180); }, 160);
  }
  function put(x, y, at) {
    x = Math.max(at.left, Math.min(x, at.right - at.w)); y = Math.max(at.top, Math.min(y, at.foot - at.h));
    spot = { x, y, at }; bar.style.left = x + 'px'; bar.style.top = y + 'px';
  }
  // The nearest place that covers nothing that matters, scored by what it overlaps and how far it is.
  function settle(r, at) {
    const { w, h, left: L, right: R, top: T, foot: F } = at, near = barAround?.() || {}, own = near.rect || r;
    const cx = (own.left + own.right) / 2, cy = (own.top + own.bottom) / 2;
    const seen = o => o.right > L && o.left < R && o.bottom > T && o.top < F, hard = [own, ...(near.hard || [])].filter(seen), soft = (near.soft || []).filter(seen);
    const lap = (o, l, t, p) => Math.max(0, Math.min(o.right + p, l + w) - Math.max(o.left - p, l)) * Math.max(0, Math.min(o.bottom + p, t + h) - Math.max(o.top - p, t));
    const xs = new Set(), ys = new Set([own.top - h - 14, own.bottom + 14].map(y => Math.max(T, Math.min(y, F - h))));
    for (let i = -14; i <= 14; i++) xs.add(Math.max(L, Math.min(cx - w / 2 + i * 24, R - w)));
    for (let y = T; y <= F - h; y += 8) ys.add(y);
    let best = null;
    for (const l of xs) for (const t of ys) {
      const dx = Math.max(0, own.left - l - w, l - own.right), dy = Math.max(0, own.top - t - h, t - own.bottom);
      let s = Math.hypot(dx, dy) * 2.6 + Math.abs(l + w / 2 - cx) * .45 + (t > cy ? 16 : 0);
      if (best && s >= best.s) continue;
      for (const o of hard) s += lap(o, l, t, o === own ? 10 : 4);
      for (const o of soft) s += lap(o, l, t, 2) * .09;
      if (!best || s < best.s) best = { s, l, t };
    }
    put(best ? best.l : cx - w / 2, best ? best.t : own.top - h - 14, at);
  }

  // ---- find anything
  function finder(at, placeholder, search) {
    const box = document.createElement('div'); let hits = [], on = 0;
    box.innerHTML = `<input data-focus class="ui-search" placeholder="${esc(placeholder)}" aria-label="${esc(placeholder)}" autocomplete="off"><div class="ui-hits"></div>`;
    const input = box.firstElementChild, list = box.lastElementChild;
    const run = i => { const h = hits[i]; if (h) { close(); setTimeout(() => h.fn(), 0); } };   // after this click, which would close a menu it opens
    const paint = () => {
      hits = search(input.value.trim().toLowerCase()).slice(0, 40); on = Math.min(on, Math.max(0, hits.length - 1));
      list.innerHTML = hits.map((h, i) => `<button data-hit="${i}" class="${i === on ? 'on' : ''}"><span>${esc(h.label)}</span><small>${esc(h.kind || '')}</small></button>`).join('') || '<p class="ui-none">Nothing matches.</p>';
    };
    input.oninput = () => { on = 0; paint(); };
    input.onkeydown = e => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); on = (on + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % (hits.length || 1); paint(); list.querySelector('.on')?.scrollIntoView({ block: 'nearest' }); }
      if (e.key === 'Enter') { e.preventDefault(); run(on); }
    };
    list.onclick = e => { const b = e.target.closest('[data-hit]'); if (b) run(+b.dataset.hit); };
    paint();
    return open(at, box, { width: 400, cls: 'ui-finder', label: 'Find' });
  }

  // ---- Details: sort rendered fields into tabs and fold away the empty ones.
  // The original nodes move, so every existing listener keeps working.
  const activeTab = {}, revealed = new Set();
  function organise(root, { kind, id, tabs, always = /^$/ }) {
    const panes = tabs.map(t => { const d = document.createElement('div'); d.className = 'ui-pane sec'; d.dataset.tab = t[0]; return d; });
    const pick = text => tabs.findIndex(t => t[1]?.test(text));
    const headText = el => (el.querySelector?.('.kind') || el.querySelector?.('summary') || el).firstChild?.textContent.trim() || el.textContent.trim();
    const visit = (el, section) => {
      if (el.nodeType !== 1) { if (el.textContent.trim()) panes[section.last].append(el); else el.remove(); return; }
      let to = -1;
      if (/^H[1-4]$/.test(el.tagName) || el.classList.contains('sub-h')) { to = pick(headText(el)); section.now = section.last = to < 0 ? section.base : to; }
      else if (el.tagName === 'DETAILS') { to = pick(headText(el)); section.last = to < 0 ? section.now : to; }
      else if (el.matches('.fld,.row,label.rng')) { to = pick([...el.querySelectorAll('span')].map(x => x.textContent).join(' ')); section.last = to < 0 ? section.now : to; }
      else if (el.matches('.chk')) { to = pick(el.textContent.trim()); section.last = to < 0 ? section.now : to; }
      panes[section.last].append(el);
    };
    for (const top of [...root.children]) {
      const own = top.dataset.uiTab ? tabs.findIndex(t => t[0] === top.dataset.uiTab) : -1;
      if (own >= 0) { panes[own].append(top); continue; }
      if (!top.classList.contains('sec')) { panes[0].append(top); continue; }
      const h = top.querySelector(':scope > h3,:scope > h4,:scope > details > summary'), base = Math.max(0, h ? pick(headText(h)) : 0);
      if (top.classList.length > 1) { panes[base].append(top); continue; }   // a panel with its own behaviour stays whole
      const section = { base, now: base, last: base };
      for (const el of [...top.childNodes]) visit(el, section);
      top.remove();
    }
    const shown = panes.filter(p => p.children.length);
    for (const p of shown) foldEmpty(p, id, always);
    let cur = activeTab[kind]; if (!shown.some(p => p.dataset.tab === cur)) cur = shown[0]?.dataset.tab;
    root.replaceChildren(...shown);
    if (shown.length > 1) {
      const nav = document.createElement('div'); nav.className = 'ui-tabs'; nav.setAttribute('role', 'tablist');
      nav.innerHTML = shown.map(p => `<button type="button" role="tab" data-ui-tab="${p.dataset.tab}">${p.dataset.tab}</button>`).join('');
      nav.onclick = e => { const b = e.target.closest('[data-ui-tab]'); if (b) { e.stopPropagation(); activeTab[kind] = b.dataset.uiTab; show(b.dataset.uiTab); root.parentElement.scrollTop = 0; } };
      root.prepend(nav);
    }
    function show(name) {
      for (const p of shown) p.hidden = p.dataset.tab !== name;
      root.querySelectorAll('[data-ui-tab]').forEach(b => { if (b.closest('.ui-tabs')) b.setAttribute('aria-selected', String(b.dataset.uiTab === name)); });
    }
    show(cur);
  }
  function foldEmpty(pane, id, always) {
    const chips = [];
    for (const f of pane.querySelectorAll('.fld')) {
      const inputs = [...f.querySelectorAll('input,textarea,select')], name = (f.querySelector('span')?.firstChild?.textContent || '').trim();
      if (f.closest('.sec') !== pane || f.closest('details') || f.querySelector('[data-load-entry],[data-box-rail]')) continue;
      if (!name || !inputs.length || f.querySelector('.seg,button') || inputs.some(i => i.disabled ? false : i.type === 'checkbox' || i.type === 'range' || i.value) || always.test(name)) continue;
      const key = id + ':' + name; if (revealed.has(key)) continue;
      f.hidden = true; chips.push([name, key, f]);
    }
    for (const r of pane.querySelectorAll('.row')) if (r.children.length && [...r.children].every(c => c.hidden)) r.hidden = true;
    if (!chips.length) return;
    const add = document.createElement('div'); add.className = 'ui-add'; add.innerHTML = '<small>Add</small>';
    for (const [name, key, f] of chips) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = '＋ ' + name;
      b.onclick = e => { e.stopPropagation(); revealed.add(key); f.hidden = false; const row = f.closest('.row'); if (row) row.hidden = false; b.remove(); if (!add.querySelector('button')) add.remove(); f.querySelector('input,textarea,select')?.focus(); };
      add.append(b);
    }
    pane.append(add);
  }
  function reveal(el) {
    const pane = el.closest('.ui-pane'), root = pane?.parentElement; if (!pane) return;
    root.querySelector(`.ui-tabs [data-ui-tab="${pane.dataset.tab}"]`)?.click();
    for (const h of [el.closest('.fld'), el.closest('.row')]) if (h) h.hidden = false;
  }
  const openTab = (kind, name) => { activeTab[kind] = name; };
  return { open, close, place, beside, select, placeBar, finder, organise, openTab, reveal, get popup() { return pop; } };
})();
