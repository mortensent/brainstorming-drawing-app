/* ------------------------------------------------------------------ sample decks */
const B = (id, label, color, x, y, w = 240, h = 110, more = {}) => ({ id, label, color, x, y, w, h, shape: 'rounded', ...more });
const L = (from, to, label, color, more = {}) => ({ id: uid('l'), from, to, label, color, ...more });
function build(title, theme, list) {
  const d = { id: uid('k'), title, theme, scenes: [], start: null };
  const ids = new Map();
  for (const it of list) { const s = blankScene(it.t, it.c); s.key = !!it.key; s.showChoices = !!it.show; s.transition = it.tr || 'auto'; ids.set(it.k, s.id); d.scenes.push(s); s._k = it; }
  for (const s of d.scenes) { const it = s._k; delete s._k; s.next = it.next ? ids.get(it.next) : null; s.detours = (it.det || []).map(([to, label, anchor]) => ({ id: uid('d'), to: ids.get(to), label, anchor: anchor || null })); }
  d.start = d.scenes[0].id;
  return d;
}
/* Bench data for the sample's chart: a report burst every 30 s on a 40 µA sleep floor. */
function currentData() {
  const rows = ['Time (s),Current (mA),Average (mA)']; let sum = 0;
  for (let t = 0; t <= 90; t += 1) { const ph = t % 30, a = ph < 1 ? 42 : ph < 4 ? 118 + 9 * Math.sin(t * 2.1) : ph < 5 ? 31 : .04; sum += a; rows.push(`${t},${+a.toFixed(2)},${+(sum / (t + 1)).toFixed(1)}`); }
  return rows.join('\n');
}
function sampleDeck() {
  const sys = { boxes: [B('batt', 'Battery', 'amber', 100, 420, 220), B('chg', 'Charger', 'red', 400, 420, 220), B('reg', '3V3 Regulator', 'orange', 700, 420, 240), B('mcu', 'ESP32-S3', 'blue', 1020, 380, 260, 190, { sub: 'Wi-Fi · BLE' }), B('can', 'CAN', 'violet', 1360, 420, 160), B('sens', 'Sensors', 'teal', 1020, 680, 260)],
    links: [L('batt', 'chg', 'Battery', 'amber'), L('chg', 'reg', 'System rail', 'orange'), L('reg', 'mcu', '3V3', 'orange'), L('mcu', 'can', 'CAN', 'violet'), L('mcu', 'sens', 'I2C', 'blue')] };
  const pwr = { boxes: [B('usb', 'USB-C', 'slate', 100, 280, 200, 100), B('batt', 'Battery', 'amber', 100, 560, 200, 110, { sub: '2000 mAh' }), B('chg', 'Charger', 'red', 380, 410, 220, 110, { sub: 'BQ24072' }), B('reg', '3V3 Regulator', 'orange', 680, 410, 240, 110, { sub: '1 A buck' }), B('mcu', 'ESP32-S3', 'blue', 690, 650, 220, 120)],
    links: [L('usb', 'chg', '5 V', 'red'), L('batt', 'chg', 'Battery', 'amber', { arrow: false }), L('chg', 'reg', 'System rail', 'orange'), L('reg', 'mcu', '3V3', 'orange')] };
  const veh = { boxes: [B('mcu', 'ESP32-S3', 'blue', 100, 300, 240, 140), B('can', 'CAN', 'violet', 470, 320, 200, 100, { sub: 'TCAN1042' }), B('bus', 'Vehicle CAN bus', 'violet', 760, 520, 760, 12, { shape: 'bar' }), B('ecu', 'Engine ECU', 'slate', 800, 270, 200), B('bms', 'BMS', 'slate', 1060, 270, 200), B('dash', 'Dashboard', 'slate', 1290, 640, 200), B('obd', 'OBD-II', 'slate', 900, 640, 200)],
    links: [L('mcu', 'can', 'TXD / RXD', 'violet'), L('can', 'bus', 'CANH / CANL', 'violet', { arrow: false }), L('ecu', 'bus', '', 'violet', { arrow: false }), L('bms', 'bus', '', 'violet', { arrow: false }), L('dash', 'bus', '', 'violet', { arrow: false }), L('obd', 'bus', '', 'violet', { arrow: false })] };
  const term = { boxes: [B('t1', '', 'amber', 120, 494, 22, 44, { shape: 'term' }), B('bus', 'CAN bus · 120 Ω at each end', 'violet', 150, 510, 1300, 12, { shape: 'bar' }), B('t2', '', 'amber', 1458, 494, 22, 44, { shape: 'term' }), B('can', 'Our node', 'violet', 260, 290, 220, 100), B('ecu', 'Engine ECU', 'slate', 640, 290, 200), B('bms', 'BMS', 'slate', 1000, 290, 200), B('obd', 'OBD-II', 'slate', 820, 660, 200, 100, { sub: 'stub ≤ 0.3 m' })],
    links: [L('can', 'bus', '', 'violet', { arrow: false }), L('ecu', 'bus', '', 'violet', { arrow: false }), L('bms', 'bus', '', 'violet', { arrow: false }), L('obd', 'bus', '', 'violet', { arrow: false })] };
  const bat = { boxes: [B('batt', 'Battery', 'amber', 560, 300, 480, 220, { sub: 'Li-ion 18650 · 2000 mAh' }), B('chg', 'Charger', 'red', 120, 640, 260, 110), B('ntc', 'NTC sensor', 'teal', 660, 680, 260, 100), B('fuse', 'Fuse 2 A', 'slate', 1200, 640, 240, 110)],
    links: [L('chg', 'batt', 'Charge 500 mA', 'red'), L('ntc', 'batt', 'Temperature', 'teal', { style: 'dashed' }), L('batt', 'fuse', 'Battery', 'amber')] };
  const d = build('Sensor Node — Design Review', 'midnight', [
    { k: 'title', t: 'title', key: true, next: 'agenda', c: { kicker: 'Design review · Rev B', title: 'Sensor Node', sub: 'A small board that listens to a vehicle and reports home', notes: 'Welcome. Twenty minutes, then questions. Side quests are there if the room wants detail.' } },
    { k: 'agenda', t: 'agenda', next: 'sys', c: { kicker: 'Today', title: 'The route' } },
    { k: 'sys', t: 'diagram', key: true, next: 'power', det: [['q-bat', 'Battery & charging', 'batt']], c: { kicker: 'Overview', title: 'The system at a glance', diagram: sys, notes: 'Walk left to right: energy in, logic in the middle, the vehicle on the right.\nIf asked about the battery: press 1.' } },
    { k: 'power', t: 'diagram-notes', next: 'veh', det: [['q-cur', 'Measured current draw']], c: { kicker: 'Power', title: 'Power architecture', diagram: pwr, body: 'USB-C or the cell, never both stressed\nOne buck rail for everything logic\n18 mA average in the field', notes: 'Same boxes as before, rearranged: watch them move.' } },
    { k: 'veh', t: 'diagram', key: true, next: 'sched', det: [['q-can', 'Bus termination & stubs', 'bus']], c: { kicker: 'Vehicle', title: 'Talking to the vehicle', diagram: veh, notes: 'The MCU morphs across from the power slide.\nPress 1 if anyone asks about termination.' } },
    { k: 'sched', t: 'stat', key: true, next: 'risks', c: { kicker: 'Schedule', title: 'To first prototype', stat: '12 wk', statLabel: 'from schematic to bench-tested board', sub: 'Critical path runs through PCB layout and the BOM: the MCU lead time is the risk.' } },
    { k: 'risks', t: 'bullets', next: 'qa', det: [['q-lora', 'Why not LoRa?']], show: true, c: { kicker: 'Risks', title: 'What could bite us', body: 'MCU lead time — 14 weeks quoted\nEMC with the buck regulator near the antenna\nCAN stub length in the target vehicle', notes: 'Chips at the bottom let the audience see the LoRa detour exists.' } },
    { k: 'qa', t: 'questions', next: 'end', det: [['q-life', 'Battery life maths'], ['q-test', 'How we will test it']], c: { kicker: 'Over to you', title: 'Questions?' } },
    { k: 'end', t: 'section', key: true, c: { kicker: '✓', title: 'Thank you', sub: 'Slides, map and side quests in one file' } },
    { k: 'q-bat', t: 'diagram', next: 'q-run', c: { kicker: 'Side quest', title: 'Battery & charging', diagram: bat, notes: 'Zoomed in from the Battery box.' } },
    { k: 'q-run', t: 'stat', next: 'veh', c: { kicker: 'Side quest', title: 'Runtime on one charge', stat: '31 h', statLabel: 'at an 18 mA average draw', sub: 'Sleep current 40 µA, a report every 30 s. This rejoins at the vehicle slide: the power slide is covered.' } },
    { k: 'q-cur', t: 'chart', next: 'veh', c: { kicker: 'Stub · the data', title: 'Measured current draw', chart: { type: 'area', data: currentData(), x: 'Time (s)', y: 'Current', unit: ' mA', zero: true }, notes: 'Bench capture, three report cycles. Drag across one burst to zoom in: the radio is on for about 4 s in every 30.' } },
    { k: 'q-can', t: 'diagram', next: 'sched', c: { kicker: 'Side quest', title: 'Termination & stubs', diagram: term, notes: '120 Ω at each physical end, never on a node in the middle.' } },
    { k: 'q-lora', t: 'compare', next: 'qa', c: { kicker: 'Side quest', title: 'Why not LoRa?', leftTitle: 'Wi-Fi + BLE (chosen)', left: 'Depot Wi-Fi already there\nPhone set-up over BLE\nFirmware updates in minutes', rightTitle: 'LoRa', right: 'Long range, tiny power\nNeeds gateways we do not own\nFirmware updates are painful' } },
    { k: 'q-life', t: 'bullets', next: 'end', c: { kicker: 'Side quest', title: 'Battery life maths', body: '2000 mAh × 0.8 usable = 1600 mAh\nAverage 18 mA awake, 40 µA asleep\n≈ 31 h continuous, weeks in duty-cycle mode' } },
    { k: 'q-test', t: 'bullets', next: 'end', c: { kicker: 'Side quest', title: 'How we will test it', body: 'Power-on and rail checks on every board\nEMC pre-scan before the field trial\nTwo-week field trial on three vehicles' } },
  ]);
  autoLayoutDeck(d); return d;
}
function pitchDeck() {
  const how = { boxes: [B('you', 'Customer', 'pink', 100, 420, 220), B('app', 'Our app', 'indigo', 520, 380, 280, 180, { sub: 'web + mobile' }), B('ai', 'Engine', 'violet', 980, 300, 240), B('data', 'Their data', 'teal', 980, 560, 240)], links: [L('you', 'app', 'asks', 'pink'), L('app', 'ai', 'plans', 'violet'), L('app', 'data', 'reads', 'teal')] };
  const d = build('Product pitch', 'ocean', [
    { k: 'a', t: 'title', key: true, next: 'b', c: { kicker: 'Seed round', title: 'Product name', sub: 'One line that says why it matters' } },
    { k: 'b', t: 'bullets', key: true, next: 'c', c: { kicker: 'Problem', title: 'The problem today', body: 'Who hurts\nHow much it costs them\nWhy now' } },
    { k: 'c', t: 'diagram', key: true, next: 'd', det: [['t1', 'Under the hood', 'ai']], c: { kicker: 'Solution', title: 'How it works', diagram: how } },
    { k: 'd', t: 'stat', key: true, next: 'e', det: [['t3', 'How fast it grows']], c: { kicker: 'Market', title: 'Who will pay', stat: '£4.2 bn', statLabel: 'serviceable market', notes: 'If an investor asks about growth, press 1 for the chart.' } },
    { k: 'e', t: 'compare', next: 'f', det: [['t2', 'Unit economics']], c: { kicker: 'Model', title: 'How we make money', leftTitle: 'Subscription', left: 'Per seat\nMonthly or annual', rightTitle: 'Usage', right: 'Per job run\nVolume tiers' } },
    { k: 'f', t: 'questions', next: 'g', c: { kicker: 'Ask', title: 'Raising £1.5 m' } },
    { k: 'g', t: 'section', key: true, c: { kicker: '✓', title: 'Thank you' } },
    { k: 't1', t: 'diagram', next: 'd', c: { kicker: 'Side quest', title: 'Under the hood', diagram: { boxes: [B('ai', 'Engine', 'violet', 600, 300, 400, 200)], links: [] } } },
    { k: 't2', t: 'stat', next: 'f', c: { kicker: 'Side quest', title: 'Unit economics', stat: '4.1×', statLabel: 'LTV : CAC' } },
    { k: 't3', t: 'chart', next: 'e', c: { kicker: 'Stub · the data', title: 'How fast it grows', chart: { type: 'bar', data: 'Year,Market (£bn),Our share (£m)\n2023,2.1,0\n2024,2.6,0.4\n2025,3.3,1.9\n2026,4.2,5.5\n2027,5.1,12', y: 'Size', zero: true } } },
  ]);
  autoLayoutDeck(d); return d;
}
function updateDeck() {
  const d = build('Project update', 'paper', [
    { k: 'a', t: 'title', key: true, next: 'b', c: { kicker: 'Week 12', title: 'Project update', sub: 'Where we are, what is next' } },
    { k: 'b', t: 'stat', key: true, next: 'c', det: [['h', 'Hours by work package']], c: { kicker: 'Status', title: 'Done so far', stat: '62%', statLabel: 'of planned hours complete' } },
    { k: 'c', t: 'bullets', next: 'd', det: [['r', 'Risk detail']], show: true, c: { kicker: 'Risks', title: 'Watching closely', body: 'Supplier lead times\nTest rig availability' } },
    { k: 'd', t: 'bullets', key: true, c: { kicker: 'Next', title: 'Next two weeks', body: 'Finish layout\nOrder prototypes\nBook EMC pre-scan' } },
    { k: 'r', t: 'compare', next: 'd', c: { kicker: 'Side quest', title: 'Risk detail', leftTitle: 'Impact', left: 'Two-week slip', rightTitle: 'Mitigation', right: 'Second source qualified' } },
    { k: 'h', t: 'chart', next: 'c', c: { kicker: 'Stub · the data', title: 'Hours by work package', chart: { type: 'bar', data: 'Package,Planned,Spent\nSchematic,120,118\nLayout,160,96\nFirmware,200,141\nTest rig,80,22\nDocs,40,12', y: 'Hours', unit: ' h', zero: true } } },
  ]);
  autoLayoutDeck(d); return d;
}
/* A teaching talk: a beginner route through the trunk and an expert detail path through arbitration. */
function lectureDeck() {
  const bus = { boxes: [B('t1', '', 'amber', 120, 534, 22, 44, { shape: 'term' }), B('bus', 'CAN bus · CANH / CANL', 'sky', 150, 550, 1300, 12, { shape: 'bar' }), B('t2', '', 'amber', 1458, 534, 22, 44, { shape: 'term' }),
    B('ecu', 'Engine ECU', 'blue', 200, 300, 220, 110), B('bms', 'Battery BMS', 'green', 520, 300, 220, 110), B('dash', 'Dashboard', 'violet', 840, 300, 220, 110), B('sens', 'Our sensor', 'pink', 1160, 300, 220, 110), B('obd', 'OBD-II port', 'slate', 690, 690, 220, 100)],
    links: ['ecu', 'bms', 'dash', 'sens', 'obd'].map(k => L(k, 'bus', '', 'sky', { arrow: false, net:'can-demo', signals:[{name:'CANH'},{name:'CANL'}] })) };
  const frame = { boxes: [['sof', 'SOF', 'slate', 1], ['id', 'Identifier', 'blue', 3.4], ['rtr', 'RTR', 'slate', 1], ['dlc', 'DLC', 'teal', 1.3], ['data', 'Data · 0–8 bytes', 'green', 4.2], ['crc', 'CRC', 'amber', 1.6], ['ack', 'ACK', 'violet', 1.2], ['eof', 'EOF', 'slate', 1.2]].reduce((a, [id, l, c, w]) => { const x = a.x; a.list.push(B(id, l, c, x, 420, w * 92, 120)); a.x += w * 92 + 12; return a; }, { x: 96, list: [] }).list, links: [] };
  const arb = { boxes: [B('n1', 'Node A · ID 0x120', 'blue', 120, 300, 300, 110), B('n2', 'Node B · ID 0x0F0', 'pink', 120, 560, 300, 110), B('bus', 'The bus: dominant 0 wins', 'sky', 560, 470, 900, 12, { shape: 'bar' })], links: [L('n1', 'bus', 'sends 1', 'blue'), L('n2', 'bus', 'sends 0', 'pink')] };
  const bits = 'Bit,Node A,Node B,Bus\n1,0,0,0\n2,0,0,0\n3,0,0,0\n4,1,0,0\n5,0,1,1\n6,0,1,1\n7,1,1,1\n8,0,0,0';
  const d = build('How a CAN bus works', 'ocean', [
    { k: 'a', t: 'title', key: true, next: 'ag', c: { kicker: 'Embedded systems 201', title: 'How a CAN bus works', sub: 'Two wires, many nodes, and nobody in charge', notes: 'Mixed room? Ask who has used CAN before. If most have, take the detail path at the frame slide.' } },
    { k: 'ag', t: 'agenda', next: 'big', c: { kicker: 'Today', title: 'The route' } },
    { k: 'big', t: 'diagram', key: true, next: 'diff', det: [['why', 'Why not a simple serial link?']], c: { kicker: 'The idea', title: 'One bus, every node listening', diagram: bus, notes: 'Press I, select an ECU, trace CANH and reveal its endpoints. Reset to choose another sender. Every node hears every message. Messages have IDs, not addresses.' } },
    { k: 'diff', t: 'bullets', next: 'frame', c: { kicker: 'Physical layer', title: 'Two wires that disagree on purpose', body: 'CANH rises while CANL falls: noise hits both and cancels\n120 Ω at each end stops reflections\nA dominant 0 always beats a recessive 1' } },
    { k: 'frame', t: 'diagram', key: true, next: 'arb1', det: [['deep1', 'Arbitration, bit by bit']], c: { kicker: 'Messages', title: 'A frame, end to end', diagram: frame, notes: 'Detail path: the expert version of the next slide.' } },
    { k: 'arb1', t: 'bullets', next: 'err', c: { kicker: 'Who talks first', title: 'Arbitration in one slide', body: 'Everyone may start at once\nEach node listens while it sends\nThe lowest ID keeps going; the others back off and retry' } },
    { k: 'err', t: 'bullets', key: true, next: 'load', c: { kicker: 'When it goes wrong', title: 'Errors are everyone’s problem', body: 'Any node can flag a bad frame\nThe sender retries automatically\nA node that keeps failing takes itself off the bus' } },
    { k: 'load', t: 'chart', next: 'qa', c: { kicker: 'In practice', title: 'How many messages fit?', chart: { type: 'bar', data: 'Bit rate,Frames per second (max),Typical load at 50%\n125 kbit/s,1050,525\n250 kbit/s,2100,1050\n500 kbit/s,4200,2100\n1 Mbit/s,8400,4200', y: 'Frames / s', zero: true } } },
    { k: 'qa', t: 'questions', next: 'end', det: [['term', 'Termination and reflections'], ['fd', 'CAN FD in a minute']], c: { kicker: 'Over to you', title: 'Questions?' } },
    { k: 'end', t: 'section', key: true, c: { kicker: '✓', title: 'Thanks', sub: 'Try it: two boards, two resistors, one evening' } },
    { k: 'why', t: 'compare', next: 'diff', c: { kicker: 'Stub', title: 'Why not a simple serial link?', leftTitle: 'UART', left: 'Two devices only\nNo arbitration\nNoisy over long wires', rightTitle: 'CAN', right: 'Dozens of nodes\nBuilt-in priority\nDifferential, made for engines' } },
    { k: 'deep1', t: 'diagram', next: 'deep2', c: { kicker: 'In depth', title: 'Two nodes start at once', diagram: arb } },
    { k: 'deep2', t: 'chart', next: 'deep3', c: { kicker: 'In depth', title: 'The bits as they happen', chart: { type: 'line', data: bits, y: 'Level (0 = dominant)', zero: true }, notes: 'Point at bit 4: A sends 1, the bus reads 0, so A stops. B carries on unharmed.' } },
    { k: 'deep3', t: 'stat', next: 'err', c: { kicker: 'In depth', title: 'Nothing is lost', stat: '0 bits', statLabel: 'wasted by the winner', sub: 'Arbitration is non-destructive: the highest-priority frame goes out as if it were alone.' } },
    { k: 'term', t: 'bullets', next: 'end', c: { kicker: 'Stub', title: 'Termination and reflections', body: '120 Ω at each physical end, nowhere else\nMeasure 60 Ω across CANH–CANL with power off\nKeep stubs short: under 0.3 m at 500 kbit/s' } },
    { k: 'fd', t: 'stat', next: 'end', c: { kicker: 'Stub', title: 'CAN FD in a minute', stat: '64 B', statLabel: 'per frame, at up to 5 Mbit/s in the data phase', sub: 'Same arbitration, faster and bigger payloads.' } },
  ]);
  autoLayoutDeck(d); return d;
}
/* Numbers first: charts on the trunk, breakdowns as stubs, and a detail path for the full plan. */
function qbrDeck() {
  const d = build('Q3 business review', 'mono', [
    { k: 'a', t: 'title', key: true, next: 'rev', c: { kicker: 'Quarterly review', title: 'Q3 business review', sub: 'Revenue, customers, and what we change next' } },
    { k: 'rev', t: 'stat', key: true, next: 'mrr', det: [['reg', 'Revenue by region']], c: { kicker: 'Headline', title: 'Revenue this quarter', stat: '£2.4 m', statLabel: 'up 18% on Q2', notes: 'Regions are a stub: only if someone asks.' } },
    { k: 'mrr', t: 'chart', key: true, next: 'churn', c: { kicker: 'Growth', title: 'Monthly recurring revenue', chart: { type: 'line', data: 'Month,MRR (£k),Target (£k)\nJan,610,600\nFeb,640,630\nMar,655,660\nApr,690,690\nMay,735,720\nJun,760,750\nJul,790,780\nAug,842,810\nSep,880,840', y: 'MRR', unit: 'k', zero: false } } },
    { k: 'churn', t: 'chart', next: 'ww', det: [['why', 'Why customers left']], c: { kicker: 'Retention', title: 'Customer churn', chart: { type: 'area', data: 'Month,Churn (%)\nJan,3.1\nFeb,2.9\nMar,3.4\nApr,2.6\nMay,2.4\nJun,2.2\nJul,2.5\nAug,1.9\nSep,1.7', y: 'Churn', unit: '%', zero: true } } },
    { k: 'ww', t: 'compare', next: 'next', det: [['plan1', 'The full plan']], c: { kicker: 'Lessons', title: 'What worked, what did not', leftTitle: 'Worked', left: 'Annual plans with onboarding\nPartner referrals\nThe new pricing page', rightTitle: 'Did not', right: 'Cold outbound\nThe free tier\nQuarter-end discounting', notes: 'The board may want the full plan: take the detail path, it replaces the next slide.' } },
    { k: 'next', t: 'bullets', key: true, next: 'dec', c: { kicker: 'Q4', title: 'Next quarter in brief', body: 'Hire two in customer success\nShip usage-based pricing\nDrop the free tier' } },
    { k: 'dec', t: 'questions', next: 'end', det: [['bud', 'Budget detail']], c: { kicker: 'Today', title: 'Decisions we need' } },
    { k: 'end', t: 'section', key: true, c: { kicker: '✓', title: 'Thank you' } },
    { k: 'reg', t: 'chart', next: 'mrr', c: { kicker: 'Stub · the data', title: 'Revenue by region', chart: { type: 'bar', data: 'Region,Q2 (£k),Q3 (£k)\nNorth,520,580\nSouth,610,700\nEurope,560,690\nUS,340,430', unit: 'k', zero: true } } },
    { k: 'why', t: 'bullets', next: 'ww', c: { kicker: 'Stub', title: 'Why customers left', body: 'Price on renewal (41%)\nMissing integrations (27%)\nOnboarding took too long (18%)\nOther (14%)' } },
    { k: 'plan1', t: 'bullets', next: 'plan2', c: { kicker: 'In depth · 1 of 3', title: 'People', body: 'Two customer-success hires in October\nOne solutions engineer for partners\nNo new sales hires until churn is under 1.5%' } },
    { k: 'plan2', t: 'chart', next: 'plan3', c: { kicker: 'In depth · 2 of 3', title: 'Pricing: what usage-based does', chart: { type: 'line', data: 'Seats,Per-seat (£),Usage-based (£)\n5,250,180\n10,500,320\n25,1250,700\n50,2500,1300\n100,5000,2400', x: 'Seats', y: 'Monthly bill', zero: true } } },
    { k: 'plan3', t: 'bullets', next: 'dec', c: { kicker: 'In depth · 3 of 3', title: 'Product', body: 'Salesforce and HubSpot integrations\nGuided onboarding in the app\nRetire the free tier by December' } },
    { k: 'bud', t: 'compare', next: 'end', c: { kicker: 'Stub', title: 'Budget detail', leftTitle: 'Asking for', left: '£180k people\n£40k tooling\n£25k events', rightTitle: 'Saving', right: '£60k outbound agency\n£30k free-tier hosting' } },
  ]);
  d.mapbg = 'contours'; autoLayoutDeck(d); return d;
}
/* A data story: findings on the trunk, the method in depth only if there is time. */
function researchDeck() {
  const days = Array.from({ length: 15 }, (_, i) => `${i},${Math.round(100 - i * 4.1)},${Math.round(100 - i * 5.3 - (i > 9 ? 6 : 0))},${Math.round(100 - i * 3.6)}`).join('\n');
  const temps = [[-8, 11], [-5, 13], [-2, 14], [0, 15], [3, 16.5], [6, 18], [8, 18.5], [11, 19.5], [14, 20], [17, 20.2], [20, 21], [23, 20.4], [27, 19], [31, 17.5], [2, 9.5], [12, 24]].map(([t, r]) => `${t},${r}`).join('\n');
  const rig = { boxes: [B('van', 'Test van', 'slate', 120, 380, 240, 120), B('node', 'Sensor node', 'pink', 480, 380, 240, 120), B('log', 'Reference logger', 'amber', 480, 640, 240, 110), B('cloud', 'Our server', 'sky', 860, 380, 240, 120), B('nb', 'Analysis notebook', 'violet', 1220, 380, 260, 120)],
    links: [L('van', 'node', 'CAN', 'violet'), L('van', 'log', 'Current clamp', 'amber', { style: 'dashed' }), L('node', 'cloud', 'Wi-Fi', 'sky'), L('cloud', 'nb', 'Daily export', 'violet'), L('log', 'nb', 'SD card', 'amber', { style: 'dashed' })] };
  const d = build('Field trial results', 'paper', [
    { k: 'a', t: 'title', key: true, next: 'q', c: { kicker: 'Research findings', title: 'Field trial results', sub: 'Three vans, two weeks, one question: does it last?' } },
    { k: 'q', t: 'bullets', next: 'm', det: [['m1', 'The method in depth']], c: { kicker: 'The question', title: 'What we set out to learn', body: 'Does a charge last a working fortnight?\nWhat does the cold do to it?\nWhich reports drain it most?', notes: 'Short on time: the brief method slide. With time: the detail path, which replaces it.' } },
    { k: 'm', t: 'bullets', next: 'bat', c: { kicker: 'Method in brief', title: 'How we measured', body: 'Three vans on normal routes for 14 days\nNode reports every 30 s; a reference logger alongside\nSame firmware build on all three' } },
    { k: 'bat', t: 'chart', key: true, next: 'temp', c: { kicker: 'Finding 1', title: 'Battery over two weeks', chart: { type: 'line', data: 'Day,Van A (%),Van B (%),Van C (%)\n' + days, x: 'Day', y: 'Charge left', unit: '%', zero: true }, notes: 'Van B drops faster after day 9: it moved to a night route. Hover to read the values.' } },
    { k: 'temp', t: 'chart', key: true, next: 'med', det: [['out', 'Two outliers explained']], c: { kicker: 'Finding 2', title: 'Cold costs days', chart: { type: 'scatter', data: 'Temperature (°C),Runtime (days)\n' + temps, x: 'Average temperature (°C)', y: 'Runtime', unit: ' d', zero: false } } },
    { k: 'med', t: 'stat', next: 'chg', c: { kicker: 'In one number', title: 'Median runtime', stat: '19 days', statLabel: 'on one charge, across all three vans' } },
    { k: 'chg', t: 'bullets', key: true, next: 'end', c: { kicker: 'So', title: 'What we change', body: 'Back off reporting below 0 °C\nBatch reports on night routes\nShip with the larger 3000 mAh cell' } },
    { k: 'end', t: 'section', key: true, c: { kicker: '?', title: 'Questions', sub: 'Data and notebook on the team drive' } },
    { k: 'm1', t: 'diagram', next: 'm2', c: { kicker: 'Method in depth · 1 of 2', title: 'The test rig', diagram: rig } },
    { k: 'm2', t: 'compare', next: 'bat', c: { kicker: 'Method in depth · 2 of 2', title: 'Controls and caveats', leftTitle: 'Controlled', left: 'Firmware build\nCell batch\nReport interval', rightTitle: 'Not controlled', right: 'Routes and weather\nDriver behaviour\nDepot Wi-Fi coverage' } },
    { k: 'out', t: 'bullets', next: 'med', c: { kicker: 'Stub', title: 'Two outliers explained', body: '2 °C, 9.5 days: a van parked out of Wi-Fi range, retrying all night\n12 °C, 24 days: a van off the road for four days' } },
  ]);
  d.mapbg = 'oldmap'; autoLayoutDeck(d); return d;
}
/* Onboarding led by the room: a questions hub with a stub for each topic. */
function onboardDeck() {
  const org = { boxes: [B('lead', 'Leadership', 'slate', 660, 260, 280, 100), B('prod', 'Product', 'violet', 140, 520, 240, 110), B('eng', 'Engineering', 'blue', 480, 520, 240, 110), B('ops', 'Operations', 'teal', 820, 520, 240, 110), B('sales', 'Sales & success', 'orange', 1160, 520, 260, 110), B('you', 'You', 'pink', 480, 730, 240, 90, { shape: 'pill' })],
    links: [L('lead', 'prod', '', 'slate', { arrow: false }), L('lead', 'eng', '', 'slate', { arrow: false }), L('lead', 'ops', '', 'slate', { arrow: false }), L('lead', 'sales', '', 'slate', { arrow: false }), L('you', 'eng', 'your team', 'pink')] };
  const ship = { boxes: [['idea', 'Idea', 'slate'], ['spec', 'One-page spec', 'violet'], ['build', 'Build', 'blue'], ['rev', 'Review', 'amber'], ['ship', 'Ship', 'green']].map(([id, l, c], i) => B(id, l, c, 110 + i * 290, 430, 220, 110)), links: [] };
  ship.links = ship.boxes.slice(1).map((b, i) => L(ship.boxes[i].id, b.id, '', 'slate'));
  const d = build('Welcome to the team', 'ember', [
    { k: 'a', t: 'title', key: true, next: 'ag', c: { kicker: 'Onboarding', title: 'Welcome to the team', sub: 'Your first week, and where to find things' } },
    { k: 'ag', t: 'agenda', next: 'org', c: { kicker: 'This hour', title: 'The plan' } },
    { k: 'org', t: 'diagram', key: true, next: 'wk', c: { kicker: 'Who is who', title: 'How we are organised', diagram: org } },
    { k: 'wk', t: 'bullets', key: true, next: 'hub', c: { kicker: 'Week one', title: 'Your first week', body: 'Day 1: laptop, accounts, lunch with your buddy\nDay 2–3: shadow a support shift\nDay 4: ship one small change\nDay 5: tell us what confused you' } },
    { k: 'hub', t: 'questions', key: true, next: 'rule', det: [['tools', 'Tools and accounts'], ['ship', 'How we ship'], ['pay', 'Pay, leave and benefits'], ['ask', 'Who to ask']], c: { kicker: 'Your choice', title: 'What would you like to know?', notes: 'Let the room pick. Each topic is a short stub that comes back here.' } },
    { k: 'rule', t: 'quote', next: 'end', c: { quote: 'Ask early. Nobody minds, and it saves everyone a week.', cite: 'The one rule' } },
    { k: 'end', t: 'section', key: true, c: { kicker: '👋', title: 'Welcome aboard' } },
    { k: 'tools', t: 'bullets', next: 'rule', c: { kicker: 'Stub', title: 'Tools and accounts', body: 'Chat, email and calendar: set up before you arrive\nCode and tickets: your buddy adds you on day 1\nThe handbook lives on the team drive' } },
    { k: 'ship', t: 'diagram', next: 'rule', c: { kicker: 'Stub', title: 'How we ship', diagram: ship } },
    { k: 'pay', t: 'compare', next: 'rule', c: { kicker: 'Stub', title: 'Pay, leave and benefits', leftTitle: 'Pay', left: 'Paid on the 25th\nExpenses monthly', rightTitle: 'Leave', right: '28 days plus bank holidays\nBook it in the HR app' } },
    { k: 'ask', t: 'bullets', next: 'rule', c: { kicker: 'Stub', title: 'Who to ask', body: 'Anything at all: your buddy\nAccess and laptops: IT channel\nPay and leave: People team' } },
  ]);
  d.mapbg = 'watercolour'; autoLayoutDeck(d); return d;
}
/* An introduction to the suite itself: what Linkboard and Side quest do today, and what comes next.
   Every slide type it uses is live, so presenting it is also the demo. */
function introDeck() {
  const eco = { boxes: [B('rel', 'Altium release', 'red', 70, 290, 240, 100, { sub: 'IPC-2581 + BOM' }), B('imp', 'KiCad · Mermaid', 'slate', 70, 470, 240, 100, { sub: 'netlists, flowcharts' }), B('lb', 'Linkboard', 'blue', 450, 340, 300, 180, { sub: 'diagrams that know their wiring' }),
      B('sq', 'Side quest', 'violet', 900, 340, 300, 180, { sub: 'talks that follow the questions' }), B('aud', 'Audience window', 'pink', 1320, 290, 220, 100), B('exp', 'HTML · PDF · PNG', 'teal', 1320, 470, 220, 100, { sub: 'self-contained files' }),
      B('srv', 'Shared server', 'amber', 680, 680, 280, 110, { sub: 'drafts · revisions · share links' })],
    links: [L('rel', 'lb', 'board overview', 'red'), L('imp', 'lb', 'import', 'slate'), L('lb', 'sq', 'linked', 'violet'), L('sq', 'aud', 'mirrors', 'pink'), L('sq', 'exp', 'export', 'teal'), L('lb', 'srv', '', 'amber', { arrow: false, style: 'dashed' }), L('sq', 'srv', '', 'amber', { arrow: false, style: 'dashed' })] };
  const node = { boxes: [B('pwr', '3V3 buck', 'orange', 80, 280, 210, 100), B('usb', 'USB-C', 'slate', 80, 470, 210, 100), B('imu', 'IMU', 'teal', 80, 660, 210, 100), B('lb', 'ESP32-S3', 'blue', 450, 440, 240, 150, { sub: 'Wi-Fi · BLE' }),
      B('can', 'CAN PHY', 'violet', 760, 280, 180, 100), B('bus', 'Vehicle CAN', 'violet', 700, 740, 260, 12, { shape: 'bar' })],
    links: [L('usb', 'pwr', '5 V', 'red'), L('pwr', 'lb', '3V3', 'orange'), L('imu', 'lb', 'I2C + INT', 'teal'), L('lb', 'can', 'TXD / RXD', 'violet'), L('can', 'bus', 'CANH / CANL', 'violet', { arrow: false })] };
  const board = { boxes: [B('j1', '24 V in', 'slate', 70, 270, 210, 100, { sub: 'J1 · fused, TVS' }), B('u1', 'eFuse TPS2660', 'red', 400, 270, 250, 100, { sub: 'Runs at 9.06–32.4 V' }), B('u2', 'Buck 24 → 5 V', 'orange', 770, 270, 250, 100, { sub: '2 A · 400 kHz' }),
      B('u3', 'LDO 5 → 3V3', 'orange', 1140, 270, 240, 100), B('mcu', 'STM32G4', 'blue', 640, 480, 300, 150, { sub: '16 MHz · measures 24 V' }), B('can', 'CAN FD', 'violet', 1140, 460, 240, 100, { sub: 'Terminated · Protected' }),
      B('drv', 'Gate driver', 'pink', 160, 480, 240, 100), B('imu', 'IMU', 'teal', 1140, 660, 240, 100), B('swd', 'Debug', 'slate', 160, 680, 240, 90)],
    links: [L('j1', 'u1', '24 V', 'red'), L('u1', 'u2', '24 V', 'red'), L('u2', 'u3', '5 V', 'orange'), L('mcu', 'can', 'CAN', 'violet'), L('mcu', 'drv', 'PWM ×6', 'pink'), L('mcu', 'imu', 'I2C', 'teal'), L('swd', 'mcu', 'SWD', 'slate')] };
  const map = { boxes: [['t1', 'Title'], ['t2', 'Overview'], ['t3', 'Design'], ['t4', 'Risks'], ['t5', 'Questions']].map(([id, l], i) => B(id, l, 'violet', 90 + i * 300, 320, 220, 100)).concat([
      B('s1', 'Stub: the data', 'teal', 330, 560, 220, 90, { shape: 'pill' }), B('a1', 'Detail path', 'amber', 690, 640, 220, 90, { shape: 'pill' }), B('a2', 'In depth · 2', 'amber', 990, 640, 220, 90, { shape: 'pill' }), B('s2', 'Stub: why not X?', 'teal', 1290, 560, 220, 90, { shape: 'pill' })]),
    links: [] };
  map.links = map.boxes.slice(1, 5).map((b, i) => L(map.boxes[i].id, b.id, '', 'violet'));
  map.links.push(L('t2', 's1', 'press 1', 'teal', { style: 'dashed' }), L('s1', 't3', 'back', 'teal', { style: 'dashed' }), L('t3', 'a1', 'instead', 'amber', { style: 'dashed' }), L('a1', 'a2', '', 'amber', { style: 'dashed' }), L('a2', 't5', 'rejoins', 'amber', { style: 'dashed' }), L('t5', 's2', '', 'teal', { style: 'dashed' }));
  const rtos = { boxes: [B('isr', 'CAN RX ISR', 'red', 70, 300, 230, 100, { sub: 'priority 5' }), B('q', 'rxQueue', 'amber', 480, 300, 220, 100, { sub: '16 × frame' }), B('ctl', 'ControlTask', 'blue', 880, 290, 250, 120, { sub: '1 kHz · 120 µs budget' }),
      B('mtx', 'motorMutex', 'slate', 880, 600, 250, 90), B('tel', 'TelemetryTask', 'violet', 1300, 290, 240, 120, { sub: '10 Hz' }), B('spec', 'Hand-off spec', 'teal', 1300, 590, 240, 110, { sub: 'checked against the code' })],
    links: [L('isr', 'q', 'send from ISR', 'red'), L('q', 'ctl', 'receive', 'amber'), L('ctl', 'mtx', 'take / give', 'slate', { style: 'dashed' }), L('ctl', 'tel', 'notify', 'blue'), L('tel', 'spec', '', 'teal', { style: 'dotted', arrow: false })] };
  const dragcan = { boxes: [B('box', 'Power box · logging whenever the system is powered', 'slate', 40, 240, 1010, 420, { shape: 'group' }), B('pc', 'Mini PC', 'amber', 690, 290, 330, 350, { shape: 'group' }),
      B('gw', 'CAN gateway', 'violet', 90, 380, 300, 130, { sub: 'unwraps requests · forwards all frames' }), B('mq', 'MQTT broker', 'amber', 720, 348, 270, 112, { sub: 'topics can/tx · can/rx' }),
      B('db', 'Message log', 'amber', 720, 500, 270, 125, { sub: 'records every message', lbShape: 'cylinder' }),
      B('bus', 'CAN FD bus', 'violet', 40, 690, 1010, 12, { shape: 'bar' }), B('sens', 'Sensor node', 'teal', 200, 785, 240, 66), B('mot', 'Other nodes', 'slate', 600, 785, 220, 66),
      B('op', 'Operator laptop', 'blue', 1150, 260, 410, 110, { sub: 'in control: sends requests' }), B('view', 'Viewer laptops', 'sky', 1150, 445, 410, 110, { sub: 'live sensor data, read only' }), B('hist', 'Any laptop, later', 'indigo', 1150, 630, 410, 110, { sub: 'logs from while it was away' })],
    links: [L('op', 'mq', '① request · ⑥ reply', 'blue', { arrow: false }), L('mq', 'gw', '② can/tx · ⑤ can/rx', 'amber', { arrow: false }), L('gw', 'bus', '③ length + Request', 'violet'), L('sens', 'bus', '④ length + Reading', 'teal'),
      L('mot', 'bus', '', 'slate', { arrow: false }), L('mq', 'db', '', 'amber'), L('mq', 'view', 'live data', 'sky'), L('db', 'hist', 'history', 'indigo')] };
  const runtime = 'Report interval,Runtime on one charge (days)\nAlways on,2\nEvery 10 s,6.5\nEvery 30 s,14\nEvery 5 min,41';
  const d = build('Introducing Linkboard and Side quest', 'midnight', [
    { k: 'a', t: 'title', key: true, next: 'ag', c: { kicker: 'An introduction', title: 'Linkboard + Side quest', sub: 'Diagrams that know their wiring, and talks that follow the questions', notes: 'This deck is itself a Side quest presentation: every slide type in it is live. Press G at any point to show the map.' } },
    { k: 'ag', t: 'agenda', next: 'eco', c: { kicker: 'Today', title: 'The route' } },
    { k: 'eco', t: 'diagram', key: true, next: 'lb0', det: [['q-build', 'How it is built']], c: { kicker: 'The big picture', title: 'Two apps, one model', diagram: eco, notes: 'Linkboard holds the engineering model. Side quest presents it. Both read and write the same diagrams, and both run as a single HTML file.\nPress 1 if anyone asks how it is built.' } },
    { k: 'lb0', t: 'section', key: true, next: 'lb1', c: { kicker: 'Part 1', title: 'Linkboard', sub: 'A block-diagram editor for engineers' } },
    { k: 'lb1', t: 'diagram-notes', next: 'lb2', det: [['q-route', 'How the routing works']], c: { kicker: 'Drawing', title: 'Boxes, buses and tidy lines', diagram: node, body: '16 shapes, nesting, collapsing containers\nTags carry signal bundles: I2C, CAN, power\nBus lines with taps, terminators and devices\nElbow routes that avoid boxes and each other', notes: 'The ESP32 morphs across from the Linkboard box on the last slide.' } },
    { k: 'lb2', t: 'bullets', next: 'alt', det: [['q-checks', 'What the checks catch']], c: { builds: true, kicker: 'Knowing the wiring', title: 'Signals, nets and checks', body: 'Fan a bundle out into one lane per signal, with directions (TX→RX)\nBreakouts split bundles; nets join everything electrically connected\nPin mapping and trace signal across connectors and branches\nRails and busy signals shown as flags instead of lines\nChecks flag shorted rails, undriven nets, address clashes, voltage mismatches' } },
    { k: 'alt', t: 'diagram', key: true, next: 'bud', det: [['f1', 'What gets folded away']], c: { kicker: 'New', title: 'A board overview from an Altium release', diagram: board, notes: 'Drop in the release ZIP: IPC-2581 and the BOM. 84 parts become 13 boxes.\nThe values on the boxes are worked out from the folded parts: the eFuse divider gives its operating range.\nPress 1 for what gets folded.' } },
    { k: 'bud', t: 'compare', next: 'rev', det: [['q-run', 'Battery runtime by report interval']], c: { kicker: 'Engineering budgets', title: 'Power, cost, mass and data', leftTitle: 'Budgets', left: 'Min / typical / max for every load\nBOM cost, mass and data rate roll-ups\nEvidence files attached to boxes\nBOM and netlist exports (CSV, JSON)', rightTitle: 'Power rails', right: 'Cascaded supplies and regulators\nSleep, startup, normal and peak profiles\nLine width by current or power\nBattery runtime per duty cycle' } },
    { k: 'rev', t: 'bullets', next: 'scale', c: { builds: true, kicker: 'Reviews', title: 'Revisions and change reviews', body: 'Named revisions with an author, a note and a release mark\nCompare any two: overlay, added, removed, modified\nTime machine scrubs through every snapshot\nQuestions, decisions and risks pinned to the drawing\nOne click turns a comparison into a review deck' } },
    { k: 'scale', t: 'bullets', next: 'sq0', c: { kicker: 'Big drawings, many people', title: 'Scale and teamwork', body: 'Minimap (M), find anything (Ctrl+K), drill into containers\nPerspectives: electrical, power, comms, mechanical, project\nReusable subsystems, variants and interface pinouts\nShared server with viewer, commenter and editor links\nExploded views and step-by-step event playback' } },
    { k: 'sq0', t: 'section', key: true, next: 'sq1', c: { kicker: 'Part 2', title: 'Side quest', sub: 'Presentations that are a map, not a line' } },
    { k: 'sq1', t: 'diagram', next: 'sq2', c: { kicker: 'The idea', title: 'A talk is a map', diagram: map, notes: 'The main path runs left to right. Stubs come back to the next slide; a detail path replaces slides and rejoins later.\nPress G now: this deck is laid out exactly like this.' } },
    { k: 'sq2', t: 'bullets', next: 'sig', det: [['q-keys', 'Keys while presenting']], c: { builds: true, kicker: 'On the day', title: 'Presenting', body: 'Presenter view with notes, timer and the side quests that still fit\nAudience window that mirrors charts, zooms and viewers\nFast travel: G rises to the map, pick any slide\nRehearse to time every slide, then export a handout\nWire it yourself: the room draws the connections, then Check' } },
    { k: 'sig', t: 'signal', next: 'fw', det: [['q-msg', 'Saved messages, decoded']], c: { kicker: 'Data viewers', title: 'CAN FD, decoded live', signal: { source: 'bytes', proto: 'can', rate: '500k / 2M', text: '0x210: 01 00\nfd brs 0x18FF50E5: 0D 08 DC 0B 10 DF 12 1D 00 00 26 42 20 01', marks: [], pbLen: 'prefix', pbType: 'MotorStatus', pbSchema: 'syntax = "proto3";\nmessage MotorStatus {\n  enum State { IDLE = 0; RUN = 1; FAULT = 2; }\n  uint32 rpm = 1;\n  sint32 current_ma = 2;\n  float temp_c = 3;\n  State state = 4;\n}' }, notes: 'Real bit timing: stuffing, CRC, the faster data phase after BRS.\nThe first payload byte is the message length; the rest decodes against the .proto. Hover the message row.\nThe same viewer reads logic-analyser captures, I2C, UART, SPI and analogue.' } },
    { k: 'fw', t: 'firmware', next: 'link', c: { kicker: 'Data viewers', title: 'Where the flash and RAM go', notes: 'Reads a GNU .map, Zephyr rom_report.json or bloaty CSV, and compares two builds module by module.' } },
    { k: 'link', t: 'bullets', next: 'nx0', c: { kicker: 'Better together', title: 'Linked to Linkboard', body: 'Diagrams stay linked: save in Linkboard, the slide updates\nClick a box while presenting to open its PCB, STEP model or capture\nGenerate a deck from a subsystem, an event sequence or open review items\nCopy and paste boxes between the two apps\nPDF, STEP and Altium release documents, before/after wipes, video' } },
    { k: 'nx0', t: 'section', key: true, next: 'nx1', c: { kicker: 'Part 3', title: 'What comes next' } },
    { k: 'nx1', t: 'bullets', next: 'qa', det: [['q-rtos', 'FreeRTOS thread maps'], ['q-can', 'DragCAN request round trip']], show: true, c: { builds: true, kicker: 'Roadmap', title: 'Coming up', body: 'FreeRTOS maps: tasks, queues and ISRs, as a spec for firmware agents\nDragCAN: protobuf over MQTT and CAN, every message logged in the box\nAltium: pin names, current-limit formulas, release-to-release diffs\nCable Builder: live connector and harness presets\nPostgreSQL behind the shared server', notes: 'The chips at the bottom are the two directions with mock-ups: take one if the room is interested.' } },
    { k: 'qa', t: 'questions', next: 'end', det: [['q-try', 'Try it yourself'], ['q-build', 'How it is built']], c: { kicker: 'Over to you', title: 'Questions?' } },
    { k: 'end', t: 'section', c: { kicker: '✓', title: 'Thank you', sub: 'Linkboard at :4200 · Side quest at :4200/sidequest/' } },
    { k: 'q-build', t: 'bullets', next: 'lb0', c: { kicker: 'Stub', title: 'How it is built', body: 'Vanilla JavaScript, no framework, no build server\nbuild.py inlines everything into one HTML file per app\nWorks offline; exports are self-contained\nPlaywright regression suite runs on every push' } },
    { k: 'q-route', t: 'bullets', next: 'lb2', c: { kicker: 'Stub', title: 'How the routing works', body: 'Exit sides chosen by trying each one\nA repair pass removes crossings; shared corridors keep lane order\nLabels slide along their route when covered\nRouting channels attract lines; keep-outs block them\nHand-dragged runs are kept exactly' } },
    { k: 'q-checks', t: 'compare', next: 'alt', c: { kicker: 'Stub', title: 'What the checks catch', leftTitle: 'Connections', left: 'Wrong family (CAN into I2C)\nVoltage and logic-level mismatches\nTwo supplies on one rail\nI2C address clashes, missing CAN termination', rightTitle: 'Nets and signals', right: 'TX wired to TX\nA net nothing drives\n5 V joined to GND\nA rail that nothing makes' } },
    { k: 'f1', t: 'bullets', next: 'f2', c: { kicker: 'Stub · 1 of 2', title: 'What gets folded away', body: 'Decoupling caps, pull-ups and test points\nRC filters, with the corner frequency on the box\nThreshold dividers, worked out into volts\nESD and TVS diodes, crystals, LEDs, terminations\nParts marked not fitted in the BOM' } },
    { k: 'f2', t: 'stat', next: 'bud', c: { kicker: 'Stub · 2 of 2', title: 'On the example board', stat: '84 → 13', statLabel: 'parts in the release → boxes on the overview', sub: 'Re-importing a newer release keeps your layout, names and flag-or-line choices.' } },
    { k: 'q-run', t: 'chart', next: 'rev', c: { kicker: 'Stub · the data', title: 'Battery runtime by report interval', chart: { type: 'bar', data: runtime, y: 'Runtime', unit: ' d', zero: true }, notes: 'Illustrative numbers: Linkboard works these out from the operating profiles and the battery capacity.' } },
    { k: 'q-keys', t: 'compare', next: 'sig', c: { kicker: 'Stub', title: 'Keys while presenting', leftTitle: 'Moving', left: '→ / Space: next, ← back\n1, 2, 3: take a side quest\nG: fast travel to the map\nK: key-point ring\n/: find a slide', rightTitle: 'Showing', right: 'I: explore the diagram\nP: presenter panel\nB: black screen\nH: pause the timer\nF: full screen' } },
    { k: 'q-msg', t: 'proto', next: 'fw', c: { kicker: 'Stub', title: 'Saved messages, decoded', notes: 'Protobuf data decoded against its .proto, searchable. Also fed live from a CANable over WebSerial, or MQTT over WebSocket.' } },
    { k: 'q-rtos', t: 'diagram', next: 'qa', c: { kicker: 'Mock-up', title: 'FreeRTOS thread maps', diagram: rtos, notes: 'Planned: ISRs, tasks, queues and mutexes with time budgets, and a hand-off spec for the agent writing the firmware.' } },
    { k: 'q-can', t: 'diagram', next: 'qa', c: { kicker: 'Mock-up', title: 'DragCAN: the system and one request', diagram: dragcan, notes: 'The broker and its message log run on a mini PC inside the power box, so whenever the system is powered every message is recorded, with or without a laptop connected.\n① The operator laptop encodes the protobuf Request that triggers a measurement, wraps it with the node’s CAN address in a SendCan message and publishes it to can/tx.\n② The gateway is subscribed to can/tx: it decodes the wrapper and sees a request to send a CAN message.\n③ It sends the Request as the CAN payload, prefixed with its length.\n④ The sensor node decodes it, takes the measurement, and replies with a length-prefixed protobuf Reading.\n⑤ The gateway forwards every frame on the bus to can/rx.\n⑥ The operator laptop decodes the Reading and shows the value.\nAny number of laptops can connect at once: one in control, others watching live data, or reading the log for periods they were not connected.' } },
    { k: 'q-try', t: 'bullets', next: 'end', c: { kicker: 'Stub', title: 'Try it yourself', body: 'Linkboard: New → Board overview example\nLinkboard: New → Follow the event\nSide quest: Presentations → any example\nSide quest: Presentations → PDR, CDR, TRR or ECO template' } },
  ]);
  d.mapbg = 'circuit'; autoLayoutDeck(d); return d;
}
/* The examples. They are built from code each time, so editing one never changes it: the first
   edit makes your own copy. */
function decisionDemo(){
  const d=exampleDecisionDrawing(), graph=lbToDiagram(d,'diagram');
  const demo=build('Project approval · live decisions','paper',[
    {k:'start',t:'diagram',key:true,next:'ready',det:[['review','Review requirements']],c:{
      title:'Can we approve this project?',kicker:'Live decision · change the cost or lead time',
      diagram:graph,notes:'Try a cost above £10,000, a lead time over 21 days, or a supply outside 22–26 V. Select Why? to show the inputs behind the recommendation.'}},
    {k:'ready',t:'section',c:{title:'Ready to proceed',sub:'Record the agreed cost, lead time and supply requirements.'}},
    {k:'review',t:'diagram',next:'ready',c:{title:'Review requirements',kicker:'Adjust the inputs to meet all four conditions',
      diagram:structuredClone(graph),notes:'The project values have carried over. Correct the issue or select Reset to restore the defaults.'}}
  ]);
  const rule={graph:d.id,node:d.decision,mode:'restrict',when:true};
  demo.scenes[0].decision=rule;
  demo.scenes[0].detours[0].decision={...rule,mode:'recommend',when:false};
  demo.scenes[2].decision={...rule};
  demo.mapmoves='off';autoLayoutDeck(demo);return demo;
}
/* Dice, a bell curve that forms while you watch, and a plain random number. */
const logicDrawing=(title,list,wires)=>{
    const boxes=[],nodes=[],id={};
    for(const [k,name,op,x,y,extra={},w=0,h=0,color=''] of list){
      const n=logicBox(name,{...blockConfig(op),...extra},0,0),box={id:n.id,label:name,color:color||n.color,shape:'rounded',w:250,h:112,x,y};
      sizeSum(box,null,op,true);Object.assign(box,{x,y,...(w?{w,h}:{})});id[k]=n.id;boxes.push(box);nodes.push({id:n.id,name,logic:n.logic});
    }
    const links=wires.map(([a,b,role])=>({from:id[a],to:id[b],...(role?{role}:{})}));
    return {boxes,links:links.map(l=>({...logicWire(l.from,l.to),color:'slate',arrow:true,label:'',...(l.role?{logicRole:l.role}:{})})),logic:{id:uid('model'),title,nodes,links,scenarios:[]}};
  };
/* Values shared by the whole talk: a price worked out as the room answers. */
function quoteDemo(){
  const V=(name,kind,value,more={})=>({id:'v-'+name.toLowerCase().replace(/ /g,'-'),name,kind,value,...more}),opt=(...list)=>list.map((text,i)=>({id:'o'+i,text}));
  const plans=opt('Basic','Standard','Full');
  const values=[V('Client','text','Northgate Storage'),V('Sites','number',4,{min:1,max:20,step:1}),V('Sensors per site','number',12,{min:2,max:40,step:1}),V('Support plan','choice','Standard',{options:plans}),V('Fast delivery','yesno',false),V('Budget','number',10000,{min:2000,max:60000,step:500,unit:'£'}),
    V('Price','number',0),V('Equipment cost','number',0),V('Support cost','number',0),V('Delivery cost','number',0),V('All sensors','number',0),V('Within budget','yesno',false)];
  const to=n=>({shared:'v-'+n.toLowerCase().replace(/ /g,'-')});
  const works=logicDrawing('Price workings',[
    ['n','Sensors per site','slider',70,225,{min:2,max:40,step:1,value:12,...to('Sensors per site')},260,112],['s','Sites','slider',70,385,{min:1,max:20,step:1,value:4,...to('Sites')},260,112],['p','Support plan','choice',70,545,{options:plans.map((o,i)=>({...o,value:[0,540,1320][i]})),value:'o1',...to('Support plan')},260,112],['f','Fast delivery','switch',70,705,{value:false,...to('Fast delivery')},260,112],
    ['q','All sensors','mul',450,235,{...to('All sensors')},200,96],['fee','Fast delivery fee','number',450,755,{min:0,max:5000,step:50,value:1500,unit:'£'},230,100],
    ['e','Equipment','scale',780,225,{factor:85,offset:0,unit:'£',...to('Equipment cost')},280,112],['su','Support for a year','mul',780,430,{unit:'£',...to('Support cost')},280,112],['d','Delivery','mul',780,640,{unit:'£',...to('Delivery cost')},280,112],
    ['t','Price','add',1130,425,{unit:'£',...to('Price')},180,120],['b','Budget','slider',1270,700,{min:2000,max:60000,step:500,value:10000,unit:'£',...to('Budget')},260,112],['w','Within budget','compare',1370,430,{test:'≤',...to('Within budget')},160,112]],
    [['n','q'],['s','q'],['q','e'],['s','su'],['p','su'],['f','d'],['fee','d'],['e','t'],['su','t'],['d','t'],['t','w'],['b','w']]);
  const demo=build('A quote that updates as you talk','midnight',[
    {k:'title',t:'title',key:true,next:'ask',c:{kicker:'Proposal',title:'Monitoring for {Client}',sub:'{Sites} sites, {Sensors per site} sensors at each',notes:'The client, the number of sites and everything else come from the next slide. Change them there and every slide follows.'}},
    {k:'ask',t:'values',key:true,next:'price',c:{kicker:'Your requirements',title:'What do you need?',values:['Client','Sites','Sensors per site','Support plan','Fast delivery','Budget','Price'].map(n=>to(n).shared),notes:'Fill this in with the client. The price at the bottom is worked out as you go. Anything you change stays changed until it is changed again or reset.'}},
    {k:'price',t:'stat',key:true,next:'split',c:{kicker:'First year',title:'Your price',stat:'{Price}',statLabel:'for {All sensors} sensors across {Sites} sites',sub:'Includes {Support plan} support for a year.',notes:'Next goes to the breakdown when the price is within {Budget}, and to ways of bringing it down when it is not. The workings are on a hidden slide; Next brings you back here.'}},
    {k:'split',t:'chart',next:'sum',c:{kicker:'First year',title:'Where the {Price} goes',chart:{type:'bar',data:'Part,Cost\nEquipment,{Equipment cost}\nSupport,{Support cost}\nDelivery,{Delivery cost}',x:'',y:'Cost',unit:'',zero:true}}},
    {k:'sum',t:'compare',key:true,c:{kicker:'In short',title:'Next steps for {Client}',leftTitle:'What you get',left:'{All sensors} sensors, fitted and set up\n{Sites} sites on one screen\n{Support plan} support',rightTitle:'What it costs',right:'{Price} for the first year\nYour budget: {Budget}\nFast delivery: {Fast delivery}',notes:'Finished? Reset to defaults clears this client’s answers before the next call.'}},
    {k:'over',t:'bullets',next:'split',c:{kicker:'{Price} against a budget of {Budget}',title:'Ways to bring the price down',body:'Basic support answers within two working days\nStandard delivery takes three weeks\nEight sensors cover most sites',notes:'Each button changes one value. Watch the price at the top.'}},
    {k:'works',t:'diagram',c:{kicker:'Hidden slide',title:'How the price is worked out',diagram:works}},
  ]);
  const at=t=>demo.scenes.find(s=>s.c.title===t),price=at('Your price'),over=at('Ways to bring the price down'),hid=at('How the price is worked out'),sum=at('Next steps for {Client}');
  demo.values=values;hid.hidden=true;hid.next=price.next;
  price.route={graph:'values',node:to('Within budget').shared,to:{off:over.id}};
  price.buttons=[{do:'go',go:hid.id,label:'Show the workings'},{do:'go',go:at('What do you need?').id,label:'Change something'}];
  over.buttons=[{do:'set',value:to('Support plan').shared,to:'Basic',label:'Basic support'},{do:'set',value:to('Fast delivery').shared,to:false,label:'Standard delivery'},{do:'set',value:to('Sensors per site').shared,to:8,label:'Eight sensors a site'}];
  sum.buttons=[{do:'reset'}];
  demo.mapmoves='off';autoLayoutDeck(demo);return demo;
}
/* The same feature for something unrelated: answers choose how the talk ends. */
function quizDemo(){
  const rows=(...list)=>list.map((text,i)=>({id:'a'+i,text})),Q=[['Question 1','Which ocean is the largest?',rows('Atlantic','Indian','Pacific'),2],['Question 2','How deep is the deepest point, roughly?',rows('4 km','11 km','25 km'),1],['Question 3','Which of these is a mammal?',rows('Whale shark','Dolphin','Tuna'),1]];
  const id=i=>'v-q'+i;
  const values=[...Q.map(([name,,all],i)=>({id:id(i),name,kind:'choice',value:all[0].text,options:all})),{id:'v-score',name:'Score',kind:'number',value:0},{id:'v-level',name:'Level',kind:'text',value:''}];
  const marks=logicDrawing('Marking',[...Q.map(([name,,all,right],i)=>['q'+i,name,'choice',90,235+i*200,{options:all.map((o,k)=>({...o,value:+(k===right)})),value:all[0].id,shared:id(i)},320,130]),['s','Score','add',560,455,{shared:'v-score'}],['l','Level','ranges',820,330,{bands:[{id:'low',test:'≤',limit:1,to:0,text:'Beginner'},{id:'mid',test:'≤',limit:2,to:1,text:'Nearly there'}],other:2,otherText:'Expert',shared:'v-level'},480,320]],[['q0','s'],['q1','s'],['q2','s'],['s','l','value']]);
  const demo=build('A quiz that adapts to the answers','ocean',[
    {k:'title',t:'title',key:true,next:'q0',c:{kicker:'Three questions',title:'How well do you know the sea?',sub:'The last slide depends on your answers'}},
    ...Q.map(([name,ask],i)=>({k:'q'+i,t:'values',key:true,next:i<2?'q'+(i+1):'mid',c:{kicker:name+' of 3',title:ask,values:[id(i)]}})),
    {k:'mid',t:'stat',next:'end',c:{kicker:'{Level}',title:'Nearly there',stat:'{Score} of 3',statLabel:'One more read of the basics and you have it',sub:'The Pacific is the largest ocean, the deepest point is about 11 km down, and dolphins are mammals.'}},
    {k:'end',t:'section',key:true,c:{kicker:'✓',title:'Thanks for playing',sub:'{Score} right out of 3'}},
    {k:'low',t:'bullets',next:'end',c:{kicker:'{Level} · {Score} of 3',title:'Start with the basics',body:'The Pacific is larger than all the land on Earth together\nThe deepest point is about 11 km down\nDolphins breathe air, so they are mammals'}},
    {k:'top',t:'quote',next:'end',c:{quote:'{Score} out of 3. You could be giving this talk.',cite:'{Level}'}},
    {k:'marks',t:'diagram',c:{kicker:'Hidden slide',title:'How the answers are marked',diagram:marks}},
  ]);
  const at=k=>demo.scenes[['title','q0','q1','q2','mid','end','low','top','marks'].indexOf(k)];
  demo.values=values;at('marks').hidden=true;at('marks').next=at('end').id;
  at('q2').route={graph:'values',node:'v-level',to:{low:at('low').id,mid:at('mid').id,else:at('top').id}};
  at('end').buttons=[{do:'reset',label:'Start again',go:at('title').id}];
  demo.mapmoves='off';autoLayoutDeck(demo);return demo;
}
function chanceDemo(){
  const draw=logicDrawing;
  const demo=build('Chance: dice and bell curves','midnight',[
    {k:'dice',t:'diagram',key:true,next:'bell',c:{title:'Why seven comes up most',kicker:'Click a dice, or start the timer',
      diagram:draw('Two dice',[['t','Roll them','pulse',70,440,{rate:4}],['a','Red dice','dice',420,240,{},190,220,'red'],['b','Blue dice','dice',420,570,{},190,220,'blue'],['s','Total','add',720,475],['g','How often each total comes up','histogram',890,320,{curve:false},640,390]],[['t','a'],['t','b'],['a','s'],['b','s'],['s','g']]),
      notes:'Click each dice once to show a single result. Then press Start and let the graph fill. Change the timer to 50 per second in Details to get there faster.'}},
    {k:'bell',t:'diagram',key:true,next:'any',c:{title:'From noise to a bell curve',kicker:'Start the timer, then move the mean or the spread',
      diagram:draw('Bell curve',[['m','Mean','slider',70,225,{min:20,max:80,step:1,value:50},270,125],['d','Standard deviation','slider',70,395,{min:2,max:20,step:1,value:10},270,125],['t','Sample','pulse',70,590,{rate:50},270,155],['n','One sample','normal',440,395,{mean:50,sd:10,step:.1},300,190],['g','All samples','histogram',840,270,{},690,450]],[['m','n','mean'],['d','n','sd'],['t','n'],['n','g']]),
      notes:'Early on the bars are ragged. By a few thousand samples they sit on the curve. Moving a slider starts the graph again.'}},
    {k:'any',t:'diagram',next:'crit',c:{title:'Any number in a range',kicker:'0 to 100 in steps of 0.25',
      diagram:draw('Random number',[['t','Every half second','pulse',70,590,{rate:2},270,155],['r','Random number','random',70,300,{min:0,max:100,step:.25},300,190],['g','The last 200','plot',480,230,{},1050,560]],[['t','r'],['r','g']])}},
    {k:'crit',t:'diagram',next:'band',c:{title:'A high roll doubles the score',kicker:'Roll both dice. 19 or more counts double',
      diagram:draw('High roll',[['a','D20','dice',90,240,{sides:20},210,240,'violet'],['b','Score','dice',90,560,{},210,240,'red'],['r','Multiplier','ranges',430,270,{bands:[{id:'low',test:'<',limit:19,to:1}],other:2},400,230],['m','Doubled or not','mul',980,480],['g','Total','display',1270,480]],[['a','r','value'],['r','m'],['b','m'],['m','g']]),
      notes:'The Ranges box reads from the top. Below 19 gives 1, anything else gives 2, and the score is multiplied by that.'}},
    {k:'band',t:'diagram',next:'attack',c:{title:'Which range is it in?',kicker:'Move either slider',
      diagram:draw('Ranges',[['v','Reading','slider',90,290,{min:0,max:100,step:1,value:45},300,130],['s','Low limit','slider',90,540,{min:0,max:70,step:1,value:30},300,130],['r','Range','ranges',560,310,{bands:[{id:'low',test:'<',limit:30,to:0},{id:'mid',test:'≤',limit:70,to:1}],other:2},460,330],['g','Result','display',1190,420]],[['v','r','value'],['s','r','limit-low'],['r','g']]),
      notes:'Each wire ends at the row it supplies, and the row says where its limit comes from.'}},
    {k:'attack',t:'diagram',key:true,c:{title:'Does the attack hit?',kicker:'Press Roll, then move the armour class',
      diagram:draw('Attack roll',[['b','Roll','button',60,250,{},210,110],['a','D20','dice',60,560,{sides:20},210,230,'violet'],['c','AC','slider',370,240,{min:5,max:25,step:1,value:12},270,125],['r','Attack','ranges',500,455,{bands:[{id:'miss',test:'<',limit:12,to:0,text:'Miss'},{id:'hit',test:'≤',limit:19,to:1,text:'Hit'}],other:2,otherText:'Critical'},460,300],['w','Outcome','label',1040,680,{},300,120],['d','Damage dice','dice',995,225,{sides:6,count:3,bonus:2},300,190,'red'],['m','Damage × outcome','mul',1040,470,{},210,120],['g','Damage','display',1310,470,{},220,120]],[['b','a'],['b','d'],['a','r','value'],['c','r','limit-miss'],['r','w'],['r','m'],['d','m'],['m','g']]),
      notes:'Below the armour class misses, 20 is critical, anything between hits. The percentages settle as you keep rolling, and start again when the armour class moves. ⋯ then Values on wires shows what each connection carries.'}}
  ]);
  demo.mapmoves='off';autoLayoutDeck(demo);return demo;
}
const DEMOS = [
  { key: 'intro', make: introDeck, blurb: 'An introduction to Linkboard and Side quest, presented in Side quest: every feature area, a live CAN FD decode and firmware map, and the roadmap with mock-ups as side quests.', tags: ['Introduction', 'Data viewers', 'Roadmap'] },
  { key: 'engineering', make: () => motorReview(), blurb: 'A design review where everything is connected: a test replayed up to the moment it tripped, a command against its deadline, a formula with sliders, a trade study, a parts list in 3D, and requirements that check themselves.', tags: ['Engineering', 'Live values', '3D'] },
  { key: 'decisions', make: decisionDemo, blurb: 'Change cost, delivery time and supply voltage. See which route is recommended and why.', tags: ['Live logic', 'Decisions', 'Scenarios'] },
  { key: 'quote', make: quoteDemo, blurb: 'Fill in a client’s needs once and every slide follows: the title, the price, the chart, and which slide comes next. With a reset button and a hidden slide for the workings.', tags: ['Shared values', 'Hidden slide', 'Live text'] },
  { key: 'quiz', make: quizDemo, blurb: 'Three questions with answers to tap. The score is worked out on a hidden slide and picks how the talk ends.', tags: ['Shared values', 'Quiz', 'Chosen slide'] },
  { key: 'chance', make: chanceDemo, blurb: 'Roll two dice, watch a bell curve form from single samples, and trace a random number. Timers, dice and graphs you can start and change.', tags: ['Live logic', 'Dice', 'Graphs'] },
  { key: 'review', make: sampleDeck, blurb: 'An engineering design review. Diagrams that morph from slide to slide, a detail path that replaces the power slide, stubs with a live chart.', tags: ['Diagrams', 'Detail path', 'Chart'] },
  { key: 'lecture', make: lectureDeck, blurb: 'A teaching talk with a beginner route and an expert detail path through arbitration, plus stubs for the questions people always ask.', tags: ['Teaching', 'Detail path', 'Chart'] },
  { key: 'qbr', make: qbrDeck, blurb: 'A quarterly review that leads with numbers: interactive charts on the main path, breakdowns as stubs, and the full plan as a detail path.', tags: ['Charts', 'Stubs', 'Business'] },
  { key: 'research', make: researchDeck, blurb: 'A data story: findings first, the method in brief or in depth depending on time, outliers explained only if asked.', tags: ['Data story', 'Scatter', 'Detail path'] },
  { key: 'onboard', make: onboardDeck, blurb: 'An onboarding hour led by the room: a questions hub with a short stub for each topic.', tags: ['Questions hub', 'Stubs'] },
  { key: 'pitch', make: pitchDeck, blurb: 'A short investor pitch with the detail investors ask for (how it works, unit economics, growth) waiting in stubs.', tags: ['Pitch', 'Stubs', 'Chart'] },
  { key: 'update', make: updateDeck, blurb: 'A five-minute project update with risk detail and hours by work package one click away.', tags: ['Update', 'Stubs'] },
];
function demoDeck(key) {
  const m = DEMOS.find(x => x.key === key) || DEMOS[0], d = m.make();
  d.id = 'demo-' + m.key; d.demo = m.key; d.seed = 'demo-' + m.key; return d;
}
function blankDeck() { const d = build('Untitled presentation', 'midnight', [{ k: 'a', t: 'title', key: true, c: { title: 'Untitled presentation', sub: 'Subtitle' } }]); if (companyTemplate()?.forNew !== false) applyCompanyTemplate(d); return d; }
function autoLayoutDeck(d, snake) { const keep = deck, keepA = A; deck = d; A = null; try { autoLayout(snake); } finally { deck = keep; A = d === keep ? null : keepA; VAL.index = null; } } /* the open one may be on show */
function normalize(d) {
  migrate(d, 'deck');
  d.scenes = (d.scenes || []).map(s => ({ ...blankScene(s.template), ...s, c: { ...blankScene().c, ...(s.c || {}), diagram: { boxes: [], links: [], ...(s.c?.diagram || {}) } }, detours: s.detours || [] }));
  for(const {c:{diagram}} of d.scenes)if(diagram.logic){
    const sums=new Set(diagram.logic.nodes.filter(n=>n.logic.op==='add').map(n=>n.id));
    for(const b of diagram.boxes)if(sums.has(b.id)&&b.w===250&&b.h===112&&!b.beforeSum)sizeSum(b,null,'add',true);
  }
  cleanKinds(d); for (const s of d.scenes) chartToPlot(d, s); tidyData(d);
  if (!S2(d, d.start)) d.start = d.scenes[0]?.id;
  { /* older decks: a side quest that comes back to the very next slide is a stub, one that comes back further on is a detail path */
    const byId = new Map(d.scenes.map(x => [x.id, x])), T = [], seen = new Set(); let x = byId.get(d.start);
    while (x && !seen.has(x.id)) { T.push(x); seen.add(x.id); x = byId.get(x.next); }
    const ti = new Map(T.map((y, i) => [y.id, i]));
    for (const b of T) for (const dt of b.detours) { if (dt.kind) continue; let y = byId.get(dt.to); const sn = new Set(); while (y && !ti.has(y.id) && !sn.has(y.id)) { sn.add(y.id); y = byId.get(y.next); } dt.kind = y && ti.has(y.id) && ti.get(y.id) > ti.get(b.id) + 1 ? 'alt' : 'stub'; }
    for (const s2 of d.scenes) for (const dt of s2.detours) dt.kind = dt.kind || 'stub';
  }
  d.theme = d.theme || 'midnight';
  d.signposts = d.signposts || 'badges';      // badges | subtle | off
  d.interactive = d.interactive || 'key';     // off | key (press I) | on
  d.mapmoves = d.mapmoves || 'quests';        // the map in transitions: off | quests | all
  d.mapbg = BG_RENAMED[d.mapbg] || d.mapbg || 'islands';   // see BGS, or image
  if (d.mapbg === 'image' && !d.mapimg || d.mapbg !== 'image' && !BGS.some(([v]) => v === d.mapbg)) d.mapbg = 'islands';
  if (oldRow(d)) autoLayoutDeck(d);
  return d;
}
const S2 = (d, id) => d.scenes.find(s => s.id === id);
