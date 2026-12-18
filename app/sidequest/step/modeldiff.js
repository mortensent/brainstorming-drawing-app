/* Comparing two 3D models body by body (no browser API, so tests reach it).
   A body is { name, size: [x, y, z], tris }. Bodies pair by name, in order
   (an assembly can hold several bodies of one name). A pair whose box size
   moves more than the tolerance, or whose triangle count moves more than 2 %,
   is "changed"; a body only in one model is "added" or "removed". */

export function bodyDiff(before, after, tol = 0.01) {
  const left = new Map();
  before.forEach(b => { const k = b.name || ''; if (!left.has(k)) left.set(k, []); left.get(k).push(b); });
  const out = { added: [], removed: [], changed: [], same: 0 };
  for (const b of after) {
    const q = left.get(b.name || '');
    const a = q && q.shift();
    if (!a) { out.added.push(b); continue; }
    const moved = a.size.map((v, i) => b.size[i] - v);
    const big = moved.some(d => Math.abs(d) > tol);
    const tri = Math.abs(b.tris - a.tris) > Math.max(2, 0.02 * Math.max(a.tris, b.tris));
    if (big || tri) out.changed.push({ name: b.name, before: a, after: b, moved });
    else out.same++;
  }
  left.forEach(q => q.forEach(a => out.removed.push(a)));
  return out;
}

/* The overall size change, [dx, dy, dz], and whether any part of it shows. */
export function sizeChange(before, after, tol = 0.01) {
  const d = after.map((v, i) => v - before[i]);
  return { d, any: d.some(x => Math.abs(x) > tol) };
}
