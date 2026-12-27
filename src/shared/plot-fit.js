/* ------------------------------------------------------------------ fits and outliers
   Curves fitted by least squares (Levenberg-Marquardt), with standard errors for the parameters,
   and two ways to find outliers: by distance from the fit, and by modified z-score. */
const PlotFit = (() => {
  const sum = a => { let s = 0; for (const v of a) s += v; return s; }, mean = a => sum(a) / a.length;
  const median = a => { const s = Float64Array.from(a).sort(), n = s.length; return n ? n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2 : NaN; };

  function inverse(A) {
    const n = A.length, d = A.map((r, i) => Math.sqrt(Math.abs(r[i])) || 1), M = A.map((r, i) => [...r.map((v, j) => v / d[i] / d[j]), ...r.map((_, j) => +(i === j))]);
    for (let c = 0; c < n; c++) {
      let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      if (!(Math.abs(M[p][c]) > 1e-13)) return null; [M[c], M[p]] = [M[p], M[c]];
      const q = M[c][c]; for (let j = 0; j < 2 * n; j++) M[c][j] /= q;
      for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c]; if (f) for (let j = 0; j < 2 * n; j++) M[r][j] -= f * M[c][j]; }
    }
    return M.map((r, i) => r.slice(n).map((v, j) => v / d[i] / d[j]));
  }
  /* y = sum of c[k]·basis[k](x), straight least squares */
  function linear(basis, x, y, w) {
    const k = basis.length, A = basis.map(() => Array(k).fill(0)), b = Array(k).fill(0), v = Array(k);
    for (let i = 0; i < x.length; i++) { const wi = w ? w[i] : 1; for (let a = 0; a < k; a++) v[a] = basis[a](x[i]); for (let a = 0; a < k; a++) { b[a] += wi * v[a] * y[i]; for (let c = 0; c <= a; c++) A[a][c] += wi * v[a] * v[c]; } }
    for (let a = 0; a < k; a++) for (let c = a + 1; c < k; c++) A[a][c] = A[c][a];
    const inv = inverse(A); if (!inv) return null;
    const p = inv.map(r => r.reduce((s, q, j) => s + q * b[j], 0)); let S = 0;
    for (let i = 0; i < x.length; i++) { let e = y[i]; for (let a = 0; a < k; a++) e -= p[a] * basis[a](x[i]); S += (w ? w[i] : 1) * e * e; }
    return { p, S, inv };
  }
  function lm(f, x, y, w, p0, size, fixed) {
    const n = x.length, free = p0.map((_, i) => i).filter(i => !fixed[i]), k = free.length; let p = [...p0];
    const total = q => { let S = 0; for (let i = 0; i < n; i++) { const e = y[i] - f(x[i], q); S += w[i] * e * e; } return S; };
    const jac = q => { const cols = free.map(j => { const h = 1e-6 * Math.max(Math.abs(q[j]), size[j] || 0, 1e-300), a = [...q], b = [...q]; a[j] += h; b[j] -= h; const c = new Float64Array(n); for (let i = 0; i < n; i++) c[i] = (f(x[i], a) - f(x[i], b)) / (2 * h); return c; });
      const A = free.map(() => Array(k).fill(0)), g = Array(k).fill(0);
      for (let a = 0; a < k; a++) { for (let c = 0; c <= a; c++) { let s = 0; for (let i = 0; i < n; i++) s += w[i] * cols[a][i] * cols[c][i]; A[a][c] = A[c][a] = s; } let s = 0; for (let i = 0; i < n; i++) s += w[i] * cols[a][i] * (y[i] - f(x[i], q)); g[a] = s; }
      return { A, g }; };
    let S = total(p), lam = 1e-3, small = 0; if (!Number.isFinite(S)) return null;
    for (let it = 0; it < 200 && k && small < 3 && S > 0; it++) {
      const { A, g } = jac(p); if (!A.flat().every(Number.isFinite)) return null; let moved = false;
      for (let t = 0; t < 14; t++) {
        const inv = inverse(A.map((r, i) => r.map((v, j) => i === j ? v * (1 + lam) + 1e-300 : v)));
        if (inv) { const q = [...p]; inv.forEach((r, i) => { q[free[i]] += r.reduce((s, v, j) => s + v * g[j], 0); }); const T = total(q);
          if (Number.isFinite(T) && T <= S) { small = (S - T) <= 1e-12 * S ? small + 1 : 0; p = q; S = T; lam = Math.max(lam / 8, 1e-12); moved = true; break; } }
        lam *= 6;
      }
      if (!moved) break;
    }
    const inv = k ? inverse(jac(p).A) : [], cov = p.map(() => p.map(() => 0));
    if (inv) free.forEach((a, i) => free.forEach((b, j) => { cov[a][b] = inv[i][j]; }));
    return { p, S, cov: inv ? cov : null, k };
  }

  /* ---- models. A parameter's kind gives its unit and a sensible size: y, x, y/x, y/x², 1. */
  const thin = (x, y, w, m = 320) => { const s = Math.max(1, Math.ceil(x.length / m)), k = a => a.filter((_, i) => i % s === 0); return [k(x), k(y), k(w)]; };
  const logs = (a, b, n) => Array.from({ length: n }, (_, i) => a * (b / a) ** (i / (n - 1))), even = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1));
  /* Try a grid of shapes, solving the straight part exactly each time. */
  function scan(x, y, w, grid, basis) { const [X, Y, Q] = thin(x, y, w); let best = null; for (const g of grid) { const r = linear(basis(g), X, Y, Q); if (r && r.p.every(Number.isFinite) && (!best || r.S < best.S)) best = { S: r.S, g, p: r.p }; } return best; }
  const peak = shape => (x, y, w, c) => { const g = []; for (const xc of even(c.lo, c.hi, 41)) for (const s of logs(c.span / 120, c.span * 1.2, 18)) g.push([xc, s]); const b = scan(x, y, w, g, ([xc, s]) => [() => 1, v => shape(v, xc, s)]); return b && [b.p[0], b.p[1], b.g[0], b.g[1]]; };
  const gs = (x, c, w) => Math.exp(-(((x - c) / w) ** 2) / 2), lz = (x, c, w) => 1 / (1 + ((x - c) / w) ** 2), lg = (x, c, w) => 1 / (1 + Math.exp(-(x - c) / w));
  const poly = n => ({ n, eq: 'y = a + b·x' + [' + c·x²', ' + d·x³', ' + e·x⁴', ' + f·x⁵'].slice(0, n - 1).join(''), par: [...'abcdef'].slice(0, n + 1).map((k, i) => [k, ['y', 'y/x', 'y/x²', 'y/x³', 'y/x⁴', 'y/x⁵'][i]]), f: (x, p) => { let v = 0; for (let i = n; i >= 0; i--) v = v * x + p[i]; return v; } });
  const MODELS = {
    line: { name: 'Straight line', ...poly(1) },
    poly2: { name: 'Curve, x²', ...poly(2) }, poly3: { name: 'Curve, x³', ...poly(3) }, poly4: { name: 'Curve, x⁴', ...poly(4) }, poly5: { name: 'Curve, x⁵', ...poly(5) },
    exp: { name: 'Exponential', eq: 'y = y₀ + A·e^(−x/t)', eqAt: c => c.x0 ? `y = y₀ + A·e^(−(x − ${fmt(c.x0)})/t)` : null, par: [['y₀', 'y'], ['A', 'y'], ['t', 'x']], f: (x, p, c) => p[0] + p[1] * Math.exp(-(x - c.x0) / p[2]),
      init(x, y, w, c) { const b = scan(x, y, w, [...logs(c.span / 60, c.span * 12, 60), ...logs(c.span / 60, c.span * 12, 60).map(v => -v)], t => [() => 1, v => Math.exp(-(t > 0 ? v - c.lo : v - c.hi) / t)]); if (!b) return null; const t = b.g; c.x0 = Math.abs(c.lo) > 4 * Math.abs(t) ? c.lo : 0; return [b.p[0], b.p[1] * Math.exp(((t > 0 ? c.lo : c.hi) - c.x0) / t), t]; } },
    power: { name: 'Power law', eq: 'y = a·x^b', need: 'x', par: [['a', ''], ['b', '1']], f: (x, p) => p[0] * x ** p[1],
      init(x, y, w) { const s = mean(y) < 0 ? -1 : 1, i = x.map((_, k) => k).filter(k => y[k] * s > 0); if (i.length < 2) return [mean(y), 1]; const r = linear([() => 1, v => v], i.map(k => Math.log(x[k])), i.map(k => Math.log(y[k] * s))); return r && [s * Math.exp(r.p[0]), r.p[1]]; } },
    log: { name: 'Logarithm', eq: 'y = a + b·ln(x)', need: 'x', par: [['a', 'y'], ['b', 'y']], f: (x, p) => p[0] + p[1] * Math.log(x), init: (x, y, w) => linear([() => 1, v => Math.log(v)], x, y, w)?.p },
    sat: { name: 'Levelling off', eq: 'y = A·x/(k + x)', par: [['A', 'y'], ['k', 'x']], f: (x, p) => p[0] * x / (p[1] + x),
      init(x, y, w, c) { const top = Math.max(Math.abs(c.lo), Math.abs(c.hi)), b = scan(x, y, w, logs(top / 300, top * 100, 60), k => [v => v / (k + v)]); return b && [b.p[0], b.g]; } },
    gauss: { name: 'Gaussian peak', eq: 'y = y₀ + A·e^(−(x − xc)²/(2w²))', par: [['y₀', 'y'], ['A', 'y'], ['xc', 'x'], ['w', 'x']], f: (x, p) => p[0] + p[1] * gs(x, p[2], p[3]), init: peak(gs), abs: [3] },
    lorentz: { name: 'Lorentzian peak', eq: 'y = y₀ + A/(1 + ((x − xc)/w)²)', par: [['y₀', 'y'], ['A', 'y'], ['xc', 'x'], ['w', 'x']], f: (x, p) => p[0] + p[1] * lz(x, p[2], p[3]), init: peak(lz), abs: [3] },
    logistic: { name: 'S-curve', eq: 'y = y₀ + A/(1 + e^(−(x − xc)/w))', par: [['y₀', 'y'], ['A', 'y'], ['xc', 'x'], ['w', 'x']], f: (x, p) => p[0] + p[1] * lg(x, p[2], p[3]), init: peak(lg), abs: [] },
    sine: { name: 'Sine wave', eq: 'y = y₀ + A·sin(2π(x − xc)/T)', par: [['y₀', 'y'], ['A', 'y'], ['T', 'x'], ['xc', 'x']], f: (x, p) => p[0] + p[1] * Math.sin(2 * Math.PI * (x - p[3]) / p[2]),
      init(x, y, w, c) { const top = Math.min(240, Math.max(4, x.length / 2)), g = []; for (let k = .4; k < top; k += .12) g.push(c.span / k); const b = scan(x, y, w, g, T => [() => 1, v => Math.sin(2 * Math.PI * v / T), v => Math.cos(2 * Math.PI * v / T)]); if (!b) return null; const T = b.g, A = Math.hypot(b.p[1], b.p[2]); let xc = -Math.atan2(b.p[2], b.p[1]) * T / (2 * Math.PI); xc += Math.ceil((c.lo - xc) / T - 1e-9) * T; return [b.p[0], A, T, xc]; } },
    avg: { name: 'Moving average', eq: 'the mean of the readings around each point', free: true, par: [] },
    own: { name: 'Your own formula', eq: '', par: [] },
  };

  /* ---- your own formula: a small reader for arithmetic, so nothing is ever run as code */
  const FN = { __proto__: null, sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, exp: Math.exp, ln: Math.log, log: Math.log10, log10: Math.log10, log2: Math.log2, sqrt: Math.sqrt, abs: Math.abs, min: Math.min, max: Math.max, pow: Math.pow };
  function formula(text) {
    const s = String(text || '').replace(/^\s*(y|f\s*\(\s*x\s*\))\s*=/i, '').replace(/[×·⋅]/g, '*').replace(/[−–]/g, '-').replace(/÷/g, '/').replace(/²/g, '^2').replace(/³/g, '^3').replace(/\*\*/g, '^').replace(/π/g, ' pi ');
    const T = [], re = /\s*(?:(\d+\.?\d*(?:e[+-]?\d+)?|\.\d+(?:e[+-]?\d+)?)|([A-Za-zα-ωΑ-Ω_][\w₀-₉α-ωΑ-Ω]*)|([-+*/^(),]))/giy; let m;
    for (re.lastIndex = 0; re.lastIndex < s.trimEnd().length;) { const at = re.lastIndex; m = re.exec(s); if (!m) throw new Error(`“${s.slice(at).trim()[0]}” is not understood`); T.push(m[1] ? { n: +m[1] } : m[2] ? { id: m[2] } : { op: m[3] }); }
    if (!T.length) throw new Error('Write a formula in x, such as a·x + b'); let i = 0; const names = [];
    const op = c => T[i]?.op === c, eat = c => { if (!op(c)) throw new Error(c === ')' ? 'A bracket is not closed' : `Expected “${c}”`); i++; };
    const expr = () => { let a = term(); while (op('+') || op('-')) { const o = T[i++].op, l = a, r = term(); a = o === '+' ? (x, p) => l(x, p) + r(x, p) : (x, p) => l(x, p) - r(x, p); } return a; };
    const term = () => { let a = unary(); for (;;) { if (op('*') || op('/')) { const o = T[i++].op, l = a, r = unary(); a = o === '*' ? (x, p) => l(x, p) * r(x, p) : (x, p) => l(x, p) / r(x, p); } else if (T[i] && (T[i].n != null || T[i].id || op('('))) { const l = a, r = power(); a = (x, p) => l(x, p) * r(x, p); } else return a; } };
    const unary = () => { if (op('-')) { i++; const a = unary(); return (x, p) => -a(x, p); } if (op('+')) { i++; return unary(); } return power(); };
    const power = () => { const a = atom(); if (!op('^')) return a; i++; const b = unary(); return (x, p) => a(x, p) ** b(x, p); };
    const atom = () => { const t = T[i++]; if (!t) throw new Error('The formula stops early'); if (t.n != null) return () => t.n; if (t.op === '(') { const a = expr(); eat(')'); return a; } if (!t.id) throw new Error(`“${t.op}” is out of place`);
      const lo = t.id.toLowerCase(); if (lo === 'x') return x => x; if (lo === 'pi') return () => Math.PI;
      if (FN[lo] && op('(')) { i++; const a = [expr()]; while (op(',')) { i++; a.push(expr()); } eat(')'); return (x, p) => FN[lo](...a.map(q => q(x, p))); }
      if (FN[lo]) throw new Error(`${t.id} needs brackets, such as ${t.id}(x)`); if (t.id === 'e') return () => Math.E;
      let k = names.indexOf(t.id); if (k < 0) k = names.push(t.id) - 1; return (x, p) => p[k]; };
    const f = expr(); if (i < T.length) throw new Error(`“${T[i].op || T[i].id || T[i].n}” is out of place`); if (names.length > 10) throw new Error('At most ten parameters'); return { names, f };
  }

  /* ---- numbers as text: the uncertainty has two figures and sets the last figure of the value */
  const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' }, neg = s => String(s).replace(/^-/, '−');
  const ten = e => '×10' + [...String(e)].map(c => SUP[c]).join('');
  function fmt(v, sig = 4) { if (!Number.isFinite(v)) return '–'; if (v === 0) return '0'; const e = Math.floor(Math.log10(Math.abs(v))); return neg(e < -4 || e > 5 ? +(v / 10 ** e).toPrecision(sig) + ten(e) : +v.toPrecision(Math.max(sig, 1))); }
  function pm(v, se) {
    if (!(se > 0) || !Number.isFinite(se)) return fmt(v); const ev = v ? Math.floor(Math.log10(Math.abs(v))) : 0, es = Math.floor(Math.log10(se)), big = Math.max(ev, es);
    if (big < -3 || big > 5) { const k = 10 ** big, d = Math.max(0, Math.min(8, big - es + 1)); return `(${neg((v / k).toFixed(d))} ± ${(se / k).toFixed(d)})${ten(big)}`; }
    const d = Math.max(0, Math.min(10, 1 - es)); return `${neg(v.toFixed(d))} ± ${se.toFixed(d)}`;
  }
  /* Student's t for a 95% band */
  const t95 = d => d < 1 ? NaN : [12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228][d - 1] || 1.96 + 2.4 / d + 2.6 / d ** 2;

  const unitOf = (k, ux, uy) => { if (!k || k === '1') return ''; const [a, b] = k.split('/'), top = a === 'y' ? uy : ux; if (!b) return top; const n = b.slice(1); return !ux ? uy : `${uy || '1'}/${ux}${n}`; };

  const low = n => /^S-/.test(n) ? n : n.replace(/^./, c => c.toLowerCase());
  /* o: {model, expr, from, to, weight, fix: {name: value}, start: {name: value}, span} */
  function fit(x, y, sd, o, units = ['', '']) {
    const M = Object.hasOwn(MODELS, o.model) && MODELS[o.model]; if (!M) return null; const bad = why => ({ bad: why, model: o.model, name: M.name });
    let I = x.map((_, i) => i).filter(i => Number.isFinite(x[i]) && Number.isFinite(y[i]) && (o.from == null || x[i] >= o.from) && (o.to == null || x[i] <= o.to));
    if (M.need) { I = I.filter(i => x[i] > 0); if (!I.length) return bad('Needs X above zero'); }
    if (I.length < 2) return bad('Too few points'); let weighted = !!(o.weight && sd); if (weighted) { const good = I.filter(i => sd[i] > 0); if (good.length > I.length / 2) I = good; else weighted = false; }
    const X = I.map(i => x[i]), Y = I.map(i => y[i]), w = weighted ? I.map(i => 1 / sd[i] ** 2) : I.map(() => 1), n = X.length;
    let lo = Infinity, hi = -Infinity; for (const v of X) { if (v < lo) lo = v; if (v > hi) hi = v; }
    if (hi === lo) return bad('Every point has the same X'); const c = { lo, hi, span: hi - lo, x0: 0 };
    const my = mean(Y), sy = Math.sqrt(mean(Y.map(v => (v - my) ** 2))) || Math.abs(my) || 1;
    if (o.model === 'avg') {
      const P = X.map((v, i) => [v, Y[i]]).sort((a, b) => a[0] - b[0]), h = Math.max(1, Math.floor((o.span || 5) / 2)), cum = [0]; for (const q of P) cum.push(cum.at(-1) + q[1]);
      const S = P.map((q, i) => { const a = Math.max(0, i - h), b = Math.min(n, i + h + 1); return [q[0], (cum[b] - cum[a]) / (b - a)]; });
      const f = v => { let a = 0, b = S.length - 1; if (v < S[0][0] || v > S[b][0]) return NaN; while (b - a > 1) { const m = (a + b) >> 1; if (S[m][0] <= v) a = m; else b = m; } const u = S[a], z = S[b]; return z[0] === u[0] ? u[1] : u[1] + (z[1] - u[1]) * (v - u[0]) / (z[0] - u[0]); };
      const rmse = Math.sqrt(mean(X.map((v, i) => (Y[i] - f(v)) ** 2))); return { model: 'avg', name: M.name, low: low(M.name), f, par: [], n, lo, hi, rmse, r2: null, eq: `mean of ${2 * h + 1} readings`, used: I };
    }
    let par = M.par, f = M.f, raw = M.f, eq = M.eq, p0;
    if (o.model === 'own') { let q; try { q = formula(o.expr); } catch (e) { return bad(e.message); } par = q.names.map(k => [k, '']); f = raw = q.f; eq = 'y = ' + String(o.expr).replace(/^\s*(y|f\s*\(\s*x\s*\))\s*=\s*/i, '').replace(/\*/g, '·'); }
    const fixed = par.map(([k]) => Number.isFinite(o.fix?.[k])), free = fixed.filter(v => !v).length; if (n < free) return bad(`Needs at least ${free} points`);
    const size = par.map(([, k]) => ({ y: sy, x: c.span, 'y/x': sy / c.span, 'y/x²': sy / c.span ** 2, 'y/x³': sy / c.span ** 3, 'y/x⁴': sy / c.span ** 4, 'y/x⁵': sy / c.span ** 5 }[k] || 0));
    let R;
    if (M.n && !fixed.some(Boolean)) {
      /* polynomials: solved exactly on a centred scale, then turned back into powers of x */
      const m = (lo + hi) / 2, s = c.span / 2, k = M.n + 1, B = Array.from({ length: k }, (_, j) => v => ((v - m) / s) ** j), r = linear(B, X, Y, w); if (!r) return bad(`Needs at least ${k} different X values`);
      const C = [[1]]; for (let a = 1; a < k; a++) { C[a] = [1]; for (let b = 1; b <= a; b++) C[a][b] = C[a - 1][b - 1] + (C[a - 1][b] || 0); }
      const Q = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => j < i ? 0 : C[j][i] * (-m) ** (j - i) / s ** j));
      const cov = Q.map(a => Q.map(b => { let t = 0; for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) t += a[i] * r.inv[i][j] * b[j]; return t; }));
      R = { p: Q.map(a => a.reduce((t, v, j) => t + v * r.p[j], 0)), S: r.S, cov, k }; const q = r.p; f = v => { const u = (v - m) / s; let t = 0; for (let i = k - 1; i >= 0; i--) t = t * u + q[i]; return t; };
    } else {
      p0 = M.n ? linear(par.map((_, j) => v => v ** j), X, Y, w)?.p : M.init ? M.init(X, Y, w, c) : par.map(() => 1); if (!p0?.every(Number.isFinite)) return bad('No good starting point was found');
      par.forEach(([k], j) => { if (Number.isFinite(o.start?.[k])) p0[j] = o.start[k]; if (fixed[j]) p0[j] = o.fix[k]; });
      const F = (v, p) => f(v, p, c); R = lm(F, X, Y, w, p0, size, fixed);
      if (o.model === 'own' && par.length && !fixed.every(Boolean)) for (const k of [.01, .1, 10, 100, -1]) { const t = lm(F, X, Y, w, p0.map((v, j) => fixed[j] || Number.isFinite(o.start?.[par[j][0]]) ? v : k), size, fixed); if (t && (!R || t.S < R.S * .999)) R = t; }
      if (!R) return bad('It did not settle. Try other starting values');
      let flipped = false;
      for (const j of M.abs || []) if (R.p[j] < 0 && !fixed[j]) { R.p[j] = Math.abs(R.p[j]); flipped = true; }
      if (o.model === 'sine') {
        if (R.p[1] < 0 && !fixed[1] && !fixed[3]) { R.p[1] *= -1; R.p[3] += R.p[2] / 2; flipped = true; }
        if (R.p[2] < 0 && !fixed[2]) { R.p[2] = Math.abs(R.p[2]); flipped = true; }
        if (!fixed[3]) { const shift = Math.floor((R.p[3] - lo) / R.p[2]) * R.p[2]; if (shift) { R.p[3] -= shift; flipped = true; } }
      }
      if (o.model === 'logistic' && R.p[3] < 0 && !fixed[0] && !fixed[1] && !fixed[3]) { R.p[0] += R.p[1]; R.p[1] *= -1; R.p[3] *= -1; flipped = true; }
      if (flipped && R.cov && free) {
        const fi = par.map((_, i) => i).filter(i => !fixed[i]);
        const cols = fi.map(j => { const h = 1e-6 * Math.max(Math.abs(R.p[j]), size[j] || 0, 1e-300), a = [...R.p], b = [...R.p]; a[j] += h; b[j] -= h; return X.map(v => (F(v, a) - F(v, b)) / (2 * h)); });
        const A = fi.map((_, a) => fi.map((_, b) => { let s = 0; for (let i = 0; i < n; i++) s += w[i] * cols[a][i] * cols[b][i]; return s; }));
        const inv = inverse(A); R.cov = inv ? R.p.map(() => R.p.map(() => 0)) : null;
        if (inv) fi.forEach((a, i) => fi.forEach((b, j) => { R.cov[a][b] = inv[i][j]; }));
      }
      const p = R.p, g = f; f = v => g(v, p, c);
    }
    if (R.p.some(v => !Number.isFinite(v))) return bad('It did not settle');
    const dof = n - R.k, s2 = dof > 0 ? R.S / dof : NaN, mw = sum(w.map((v, i) => v * Y[i])) / sum(w), T = sum(w.map((v, i) => v * (Y[i] - mw) ** 2));
    let e2 = 0; for (let i = 0; i < n; i++) e2 += (Y[i] - f(X[i])) ** 2;
    const P = par.map(([k, u], j) => ({ k, v: R.p[j], se: fixed[j] || !R.cov ? 0 : Math.sqrt(Math.max(0, R.cov[j][j] * s2)), unit: unitOf(u, ...units), fixed: fixed[j] }));
    const loose = P.some((q, j) => !q.fixed && (size[j] ? q.se > 3 * size[j] && q.se > Math.abs(q.v) : q.se > 3 * Math.abs(q.v)));   /* the points leave a number open */
    const out = { model: o.model, name: M.name, low: low(M.name), loose, f, par: P, n, dof, lo, hi, used: I, r2: T > 0 ? 1 - R.S / T : null, rmse: Math.sqrt(e2 / Math.max(1, dof)), chi2: weighted ? s2 : null, eq: M.eqAt?.(c) || eq, weighted };
    if (M.n) out.nums = 'y = ' + (P.map((q, j) => [q, j]).filter(([q]) => !(q.fixed && !q.v)).map(([q, j], i) => (i ? (q.v < 0 ? ' − ' : ' + ') : q.v < 0 ? '−' : '') + fmt(Math.abs(q.v)) + (j ? '·x' + ['', '', '²', '³', '⁴', '⁵'][j] : '')).join('') || '0');
    /* the 95% band for the mean, from the spread of the parameters */
    if (R.cov && dof > 0) { const G = M.n && !fixed.some(Boolean) ? (v => par.map((_, j) => v ** j)) : (v => par.map((_, j) => { if (fixed[j]) return 0; const h = 1e-5 * Math.max(Math.abs(R.p[j]), size[j], 1e-300), a = [...R.p], b = [...R.p]; a[j] += h; b[j] -= h; return (raw(v, a, c) - raw(v, b, c)) / (2 * h); }));
      const t = t95(dof); out.band = v => { const g = G(v); let q = 0; for (let i = 0; i < g.length; i++) for (let j = 0; j < g.length; j++) q += g[i] * R.cov[i][j] * g[j]; return t * Math.sqrt(Math.max(0, q * s2)); }; }
    return out;
  }

  /* ---- outliers */
  /* Iglewicz and Hoaglin: 0.6745·(value − median)/MAD. With more than half the values alike the MAD
     is zero, and the mean distance from the median stands in for it. */
  function zscores(a) {
    const ok = a.filter(Number.isFinite), m = median(ok), dev = ok.map(v => Math.abs(v - m)), mad = median(dev);
    const k = mad > 0 ? .6745 / mad : (d => d > 0 ? 1 / (1.253314 * d) : 0)(ok.length ? mean(dev) : 0);
    return a.map(v => Number.isFinite(v) ? k * (v - m) : 0);
  }
  /* o: {by:'fit', unit:'sd'|'abs'|'pct', k} or {by:'z', k, of:'fit'|'values'}; refit leaves them out and fits again. */
  function analyse(x, y, sd, F, O, units, groups) {
    const masked = O?.mask?.length ? x.flatMap((v, i) => Number.isFinite(v) && Number.isFinite(y[i]) && O.mask.some(([mx, my]) => Math.abs(v - mx) <= 1e-6 * Math.max(1, Math.abs(mx)) && Math.abs(y[i] - my) <= 1e-6 * Math.max(1, Math.abs(my))) ? [i] : []) : [];
    const maskSet = new Set(masked), y0 = maskSet.size ? y.map((v, i) => maskSet.has(i) ? NaN : v) : y;
    let fitted = F && F.model && F.model !== 'none' ? fit(x, y0, sd, F, units) : null; const first = fitted, good = () => fitted && !fitted.bad;
    if (!O || !O.by || O.by === 'none') return { fit: fitted, flags: [], masked, limit: null };
    const k = Number.isFinite(O.k) ? O.k : O.by === 'z' ? 3.5 : O.unit === 'pct' ? 10 : 3, onFit = O.by === 'fit' || O.of === 'fit' || O.of == null && good();
    if (onFit && !good()) return { fit: fitted, flags: [], masked, limit: null, why: 'Needs a fitted curve' };
    const inside = i => !maskSet.has(i) && (F?.from == null || x[i] >= F.from) && (F?.to == null || x[i] <= F.to);
    const find = () => {
      if (!onFit) { const flags = []; for (const g of groups || [y.map((_, i) => i)]) { const keep = g.filter(i => !maskSet.has(i)); if (keep.length < 3) continue; zscores(keep.map(i => y[i])).forEach((z, j) => { if (Math.abs(z) > k) flags.push(keep[j]); }); } return { flags: flags.sort((a, b) => a - b) }; }
      const r = y.map((v, i) => inside(i) ? v - fitted.f(x[i]) : NaN);
      if (O.by === 'z') { const ok = r.filter(Number.isFinite), m = median(ok), dev = ok.map(v => Math.abs(v - m)), mad = median(dev), d = mad > 0 ? k * mad / .6745 : k * 1.253314 * mean(dev); const z = zscores(r); return { flags: r.flatMap((v, i) => Number.isFinite(v) && Math.abs(z[i]) > k ? [i] : []), limit: () => d }; }
      const lim = O.unit === 'abs' ? () => k : O.unit === 'pct' ? v => Math.abs(fitted.f(v)) * k / 100 : () => k * fitted.rmse;
      return { flags: r.flatMap((v, i) => Number.isFinite(v) && Math.abs(v) > lim(x[i]) * (1 + 1e-12) ? [i] : []), limit: lim };
    };
    let R = find();
    if (O.refit && good()) { const top = Math.floor(y.length / 3); for (let t = 0; t < 10 && R.flags.length && R.flags.length <= top; t++) { const out = new Set([...maskSet, ...R.flags]), Y = y.map((v, i) => out.has(i) ? NaN : v), was = R.flags.join(), g = fit(x, Y, sd, F, units); if (!g || g.bad) break; fitted = g; const next = onFit ? find() : R; if (onFit) R = next.flags.length <= top ? { ...next, flags: [...new Set([...next.flags])] } : R; if (R.flags.join() === was || !onFit) break; } }
    return { fit: fitted, flags: R.flags, masked, limit: onFit ? R.limit : null, k, onFit, refit: !!O.refit && R.flags.length > 0 && fitted !== first };
  }
  return { MODELS, fit, formula, analyse, zscores, median, fmt, pm };
})();
