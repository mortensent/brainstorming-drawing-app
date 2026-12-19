/* ================================================================ CAN and CAN FD
   Frames typed as bytes become the real bus: CAN_H and CAN_L drawn together in one lane (a
   differential pair), and the logic level the transceiver sees. Bit stuffing, CRC, the CAN FD
   stuff count with its fixed stuff bits, and the faster data phase after BRS are all generated.
   The decoder reads the bus back field by field, so a capture decodes the same way.

   One frame per line:   0x123: 11 22 33            classic, 11-bit identifier
                         0x18FF50E5: 01 02          29-bit identifier (more than 0x7FF, or 8 hex digits)
                         fd 0x123: 00 11 … (≤ 64)   CAN FD;  fd brs …  switches to the data rate
                         0x123 r                    remote frame (classic)
   Rate: "500k" or, for CAN FD, "500k / 2M" (arbitration / data).                               */
const FD_LEN = [0, 1, 2, 3, 4, 5, 6, 7, 8, 12, 16, 20, 24, 32, 48, 64];
const fdDlc = n => FD_LEN.findIndex(x => x >= n);
function canRates(s) { const [a, b] = String(s || '500k').split('/'); const arb = parseRate(a, 500e3); return { arb, data: parseRate(b, arb * 4) }; }
function crcBits(bits, poly, width, init = 0) {
  let crc = init; const top = 1 << (width - 1), mask = (1 << width) - 1;
  for (const b of bits) { const x = b ^ ((crc & top) ? 1 : 0); crc = (crc << 1) & mask; if (x) crc ^= poly; }
  return crc;
}
const toBits = (v, n) => Array.from({ length: n }, (_, i) => (v >> (n - 1 - i)) & 1);
const fromBits = bs => bs.reduce((a, b) => a * 2 + b, 0);
function parseCanLine(line) {
  const m = line.trim().match(/^(fd\s+)?(brs\s+)?(0x)?([0-9a-f]+)(x)?\s*(r)?\s*:?\s*(.*)$/i); if (!m) return null;
  const fd = !!m[1], brs = !!m[2], id = parseInt(m[4], 16), ext = !!m[5] || id > 0x7ff || m[4].length === 8;
  const data = (m[7] || '').split(/[\s,]+/).filter(Boolean).map(x => parseInt(x.replace(/^0x/i, ''), 16) & 255);
  return { fd, brs: fd && brs, id: id & (ext ? 0x1fffffff : 0x7ff), ext, rtr: !fd && !!m[6], data: data.slice(0, fd ? 64 : 8) };
}
/* The bits of one frame on the wire, each with the rate it is sent at. */
function canFrameBits(f) {
  const out = [], body = [];
  const id = f.ext ? [...toBits(f.id >> 18, 11), 1, 1, ...toBits(f.id & 0x3ffff, 18)] : toBits(f.id, 11);
  let dlc, len;
  if (f.fd) { dlc = fdDlc(f.data.length); len = FD_LEN[dlc]; } else { len = f.rtr ? 0 : f.data.length; dlc = f.rtr ? f.data.length || 0 : len; }
  const data = f.fd ? [...f.data, ...Array(len - f.data.length).fill(0xcc)] : f.data.slice(0, len);
  body.push(0, ...id);
  if (f.fd) body.push(0, ...(f.ext ? [] : [0]), 1, 0, f.brs ? 1 : 0, 0);   // RRS, (IDE), FDF, res, BRS, ESI
  else body.push(f.rtr ? 1 : 0, ...(f.ext ? [] : [0]), 0);                 // RTR, (IDE), r0  (extended: r1 r0)
  if (f.ext && !f.fd) body.push(0);
  body.push(...toBits(dlc, 4));
  for (const b of data) body.push(...toBits(b, 8));
  /* where the data rate starts and stops, counted in body bits: after BRS, through the CRC delimiter */
  const brsAt = f.fd ? 1 + id.length + (f.ext ? 1 : 2) + 2 : -1;
  const fast = i => f.brs && i > brsAt;
  /* dynamic stuffing */
  let run = 0, last = -1, stuffs = 0;
  const wire = [];
  const push = (b, k, fastBit) => { wire.push({ b, k, fast: fastBit }); };
  body.forEach((b, i) => {
    push(b, 'bit', fast(i));
    if (b === last) run++; else { run = 1; last = b; }
    if (run === 5) { const s = 1 - b; push(s, 'stuff', fast(i)); stuffs++; last = s; run = 1; }
  });
  if (!f.fd) {
    const crc = toBits(crcBits(body, 0x4599, 15), 15);
    for (const b of crc) { push(b, 'bit', false); if (b === last) run++; else { run = 1; last = b; } if (run === 5) { const s = 1 - b; push(s, 'stuff', false); last = s; run = 1; } }
  } else {
    const gray = (stuffs % 8) ^ ((stuffs % 8) >> 1), sc = [...toBits(gray, 3)]; sc.push(sc.reduce((a, b) => a ^ b, 0));
    const width = len > 16 ? 21 : 17, poly = width === 17 ? 0x1685b : 0x102899;
    const crcIn = [...wire.map(w => w.b), ...sc];
    const crc = toBits(crcBits(crcIn, poly, width, 1 << (width - 1)), width);
    const tail = [...sc, ...crc];
    let prev = wire[wire.length - 1].b;
    tail.forEach((b, i) => { if (i % 4 === 0) { push(1 - prev, 'fixed', f.brs); } push(b, 'bit', f.brs); prev = b; });
  }
  push(1, 'bit', f.brs);                          // CRC delimiter (still at the data rate)
  push(0, 'bit', false); push(1, 'bit', false);   // ACK slot (a receiver pulls it dominant), ACK delimiter
  for (let i = 0; i < 10; i++) push(1, 'bit', false); // EOF and intermission
  return { wire, len, dlc };
}
function synthCAN(text, rateText) {
  const { arb, data } = canRates(rateText), H = [], L = [], ev = [];
  let t = 4 / arb, level = 1;
  const edge = (at, v) => { const ramp = Math.min(.04 / arb, .25 / data);
    const [h0, l0] = level ? [2.5, 2.5] : [3.5, 1.5], [h1, l1] = v ? [2.5, 2.5] : [3.5, 1.5];
    H.push({ t: at, v: h0 }, { t: at + ramp, v: h1 }); L.push({ t: at, v: l0 }, { t: at + ramp, v: l1 }); ev.push([at, 0, v]); level = v; };
  H.push({ t: 0, v: 2.5 }); L.push({ t: 0, v: 2.5 });
  for (const line of String(text).split(/\n|;/).map(x => x.trim()).filter(Boolean)) {
    const f = parseCanLine(line); if (!f) continue;
    for (const w of canFrameBits(f).wire) { if (w.b !== level) edge(t, w.b); t += 1 / (w.fast ? data : arb); }
    t += 3 / arb;
  }
  H.push({ t, v: level ? 2.5 : 3.5 }); L.push({ t, v: level ? 2.5 : 1.5 });
  const pair = { name: 'CAN_H / CAN_L', unit: 'V', color: '#0ea5e9', color2: '#f97316', analog: true, pts: H, pts2: L, min: 1, max: 4 };
  const bus = buildChans(['Bus (RX)'], ev, [1])[0]; bus.color = '#6366f1';
  return { chans: [pair, bus], T: t, dec: { kind: 'can', rx: 1, arb, data } };
}
/* ---- decoding: sample the logic level in the middle of each bit */
/* payload(id, bytes, anns): optional, decodes the data field (see canPayloadDecoder) */
function decodeCAN(level, T, arb, dataRate, payload = null) {
  const out = [], Ta = 1 / arb, Td = 1 / dataRate;
  let t = 0;
  /* the start of frame: the first fall to dominant, found coarsely and then to a hundredth of a bit */
  const nextFall = from => { let x = from; const step = Math.min(Ta, Td) / 8; while (x < T) { if (level(x) === 0) { let lo = Math.max(from, x - step), hi = x; while (hi - lo > Math.min(Ta, Td) / 100) { const m = (lo + hi) / 2; if (level(m) === 0) hi = m; else lo = m; } return hi; } x += step; } return null; };
  while (t < T) {
    const sof = nextFall(t); if (sof == null) break;
    let cur = sof, fastNow = false;
    const take = () => { const w = fastNow ? Td : Ta, b = level(cur + w * .5), at = cur; cur += w; return { b, t0: at, t1: cur }; };
    const fields = [], raw = [];
    let run = 0, last = -1, stuffs = 0, err = '';
    const bit = (dyn = true) => {
      const x = take(); raw.push(x.b);
      if (dyn) {
        if (x.b === last) run++; else { run = 1; last = x.b; }
        if (run === 5) { const s = take(); if (s.b === x.b) err ||= 'stuff error'; out.push({ t0: s.t0, t1: s.t1, kind: 'stuff', text: '', detail: 'Stuff bit: inserted after five equal bits' }); stuffs++; last = s.b; run = 1; raw.push(s.b); }
      }
      return x;
    };
    const field = (n, kind, mk, dyn = true) => { const bs = []; for (let i = 0; i < n; i++) bs.push(bit(dyn)); const v = fromBits(bs.map(x => x.b)); const a = { t0: bs[0].t0, t1: bs[bs.length - 1].t1, kind, ...mk(v) }; out.push(a); fields.push(a); return v; };
    const body = [];
    const bodyBit = () => { const x = bit(); body.push(x.b); return x; };
    const bodyField = (n, kind, mk) => { const bs = []; for (let i = 0; i < n; i++) bs.push(bodyBit()); const v = fromBits(bs.map(x => x.b)); out.push({ t0: bs[0].t0, t1: bs[bs.length - 1].t1, kind, ...mk(v) }); return v; };
    bodyField(1, 'sof', () => ({ text: 'SOF', detail: 'Start of frame' }));
    const idA = bodyField(11, 'id', v => ({ text: 'ID 0x' + v.toString(16).toUpperCase(), detail: '' }));
    const ctl = []; const c1 = bodyBit(), ide = bodyBit(); ctl.push(c1, ide);
    let id = idA, ext = ide.b === 1, fd = false, brs = false, rtr = false, ctlEnd;
    if (ext) {
      const idB = bodyField(18, 'id', v => ({ text: 'ID ext', detail: '' })); id = (idA << 18) | idB;
      const r = bodyBit(), f1 = bodyBit(); ctl.push(r, f1); rtr = r.b === 1; fd = f1.b === 1;
    } else { rtr = c1.b === 1; const f1 = bodyBit(); ctl.push(f1); fd = f1.b === 1; }
    if (fd) { const res = bodyBit(), b = bodyBit(); ctl.push(res, b); brs = b.b === 1; if (brs) fastNow = true; const esi = bodyBit(); ctl.push(esi); }
    else if (ext) { const r0 = bodyBit(); ctl.push(r0); }
    ctlEnd = ctl[ctl.length - 1].t1;
    const idAnn = out.filter(a => a.kind === 'id' && a.t0 >= sof);
    idAnn.forEach((a, i) => { a.text = i ? '' : 'ID 0x' + id.toString(16).toUpperCase(); a.detail = `${ext ? '29-bit extended' : '11-bit standard'} identifier ${'0x' + id.toString(16).toUpperCase()} = ${id}`; });
    out.push({ t0: ctl[0].t0, t1: ctlEnd, kind: 'ctl', text: fd ? 'FD' + (brs ? ' BRS' : '') : rtr ? 'RTR' : 'Ctrl',
      detail: fd ? `FDF = 1: a CAN FD frame${brs ? '. BRS = 1: the data phase runs at ' + (dataRate / 1e6) + ' Mbit/s' : '. BRS = 0: one rate throughout'}. ESI = 0: the sender is error active.` : `${rtr ? 'RTR = 1: a remote frame, asking for data' : 'RTR = 0: a data frame'}, ${ext ? 'IDE = 1 (extended)' : 'IDE = 0 (standard)'}, reserved bit dominant.` });
    const dlc = bodyField(4, 'dlc', v => ({ text: 'DLC ' + v, detail: `Data length code ${v}: ${fd ? FD_LEN[v] : Math.min(v, 8)} bytes` }));
    const len = rtr ? 0 : fd ? FD_LEN[dlc] : Math.min(dlc, 8);
    const bytes = [], byteAnns = [];
    for (let i = 0; i < len; i++) { bodyField(8, 'data', v => { bytes.push(v); const hx = '0x' + v.toString(16).toUpperCase().padStart(2, '0'); return { text: hx, detail: `Byte ${i}: ${hx} = ${v}` }; }); byteAnns.push(out[out.length - 1]); }
    if (payload && bytes.length) out.push(...payload(id, bytes, byteAnns, fd));
    let crcOk;
    if (!fd) {
      const want = crcBits(body, 0x4599, 15);
      const got = field(15, 'crc', v => ({ text: 'CRC', detail: '' }));
      crcOk = got === want; out[out.length - 1].detail = `CRC-15 0x${got.toString(16).toUpperCase()}: ${crcOk ? 'matches' : 'does not match (0x' + want.toString(16).toUpperCase() + ' expected)'}`;
    } else {
      const dyn = raw.slice();   // everything on the wire so far, dynamic stuff bits included
      let prev = raw[raw.length - 1];
      const fixed = () => { const x = take(); if (x.b === prev) err ||= 'fixed stuff bit error'; out.push({ t0: x.t0, t1: x.t1, kind: 'stuff', text: '', detail: 'Fixed stuff bit (CAN FD)' }); };
      const width = len > 16 ? 21 : 17, tail = [];
      let k = 0;
      const tbit = () => { if (k % 4 === 0) fixed(); const x = take(); tail.push(x); prev = x.b; k++; return x; };
      const scBits = [tbit(), tbit(), tbit(), tbit()], g = fromBits(scBits.slice(0, 3).map(x => x.b)), par = scBits.slice(0, 3).reduce((a, x) => a ^ x.b, 0);
      let n = g; for (let s = g >> 1; s; s >>= 1) n ^= s;
      out.push({ t0: scBits[0].t0, t1: scBits[3].t1, kind: 'stuffc', text: 'SC ' + n, detail: `Stuff count ${n} (dynamic stuff bits mod 8, Gray coded${par === scBits[3].b ? ', parity ok' : ', parity wrong'}); ${stuffs % 8 === n ? 'matches' : 'counted ' + (stuffs % 8)}` });
      const cb = []; for (let i = 0; i < width; i++) cb.push(tbit());
      const got = fromBits(cb.map(x => x.b)), want = crcBits([...dyn, ...scBits.map(x => x.b)], width === 17 ? 0x1685b : 0x102899, width, 1 << (width - 1));
      crcOk = got === want;
      out.push({ t0: cb[0].t0, t1: cb[cb.length - 1].t1, kind: 'crc', text: 'CRC', detail: `CRC-${width} 0x${got.toString(16).toUpperCase()}: ${crcOk ? 'matches' : 'does not match (0x' + want.toString(16).toUpperCase() + ' expected)'}` });
    }
    const del = take(); fastNow = false;
    if (!del.b) err ||= 'CRC delimiter not recessive';
    const ack = take(), ackd = take();
    out.push({ t0: ack.t0, t1: ackd.t1, kind: ack.b ? 'nack' : 'ack', text: ack.b ? 'No ACK' : 'ACK', detail: ack.b ? 'Nobody acknowledged the frame' : 'A receiver pulled the ACK slot dominant' });
    const eof0 = cur; for (let i = 0; i < 7; i++) take();
    out.push({ t0: eof0, t1: cur, kind: 'eof', text: 'EOF', detail: `End of frame${err ? ' · ' + err : ''}${crcOk ? '' : ' · CRC error'}` });
    t = cur;
  }
  return out;
}
/* Captures: a logic RX channel, or a CAN_H / CAN_L pair read as a difference (dominant above 0.9 V). */
function canFromCapture(d, rx, canl, rates, payload = null) {
  d.src = d.chans;   // the channels as captured, for the editor's pickers
  const H = d.chans[rx], Lc = canl != null && canl !== '' && canl !== rx ? d.chans[canl] : null;
  let level;
  if (H?.analog && Lc?.analog) {
    level = t => analogAt(H, t) - analogAt(Lc, t) > .9 ? 0 : 1;
    const pair = { name: `${H.name} / ${Lc.name}`, unit: H.unit || 'V', color: H.color, color2: Lc.color, analog: true, pts: H.pts, pts2: Lc.pts, min: Math.min(H.min, Lc.min), max: Math.max(H.max, Lc.max) };
    d.chans = [pair, ...d.chans.filter(c => c !== H && c !== Lc)];
  } else if (H?.analog) { const mid = (H.min + H.max) / 2; level = t => analogAt(H, t) > mid ? 1 : 0; }
  else if (H) level = t => levelAt(H, t);
  else return [];
  return decodeCAN(level, d.T, rates.arb, rates.data, payload);
}
/* A payload as protobuf. With a length prefix, the first byte says how many bytes the message
   takes: CAN FD only has fixed lengths (12, 16, 20 … 64), so the rest is padding. The message type
   comes from an ID map ("0x18FF50E5 = MotorStatus", one per line) or the default type. */
function canPayloadDecoder(g) {
  if (!g.pbSchema?.trim()) return null;
  let S; try { S = parseProto(g.pbSchema); } catch (e) { return () => []; }
  const map = new Map(String(g.pbMap || '').split('\n').map(l => l.match(/^\s*(0x[0-9a-f]+|\d+)\s*[=:]\s*([\w.]+)/i)).filter(Boolean).map(m => [Number(m[1]), m[2]]));
  const prefix = (g.pbLen || 'prefix') === 'prefix';
  /* With an ID map, only the frames it names; without one, every CAN FD frame. */
  return (id, bytes, anns, fd) => {
    if (map.size ? !map.has(id) : !fd) return [];
    const typeName = map.get(id) || g.pbType || S.messages[0], msgT = typeName && S.resolve(typeName, '');
    if (!msgT) return [];
    let n = bytes.length, from = 0;
    if (prefix) {
      n = Math.min(bytes[0], bytes.length - 1); from = 1;
      Object.assign(anns[0], { kind: 'len', text: 'len ' + bytes[0], detail: `Length prefix: the message is ${bytes[0]} bytes${bytes[0] > bytes.length - 1 ? `, but only ${bytes.length - 1} follow` : bytes.length - 1 - bytes[0] ? `; the last ${bytes.length - 1 - bytes[0]} are padding to the CAN FD length` : ''}` });
      for (let i = 1 + n; i < anns.length; i++) Object.assign(anns[i], { kind: 'pad', text: 'pad', detail: 'Padding: not part of the message' });
    }
    if (!n) return [];
    const a0 = anns[from], a1 = anns[from + n - 1];
    try {
      const fields = pbDecode(new Uint8Array(bytes.slice(from, from + n)), msgT, S);
      return [{ t0: a0.t0, t1: a1.t1, kind: 'msg', row: 2, text: msgT.name.split('.').pop(), detail: pbFlat(fields).join(' · ') }];
    } catch (e) { return [{ t0: a0.t0, t1: a1.t1, kind: 'err', row: 2, text: 'not ' + msgT.name.split('.').pop(), detail: `Does not decode as ${msgT.name}: ${e.message}` }]; }
  };
}
Object.assign(ANNCOL, { len: '#a7f3d0', pad: '#e5e7eb', msg: '#bae6fd', sof: '#86efac', id: '#d1d5db', ctl: '#c4b5fd', dlc: '#93c5fd', crc: '#fde68a', stuffc: '#fbcfe8', eof: '#fda4af', stuff: '#f87171' });
