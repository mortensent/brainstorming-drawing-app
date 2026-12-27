/* ------------------------------------------------------------------ example projects for Plotline
   Finished work to open, take apart and reuse. They are made here each time and opened as a copy, so
   they cannot be spoiled. Each one shows a different way to get from a table to a plot. */
const PlotExamples = (() => {
  const EX = PlotData.examples, FULL = { x: 96, y: 226, w: 1408, h: 610 }, words = t => t.split(' ');
  const plot = (id, name, data, sheet, type, cols, roles, more = {}) => ({ id, name, ...FULL, data, sheet, type, cols, roles: words(roles), errOf: {}, opt: {}, ...more });
  const project = (id, title, about, data, plots) => ({ schemaKind: 'plotline', schemaVersion: 1, id: 'ex-' + id, title, about, updated: 0, example: true, current: plots[0].id, data: Object.fromEntries(data.map(([k, name, sheets, prep]) => [k, { id: k, name, from: 'example', sheets, ...(prep && { prep }) }])), plots });
  function shaking() {
    let seed = 9091; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647 - .5, rows = ['Time (s)\tAcceleration (g)']; for (let i = 0; i < 2048; i++) { const t = i / 1000; rows.push(`${t}\t${(.62 * Math.sin(2 * Math.PI * 29.5 * t) + .28 * Math.sin(2 * Math.PI * 118 * t + 1) + .16 * Math.sin(2 * Math.PI * 204 * t) + .5 * R()).toFixed(3)}`); } return [{ name: '', text: rows.join('\n') }];
  }
  const MOTOR = ['Speed', 'Torque', 'Torque SD', 'Current', 'Current SD', 'Winding temp'], power = [{ k: 'calc', name: 'Shaft power', unit: 'W', expr: '[Torque] * [Speed] * pi / 30' }];
  const all = [
    () => project('motor', 'Motor torque, three runs', 'A worked-out column, error bars, and buttons that switch between runs', [['exm', 'Drive motor torque.xlsx', EX[0].sheets, { 'Run 1': power, 'Run 2': power, 'Run 3': power }]], [
      plot('exm1', 'Torque and current', 'exm', 'Run 1', 'doubley', [...MOTOR, 'Shaft power'], 'x y e y2 e - -', { swap: [{ d: 'exm', s: 'Run 2', name: 'Run 2' }, { d: 'exm', s: 'Run 3', name: 'Run 3' }] }), plot('exm2', 'Shaft power', 'exm', 'Run 1', 'line', [...MOTOR, 'Shaft power'], 'x - - - - - y', { read: true }), plot('exm3', 'Motor options', 'exm', 'Motor options', 'bars', ['Motor', 'Peak torque', 'Torque SD', 'Holding torque', 'Holding SD'], 'x y e y e')]),
    () => project('battery', 'Battery run-down', 'Energy added up from voltage and current, then used as the X axis', [['exb', 'Battery discharge.csv', EX[1].sheets, { '': [{ k: 'calc', name: 'Power', unit: 'W', expr: '[Voltage] * [Current]' }, { k: 'calc', name: 'Energy used', unit: 'Wh', expr: 'area([Power], [Time]) / 60' }] }]], [
      plot('exb1', 'Voltage against energy used', 'exb', '', 'line', ['Time', 'Voltage', 'Current', 'Cell temp', 'Power', 'Energy used'], '- y - - - x', { read: true, steps: [{ name: 'The knee', r: { xaxis: [300, 390], yaxis: [19.5, 24.5] } }] }), plot('exb2', 'Power and cell temperature', 'exb', '', 'doubley', ['Time', 'Voltage', 'Current', 'Cell temp', 'Power', 'Energy used'], 'x - - y2 y -')]),
    () => project('spring', 'Spring rate', 'A straight-line fit with its error, and two bad readings found and left out', [['exs', 'Spring rate.csv', EX[2].sheets]], [plot('exs1', 'Force against extension', 'exs', '', 'points', ['Extension', 'Force', 'Force SD'], 'x y e', { opt: { all: { fit: { model: 'line', ci: true }, out: { by: 'z', refit: true } } } })]),
    () => project('wall', 'Wall thickness by plate', 'The same readings twice: every one of them, and a summary for each plate', [['exw', 'Wall thickness.csv', EX[3].sheets], ['exv', 'Summary by plate', EX[3].sheets, { '': [{ k: 'group', by: ['Plate'], vals: ['Reading'], how: ['mean', 'sd', 'n'] }] }]], [
      plot('exw1', 'Every reading', 'exw', '', 'box', ['Plate', 'Reading', 'Operator'], 'x y g'), plot('exw2', 'Mean and spread', 'exv', '', 'bars', ['Plate', 'Reading', 'Reading SD', 'Readings'], 'x y e -')]),
    () => project('shake', 'Vibration and its spectrum', 'A frequency spectrum made from a time recording', [['ext', 'Bracket.csv', shaking()], ['exf', 'Bracket spectrum', shaking(), { '': [{ k: 'spec', x: 'Time', c: 'Acceleration' }] }]], [
      plot('ext2', 'Spectrum', 'exf', '', 'line', ['Frequency', 'Acceleration amplitude'], 'x y', { read: true, opt: { ax: { x: { hi: 250, lo: 0 } } } }), plot('ext1', 'Recording', 'ext', '', 'line', ['Time', 'Acceleration'], 'x y', { opt: { ax: { x: { lo: 0, hi: .4 } } } })]),
    () => project('weld', 'Weld scan', 'A map of the whole scan, and one line taken across it with a filter', [['exh', 'Weld scan.csv', EX[4].sheets], ['exl', 'Along the weld centre', EX[4].sheets, { '': [{ k: 'keep', c: 'Across weld', o: 'is', v: '14' }] }]], [
      plot('exh1', 'Whole scan', 'exh', '', 'heat', ['Along weld', 'Across weld', 'Amplitude'], 'x y z'), plot('exl1', 'Along the centre', 'exl', '', 'line', ['Along weld', 'Across weld', 'Amplitude'], 'x - y')]),
  ];
  let made = null; return { list: () => made ||= all.map(f => f()) };
})();
