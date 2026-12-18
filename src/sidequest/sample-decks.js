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
/* The examples. They are built from code each time, so editing one never changes it: the first
   edit makes your own copy. */
const DEMOS = [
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
function autoLayoutDeck(d) { const keep = deck; deck = d; A = null; autoLayout(); deck = keep; A = null; }
function normalize(d) {
  migrate(d, 'deck');
  d.scenes = (d.scenes || []).map(s => ({ ...blankScene(s.template), ...s, c: { ...blankScene().c, ...(s.c || {}), diagram: { boxes: [], links: [], ...(s.c?.diagram || {}) } }, detours: s.detours || [] }));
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
  return d;
}
const S2 = (d, id) => d.scenes.find(s => s.id === id);
