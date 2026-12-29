/* ------------------------------------------------------------------ a tablet and a laptop, connected
   Once the two are connected, each shows which presentations are the same on both, and can bring the others into step.
   Presenting is the ordinary Present, on either: the other one joins. The laptop then shows the slides and the tablet the
   presenter's view, and either can be used: whichever was touched last leads. Both run the whole presentation, so only
   what changes goes across, and each can carry on alone. The laptop can turn the tablet's control off at any time.
   See TWIN in init.js for what each device is doing, and docs/TWO-DEVICES.md for the rules. */
const Twin = (() => {
  const role = AUDIENCE || VIEWER || EMB || window.parent !== window ? null : nativeApp && window.Capacitor.Plugins?.BluetoothLink ? 'tablet' : window.desktop?.tablet ? 'laptop' : null, tablet = role === 'tablet', other = tablet ? 'laptop' : 'tablet';
  if (!role) return { menu: () => [], more: () => [] };
  const read = k => { try { return JSON.parse(ls.get(k)) || {}; } catch { return {}; } }, kept = read('sidequest.twin'), keep = () => ls.set('sidequest.twin', JSON.stringify(kept));
  if (!tablet && !kept.device) kept.device = read('bluetooth-test').device; kept.base ||= {};
  const stage = window.desktop?.stage, port = linkPorts[role](), decks = new Map() /* the versions at hand, by fingerprint */, nap = ms => new Promise(r => setTimeout(r, ms));
  let started = false, active = false, peer = null, version = '', control = true /* the laptop lets the tablet in */, lostAt = 0, before = null, showing = null, moved = 0, myAgo = 0, heardAt = 0, quitting = false, owe = false, passing = false, screens = [], staged = false;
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
    if (m.t === 'deck') { if (link.on && !PR.on && !passing) { clearTimeout(scanT); scanT = setTimeout(scan, 700); } return; } if (!TWIN.on || !link.on || ['state', 'show', 'hello', 'bye', 'progress'].includes(m.t)) return;
    if (m.t === 'values' || m.t === 'decision') { if (TWIN.sim) put(m.t === 'values' ? 'values' : 'decision:' + m.id, { ...m, n: gotN }); return; } if (!TWIN.lead) return;
    if (m.ink?.laser) return put('laser', m); if (m.ink?.pts) { const last = q.at(-1)?.m.ink; if (last?.pts && !last.end && !m.ink.start) { last.pts = [...last.pts, ...m.ink.pts]; last.end = m.ink.end; return; } } put(m.ink ? null : KEY[m.t]?.(m), m);
  };
  /* ---- whoever is touched leads. The other one hears it, and stops sending. */
  TWIN.touch = () => { if (!TWIN.on) return; moved = performance.now(); if (TWIN.lead) return; TWIN.lead = true; seen.clear(); if (link.on) link.send({ t: 'lead', n: ++turn }); if (inbox.length) { inbox = []; clearTimeout(restate); restate = setTimeout(snapshot, 300); } /* what was still to be followed is overtaken */ };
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
    if (PR.shown !== m.id || TWIN.screen && PR.id !== m.id) { if (TV.on) closeTravel(); resetLive(); logVisit(); PR.id = PR.shown = m.id; PR.built = null; PR.pin = PR.hl = null; showNow(); readAhead(S(m.id)); }
    if (m.b != null && PR.id === m.id && PR.buildStep !== m.b) { PR.buildStep = m.b; applyBuildState(); } if (m.tv && !TV.on) openTravel(true);
  }
  function snapshot() {
    clearTimeout(restate); if (!TWIN.on || !link.on || !PR.on) return; seen.clear(); padHad = null; const hidden = S(PR.id).hidden;
    if (TWIN.lead) put(null, { t: 'at', id: PR.shown, hist: PR.hist.filter(h => S(h.id) && !S(h.id).hidden).slice(-60), b: hidden ? null : PR.buildStep, tv: TV.on }); if (!TWIN.sim && TWIN.lead) { known = new Map(); TWIN.settings(true); } tellAll();
    if (TWIN.lead) { for (const f of pbox.querySelectorAll('iframe.step-view')) sendCam(f); const b = boardOn(); if (b) b.told = null; if (TV.on) tvSend(); }
  }
  setInterval(() => { if (TWIN.on && TWIN.lead && link.on && PR.on && !PR.busy && !TV.busy && !q.length) link.send({ t: 'here', id: PR.shown, b: S(PR.id).hidden ? null : PR.buildStep, tv: TV.on }); }, 2000);
  function check(m) { if (TWIN.lead || PR.busy || TV.busy || inbox.length) { missed = 0; return; } const same = m.id === PR.shown && (m.b == null || PR.id !== m.id || m.b === PR.buildStep) && m.tv === TV.on; missed = same ? 0 : missed + 1; if (missed > 1) { missed = 0; link.send({ t: 'again' }); } }

  /* ---- one talk on both. The one where Present was pressed starts at once and calls the other, which answers when it
     has the slides on show: until then each is on its own. */
  let calling = null /* { mark, … }: the other was asked to join */, want = null /* what this one was asked to show, and does not have yet */, flow = null;
  const roles = o => Object.assign(TWIN, o), fresh = () => { q = []; inbox = []; seen.clear(); later.clear(); padHad = null; mineN.clear(); turn = setN = gotN = missed = 0; known = null; };
  const wide = () => innerWidth >= 1000 && innerWidth > innerHeight, together = lead => { fresh(); roles({ on: true, screen: !tablet, lead, sim: tablet }); showing = { mark: markNow(), id: deck.id, title: deck.title }; document.body.classList.toggle('farscreen', !tablet); };
  const wear = d => { before ||= { deck, sel: st.sel, view: st.view }; deck = normalize(clone(d)); syncStubs(); reA(); };
  const quit = () => { quitting = true; try { exitPresent(); } finally { quitting = false; } };
  /* From here on this device is on its own again, with the slide it is on. */
  function part() { roles({ on: false, lead: true, sim: true }); showing = null; fresh(); for (const r of decisionSession.runs.values()) r.alone(); stepDecisions(); applyBuildState(); }
  TWIN.starting = () => { if (tablet && !passing && peer?.ok && control && wide()) PR.panel = true; };
  TWIN.began = () => { if (passing) return; moved = performance.now(); if (dlg?.open) dlg.close(); pause(); call(); paint(); };
  TWIN.full = () => { if (tablet || !stage || !peer?.ok && !passing) return false; staged = true; stage.show(kept.screen ?? null).catch(() => {}); return true; };
  TWIN.leave = () => { if (!quitting && (TWIN.on || calling)) { if (link.on) link.send({ t: 'stop' }); else owe = TWIN.on; } calling = flow = null; TWIN.on = false; };
  TWIN.ended = () => {
    roles({ on: false, screen: false, lead: true, sim: true, guest: false }); fresh(); showing = null; document.body.classList.remove('farscreen'); if (staged) { staged = false; stage.hide(); }
    if (before) { deck = before.deck; st.sel = before.sel; st.view = before.view; before = null; syncStubs(); reA(); } paint(); scan(); setTimeout(work);
  };
  async function call() {
    if (!PR.on || TWIN.on || !link.on || !peer?.ok) return; if (!control) { if (tablet) toast('Tablet control is turned off on the laptop, so this shows only here'); return; }
    flushDeck(); const d = norm(deck), mark = markOf(d), me = calling = { mark }; hold(mark, d); const a = deck.demo || TWIN.guest ? { updated: 0, rev: 0, clean: false, base: null } : about(deck.id); a.files = await DeviceFiles.list(d);
    if (calling !== me || !link.on) return; me.rev = a.clean ? a.rev : 0; link.send({ t: 'start', mark, id: deck.id, title: deck.title, demo: deck.demo || null, guest: TWIN.guest, at: PR.shown, ...a }); paint();
  }
  async function asked(m) {
    if (!control) return link.send({ t: 'cannot', why: 'off' }); const raced = !!calling; if (raced && tablet) return; /* both were started at once: the laptop joins the tablet */ calling = null; pause();
    if (PR.on && !TWIN.on && !raced) { if (markNow() !== m.mark) return link.send({ t: 'cannot', why: 'busy' }); together(false); link.send({ t: 'showing', mark: m.mark }); applyBuildState(); return paint(); }
    want = m; paint(); const mine0 = own(m); let d = decks.get(m.mark), lacks = await DeviceFiles.lacks(m.files); if (!d && mine0 && markOf(mine0) === m.mark) hold(m.mark, d = norm(mine0)); if (want !== m) return;
    if (m.rev && m.clean && m.files.reduce((a, [id, n]) => a + (lacks.includes(id) ? n : 0), 0) > 1e6) { const s = await Places.versions.get(m.id, m.rev); if (want !== m) return; if (s && markOf(s) === m.mark) { hold(m.mark, d = norm(s)); lacks = await DeviceFiles.lacks(m.files); if (want !== m) return; } }
    if (d && !lacks.length) return show(m, d); link.send({ t: 'need', mark: m.mark, lacks, keep: !m.demo && !m.guest && (!mine0 || newer({ ...about(m.id), mark: markOf(mine0) }, m) === 'get') }); /* saved here only when nothing of its own is lost */
  }
  /* Something the other one lacks. A little goes by itself; more is for the person to decide, as the talk has started. */
  async function needed(m) {
    const me = calling; if (me?.mark !== m.mark) return; me.need = m; me.size = await DeviceFiles.weight(decks.get(m.mark), m.mark, m.lacks); if (me.size > 60000) await speed(); if (calling !== me) return;
    if (secs(me.size) < 20) return supply(); me.slow = true; if (tablet && !PR.panel) toastAct(`The laptop does not have these slides. Sending them takes ${time(secs(me.size))}`, 'Send them', supply); paint();
  }
  async function supply() {
    const me = calling; if (!me?.need || flow || !link.on) return; me.slow = false; flow = { n: 0, of: me.size }; paint();
    try { await DeviceFiles.send(btPipe, decks.get(me.mark), { mark: me.mark, keep: me.need.keep, title: deck.title, rev: me.rev }, me.need.lacks, (n, of) => { if (flow) { Object.assign(flow, { n, of }); gauge(); } }); } catch (e) { if (calling === me) { me.slow = true; if (tablet && link.on) toast(e.message); } } flow = null; paint();
  }
  /* Asked by the other one: its presentation goes on show here, and the one that was open is put back afterwards. */
  async function show(m, d) {
    if (PR.on) quit(); flushDeck(); if (!tablet) { staged = true; await stage?.show(kept.screen ?? null).catch(() => {}); } if (want !== m || !link.on) { if (staged && !PR.on) { staged = false; stage?.hide(); } return; }
    want = null; if (dlg?.open) dlg.close(); if (deck.id !== d.id || markNow() !== m.mark) { wear(d); TWIN.guest = true; } together(false); if (!tablet) { VAL.set.clear(); VAL.calc.clear(); PR.panel = false; } else PR.panel = wide();
    passing = true; try { present(S(m.at) && !S(m.at).hidden ? m.at : firstSlide()); } finally { passing = false; } if (!tablet) presentEl.classList.add('idle'); else addEventListener('pointerup', () => { if (PR.on && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {}); }, { capture: true, once: true }); /* needs a touch */
    readAhead(S(PR.id)); link.send({ t: 'showing', mark: m.mark }); paint();
  }
  /* The other one has the slides on show. It is brought to where this one is by now. */
  function joined(m) { if (!PR.on || calling?.mark !== m.mark) { if (!TWIN.on) link.send({ t: 'stop' }); return; } calling = null; together(true); moved = performance.now(); snapshot(); applyBuildState(); paint(); }
  function setControl(on) { control = on; link.send({ t: 'control', on, show: PR.on }); if (!on) { want = calling = flow = null; if (TWIN.on) part(); } else if (PR.on) call(); paint(); }
  function heardControl(m) { control = m.on; if (!control) { want = calling = flow = null; if (TWIN.on) { part(); toast('Tablet control was turned off on the laptop. This tablet goes on by itself'); } } else if (PR.on && !m.show) call(); paint(); }

  /* ================================================================ which presentations are the same on both
     A version is known by a fingerprint of what is in it. Each device tells the other what it has, and both compare. */
  const norm = d => normalize(clone(d)), markOf = d => Places.versions.markOf(norm(d)), own = w => w.demo ? null : LIB.load(w.id), markNow = () => markOf(deck);
  const about = id => { const r = Places.versions.record(id), raw = LIB.load(id); return { updated: LIB.list().find(x => x.id === id)?.updated || 0, rev: r?.type === 'server' ? r.rev || 0 : 0, clean: !!raw && r?.type === 'server' && r.mark === Places.versions.markOf(raw), base: kept.base[id] || null }; };
  const hold = (mark, d) => { decks.delete(mark); decks.set(mark, d); while (decks.size > 6) decks.delete(decks.keys().next().value); };
  const mine = new Map(), far = new Map(); let scanned = false, told = false, scanning = null, scanAgain = false, scanT = 0;
  const line = ({ key: _, ...e }) => ({ ...e, base: kept.base[e.id] || null });
  function scan(all) { if (scanning) { scanAgain ||= all ? 'all' : true; return scanning; } return scanning = look(all).catch(e => console.error('compare', e)).then(() => { scanning = null; if (scanAgain) { const a = scanAgain === 'all'; scanAgain = false; return scan(a); } }); }
  async function look(all) {
    if (!link.on || PR.on && !all) return; const list = LIB.list(), ids = new Set(list.map(x => x.id)), out = [], gone = [...mine.keys()].filter(id => !ids.has(id)); for (const id of gone) mine.delete(id);
    for (const { id, title, updated } of list) {
      const key = updated + JSON.stringify(Places.versions.record(id)); if (mine.get(id)?.key === key) continue; const raw = LIB.load(id); if (!raw) continue; const d = norm(raw), files = await DeviceFiles.list(d), has = new Set(files.map(f => f[0]));
      mine.set(id, { key, id, title: title || d.title, mark: markOf(d), ...about(id), files, miss: [...new Set(fileIds(d))].filter(f => !FILES.made[f] && !has.has(f)) }); out.push(id); await nap(0);
    }
    scanned = true; const send = all ? [...mine.keys()] : out; if (!link.on || !all && !out.length && !gone.length) return; agree();
    for (let i = 0; i === 0 || i < send.length; i += 25) link.send({ t: 'have', first: !!all && !i, last: i + 25 >= send.length, list: send.slice(i, i + 25).map(id => line(mine.get(id))), gone: i ? [] : gone }); paint();
  }
  function heardHave(m) { if (m.first) { far.clear(); told = false; } for (const e of m.list) far.set(e.id, e); for (const id of m.gone) far.delete(id); if (m.last) told = true; agree(); paint(); }
  /* What both had the last time they were the same tells later which of them has changed. */
  function agree() { let n = 0; for (const [id, a] of mine) if (far.get(id)?.mark === a.mark && kept.base[id] !== a.mark) { kept.base[id] = a.mark; n++; } if (n) { const all = Object.keys(kept.base); if (all.length > 400) for (const id of all) if (!mine.has(id) && !far.has(id)) delete kept.base[id]; keep(); } }
  /* Seen from here: does the newer one go out or come in? Work on both sides since they last agreed is nobody's to overwrite. */
  function newer(a, b) {
    if (b.mark === a.base) return 'send'; if (a.mark === b.base) return 'get'; if (a.rev && b.rev) { if (a.rev > b.rev && b.clean || a.rev === b.rev && b.clean && !a.clean) return 'send'; if (b.rev > a.rev && a.clean || a.rev === b.rev && a.clean && !b.clean) return 'get'; } return 'both';
  }
  function stateOf(id) {
    const a = mine.get(id), b = far.get(id); if (!b) return { k: 'send', only: true }; if (!a) return { k: 'get', only: true }; if (a.mark !== b.mark) return { k: newer(a, b) };
    const has = (e, ids) => e.files.some(([f]) => ids.includes(f)); return has(a, b.miss) ? { k: 'send', files: true } : has(b, a.miss) ? { k: 'get', files: true } : { k: 'same' };
  }
  setInterval(() => { if (peer?.ok && !PR.on && !document.hidden) scan(); }, 4000);

  /* ================================================================ bringing them into step
     The tablet keeps the list of what is still to be done, whichever device asked, and does one after the other. Each
     goes by way of the server if it is there, and otherwise from device to device. */
  let queue = [], running = false, job = null, jobs = { now: null, wait: [], notes: [] }, noWifi = false, toldAt = 0; const notes = new Map(), asks = new Map(), due = new Map(); let askN = 0;
  const ask = (what, body, ms = 8000) => new Promise(ok => { const n = ++askN, end = v => { clearTimeout(late); asks.delete(n); ok(v); }, late = setTimeout(() => end(null), ms); asks.set(n, end); link.send({ t: 'ask', n, what, ...body }); });
  const answers = {
    lacks: async m => DeviceFiles.lacks(m.files), async weigh(m) { const d = decks.get(m.mark); return d ? DeviceFiles.weight(d, m.mark, m.ids) : 0; },
    async settle(m) { const a = await settled(m.id), d = norm(LIB.load(m.id)), mark = markOf(d); hold(mark, d); return { ...a, mark, files: await DeviceFiles.list(d) }; },
    async fetch(m) { return fromServer(m.id, m.rev, m.mark); }
  };
  /* Work that is still on its way to the server goes first, so that the other device can get it there. */
  const settled = async id => { if (deck.id === id) flushDeck(); const a = about(id); if (a.rev && !a.clean) await Promise.race([Places.versions.push(id), nap(5000)]); return about(id); };
  async function fromServer(id, rev, mark) { const d = await Places.versions.get(id, rev); if (!d || markOf(d) !== mark) return false; await install(d, rev); return true; }
  /* A newer version goes into the library. Work here that is nowhere else is kept beside it. */
  async function install(d, rev) { passing = true; try { const copy = await Places.versions.put(d, rev, deck.id === d.id && !TWIN.guest && !PR.on); if (copy) toast(`Your other version is kept as “${copy}”`); } finally { passing = false; } await scan(); }
  function enqueue(ids, to) { for (const id of ids) { const s = stateOf(id), where = to || (s.k === 'send' ? other : s.k === 'get' ? role : null); if (where && !queue.some(j => j.id === id)) { notes.delete(id); queue.push({ id, to: where }); } } tell(); work(); }
  const taken = () => PR.on || want || calling;
  function pause() { if (!tablet) return; if (job) { job.no(Error('Paused')); DeviceFiles.stop(); link.send({ t: 'halt' }); } lane.close(); }
  function halt() { queue = []; const j = job; job = null; j?.no(Error('Stopped')); DeviceFiles.stop(); lane.close(); link.send({ t: 'halt' }); tell(); }
  async function work() {
    if (!tablet || running) return; running = true;
    try {
      while (queue.length && link.on && !taken()) {
        const j = job = queue[0]; Object.assign(j, { stage: 'server', n: 0, of: 0, t0: 0, wifi: false, note: '' }); const stopped = new Promise((_, no) => { j.no = no; }); stopped.catch(() => {}); tell();
        try { await Promise.race([j.to === 'laptop' ? toLaptop(j) : toTablet(j), stopped]); notes.delete(j.id); if (queue[0] === j) queue.shift(); } catch (e) { if (job !== j) continue; if (!link.on || taken()) break; queue.shift(); notes.set(j.id, e.message); }
        lane.close(); job = null; await scan(); tell();
      }
    } finally { running = false; job = null; lane.close(); tell(); }
  }
  const btPipe = { write: text => link.write(text), piece: 9000, ahead: 40000 };
  async function toLaptop(j) {
    const a = await settled(j.id), raw = LIB.load(j.id); if (!raw) throw Error('It is no longer on this tablet'); const d = norm(raw), mark = markOf(d); hold(mark, d); if (a.rev && a.clean && await ask('fetch', { id: j.id, rev: a.rev, mark }, 130000)) return;
    const ids = await ask('lacks', { files: await DeviceFiles.list(d) }); if (!ids) throw Error('The laptop did not answer'); const info = { mark, keep: true, title: d.title, rev: a.clean ? a.rev : 0 };
    await carry(j, await DeviceFiles.weight(d, mark, ids), pipe => DeviceFiles.send(pipe, d, info, ids, progress));
  }
  async function toTablet(j) {
    const e = await ask('settle', { id: j.id }, 12000); if (!e?.mark) throw Error('The laptop did not answer'); if (e.rev && e.clean && await fromServer(j.id, e.rev, e.mark)) return;
    const lacks = () => DeviceFiles.lacks(e.files); await carry(j, await ask('weigh', { mark: e.mark, ids: await lacks() }, 30000) || 0, async (_, wifi) => { const ids = await lacks(); return new Promise((ok, no) => { const n = ++askN; due.set(e.mark, { ok, no, n }); link.send({ t: 'give', n, mark: e.mark, ids, keep: true, rev: e.clean ? e.rev : 0, wifi }); }); });
  }
  /* Over a minute by Bluetooth goes over Wi-Fi, and by Bluetooth all the same if that does not work. */
  async function carry(j, size, go) {
    if (size > 60000) await speed(); if (job !== j) throw Error('Stopped');
    if (secs(size) > 60 && window.Capacitor.Plugins.WifiLane && peer?.lane && !noWifi) try { Object.assign(j, { wifi: true, stage: 'join' }); tell(); const pipe = await lane.open(); if (job !== j) throw Error('Stopped'); Object.assign(j, { stage: 'move', of: size, t0: performance.now() }); tell(); return await go(pipe, true); } catch (e) { due.clear(); lane.close(); DeviceFiles.stop(); if (job !== j || !link.on || taken()) throw e; noWifi = true; j.note = `${e.message.replace(/\.$/, '')}. Using Bluetooth.`; }
    Object.assign(j, { wifi: false, stage: 'move', n: 0, of: size, t0: performance.now() }); tell(); await go(btPipe, false);
  }
  function progress(n, of) { if (tablet && job?.stage === 'move') { Object.assign(job, { n, of: of || job.of }); if (performance.now() - toldAt > 250 || n >= of) { toldAt = performance.now(); tell(); } } else if (want) { flow = n >= of ? null : { n, of }; gauge(); } }
  function tell() {
    if (!tablet) return; const j = job; jobs = { now: j && { id: j.id, to: j.to, stage: j.stage, wifi: j.wifi, note: j.note, part: j.of ? Math.min(1, j.n / j.of) : 0, left: j.stage === 'move' ? leftOf(j) : '' }, wait: queue.filter(x => x !== j).map(x => x.id), notes: [...notes] }; link.send({ t: 'jobs', jobs }); paint();
  }
  /* ---- how long it takes. The first message after a pause wakes the radio, so two go ahead of the ones that are timed. */
  let rate = 0; const WIFI = 6e6, wire = n => n * 1.36 + 2000, secs = n => wire(n) / (rate || 60000), time = s => s < 8 ? 'a few seconds' : s < 55 ? `about ${Math.ceil(s / 10) * 10} seconds` : s < 90 ? 'about a minute' : `about ${Math.round(s / 60)} minutes`;
  const leftOf = ({ n, of, t0, wifi }) => { const spent = (performance.now() - t0) / 1000; return time(n > of * .04 && spent > 1.5 ? (of - n) * spent / n : wifi ? wire(of - n) / WIFI : secs(of - n)); };
  async function speed() { if (rate) return; await link.ping(); await link.ping(); let a = 1e9, b = 1e9; const pad = 'x'.repeat(24000); for (let i = 0; i < 2; i++) { a = Math.min(a, await link.ping() || 1e9); b = Math.min(b, await link.ping({ pad }) || 1e9); } if (b < 1e9) rate = clamp(24000 / Math.max(b - a, 4) * 1000, 4000, 4e6); }
  /* A version has arrived whole. */
  async function arrived(d, w) { hold(w.mark, norm(d)); if (w.keep && !d.demo) await install(d, w.rev); due.get(w.mark)?.ok(); due.delete(w.mark); if (want?.mark === w.mark) { flow = null; show(want, decks.get(w.mark)); } }
  const failed = why => { for (const x of due.values()) x.no(Error(why)); due.clear(); };

  /* ---- Wi-Fi between the two, for something large: the tablet makes a network of its own, and tells the laptop its
     password over Bluetooth. It lasts as long as the transfer. */
  const lane = tablet ? {
    P: window.Capacitor.Plugins.WifiLane, up: false, wait: null,
    pipe: { write: text => lane.P.send({ text }).then(() => true, () => false), piece: 150000, ahead: 3e6 },
    async open() {
      if (!lane.heard) { lane.heard = true; lane.P.addListener('lane', m => { if (m.what === 'connected') lane.wait?.ok(lane.pipe); else if (lane.wait || lane.up) { lane.up = false; const why = 'The Wi-Fi connection was lost'; lane.wait?.no(Error(why)); DeviceFiles.stop(why); failed(why); } }); lane.P.addListener('line', m => hear(m.text, lane.pipe)); }
      const key = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join(''); let a; try { a = await lane.P.start({ key }); } catch (e) { throw Error(e.message || 'The tablet could not start a Wi-Fi network.'); } lane.up = true; let late;
      const got = new Promise((ok, no) => { lane.wait = { ok, no }; late = setTimeout(() => no(Error('The laptop did not join the tablet’s Wi-Fi in time.')), 75000); }); link.send({ t: 'lane', ...a, key }); try { return await got; } finally { clearTimeout(late); lane.wait = null; }
    },
    close() { if (!lane.up) return; lane.up = false; lane.wait?.no(Error('Stopped')); lane.P.stop().catch(() => {}); link.send({ t: 'lanedown' }); }
  } : {
    P: window.desktop.lane, pipe: { write: text => lane.P.send(text), piece: 150000, ahead: 3e6 },
    async join(m) { lane.P.on(e => { if (e.what === 'line') hear(e.text, lane.pipe); }); const r = await lane.P.join({ ssid: m.ssid, pass: m.pass, sae: m.sae, port: m.port, addresses: m.addresses, key: m.key }).catch(e => ({ error: e.message })); if (r.error) link.send({ t: 'nolane', why: r.error }); }, close() { lane.P?.leave(); }
  };
  const piece = (m, pipe) => DeviceFiles.take(m, pipe, { arrived, tell: progress, failed });
  function hear(text, pipe) { let m; try { m = JSON.parse(text); } catch { return; } if (DeviceFiles.types.includes(m.t)) piece(m, pipe); }

  /* ================================================================ the link */
  const link = makeLink(port, {
    hello() { myAgo = Math.round(performance.now() - moved); return { role, page: 'sidequest', v: 2, version, lane: !!lane.P, ...(!tablet && { control }), owe, busy: PR.on, show: TWIN.on && PR.on ? { mark: showing.mark, ago: myAgo } : null }; },
    up(m, name) {
      join.up(); kept.on = Date.now(); keep(); peer = { name: name || 'the ' + other, page: m.page, ok: m.page === 'sidequest' && m.v === 2, version: m.version, lane: m.lane }; const gone = lostAt; lostAt = 0; rate = 0; noWifi = false; if (!peer.ok) return paint(); if (tablet) control = m.control !== false; owe = false;
      const here = TWIN.on && PR.on; if (here && m.owe) quit(); else if (here && m.show?.mark === showing.mark) { fresh(); roles({ lead: myAgo < m.show.ago || myAgo === m.show.ago && tablet, sim: tablet }); snapshot(); if (gone && tablet) toast('The laptop is back'); }
      else { if (here) part(); if (PR.on && (tablet || !m.busy)) call(); } scan(true); work(); paint();
    },
    down(why, more, was) {
      join.down(why, more); peer = null; want = calling = flow = null; far.clear(); told = false; for (const end of [...asks.values()]) end(null); job?.no(Error('The connection was lost')); failed('The connection was lost'); DeviceFiles.stop('The connection was lost'); lane.close();
      if (was && TWIN.on) { lostAt = Date.now(); fresh(); roles({ lead: true, sim: true }); if (!tablet) { for (const r of decisionSession.runs.values()) r.alone(); stepDecisions(); } else toast('The laptop is out of reach. Carry on: it catches up when it is back'); } paint();
    },
    message(m) {
      if (DeviceFiles.types.includes(m.t)) return piece(m, btPipe); const f = H[m.t]; if (f) return f(m); if (!TWIN.on || !PR.on) return; m = even(m);
      if (m.t === 'values' || m.t === 'decision') { if (!TWIN.sim) heardValues(m); return; } if (m.t === 'set' || m.t === 'act') { if (!TWIN.sim) return; if (m.t === 'set') heardInputs(m); else { const r = decisionSession.runs.get(m.id); if (r && ['fire', 'clear'].includes(m.k)) { r[m.k](...m.a); stepDecisions(); } } return; }
      if (TWIN.lead) { clearTimeout(restate); restate = setTimeout(snapshot, 300); return; } heardAt = performance.now(); inbox.push(m); drain();
    }
  });
  const H = {
    lead(m) { if (!TWIN.on) return; if (m.n > turn || m.n === turn && TWIN.screen) { turn = m.n; heardAt = performance.now(); if (TWIN.lead) yieldTo(); } }, here: m => { if (TWIN.on && PR.on) check(m); }, again: () => { if (TWIN.on) snapshot(); },
    start: asked, need: needed, showing: joined, stop() { want = null; if (TWIN.on) { quit(); toast(`The talk was ended on the ${other}`); } paint(); setTimeout(work); },
    cannot(m) { calling = null; if (m.why === 'off') control = false; if (tablet) toast(m.why === 'off' ? 'Tablet control is turned off on the laptop, so this shows only here' : 'The laptop is showing something else'); paint(); }, control: heardControl,
    have: heardHave, jobs(m) { jobs = m.jobs; paint(); }, sync(m) { enqueue(m.ids, m.to); }, unsync: () => halt(), halt: () => DeviceFiles.stop(),
    async ask(m) { let a = null; try { a = await answers[m.what](m); } catch (e) { console.warn(m.what, e); } link.send({ t: 'ans', n: m.n, a }); }, ans: m => asks.get(m.n)?.(m.a),
    async give(m) { try { const d = decks.get(m.mark); if (!d) throw Error('The laptop no longer has that version'); await DeviceFiles.send(m.wifi ? lane.pipe : btPipe, d, { mark: m.mark, keep: m.keep, title: d.title, rev: m.rev }, m.ids); } catch (e) { link.send({ t: 'failed', n: m.n, why: e.message }); } }, failed(m) { if ([...due.values()].some(x => x.n === m.n)) failed(m.why); },
    lane: m => lane.join(m), nolane: m => lane.wait?.no(Error(m.why)), lanedown: () => lane.close()
  };
  const NAME = tablet ? 'Connect to laptop…' : 'Connect to tablet…', THERE = tablet ? 'Connect to tablet' : 'Connect to laptop';
  const join = makeJoin(port, link, { kept, keep, changed: () => paint(), words: { page: 'Side quest', open: tablet ? `open Side quest in the Windows app, choose <b>${THERE}</b> from ▾ beside Present,` : `open Side quest, choose <b>${THERE}</b> from ▾ beside Present`, alone: 'You can carry on from this laptop. The tablet catches up when it is back.', first: tablet ? `On the laptop, open Side quest in the Windows app and choose <b>${THERE}</b> from ▾ beside Present.` : '' } });

  /* ================================================================ what is on the screen: one dialog, the same on both */
  let dlg = null, shown = '', choosing = null; const B = (a, text, main, id) => `<button type="button" data-act="${a}"${id ? ` data-id="${esc(id)}"` : ''}${main ? ' class="primary"' : ''}>${esc(text)}</button>`;
  const cap = s => s[0].toUpperCase() + s.slice(1), can = () => [...new Set([...mine.keys(), ...far.keys()])].filter(id => ['send', 'get'].includes(stateOf(id).k));
  function rows() {
    const ids = [...new Set([...mine.keys(), ...far.keys()])], at = id => Math.max(mine.get(id)?.updated || 0, far.get(id)?.updated || 0), rank = id => id === deck.id ? 0 : stateOf(id).k !== 'same' ? 1 : 2; ids.sort((a, b) => rank(a) - rank(b) || at(b) - at(a));
    const notesNow = new Map(jobs.notes), html = ids.map(id => {
      const e = mine.get(id) || far.get(id), s = stateOf(id), now = jobs.now?.id === id ? jobs.now : null, waits = jobs.wait.includes(id); let text, cls = s.k === 'same' ? 'good' : s.k === 'both' ? 'bad' : '', b = '', more = '';
      if (now) { text = now.stage === 'server' ? 'Looking on the server' : now.stage === 'join' ? 'Connecting the two over Wi-Fi. The laptop leaves its own Wi-Fi until this is done' : `${now.to === role ? 'Getting' : 'Sending'} it over ${now.wifi ? 'Wi-Fi' : 'Bluetooth'}, <span data-left></span>`; more = (now.note ? `<p class="tw-note">${esc(now.note)}</p>` : '') + (now.stage === 'move' ? '<div class="tw-bar" role="progressbar"><i></i></div>' : ''); }
      else if (waits) text = 'Waiting its turn';
      else {
        text = s.k === 'same' ? 'Same on both' : s.files ? `${s.k === 'get' ? 'An attachment is missing here' : `The ${other} lacks an attachment`}` : s.only ? `Only on ${s.k === 'send' ? 'this ' + role : 'the ' + other}` : s.k === 'both' ? 'Changed on both' : `Newer on ${s.k === 'send' ? 'this ' + role : 'the ' + other}`;
        b = PR.on ? '' : s.k === 'same' ? B('present', 'Present', 0, id) : s.k === 'both' ? (choosing === id ? '' : B('choose', 'Choose…', 0, id)) : B('sync', 'Sync', 0, id); if (notesNow.has(id)) more = `<p class="tw-note">${esc(notesNow.get(id))}</p>`;
        if (s.k === 'both' && choosing === id && !PR.on) { const [t, l] = tablet ? [mine.get(id), far.get(id)] : [far.get(id), mine.get(id)]; more += `<p>Which one should both have? The other is kept as a copy.</p><div class="tw-two">${B('usetablet', `The tablet’s, changed ${ago(t.updated)}`, 0, id)}${B('uselaptop', `The laptop’s, changed ${ago(l.updated)}`, 0, id)}</div>`; }
      }
      return `<li class="${id === deck.id ? 'open' : ''}"><i class="tw-dot ${now || waits ? 'wait' : cls || 'wait'}"></i><div><b>${esc(e.title || 'Untitled')}</b><small>${text}${id === deck.id && !now ? ' · open here' : ''}</small></div>${b}${more ? `<div class="tw-more">${more}</div>` : ''}</li>`;
    });
    if (deck.demo && !TWIN.guest) html.unshift(`<li class="open"><i class="tw-dot good"></i><div><b>${esc(deck.title)}</b><small>Example, open here. It is sent when you present it</small></div>${PR.on ? '' : B('presentopen', 'Present')}</li>`); return html.join('');
  }
  const wrong = () => peer.page === 'sidequest' ? '<h2>The two apps are different versions</h2><p>Update Linkboard on both, then connect again.</p>' : `<h2>The ${other} has something else open</h2><p>Open Side quest there and choose <b>${THERE}</b>.</p>`;
  function body() {
    if (!peer) return `<div class="tw-say">${join.view(!!lostAt)[2]}</div>`; if (!peer.ok) return `<div class="tw-say">${wrong()}</div>`; const ready = scanned && told, n = ready ? can().filter(id => id !== jobs.now?.id && !jobs.wait.includes(id)).length : 0, busy = jobs.now || jobs.wait.length;
    const clash = ready ? [...mine.keys()].filter(id => stateOf(id).k === 'both').length : 0, all = ready ? new Set([...mine.keys(), ...far.keys()]).size : 0, sum = !ready ? 'Comparing the presentations…' : !all ? 'Neither device has a presentation of its own yet.' : n || busy ? 'Sync brings both to the newest version.' : clash ? 'Both were changed since they last agreed. Choose which version to keep.' : all === 1 ? 'Your presentation is the same on both.' : `All ${all} presentations are the same on both.`;
    return `<header><div><h2>Connected to ${esc(peer.name)}</h2><p>${sum}</p></div>${PR.on ? '' : busy ? B('unsync', 'Stop') : n > 1 ? B('syncall', `Sync all ${n}`, 1) : ''}</header>${!control ? `<p class="tw-off">Tablet control is turned off${tablet ? ' on the laptop' : ''}. ${tablet ? 'Slides you present here do not show there.' : B('control', 'Turn it on')}</p>` : ''}${ready ? `<ul>${rows()}</ul>` : ''}`;
  }
  function paint() {
    if (!active) return; if (dlg?.open) {
      const foot = `${!tablet && screens.length > 1 ? `<label>Slides on <select data-screen>${screens.map(s => `<option value="${s.id}"${s.id === (kept.screen ?? screens.find(x => x.here)?.id) ? ' selected' : ''}>${esc(s.label)}</option>`).join('')}</select></label>` : ''}${!tablet && peer ? B('other', 'Change tablet') : ''}${B('off', peer ? 'Disconnect' : tablet ? 'Stop waiting' : 'Stop')}${B('close', 'Close', 1)}`;
      const all = `<div class="tw-in">${body()}</div><footer>${foot}</footer>`; if (all !== shown) { shown = all; const f = document.activeElement, sel = f?.dataset?.act && dlg.contains(f) ? `[data-act="${f.dataset.act}"]${f.dataset.id ? `[data-id="${CSS.escape(f.dataset.id)}"]` : ''}` : '', top = dlg.querySelector('.tw-in')?.scrollTop || 0; dlg.innerHTML = all; dlg.querySelector('.tw-in').scrollTop = top; if (sel) dlg.querySelector(sel)?.focus(); }
    } gauge();
  }
  /* Only the numbers move while something is on its way, so that a button is never replaced under a finger. */
  function gauge() { const j = jobs.now, i = dlg?.querySelector('.tw-bar i'), t = dlg?.querySelector('[data-left]'); if (j && i) i.style.width = (j.part * 100).toFixed(1) + '%'; if (j && t) t.textContent = j.left + ' left'; chips(); }
  const pct = f => Math.round(100 * f.n / (f.of || 1)) + '%';
  /* [colour, words, button] */
  function stateNow() {
    if (!peer) return ['wait', TWIN.on ? `${cap(other)} out of reach` : lostAt ? 'Reconnecting' : join.view()[0]]; if (!peer.ok) return ['bad', peer.name]; if (!control) return ['', 'Tablet control off']; if (TWIN.on) return ['good', PR.on && tablet ? 'Showing on ' + peer.name : peer.name];
    if (PR.on) { if (flow) return ['wait', `Sending the slides, ${pct(flow)}`]; if (calling?.slow) return ['bad', `Not on the ${other}`, ['supply', 'Send, ' + time(secs(calling.size))]]; return calling ? ['wait', `Starting the ${other}`] : ['', `Only shown here`, ['call', `Show on the ${other}`]]; }
    if (want) return ['wait', flow ? `Getting the slides, ${pct(flow)}` : 'Getting the slides']; if (jobs.now) return ['wait', jobs.now.stage === 'move' ? `Syncing, ${Math.round(jobs.now.part * 100)}%` : 'Syncing']; return ['good', peer.name];
  }
  const spot = () => { const [c, text] = stateNow(); return `<i class="tw-dot ${c}"></i><span>${esc(text)}</span>`; };
  TWIN.row = () => { if (!tablet || !active) return ''; const b = stateNow()[2]; return `<div class="ps tw-row"><div>${spot()}</div>${b ? `<button type="button" data-tw="${b[0]}">${esc(b[1])}</button>` : ''}</div>`; };
  /* The laptop's own bar: the way to turn the tablet off, always one click away. */
  function barNow() { if (tablet) return [stateNow()[1], '', `<i class="tw-dot ${stateNow()[0]}"></i>`]; const [c, , b] = stateNow(), [act, text] = !control ? ['control', 'Turn on tablet'] : b && peer?.ok ? b : ['control', 'Turn off tablet']; return [control ? 'The tablet can move the slides and draw. Turn that off if it gets in the way' : 'Let the tablet move the slides and draw again', act, `<i class="tw-dot ${c}"></i> ${esc(text)}`]; }
  let chip = null, meet = null, rowWas = '';
  function chips() {
    if (!chip) { chip = document.createElement('button'); chip.className = 'tb tw-chip'; chip.type = 'button'; chip.onclick = openUp; $('#actions').insertBefore(chip, $('#actions [data-cmd=present-start]')); meet = document.createElement('button'); meet.type = 'button'; meet.className = 'tw-meet'; $('#meetingBar .meetRow').insertBefore(meet, $('#moreMeeting')); }
    chip.hidden = !active; meet.hidden = !active || !tablet && !peer && !TWIN.on; const h = spot(); if (chip.dataset.h !== h) { chip.dataset.h = h; chip.innerHTML = h; chip.title = stateNow()[1]; } const [tip, act, face] = barNow(); if (meet.dataset.h !== act + face) { meet.dataset.h = act + face; meet.dataset.tw = act || 'open'; meet.innerHTML = face; meet.title = tip; if (tablet) meet.setAttribute('aria-label', tip); }
    const row = $('#ppanel .tw-row'), now = TWIN.row(); if (PR.on && now !== rowWas) { rowWas = now; if (row) row.outerHTML = now; else if (PR.panel && now) renderPanel(); }
  }
  const PRESS = { open: () => openUp(), call: () => call(), supply: () => supply(), control: () => setControl(!control) };
  presentEl.addEventListener('click', e => { const b = e.target.closest('[data-tw]'); if (b) { e.stopPropagation(); PRESS[b.dataset.tw]?.(); } }, true);

  const syncUp = (ids, to) => tablet ? enqueue(ids, to) : link.send({ t: 'sync', ids, to });
  async function press(e) {
    const b = e.target.closest('button'); if (!b) return; if (b.dataset.act === 'other' && peer) await port.drop(); if (await join.press(b)) return; const { act, id } = b.dataset;
    if (act === 'close') dlg.close(); else if (act === 'off') end(); else if (act === 'control') setControl(!control); else if (act === 'syncall') syncUp(can()); else if (act === 'sync') syncUp([id]); else if (act === 'unsync') tablet ? halt() : link.send({ t: 'unsync' });
    else if (act === 'choose') { choosing = id; paint(); } else if (act === 'usetablet' || act === 'uselaptop') { choosing = null; syncUp([id], act === 'usetablet' ? 'laptop' : 'tablet'); paint(); }
    else if (act === 'present' || act === 'presentopen') { if (id && deck.id !== id && !openDeck(LIB.load(id))) return; dlg.close(); present(firstSlide()); }
  }
  async function begin() { if (!started) { started = true; await link.start(); } if (active) return; active = true; screens = await stage?.screens().catch(() => []) || []; if (!screens.some(s => s.id === kept.screen)) delete kept.screen; join.begin(); paint(); }
  async function openUp() {
    if (!dlg) { dlg = document.createElement('dialog'); dlg.id = 'twindlg'; dlg.className = 'pl-dlg'; document.body.append(dlg); dlg.onclick = e => { if (e.target === dlg) dlg.close(); else press(e); }; dlg.onclose = () => { choosing = null; shown = ''; }; dlg.onchange = e => { if (e.target.matches('[data-screen]')) { kept.screen = +e.target.value; keep(); } }; }
    if (!dlg.open) dlg.showModal(); await begin(); paint();
  }
  async function end() { if (TWIN.on) part(); active = false; queue = []; job?.no(Error('Stopped')); DeviceFiles.stop(); lane.close(); peer = null; want = calling = flow = null; lostAt = 0; delete kept.on; keep(); if (dlg?.open) dlg.close(); chips(); if (PR.panel && PR.on) renderPanel(); await join.end(); }
  addEventListener('pagehide', () => { if (active) port.close(); });
  /* Connected not long ago, and not disconnected since: it connects again by itself, also after a change of app. */
  if (Date.now() - (kept.on || 0) < 12 * 3600e3) setTimeout(begin, 600);
  const label = () => peer?.ok ? { label: `Connected to ${peer.name}…`, fn: openUp } : { label: NAME, fn: openUp };
  return { menu: () => [{ sep: true }, label()], more: () => tablet ? [label()] : active && (peer || TWIN.on) ? [{ label: control ? 'Turn off tablet control' : 'Turn on tablet control', fn: () => setControl(!control) }] : [], open: openUp, link, control: setControl, get state() { return { active, peer, control, calling, want, flow, showing, jobs, queue, mine, far, lead: TWIN.lead, on: TWIN.on, sim: TWIN.sim, rate, stateOf }; } };
})();
