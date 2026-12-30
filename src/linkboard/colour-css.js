/* ------------------------------------------------------------------ colour css */
function injectColorCSS() {
  let L = '', D = '', cls = '';
  for (const [k, [l, d]] of Object.entries(COLOR_DEF)) {
    L += `--c-${k}:${l};`; D += `--c-${k}:${d};`;
    const c = `var(--c-${k})`, mix = (p, base) => `color-mix(in srgb,${c} ${p}%,var(--${base}))`;
    cls += `.f-${k} .shape{fill:${mix(10, 'surface')};stroke:${mix(72, 'surface')}}
.f-${k}.venn .shape{fill:${c};stroke:${c}}
.f-${k}.container .shape{fill:${mix(4, 'canvas')};stroke:${mix(38, 'canvas')}}
.f-${k} .pins{stroke:${mix(72, 'surface')}}
.f-${k} .tab{fill:${mix(16, 'surface')};stroke:${mix(45, 'surface')}}
.f-${k} .ctitle{fill:${mix(82, 'ink')}}
.s-${k}{stroke:${c}}.t-${k}{fill:${c}}
.pf-${k}{fill:${mix(13, 'surface')}}.ps-${k}{stroke:${mix(32, 'surface')}}.pt-${k}{fill:${mix(80, 'ink')}}\n`;
  }
  const st = document.createElement('style');
  st.textContent = `:root{${L}}@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){${D}}}:root[data-theme="dark"]{${D}}\n${cls}`;
  document.head.appendChild(st);
}

/* ================================================================== logic tracking
   Boxes carry hidden tags -- PORTS -- saying what they can be connected with: a type (any tag), a
   direction, a voltage for power, an address for addressed buses, and how many connections the
   port takes. Connections attach to ports, and every connection is checked.

   The rules follow the module drawing generator's wiring rules (wiring.js mayJoin):
   - a port's type has a FAMILY. Two families on one connection is an error;
   - two kinds within one family (USB 2.0 onto USB-C) is a warning, which can be accepted;
   - a box with no ports says nothing, so it is never at fault (like a pin with no function);
   - power is checked by voltage: a supply outside what a load accepts is an error, two supplies
     at different voltages are a short, two at the same voltage are a warning. */
/* @inline shared/compatibility.js */
/* Fill in the ports of any end that has none, for the connection's type. Never changes a port
   that was chosen. */
function autoPorts(e) {
  const k = typeKeyOfTag(tagOf(e)); if (!k) return;
  const uses = portUses();
  const set = (idx, id) => { if (idx === 0) e.fromPort = id; else if (idx === 1) e.toPort = id; else e.taps[idx - 2].port = id; };
  for (const en of endsOf(e)) if (!en.port) { const p = bestPort(byId(en.node), k, uses); if (p) { set(en.idx, p.id); uses.set(en.node + ':' + p.id, (uses.get(en.node + ':' + p.id) || 0) + 1); } }
}
/* Two boxes with ports and no tag chosen: what could the connection be? One entry per type,
   best pair first. Pairs that would be an error, or a voltage that does not fit, are left out. */
/* @inline shared/choices.js */
/* While a connection is dragged: may this box take it? null = it says nothing either way. */
function mayConnect(from, n, k) {
  if (!n || n.id === from.id) return null;
  if (!n.ports?.length) return null;
  if (k) return familyOf(k) === null ? null : !!bestPort(n, k);
  if (!from.ports?.length) return null;
  return connectChoices(from, n).length > 0;
}
function tagIdForType(k) {
  if (!k) return null;
  if (TPL.has(k)) return ensureTagFromTemplate(k);
  const t = doc.tags.find(x => typeKeyOfTag(x) === k); if (t) return t.id;
  const nt = { id: uid('t'), src: null, name: k.startsWith('custom:') ? k.slice(7) : k, cat: 'Custom', color: 'pink', style: 'solid', arrow: 'both', signals: [{ name: k.startsWith('custom:') ? k.slice(7) : k, detail: '' }], note: '' };
  doc.tags.push(nt); return nt.id;
}

/* ------------------------------------------------------------------ the checks */
/* @inline shared/rules.js */
const worst = list => !list?.length ? null : list.some(p => p.sev === 'error') ? 'error' : 'warning';
function problemsHTML(list) {
  if (!list.length) return '';
  return `<div class="probs">${list.map(p => `<div class="prob ${p.sev}${p.accepted ? ' acc' : ''}"><span class="pi">${p.sev === 'error' ? '✕' : '!'}</span><span class="pm">${esc(p.msg)}</span>${EDIT && p.sev !== 'error' ? `<button class="linkbtn" data-act="accept" data-key="${esc(p.key)}" data-host="${p.edge || p.node}">${p.accepted ? 'Undo' : 'Accept'}</button>` : ''}</div>`).join('')}</div>`;
}
const problemsFor = (edgeId, nodeId) => lastChecks.all.filter(p => (edgeId && p.edge === edgeId) || (nodeId && p.node === nodeId));
function openChecks() {
  runChecks();
  if (!lastChecks.all.length) { toast(`✓ ${countOf(doc.edges.length, 'connection')} checked. No problems found.`); return; }
  const live = lastChecks.all.filter(p => !p.accepted), acc = lastChecks.all.filter(p => p.accepted);
  const row = p => `<div class="prob ${p.sev}${p.accepted ? ' acc' : ''}"><span class="pi">${p.sev === 'error' ? '✕' : '!'}</span><span class="pm">${esc(p.msg)}</span><button class="linkbtn" data-dlg-act="show" data-id="${p.edge || p.node}">Show</button>${EDIT && p.sev !== 'error' ? `<button class="linkbtn" data-dlg-act="accept" data-key="${esc(p.key)}" data-host="${p.edge || p.node}">${p.accepted ? 'Undo' : 'Accept'}</button>` : ''}</div>`;
  $('#dlg-title').textContent = 'Checks';
  $('#dlg-body').innerHTML = `<p class="hint-sm" style="margin-top:0">Ports are the connection types a box takes. A connection is checked against the ports at its ends: types must share a family, power must fit the voltage a load accepts, point-to-point ports take one connection, and addresses on a bus must differ. Boxes without ports are never at fault.</p>
    ${live.length ? `<div class="probs big">${live.sort((a, b) => (a.sev === 'error' ? 0 : 1) - (b.sev === 'error' ? 0 : 1)).map(row).join('')}</div>` : '<p style="margin:14px 0 0;font-weight:600;color:var(--st-done)">✓ No problems found.</p>'}
    ${acc.length ? `<details style="margin-top:14px"><summary class="hint-sm" style="cursor:pointer">Accepted (${acc.length})</summary><div class="probs big">${acc.map(row).join('')}</div></details>` : ''}`;
  $('#dlg').className = ''; $('#dlg').showModal();
}
function toggleAccept(hostId, key) {
  const host = edgeById(hostId) || byId(hostId); if (!host) return;
  mutate(() => { host.accept = host.accept || []; const i = host.accept.indexOf(key); if (i >= 0) host.accept.splice(i, 1); else host.accept.push(key); });
}
function focusOn(id) {
  const n = byId(id), it = lastRoutes.get(id);
  let b = n ? box(n) : null;
  if (!b && it?.result) { const ps = it.result.paths.flatMap(p => p.pts); const x0 = Math.min(...ps.map(p => p.x)), y0 = Math.min(...ps.map(p => p.y)); b = { x: x0, y: y0, w: Math.max(...ps.map(p => p.x)) - x0, h: Math.max(...ps.map(p => p.y)) - y0 }; }
  if (!b) return;
  const r = stageRect(), m = insets(); view.k = Math.max(view.k, .8);
  view.tx = m.l + (r.width - m.l - m.r) / 2 - (b.x + b.w / 2) * view.k; view.ty = m.t + (r.height - m.t - m.b) / 2 - (b.y + b.h / 2) * view.k;
  view.sel = new Set([id]); render();
}

/* ------------------------------------------------------------------ ports in the inspector */
const DIRS = [['bidir', '↔ Both'], ['in', '→ In'], ['out', '← Out'], ['passive', '· Passive']];
function typeOptions(cur) {
  let h = `<option value="">— Any —</option>`;
  for (const g of PALETTE) h += `<optgroup label="${esc(g.cat)}">${g.items.map(i => `<option value="${i[0]}"${cur === i[0] ? ' selected' : ''}>${esc(i[1])}</option>`).join('')}</optgroup>`;
  const customs = [...new Set(doc.tags.filter(t => !t.src).map(typeKeyOfTag))];
  if (cur && !TPL.has(cur) && !customs.includes(cur)) customs.push(cur);
  if (customs.length) h += `<optgroup label="Custom">${customs.map(k => `<option value="${esc(k)}"${cur === k ? ' selected' : ''}>${esc(typeName(k))}</option>`).join('')}</optgroup>`;
  return h;
}
function portsSection(n) {
  const ports = n.ports || [], uses = portUses();
  const part = n.part && partById(n.part);
  return `<div class="sub-h">Ports <small>what may connect here · used by Checks</small></div>
    ${ports.map((p, i) => { const pw = isPowerType(p.type), ad = ADDRESSED.has(p.type), u = uses.get(n.id + ':' + p.id) || 0, max = portMax(p);
      return `<div class="portrow"><span class="pdot" style="background:var(--c-${typeColor(p.type)})"></span>
        <input data-f="n.port" data-i="${i}" data-part="name" value="${esc(p.name)}" placeholder="Port name">
        <select data-f="n.port" data-i="${i}" data-part="type" title="Type">${typeOptions(p.type)}</select>
        <button class="x" data-act="port-del" data-i="${i}" title="Remove port">✕</button>
        <select data-f="n.port" data-i="${i}" data-part="dir" title="Direction">${DIRS.map(([v, l]) => `<option value="${v}"${(p.dir || 'bidir') === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
        ${pw ? `<input data-f="n.port" data-i="${i}" data-part="volts" value="${esc(p.volts || '')}" placeholder="${esc(DEFAULT_VOLTS[p.type] || 'V')} V" title="Voltage, or range like 4.5-5.5">` : ad ? `<input data-f="n.port" data-i="${i}" data-part="addr" value="${esc(p.addr || '')}" placeholder="Address" title="Address or node ID. I2C accepts 72, 0x48, 7:72 or 10:72">` : `<input data-f="n.port" data-i="${i}" data-part="logicV" value="${esc(p.logicV || '')}" placeholder="Logic V" title="Logic voltage domain (e.g. 3.3, 5, 1.8-3.3)">`}
        <span class="puse" title="Connections on this port">${u}${max ? '/' + max : ''}</span>
        <label class="preq" title="Must be connected"><input type="checkbox" data-f="n.port" data-i="${i}" data-part="req"${p.req ? ' checked' : ''}>req</label></div>`; }).join('')}
    <div class="btns" style="margin-top:6px"><button class="btn sm" data-act="port-add">＋ Port</button>${view.activeTag ? `<button class="btn sm" data-act="port-add-active">＋ ${esc(activeTagName())} port</button>` : ''}</div>
    <div class="sub-h">Part library <small>${part ? esc(part.name) : 'not from the library'}</small></div>
    <div class="btns" style="margin-top:6px">${part && !part.builtin ? '<button class="btn sm" data-act="part-update">Update part from this box</button>' : ''}<button class="btn sm" data-act="part-save">Save as new part</button></div>`;
}
function endPortSelect(e, en, n) {
  if (!n?.ports?.length) return '<span class="hint-sm" style="margin:0">no ports</span>';
  const tk = typeKeyOfTag(tagOf(e));
  return `<select data-f="e.port" data-i="${en.idx}" title="Port on ${esc(n.name)}"><option value="">— no port —</option>${n.ports.map(p => { const c = tk ? compatible(p.type, tk) : { ok: true };
    return `<option value="${p.id}"${en.port === p.id ? ' selected' : ''}>${c.ok ? (c.sev ? '! ' : '') : '✕ '}${esc(p.name)} · ${esc(typeName(p.type))}</option>`; }).join('')}</select>`;
}

