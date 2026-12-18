/* ------------------------------------------------------------------ interface definitions
   Reusable connector & interface contracts with named pins, signals, directions,
   and voltage levels that can be applied to boxes or connections across diagrams. */
const IFACE_KEY = 'linkboard.interfaces';
const BUILTIN_INTERFACES = [
  {
    id: 'if-jstgh-i2c', name: 'JST-GH 4-pin (I²C + 3.3 V)', connector: 'SM04B-GHS-TB', cat: 'Communications', color: 'blue', builtin: true,
    pins: [
      { pin: '1', signal: '3V3', dir: 'power', volts: '3.3', desc: 'Regulated logic supply' },
      { pin: '2', signal: 'SDA', dir: 'bidir', volts: '3.3', desc: 'I²C data (open-drain)' },
      { pin: '3', signal: 'SCL', dir: 'out', volts: '3.3', desc: 'I²C clock' },
      { pin: '4', signal: 'GND', dir: 'gnd', volts: '0', desc: 'Ground reference' },
    ],
  },
  {
    id: 'if-db9-can', name: 'DB9 CAN (CiA 303-1)', connector: 'DE-9', cat: 'Communications', color: 'violet', builtin: true,
    pins: [
      { pin: '2', signal: 'CAN_L', dir: 'bidir', volts: '', desc: 'Dominant low differential' },
      { pin: '3', signal: 'CAN_GND', dir: 'gnd', volts: '0', desc: 'CAN ground' },
      { pin: '7', signal: 'CAN_H', dir: 'bidir', volts: '', desc: 'Dominant high differential' },
      { pin: '9', signal: 'CAN_V+', dir: 'power', volts: '12', desc: 'Optional bus supply' },
    ],
  },
  {
    id: 'if-swd-10', name: 'SWD 10-pin Cortex Debug', connector: '2×5 1.27 mm', cat: 'Signals', color: 'indigo', builtin: true,
    pins: [
      { pin: '1', signal: 'VTREF', dir: 'power', volts: '3.3', desc: 'Target reference voltage' },
      { pin: '2', signal: 'SWDIO', dir: 'bidir', volts: '3.3', desc: 'Serial wire data' },
      { pin: '3', signal: 'GND', dir: 'gnd', volts: '0', desc: 'Ground' },
      { pin: '4', signal: 'SWCLK', dir: 'in', volts: '3.3', desc: 'Serial wire clock' },
      { pin: '10', signal: 'nRESET', dir: 'in', volts: '3.3', desc: 'Active-low reset' },
    ],
  },
  {
    id: 'if-m12-pwr-can', name: 'M12 5-pin Power + CAN', connector: 'M12 A-coded', cat: 'Power', color: 'orange', builtin: true,
    pins: [
      { pin: '1', signal: 'SHIELD', dir: 'gnd', volts: '0', desc: 'Cable shield' },
      { pin: '2', signal: 'V+', dir: 'power', volts: '24', desc: '24 V DC supply' },
      { pin: '3', signal: 'GND', dir: 'gnd', volts: '0', desc: 'Power & signal return' },
      { pin: '4', signal: 'CAN_H', dir: 'bidir', volts: '', desc: 'CAN high' },
      { pin: '5', signal: 'CAN_L', dir: 'bidir', volts: '', desc: 'CAN low' },
    ],
  },
];

const userInterfaces = () => {
  try { const v = JSON.parse(ls.get(IFACE_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
};
function saveUserInterfaces(list) {
  if (ls.set(IFACE_KEY, JSON.stringify(list))) return true;
  toast('Interfaces not saved. Browser storage is unavailable or full.');
  return false;
}
const allInterfaces = () => [...BUILTIN_INTERFACES, ...userInterfaces()];
const ifaceById = id => allInterfaces().find(x => x.id === id) || null;

function ensureInterfaceTag(iface) {
  const existing = doc.tags.find(t => t.ifaceId === iface.id);
  if (existing) return existing.id;
  const tag = {
    id: uid('t'),
    src: null,
    ifaceId: iface.id,
    name: iface.name,
    cat: iface.cat || 'Interfaces',
    color: COLOR_DEF[iface.color] ? iface.color : 'blue',
    style: 'solid',
    arrow: 'both',
    signals: (iface.pins || []).map(p => ({
      id: uid('s'),
      name: p.signal,
      detail: `Pin ${p.pin}${p.dir ? ' · ' + p.dir : ''}${p.volts ? ' · ' + p.volts + ' V' : ''}${p.desc ? ' — ' + p.desc : ''}`,
      pin: p.pin,
      dir: p.dir || 'bidir',
    })),
    note: iface.connector ? `Connector: ${iface.connector}` : '',
  };
  doc.tags.push(tag);
  return tag.id;
}

function applyInterfaceToNode(nodeId, ifaceId) {
  const n = byId(nodeId), iface = ifaceById(ifaceId);
  if (!n || !iface) return;
  mutate(() => {
    const tagId = ensureInterfaceTag(iface);
    const typeKey = 'custom:' + iface.name.toLowerCase();
    n.interfaces = [...new Set([...(n.interfaces || []), iface.id])];
    if (!(n.ports || []).some(p => p.ifaceId === iface.id)) {
      (n.ports ||= []).push({ id: uid('p'), name: iface.connector || iface.name, type: typeKey, dir: 'bidir', ifaceId: iface.id });
    }
    if (iface.connector && !(n.props || []).some(p => p[0] === 'Connector' && p[1] === iface.connector)) {
      (n.props ||= []).push(['Connector', `${iface.connector} (${iface.pins.length}-pin)`]);
    }
    view.activeTag = { kind: 'tag', id: tagId };
  });
  toast(`Applied interface “${iface.name}” to ${n.name}`);
}

function applyInterfaceToEdge(edgeId, ifaceId) {
  const e = edgeById(edgeId), iface = ifaceById(ifaceId);
  if (!e || !iface) return;
  mutate(() => {
    const tagId = ensureInterfaceTag(iface);
    applyTag(e, tagId);
    const tag = tagById(tagId);
    e.ifaceId = iface.id;
    e.label = iface.connector || e.label;
    e.pinMap = [];
    for (const end of endsOf(e)) {
      for (const sig of tag.signals || []) {
        const spec = iface.pins.find(p => p.signal === sig.name);
        if (spec?.pin) e.pinMap.push({ node: end.node, signalId: sig.id, pin: spec.pin });
      }
    }
  });
  toast(`Applied interface “${iface.name}” (${iface.pins.length} pins mapped)`);
}

function interfaceInspectorHTML(kind, obj) {
  const list = allInterfaces();
  const cur = kind === 'edge' ? (obj.ifaceId || '') : '';
  return `<div class="sub-h">Interface definition <small>${list.length} saved</small></div>
    <div class="row" style="margin-top:6px">
      <select data-iface-pick="${kind}" style="flex:1;min-width:0">
        <option value="">— Apply interface… —</option>
        ${list.map(x => `<option value="${x.id}"${x.id === cur ? ' selected' : ''}>${esc(x.name)} (${x.pins.length}p)</option>`).join('')}
      </select>
      <button class="btn sm" data-act="iface-mgr">Manage</button>
    </div>`;
}

function openInterfaces(selectId = null) {
  const dlg = $('#dlg'), body = $('#dlg-body');
  $('#dlg-title').textContent = 'Interface definitions';
  dlg.className = 'wide';
  let curId = selectId || allInterfaces()[0]?.id || null;

  const draw = () => {
    const all = allInterfaces();
    const cur = all.find(x => x.id === curId) || all[0] || null;
    curId = cur?.id || null;
    const ro = !!cur?.builtin;
    body.innerHTML = `<div class="ev-mgr">
      <div class="ev-list">
        <div class="btns" style="margin-top:0;margin-bottom:8px">
          <button class="btn sm primary" data-ifm="new">+ New interface</button>
          ${cur ? '<button class="btn sm" data-ifm="copy">Duplicate</button>' : ''}
        </div>
        <div class="list">${all.map(x => `<div class="it${x.id === curId ? ' on' : ''}" data-ifm="pick" data-id="${x.id}"><span class="sw" style="background:var(--c-${x.color || 'blue'})"></span><span>${esc(x.name)}</span><span class="m">${x.pins.length}p</span></div>`).join('')}</div>
      </div>
      <div class="ev-ed">
        ${cur ? `
          <div class="row">
            <label class="fld" style="margin:0;flex:1"><span>Interface name</span><input data-iff="name" value="${esc(cur.name)}" ${ro ? 'disabled' : ''}></label>
            <label class="fld" style="margin:0;width:160px"><span>Connector</span><input data-iff="connector" value="${esc(cur.connector || '')}" placeholder="e.g. JST-GH 4-pin" ${ro ? 'disabled' : ''}></label>
            ${!ro ? '<button class="btn sm danger" data-ifm="del" style="align-self:flex-end">Delete</button>' : ''}
          </div>
          ${ro ? '<p class="hint-sm">Built-in interface. Click <b>Duplicate</b> to customise your own version.</p>' : ''}
          <div class="sub-h">Pinout <small>${cur.pins.length} pins</small></div>
          <div class="ev-steps">${cur.pins.map((p, i) => `<div class="ev-step-grid" data-pi="${i}" style="grid-template-columns:56px 1fr 90px 70px 1.2fr 26px">
            <input data-ifp="pin" value="${esc(p.pin)}" placeholder="Pin" ${ro ? 'disabled' : ''}>
            <input data-ifp="signal" value="${esc(p.signal)}" placeholder="Signal" ${ro ? 'disabled' : ''}>
            <select data-ifp="dir" ${ro ? 'disabled' : ''}>${['bidir', 'in', 'out', 'power', 'gnd'].map(d => `<option value="${d}"${(p.dir || 'bidir') === d ? ' selected' : ''}>${d}</option>`).join('')}</select>
            <input data-ifp="volts" value="${esc(p.volts || '')}" placeholder="V" ${ro ? 'disabled' : ''}>
            <input data-ifp="desc" value="${esc(p.desc || '')}" placeholder="Description" ${ro ? 'disabled' : ''}>
            ${!ro ? `<button class="x" data-ifm="rm-pin" data-i="${i}" title="Remove pin">✕</button>` : '<span></span>'}
          </div>`).join('')}</div>
          ${!ro ? '<div class="btns"><button class="btn sm" data-ifm="add-pin">+ Add pin</button></div>' : ''}
        ` : ''}
      </div>
    </div>`;

    const updateUser = fn => {
      const list = userInterfaces();
      const target = list.find(x => x.id === curId);
      if (!target) return;
      fn(target);
      saveUserInterfaces(list);
      renderInspector();
    };

    body.querySelectorAll('[data-ifm]').forEach(btn => btn.onclick = () => {
      const act = btn.dataset.ifm;
      if (act === 'pick') { curId = btn.dataset.id; draw(); }
      else if (act === 'new') {
        const list = userInterfaces();
        const ni = { id: uid('if'), name: 'Custom Interface', connector: 'Header', cat: 'Interfaces', color: 'teal', pins: [{ pin: '1', signal: 'SIG1', dir: 'bidir', volts: '3.3', desc: '' }] };
        list.push(ni); if (saveUserInterfaces(list)) { curId = ni.id; draw(); renderInspector(); }
      } else if (act === 'copy' && cur) {
        const list = userInterfaces();
        const cp = { ...structuredClone(cur), id: uid('if'), name: cur.name + ' (copy)', builtin: undefined };
        list.push(cp); if (saveUserInterfaces(list)) { curId = cp.id; draw(); renderInspector(); }
      } else if (act === 'del' && !ro) {
        saveUserInterfaces(userInterfaces().filter(x => x.id !== curId));
        curId = allInterfaces()[0]?.id || null; draw(); renderInspector();
      } else if (act === 'add-pin' && !ro) {
        updateUser(t => t.pins.push({ pin: String(t.pins.length + 1), signal: 'SIG' + (t.pins.length + 1), dir: 'bidir', volts: '', desc: '' }));
        draw();
      } else if (act === 'rm-pin' && !ro) {
        updateUser(t => t.pins.splice(+btn.dataset.i, 1));
        draw();
      }
    });

    if (!ro && cur) {
      body.querySelectorAll('[data-iff]').forEach(inp => inp.oninput = () => updateUser(t => { t[inp.dataset.iff] = inp.value; }));
      body.querySelectorAll('[data-pi]').forEach(row => {
        const i = +row.dataset.pi;
        row.querySelectorAll('[data-ifp]').forEach(inp => {
          const fn = () => updateUser(t => { t.pins[i][inp.dataset.ifp] = inp.value; });
          inp.tagName === 'SELECT' ? (inp.onchange = fn) : (inp.oninput = fn);
        });
      });
    }
  };
  draw();
  if (!dlg.open) dlg.showModal();
}
