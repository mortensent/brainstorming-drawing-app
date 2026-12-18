/* ------------------------------------------------------------------ nets
   A net is one electrical node: every conductor joined to every other, through connectors (same pin),
   shared ports (same port and signal name) and breakouts (same name). Rails and ground are global:
   every conductor called 5V, 3V3 or GND is one net, as with net labels on a schematic. A net can be
   named; conductors given the same name are one net wherever they are. A name typed by hand wins
   over the automatic rail name. */
const RAIL_NAME = /^([ADP]?GND|\d+V\d*|VBUS|VSYS|VBAT[+−-]?|VCC|VDD|VIN|VEE)$/;
const netKey = name => String(name || '').trim().toUpperCase();
const rowNetName = row => row.edge.netNames?.[row.signal.id]?.trim() || '';
const autoNetName = row => { const n = normSig(row.signal.name); return RAIL_NAME.test(n) ? n : ''; };
/* The name of a conductor at one end of its connection: TX at the first end is RX at the others. */
const endSignalName = (row, end) => end && end.idx > 0 && !end.through ? farName(row.signal.name) : row.signal.name;

function computeNets(edges = doc.edges) {
  const graph = traceGraph(edges.filter(e => conductive(tagOf(e))), sigs, { breakout: isBreakout });
  const rows = [...graph.rows.values()], at = new Map(rows.map((r, i) => [r.key, i])), par = rows.map((_, i) => i);
  const find = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
  const join = (a, b) => { a = find(a); b = find(b); if (a !== b) par[Math.max(a, b)] = Math.min(a, b); };
  for (const ends of graph.at.values()) for (let i = 0; i < ends.length; i++) for (let j = i + 1; j < ends.length; j++)
    if (endsJoin(ends[i], ends[j])) join(at.get(ends[i].key), at.get(ends[j].key));
  /* Physical pieces first, so a hand-typed name can override the automatic rail names of its own piece. */
  const pieces = new Map();
  rows.forEach((r, i) => { const k = find(i); if (!pieces.has(k)) pieces.set(k, { root: k, rows: [], explicit: new Map(), auto: new Map() });
    const p = pieces.get(k), ex = rowNetName(r), au = autoNetName(r); p.rows.push(r);
    if (ex && !p.explicit.has(netKey(ex))) p.explicit.set(netKey(ex), ex);
    if (au && !p.auto.has(netKey(au))) p.auto.set(netKey(au), au); });
  const byName = new Map();
  for (const p of pieces.values()) for (const k of (p.explicit.size ? p.explicit : p.auto).keys()) {
    if (byName.has(k)) join(byName.get(k), p.root); else byName.set(k, p.root);
  }
  const groups = new Map();
  for (const p of pieces.values()) { const k = find(p.root); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p); }
  const nets = [];
  for (const [k, ps] of [...groups].sort((a, b) => a[0] - b[0])) {
    const netRows = ps.flatMap(p => p.rows), names = new Map();
    for (const p of ps) for (const [nk, n] of p.explicit.size ? p.explicit : p.auto) if (!names.has(nk)) names.set(nk, n);
    const net = { key: rows[k].key, rows: netRows, pieces: ps, named: names.size > 0, explicit: ps.some(p => p.explicit.size),
      name: [...names.values()][0] || '', edges: new Set(netRows.flatMap(r => [...r.links])), nodes: new Set(netRows.flatMap(r => r.ends.map(x => x.node))) };
    nets.push(net);
  }
  /* Unnamed nets take their signal's name, and a box name when two would read the same. */
  const base = new Map();
  for (const n of nets) if (!n.named) { const b = n.rows[0].signal.name || 'Net'; if (!base.has(b)) base.set(b, []); base.get(b).push(n); }
  const taken = new Set(nets.filter(n => n.named).map(n => netKey(n.name)));
  for (const [b, list] of base) for (const n of list) {
    let nm = b;
    if (list.length > 1 || taken.has(netKey(nm))) { const first = [...n.nodes].map(id => byId(id)?.name || '').filter(Boolean).sort()[0]; nm = first ? `${b} · ${first}` : b; }
    for (let i = 2; taken.has(netKey(nm)); i++) nm = `${b} (${i})`;
    taken.add(netKey(nm)); n.name = nm;
  }
  const byRow = new Map();
  for (const n of nets) for (const r of n.rows) byRow.set(r.key, n);
  return { nets, byRow, graph };
}

/* An end is where a signal starts or stops, rather than passing through a connector or breakout. */
function endRole(graph, row, end) {
  if (end.through || graph.at.get(end.node).some(o => endsJoin(end, o))) return 'through';
  const d = sigDir(tagOf(row.edge), row.signal);
  if (d === 'out') return end.idx === 0 ? 'drive' : 'listen';
  if (d === 'in') return end.idx === 0 ? 'listen' : 'drive';
  return d === 'bidir' ? 'both' : '';
}
function netProblems() {
  const out = [], { nets, graph } = computeNets(), nm = id => byId(id)?.name || 'a box';
  const edgeName = e => tagOf(e)?.name || e.label || 'connection';
  for (const net of nets) {
    const drivers = [], listeners = [];
    let both = 0;
    for (const row of net.rows) for (const end of row.ends) {
      const r = endRole(graph, row, end);
      if (r === 'drive') drivers.push({ row, end }); else if (r === 'listen') listeners.push({ row, end }); else if (r === 'both') both++;
      if (end.through && isBreakout(end.node) && !graph.at.get(end.node).some(o => endsJoin(end, o)))
        out.push({ sev: 'warning', msg: `${endSignalName(row, end)} from ${edgeName(row.edge)} stops at ${nm(end.node)}: nothing carries it on.`, where: { node: end.node }, key: `bo:${row.edge.id}:${row.signal.id}` });
    }
    /* Several drivers on one bus connection is a shared bus (SPI MISO, say); drivers on separate
       connections are two outputs fighting, such as TX wired to TX. */
    if (new Set(drivers.map(d => d.row.key)).size > 1) {
      const who = [...new Set(drivers.map(d => nm(d.end.node)))];
      out.push({ sev: 'warning', msg: `Net ${net.name} is driven from ${drivers.length} places (${who.join(', ')}). Two outputs on one wire: check for TX wired to TX.`,
        where: { edge: drivers[0].row.edge.id }, key: 'drv:' + drivers.map(d => d.end.node).sort().join(',') });
    }
    if (!drivers.length && !both && listeners.length > 1)
      out.push({ sev: 'warning', msg: `Nothing drives net ${net.name}: ${[...new Set(listeners.map(l => nm(l.end.node)))].join(', ')} only listen.`,
        where: { edge: listeners[0].row.edge.id }, key: 'undriven:' + listeners.map(l => l.end.node).sort().join(',') });
    for (const p of net.pieces) {
      if (p.explicit.size > 1) {
        const row = p.rows.find(r => rowNetName(r));
        out.push({ sev: 'warning', msg: `One net has two names: ${[...p.explicit.values()].join(' and ')}. They are joined, so they are one net.`, where: { edge: row.edge.id }, key: 'names:' + [...p.explicit.keys()].sort().join(',') });
      } else if (!p.explicit.size && p.auto.size > 1) {
        const row = p.rows.find(r => autoNetName(r));
        out.push({ sev: 'error', msg: `${[...p.auto.values()].join(' and ')} are joined: that shorts ${p.auto.size > 2 ? 'several rails' : 'two rails'}.`, where: { edge: row.edge.id }, key: 'short:' + [...p.auto.keys()].sort().join(',') });
      }
    }
  }
  return out;
}

/* Highlighting a net: drawn exactly like a signal trace, and listed in the same panel. */
function netTrace(rowKey) {
  const N = computeNets(doc.edges.filter(visibleConnection)), net = N.byRow.get(rowKey);
  if (!net) return null;
  const links = new Map(), nodes = new Set(), seen = new Set();
  for (const row of net.rows) {
    seen.add(row.key);
    for (const id of row.links) { if (!links.has(id)) links.set(id, new Set()); links.get(id).add(row.i); }
    for (const en of row.ends) nodes.add(en.node);
  }
  return { seen, nodes, links, options: new Map(), previews: [], graph: N.graph, net };
}
function highlightNet(rowKey) { view.netHi = rowKey; view.trace = null; view.focusTag = null; render(); }
function clearNet() { if (!view.netHi) return; view.netHi = null; render(); }
function renderNetBar() {
  const bar = $('#net-bar'); if (!bar) return;
  const t = view.traced?.net ? view.traced : null;
  bar.hidden = !t;
  if (!t) { bar.innerHTML = ''; return; }
  const n = t.net, boxes = [...t.nodes].filter(id => !isBreakout(id)).length;
  bar.innerHTML = `<span class="ex-dot"></span><strong title="${n.named ? 'Named net' : 'Unnamed: double-click to name it'}" data-net-rename>${esc(n.name)}</strong><span class="ex-meta">net · ${t.links.size} connection${t.links.size === 1 ? '' : 's'} · ${boxes} box${boxes === 1 ? '' : 'es'}</span>
    ${EDIT ? '<button class="btn sm" data-net-act="rename">Rename</button>' : ''}<button class="btn sm primary" data-net-act="close">Done</button>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest?.('#net-bar [data-net-act]'); if (!b) return;
  if (b.dataset.netAct === 'close') clearNet();
  else promptNetName(view.netHi, b);
});
document.addEventListener('dblclick', e => { if (EDIT && e.target.closest?.('#net-bar [data-net-rename]')) promptNetName(view.netHi, e.target); });

/* Naming sets the name on every conductor of the net, so the whole net keeps it together. An empty
   name clears hand-typed names and gives the net back its automatic name. */
function setNetName(rowKey, name) {
  const N = computeNets(), net = N.byRow.get(rowKey); if (!net) return;
  name = String(name || '').trim();
  mutate(() => {
    for (const row of net.rows) {
      const e = row.edge;
      if (name) e.netNames = { ...(e.netNames || {}), [row.signal.id]: name };
      else if (e.netNames) { delete e.netNames[row.signal.id]; if (!Object.keys(e.netNames).length) delete e.netNames; }
    }
  });
  if (name) toast(`Net named ${name}`);
}
/* A small text box floating where the person is looking, for names typed on the canvas. */
function floatInput(anchor, value, placeholder, done) {
  let inp = $('#float-input');
  if (!inp) { inp = document.createElement('input'); inp.id = 'float-input'; inp.className = 'inp float-input'; document.body.appendChild(inp); }
  const r = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: anchor.x, top: anchor.y, bottom: anchor.y };
  inp.style.left = Math.max(8, Math.min(r.left, innerWidth - 228)) + 'px'; inp.style.top = Math.max(8, Math.min(r.bottom + 4, innerHeight - 44)) + 'px';
  inp.value = value || ''; inp.placeholder = placeholder || ''; inp.style.display = 'block';
  let open = true;
  const finish = ok => { if (!open) return; open = false; inp.onkeydown = inp.onblur = null; inp.blur(); inp.style.display = 'none'; if (ok) done(inp.value); };
  inp.onkeydown = ev => { ev.stopPropagation(); if (ev.key === 'Enter') finish(true); else if (ev.key === 'Escape') finish(false); };
  inp.onblur = () => finish(true);
  inp.focus(); inp.select();
}
function promptNetName(rowKey, anchor) {
  if (!EDIT || !rowKey) return;
  const net = computeNets().byRow.get(rowKey); if (!net) return;
  floatInput(anchor, net.explicit ? net.name : '', net.named ? `${net.name} (empty: automatic name)` : 'Net name, e.g. SDA_IMU', v => { if (v.trim() !== (net.explicit ? net.name : '')) setNetName(rowKey, v); });
}
const rowKeyOf = (e, s) => JSON.stringify([e.id, s.id]);
function allNetsMenu(anchor) {
  const { nets } = computeNets(doc.edges.filter(visibleConnection));
  const list = [...nets].sort((a, b) => (b.named - a.named) || b.edges.size - a.edges.size || a.name.localeCompare(b.name));
  openMenu(anchor, [{ h: `${nets.length} net${nets.length === 1 ? '' : 's'} · click one to highlight it` },
    ...list.slice(0, 80).map(n => ({ label: n.name, cur: view.traced?.net?.key === n.key, d: `${n.edges.size} conn · ${[...n.nodes].filter(id => !isBreakout(id)).length} boxes`, fn: () => highlightNet(n.rows[0].key) }))]);
}
