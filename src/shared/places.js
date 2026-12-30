/* ------------------------------------------------------------------ where a document is kept besides this app
   Every document is saved in the app itself as it is worked on, online or not. It can also have one place
   outside: a file on this computer (the Windows app) or the server. From then on each change goes there
   too. When the server cannot be reached the change waits here and is sent once it can.

   localStorage 'place.<kind>.<id>' = { type: 'file', path, name, stamp } or { type: 'server', rev }, with
     mark      a fingerprint of the document as it was last sent or fetched: a different one means unsent work
     conflict  the other version's line, when both sides have changed since

   What is written is the document with its attachments inside, the same as each app's own backup. */
const Places = (() => {
  const desk = window.desktop || null, web = !nativeApp && /^https?:$/.test(location.protocol);
  /* The Android app has the server too, through a small part of its own (ServerLink.java): its pages come from inside the app. */
  const droid = nativeApp && window.Capacitor.Plugins?.ServerLink || null, dial = desk || droid && { server: async () => (await droid.info()).address, setServer: url => droid.setAddress({ url }).catch(e => ({ error: e.message })) };
  /* What goes over the app's bridge goes in pieces: a presentation with its attachments can be very long. */
  const PIECE = 500000, call = !droid ? fetch : (path, { method = 'GET', headers = {}, body = null, signal }) => Promise.race([new Promise((_, no) => signal?.addEventListener('abort', () => no(Error('late')))), (async () => {
    let upload = null; if (body?.length > PIECE) { upload = Math.random().toString(36).slice(2, 12); for (let i = 0; i < body.length;) { let n = Math.min(i + PIECE, body.length); if (/[\uD800-\uDBFF]/.test(body[n - 1])) n--; await droid.part({ id: upload, text: body.slice(i, n) }); i = n; } }
    const a = await droid.request({ path, method, headers, ...(upload ? { upload } : { body }) }), bits = [a.body || '']; for (let more = a.more; more;) { const r = await droid.more({ id: more }); bits.push(r.text); if (r.end) more = null; } return new Response(a.status === 204 ? null : new Blob(bits), { status: a.status, headers: a.headers });
  })()]);
  const able = (!!desk || web || !!droid) && window.parent === window;
  const APPS = /* @inline apps.json */;
  const KINDS = {
    drawing: { app: 'linkboard', key: 'linkboard.doc.', noun: 'drawing', ext: 'linkboard', files: 'evidenceFiles', id: 'd', index: 'linkboard.index', line: d => ({ updated: d.updated }) },
    deck: { app: 'sidequest', key: 'sidequest.deck.', noun: 'presentation', ext: 'sidequest', files: '_files', id: 'k', index: 'sidequest.library', line: d => ({ theme: d.theme, updated: Date.now(), n: d.scenes.length, from: d.from }) },
    floorplan: { app: 'floorplan', key: 'floorplan.plan.', noun: 'floor plan', ext: 'floorplan', files: '_files', id: 'p' },
    plotline: { app: 'plotline', key: 'plotline.doc.', noun: 'plot project', ext: 'plotline', files: 'files', id: 'g', index: 'plotline.index', line: d => ({ updated: d.updated, plots: d.plots.map(p => ({ id: p.id, name: p.name || p.cols.filter((_, i) => ['y', 'y2', 'z'].includes(p.roles[i])).slice(0, 2).join(', '), type: p.type })) }) },
    partlist: { app: 'partlist', key: 'partlist.bom.', noun: 'parts list', ext: 'partlist', files: 'file', id: 'b', index: 'partlist.index', line: d => ({ rev: d.rev || '', updated: d.updated, lines: d.rows.length, ...(d.model && { model: true }) }) },
    guide: { app: 'guidebook', key: 'guidebook.doc.', noun: 'guide', ext: 'guidebook', files: 'files', id: 'w', index: 'guidebook.index', line: d => ({ updated: d.updated, boxes: d.list.length }) },
  };
  const appOf = kind => APPS.find(a => a.id === KINDS[kind].app) || { name: kind, path: '', bg: '#64748b', icon: '' };
  const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } }, del(k) { try { localStorage.removeItem(k); } catch {} } };
  const cap = s => s[0].toUpperCase() + s.slice(1), say = m => toast(m);
  let A = null, server = web || dial ? 'unknown' : 'none', shown = null, sentRaw = null, state = { k: '' }, retryT = 0, sendT = 0, chip = null;

  /* ---- records and fingerprints */
  const recKey = (kind, id) => `place.${kind}.${id}`;
  const rec = (kind, id) => { try { return JSON.parse(store.get(recKey(kind, id)) || 'null'); } catch { return null; } };
  const keep = (kind, id, r) => store.set(recKey(kind, id), JSON.stringify(r)), forget = (kind, id) => store.del(recKey(kind, id));
  const raw = (kind, id) => store.get(KINDS[kind].key + id), read = (kind, id) => { try { return JSON.parse(raw(kind, id) || 'null'); } catch { return null; } };
  function markOf(d) {   /* what a person changed; not when it was saved, or pictures the app makes by itself */
    const { updated, updatedAt, layoutCache, current, schemaKind, schemaVersion, ...own } = d; if (own.model) { const { pic, ...m } = own.model; own.model = m; }
    const t = JSON.stringify(own); let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ a >>> 16, 2246822507) ^ Math.imul(b ^ b >>> 13, 3266489909); b = Math.imul(b ^ b >>> 16, 2246822507) ^ Math.imul(a ^ a >>> 13, 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36) + '.' + t.length.toString(36);
  }
  const marks = new Map();
  function mark(kind, id) { const t = raw(kind, id), k = kind + id, was = marks.get(k); if (!t) return null; if (was?.t === t) return was.m; let m; try { m = markOf(JSON.parse(t)); } catch { return null; } marks.set(k, { t, m }); return m; }

  /* ---- attachments go in and out with the document */
  const FILE_KEYS = ['fileId', 'compareFileId', 'asset'], goodId = s => typeof s === 'string' && /^[\w-]{1,80}$/.test(s);
  function eachFile(d, fn) { const go = x => { if (Array.isArray(x)) x.forEach(go); else if (x && typeof x === 'object') for (const k of Object.keys(x)) { if (FILE_KEYS.includes(k) && goodId(x[k])) fn(x, k); else if (typeof x[k] === 'object') go(x[k]); } }; go(d); }
  const toURL = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(b); });
  function toBlob(u) { const m = /^data:([^,;]*)[^,]*;base64,/.exec(u); if (!m) throw Error('An attachment in this file is damaged'); const s = atob(u.slice(u.indexOf(',') + 1)), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return new Blob([a], { type: m[1] }); }
  function evidence(method, arg) {
    return new Promise((ok, no) => { const q = indexedDB.open('linkboard-evidence', 1); q.onupgradeneeded = () => q.result.createObjectStore('files', { keyPath: 'id' }); q.onerror = () => no(q.error); q.onsuccess = () => { const db = q.result, tx = db.transaction('files', method === 'get' ? 'readonly' : 'readwrite'), op = tx.objectStore('files')[method](arg); tx.oncomplete = () => ok(op.result); tx.onabort = () => no(tx.error); db.close(); }; });
  }
  const files = kind => kind === 'drawing' ? { get: async id => (await evidence('get', id))?.file, put: (id, file) => evidence('put', { id, file }) }
    : { get: async id => (typeof FILES === 'object' && await FILES.get(id)) || vaultOp('get', id), put: async (id, b) => { await vaultOp('put', b, id); if (typeof FILES === 'object') FILES.mem.set(id, b); } };
  async function pack(kind, d) {
    const F = files(kind), into = KINDS[kind].files, all = {}, names = {}; eachFile(d, (x, k) => { if (k !== 'asset') names[x[k]] ||= x.name || x.filename || x[k]; });
    for (const id of Object.keys(names)) { const b = await F.get(id); if (!(b instanceof Blob)) { const e = Error(`“${names[id]}” is not in this app. Attach it again, or take it off, and it will be sent.`); e.missing = true; throw e; } all[id] = await toURL(b); }
    const some = Object.keys(all).length; return !some ? d : kind === 'partlist' ? { ...d, file: all[d.model?.fileId] } : { ...d, [into]: all };
  }
  /* An attachment keeps its name here unless something else already goes by it. */
  async function unpack(kind, d) {
    const F = files(kind), into = KINDS[kind].files, box = d[into]; delete d[into]; if (!box) return d; const all = kind === 'partlist' ? { [d.model?.fileId]: box } : box, to = new Map();
    if (typeof all !== 'object') throw Error('The attachments in this file are damaged');
    const used = new Set(); eachFile(d, (x, k) => used.add(x[k]));
    for (const id of used) if (Object.hasOwn(all, id)) {
      const b = toBlob(all[id]), was = await F.get(id); if (!(was instanceof Blob)) { await F.put(id, b); continue; }
      if (was.size === b.size) { const [p, q] = (await Promise.all([was.arrayBuffer(), b.arrayBuffer()])).map(x => new Uint8Array(x)); if (p.every((v, i) => v === q[i])) continue; }
      const n = 'f' + Math.random().toString(36).slice(2, 12); await F.put(n, b); to.set(id, n);
    }
    if (to.size) eachFile(d, (x, k) => { if (to.has(x[k])) x[k] = to.get(x[k]); }); return d;
  }

  /* ---- the server */
  class Away extends Error {}
  async function ask(path = '', opt = {}, ms = 12000) {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), ms); let r;
    try { r = await call('/api/files' + path, { cache: 'no-store', signal: stop.signal, ...opt }); } catch { server = 'off'; throw new Away('The server did not answer'); } finally { clearTimeout(t); }
    if (r.status === 503 && r.headers.get('X-Linkboard') === 'away' || [502, 504].includes(r.status)) { server = r.headers.get('X-Why') === 'none' ? 'none' : 'off'; throw new Away('The server did not answer'); }
    if (!/json/.test(r.headers.get('Content-Type') || '') && r.status !== 204) { server = 'none'; throw new Away('There is no document store at this address'); } server = 'on'; return r;
  }
  const at = (kind, id) => `/${kind}/${encodeURIComponent(id)}`;
  let DEVICE = desk?.device || (() => { const u = navigator.userAgent; return 'Browser on ' + (/Android/.test(u) ? 'Android' : /iPhone|iPad/.test(u) ? 'iOS' : /Windows/.test(u) ? 'Windows' : /Mac OS/.test(u) ? 'a Mac' : 'Linux'); })();
  droid?.info().then(i => { DEVICE = i.device || DEVICE; }, () => {});
  async function listAll() { const j = await (await ask()).json(); return Array.isArray(j.files) ? j.files.filter(f => KINDS[f?.kind] && typeof f.id === 'string') : []; }

  /* ---- sending one document to its place. One at a time for each. */
  const jobs = new Map();
  function push(kind, id, force) { const k = kind + '/' + id, p = (jobs.get(k) || Promise.resolve()).then(() => pushNow(kind, id, force)).catch(e => ({ k: 'error', msg: e.message })); jobs.set(k, p); p.finally(() => { if (jobs.get(k) === p) jobs.delete(k); }); return p; }
  async function pushNow(kind, id, force) {
    const r = rec(kind, id), m = mark(kind, id); if (!r || !m || r.type === 'file' && !desk) return { k: '' }; if (r.conflict && !force) return { k: 'conflict' }; if (r.gone && !force) return { k: 'gone' }; if (r.mark === m && !force) return { k: 'ok' };
    const text = JSON.stringify(await pack(kind, { ...read(kind, id), schemaKind: kind, schemaVersion: 1 })), same = q => q && q.type === r.type && q.path === r.path, done = more => { const q = rec(kind, id); if (!same(q)) return { k: '' }; const { conflict, gone, ...rest } = q; keep(kind, id, { ...rest, ...more, mark: m, at: Date.now(), size: text.length }); return { k: 'ok' }; };
    const fail = more => { const q = rec(kind, id); if (same(q)) keep(kind, id, { ...q, ...more }); return { k: Object.keys(more)[0] }; };
    if (r.type === 'file') { const a = await desk.write(r.path, text, force ? null : r.stamp || null); if (a.stamp) return done({ stamp: a.stamp }); if (a.changed) return fail({ conflict: { updated: a.updated || Date.now(), by: '' } }); if (a.gone) return fail({ gone: 1 }); return { k: 'error', msg: a.error || 'The file could not be written' }; }
    let a; try { a = await ask(at(kind, id), { method: 'PUT', body: text, headers: { 'Content-Type': 'application/json', 'If-Match': String(r.rev || 0), 'X-Mark': m, 'X-Device': encodeURIComponent(DEVICE) } }, 20000 + text.length / 100); } catch (e) { if (e instanceof Away) return { k: 'away' }; throw e; }
    const line = await a.json(); if (a.ok) return done({ rev: line.rev }); if (a.status !== 409) return { k: 'error', msg: line.error || 'The server refused it' };
    if (line.mark === m) return done({ rev: line.rev }); /* it had arrived; only the answer was lost */ if (!line.rev) return fail({ gone: 1 }); return fail({ conflict: line });
  }

  /* ---- the document that is open */
  const cur = () => { const id = A?.id(); return id ? { id, r: rec(A.kind, id) } : null; }, typing = () => { const e = document.activeElement; return !!e && (e.isContentEditable || e.matches('input:not([type=range],[type=checkbox],[type=radio],[type=button]),textarea')); };
  const setState = (k, msg = '') => { state = { k, msg }; paint(); };
  async function send(force) {
    clearTimeout(sendT); sendT = 0; const c = cur(); if (!c?.r) return { k: '' }; const id = c.id, a = await push(A.kind, id, force); if (A.id() !== id) return a; setState(a.k, a.msg);
    clearTimeout(retryT); if (a.k === 'away' || a.k === 'error') retryT = setTimeout(() => send(), a.k === 'away' ? 20000 : 60000); return a;
  }
  /* Has the other side changed? Without unsent work here, its version is shown; with it, the person decides. */
  let looking = false;
  async function look() {
    const c = cur(); if (looking || !c?.r || c.r.conflict || A.busy?.()) return; looking = true;
    try {
      const { id, r } = c, kind = A.kind, now = () => rec(kind, id); if (jobs.has(kind + '/' + id)) return; let there, other;
      if (r.type === 'file') { if (!desk) return; there = await desk.stat(r.path); if (!there) { const q = now(); if (q?.path === r.path) keep(kind, id, { ...q, gone: 1 }); setState('gone'); return; } if (there.stamp === now()?.stamp) { if (r.gone) { const { gone, ...q } = now(); keep(kind, id, q); setState('ok'); } return; } other = { updated: there.updated, by: '' }; }
      else { if (!r.rev) return; const a = await ask(at(kind, id) + '?meta=1'); if (a.status === 404) { const q = now(); if (q?.rev === r.rev) { keep(kind, id, { ...q, gone: 1 }); setState('gone'); } return; } there = other = await a.json(); if (there.rev === now()?.rev) { if (state.k === 'away') setState(''), send(); return; } }
      if (A.id() !== id || jobs.has(kind + '/' + id)) return; if (!(await A.flush())) return; const q = now(), m = mark(kind, id); if (!q || q.path !== r.path) return;
      if (r.type === 'server' && there.mark === m) { keep(kind, id, { ...q, rev: there.rev, mark: m }); setState('ok'); return; }
      if (q.mark !== m) { keep(kind, id, { ...q, conflict: other }); setState('conflict'); return; } if (typing() || A.busy?.()) return;
      const got = await fetchFrom(kind, id, q), d = await ready(got.text, kind); if (d.id !== id) throw Error('Something else is saved there now'); if (A.id() !== id || !(await A.flush()) || mark(kind, id) !== m) return;
      A.write(d); keep(kind, id, { ...q, ...got.place, mark: mark(kind, id), at: Date.now() }); await A.open(id); sentRaw = raw(kind, id); setState('ok'); say(r.type === 'file' ? 'Updated from the file' : `Updated from the server${other.by ? `: saved on ${other.by}` : ''}`);
    } catch (e) { if (e instanceof Away) setState('away'); else setState('error', e.message); } finally { looking = false; }
  }
  async function fetchFrom(kind, id, r) {
    if (r.type === 'file') { const f = await desk.read(r.path); if (f.error) throw Error(f.error); return { text: f.text, place: { stamp: f.stamp, size: f.text.length } }; }
    const a = await ask(at(kind, id), {}, 120000); if (!a.ok) throw Error('It is not on the server any more'); return { text: await a.text(), place: { rev: +a.headers.get('X-Rev') } };
  }
  /* A document from outside, checked and with its attachments put away. */
  async function ready(text, kind) {
    let d; try { d = JSON.parse(text); } catch { throw Error('This file is damaged, or not one of these documents'); } if (!KINDS[d?.schemaKind]) throw Error('This is not a document from one of these apps'); if (kind && d.schemaKind !== kind) throw Error(`This is a ${KINDS[d.schemaKind].noun}`);
    if (typeof d.id !== 'string' || !/^[\w.:-]{1,120}$/.test(d.id)) d.id = fresh(kind || d.schemaKind); if (d.schemaKind === A.kind) A.check(d); return unpack(d.schemaKind, d);
  }
  const fresh = kind => KINDS[kind].id + Array.from(crypto.getRandomValues(new Uint32Array(2)), n => n.toString(36)).join('');
  /* Another app's document goes straight into its storage and its list; that app checks it when it opens it. */
  function write(kind, d) { const K = KINDS[kind]; if (kind === A.kind) A.write(d); else if (K.index) saveIndexed(K.key + d.id, d, K.index, { id: d.id, title: d.title, ...K.line(d) }); else localStorage.setItem(K.key + d.id, JSON.stringify(d)); }
  function copy(d, word, kind = A.kind) { const q = JSON.parse(JSON.stringify(d)); q.id = fresh(kind); q.title = `${String(d.title || 'Untitled').slice(0, 160)} (${word})`; write(kind, q); return q; }

  /* Opens a document from a place and keeps it tied to that place. Different work under the same id is kept as a copy. */
  async function take(text, place) {
    if (!(await A.flush())) throw Error('Save the open ' + KINDS[A.kind].noun + ' first'); const d = await ready(text, A.kind), id = d.id, mine = read(A.kind, id), r = rec(A.kind, id); let kept = null;
    if (mine) { const m = mark(A.kind, id); if (m !== markOf(d) && r?.mark !== m) kept = copy(mine, 'earlier, from this app'); } A.write(d); keep(A.kind, id, { ...place, mark: mark(A.kind, id), at: Date.now() }); await A.open(id); shown = id; sentRaw = raw(A.kind, id); setState('ok'); say(kept ? `Opened. Your other version is kept as “${kept.title}”` : `Opened “${d.title}”`);
  }
  const pageOf = kind => appPage((appOf(A.kind).path ? '../' : './') + appOf(kind).path), goTo = (kind, ref) => { location.href = pageOf(kind) + '?place=' + encodeURIComponent(ref); };
  async function openServer(kind, id) { if (kind !== A.kind) { if (await A.flush()) goTo(kind, `server:${kind}:${id}`); return; } const r = await fetchFrom(kind, id, { type: 'server' }); await take(r.text, { type: 'server', ...r.place }); }
  async function openFile(path) {
    const f = await desk.read(path); if (f.error) throw Error(f.error); let kind; try { kind = JSON.parse(f.text).schemaKind; } catch {} if (KINDS[kind] && kind !== A.kind) { if (await A.flush()) goTo(kind, 'file:' + f.path); return; } await take(f.text, { type: 'file', path: f.path, name: f.name, stamp: f.stamp, size: f.text.length });
  }
  const tell = async fn => { try { return await fn(); } catch (e) { say(e instanceof Away ? 'The server cannot be reached. ' + why() : e.message); } };
  const why = () => dial ? 'Check the network, Tailscale and the server address.' : 'Check the network and Tailscale.';

  async function saveTo(type) {
    const id = await A.own(); if (!id) return; if (!(await A.flush())) return; const d = read(A.kind, id); if (!d) { say('There is nothing to save yet'); return; } let r = { type: 'server', rev: 0 };
    if (type === 'file') { const f = await desk.pickSave((String(d.title || 'Untitled').replace(/[\\/:*?"<>|\x00-\x1f]+/g, ' ').trim() || 'Untitled') + '.' + KINDS[A.kind].ext); if (!f) return; r = { type: 'file', path: f.path, name: f.name }; }
    else { const was = rec(A.kind, id); if (was?.type === 'server') r = was.gone ? { type: 'server', rev: 0 } : was; }
    keep(A.kind, id, { ...r, mark: r.mark || '' }); shown = id; const a = await send(type === 'file'); if (a.k === 'ok') say(type === 'file' ? `Saved as ${r.name}. Changes go there from now on` : 'Saved to the server. Changes go there from now on'); else if (a.k === 'away') say('The server cannot be reached. It will be sent when it can'); else if (a.k === 'conflict') settle(); else if (a.msg) say(a.msg);
  }

  /* ---- both sides changed: one is opened, the other is kept as a copy */
  function choose(title, text, buttons) {
    return new Promise(ok => { const d = document.createElement('dialog'); d.className = 'pl-dlg pl-ask'; d.innerHTML = `<h2>${h(title)}</h2><p>${h(text)}</p><div class="pl-btns">${buttons.map(([k, l, c]) => `<button type="button" data-k="${k}" class="${c || ''}">${h(l)}</button>`).join('')}</div>`; let v = null; d.onclick = e => { const b = e.target.closest('[data-k]'); if (b) { v = b.dataset.k; d.close(); } }; d.addEventListener('keydown', e => e.stopPropagation()); d.onclose = () => { d.remove(); ok(v); }; document.body.append(d); d.showModal(); });
  }
  async function settle() {
    const c = cur(); if (!c?.r?.conflict) return; const { id, r } = c, kind = A.kind, on = r.type === 'file' ? 'in the file' : 'on the server', o = r.conflict;
    const v = await choose('Changed in two places', `“${A.title()}” was changed here and ${on}${o.by ? `, on ${o.by}` : ''}${o.updated ? `, ${when(o.updated)}` : ''}. Choose which one to go on with. The other is kept as a copy.`, [['mine', 'Go on with mine', 'primary'], ['theirs', `Open the one ${on}`], ['', 'Decide later']]); if (!v) return;
    await tell(async () => {
      const got = await fetchFrom(kind, id, r), d = await ready(got.text, kind); if (A.id() !== id || !(await A.flush())) return; let q;
      if (v === 'mine') { q = copy(d, 'from ' + (r.type === 'file' ? 'the file' : 'the server')); const { conflict, ...rest } = rec(kind, id) || r; keep(kind, id, { ...rest, ...got.place, mark: '' }); await send(true); }
      else { q = copy(read(kind, id), 'my version'); d.id = id; A.write(d); const { conflict, ...rest } = rec(kind, id) || r; keep(kind, id, { ...rest, ...got.place, mark: mark(kind, id), at: Date.now() }); await A.open(id); sentRaw = raw(kind, id); setState('ok'); }
      say(`The other version is kept as “${q.title}”`);
    });
  }

  /* ---- the button beside the name says where it is saved, and changes it */
  const when = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); };
  const ICON = { file: '<path d="M4 1.8h5L12.5 5v9.2H4zM9 1.8V5h3.5"/>', server: '<path d="M4.6 12.5a3.1 3.1 0 0 1-.3-6.2 4 4 0 0 1 7.7 1 2.6 2.6 0 0 1 0 5.2z"/>', '': '<path d="M8 2.5v7M5 7l3 3 3-3M3 12.8h10"/>' }, svg = t => `<svg viewBox="0 0 16 16" aria-hidden="true">${ICON[t]}</svg>`;
  function words() {
    const r = cur()?.r; if (!r) return ['', 'Save to…', `This ${KINDS[A.kind].noun} is saved in this app only`]; const file = r.type === 'file', name = file ? r.name : 'Server', k = r.conflict ? 'conflict' : r.gone ? 'gone' : state.k;
    return [r.type, name + ({ conflict: ': changed there too', gone: file ? ': file is missing' : ': removed there', away: ': waiting', error: ': not sent' }[k] || ''), { conflict: 'Changed here and there. Click to choose', gone: file ? `${r.path} was moved or deleted` : 'It was removed from the server', away: 'The server cannot be reached. Changes are kept here and sent when it can', error: state.msg, busy: 'Sending…' }[k] || `Saved ${file ? 'in ' + r.path : 'on the server'}`, k];
  }
  const usable = () => able && !!A && (!!dial || server === 'on' || server === 'off' && !!cur()?.r);
  function paint() { if (!chip) return; chip.hidden = !usable(); if (chip.hidden) return; const [t, label, title, k] = words(), html = svg(t) + `<span>${h(label)}</span>`; if (chip.innerHTML !== html) chip.innerHTML = html; chip.title = title; chip.className = 'pl-chip' + (['conflict', 'gone', 'error'].includes(k) ? ' bad' : k === 'away' ? ' wait' : t ? '' : ' none') + (t === 'server' ? ' server' : ''); chip.setAttribute('aria-label', label + '. ' + title); }
  function panel(anchor) {
    const c = cur(), r = c?.r, [, , title] = words(), b = (k, l, d = '') => `<button type="button" data-p="${k}"><span>${h(l)}</span>${d ? `<small>${h(d)}</small>` : ''}</button>`, el = document.createElement('div'); el.className = 'pl-pop';
    el.innerHTML = `<p>${h(title)}${r?.at && !r.conflict && !r.gone && !['away', 'error'].includes(state.k) ? `, ${when(r.at)}` : ''}.</p><div class="ui-hits">` + (r?.conflict ? b('settle', 'Choose a version…') : '') + (r && (r.gone || ['away', 'error'].includes(state.k)) ? b(r.gone && r.type === 'file' ? 'file' : r.gone ? 'server' : 'again', r.gone ? 'Save it there again' : 'Try now') : '')
      + b('open', 'Open…', desk ? 'Ctrl+O' : 'from the server') + (desk ? b('file', r?.type === 'file' ? 'Save as another file…' : 'Save to a file…', 'Ctrl+Shift+S') : '') + (r?.type === 'server' ? '' : b('server', 'Save to the server', server === 'off' ? 'when it can be reached' : '')) + (r?.type === 'file' ? b('show', 'Show the file in its folder') : '') + (r ? b('stop', r.type === 'file' ? 'Stop saving to this file' : 'Stop saving to the server', 'stays in this app') : '') + (dial ? b('address', 'Server address…', { on: 'connected', off: 'not connected', none: 'not set' }[server] || '') : '') + '</div>';
    el.onclick = e => { const k = e.target.closest('[data-p]')?.dataset.p; if (!k) return; UI.close(); ({ open: openDialog, file: () => tell(() => saveTo('file')), server: () => tell(() => saveTo('server')), settle, again: () => send(), show: () => desk.show(r.path), stop: () => { forget(A.kind, c.id); setState(''); say(r.type === 'file' ? 'The file stays as it is. Changes are saved in this app only' : 'The server keeps its version. Changes are saved in this app only'); }, address })[k](); };
    UI.open(anchor, el, { width: 330, label: 'Where this is saved' });
  }

  /* ---- everything that can be opened: recent files here, and what is on the server */
  async function openDialog() {
    const dlg = document.createElement('dialog'); dlg.className = 'pl-dlg pl-open'; dlg.setAttribute('aria-label', 'Open'); let recent = [], there = null, q = '', msg = 'Looking…';
    dlg.innerHTML = `<header><h2>Open</h2><input type="search" class="ui-search" placeholder="Search by name" aria-label="Search by name" autocomplete="off">${desk ? '<button type="button" data-o="browse" class="primary">Browse this computer…</button>' : ''}<button type="button" data-o="close" aria-label="Close">✕</button></header><div class="pl-list"></div><footer></footer>`;
    const icon = kind => { const a = appOf(kind); return `<span class="pl-ic" style="background:${h(a.bg)}">${a.icon}</span>`; }, mb = n => n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' kB', hit = t => String(t).toLowerCase().includes(q);
    const row = (kind, title, small, data, x = '') => `<div class="pl-row"><button type="button" ${data}>${icon(kind)}<span><b>${h(title)}</b><small>${small}</small></span></button>${x}</div>`;
    const draw = () => {
      const mine = k => k === A.kind ? 0 : 1, f = recent.filter(x => hit(x.name)), s = (there || []).filter(x => hit(x.title)).sort((a, b) => mine(a.kind) - mine(b.kind) || b.updated - a.updated), kindName = k => cap(KINDS[k].noun), own = s.filter(x => x.kind === A.kind), rest = s.filter(x => x.kind !== A.kind);
      const lines = list => list.map(x => { const r = rec(x.kind, x.id); return row(x.kind, x.title, `${kindName(x.kind)} · ${when(x.updated)}${x.by ? ` on ${h(x.by)}` : ''} · ${mb(x.size)}${r?.type === 'server' ? ' · also in this app' : ''}`, `data-server="${h(x.kind + ':' + x.id)}"`, `<button type="button" class="pl-del" data-del="${h(x.kind + ':' + x.id)}" aria-label="Delete ${h(x.title)} from the server" title="Delete from the server">✕</button>`); }).join('');
      dlg.querySelector('.pl-list').innerHTML = (desk ? `<h3>Files on this computer</h3>${f.map(x => row(x.kind, x.name, `${kindName(x.kind)} · ${h(x.folder)}`, `data-file="${h(x.path)}"`)).join('') || `<p class="pl-none">${q ? 'No recent file has that in its name.' : 'Files you open or save show here.'}</p>`}` : '')
        + `<h3>On the server</h3>${there === null ? `<p class="pl-none">${h(msg)}</p>` : lines(own) + (rest.length ? (own.length ? '<h4>From the other apps</h4>' : '') + lines(rest) : '') || `<p class="pl-none">${q ? 'Nothing on the server has that in its name.' : 'Nothing is saved on the server yet.'}</p>`}`;
      const n = unsent().length; dlg.querySelector('footer').innerHTML = there && n ? `<button type="button" data-o="all">Save everything in this app to the server (${n})</button>` : '';
    };
    const load = async () => { try { there = await listAll(); } catch (e) { there = null; msg = server === 'none' && dial ? 'No server address is set. Add one from the button beside the name of your work.' : 'The server cannot be reached. ' + why() + (desk ? ' Your files here still open.' : ''); } if (dlg.open) draw(); paint(); };
    dlg.querySelector('input').oninput = e => { q = e.target.value.trim().toLowerCase(); draw(); }; dlg.addEventListener('keydown', e => e.stopPropagation()); dlg.onclose = () => dlg.remove();
    dlg.onclick = async e => {
      const b = e.target.closest('button'); if (e.target === dlg || b?.dataset.o === 'close') { dlg.close(); return; } if (!b) return; const { o, file, server: s, del } = b.dataset;
      if (o === 'browse') { const f = await desk.pickOpen(); if (f) { dlg.close(); tell(() => openFile(f.path)); } } else if (o === 'all') { b.disabled = true; b.textContent = 'Saving…'; await sendEverything(); await load(); } else if (file) { dlg.close(); tell(() => openFile(file)); } else if (s) { dlg.close(); tell(() => openServer(...cut(s))); }
      else if (del) { const [kind, id] = cut(del), x = there.find(f => f.kind === kind && f.id === id); if (await choose('Delete from the server?', `“${x.title}” is removed for every device. Copies already in an app or a file stay.`, [['', 'Keep it'], ['yes', 'Delete', 'danger']]) === 'yes') { await tell(async () => { await ask(at(kind, id), { method: 'DELETE' }); if (rec(kind, id)?.type === 'server') forget(kind, id); }); paint(); load(); } }
    };
    document.body.append(dlg); if (desk) recent = (await desk.recent()).filter(x => KINDS[x.kind]); draw(); dlg.showModal(); if (innerWidth > 700) dlg.querySelector('input').focus(); load();
  }
  const cut = s => { const i = s.indexOf(':'); return [s.slice(0, i), s.slice(i + 1)]; };
  /* Every document kept here, of all the apps. Examples and the starting floor plans are not anybody's work. */
  function docs() { const out = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i), kind = Object.keys(KINDS).find(n => k.startsWith(KINDS[n].key)), id = kind && k.slice(KINDS[kind].key.length); if (kind && /^[\w.:-]{1,120}$/.test(id) && !(kind === 'floorplan' && !/^p/.test(id))) out.push([kind, id]); } return out; }
  /* Work that is in this app only. */
  const unsent = () => docs().filter(([kind, id]) => { if (rec(kind, id)) return false; const d = read(kind, id); return d && !d.example && !d.demo && d.id === id; });
  async function sendEverything() {
    if (!(await A.flush())) return; let n = 0, bad = 0; for (const [kind, id] of unsent()) { keep(kind, id, { type: 'server', rev: 0, mark: '' }); const a = await push(kind, id); if (a.k === 'ok') n++; else { if (a.k === 'error') { forget(kind, id); bad++; } if (a.k === 'away') break; } }
    shown = null; say(`${n} saved to the server${bad ? `, ${bad} could not be sent because an attachment is missing` : ''}`); tick();
  }

  /* ---- the address of the server, in the Windows app */
  async function address() {
    const now = await dial.server(), d = document.createElement('dialog'); d.className = 'pl-dlg pl-ask'; d.innerHTML = `<form><h2>Server address</h2><p>The computer that runs Linkboard for your devices. Leave it empty to work on this computer only.</p><input class="ui-search" name="url" value="${h(now)}" placeholder="http://my-server:4200" aria-label="Server address" spellcheck="false" autocomplete="off"><p class="pl-say" role="status"></p><div class="pl-btns"><button type="submit" class="primary">Connect</button><button type="button" data-k>Cancel</button></div></form>`;
    const out = d.querySelector('.pl-say'), form = d.querySelector('form'); d.querySelector('[data-k]').onclick = () => d.close(); d.addEventListener('keydown', e => e.stopPropagation()); d.onclose = () => { d.remove(); paint(); };
    form.onsubmit = async e => { e.preventDefault(); out.textContent = 'Connecting…'; const a = await dial.setServer(form.url.value.trim()); if (a.error) { out.textContent = a.error; return; } server = 'unknown'; if (!a.url) { server = 'none'; d.close(); return; } try { const n = (await listAll()).length; d.close(); say(`Connected. ${n} document${n === 1 ? '' : 's'} on the server`); sweep(); send(); } catch { out.textContent = 'Saved, but the server did not answer. ' + why(); } }; document.body.append(d); d.showModal();
  }

  /* ---- keeping up. The document is compared with what was last sent, so the apps need not say when they save. */
  let shownFile = null; /* a file opened twice brings its window to the front */
  function tick() {
    if (!A) return; const c = cur(), id = c?.id || null; if (desk) { const f = c?.r?.type === 'file' ? c.r.path : null; if (f !== shownFile) desk.showing(shownFile = f); } if (id !== shown) { shown = id; sentRaw = null; clearTimeout(sendT); clearTimeout(retryT); sendT = 0; state = { k: '' }; paint(); look(); }
    if (!c?.r) { if (state.k) setState(''); return; } if (c.r.conflict || c.r.gone) { paint(); return; } const t = raw(A.kind, id); if (t === sentRaw) return; sentRaw = t; if (mark(A.kind, id) === c.r.mark) { if (['busy', ''].includes(state.k)) setState('ok'); return; }
    if (state.k !== 'away') setState('busy'); clearTimeout(sendT); sendT = setTimeout(() => send(), Math.min(30000, 900 + (c.r.size || 0) / 1000));
  }
  /* Work done in another app, or before this one was closed, that still has to go. */
  async function sweep() { const list = []; for (let i = 0; i < localStorage.length; i++) { const m = /^place\.([a-z]+)\.(.+)$/.exec(localStorage.key(i)); if (m && KINDS[m[1]]) list.push([m[1], m[2]]); } for (const [kind, id] of list) { if (kind === A.kind && id === A.id()) continue; if (raw(kind, id) === null) { forget(kind, id); continue; } if ((await push(kind, id)).k === 'away') break; } }
  const greet = () => { if (!document.hidden && A) { look(); } };

  function start(adapter) {
    A = adapter; if (!able) return; const anchor = A.anchor(); chip = document.createElement('button'); chip.type = 'button'; chip.hidden = true; chip.id = 'place'; chip.setAttribute('aria-haspopup', 'dialog'); chip.onclick = () => cur()?.r?.conflict ? settle() : panel(chip); anchor.after(chip);
    listAll().catch(() => {}).finally(() => { paint(); if (askedPlace) tell(() => askedPlace.startsWith('file:') ? desk ? openFile(askedPlace.slice(5)) : 0 : openServer(...cut(askedPlace.slice(7)))); sweep(); tick(); });
    setInterval(tick, 1200); setInterval(greet, 25000); addEventListener('focus', greet); addEventListener('online', () => { sweep(); send(); }); addEventListener('storage', e => { if (e.key?.startsWith('place.')) paint(); });
    if (!desk) { document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 's' && cur()?.r && !A.busy?.()) { e.preventDefault(); e.stopPropagation(); saveNow(); } }, true); return; }
    document.addEventListener('keydown', e => { if (!(e.ctrlKey || e.metaKey) || e.altKey || A.busy?.() || document.querySelector('dialog[open]')) return; const k = e.key.toLowerCase(); if (k !== 's' && k !== 'o') return; e.preventDefault(); e.stopPropagation(); if (k === 'o') openDialog(); else if (e.shiftKey || !cur()?.r) tell(() => saveTo('file')); else saveNow(); }, true);
    addEventListener('drop', e => { const f = [...e.dataTransfer?.files || []].find(x => Object.values(KINDS).some(k => x.name.toLowerCase().endsWith('.' + k.ext))); if (!f) return; e.preventDefault(); e.stopImmediatePropagation(); tell(async () => openFile(await desk.dropped(f))); }, true);
    desk.onFlush(async () => { await A.flush(); const c = cur(); if (c?.r && mark(A.kind, c.id) !== c.r.mark) await send(); });
  }
  async function saveNow() { if (!(await A.flush())) return; if (cur()?.r?.conflict) { settle(); return; } const a = await send(), r = cur()?.r; say(a.k === 'ok' ? `Saved ${r.type === 'file' ? 'in ' + r.name : 'on the server'}` : a.k === 'away' ? 'Saved here. The server gets it when it can be reached' : a.msg || words()[2]); }
  /* What the apps put in their own menus. */
  const menu = () => !usable() ? [] : [{ label: desk ? 'Open a file, or from the server…' : 'Open from the server…', d: desk ? 'Ctrl+O' : '', fn: openDialog }, desk && { label: 'Save to a file…', d: 'Ctrl+Shift+S', fn: () => tell(() => saveTo('file')) }, cur()?.r?.type !== 'server' && { label: 'Save to the server', fn: () => tell(() => saveTo('server')) }].filter(Boolean);
  /* ---- what two connected devices need (shared/pair.js) */
  const versions = {
    docs, raw, read, mark, markOf, pageOf, appOf, eachFile, files, noun: kind => KINDS[kind].noun, app: () => A, typing, record: rec, push: (kind, id) => A.kind === kind && A.id() === id ? send() : push(kind, id),
    listed(kind) { try { return new Map(JSON.parse(store.get(KINDS[kind].index) || '[]').map(x => [x.id, x.updated])); } catch { return new Map(); } },
    /* One particular version from the server. Null when it is not to be had. */
    async get(kind, id, rev) { try { const a = await ask(`${at(kind, id)}?rev=${rev}`, {}, 120000); return !a.ok || +a.headers.get('X-Rev') !== rev ? null : await ready(await a.text(), kind); } catch { return null; } },
    /* Puts a version in this app. Work here that is nowhere else is kept as a copy. `known`: what this version came from. */
    async put(kind, d, rev, show, known) {
      if (kind === A.kind) await A.flush(); const { id } = d, mine = read(kind, id), r = rec(kind, id), m = mine && mark(kind, id), kept = mine && m !== markOf(d) && r?.mark !== m && m !== known ? copy(mine, 'my version', kind) : null;
      write(kind, d); if (rev) keep(kind, id, { type: 'server', rev, mark: mark(kind, id), at: Date.now() }); if (show) { await A.open(id); shown = id; sentRaw = raw(kind, id); } return kept?.title || null;
    }
  };
  return { start, menu, versions, open: openDialog, get on() { return usable(); } };
})();
if (window.desktop) window.prompt = (text, value) => window.desktop.prompt(String(text ?? ''), String(value ?? ''));
