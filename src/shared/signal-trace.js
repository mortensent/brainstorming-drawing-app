/* Signal names compared across bundles: "+5V" and "5V", "+3.3V" and "3V3", "0V" and "GND" agree. */
function normSig(name) {
  const s = String(name || '').trim().toUpperCase().replace(/[\s_]+/g, '').replace(/^\+/, '').replace(/^(\d+)\.(\d+)V$/, '$1V$2');
  return ['0V', 'GROUND', 'VSS'].includes(s) ? 'GND' : s;
}
/* A conductor a connection does not carry: the whole connection (no node), or one end of a bus. */
const omittedAt = (e, signalId, node) => !!signalId && !!e.omit?.some(o => o.signalId === signalId && (!o.node || o.node === node));
/* Swapped pairs: the conductor called TX at the first end of a connection is RX at the other ends. */
const SWAP_PAIRS = [['TX', 'RX'], ['TXD', 'RXD'], ['TX+', 'RX+'], ['TX-', 'RX-'], ['TX−', 'RX−'], ['SDO', 'SDI'], ['DOUT', 'DIN'], ['RTS', 'CTS']];
function farName(name) {
  const n = String(name || '').trim(), u = n.toUpperCase();
  for (const [a, b] of SWAP_PAIRS) { if (u === a) return b; if (u === b) return a; }
  return n;
}
/* Two conductor ends at one box are joined when they share a pin ID, or share a port and a signal
   name. A breakout box (port '*') joins conductors by name. An explicit pin wins over the name. */
function endsJoin(end, other) {
  if (other.key === end.key) return false;
  if (end.pin || other.pin) return !!end.pin && end.pin === other.pin;
  return !!end.port && end.port === other.port && !!end.lane && end.lane === other.lane;
}
/* One row per physical conductor. A multi-drop bus can be represented by
   several slide links. Its drops all belong to the same conductor.
   opts.breakout(nodeId): true for a passive box that joins conductors by name. */
function traceGraph(edges, signalsOf, opts = {}) {
  const rows = new Map(), at = new Map();
  for (const e of edges) {
    if (e.ghost) continue;
    const signals = signalsOf(e);
    signals.forEach((signal,i) => {
      const key = JSON.stringify([e.net || e.id, signal.id || i]);
      let row = rows.get(key);
      if (!row) {
        row = {key, signal, i, edge:e, links:new Set(), ends:[]};
        rows.set(key,row);
      }
      row.links.add(e.id);
      const name = signal.name?.trim();
      const unique = name && signals.filter(x => x.name?.trim() === name).length === 1;
      for (const en of endsOf(e)) {
        if (omittedAt(e, signal.id, en.node)) continue;
        const through = !!opts.breakout?.(en.node), port = through ? '*' : en.port || '';
        if (row.ends.some(x => x.node === en.node && x.port === port)) continue;
        const pin = signal.id && e.pinMap?.find(m => m.signalId === signal.id &&
          m.node === en.node && (through || (m.port || '') === port))?.pinId;
        const end = {node:en.node, port, pin, key, idx:en.idx, through, lane:unique ? (through ? normSig(name) : name) : null};
        row.ends.push(end);
        if (!at.has(en.node)) at.set(en.node,[]);
        at.get(en.node).push(end);
      }
    });
  }
  return {rows,at};
}

// Explicit pins are local to a box and can bridge ports or differently named
// signals. A shared port alone never shorts the different lanes of a bundle.
function walkSignal(graph, start, choices = []) {
  const seen = new Set(), nodes = new Set(), links = new Map(), stops = [];
  const queue = [start], previews = [];
  function visit() {
    for (const key of queue) {
      const row = graph.rows.get(key);
      if (!row || seen.has(key)) continue;
      seen.add(key);
      for (const id of row.links) {
        if (!links.has(id)) links.set(id,new Set());
        links.get(id).add(row.i);
      }
      for (const end of row.ends) {
        nodes.add(end.node);
        const possible = [];
        for (const other of graph.at.get(end.node)) {
          if (other.key === key || other.pin && end.pin && other.pin !== end.pin) continue;
          if (endsJoin(end, other)) queue.push(other.key);
          else if (other.lane && other.lane === end.lane) possible.push(other.key);
        }
        if (possible.length) stops.push({end,possible});
      }
    }
    queue.length = 0;
  }
  visit();
  // Replay only choices still reachable after edits or undo.
  for (const key of choices) if (!seen.has(key) && stops.some(x => x.possible.includes(key))) {
    previews.push(key); queue.push(key); visit();
  }
  const options = new Map();
  for (const {end,possible} of stops) for (const key of possible) {
    if (!seen.has(key)) options.set(key,end.node);
  }
  return {seen,nodes,links,options,previews};
}
