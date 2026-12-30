/* ------------------------------------------------------------------ a tablet and a laptop, connected
   The same in every app, and it stays connected when either one changes app. Each shows which documents are the same on
   both and can bring the others into step, whichever app they belong to. What is open on one can be opened on the other,
   at the same place, and while both have it open each change goes across by itself. A talk on both is in
   sidequest/two-devices.js, a parts list on two screens in partlist/screens.js. See docs/TWO-DEVICES.md for the rules.

   `app` says what the page can do, all of it optional but `page`:
     page, off            which app this is, and whether there is nothing to connect here
     chip(el)             puts the button that shows the connection in the title bar
     at(), to(at, exact)  where a person is in the open document, and going there. `exact`: it is this same screen, so
                          everything can be put back as it was
     using()              somebody is typing where a change from the other device would get in the way
     presenting(), taken()   a talk is on, or about to be
     hello(), up(m, gone), fell(), down(was), message(m), H   its own part in the messages
     state(), row(…), foot(), press(act, id)                  its own part in what is shown */
function makePair(app) {
  const K = window.Capacitor?.Plugins, role = app.off || window.parent !== window ? null : nativeApp && K?.BluetoothLink ? 'tablet' : window.desktop?.tablet ? 'laptop' : null, tablet = role === 'tablet', other = tablet ? 'laptop' : 'tablet';
  if (!role) return { role: null, menu: () => [], label: () => null, say: () => false, on: false };
  const V = Places.versions, box = { get(k) { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } }, KEY = 'sidequest.twin';
  const kept = box.get(KEY), keep = () => box.set(KEY, kept), nap = ms => new Promise(r => setTimeout(r, ms)), cap = s => s[0].toUpperCase() + s.slice(1), once = sessionStorage, presenting = () => !!app.presenting?.(), taken = () => !!app.taken?.();
  if (!tablet && !kept.device) kept.device = box.get('bluetooth-test').device; kept.base ||= {};
  const port = linkPorts[role](), held = new Map() /* the versions at hand, by fingerprint */;
  let started = false, active = false, peer = null, version = '', control = once.getItem('pair.control') !== 'off' /* the laptop lets the tablet in */, lostAt = 0;
  (tablet ? K.AppUpdates : window.desktop.updates)?.installed?.().then(r => { version = r.version; }, () => {});

  /* ================================================================ which documents are the same on both
     A version is known by a fingerprint of what is in it. Each device tells the other what it has, and both compare. */
  const keyOf = (kind, id) => kind === 'deck' ? id : kind + '/' + id, open = () => { const A = V.app(), id = A?.id(); return id ? { kind: A.kind, id, key: keyOf(A.kind, id), title: A.title() } : null; };
  const about = (kind, id) => { const r = V.record(kind, id), m = V.mark(kind, id), d = V.read(kind, id); return { updated: d?.updated || d?.updatedAt || V.listed(kind).get(id) || 0, rev: r?.type === 'server' ? r.rev || 0 : 0, clean: !!m && r?.type === 'server' && r.mark === m, base: kept.base[keyOf(kind, id)] || null }; };
  const hold = (mark, kind, d) => { held.delete(mark); held.set(mark, { kind, d }); while (held.size > 6) held.delete(held.keys().next().value); };
  const mine = new Map(), far = new Map(); let scanned = false, told = false, scanning = null, scanAgain = false, scanT = 0;
  const line = ({ raw: _r, rec: _c, ...e }) => ({ ...e, base: kept.base[e.key] || null });
  function scan(all) { if (scanning) { scanAgain ||= all ? 'all' : true; return scanning; } return scanning = look(all).catch(e => console.error('compare', e)).then(() => { scanning = null; if (scanAgain) { const a = scanAgain === 'all'; scanAgain = false; return scan(a); } }); }
  const soon = ms => { clearTimeout(scanT); scanT = setTimeout(scan, ms); };
  async function look(all) {
    if (!link.on || presenting() && !all) return; const list = V.docs(), here = new Set(list.map(x => keyOf(...x))), out = [], gone = [...mine.keys()].filter(k => !here.has(k)); for (const k of gone) mine.delete(k);
    for (const [kind, id] of list) {
      const key = keyOf(kind, id), raw = V.raw(kind, id), rec = JSON.stringify(V.record(kind, id)), was = mine.get(key); if (was?.raw === raw && was.rec === rec) continue; const d = V.read(kind, id); if (!d || d.demo || d.example) continue; const files = await DeviceFiles.list(kind, d), has = new Set(files.map(f => f[0]));
      mine.set(key, { raw, rec, key, kind, id, title: d.title, mark: V.mark(kind, id), ...about(kind, id), files, miss: DeviceFiles.ids(d).filter(f => !has.has(f)) }); out.push(key); await nap(0);
    }
    scanned = true; const send = all ? [...mine.keys()] : out; if (link.on && (all || out.length || gone.length)) {
      agree(); for (let i = 0; i === 0 || i < send.length; i += 25) link.send({ t: 'have', first: !!all && !i, last: i + 25 >= send.length, list: send.slice(i, i + 25).map(k => line(mine.get(k))), gone: i ? [] : gone }); paint();
    } settle();
  }
  function heardHave(m) { if (m.first) { far.clear(); told = false; } for (const e of m.list) far.set(e.key, e); for (const k of m.gone) far.delete(k); if (m.last) told = true; agree(); paint(); settle(); }
  /* What both had the last time they were the same tells later which of them has changed. */
  function agree() { let n = 0; for (const [k, a] of mine) if (far.get(k)?.mark === a.mark && kept.base[k] !== a.mark) { kept.base[k] = a.mark; n++; } if (n) { const all = Object.keys(kept.base); if (all.length > 400) for (const k of all) if (!mine.has(k) && !far.has(k)) delete kept.base[k]; keep(); } }
  /* Seen from here: does the newer one go out or come in? Work on both sides since they last agreed is nobody's to overwrite. */
  function newer(a, b) {
    if (b.mark === a.base) return 'send'; if (a.mark === b.base) return 'get'; if (a.rev && b.rev) { if (a.rev > b.rev && b.clean || a.rev === b.rev && b.clean && !a.clean) return 'send'; if (b.rev > a.rev && a.clean || a.rev === b.rev && a.clean && !b.clean) return 'get'; } return 'both';
  }
  function stateOf(key) {
    const a = mine.get(key), b = far.get(key); if (!b) return { k: 'send', only: true }; if (!a) return { k: 'get', only: true }; if (a.mark !== b.mark) return { k: newer(a, b) };
    const has = (e, ids) => e.files.some(([f]) => ids.includes(f)); return has(a, b.miss) ? { k: 'send', files: true } : has(b, a.miss) ? { k: 'get', files: true } : { k: 'same' };
  }
  /* What is open here is told to the other one. While both have the same document open, a change goes across as soon as it is saved. */
  const both = () => { const o = open(); return o && peer?.open?.key === o.key ? o.key : null; }; let toldOpen = '', lastRaw = null, ticks = 0;
  function tellOpen() { const o = open(), t = JSON.stringify(o); if (t !== toldOpen && link.on) { toldOpen = t; link.send({ t: 'now', open: o }); lastRaw = null; paint(); app.pairOpen?.(); soon(60); } }
  setInterval(() => {
    if (!peer?.ok) return; tellOpen(); if (Date.now() - kept.on > 36e5) { kept.on = Date.now(); keep(); } if (presenting()) return;
    if (both()) { const o = open(), raw = V.raw(o.kind, o.id); if (raw !== lastRaw) { lastRaw = raw; scan(); return; } } if (++ticks % 8 === 0 && !document.hidden) scan();
  }, 500);

  /* ================================================================ bringing them into step
     The tablet keeps the list of what is still to be done, whichever device asked, and does one after the other. Each
     goes by way of the server if it is there, and otherwise from device to device. */
  let queue = [], running = false, job = null, jobs = { now: null, wait: [], notes: [] }, noWifi = false, toldAt = 0, askN = 0; const notes = new Map(), asks = new Map(), due = new Map(), rested = new Map();
  const ask = (what, body, ms = 8000) => new Promise(ok => { const n = ++askN, end = v => { clearTimeout(late); asks.delete(n); ok(v); }, late = setTimeout(() => end(null), ms); asks.set(n, end); link.send({ t: 'ask', n, what, ...body }); });
  const answers = {
    lacks: async m => DeviceFiles.lacks(m.kind, m.files), async weigh(m) { const h = held.get(m.mark); return h ? DeviceFiles.weight(h.kind, h.d, m.mark, m.ids) : 0; },
    async settle(m) { const a = m.quick ? about(m.kind, m.id) : await settled(m.kind, m.id), d = V.read(m.kind, m.id), mark = V.mark(m.kind, m.id); hold(mark, m.kind, d); return { ...a, mark, files: await DeviceFiles.list(m.kind, d) }; },
    async fetch(m) { return fromServer(m.kind, m.id, m.rev, m.mark); }
  };
  const isOpen = (kind, id) => V.app().kind === kind && V.app().id() === id && !taken();
  /* Work that is still on its way to the server goes first, so that the other device can get it there. */
  const settled = async (kind, id) => { if (isOpen(kind, id)) await V.app().flush(); const a = about(kind, id); if (a.rev && !a.clean) await Promise.race([V.push(kind, id), nap(5000)]); return about(kind, id); };
  async function fromServer(kind, id, rev, mark) { const d = await V.get(kind, id, rev); if (!d || V.markOf(d) !== mark) return false; await install(kind, d, { rev }); return true; }
  /* A newer version goes where the app keeps its documents. Work here that is nowhere else is kept beside it. One that
     comes by itself never replaces work the sender did not know of, and never comes in the middle of something. */
  async function install(kind, d, w) {
    const A = V.app(); if (w.auto) { for (let n = 0; isOpen(kind, d.id) && ((app.using ? app.using() : V.typing()) || A.busy?.()); n++) { if (n > 20) throw Error('In use'); await nap(150); } if (isOpen(kind, d.id)) await A.flush(); if ((V.mark(kind, d.id) || null) !== (w.was || null)) throw Error('Changed here too'); }
    const show = isOpen(kind, d.id), at = show ? app.at?.() : null; app.passing?.(true); try { const copy = await V.put(kind, d, w.rev, show, kept.base[keyOf(kind, d.id)]); if (show) app.to?.(at, true); if (copy) toast(`Your other version is kept as “${copy}”`); } finally { app.passing?.(false); } await scan();
  }
  function enqueue(keys, to) { for (const key of keys) { const s = stateOf(key), where = to || (s.k === 'send' ? other : s.k === 'get' ? role : null); if (where && !queue.some(j => j.key === key && !j.auto)) { notes.delete(key); queue = queue.filter(j => j.key !== key || j === job); queue.push({ key, to: where }); } } tell(); work(); }
  const pause = () => { if (!tablet) return; if (job) { job.no(Error('Paused')); DeviceFiles.stop(); link.send({ t: 'halt' }); } lane.close(); };
  function halt() { queue = []; const j = job; job = null; j?.no(Error('Stopped')); DeviceFiles.stop(); lane.close(); link.send({ t: 'halt' }); tell(); }
  async function work() {
    if (!tablet || running) return; running = true;
    try {
      while (queue.length && link.on && !presenting() && !taken()) {
        const j = job = queue[0], e = mine.get(j.key) || far.get(j.key); if (!e) { queue.shift(); continue; } Object.assign(j, { kind: e.kind, id: e.id, stage: 'server', n: 0, of: 0, t0: 0, wifi: false, note: '' }); const stopped = new Promise((_, no) => { j.no = no; }); stopped.catch(() => {}); tell();
        try { await Promise.race([j.to === 'laptop' ? toLaptop(j) : toTablet(j), stopped]); notes.delete(j.key); if (queue[0] === j) queue.shift(); } catch (e) { if (job !== j) continue; if (!link.on || taken()) break; queue.shift(); if (j.auto) rested.set(j.key, { pair: pairOf(j.key), at: Date.now() }); else notes.set(j.key, e.message); }
        lane.close(); job = null; await scan(); tell();
      }
    } finally { running = false; job = null; lane.close(); tell(); }
  }
  const pairOf = key => mine.get(key)?.mark + ' ' + far.get(key)?.mark, btPipe = { write: text => link.write(text), piece: 9000, ahead: 40000 };
  async function toLaptop(j) {
    const { kind, id } = j, a = j.auto ? about(kind, id) : await settled(kind, id), d = V.read(kind, id); if (!d) throw Error('It is no longer on this tablet'); const mark = V.mark(kind, id); hold(mark, kind, d); if (!j.auto && a.rev && a.clean && await ask('fetch', { kind, id, rev: a.rev, mark }, 130000)) return;
    const ids = await ask('lacks', { kind, files: await DeviceFiles.list(kind, d) }); if (!ids) throw Error('The laptop did not answer'); const info = { kind, mark, keep: true, title: d.title, rev: a.clean ? a.rev : 0, ...(j.auto && { auto: 1, was: far.get(j.key)?.mark }) };
    await carry(j, await DeviceFiles.weight(kind, d, mark, ids), pipe => DeviceFiles.send(pipe, d, info, ids, progress));
  }
  async function toTablet(j) {
    const { kind, id } = j, was = V.mark(kind, id), e = await ask('settle', { kind, id, quick: j.auto }, 12000); if (!e?.mark) throw Error('The laptop did not answer'); if (!j.auto && e.rev && e.clean && await fromServer(kind, id, e.rev, e.mark)) return;
    const lacks = () => DeviceFiles.lacks(kind, e.files); await carry(j, await ask('weigh', { mark: e.mark, ids: await lacks() }, 30000) || 0, async (_, wifi) => { const ids = await lacks(); return new Promise((ok, no) => { const n = ++askN; due.set(e.mark, { ok, no, n }); link.send({ t: 'give', n, mark: e.mark, ids, keep: true, rev: e.clean ? e.rev : 0, wifi, ...(j.auto && { auto: 1, was }) }); }); });
  }
  /* Over a minute by Bluetooth goes over Wi-Fi, and by Bluetooth all the same if that does not work. */
  async function carry(j, size, go) {
    if (size > 60000) await speed(); if (job !== j) throw Error('Stopped'); if (j.auto && secs(size) > 20) throw Error('Too much to send by itself');
    if (secs(size) > 60 && K.WifiLane && peer?.lane && !noWifi) try { Object.assign(j, { wifi: true, stage: 'join' }); tell(); const pipe = await lane.open(); if (job !== j) throw Error('Stopped'); Object.assign(j, { stage: 'move', of: size, t0: performance.now() }); tell(); return await go(pipe, true); } catch (e) { due.clear(); lane.close(); DeviceFiles.stop(); if (job !== j || !link.on || taken()) throw e; noWifi = true; j.note = `${e.message.replace(/\.$/, '')}. Using Bluetooth.`; }
    Object.assign(j, { wifi: false, stage: 'move', n: 0, of: size, t0: performance.now() }); tell(); await go(btPipe, false);
  }
  function progress(n, of) { if (tablet && job?.stage === 'move') { Object.assign(job, { n, of: of || job.of }); if (performance.now() - toldAt > 250 || n >= of) { toldAt = performance.now(); tell(); } } else app.progress?.(n, of); }
  function tell() {
    if (!tablet) return; const j = job?.auto ? null : job; jobs = { now: j && { key: j.key, to: j.to, stage: j.stage, wifi: j.wifi, note: j.note, part: j.of ? Math.min(1, j.n / j.of) : 0, left: j.stage === 'move' ? leftOf(j) : '' }, wait: queue.filter(x => x !== job && !x.auto).map(x => x.key), notes: [...notes] }; link.send({ t: 'jobs', jobs }); paint(); settle();
  }
  /* ---- how long it takes. The first message after a pause wakes the radio, so two go ahead of the ones that are timed. */
  let rate = 0; const WIFI = 6e6, wire = n => n * 1.36 + 2000, secs = n => wire(n) / (rate || 60000), time = s => s < 8 ? 'a few seconds' : s < 55 ? `about ${Math.ceil(s / 10) * 10} seconds` : s < 90 ? 'about a minute' : `about ${Math.round(s / 60)} minutes`;
  const leftOf = ({ n, of, t0, wifi }) => { const spent = (performance.now() - t0) / 1000; return time(n > of * .04 && spent > 1.5 ? (of - n) * spent / n : wifi ? wire(of - n) / WIFI : secs(of - n)); };
  async function speed() { if (rate) return; await link.ping(); await link.ping(); let a = 1e9, b = 1e9; const pad = 'x'.repeat(24000); for (let i = 0; i < 2; i++) { a = Math.min(a, await link.ping() || 1e9); b = Math.min(b, await link.ping({ pad }) || 1e9); } if (b < 1e9) rate = Math.min(4e6, Math.max(4000, 24000 / Math.max(b - a, 4) * 1000)); }
  /* A version has arrived whole. */
  async function arrived(d, w) { hold(w.mark, w.kind, d); try { if (w.keep && !d.demo) await install(w.kind, d, w); } catch (e) { due.get(w.mark)?.no(e); due.delete(w.mark); throw e; } due.get(w.mark)?.ok(); due.delete(w.mark); app.arrived?.(w.mark, d); }
  const failed = why => { for (const x of due.values()) x.no(Error(why)); due.clear(); };

  /* ---- Wi-Fi between the two, for something large: the tablet makes a network of its own, and tells the laptop its
     password over Bluetooth. It lasts as long as the transfer. */
  const lane = tablet ? {
    P: K.WifiLane, up: false, wait: null,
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

  /* ================================================================ going on with it on the other device
     What is open here is opened there at the same place, once the other one has this version. */
  let handing = null; const THERE = 'on the ' + other;
  async function handOver(key, extra) {
    const A = V.app(); if (!peer?.ok) return; let e = key && (mine.get(key) || far.get(key)); if (!key || key === open()?.key) { const id = await A.own(); if (!id || !await A.flush()) return; e = { key: keyOf(A.kind, id), kind: A.kind, id, at: { ...app.at?.(), ...extra } }; }
    if (!e) return; handing = { key: e.key, kind: e.kind, id: e.id, at: e.at || null, asked: false }; if (dlg?.open) dlg.close(); await scan(); settle();
  }
  function settle() {
    if (!scanned || !told || !peer?.ok) return; const h = handing, s = h && stateOf(h.key);
    if (h && (s.k === 'same' || s.k === 'get')) { handing = null; link.send({ t: 'open', kind: h.kind, id: h.id, at: h.at }); }
    else if (h && s.k === 'both') { handing = null; choosing = h.key; toast(`It was changed on both. Choose which one to go on with`); openUp(); }
    else if (h && !h.asked) { h.asked = true; jobs.notes = jobs.notes.filter(n => n[0] !== h.key); syncUp([h.key]); }
    else if (h) { const note = jobs.notes.find(n => n[0] === h.key); if (note && jobs.now?.key !== h.key && !jobs.wait.includes(h.key)) { handing = null; toast(note[1]); } }
    const k = tablet && !presenting() && !taken() && both(), a = k && stateOf(k).k, r = k && rested.get(k); if ((a === 'send' || a === 'get') && !queue.some(j => j.key === k) && !(r && r.pair === pairOf(k) && Date.now() - r.at < 2500)) { queue.unshift(...(job ? [] : [{ key: k, to: a === 'send' ? other : role, auto: true }])); work(); }
  }
  /* Another app: this page saves and makes way, and the next one opens it. */
  async function goTo(kind, then) { if (!await V.app().flush()) return false; if (then) once.setItem('pair.open', JSON.stringify(then)); location.href = V.pageOf(kind); return true; }
  async function openHere(m) {
    const A = V.app(); if (presenting() || taken()) throw Error('busy'); if (m.kind !== A.kind) { if (!await goTo(m.kind, m)) throw Error('unsaved'); return false; }
    const same = A.id() === m.id; if (!same) { if (!await A.flush()) throw Error('unsaved'); await A.open(m.id); } if (m.at) app.to?.(m.at); window.focus(); tellOpen(); return true;
  }
  let answer = null; const opened = (ok, why) => { answer = { t: 'opened', ok, why }; if (peer?.ok) { link.send(answer); answer = null; } };
  const WHY = { busy: `The ${other} is presenting`, unsaved: `The ${other} could not save what it has open`, gone: `It could not be opened ${THERE}` };

  /* ================================================================ the link */
  const PAGES = ['linkboard', 'sidequest', 'floorplan', 'plotline', 'partlist', 'guidebook'];
  function fell(why) { app.fell?.(); far.clear(); told = false; toldOpen = ''; for (const end of [...asks.values()]) end(null); job?.no(Error(why)); failed(why); DeviceFiles.stop(why); lane.close(); }
  const link = makeLink(port, {
    hello: () => ({ role, page: app.page, v: 4, version, lane: !!lane.P, control, open: open(), ...app.hello?.() }),
    up(m, name) {
      join.up(); kept.on = Date.now(); keep(); peer = { name: name || 'the ' + other, page: m.page, ok: PAGES.includes(m.page) && m.v === 4, version: m.version, lane: m.lane, open: m.open }; const gone = lostAt; lostAt = 0; rate = 0; noWifi = false; if (!peer.ok) return paint(); if (tablet) control = m.control !== false;
      toldOpen = ''; tellOpen(); app.up?.(m, gone); app.pairOpen?.(); if (answer) opened(answer.ok, answer.why); scan(true); work(); paint();
    },
    moved: () => fell('The other device changed to another app'),
    down(why, more, was) { join.down(why, more); fell('The connection was lost'); peer = null; if (was) lostAt = Date.now(); app.down?.(was); app.pairOpen?.(); paint(); },
    message(m) { if (DeviceFiles.types.includes(m.t)) return piece(m, btPipe); const f = H[m.t]; f ? f(m) : app.message?.(m); }
  });
  const H = {
    have: heardHave, jobs(m) { jobs = m.jobs; paint(); settle(); }, sync(m) { enqueue(m.keys, m.to); }, unsync: () => halt(), halt: () => DeviceFiles.stop(), now(m) { if (peer) { peer.open = m.open; lastRaw = null; paint(); app.pairOpen?.(); } },
    async ask(m) { let a = null; try { a = await answers[m.what](m); } catch (e) { console.warn(m.what, e); } link.send({ t: 'ans', n: m.n, a }); }, ans: m => asks.get(m.n)?.(m.a),
    async give(m) { try { const h = held.get(m.mark); if (!h) throw Error('The laptop no longer has that version'); await DeviceFiles.send(m.wifi ? lane.pipe : btPipe, h.d, { kind: h.kind, mark: m.mark, keep: m.keep, title: h.d.title, rev: m.rev, auto: m.auto, was: m.was }, m.ids); } catch (e) { link.send({ t: 'failed', n: m.n, why: e.message }); } }, failed(m) { if ([...due.values()].some(x => x.n === m.n)) failed(m.why); },
    lane: m => lane.join(m), nolane: m => lane.wait?.no(Error(m.why)), lanedown: () => lane.close(),
    open: m => openHere(m).then(done => { if (done) opened(true); }, e => opened(false, WHY[e.message] ? e.message : 'gone')), opened: m => toast(m.ok ? `Opened ${THERE}` : m.why === 'busy' ? WHY.busy : WHY[m.why] || WHY.gone), hand: () => handOver(),
    /* A talk was started on the other one while this one is in another app. Side quest takes it from there. */
    start: () => goTo('deck').then(ok => { if (!ok) link.send({ t: 'cannot', why: 'busy' }); }), app: m => app.hear?.(m.m), ...app.H
  };
  const CONNECT = tablet ? 'Connect to laptop' : 'Connect to tablet', CONNECT_THERE = tablet ? 'Connect to tablet' : 'Connect to laptop', HOW = `open Linkboard, press the logo at the top left and choose <b>${CONNECT_THERE}</b>`;
  const join = makeJoin(port, link, { kept, keep, changed: () => paint(), resume: true, words: { page: 'Linkboard', open: HOW, alone: 'You can carry on from this laptop. The tablet catches up when it is back.', first: tablet ? `On the laptop, ${HOW}.` : '' } });

  /* ================================================================ what is on the screen: one dialog, the same on both */
  let dlg = null, shown = '', choosing = null; const B = (a, text, main, key) => `<button type="button" data-act="${a}"${key ? ` data-key="${esc(key)}"` : ''}${main ? ' class="primary"' : ''}>${esc(text)}</button>`;
  const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : 'on ' + new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); };
  const all = () => [...new Set([...mine.keys(), ...far.keys()])], can = () => all().filter(k => ['send', 'get'].includes(stateOf(k).k)), of = k => mine.get(k) || far.get(k);
  function row(key, talking) {
    const e = of(key), s = stateOf(key), now = jobs.now?.key === key ? jobs.now : null, waits = jobs.wait.includes(key), here = open()?.key === key, there = peer.open?.key === key, own = e.kind === V.app().kind, note = new Map(jobs.notes).get(key); let text, cls = s.k === 'same' ? 'good' : s.k === 'both' ? 'bad' : 'wait', b = '', more = '';
    if (now) { text = now.stage === 'server' ? 'Looking on the server' : now.stage === 'join' ? 'Connecting the two over Wi-Fi. The laptop leaves its own Wi-Fi until this is done' : `${now.to === role ? 'Getting' : 'Sending'} it over ${now.wifi ? 'Wi-Fi' : 'Bluetooth'}, <span data-left></span>`; more = (now.note ? `<p class="tw-note">${esc(now.note)}</p>` : '') + (now.stage === 'move' ? '<div class="tw-bar" role="progressbar"><i></i></div>' : ''); }
    else if (waits) text = 'Waiting its turn';
    else {
      text = s.k === 'same' ? 'Same on both' : s.files ? `${s.k === 'get' ? 'An attachment is missing here' : `The ${other} lacks an attachment`}` : s.only ? `Only on ${s.k === 'send' ? 'this ' + role : 'the ' + other}` : s.k === 'both' ? 'Changed on both' : `Newer on ${s.k === 'send' ? 'this ' + role : 'the ' + other}`; if (note) more = `<p class="tw-note">${esc(note)}</p>`;
      if (!talking) {
        b = s.k === 'both' ? (choosing === key ? '' : B('choose', 'Choose…', 0, key)) : s.k !== 'same' ? B('sync', 'Sync', 0, key) : app.row?.(e) || ''; if (s.k !== 'both') { if (there && !here) b += B('take', 'Open here', 0, key); else if (!there && (here || !b)) b += B('hand', `Open ${THERE}`, 0, key); }
        if (s.k === 'both' && choosing === key) { const [t, l] = tablet ? [mine.get(key), far.get(key)] : [far.get(key), mine.get(key)]; more += `<p>Which one should both have? The other is kept as a copy.</p><div class="tw-two">${B('usetablet', `The tablet’s, changed ${ago(t.updated)}`, 0, key)}${B('uselaptop', `The laptop’s, changed ${ago(l.updated)}`, 0, key)}</div>`; }
      }
    }
    return `<li class="${here ? 'open' : ''}"><i class="tw-dot ${now || waits ? 'wait' : cls}"></i><div><b>${esc(e.title || 'Untitled')}</b><small>${own ? '' : cap(V.noun(e.kind)) + ' · '}${text}${now ? '' : here && there ? ' · open on both' : here ? ' · open here' : there ? ` · open ${THERE}` : ''}</small></div>${b ? `<div class="tw-do">${b}</div>` : ''}${more ? `<div class="tw-more">${more}</div>` : ''}</li>`;
  }
  function rows() {
    const at = k => Math.max(mine.get(k)?.updated || 0, far.get(k)?.updated || 0), o = open()?.key, rank = k => k === o ? 0 : k === peer.open?.key ? 1 : stateOf(k).k !== 'same' ? 2 : 3, ids = all().sort((a, b) => rank(a) - rank(b) || at(b) - at(a)), first = k => of(k).kind === V.app().kind || k === peer.open?.key, own = ids.filter(first), rest = ids.filter(k => !first(k)), talking = presenting();
    return (o ? '' : app.example?.(B) ?? (V.app().title?.() ? `<li class="open"><i class="tw-dot"></i><div><b>${esc(V.app().title())}</b><small>Open here, not among your own documents yet</small></div><div class="tw-do">${B('hand', `Open ${THERE}`)}</div></li>` : '')) + own.map(k => row(k, talking)).join('') + (rest.length ? `<li class="tw-h">From the other apps</li>` : '') + rest.map(k => row(k, talking)).join('');
  }
  const wrong = () => PAGES.includes(peer.page) ? '<h2>The two apps are different versions</h2><p>Update Linkboard on both, then connect again.</p>' : `<h2>The ${other} has the Bluetooth test open</h2><p>Open one of the apps there. It then connects by itself.</p>`;
  function body() {
    if (!peer) return `<div class="tw-say">${join.view(!!lostAt)[2]}</div>`; if (!peer.ok) return `<div class="tw-say">${wrong()}</div>`; const ready = scanned && told, n = ready ? can().filter(k => k !== jobs.now?.key && !jobs.wait.includes(k)).length : 0, busy = jobs.now || jobs.wait.length;
    const clash = ready ? all().filter(k => stateOf(k).k === 'both').length : 0, N = ready ? all().length : 0, sum = !ready ? 'Comparing the documents…' : !N ? 'Neither device has a document of its own yet.' : n || busy ? 'Sync brings both to the newest version.' : clash ? 'Both were changed since they last agreed. Choose which version to keep.' : N === 1 ? 'Your document is the same on both.' : `All ${N} documents are the same on both.`;
    return `<header><div><h2>Connected to ${esc(peer.name)}</h2><p>${sum}</p></div>${presenting() ? '' : busy ? B('unsync', 'Stop') : n > 1 ? B('syncall', `Sync all ${n}`, 1) : ''}</header>${app.top?.(B) || ''}${ready ? `<ul>${rows()}</ul>` : ''}`;
  }
  function paint() {
    if (!active) return; if (dlg?.open) {
      const foot = `${app.foot?.() || ''}${!tablet && peer ? B('other', 'Change tablet') : ''}${B('off', peer ? 'Disconnect' : tablet ? 'Stop waiting' : 'Stop')}${B('close', 'Close', 1)}`;
      const html = `<div class="tw-in">${body()}</div><footer>${foot}</footer>`; if (html !== shown) { shown = html; const f = document.activeElement, sel = f?.dataset?.act && dlg.contains(f) ? `[data-act="${f.dataset.act}"]${f.dataset.key ? `[data-key="${CSS.escape(f.dataset.key)}"]` : ''}` : '', top = dlg.querySelector('.tw-in')?.scrollTop || 0; dlg.innerHTML = html; dlg.querySelector('.tw-in').scrollTop = top; if (sel) dlg.querySelector(sel)?.focus(); }
    } gauge();
  }
  /* Only the numbers move while something is on its way, so that a button is never replaced under a finger. */
  function gauge() { const j = jobs.now, i = dlg?.querySelector('.tw-bar i'), t = dlg?.querySelector('[data-left]'); if (j && i) i.style.width = (j.part * 100).toFixed(1) + '%'; if (j && t) t.textContent = j.left + ' left'; chips(); }
  /* [colour, words, button] */
  function stateNow() {
    const own = app.state?.(peer, lostAt); if (own) return own; if (!peer) return ['wait', lostAt ? 'Reconnecting' : join.view()[0]]; if (!peer.ok) return ['bad', peer.name];
    if (jobs.now) return ['wait', jobs.now.stage === 'move' ? `Syncing, ${Math.round(jobs.now.part * 100)}%` : 'Syncing']; if (scanned && told && both() && stateOf(both()).k === 'both') return ['bad', 'Changed on both']; return ['good', peer.name];
  }
  const spot = () => { const [c, text] = stateNow(); return `<i class="tw-dot ${c}"></i><span>${esc(text)}</span>`; };
  let chip = null;
  function chips() {
    if (!chip) { chip = document.createElement('button'); chip.type = 'button'; chip.className = 'tw-chip'; chip.onclick = openUp; app.chip(chip); }
    chip.hidden = !active; const h = spot(); if (chip.dataset.h !== h) { chip.dataset.h = h; chip.innerHTML = h; chip.title = stateNow()[1]; chip.setAttribute('aria-label', 'Connection: ' + stateNow()[1]); } app.painted?.(stateNow(), spot);
  }
  const syncUp = (keys, to) => tablet ? enqueue(keys, to) : link.send({ t: 'sync', keys, to });
  async function press(e) {
    const b = e.target.closest('button'); if (!b) return; if (b.dataset.act === 'other' && peer) await port.drop(); if (await join.press(b)) return; const { act, key } = b.dataset;
    if (act === 'close') dlg.close(); else if (act === 'off') end(); else if (act === 'syncall') syncUp(can()); else if (act === 'sync') syncUp([key]); else if (act === 'unsync') tablet ? halt() : link.send({ t: 'unsync' });
    else if (act === 'hand') handOver(key); else if (act === 'take') { dlg.close(); link.send({ t: 'hand' }); }
    else if (act === 'choose') { choosing = key; paint(); } else if (act === 'usetablet' || act === 'uselaptop') { choosing = null; syncUp([key], act === 'usetablet' ? 'laptop' : 'tablet'); paint(); }
    else app.press?.(act, key, dlg);
  }

  /* ---- one window at a time holds the connection. Another one takes it over when it is asked to connect there, and by
     itself only once no window has had it for a while: between two pages of the same window it is free for a moment. */
  const LOCK = 'linkboard-tablet', locks = tablet ? null : navigator.locks; let letGo = null, free = 0;
  const grab = how => new Promise(ok => locks.request(LOCK, how, l => { ok(!!l); return l && new Promise(r => { letGo = r; }); }).catch(() => { ok(false); if (active) end(true).then(wait); }));
  async function wanted() { if (Date.now() - (kept.on || 0) > 12 * 3600e3 || active) return; if (!locks || await grab({ ifAvailable: true })) return begin(); wait(); }
  function wait() { setTimeout(async () => { if (active || !box.get(KEY).on) return; const { held: h } = await locks.query(); free = h.some(l => l.name === LOCK) ? 0 : free + 1; if (free > 2 && await grab({ ifAvailable: true })) { if (active) return; Object.assign(kept, box.get(KEY)); begin(); } else wait(); }, 3000); }

  async function begin() { if (!started) { started = true; await link.start(); } if (active) return; active = true; await app.begin?.(); if (kept.device == null && !tablet) kept.device = box.get(KEY).device; join.begin(); paint(); }
  async function openUp() {
    if (!dlg) { dlg = document.createElement('dialog'); dlg.id = 'twindlg'; dlg.className = 'pl-dlg'; document.body.append(dlg); dlg.onclick = e => { if (e.target === dlg) dlg.close(); else press(e); }; dlg.addEventListener('keydown', e => e.stopPropagation()); dlg.onclose = () => { choosing = null; shown = ''; }; dlg.onchange = e => app.pick?.(e.target); }
    if (!dlg.open) dlg.showModal(); if (!active && locks) await grab({ steal: true }); await begin(); paint();
  }
  /* `gave`: another window of this computer has it now. */
  async function end(gave) { app.end?.(); active = false; queue = []; job?.no(Error('Stopped')); DeviceFiles.stop(); lane.close(); peer = null; lostAt = 0; handing = null; if (!gave) { delete kept.on; keep(); } if (dlg?.open) dlg.close(); chips(); app.ended?.(); app.pairOpen?.(); letGo?.(); letGo = null; await join.end(); }
  /* The connection outlives this page. The other device is told to wait while the next one loads. */
  addEventListener('pagehide', () => { if (link.on) link.send({ t: 'quiet', ms: 12000 }); });
  function setControl(on) { control = on; if (tablet) return; on ? once.removeItem('pair.control') : once.setItem('pair.control', 'off'); }
  /* Connected not long ago, and not disconnected since: it connects again by itself, also after a change of app. */
  setTimeout(wanted, 250); { let m = null; try { m = JSON.parse(once.getItem('pair.open')); once.removeItem('pair.open'); } catch {} if (m) setTimeout(() => openHere(m).then(() => opened(true), () => opened(false, 'gone')), 300); }
  const label = () => peer?.ok ? `Connected to ${peer.name}…` : CONNECT + '…';
  return {
    role, tablet, other, link, held, hold, kept, keep, about, newer, pause, work, scan, soon, speed, secs, time, paint, gauge, spot, stateNow, btPipe, openUp, setControl, end, handOver, settled, label, open: openUp, menu: () => [{ sep: true }, { label: label(), fn: openUp }],
    /* a message for the same app on the other device, with the same document open */
    say(m) { return !!both() && !!link.send({ t: 'app', m }); }, get on() { return !!peer?.ok; }, get both() { return peer?.ok ? both() : null; }, get peer() { return peer; }, get control() { return control; }, get active() { return active; }, get lostAt() { return lostAt; }, get dialog() { return dlg; },
    get state() { return { active, peer, control, jobs, queue, mine, far, rate, stateOf, handing }; }
  };
}
