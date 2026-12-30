/* ------------------------------------------------------------------ one talk on a tablet and a laptop
   Once the two are connected (shared/pair.js), presenting is the ordinary Present, on either: the other one joins. The
   laptop then shows the slides and the tablet the presenter's view, and either can be used: whichever was touched last
   leads. Both run the whole presentation, so only what changes goes across, and each can carry on alone. The laptop can
   turn the tablet's control off at any time.
   See TWIN in init.js for what each device is doing, and docs/TWO-DEVICES.md for the rules. */
const Twin = (() => {
  let calling = null /* { mark, … }: the other was asked to join */, want = null /* what this one was asked to show, and does not have yet */, flow = null;
  let before = null, showing = null, moved = 0, myAgo = 0, heardAt = 0, quitting = false, owe = false, passing = false, screens = [], staged = false, unseen = false;
  const seen0 = () => { const r = $('#map').getBoundingClientRect(), { x, y, k } = st.mt; return { x: (r.width / 2 - x) / k, y: (r.height / 2 - y) / k, w: r.width / k, h: r.height / k }; };
  const V = Places.versions, stage = window.desktop?.stage, nap = ms => new Promise(r => setTimeout(r, ms)), OFF = 'Tablet control is turned off on the laptop, so this shows only here';
  const P = makePair({
    page: 'sidequest', off: AUDIENCE || VIEWER || !!EMB, chip(el) { el.classList.add('tb'); $('#actions').insertBefore(el, $('#actions [data-cmd=present-start]')); },
    presenting: () => PR.on, taken: () => PR.on || !!want || !!calling, passing: on => { passing = on; },
    at: () => ({ sel: st.sel, view: st.view, mt: { ...st.mt }, see: st.view === 'map' ? seen0() : null }),
    to(at, exact) { if (S(at?.sel)) st.sel = at.sel; if (at?.view) st.view = at.view; if (exact) st.mt = { ...at.mt }; else if (at?.see) { const r = $('#map').getBoundingClientRect(), k = clamp(Math.min(r.width / at.see.w, r.height / at.see.h), .05, 4); if (r.width) st.mt = { k, x: r.width / 2 - at.see.x * k, y: r.height / 2 - at.see.y * k }; } render(); },
    async begin() { screens = await stage?.screens().catch(() => []) || []; if (!screens.some(s => s.id === P.kept.screen)) delete P.kept.screen; },
    hello() { myAgo = TWIN.peek ? 1e9 : Math.round(performance.now() - moved); return { owe, busy: PR.on, show: TWIN.on && PR.on ? { mark: showing.mark, ago: myAgo } : null }; },
    up(m, gone) {
      if (m.page !== 'sidequest') { if (TWIN.on && PR.on) part(); else if (PR.on && tablet && P.control) call(); return; } owe = false; const here = TWIN.on && PR.on; if (here && m.owe) quit();
      else if (here && m.show?.mark === showing.mark) { fresh(); if (TWIN.peek) { roles({ lead: true, sim: true }); put(null, { t: 'peek', on: true }); } else { roles({ lead: myAgo < m.show.ago || myAgo === m.show.ago && tablet, sim: tablet }); snapshot(); } if (gone && tablet) toast('The laptop is back'); }
      else { if (here) part(); if (PR.on && (tablet || !m.busy)) call(); }
    },
    fell() { want = calling = flow = null; },
    down(was) { if (was && TWIN.on) { fresh(); roles({ lead: true, sim: true }); if (!tablet) { for (const r of decisionSession.runs.values()) r.alone(); stepDecisions(); } else toast('The laptop is out of reach. Carry on: it catches up when it is back'); } peekBar(); },
    message(m) {
      if (!TWIN.on || !PR.on) return; m = even(m); if (TWIN.peek) return track(m); if (TWIN.apart && m.t === 'black') return follow(m);
      if (m.t === 'values' || m.t === 'decision') { if (!TWIN.sim) heardValues(m); return; } if (m.t === 'set' || m.t === 'act') { if (!TWIN.sim) return; if (m.t === 'set') heardInputs(m); else { const r = decisionSession.runs.get(m.id); if (r && ['fire', 'clear'].includes(m.k)) { r[m.k](...m.a); stepDecisions(); } } return; }
      if (TWIN.lead) { if (!TWIN.apart) { clearTimeout(restate); restate = setTimeout(snapshot, 300); } return; } heardAt = performance.now(); inbox.push(m); drain();
    },
    H: {
      lead(m) { if (!TWIN.on || TWIN.peek) return; if (m.n > turn || m.n === turn && TWIN.screen) { turn = m.n; heardAt = performance.now(); if (TWIN.lead) yieldTo(); } }, here: m => { if (TWIN.peek) track(m); else if (TWIN.on && PR.on) check(m); }, again: () => { if (TWIN.on) snapshot(); }, peek: heardPeek,
      start: m => asked(m), need: m => needed(m), showing: m => joined(m), stop() { want = null; if (TWIN.on) { quit(); toast(`The talk was ended on the ${other}`); } paint(); setTimeout(P.work); },
      cannot(m) { calling = null; if (m.why === 'off') P.setControl(false); if (tablet) toast(m.why === 'off' ? OFF : 'The laptop is showing something else'); paint(); }, control: m => heardControl(m)
    },
    arrived(mark, d) { if (want?.mark === mark) { flow = null; hold(mark, norm(d)); show(want, P.held.get(mark).d); } }, progress(n, of) { if (want) { flow = n >= of ? null : { n, of }; P.gauge(); } },
    end() { if (TWIN.on) part(); want = calling = flow = null; }, ended() { if (PR.panel && PR.on) renderPanel(); },
    /* ---- its part of what is shown */
    state(peer, lostAt) {
      if (!peer) return TWIN.on ? ['wait', `${tablet ? 'Laptop' : 'Tablet'} out of reach`] : null; if (!peer.ok) return null; if (!P.control) return ['', 'Tablet control off']; if (TWIN.on) return [TWIN.peek ? 'wait' : 'good', PR.on && tablet ? (TWIN.peek ? 'Only you see this' : 'Showing on ' + peer.name) : peer.name];
      if (PR.on) { if (flow) return ['wait', `Sending the slides, ${pct(flow)}`]; if (calling?.slow) return ['bad', `Not on the ${other}`, ['supply', 'Send, ' + P.time(P.secs(calling.size))]]; return calling ? ['wait', `Starting the ${other}`] : ['', `Only shown here`, ['call', `Show on the ${other}`]]; }
      return want ? ['wait', flow ? `Getting the slides, ${pct(flow)}` : 'Getting the slides'] : null;
    },
    row: e => e.kind === 'deck' ? `<button type="button" data-act="present" data-key="${esc(e.key)}">Present</button>` : '',
    example: B => deck.demo && !TWIN.guest ? `<li class="open"><i class="tw-dot good"></i><div><b>${esc(deck.title)}</b><small>Example, open here. It is sent when you present it</small></div>${PR.on ? '' : `<div class="tw-do">${B('presentopen', 'Present')}</div>`}</li>` : '',
    top: B => P.control ? '' : `<p class="tw-off">Tablet control is turned off${tablet ? ' on the laptop' : ''}. ${tablet ? 'Slides you present here do not show there.' : B('control', 'Turn it on')}</p>`,
    foot: () => !tablet && screens.length > 1 ? `<label>Slides on <select data-screen>${screens.map(s => `<option value="${s.id}"${s.id === (P.kept.screen ?? screens.find(x => x.here)?.id) ? ' selected' : ''}>${esc(s.label)}</option>`).join('')}</select></label>` : '',
    pick(el) { if (el.matches('[data-screen]')) { P.kept.screen = +el.value; P.keep(); } },
    press(act, id, dlg) { if (act === 'control') setControl(!P.control); else if (act === 'present' || act === 'presentopen') { if (id && deck.id !== id && !openDeck(LIB.load(id))) return; dlg.close(); present(firstSlide()); } },
    painted: chips
  });
  if (!P.role) return { pair: P, menu: () => [], more: () => [] };
  const { tablet, other, link, paint } = P, kept = P.kept, pct = f => Math.round(100 * f.n / (f.of || 1)) + '%', norm = d => normalize(clone(d)), markOf = d => V.markOf(norm(d)), own = w => w.demo ? null : LIB.load(w.id), markNow = () => markOf(deck), hold = (mark, d) => P.hold(mark, 'deck', d);

  /* ================================================================ while presenting
     ---- what goes out: in order, except that only the latest of anything that is a state is worth sending */
  let q = [], pumping = false, turn = 0, known = null /* the inputs as the other device has them */, setN = 0, gotN = 0, restate = 0, padHad = null; const seen = new Map(), later = new Map(), mineN = new Map();
  const odd = (_, v) => v instanceof Map ? { $m: [...v] } : v instanceof Set ? { $s: [...v] } : typeof v === 'number' && !Number.isFinite(v) ? { $n: String(v) } : v;
  const even = v => { if (!v || typeof v !== 'object') return v; if ('$m' in v) return new Map(even(v.$m)); if ('$s' in v) return new Set(even(v.$s)); if ('$n' in v) return Number(v.$n); for (const k of Object.keys(v)) v[k] = even(v[k]); return v; };
  const KEY = { live: m => m.scrollOnly ? 'scroll' : 'live', plot: m => 'plot:' + m.k, kind: m => 'kind:' + m.sid, dv: m => 'dv:' + m.sid, pz: m => 'pz:' + m.sid, wipe: m => 'wipe:' + m.sid, cam: m => 'cam:' + m.k, board: m => 'board:' + m.sid, hl: () => 'hl', tv: m => m.op === 'cam' ? 'tv' : null };
  const round = p => p.map((x, i) => +(x || 0).toFixed(i === 2 ? 2 : 4));
  function put(k, m) { if (k) for (let i = q.length - 1; i >= 0 && q[i].k; i--) if (q[i].k === k) { q[i].m = m; return pump(); } q.push({ k, m }); pump(); }
  async function pump() {
    if (pumping) return; pumping = true;
    try {
      while (q.length && link.on) {
        const now = performance.now(), i = q.findIndex(x => !(later.get(x.k) > now)); if (i < 0) { await nap(30); continue; } const [{ k, m }] = q.splice(i, 1), text = JSON.stringify(pack(m), odd);
        if (k) { if (seen.get(k) === text) continue; seen.set(k, text); if (/^(values|decision)/.test(k) && text.length > 1500) later.set(k, now + text.length / 40); /* a long graph must not hold up the slides */ } await link.write(text);
      }
    } finally { pumping = false; }
  }
  /* The scratchpad grows with every point drawn, so only what is new goes. */
  const padNow = () => live.pad.map(m => ({ m, n: m.points.length, s: m.type === 'pen' ? '' : JSON.stringify(m) }));
  function pack(m) {
    if (m.t !== 'live' || m.scrollOnly) return m; if (m.ink) return { ...m, ink: { ...m.ink, ...(m.ink.pts && { pts: m.ink.pts.map(round) }), ...(m.ink.laser && { laser: round(m.ink.laser) }) } };
    const had = padHad || [], now = padNow(); let k = 0; while (k < had.length && k < now.length && had[k].m === now[k].m && had[k].n === now[k].n && had[k].s === now[k].s) k++;
    const more = had[k] && now[k] && had[k].m === now[k].m && now[k].m.type === 'pen' && now[k].n > had[k].n ? now[k].m.points.slice(had[k].n) : null; padHad = now; const { pad, ...rest } = m;
    return { ...rest, pad: { had: had.length, k, more, add: live.pad.slice(more ? k + 1 : k) } };
  }
  function unpack(p) { if (p.had && p.had !== live.pad.length) { link.send({ t: 'again' }); return live.pad.slice(); } const out = live.pad.slice(0, p.k); if (p.more && live.pad[p.k]) out.push({ ...live.pad[p.k], points: [...live.pad[p.k].points, ...p.more] }); return [...out, ...p.add]; }

  TWIN.out = m => {
    if (m.t === 'deck') { if (link.on && !PR.on && !passing) P.soon(700); return; } if (!TWIN.on || !link.on || ['state', 'show', 'hello', 'bye', 'progress'].includes(m.t)) return;
    if (TWIN.peek) { if (m.t === 'black') put(null, m); return; } if (m.t === 'values' || m.t === 'decision') { if (TWIN.sim) put(m.t === 'values' ? 'values' : 'decision:' + m.id, { ...m, n: gotN }); return; } if (!TWIN.lead) return;
    if (m.ink?.laser) return put('laser', m); if (m.ink?.pts) { const last = q.at(-1)?.m.ink; if (last?.pts && !last.end && !m.ink.start) { last.pts = [...last.pts, ...m.ink.pts]; last.end = m.ink.end; return; } } put(m.ink ? null : KEY[m.t]?.(m), m);
  };
  /* ---- whoever is touched leads. The other one hears it, and stops sending. */
  TWIN.touch = () => { if (!TWIN.on || TWIN.peek) return; moved = performance.now(); if (TWIN.lead) return; TWIN.lead = true; seen.clear(); if (link.on) link.send({ t: 'lead', n: ++turn }); if (inbox.length) { inbox = []; clearTimeout(restate); restate = setTimeout(snapshot, 300); } /* what was still to be followed is overtaken */ };
  const yieldTo = () => { TWIN.lead = false; seen.clear(); if (document.activeElement?.tagName === 'IFRAME') document.activeElement.blur(); };
  for (const ev of ['pointerdown', 'wheel', 'keydown']) addEventListener(ev, e => { if (TWIN.on && PR.on && !e.target.closest?.('dialog,[data-tw]')) TWIN.touch(); }, { capture: true, passive: true });
  /* A pen that only hovers leads too, for its laser dot, but never against somebody who is using the other device. */
  addEventListener('pointermove', e => { if (TWIN.on && !TWIN.lead && PR.on && e.pointerType === 'pen' && performance.now() - heardAt > 2500) TWIN.touch(); }, { capture: true, passive: true });

  /* ---- values are worked out on one device. The other sends each thing that was set on it, and which button was
     pressed. An answer can be older than the last change made here; it does not undo that change. */
  const sameAs = (a, b) => Object.is(a, b) || typeof a === 'object' && JSON.stringify(a) === JSON.stringify(b), key = (...a) => a.join('\n');
  function inputs() { const m = new Map(); for (const [id, v] of VAL.set) m.set(key('v', id), v); for (const [id, r] of decisionSession.runs) { for (const [k, v] of r.settings) m.set(key('s', id, k), v); m.set(key('o', id), JSON.stringify([...r.overrides])); m.set(key('c', id), r.scenario ?? null); } return m; }
  TWIN.act = (id, k, a) => { TWIN.touch(); if (link.on) put(null, { t: 'act', id, k, a }); };
  TWIN.settings = all => {
    if (!link.on) return; const now = inputs(), d = []; if (!known) { known = now; return; } for (const [k, v] of now) if (!known.has(k) || !sameAs(known.get(k), v)) d.push([k, v]); for (const k of known.keys()) if (!now.has(k)) d.push([k]);
    known = now; if (!d.length && !all) return; setN++; for (const [k] of d) mineN.set(k, setN); put(null, { t: 'set', n: setN, d, ...(all && { all }) });
  };
  function heardValues(m) {
    TWIN.settings(); const newer = (...a) => mineN.get(key(...a)) > (m.n || 0);
    if (m.t === 'values') {
      const set = new Map(m.set); for (const id of new Set([...set.keys(), ...VAL.set.keys()])) if (newer('v', id)) VAL.set.has(id) ? set.set(id, VAL.set.get(id)) : set.delete(id); receiveValues({ ...m, set });
      for (const [id, r] of decisionSession.runs) for (const n of linkedNodes(r)) if (VALUE_INPUTS[n.logic.op] && !newer('s', id, n.id)) putSetting(r, n.id, valueNow(valueById(n.logic.shared)));
    } else {
      const r = decisionSession.runs.get(m.id); if (!r) return; const set = new Map(m.settings), vals = new Map(m.values); for (const [k, v] of r.settings) if (newer('s', m.id, k)) { set.set(k, v); if (vals.has(k)) vals.set(k, v); }
      receiveDecisions({ ...m, settings: set, values: vals, thresholds: newer('o', m.id) ? [...r.overrides] : m.thresholds, scenario: newer('c', m.id) ? r.scenario ?? null : m.scenario });
    } known = inputs();
  }
  function heardInputs(m) {
    gotN = m.n; if (m.all) { /* everything as it is there: what is not in it is not set */ const has = new Set(m.d.map(x => x[0])); for (const id of [...VAL.set.keys()]) if (!has.has(key('v', id))) VAL.set.delete(id); for (const [id, r] of decisionSession.runs) for (const k of [...r.settings.keys()]) if (!has.has(key('s', id, k))) r.settings.delete(k); } const all = m.d.map(([k, ...v]) => [...k.split('\n'), v]), runs = decisionSession.runs, freed = (r, id) => { for (const n of linkedNodes(r)) if (n.logic.shared === id) r.agreed?.delete(n.id); };
    for (const [t, id, ...x] of all) { const v = x.at(-1)[0], r = t !== 'v' && runs.get(id); if (!r) continue; if (t === 'c') { r.scenario = v; holdShared(r, (r.graph.scenarios || []).find(s => s.id === v)?.values); } else if (t === 'o') { r.clearThresholds(); for (const [k, p] of JSON.parse(v)) r.setThreshold(k, p); } else r.settings.set(x[0], v); }
    for (const [t, id, v] of all) if (t === 'v') { v.length ? VAL.set.set(id, v[0]) : VAL.set.delete(id); for (const r of runs.values()) freed(r, id); } stepDecisions();
  }

  /* ---- what comes in: applied in order, each once the last movement has ended */
  let inbox = [], draining = false, missed = 0;
  async function drain() { if (draining) return; draining = true; try { while (inbox.length) { if ((PR.busy || TV.busy) && !(inbox[0].t === 'tv' && inbox[0].op === 'cam')) { await nap(25); continue; } const m = inbox.shift(); if (PR.on && TWIN.on) try { apply(m); } catch (e) { console.error(m.t, e); } } } finally { draining = false; } }
  function apply(m) {
    if (m.t === 'go') { if (m.to !== PR.id && S(m.to)) { go(m.to, m.how, null, m.focus, { tr: m.tr }); readAhead(S(m.to)); } return; } if (m.t === 'at') return place(m);
    if (m.t === 'live' && m.pad) { receiveLive({ ...m, pad: unpack(m.pad) }); padHad = padNow(); return; } follow(m);
  }
  /* The whole position at once: after joining, coming back, or getting out of step. */
  function place(m) {
    if (!S(m.id)) return; PR.hist = m.hist.filter(h => S(h.id)); if (TV.on && !m.tv) { closeTravel(); mountPlots(); }
    if (PR.shown !== m.id || TWIN.screen && PR.id !== m.id) { if (TV.on) closeTravel(); resetLive(); if (unseen) unseen = false; else logVisit(); PR.id = PR.shown = m.id; PR.built = null; PR.pin = PR.hl = null; showNow(); readAhead(S(m.id)); }
    if (m.b != null && PR.id === m.id && PR.buildStep !== m.b) { PR.buildStep = m.b; applyBuildState(); } if (m.tv && !TV.on) openTravel(true);
  }
  function snapshot() {
    clearTimeout(restate); if (!TWIN.on || TWIN.peek || !link.on || !PR.on) return; seen.clear(); padHad = null; const hidden = S(PR.id).hidden;
    if (TWIN.lead) put(null, { t: 'at', id: PR.shown, hist: PR.hist.filter(h => S(h.id) && !S(h.id).hidden).slice(-60), b: hidden ? null : PR.buildStep, tv: TV.on }); if (!TWIN.sim && TWIN.lead) { known = new Map(); TWIN.settings(true); } tellAll();
    if (TWIN.lead) { for (const f of pbox.querySelectorAll('iframe.step-view')) sendCam(f); const b = boardOn(); if (b) b.told = null; if (TV.on) tvSend(); }
  }
  setInterval(() => { if (TWIN.on && TWIN.lead && !TWIN.peek && link.on && PR.on && !PR.busy && !TV.busy && !q.length) link.send({ t: 'here', id: PR.shown, b: S(PR.id).hidden ? null : PR.buildStep, tv: TV.on }); }, 2000);
  function check(m) { if (TWIN.lead || PR.busy || TV.busy || inbox.length) { missed = 0; return; } const same = m.id === PR.shown && (m.b == null || PR.id !== m.id || m.b === PR.buildStep) && m.tv === TV.on; missed = same ? 0 : missed + 1; if (missed > 1) { missed = 0; link.send({ t: 'again' }); } }

  /* ---- one talk on both. The one where Present was pressed starts at once and calls the other, which answers when it
     has the slides on show: until then each is on its own. */
  const roles = o => Object.assign(TWIN, o), fresh = () => { q = []; inbox = []; seen.clear(); later.clear(); padHad = null; mineN.clear(); TWIN.apart = false; turn = setN = gotN = missed = 0; known = null; };
  const wide = () => innerWidth >= 1000 && innerWidth > innerHeight, together = lead => { fresh(); roles({ on: true, screen: !tablet, lead, sim: tablet, peek: false, look: false }); showing = { mark: markNow(), id: deck.id, title: deck.title }; document.body.classList.toggle('farscreen', !tablet); };
  const wear = d => { before ||= { deck, sel: st.sel, view: st.view }; deck = normalize(clone(d)); syncStubs(); reA(); };
  const quit = () => { quitting = true; try { exitPresent(); } finally { quitting = false; } };
  /* From here on this device is on its own again, with the slide it is on. */
  function part() { roles({ on: false, lead: true, sim: true, peek: false, look: false }); showing = null; fresh(); peekBar(); for (const r of decisionSession.runs.values()) r.alone(); stepDecisions(); applyBuildState(); }
  TWIN.starting = () => { if (tablet && !passing && P.on && P.control && wide()) PR.panel = true; };
  TWIN.began = () => { if (passing) return; moved = performance.now(); if (P.dialog?.open) P.dialog.close(); P.pause(); call(); paint(); };
  TWIN.full = () => { if (tablet || !stage || !P.on && !passing) return false; staged = true; stage.show(kept.screen ?? null).catch(() => {}); return true; };
  TWIN.leave = () => { if (!quitting && (TWIN.on || calling)) { if (link.on) link.send({ t: 'stop' }); else owe = TWIN.on; } calling = flow = null; TWIN.on = false; };
  TWIN.ended = () => {
    roles({ on: false, screen: false, lead: true, sim: true, guest: false, peek: false, look: false }); fresh(); peekBar(); showing = null; document.body.classList.remove('farscreen'); if (staged) { staged = false; stage.hide(); }
    if (before) { deck = before.deck; st.sel = before.sel; st.view = before.view; before = null; syncStubs(); reA(); } paint(); P.scan(); setTimeout(P.work);
  };
  async function call() {
    if (!PR.on || TWIN.on || !link.on || !P.on) return; if (!P.control) { if (tablet) toast(OFF); return; }
    flushDeck(); const d = norm(deck), mark = markOf(d), me = calling = { mark }; hold(mark, d); const a = deck.demo || TWIN.guest ? { updated: 0, rev: 0, clean: false, base: null } : P.about('deck', deck.id); a.files = await DeviceFiles.list('deck', d);
    if (calling !== me || !link.on) return; me.rev = a.clean ? a.rev : 0; link.send({ t: 'start', mark, id: deck.id, title: deck.title, demo: deck.demo || null, guest: TWIN.guest, at: PR.shown, ...a }); paint();
  }
  async function asked(m) {
    if (!P.control) return link.send({ t: 'cannot', why: 'off' }); const raced = !!calling; if (raced && tablet) return; /* both were started at once: the laptop joins the tablet */ calling = null; P.pause();
    if (PR.on && !TWIN.on && !raced) { if (markNow() !== m.mark) return link.send({ t: 'cannot', why: 'busy' }); together(false); link.send({ t: 'showing', mark: m.mark }); applyBuildState(); return paint(); }
    want = m; paint(); const mine0 = own(m); let d = P.held.get(m.mark)?.d, lacks = await DeviceFiles.lacks('deck', m.files); if (!d && mine0 && markOf(mine0) === m.mark) hold(m.mark, d = norm(mine0)); if (want !== m) return;
    if (m.rev && m.clean && m.files.reduce((a, [id, n]) => a + (lacks.includes(id) ? n : 0), 0) > 1e6) { const s = await V.get('deck', m.id, m.rev); if (want !== m) return; if (s && markOf(s) === m.mark) { hold(m.mark, d = norm(s)); lacks = await DeviceFiles.lacks('deck', m.files); if (want !== m) return; } }
    if (d && !lacks.length) return show(m, d); link.send({ t: 'need', mark: m.mark, lacks, keep: !m.demo && !m.guest && (!mine0 || P.newer({ ...P.about('deck', m.id), mark: markOf(mine0) }, m) === 'get') }); /* saved here only when nothing of its own is lost */
  }
  /* Something the other one lacks. A little goes by itself; more is for the person to decide, as the talk has started. */
  async function needed(m) {
    const me = calling; if (me?.mark !== m.mark) return; me.need = m; me.size = await DeviceFiles.weight('deck', P.held.get(m.mark).d, m.mark, m.lacks); if (me.size > 60000) await P.speed(); if (calling !== me) return;
    if (P.secs(me.size) < 20) return supply(); me.slow = true; if (tablet && !PR.panel) toastAct(`The laptop does not have these slides. Sending them takes ${P.time(P.secs(me.size))}`, 'Send them', supply); paint();
  }
  async function supply() {
    const me = calling; if (!me?.need || flow || !link.on) return; me.slow = false; flow = { n: 0, of: me.size }; paint();
    try { await DeviceFiles.send(P.btPipe, P.held.get(me.mark).d, { kind: 'deck', mark: me.mark, keep: me.need.keep, title: deck.title, rev: me.rev }, me.need.lacks, (n, of) => { if (flow) { Object.assign(flow, { n, of }); P.gauge(); } }); } catch (e) { if (calling === me) { me.slow = true; if (tablet && link.on) toast(e.message); } } flow = null; paint();
  }
  /* Asked by the other one: its presentation goes on show here, and the one that was open is put back afterwards. */
  async function show(m, d) {
    if (PR.on) quit(); flushDeck(); if (!tablet) { staged = true; await stage?.show(kept.screen ?? null).catch(() => {}); } if (want !== m || !link.on) { if (staged && !PR.on) { staged = false; stage?.hide(); } return; }
    want = null; if (P.dialog?.open) P.dialog.close(); if (deck.id !== d.id || markNow() !== m.mark) { wear(d); TWIN.guest = true; } together(false); if (!tablet) { VAL.set.clear(); VAL.calc.clear(); PR.panel = false; } else PR.panel = wide();
    passing = true; try { present(S(m.at) && !S(m.at).hidden ? m.at : firstSlide()); } finally { passing = false; } if (!tablet) presentEl.classList.add('idle'); else addEventListener('pointerup', () => { if (PR.on && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {}); }, { capture: true, once: true }); /* needs a touch */
    readAhead(S(PR.id)); link.send({ t: 'showing', mark: m.mark }); paint();
  }
  /* The other one has the slides on show. It is brought to where this one is by now. */
  function joined(m) { if (!PR.on || calling?.mark !== m.mark) { if (!TWIN.on) link.send({ t: 'stop' }); return; } calling = null; together(true); moved = performance.now(); snapshot(); applyBuildState(); paint(); }
  function setControl(on) { P.setControl(on); link.send({ t: 'control', on, show: PR.on }); if (!on) { want = calling = flow = null; if (TWIN.on) part(); } else if (PR.on) call(); paint(); }
  function heardControl(m) { P.setControl(m.on); if (!m.on) { want = calling = flow = null; if (TWIN.on) { part(); toast('Tablet control was turned off on the laptop. This tablet goes on by itself'); } } else if (PR.on && !m.show) call(); paint(); }
  /* ================================================================ look first, then show
     With this on, going to another slide or to the map on the tablet is private: the laptop keeps what it shows until
     Show is pressed, and then gets the whole of what is here, zoom, points and values included. On the slide that is on
     show everything goes across as usual. Meanwhile the laptop is on its own, and can go on by itself.
     look  this is turned on     peek  the tablet is somewhere the laptop is not     apart  the same, seen from the laptop */
  let there = null, trail = [];
  const peekable = () => tablet && TWIN.on && PR.on;
  TWIN.going = () => {
    if (!peekable() || !TWIN.look || TWIN.peek) return; const pos = { id: PR.shown, b: PR.buildStep, tv: TV.on }; TWIN.touch(); there = pos; trail = PR.hist.slice(); logVisit(); TWIN.peek = true; clearTimeout(restate); put(null, { t: 'peek', on: true }); peekBar(); P.gauge();
  };
  /* What the laptop does meanwhile. Its times are the ones that count. */
  function track(m) {
    const was = there.id; if (m.t === 'go') { if (m.how === 'back') trail.pop(); else trail.push({ id: was, tr: m.tr }); there = { id: m.to, b: 0, tv: false }; } else if (m.t === 'at' || m.t === 'here') there = { id: m.id, b: m.b, tv: m.tv }; else if (m.t === 'build') there.b = m.n; else if (m.t === 'tv' && m.op !== 'cam') there = { id: m.op === 'dive' ? m.id : was, b: m.op === 'dive' ? 0 : there.b, tv: m.op === 'open' }; else return;
    if (there.id !== was) logVisit(was, true); peekBar();
  }
  function share() {
    if (!TWIN.peek || S(PR.id).hidden || PR.busy || TV.busy) return; logVisit(there.id, true); if (there.id !== PR.id) PR.hist = [...trail, { id: there.id, tr: { kind: 'fade' } }]; TWIN.peek = false; moved = performance.now(); roles({ lead: true, sim: true }); syncBack();
    if (link.on) { put(null, { t: 'peek', on: false, n: ++turn }); snapshot(); } peekBar(); P.gauge();
  }
  function rejoin() { if (!TWIN.peek || PR.busy || TV.busy) return; logVisit(there.id, true); unseen = there.id !== PR.shown; TWIN.peek = false; inbox = []; if (!link.on) { place({ ...there, hist: trail }); } else { roles({ lead: false, sim: true }); put(null, { t: 'peek', on: false, back: true }); } peekBar(); P.gauge(); }
  function setLook(on) { if (!peekable()) return; TWIN.look = on; if (!on && TWIN.peek) rejoin(); peekBar(); rowWas = ''; P.gauge(); }
  function heardPeek(m) {
    if (!TWIN.on || tablet) return; if (m.on) { TWIN.apart = true; roles({ lead: true, sim: true }); for (const r of decisionSession.runs.values()) r.alone(); stepDecisions(); return; }
    TWIN.apart = false; known = null; mineN.clear(); q = []; seen.clear(); roles({ lead: !!m.back, sim: false }); if (m.back) snapshot(); else { turn = m.n; heardAt = performance.now(); inbox = []; }
  }
  let bar = null;
  function peekBar() {
    if (!tablet) return; const on = TWIN.on && TWIN.peek && PR.on; presentEl.classList.toggle('peeking', on); if (!bar) { bar = document.createElement('div'); bar.id = 'peekbar'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Only you see this slide'); presentEl.append(bar); }
    bar.hidden = !on; if (!on) { bar.dataset.h = ''; return; } const s = S(there.id), hidden = S(PR.id).hidden, h = [there.id, there.tv, hidden, link.on].join(); if (bar.dataset.h === h) return; bar.dataset.h = h;
    bar.innerHTML = `<button type="button" class="pk-there" data-tw="rejoin" title="Go back to it"><span class="pk-th">${thumb(s, 96)}</span><span><small>On the laptop</small><b>${there.tv ? 'The map' : esc(sceneName(s))}</b></span></button><button type="button" class="pk-show" data-tw="share"${hidden ? ' disabled title="A hidden slide is never shown"' : ''}>${hidden ? 'Hidden slide' : 'Show this'}</button>`;
  }

  /* ================================================================ what is on the screen */
  let meet = null, rowWas = '';
  TWIN.row = () => { if (!tablet || !P.active) return ''; const b = P.stateNow()[2]; return `<div class="ps tw-row"><div>${P.spot()}</div>${b ? `<button type="button" data-tw="${b[0]}">${esc(b[1])}</button>` : TWIN.on ? `<button type="button" data-tw="look" aria-pressed="${!!TWIN.look}" title="Other slides stay private until you press Show">Look first</button>` : ''}</div>`; };
  /* The laptop's own bar: the way to turn the tablet off, always one click away. */
  function barNow() { const [c, text, b] = P.stateNow(); if (tablet) return [text, '', `<i class="tw-dot ${c}"></i>`]; const [act, face] = !P.control ? ['control', 'Turn on tablet'] : b && P.on ? b : ['control', 'Turn off tablet']; return [P.control ? 'The tablet can move the slides and draw. Turn that off if it gets in the way' : 'Let the tablet move the slides and draw again', act, `<i class="tw-dot ${c}"></i> ${esc(face)}`]; }
  function chips() {
    if (!meet) { meet = document.createElement('button'); meet.type = 'button'; meet.className = 'tw-meet'; $('#meetingBar .meetRow').insertBefore(meet, $('#moreMeeting')); }
    meet.hidden = !P.active || !tablet && !P.peer && !TWIN.on; const [tip, act, face] = barNow(); if (meet.dataset.h !== act + face) { meet.dataset.h = act + face; meet.dataset.tw = act || 'open'; meet.innerHTML = face; meet.title = tip; if (tablet) meet.setAttribute('aria-label', tip); }
    const row = $('#ppanel .tw-row'), now = TWIN.row(); if (PR.on && now !== rowWas) { rowWas = now; if (row) row.outerHTML = now; else if (PR.panel && now) renderPanel(); }
  }
  const PRESS = { open: () => P.openUp(), call: () => call(), supply: () => supply(), control: () => setControl(!P.control), look: () => setLook(!TWIN.look), share, rejoin };
  presentEl.addEventListener('click', e => { const b = e.target.closest('[data-tw]'); if (b) { e.stopPropagation(); PRESS[b.dataset.tw]?.(); } }, true);
  return {
    pair: P, menu: P.menu, open: P.openUp, link, control: setControl, look: setLook, share, rejoin,
    more: () => tablet ? [...(TWIN.on ? [{ label: 'Look first, then show', d: TWIN.look ? 'on' : '', fn: () => setLook(!TWIN.look) }] : []), { label: P.label(), fn: P.openUp }] : P.active && (P.peer || TWIN.on) ? [{ label: P.control ? 'Turn off tablet control' : 'Turn on tablet control', fn: () => setControl(!P.control) }] : [],
    get state() { return { ...P.state, calling, want, flow, showing, there, lead: TWIN.lead, on: TWIN.on, sim: TWIN.sim }; }
  };
})();
const Pair = Twin.pair;
