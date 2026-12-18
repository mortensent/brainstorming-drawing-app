/* The edges and snap points of a tessellated STEP body. No browser, no three.js,
   so tests/lib.test.mjs can reach it.

   OpenCascade gives each B-rep face its own triangles (brep_faces: first..last
   triangle), and repeats the shared points at each face's border. So:
     1. weld points by position;
     2. a face's border is the triangle sides it uses once;
     3. a border side shared by faces A and B lies on the edge between A and B;
     4. chain those sides, split them at sharp corners, and say what each piece
        is: a straight line, an arc or a full circle (centre, radius), or a curve.
   The snap points are the centres of circles and arcs (hole centres, corner
   radii), the corners where edges end, and the middles of straight edges. */
import { sub, add, mul, dot, cross, len, norm, dist, eigenSym3, basis, fitCircle2 } from './geom.js';

const DEG = Math.PI / 180;

export function extractFeatures(position, index, faces, opts = {}) {
  const splitAngle = (opts.splitAngle ?? 40) * DEG;
  const nv = position.length / 3;
  const P = i => [position[3 * i], position[3 * i + 1], position[3 * i + 2]];

  // 1. Weld.
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) { const v = position[3 * i + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  const diag = nv ? dist(lo, hi) : 1;
  const q = Math.max(diag * 1e-7, 1e-6);
  const weld = new Int32Array(nv), keyOf = new Map(), wpos = [];
  for (let i = 0; i < nv; i++) {
    const k = `${Math.round(position[3 * i] / q)},${Math.round(position[3 * i + 1] / q)},${Math.round(position[3 * i + 2] / q)}`;
    let w = keyOf.get(k);
    if (w === undefined) { w = wpos.length; keyOf.set(k, w); wpos.push(P(i)); }
    weld[i] = w;
  }

  // 2. Each face's border sides.
  const ranges = faces && faces.length ? faces : [{ first: 0, last: index.length / 3 - 1 }];
  const sideFaces = new Map();   // "a,b" -> [face ids that have it on their border]
  ranges.forEach((f, fi) => {
    const count = new Map();
    for (let t = f.first; t <= f.last; t++) {
      const v = [weld[index[3 * t]], weld[index[3 * t + 1]], weld[index[3 * t + 2]]];
      for (let k = 0; k < 3; k++) {
        const a = v[k], b = v[(k + 1) % 3];
        if (a === b) continue;
        const key = a < b ? `${a},${b}` : `${b},${a}`;
        count.set(key, (count.get(key) || 0) + 1);
      }
    }
    for (const [key, c] of count) if (c === 1) {
      const l = sideFaces.get(key);
      if (l) l.push(fi); else sideFaces.set(key, [fi]);
    }
  });

  // 3. Group the border sides by the pair of faces they lie between.
  const groups = new Map();
  for (const [key, fl] of sideFaces) {
    const pair = fl.length >= 2 ? [Math.min(fl[0], fl[1]), Math.max(fl[0], fl[1])] : [fl[0], -1];
    const g = `${pair[0]}|${pair[1]}`;
    let e = groups.get(g);
    if (!e) groups.set(g, (e = { faces: pair, sides: [] }));
    const [a, b] = key.split(',').map(Number);
    e.sides.push([a, b]);
  }

  // 4. Chain, split, classify.
  const edges = [];
  for (const g of groups.values()) {
    for (const chain of chains(g.sides)) {
      for (const piece of splitAtCorners(chain, wpos, splitAngle)) {
        const e = classifyEdge(piece.map(w => wpos[w]), piece.length > 2 && piece[0] === piece[piece.length - 1]);
        e.faces = g.faces;
        e.ends = e.closed ? [] : [piece[0], piece[piece.length - 1]];
        edges.push(e);
      }
    }
  }
  edges.forEach((e, i) => { e.id = i; });

  // Snap points: centres, corners (edge ends), middles of straight edges.
  const snaps = [];
  const corner = new Map();
  for (const e of edges) {
    if (e.type === 'circle' || e.type === 'arc') snaps.push({ kind: 'centre', p: e.center, edge: e.id });
    if (e.type === 'line') snaps.push({ kind: 'midpoint', p: mul(add(e.a, e.b), 0.5), edge: e.id });
    for (const w of e.ends) if (!corner.has(w)) corner.set(w, { kind: 'corner', p: wpos[w], edge: e.id });
  }
  snaps.push(...corner.values());

  const faceEdges = ranges.map(() => []);
  for (const e of edges) for (const f of e.faces) if (f >= 0) faceEdges[f].push(e.id);
  return { edges, snaps, faceEdges };
}

/* Border sides -> ordered chains of welded points (closed chains repeat the start). */
function chains(sides) {
  const adj = new Map();
  const link = (a, b, i) => { let l = adj.get(a); if (!l) adj.set(a, (l = [])); l.push([b, i]); };
  sides.forEach(([a, b], i) => { link(a, b, i); link(b, a, i); });
  const used = new Uint8Array(sides.length), out = [];
  const walk = start => {
    const path = [start];
    let cur = start;
    for (;;) {
      const next = (adj.get(cur) || []).find(([, i]) => !used[i]);
      if (!next) break;
      used[next[1]] = 1; cur = next[0]; path.push(cur);
      if (cur === start) break;
    }
    return path;
  };
  // Open chains first (start at a point with one side), then loops.
  for (const [p, l] of adj) if (l.length === 1 && !used[l[0][1]]) out.push(walk(p));
  for (let i = 0; i < sides.length; i++) if (!used[i]) {
    const p = walk(sides[i][0]);
    if (p.length > 1) out.push(p);
  }
  return out;
}

/* Split a chain where it turns sharply (a rectangle's corners); keep arcs whole. */
function splitAtCorners(chain, wpos, splitAngle) {
  const closed = chain.length > 3 && chain[0] === chain[chain.length - 1];
  const pts = closed ? chain.slice(0, -1) : chain;
  const n = pts.length;
  const turn = i => {
    const a = wpos[pts[(i - 1 + n) % n]], b = wpos[pts[i]], c = wpos[pts[(i + 1) % n]];
    const u = norm(sub(b, a)), v = norm(sub(c, b));
    return Math.acos(Math.max(-1, Math.min(1, dot(u, v))));
  };
  const cuts = [];
  for (let i = closed ? 0 : 1; i < (closed ? n : n - 1); i++) if (turn(i) > splitAngle) cuts.push(i);
  if (!cuts.length) return [chain];
  if (!closed) {
    const out = []; let s = 0;
    for (const c of cuts) { out.push(pts.slice(s, c + 1)); s = c; }
    out.push(pts.slice(s));
    return out;
  }
  const out = [];
  for (let k = 0; k < cuts.length; k++) {
    const s = cuts[k], e = cuts[(k + 1) % cuts.length];
    const piece = [];
    for (let i = s; ; i = (i + 1) % n) { piece.push(pts[i]); if (i === e && piece.length > 1) break; }
    out.push(piece);
  }
  return out;
}

/* What an edge is, from its points in order. */
export function classifyEdge(pts, closed = false) {
  const a = pts[0], b = pts[pts.length - 1];
  let length = 0;
  for (let i = 1; i < pts.length; i++) length += dist(pts[i - 1], pts[i]);
  const base = { points: pts, length, closed };
  if (!closed) {
    const d = norm(sub(b, a)), L = dist(a, b);
    const off = Math.max(...pts.map(p => { const w = sub(p, a); return len(sub(w, mul(d, dot(w, d)))); }));
    if (L > 0 && off < Math.max(L * 1e-3, 1e-4)) return { ...base, type: 'line', a, b, dir: d, length: L };
  }
  const ring = closed ? pts.slice(0, -1) : pts;
  if (ring.length >= 4) {
    const c = mul(ring.reduce(add, [0, 0, 0]), 1 / ring.length);
    const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (const p of ring) { const w = sub(p, c); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) M[i][j] += w[i] * w[j]; }
    const { values, vectors } = eigenSym3(M);
    const normal = vectors[0];
    if (values[0] <= Math.max(values[1], 1e-12) * 1e-4) {
      const [u, v] = basis(normal);
      const fit = fitCircle2(ring.map(p => [dot(p, u), dot(p, v)]));
      if (fit && fit.r > 0 && fit.rms < Math.max(fit.r * 0.01, 1e-4)) {
        const center = add(add(mul(u, fit.cx), mul(v, fit.cy)), mul(normal, dot(c, normal)));
        // The angle the arc sweeps.
        let sweep = 0;
        for (let i = 1; i < pts.length; i++) {
          const p0 = sub(pts[i - 1], center), p1 = sub(pts[i], center);
          sweep += Math.atan2(dot(cross(p0, p1), normal), dot(p0, p1));
        }
        sweep = Math.abs(sweep) / DEG;
        if (sweep < 3) return { ...base, type: 'curve' };   // a nearly straight piece, not a radius
        const full = closed || sweep > 359;
        return { ...base, type: full ? 'circle' : 'arc', center, normal, radius: fit.r, sweep: full ? 360 : sweep };
      }
    }
  }
  return { ...base, type: 'curve' };
}

/* The point of a polyline nearest to p, and how far. */
export function nearestOnPolyline(pts, p) {
  let best = null, bd = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], d = sub(pts[i], a), L2 = dot(d, d);
    const t = L2 ? Math.max(0, Math.min(1, dot(sub(p, a), d) / L2)) : 0;
    const q = add(a, mul(d, t)), dd = dist(p, q);
    if (dd < bd) { bd = dd; best = q; }
  }
  return { p: best, d: bd };
}

/* The closest points of segments ab and cd: p on ab, q on cd, and how far apart,
   with the sine of the angle between them (0: parallel). */
export function segmentsClosest(a, b, c, d) {
  const u = sub(b, a), v = sub(d, c), w = sub(a, c);
  const A = dot(u, u), B = dot(u, v), C = dot(v, v), D = dot(u, w), E = dot(v, w);
  const den = A * C - B * B;
  const clamp = x => Math.max(0, Math.min(1, x));
  let s = den > 1e-12 * A * C ? clamp((B * E - C * D) / den) : 0;
  let t = C ? clamp((B * s + E) / C) : 0;
  s = A ? clamp((B * t - D) / A) : 0;
  const p = add(a, mul(u, s)), q = add(c, mul(v, t));
  const sin = A && C ? len(cross(u, v)) / Math.sqrt(A * C) : 0;
  return { p, q, d: dist(p, q), sin };
}

/* Where an edge of one body crosses or meets an edge of another (within tol):
   the corners of a change that neither revision has on its own, e.g. where the
   added material's edge meets the old body's edge. Parallel pieces are left out:
   their own corners already snap. */
export function edgeCrossings(a, b, tol, minSin = Math.sin(5 * DEG)) {
  const out = [];
  for (let i = 1; i < a.length; i++) for (let j = 1; j < b.length; j++) {
    const c = segmentsClosest(a[i - 1], a[i], b[j - 1], b[j]);
    if (c.d <= tol && c.sin >= minSin) out.push(mul(add(c.p, c.q), 0.5));
  }
  return out;
}

/* A circle edge's hole: the other circles on the same axis (a chamfer's rim, the
   bore, the far end), and whether it is a hole or a boss: the faces beside the
   circles point in at the axis for a hole, out for a boss.
   faceNormals(f) -> [[point, normal], ...] of face f. */
export function holeAt(feat, edge, faceNormals) {
  const n = edge.normal, c = edge.center;
  const onAxis = e => (e.type === 'circle' || e.type === 'arc') && Math.abs(dot(e.normal, n)) > 0.9999 &&
    len(sub(sub(e.center, c), mul(n, dot(sub(e.center, c), n)))) < Math.max(edge.radius * 0.01, 1e-3);
  const coax = feat.edges.filter(e => e.type === 'circle' && onAxis(e));
  let inward = 0, outward = 0;
  const faces = new Set(coax.flatMap(e => e.faces).filter(f => f >= 0));
  // Only the points near the hole: a large face beside it (a GLB's faces found by
  // angle can run far) must not outvote the hole's own wall.
  const reach = 1.5 * Math.max(...coax.map(e => e.radius), edge.radius);
  for (const f of faces) for (const [p, nm] of faceNormals(f)) {
    const w = sub(p, c), radial = sub(w, mul(n, dot(w, n))), r = len(radial);
    if (r < 1e-9 || r > reach) continue;
    const k = dot(nm, radial) / r;
    if (k < -0.2) inward++; else if (k > 0.2) outward++;
  }
  const along = coax.map(e => dot(e.center, n));
  const diameters = [...new Set(coax.map(e => +(2 * e.radius).toFixed(3)))].sort((a, b) => a - b);
  return { kind: inward > outward ? 'hole' : outward > inward ? 'boss' : 'circle', diameters, depth: along.length ? Math.max(...along) - Math.min(...along) : 0 };
}

/* Faces for a mesh that has none (a GLB): triangles joined across a shared side
   when their normals differ by less than `angle` degrees, so a flat face is one
   face and a faceted hole wall is one face, and a 90° corner splits them.
   The triangles are put in face order, as OpenCascade gives them, so the rest
   of the measuring works unchanged. Returns { index, faces: [{first, last}] }. */
export function faceGroups(position, index, angle = 30) {
  const nt = index.length / 3, nv = position.length / 3;
  // Weld points by position.
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) { const v = position[3 * i + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  const q = Math.max((nv ? dist(lo, hi) : 1) * 1e-7, 1e-6);
  const weld = new Int32Array(nv), keyOf = new Map();
  for (let i = 0; i < nv; i++) {
    const k = `${Math.round(position[3 * i] / q)},${Math.round(position[3 * i + 1] / q)},${Math.round(position[3 * i + 2] / q)}`;
    let w = keyOf.get(k); if (w === undefined) { w = keyOf.size; keyOf.set(k, w); }
    weld[i] = w;
  }
  // Each triangle's normal; the triangles on each side.
  const N = new Float64Array(nt * 3), sides = new Map();
  for (let t = 0; t < nt; t++) {
    const ia = index[3 * t], ib = index[3 * t + 1], ic = index[3 * t + 2];
    const A = [position[3 * ia], position[3 * ia + 1], position[3 * ia + 2]];
    const n = norm(cross(sub([position[3 * ib], position[3 * ib + 1], position[3 * ib + 2]], A), sub([position[3 * ic], position[3 * ic + 1], position[3 * ic + 2]], A)));
    N[3 * t] = n[0]; N[3 * t + 1] = n[1]; N[3 * t + 2] = n[2];
    const w = [weld[ia], weld[ib], weld[ic]];
    for (let k = 0; k < 3; k++) {
      const a = w[k], b = w[(k + 1) % 3]; if (a === b) continue;
      const key = a < b ? a * nv + b : b * nv + a;
      const l = sides.get(key); if (l) l.push(t); else sides.set(key, [t]);
    }
  }
  const cosMax = Math.cos(angle * DEG);
  const adj = Array.from({ length: nt }, () => []);
  for (const l of sides.values()) if (l.length === 2) { adj[l[0]].push(l[1]); adj[l[1]].push(l[0]); }   // more than two: not a smooth join
  const group = new Int32Array(nt).fill(-1), order = [], faces = [];
  for (let s = 0; s < nt; s++) {
    if (group[s] >= 0) continue;
    const g = faces.length, first = order.length;
    group[s] = g; const stack = [s];
    while (stack.length) {
      const t = stack.pop(); order.push(t);
      for (const u of adj[t]) if (group[u] < 0 && N[3 * t] * N[3 * u] + N[3 * t + 1] * N[3 * u + 1] + N[3 * t + 2] * N[3 * u + 2] > cosMax) { group[u] = g; stack.push(u); }
    }
    faces.push({ first: first, last: order.length - 1 });
  }
  const out = new Uint32Array(index.length);
  order.forEach((t, i) => { out[3 * i] = index[3 * t]; out[3 * i + 1] = index[3 * t + 1]; out[3 * i + 2] = index[3 * t + 2]; });
  return { index: out, faces };
}

/* The edge in another revision that matches `e` (user, 7 December 2026: pick an
   edge or a hole on one side and see the same one on the other, at its own size).
   Lines: nearly parallel, and the nearest by the distance from each one's middle
   to the other (so an edge made longer or shorter still matches). Circles and
   arcs: the same axis direction, the nearest centre. Curves: no match.
   Returns null when nothing is within `tol`. */
export function matchEdge(e, edges, tol) {
  if (!e || e.type === 'curve') return null;
  const mid = x => mul(add(x.a, x.b), 0.5);
  const toSeg = (p, x) => { const d = sub(x.b, x.a), L2 = dot(d, d); const t = L2 ? Math.max(0, Math.min(1, dot(sub(p, x.a), d) / L2)) : 0; return dist(p, add(x.a, mul(d, t))); };
  let best = null, bs = Infinity;
  for (const o of edges) {
    if (o.type !== e.type) continue;
    let s;
    if (e.type === 'line') {
      if (Math.abs(dot(e.dir, o.dir)) < 0.98) continue;
      s = toSeg(mid(e), o) + toSeg(mid(o), e);
    } else {
      if (Math.abs(dot(e.normal, o.normal)) < 0.98) continue;
      s = dist(e.center, o.center) + 0.25 * Math.abs(e.radius - o.radius);
    }
    if (s < bs) { bs = s; best = o; }
  }
  return bs <= tol ? best : null;
}
