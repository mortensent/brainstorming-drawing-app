/* ------------------------------------------------------------------ examples */
function builder(title, desc) {
  const d = { id: uid('d'), title, desc, nodes: [], edges: [], tags: [] }, keys = new Map();
  const prev = doc; doc = d;
  const api = {
    N(key, name, shape, color, x, y, w, h, parent, extra = {}) {
      const n = { id: uid('n'), name, shape, color, x, y, w, h, parent: parent ? keys.get(parent) : null, props: (extra.props || []), notes: extra.notes || '', ...extra,
        ports: (extra.ports || []).map(([pn, type, dir = 'bidir', more = {}]) => ({ id: slugId(pn), name: pn, type, dir, ...more })) };
      n.props = extra.props || []; keys.set(key, n.id); d.nodes.push(n); return api;
    },
    E(a, b, tpl, extra = {}) {
      const e = { id: uid('e'), from: keys.get(a), to: keys.get(b), label: '', note: '', ...extra, taps: (extra.taps || []).map(k => ({ node: keys.get(k), side: null, label: '' })), tag: null, style: 'solid', arrow: 'end' };
      applyTag(e, tpl ? ensureTagFromTemplate(tpl) : null);
      if (extra.style) e.style = extra.style; if (extra.arrow) e.arrow = extra.arrow;
      d.edges.push(e); return api;
    },
    done() { doc = prev; return d; },
  };
  return api;
}
function blankDoc() { return { id: uid('d'), title: 'Untitled diagram', desc: '', nodes: [], edges: [], tags: [] }; }
function examplePCB() {
  return builder('Sensor Node PCB', 'Key components on the board and how they connect. Click a name on a line to see the individual signals.')
    .N('pcb', 'Sensor Node PCB', 'rect', 'green', 40, 40, 960, 680, null, { props: [['Layers', '4'], ['Size', '60 × 40 mm']] })
    .N('pwr', 'Power', 'rounded', 'red', 70, 80, 720, 150, 'pcb')
    .N('usb', 'USB-C Receptacle', 'connector', 'slate', 90, 130, 150, 60, 'pwr', { props: [['Part', 'GCT USB4105']], ports: [['VBUS', 'pwr-5v', 'out', { volts: '5' }], ['Data', 'com-usb']] })
    .N('chg', 'Li-ion Charger', 'chip', 'red', 340, 130, 160, 60, 'pwr', { props: [['Part', 'BQ24072'], ['Charge', '500 mA']], ports: [['VBUS', 'pwr-5v', 'in', { volts: '4.35-6.4' }], ['BAT', 'pwr-vbat', 'in', { volts: '3.0-4.2' }], ['SYS', 'pwr-vsys', 'out', { volts: '3.5-4.4' }]] })
    .N('reg', '3V3 Buck Regulator', 'chip', 'orange', 610, 130, 160, 60, 'pwr', { props: [['Part', 'TPS62162'], ['Iout', '1 A']], ports: [['VIN', 'pwr-vsys', 'in', { volts: '3-6', req: true }], ['3V3', 'pwr-3v3', 'out', { volts: '3.3' }]] })
    .N('batt', 'Li-ion Cell', 'cylinder', 'amber', 340, -130, 160, 90, null, { props: [['Capacity', '2000 mAh']], ports: [['Cell', 'pwr-vbat', 'out', { volts: '3.0-4.2' }]] })
    .N('mcu', 'ESP32-S3 MCU', 'chip', 'blue', 480, 300, 250, 140, 'pcb', { props: [['Part', 'ESP32-S3-WROOM-1'], ['Flash', '8 MB']], notes: 'Wi-Fi + BLE. Keep antenna clear of copper pour.', ports: [['3V3', 'pwr-3v3', 'in', { volts: '3.0-3.6', req: true }], ['USB', 'com-usb'], ['I2C0', 'com-i2c'], ['INT', 'sig-int', 'in'], ['SPI2', 'com-spi'], ['UART0', 'com-uart'], ['GPS', 'com-sensor'], ['TWAI', 'com-canio']] })
    .N('dbg', 'Debug Header', 'connector', 'slate', 100, 340, 160, 60, 'pcb', { props: [['Pitch', '1.27 mm']], ports: [['Console', 'com-uart']] })
    .N('flash', 'Data Flash', 'chip', 'indigo', 800, 290, 170, 60, 'pcb', { props: [['Part', 'W25Q128'], ['Size', '16 MB']], ports: [['VCC', 'pwr-3v3', 'in', { volts: '2.7-3.6' }], ['SPI', 'com-spi']] })
    .N('can', 'CAN Transceiver', 'chip', 'violet', 800, 410, 170, 60, 'pcb', { props: [['Part', 'TCAN1042']], ports: [['Controller', 'com-canio'], ['Bus', 'com-can']] })
    .N('bus', 'Vehicle CAN Bus', 'pill', 'violet', 1080, 410, 180, 60, null, { ports: [['CAN', 'com-can']] })
    .N('sens', 'Sensors', 'rounded', 'teal', 70, 520, 900, 170, 'pcb')
    .N('imu', 'IMU BMI270', 'chip', 'teal', 110, 580, 170, 60, 'sens', { props: [['I2C addr', '0x68']], ports: [['I2C', 'com-i2c', 'bidir', { addr: '0x68' }], ['INT', 'sig-int', 'out']] })
    .N('sht', 'Temp/RH SHT40', 'chip', 'teal', 400, 580, 170, 60, 'sens', { props: [['I2C addr', '0x44']], ports: [['I2C', 'com-i2c', 'bidir', { addr: '0x44' }]] })
    .N('gps', 'GPS Module', 'connector', 'teal', 720, 580, 170, 60, 'sens', { props: [['Part', 'u-blox M10'], ['Baud', '9600']], ports: [['Header', 'com-sensor']] })
    .E('usb', 'chg', 'pwr-5v')
    .E('usb', 'mcu', 'com-usb')
    .E('batt', 'chg', 'pwr-vbat')
    .E('chg', 'reg', 'pwr-vsys')
    .E('reg', 'mcu', 'pwr-3v3', { taps: ['flash'] })
    .E('mcu', 'imu', 'com-i2c', { label: '400 kHz', taps: ['sht'], arrow: 'none' })
    .E('imu', 'mcu', 'sig-int')
    .E('mcu', 'gps', 'com-sensor')
    .E('mcu', 'flash', 'com-spi')
    .E('mcu', 'can', 'com-canio')
    .E('can', 'bus', 'com-can', { label: '500 kbit/s', note: '120 Ω termination fitted via jumper' })
    .E('dbg', 'mcu', 'com-uart', { label: 'console' })
    .done();
}
function exampleMech() {
  return builder('Drivetrain Concept', 'Mechanical links between motor, gearbox and wheel. Click the names on the lines for fastener and fit details.')
    .N('frame', 'Chassis Frame', 'rect', 'slate', 40, 40, 920, 480, null, { props: [['Material', '6061-T6 aluminium']] })
    .N('mount', 'Motor Mount', 'rounded', 'amber', 70, 90, 360, 300, 'frame')
    .N('motor', 'BLDC Motor', 'cylinder', 'blue', 100, 140, 160, 110, 'mount', { props: [['Power', '400 W'], ['Speed', '3000 rpm']] })
    .N('plate', 'Adapter Plate', 'rect', 'amber', 100, 300, 160, 60, 'mount', { props: [['Material', '5 mm Al plate']] })
    .N('gbox', 'Gearbox', 'rounded', 'teal', 500, 80, 400, 250, 'frame', { props: [['Ratio', '3:1'], ['Lube', 'Grease']] })
    .N('pin', 'Pinion 15T', 'gear', 'teal', 530, 150, 110, 110, 'gbox')
    .N('spur', 'Spur 45T', 'gear', 'teal', 710, 130, 160, 160, 'gbox')
    .N('shaft', 'Output Shaft', 'pill', 'slate', 520, 400, 200, 50, 'frame', { props: [['Diameter', '20 mm']] })
    .N('brg', 'Bearing 6204', 'ellipse', 'violet', 800, 385, 140, 80, 'frame')
    .N('hub', 'Wheel Hub', 'ellipse', 'orange', 530, 590, 180, 90, null)
    .N('ctrl', 'Motor Controller', 'chip', 'blue', -230, 160, 180, 70, null, { props: [['Part', 'VESC 6']] })
    .N('enc', 'Encoder', 'chip', 'indigo', -230, 10, 180, 60, null)
    .E('motor', 'plate', 'mec-bolt', { label: 'M4 × 4' })
    .E('plate', 'gbox', 'mec-adapter')
    .E('motor', 'pin', 'mec-coupling', { label: '8 mm → 10 mm' })
    .E('pin', 'spur', 'mec-gear', { label: '3:1' })
    .E('spur', 'shaft', 'mec-key')
    .E('shaft', 'brg', 'mec-press', { label: 'H7/p6' })
    .E('shaft', 'hub', 'mec-spline')
    .E('ctrl', 'motor', 'pwr-3ph')
    .E('enc', 'ctrl', 'sig-enc')
    .E('enc', 'motor', 'mec-bolt', { label: 'M3 × 2' })
    .done();
}
function exampleCAN() {
  return builder('Vehicle CAN Network', 'One CAN bus with nodes hanging off it. Select the bus line and click ＋ to add a node; click its name to see CANH, CANL and GND.')
    .N('ecu', 'Engine ECU', 'chip', 'blue', 60, 60, 150, 70, null, { props: [['Node ID', '0x10']], ports: [['CAN', 'com-can', 'bidir', { addr: '0x10' }]] })
    .N('bms', 'Battery BMS', 'chip', 'amber', 300, 60, 150, 70, null, { props: [['Node ID', '0x20']], ports: [['CAN', 'com-can', 'bidir', { addr: '0x20' }]] })
    .N('gw', 'Gateway', 'chip', 'violet', 540, 60, 150, 70, null, { props: [['Node ID', '0x01']], notes: 'Bridges to the infotainment bus', ports: [['CAN', 'com-can', 'bidir', { addr: '0x01' }]] })
    .N('dash', 'Dashboard', 'rounded', 'teal', 780, 60, 150, 70, null, { ports: [['CAN', 'com-can', 'bidir', { addr: '0x40' }]] })
    .N('mc', 'Motor Controller', 'chip', 'red', 1020, 60, 160, 70, null, { props: [['Node ID', '0x30']], ports: [['CAN', 'com-can', 'bidir', { addr: '0x30' }]] })
    .N('sens', 'Sensor Hub', 'chip', 'green', 160, 300, 150, 70, null, { ports: [['CAN', 'com-can', 'bidir', { addr: '0x50' }]] })
    .N('diag', 'OBD-II Port', 'connector', 'slate', 660, 300, 150, 70, null, { props: [['Pins', '6 (CANH), 14 (CANL)']], ports: [['CAN', 'com-can', 'bidir', { addr: '' }]] })
    .N('log', 'Data Logger', 'rounded', 'indigo', 960, 300, 150, 70, null, { ports: [['CAN', 'com-can', 'bidir', { addr: '0x60' }]] })
    .E('ecu', 'bms', 'com-can', { taps: ['gw', 'dash', 'mc', 'sens', 'diag', 'log'], label: '500 kbit/s', arrow: 'none', bus: { axis: 'h', cap: 'term' }, note: '120 Ω at each end' })
    .done();
}
function examplePM() {
  return builder('Prototype Launch Plan', 'Tasks, tests and deliverables with owners and estimated hours. Open Summary for the people & hours breakdown.')
    .N('ph1', 'Phase 1 — Prototype', 'rounded', 'blue', 40, 40, 660, 400)
    .N('t1', 'Schematic capture', 'rounded', 'blue', 70, 100, 190, 70, 'ph1', { owner: 'Sam', hours: 40, status: 'done', start: (() => { const d = new Date(Date.now() - 12 * DAY); return d.toISOString().slice(0, 10); })() })
    .N('t2', 'PCB layout', 'rounded', 'blue', 300, 100, 190, 70, 'ph1', { owner: 'Sam', hours: 60, status: 'doing' })
    .N('t3', 'Firmware bring-up', 'rounded', 'blue', 70, 210, 190, 70, 'ph1', { owner: 'Priya', hours: 50, status: 'doing' })
    .N('t4', 'Enclosure CAD', 'rounded', 'blue', 300, 330, 190, 70, 'ph1', { owner: 'Jordan', hours: 30, status: 'todo' })
    .N('x1', 'Power-on test', 'hexagon', 'amber', 70, 330, 190, 80, 'ph1', { owner: 'Priya', hours: 8, status: 'todo', props: [['Pass', 'All rails ±3%']] })
    .N('d1', 'Prototype BOM', 'document', 'violet', 300, 210, 190, 80, 'ph1', { owner: 'Sam', hours: 6, status: 'blocked', notes: 'Waiting on MCU lead time quote' })
    .N('m1', 'Proto ready', 'diamond', 'green', 530, 180, 150, 110, 'ph1', { due: '2027-02-15' })
    .N('ph2', 'Phase 2 — Validation', 'rounded', 'teal', 760, 40, 520, 400)
    .N('t5', 'EMC pre-scan', 'hexagon', 'amber', 790, 100, 200, 80, 'ph2', { owner: 'Jordan', hours: 16, status: 'todo' })
    .N('t6', 'Field trial', 'rounded', 'teal', 790, 230, 200, 70, 'ph2', { owner: 'Priya', hours: 40, status: 'todo' })
    .N('d2', 'Test report', 'document', 'violet', 1040, 100, 200, 80, 'ph2', { owner: 'Jordan', hours: 12, status: 'todo' })
    .N('m2', 'Design freeze', 'diamond', 'green', 1060, 260, 160, 120, 'ph2', { due: '2027-04-01' })
    .N('team', 'Team', 'rect', 'slate', 40, 500, 660, 120)
    .N('p1', 'Sam', 'person', 'blue', 70, 540, 180, 56, 'team', { props: [['Role', 'Electronics']] })
    .N('p2', 'Priya', 'person', 'pink', 270, 540, 180, 56, 'team', { props: [['Role', 'Firmware']] })
    .N('p3', 'Jordan', 'person', 'orange', 470, 540, 200, 56, 'team', { props: [['Role', 'Mechanical']] })
    .E('t1', 't2', 'pm-seq')
    .E('t1', 't3', 'pm-seq')
    .E('x1', 't3', 'pm-verify')
    .E('t2', 'd1', 'pm-deliver')
    .E('t2', 'm1', 'pm-seq')
    .E('t4', 'm1', 'pm-seq')
    .E('m1', 'd1', 'pm-dep', { arrow: 'end' })
    .E('m1', 't5', 'pm-seq', { taps: ['t6'], bus: { axis: 'v' } })
    .E('t5', 'd2', 'pm-deliver')
    .E('t6', 'd2', 'pm-deliver')
    .E('d2', 'm2', 'pm-review')
    .E('p3', 't4', 'pm-assign')
    .done();
}


function exampleTrace() {
  const d = builder('Trace the sensor bus','Select the controller and trace SDA. J1 has a confirmed connection, while J2 has two possible routes. Assign the same pin at J2 to join the correct pair.')
    .N('pcb','Controller board','rounded','blue',40,90,500,240)
    .N('mcu','Controller','chip','blue',80,170,160,80,'pcb')
    .N('j1','J1','rounded','teal',390,180,100,60,'pcb')
    .N('j2','J2','rounded','orange',700,180,100,60)
    .N('pod','Sensor module','rounded','teal',970,10,310,380)
    .N('sensor','Temperature','chip','teal',1030,60,180,64,'pod')
    .N('imu','Accelerometer','chip','teal',1030,170,180,64,'pod')
    .N('test','Test socket','rounded','violet',1030,280,180,64,'pod')
    .E('mcu','j1','com-i2c')
    .E('j1','j2','com-i2c')
    .E('j2','sensor','com-i2c',{taps:['imu']})
    .E('j2','test','com-i2c')
    .done();
  identifySignals(d);
  const [a,b] = d.edges;
  for (const e of [a,b]) e.pinMap = d.tags[0].signals.map(s => ({
    node:a.to,port:'',signalId:s.id,pinId:s.name === 'SDA' ? '3' : '4'
  }));
  return d;
}

// A synthetic connector revision pair for trying the review workflow.
async function exampleRevisions() {
  const d = exampleTrace();
  d.title = 'Sensor module interface';
  d.desc = 'Example change review for a two-board I²C interface.';
  const [,controller,j1,j2,,temp,imu,socket] = d.nodes;
  controller.ports = [{id:'bus',name:'I²C',type:'com-i2c',dir:'bidir'}];
  d.edges[0].fromPort = 'bus';
  for (const e of d.edges.slice(1,3)) {
    e.pinMap ||= [];
    for (const s of d.tags[0].signals)
      e.pinMap.push({node:j2.id,port:'',signalId:s.id,pinId:s.name==='SDA'?'3':'4'});
  }
  loadDoc(d);
  const first = captureRevision('Rev A','Example','Original sensor interface with test socket.',true);
  const next = JSON.parse(JSON.stringify(first.doc));
  next.nodes = next.nodes.filter(n=>n.id!==socket.id);
  next.edges = next.edges.filter(e=>e.to!==socket.id);
  const sensor = {...temp,id:uid('n'),name:'Humidity sensor',y:280};
  next.nodes.push(sensor);
  next.edges[2].taps.push({node:sensor.id});
  next.nodes.find(n=>n.id===imu.id).x+=30;
  next.nodes.find(n=>n.id===j1.id).name='J1 · service';
  next.nodes.find(n=>n.id===controller.id).ports.push({id:'diag',name:'Diagnostics',type:'com-uart',dir:'bidir',req:true});
  for (const e of next.edges) for (const p of e.pinMap || []) if (p.node===j2.id && p.pinId==='3') p.pinId='5';
  loadDoc(next);
  const second = captureRevision('Rev B','Example','Replace the test socket with a sensor. Move SDA to pin 5 on J2.',false,first.id);
  second.at = Math.max(second.at,first.at+1);
  if (!await saveNow()) return;
  await revisionOp('snapshots','add',first);
  await revisionOp('snapshots','add',second);
  const url = new URL(location.href);
  url.searchParams.delete('example');
  url.searchParams.set('doc',doc.id);
  history.replaceState(null,'',url);
  await openRevisions(true);
}

function exampleBudget() {
  const d=exampleTrace();
  d.title='Sensor module · example budget';
  d.desc='Illustrative values only. Compare typical and maximum power in Budgets.';
  d.limits={power:'0.25 W',mass:'30 g',cost:'£15'};
  const values=[['4 / 28 / 80 mA','5 g','£6'],['0','1 g','60p'],['0','1 g','60p'],
    ['10 / 50 / 150 µA','0.5 g','£1.20'],['0.2 / 2 / 6 mA','1 g','£3'],['0','2 g','£1']];
  for(const n of d.nodes) {
    if(d.nodes.some(x=>x.parent===n.id)) continue;
    const [current,mass,cost]=values.shift();
    n.budget={voltage:'3.3 V',current,mass,cost};
  }
  d.nodes.find(x=>x.name==='Sensor module').limits={current:'5 mA'};
  d.edges[0].evidence=[{summary:'Simulated review · verify pull-ups before increasing bus speed.'}];
  return d;
}

function exampleDistribution() {
  const d=builder('48 V DC distribution','Illustrative maximum loads. The 3.3 V rail includes a whole-rail estimate. Edit ratings and estimates under Budgets → Power rails.')
    .N('in','DC input','rounded','red',30,90,180,76,null,{budget:{voltage:'48VDC'},rail:{role:'source'}})
    .N('12','12 V regulator','rounded','orange',430,90,190,76,null,{budget:{voltage:'12'},rail:{role:'switch',max:'250',eff:'90'}})
    .N('5','5 V regulator','rounded','teal',840,90,190,76,null,{budget:{voltage:'5'},rail:{role:'switch',eff:'90'}})
    .N('3','3.3 V regulator','rounded','violet',1250,90,190,76,null,{budget:{voltage:'3V3'},rail:{role:'switch',eff:'90',estimateMode:'whole',estimate:'150'}})
    .N('speaker','Speaker','rounded','blue',430,360,190,76,null,{budget:{current:'100'},rail:{role:'load'}})
    .N('can','CAN transceiver','rounded','blue',730,360,190,76,null,{budget:{current:'75'},rail:{role:'load'}})
    .N('rgb','RGB LED','rounded','blue',975,360,190,76,null,{budget:{current:'60'},rail:{role:'load'}})
    .N('mcu','MCU','rounded','blue',1220,360,190,76,null,{budget:{current:'80'},rail:{role:'load'}})
    .N('sensors','Sensors','rounded','blue',1470,360,190,76,null,{budget:{current:'30'},rail:{role:'load'}})
    .E('in','12','pwr-dc').E('12','5','pwr-12v').E('5','3','pwr-5v')
    .E('12','speaker','pwr-12v').E('5','can','pwr-5v').E('5','rgb','pwr-5v')
    .E('3','mcu','pwr-3v3').E('3','sensors','pwr-3v3').done();
  Object.assign(d.tags.find(t=>t.src==='pwr-dc'),{name:'48V DC',volts:'48'});
  for(const e of d.edges) e.planner=true;
  return d;
}

// One sensor package has a logic supply and a separate analogue supply.
function exampleMixedRails() {
  const d=exampleDistribution();
  d.title='Power and signals';
  d.desc='Select the sensors to edit both power inputs. Toggle Power to inspect the signal wiring.';
  const previous=doc;
  try {
    doc=d;
    const [, ,five, , ,can,led,mcu,sensors]=d.nodes;
    sensors.rail.inputName='Logic';
    const analog=plannerFeed(five,sensors);
    analog.railInput={name:'Analogue',current:'5 / 15 / 25 mA'};
    for(const [dest,key] of [[can,'com-canio'],[sensors,'com-i2c'],[led,'sig-pwm']]) {
      const e={id:uid('e'),from:mcu.id,to:dest.id,taps:[],label:'',note:'',waypoints:[]};
      applyTag(e,ensureTagFromTemplate(key)); d.edges.push(e);
    }
    return d;
  } finally { doc=previous; }
}

function exampleProfiles() {
  const d=exampleMixedRails();
  d.title='Battery duty cycle';
  d.desc='Illustrative loads and battery. Switch profiles on the canvas or edit the cycle under Budgets → Power rails → Battery runtime.';
  const [source,,,three,...devices]=d.nodes;
  source.rail.battery={capacity:2,unit:'Ah',usable:85,seconds:{Sleep:50,Startup:1,Normal:8,Peak:1}};
  const owners=[three.rail,...devices.map(n=>n.rail),d.edges.find(e=>e.railInput).railInput];
  const loads=[[1,120,85,150],[0,20,10,100],['30 µA',45,25,75],[0,60,15,60],
    ['50 µA',75,50,80],[0,25,15,30],[0,20,'5 / 10 / 15 mA',25]];
  owners.forEach((owner,j)=>owner.profiles=Object.fromEntries(operatingModes.map((m,k)=>[m,String(loads[j][k])])));
  return d;
}


function exampleEvents() {
  const b = builder('Motor control · Follow the event', 'Step through hardware and firmware events from a physical button press to motor spin-up, or explode the Drive Module container to inspect its internals.')
    .N('panel', 'Control Panel', 'rounded', 'slate', 40, 120, 220, 240)
    .N('btn', 'Start Button', 'pill', 'green', 68, 172, 164, 56, 'panel', { notes: 'Momentary NO push button pulled up to 3.3 V' })
    .N('led', 'Status LED', 'ellipse', 'amber', 68, 268, 164, 56, 'panel', { notes: 'Bi-colour green/red indicator' })
    .N('ctrl', 'Main Controller', 'rounded', 'blue', 340, 120, 230, 240)
    .N('mcu', 'STM32 MCU', 'chip', 'blue', 368, 168, 174, 66, 'ctrl', { props: [['Part', 'STM32G474']] })
    .N('can1', 'CAN Transceiver', 'chip', 'violet', 368, 266, 174, 62, 'ctrl', { props: [['Part', 'TCAN1042']] })
    .N('drive', 'Drive Module', 'rounded', 'teal', 660, 80, 390, 320)
    .N('can2', 'Drive CAN', 'chip', 'violet', 688, 134, 150, 58, 'drive')
    .N('dmcu', 'Drive MCU', 'chip', 'teal', 872, 134, 150, 58, 'drive')
    .N('gate', 'Gate Driver', 'chip', 'orange', 688, 274, 150, 62, 'drive', { props: [['Part', 'DRV8353']] })
    .N('motor', 'BLDC Motor', 'cylinder', 'amber', 872, 256, 150, 96, 'drive', { props: [['Rated', '48 V · 20 A']] })
    .E('btn', 'mcu', 'sig-int', { label: 'EXTI0' })
    .E('mcu', 'led', 'sig-gpio', { label: 'LED_STAT' })
    .E('mcu', 'can1', 'com-canio')
    .E('can1', 'can2', 'com-can', { label: '500 kbit/s' })
    .E('can2', 'dmcu', 'com-canio')
    .E('dmcu', 'gate', 'sig-pwm', { label: '3× FOC PWM' })
    .E('gate', 'motor', 'pwr-3ph', { label: 'U / V / W' });
  const d = b.done();
  const idOf = name => d.nodes.find(n => n.name === name).id;
  const edgeBetween = (a, c) => d.edges.find(e => (e.from === idOf(a) && e.to === idOf(c)) || (e.from === idOf(c) && e.to === idOf(a))).id;
  d.events = [
    {
      id: 'ev-start',
      name: 'Button press → Motor start',
      desc: 'Traces a start command from physical switch closure through firmware ISR, CAN bus, and three-phase drive.',
      steps: [
        { id: 'st1', kind: 'hardware', title: 'Operator presses Start Button', detail: 'Switch pulls PA0 low, triggering an edge interrupt on the STM32 MCU.', node: idOf('Start Button'), edge: edgeBetween('Start Button', 'STM32 MCU'), toNode: idOf('STM32 MCU'), signal: 'PA0 FALLING', duration: 2000 },
        { id: 'st2', kind: 'firmware', title: 'STM32 debounces & queues CAN command', detail: 'EXTI0 ISR schedules the control task, which packs a START command frame for node 0x10.', node: idOf('STM32 MCU'), edge: edgeBetween('STM32 MCU', 'CAN Transceiver'), toNode: idOf('CAN Transceiver'), signal: 'TX 0x210 START', duration: 2000 },
        { id: 'st3', kind: 'bus', title: 'CAN frame crosses the vehicle bus', detail: 'Differential CANH/CANL carries 0x210 at 500 kbit/s to the remote Drive Module.', node: idOf('CAN Transceiver'), edge: edgeBetween('CAN Transceiver', 'Drive CAN'), toNode: idOf('Drive CAN'), signal: 'CAN 0x210', duration: 2000 },
        { id: 'st4', kind: 'firmware', title: 'Drive MCU enables FOC PWM', detail: 'Drive firmware validates interlocks and enables 20 kHz complementary PWM outputs to the gate driver.', node: idOf('Drive MCU'), edge: edgeBetween('Drive MCU', 'Gate Driver'), toNode: idOf('Gate Driver'), signal: 'FOC PWM 20 kHz', duration: 2000 },
        { id: 'st5', kind: 'actuation', title: 'Gate Driver energises BLDC phases', detail: 'Three-phase bridge ramps torque current into U/V/W windings and the motor spins up.', node: idOf('Gate Driver'), edge: edgeBetween('Gate Driver', 'BLDC Motor'), toNode: idOf('BLDC Motor'), signal: 'U/V/W 48 V', duration: 2200 },
      ],
    },
    {
      id: 'ev-fault',
      name: 'Overcurrent fault → Safe stop',
      desc: 'Follows a phase overcurrent trip back to the operator status LED.',
      steps: [
        { id: 'sf1', kind: 'actuation', title: 'Motor phase current spikes', detail: 'Stalled rotor drives phase current above the 25 A hardware trip threshold.', node: idOf('BLDC Motor'), edge: edgeBetween('Gate Driver', 'BLDC Motor'), toNode: idOf('Gate Driver'), signal: 'I_PHASE > 25 A', duration: 2000 },
        { id: 'sf2', kind: 'hardware', title: 'Gate Driver disables MOSFETs & flags fault', detail: 'Hardware blanking trips immediately and pulls nFAULT low into the Drive MCU.', node: idOf('Gate Driver'), edge: edgeBetween('Drive MCU', 'Gate Driver'), toNode: idOf('Drive MCU'), signal: 'nFAULT LOW', duration: 2000 },
        { id: 'sf3', kind: 'bus', title: 'Drive broadcasts emergency stop frame', detail: 'High-priority CAN ID 0x080 notifies the Main Controller of the overcurrent latch.', node: idOf('Drive CAN'), edge: edgeBetween('CAN Transceiver', 'Drive CAN'), toNode: idOf('CAN Transceiver'), signal: 'CAN 0x080 FAULT', duration: 2000 },
        { id: 'sf4', kind: 'firmware', title: 'Main Controller flashes red Status LED', detail: 'Controller enters SAFE_STOP state and drives the panel indicator red.', node: idOf('STM32 MCU'), edge: edgeBetween('STM32 MCU', 'Status LED'), toNode: idOf('Status LED'), signal: 'LED_FAULT', duration: 2000 },
      ],
    },
  ];
  return d;
}
