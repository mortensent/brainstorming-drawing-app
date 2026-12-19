/* ------------------------------------------------------------------ engineering exports (BOM CSV & Netlist CSV/JSON) */
function csvCell(v) {
  const s = String(v ?? '');
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function csvText(headers, rows) {
  return [headers.map(csvCell).join(','), ...rows.map(r => r.map(csvCell).join(','))].join('\r\n') + '\r\n';
}

function nodePropVal(n, keys) {
  for (const [k, v] of n.props || []) {
    const lk = String(k || '').trim().toLowerCase();
    if (keys.includes(lk) && String(v || '').trim()) return String(v).trim();
  }
  return '';
}

function buildBomRows() {
  const groups = new Map();
  const leaves = doc.nodes.filter(n => !isContainer(n) && n.shape !== 'breakout');
  for (const n of leaves) {
    const pn = nodePropVal(n, ['part', 'part number', 'mpn', 'p/n', 'pn', 'model']);
    const desc = nodePropVal(n, ['description', 'desc', 'comment', 'value', 'spec']);
    const partDef = n.part && partById(n.part);
    const key = pn ? ('pn:' + pn.toLowerCase()) : ('nm:' + n.name.trim().toLowerCase() + '|' + (partDef?.id || n.shape));
    const cost = n.budget?.cost?.typ ?? n.budget?.cost?.max ?? n.budget?.cost?.min ?? null;
    const mass = n.budget?.mass?.typ ?? n.budget?.mass?.max ?? n.budget?.mass?.min ?? null;
    const pwr = n.budget?.power?.typ ?? n.budget?.power?.max ?? n.budget?.power?.min ?? null;
    let g = groups.get(key);
    if (!g) {
      g = { qty: 0, names: [], partNumber: pn || partDef?.name || '', description: desc || n.notes?.split('\n')[0] || '', shape: n.shape, cost: null, mass: null, power: null, owners: new Set(), notes: [] };
      groups.set(key, g);
    }
    g.qty++;
    g.names.push(n.name);
    if (cost != null) g.cost = (g.cost ?? 0) + cost;
    if (mass != null) g.mass = (g.mass ?? 0) + mass;
    if (pwr != null) g.power = (g.power ?? 0) + pwr;
    if (n.owner) g.owners.add(n.owner);
    if (n.notes && !g.notes.includes(n.notes.trim())) g.notes.push(n.notes.trim());
  }
  return [...groups.values()].map((g, idx) => ({
    item: idx + 1,
    qty: g.qty,
    names: g.names.join(', '),
    partNumber: g.partNumber,
    description: g.description,
    cost: g.cost != null ? Number(g.cost.toFixed(2)) : '',
    mass: g.mass != null ? Number(g.mass.toFixed(2)) : '',
    power: g.power != null ? Number(g.power.toFixed(3)) : '',
    owner: [...g.owners].join(', '),
    notes: g.notes.join(' | '),
  }));
}

function bomCSV() {
  const rows = buildBomRows();
  return csvText(
    ['Item', 'Qty', 'Boxes / Designators', 'Part Number', 'Description', 'Cost', 'Mass (g)', 'Power (W)', 'Owner', 'Notes'],
    rows.map(r => [r.item, r.qty, r.names, r.partNumber, r.description, r.cost, r.mass, r.power, r.owner, r.notes])
  );
}

function exportBomCSV() {
  download(fileBase() + '-bom.csv', bomCSV(), 'text/csv;charset=utf-8');
  toast('BOM CSV downloaded');
}

function formatPhys(e) {
  const p = e?.phys; if (!p) return '';
  return [p.cable, p.length, p.gauge, p.connector, p.shield ? 'shielded' : ''].filter(Boolean).join(' · ');
}
function formatProto(t) {
  const p = typeof effectiveProto === 'function' ? effectiveProto(t) : (t?.proto || {});
  return [p.speed, p.voltage ? p.voltage + ' V' : '', p.gearRatio ? 'ratio ' + p.gearRatio : '', p.torque].filter(Boolean).join(' · ');
}

function buildNetlist() {
  const { nets, graph } = computeNets();
  const outNets = [];
  for (const net of nets) {
    const pins = [];
    const seen = new Set();
    for (const row of net.rows) {
      const e = row.edge, t = tagOf(e);
      const sp = e.sigPins?.[row.signal.id] || {};
      const phys = formatPhys(e), proto = formatProto(t);
      for (const end of row.ends) {
        const n = byId(end.node); if (!n) continue;
        const portObj = n.ports?.find(q => q.id === end.port);
        const mappedPin = (end.idx === 0 ? sp.from : end.idx === 1 ? sp.to : '') || end.pin || (end.idx === 0 ? e.fromLabel : end.idx === 1 ? e.toLabel : (e.taps?.[end.idx - 2]?.label || '')) || '';
        const role = endRole(graph, row, end) || sigDir(t, row.signal) || '';
        const sigName = endSignalName(row, end);
        const k = `${n.id}|${portObj?.id || ''}|${mappedPin}|${sigName}|${e.id}`;
        if (seen.has(k)) continue;
        seen.add(k);
        pins.push({
          net: net.name,
          signal: sigName,
          box: n.name,
          boxId: n.id,
          port: portObj?.name || '',
          pin: mappedPin,
          direction: role,
          tag: t?.name || '',
          protocol: proto,
          physical: phys,
        });
      }
    }
    outNets.push({ name: net.name, pins });
  }
  /* Include single-wire signals (doc.signals / n.sigs) as nets too. */
  for (const s of doc.signals || []) {
    const holders = doc.nodes.filter(n => n.sigs?.some(a => a.signal === s.id));
    if (!holders.length) continue;
    const pins = [];
    for (const n of holders) for (const a of n.sigs.filter(x => x.signal === s.id)) {
      const portObj = n.ports?.find(q => q.id === a.port);
      pins.push({
        net: s.name,
        signal: s.name,
        box: n.name,
        boxId: n.id,
        port: portObj?.name || '',
        pin: a.pin || '',
        direction: a.role === 'out' ? 'drive' : a.role === 'bidir' ? 'both' : 'listen',
        tag: 'Signal',
        protocol: '',
        physical: '',
      });
    }
    outNets.push({ name: s.name, pins });
  }
  return { title: doc.title, exportedAt: new Date().toISOString(), nets: outNets };
}

function netlistCSV() {
  const nl = buildNetlist();
  const rows = [];
  for (const net of nl.nets) for (const p of net.pins) {
    rows.push([net.name, p.signal, p.box, p.port, p.pin, p.direction, p.tag, p.protocol, p.physical]);
  }
  return csvText(['Net', 'Signal', 'Box', 'Port', 'Pin', 'Direction', 'Tag', 'Protocol', 'Physical'], rows);
}

function exportNetlistCSV() {
  download(fileBase() + '-netlist.csv', netlistCSV(), 'text/csv;charset=utf-8');
  toast('Netlist CSV downloaded');
}

function exportNetlistJSON() {
  download(fileBase() + '-netlist.json', JSON.stringify(buildNetlist(), null, 2), 'application/json');
  toast('Netlist JSON downloaded');
}
