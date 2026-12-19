function endsOf(e) {
  return [{ node: e.from, side: e.fromSide, label: e.fromLabel, port: e.fromPort, idx: 0 }, { node: e.to, side: e.toSide, label: e.toLabel, port: e.toPort, idx: 1 },
    ...(e.taps || []).map((t, i) => ({ node: t.node, side: t.side, label: t.label, port: t.port, idx: i + 2 }))].filter(x => x.node);
}
const endNodes = e => endsOf(e).map(x => x.node);
