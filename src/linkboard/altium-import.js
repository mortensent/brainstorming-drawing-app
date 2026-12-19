/* ------------------------------------------------------------------ Altium release → board overview
   Reads a release's netlist (Protel or WireList .NET, or a pin list CSV), with its BOM CSV if there
   is one, or the release .zip that holds them. Parts that only support a chip are folded into it:
   decoupling caps, pull-ups, filters, threshold dividers, ESD diodes, crystals, LEDs, test points.
   What is left (chips, connectors, regulators, transistors) becomes boxes. Rails are flags on the
   boxes instead of lines back to the regulator, and so are signals that reach many boxes; the rest
   are connections grouped by the boxes they join. Values worked out from the folded parts, such as
   an eFuse's operating range, are written on the box. */

const REL_CATS = [
  ['decoupling', 'Decoupling and bulk caps', 'hidden', 'decoupling caps'],
  ['pull', 'Pull-ups, pull-downs, straps', 'a note on the chip', 'pull-ups and straps'],
  ['filter', 'RC filters and filter caps', '“filtered” on the line', 'filter parts'],
  ['divider', 'Dividers that set thresholds', 'a value on the chip', 'divider resistors'],
  ['esd', 'ESD and TVS diodes', '“protected” on the connector', 'ESD diodes'],
  ['term', 'Bus terminations', '“terminated” on the connector', 'termination parts'],
  ['series', 'Ferrite beads and series parts', 'part of the line or rail', 'series parts'],
  ['xtal', 'Crystals and oscillators', 'a frequency on the chip', 'crystal parts'],
  ['led', 'LEDs and their resistors', 'a note on the chip', 'LED parts'],
  ['support', 'Other support parts', 'listed on the chip', 'other support parts'],
  ['tp', 'Test points, fiducials, holes', 'hidden', 'test points and holes'],
];
const REL_GND = /^(?:[ADPSC]?GND\w*|\w*_GND|VSS\w*|0V|CHASSIS|EARTH|PE|SHIELD)$/i;
const REL_RAIL = /^(?:[+-]?\d+V\d*\w*|P\d+V\d*\w*|V(?:CC|DD|IN|BUS|SYS|BAT|MOT|IO|CORE|REF|PP|M)\w*|AVDD\w*|DVDD\w*|AVCC\w*|\w+_[+]?\d+V\d*\w*|\w+_V(?:CC|DD|IN|BUS|SYS)\w*)$/i;
const REL_NOT_RAIL = /SENSE|SNS|FB|DIV|MON|ADC|UV|OV|_EN$|^EN|PGOOD|DET|BOOT|BST/i;
const REL_AUTO = /^(?:Net[A-Z]*\d+_\w+|N\$?\d+|Net\d+)$/i;
const REL_OUT_PIN = /^(?:V?OUT\w*|VO|SW\d*|LX\d*|PH|VREG\w*|OUTPUT|VCAP_?OUT)$/i;
const REL_UNIVERSAL = /RESET|RST|SYNC|PG(OOD)?$|PWR_?GOOD|ENABLE|_EN$|^EN$|WAKE|SLEEP|FAULT|ALERT|IRQ|1PPS|^PPS/i;
const REL_ESD = /\bESD\b|\bTVS\b|TPD\d|PESD|USBLC|SP05|SMBJ|SMAJ|SMCJ|SM\d{3}|PRTR|SRV05|RCLAMP|TPSMB/;
const REL_FUNCS = [
  ['eFuse', /E-?FUSE|HOT.?SWAP|SURGE.?STOP|TPS259|TPS266|TPS1663|LTC436|LM506|MAX176|IDEAL.?DIODE|LM7480/, 'power', 'red'],
  ['Buck', /BUCK|STEP.?DOWN|TPS54|TPS56|TPS62|LMR3|LMR1|LM259|MP23|MP15|RT8|AOZ|SY8/, 'power', 'red'],
  ['Boost', /BOOST|STEP.?UP|TPS6103|MT3608/, 'power', 'red'],
  ['LDO', /\bLDO\b|LINEAR.?REG|AMS1117|LM1117|TLV7|AP2112|MCP17|XC62|NCP11|LP59|TPS7A|LM317/, 'power', 'orange'],
  ['Regulator', /REGULATOR|DC.?DC|CONVERTER|PMIC/, 'power', 'red'],
  ['Load switch', /LOAD.?SWITCH|TPS22|SIP32|AP22/, 'power', 'orange'],
  ['Charger', /CHARGER|BQ24|BQ25|MCP738|TP4056/, 'power', 'amber'],
  ['Supervisor', /SUPERVISOR|RESET.?IC|VOLTAGE.?DETECT|TPS38|MAX80|APX80|TLV80/, 'other', 'slate'],
  ['MCU', /\bMCU\b|MICROCONTROLLER|STM32|ESP32|ATSAM|ATMEGA|ATTINY|NRF5|RP2040|PIC1\d|PIC3\d|MSP430|LPC\d|MIMXRT|EFR32|GD32|CH32|SAMD|S32K|TMS320|RA\dM/, 'mcu', 'blue'],
  ['CAN controller', /MCP251[5-8]|SJA1000|CAN.?CONTROLLER/, 'comm', 'violet'],
  ['CAN transceiver', /\bCAN\b|TCAN|TJA1|SN65HVD2|ISO104|MCP256/, 'comm', 'violet'],
  ['RS-485', /RS.?485|RS.?422|MAX48|SN65HVD7|THVD|ADM248/, 'comm', 'violet'],
  ['Ethernet PHY', /ETHERNET|\bPHY\b|LAN87|DP838|KSZ8|W5500/, 'comm', 'indigo'],
  ['USB bridge', /\bUSB\b|FT232|CH340|CP210|FT230/, 'comm', 'sky'],
  ['IMU', /\bIMU\b|ACCEL|GYRO|BMI\d|ICM.?\d|LSM6|MPU.?\d|BNO0|ADXL/, 'sensor', 'teal'],
  ['Sensor', /SENSOR|TEMPERATURE|HUMIDITY|PRESSURE|BME\d|BMP\d|SHT\d|TMP\d|HDC\d|INA\d|HALL/, 'sensor', 'teal'],
  ['Memory', /EEPROM|FLASH|FRAM|SRAM|24C\d|24LC|25Q|W25|AT24|MX25|IS25|FM25|M24/, 'memory', 'indigo'],
  ['Motor driver', /MOTOR|GATE.?DRIV|DRV8|H.?BRIDGE|L298|TMC\d|A4988|BTN\d/, 'driver', 'amber'],
  ['ADC', /\bADC\b|ADS1|MCP3\d|AD7\d/, 'analog', 'green'],
  ['DAC', /\bDAC\b|MCP47|AD56/, 'analog', 'green'],
  ['Op-amp', /OP.?AMP|OPA\d|LMV\d|MCP60|TLV9|LM358|AD86/, 'analog', 'green'],
  ['Level shifter', /LEVEL.?SHIFT|TRANSLATOR|TXS01|TXB01|PCA9306/, 'comm', 'slate'],
  ['Isolator', /ISOLATOR|ISO77|ADUM|SI86/, 'comm', 'slate'],
];
/* Threshold reference of parts whose UVLO/OVLO pins are known; others assume 1.2 V and say so. */
const REL_VREF = [[/LTC436/, 0.5], [/LM5069/, 2.5], [/TPS266/, 1.2], [/TPS1663/, 1.2]];
const REL_IFACES = [
  ['com-can', 'CAN', ns => ns.some(n => /CAN_?H$|CAN_?L$/i.test(n))],
  ['com-canio', 'CAN controller IO', ns => ns.some(n => /CAN\w*_(TX|RX)D?$|FDCAN\d?_(TX|RX)/i.test(n))],
  ['com-i2c', 'I2C', ns => ns.some(n => /SCL$|SDA$/i.test(n))],
  ['com-spi', 'SPI', ns => ns.some(n => /MOSI|MISO|SCLK|SCK$|COPI|CIPO/i.test(n))],
  ['com-swd', 'SWD', ns => ns.some(n => /SWDIO|SWCLK/i.test(n))],
  ['com-jtag', 'JTAG', ns => ns.some(n => /(^|_)(TCK|TMS|TDI|TDO)$/i.test(n))],
  ['com-usb', 'USB', ns => ns.some(n => /USB_?D[PM+-]|USB_?[PN]$/i.test(n))],
  ['com-485', 'RS-485', ns => ns.some(n => /485/i.test(n))],
  ['com-eth', 'Ethernet', ns => ns.some(n => /ETH|MDIO|RMII/i.test(n))],
  ['com-uart', 'UART', ns => ns.some(n => /(^|_)(TX|RX)D?$/i.test(n))],
  ['sig-pwm', 'PWM', ns => ns.some(n => /PWM|INH[ABC]|INL[ABC]/i.test(n))],
  ['sig-int', 'Interrupt', ns => ns.every(n => /INT\d?$|IRQ|ALERT|FAULT|DRDY/i.test(n))],
  ['sig-rst', 'Reset / Enable', ns => ns.every(n => /RST|RESET|EN$|ENABLE|STB|SLEEP|PG(OOD)?$|PWR_?GOOD/i.test(n))],
  ['sig-an', 'Analog', ns => ns.every(n => /AIN|ADC|SENSE|SNS|_AN\d?$/i.test(n))],
  ['sig-clk', 'Clock', ns => ns.every(n => /CLK|OSC/i.test(n))],
];

/* ---- values */
function relValue(s, unit) {
  s = String(s || '').replace(/Ω|ohms?/ig, '').replace(/µ|μ/g, 'u').trim();
  const mult = { p: 1e-12, n: 1e-9, u: 1e-6, m: 1e-3, k: 1e3, K: 1e3, M: 1e6, G: 1e9, R: 1, r: 1, '': 1 };
  if (unit === 'Hz') { const m = s.match(/(\d+(?:\.\d+)?)\s*([kKMG]?)\s*Hz/i); return m ? +m[1] * mult[m[2] === 'K' ? 'k' : m[2]] : NaN; }
  let m = s.match(/^(\d+)([pnumkKMGRr])(\d+)/);
  if (m) return parseFloat(m[1] + '.' + m[3]) * mult[m[2]];
  m = s.match(/^(\d+(?:\.\d+)?)\s*([pnumkKMGRr]?)/);
  return m ? parseFloat(m[1]) * mult[m[2]] : NaN;
}
const relSig = (v, d = 3) => +v.toPrecision(d);
function relFmt(v, unit) {
  if (!Number.isFinite(v)) return '?';
  const steps = [[1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p']];
  const [f, p] = steps.find(([f]) => Math.abs(v) >= f * 0.9995) || steps.at(-1);
  return `${relSig(v / f)} ${p}${unit}`;
}
const relVolts = name => { const m = String(name).match(/(\d+)V(\d*)/i); return m ? +(m[1] + '.' + (m[2] || '0')) : NaN; };
const relV = v => Number.isFinite(v) ? String(relSig(v, 3)) : '?';

/* ---- files */
async function readZip(buf, want = REL_WANT) {
  const dv = new DataView(buf), u8 = new Uint8Array(buf), out = [];
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('That is not a zip file');
  const count = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true);
  for (let k = 0; k < count && dv.getUint32(p, true) === 0x02014b50; k++) {
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nlen = dv.getUint16(p + 28, true);
    const xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nlen));
    p += 46 + nlen + xlen + clen;
    if (name.endsWith('/') || !want.test(name) || csize > 80 * 1024 * 1024) continue;
    const lo = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true), data = u8.subarray(lo, lo + csize);
    let bytes = null;
    if (method === 0) bytes = data;
    else if (method === 8) bytes = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    if (bytes) out.push({ path: name, bytes });
  }
  return out;
}
function relText(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch (_) { return new TextDecoder('windows-1252').decode(bytes); }
}
const REL_WANT = /\.(net|csv|txt|tsv|wir|rep|xml|cvg|ipc|ipc2581|xlsx)$/i;
/* Release files as {name, path, text} (or rows, for a spreadsheet). A zip is opened, and so is an
   .xlsx BOM, both without any library. */
async function relReadFiles(fileList) {
  const out = [];
  const add = async (path, bytes) => {
    const name = path.split('/').pop();
    if (/\.xlsx$/i.test(name)) out.push({ name, path, rows: await relXlsx(bytes) });
    else out.push({ name, path, text: relText(bytes) });
  };
  for (const f of fileList) {
    const buf = await f.arrayBuffer();
    if (/\.zip$/i.test(f.name)) { for (const e of await readZip(buf)) await add(e.path, e.bytes); }
    else await add(f.name, new Uint8Array(buf));
  }
  return out;
}
async function relXlsx(bytes) {
  const ents = new Map((await readZip(bytes.slice().buffer, /\.(xml|rels)$/i)).map(e => [e.path, new TextDecoder().decode(e.bytes)]));
  const P = t => new DOMParser().parseFromString(t || '<x/>', 'application/xml'), all = (el, tag) => [...el.getElementsByTagNameNS('*', tag)];
  const shared = all(P(ents.get('xl/sharedStrings.xml')), 'si').map(si => all(si, 't').map(t => t.textContent).join(''));
  let sheet = 'xl/worksheets/sheet1.xml';
  const first = all(P(ents.get('xl/workbook.xml')), 'sheet')[0];
  const rid = first && [...first.attributes].find(a => a.localName === 'id' && a.prefix)?.value;
  const target = rid && all(P(ents.get('xl/_rels/workbook.xml.rels')), 'Relationship').find(r => r.getAttribute('Id') === rid)?.getAttribute('Target');
  if (target) sheet = target.startsWith('/') ? target.slice(1) : 'xl/' + target;
  const rows = [];
  for (const row of all(P(ents.get(sheet)), 'row')) {
    const cells = [];
    for (const c of all(row, 'c')) {
      let col = 0; for (const ch of ((c.getAttribute('r') || 'A').match(/[A-Z]+/) || ['A'])[0]) col = col * 26 + ch.charCodeAt(0) - 64;
      const v = all(c, 'v')[0], t = c.getAttribute('t');
      cells[col - 1] = String(t === 's' && v ? shared[+v.textContent] ?? '' : t === 'inlineStr' ? all(c, 't').map(x => x.textContent).join('') : v ? v.textContent : '').trim();
    }
    if (cells.length) rows.push(Array.from(cells, x => x || ''));
  }
  return rows;
}
/* IPC-2581: parts and their BOM data, and the nets: LogicalNet > PinRef, or (as Altium writes it)
   PadStack net="…" > PinRef. Pin names come from the package where it has them. */
function relParseIpc(text, comp, connect) {
  const x = new DOMParser().parseFromString(text, 'application/xml');
  if (x.getElementsByTagName('parsererror').length) throw new Error('The IPC-2581 file could not be read.');
  const all = (el, tag) => [...el.getElementsByTagNameNS('*', tag)];
  const pinNames = new Map();
  for (const pk of all(x, 'Package')) { const m = new Map(); for (const p of all(pk, 'Pin')) if (p.getAttribute('name')) m.set(p.getAttribute('number'), p.getAttribute('name')); if (m.size) pinNames.set(pk.getAttribute('name'), m); }
  const bom = new Map();
  for (const bi of all(x, 'BomItem')) {
    let mpn = bi.getAttribute('OEMDesignNumberRef') || bi.getAttribute('partNumber') || '', desc = bi.getAttribute('description') || '', val = '';
    for (const ch of all(bi, 'Textual')) {
      const k = (ch.getAttribute('definitionSource') || ch.getAttribute('name') || '').toLowerCase(), v = ch.getAttribute('value') || '';
      if (/mpn|manufacturer part/.test(k)) mpn = v || mpn; else if (/value/.test(k)) val = v; else if (/desc/.test(k) && !desc) desc = v;
    }
    for (const r of all(bi, 'RefDes')) if (r.getAttribute('name')) bom.set(r.getAttribute('name'), { mpn, desc, val });
  }
  const pkgOf = new Map();
  for (const c of all(x, 'Component')) {
    const ref = c.getAttribute('refDes'); if (!ref) continue;
    const b = bom.get(ref) || {}, k = comp(ref);
    k.fp ||= c.getAttribute('packageRef') || ''; k.mpn ||= b.mpn || c.getAttribute('part') || ''; k.value ||= b.val || k.mpn; k.desc ||= b.desc || '';
    pkgOf.set(ref, c.getAttribute('packageRef'));
  }
  const nameOf = (ref, pin) => pinNames.get(pkgOf.get(ref))?.get(pin) || '';
  let n = 0;
  for (const ln of all(x, 'LogicalNet')) {
    const net = ln.getAttribute('name'); if (!net) continue;
    for (const pr of all(ln, 'PinRef')) { const ref = pr.getAttribute('componentRef'), pin = pr.getAttribute('pin') || ''; if (ref) { connect(ref, pin, net, nameOf(ref, pin)); n++; } }
  }
  if (!n) {
    const seen = new Set();
    for (const ps of all(x, 'PadStack')) {
      const net = ps.getAttribute('net'); if (!net || /^no net$/i.test(net)) continue;
      for (const pr of all(ps, 'PinRef')) { const ref = pr.getAttribute('componentRef'), pin = pr.getAttribute('pin') || ''; if (ref && !seen.has(ref + '|' + pin)) { seen.add(ref + '|' + pin); connect(ref, pin, net, nameOf(ref, pin)); n++; } }
    }
  }
  return n;
}
function relCSV(text) {
  const first = text.split(/\r?\n/).find(l => l.trim()) || '';
  const delim = [',', '\t', ';'].map(d => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === delim) { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); f = ''; if (row.some(x => x.trim())) rows.push(row.map(x => x.trim())); row = []; }
    else f += c;
  }
  row.push(f); if (row.some(x => x.trim())) rows.push(row.map(x => x.trim()));
  return rows;
}
const relCol = (head, ...res) => { for (const re of res) { const i = head.findIndex(h => re.test(h)); if (i >= 0) return i; } return -1; };
function relRefs(s) {
  const out = [];
  for (const t of String(s).split(/[,\s;]+/).filter(Boolean)) {
    const m = t.match(/^([A-Za-z_]+)(\d+)-\1?(\d+)$/);
    if (m && +m[3] > +m[2] && +m[3] - +m[2] < 500) for (let i = +m[2]; i <= +m[3]; i++) out.push(m[1] + i); else out.push(t);
  }
  return out;
}

/* Turn the release files into parts and nets: comps ref → {ref, fp, value, desc, pins: pin → {name, type, net}}. */
function parseRelease(files, opts = {}) {
  const comps = new Map(), nets = new Map(), used = [], skipped = [];
  const isIpc = f => f.text && /\.(xml|cvg|ipc|ipc2581)$/i.test(f.name) && f.text.slice(0, 4096).includes('IPC-2581');
  const boards = files.filter(isIpc), board = boards[Math.min(opts.board || 0, Math.max(0, boards.length - 1))];
  const folder = board && boards.length > 1 ? (board.path || '').split('/').slice(0, -2).join('/') : null;
  const comp = ref => { if (!comps.has(ref)) comps.set(ref, { ref, fp: '', value: '', desc: '', pins: new Map() }); return comps.get(ref); };
  const connect = (ref, pin, net, name = '', type = '') => {
    if (!ref || !net) return; const c = comp(ref);
    c.pins.set(pin, { name: name && name !== pin ? name : (c.pins.get(pin)?.name || ''), type, net });
    (nets.get(net) || nets.set(net, []).get(net)).push({ ref, pin });
  };
  let haveNet = false; const boms = [];
  for (const f of files) {
    const t = f.text || '';
    if (isIpc(f)) {
      if (f !== board) { skipped.push(`${f.path || f.name} (another board)`); continue; }
      if (!relParseIpc(t, comp, connect)) throw new Error(`${f.name} has no nets. Check the IPC-2581 output includes them.`);
      haveNet = true; used.push(`${f.path || f.name} (IPC-2581)`); continue;
    }
    if (/<<<\s*Wire List\s*>>>/i.test(t)) {
      const [compPart, wirePart] = t.split(/<<<\s*Wire List\s*>>>/i);
      for (const l of (compPart.split(/<<<\s*Component List\s*>>>/i)[1] || '').split(/\r?\n/)) {
        const m = l.trim().match(/^(.*?)\s{2,}(\S+)\s{2,}(\S.*)$/) || l.trim().match(/^(.*?)\s+(\S+)\s+(\S+)$/);
        if (m) { const c = comp(m[2]); c.value ||= m[1].trim(); c.fp ||= m[3].trim(); }
      }
      let net = null;
      for (const l of wirePart.split(/\r?\n/)) {
        const h = l.match(/^\s*\[\d+\]\s*(.+?)\s*$/); if (h) { net = h[1]; continue; }
        if (!net || !l.trim() || /^\s*NODE\s+REFERENCE/i.test(l)) continue;
        const tk = l.trim().split(/\s+/); if (tk.length < 2) continue;
        let i = 3, type = tk[3] || '';
        if (/^OPEN$/i.test(type)) { type += ' ' + (tk[4] || ''); i = 4; }
        connect(tk[0], tk[1], net, tk[2] || '', type.toUpperCase());
        const v = tk.slice(i + 1).join(' '); if (v) comp(tk[0]).value ||= v;
      }
      haveNet = true; used.push(`${f.name} (WireList netlist)`); continue;
    }
    if (/^\s*\[\s*$/m.test(t) && /^\s*\(\s*$/m.test(t)) {
      const re = /^\s*\[\s*\r?\n([\s\S]*?)^\s*\]\s*$|^\s*\(\s*\r?\n([\s\S]*?)^\s*\)\s*$/gm; let m;
      while ((m = re.exec(t))) {
        if (m[1] != null) { const l = m[1].split(/\r?\n/).map(s => s.trim()); const c = comp(l[0]); c.fp ||= l[1] || ''; c.value ||= l[2] || ''; }
        else { const l = m[2].split(/\r?\n/).map(s => s.trim()).filter(Boolean); const net = l.shift();
          for (const x of l) { const i = x.lastIndexOf('-'); if (i > 0) connect(x.slice(0, i), x.slice(i + 1), net); } }
      }
      haveNet = true; used.push(`${f.name} (Protel netlist)`); continue;
    }
    if (f.rows || /\.(csv|tsv|txt)$/i.test(f.name) || /,|\t/.test(t.slice(0, 400))) {
      if (folder != null && f.path && !f.path.startsWith(folder + '/')) { skipped.push(`${f.path} (another assembly)`); continue; }
      const rows = f.rows || relCSV(t), hi = rows.findIndex(r => r.some(c => /designator|^ref(erence)?$|^part$/i.test(c)));
      if (hi < 0) { skipped.push(f.name); continue; }
      const head = rows[hi], body = rows.slice(hi + 1);
      const iRef = relCol(head, /^designator$/i, /designator/i, /^ref/i, /^part$/i), iNet = relCol(head, /^net( ?name)?$/i, /net/i);
      if (relCol(head, /center|mid ?x|ref ?x|^x$/i) >= 0 && iNet < 0) { skipped.push(`${f.name} (pick and place)`); continue; }
      if (iNet >= 0) {
        const iPin = relCol(head, /^pin( ?(number|designator|#))?$/i, /^pin/i), iName = relCol(head, /^pin ?name$/i, /^name$/i), iVal = relCol(head, /^comment$/i, /^value$/i);
        for (const r of body) { connect(r[iRef], r[iPin] || '1', r[iNet], iName >= 0 ? r[iName] : ''); if (iVal >= 0 && r[iVal]) comp(r[iRef]).value ||= r[iVal]; }
        haveNet = true; used.push(`${f.name} (pin list)`); continue;
      }
      if (f.rows && !/bill of materials|\bbom\b/i.test(f.name) && boms.length) { skipped.push(f.name); continue; }
      boms.push({ f, head, body }); continue;
    }
    skipped.push(f.name);
  }
  if (!haveNet) throw new Error('No netlist found. Use the release .zip with its IPC-2581 output, or a Protel or WireList netlist (.NET).');
  const dnp = new Set();
  for (const { f, head, body } of boms) {
    const iRef = relCol(head, /^designator$/i, /designator/i, /^ref/i), iCom = relCol(head, /^comment$/i, /^value$/i), iDesc = relCol(head, /^description$/i, /desc/i);
    const iFp = relCol(head, /^footprint$/i, /package/i), iMpn = relCol(head, /manufacturer ?(1 )?part/i, /^mpn$/i, /lib ?ref/i), iFit = relCol(head, /^fitted$/i, /^populate/i, /^dnp$/i);
    let n = 0;
    for (const r of body) for (const ref of relRefs(r[iRef] || '')) {
      if (!comps.has(ref)) continue; const c = comps.get(ref); n++;
      if (iCom >= 0 && r[iCom]) c.value = r[iCom]; if (iDesc >= 0) c.desc = r[iDesc] || c.desc; if (iFp >= 0 && r[iFp]) c.fp = r[iFp]; if (iMpn >= 0) c.mpn = r[iMpn] || c.mpn || '';
      const fit = iFit >= 0 ? (r[iFit] || '').trim() : '';
      if (fit && (head[iFit].match(/dnp/i) ? /^(y|yes|x|true|1|dnp)$/i.test(fit) : /^(not|no|dnp|dnf)/i.test(fit))) dnp.add(ref);
    }
    used.push(`${f.path || f.name} (BOM, ${n} parts${dnp.size ? `, ${dnp.size} not fitted` : ''})`);
  }
  // Parts the BOM says are not fitted are not on the board.
  for (const ref of dnp) { comps.delete(ref); for (const [k, list] of nets) nets.set(k, list.filter(p => p.ref !== ref)); }
  return { comps, nets, used, skipped, boards: boards.map(b => b.path || b.name), board: board ? boards.indexOf(board) : -1, dnp: [...dnp] };
}

/* ---- classification */
function relPartKind(c) {
  const p = (c.ref.match(/^[A-Za-z_]+/) || [''])[0].toUpperCase(), t = `${c.value} ${c.desc} ${c.mpn || ''}`.toUpperCase();
  if (/^(TP|TEST)/.test(p)) return 'tp';
  if (/^(FID|FD|MARK|LOGO)/.test(p)) return 'tp';
  if (/^(MH|H|HOLE|MTG)$/.test(p)) return 'tp';
  if (p === 'FB' || (p === 'L' && /FERRITE|BEAD|BLM|MPZ|@\s*100\s*MHZ/.test(t))) return 'bead';
  if (/^(C|CP|CE)$/.test(p)) return 'cap';
  if (/^(R|RN|RA|RP)$/.test(p)) return c.pins.size > 2 ? 'support' : 'res';
  if (p === 'L') return 'ind';
  if (/^(LED|DS)$/.test(p) || (/^D$/.test(p) && /\bLED\b/.test(t))) return 'led';
  if (/^(D|TVS|Z|ZD|CR)$/.test(p)) return REL_ESD.test(t) || p === 'TVS' ? 'esd' : 'diode';
  if (/^(Y|XTAL|XT)$/.test(p) || (p === 'X' && /MHZ|KHZ|XTAL|CRYSTAL/.test(t))) return /OSC/.test(t) ? 'osc' : 'xtal';
  if (/^(J|P|CN|CON|USB|XS|XP|X)$/.test(p)) return 'conn';
  if (/^(F|FU|PTC)$/.test(p)) return 'fuse';
  if (/^(Q|T)$/.test(p)) return 'fet';
  if (/^(SW|S|BTN)$/.test(p)) return 'switch';
  if (/^(JP|SJ)$/.test(p)) return 'jumper';
  if (/^(BT|BAT)$/.test(p)) return 'battery';
  if (/^(K|RLY)$/.test(p)) return 'relay';
  if (REL_ESD.test(t)) return 'esd';
  if (/OSCILLATOR|\bOSC\b|\bXO\b|TCXO/.test(t)) return 'osc';
  return 'ic';
}
const relFunc = c => { const t = `${c.value} ${c.desc} ${c.mpn || ''}`.toUpperCase(); return REL_FUNCS.find(f => f[1].test(t)) || null; };

/* The overview model: which parts are boxes, what was folded where, rails, flags and line groups. */
function analyseRelease(src, opts = {}) {
  const fanout = Math.max(2, +opts.fanout || 4), netMode = opts.netMode || {}, keepFets = opts.keepFets !== false;
  const C = src.comps, NETS = src.nets;
  const kinds = new Map([...C.values()].map(c => [c.ref, relPartKind(c)]));
  const fold = new Map(), facts = new Map(), notesFor = new Map();
  const blockKinds = new Set(['ic', 'conn', 'fet', 'relay', 'switch', 'battery']);
  const isBlock = ref => blockKinds.has(kinds.get(ref)) && (kinds.get(ref) !== 'fet' || keepFets) && !fold.has(ref);
  const pinsOn = net => NETS.get(net) || [];
  const pin = (ref, p) => C.get(ref)?.pins.get(p) || {};
  const isGnd = n => !!n && REL_GND.test(n);
  const powerPins = n => pinsOn(n).filter(p => blockKinds.has(kinds.get(p.ref)) && /POWER/.test(pin(p.ref, p.pin).type || '')).length;
  const railNames = new Set([...NETS.keys()].filter(n => !isGnd(n) && !REL_NOT_RAIL.test(n) && (REL_RAIL.test(n) || powerPins(n) >= 2)));
  const isRail = n => railNames.has(n);
  const two = ref => { const ps = [...C.get(ref).pins.values()]; return ps.length === 2 && ps[0].net && ps[1].net ? [ps[0].net, ps[1].net] : null; };
  const other = (ref, net) => { const [a, b] = two(ref); return a === net ? b : a; };
  const blockPins = net => pinsOn(net).filter(p => isBlock(p.ref));
  const pinLabel = p => { const nm = pin(p.ref, p.pin).name; return nm && !/^\d+$/.test(nm) ? nm : ''; };
  const size = ref => C.get(ref)?.pins.size || 0;
  const owner = pins => pins.slice().sort((a, b) => (kinds.get(b.ref) === 'ic') - (kinds.get(a.ref) === 'ic') || size(b.ref) - size(a.ref))[0] || null;
  const doFold = (ref, cat, into, what = '') => { if (!fold.has(ref)) fold.set(ref, { cat, into: into || null, what }); };
  const fact = (ref, k, v, how = '', pri = 5, join = false) => {
    if (!ref) return; const list = facts.get(ref) || facts.set(ref, []).get(ref), ex = list.find(f => f.k === k);
    if (ex && join) { if (!ex.vals.includes(v)) ex.vals.push(v); if (how && !ex.hows.includes(how)) ex.hows.push(how); }
    else if (!ex) list.push({ k, vals: [v], hows: how ? [how] : [], pri, join });
  };
  const val = ref => C.get(ref)?.value || '';
  const R = ref => relValue(val(ref), 'R');

  // 1. Test points, fiducials, mounting holes
  for (const [ref, k] of kinds) if (k === 'tp') doFold(ref, 'tp', null, 'test point / mechanical');

  // 2. Dividers: a net with one chip pin, a resistor path to a rail and one to ground.
  const resOn = net => pinsOn(net).filter(p => kinds.get(p.ref) === 'res' && !fold.has(p.ref) && two(p.ref)).map(p => p.ref);
  function chain(start, target) {
    let best = null;
    const go = (net, sum, parts, seen) => {
      if (parts.length > 3) return;
      for (const r of resOn(net)) {
        if (parts.includes(r)) continue;
        const o = other(r, net), v = R(r); if (!o || !Number.isFinite(v)) continue;
        if (target(o)) { if (!best || parts.length + 1 < best.parts.length) best = { sum: sum + v, parts: [...parts, r], top: o }; continue; }
        if (seen.has(o) || isRail(o) || isGnd(o) || blockPins(o).length > 1) continue;
        if (pinsOn(o).some(p => !['res', 'cap'].includes(kinds.get(p.ref)) && !isBlock(p.ref))) continue;
        go(o, sum + v, [...parts, r], new Set([...seen, o]));
      }
    };
    go(start, 0, [], new Set([start]));
    return best;
  }
  const dividers = [];
  for (const net of NETS.keys()) {
    if (isRail(net) || isGnd(net) || resOn(net).length < 2) continue;
    const bp = blockPins(net); if (bp.length !== 1) continue;
    const up = chain(net, n => isRail(n)), down = chain(net, isGnd);
    if (up && down && !up.parts.some(r => down.parts.includes(r))) dividers.push({ tap: net, pin: bp[0], up, down });
  }
  const divPins = new Map(); for (const d of dividers) for (const r of [...d.up.parts, ...d.down.parts]) (divPins.get(r) || divPins.set(r, { into: d.pin.ref, pins: [] }).get(r)).pins.push(pinLabel(d.pin) || d.tap);
  for (const [r, x] of divPins) doFold(r, 'divider', x.into, `divider on ${[...new Set(x.pins)].sort().join(' and ')}`);
  const relDividers = new Map();
  for (const d of dividers) {
    const ref = d.pin.ref, pn = pinLabel(d.pin), hint = `${pn} ${d.tap}`.toUpperCase();
    const role = /FB|ADJ|FEEDBACK|VSET/.test(hint) ? 'fb' : /(^|[^A-Z])OV|OVP|OVLO/.test(hint) ? 'ov' : /UV|UVLO|(^|[^A-Z])EN/.test(hint) ? 'uv' : 'sense';
    (relDividers.get(ref) || relDividers.set(ref, []).get(ref)).push({ role, tap: d.tap, pin: pn || d.pin.pin, rail: d.up.top, up: d.up.sum, down: d.down.sum, parts: [...d.up.parts, ...d.down.parts] });
  }

  // 3. LEDs with their series resistor
  for (const [ref, k] of kinds) {
    if (k !== 'led' || fold.has(ref)) continue;
    const t = two(ref); if (!t) continue;
    const ends = t.map(n => {
      if (isRail(n) || isGnd(n) || blockPins(n).length) return n;
      const r = resOn(n).find(x => !fold.has(x)); if (!r) return n;
      doFold(r, 'led', null, `resistor for ${ref}`); return other(r, n);
    });
    const bp = ends.flatMap(n => isRail(n) || isGnd(n) ? [] : blockPins(n)), o = owner(bp);
    const into = o?.ref || null, sig = ends.find(n => !isRail(n) && !isGnd(n));
    for (const [r, f] of fold) if (f.cat === 'led' && f.what === `resistor for ${ref}`) f.into = into;
    doFold(ref, 'led', into, sig ? `LED on ${sig}` : `LED on ${ends.find(isRail) || 'a rail'}`);
    if (into) fact(into, 'LEDs', sig || ends.find(isRail), ref, 8, true);
    else notesFor.set(ref, ends.find(isRail) || null);
  }

  // 4. Crystals and oscillators
  for (const [ref, k] of kinds) {
    if ((k !== 'xtal' && k !== 'osc') || fold.has(ref)) continue;
    const ns = [...C.get(ref).pins.values()].map(p => p.net).filter(n => n && !isRail(n) && !isGnd(n));
    const o = owner(ns.flatMap(blockPins)); if (!o) continue;
    const f = relValue(`${val(ref)} ${C.get(ref).desc}`, 'Hz');
    doFold(ref, 'xtal', o.ref, k === 'xtal' ? 'crystal' : 'oscillator');
    for (const n of ns) for (const p of pinsOn(n)) if (kinds.get(p.ref) === 'cap' && !fold.has(p.ref) && two(p.ref)?.some(isGnd)) doFold(p.ref, 'xtal', o.ref, `load cap for ${ref}`);
    fact(o.ref, k === 'xtal' ? 'Crystal' : 'Clock', Number.isFinite(f) ? relFmt(f, 'Hz') : val(ref), ref, 3);
  }

  // 5. Bus terminations: a resistor across a pair, or a split termination through a middle net.
  const shared = (a, b) => { const sa = new Set(blockPins(a).map(p => p.ref)); return blockPins(b).map(p => p.ref).filter(r => sa.has(r)); };
  const pickConn = refs => refs.find(r => kinds.get(r) === 'conn') || refs[0];
  for (const [ref, k] of kinds) {
    if (k !== 'res' || fold.has(ref)) continue;
    const t = two(ref), v = R(ref); if (!t || isRail(t[0]) || isRail(t[1]) || isGnd(t[0]) || isGnd(t[1]) || !(v >= 40 && v <= 330)) continue;
    const sh = shared(t[0], t[1]);
    if (sh.length) { const into = pickConn(sh); doFold(ref, 'term', into, `${t[0]}–${t[1]}`); fact(into, 'Terminated', relFmt(v, 'Ω'), ref, 4); continue; }
    for (const mid of t) {
      if (blockPins(mid).length) continue;
      const rs = resOn(mid).filter(r => !fold.has(r) && R(r) >= 20 && R(r) <= 330); if (rs.length !== 2) continue;
      const far = rs.map(r => other(r, mid)), sh2 = shared(far[0], far[1]); if (!sh2.length) continue;
      const into = pickConn(sh2);
      for (const r of rs) doFold(r, 'term', into, `split termination ${far.join('–')}`);
      for (const p of pinsOn(mid)) if (kinds.get(p.ref) === 'cap') doFold(p.ref, 'term', into, 'split termination cap');
      fact(into, 'Terminated', `2 × ${relFmt(R(rs[0]), 'Ω')} split`, rs.join(', '), 4);
      break;
    }
  }

  // 6. Pull-ups, pull-downs and straps: a resistor from a rail or ground to a chip pin.
  for (const [ref, k] of kinds) {
    if (k !== 'res' || fold.has(ref)) continue;
    const t = two(ref); if (!t) continue;
    const sa = isRail(t[0]) || isGnd(t[0]), sb = isRail(t[1]) || isGnd(t[1]); if (sa === sb) continue;
    const sig = sa ? t[1] : t[0], sup = sa ? t[0] : t[1], bp = blockPins(sig); if (!bp.length) continue;
    const o = owner(bp), op = bp.find(p => p.ref === o.ref), nm = bp.length === 1 ? pinLabel(op) || sig : sig, hint = `${nm} ${sig}`.toUpperCase();
    doFold(ref, 'pull', o.ref, `${isGnd(sup) ? 'pull-down' : 'pull-up'} on ${nm}`);
    if (bp.length === 1 && /ILIM|ISET|IREF|RLIM|OCP|(^|_)CL$/.test(hint)) fact(o.ref, 'Current limit', `set by ${ref} ${relFmt(R(ref), 'Ω')}`, '', 6);
    else if (bp.length === 1 && /(^|_)RT$|FREQ|FSW|(^|_)RT_/.test(hint)) fact(o.ref, 'Frequency', `set by ${ref} ${relFmt(R(ref), 'Ω')}`, '', 6);
    else fact(o.ref, isGnd(sup) ? 'Pulled down' : 'Pulled up', nm, ref, 7, true);
  }

  // 7. Series parts: merge the nets they join. Rails join rails; a signal joins a signal only when
  //    the two sides reach different boxes (so a resistor across a pair is never a short).
  const parent = new Map(), sets = new Map(), aliases = new Map(), rcs = [];
  const find = n => { while (parent.has(n)) n = parent.get(n); return n; };
  const bset = n => { const r = find(n); if (!sets.has(r)) sets.set(r, new Set(blockPins(r).map(p => p.ref))); return sets.get(r); };
  const score = n => (isRail(n) ? 8 : 0) + (REL_AUTO.test(n) ? 0 : 4) + (Number.isFinite(relVolts(n)) ? 2 : 0) + blockPins(n).length / 100;
  const union = (a, b) => {
    let ra = find(a), rb = find(b); if (ra === rb) return;
    const A = bset(ra), B = bset(rb); if (score(rb) > score(ra)) [ra, rb] = [rb, ra];
    parent.set(rb, ra); sets.set(ra, new Set([...A, ...B])); sets.delete(rb);
    aliases.set(ra, [...(aliases.get(ra) || []), rb, ...(aliases.get(rb) || [])]);
  };
  const railM = n => isRail(find(n)) || (aliases.get(find(n)) || []).some(isRail);
  const gndM = n => isGnd(find(n));
  const seriesKinds = new Set(['res', 'bead', 'ind', 'fuse', 'diode', 'jumper']);
  for (const [ref, k] of kinds) {
    if (!seriesKinds.has(k) || fold.has(ref)) continue;
    const t = two(ref); if (!t) continue;
    const [a, b] = t;
    if (gndM(a) || gndM(b)) { if (gndM(a) && gndM(b)) doFold(ref, 'series', null, 'ground link'); continue; }
    const ra = railM(a), rb = railM(b);
    if (ra && rb) { union(a, b); doFold(ref, 'series', null, `${a}–${b}`); continue; }
    if ((ra || rb) && k === 'res') continue;
    if (!ra && !rb) { const A = bset(a), B = bset(b); if ([...A].some(x => B.has(x))) continue; }
    union(a, b);
    if ((ra || rb) && k === 'ind') doFold(ref, 'support', null, `power inductor ${a}–${b}`);
    else doFold(ref, 'series', null, `${a}–${b}`);
    if (k === 'res') rcs.push({ ref, a, b });
  }
  const M = n => find(n);
  const blocksOn = root => { const out = new Set(); for (const n of [root, ...(aliases.get(root) || [])]) for (const p of blockPins(n)) out.add(p.ref); return out; };
  const pinsOnM = root => [root, ...(aliases.get(root) || [])].flatMap(n => blockPins(n));

  // 8. Caps: decoupling on rails, RC filters, soft start and other caps on signals.
  const railCaps = new Map(), filtered = new Map();
  for (const [ref, k] of kinds) {
    if (k !== 'cap' || fold.has(ref)) continue;
    const t = two(ref); if (!t) { continue; }
    const [a, b] = t.map(M), ga = gndM(a), gb = gndM(b);
    if (ga && gb) { doFold(ref, 'support', null, 'ground cap'); continue; }
    if (ga || gb) {
      const x = ga ? b : a;
      if (railM(x)) { doFold(ref, 'decoupling', null, `on ${x}`); railCaps.set(x, [...(railCaps.get(x) || []), ref]); continue; }
      const bp = pinsOnM(x), o = owner(bp), rc = rcs.find(r => M(r.a) === x);
      if (rc) {
        const fc = 1 / (2 * Math.PI * R(rc.ref) * relValue(val(ref), 'F'));
        doFold(ref, 'filter', o?.ref, `RC filter with ${rc.ref}`); if (fold.get(rc.ref)) fold.get(rc.ref).cat = 'filter';
        filtered.set(x, Number.isFinite(fc) ? relFmt(fc, 'Hz') : 'RC');
        if (o) fact(o.ref, 'Filtered', `${x} ${Number.isFinite(fc) ? relFmt(fc, 'Hz') : ''}`.trim(), `${rc.ref} ${val(rc.ref)} · ${ref} ${val(ref)}`, 6, true);
        continue;
      }
      const solo = bp.length === 1, hint = `${solo ? pinLabel(bp[0]) : ''} ${x}`.toUpperCase();
      if (solo && /DVDT|(^|_)SS$|SOFT|(^|_)TR$|(^|_)CT$/.test(hint)) { doFold(ref, 'support', o.ref, 'soft start cap'); fact(o.ref, 'Soft start', `set by ${ref} ${relFmt(relValue(val(ref), 'F'), 'F')}`, '', 6); continue; }
      doFold(ref, 'filter', o?.ref, `cap on ${x}`);
      continue;
    }
    const A = blocksOn(a), B = blocksOn(b), both = [...A].filter(x => B.has(x));
    doFold(ref, 'support', both[0] || owner([...pinsOnM(a), ...pinsOnM(b)])?.ref || null, `between ${a} and ${b}`);
  }

  // 9. ESD and TVS: folded into the connector on the net they protect.
  for (const [ref, k] of kinds) {
    if (k !== 'esd' || fold.has(ref)) continue;
    const ns = [...new Set([...C.get(ref).pins.values()].map(p => p.net).filter(Boolean).map(M))].filter(n => !gndM(n));
    let into = null;
    for (const n of ns) { const refs = [...blocksOn(n)]; into = refs.find(r => kinds.get(r) === 'conn') || into || refs[0] || null; }
    doFold(ref, 'esd', into, `on ${ns.join(', ')}`);
    if (into) fact(into, 'Protected', `${/TVS|SMBJ|SMAJ|SMCJ|TPSMB/.test(`${val(ref)} ${C.get(ref).desc}`.toUpperCase()) ? 'TVS' : 'ESD'} on ${ns.join(', ')}`, ref, 4, true);
  }

  // 10. Anything else that is not a box goes to the box it shares most nets with.
  for (const [ref] of kinds) {
    if (isBlock(ref) && !fold.has(ref)) continue;
    const f = fold.get(ref);
    if (f && (f.into || f.cat === 'tp' || f.cat === 'decoupling')) continue;
    const ns = [...C.get(ref).pins.values()].map(p => p.net).filter(n => n && !gndM(n)).map(M);
    if (f && (f.cat === 'series' || f.cat === 'led' || /^power inductor/.test(f.what)) && ns.some(railM)) continue;  // the box that makes the rail gets it, below
    const tally = new Map(); for (const n of ns) for (const r of blocksOn(n)) tally.set(r, (tally.get(r) || 0) + 1);
    const best = [...tally].sort((a, b) => b[1] - a[1] || (kinds.get(a[0]) === 'conn') - (kinds.get(b[0]) === 'conn'))[0]?.[0] || null;
    if (f) { if (!f.into) f.into = f.cat === 'series' ? ([...tally.keys()].find(r => kinds.get(r) === 'conn') || best) : best; }
    else doFold(ref, 'support', best, kinds.get(ref));
  }

  // Boxes and the nets they are on
  const blocks = [...C.keys()].filter(isBlock).map(ref => {
    const c = C.get(ref), nets = new Set([...c.pins.values()].map(p => p.net).filter(n => n && !gndM(n)).map(M));
    return { ref, c, kind: kinds.get(ref), func: kinds.get(ref) === 'ic' ? relFunc(c) : null, nets };
  }).filter(b => b.nets.size);
  const B = new Map(blocks.map(b => [b.ref, b]));

  // Rails and who makes them
  const rails = new Map();
  for (const b of blocks) for (const n of b.nets) if (railM(n)) {
    if (!rails.has(n)) rails.set(n, { name: n, volts: [n, ...(aliases.get(n) || [])].map(relVolts).find(Number.isFinite), aliases: (aliases.get(n) || []).filter(isRail), blocks: [], src: null, caps: railCaps.get(n) || [] });
    rails.get(n).blocks.push(b.ref);
  }
  const outPin = (ref, root) => [root, ...(aliases.get(root) || [])].some(n => pinsOn(n).some(p => p.ref === ref && (REL_OUT_PIN.test(pin(ref, p.pin).name || '') || /^OUTPUT$/.test(pin(ref, p.pin).type || ''))));
  const isPowerFunc = b => b.func?.[2] === 'power';
  const SUFFIX_OUT = /_(P|PROT|PROTECTED|F|FUSED|SW|S|OUT|SWITCHED)$/i;
  for (const r of rails.values()) {
    const cands = r.blocks.map(x => B.get(x));
    let src = cands.find(b => b.kind !== 'conn' && outPin(b.ref, r.name));
    if (!src) src = cands.find(b => {
      if (!(isPowerFunc(b) || b.kind === 'fet')) return false;
      const others = [...b.nets].filter(n => n !== r.name && rails.has(n)); if (!others.length) return false;
      return others.some(o => { const vo = rails.get(o).volts, vr = r.volts;
        if (Number.isFinite(vo) && Number.isFinite(vr) && vo !== vr) return vr < vo;
        if (SUFFIX_OUT.test(r.name) !== SUFFIX_OUT.test(o)) return SUFFIX_OUT.test(r.name);
        return rails.get(o).blocks.some(x => B.get(x).kind === 'conn') && !r.blocks.some(x => B.get(x).kind === 'conn'); });
    });
    if (!src) src = cands.find(b => b.kind === 'conn' || b.kind === 'battery');
    r.src = src?.ref || null;
  }
  const sources = new Map(); for (const r of rails.values()) if (r.src) (sources.get(r.src) || sources.set(r.src, []).get(r.src)).push(r.name);
  const isPowerBlock = b => b.kind !== 'conn' && b.kind !== 'battery' && (isPowerFunc(b) || (sources.has(b.ref) && [...b.nets].some(n => rails.has(n) && rails.get(n).src !== b.ref)));
  // Folded parts that sit on a rail go to the box that makes it.
  for (const [ref, f] of fold) if (!f.into && f.cat !== 'tp') {
    const rail = f.cat === 'decoupling' ? f.what.replace(/^on /, '') : notesFor.get(ref) || [...C.get(ref).pins.values()].map(p => p.net).filter(Boolean).map(M).find(n => rails.has(n));
    const r = rails.get(rail); if (!r) continue;
    f.into = r.src || r.blocks[0] || null;
    if (f.cat === 'series' && f.into) {
      const k = kinds.get(ref);
      if (k === 'diode') fact(f.into, 'Protected', 'reverse polarity', `${ref} ${val(ref)}`, 4, true);
      else if (k === 'fuse') fact(f.into, 'Fused', `${ref} ${val(ref)}`, '', 4, true);
      else fact(f.into, 'Filtered', `${ref} ${k === 'bead' ? 'ferrite' : k === 'ind' ? 'inductor' : val(ref)}`, `${val(ref)} between ${f.what}`, 6, true);
    }
    if (f.cat === 'led' && f.into) fact(f.into, 'LEDs', `${r.name} on`, ref, 8, true);
  }

  // Divider facts
  const vrefOf = c => { const t = `${c.value} ${c.mpn || ''}`.toUpperCase(); const hit = REL_VREF.find(([re]) => re.test(t)); return hit ? { v: hit[1], known: true } : { v: 1.2, known: false }; };
  for (const [ref, list] of relDividers) {
    const b = B.get(ref); if (!b) continue;
    if (b.func?.[0] === 'eFuse') {
      const unl = list.filter(d => d.role === 'sense' && rails.has(M(d.rail))).sort((x, y) => (x.up + x.down) / x.down - (y.up + y.down) / y.down);
      if (unl.length === 2) { unl[0].role = 'uv'; unl[1].role = 'ov'; } else if (unl.length === 1) unl[0].role = 'uv';
    }
    b.rel = { dividers: list, vref: vrefOf(b.c) };
  }

  // Which rails are flags and which are lines (source to a power box that converts it)
  const railLines = [], flags = [];
  for (const r of rails.values()) {
    const mode = netMode[r.name];
    const users = r.blocks.filter(x => x !== r.src);
    const lineTo = users.filter(x => mode === 'line' || (mode !== 'flag' && r.src && isPowerBlock(B.get(x)) && sources.has(x)));
    const flagTo = users.filter(x => !lineTo.includes(x));
    if (r.src) for (const x of lineTo) railLines.push({ rail: r.name, from: r.src, to: x, volts: r.volts });
    if (flagTo.length) flags.push({ name: r.name, kind: 'rail', volts: r.volts, roles: [...(r.src ? [[r.src, 'out']] : []), ...flagTo.map(x => [x, 'in'])] });
    else if (!r.src && users.length) flags.push({ name: r.name, kind: 'rail', volts: r.volts, roles: users.map(x => [x, 'in']) });
  }

  // Signals: flags when they reach many boxes, otherwise lines grouped by the boxes they join.
  const roleOf = (ref, root) => {
    const ty = [root, ...(aliases.get(root) || [])].flatMap(n => pinsOn(n).filter(p => p.ref === ref).map(p => pin(ref, p.pin).type || ''));
    if (ty.some(t => /OUTPUT|OPEN COLLECTOR|OPEN EMITTER/.test(t))) return 'out';
    if (ty.some(t => /^INPUT/.test(t))) return 'in';
    if (ty.some(t => /I\/O|BIDIR/.test(t))) return 'both';
    return '';
  };
  const groups = new Map(), sigNets = [];
  const allRoots = new Set(blocks.flatMap(b => [...b.nets]));
  for (const root of allRoots) {
    if (railM(root) || gndM(root)) continue;
    const on = [...blocksOn(root)].filter(x => B.has(x)); if (on.length < 2) continue;
    const mode = netMode[root] || ((on.length >= fanout || (REL_UNIVERSAL.test(root) && on.length >= 3)) ? 'flag' : 'line');
    sigNets.push(root);
    if (mode === 'flag') {
      let roles = on.map(x => [x, roleOf(x, root)]);
      if (!roles.some(r => r[1] === 'out')) { const hub = on.slice().sort((a, b) => size(b) - size(a))[0]; roles = roles.map(([x, r]) => [x, x === hub ? 'out' : (r === 'both' ? 'both' : 'in')]); }
      flags.push({ name: root, kind: 'signal', roles: roles.map(([x, r]) => [x, r || 'in']) });
      continue;
    }
    const key = on.slice().sort().join('|');
    (groups.get(key) || groups.set(key, { refs: on.slice().sort(), nets: [] }).get(key)).nets.push(root);
  }
  const lines = [...groups.values()].map(g => {
    const hub = g.refs.slice().sort((a, b) => (B.get(b).func?.[2] === 'mcu') - (B.get(a).func?.[2] === 'mcu') || size(b) - size(a))[0];
    const nets = g.nets.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    const iface = REL_IFACES.find(([, , test]) => test(nets));
    const common = nets.length > 1 ? nets.reduce((p, n) => { let i = 0; while (i < p.length && p[i] === n[i]) i++; return p.slice(0, i); }) : '';
    const cut = Math.max(common.lastIndexOf('_'), common.lastIndexOf('-'), common.lastIndexOf('.')), pre = cut > 0 ? common.slice(0, cut).replace(/[_\-.]+$/, '') : '';
    const name = nets.length === 1 ? nets[0] : pre.length >= 2 ? pre : iface ? iface[1] : `${nets.length} signals`;
    const pins = {}; for (const n of nets) for (const ref of g.refs) { const p = pinsOnM(n).find(x => x.ref === ref); if (p) pins[`${ref}|${n}`] = pinLabel(p) || p.pin; }
    const dirs = {}; for (const n of nets) for (const ref of g.refs) if (ref !== hub) {
      const a = roleOf(hub, n), z = roleOf(ref, n);
      dirs[`${ref}|${n}`] = a === 'out' && z !== 'out' ? 'out' : z === 'out' && a !== 'out' ? 'in' : a === 'both' && z === 'both' ? 'bidir' : relGuessDir(n, B.get(hub).func?.[2] === 'mcu');
    }
    return { refs: g.refs, hub, nets, tpl: iface?.[0] || null, name, pins, dirs, filtered: nets.some(n => filtered.has(n)) };
  });

  // Counts for the summary
  const counts = {}; for (const f of fold.values()) counts[f.cat] = (counts[f.cat] || 0) + 1;
  const gndNets = [...NETS.keys()].filter(isGnd);
  return { src, blocks, B, fold, facts, rails, railLines, flags, lines, counts, aliases, filtered, sources, isPowerBlock, gndNets, kinds, parts: C.size, fanout, keepFets };
}
function relGuessDir(n, fromMcu) {
  if (!fromMcu) return '';
  if (/(^|_)(TX|TXD|MOSI|COPI|SCK|SCLK|SCL|CS|NSS|PWM\w*|EN|STB|SLEEP|SWCLK)$|PWM/i.test(n)) return 'out';
  if (/(^|_)(RX|RXD|MISO|CIPO|INT\d?|IRQ|FAULT|ALERT|DRDY|PG|PGOOD)$/i.test(n)) return 'in';
  if (/SDA$|SWDIO|CAN_?[HL]$|D[PM+-]$/i.test(n)) return 'bidir';
  return '';
}

/* ---- facts and names for one box */
function relDividerFacts(b) {
  const out = [], rel = b.rel; if (!rel) return out;
  const vr = rel.vref.v, th = d => vr * (d.up + d.down) / d.down, sum = d => `${relV(th(d))} V = ${vr} V × ${relFmt(d.up + d.down, 'Ω')} / ${relFmt(d.down, 'Ω')}`;
  const caveat = rel.vref.known ? '' : ` · assumes a ${vr} V threshold: right-click the box to change it`;
  const uv = rel.dividers.find(d => d.role === 'uv'), ov = rel.dividers.find(d => d.role === 'ov');
  if (uv && ov) out.push(['Runs at', `${relV(th(uv))}–${relV(th(ov))} V`, `UVLO ${sum(uv)} · OVLO ${sum(ov)} · from ${[...uv.parts, ...ov.parts].filter((x, i, a) => a.indexOf(x) === i).join(', ')}${caveat}`, 2]);
  else if (uv) out.push(['Turns on above', `${relV(th(uv))} V`, `${sum(uv)} · from ${uv.parts.join(', ')}${caveat}`, 2]);
  else if (ov) out.push(['Shuts off above', `${relV(th(ov))} V`, `${sum(ov)} · from ${ov.parts.join(', ')}${caveat}`, 2]);
  for (const d of rel.dividers.filter(d => d.role === 'fb')) {
    const v = relVolts(d.rail);
    out.push(['Output', Number.isFinite(v) ? `${relV(v)} V` : d.rail, `feedback divider ${d.parts.join(' / ')} (${relFmt(d.up, 'Ω')} / ${relFmt(d.down, 'Ω')}) from ${d.rail}`, 2]);
  }
  for (const d of rel.dividers.filter(d => d.role === 'sense')) out.push(['Measures', `${d.rail} ÷ ${relSig((d.up + d.down) / d.down)}`, `${d.parts.join(' / ')} into ${d.pin}`, 5]);
  return out;
}
function relBoxFacts(m, b) {
  const list = [];
  const label = relLabel(m, b);
  if (b.c.value && !label.includes(b.c.value)) list.push(['', b.c.value, b.c.desc || '', 1]);
  list.push(...relDividerFacts(b).map(f => [...f, 'div']));
  for (const f of m.facts.get(b.ref) || []) {
    const v = f.join ? relShortList(f.vals) : f.vals[0];
    list.push([f.k, v, f.hows.join(', '), f.pri]);
  }
  return list.sort((x, y) => x[3] - y[3]).map(x => x[4] ? [x[0], x[1], x[2], 'div'] : x.slice(0, 3));
}
const relShortList = vals => vals.length > 3 ? `${vals.slice(0, 3).join(', ')} +${vals.length - 3}` : vals.join(', ');
function relLabel(m, b) {
  if (b.kind === 'conn' || b.kind === 'battery') {
    const made = (m.sources.get(b.ref) || []).map(n => m.rails.get(n));
    if (made.length) return made.map(r => Number.isFinite(r.volts) ? `${relV(r.volts)} V` : r.name).join(' + ') + ' in';
    const ln = m.lines.filter(l => l.refs.includes(b.ref)), t = ln.find(l => l.tpl)?.tpl;
    const lab = t ? REL_IFACES.find(x => x[0] === t)[1] : ln[0]?.name;
    if (lab) return t === 'com-swd' || t === 'com-jtag' ? 'Debug' : lab;
    return (b.c.desc || 'Connector').split(/[,;]/)[0].slice(0, 22);
  }
  if (b.kind === 'fet') return m.isPowerBlock(b) ? 'Switch' : 'Transistor';
  if (b.kind !== 'ic') return (b.c.desc || b.kind).split(/[,;]/)[0].slice(0, 22);
  const f = b.func; if (!f) return b.c.value || b.ref;
  if (['Buck', 'Boost', 'LDO', 'Regulator'].includes(f[0])) {
    const out = (m.sources.get(b.ref) || []).map(n => m.rails.get(n)).find(r => Number.isFinite(r.volts));
    const inn = [...b.nets].map(n => m.rails.get(n)).find(r => r && r.src !== b.ref && Number.isFinite(r.volts));
    if (out && inn) return `${f[0]} ${relV(inn.volts)} → ${relV(out.volts)} V`;
  }
  return f[0];
}

/* ---- the drawing */
function buildOverview(m, opts = {}) {
  const prev = opts.prev || null, oldByRef = new Map((prev?.nodes || []).filter(n => n.ref).map(n => [n.ref, n]));
  const d = prev ? JSON.parse(JSON.stringify(prev)) : { id: uid('d'), title: opts.title || 'Board overview', desc: '', nodes: [], edges: [], tags: [], signals: [] };
  d.signals ||= [];
  // Take out what the last import made; keep anything drawn by hand.
  const relIds = new Set(d.signals.filter(s => s.rel).map(s => s.id));
  d.edges = d.edges.filter(e => !e.rel); d.tags = d.tags.filter(t => !t.rel || d.edges.some(e => e.tag === t.id)); d.signals = d.signals.filter(s => !s.rel);
  for (const n of d.nodes) if (n.sigs) { n.sigs = n.sigs.filter(a => !relIds.has(a.signal)); if (!n.sigs.length) delete n.sigs; }
  const keep = new Set(m.blocks.map(b => b.ref)), gone = d.nodes.filter(n => n.ref && !keep.has(n.ref));
  d.nodes = d.nodes.filter(n => !n.ref || keep.has(n.ref));
  const ids = new Map();
  // Boxes
  for (const b of m.blocks) {
    const facts = relBoxFacts(m, b), label = relLabel(m, b), name = `${b.ref} · ${label}`;
    const f = b.func, power = m.isPowerBlock(b);
    const color = b.kind === 'conn' ? 'slate' : f ? f[3] : power ? 'orange' : 'slate';
    const shape = b.kind === 'conn' ? 'connector' : b.kind === 'battery' ? 'cylinder' : 'chip';
    const shown = Math.min(3, facts.length), longest = Math.max(name.length * 7.4, ...facts.slice(0, 3).map(x => ((x[0] ? x[0] + ' ' : '') + x[1]).length * 6.3));
    const w = Math.max(f?.[2] === 'mcu' ? 240 : 200, Math.min(300, Math.ceil((longest + 28) / 20) * 20)), h = snap(Math.max(60, 34 + shown * 15 + 10));
    const folded = [...m.fold].filter(([, x]) => x.into === b.ref).sort((p, q) => p[0].localeCompare(q[0], undefined, { numeric: true })).map(([ref, x]) => ({ ref, value: m.src.comps.get(ref)?.value || '', cat: x.cat, what: x.what }));
    const props = [['Part', b.c.value], ['Description', b.c.desc], ['Footprint', b.c.fp], ['Designator', b.ref]].filter(p => p[1]);
    const old = oldByRef.get(b.ref);
    if (old) {
      const n = d.nodes.find(x => x.id === old.id);
      if (n.name === n.autoName) n.name = name;
      Object.assign(n, { autoName: name, facts, folded, props, rel: b.rel || null }); if (n.h < h) n.h = h;
      ids.set(b.ref, n.id); continue;
    }
    const n = { id: uid('n'), ref: b.ref, name, autoName: name, shape, color, x: 0, y: 0, w, h, parent: null, props, notes: '', ports: [], facts, folded, rel: b.rel || null, fresh: true };
    d.nodes.push(n); ids.set(b.ref, n.id);
  }
  // Tags and connections
  const tagFor = (key, make) => { let t = d.tags.find(x => x.relKey === key); if (!t) { t = make(); t.relKey = key; t.rel = true; d.tags.push(t); } return t; };
  for (const l of m.railLines) {
    const v = Number.isFinite(l.volts) ? relV(l.volts) : '';
    const t = tagFor(`rail:${v || l.rail}`, () => ({ id: uid('t'), src: 'pwr-dc', volts: v, name: v ? `${v}V DC` : 'DC supply', cat: 'Power', color: 'red', style: 'solid', arrow: 'end',
      signals: [{ id: uid('s'), name: v ? `+${v}V` : 'V+', detail: 'Supply', dir: 'power' }, { id: uid('s'), name: 'GND', detail: 'Ground return', dir: 'gnd' }], note: '' }));
    d.edges.push({ id: uid('e'), rel: true, from: ids.get(l.from), to: ids.get(l.to), taps: [], tag: t.id, style: 'solid', arrow: 'end', label: v && l.rail.replace(/^\+/, '').toUpperCase() === `${v}V` ? '' : l.rail, note: '', waypoints: [], netNames: { [t.signals[0].id]: l.rail } });
  }
  for (const l of m.lines) {
    const tp = l.tpl && TPL.get(l.tpl);
    const t = { id: uid('t'), src: l.tpl, name: l.name, cat: tp?.cat || 'Signals', color: tp?.color || 'lime', style: tp?.style || 'solid', arrow: 'end', rel: true, relKey: `sig:${l.nets.join(',')}`,
      signals: l.nets.map(n => ({ id: uid('s'), name: n, detail: (m.aliases.get(n) || []).filter(a => !REL_AUTO.test(a)).join(', '), dir: '' })), note: 'From the release netlist' };
    d.tags.push(t);
    /* One connection per bundle: a shared bus (I2C to two chips) branches from the busiest box. */
    const rest = l.refs.filter(r => r !== l.hub);
    const e = { id: uid('e'), rel: true, from: ids.get(l.hub), to: ids.get(rest[0]), taps: rest.slice(1).map(r => ({ node: ids.get(r), side: null, label: '' })), tag: t.id, style: t.style, arrow: 'end', label: l.filtered ? 'filtered' : '', note: '', waypoints: [], pinMap: [] };
    for (const s of t.signals) {
      s.dir = rest.map(r => l.dirs[`${r}|${s.name}`]).find(Boolean) || '';
      for (const r of l.refs) { const p = l.pins[`${r}|${s.name}`]; if (p) e.pinMap.push({ node: ids.get(r), port: '', signalId: s.id, pinId: p }); }
    }
    if (rest.length === 1 && t.signals.every(s => s.dir === 'in')) { [e.from, e.to] = [e.to, e.from]; for (const s of t.signals) s.dir = 'out'; }
    if (t.signals.every(s => s.dir === 'bidir' || !s.dir)) e.arrow = 'none';
    d.edges.push(e);
  }
  // Flags
  const used = new Set(d.signals.map(s => s.color));
  for (const f of m.flags) {
    let s = d.signals.find(x => x.name.toUpperCase() === f.name.toUpperCase());
    if (!s) {
      const color = f.kind === 'rail' ? 'red' : ['amber', 'pink', 'violet', 'teal', 'lime', 'sky', 'orange'].find(c => !used.has(c)) || 'amber'; used.add(color);
      s = { id: uid('g'), name: f.name, color, note: f.kind === 'rail' ? (m.rails.get(f.name)?.aliases.length ? `Also ${m.rails.get(f.name).aliases.join(', ')}` : '') : '', rel: true };
      if (f.kind === 'rail') { s.kind = 'rail'; if (Number.isFinite(f.volts)) s.volts = relV(f.volts); }
      d.signals.push(s);
    }
    for (const [ref, role] of f.roles) { const n = d.nodes.find(x => x.id === ids.get(ref)); if (n && !n.sigs?.some(a => a.signal === s.id)) (n.sigs ||= []).push({ signal: s.id, role, port: null, pin: '' }); }
  }
  relLayout(d, m, ids);
  for (const n of d.nodes) delete n.fresh;
  d.release = { ...(prev?.release || {}), name: opts.name || prev?.release?.name || 'release', files: m.src.used, at: Date.now(), parts: m.parts, boxes: m.blocks.length,
    counts: m.counts, gnd: m.gndNets.length, fanout: m.fanout, keepFets: m.keepFets, netMode: { ...(prev?.release?.netMode || {}), ...(opts.netMode || {}) } };
  if (!prev) d.desc = relSummaryText(m);
  return { doc: d, gone: gone.map(n => n.ref) };
}
function relSummaryText(m) {
  const folded = m.parts - m.blocks.length;
  const top = REL_CATS.filter(([k]) => m.counts[k]).sort((a, b) => m.counts[b[0]] - m.counts[a[0]]).slice(0, 4).map(([k, , , s]) => `${m.counts[k]} ${s}`).join(', ');
  return `Built from ${m.src.used.map(u => u.split(' (')[0]).join(' and ')}: ${m.parts} parts, ${m.blocks.length} boxes. ${folded} parts folded into the boxes (${top}). Rails are flags: filled where a box makes the rail, outlined where it runs from it.`;
}

/* Layered layout: the power chain along the top, the busiest chip in the middle of the next band,
   the boxes it talks to in columns either side, connectors on the outside. Only new boxes move. */
function relLayout(d, m, ids) {
  const fresh = new Set(d.nodes.filter(n => n.fresh).map(n => n.ref)); if (!fresh.size) return;
  const node = ref => d.nodes.find(n => n.id === ids.get(ref));
  const COL = 400, GAP = 50;
  // Power row: order by depth along the rail lines
  const power = m.blocks.filter(b => m.isPowerBlock(b) || m.railLines.some(l => l.from === b.ref)).map(b => b.ref);
  const depth = new Map(); const dep = (ref, seen = new Set()) => { if (depth.has(ref)) return depth.get(ref); if (seen.has(ref)) return 0; seen.add(ref);
    const ins = m.railLines.filter(l => l.to === ref); const v = ins.length ? 1 + Math.max(...ins.map(l => dep(l.from, seen))) : 0; depth.set(ref, v); return v; };
  power.forEach(r => dep(r));
  const byDepth = new Map(); for (const r of power) (byDepth.get(depth.get(r)) || byDepth.set(depth.get(r), []).get(depth.get(r))).push(r);
  let powerBottom = 0;
  let px = 40;
  for (const [, refs] of [...byDepth].sort((a, b) => a[0] - b[0])) { let y = 0; for (const r of refs) { const n = node(r); if (fresh.has(r)) { n.x = px; n.y = y; } y += n.h + GAP; powerBottom = Math.max(powerBottom, n.y + n.h); } px += Math.max(...refs.map(r => node(r).w)) + 100; }
  // Signal band
  const rest = m.blocks.map(b => b.ref).filter(r => !power.includes(r));
  if (!rest.length) return;
  const adj = new Map(rest.map(r => [r, new Set()]));
  for (const l of m.lines) for (const r of l.refs) if (r !== l.hub && adj.has(r) && adj.has(l.hub)) { adj.get(r).add(l.hub); adj.get(l.hub).add(r); }
  const hub = rest.slice().sort((a, b) => (m.B.get(b).func?.[2] === 'mcu') - (m.B.get(a).func?.[2] === 'mcu') || adj.get(b).size - adj.get(a).size)[0];
  const dist = new Map([[hub, 0]]), parentOf = new Map(), q = [hub];
  while (q.length) { const x = q.shift(); for (const y of adj.get(x)) if (!dist.has(y)) { dist.set(y, dist.get(x) + 1); parentOf.set(y, x); q.push(y); } }
  const side = new Map(); let L = 0, Rr = 0;
  const firsts = rest.filter(r => dist.get(r) === 1).sort((a, b) => (m.B.get(a).kind === 'conn') - (m.B.get(b).kind === 'conn') || a.localeCompare(b, undefined, { numeric: true }));
  const subtree = r => rest.filter(x => { let p = x; while (p && p !== r) p = parentOf.get(p); return p === r; }).length;
  // Boxes that share a bus with the hub go on the same side, next to each other.
  const cl = new Map(firsts.map(r => [r, r])), top_ = r => { while (cl.get(r) !== r) r = cl.get(r); return r; };
  for (const l of m.lines) { const mem = l.refs.filter(r => cl.has(r)); for (const r of mem.slice(1)) cl.set(top_(r), top_(mem[0])); }
  const clusters = new Map(); for (const r of firsts) (clusters.get(top_(r)) || clusters.set(top_(r), []).get(top_(r))).push(r);
  const weight = c => c.reduce((s, r) => s + subtree(r), 0);
  for (const c of [...clusters.values()].sort((a, b) => weight(b) - weight(a))) { const s = Rr <= L ? 1 : -1; for (const r of c) side.set(r, s); if (s > 0) Rr += weight(c); else L += weight(c); }
  const order = new Map([...clusters.values()].flat().map((r, i) => [r, i]));
  const sideOf = r => { let p = r; while (p && dist.get(p) > 1) p = parentOf.get(p); return side.get(p) || 1; };
  const maxD = Math.max(1, ...[...dist.values()]);
  const colOf = r => { const b = m.B.get(r); const dd = dist.get(r); return b.kind === 'conn' ? Math.max(dd, maxD) : dd; };
  const cols = new Map();
  for (const r of rest) { if (r === hub || !dist.has(r)) continue; const k = sideOf(r) * colOf(r); (cols.get(k) || cols.set(k, []).get(k)).push(r); }
  const leftCols = Math.max(0, ...[...cols.keys()].map(k => -k)), top = powerBottom + 120;
  const hubX = 40 + leftCols * COL - (leftCols ? COL - 300 : 0);
  const hn = node(hub); if (fresh.has(hub)) { hn.x = hubX; hn.y = top + 40; }
  const yOf = new Map([[hub, hn.y + hn.h / 2]]);
  for (const k of [...cols.keys()].sort((a, b) => Math.abs(a) - Math.abs(b))) {
    const refs = cols.get(k).sort((a, b) => (yOf.get(parentOf.get(a)) ?? 0) - (yOf.get(parentOf.get(b)) ?? 0) || (order.get(a) ?? 99) - (order.get(b) ?? 99));
    const total = refs.reduce((s, r) => s + node(r).h + GAP, -GAP); let y = Math.max(top, hn.y + hn.h / 2 - total / 2);
    for (const r of refs) { const n = node(r); if (fresh.has(r)) { n.x = k > 0 ? hubX + hn.w + 100 + (k - 1) * COL : hubX - 100 - n.w - (-k - 1) * COL; n.y = snap(y); } yOf.set(r, n.y + n.h / 2); y += n.h + GAP; }
  }
  // Boxes no line reaches go along the bottom.
  const lone = rest.filter(r => !dist.has(r)); let x = 40; const bottom = Math.max(...d.nodes.map(n => n.y + n.h)) + 80;
  for (const r of lone) { const n = node(r); if (fresh.has(r)) { n.x = x; n.y = bottom; } x += n.w + GAP; }
  for (const n of d.nodes) if (n.fresh) { n.x = snap(n.x); n.y = snap(n.y); }
  // Lines leave the face toward the other box, so a bus branches beside its boxes, not through them.
  const cx = id => { const n = d.nodes.find(x => x.id === id); return n ? n.x + n.w / 2 : 0; };
  for (const e of d.edges) if (e.rel && e.taps?.length) {
    const hx = cx(e.from), others = [e.to, ...e.taps.map(t => t.node)], dx = others.map(id => cx(id) - hx);
    if (!dx.every(v => Math.abs(v) > 150 && Math.sign(v) === Math.sign(dx[0]))) continue;
    const toward = dx[0] > 0 ? 'right' : 'left', back = dx[0] > 0 ? 'left' : 'right';
    e.route = 'ortho'; e.fromSide = toward; e.toSide = back; for (const t of e.taps) t.side = back;
  }
}
