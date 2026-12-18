/* ------------------------------------------------------------------ the parts library
   A part is a box kept for reuse: its name, shape, colour, size, properties and ports. The library
   lives in this browser (and later in the platform's database); a box made from a part carries its
   own copy, so a diagram stays self-contained wherever it goes. */
const PARTS_KEY = 'linkboard.parts';
const slugId = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || uid('p');
const P = (name, type, dir = 'bidir', extra = {}) => ({ id: slugId(name), name, type, dir, ...extra });
const BUILTIN_PARTS = [
  { cat: 'Electronics', id: 'mcu-esp32s3', name: 'ESP32-S3 module', shape: 'chip', color: 'blue', w: 230, h: 130, props: [['Part', 'ESP32-S3-WROOM-1']], ports: [P('3V3', 'pwr-3v3', 'in', { volts: '3.0-3.6', req: true }), P('USB', 'com-usb'), P('I2C0', 'com-i2c'), P('SPI2', 'com-spi'), P('UART0', 'com-uart'), P('UART1', 'com-uart'), P('TWAI', 'com-canio'), P('GPIO', 'sig-gpio'), P('INT', 'sig-int', 'in'), P('ADC', 'sig-an', 'in')] },
  { cat: 'Electronics', id: 'mcu-generic', name: 'Microcontroller', shape: 'chip', color: 'blue', w: 200, h: 110, ports: [P('VDD', 'pwr-3v3', 'in', { volts: '1.8-3.6', req: true }), P('I2C', 'com-i2c'), P('SPI', 'com-spi'), P('UART', 'com-uart'), P('SWD', 'com-swd'), P('GPIO', 'sig-gpio'), P('PWM', 'sig-pwm', 'out')] },
  { cat: 'Electronics', id: 'sens-imu', name: 'IMU (I2C)', shape: 'chip', color: 'teal', w: 160, h: 60, props: [['Part', 'BMI270']], ports: [P('VDD', 'pwr-3v3', 'in', { volts: '1.7-3.6' }), P('I2C', 'com-i2c', 'bidir', { addr: '0x68' }), P('INT', 'sig-int', 'out')] },
  { cat: 'Electronics', id: 'sens-temp', name: 'Temp/RH sensor (I2C)', shape: 'chip', color: 'teal', w: 170, h: 60, props: [['Part', 'SHT40']], ports: [P('VDD', 'pwr-3v3', 'in', { volts: '1.08-3.6' }), P('I2C', 'com-i2c', 'bidir', { addr: '0x44' })] },
  { cat: 'Electronics', id: 'mod-gps', name: 'GPS module', shape: 'connector', color: 'teal', w: 160, h: 60, ports: [P('Header', 'com-sensor')] },
  { cat: 'Electronics', id: 'ic-can', name: 'CAN transceiver', shape: 'chip', color: 'violet', w: 170, h: 60, props: [['Part', 'TCAN1042']], ports: [P('VCC', 'pwr-5v', 'in', { volts: '4.5-5.5' }), P('Controller', 'com-canio'), P('Bus', 'com-can')] },
  { cat: 'Electronics', id: 'ic-flash', name: 'SPI flash', shape: 'chip', color: 'indigo', w: 160, h: 60, ports: [P('VCC', 'pwr-3v3', 'in', { volts: '2.7-3.6' }), P('SPI', 'com-spi')] },
  { cat: 'Electronics', id: 'conn-usbc', name: 'USB-C receptacle', shape: 'connector', color: 'slate', w: 160, h: 60, ports: [P('VBUS', 'pwr-5v', 'out', { volts: '5' }), P('Data', 'com-usb')] },
  { cat: 'Electronics', id: 'conn-debug', name: 'Debug header', shape: 'connector', color: 'slate', w: 150, h: 60, ports: [P('SWD', 'com-swd'), P('Console', 'com-uart')] },
  { cat: 'Power', id: 'pwr-ldo', name: '3V3 regulator', shape: 'chip', color: 'orange', w: 160, h: 60, ports: [P('VIN', 'pwr-vsys', 'in', { volts: '3.4-6', req: true }), P('3V3', 'pwr-3v3', 'out', { volts: '3.3' })] },
  { cat: 'Power', id: 'pwr-buck12', name: '12V → 5V buck', shape: 'chip', color: 'orange', w: 160, h: 60, ports: [P('VIN', 'pwr-12v', 'in', { volts: '8-28', req: true }), P('5V', 'pwr-5v', 'out', { volts: '5' })] },
  { cat: 'Power', id: 'pwr-charger', name: 'Li-ion charger', shape: 'chip', color: 'red', w: 170, h: 60, ports: [P('VBUS', 'pwr-5v', 'in', { volts: '4.35-6.4' }), P('BAT', 'pwr-vbat', 'in', { volts: '3.0-4.2' }), P('SYS', 'pwr-vsys', 'out', { volts: '3.5-4.4' })] },
  { cat: 'Power', id: 'pwr-cell', name: 'Li-ion cell', shape: 'cylinder', color: 'amber', w: 150, h: 90, ports: [P('Cell', 'pwr-vbat', 'out', { volts: '3.0-4.2' })] },
  { cat: 'Power', id: 'pwr-pack48', name: '48V battery pack', shape: 'cylinder', color: 'amber', w: 160, h: 90, props: [['Chemistry', 'Li-ion 13S']], ports: [P('Pack', 'pwr-dc', 'out', { volts: '39-54.6' })] },
  { cat: 'Power', id: 'pwr-dcdc48', name: '48V → 12V DC-DC', shape: 'chip', color: 'orange', w: 170, h: 60, ports: [P('VIN', 'pwr-dc', 'in', { volts: '36-75', req: true }), P('12V', 'pwr-12v', 'out', { volts: '12' })] },
  { cat: 'Power', id: 'pwr-psu24', name: '24V DIN-rail supply', shape: 'rect', color: 'red', w: 170, h: 70, ports: [P('Mains', 'pwr-ac', 'in', { volts: '100-240' }), P('24V', 'pwr-dc', 'out', { volts: '24' })] },
  { cat: 'Power', id: 'pwr-psu12', name: '12V power supply', shape: 'rect', color: 'red', w: 160, h: 70, ports: [P('Mains', 'pwr-ac', 'in', { volts: '100-240' }), P('12V', 'pwr-12v', 'out', { volts: '12' })] },
  { cat: 'Networks', id: 'net-ecu', name: 'CAN node (ECU)', shape: 'chip', color: 'blue', w: 150, h: 70, ports: [P('CAN', 'com-can', 'bidir', { addr: '' }), P('12V', 'pwr-12v', 'in', { volts: '9-16' })] },
  { cat: 'Networks', id: 'net-gw', name: 'CAN gateway', shape: 'chip', color: 'violet', w: 170, h: 70, ports: [P('CAN A', 'com-can'), P('CAN B', 'com-can'), P('Ethernet', 'com-eth')] },
  { cat: 'Networks', id: 'net-switch', name: 'Ethernet switch', shape: 'rect', color: 'indigo', w: 180, h: 60, ports: [P('Port 1', 'com-eth'), P('Port 2', 'com-eth'), P('Port 3', 'com-eth'), P('Port 4', 'com-eth'), P('PoE in', 'pwr-poe', 'in')] },
  { cat: 'Mechanical', id: 'mech-bldc', name: 'BLDC motor', shape: 'cylinder', color: 'blue', w: 160, h: 110, ports: [P('Phases', 'pwr-3ph', 'in'), P('Shaft', 'mec-coupling'), P('Mount', 'mec-bolt'), P('Encoder', 'sig-enc', 'out')] },
  { cat: 'Mechanical', id: 'mech-gearbox', name: 'Gearbox', shape: 'rounded', color: 'teal', w: 170, h: 90, ports: [P('Input', 'mec-coupling'), P('Output', 'mec-key'), P('Flange', 'mec-adapter')] },
  { cat: 'Mechanical', id: 'mech-bearing', name: 'Bearing', shape: 'ellipse', color: 'violet', w: 130, h: 80, ports: [P('Bore', 'mec-press'), P('Housing', 'mec-bearing')] },
  { cat: 'Mechanical', id: 'mech-gear', name: 'Spur gear', shape: 'gear', color: 'teal', w: 110, h: 110, ports: [P('Mesh', 'mec-gear'), P('Bore', 'mec-key')] },
  { cat: 'Project', id: 'pm-task', name: 'Task', shape: 'rounded', color: 'blue', w: 180, h: 64, status: 'todo' },
  { cat: 'Project', id: 'pm-test', name: 'Test', shape: 'hexagon', color: 'amber', w: 180, h: 76, status: 'todo' },
  { cat: 'Project', id: 'pm-milestone', name: 'Milestone', shape: 'diamond', color: 'green', w: 150, h: 104 },
  { cat: 'Project', id: 'pm-deliv', name: 'Deliverable', shape: 'document', color: 'violet', w: 180, h: 76, status: 'todo' },
  { cat: 'Project', id: 'pm-person', name: 'Person', shape: 'person', color: 'pink', w: 170, h: 56 },
].map(p => ({ ...p, builtin: true }));
const userParts = () => { try { const v = JSON.parse(ls.get(PARTS_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch (_) { return []; } };
function saveUserParts(list) {
  if (ls.set(PARTS_KEY,JSON.stringify(list))) return true;
  toast('Parts library not saved. Browser storage is unavailable or full.'); return false;
}
let sampleSystem;
const allParts = () => [...BUILTIN_PARTS, ...userParts(), sampleSystem ||= exampleSystem()];
const partById = id => allParts().find(p => p.id === id) || null;
function partFromNode(n, base) {
  return { id: base?.id || uid('p'), cat: base?.cat || 'My parts', name: n.name, shape: n.shape, color: n.color, w: n.w, h: n.h,
    props: JSON.parse(JSON.stringify(n.props || [])), rail: n.rail && structuredClone(n.rail), budget: n.budget && structuredClone(n.budget), notes: n.notes || '', ports: JSON.parse(JSON.stringify(n.ports || [])), updated: Date.now() };
}
function nodeFromPart(part, pt) {
  const n = { id: uid('n'), name: part.name, shape: part.shape || 'rounded', color: part.color || 'slate', w: part.w || 150, h: part.h || 60,
    props: JSON.parse(JSON.stringify(part.props || [])), rail: part.rail && structuredClone(part.rail), budget: part.budget && structuredClone(part.budget), notes: part.notes || '', ports: JSON.parse(JSON.stringify(part.ports || [])), part: part.id, parent: null };
  if (part.status) n.status = part.status;
  n.x = snap(pt.x - n.w / 2); n.y = snap(pt.y - n.h / 2);
  return n;
}
let partSearch = '';
const openPartCats = new Set(['Subsystems', 'My parts', 'Electronics']);
function renderParts() {
  const el = $('#part-list'); if (!el) return;
  const q = partSearch.trim().toLowerCase();
  const list = allParts().filter(p => !q || p.name.toLowerCase().includes(q) || (p.cat || '').toLowerCase().includes(q) || p.system?.nodes.some(n=>n.name.toLowerCase().includes(q)) || (p.ports || []).some(x => x.name.toLowerCase().includes(q) || typeName(x.type).toLowerCase().includes(q)));
  const rank=c=>c==='Subsystems'?0:c==='My parts'?1:2;
  const cats = [...new Set(list.map(p => p.cat || 'My parts'))].sort((a,b)=>rank(a)-rank(b));
  el.innerHTML = cats.map(c => { const its = list.filter(p => (p.cat || 'My parts') === c);
    return `<details class="cat"${q || openPartCats.has(c) ? ' open' : ''} data-pcat="${esc(c)}"><summary>${esc(c)} <span class="n">${its.length}</span></summary><div class="tag-list">${its.map(p => `<button class="part-item${view.newPart === p.id ? ' on' : ''}" draggable="true" data-part="${p.id}" title="Drag onto the drawing, or click and then click the canvas (each click places another)">
      <svg viewBox="-5 -4 42 30" class="f-${p.color}"><g class="node">${shapeSVG(p.shape, 32, 22)}</g></svg>
      <span><span class="nm">${esc(p.name)}</span><span class="sg">${p.system?p.system.nodes.length+' boxes · '+p.system.edges.length+' links':(p.ports || []).length ? esc((p.ports || []).map(x => x.name).join(' · ')) : 'no ports'}</span></span>
      ${p.system ? (p.builtin?'':`<span class="pdel" data-part-del="${p.id}" title="Remove from library">✕</span>`) : p.builtin ? `<span class="pedit" data-part-copy="${p.id}" title="Make a new part starting from this one">⧉</span>` : `<span class="pedit" data-part-edit="${p.id}" title="Edit this part">✎</span><span class="pdel" data-part-del="${p.id}" title="Remove from library">✕</span>`}</button>`).join('')}</div></details>`; }).join('') || '<p class="hint-sm" style="padding:0 16px">No parts match.</p>';
}
/* ---- making and editing parts in the Parts pane
   A part can be made from scratch here (name, category, shape, colour, size, ports, properties,
   notes), an own part edited, or a built-in one used as the start of a new part. Saving puts it in
   the library; boxes in this drawing that came from it can be updated to match. */
const blankPart = () => ({ id: null, cat: 'My parts', name: '', shape: 'chip', color: view.newColor || 'blue', w: 170, h: 64, props: [], notes: '', ports: [] });
function openPartEditor(id, copy) {
  const src = id ? partById(id) : null;
  const d = src ? JSON.parse(JSON.stringify(src)) : blankPart();
  if (copy || src?.builtin) { d.id = null; d.cat = 'My parts'; d.name = (d.name || 'Part') + (copy ? ' (my version)' : ''); delete d.builtin; }
  d.ports = (d.ports || []).map(p => ({ ...p, id: p.id || uid('p') })); d.props = (d.props || []).map(x => [x[0] || '', x[1] || '']);
  view.partEd = d; view.newPart = null; if (view.tool === 'box') setTool('select');
  if (view.ltab !== 'parts') { view.ltab = 'parts'; ls.set('linkboard.ltab', 'parts'); renderPalette(); }
  renderPartEditor(); setTimeout(() => $('#part-ed [data-pe="name"]')?.focus(), 0);
}
function closePartEditor() { view.partEd = null; renderPartEditor(); }
function partPreview(d) {
  const k = Math.min(1, 210 / (d.w || 150), 110 / (d.h || 60)), w = (d.w || 150) * k, h = (d.h || 60) * k;
  return `<svg width="${w + 10}" height="${h + 10}" viewBox="-5 -5 ${w + 10} ${h + 10}" class="f-${d.color}"><g class="node">${shapeSVG(d.shape, w, h)}<text class="lbl" x="${w / 2}" y="${h / 2 + 4.5}" text-anchor="middle">${esc((d.name || 'New part').slice(0, 28))}</text></g></svg>
    <div class="pe-pchips">${d.ports.map(p => `<span><i style="background:var(--c-${typeColor(p.type)})"></i>${esc(p.name || 'port')}</span>`).join('') || '<span style="opacity:.6">no ports yet</span>'}</div>`;
}
function renderPartEditor() {
  const pane = $('#part-ed')?.closest('.lpane'), el = $('#part-ed'); if (!el) return;
  const d = view.partEd; pane.classList.toggle('editing', !!d);
  if (!d) { el.innerHTML = ''; renderParts(); return; }
  const editing = d.id && userParts().some(x => x.id === d.id), used = editing ? doc.nodes.filter(n => n.part === d.id).length : 0;
  const cats = [...new Set(allParts().map(x => x.cat || 'My parts'))];
  el.innerHTML = `<div class="ped"><h4>${editing ? 'Edit part' : 'New part'} <span class="aside">${esc(d.cat || 'My parts')}</span></h4>
    <div class="pe-prev" id="pe-prev">${partPreview(d)}</div>
    <label class="fld"><span>Name</span><input data-pe="name" value="${esc(d.name)}" placeholder="e.g. Pressure sensor"></label>
    <label class="fld"><span>Category</span><input data-pe="cat" value="${esc(d.cat || 'My parts')}" list="pe-cats"><datalist id="pe-cats">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist></label>
    <div class="fld"><span>Shape</span><div class="pe-shapes">${SHAPES.map(([sh, l]) => `<button class="shape-btn${d.shape === sh ? ' on' : ''}" data-pe-shape="${sh}" title="${esc(l)}"><svg viewBox="-5 -4 42 30" class="f-${d.color}"><g class="node">${shapeSVG(sh, 32, 22)}</g></svg></button>`).join('')}</div></div>
    <div class="fld"><span>Colour</span><div class="swatches" style="margin-top:0">${COLORS.map(c => `<button class="sw-btn${d.color === c ? ' on' : ''}" data-pe-color="${c}" style="background:var(--c-${c})" title="${c}"></button>`).join('')}</div></div>
    <div class="fld"><span>Size on the canvas</span><div class="pe-size"><input data-pe="w" type="number" min="40" step="10" value="${d.w}"> × <input data-pe="h" type="number" min="24" step="2" value="${d.h}"></div></div>
    <div class="sub-h">Ports <small>checked by Checks</small></div>
    ${d.ports.map((p, i) => { const pw = isPowerType(p.type), ad = ADDRESSED.has(p.type);
      return `<div class="portrow pe-port"><span class="pdot" style="background:var(--c-${typeColor(p.type)})"></span>
        <input data-pe-port="${i}" data-k="name" value="${esc(p.name)}" placeholder="Port name">
        <select data-pe-port="${i}" data-k="type" title="Type">${typeOptions(p.type)}</select>
        <button class="x" data-pe-act="port-del" data-i="${i}" title="Remove port">✕</button>
        <select data-pe-port="${i}" data-k="dir" title="Direction">${DIRS.map(([v, l]) => `<option value="${v}"${(p.dir || 'bidir') === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
        ${pw ? `<input data-pe-port="${i}" data-k="volts" value="${esc(p.volts || '')}" placeholder="${esc(DEFAULT_VOLTS[p.type] || 'V')} V" title="Voltage, or range like 4.5-5.5">` : ad ? `<input data-pe-port="${i}" data-k="addr" value="${esc(p.addr || '')}" placeholder="Address" title="Address or node ID. I2C accepts 72, 0x48, 7:72 or 10:72">` : `<input data-pe-port="${i}" data-k="max" value="${esc(p.max || '')}" placeholder="max —" title="How many connections it takes">`}
        <label class="preq" title="Must be connected"><input type="checkbox" data-pe-port="${i}" data-k="req"${p.req ? ' checked' : ''}>req</label></div>`; }).join('')}
    <div class="btns" style="margin-top:6px"><button class="btn sm" data-pe-act="port-add">＋ Port</button>${view.activeTag ? `<button class="btn sm" data-pe-act="port-add-active">＋ ${esc(activeTagName())} port</button>` : ''}</div>
    <div class="sub-h">Properties <small>part number, rating…</small></div>
    ${d.props.map((x, i) => `<div class="sigrow"><input data-pe-prop="${i}" data-k="0" value="${esc(x[0])}" placeholder="Key"><input data-pe-prop="${i}" data-k="1" value="${esc(x[1])}" placeholder="Value"><button class="x" data-pe-act="prop-del" data-i="${i}" title="Remove">✕</button></div>`).join('')}
    <div class="btns" style="margin-top:6px"><button class="btn sm" data-pe-act="prop-add">＋ Property</button></div>
    <label class="fld"><span>Notes</span><textarea data-pe="notes" placeholder="Anything worth knowing when it is placed">${esc(d.notes || '')}</textarea></label>
    ${used ? `<label class="chk"><input type="checkbox" id="pe-upd" checked> Also update the ${used} box${used === 1 ? '' : 'es'} in this drawing made from it</label>` : ''}
    <div class="warn" id="pe-warn"></div>
    <div class="btns"><button class="btn sm primary" data-pe-act="save">${editing ? 'Save changes' : 'Save to library'}</button><button class="btn sm" data-pe-act="save-place">Save and place</button><button class="btn sm" data-pe-act="cancel">Cancel</button></div></div>`;
}
function savePartFromEditor(place) {
  const d = view.partEd; if (!d) return;
  if (!d.name.trim()) { $('#pe-warn').textContent = 'Give the part a name first.'; $('#part-ed [data-pe="name"]').focus(); return; }
  const list = userParts(), i = d.id ? list.findIndex(x => x.id === d.id) : -1;
  const part = { id: i >= 0 ? d.id : uid('p'), cat: (d.cat || '').trim() || 'My parts', name: d.name.trim(), shape: d.shape, color: d.color,
    w: Math.max(40, Math.round(+d.w || 150)), h: Math.max(24, Math.round(+d.h || 60)), props: d.props.filter(x => x[0].trim()),
    rail: d.rail, budget: d.budget, notes: d.notes || '', ports: d.ports.map(p => ({ ...p, name: p.name.trim() || 'Port' })), updated: Date.now() };
  if (i >= 0) list[i] = part; else list.push(part);
  if (!saveUserParts(list)) return;
  const upd = i >= 0 && $('#pe-upd')?.checked, boxes = upd ? doc.nodes.filter(n => n.part === part.id) : [];
  if (boxes.length) mutate(() => boxes.forEach(n => { n.name = part.name; n.shape = part.shape; n.color = part.color; n.props = JSON.parse(JSON.stringify(part.props)); n.notes = part.notes;
    /* ports keep their ids, so connections stay on them */ n.ports = JSON.parse(JSON.stringify(part.ports)); }));
  openPartCats.add(part.cat); view.partEd = null; renderPartEditor();
  toast(i >= 0 ? `Part “${part.name}” saved${boxes.length ? `, and ${boxes.length} box${boxes.length === 1 ? '' : 'es'} updated` : ''}` : `“${part.name}” added to the parts library`);
  if (place) { view.newPart = part.id; setTool('box'); renderParts(); toast(`Click the canvas to place “${part.name}”`); }
}
function wirePartEditor() {
  const el = $('#part-ed'); if (!el || el._wired) return; el._wired = true;
  el.addEventListener('input', e => {
    const d = view.partEd, t = e.target; if (!d) return;
    if (t.dataset.pe) d[t.dataset.pe] = t.dataset.pe === 'w' || t.dataset.pe === 'h' ? +t.value : t.value;
    else if (t.dataset.pePort !== undefined && t.type !== 'checkbox' && t.tagName !== 'SELECT') d.ports[+t.dataset.pePort][t.dataset.k] = t.value;
    else if (t.dataset.peProp !== undefined) d.props[+t.dataset.peProp][+t.dataset.k] = t.value;
    $('#pe-prev').innerHTML = partPreview(d); if (t.dataset.pe === 'name') $('#pe-warn').textContent = '';
  });
  el.addEventListener('change', e => {
    const d = view.partEd, t = e.target; if (!d || t.dataset.pePort === undefined) return;
    const p = d.ports[+t.dataset.pePort];
    if (t.type === 'checkbox') p.req = t.checked;
    else if (t.tagName === 'SELECT') { p[t.dataset.k] = t.value; if (t.dataset.k === 'type' && isPowerType(t.value)) { if (!p.volts) p.volts = DEFAULT_VOLTS[t.value] || ''; if (!p.dir || p.dir === 'bidir') p.dir = 'in'; } renderPartEditor(); }
  });
  el.addEventListener('click', e => {
    const d = view.partEd; if (!d) return;
    const sh = e.target.closest('[data-pe-shape]'), co = e.target.closest('[data-pe-color]'), a = e.target.closest('[data-pe-act]');
    if (sh) { d.shape = sh.dataset.peShape; renderPartEditor(); return; }
    if (co) { d.color = co.dataset.peColor; renderPartEditor(); return; }
    if (!a) return; const i = +a.dataset.i;
    switch (a.dataset.peAct) {
      case 'port-add': d.ports.push({ id: uid('p'), name: '', type: '', dir: 'bidir' }); renderPartEditor(); $(`#part-ed [data-pe-port="${d.ports.length - 1}"][data-k="name"]`)?.focus(); break;
      case 'port-add-active': { const k = view.activeTag.kind === 'tpl' ? view.activeTag.id : typeKeyOfTag(tagById(view.activeTag.id)); d.ports.push({ id: uid('p'), name: typeName(k), type: k, dir: isPowerType(k) ? 'in' : 'bidir', ...(isPowerType(k) ? { volts: DEFAULT_VOLTS[k] || '' } : {}) }); renderPartEditor(); break; }
      case 'port-del': d.ports.splice(i, 1); renderPartEditor(); break;
      case 'prop-add': d.props.push(['', '']); renderPartEditor(); $(`#part-ed [data-pe-prop="${d.props.length - 1}"][data-k="0"]`)?.focus(); break;
      case 'prop-del': d.props.splice(i, 1); renderPartEditor(); break;
      case 'save': savePartFromEditor(false); break;
      case 'save-place': savePartFromEditor(true); break;
      case 'cancel': closePartEditor(); break;
    }
  });
  el.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); closePartEditor(); } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); savePartFromEditor(false); } e.stopPropagation(); });
  /* ✎ and ⧉ on the list's parts */
  $('#part-list').addEventListener('click', e => {
    const ed = e.target.closest('[data-part-edit]'), cp = e.target.closest('[data-part-copy]');
    if (ed || cp) { e.stopPropagation(); e.preventDefault(); openPartEditor((ed || cp).dataset.partEdit || cp.dataset.partCopy, !!cp); }
  }, true);
}
function saveAsPart(n, update) {
  const list = userParts();
  if (update) { const i = list.findIndex(p => p.id === n.part); if (i < 0) return; list[i] = partFromNode(n, list[i]); if (!saveUserParts(list)) return; toast(`Part “${n.name}” updated in the library`); }
  else { const p = partFromNode(n); list.push(p); if (!saveUserParts(list)) return; mutate(() => { n.part = p.id; }); toast(`Saved “${n.name}” to the parts library`); }
  renderParts(); renderInspector();
}

