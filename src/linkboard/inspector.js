/* ------------------------------------------------------------------ inspector */
const seg = (act, cur, opts) => `<div class="seg">${opts.map(([v, l]) => `<button data-act="${act}" data-v="${v}" class="${cur === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
const swatches = (act, cur) => `<div class="swatches" style="margin-top:0">${COLORS.map(c => `<button class="sw-btn${cur === c ? ' on' : ''}" data-act="${act}" data-v="${c}" style="background:var(--c-${c})" title="${c}"></button>`).join('')}</div>`;
const routeIcon = k => `<svg viewBox="0 0 28 12"><path d="${{ ortho: 'M2,10H13V2H26', curved: 'M2,10C15,10 13,2 26,2', straight: 'M2,10L26,2' }[k]}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
const ROUTE_OPTS = [['ortho', routeIcon('ortho')], ['curved', routeIcon('curved')], ['straight', routeIcon('straight')]];
const BUS_OPT = ['bus', '<svg viewBox="0 0 28 12"><path d="M1,6H27M8,6V1M14,6V11M20,6V1" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>'];
const sideOpts = v => ['', 'top', 'right', 'bottom', 'left'].map(x => `<option value="${x}"${(v || '') === x ? ' selected' : ''}>${x ? x[0].toUpperCase() + x.slice(1) : 'Auto'}</option>`).join('');
const lineIcon = (style, arrow) => `<svg viewBox="0 0 28 10"><line x1="${arrow === 'both' ? 6 : 2}" y1="5" x2="${arrow === 'none' ? 26 : 21}" y2="5" stroke="currentColor" stroke-width="1.8" stroke-dasharray="${style === 'dashed' ? '5 3' : style === 'dotted' ? '1 3' : ''}"/>${arrow !== 'none' ? '<path d="M20,1 L27,5 L20,9z" fill="currentColor"/>' : ''}${arrow === 'both' ? '<path d="M8,1 L1,5 L8,9z" fill="currentColor"/>' : ''}</svg>`;

function renderInspector() {
  const ids = [...view.sel];
  let h;
  if (ids.length > 1) h = inspMulti(ids);
  else if (ids.length === 1) {
    const id = ids[0];
    h = byId(id) ? (EDIT ? inspNode(byId(id)) : roNode(byId(id)))
      : edgeById(id) ? (EDIT ? (routeOf(edgeById(id)) === 'bus' ? inspBusLine(edgeById(id)) : inspEdge(edgeById(id))) : roEdge(edgeById(id)))
      : tagById(id) ? (EDIT ? inspTagOnly(tagById(id)) : '')
      : zoneById(id) ? (EDIT ? inspZone(zoneById(id)) : '') : inspDoc();
  } else h = EDIT ? inspDoc() : roDoc();
  insp.innerHTML = traceInspector(ids) + h + engineeringInspector(ids);
  if(EDIT&&ids.length===1)drawingBlock(ids[0]);
  if(EDIT&&!ids.length)drawingScenarios();
  arrangeDetails(ids);
}
function inspDoc() {
  const used = new Map(); for (const e of doc.edges) if (e.tag) used.set(e.tag, (used.get(e.tag) || 0) + 1);
  return `<div class="sec"><h3><span class="kind">Diagram</span></h3>
    <label class="fld"><span>Title</span><input data-f="d.title" value="${esc(doc.title)}"></label>
    <label class="fld"><span>Description</span><textarea data-f="d.desc" placeholder="What is this diagram for?">${esc(doc.desc)}</textarea></label>
    <div class="stat"><div><b>${doc.nodes.length}</b>boxes</div><div><b>${doc.edges.length}</b>connections</div><div><b>${doc.tags.length}</b>types</div></div></div>
    <div class="sec"><h4>Connections</h4>
    <div class="fld" style="margin-top:0"><span>Default route</span>${seg('doc-route', doc.routing, ROUTE_OPTS.map(([k, ic]) => [k, ic + ({ ortho: 'Elbow', curved: 'Curved', straight: 'Straight' }[k])]))}</div>
    <label class="chk"><input type="checkbox" data-f="d.hops"${doc.hops ? ' checked' : ''}> Line jumps where connections cross</label>
    <div class="sub-h">Routing settings</div>
    ${[['corner', 'Corner radius', 0, 24], ['lane', 'Lane spacing', 6, 30], ['lead', 'Lead-out from boxes', 8, 48], ['bend', 'Avoid corners', 10, 120]].map(([k, l, lo, hi]) => `<label class="rng"><span>${l}</span><input type="range" min="${lo}" max="${hi}" step="1" data-f="d.ro" data-k="${k}" value="${doc.routeOpts[k]}"><output>${doc.routeOpts[k]}</output></label>`).join('')}
    <label class="chk"><input type="checkbox" data-f="d.showPorts"${doc.showPorts ? ' checked' : ''}> Show port names on boxes</label>
    <div class="btns"><button class="btn sm" data-act="tidy">Tidy all routes</button><button class="btn sm" data-act="clear-all-wp">Reset hand edits</button></div>
    <div class="btns" style="margin-top:8px"><button class="btn sm" data-act="zone-tool" data-v="channel">+ Routing channel</button><button class="btn sm" data-act="zone-tool" data-v="keepout">+ Keep-out</button></div>
    <p class="hint-sm">Draw a channel where you want connections to gather, or a keep-out where none may pass. Routes stay put until something they touch moves; <b>Tidy</b> routes everything afresh.</p></div>
    <div class="sec"><h4>Plan</h4>
    <div class="row"><label class="fld" style="margin:0"><span>Project start</span><input type="date" data-f="d.pm" data-k="start" value="${esc(doc.pm.start || '')}"></label><label class="fld" style="margin:0"><span>Hours / day</span><input type="number" min="1" max="24" data-f="d.pm" data-k="hoursPerDay" value="${doc.pm.hoursPerDay}"></label><label class="fld" style="margin:0"><span>Hours / week</span><input type="number" min="1" max="80" data-f="d.pm" data-k="capacity" value="${doc.pm.capacity}"></label></div>
    <p class="hint-sm">Open <b>Summary</b> for the timeline and each person's weekly workload.</p></div>
    <div class="sec"><h4>Connection types in this diagram <button class="btn sm" data-act="tag-new">+ New</button></h4>
    ${doc.tags.length ? `<div class="list">${doc.tags.map(t => `<div class="it" data-act="sel" data-id="${t.id}"><span class="sw" style="background:var(--c-${t.color})"></span>${esc(t.name)}<span class="m">${t.signals.length} sig · ${used.get(t.id) || 0} use</span></div>`).join('')}</div>` : '<p class="hint-sm">Choose a connection type in Insert, then connect boxes.</p>'}</div>
    <div class="sec"><h4>How to</h4><ul class="tips">
      <li>Double-click the canvas (or <kbd>B</kbd>) to add a box; double-click a box to rename.</li>
      <li>Drag from a blue dot on a box's edge to another box to connect them — or release on an existing line to branch it into a bus.</li>
      <li>Select a connection and drag its grips to move a run; drag a junction dot to place a split.</li>
      <li>Drag a box fully inside another to nest it; use <b>−</b> on a container to collapse it.</li>
      <li>Click the name on a connection to reveal the individual signals.</li>
      <li>Shift-click to multi-select, <kbd>Ctrl</kbd>+<kbd>D</kbd> duplicates, <kbd>F</kbd> fits the view.</li>
    </ul></div>`;
}
function roDoc() {
  return `<div class="sec"><h3>${esc(doc.title)}</h3>${doc.desc ? `<p style="white-space:pre-wrap;margin:8px 0 0">${esc(doc.desc)}</p>` : ''}
  <div class="stat"><div><b>${doc.nodes.length}</b>boxes</div><div><b>${doc.edges.length}</b>connections</div><div><b>${doc.tags.length}</b>types</div></div>
  <p class="hint-sm">Tap a box or connection for details. Click the name on a connection to show its signals; use <b>Signals</b> in the toolbar to show all of them.</p></div>`;
}
function connList(n) {
  const es = doc.edges.filter(e => endNodes(e).includes(n.id));
  if (!es.length) return '';
  return `<div class="sub-h">Connections <small>${es.length}</small></div><div class="list">${es.map(e => {
    const others = endNodes(e).filter(x => x !== n.id).map(x => byId(x)?.name), t = tagOf(e), bus = others.length > 1;
    const dir = bus ? '⑂' : e.arrow === 'both' ? '↔' : e.arrow === 'end' ? (e.from === n.id ? '→' : '←') : '—';
    return `<div class="it" data-act="sel" data-id="${e.id}"><span class="sw" style="background:var(--c-${t?.color || 'slate'})"></span>${esc(t?.name || e.label || 'Link')}<span class="m">${dir} ${esc(others.join(', '))}</span></div>`;
  }).join('')}</div>`;
}
function inspNode(n) {
  const cont = isContainer(n), bad = new Set([n.id, ...descendants(n.id).map(d => d.id)]);
  const parents = treeOrder().filter(([x]) => !bad.has(x.id));
  return `<div class="sec"><h3><span class="kind">Box</span>${n.part ? `<span class="partchip">${esc(partById(n.part)?.name || 'part')}</span>` : ''}</h3>
    ${problemsHTML(problemsFor(null, n.id))}
    <label class="fld"><span>Name</span><input data-f="n.name" value="${esc(n.name)}"></label>
    ${isContainer(n)?`<div class="btns" style="margin-top:6px"><button class="btn sm" data-act="drill-in">Drill down</button><button class="btn sm" data-act="explode-view">${view.exploded?.rootId === n.id ? 'Collapse exploded view' : 'Explode view'}</button><button class="btn sm" data-act="auto-layout-cont">Auto-layout</button><button class="btn sm" data-act="system-present">Present subsystem</button><button class="btn sm" data-act="system-save">Save subsystem</button></div>`:''}
    ${boxRailHTML([n])}
    <div class="fld"><span>Shape</span><div class="mini-shapes">${SHAPES.map(([s, l]) => `<button class="shape-btn${n.shape === s ? ' on' : ''}" data-act="shape" data-v="${s}" title="${l}"><svg viewBox="-5 -4 42 30" class="f-${n.color}"><g class="node">${shapeSVG(s, 32, 22)}</g></svg></button>`).join('')}</div></div>
    <div class="fld"><span>Colour</span>${swatches('color', n.color)}</div>
    <label class="fld"><span>Inside</span><select data-f="n.parent"><option value="">— Top level —</option>${parents.map(([p, d]) => `<option value="${p.id}"${n.parent === p.id ? ' selected' : ''}>${' '.repeat(d)}${esc(p.name)}</option>`).join('')}</select></label>
    ${cont ? `<label class="chk"><input type="checkbox" data-f="n.collapsed"${n.collapsed ? ' checked' : ''}> Collapse (hide ${descendants(n.id).length} inside)</label><label class="chk"><input type="checkbox" data-f="n.autoResize"${n.autoResize ? ' checked' : ''}> Auto-resize to fit contents</label>` : ''}
    <div class="row" style="margin-top:6px"><label class="fld" style="margin:0"><span>Icon</span><input data-f="n.icon" value="${esc(n.icon || '')}" placeholder="e.g. ⚡, ⚙, 📡"></label><label class="fld" style="margin:0"><span>Risk / health</span><select data-f="n.risk"><option value="">None</option><option value="low"${n.risk === 'low' ? ' selected' : ''}>Low risk (green)</option><option value="med"${n.risk === 'med' ? ' selected' : ''}>Medium risk (amber)</option><option value="high"${n.risk === 'high' ? ' selected' : ''}>High risk (red)</option></select></label></div>
    <label class="fld"><span>Notes <small style="font-weight:500">supports Markdown</small></span><textarea data-f="n.notes" placeholder="Details, part numbers, decisions…">${esc(n.notes || '')}</textarea></label>
    <div class="sub-h">Properties <small>shown on hover</small></div>
    ${(n.props || []).map((p, i) => `<div class="sigrow"><input data-f="n.prop" data-i="${i}" data-part="0" value="${esc(p[0])}" placeholder="Key"><input data-f="n.prop" data-i="${i}" data-part="1" value="${esc(p[1])}" placeholder="Value"><button class="x" data-act="prop-del" data-i="${i}" title="Remove">✕</button></div>`).join('')}
    <div class="btns" style="margin-top:6px"><button class="btn sm" data-act="prop-add">+ Property</button></div>
    ${portsSection(n)}
    ${interfaceInspectorHTML('node', n)}
    ${variantInspectorHTML(n)}
    ${annotationInspectorHTML('node', n.id)}
    <div class="sub-h">Project</div>
    <div class="row" style="margin-top:6px"><label class="fld" style="margin:0"><span>Owner</span><input data-f="n.owner" value="${esc(n.owner || '')}" placeholder="Name"></label><label class="fld" style="margin:0"><span>Hours</span><input type="number" min="0" step="0.5" data-f="n.hours" value="${n.hours ?? ''}"></label></div>
    <div class="row" style="margin-top:6px"><label class="fld" style="margin:0"><span>Status</span><select data-f="n.status">${STATUSES.map(([v, l]) => `<option value="${v}"${(n.status || '') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label><label class="fld" style="margin:0"><span>Due</span><input type="date" data-f="n.due" value="${esc(n.due || '')}"></label></div>
    <div class="row" style="margin-top:6px"><label class="fld" style="margin:0"><span>Start (optional)</span><input type="date" data-f="n.start" value="${esc(n.start || '')}"></label><label class="fld" style="margin:0"><span>Planned</span><input disabled value="${(() => { const r = schedule().rows.find(x => x.n.id === n.id); return r ? fmtD(r.es) + ' → ' + fmtD(r.ef) : '—'; })()}"></label></div>
    ${cont ? (() => { const pg = progressOf(n); return pg.total ? `<p class="hint-sm">Contents: <b>${pct(pg)}% done</b>${hours(n) ? ` of <b>${fmtH(hours(n))}</b>` : ''}</p>` : ''; })() : ''}
    ${connList(n)}
    <div class="btns">${cont ? '<button class="btn sm" data-act="fit">Fit to contents</button>' : ''}${!cont && (n.shape === 'chip' || n.firmware) ? '<button class="btn sm" data-act="fw-res">Firmware resources…</button>' : ''}<button class="btn sm" data-act="dup">Duplicate</button><button class="btn sm danger" data-act="del">Delete${cont ? ' with contents' : ''}</button></div></div>`;
}
function roNode(n) {
  const cont = isContainer(n);
  const kv = [];
  if (n.owner) kv.push(['Owner', esc(n.owner)]);
  if (n.hours) kv.push(['Hours', fmtH(+n.hours)]);
  if (cont && hours(n)) kv.push(['Total', fmtH(hours(n))]);
  if (n.status) kv.push(['Status', STATUSES.find(s => s[0] === n.status)?.[1]]);
  if (n.due) kv.push(['Due', esc(n.due)]);
  for (const [k, v] of n.props || []) kv.push([esc(k), esc(v)]);
  return `<div class="sec"><h3><span class="sw" style="background:var(--c-${n.color})"></span>${esc(n.name)}</h3>
    ${n.parent ? `<p class="hint-sm">Inside <b>${esc(byId(n.parent)?.name)}</b></p>` : ''}
    ${kv.length ? `<dl class="kv">${kv.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>` : ''}
    ${n.notes ? `<div class="ro-sec"><div class="k">Notes</div><div class="md-notes">${typeof renderMarkdown === 'function' ? renderMarkdown(n.notes) : esc(n.notes)}</div></div>` : ''}
    ${cont ? `<div class="btns"><button class="btn sm" data-act="explode-view">${view.exploded?.rootId === n.id ? 'Collapse exploded view' : 'Explode view'}</button><button class="btn sm" data-act="toggle-collapse">${n.collapsed ? 'Expand contents' : 'Collapse contents'}</button></div>` : ''}
    ${connList(n)}</div>`;
}
const DIR_GLYPH = { out: '→', in: '←', bidir: '↔' };
/* With a connection given, signals it leaves out are struck through. */
function sigTable(t, e = null) {
  const all = effectiveSignals(t);
  return all.length ? `<table class="sigs">${all.map(s => { const off = e && omittedAt(e, s.id, null);
    const sp = e?.sigPins?.[s.id]; const pinTxt = sp && (sp.from || sp.to) ? ` <span class="dirg">${esc(sp.from || '?')}→${esc(sp.to || '?')}</span>` : '';
    return `<tr${off ? ' class="off" title="Not carried by this connection"' : ''}><td>${esc(s.name)}${DIR_GLYPH[sigDir(t, s)] ? ` <span class="dirg">${DIR_GLYPH[sigDir(t, s)]}</span>` : ''}${pinTxt}</td><td>${esc(s.detail)}</td></tr>`; }).join('')}</table>` : '';
}
function sigPinSection(e) {
  const list = sigs(e); if (!list.length || (e.taps || []).length > 0) return '';
  const aName = byId(e.from)?.name || 'From', bName = byId(e.to)?.name || 'To';
  return `<details class="sub-det"${e.sigPins && Object.keys(e.sigPins).length ? ' open' : ''}><summary>Pin mapping per signal <small>${list.length}</small></summary>
    <div class="pinmap-grid"><span class="pm-h">Signal</span><span class="pm-h">${esc(aName)}</span><span class="pm-h">${esc(bName)}</span>
    ${list.map(s => { const sp = e.sigPins?.[s.id] || {}; return `<span class="pm-s">${esc(s.name)}</span>
      <input data-f="e.sigpin" data-sid="${s.id}" data-part="from" value="${esc(sp.from || '')}" placeholder="pin">
      <input data-f="e.sigpin" data-sid="${s.id}" data-part="to" value="${esc(sp.to || '')}" placeholder="pin">`; }).join('')}</div></details>`;
}
function physSection(e) {
  const p = e.phys || {};
  const has = p.cable || p.length || p.gauge || p.connector || p.shield;
  return `<details class="sub-det"${has ? ' open' : ''}><summary>Physical properties</summary>
    <div class="row" style="margin-top:6px"><label class="fld" style="margin:0"><span>Cable type</span><input data-f="e.phys" data-k="cable" value="${esc(p.cable || '')}" placeholder="e.g. Twisted pair"></label>
    <label class="fld" style="margin:0"><span>Length</span><input data-f="e.phys" data-k="length" value="${esc(p.length || '')}" placeholder="e.g. 1.5 m"></label></div>
    <div class="row" style="margin-top:6px"><label class="fld" style="margin:0"><span>Gauge</span><input data-f="e.phys" data-k="gauge" value="${esc(p.gauge || '')}" placeholder="e.g. 22 AWG"></label>
    <label class="fld" style="margin:0"><span>Connector</span><input data-f="e.phys" data-k="connector" value="${esc(p.connector || '')}" placeholder="e.g. JST-GH 4p"></label></div>
    <label class="chk" style="margin-top:6px"><input type="checkbox" data-f="e.phys" data-k="shield"${p.shield ? ' checked' : ''}> Shielded</label></details>`;
}
const endsText = e => { const ns = endNodes(e).map(id => esc(byId(id)?.name)); if (routeOf(e) === 'bus') return ns.length ? `Bus line · ${ns.join(', ')}` : 'Bus line, no boxes yet'; return ns.length > 2 ? `${ns[0]} ⑂ ${ns.slice(1).join(', ')}` : `${ns[0]} ${e.arrow === 'both' ? '↔' : e.arrow === 'end' ? '→' : '—'} ${ns[1]}`; };
function endsSection(e) {
  const ends = endsOf(e), bus = ends.length > 2;
  let h = '';
  if (bus) {
    h += `<div class="sub-h">Branches <small>${ends.length} ends</small></div>`;
    h += ends.map(en => `<div class="endrow"><b data-act="sel" data-id="${en.node}" title="${esc(byId(en.node)?.name)}">${esc(byId(en.node)?.name)}</b><select data-f="e.end" data-i="${en.idx}" data-part="side" title="Side it leaves from">${sideOpts(en.side)}</select><input data-f="e.end" data-i="${en.idx}" data-part="label" value="${esc(en.label || '')}" placeholder="pin"><button class="x" data-act="end-del" data-i="${en.idx}" title="Remove this end">✕</button><div class="eport">${endPortSelect(e, en, byId(en.node))}</div></div>`).join('');
  }
  h += `<div class="btns" style="margin-top:10px"><button class="btn sm" data-act="add-branch">＋ Add branch</button>${e.hub ? '<button class="btn sm" data-act="clear-hub">Let the router place the junction</button>' : ''}</div>`;
  h += `<p class="hint-sm">${bus ? 'Drag a junction dot to place the split yourself. Elbow routing draws a trunk with T-branches; curved and straight draw a Y from one hub.' : 'Or drag from another box\'s edge dot and release on this line to branch it.'}</p>`;
  return h;
}
function inspBusLine(e) {
  const t = tagOf(e), it = lastRoutes.get(e.id), H = it?.bl ? it.bl.H : (e.bus?.axis || 'h') === 'h', ends = endsOf(e);
  const uses = t ? doc.edges.filter(x => x.tag === t.id).length : 0, b = e.bus || {};
  return `<div class="sec"><h3><span class="kind">Bus line</span></h3>
    ${problemsHTML(problemsFor(e.id))}
    <p class="hint-sm">${ends.length ? `${ends.length} box${ends.length === 1 ? '' : 'es'} hang off this line.` : 'No boxes on this line yet.'}</p>
    <div class="fld"><span>Add a box</span><div class="btns" style="margin-top:0"><button class="btn sm primary" data-act="bus-add" data-v="-1">＋ ${H ? 'Above' : 'Left'}</button><button class="btn sm primary" data-act="bus-add" data-v="1">＋ ${H ? 'Below' : 'Right'}</button></div></div>
    <p class="hint-sm">Or click a ＋ beside the selected line, or drag from any box's edge dot onto the line. New boxes use the last shape and colour you picked.</p>
    <label class="fld"><span>Connection type</span><select data-f="e.tag"><option value="">— None —</option>${doc.tags.map(x => `<option value="${x.id}"${e.tag === x.id ? ' selected' : ''}>${esc(x.name)}${x.cat ? ' · ' + esc(x.cat) : ''}</option>`).join('')}</select></label>
    ${interfaceInspectorHTML('edge', e)}
    ${annotationInspectorHTML('edge', e.id)}
    <label class="fld"><span>Label</span><input data-f="e.label" value="${esc(e.label || '')}" placeholder="e.g. 500 kbit/s, 24 V"></label>
    <div class="fld"><span>Direction</span>${seg('bus-axis', b.axis || '', [['', 'Auto'], ['h', 'Horizontal'], ['v', 'Vertical']])}</div>
    ${['a', 'b'].map(k => { const en = busEnd(e, k), nm = H ? (k === 'a' ? 'Left end' : 'Right end') : (k === 'a' ? 'Top end' : 'Bottom end');
      return `<div class="fld"><span>${nm}</span>${seg('bus-cap-' + k, en.cap, [['none', 'Plain'], ['term', 'Terminated'], ['arrow', 'Arrow'], ['dot', 'Dot'], ['device', 'Device']])}</div>
      ${en.cap === 'device' ? `<div class="busdev"><select data-f="e.busdev" data-k="${k}" title="The box at this end">${ends.map(x => `<option value="${x.node}"${x.node === en.node ? ' selected' : ''}>${esc(byId(x.node)?.name)}</option>`).join('')}</select><label class="chk" style="margin:0"><input type="checkbox" data-f="e.busterm" data-k="${k}"${en.term ? ' checked' : ''}> Terminator built in</label></div>` : ''}`; }).join('')}
    <p class="hint-sm">Device: a box is the end of the line, such as a controller or gateway; the line runs into it. Tick “Terminator built in” when it terminates the bus (a 120 Ω CAN node, say).</p>
    <div class="fld"><span>Line</span>${seg('style', e.style, [['solid', lineIcon('solid', 'none')], ['dashed', lineIcon('dashed', 'none')], ['dotted', lineIcon('dotted', 'none')]])}</div>
    <div class="fld"><span>Arrows on drops</span>${seg('arrow', e.arrow, [['none', 'None'], ['end', 'Into boxes'], ['both', 'Both ways']])}</div>
    <div class="fld"><span>Route</span>${seg('route', routeOf(e), [BUS_OPT, ...ROUTE_OPTS])}</div>
    <div class="btns">${b.pos != null ? '<button class="btn sm" data-act="bus-auto">Auto position</button>' : ''}${b.a != null || b.b != null ? '<button class="btn sm" data-act="bus-fit">Fit length to boxes</button>' : ''}</div>
    <p class="hint-sm">Drag the selected line to move it, and its end grips to lengthen it. Boxes drop onto it from whichever side faces the line.</p>
    ${ends.length ? `<div class="sub-h">On this line <small>${ends.length}</small></div>${ends.map(en => `<div class="endrow bl"><b data-act="sel" data-id="${en.node}" title="${esc(byId(en.node)?.name)}">${esc(byId(en.node)?.name)}</b><input data-f="e.end" data-i="${en.idx}" data-part="label" value="${esc(en.label || '')}" placeholder="pin label"><button class="x" data-act="end-del" data-i="${en.idx}" title="Take off the line">✕</button><div class="eport">${endPortSelect(e, en, byId(en.node))}</div></div>`).join('')}` : ''}
    ${t && t.signals.length ? `<label class="chk"><input type="checkbox" data-f="e.expanded"${e.expanded ? ' checked' : ''}> Show signals on the canvas</label>` : ''}
    <label class="fld"><span>Notes</span><textarea data-f="e.note" placeholder="Termination, length, constraints…">${esc(e.note || '')}</textarea></label>
    <div class="btns"><button class="btn sm danger" data-act="del">Delete bus line</button></div></div>
    ${t ? `<div class="sec">${tagEditor(t, uses)}</div>` : ''}`;
}
function inspEdge(e) {
  const t = tagOf(e), bus = (e.taps || []).length > 0, ortho = routeOf(e) === 'ortho';
  const uses = t ? doc.edges.filter(x => x.tag === t.id).length : 0;
  const ends = endNodes(e).map(byId);
  const E2 = endsOf(e);
  return `<div class="sec"><h3><span class="kind">${bus ? 'Bus' : 'Connection'}</span></h3>
    ${problemsHTML(problemsFor(e.id))}
    ${bus ? `<div class="ends">${ends.map(n => `<b data-act="sel" data-id="${n.id}">${esc(n.name)}</b>`).join(' ')}</div>`
      : `<div class="ends"><b data-act="sel" data-id="${ends[0].id}">${esc(ends[0].name)}</b> ${e.arrow === 'both' ? '↔' : e.arrow === 'end' ? '→' : '—'} <b data-act="sel" data-id="${ends[1].id}">${esc(ends[1].name)}</b><button class="btn sm" data-act="swap" title="Reverse direction">⇄</button></div>`}
    <label class="fld"><span>Connection type</span><select data-f="e.tag"><option value="">— None —</option>${doc.tags.map(x => `<option value="${x.id}"${e.tag === x.id ? ' selected' : ''}>${esc(x.name)}${x.cat ? ' · ' + esc(x.cat) : ''}</option>`).join('')}</select></label>
    ${interfaceInspectorHTML('edge', e)}
    ${annotationInspectorHTML('edge', e.id)}
    <p class="hint-sm">Tip: with this connection selected, choose Connection type beside it.</p>
    <label class="fld"><span>Label</span><input data-f="e.label" value="${esc(e.label || '')}" placeholder="e.g. 400 kHz, 2 m cable"></label>
    <div class="fld"><span>Line</span>${seg('style', e.style, [['solid', lineIcon('solid', 'none')], ['dashed', lineIcon('dashed', 'none')], ['dotted', lineIcon('dotted', 'none')]])}</div>
    <div class="fld"><span>Arrows${bus ? ' — none, at every branch, or at every end' : ''}</span>${seg('arrow', e.arrow, [['none', lineIcon('solid', 'none')], ['end', lineIcon('solid', 'end')], ['both', lineIcon('solid', 'both')]])}</div>
    <div class="fld"><span>Route</span>${seg('route', e.route || '', [['', 'Default'], ...ROUTE_OPTS, BUS_OPT])}</div>
    ${bus ? '' : `<div class="row" style="margin-top:12px"><label class="fld" style="margin:0"><span>Leaves from</span><select data-f="e.fromSide">${sideOpts(e.fromSide)}</select></label><label class="fld" style="margin:0"><span>Arrives at</span><select data-f="e.toSide">${sideOpts(e.toSide)}</select></label></div>
    <div class="row" style="margin-top:12px"><label class="fld" style="margin:0"><span>Port at ${esc(byId(e.from)?.name || 'start')}</span>${endPortSelect(e, E2[0], byId(e.from))}</label><label class="fld" style="margin:0"><span>Port at ${esc(byId(e.to)?.name || 'end')}</span>${endPortSelect(e, E2[1], byId(e.to))}</label></div>
    <div class="row" style="margin-top:12px"><label class="fld" style="margin:0"><span>Start label</span><input data-f="e.fromLabel" value="${esc(e.fromLabel || '')}" placeholder="J1 · PA9"></label><label class="fld" style="margin:0"><span>End label</span><input data-f="e.toLabel" value="${esc(e.toLabel || '')}" placeholder="U3 · pin 4"></label></div>
    <p class="hint-sm">${ortho ? (e.path ? 'Route edited by hand — kept exactly as drawn; its ends follow when boxes move. <button class="linkbtn" data-act="reset-route">Reset to automatic</button>' : 'Drag a grip on the selected line to move that run. Dragging an end run pulls a bend into it.')
      : (e.waypoints?.length ? `${e.waypoints.length} bend point${e.waypoints.length > 1 ? 's' : ''} — drag to move, double-click to remove · <button class="linkbtn" data-act="clear-wp">Clear</button>` : 'Drag a ＋ handle on the selected line to add a bend point.')}</p>`}
    ${endsSection(e)}
    ${sigPinSection(e)}
    ${physSection(e)}
    ${t && effectiveSignals(t).length ? `<label class="chk"><input type="checkbox" data-f="e.expanded"${e.expanded ? ' checked' : ''}> Show signals on the canvas</label>` : ''}
    <label class="fld"><span>Notes</span><textarea data-f="e.note" placeholder="Routing, constraints, open questions…">${esc(e.note || '')}</textarea></label>
    <div class="btns"><button class="btn sm danger" data-act="del">Delete ${bus ? 'bus' : 'connection'}</button></div></div>
    ${t ? `<div class="sec">${tagEditor(t, uses)}</div>` : ''}`;
}
function inspZone(z) {
  return `<div class="sec"><h3><span class="kind">${z.kind === 'channel' ? 'Routing channel' : 'Keep-out'}</span></h3>
    <div class="fld"><span>Kind</span>${seg('zkind', z.kind, [['channel', 'Channel'], ['keepout', 'Keep-out']])}</div>
    <p class="hint-sm">${z.kind === 'channel' ? 'Connections passing nearby are drawn into this area: a run through it costs about a third of open canvas. It is a preference, not a rule — a channel well out of the way is ignored.' : 'No connection may pass through, and connections keep a little distance from its edge. A connection with no other way round is left visibly wrong rather than crossing it.'}</p>
    <p class="hint-sm">Drag it to move, use the corner to resize. Routing aids are only shown while editing.</p>
    <div class="btns"><button class="btn sm danger" data-act="del">Delete</button></div></div>`;
}
function tagEditor(t, uses) {
  const parents = doc.tags.filter(x => x.id !== t.id && !tagExtends(x, t.id));
  const inherited = t.extends ? effectiveSignals(tagById(t.extends)) : [];
  const pr = t.proto || {}, effPr = effectiveProto(t);
  const isMech = (t.cat || TPL.get(t.src)?.cat) === 'Mechanical';
  return `<h4><span>Connection type · ${esc(t.name)}</span><small style="text-transform:none;letter-spacing:0;font-weight:500">${uses} connection${uses === 1 ? '' : 's'}</small></h4>
    <div class="row"><label class="fld" style="margin:0"><span>Name</span><input data-f="t.name" data-tag="${t.id}" value="${esc(t.name)}"></label><label class="fld" style="margin:0"><span>Category</span><input data-f="t.cat" data-tag="${t.id}" value="${esc(t.cat || '')}"></label></div>
    ${parents.length ? `<label class="fld"><span>Extends <small style="font-weight:500">inherits signals &amp; protocol</small></span><select data-f="t.extends" data-tag="${t.id}"><option value="">— None —</option>${parents.map(x => `<option value="${x.id}"${t.extends === x.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>` : ''}
    ${isPowerType(typeKeyOfTag(t)) ? `<label class="fld"><span>Voltage <small style="font-weight:500">${t.src === 'pwr-dc' ? 'the rail every load is checked against' : 'overrides the default for this rail'}</small></span><input data-f="t.volts" data-tag="${t.id}" value="${esc(t.volts || '')}" placeholder="${esc(DEFAULT_VOLTS[t.src] || 'e.g. 24 or 20-28')} V"></label>`
      : isMech ? `<div class="row" style="margin-top:8px"><label class="fld" style="margin:0"><span>Gear ratio</span><input data-f="t.proto" data-tag="${t.id}" data-k="gearRatio" value="${esc(pr.gearRatio || '')}" placeholder="${esc(effPr.gearRatio || 'e.g. 5:1')}"></label><label class="fld" style="margin:0"><span>Torque</span><input data-f="t.proto" data-tag="${t.id}" data-k="torque" value="${esc(pr.torque || '')}" placeholder="${esc(effPr.torque || 'e.g. 12 Nm')}"></label></div>`
      : `<div class="row" style="margin-top:8px"><label class="fld" style="margin:0"><span>Speed / rate</span><input data-f="t.proto" data-tag="${t.id}" data-k="speed" value="${esc(pr.speed || '')}" placeholder="${esc(effPr.speed || 'e.g. 400 kHz, 115200')}"></label><label class="fld" style="margin:0"><span>Logic V</span><input data-f="t.proto" data-tag="${t.id}" data-k="voltage" value="${esc(pr.voltage || '')}" placeholder="${esc(effPr.voltage || 'e.g. 3.3')}"></label></div>`}
    <div class="fld"><span>Colour</span>${swatches('tcolor', t.color)}</div>
    <div class="sub-h">Signals <small>${effectiveSignals(t).length}${inherited.length ? ` (${inherited.length} inherited)` : ''}</small></div>
    ${inherited.length ? `<div class="hint-sm" style="margin:2px 0 6px">Inherited from <b>${esc(tagById(t.extends)?.name || '')}</b>: ${inherited.map(s => esc(s.name)).join(', ')}</div>` : ''}
    ${t.signals.map((s, i) => `<div class="sigrow"><input data-f="t.sig" data-tag="${t.id}" data-i="${i}" data-part="name" value="${esc(s.name)}" placeholder="Name"><input data-f="t.sig" data-tag="${t.id}" data-i="${i}" data-part="detail" value="${esc(s.detail)}" placeholder="Detail">${conductive(t) ? `<select data-f="t.sig" data-tag="${t.id}" data-i="${i}" data-part="dir" title="Direction, seen from the first end">${SIG_DIRS.map(([v, l]) => `<option value="${v}"${sigDir(t, s) === v ? ' selected' : ''}>${DIR_GLYPH[v] || (v ? l : '–')}</option>`).join('')}</select>` : ''}<button class="x" data-act="sig-del" data-tag="${t.id}" data-i="${i}" title="Remove">✕</button></div>`).join('')}
    <div class="row" style="margin-top:6px"><input class="inp" id="sig-bulk" placeholder="Add: SCL, SDA, INT…"><button class="btn sm x" style="width:auto" data-act="sig-add" data-tag="${t.id}">Add</button></div>
    <label class="fld"><span>Notes on this type</span><textarea data-f="t.note" data-tag="${t.id}" placeholder="Voltage levels, pull-ups, standards…">${esc(t.note || '')}</textarea></label>
    <div class="btns">${uses > 1 && view.sel.size === 1 && edgeById([...view.sel][0]) ? `<button class="btn sm" data-act="tag-detach" data-tag="${t.id}" title="Edit signals for this connection only">Make unique copy</button>` : ''}
    <button class="btn sm" data-act="tag-default" data-tag="${t.id}" title="Use this connection's line and arrow style as the default for this type, and apply it to every connection of this type">Apply line style to all</button></div>`;
}
function inspTagOnly(t) {
  const uses = doc.edges.filter(x => x.tag === t.id).length;
  return `<div class="sec"><h3><span class="kind">Connection type</span></h3><p class="hint-sm">Edits apply to every connection of this type.</p></div><div class="sec">${tagEditor(t, uses)}
    <div class="btns"><button class="btn sm" data-act="focus-tag" data-tag="${t.id}">Highlight on canvas</button><button class="btn sm danger" data-act="tag-del" data-tag="${t.id}">Delete this type</button></div></div>`;
}
function roEdge(e) {
  const t = tagOf(e), ends = endNodes(e).map(byId), bus = ends.length !== 2 || routeOf(e) === 'bus';
  return `<div class="sec"><h3><span class="sw" style="background:var(--c-${t?.color || 'slate'})"></span>${esc(t?.name || e.label || 'Connection')}</h3>
    <div class="ends">${bus ? ends.map(n => `<b data-act="sel" data-id="${n.id}">${esc(n.name)}</b>`).join(' ') : `<b data-act="sel" data-id="${ends[0].id}">${esc(ends[0].name)}</b> ${e.arrow === 'both' ? '↔' : e.arrow === 'end' ? '→' : '—'} <b data-act="sel" data-id="${ends[1].id}">${esc(ends[1].name)}</b>`}</div>
    ${bus ? `<p class="hint-sm">${routeOf(e) === 'bus' ? 'Bus line' : 'Bus'} with ${ends.length} box${ends.length === 1 ? '' : 'es'}</p>` : ''}
    ${t?.cat ? `<p class="hint-sm">${esc(t.cat)}</p>` : ''}
    ${t && e.label ? `<p style="margin:6px 0 0">${esc(e.label)}</p>` : ''}
    ${t && t.signals.length ? `<div class="ro-sec"><div class="k">Signals (${t.signals.length})</div>${sigTable(t)}</div><div class="btns"><button class="btn sm" data-act="toggle-expand">${e.expanded ? 'Hide' : 'Show'} signals on canvas</button></div>` : ''}
    ${t?.note ? `<div class="ro-sec"><div class="k">Notes on this type</div><div style="white-space:pre-wrap">${esc(t.note)}</div></div>` : ''}
    ${e.note ? `<div class="ro-sec"><div class="k">Notes</div><div style="white-space:pre-wrap">${esc(e.note)}</div></div>` : ''}</div>`;
}
function inspMulti(ids) {
  const ns = ids.filter(byId).length, es = ids.filter(edgeById).length;
  return `<div class="sec"><h3><span class="kind">${ids.length} selected</span></h3><p class="hint-sm">${ns} boxes, ${es} connections</p>
    ${EDIT && ns>=2?'<button class="btn sm" data-act="system-save">Save subsystem</button>':''}
    ${EDIT && ns ? boxRailHTML(ids.map(byId).filter(Boolean)) : ''}
    ${EDIT && ns >= 2 ? `<div class="fld"><span>Align and arrange</span>${alignButtons()}</div><p class="hint-sm">Distribute needs three or more. Row and Column line the boxes up 50 px apart in their current order.</p>` : ''}
    ${EDIT && ns ? `<div class="fld"><span>Colour for boxes</span>${swatches('color', null)}</div>` : ''}
    ${EDIT && es ? `<p class="hint-sm">Click a connection type in Insert to apply it to all selected connections.</p><div class="btns" style="margin:4px 0 8px"><button class="btn sm" data-act="tidy-sel">Tidy selected routes</button></div><div class="fld"><span>Route</span>${seg('route', null, [['', 'Default'], ...ROUTE_OPTS])}</div><div class="fld"><span>Line</span>${seg('style', null, [['solid', lineIcon('solid', 'none')], ['dashed', lineIcon('dashed', 'none')], ['dotted', lineIcon('dotted', 'none')]])}</div><div class="fld"><span>Arrows</span>${seg('arrow', null, [['none', lineIcon('solid', 'none')], ['end', lineIcon('solid', 'end')], ['both', lineIcon('solid', 'both')]])}</div>` : ''}
    ${EDIT && ns >= 2 ? `<div class="btns"><button class="btn sm primary" data-act="mk-bus">Put ${ns} boxes on a bus line</button></div><p class="hint-sm">Uses the connection type picked for new connections. Choose Elbow or Curved on the bus afterwards for a tree or Y instead.</p>` : ''}
    ${EDIT ? `<div class="btns">${ns ? '<button class="btn sm" data-act="dup">Duplicate</button>' : ''}<button class="btn sm danger" data-act="del">Delete</button></div>` : ''}</div>`;
}

/* inspector events */
const selObj = () => { const id = view.sel.size === 1 ? [...view.sel][0] : null; return id && (byId(id) || edgeById(id) || tagById(id) || zoneById(id)); };
function handleField(el, live) {
  const f = el.dataset.f; if (!f) return;
  const [scope, key] = f.split('.');
  let v = el.type === 'checkbox' ? el.checked : el.type === 'number' ? (el.value === '' ? null : +el.value) : el.value;
  const obj = scope === 'd' ? doc : scope === 't' ? tagById(el.dataset.tag) : selObj();
  if (!obj) return;
  mutate(() => {
    if (scope === 'n' && key === 'parent') { obj.parent = v || null; if (obj.parent) growToFit(obj); }
    else if (scope === 'n' && key === 'prop') obj.props[+el.dataset.i][+el.dataset.part] = v;
    else if (scope === 't' && key === 'sig') obj.signals[+el.dataset.i][el.dataset.part] = v;
    else if (scope === 't' && key === 'volts') {
      const was = cleanVolts(obj.volts), auto = obj.src === 'pwr-dc' && (!was || obj.name === dcTagName(was)), nv = cleanVolts(v);
      obj.volts = nv;
      if (auto && nv) { obj.name = dcTagName(nv); if (obj.signals[0]) obj.signals[0] = { ...obj.signals[0], name: `+${nv}V`, detail: `+${nv} V supply` }; }
    }
    else if (scope === 't' && key === 'extends') { if (v && v !== obj.id && !tagExtends(tagById(v), obj.id)) obj.extends = v; else delete obj.extends; }
    else if (scope === 't' && key === 'proto') { obj.proto = { ...(obj.proto || {}), [el.dataset.k]: v }; if (!v) delete obj.proto[el.dataset.k]; if (!Object.keys(obj.proto).length) delete obj.proto; }
    else if (scope === 'e' && key === 'sigpin') { const sid = el.dataset.sid, part = el.dataset.part; obj.sigPins = { ...(obj.sigPins || {}) }; const cur = { ...(obj.sigPins[sid] || {}), [part]: v }; if (!cur.from && !cur.to) delete obj.sigPins[sid]; else obj.sigPins[sid] = cur; if (!Object.keys(obj.sigPins).length) delete obj.sigPins; }
    else if (scope === 'e' && key === 'phys') { const k = el.dataset.k; obj.phys = { ...(obj.phys || {}), [k]: v }; if (!v) delete obj.phys[k]; if (!Object.keys(obj.phys).length) delete obj.phys; }
    else if (scope === 'e' && key === 'tag') applyTag(obj, v);
    else if (scope === 'e' && (key === 'busdev' || key === 'busterm')) { const k = el.dataset.k, ends = { ...(obj.bus?.ends || {}) }; ends[k] = { ...(ends[k] || {}), cap: 'device', ...(key === 'busdev' ? { node: v } : { term: !!v }) }; obj.bus = { ...(obj.bus || {}), ends }; if (key === 'busdev') placeBusDevice(obj, k); }
    else if (scope === 'n' && key === 'port') { const pp = obj.ports[+el.dataset.i], part = el.dataset.part; pp[part] = part === 'req' ? !!v : v; if (part === 'type' && !pp.name) pp.name = typeName(v); }
    else if (scope === 'e' && key === 'port') { const k = +el.dataset.i; if (k === 0) obj.fromPort = v || null; else if (k === 1) obj.toPort = v || null; else obj.taps[k - 2].port = v || null; }
    else if (scope === 'd' && key === 'ro') obj.routeOpts[el.dataset.k] = +v;
    else if (scope === 'd' && key === 'pm') obj.pm[el.dataset.k] = el.type === 'date' ? v : +v;
    else if (scope === 'e' && key === 'end') { const k = +el.dataset.i, part = el.dataset.part, val = v || (part === 'side' ? null : '');
      if (k === 0) obj[part === 'side' ? 'fromSide' : 'fromLabel'] = val; else if (k === 1) obj[part === 'side' ? 'toSide' : 'toLabel'] = val; else obj.taps[k - 2][part] = val; }
    else { obj[key] = v; if (scope === 'e' && (key === 'fromSide' || key === 'toSide')) obj.path = null; }
  }, 'f:' + (obj.id || 'doc') + ':' + f + (el.dataset.i || ''), { fromInspector: live });
}
insp.addEventListener('input', e => { const el = e.target; if (el.tagName === 'SELECT' || el.type === 'checkbox' || el.id === 'sig-bulk') return; handleField(el, true); if (el.type === 'range') { const o = el.parentElement.querySelector('output'); if (o) o.textContent = el.value; } });
insp.addEventListener('change', e => { const el = e.target; if (el.dataset.ifacePick) { const o = selObj(); if (o && el.value) { el.dataset.ifacePick === 'node' ? applyInterfaceToNode(o.id, el.value) : applyInterfaceToEdge(o.id, el.value); } return; } if (el.dataset.varPick) { switchVariant(el.dataset.varPick, el.value); return; } if (el.tagName === 'SELECT' || el.type === 'checkbox') handleField(el, false); });
insp.addEventListener('keydown', e => { if (e.target.id === 'sig-bulk' && e.key === 'Enter') { e.preventDefault(); insp.querySelector('[data-act="sig-add"]')?.click(); } });
const inspectorClick = e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const act = b.dataset.act, v = b.dataset.v, o = selObj(), sel = [...view.sel];
  const tg = b.dataset.tag && tagById(b.dataset.tag);
  switch (act) {
    case 'sel': view.sel = new Set([b.dataset.id]); render(); break;
    case 'shape': mutate(() => { o.shape = v; }); break;
    case 'color': mutate(() => { for (const id of sel) { const n = byId(id); if (n) n.color = v; } view.newColor = v; }); break;
    case 'tcolor': { const t = tg || (o && (o.signals ? o : tagOf(o))); if (t) mutate(() => { t.color = v; }); break; }
    case 'style': case 'arrow': case 'route': {
      if (act === 'route' && v && v !== 'bus' && sel.some(id => edgeById(id) && endNodes(edgeById(id)).length < 2)) { toast('A line needs at least two boxes for that route'); break; }
      mutate(() => { for (const id of sel) { const ed = edgeById(id); if (ed) ed[act] = act === 'route' ? (v || null) : v; } }); break; }
    case 'bus-add': { const it = lastRoutes.get(o.id); if (!it?.bl) break; const sg = +v, fs = it.bl.feet.filter(f => f.sg === sg).map(f => f.along), all = it.bl.feet.map(f => f.along);
      addBoxOnBus(o.id, sg, fs.length ? Math.max(...fs) + BUSL.next : all.length ? Math.max(...all) : (it.bl.a + it.bl.b) / 2); break; }
    case 'bus-axis': mutate(() => { o.bus = { ...(o.bus || {}), axis: v || null, pos: null, a: null, b: null }; }); break;
    case 'bus-cap': mutate(() => { o.bus = { ...(o.bus || {}), cap: v, ends: null }; }); break;
    case 'bus-cap-a': case 'bus-cap-b': setBusEnd(o, act.slice(-1), v); break;
    case 'bus-auto': mutate(() => { o.bus = { ...(o.bus || {}), pos: null }; }); break;
    case 'bus-fit': mutate(() => { o.bus = { ...(o.bus || {}), a: null, b: null }; }); break;
    case 'clear-wp': mutate(() => { o.waypoints = []; }); break;
    case 'reset-route': mutate(() => { o.path = null; o.waypoints = []; }); break;
    case 'doc-route': mutate(() => { doc.routing = v; }); break;
    case 'clear-all-wp': mutate(() => doc.edges.forEach(x => { x.waypoints = []; x.path = null; x.hub = null; })); toast('Hand edits cleared'); break;
    case 'tidy': forceFull = true; render(); toast('All routes worked out afresh (hand edits kept)'); break;
    case 'zone-tool': view.zoneKind = v; setTool('zone'); break;
    case 'zkind': mutate(() => { o.kind = v; }); break;
    case 'add-branch': view.branchFor = o.id; setTool('connect'); toast('Tap the box to branch this connection to'); break;
    case 'clear-hub': mutate(() => { o.hub = null; }); break;
    case 'end-del': { const k = +b.dataset.i; mutate(() => setEnds(o, endsOf(o).filter(x => x.idx !== k))); break; }
    case 'mk-bus': makeBus(sel.map(byId).filter(Boolean)); break;
    case 'swap': mutate(() => { const [a, b, ...r] = endsOf(o); setEnds(o, [b, a, ...r]); }); break;
    case 'port-add': mutate(() => { o.ports = o.ports || []; o.ports.push({ id: uid('p'), name: 'Port ' + (o.ports.length + 1), type: '', dir: 'bidir' }); }); setTimeout(() => insp.querySelector('.portrow:last-of-type input')?.select(), 0); break;
    case 'port-add-active': { const k = view.activeTag.kind === 'tpl' ? view.activeTag.id : typeKeyOfTag(tagById(view.activeTag.id)); mutate(() => { o.ports = o.ports || []; o.ports.push({ id: uid('p'), name: typeName(k), type: k, dir: isPowerType(k) ? 'in' : 'bidir' }); }); break; }
    case 'port-del': { const p = o.ports[+b.dataset.i]; mutate(() => { o.ports.splice(+b.dataset.i, 1); for (const x of doc.edges) { if (x.from === o.id && x.fromPort === p.id) x.fromPort = null; if (x.to === o.id && x.toPort === p.id) x.toPort = null; for (const t of x.taps || []) if (t.node === o.id && t.port === p.id) t.port = null; } }); break; }
    case 'drill-in': drillInto(o.id); break;
    case 'auto-layout-cont': autoLayout(o.id, 'LR'); break;
    case 'tidy-sel': tidySelection(); break;
    case 'explode-view': toggleExplodeView(o.id); break;
    case 'system-present': generatePresentation(o.id); break;
    case 'iface-mgr': openInterfaces(); break;
    case 'var-new': { const nm = prompt('Name this alternative design variant:', `Variant ${(o.variants?.length || 1) + 1}`); if (nm != null) createVariant(o.id, nm); break; }
    case 'var-del': deleteVariant(o.id, o.activeVariant); break;
    case 'ann-add': { const inp = $('#ann-text'), k = $('#ann-kind')?.value || 'question'; if (inp?.value.trim()) addAnnotation(v, b.dataset.id, k, inp.value); break; }
    case 'ann-ink': writeReviewNote(v, b.dataset.id, $('#ann-kind')?.value || 'question'); break;
    case 'ann-reply': { const inp = insp.querySelector(`[data-rep-for="${b.dataset.id}"]`); if (inp?.value.trim()) addAnnotationReply(b.dataset.id, inp.value); break; }
    case 'ann-toggle': toggleAnnotationStatus(b.dataset.id); break;
    case 'ann-del': deleteAnnotation(b.dataset.id); break;
    case 'system-save': saveSystem(); break;
    case 'part-save': saveAsPart(o, false); break;
    case 'part-update': saveAsPart(o, true); break;
    case 'accept': toggleAccept(b.dataset.host, b.dataset.key); break;
    case 'arrange': arrangeSel(v); break;
    case 'del': deleteSel(); break;
    case 'dup': duplicateSel(); break;
    case 'fit': mutate(() => fitToContents(o)); break;
    case 'fw-res': openFirmwareDialog(o.id); break;
    case 'prop-add': mutate(() => { o.props.push(['', '']); }); insp.querySelector('.sigrow:last-of-type input')?.focus(); break;
    case 'prop-del': mutate(() => { o.props.splice(+b.dataset.i, 1); }); break;
    case 'sig-del': mutate(() => { tg.signals.splice(+b.dataset.i, 1); }); break;
    case 'sig-add': { const inp = $('#sig-bulk'); const names = (inp?.value || '').split(/[,;\n]+/).map(s => s.trim()).filter(Boolean);
      mutate(() => { if (names.length) names.forEach(n => tg.signals.push({ name: n, detail: '' })); else tg.signals.push({ name: 'SIG' + (tg.signals.length + 1), detail: '' }); });
      $('#sig-bulk')?.focus(); break; }
    case 'tag-detach': mutate(() => { const copy = { ...JSON.parse(JSON.stringify(tg)), id: uid('t'), src: null, name: tg.name + ' (custom)' }; doc.tags.push(copy); o.tag = copy.id; }); break;
    case 'tag-default': { const ed = edgeById(sel[0]); mutate(() => { if (ed) { tg.style = ed.style; tg.arrow = ed.arrow; } for (const x of doc.edges) if (x.tag === tg.id) { x.style = tg.style; x.arrow = tg.arrow; } }); toast('Line style applied to all ' + tg.name + ' connections'); break; }
    case 'tag-new': newTag(); break;
    case 'tag-del': mutate(() => { doc.tags = doc.tags.filter(t => t !== tg); for (const x of doc.edges) if (x.tag === tg.id) x.tag = null; view.sel.clear(); if (view.focusTag === tg.id) view.focusTag = null; }); break;
    case 'focus-tag': view.trace = null; view.netHi = null; view.focusTag = tg.id; render(); break;
    case 'toggle-collapse': o.collapsed = !o.collapsed; render(); break;
    case 'toggle-expand': o.expanded = !o.expanded; render(); break;
  }
};
insp.addEventListener('click', inspectorClick);
function newTag() {
  mutate(() => {
    const t = { id: uid('t'), src: null, name: 'New type', cat: 'Custom', color: freeColour('pink'), style: 'solid', arrow: 'both', signals: [{ name: 'SIG1', detail: '' }], note: '' };
    doc.tags.push(t);
    const es = [...view.sel].map(edgeById).filter(Boolean);
    if (es.length) es.forEach(e => applyTag(e, t.id)); else view.sel = new Set([t.id]);
    view.activeTag = { kind: 'tag', id: t.id };
  });
  setTimeout(() => { const i = insp.querySelector('[data-f="t.name"]'); i?.focus(); i?.select(); }, 0);
  showPanel('right');
}

