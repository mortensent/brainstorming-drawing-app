/* ------------------------------------------------------------------ sending a document to the other device
   In small pieces, so that everything else still gets through, and never far ahead of what has arrived. Only what the
   other side lacks goes, and an attachment that arrived whole is kept if the rest does not make it.
   `pipe` is { write(text), piece, ahead }: Bluetooth, or Wi-Fi for something large. */
const DeviceFiles = (() => {
  const squeezed = new Map(), through = (blob, how) => new Response(blob.stream().pipeThrough(how)).blob();
  /* smaller when that helps; remembered, because the size is needed before the person chooses */
  async function squeeze(key, blob) {
    const was = squeezed.get(key); if (was?.of === blob.size) return was;
    const z = await through(blob, new CompressionStream('gzip')), r = z.size < blob.size * .95 ? { of: blob.size, blob: z, z: true } : { of: blob.size, blob, z: false };
    squeezed.set(key, r); if (squeezed.size > 40) squeezed.delete(squeezed.keys().next().value); return r;
  }
  const text64 = async blob => { const a = new Uint8Array(await blob.arrayBuffer()), out = []; for (let i = 0; i < a.length; i += 8192) out.push(String.fromCharCode(...a.subarray(i, i + 8192))); return btoa(out.join('')); };
  const from64 = s => { const t = atob(s), a = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) a[i] = t.charCodeAt(i); return a; };
  const docPart = (d, mark) => squeeze('doc ' + mark, new Blob([JSON.stringify(d)]));
  let n = 0, out = null, into = null;
  /* Attachments are kept by the app they belong to. What code can make again is never sent. */
  const V = () => Places.versions, made = id => typeof FILES === 'object' && !!FILES.made[id], get = async (kind, id) => { const b = await V().files(kind).get(id).catch(() => null); return b instanceof Blob ? b : null; };
  function ids(d) { const out = new Set(); V().eachFile(d, (x, k) => { if (k !== 'asset') out.add(x[k]); }); return [...out].filter(id => !made(id)); }

  async function list(kind, d) { const files = []; for (const id of ids(d)) { const b = await get(kind, id); if (b) files.push([id, b.size]); } return files; }
  async function lacks(kind, files) { const out = []; for (const [id, size] of files) if ((await get(kind, id))?.size !== size) out.push(id); return out; }
  /* how much it is on the way */
  async function weight(kind, d, mark, some) { let sum = (await docPart(d, mark)).blob.size; for (const id of some) { const b = await get(kind, id); if (b) sum += (await squeeze(id, b)).blob.size; } return sum; }

  /* `info` says what it is: { kind, mark, title, keep, rev, … }. The other side gets it back with the document. */
  async function send(pipe, d, info, some, tell) {
    stop(); const x = ++n + '-' + Math.random().toString(36).slice(2, 6), me = out = { x, sent: 0, got: 0, wake: null, over: false };
    const done = new Promise((ok, no) => { me.end = e => { if (me.over) return; me.over = true; if (out === me) out = null; me.wake?.(); e ? no(Error(e)) : ok(); }; }); done.catch(() => {});
    const parts = []; for (const id of some) { const b = await get(info.kind, id); if (!b) throw Error('An attachment is missing'); parts.push({ id, type: b.type, ...await squeeze(id, b) }); } parts.push({ id: null, ...await docPart(d, info.mark) });
    const total = parts.reduce((a, p) => a + p.blob.size, 0), say = m => pipe.write(JSON.stringify(m)); me.tell = () => tell?.(me.got, total); me.tell();
    if (!me.over) await say({ t: 'doc', x, total, ...info, parts: parts.map(p => ({ id: p.id, type: p.type, z: p.z, n: p.blob.size, of: p.of })) });
    for (const p of parts) for (let at = 0; at < p.blob.size && !me.over; at += pipe.piece) {
      while (me.sent - me.got > pipe.ahead && !me.over) await new Promise(r => { me.wake = r; });
      if (me.over) break; const cut = p.blob.slice(at, at + pipe.piece); if (!await say({ t: 'part', x, s: await text64(cut) })) me.end('The connection was lost'); me.sent += cut.size;
    }
    return done;
  }
  async function take(m, pipe, { arrived, tell, failed }) {
    if (m.t === 'got') { if (out?.x === m.x) { out.got = m.n; out.tell(); out.wake?.(); } return; }
    if (m.t === 'done') { if (out?.x === m.x) out.end(m.e || null); return; }
    if (m.t === 'doc') { into = { ...m, i: 0, have: 0, n: 0, bits: [], tail: Promise.resolve(), doc: null }; tell?.(0, m.total); return; }
    if (m.t !== 'part' || into?.x !== m.x) return;
    const w = into, bit = from64(m.s), p = w.parts[w.i], say = a => pipe.write(JSON.stringify(a)); w.bits.push(bit); w.have += bit.length; w.n += bit.length; tell?.(w.n, w.total); say({ t: 'got', x: m.x, n: w.n }); if (w.have < p.n) return;
    const raw = new Blob(w.bits, { type: p.type || '' }); w.bits = []; w.have = 0; w.i++; const last = w.i === w.parts.length; if (last) into = null;
    w.tail = w.tail.then(async () => {
      const blob = p.z ? new Blob([await through(raw, new DecompressionStream('gzip'))], { type: p.type || '' }) : raw; if (blob.size !== p.of) throw Error('A part arrived damaged'); if (!p.id) { w.doc = await blob.text(); return; }
      if (w.kind !== 'drawing' && typeof FILES === 'object') { FILES.mem.set(p.id, blob); const u = FILES.urls.get(p.id); if (u) { URL.revokeObjectURL(u); FILES.urls.delete(p.id); } } if (w.keep) await V().files(w.kind).put(p.id, blob);
    });
    if (!last) { w.tail.catch(() => {}); return; }
    try { await w.tail; const d = JSON.parse(w.doc); if (Places.versions.markOf(d) !== w.mark) throw Error('It arrived damaged'); await arrived(d, w); say({ t: 'done', x: w.x }); } catch (e) { say({ t: 'done', x: w.x, e: e.message }); failed?.(e.message); }
  }
  function stop(why = 'Stopped') { out?.end(why); into = null; }
  return { ids, list, lacks, weight, send, take, stop, get busy() { return !!(out || into); }, types: ['doc', 'part', 'got', 'done'] };
})();
