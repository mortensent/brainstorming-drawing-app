/* ------------------------------------------------------------------ M6: Before/After Wipe, Firmware Slide, CANable WebSerial & MQTT-Protobuf */

/* ---------- 1. Before / After Image Wipe Slider ---------- */
function wipeHTML(s) {
  const w = s.c.wipe || {};
  const pos = clamp(w.pos ?? 0.5, 0.02, 0.98);
  const pct = (pos * 100).toFixed(1);
  const vert = w.axis === 'y';
  if (!w.before && !w.after) {
    return `<div class="wipe-empty">Choose <b>Before</b> and <b>After</b> images in the side panel to compare them with an interactive wipe slider.</div>`;
  }
  const clip = vert ? `inset(${pct}% 0 0 0)` : `inset(0 0 0 ${pct}%)`;
  return `<div class="wipe-wrap${vert ? ' vert' : ''}" data-wipe-sid="${s.id}">
    <img class="wipe-img wipe-before" src="${esc(w.before || w.after)}" alt="${esc(w.beforeLabel || 'Before')}" draggable="false">
    <img class="wipe-img wipe-after" src="${esc(w.after || w.before)}" alt="${esc(w.afterLabel || 'After')}" style="clip-path:${clip}" draggable="false">
    <div class="wipe-lbl b">${esc(w.beforeLabel || 'Before')}</div>
    <div class="wipe-lbl a">${esc(w.afterLabel || 'After')}</div>
    <div class="wipe-bar" style="${vert ? 'top' : 'left'}:${pct}%"><div class="wipe-knob">${vert ? '↕' : '↔'}</div></div>
  </div>`;
}

let wipeDrag = null;
function setWipePos(wrap, pos, sync = true) {
  const p = clamp(pos, 0.02, 0.98), pct = (p * 100).toFixed(1);
  const vert = wrap.classList.contains('vert');
  const after = wrap.querySelector('.wipe-after'), bar = wrap.querySelector('.wipe-bar');
  if (after) after.style.clipPath = vert ? `inset(${pct}% 0 0 0)` : `inset(0 0 0 ${pct}%)`;
  if (bar) bar.style[vert ? 'top' : 'left'] = pct + '%';
  const sid = wrap.dataset.wipeSid, s = S(sid);
  if (s) { (s.c.wipe ||= {}).pos = p; }
  if (sync && !AUDIENCE) bc?.postMessage({ t: 'wipe', sid, pos: p });
}
document.addEventListener('pointerdown', e => {
  const wrap = e.target.closest?.('.wipe-wrap');
  if (!wrap || e.button !== 0) return;
  e.stopPropagation();
  wipeDrag = wrap;
  wrap.setPointerCapture?.(e.pointerId);
  const r = wrap.getBoundingClientRect();
  const pos = wrap.classList.contains('vert') ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width;
  setWipePos(wrap, pos);
});
document.addEventListener('pointermove', e => {
  if (!wipeDrag) return;
  const r = wipeDrag.getBoundingClientRect();
  const pos = wipeDrag.classList.contains('vert') ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width;
  setWipePos(wipeDrag, pos);
});
document.addEventListener('pointerup', () => { wipeDrag = null; });
document.addEventListener('pointercancel', () => { wipeDrag = null; });

/* ---------- 2. Firmware Resource Slide ---------- */
function firmwareSlideHTML(s) {
  const fw = s.c.firmware || {
    flashTotal: 524288, ramTotal: 131072, bootloader: 32768, slot0: 229376, slot1: 229376, nvs: 32768,
    imageFlash: 162400, imageRam: 48120,
    modules: [
      { name: 'libmbedtls.a', flash: 54200, ram: 8192 },
      { name: 'can_stack.o', flash: 28400, ram: 6400 },
      { name: 'nanopb.o', flash: 18900, ram: 4096 },
      { name: 'motor_ctrl.o', flash: 34500, ram: 12288 },
      { name: 'hal_drivers.a', flash: 26400, ram: 5120 },
    ],
  };
  return `<div class="fw-slide">${firmwareViewHTML(fw, esc)}</div>`;
}

/* ---------- 3. CANable USB (WebSerial slcan) + MQTT-over-WebSocket -> Protobuf ---------- */
const SLCAN_FD_DLC = [0, 1, 2, 3, 4, 5, 6, 7, 8, 12, 16, 20, 24, 32, 48, 64];

function parseSlcanFrame(raw) {
  const line = String(raw || '').trim();
  if (!line) return null;
  const cmd = line[0];
  if (!'tTdDbB'.includes(cmd)) return null;
  const ext = cmd === 'T' || cmd === 'D' || cmd === 'B';
  const fd = cmd === 'd' || cmd === 'D' || cmd === 'b' || cmd === 'B';
  const brs = cmd === 'b' || cmd === 'B';
  const idLen = ext ? 8 : 3;
  if (line.length < 1 + idLen + 1) return null;
  const idHex = line.slice(1, 1 + idLen);
  const dlcNibble = parseInt(line[1 + idLen], 16);
  if (isNaN(dlcNibble)) return null;
  const byteLen = fd ? (SLCAN_FD_DLC[dlcNibble] ?? 0) : Math.min(8, dlcNibble);
  const hexData = line.slice(2 + idLen, 2 + idLen + byteLen * 2);
  const data = [];
  for (let i = 0; i + 1 < hexData.length; i += 2) {
    const b = parseInt(hexData.slice(i, i + 2), 16);
    if (!isNaN(b)) data.push(b);
  }
  const id = parseInt(idHex, 16);
  if (isNaN(id)) return null;
  const idFmt = '0x' + id.toString(16).toUpperCase().padStart(ext ? 8 : 3, '0');
  const bytesFmt = data.map(b => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
  const textLine = `${fd ? (brs ? 'fd brs ' : 'fd ') : ''}${idFmt}: ${bytesFmt}`.trim();
  return { id, ext, fd, brs, data, textLine };
}

/* Minimal MQTT v3.1.1 binary packet helpers for browser WebSocket connections */
function mqttRemLen(len) {
  const out = [];
  let x = len;
  do { let d = x % 128; x = Math.floor(x / 128); if (x > 0) d |= 0x80; out.push(d); } while (x > 0);
  return out;
}
function mqttStr(s) {
  const b = new TextEncoder().encode(String(s));
  return [b.length >> 8, b.length & 255, ...b];
}
function encodeMqttConnect(clientId = 'sidequest-' + Math.random().toString(36).slice(2, 8)) {
  const varHdr = [0, 4, 77, 81, 84, 84, 4, 2, 0, 60]; // "MQTT", v4, clean session, 60s keepalive
  const payload = mqttStr(clientId);
  const body = [...varHdr, ...payload];
  return new Uint8Array([0x10, ...mqttRemLen(body.length), ...body]);
}
function encodeMqttSubscribe(topic, pktId = 1) {
  const body = [pktId >> 8, pktId & 255, ...mqttStr(topic), 0];
  return new Uint8Array([0x82, ...mqttRemLen(body.length), ...body]);
}
function decodeMqttPublish(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (u8.length < 4 || (u8[0] & 0xf0) !== 0x30) return null;
  const qos = (u8[0] >> 1) & 3;
  let mul = 1, rem = 0, i = 1;
  while (i < u8.length) {
    const b = u8[i++];
    rem += (b & 0x7f) * mul;
    if ((b & 0x80) === 0) break;
    mul *= 128;
  }
  const end = Math.min(u8.length, i + rem);
  const tLen = (u8[i] << 8) | u8[i + 1];
  i += 2;
  const topic = new TextDecoder().decode(u8.slice(i, i + tLen));
  i += tLen;
  if (qos > 0) i += 2; // packet identifier
  return { topic, payload: u8.slice(i, end) };
}

/* Decode a live CAN frame or MQTT payload using the slide's .proto schema + Type per ID map */
function decodeLiveCanPayload(g, frame) {
  const dec = typeof canPayloadDecoder === 'function' ? canPayloadDecoder(g) : null;
  if (!dec || !frame?.data?.length) return null;
  const anns = frame.data.map((_, i) => ({ t0: i, t1: i + 1 }));
  const res = dec(frame.id, frame.data, anns, !!frame.fd);
  return Array.isArray(res) ? (res[0] || null) : res;
}

/* Connect directly to a CANable USB slcan adapter via WebSerial API */
async function connectCanableUSB(onFrame, bitrateCmd = 'S6') {
  if (!navigator.serial) throw new Error('WebSerial is not available in this browser (use Chrome or Edge over HTTPS/localhost).');
  const port = await navigator.serial.requestPort();
  await port.open({ baudRate: 115200 });
  const writer = port.writable.getWriter();
  const enc = new TextEncoder();
  await writer.write(enc.encode(`C\r${bitrateCmd}\rO\r`));
  writer.releaseLock();
  let stopped = false, buf = '';
  const reader = port.readable.getReader();
  const dec = new TextDecoder();
  (async () => {
    try {
      while (!stopped) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const parts = buf.split('\r');
        buf = parts.pop() || '';
        for (const line of parts) {
          const f = parseSlcanFrame(line);
          if (f) onFrame(f);
        }
      }
    } catch (_) {}
  })();
  return async () => {
    stopped = true;
    try { reader.cancel(); } catch (_) {}
    try {
      const w = port.writable.getWriter();
      await w.write(enc.encode('C\r'));
      w.releaseLock();
    } catch (_) {}
    try { await port.close(); } catch (_) {}
  };
}

/* Connect to an MQTT-over-WebSocket gateway, decode JSON CAN frames or raw Protobuf payloads */
function connectMqttGateway(wsUrl, topic, onMessage) {
  const ws = new WebSocket(wsUrl, ['mqtt']);
  ws.binaryType = 'arraybuffer';
  ws.onopen = () => {
    ws.send(encodeMqttConnect());
    setTimeout(() => { if (ws.readyState === 1) ws.send(encodeMqttSubscribe(topic, 1)); }, 150);
  };
  ws.onmessage = ev => {
    const pub = decodeMqttPublish(new Uint8Array(ev.data));
    if (!pub) return;
    let parsed = null;
    try {
      const txt = new TextDecoder().decode(pub.payload);
      if (txt.trim().startsWith('{')) {
        const j = JSON.parse(txt);
        const id = typeof j.id === 'string' ? parseInt(j.id, 16) : (+j.id || 0);
        const data = Array.isArray(j.data) ? j.data : typeof j.data === 'string' ? j.data.trim().split(/[\s,]+/).filter(Boolean).map(x => parseInt(x, 16) & 255) : [];
        parsed = { topic: pub.topic, id, ext: id > 0x7ff, fd: !!j.fd, brs: !!j.brs, data };
      }
    } catch (_) {}
    if (!parsed) {
      const m = pub.topic.match(/(?:0x)?([0-9a-f]{3,8})$/i);
      const id = m ? parseInt(m[1], 16) : 0;
      parsed = { topic: pub.topic, id, ext: id > 0x7ff, fd: pub.payload.length > 8, brs: false, data: [...pub.payload] };
    }
    onMessage(parsed);
  };
  return () => { try { ws.close(); } catch (_) {} };
}
