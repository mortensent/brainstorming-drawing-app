/* One row per physical conductor. A multi-drop bus can be represented by
   several slide links. Its drops all belong to the same conductor. */
function traceGraph(edges, signalsOf) {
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
        const port = en.port || '';
        if (row.ends.some(x => x.node === en.node && x.port === port)) continue;
        const pin = signal.id && e.pinMap?.find(m => m.signalId === signal.id &&
          m.node === en.node && m.port === port)?.pinId;
        const end = {node:en.node, port, pin, key, lane:unique ? name : null};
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
          if (end.pin && end.pin === other.pin ||
              !end.pin && !other.pin && end.port && end.port === other.port && end.lane && end.lane === other.lane) {
            queue.push(other.key);
          } else if (other.lane && other.lane === end.lane) possible.push(other.key);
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
