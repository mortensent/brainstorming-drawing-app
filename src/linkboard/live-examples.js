/* ------------------------------------------------------------------ interactive examples
   Drawings that work something out. Present runs them: move a slider, roll the dice, pick a scenario. */
function liveExample(title, desc, boxes, wires, scenarios = []) {
  const ids = {}, nodes = boxes.map(([key, name, logic, x, y, w, h, extra]) => {
    const n = logicBox(name, logic, x, y);
    sizeSum(n, null, logic.op); Object.assign(n, { x, y }, w ? { w, h } : {}, extra); delete n.beforeSum;
    ids[key] = n.id; return n;
  });
  const edges = wires.map(([from, to, role]) => ({ ...logicWire(ids[from], ids[to]), ...(role ? { logicRole: role } : {}) }));
  const named = values => Object.fromEntries(Object.entries(values).map(([k, v]) => [ids[k], v]));
  return { id: uid('d'), title, desc, nodes, edges, tags: [], ...(scenarios.length ? { logicScenarios: scenarios.map(([name, values]) => ({ id: scenarioUid(), name, values: named(values) })) } : {}) };
}
function exampleDice() {
  const blue = { color: 'blue' }, square = { color: 'blue', shape: 'rect' };
  const d = liveExample('Dice game', 'Press Roll. The D20 is checked against the armour class: a miss multiplies the damage by 0, a hit by 1 and a 19 or 20 by 2.', [
    ['ac', 'AC', { op: 'slider', min: 1, max: 18, step: 1, value: 10 }, 0, 0, 190, 74, blue],
    ['d20', 'Dice', { op: 'dice', sides: 20 }, 60, 96, 130, 150, square],
    ['ranges', 'Ranges', { op: 'ranges', bands: [{ id: 'miss', test: '<', limit: 10, to: 0 }, { id: 'hit', test: '≤', limit: 18, to: 1 }], other: 2 }, 260, 124, 240, 149, square],
    ['roll', 'Roll', { op: 'button' }, -70, 439, 70, 70, square],
    ['d2', 'Dice 2', { op: 'dice', sides: 6 }, 80, 340, 90, 100, blue],
    ['d3', 'Dice 3', { op: 'dice', sides: 6 }, 80, 455, 90, 90, blue],
    ['d4', 'Dice 4', { op: 'dice', sides: 6 }, 80, 560, 90, 90, blue],
    ['sum', 'Sum', { op: 'add' }, 286, 391, 48, 48, blue],
    ['times', 'Multiply', { op: 'mul' }, 560, 303, 60, 50, square],
    ['raw', 'Raw damage', { op: 'display' }, 680, 415, 140, 110, square],
    ['total', 'Numeric display', { op: 'display' }, 680, 545, 160, 130, blue],
  ], [['d20', 'ranges', 'value'], ['ac', 'ranges', 'limit-miss'], ['roll', 'd20'], ['roll', 'd2'], ['roll', 'd3'], ['roll', 'd4'],
    ['d2', 'sum'], ['d3', 'sum'], ['d4', 'sum'], ['ranges', 'times'], ['sum', 'times'], ['times', 'total'], ['sum', 'raw']]);
  // This wire was moved by hand, so it drops early and hops over the other result.
  d.edges.at(-1).path = { pts: [{ x: 334, y: 422 }, { x: 580, y: 422 }, { x: 580, y: 470 }, { x: 680, y: 470 }], sa: 'right', sb: 'left' };
  return d;
}
function exampleBatteryLife() {
  return liveExample('Battery life', 'How long a sensor runs on one charge. Move the sliders to trade radio time against battery size.', [
    ['awake', 'Current when awake', { op: 'slider', min: 1, max: 200, step: 1, value: 40, unit: 'mA' }, 0, 0],
    ['hours', 'Awake per day', { op: 'slider', min: 0, max: 24, step: .1, value: .5, unit: 'h' }, 0, 110],
    ['sleep', 'Current asleep', { op: 'slider', min: 0, max: 2, step: .01, value: .05, unit: 'mA' }, 0, 220],
    ['cell', 'Battery', { op: 'slider', min: 100, max: 10000, step: 100, value: 2000, unit: 'mAh' }, 0, 330],
    ['busy', 'Used awake', { op: 'mul', unit: 'mAh' }, 290, 55],
    ['idle', 'Used asleep', { op: 'scale', factor: 24, offset: 0, unit: 'mAh' }, 290, 220],
    ['used', 'Used per day', { op: 'add', unit: 'mAh' }, 560, 155],
    ['exact', 'Days per charge', { op: 'div', unit: 'days' }, 690, 298, 220, 74],
    ['life', 'Battery life', { op: 'round', unit: 'days' }, 1000, 298],
    ['target', 'Days needed', { op: 'number', min: 1, max: 3650, step: 1, value: 90, unit: 'days' }, 1000, 420],
    ['long', 'Lasts long enough', { op: 'compare', test: '≥', limit: 0, band: 0 }, 1280, 298, 210, 74],
  ], [['awake', 'busy'], ['hours', 'busy'], ['sleep', 'idle'], ['busy', 'used'], ['idle', 'used'], ['cell', 'exact'], ['used', 'exact'], ['exact', 'life'], ['life', 'long'], ['target', 'long']],
  [['Chatty radio', { hours: 3 }], ['Left on', { hours: 24 }], ['One year on a small cell', { hours: .1, sleep: .01, cell: 1200, target: 365 }]]);
}
function exampleTolerance() {
  const part = (mean, sd) => ({ op: 'normal', mean, sd, step: .01, unit: 'mm' });
  return liveExample('Tolerance stack-up', 'Builds five assemblies a second from three parts that each vary a little, and counts how many fit.', [
    ['timer', 'Build one', { op: 'pulse', rate: 5, value: true }, 0, 155],
    ['body', 'Body', part(30, .05), 280, 0], ['spacer', 'Spacer', part(8, .03), 280, 150], ['cap', 'Cap', part(12, .04), 280, 300],
    ['stack', 'Total length', { op: 'add', unit: 'mm' }, 560, 186],
    ['graph', 'Total length of each build', { op: 'histogram' }, 700, -60],
    ['least', 'Shortest allowed', { op: 'slider', min: 49.7, max: 49.99, step: .01, value: 49.9, unit: 'mm' }, 370, 450],
    ['most', 'Longest allowed', { op: 'slider', min: 50, max: 50.3, step: .01, value: 50.1, unit: 'mm' }, 370, 550],
    ['fit', 'Does it fit?', { op: 'ranges', bands: [{ id: 'short', test: '<', limit: 49.9, to: 0, text: 'Too short' }, { id: 'fits', test: '≤', limit: 50.1, to: 1, text: 'Fits' }], other: 0, otherText: 'Too long' }, 700, 260, 360, 215],
  ], [['timer', 'body'], ['timer', 'spacer'], ['timer', 'cap'], ['body', 'stack'], ['spacer', 'stack'], ['cap', 'stack'], ['stack', 'graph'], ['stack', 'fit', 'value'], ['least', 'fit', 'limit-short'], ['most', 'fit', 'limit-fits']],
  [['Tight housing', { least: 49.95, most: 50.05 }], ['Loose housing', { least: 49.8, most: 50.2 }]]);
}
function exampleInterlock() {
  return liveExample('Machine interlock', 'Hold Start to run the motor. Stop, an open guard or a hot motor turns it off, and it stays off until Start is pressed again.', [
    ['start', 'Start', { op: 'button' }, 0, 0],
    ['stop', 'Stop', { op: 'button' }, 0, 130, 190, 74, { color: 'red' }],
    ['guard', 'Guard closed', { op: 'switch', value: true }, 0, 240],
    ['temp', 'Motor temperature', { op: 'slider', min: 20, max: 120, step: 1, value: 45, unit: '°C' }, 0, 350],
    ['open', 'Guard open', { op: 'not' }, 290, 240],
    ['hot', 'Too hot', { op: 'threshold', test: '≥', limit: 80, band: 10 }, 290, 350],
    ['trip', 'Must stop', { op: 'or' }, 570, 240],
    ['run', 'Run', { op: 'latch' }, 850, 60],
    ['motor', 'Motor', { op: 'lamp' }, 1130, 0],
    ['speed', 'Up to speed', { op: 'onDelay', seconds: 3 }, 1130, 120],
    ['warn', 'Overheating', { op: 'warning', message: 'Let the motor cool below 70 °C' }, 570, 400, 250, 74, { color: 'amber' }],
  ], [['start', 'run'], ['trip', 'run'], ['stop', 'trip'], ['guard', 'open'], ['open', 'trip'], ['temp', 'hot'], ['hot', 'trip'], ['hot', 'warn'], ['run', 'motor'], ['run', 'speed']],
  [['Guard left open', { guard: false }], ['Hot motor', { temp: 95 }]]);
}
function exampleOrder() {
  return liveExample('Price breaks', 'A quote that updates as you talk. The unit price drops as the quantity goes up.', [
    ['qty', 'Quantity', { op: 'slider', min: 1, max: 500, step: 1, value: 50 }, 0, 0],
    ['finish', 'Assembly', { op: 'choice', options: [{ id: 'bare', text: 'Bare board', value: 0 }, { id: 'built', text: 'Assembled', value: 14 }, { id: 'tested', text: 'Assembled and tested', value: 19 }], value: 'built', unit: '£' }, 0, 220],
    ['setup', 'One-off setup', { op: 'number', min: 0, max: 5000, step: 10, value: 250, unit: '£' }, 0, 330],
    ['price', 'Price per board', { op: 'ranges', bands: [{ id: 'few', test: '<', limit: 10, to: 48 }, { id: 'some', test: '<', limit: 100, to: 36 }], other: 27, unit: '£' }, 290, 60, 260, 165],
    ['each', 'Each', { op: 'add', unit: '£' }, 640, 210],
    ['boards', 'All boards', { op: 'mul', unit: '£' }, 760, 40, 200, 74],
    ['sum', 'Boards and setup', { op: 'add', unit: '£' }, 1030, 180],
    ['total', 'Order total', { op: 'display', unit: '£' }, 1150, 40, 230, 74],
    ['budget', 'Budget', { op: 'slider', min: 500, max: 20000, step: 100, value: 3000, unit: '£' }, 890, 340],
    ['ok', 'Within budget', { op: 'compare', test: '≤', limit: 0, band: 0 }, 1150, 250, 200, 74],
  ], [['qty', 'price', 'value'], ['price', 'each'], ['finish', 'each'], ['qty', 'boards'], ['each', 'boards'], ['boards', 'sum'], ['setup', 'sum'], ['sum', 'total'], ['sum', 'ok'], ['budget', 'ok']],
  [['Prototype run', { qty: 5, finish: 'tested' }], ['Production', { qty: 300, setup: 1200, budget: 15000 }]]);
}
const LIVE_EXAMPLES = {
  dice: ['Dice game', 'attack roll, damage and critical hits', exampleDice],
  battery: ['Battery life', 'current, sleep and days per charge', exampleBatteryLife],
  tolerance: ['Tolerance stack-up', 'how many random builds fit', exampleTolerance],
  interlock: ['Machine interlock', 'start, stop, guard and overheating', exampleInterlock],
  order: ['Price breaks', 'quantity, options and budget', exampleOrder],
  approval: ['Project approval', 'cost, lead time and voltage checks', () => exampleDecisionDrawing()],
};
const sayPresent = () => toast('This one works. Press Present to use it.', { label: 'Present', fn: () => $('#blocks-present').click() });
