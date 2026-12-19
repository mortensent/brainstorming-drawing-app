function connectChoices(a, b) {
  const uses = portUses(), out = new Map();
  const free = (n, p) => { const m = portMax(p); return !m || (uses.get(n.id + ':' + p.id) || 0) < m; };
  const pairs = [];
  for (const pa of a.ports || []) for (const pb of b.ports || []) {
    const c = compatible(pa.type, pb.type); if (!c.ok || c.sev || familyOf(pa.type) === null) continue;
    if (isPowerType(pa.type)) { const src = pa.dir === 'out' ? pa : pb.dir === 'out' ? pb : null, snk = src === pa ? pb : pa; if (src && !voltsFit(voltsOf(src), voltsOf(snk))) continue; }
    const k = pa.type === pb.type ? pa.type : pa.dir === 'out' ? pa.type : pb.type;
    const noSrc = isPowerType(pa.type) && pa.dir !== 'out' && pb.dir !== 'out';
    pairs.push({ k, pa, pb, s: (noSrc ? 3 : 0) + (free(a, pa) ? 0 : 5) + (free(b, pb) ? 0 : 5) + ((pa.dir === 'out' && pb.dir === 'in') || (pa.dir === 'in' && pb.dir === 'out') ? 0 : 1) });
  }
  pairs.sort((x, y) => x.s - y.s);
  for (const p of pairs) if (!out.has(p.k)) out.set(p.k, p);
  return [...out.values()];
}
