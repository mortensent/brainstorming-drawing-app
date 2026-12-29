/* ------------------------------------------------------------------ the shell
   The slide or map fills the window. A strip of slides opens beside the slide editor, actions sit
   next to what is selected, and live values are changed on the slide itself. */
const slideOf = () => S(st.sel);
const uiBtn = (k, label, title = '', x = '') => `<button type="button" data-bar="${k}" title="${esc(title || label)}" ${x}>${label}</button>`;

/* ---- Details */
const SLIDE_TABS = [['Slide', /^(Slide|Kicker|Number|Title|Subtitle|Supporting|Points|Big number|Label|Quote|Who said|Left|Right|Plot|Data|Along|Up the|Unit after|Start the side|Document|Signals|Protobuf|Payload|Waypoints|Formula|Sequence|Trade study|Requirement|Parts list|Equation|Floor plan)/], ['Diagram', /^(Diagram|Wire it|Grading|View of the drawing)/], ['Live', /^Live decisions/], ['Path', /^(Main-path slide|Unreachable|Side quest ·|Detail path ·|Time on|Transition|Paths from|★)/], ['Notes', /^(Speaker notes|Pull-out)/]];
const DECK_TABS = [['Presentation', /^$/], ['Timing', /^Timing/], ['Map', /^(Map backdrop|The map in)/]];
function arrangeSlideDetails(s) {
  const el = $('#insp'), sel = st.view === 'scene' ? st.edSel : null;
  el.querySelectorAll('.sec').forEach(x => { if (/^How it works/.test(x.querySelector('h4')?.textContent || '')) x.remove(); });
  if (!s) { el.querySelectorAll('[data-act=theme],[data-act=density]').forEach(x => x.closest('.fld')?.remove()); UI.organise(el, { kind: 'deck', id: 'deck', tabs: DECK_TABS, always: /./ }); Phone.title(deck.title); return; }
  /* Layouts have their own picker, and the title is edited once. */
  el.querySelectorAll('.tpls').forEach(t => (t.closest('.fld') || t).remove());
  if (st.view === 'scene') el.querySelector('[data-f="title"]')?.closest('.fld').remove();
  if (sel) {
    if (!s.c.diagram?.logic?.nodes.some(n => 'b:' + n.id === sel)) el.querySelector('.block-editor')?.remove();
    [...el.children].forEach(x => { if (x.matches('.block-editor')) x.dataset.uiTab = 'Details'; else if (!x.matches('.kind-panel') && !/^(Box|Connection|Picture|Plot|Whole diagram)/.test(x.querySelector('h4')?.textContent || '')) x.remove(); });
    el.querySelectorAll('.swatches').forEach(x => x.closest('.fld').remove());
    UI.organise(el, { kind: 'slide-part', id: sel, tabs: [['Details', /./]], always: /^Label/ });
    const b = sel.startsWith('b:') && s.c.diagram.boxes.find(x => 'b:' + x.id === sel);
    Phone.title(b ? b.label || 'Box' : sel.startsWith('l:') ? 'Connection' : sel.startsWith('i:') ? 'Picture' : sel.startsWith('p:') ? 'Plot' : itemSel(s) ? ITEMS[itemSel(s).kind].name : partSel(s) ? sceneName(s) : 'Diagram'); return;
  }
  el.querySelector('.scenario-editor')?.setAttribute('data-ui-tab', 'Live');
  if (el.querySelector('[data-link-viewers]')) el.querySelector('[data-link-viewers]').closest('.sec').dataset.uiTab = 'Diagram';
  UI.organise(el, { kind: 'slide', id: s.id, tabs: SLIDE_TABS, always: /^(Title|Subtitle|Points|Continue|Data|Time on)/ });
  Phone.title(sceneName(s));
}
function openSlideProperties(tab) {
  UI.close();
  if (typeof tab === 'string') { UI.openTab(st.sel ? 'slide' : 'deck', tab); renderInspector(); }
  $('#right').classList.add('drawer-open'); $('#right').scrollTop = 0; settle();
}
function closeSlideProperties() { $('#right').classList.remove('drawer-open'); settle(); }
const detailsOpen = () => $('#right').classList.contains('drawer-open');
/* The slide is refitted beside the card (or above the sheet) so nothing covers it. */
function settle() { if (st.view === 'scene' && !PR.on) renderEditor(); renderBar(); }
Phone.init({ panel: $('#right'), open: openSlideProperties, close: closeSlideProperties, refresh: () => renderInspector(),
  pinned: () => ls.get('sidequest.pin') === '1', pin: on => { ls.set('sidequest.pin', on ? '1' : '0'); if (on) openSlideProperties(); } });

/* ---- the bar beside the selection */
function slideSelRect() {
  const k = st.edSel, el = kindSelEl() && st.view === 'scene' ? kindSelEl() : st.view === 'map' ? $(`#mcontent [data-card="${CSS.escape(st.sel || '')}"] .thumb`)
    : k === 'dg' ? $('#edbox [data-dgframe]') : k?.startsWith('b:') ? $(`#edbox [data-bid="${CSS.escape(k.slice(2))}"]`) : k?.startsWith('i:') ? $(`#edbox [data-iid="${CSS.escape(k.slice(2))}"]`) : k?.startsWith('p:') ? $(`#edbox [data-pid="${CSS.escape(k.slice(2))}"]`) : k ? $(`#edbox [data-pl="${CSS.escape(k.slice(2))}"]`) || $(`#edbox [data-link="${CSS.escape(k.slice(2))}"]`) : null;
  return el?.getBoundingClientRect() || null;
}
/* What the bar keeps off: the name and buttons of a slide on the map; on a slide, its words and the
   other boxes. */
function slideSelAround() {
  const box = e => e.getBoundingClientRect(), near = { hard: [], soft: [] };
  if (st.view === 'map') {
    for (const c of $$('#mcontent .mcard')) c.dataset.card === st.sel ? near.hard.push(...[...c.querySelectorAll('.ml,.qfold,.cadd')].map(box)) : near.soft.push(box(c));
    return near;
  }
  const sel = slideSelEl(), words = e => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect(); };
  for (const e of $$('#edbox .slide :is(h1,h2,.k,.kick,[data-ed])')) if (!e.closest('.dbox')) near.hard.push(words(e));
  for (const e of $$('#edbox .dbox:not(.sh-group)')) if (e !== sel) { const r = box(e); near.hard.push({ left: r.left + 6, right: r.right - 6, top: r.top + 6, bottom: r.bottom - 6 }); }
  if (!$('#scenechips').hidden) near.hard.push(box($('#scenechips')));
  for (const e of $$('#edbox :is(.simg,.splot,.sitem,.dpill,.sqt),#slidetools')) if (e !== sel) near.soft.push(box(e));
  return near;
}
function renderBar() {
  if (VIEWER || AUDIENCE || !deck || PR.on) { UI.select(''); return; }
  const s = slideOf(), sep = '<i class="ui-sep"></i>', tail = sep + uiBtn('details', 'Details', 'Everything about this', `aria-pressed="${detailsOpen()}"`) + uiBtn('more', '⋯', 'More actions');
  let html = '', quick = null, key = st.view + st.sel + (st.edSel || '');
  if (st.view === 'map') { if (s) html = `<span class="ui-name">${esc(sceneName(s))}</span>` + uiBtn('edit', 'Edit slide') + uiBtn('from', '▶ From here', 'Present from this slide') + uiBtn('quest', 'Side quest', 'Branch extra slides from here') + uiBtn('star', s.key ? '★' : '☆', s.key ? 'Key point: on. Click to clear' : 'Mark as a key point', `aria-pressed="${!!s.key}"`) + tail; }
  else if (s && st.edSel) {
    const dg = s.c.diagram, id = st.edSel.slice(2), dot = c => uiBtn('colour', `<i class="ui-dot" style="--c:${PAL[c] || PAL.slate}"></i>`, 'Colour');
    const b = st.edSel.startsWith('b:') && dg.boxes.find(x => x.id === id), l = st.edSel.startsWith('l:') && dg.links.find(x => x.id === id), im = st.edSel.startsWith('i:') && imgById(s, id);
    if (b) {
      const op = dg.logic?.nodes.find(n => n.id === b.id)?.logic.op, plain = ['bar', 'group', 'term'].includes(b.shape);
      if (op && (Phone.on || hasFace(op))) quick = slideQuick(s, b.id);
      html = `<span class="ui-name">${esc(b.label || 'Box')}</span>` + (plain ? '' : uiBtn('type', `${op ? esc(BLOCK_ICONS[op]) + ' ' : ''}${esc(op ? Decisions.names[op] : (SLIDE_SHAPES.find(x => x[0] === (b.shape || 'rounded')) || ['', 'Box'])[1])} ▾`, 'Box type')) + (quick?.html || '')
        + dot(b.color) + (b.shape === 'group' ? '' : uiBtn('connect', 'Connect', 'Then tap the other box')) + (op && routeOutcomes(dg.logic, b.id) ? uiBtn('route', 'Next slide' + (routedBy(s, b.id) ? ' ✓' : ''), 'Let this box choose the next slide', `aria-pressed="${routedBy(s, b.id)}"`) : '') + (plain ? '' : uiBtn('boxquest', 'Side quest', 'Explain this box in a side quest')) + tail;
    } else if (l) html = `<span class="ui-name">Connection</span><span class="ui-value"><input type="text" data-link-label aria-label="Label" placeholder="Label" value="${esc(l.label || '')}"></span>` + dot(l.color) + uiBtn('dash', l.style === 'dashed' ? 'Dashed' : 'Solid', 'Switch between solid and dashed') + uiBtn('flip', '⇄', 'Reverse') + tail;
    else if (im) html = `<span class="ui-name">Picture</span>` + uiBtn('cut', 'Remove background') + uiBtn('swapimg', 'Replace') + uiBtn('fillimg', 'Fill width') + tail;
    else if (plotSel(s)) html = plotBarButtons(s, plotSel(s)) + tail;
    else if (itemSel(s) || partSel(s)) html = kindBar(s, tail);
    else if (st.edSel === 'dg') html = `<span class="ui-name">Diagram</span>` + uiBtn('dgfit', 'Fit to slide') + uiBtn('dgsmall', '−', 'Smaller') + uiBtn('dgbig', '＋', 'Larger') + uiBtn('lb', 'Edit in Linkboard') + tail;
  }
  UI.select(key, html, root => {
    quick?.bind(root);
    if (partSel(s)) kindOf(s).bind?.(root, s, partSel(s)); else if (itemSel(s)) ITEMS[itemSel(s).kind].bind?.(root, s, itemSel(s));
    const lab = root.querySelector('[data-link-label]'); if (lab) lab.onchange = () => mutate(() => { const l = s.c.diagram.links.find(x => 'l:' + x.id === st.edSel); if (l) l.label = l.kind = lab.value.trim(); });
    root.onclick = e => { const b = e.target.closest('[data-bar]'); if (b) slideBarAction(b.dataset.bar, b); };
  }, slideSelRect, slideSelAround);
}
const SLIDE_SHAPES = [['rounded', 'Rounded'], ['pill', 'Pill'], ['circle', 'Circle'], ['sticky', 'Note']];
const shapeGlyph = { rounded: 'border-radius:5px', pill: 'border-radius:12px', circle: 'border-radius:50%;width:22px', sticky: 'border-radius:1px;transform:rotate(-3deg)', group: 'border-style:dashed;border-radius:4px', bar: 'height:3px;background:currentColor' };
const glyph = k => `<i style="display:block;box-sizing:border-box;width:32px;height:21px;border:1.8px solid var(--accent-ink);${shapeGlyph[k] || ''}"></i>`;
function slideColour(at, cur, pick) {
  const p = UI.open(at, `<div class="ui-swatches">${Object.keys(PAL).map(c => `<button data-c="${c}" class="${c === cur ? 'on' : ''}" aria-label="${c}" style="--c:${PAL[c]}"><i></i></button>`).join('')}</div>`, { label: 'Colour' });
  if (p) p.onclick = e => { const b = e.target.closest('[data-c]'); if (b) { UI.close(); mutate(() => pick(b.dataset.c)); } };
}
function slideBarAction(k, at) {
  const s = slideOf(), dg = s?.c.diagram, id = st.edSel?.slice(2), b = dg?.boxes.find(x => 'b:' + x.id === st.edSel), l = dg?.links.find(x => 'l:' + x.id === st.edSel), im = st.edSel?.startsWith('i:') && imgById(s, id);
  if (!['details', 'more'].includes(k) && (itemSel(s) || partSel(s))) { kindAct(k, at, s); return; }
  switch (k) {
    case 'edit': st.view = 'scene'; st.edSel = null; render(); break;
    case 'from': present(s.id); break;
    case 'quest': addQuest(s.id); break;
    case 'star': mutate(() => { s.key = !s.key; }); break;
    case 'details': detailsOpen() ? (ls.set('sidequest.pin', '0'), closeSlideProperties()) : openSlideProperties(); break;
    case 'more': { const r = at.getBoundingClientRect(), t = st.view === 'map' ? $(`#mcontent [data-card="${CSS.escape(st.sel)}"]`) : slideSelEl(); t?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left, clientY: r.bottom })); break; }
    case 'type': boxTypeStrip(at, { recent: ls.get('sidequest.types'), remember: list => ls.set('sidequest.types', list), box: slideSelRect,
      preview: v => previewShape(b, v), shapes: SLIDE_SHAPES.map(([i, n]) => ({ id: i, label: n, icon: glyph(i) })), current: { shape: b.shape || 'rounded', op: dg.logic?.nodes.find(n => n.id === b.id)?.logic.op },
      pickShape: v => { if (dg.logic?.nodes.some(n => n.id === b.id)) configureSlideBlock(s, b.id, null, true); mutate(() => { slideOf().c.diagram.boxes.find(x => x.id === b.id).shape = v; }); }, pickBlock: op => configureSlideBlock(s, b.id, blockConfig(op), true) }); break;
    case 'colour': slideColour(at, (b || l).color, c => { const d = slideOf().c.diagram, x = b ? d.boxes.find(y => y.id === b.id) : d.links.find(y => y.id === l.id); x.color = c; }); break;
    case 'connect': st.edConnect = b.id; toast('Now tap the box to connect to'); break;
    case 'route': openRouteEditor(at, s, b.id); break;
    case 'boxquest': questFromBox(s, b); break;
    case 'dash': mutate(() => { l.style = l.style === 'dashed' ? '' : 'dashed'; }); break;
    case 'flip': mutate(() => { [l.from, l.to] = [l.to, l.from]; }); break;
    case 'cut': openImageTool(s, im); break;
    case 'swapimg': pickImage(im.id); break;
    case 'fillimg': case 'dgfit': case 'dgsmall': case 'dgbig': runInspector({ fillimg: 'img-fit', dgfit: 'dg-fit', dgsmall: 'dg-shrink', dgbig: 'dg-grow' }[k]); break;
    case 'lb': editInLinkboard(s); break;
    case 'plotedit': editPlot(s, plotSel(s)); break;
    case 'plotdata': replaceData(s, plotSel(s)); break;
    case 'plotnew': PlotFolder.refresh(plotSources(plotSel(s)).map(x => x.d)); break;
    case 'plotfill': plotFill(s, plotSel(s)); break;
    case 'fx': openFormula(slideSelEl() || at, s, plotSel(s).data); break;
  }
}
/* Pointing at a shape in the strip shows it on the box, until something is picked. */
function previewShape(b, v) {
  const el = $(`#edbox [data-bid="${CSS.escape(b.id)}"]`); if (!el) return;
  el.className = el.className.replace(/\bsh-[\w-]+/g, '').trim() + ' sh-' + (v || b.shape || 'rounded');
}
function slideSelEl() { const k = st.edSel; return !k ? null : kindSelEl() ? kindSelEl() : k === 'dg' ? $('#edbox [data-dgframe]') : $(`#edbox [data-bid="${CSS.escape(k.slice(2))}"]`) || $(`#edbox [data-iid="${CSS.escape(k.slice(2))}"]`) || $(`#edbox [data-pid="${CSS.escape(k.slice(2))}"]`) || $(`#edbox [data-link="${CSS.escape(k.slice(2))}"]`); }
/* Actions that already exist in Details run from the shell without duplicating them. */
function runInspector(act, v) { const b = document.createElement('button'); b.dataset.act = act; if (v !== undefined) b.dataset.v = v; insp.append(b); b.click(); b.remove(); }
function questFromBox(s, b) { st.edSel = 'b:' + b.id; runInspector('quest-from-box'); }

/* ---- values changed on the slide. With a scenario chosen below the slide, edits go to that
   scenario; otherwise they set the drawing's own values. */
const activeScenario = g => (g?.scenarios || []).find(x => x.id && x.id === st.scenario?.[g.id]) || null;
function shownRun(g) { const run = Decisions.create(g), sc = activeScenario(g); if (sc) loadScenario(run, sc); return seedRun(run); }
function writeLive(s, id, patch, first) {
  const g = s.c.diagram.logic, sc = activeScenario(g), n = g.nodes.find(x => x.id === id); if (!n) return;
  if (first) remember();
  if (sc) {
    if ('value' in patch) sc.values = { ...sc.values, [id]: patch.value }; else sc.thresholds = { ...sc.thresholds, [id]: { ...sc.thresholds?.[id], ...patch } };
    setDeckScenarios(g.id, g.scenarios);
  } else { n.logic = { ...n.logic, ...patch }; n.logicOverride = n.logic; delete n.thresholdOverride; boxToValue(n); syncBlockModel(s); }
  changed(true); paintValues(s);
}
const cleanValue = (c, v, lim) => Decisions.fit(c.step, lim, v);
function mountLiveFields() {
  const s = slideOf(), g = s?.c.diagram?.logic; if (!g || VIEWER || st.lbPick || isPuzzle(s) || !['diagram', 'diagram-notes'].includes(s.template)) return;
  const run = shownRun(g);
  for (const n of g.nodes) {
    const el = $(`#edbox [data-bid="${CSS.escape(n.id)}"]`), c = n.logic; if (!el || el.offsetHeight < 60) continue;
    const fixed = isThreshold(c, run.inputs.get(n.id).length), unit = run.nodes.get(run.inputs.get(n.id)[0])?.logic.unit || '';
    if (!fixed && !['slider', 'number', 'switch'].includes(c.op) && !(c.op === 'choice' && run.follows(n.id) === null && !run.errors.has(n.id))) continue;
    el.classList.add('has-live'); el.querySelector('.ds')?.remove();
    const f = document.createElement('div'); f.className = 'ie'; f.dataset.live = n.id;
    f.innerHTML = fixed ? `<span class="ie-t"></span><input type="number" step="any" data-k="limit" aria-label="${esc(n.name)} limit"><small>${esc(unit)}</small><b></b>`
      : c.op === 'choice' ? `<select data-k="pick" aria-label="${esc(n.name)}">${rowOptions(run, n.id)}</select>`
      : c.op === 'slider' ? `<output></output><input type="range" data-k="value" min="${+c.min}" max="${+c.max}" step="${+c.step || 'any'}" aria-label="${esc(n.name)}">`
      : c.op === 'number' ? `<input type="number" data-k="value" min="${+c.min}" max="${+c.max}" step="any" aria-label="${esc(n.name)}"><small>${esc(c.unit || '')}</small>`
      : `<output></output><button type="button" role="switch" data-k="toggle" aria-label="${esc(n.name)}"></button>`;
    for (const ev of ['pointerdown', 'click', 'dblclick', 'keydown']) f.addEventListener(ev, e => {
      if (!e.target.matches('input,button,select')) return;
      e.stopPropagation();
      if (ev === 'pointerdown' && st.edSel !== 'b:' + n.id) { st.edSel = 'b:' + n.id; $$('#edbox .dbox.sel').forEach(x => x.classList.remove('sel')); el.classList.add('sel'); renderInspector(); }
      if (ev === 'keydown' && e.key === 'Enter') e.target.blur();
    });
    if (/^[£$€]$/.test(unit) || /^[£$€]$/.test(c.unit || '')) { const u = f.querySelector('small'); if (u) f.insertBefore(u, f.querySelector('input')); }
    const input = f.querySelector('[data-k]'); let open = false;
    const done = () => { open = false; changed(true); renderOutline(); };
    if (input.dataset.k === 'toggle') input.onclick = () => { writeLive(s, n.id, { value: !shownRun(g).values.get(n.id) }, true); done(); };
    else if (input.dataset.k === 'pick') input.onchange = () => { writeLive(s, n.id, { value: input.value }, true); done(); };
    else {
      input.oninput = () => { if (input.type !== 'range' || !Number.isFinite(input.valueAsNumber)) return; writeLive(s, n.id, { value: input.valueAsNumber }, !open); open = true; };
      input.onchange = () => { const v = input.valueAsNumber; if (!Number.isFinite(v)) { paintValues(s, true); return; } if (input.type !== 'range') writeLive(s, n.id, input.dataset.k === 'limit' ? { limit: v } : { value: cleanValue(c, v, shownRun(g).limits(n.id)) }, true); done(); };
    }
    el.append(f);
  }
  paintValues(s, true);
}
function paintValues(s, all) {
  paintTokens($('#edbox'));
  const g = s.c.diagram.logic; if (!g) return;
  const run = shownRun(g);
  for (const n of g.nodes) {
    const el = $(`#edbox [data-bid="${CSS.escape(n.id)}"]`), f = el?.querySelector('.ie'), c = run.nodes.get(n.id).logic, v = run.values.get(n.id); if (!el) continue;
    if (!f) { el.classList.add('is-live'); const d = el.querySelector('.ds'); if (d) d.textContent = blockSummary(run, n.id); continue; }
    const input = f.querySelector('input'), out = f.querySelector('output');
    if (input?.dataset.k === 'limit') { 
      /* A calculated input is not shown on its own box, so the total appears here. */
      const from = run.nodes.get(run.inputs.get(n.id)[0]), calc = from && Object.hasOwn(Decisions.groups.Maths, from.logic.op) && !run.errors.has(from.id);
      f.querySelector('.ie-t').textContent = (calc ? Decisions.format(run.values.get(from.id), from.logic.unit) + ' ' : '') + (c.test || '≥'); const r = f.querySelector('b'), bad = run.errors.has(n.id); r.textContent = run.errors.get(n.id) === Decisions.waiting ? 'After a roll' : bad ? 'No input' : v ? 'Pass' : 'Fail'; r.className = bad || !v ? 'no' : ''; }
    if (input?.dataset.k === 'value') paintLimits(run, n.id, input);
    if (input && (all || document.activeElement !== input)) { input.value = input.dataset.k === 'limit' ? c.limit ?? 0 : v; if (input.type === 'number') input.style.width = Math.max(3, input.value.length + 1.6) + 'ch'; }
    const pick = f.querySelector('select'); if (pick) pick.value = run.row(n.id)?.id ?? '';
    if (out) out.textContent = c.op === 'switch' ? (v ? 'On' : 'Off') : Decisions.format(v, c.unit);
    f.querySelector('[role=switch]')?.setAttribute('aria-checked', String(!!v));
  }
}
function slideQuick(s, id) {
  const g = structuredClone(s.c.diagram.logic), sc = activeScenario(g);
  if (sc) { const n = g.nodes.find(x => x.id === id); if (sc.values?.[id] !== undefined) n.logic.value = sc.values[id]; Object.assign(n.logic, sc.thresholds?.[id]); }
  const q = quickValue(g, id);
  return q && { html: q.html, bind: root => q.bind(root, l => { if (hasFace(l.op)) { configureSlideBlock(s, id, l, true); return; } writeLive(s, id, 'limit' in l && isThreshold(l, 1) ? { limit: l.limit, test: l.test } : { value: l.value }, true); paintValues(s, true); }) };
}

/* ---- around the slide: layout, theme and scenarios */
function placeAroundSlide() {
  const tools = $('#slidetools'), chips = $('#scenechips'), on = st.view === 'scene' && !VIEWER;
  tools.hidden = !on; if (!on) { chips.hidden = true; filmStrip(); return; }
  const s = slideOf(), r = $('#edhost').getBoundingClientRect(), g = s?.c.diagram?.logic; if (!s) return;
  tools.innerHTML = `<button class="tb" data-cmd="menu-layout" aria-haspopup="dialog">▦ ${esc(TEMPLATES.find(x => x[0] === s.template)?.[1] || 'Layout')} ▾</button><button class="tb" data-cmd="theme-menu" aria-haspopup="dialog">◐ Theme</button>${Phone.on ? '' : '<button class="tb" data-cmd="values" aria-haspopup="dialog">{ } Values</button>'}<button class="tb" data-cmd="menu-slide" aria-haspopup="menu" aria-label="More for this slide">⋯</button>`;
  tools.style.left = Math.max(8, r.left) + 'px'; tools.style.top = Math.max(64, r.top - 48) + 'px';
  const list = g?.nodes.length ? g.scenarios || [] : null; chips.hidden = !list; if (!list) { filmStrip(); return; }
  const cur = activeScenario(g); for (const x of list) x.id ??= scenarioUid();
  chips.innerHTML = `<button data-scene-set="" aria-pressed="${!cur}">Drawing values</button>${list.map(x => `<button data-scene-set="${esc(x.id)}" aria-pressed="${x === cur}">${s.c.decisionScenario === x.id ? '▶ ' : ''}${esc(x.name)}</button>`).join('')}<button data-scene-new title="Keep the current values as a new scenario">＋ Scenario</button>${cur ? '<button data-scene-edit>Edit…</button>' : ''}`;
  chips.style.left = Math.max(8, r.left) + 'px'; chips.style.maxWidth = Math.min(innerWidth - 16, Math.max(r.width, 340)) + 'px'; chips.style.top = r.bottom + 10 + 'px'; filmStrip();
}
$('#scenechips').addEventListener('click', e => {
  const b = e.target.closest('button'), s = slideOf(), g = s?.c.diagram?.logic; if (!b || !g) return;
  st.scenario ??= {};
  if (b.dataset.sceneSet !== undefined) { st.scenario[g.id] = b.dataset.sceneSet || null; if (b.dataset.sceneSet) scenarioPick.set(g.id, b.dataset.sceneSet); st.edSel = null; render(); }
  else if (b.hasAttribute('data-scene-new')) { const r = b.getBoundingClientRect(); floatInput({ x: r.left, y: r.top - 50 }, '', 'Scenario name', name => { name = name.trim(); if (!name) return;
    const run = shownRun(g), cur = activeScenario(g), item = { id: scenarioUid(), name, values: Object.fromEntries(run.settings), ...(cur?.thresholds ? { thresholds: clone(cur.thresholds) } : {}) };
    st.scenario[g.id] = item.id; scenarioPick.set(g.id, item.id); mutate(() => setDeckScenarios(g.id, [...(g.scenarios || []), item])); toast('Scenario added. Change values on the slide to set it up.'); }); }
  else { st.edSel = null; openSlideProperties('Live'); }
});

/* ---- pickers and menus */
function layoutPicker(at, pick) {
  const s = slideOf(), p = UI.open(at, `<input class="ui-search" placeholder="Search layouts" aria-label="Search layouts" autocomplete="off"><div class="tpls layouts"></div>`, { width: 430, label: 'Slide layout' }); if (!p) return;
  const input = p.querySelector('input'), list = p.querySelector('.tpls');
  const paint = () => { const q = input.value.trim().toLowerCase(); list.innerHTML = TEMPLATES.filter(([k, l]) => k !== 'questions-old' && l.toLowerCase().includes(q)).map(([k, l]) => `<button class="tpl${!pick && s?.template === k ? ' on' : ''}" data-pick="${k}">${tplMini(k)}${l}</button>`).join('') || '<p class="ui-none">Nothing matches.</p>'; };
  input.oninput = paint; paint(); UI.place();
  list.onclick = e => { const b = e.target.closest('[data-pick]'); if (!b) return; UI.close(); pick ? pick(b.dataset.pick) : mutate(() => setTemplate(slideOf(), b.dataset.pick)); };
}
function themePicker(at) {
  const p = UI.open(at, `<h5>Theme</h5><div class="themes">${THEMES.map(([k, l]) => `<button data-theme-pick="${k}" class="${deck.theme === k ? 'on' : ''}"><span class="slide th-${k}"><i></i></span>${l}</button>`).join('')}</div><h5>Spacing on every slide</h5><div class="seg">${DENSITIES.map(([k, l]) => `<button data-density="${k}" class="${(deck.density || 'normal') === k ? 'on' : ''}">${l}</button>`).join('')}</div><button class="btn sm" data-brand style="margin:12px 4px 4px">Company look: logo, colours, footer ›</button>`, { width: 360, label: 'Theme' });
  if (p) p.onclick = e => { const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.themePick) { mutate(() => { deck.theme = b.dataset.themePick; }); p.querySelectorAll('[data-theme-pick]').forEach(x => x.classList.toggle('on', x === b)); }
    else if (b.dataset.density) { mutate(() => { deck.density = b.dataset.density; }); p.querySelectorAll('[data-density]').forEach(x => x.classList.toggle('on', x === b)); }
    else { UI.close(); setTimeout(() => themeMenu(at), 0); } };
}
function slideInsert(at) {
  const el = document.createElement('div'); let all = false;
  el.innerHTML = '<input class="ui-search" data-focus placeholder="Search boxes, logic and media" aria-label="Search boxes, logic and media" autocomplete="off"><div></div>'; const input = el.firstElementChild, list = el.lastElementChild;
  const things = [['box', glyph('rounded'), 'Box'], ['group', glyph('group'), 'Group'], ['bar', glyph('bar'), 'Bus line'], ['image', '<b>▣</b>', 'Picture'], ['chart', '<b>▥</b>', 'Plot from data'], ['plotline', '<b>◫</b>', 'Plot from Plotline'], ['drawing', '<b>⌗</b>', 'Linkboard drawing'], ['prev', '<b>⧉</b>', 'Diagram from slide before'], ['formula', '<b><i>f</i>(x)</b>', 'Formula plot with sliders'], ['eq', '<b>∑</b>', 'Equation'], ['req', '<b>✓</b>', 'Requirement'], ['plan', '<b>⌂</b>', 'Floor plan'], ['layers', '<b>◨</b>', 'Layers to switch'], ['pullout', '<b>ⓘ</b>', 'Pull-out info']];
  const paint = () => { const q = input.value.trim().toLowerCase(), hit = things.filter(t => t[2].toLowerCase().includes(q)); list.innerHTML = (hit.length ? `<h5>Slide</h5><div class="ui-grid">${hit.map(([k, i, l]) => `<button data-add="${k}">${i}${l}</button>`).join('')}</div>` : '') + blockGrid(q, '', all) || '<p class="ui-none">Nothing matches.</p>'; };
  input.oninput = paint; paint();
  el.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.hasAttribute('data-all-blocks')) { all = true; paint(); return; } UI.close();
    if (b.dataset.block) { addSlideBlock(b.dataset.block); return; }
    const fn = ({ box: () => addBox(), group: () => addBox('group'), bar: () => addBox('bar'), image: () => pickImage(), chart: () => command('ed-chart'), plotline: () => plotlinePicker(at), drawing: () => importMenu(at), prev: () => command('ed-copy-prev'), formula: addFormulaPlot, eq: addEquation, req: () => addReq(at), plan: () => planPicker(at), layers: () => openLayers(at), pullout: () => { st.edSel = null; openSlideProperties('Notes'); insp.querySelector('[data-pull-edit="-1"]')?.click(); } })[b.dataset.add]; if (fn) setTimeout(fn, 0); };
  UI.open(at, el, { width: 392, label: 'Insert' });
}
function notesPop(at) {
  const s = slideOf(); if (!s) return;
  const p = UI.open(at, `<textarea class="ui-search" data-focus rows="5" placeholder="Only you see these, in the presenter view" aria-label="Speaker notes">${esc(s.c.notes || '')}</textarea>`, { width: 440, label: 'Speaker notes' }); if (!p) return;
  const t = p.querySelector('textarea'); let first = true; t.oninput = () => { if (first) remember(); first = false; s.c.notes = t.value; changed(true); };
}
const SLIDE_COMMANDS = [['Insert on this slide', 'insert', 'Slide'], ['Add a plot from a CSV, Excel or pasted data', 'ed-chart', 'Slide'], ['Add a plot from Plotline', 'ed-plotline', 'Slide'], ['Change the layout', 'menu-layout', 'Slide'], ['Add an equation', 'ed-eq', 'Slide'], ['Add a curve from a formula', 'ed-formula', 'Slide'], ['Add a floor plan from Floorplan', 'ed-plan', 'Slide'], ['Layers to switch while presenting', 'ed-layers', 'Slide'], ['Requirements', 'ed-reqs', 'Presentation'], ['Theme, spacing and company look', 'theme-menu', 'Slide'], ['Speaker notes', 'notes', 'Slide'], ['Values shared by every slide', 'values', 'Slide'], ['Hide or show this slide', 'hide-slide', 'Slide'], ['Transition and timing of this slide', 'slide-path', 'Slide'], ['Edit this diagram in Linkboard', 'ed-lb', 'Slide'], ['Preview the transition', 'ed-preview', 'Slide'],
  ['Add a slide', 'add-after', 'Map'], ['Add a side quest', 'add-quest', 'Map'], ['Tidy the map', 'layout', 'Map'], ['See the whole map', 'overview', 'Map'], ['Map backdrop', 'deck-map', 'Presentation'],
  ['Open or create a presentation', 'library', 'Presentation'], ['Presentation settings', 'deck-settings', 'Presentation'], ['Timing and rehearsal', 'deck-timing', 'Presentation'], ['Rehearse', 'rehearse', 'Present'], ['Audience window', 'audience-window', 'Present'], ['Share or export', 'export-menu', 'Share'], ['Light or dark app', 'app-theme', 'Presentation'], ['Keyboard shortcuts', 'keys', 'Presentation'], ['Undo', 'undo', ''], ['Redo', 'redo', '']];
function shellCommand(cmd, el) {
  const s = slideOf();
  switch (cmd) {
    case 'find': UI.finder($(Phone.on ? '#titlebar' : '[data-cmd=find]'), 'Find a slide or command', q => {
      const slides = deck.scenes.filter(x => (sceneName(x) + ' ' + (x.c.notes || '')).toLowerCase().includes(q)).map(x => ({ label: sceneName(x), kind: 'Slide ' + slideNum(x), fn: () => { st.sel = x.id; st.edSel = null; render(); if (st.view === 'map') centreOn(x); } }));
      const cmds = VIEWER ? [] : SLIDE_COMMANDS.filter(c => c[0].toLowerCase().includes(q)).map(([label, c, kind]) => ({ label, kind, fn: () => command(c, $('[data-cmd=find]')) }));
      return q ? [...slides, ...cmds] : [...slides.slice(0, 5), ...cmds]; }); return true;
    case 'insert': if (s) slideInsert(el); return true;
    case 'connect': st.edConnect = '?'; toast('Tap the first box, then the second'); return true;
    case 'notes': notesPop(el); return true;
    case 'ed-eq': if (s) addEquation(); return true;
    case 'ed-formula': if (s) addFormulaPlot(); return true;
    case 'ed-plan': if (s) planPicker(el); return true;
    case 'ed-layers': if (s) openLayers(el); return true;
    case 'ed-reqs': openReqs(el); return true;
    case 'values': openValues(el); return true;
    case 'hide-slide': if (s) toggleHidden(s); return true;
    case 'menu-layout': layoutPicker(el); return true;
    case 'theme-menu': themePicker(el); return true;
    case 'menu-slide': openMenu(el, [{ label: 'Transition and timing', fn: () => { st.edSel = null; openSlideProperties('Path'); } }, { label: 'Side quests and paths', fn: () => { st.edSel = null; openSlideProperties('Path'); } }, { label: 'Preview the transition', fn: () => previewInto(s) }, { label: 'Edit in Linkboard', fn: () => editInLinkboard(s) }, { sep: true }, ...(Phone.on ? [{ label: 'Values', d: 'shared by every slide', fn: () => openValues(el) }] : []), { label: 'Buttons and values here', fn: () => { st.edSel = null; openSlideProperties('Live'); } }, hideItem(s), { sep: true }, { label: 'Duplicate slide', fn: () => dupScene(s) }, { label: 'Delete slide', fn: () => deleteScene(s.id) }, { sep: true }, { label: 'All slide details', fn: () => { st.edSel = null; render(); openSlideProperties(); } }]); return true;
    case 'slide-path': st.edSel = null; openSlideProperties('Path'); return true;
    case 'menu-file': openMenu(el, [...(Phone.on ? [{ label: 'Find a slide or command', fn: () => shellCommand('find') }, { label: 'Share', d: '›', fn: () => command('export-menu', el) }, { label: 'More ways to present', d: '›', fn: () => shellCommand('menu-present', el) }, { sep: true }] : []), { label: 'Open or create…', fn: openLibrary }, ...Places.menu(), ...(Places.on ? [{ sep: true }] : []), { label: 'Presentation settings', fn: () => command('deck-settings') }, { label: 'Timing and rehearsal', fn: () => command('deck-timing') }, { label: 'Map backdrop', fn: () => command('deck-map') }, { sep: true }, { label: 'Attachments and storage', fn: showAssets }, { label: 'Recovery copies', fn: () => recoverCopies('deck', loadDeck) }, { label: 'Light or dark app', fn: () => command('app-theme') }]); return true;
    case 'deck-settings': case 'deck-timing': case 'deck-map': st.view = 'map'; st.sel = null; render(); requestAnimationFrame(fitMap); openSlideProperties({ 'deck-settings': 'Presentation', 'deck-timing': 'Timing', 'deck-map': 'Map' }[cmd]); return true;
    case 'menu-present': openMenu(el, [{ label: 'From this slide', d: 'P', fn: () => present(s?.id || firstSlide()) }, { label: 'From the start', d: 'Shift+P', fn: () => present(firstSlide()) }, { label: 'Rehearse with a timer', d: 'R', fn: () => rehearse(firstSlide()) }, { label: 'Audience window', d: 'W', fn: () => presenterCmd('audience') }, ...Twin.menu()]); return true;
    case 'strip': ls.set('sidequest.strip', stripOn() ? '0' : '1'); syncShell(); renderEditor(); return true;
    case 'overview': fitMap(true); return true;
    case 'keys': document.dispatchEvent(new KeyboardEvent('keydown', { key: '?', bubbles: true })); return true;
  }
  return false;
}
const stripOn = () => ls.get('sidequest.strip') !== '0';
function syncShell() {
  const scene = st.view === 'scene', strip = scene && stripOn() && innerWidth > 760;
  $('#app').classList.toggle('strip-on', strip); $('#app').classList.toggle('on-map', !scene); sizeStrip();
  if (Phone.pinned && !VIEWER) $('#right').classList.add('drawer-open');
}
const centreOn = s => onShownMap(() => centreCard(s));
function centreCard(s) { const r = mapEl.getBoundingClientRect(), k = Math.max(st.mt.k, .7); st.mt = { k, x: r.width / 2 - (s.x + CW / 2) * k, y: r.height / 2 - (s.y + CH / 2) * k }; applyMapT(); renderBar(); }
addEventListener('resize', () => requestAnimationFrame(() => { syncShell(); renderBar(); placeAroundSlide(); }));
document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !PR.on) { e.preventDefault(); shellCommand('find'); } if (e.key === 'Escape') st.edConnect = null; });
