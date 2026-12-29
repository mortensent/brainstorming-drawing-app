/* ------------------------------------------------------------------ one talk on a tablet and a laptop
   The laptop shows the slides on its whole screen, the tablet is the presenter's view, and either can be used: whichever
   was touched last leads. Both run the whole presentation, so only what changes goes across, and each can carry on alone
   when the connection is away. See TWIN in init.js for what each device is doing, and docs/TWO-DEVICES.md for the rules.

   Before it starts, the tablet makes sure that both have the same version, and says what it is doing on both screens. */
const Twin = (() => {
  const role = AUDIENCE || VIEWER || EMB || window.parent !== window ? null : nativeApp && window.Capacitor.Plugins?.BluetoothLink ? 'tablet' : window.desktop?.tablet ? 'laptop' : null, tablet = role === 'tablet';
  if (!role) return { menu: () => [] };
  const read = k => { try { return JSON.parse(ls.get(k)) || {}; } catch { return {}; } }, kept = read('sidequest.twin'), keep = () => ls.set('sidequest.twin', JSON.stringify(kept));
  if (!tablet && !kept.device) kept.device = read('bluetooth-test').device; kept.base ||= {};
  const stage = window.desktop?.stage, port = linkPorts[role](), decks = new Map() /* the versions at hand, by fingerprint */, nap = ms => new Promise(r => setTimeout(r, ms));
  let started = false, active = false, peer = null, version = '', lostAt = 0, before = null, showing = null, moved = 0, myAgo = 0, heardAt = 0, quitting = false, owe = false, still = null, left = false, passing = false, screens = [], finished = false;
  (tablet ? window.Capacitor.Plugins.AppUpdates : window.desktop.updates)?.installed?.().then(r => { version = r.version; }, () => {});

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
    if (m.t === 'deck') { if (!PR.on && !passing) retalk(); return; } if (!TWIN.on || !link.on || ['state', 'show', 'hello', 'bye', 'progress'].includes(m.t)) return;
    if (m.t === 'values' || m.t === 'decision') { if (TWIN.sim) put(m.t === 'values' ? 'values' : 'decision:' + m.id, { ...m, n: gotN }); return; } if (!TWIN.lead) return;
    if (m.ink?.laser) return put('laser', m); if (m.ink?.pts) { const last = q.at(-1)?.m.ink; if (last?.pts && !last.end && !m.ink.start) { last.pts = [...last.pts, ...m.ink.pts]; last.end = m.ink.end; return; } } put(m.ink ? null : KEY[m.t]?.(m), m);
  };
  /* ---- whoever is touched leads. The other one hears it, and stops sending. */
  TWIN.touch = () => { if (!TWIN.on) return; moved = performance.now(); if (TWIN.lead) return; TWIN.lead = true; seen.clear(); if (link.on) link.send({ t: 'lead', n: ++turn }); if (inbox.length) { inbox = []; clearTimeout(restate); restate = setTimeout(snapshot, 300); } /* what was still to be followed is overtaken */ };
  const yieldTo = () => { TWIN.lead = false; seen.clear(); if (document.activeElement?.tagName === 'IFRAME') document.activeElement.blur(); };
  const PRIVATE = /^[nqwph]$/i;
  for (const ev of ['pointerdown', 'wheel', 'keydown']) addEventListener(ev, e => {
    if (!TWIN.on || !PR.on) return; if (TWIN.screen && ev === 'keydown' && PRIVATE.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest?.('input,textarea,select')) { e.stopImmediatePropagation(); return; } /* notes and timing are the presenter's own */ TWIN.touch();
  }, { capture: true, passive: true });
  /* A pen that only hovers leads too, for its laser dot, but never against somebody who is using the other device. */
  addEventListener('pointermove', e => { if (TWIN.on && !TWIN.lead && PR.on && e.pointerType === 'pen' && performance.now() - heardAt > 2500) TWIN.touch(); }, { capture: true, passive: true });

  /* ---- values are worked out on one device. The other sends each thing that was set on it, and which button was
     pressed. An answer can be older than the last change made here; it does not undo that change. */
  const sameAs = (a, b) => Object.is(a, b) || typeof a === 'object' && JSON.stringify(a) === JSON.stringify(b), key = (...a) => a.join('\n');
  function inputs() { const m = new Map(); for (const [id, v] of VAL.set) m.set(key('v', id), v); for (const [id, r] of decisionSession.runs) { for (const [k, v] of r.settings) m.set(key('s', id, k), v); m.set(key('o', id), JSON.stringify([...r.overrides])); m.set(key('c', id), r.scenario ?? null); } return m; }
  TWIN.act = (id, k, a) => { TWIN.touch(); if (link.on) put(null, { t: 'act', id, k, a }); };
  TWIN.settings = () => {
    if (!link.on) return; const now = inputs(), d = []; if (!known) { known = now; return; } for (const [k, v] of now) if (!known.has(k) || !sameAs(known.get(k), v)) d.push([k, v]); for (const k of known.keys()) if (!now.has(k)) d.push([k]);
    known = now; if (!d.length) return; setN++; for (const [k] of d) mineN.set(k, setN); put(null, { t: 'set', n: setN, d });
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
    gotN = m.n; const all = m.d.map(([k, ...v]) => [...k.split('\n'), v]), runs = decisionSession.runs, freed = (r, id) => { for (const n of linkedNodes(r)) if (n.logic.shared === id) r.agreed?.delete(n.id); };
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
    if (PR.shown !== m.id || TWIN.screen && PR.id !== m.id) { if (TV.on) closeTravel(); resetLive(); logVisit(); PR.id = PR.shown = m.id; PR.built = null; PR.pin = PR.hl = null; showNow(); readAhead(S(m.id)); }
    if (m.b != null && PR.id === m.id && PR.buildStep !== m.b) { PR.buildStep = m.b; applyBuildState(); } if (m.tv && !TV.on) openTravel(true);
  }
  function snapshot() {
    clearTimeout(restate); if (!TWIN.on || !link.on || !PR.on) return; seen.clear(); padHad = null; const hidden = S(PR.id).hidden;
    if (TWIN.lead) put(null, { t: 'at', id: PR.shown, hist: PR.hist.filter(h => S(h.id) && !S(h.id).hidden).slice(-60), b: hidden ? null : PR.buildStep, tv: TV.on }); if (!TWIN.sim && TWIN.lead) { known = new Map(); TWIN.settings(); } tellAll();
    if (TWIN.lead) { for (const f of pbox.querySelectorAll('iframe.step-view')) sendCam(f); const b = boardOn(); if (b) b.told = null; if (TV.on) tvSend(); }
  }
  setInterval(() => { if (TWIN.on && TWIN.lead && link.on && PR.on && !PR.busy && !TV.busy && !q.length) link.send({ t: 'here', id: PR.shown, b: S(PR.id).hidden ? null : PR.buildStep, tv: TV.on }); }, 2000);
  function check(m) { if (TWIN.lead || PR.busy || TV.busy || inbox.length) { missed = 0; return; } const same = m.id === PR.shown && (m.b == null || PR.id !== m.id || m.b === PR.buildStep) && m.tv === TV.on; missed = same ? 0 : missed + 1; if (missed > 1) { missed = 0; link.send({ t: 'again' }); } }

  /* ---- starting and stopping */
  const roles = o => Object.assign(TWIN, o), fresh = () => { q = []; inbox = []; seen.clear(); later.clear(); padHad = null; mineN.clear(); turn = setN = gotN = missed = 0; known = null; };
  const alone = () => roles({ on: false, screen: false, lead: true, sim: true, guest: false });
  const wear = d => { before ||= { deck, sel: st.sel, view: st.view }; deck = normalize(clone(d)); syncStubs(); reA(); };
  TWIN.swap = id => {
    if (passing || !tablet) return id; left = false; if (!link.on || sync?.k !== 'ready') return id;
    if (use !== talk.mark) { flushDeck(); wear(decks.get(use)); TWIN.guest = true; if (!S(id)) id = firstSlide(); } else if (markNow() !== talk.mark) { retalk(); return id; }
    fresh(); roles({ on: true, lead: true, sim: true }); showing = { mark: use, id: deck.id, title: deck.title }; if (innerWidth >= 1000 && innerWidth > innerHeight) PR.panel = true; return id;
  };
  TWIN.began = () => { if (!tablet || !TWIN.on || passing) return; moved = performance.now(); link.send({ t: 'start', mark: showing.mark, at: PR.shown }); dlg?.close(); paint(); };
  /* The tablet was presenting already when the laptop became ready. */
  function join2() { fresh(); roles({ on: true, lead: true, sim: true }); showing = { mark: use, id: deck.id, title: deck.title }; moved = performance.now(); link.send({ t: 'start', mark: use, at: PR.shown }); applyBuildState(); paint(); }
  TWIN.leave = () => {
    if (!TWIN.on) return; if (tablet) { if (link.on) link.send({ t: 'stop' }); else owe = true; TWIN.on = false; return; }
    if (!quitting) { toastAct(link.on ? 'The tablet is showing its slides here' : 'The tablet may still come back', 'Stop showing them', () => { link.send({ t: 'left' }); quit(); }); return false; } TWIN.on = false;
  };
  const quit = () => { quitting = true; try { exitPresent(); } finally { quitting = false; } };
  TWIN.ended = () => { alone(); fresh(); showing = null; document.body.classList.remove('farscreen'); if (before) { deck = before.deck; st.sel = before.sel; st.view = before.view; before = null; syncStubs(); reA(); } if (!tablet) finished = true; paint(); };
  /* The laptop: the tablet's presentation takes the whole screen. The one that was open here is put back afterwards. */
  async function show(m) {
    const d = decks.get(m.mark); if (!d) { link.send({ t: 'left' }); return; } const files = await DeviceFiles.list(d); if (PR.on) quit(); flushDeck(); await stage?.show(kept.screen ?? null).catch(() => {}); if (!link.on) return;
    TWIN.guest = true; wear(d); fresh(); roles({ on: true, screen: true, lead: false, sim: false }); showing = { mark: m.mark, id: deck.id, title: deck.title, files }; finished = false;
    VAL.set.clear(); VAL.calc.clear(); PR.panel = false; document.body.classList.add('farscreen'); present(S(m.at) && !S(m.at).hidden ? m.at : firstSlide()); readAhead(S(PR.id)); link.send({ t: 'again' }); paint();
  }
  /* The tablet's app was closed and opened again while the laptop went on: take the talk up from there. If the tablet
     no longer has that very version, the laptop gives it back. */
  async function carryOn() {
    const w = still, has = decks.get(w.mark) || own(w), d = has && markOf(has) === w.mark ? has : null; if (!d) { sync = { k: 'moving', dir: 'get', n: 0, of: 0 }; paint(); link.send({ t: 'give', mark: w.mark, keep: false, ids: await DeviceFiles.lacks(w.files) }); return; }
    if (deck.id !== w.id || markNow() !== w.mark) { flushDeck(); wear(d); TWIN.guest = true; } still = null; fresh(); roles({ on: true, lead: false, sim: true }); showing = w; PR.panel = innerWidth >= 1000 && innerWidth > innerHeight; passing = true; try { present(S(w.sid) ? w.sid : firstSlide()); } finally { passing = false; } link.send({ t: 'carry' }); dlg?.close(); paint();
  }

  /* ================================================================ the same version on both
     A version is known by a fingerprint of what is in it. The tablet compares, decides and asks. */
  let sync = null, talk = null, far = null, use = null, tried = {}, checks = 0, talkT = 0, note = '', rate = 0, chosen = '' /* these two differ, and the person said which to use */;
  const norm = d => normalize(clone(d)), markOf = d => Places.versions.markOf(norm(d)), own = w => w.demo ? (DEMOS.some(x => x.key === w.demo) ? demoDeck(w.demo) : null) : LIB.load(w.id), markNow = () => markOf(deck);
  const about = id => { const e = LIB.list().find(x => x.id === id), r = Places.versions.record(id), raw = LIB.load(id); return { updated: e?.updated || 0, rev: r?.type === 'server' ? r.rev || 0 : 0, clean: !!raw && r?.type === 'server' && r.mark === Places.versions.markOf(raw), base: kept.base[id] || null }; };
  /* Work that is still on its way to the server goes first, so that the other device can get it there. */
  const settled = async id => { const a = about(id); if (a.rev && !a.clean) await Promise.race([Places.versions.push(id), nap(5000)]); return about(id); };
  const hold = (mark, d) => { decks.delete(mark); decks.set(mark, d); while (decks.size > 6) decks.delete(decks.keys().next().value); };
  const retalk = () => { if (!tablet || !peer?.ok) return; clearTimeout(talkT); talkT = setTimeout(() => { if (!PR.on && !passing) check2(); }, 700); };
  async function check2(quiet) {
    const n = ++checks; if (!quiet) tried = {}; note = ''; sync = { k: 'checking' }; paint(); flushDeck(); const d = norm(deck), mark = markOf(d); hold(mark, d); use = mark;
    const t = { t: 'talk', mark, id: d.id, title: d.title, demo: deck.demo || null, ...(deck.demo ? { updated: 0, rev: 0, clean: false, base: null } : await settled(d.id)), files: await DeviceFiles.list(d) }; if (n !== checks || !link.on) return; talk = t; far = null; link.send(t);
  }
  /* The laptop says what it has. */
  async function mine(t) {
    talk = t; finished = false; const d0 = own(t); let has = null, files = []; if (d0) { const d = norm(d0), mark = markOf(d); hold(mark, d); has = { mark, ...(t.demo ? {} : await settled(t.id)) }; files = await DeviceFiles.list(d); if (t.demo && mark !== t.mark) has = null; /* an example is made afresh each time */ }
    link.send({ t: 'mine', mark: t.mark, has, held: decks.has(t.mark), lacks: await DeviceFiles.lacks(t.files), files });
  }
  /* Which of the two is behind. Work on both sides since they last agreed is nobody's to overwrite. */
  function behind(a, b) {
    if (!b) return 'laptop'; if (b.mark === a.base) return 'laptop'; if (a.mark === b.base) return 'tablet'; if (a.demo) return 'laptop';
    if (a.rev && b.rev) { if (a.rev > b.rev && b.clean || a.rev === b.rev && b.clean && !a.clean) return 'laptop'; if (b.rev > a.rev && a.clean || a.rev === b.rev && a.clean && !b.clean) return 'tablet'; } return 'both';
  }
  const pairNow = () => talk.mark + ' ' + far?.has?.mark;
  async function decide(m) {
    if (!talk || m.mark !== talk.mark) return; far = m; const agree = !m.has || m.has.mark === m.mark || chosen === pairNow(); if (agree && m.held && !m.lacks.length) return ready(talk.mark); const who = agree && m.held ? 'files' : behind(talk, m.has), n = checks;
    if (who === 'laptop' && talk.rev && talk.clean && !tried.laptop) { tried.laptop = true; sync = { k: 'server', who }; paint(); link.send({ t: 'server', id: talk.id, rev: talk.rev, mark: talk.mark, keep: true }); return; }
    if (who === 'tablet' && m.has.rev && m.has.clean && !tried.tablet) {
      tried.tablet = true; sync = { k: 'server', who }; paint(); const d = await Places.versions.get(talk.id, m.has.rev); if (n !== checks) return;
      if (d && markOf(d) === m.has.mark) { try { await install(d, m.has.rev); return check2(true); } catch (e) { note = e.message; } }
    }
    offer(who);
  }
  function ready(mark) { use = mark; sync = { k: 'ready' }; note = ''; const both = mark === talk.mark && far?.has?.mark === mark; if (both) agreed(talk.id, mark); link.send({ t: 'ready', id: talk.id, mark, both }); if (PR.on && !TWIN.on && !left && markNow() === mark) join2(); paint(); }
  function agreed(id, mark) { delete kept.base[id]; kept.base[id] = mark; const all = Object.keys(kept.base); if (all.length > 60) delete kept.base[all[0]]; keep(); }
  /* A newer version goes into the library. Work here that is nowhere else is kept beside it. */
  async function install(d, rev) { passing = true; try { const copy = await Places.versions.put(d, rev, deck.id === d.id && !TWIN.guest); if (copy) toast(`Your other version is kept as “${copy}”`); } finally { passing = false; } }

  /* ---- what can be done about a difference, and how long it takes */
  const WIFI = 6e6, SETUP = 12, wire = n => n * 1.36 + 2000, secs = n => wire(n) / (rate || 60000), wifiSecs = n => SETUP + wire(n) / WIFI, lanes = () => !!window.Capacitor?.Plugins?.WifiLane && peer?.lane && !kept.nolane;
  const time = s => s < 8 ? 'a few seconds' : s < 55 ? `about ${Math.ceil(s / 10) * 10} seconds` : s < 90 ? 'about a minute' : `about ${Math.round(s / 60)} minutes`;
  /* The first message after a pause wakes the radio, so two go ahead of the ones that are timed. */
  async function speed() { if (rate) return; await link.ping(); await link.ping(); let a = 1e9, b = 1e9; const pad = 'x'.repeat(24000); for (let i = 0; i < 2; i++) { a = Math.min(a, await link.ping() || 1e9); b = Math.min(b, await link.ping({ pad }) || 1e9); } if (b < 1e9) rate = clamp(24000 / Math.max(b - a, 4) * 1000, 4000, 4e6); }
  const asked = new Map(), weigh = (mark, ids) => new Promise(ok => { const n = asked.size + 1; asked.set(n, ok); link.send({ t: 'weigh', n, mark, ids }); });
  async function offer(who) {
    const n = checks; sync = { k: 'checking' }; paint(); await speed(); const need = far.has ? await DeviceFiles.lacks(far.files) : [], w1 = await DeviceFiles.weight(decks.get(talk.mark), talk.mark, far.lacks), w2 = far.has && who !== 'files' ? await weigh(far.has.mark, need) : 0; if (n !== checks || !link.on) return;
    rate ||= 60000; sync = { k: 'offer', who, need, w1, w2 }; if ((who === 'files' || !far.has) && secs(w1) < 12 && !note) return move('send', talk.mark, !talk.demo, w1); /* nothing to decide */ paint();
  }
  const btPipe = { write: text => link.write(text), piece: 9000, ahead: 40000 };
  async function move(dir, mark, keepIt, size, wifi) {
    const n = ++checks; note = ''; sync = { k: 'moving', dir, n: 0, of: size, wifi, joining: !!wifi }; paint(); const was = sync, info = { mark, keep: keepIt };
    try {
      const pipe = wifi ? await lane.open() : btPipe; if (n !== checks) return; was.joining = false; was.t0 = performance.now(); paint(); sync = was;
      if (dir === 'send') { const d = decks.get(mark); await DeviceFiles.send(pipe, d, { ...info, title: d.title, rev: talk.clean ? talk.rev : 0 }, far.lacks, moving); if (n === checks) { lane.close(); link.send({ t: 'check' }); } }
      else link.send({ t: 'give', ...info, ids: await DeviceFiles.lacks(far.files), wifi: !!wifi, rev: far.has.clean ? far.has.rev : 0 });
    } catch (e) { if (n === checks) fell(e.message); }
  }
  let toldAt = 0;
  function moving(n, of) { if (sync?.k !== 'moving') return; sync.n = n; sync.of = of || sync.of; const now = performance.now(); if (now - toldAt > 250 || n >= of) { toldAt = now; paint(); } }
  function fell(why) { lane.close(); DeviceFiles.stop(); if (!link.on || !far) { sync = null; paint(); return; } note = why === 'Stopped' ? '' : why; checks++; offer(far.held && (!far.has || far.has.mark === talk.mark || chosen === pairNow()) ? 'files' : behind(talk, far.has)); }
  /* The older version on both, for this talk only: the device that is ahead gets it, and keeps its own. */
  async function older(which) {
    if (which === 'tablet') chosen = pairNow();
    if (which === 'tablet') { if (talk.rev && talk.clean && !tried.old) { tried.old = true; sync = { k: 'server', who: 'laptop' }; paint(); link.send({ t: 'server', id: talk.id, rev: talk.rev, mark: talk.mark, keep: false }); return; } return move('send', talk.mark, false, sync.w1); }
    const h = far.has, n = checks, size = sync.w2; if (h.rev && h.clean) { sync = { k: 'server', who: 'tablet' }; paint(); const d = await Places.versions.get(talk.id, h.rev); if (n !== checks) return; if (d && markOf(d) === h.mark) { hold(h.mark, norm(d)); return ready(h.mark); } } move('get', h.mark, false, size);
  }
  /* A version has arrived whole. */
  async function arrived(d, w) { hold(w.mark, d); if (w.keep && !d.demo) await install(d, w.rev); if (!tablet) return; lane.close(); if (still) { sync = null; carryOn(); return; } if (w.keep) check2(true); else ready(w.mark); }

  /* ---- Wi-Fi between the two, for something large: the tablet makes a network of its own, and tells the laptop its
     password over Bluetooth. It lasts as long as the transfer. */
  const lane = tablet ? {
    P: window.Capacitor.Plugins.WifiLane, up: false, wait: null,
    pipe: { write: text => lane.P.send({ text }).then(() => true, () => false), piece: 150000, ahead: 3e6 },
    async open() {
      if (!lane.heard) { lane.heard = true; lane.P.addListener('lane', m => { if (m.what === 'connected') lane.wait?.ok(lane.pipe); else if (lane.wait || lane.up) { lane.up = false; lane.wait?.no(Error('The Wi-Fi connection was lost')); if (sync?.k === 'moving' && sync.wifi) fell('The Wi-Fi connection was lost.'); } }); lane.P.addListener('line', m => hear(m.text, lane.pipe)); }
      const key = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join(''); let a; try { a = await lane.P.start({ key }); } catch (e) { throw Error(e.message || 'The tablet could not start a Wi-Fi network.'); } lane.up = true; let late;
      const got = new Promise((ok, no) => { lane.wait = { ok, no }; late = setTimeout(() => no(Error('The laptop did not join the tablet’s Wi-Fi in time.')), 75000); }); link.send({ t: 'lane', ...a, key }); try { return await got; } finally { clearTimeout(late); lane.wait = null; }
    },
    close() { if (!lane.up) return; lane.up = false; lane.wait?.no(Error('Stopped')); lane.P.stop().catch(() => {}); link.send({ t: 'lanedown' }); }
  } : {
    P: window.desktop.lane, pipe: { write: text => lane.P.send(text), piece: 150000, ahead: 3e6 },
    async join(m) { lane.P.on(e => { if (e.what === 'line') hear(e.text, lane.pipe); }); const r = await lane.P.join({ ssid: m.ssid, pass: m.pass, sae: m.sae, port: m.port, addresses: m.addresses, key: m.key }).catch(e => ({ error: e.message })); if (r.error) link.send({ t: 'nolane', why: r.error }); }, close() { lane.P?.leave(); }
  };
  const part = (m, pipe) => DeviceFiles.take(m, pipe, { arrived, tell: tablet ? moving : null, failed: tablet ? why => fell(why) : null });
  function hear(text, pipe) { let m; try { m = JSON.parse(text); } catch { return; } if (DeviceFiles.types.includes(m.t)) part(m, pipe); }

  /* ================================================================ the link */
  const link = makeLink(port, {
    hello() { myAgo = Math.round(performance.now() - moved); return { role, page: 'sidequest', v: 1, version, lane: !!lane.P, show: TWIN.on && PR.on ? { ...showing, demo: deck.demo || null, sid: PR.shown, ago: myAgo } : null }; },
    up(m, name) {
      join.up(); peer = { name: name || (tablet ? 'the laptop' : 'the tablet'), page: m.page, ok: m.page === 'sidequest' && m.v === 1, version: m.version, lane: m.lane }; const gone = lostAt; lostAt = 0; fresh(); still = null; rate = 0; sync = null; if (!peer.ok) return paint();
      const there = m.show, here = TWIN.on && PR.on;
      if (here && there?.mark === showing.mark) { roles({ lead: myAgo < there.ago || myAgo === there.ago && tablet, sim: tablet }); snapshot(); if (gone && tablet) toast('The laptop is back'); }
      else if (tablet) { if (here) TWIN.on = false; if (there && !owe && !here) still = there; else { if (there) link.send({ t: 'stop' }); check2(); } } owe = false; paint();
    },
    down(why, more, was) {
      join.down(why, more); peer = null; sync = null; still = null; checks++; DeviceFiles.stop('The connection was lost'); lane.close(); asked.clear();
      if (was && TWIN.on) { lostAt = Date.now(); fresh(); roles({ lead: true, sim: true }); if (!tablet) { for (const r of decisionSession.runs.values()) r.alone(); stepDecisions(); } else toast('The laptop is out of reach. Carry on: it catches up when it is back'); } paint();
    },
    message(m) {
      if (DeviceFiles.types.includes(m.t)) return part(m, btPipe); const f = (tablet ? T : L)[m.t] || B[m.t]; if (f) return f(m); if (!TWIN.on || !PR.on) return; m = even(m);
      if (m.t === 'values' || m.t === 'decision') { if (!TWIN.sim) heardValues(m); return; } if (m.t === 'set' || m.t === 'act') { if (!TWIN.sim) return; if (m.t === 'set') heardInputs(m); else { const r = decisionSession.runs.get(m.id); if (r && ['fire', 'clear'].includes(m.k)) { r[m.k](...m.a); stepDecisions(); } } return; }
      if (TWIN.lead) { clearTimeout(restate); restate = setTimeout(snapshot, 300); return; } heardAt = performance.now(); inbox.push(m); drain();
    }
  });
  const B = {   /* both */
    lead(m) { if (!TWIN.on) return; if (m.n > turn || m.n === turn && TWIN.screen) { turn = m.n; heardAt = performance.now(); if (TWIN.lead) yieldTo(); } }, here: m => { if (TWIN.on && PR.on) check(m); }, again: () => { if (TWIN.on) snapshot(); },
    async weigh(m) { const d = decks.get(m.mark); link.send({ t: 'weight', n: m.n, size: d ? await DeviceFiles.weight(d, m.mark, m.ids) : 0 }); }, weight(m) { asked.get(m.n)?.(m.size); asked.delete(m.n); }
  };
  const T = {   /* what the tablet hears */
    mine: decide, press: m => act(m.act), nolane: m => lane.wait?.no(Error(m.why)), failed: m => { if (sync?.k === 'moving') fell(m.why); }, left() { if (!TWIN.on) return; TWIN.on = false; left = true; showing = null; if (PR.on) { applyBuildState(); toast('The laptop has stopped showing the slides'); } sync = { k: 'ready' }; paint(); }
  };
  const L = {   /* what the laptop hears */
    talk: mine, check: () => talk && mine(talk), ready(m) { if (m.both) agreed(m.id, m.mark); }, say(m) { said = m; paint(); }, start: show, stop() { if (TWIN.on) quit(); }, lane: m => lane.join(m), lanedown: () => lane.close(), halt: () => DeviceFiles.stop(), carry() { if (TWIN.on) { fresh(); roles({ lead: true, sim: false }); snapshot(); } },
    async server(m) { const d = await Places.versions.get(m.id, m.rev); if (d && markOf(d) === m.mark) { hold(m.mark, norm(d)); if (m.keep) try { await install(d, m.rev); } catch (e) { toast(e.message); } } if (talk) mine(talk); },
    async give(m) { try { const d = decks.get(m.mark); if (!d) throw Error('The laptop no longer has that version'); await DeviceFiles.send(m.wifi ? lane.pipe : btPipe, d, { mark: m.mark, keep: m.keep, title: d.title, rev: m.rev }, m.ids); } catch (e) { link.send({ t: 'failed', why: e.message }); } }
  };
  const join = makeJoin(port, link, { kept, keep, changed: () => paint(), words: { page: 'Side quest', open: tablet ? 'open Side quest in the Windows app, choose <b>Show the tablet’s slides</b> from ▾ beside Present,' : 'open Side quest, choose <b>Present with a laptop</b> from ▾ beside Present', alone: 'You can carry on from this laptop. The tablet catches up when it is back.', first: tablet ? 'On the laptop, open Side quest in the Windows app and choose <b>Show the tablet’s slides</b> from ▾ beside Present.' : '' } });

  /* ================================================================ what is on the screen
     The tablet has a dialog, the laptop a page of its own. While connected both show what the tablet says. */
  let dlg = null, page = null, said = null, shown = '', saidWas = '';
  const btn = ([a, text, main]) => `<button type="button" data-act="${a}"${main ? ' class="primary"' : ''}>${esc(text)}</button>`, mb = n => n < 1e6 ? Math.max(1, Math.round(n / 1000)) + ' kB' : (n / 1e6).toFixed(1) + ' MB';
  const when = t => t ? ago(t) : 'earlier';
  function message() {   /* { h, p, note, bar, b } */
    const title = `“${talk?.title || deck.title}”`; if (still && sync?.k !== 'moving') return { h: 'The laptop is still showing slides', p: `“${still.title}” went on there while this tablet was away.`, b: [['carry', 'Carry on from there', 1], ['stopit', 'Stop it']] };
    if (!sync || sync.k === 'checking') return { h: 'Checking the version', p: 'Making sure both devices have the same slides.' };
    if (sync.k === 'server') return { h: `The ${sync.who} is getting it from the server`, p: title + '.' };
    if (sync.k === 'moving') {
      const { n, of, t0, wifi, dir, joining } = sync, spent = t0 ? (performance.now() - t0) / 1000 : 0, leftS = n > of * .04 && spent > 1.5 ? (of - n) * spent / n : wifi ? wire(of - n) / WIFI : secs(of - n);
      return { h: joining ? 'Connecting the two over Wi-Fi' : dir === 'send' ? 'Sending it to the laptop' : 'Getting it from the laptop', p: joining ? 'The laptop leaves its own Wi-Fi for a moment, and goes back afterwards.' : `${mb(n)} of ${mb(of)}, ${time(leftS)} left`, bar: joining ? null : of ? n / of : 0, b: [['halt', 'Cancel']] };
    }
    if (sync.k === 'offer') {
      const { who, w1, w2 } = sync, H = far.has, both = who === 'both', b = [], ways = (a, text, w, main) => { const s = secs(w); if (s > 60 && lanes()) { b.push([a + 'wifi', `${text} over Wi-Fi, ${time(wifiSecs(w))}`, main], [a, `Over Bluetooth, ${time(s)}`]); } else b.push([a, s < 8 ? text : `${text}, ${time(s)}`, main]); };
      if (who === 'files') { ways('files', 'Send them', w1, 1); return { h: `The laptop lacks ${far.lacks.length === 1 ? 'an attachment' : far.lacks.length + ' attachments'}`, p: `The slides of ${title} are the same.`, note, b }; }
      if (both) { ways('minetoo', 'Use the tablet’s on both', w1, talk.updated >= H.updated); ways('theirstoo', 'Use the laptop’s on both', w2, talk.updated < H.updated); return { h: 'The two versions are different', p: `The tablet’s was changed ${when(talk.updated)}, the laptop’s ${when(H.updated)}. For this talk both use the one you choose, and each keeps its own.`, note, b }; }
      const no = tried[who] ? ` The ${who} could not get the new one from the server.` : '';
      if (who === 'laptop') { ways('send', H ? 'Send the new one' : 'Send it', w1, 1); if (H) ways('theirstoo', 'Use the older one on both', w2); } else { ways('get', 'Get the new one', w2, 1); ways('minetoo', 'Use the older one on both', w1); } if (no) b.push(['retry', 'Try the server again']);
      return { h: H ? `The ${who} has an older version` : 'The laptop does not have this presentation', p: (H ? `${title} is newer on the ${who === 'laptop' ? 'tablet' : 'laptop'}.` : title + '.') + no, note, b };
    }
    const sel = !PR.on && S(st.sel), guest = use !== talk.mark; return { h: 'Ready', p: guest ? `Both use the ${behind(talk, far.has) === 'both' ? '' : 'older '}version of ${title} from the laptop for this talk. Yours stays as it is.` : far?.has && far.has.mark !== use ? `Both use ${title} as it is on the tablet for this talk. The laptop keeps its own version.` : `${title} is the same on both.`, b: PR.on ? [['joinin', 'Show it on the laptop', 1]] : [['start', 'Start presenting', 1], ...(!guest && sel && sel.id !== firstSlide() && !sel.hidden ? [['from', 'From the selected slide']] : [])] };
  }
  const html = m => `<h2>${esc(m.h)}</h2>${m.note ? `<p class="tw-note">${esc(m.note)}</p>` : ''}${m.p ? `<p>${esc(m.p)}</p>` : ''}${m.bar != null ? `<div class="tw-bar" role="progressbar" aria-valuenow="${Math.round(m.bar * 100)}"><i style="width:${(m.bar * 100).toFixed(1)}%"></i></div>` : ''}${m.b?.length ? `<div class="tw-b">${m.b.map(btn).join('')}</div>` : ''}`;
  const wrong = () => peer.page === 'sidequest' ? '<h2>The two apps are different versions</h2><p>Update Linkboard on both, then connect again.</p>' : `<h2>The ${tablet ? 'laptop' : 'tablet'} has something else open</h2><p>Open Side quest there and choose <b>${tablet ? 'Show the tablet’s slides' : 'Present with a laptop'}</b>.</p>`;
  function words() {
    if (!peer) return join.view(!!lostAt)[2]; if (!peer.ok) return wrong(); if (tablet) return html(message());
    return finished && !DeviceFiles.busy ? '<h2>The talk has ended</h2><p>The tablet can start again at any time.</p>' : said ? html(said) : '<h2>Connected</h2>';
  }
  function paint() {
    if (!active) return; if (tablet && peer?.ok && !TWIN.on) { const m = message(), text = JSON.stringify(m); if (text !== saidWas) { saidWas = text; link.send({ t: 'say', ...m }); } } else saidWas = '';
    const who = peer ? `Connected to ${esc(peer.name)}` : '', body = words(), foot = tablet ? `${btn(['off', peer ? 'Disconnect' : 'Stop waiting'])}${btn(['close', 'Close'])}` : `${screens.length > 1 ? `<label>Show on <select data-screen>${screens.map(s => `<option value="${s.id}"${s.id === (kept.screen ?? screens.find(x => x.here)?.id) ? ' selected' : ''}>${esc(s.label)}</option>`).join('')}</select></label>` : ''}${peer ? btn(['other', 'Use another tablet']) : ''}${btn(['off', 'Close'])}`;
    const all = `<div class="tw-in"><small class="tw-who"${peer ? '' : ' hidden'}>${who}</small><div class="tw-say">${body}</div><footer>${foot}</footer></div>`, el = tablet ? dlg : page; if (el && all !== shown) { shown = all; const f = document.activeElement?.dataset?.act; el.innerHTML = all; if (f && el.contains(el.querySelector(`[data-act="${f}"]`))) el.querySelector(`[data-act="${f}"]`).focus(); }
    if (page) page.hidden = PR.on; chips();
  }
  /* In the presenter's view, the bar and beside Present: whether the laptop is there. */
  const stateNow = () => !peer ? ['wait', TWIN.on ? 'Laptop out of reach' : tablet ? 'Waiting for the laptop' : ''] : TWIN.on ? ['good', 'Showing on ' + peer.name] : sync?.k === 'moving' ? ['wait', `Sending, ${Math.round(100 * sync.n / (sync.of || 1))}%`] : sync?.k === 'ready' ? ['good', 'Laptop ready'] : sync?.k === 'offer' ? ['bad', 'Laptop needs an answer'] : ['wait', peer.name];
  const spot = () => { const [c, text] = stateNow(); return `<i class="tw-dot ${c}"></i><span>${esc(text)}</span>`; };
  TWIN.row = () => tablet && active ? `<div class="ps tw-row"><div>${spot()}</div>${TWIN.on ? '' : '<button type="button" data-tw="open">Open</button>'}</div>` : '';
  let chip = null, meet = null, rowWas = '';
  function chips() {
    if (!tablet) { pill.innerHTML = `<i class="tw-dot ${peer ? 'good' : 'wait'}"></i><span>${peer ? 'Shown by ' + esc(peer.name) : 'Tablet out of reach. Carry on here'}</span>`; return; }
    if (!chip) { chip = document.createElement('button'); chip.className = 'tb tw-chip'; chip.type = 'button'; chip.onclick = openUp; $('#actions').insertBefore(chip, $('#actions [data-cmd=present-start]')); meet = document.createElement('button'); meet.type = 'button'; meet.className = 'tw-meet'; meet.dataset.tw = 'open'; $('#meetingBar .meetRow').insertBefore(meet, $('#moreMeeting')); }
    chip.hidden = !active; meet.hidden = !active; const h = spot(); if (chip.dataset.h !== h) { chip.dataset.h = h; chip.innerHTML = h; meet.innerHTML = h.replace(/<span>.*/, ''); meet.title = chip.title = stateNow()[1]; meet.setAttribute('aria-label', stateNow()[1]); }
    const row = $('#ppanel .tw-row'), now = TWIN.row(); if (PR.on && now !== rowWas) { rowWas = now; if (row) row.outerHTML = now; else if (PR.panel && now) renderPanel(); }
  }
  const pill = document.createElement('div'); pill.className = 'tw-pill'; if (!tablet) presentEl.append(pill);
  presentEl.addEventListener('click', e => { if (e.target.closest('[data-tw=open]')) { e.stopPropagation(); if (!TWIN.on) openUp(); else toast(stateNow()[1]); } }, true);

  const moves = { send: () => move('send', talk.mark, !talk.demo, sync.w1), files: () => move('send', talk.mark, !talk.demo, sync.w1), get: () => move('get', far.has.mark, true, sync.w2), minetoo: () => older('tablet'), theirstoo: () => older('laptop') };
  async function act(a) {
    if (a === 'close') return shut(); if (a === 'off') return end(); const at = sync?.k; if (a === 'halt') { if (at === 'moving') { link.send({ t: 'halt' }); fell('Stopped'); } return; } if (a === 'carry') { if (still) carryOn(); return; } if (a === 'stopit') { if (still) { still = null; link.send({ t: 'stop' }); check2(); } return; }
    if (a === 'start' || a === 'from') { if (at === 'ready' && !PR.on) { dlg?.close(); present(a === 'from' ? st.sel : firstSlide()); } return; } if (a === 'joinin') { if (at === 'ready' && PR.on && !TWIN.on) { left = false; if (markNow() === use) { dlg?.close(); join2(); } else { check2(); toast('The laptop is getting the slides on show here'); } } return; } if (at !== 'offer') return;
    if (a === 'retry') return check2(); if (moves[a]) return moves[a](); if (a.endsWith('wifi')) { const k = a.slice(0, -4), from = k === 'get' || k === 'theirstoo'; if (k === 'minetoo') chosen = pairNow(); move(from ? 'get' : 'send', from ? far.has.mark : talk.mark, k === 'send' || k === 'get' || k === 'files' && !talk.demo, from ? sync.w2 : sync.w1, true); }
  }
  async function press(e) { const b = e.target.closest('button'); if (!b) return; if (b.dataset.act === 'other' && peer) await port.drop(); if (await join.press(b)) return; const a = b.dataset.act; if (!a) return; if (tablet || ['off', 'close'].includes(a)) act(a); else link.send({ t: 'press', act: a }); }
  async function openUp() {
    if (!started) { started = true; await link.start(); } const first = !active; active = true; shown = '';
    if (tablet) { if (!dlg) { dlg = document.createElement('dialog'); dlg.id = 'twindlg'; dlg.className = 'pl-dlg'; document.body.append(dlg); dlg.onclick = e => { if (e.target === dlg) shut(); else press(e); }; } paint(); if (!dlg.open) dlg.showModal(); }
    else { finished = false; if (!page) { page = document.createElement('section'); page.id = 'twin'; document.body.append(page); page.onclick = press; page.onchange = e => { if (e.target.matches('[data-screen]')) { kept.screen = +e.target.value; keep(); } }; } screens = await stage?.screens().catch(() => []) || []; if (!screens.some(s => s.id === kept.screen)) delete kept.screen; paint(); }
    if (first) join.begin(); else if (tablet && peer?.ok && !TWIN.on && !sync) check2();
  }
  const shut = () => { if (tablet) dlg.close(); else end(); };
  async function end() { if (TWIN.on) return; active = false; checks++; DeviceFiles.stop(); lane.close(); peer = null; sync = still = said = null; if (dlg?.open) dlg.close(); page?.remove(); page = null; if (chip) chip.hidden = meet.hidden = true; if (PR.panel && PR.on) renderPanel(); if (!tablet) stage?.hide(); await join.end(); }
  if (!tablet) document.addEventListener('keydown', e => { if (e.key === 'Escape' && page && !PR.on) { e.stopImmediatePropagation(); if (finished) { finished = false; stage?.hide(); paint(); } else end(); } }, true);
  addEventListener('pagehide', () => { if (active) port.close(); });
  return { menu: () => [{ sep: true }, tablet ? { label: 'Present with a laptop…', fn: openUp } : { label: 'Show the tablet’s slides…', fn: openUp }], open: openUp, link, get state() { return { active, peer, sync, use, talk, far, showing, still, lead: TWIN.lead, on: TWIN.on, sim: TWIN.sim, q: q.length, rate }; } };
})();
