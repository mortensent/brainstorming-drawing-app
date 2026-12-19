/* ------------------------------------------------------------------ constants */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = p => p + Math.random().toString(36).slice(2, 10);
const r1 = v => Math.round(v * 10) / 10;
const GRID = 10, snap = v => Math.round(v / GRID) * GRID;
const SP = 17; // spacing between exploded signal lines

const COLOR_DEF = {
  slate: ['#64748b', '#94a3b8'], red: ['#dc2626', '#f87171'], orange: ['#ea580c', '#fb923c'], amber: ['#d97706', '#fbbf24'],
  lime: ['#65a30d', '#a3e635'], green: ['#16a34a', '#4ade80'], teal: ['#0d9488', '#2dd4bf'], sky: ['#0284c7', '#38bdf8'],
  blue: ['#2563eb', '#60a5fa'], indigo: ['#4f46e5', '#818cf8'], violet: ['#7c3aed', '#a78bfa'], pink: ['#db2777', '#f472b6'],
};
const COLORS = Object.keys(COLOR_DEF);

const SHAPES = [
  ['rect', 'Rectangle'], ['rounded', 'Rounded'], ['pill', 'Pill / bus'], ['ellipse', 'Ellipse'], ['diamond', 'Diamond / milestone'],
  ['hexagon', 'Hexagon / test'], ['parallelogram', 'Parallelogram / I/O'], ['triangle', 'Triangle'], ['cylinder', 'Cylinder / storage / cell'],
  ['document', 'Document / deliverable'], ['note', 'Note'], ['chip', 'IC / chip'], ['connector', 'Connector / header'], ['gear', 'Gear'], ['person', 'Person'], ['breakout', 'Breakout / splice'],
];
const STATUSES = [['', '—'], ['todo', 'To do'], ['doing', 'In progress'], ['done', 'Done'], ['blocked', 'Blocked']];

/* Connection palettes: each tag is a named bundle of signals (name|detail). */
const PALETTE = [
  { cat: 'Power', items: [
    ['pwr-5v', '5V Power', 'red', 'solid', 'end', ['5V|+5 V supply', 'GND|Ground return']],
    ['pwr-3v3', '3V3 Rail', 'orange', 'solid', 'end', ['3V3|+3.3 V regulated', 'GND|Ground return']],
    ['pwr-12v', '12V Supply', 'red', 'solid', 'end', ['12V|+12 V', 'GND|Ground return']],
    ['pwr-dc', 'DC Supply · any voltage', 'red', 'solid', 'end', ['V+|Supply: choose the voltage', 'GND|Ground return']],
    ['pwr-vsys', 'System Rail', 'orange', 'solid', 'end', ['VSYS|Unregulated system rail', 'GND|Ground return']],
    ['pwr-vbat', 'Battery', 'amber', 'solid', 'both', ['VBAT+|Cell positive', 'VBAT−|Cell negative', 'NTC|Cell thermistor']],
    ['pwr-ac', 'AC Mains', 'red', 'solid', 'end', ['L|Live', 'N|Neutral', 'PE|Protective earth']],
    ['pwr-3ph', '3-Phase Motor', 'red', 'solid', 'end', ['U|Phase U', 'V|Phase V', 'W|Phase W']],
    ['pwr-poe', 'PoE', 'orange', 'solid', 'end', ['V+|Spare pair +', 'V−|Spare pair −']],
  ]},
  { cat: 'Communications', items: [
    ['com-i2c', 'I2C', 'blue', 'solid', 'both', ['SCL|Clock (open-drain)', 'SDA|Data (open-drain)']],
    ['com-spi', 'SPI', 'indigo', 'solid', 'both', ['SCK|Clock', 'MOSI|Controller out', 'MISO|Controller in', 'CS|Chip select (active low)']],
    ['com-uart', 'UART', 'sky', 'solid', 'both', ['TX|Transmit', 'RX|Receive']],
    ['com-sensor', 'Sensor Connection', 'teal', 'solid', 'both', ['5V|Sensor supply', 'GND|Ground', 'RX|Data in', 'TX|Data out']],
    ['com-can', 'CAN Bus', 'violet', 'solid', 'both', ['CANH|CAN high', 'CANL|CAN low', 'GND|Reference']],
    ['com-canio', 'CAN Controller IO', 'violet', 'solid', 'both', ['TXD|To transceiver', 'RXD|From transceiver', 'STB|Standby']],
    ['com-485', 'RS-485', 'violet', 'solid', 'both', ['A|Non-inverting', 'B|Inverting', 'GND|Reference']],
    ['com-usb', 'USB 2.0 Data', 'sky', 'solid', 'both', ['D+|Data +', 'D−|Data −']],
    ['com-usbc', 'USB-C', 'sky', 'solid', 'both', ['VBUS|5–20 V', 'CC1|Config channel 1', 'CC2|Config channel 2', 'D+|Data +', 'D−|Data −', 'GND|Ground']],
    ['com-eth', 'Ethernet', 'indigo', 'solid', 'both', ['TX+|Transmit +', 'TX−|Transmit −', 'RX+|Receive +', 'RX−|Receive −']],
    ['com-swd', 'SWD Debug', 'slate', 'solid', 'both', ['SWDIO|Data', 'SWCLK|Clock', 'nRESET|Reset', 'GND|Ground']],
    ['com-jtag', 'JTAG', 'slate', 'solid', 'both', ['TCK|Clock', 'TMS|Mode select', 'TDI|Data in', 'TDO|Data out', 'nTRST|Reset']],
    ['com-i2s', 'I2S Audio', 'pink', 'solid', 'end', ['BCLK|Bit clock', 'LRCLK|Word select', 'SD|Serial data']],
    ['com-1w', '1-Wire', 'blue', 'solid', 'both', ['DQ|Data', 'GND|Ground']],
    ['com-rf', 'RF Feed', 'pink', 'solid', 'end', ['RF|50 Ω coax / microstrip']],
  ]},
  { cat: 'Signals', items: [
    ['sig-gpio', 'GPIO', 'lime', 'solid', 'end', ['IO|Digital in/out']],
    ['sig-int', 'Interrupt', 'amber', 'dashed', 'end', ['INT|Active-low interrupt']],
    ['sig-an', 'Analog', 'green', 'solid', 'end', ['AIN|Analog voltage', 'AGND|Analog ground']],
    ['sig-pwm', 'PWM', 'lime', 'solid', 'end', ['PWM|Pulse-width modulated']],
    ['sig-clk', 'Clock', 'pink', 'solid', 'end', ['CLK|Reference clock']],
    ['sig-rst', 'Reset / Enable', 'slate', 'dashed', 'end', ['nRST|Reset', 'EN|Enable']],
    ['sig-enc', 'Encoder', 'green', 'solid', 'end', ['A|Channel A', 'B|Channel B', 'Z|Index', '5V|Supply', 'GND|Ground']],
  ]},
  { cat: 'Mechanical', items: [
    ['mec-gear', 'Gear Mesh', 'teal', 'dashed', 'none', ['Ratio|e.g. 3:1', 'Module|e.g. m1.0', 'Backlash|e.g. 0.05 mm']],
    ['mec-belt', 'Belt & Pulley', 'teal', 'dashed', 'none', ['Belt|e.g. GT2 6 mm', 'Ratio|Pulley ratio', 'Tension|Tensioner / idler']],
    ['mec-chain', 'Chain Drive', 'teal', 'dashed', 'none', ['Pitch|e.g. 08B', 'Ratio|Sprocket ratio']],
    ['mec-coupling', 'Shaft Coupling', 'slate', 'solid', 'none', ['Type|Jaw / bellows / rigid', 'Bore|e.g. 8 → 10 mm', 'Torque|Rated torque']],
    ['mec-key', 'Keyed Shaft', 'slate', 'solid', 'none', ['Key|e.g. 4×4 mm', 'Fit|Shaft tolerance']],
    ['mec-spline', 'Spline', 'slate', 'solid', 'none', ['Spline|Tooth count / module']],
    ['mec-screw', 'Lead Screw', 'teal', 'solid', 'end', ['Lead|e.g. 8 mm/rev', 'Nut|Anti-backlash nut']],
    ['mec-bolt', 'Bolted Joint', 'amber', 'solid', 'none', ['Fastener|e.g. M4 × 12', 'Qty|e.g. 4', 'Torque|Tightening torque', 'Lock|Thread-lock / washer']],
    ['mec-press', 'Press Fit', 'amber', 'solid', 'none', ['Fit|e.g. H7/p6']],
    ['mec-weld', 'Weld / Bond', 'amber', 'dotted', 'none', ['Method|Weld / adhesive / rivet']],
    ['mec-hinge', 'Hinge / Pivot', 'orange', 'solid', 'none', ['Axis|Rotation axis', 'Range|Travel limits']],
    ['mec-rail', 'Linear Rail', 'orange', 'solid', 'none', ['Rail|e.g. MGN12', 'Travel|Stroke']],
    ['mec-bearing', 'Bearing Seat', 'violet', 'solid', 'none', ['Bearing|e.g. 6204', 'Fit|Housing fit']],
    ['mec-adapter', 'Adapter / Flange', 'amber', 'solid', 'none', ['Pattern|Bolt pattern', 'Pilot|Spigot diameter']],
    ['mec-spring', 'Spring / Damper', 'lime', 'dashed', 'none', ['Rate|N/mm', 'Preload|Preload force']],
    ['mec-harness', 'Cable / Harness', 'slate', 'dotted', 'none', ['Route|Routing / clips', 'Length|Length']],
  ]},
  { cat: 'Fluid & Thermal', items: [
    ['flu-pneu', 'Pneumatic Line', 'sky', 'dashed', 'end', ['Pressure|e.g. 6 bar', 'Tube|e.g. 6 mm OD']],
    ['flu-hyd', 'Hydraulic Line', 'blue', 'dashed', 'end', ['Pressure|Working pressure', 'Fitting|e.g. JIC']],
    ['flu-cool', 'Coolant Loop', 'sky', 'dashed', 'both', ['Supply|Cold side', 'Return|Hot side', 'Flow|l/min']],
    ['flu-heat', 'Heat Path', 'red', 'dotted', 'end', ['TIM|Thermal interface', 'Rθ|K/W']],
    ['flu-air', 'Air Flow', 'sky', 'dotted', 'end', ['Flow|CFM', 'Filter|Filter grade']],
  ]},
  { cat: 'Project', items: [
    ['pm-seq', 'Then', 'slate', 'solid', 'end', ['Finish → start|Next task starts after this one']],
    ['pm-dep', 'Depends on', 'slate', 'dashed', 'end', ['Dependency|Needs output from target']],
    ['pm-block', 'Blocks', 'red', 'solid', 'end', ['Blocker|Must be resolved first']],
    ['pm-verify', 'Verifies', 'amber', 'dashed', 'end', ['Test|Pass criteria', 'Evidence|Report / log']],
    ['pm-deliver', 'Delivers', 'violet', 'solid', 'end', ['Output|Deliverable produced']],
    ['pm-assign', 'Assigned to', 'green', 'dotted', 'end', ['Owner|Responsible person']],
    ['pm-review', 'Reviews', 'indigo', 'dashed', 'end', ['Review|Sign-off']],
    ['pm-inform', 'Informs', 'slate', 'dotted', 'end', ['Info|Input / reference']],
  ]},
];
/* Signal directions for the built-in tags, seen from the first end of a connection. */
const SIG_DIR_DEFAULT = {
  'com-i2c': { SCL: 'out', SDA: 'bidir' }, 'com-spi': { SCK: 'out', MOSI: 'out', MISO: 'in', CS: 'out' },
  'com-uart': { TX: 'out', RX: 'in' }, 'com-sensor': { RX: 'in', TX: 'out' },
  'com-can': { CANH: 'bidir', CANL: 'bidir' }, 'com-canio': { TXD: 'out', RXD: 'in', STB: 'out' },
  'com-485': { A: 'bidir', B: 'bidir' }, 'com-usb': { 'D+': 'bidir', 'D−': 'bidir' },
  'com-usbc': { CC1: 'bidir', CC2: 'bidir', 'D+': 'bidir', 'D−': 'bidir' },
  'com-eth': { 'TX+': 'out', 'TX−': 'out', 'RX+': 'in', 'RX−': 'in' },
  'com-swd': { SWDIO: 'bidir', SWCLK: 'out', nRESET: 'out' }, 'com-jtag': { TCK: 'out', TMS: 'out', TDI: 'out', TDO: 'in', nTRST: 'out' },
  'pwr-vbat': { NTC: '' }, 'com-1w': { DQ: 'bidir' }, 'com-rf': { RF: 'bidir' }, 'sig-gpio': { IO: 'bidir' },
};
function defaultSigDir(name, cat, arrow) {
  if (/^(A?GND|GND|PE|VBAT−|V−)$/.test(name)) return 'gnd';
  if (cat === 'Power' || /^(\+?\d+V\d*|3V3|VBUS|VSYS|V\+|VBAT\+)$/.test(name)) return 'power';
  if (cat === 'Signals' || cat === 'Communications') return arrow === 'end' ? 'out' : '';
  return '';
}
const TPL = new Map();
for (const g of PALETTE) for (const [id, name, color, style, arrow, sigs] of g.items)
  TPL.set(id, { id, name, cat: g.cat, color, style, arrow, signals: sigs.map(s => { const [n, d] = s.split('|'); return { name: n, detail: d || '', dir: SIG_DIR_DEFAULT[id]?.[n] ?? defaultSigDir(n, g.cat, arrow) }; }) });

