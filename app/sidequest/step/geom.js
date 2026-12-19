/* Measuring geometry for the STEP viewer. Plain arrays [x, y, z], no browser
   or three.js, so tests/geom.test.mjs can reach it.

   A STEP face arrives as triangles. Its points and normals say what it is:
     plane     every normal the same
     cylinder  every normal at right angles to one axis, points at one radius
   and two faces give a distance (parallel planes, parallel axes, axis to
   plane) or an angle. */

export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = a => Math.hypot(a[0], a[1], a[2]);
export const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const dist = (a, b) => len(sub(a, b));
const DEG = 180 / Math.PI;

/* Eigen-decomposition of a symmetric 3x3 matrix (Jacobi). Returns
   {values: [..], vectors: [[..],[..],[..]]}, smallest value first. */
export function eigenSym3(m) {
  const a = m.map(r => r.slice());
  const v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let sweep = 0; sweep < 50; sweep++) {
    let off = Math.abs(a[0][1]) + Math.abs(a[0][2]) + Math.abs(a[1][2]);
    if (off < 1e-15) break;
    for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
      if (Math.abs(a[p][q]) < 1e-18) continue;
      const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
      const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
      const c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < 3; k++) { const akp = a[k][p], akq = a[k][q]; a[k][p] = c * akp - s * akq; a[k][q] = s * akp + c * akq; }
      for (let k = 0; k < 3; k++) { const apk = a[p][k], aqk = a[q][k]; a[p][k] = c * apk - s * aqk; a[q][k] = s * apk + c * aqk; }
      for (let k = 0; k < 3; k++) { const vkp = v[k][p], vkq = v[k][q]; v[k][p] = c * vkp - s * vkq; v[k][q] = s * vkp + c * vkq; }
    }
  }
  const pairs = [0, 1, 2].map(i => ({ value: a[i][i], vector: [v[0][i], v[1][i], v[2][i]] })).sort((x, y) => x.value - y.value);
  return { values: pairs.map(p => p.value), vectors: pairs.map(p => norm(p.vector)) };
}

/* Two unit vectors at right angles to n. */
export function basis(n) {
  const a = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const u = norm(cross(n, a));
  return [u, cross(n, u)];
}

/* Least-squares circle through 2D points (Kasa). {cx, cy, r, rms}. */
export function fitCircle2(pts) {
  let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, sxz = 0, syz = 0, sz = 0;
  const n = pts.length;
  for (const [x, y] of pts) { const z = x * x + y * y; sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y; sxz += x * z; syz += y * z; sz += z; }
  // Solve [sxx sxy sx; sxy syy sy; sx sy n] [A B C]' = [sxz syz sz]'  for x^2+y^2 = A x + B y + C
  const M = [[sxx, sxy, sx], [sxy, syy, sy], [sx, sy, n]], R = [sxz, syz, sz];
  const det3 = m => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const D = det3(M);
  if (Math.abs(D) < 1e-12) return null;
  const col = (i) => M.map((row, r) => row.map((v, c) => (c === i ? R[r] : v)));
  const A = det3(col(0)) / D, B = det3(col(1)) / D, C = det3(col(2)) / D;
  const cx = A / 2, cy = B / 2, r = Math.sqrt(Math.max(0, C + cx * cx + cy * cy));
  let e = 0;
  for (const [x, y] of pts) e += (Math.hypot(x - cx, y - cy) - r) ** 2;
  return { cx, cy, r, rms: Math.sqrt(e / n) };
}

/* What a face is, from its points and (unit) normals. */
export function classifyFace(points, normals) {
  if (!points.length) return { type: 'unknown' };
  const c = mul(points.reduce(add, [0, 0, 0]), 1 / points.length);
  // Plane: normals agree.
  let nAvg = norm(normals.reduce(add, [0, 0, 0]));
  const spread = Math.max(...normals.map(n => Math.acos(Math.min(1, Math.abs(dot(n, nAvg))))));
  const size = Math.max(...points.map(p => dist(p, c))) || 1;
  if (spread < 0.5 / DEG) {
    const flat = Math.max(...points.map(p => Math.abs(dot(sub(p, c), nAvg))));
    if (flat < size * 1e-3 + 1e-6) return { type: 'plane', point: c, normal: nAvg };
  }
  // Cylinder: the axis is the direction the normals never point along.
  const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const n of normals) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) M[i][j] += n[i] * n[j];
  const { values, vectors } = eigenSym3(M);
  const axis = vectors[0];
  if (values[0] / (values[2] || 1) < 0.02) {
    const [u, v] = basis(axis);
    const pts2 = points.map(p => [dot(p, u), dot(p, v)]);
    const fit = fitCircle2(pts2);
    if (fit && fit.r > 0 && fit.rms < Math.max(fit.r * 0.02, 1e-4)) {
      const along = points.map(p => dot(p, axis));
      const lo = Math.min(...along), hi = Math.max(...along);
      const center = add(add(mul(u, fit.cx), mul(v, fit.cy)), mul(axis, (lo + hi) / 2));
      // Inward normals (a hole) point at the axis.
      const p0 = points[0], n0 = normals[0];
      const toAxis = sub(center, p0);
      const radial = sub(toAxis, mul(axis, dot(toAxis, axis)));
      const hole = dot(radial, n0) > 0;
      // How far round it goes: a full bore or boss, or part of one (a corner radius).
      const ang = pts2.map(([x, y]) => Math.atan2(y - fit.cy, x - fit.cx)).sort((p, q) => p - q);
      let gap = ang[0] + 2 * Math.PI - ang[ang.length - 1];
      for (let i = 1; i < ang.length; i++) gap = Math.max(gap, ang[i] - ang[i - 1]);
      const sweep = 360 - gap * DEG;
      return { type: 'cylinder', axis, center, radius: fit.r, diameter: 2 * fit.r, length: hi - lo, hole, sweep, full: sweep > 300 };
    }
  }
  return { type: 'surface', point: c, normal: nAvg };
}

/* Distance from a point to a line (point + unit direction). */
export const pointLine = (p, a, d) => { const w = sub(p, a); return len(sub(w, mul(d, dot(w, d)))); };

/* The measurement between two classified faces (or points). */
export function between(a, b) {
  const par = (u, v) => Math.abs(dot(u, v)) > Math.cos(0.5 / DEG);
  const angle = (u, v) => Math.acos(Math.min(1, Math.abs(dot(u, v)))) * DEG;
  if (a.type === 'plane' && b.type === 'plane') {
    if (par(a.normal, b.normal)) return { kind: 'distance', value: Math.abs(dot(sub(b.point, a.point), a.normal)), text: 'between parallel faces' };
    return { kind: 'angle', value: 180 - Math.acos(Math.max(-1, Math.min(1, dot(a.normal, b.normal)))) * DEG, text: 'between faces' };
  }
  if (a.type === 'cylinder' && b.type === 'cylinder') {
    if (par(a.axis, b.axis)) return { kind: 'distance', value: pointLine(b.center, a.center, a.axis), text: 'between axes (centre to centre)' };
    return { kind: 'angle', value: angle(a.axis, b.axis), text: 'between axes' };
  }
  const [cyl, pl] = a.type === 'cylinder' ? [a, b] : [b, a];
  if (cyl.type === 'cylinder' && pl.type === 'plane') {
    if (Math.abs(dot(cyl.axis, pl.normal)) < Math.sin(0.5 / DEG)) return { kind: 'distance', value: Math.abs(dot(sub(cyl.center, pl.point), pl.normal)), text: 'from axis to face' };
    return { kind: 'angle', value: 90 - angle(cyl.axis, pl.normal), text: 'between axis and face' };
  }
  const pa = a.center || a.point, pb = b.center || b.point;
  if (pa && pb) return { kind: 'distance', value: dist(pa, pb), text: 'between centres' };
  return null;
}

/* Overall size of a set of points' box. */
export function boxSize(min, max) { return sub(max, min); }

/* --- Measuring between two picked things (the Measure tool) ---
   A pick is reduced to one of three shapes:
     point  {shape:'point', p, r?, normal?}   a corner, a free point, or a
            circle's centre (r = its radius, normal = its plane's normal)
     line   {shape:'line', p, dir, r?}        a straight edge, or a cylinder's
            axis (r = its radius)
     plane  {shape:'plane', p, normal}        a flat face
   measure(a, b, mode) gives the shortest distance between them, from one
   point to the other, so the X, Y and Z parts can be shown. mode 'centre'
   (default), 'min' or 'max' moves the ends out to the circles' or cylinders'
   edges, along the measured line. */
const foot = (p, a, d) => add(a, mul(d, dot(sub(p, a), d)));
const parallel = (u, v) => Math.abs(dot(u, v)) > Math.cos(0.5 / DEG);
const square = (u, v) => Math.abs(dot(u, v)) < Math.sin(0.5 / DEG);

export function measure(a, b, mode = 'centre') {
  const order = { point: 0, line: 1, plane: 2 };
  let swap = false;
  if (order[a.shape] > order[b.shape]) { [a, b] = [b, a]; swap = true; }
  let from, to;
  const angle = (deg, text) => ({ kind: 'angle', value: deg, text });
  const k = a.shape + '-' + b.shape;
  if (k === 'point-point') { from = a.p; to = b.p; }
  else if (k === 'point-line') { from = a.p; to = foot(a.p, b.p, b.dir); }
  else if (k === 'point-plane') { from = a.p; to = sub(a.p, mul(b.normal, dot(sub(a.p, b.p), b.normal))); }
  else if (k === 'line-line') {
    if (!parallel(a.dir, b.dir)) return angle(Math.acos(Math.min(1, Math.abs(dot(a.dir, b.dir)))) * DEG, 'between the edges');
    from = a.p; to = foot(a.p, b.p, b.dir);
  } else if (k === 'line-plane') {
    if (!square(a.dir, b.normal)) return angle(90 - Math.acos(Math.min(1, Math.abs(dot(a.dir, b.normal)))) * DEG, 'between the edge and the face');
    from = a.p; to = sub(a.p, mul(b.normal, dot(sub(a.p, b.p), b.normal)));
  } else {
    if (!parallel(a.normal, b.normal)) return angle(180 - Math.acos(Math.max(-1, Math.min(1, dot(a.normal, b.normal)))) * DEG, 'between the faces');
    from = a.p; to = sub(a.p, mul(b.normal, dot(sub(a.p, b.p), b.normal)));
  }
  // Min and max: move each end out by its radius, when the radius lies along the measured line.
  const d0 = dist(from, to), u = d0 > 1e-9 ? norm(sub(to, from)) : null;
  const radial = s => s.r > 0 && u && (s.shape === 'line' ? square(s.dir, u) : !s.normal || square(s.normal, u));
  const hasRadius = radial(a) || radial(b);
  if (mode !== 'centre' && hasRadius) {
    const sign = mode === 'min' ? 1 : -1;
    if (radial(a)) from = add(from, mul(u, sign * a.r));
    if (radial(b)) to = sub(to, mul(u, sign * b.r));
    if (mode === 'min' && dot(sub(to, from), u) < 0) to = from;   // overlapping: no gap
  }
  if (swap) [from, to] = [to, from];
  const d = sub(to, from);
  return { kind: 'distance', value: len(d), from, to, delta: d.map(Math.abs), modes: hasRadius };
}
