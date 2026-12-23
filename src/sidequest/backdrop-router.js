/* A small single-layer PCB autorouter. Traces run on a grid in 45° steps and claim the cells they
   use, so no two nets ever cross or touch. A diagonal step also needs both cells beside it, which
   stops two diagonals from crossing between grid points. */
function boardRouter(b, P) {
  const nx = Math.floor((b.x1 - b.x0) / P), ny = Math.floor((b.y1 - b.y0) / P), N = nx * ny, own = new Int16Array(N);   // 0 free, -1 blocked, else the net
  const D = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]], g = new Float32Array(N), from = new Int32Array(N), dirA = new Int8Array(N), seen = new Int32Array(N);
  let pass = 0; const nets = [];
  const cell = (x, y) => clamp(Math.round((y - b.y0) / P), 0, ny - 1) * nx + clamp(Math.round((x - b.x0) / P), 0, nx - 1), at = c => [b.x0 + c % nx * P, b.y0 + (c / nx | 0) * P];
  const block = (x0, y0, x1, y1, v = -1) => { for (let j = Math.max(0, Math.ceil((y0 - b.y0) / P)); j <= Math.min(ny - 1, Math.floor((y1 - b.y0) / P)); j++) for (let i = Math.max(0, Math.ceil((x0 - b.x0) / P)); i <= Math.min(nx - 1, Math.floor((x1 - b.x0) / P)); i++) own[j * nx + i] = v; };
  /* binary heap of cells by estimated length */
  const hk = [], hc = [];
  const push = (k, c) => { let i = hk.length; hk.push(k); hc.push(c); while (i) { const p = i - 1 >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hc[i] = hc[p]; i = p; } hk[i] = k; hc[i] = c; };
  const pop = () => { const c = hc[0], k = hk.pop(), v = hc.pop(), n = hk.length; if (n) { let i = 0; for (;;) { let j = 2 * i + 1; if (j >= n) break; if (j + 1 < n && hk[j + 1] < hk[j]) j++; if (hk[j] >= k) break; hk[i] = hk[j]; hc[i] = hc[j]; i = j; } hk[i] = k; hc[i] = v; } return c; };
  function route(a, z, { limit = 9000, dir = -1 } = {}) {
    if (own[a] || own[z] || a === z) return null;
    const zx = z % nx, zy = z / nx | 0, est = c => { const dx = Math.abs(c % nx - zx), dy = Math.abs((c / nx | 0) - zy); return Math.max(dx, dy) + .414 * Math.min(dx, dy); };
    pass++; hk.length = hc.length = 0; g[a] = 0; seen[a] = pass; from[a] = -1; dirA[a] = dir; push(est(a), a);
    for (let n = 0; hk.length && n < limit; n++) {
      const c = pop(); if (c === z) { const path = []; for (let q = z; q !== -1; q = from[q]) path.push(q); path.reverse(); const id = nets.length + 1; for (const q of path) own[q] = id; const pts = simplify(path.map(at)); nets.push(pts); return pts; }
      const x = c % nx, y = c / nx | 0, d0 = dirA[c];
      for (let d = 0; d < 8; d++) {
        const turn = d0 < 0 ? 0 : Math.min((d - d0 + 8) % 8, (d0 - d + 8) % 8); if (turn > 1) continue;   // 45° bends only
        const X = x + D[d][0], Y = y + D[d][1]; if (X < 1 || Y < 1 || X >= nx - 1 || Y >= ny - 1) continue;
        const q = Y * nx + X; if (own[q]) continue; if (d & 1 && (own[y * nx + X] || own[Y * nx + x])) continue;
        const v = g[c] + (d & 1 ? 1.414 : 1) + turn * .7; if (seen[q] === pass && g[q] <= v) continue;
        seen[q] = pass; g[q] = v; from[q] = c; dirA[q] = d; push(v + est(q), q);
      }
    }
    return null;
  }
  const simplify = p => p.filter((q, i) => !i || i === p.length - 1 || Math.sign(q[0] - p[i - 1][0]) !== Math.sign(p[i + 1][0] - q[0]) || Math.sign(q[1] - p[i - 1][1]) !== Math.sign(p[i + 1][1] - q[1]));
  /* claim a hand-made path (a meander, a straight bus wire) if every cell of it is free */
  function lay(pts) {
    const cells = []; for (let i = 1; i < pts.length; i++) { const [x, y] = pts[i - 1], [X, Y] = pts[i], n = Math.max(Math.abs(X - x), Math.abs(Y - y)) / P; for (let k = i > 1 ? 1 : 0; k <= n + .01; k++) cells.push(cell(x + (X - x) * k / n, y + (Y - y) * k / n)); }
    if (cells.some(c => own[c])) return null; const id = nets.length + 1; for (const c of cells) own[c] = id; nets.push(pts); return pts;
  }
  const free = (x, y, r = 1) => { const c = cell(x, y), i = c % nx, j = c / nx | 0; for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) { const X = i + u, Y = j + v; if (X < 1 || Y < 1 || X >= nx - 1 || Y >= ny - 1 || own[Y * nx + X]) return false; } return true; };
  return { P, cell, at, block, route, lay, free, nets, own };
}
