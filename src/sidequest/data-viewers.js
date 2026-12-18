/* ------------------------------------------------------------------ data viewers
   Slides that hold more than fits on the screen: a document (PDF, image, text, or a viewer page
   such as the Releases program's view of a STEP model or an Altium release), digital signals
   (bytes decoded as I2C, UART or SPI, or a logic analyser capture), and protobuf messages. Each
   is browsed in place while presenting: pan and zoom, named waypoints, search. The audience
   window follows. Big files live beside the deck in the browser's file store and are packed into
   exported files. */

/* ---- files: kept in IndexedDB (they can be far bigger than the deck's storage allows) */
const FILES = {
  mem: new Map(), urls: new Map(), pending:new Set(),
  async store(id,blob) {
    this.pending.add(id);
    try { await vaultOp('put',blob,id); this.pending.delete(id); return true; }
    catch { return false; }
  },
  async put(blob) { const id = uid('f'); this.mem.set(id, blob); if (!(await this.store(id, blob))) toast('This browser could not keep the file: it lasts until the page is closed'); return id; },
  async get(id) {
    if (!id) return null; if (this.mem.has(id)) return this.mem.get(id);
    try { const b = await vaultOp('get',id); if (b) this.mem.set(id, b); return b; } catch (_) { return null; }
  },
  async url(id) { if (this.urls.has(id)) return this.urls.get(id); const b = await this.get(id); if (!b) return null; const u = URL.createObjectURL(b); this.urls.set(id, u); return u; },
};
const fileIds = d => [...new Set(d.scenes.flatMap(s => [s.c.doc?.fileId, s.c.doc?.compareFileId, s.c.signal?.fileId, s.c.proto?.fileId]).filter(Boolean))];
const blobToDataURL = b => new Promise((res, reject) => { const r = new FileReader(); r.onerror = () => reject(r.error); r.onload = () => res(r.result); r.readAsDataURL(b); });
function dataURLToBlob(u) { const [h, b64] = u.split(','), type = (h.match(/^data:([^;]+)/) || [])[1] || 'application/octet-stream', bin = atob(b64), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], { type }); }
/* files packed into an exported or imported deck come out of it into the store */
function unpackFiles(d, keep, remap = false) {
  const tasks = [], files = d?._files || {};
  for (const old of fileIds(d)) {
    if (!Object.hasOwn(files,old)) continue;
    const blob = dataURLToBlob(files[old]), id = remap ? uid('f') : old;
    if (remap) for (const scene of d.scenes) {
      for (const a of [scene.c.doc, scene.c.signal, scene.c.proto])
        if (a?.fileId === old) a.fileId = id;
      if (scene.c.doc?.compareFileId === old) scene.c.doc.compareFileId = id;
    }
    if (remap) for (const scene of d.scenes) for (const p of scene.c.probes || [])
      if (p.asset === old) p.asset = id;
    FILES.mem.set(id,blob);
    if (keep) tasks.push(FILES.store(id,blob));
  }
  delete d._files;
  return Promise.all(tasks);
}
/* @inline shared/assets.js */
const showAssets = () => attachmentInventory(deck,FILES.mem);
function pickFile(accept) { return new Promise(res => { const inp = document.createElement('input'); inp.type = 'file'; if (accept) inp.accept = accept; inp.onchange = () => res(inp.files[0] || null); inp.click(); }); }

/* ---- the live state of each viewer on screen (and what the audience is sent) */
const DVV = new Map(), DVD = new Map();
let dvSendQ = new Set();
function dvSend(sid) { if (!PR.on || AUDIENCE || !bc) return; if (!dvSendQ.size) requestAnimationFrame(() => { for (const id of dvSendQ) bc.postMessage({ t: 'dv', sid: id, view: DVV.get(id) }); dvSendQ.clear(); }); dvSendQ.add(sid); }
const liveDV = t => { const c = t?.closest?.('.dv'); return c && c.closest('#pbox > .slide, #edbox > .slide') ? c : null; };

/* ================================================================ digital signals
   A trace is channels of level changes over time: { name, color, e: times of changes, v0 }. */
const levelAt = (ch, t) => { let lo = 0, hi = ch.e.length; while (lo < hi) { const m = (lo + hi) >> 1; if (ch.e[m] <= t) lo = m + 1; else hi = m; } return (ch.v0 + lo) & 1; };
const firstAfter = (arr, t) => { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] < t) lo = m + 1; else hi = m; } return lo; };
const SIGCOL = ['#0ea5e9', '#f97316', '#22c55e', '#a855f7', '#ef4444', '#eab308', '#14b8a6', '#ec4899'];
const ANNCOL = { start: '#86efac', addr: '#d1d5db', rw: '#c4b5fd', ack: '#93c5fd', nack: '#fca5a5', data: '#fdd9b5', stop: '#fda4af', frame: '#fdd9b5', err: '#f87171' };
function parseRate(s, def) { const m = String(s || '').trim().match(/^([\d.]+)\s*([kKmM]?)/); if (!m) return def; return +m[1] * (m[2].toLowerCase() === 'k' ? 1e3 : m[2].toLowerCase() === 'm' ? 1e6 : 1) || def; }
/* channels from a list of level-setting events */
function buildChans(names, events, init = []) {
  const cur = names.map((_, i) => init[i] ?? 1), chans = names.map((n, i) => ({ name: n, color: SIGCOL[i % SIGCOL.length], v0: cur[i], e: [] }));
  events.sort((a, b) => a[0] - b[0]);
  for (const [t, c, v] of events) if (cur[c] !== v) { cur[c] = v; chans[c].e.push(t); }
  return chans;
}
const hexBytes = s => (String(s).match(/0x[0-9a-f]{1,2}|[0-9a-f]{1,2}!?/gi) || []);
/* bytes as I2C: "0x48 W 01 A5" (a line per transaction; R reads, the last read byte is NACKed; ! after a byte NACKs it) */
function synthI2C(text, rate) {
  const P = 1 / rate, ev = [], SDA = 0, SCL = 1; let t = P * 2;
  const set = (c, v, at) => ev.push([at, c, v]);
  for (const line of String(text).split(/[\n;]+/).map(x => x.trim()).filter(Boolean)) {
    const toks = line.split(/[\s,]+/).filter(Boolean); if (!toks.length) continue;
    const addr = parseInt(toks[0].replace(/^0x/i, ''), 16) & 0x7f, rw = /^r/i.test(toks[1] || '') ? 1 : 0;
    const data = toks.slice(/^[rw]$/i.test(toks[1] || '') ? 2 : 1).map(x => ({ b: parseInt(x.replace(/^0x/i, '').replace('!', ''), 16) & 255, nack: x.endsWith('!') }));
    set(SDA, 0, t); set(SCL, 0, t + P / 2); t += P;
    const byte = (v, ack) => { for (let i = 7; i >= 0; i--) { set(SDA, (v >> i) & 1, t + P / 4); set(SCL, 1, t + P / 2); set(SCL, 0, t + P); t += P; } set(SDA, ack ? 0 : 1, t + P / 4); set(SCL, 1, t + P / 2); set(SCL, 0, t + P); t += P; };
    byte((addr << 1) | rw, true);
    data.forEach((d, i) => byte(d.b, !(d.nack || (rw && i === data.length - 1))));
    set(SDA, 0, t + P / 4); set(SCL, 1, t + P / 2); set(SDA, 1, t + P * .75); t += P * 3;
  }
  return { chans: buildChans(['SDA', 'SCL'], ev), T: t + P, dec: { kind: 'i2c', sda: 0, scl: 1 } };
}
const textBytes = s => { const q = String(s).match(/^"([\s\S]*)"$|^'([\s\S]*)'$/); if (q) return [...new TextEncoder().encode(q[1] ?? q[2])]; return hexBytes(s).map(x => parseInt(x.replace(/^0x/i, '').replace('!', ''), 16)); };
function synthUART(text, baud) {
  const P = 1 / baud, ev = []; let t = P * 3;
  for (const b of textBytes(text.trim())) { ev.push([t, 0, 0]); for (let i = 0; i < 8; i++) ev.push([t + P * (i + 1), 0, (b >> i) & 1]); ev.push([t + P * 9, 0, 1]); t += P * 12; }
  return { chans: buildChans(['TX'], ev), T: t + P * 2, dec: { kind: 'uart', rx: 0, baud } };
}
/* bytes as SPI (mode 0): "MOSI: 9F 00 00" and an optional "MISO: FF EF 40" line */
function synthSPI(text, rate) {
  const P = 1 / rate, ev = [], lines = String(text).split('\n'), get = k => textBytes((lines.find(l => new RegExp('^\\s*' + k, 'i').test(l)) || '').replace(/^\s*\w+\s*:/, ''));
  const mosi = get('mosi').length ? get('mosi') : textBytes(lines[0] || ''), miso = get('miso'); let t = P * 2;
  ev.push([t, 0, 0]); t += P;
  mosi.forEach((b, k) => { for (let i = 7; i >= 0; i--) { ev.push([t, 2, (b >> i) & 1]); ev.push([t, 3, ((miso[k] ?? 0xff) >> i) & 1]); ev.push([t + P / 2, 1, 1]); ev.push([t + P, 1, 0]); t += P; } t += P / 2; });
  ev.push([t + P / 2, 0, 1]); t += P * 2;
  return { chans: buildChans(['CS', 'CLK', 'MOSI', 'MISO'], ev, [1, 0, 0, 1]), T: t, dec: { kind: 'spi', cs: 0, clk: 1, mosi: 2, miso: 3 } };
}
/* raw bits: "CLK: 0101 0101" and so on, a line per channel */
function synthRaw(text, rate) {
  const P = 1 / rate, lines = String(text).split('\n').map(l => l.trim()).filter(Boolean), names = [], ev = [], init = []; let T = 0;
  lines.forEach((l, c) => { const m = l.match(/^([^:]+):\s*(.*)$/); names.push(m ? m[1].trim() : 'D' + c); const bits = (m ? m[2] : l).replace(/[^01]/g, ''); init.push(+(bits[0] || 0)); [...bits].forEach((b, i) => ev.push([i * P, c, +b])); T = Math.max(T, bits.length * P); });
  return { chans: buildChans(names, ev, init), T: T || P, dec: null };
}
/* analogue waveforms: "V_3V3 (V): ramp 0..3.3 + ripple 0.08 8kHz", "I_LOAD (A): pulse 0.1..1.4 1.5kHz",
   "V_RING (V): damped 1.6 4kHz", "V_IN (V): sine 2.5 1.2 1kHz", or comma-separated numeric samples. */
function analogStats(pts) {
  let lo = Infinity, hi = -Infinity;
  for (const p of pts) { if (p.v < lo) lo = p.v; if (p.v > hi) hi = p.v; }
  if (!Number.isFinite(lo)) return { min: 0, max: 1 };
  if (Math.abs(hi - lo) < 1e-9) { const pad = Math.abs(lo) * 0.2 || 1; return { min: lo - pad, max: hi + pad }; }
  const pad = (hi - lo) * 0.08;
  return { min: lo - pad, max: hi + pad };
}
function analogAt(ch, t) {
  const pts = ch.pts; if (!pts?.length) return 0;
  if (t <= pts[0].t) return pts[0].v;
  if (t >= pts[pts.length - 1].t) return pts[pts.length - 1].v;
  let lo = 0, hi = pts.length - 1;
  while (lo + 1 < hi) { const m = (lo + hi) >> 1; if (pts[m].t <= t) lo = m; else hi = m; }
  const a = pts[lo], b = pts[hi], f = (t - a.t) / (b.t - a.t || 1);
  return a.v + (b.v - a.v) * f;
}
function parseAnalogChannel(line, idx, T) {
  const m = line.match(/^([^:]+):\s*(.*)$/);
  const rawName = (m ? m[1] : 'A' + (idx + 1)).trim();
  const um = rawName.match(/\(([^)]+)\)\s*$/);
  const unit = um ? um[1].trim() : '';
  const name = um ? rawName.slice(0, um.index).trim() : rawName;
  const spec = (m ? m[2] : line).trim();
  const N = 240, pts = [];
  if (/^[-+.\d\s,;]+$/.test(spec)) {
    const nums = spec.split(/[\s,;]+/).map(Number).filter(Number.isFinite);
    if (nums.length >= 2) {
      nums.forEach((v, i) => pts.push({ t: (i / (nums.length - 1)) * T, v }));
      return { name, unit, color: SIGCOL[idx % SIGCOL.length], analog: true, pts, ...analogStats(pts) };
    }
  }
  const parts = spec.split('+').map(s => s.trim()).filter(Boolean);
  const fns = parts.map(part => {
    const freq = (part.match(/([\d.]+)\s*([kKmM]?)[hH]z/) || []);
    const hz = freq[1] ? +freq[1] * (freq[2]?.toLowerCase() === 'k' ? 1e3 : freq[2]?.toLowerCase() === 'm' ? 1e6 : 1) : 2 / T;
    const rng = part.match(/(-?[\d.]+)\s*\.\.\s*(-?[\d.]+)/);
    const nums = (part.replace(/[\d.]+\s*[kKmM]?[hH]z/g, '').match(/-?[\d.]+/g) || []).map(Number);
    if (/^ramp/i.test(part)) { const a = rng ? +rng[1] : 0, b = rng ? +rng[2] : (nums[0] ?? 3.3); return t => a + (b - a) * Math.min(1, t / (T * 0.35)); }
    if (/^pulse/i.test(part)) { const a = rng ? +rng[1] : 0, b = rng ? +rng[2] : (nums[0] ?? 1); return t => (Math.sin(2 * Math.PI * hz * t) >= 0 ? b : a); }
    if (/^damped/i.test(part)) { const amp = nums[0] ?? 1.5; return t => amp * Math.exp(-t / (T * 0.28)) * Math.sin(2 * Math.PI * hz * t); }
    if (/^ripple/i.test(part)) { const amp = nums[0] ?? 0.1; return t => amp * Math.sin(2 * Math.PI * hz * t); }
    if (/^sine/i.test(part)) { const off = nums.length >= 2 ? nums[0] : 0, amp = nums.length >= 2 ? nums[1] : (nums[0] ?? 1); return t => off + amp * Math.sin(2 * Math.PI * hz * t); }
    const val = nums[0] ?? 0; return () => val;
  });
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * T;
    pts.push({ t, v: fns.reduce((s, f) => s + f(t), 0) });
  }
  return { name, unit, color: SIGCOL[idx % SIGCOL.length], analog: true, pts, ...analogStats(pts) };
}
function synthAnalog(text, rate) {
  const T = 1 / Math.max(1, rate) * 1000;
  const rows = String(text || '').split('\n').map(l => l.trim()).filter(Boolean);
  const chans = rows.map((l, i) => parseAnalogChannel(l, i, T));
  return { chans, T: T || 1e-3, dec: null };
}
/* a logic analyser or oscilloscope export: CSV (time in seconds, then 0/1 digital or float analogue columns) */
function parseCapture(csv) {
  const rows = csv.split(/\r?\n/).filter(Boolean); if (rows.length < 2) return null;
  const head = rows[0].split(',').map(x => x.trim().replace(/^"|"$/g, '')), n = head.length - 1; if (n < 1) return null;
  const parsed = [];
  let t0 = null, tl = 0;
  const isAnalog = new Array(n).fill(false);
  for (let r = 1; r < rows.length; r++) {
    const c = rows[r].split(','); const t = +c[0]; if (!Number.isFinite(t)) continue; if (t0 === null) t0 = t;
    const vals = [];
    for (let i = 0; i < n; i++) {
      const v = +c[i + 1];
      const num = Number.isFinite(v) ? v : 0;
      if (num !== 0 && num !== 1) isAnalog[i] = true;
      vals.push(num);
    }
    parsed.push([t - t0, vals]);
    tl = t - t0;
  }
  const chans = head.slice(1).map((h, i) => {
    const um = h.match(/\(([^)]+)\)\s*$/);
    const unit = um ? um[1].trim() : '';
    const clean = (um ? h.slice(0, um.index).trim() : h).replace(/^Channel\s*/i, 'D');
    if (isAnalog[i]) {
      const pts = parsed.map(([t, vals]) => ({ t, v: vals[i] }));
      return { name: clean, unit, color: SIGCOL[i % SIGCOL.length], analog: true, pts, ...analogStats(pts) };
    }
    const ch = { name: clean, color: SIGCOL[i % SIGCOL.length], v0: 0, e: [] };
    let cur = null;
    for (const [t, vals] of parsed) {
      const v = vals[i] ? 1 : 0;
      if (cur === null) { cur = v; ch.v0 = v; }
      else if (cur !== v) { cur = v; ch.e.push(t); }
    }
    return ch;
  });
  return { chans, T: Math.max(tl, ...chans.map(c => c.analog ? (c.pts.at(-1)?.t || 0) : (c.e[c.e.length - 1] || 0))) * 1.02 || 1 };
}
/* ---- decoders: from levels to annotations { t0, t1, kind, text, detail } */
function decodeI2C(chans, sda, scl) {
  const A = chans[sda], C = chans[scl], out = []; if (!A || !C) return out;
  const evs = [...A.e.map(t => [t, 'd']), ...C.e.map(t => [t, 'c'])].sort((a, b) => a[0] - b[0]);
  let bits = [], inTx = false, first = true, lastFall = 0, bitStart = 0, byteStart = 0, nBytes = 0, txStart = 0;
  for (const [t, k] of evs) {
    if (k === 'd' && levelAt(C, t) === 1) {
      const v = levelAt(A, t);
      if (v === 0) { out.push({ t0: t, t1: t, kind: 'start', text: inTx ? 'Sr' : 'Start', w: true }); inTx = true; first = true; bits = []; txStart = t; }
      else if (inTx) { out.push({ t0: t, t1: t, kind: 'stop', text: 'Stop', w: true }); inTx = false; }
      continue;
    }
    if (k === 'c' && inTx) {
      if (levelAt(C, t) === 1) { if (!bits.length) byteStart = lastFall; bits.push({ v: levelAt(A, t + 1e-12), t }); }
      else { lastFall = t; if (bits.length === 8 || bits.length === 9) bitStart = t;
        if (bits.length === 9) {
          const v = bits.slice(0, 8).reduce((a, b) => (a << 1) | b.v, 0), ack = bits[8].v === 0, t8 = bits[7].t, end8 = bitStart;
          const hx = '0x' + v.toString(16).toUpperCase().padStart(2, '0');
          if (first) { const ad = '0x' + (v >> 1).toString(16).toUpperCase().padStart(2, '0'), rw = v & 1 ? 'R' : 'W', tRW = bits[7].t - (bits[7].t - bits[6].t) / 2;
            out.push({ t0: byteStart, t1: tRW, kind: 'addr', text: 'Address ' + ad, detail: `7-bit address ${ad} (${v >> 1})` });
            out.push({ t0: tRW, t1: tRW + (bits[7].t - bits[6].t), kind: 'rw', text: rw, detail: rw === 'R' ? 'Read: the device sends' : 'Write: the controller sends' }); }
          else { nBytes++; out.push({ t0: byteStart, t1: bits[7].t + (bits[7].t - bits[6].t) / 2, kind: 'data', text: 'Data ' + hx, detail: `${hx} = ${v} = 0b${v.toString(2).padStart(8, '0')}${v >= 32 && v < 127 ? ` = '${String.fromCharCode(v)}'` : ''}` }); }
          const ta = bits[8].t, half = (bits[8].t - bits[7].t) / 2;
          out.push({ t0: ta - half, t1: ta + half, kind: ack ? 'ack' : 'nack', text: ack ? 'Ack' : 'NACK', detail: ack ? 'Acknowledged' : 'Not acknowledged' });
          bits = []; first = false;
        }
      }
    }
  }
  /* widen the instant start/stop marks to a little band either side */
  const span = out.filter(a => a.kind === 'ack').map(a => a.t1 - a.t0)[0] || 1e-6;
  for (const a of out) if (a.w) { a.t0 -= span * .6; a.t1 += span * .6; delete a.w; }
  return out;
}
function decodeUART(chans, rx, baud) {
  const C = chans[rx], out = [], P = 1 / baud; if (!C) return out;
  let i = 0, t = 0;
  while (true) {
    i = firstAfter(C.e, t); while (i < C.e.length && levelAt(C, C.e[i]) !== 0) i++; if (i >= C.e.length) break;
    const t0 = C.e[i]; let v = 0; for (let b = 0; b < 8; b++) v |= levelAt(C, t0 + P * (b + 1.5)) << b;
    const ok = levelAt(C, t0 + P * 9.5) === 1, hx = '0x' + v.toString(16).toUpperCase().padStart(2, '0'), ch = v >= 32 && v < 127 ? ` '${String.fromCharCode(v)}'` : '';
    out.push({ t0, t1: t0 + P * 10, kind: ok ? 'frame' : 'err', text: hx + ch, detail: `${hx} = ${v}${ch}${ok ? '' : ' · framing error'}` });
    t = t0 + P * 9.6;
  }
  return out;
}
function decodeSPI(chans, d) {
  const CS = chans[d.cs], CK = chans[d.clk], MO = chans[d.mosi], MI = chans[d.miso], out = []; if (!CK || !MO) return out;
  let bits = [], ins = [], t0 = 0, last = 0;
  for (const t of CK.e) {
    if (CS && levelAt(CS, t) === 1) { bits = []; ins = []; continue; }
    if (levelAt(CK, t + 1e-12) === 1) { if (!bits.length) t0 = t; bits.push(levelAt(MO, t)); if (MI) ins.push(levelAt(MI, t)); last = t;
      if (bits.length === 8) { const v = bits.reduce((a, b) => (a << 1) | b, 0), w = MI ? ins.reduce((a, b) => (a << 1) | b, 0) : null, hx = x => '0x' + x.toString(16).toUpperCase().padStart(2, '0'), half = (last - t0) / 14;
        out.push({ t0: t0 - half, t1: last + half, kind: 'data', text: hx(v) + (w !== null ? ' / ' + hx(w) : ''), detail: `MOSI ${hx(v)}${w !== null ? ` · MISO ${hx(w)}` : ''}` }); bits = []; ins = []; } }
  }
  return out;
}
/* the trace for a slide: synthesised from bytes, or a capture from the file store (async) */
async function signalData(s) {
  const g = s.c.signal || {}, key = JSON.stringify([g.source, g.proto, g.text, g.rate, g.fileId, g.decoder, g.map, g.pbSchema, g.pbType, g.pbLen, g.pbMap]);
  if (DVD.get(s.id)?.key === key) return DVD.get(s.id).data;
  let d = null;
  if (g.source === 'capture') {
    const b = await FILES.get(g.fileId); if (!b) return null;
    d = parseCapture(await b.text()); if (!d) return null;
    const m = g.map || {}, dk = g.decoder || 'none';
    if (dk === 'can') { const r = canRates(g.rate); d.dec = { kind: 'can' }; d.ann = canFromCapture(d, +(m.rx ?? 0), m.canl === '' || m.canl == null ? null : +m.canl, r, canPayloadDecoder(g)); DVD.set(s.id, { key, data: d }); return d; }
    d.dec = dk === 'i2c' ? { kind: 'i2c', sda: +(m.sda ?? 0), scl: +(m.scl ?? 1) } : dk === 'uart' ? { kind: 'uart', rx: +(m.rx ?? 0), baud: parseRate(g.rate, 115200) } : dk === 'spi' ? { kind: 'spi', cs: +(m.cs ?? 0), clk: +(m.clk ?? 1), mosi: +(m.mosi ?? 2), miso: +(m.miso ?? 3) } : null;
  } else {
    const p = g.proto || 'i2c', text = g.text || '';
    if (p === 'can') { d = synthCAN(text, g.rate); d.ann = decodeCAN(t => levelAt(d.chans[1], t), d.T, d.dec.arb, d.dec.data, canPayloadDecoder(g)); DVD.set(s.id, { key, data: d }); return d; }
    d = p === 'analog' ? synthAnalog(text, parseRate(g.rate, 500e3)) : p === 'uart' ? synthUART(text, parseRate(g.rate, 115200)) : p === 'spi' ? synthSPI(text, parseRate(g.rate, 1e6)) : p === 'raw' ? synthRaw(text, parseRate(g.rate, 1e3)) : synthI2C(text, parseRate(g.rate, 1e5));
  }
  const dc = d.dec;
  if (g.source === 'capture' && dc) for (const [role, i] of Object.entries(dc)) if (role !== 'kind' && role !== 'baud' && d.chans[i]) {
    const name = d.chans[i].name.split(' · ')[0];
    d.chans[i].name = name.toUpperCase() === role.toUpperCase() ? name : name + ' · ' + role.toUpperCase();
  }
  d.ann = !dc ? [] : dc.kind === 'i2c' ? decodeI2C(d.chans, dc.sda, dc.scl) : dc.kind === 'uart' ? decodeUART(d.chans, dc.rx, dc.baud) : decodeSPI(d.chans, dc);
  DVD.set(s.id, { key, data: d });
  return d;
}
const fmtT = (t, span) => { const a = Math.abs(span || t); return a >= 1 ? +t.toFixed(3) + ' s' : a >= 1e-3 ? +(t * 1e3).toFixed(3) + ' ms' : a >= 1e-6 ? +(t * 1e6).toFixed(2) + ' µs' : +(t * 1e9).toFixed(1) + ' ns'; };
/* draw the signal viewer: toolbar, the lanes with decoded bands, a decode row, and an overview of the whole trace */
function signalInner(s, d, v) {
  const g = s.c.signal || {}, Wd = 1408, Hd = 610, top = 64, gut = 112, pw = Wd - gut - 16;
  if (!d) return `<div class="dvmsg">${g.source === 'capture' ? (g.fileId ? 'Loading the capture…' : 'Bring in a logic analyser capture (CSV) in the side panel') : 'Type some bytes in the side panel'}</div>`;
  const t0 = v.t0 ?? 0, t1 = v.t1 ?? d.T, X = t => gut + (t - t0) / (t1 - t0) * pw;
  const nC = d.chans.length, hasAnalog = d.chans.some(c => c.analog), lane = clamp((Hd - top - 150) / Math.max(1, nC), hasAnalog ? 62 : 42, hasAnalog ? 128 : 86), y0 = top + 34;
  let g2 = '';
  /* decoded bands behind the lanes, as in a protocol diagram */
  const vis = d.ann.filter(a => a.t1 >= t0 && a.t0 <= t1), labelled = vis.length < 140, row2 = vis.filter(a => a.row === 2);
  for (const a of vis) { if (a.row === 2) continue; const x0 = Math.max(gut, X(a.t0)), x1 = Math.min(gut + pw, X(a.t1)); if (x1 - x0 < .5) continue; const q = v.match === d.ann.indexOf(a);
    g2 += `<rect x="${x0.toFixed(1)}" y="${top + 28}" width="${(x1 - x0).toFixed(1)}" height="${(nC * lane + 10).toFixed(1)}" fill="${ANNCOL[a.kind] || '#e5e7eb'}" fill-opacity="${q ? .55 : .3}"${q ? ` stroke="var(--s-accent)" stroke-width="3"` : ''}/>`;
    if (labelled && x1 - x0 > a.text.length * 9 + 8) g2 += `<text x="${((x0 + x1) / 2).toFixed(1)}" y="${top + 20}" text-anchor="middle" class="dvlab">${esc(a.kind === 'data' || a.kind === 'addr' ? a.text.split(' ')[0] : a.text)}</text>`; }
  /* lanes */
  const fmtV = (val, u) => (Math.abs(val) >= 100 ? val.toFixed(0) : Math.abs(val) >= 10 ? val.toFixed(1) : val.toFixed(2)) + (u ? ' ' + u : '');
  d.chans.forEach((ch, i) => {
    const yH = y0 + i * lane + 6, yL = y0 + (i + 1) * lane - 12;
    if(v.channel===ch.name) g2 += `<rect x="0" y="${yH-5}" width="100%" height="${lane-2}" rx="8" fill="${ch.color}" opacity=".19"/>`;
    g2 += `<text x="${gut - 16}" y="${(yH + yL) / 2 + (ch.analog ? 2 : 8)}" text-anchor="end" class="dvch" data-channel="${esc(ch.name)}" style="cursor:pointer;pointer-events:auto;fill:${ch.color}">${esc(ch.name)}</text>`;
    if (ch.analog) {
      const Y = val => yL - ((val - ch.min) / (ch.max - ch.min || 1)) * (yL - yH);
      g2 += `<text x="${gut - 16}" y="${yH + 9}" text-anchor="end" class="dvt" style="font-size:10px">${esc(fmtV(ch.max, ch.unit))}</text><text x="${gut - 16}" y="${yL}" text-anchor="end" class="dvt" style="font-size:10px">${esc(fmtV(ch.min, ch.unit))}</text>`;
      g2 += `<line x1="${gut}" x2="${gut + pw}" y1="${yH}" y2="${yH}" class="dvax" opacity=".25"/><line x1="${gut}" x2="${gut + pw}" y1="${((yH + yL) / 2).toFixed(1)}" y2="${((yH + yL) / 2).toFixed(1)}" class="dvax" opacity=".18" stroke-dasharray="4 4"/><line x1="${gut}" x2="${gut + pw}" y1="${yL}" y2="${yL}" class="dvax" opacity=".25"/>`;
      const visPts = ch.pts.filter(p => p.t >= t0 - (t1 - t0) * 0.05 && p.t <= t1 + (t1 - t0) * 0.05);
      let path = '';
      if (visPts.length > pw) {
        for (let px = 0; px < pw; px += 2) {
          const ta = t0 + (px / pw) * (t1 - t0), tb = t0 + ((px + 2) / pw) * (t1 - t0);
          const va = analogAt(ch, ta), vb = analogAt(ch, tb);
          path += (px === 0 ? `M${gut + px} ${Y(va).toFixed(1)}` : `L${gut + px} ${Y(va).toFixed(1)}`) + `L${gut + px + 2} ${Y(vb).toFixed(1)}`;
        }
      } else if (visPts.length >= 2) {
        path = visPts.map((p, k) => `${k ? 'L' : 'M'}${clamp(X(p.t), gut, gut + pw).toFixed(1)} ${Y(p.v).toFixed(1)}`).join('');
      }
      if (ch.pts2) { /* a differential pair: both conductors in one lane, the gap between them is the signal */
        const line = pts => { const c = { pts }; let p = ''; for (let px = 0; px <= pw; px += 1) { const vv = analogAt(c, t0 + px / pw * (t1 - t0)); p += `${px ? 'L' : 'M'}${gut + px} ${Y(vv).toFixed(1)}`; } return p; };
        const pa = line(ch.pts), pb = line(ch.pts2);
        g2 += `<path d="${pa}" fill="none" stroke="${ch.color}" stroke-width="2.4" stroke-linejoin="round" class="dvan"/><path d="${pb}" fill="none" stroke="${ch.color2}" stroke-width="2.4" stroke-linejoin="round" class="dvan"/>`;
        const [n1, n2] = ch.name.split(' / ');
        g2 += `<text x="${gut + pw - 6}" y="${yH + 12}" text-anchor="end" class="dvt" style="fill:${ch.color};font-size:11px">${esc(n1 || '')}</text><text x="${gut + pw - 6}" y="${yL - 4}" text-anchor="end" class="dvt" style="fill:${ch.color2};font-size:11px">${esc(n2 || '')}</text>`;
        return;
      }
      if (path) {
        g2 += `<path d="${path}L${gut + pw} ${yL}L${gut} ${yL}Z" fill="${ch.color}" fill-opacity=".12"/>`;
        g2 += `<path d="${path}" fill="none" stroke="${ch.color}" stroke-width="2.6" stroke-linejoin="round" class="dvan"/>`;
      }
      return;
    }
    let i0 = firstAfter(ch.e, t0), lv = levelAt(ch, t0), path = `M${gut} ${lv ? yH : yL}`, px = gut;
    const cnt = firstAfter(ch.e, t1) - i0;
    if (cnt > pw * 1.5) { /* too dense to draw each change: show activity per pixel */
      let x = gut; while (x < gut + pw) { const ta = t0 + (x - gut) / pw * (t1 - t0), tb = t0 + (x + 2 - gut) / pw * (t1 - t0), n = firstAfter(ch.e, tb) - firstAfter(ch.e, ta); path += n ? `M${x} ${yH}V${yL}` : `M${x} ${levelAt(ch, ta) ? yH : yL}h2`; x += 2; }
    } else {
      for (let k = i0; k < ch.e.length && ch.e[k] <= t1; k++) { const x = X(ch.e[k]); path += `H${x.toFixed(1)}`; lv ^= 1; path += `V${lv ? yH : yL}`; px = x; }
      path += `H${gut + pw}`;
    }
    g2 += `<path d="${path}" fill="none" stroke="${ch.color}" stroke-width="3.5" stroke-linejoin="round"/>`;
  });
  if (hasAnalog && v.hoverT != null && v.hoverT >= t0 && v.hoverT <= t1) {
    const hx = X(v.hoverT);
    g2 += `<line x1="${hx.toFixed(1)}" x2="${hx.toFixed(1)}" y1="${y0}" y2="${y0 + nC * lane}" stroke="var(--s-accent)" stroke-width="1.5" stroke-dasharray="4 3" opacity=".8"/>`;
  }
  /* the decoded values in a row of their own */
  const yd = y0 + nC * lane + 8;
  if (d.ann.length) { g2 += `<text x="${gut - 16}" y="${yd + 26}" text-anchor="end" class="dvch">${esc((d.dec?.kind || '').toUpperCase())}</text>`;
    for (const a of vis) { const x0 = Math.max(gut, X(a.t0)), x1 = Math.min(gut + pw, X(a.t1)); if (a.row === 2 || x1 - x0 < 2 || a.kind === 'start' || a.kind === 'stop') continue;
      g2 += `<rect x="${x0.toFixed(1)}" y="${yd + 6}" width="${(x1 - x0).toFixed(1)}" height="30" rx="7" fill="${ANNCOL[a.kind]}" fill-opacity=".85"/>${x1 - x0 > a.text.length * 9 ? `<text x="${((x0 + x1) / 2).toFixed(1)}" y="${yd + 27}" text-anchor="middle" class="dvval">${esc(a.text.replace(/^(Address|Data) /, ''))}</text>` : ''}`; } }
  /* a second row for decoded payloads (a protobuf message across a CAN frame's data bytes) */
  const yd2 = yd + 40; d.row2y = [yd2, yd2 + 40];
  if (d.ann.some(a => a.row === 2)) { g2 += `<text x="${gut - 16}" y="${yd2 + 26}" text-anchor="end" class="dvch">PROTO</text>`;
    for (const a of row2) { const x0 = Math.max(gut, X(a.t0)), x1 = Math.min(gut + pw, X(a.t1)); if (x1 - x0 < 2) continue;
      const room = Math.floor((x1 - x0 - 16) / 8.5), txt = x1 - x0 > a.text.length * 9 ? (a.text + (a.detail && room > a.text.length + 6 ? ' · ' + a.detail : '')).slice(0, Math.max(a.text.length, room)) : '';
      g2 += `<rect x="${x0.toFixed(1)}" y="${yd2 + 6}" width="${(x1 - x0).toFixed(1)}" height="30" rx="7" fill="${ANNCOL[a.kind]}" fill-opacity=".9"/>${txt ? `<text x="${(x0 + 10).toFixed(1)}" y="${yd2 + 27}" class="dvval">${esc(txt)}</text>` : ''}`; } }
  /* time axis */
  const ya = (d.ann.some(a => a.row === 2) ? yd2 : yd) + 52, ticks = niceTicks(t0, t1, 8);
  for (const tk of ticks) { const x = X(tk); if (x < gut || x > gut + pw) continue; g2 += `<line x1="${x}" x2="${x}" y1="${ya - 6}" y2="${ya}" class="dvax"/><text x="${x}" y="${ya + 20}" text-anchor="middle" class="dvt">${esc(fmtT(tk, t1 - t0))}</text>`; }
  g2 += `<line x1="${gut}" x2="${gut + pw}" y1="${ya - 6}" y2="${ya - 6}" class="dvax"/>`;
  /* overview of the whole trace with the part in view */
  const yo = Hd - 34, OX = t => gut + t / d.T * pw, c0 = d.chans[0];
  let op = '';
  if (c0?.analog) {
    const oy = val => yo + 22 - ((val - c0.min) / (c0.max - c0.min || 1)) * 18;
    for (let x = 0; x <= pw; x += 4) op += `${x ? 'L' : 'M'}${gut + x} ${oy(analogAt(c0, x / pw * d.T)).toFixed(1)}`;
  } else if (c0) {
    for (let x = 0; x < pw; x += 3) { const ta = x / pw * d.T, tb = (x + 3) / pw * d.T, n = firstAfter(c0.e, tb) - firstAfter(c0.e, ta); if (n) op += `M${gut + x} ${yo + 4}v18`; }
  }
  g2 += `<rect x="${gut}" y="${yo}" width="${pw}" height="26" rx="6" class="dvov"/><path d="${op}" fill="none" stroke="${c0?.color || '#0ea5e9'}" stroke-width="2" opacity=".6"/>`;
  for (const m of g.marks || []) { const x = OX((m.t0 + m.t1) / 2); g2 += `<path d="M${x} ${yo - 2}l-5 -8h10z" fill="var(--s-accent)"/>`; }
  g2 += `<rect x="${OX(t0).toFixed(1)}" y="${yo - 1}" width="${Math.max(3, OX(t1) - OX(t0)).toFixed(1)}" height="28" rx="5" class="dvwin" data-dvov/>`;
  /* the bar: waypoints, search */
  const ms = v.q ? d.ann.map((a, i) => i).filter(i => (d.ann[i].text + ' ' + (d.ann[i].detail || '')).toLowerCase().includes(v.q.toLowerCase())) : [];
  const bar = `<div class="dvbar"><div class="dvmarks">${(g.marks || []).map((m, i) => `<button class="dvmark" data-dvmark="${i}">${esc(m.name)}</button>`).join('') || '<span class="dvhint">drag to pan · scroll to zoom · double-click for all</span>'}</div>
    <div class="dvfind"><input class="dvq" data-dvq placeholder="Search: 0x48, NACK, 'A'…" value="${esc(v.q || '')}"><span class="dvn">${v.q ? (ms.length ? `${ms.indexOf(v.match) + 1 || '–'} of ${ms.length}` : 'none') : ''}</span><button data-dvstep="-1" title="Previous">‹</button><button data-dvstep="1" title="Next">›</button><button data-dvfit title="Show it all">⤢</button></div></div>`;
  const tip = v.hover != null && d.ann[v.hover] ? (() => { const a = d.ann[v.hover], x = clamp(X((a.t0 + a.t1) / 2), 200, Wd - 220); return `<div class="dvtip" style="left:${x}px;top:${y0 - 6}px"><b>${esc(a.text)}</b>${esc(a.detail || '')}<small>${esc(fmtT(a.t0, t1 - t0))} – ${esc(fmtT(a.t1, t1 - t0))}</small></div>`; })()
    : hasAnalog && v.hoverT != null && v.hoverT >= t0 && v.hoverT <= t1 ? (() => { const x = clamp(X(v.hoverT), 200, Wd - 220); const vals = d.chans.map(c => c.pts2 ? (() => { const a = analogAt(c, v.hoverT), b = analogAt({ pts: c.pts2 }, v.hoverT); return `${c.name}: ${fmtV(a, c.unit)} / ${fmtV(b, c.unit)}, difference ${fmtV(a - b, c.unit)}`; })() : c.analog ? `${c.name}: ${fmtV(analogAt(c, v.hoverT), c.unit)}` : `${c.name}: ${levelAt(c, v.hoverT)}`).join(' · '); return `<div class="dvtip" style="left:${x}px;top:${y0 - 6}px"><b>${esc(fmtT(v.hoverT, t1 - t0))}</b>${esc(vals)}</div>`; })() : '';
  return `${bar}<svg viewBox="0 0 ${Wd} ${Hd}" class="dvsvg">${g2}</svg>${tip}`;
}

/* ================================================================ protobuf messages */
