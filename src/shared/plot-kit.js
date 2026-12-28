/* ------------------------------------------------------------------ from a table to a Plotly figure
   Every graph type is one entry in TYPES: what it is called, what it still needs from the data,
   and how to draw it. Fits, outliers and curves borrowed from other plots are added on top. */
const PlotKit = (() => {
  const { ERR, heading } = PlotData;
  const HUES = { light: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'], dark: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'] };
  const RAMP = { light: ['#eef5fe', '#9dc8f7', '#338ced', '#1757ac', '#0b2a57'], dark: ['#152a48', '#1b64be', '#338ced', '#84b9f3', '#e6f1fe'] };
  const INK = { light: { ink: '#0f172a', mu: '#56647a', grid: '#e4e7ed', axis: '#aab3c0', sf: '#ffffff', off: '#a3acba', bad: '#c92a2a' }, dark: { ink: '#e9ecf2', mu: '#a3acbc', grid: '#2a303a', axis: '#535d6c', sf: '#171b22', off: '#6b7688', bad: '#ff7b7b' } };
  const look = (th, o = {}) => ({ th, hues: HUES[th], ramp: RAMP[th], ...INK[th], ...o });
  const scale = f => f.ramp.map((c, i, a) => [i / (a.length - 1), c]);
  const tint = (h, a) => `rgba(${[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(',')},${a})`;
  const mean = a => a.reduce((p, v) => p + v, 0) / a.length, sdev = (a, m) => a.length < 2 ? 0 : Math.sqrt(a.reduce((p, v) => p + (v - m) ** 2, 0) / (a.length - 1));
  const tx = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), title = c => c ? tx(heading(c)) : '';

  /* ---- X as a number, for fits and for reading along a curve; dates become time since the first */
  const stamp = v => Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(v) ? v : String(v).trim().replace(' ', 'T') + (/\d:\d/.test(v) ? 'Z' : ''));
  function xAxis(X, xk) {
    if (xk === 'num') return { to: v => v, back: v => v, unit: X?.unit || '' };
    if (xk !== 'date') return null;
    const t = X.vals.map(stamp).filter(Number.isFinite), a = t.reduce((m, v) => Math.min(m, v), Infinity), s = t.reduce((m, v) => Math.max(m, v), -Infinity) - a, [unit, k] = s > 2 * 864e5 ? ['days', 864e5] : s > 72e5 ? ['h', 36e5] : s > 6e5 ? ['min', 6e4] : ['s', 1e3];
    return { to: v => (stamp(v) - a) / k, back: v => new Date(a + v * k).toISOString().slice(0, -1).replace('T', ' '), unit, from: new Date(a).toISOString().slice(X.time ? 11 : 0, X.time ? 19 : 16).replace('T', ' ') };
  }
  /* The same fit is wanted by the picture, the live plot and the editor, so it is worked out once. */
  const memo = new WeakMap(); function once(c, key, fn) { let m = memo.get(c); if (!m) memo.set(c, m = new Map()); if (!m.has(key)) { if (m.size > 40) m.clear(); m.set(key, fn()); } return m.get(key); }

  /* roles + table -> the lines to draw */
  function readRoles(t, roles, errOf = {}, L, opt = {}, plain = false) {
    const c = t.cols, at = k => roles.flatMap((r, i) => k.includes(r) ? [i] : []), xs = at(['x']), ys = at(['y', 'y2']), errs = at(ERR), [g] = at(['g']), [l] = at(['l']), [z] = at(['z']), [s] = at(['s']);
    const xFor = i => xs.filter(k => k < i).at(-1) ?? xs[0], yFor = i => ys.includes(errOf[i]) ? errOf[i] : ys.filter(k => k < i).at(-1) ?? ys[0];
    const X = c[xFor(ys[0] ?? z ?? 0)] || null, xk = X ? X.kind : 'num', xa = xAxis(X, xk);
    const raw = [], names = g != null ? [...new Set(c[g].vals)].filter(Boolean).slice(0, 8) : [null];
    ys.forEach((yi, k) => {
      const xi = xFor(yi), Xi = c[xi], o = { ...opt.all, ...opt.col?.[yi] }, e = Object.fromEntries(errs.filter(i => yFor(i) === yi).map(i => [roles[i], c[i].nums]));
      (c[yi].over ? [null] : names).forEach((nm, j, all) => {   /* a line from another table is one line, whatever the groups are */
        const rows = []; for (let i = 0; i < t.n; i++) if (Number.isFinite(c[yi].nums[i]) && (nm == null || c[g].vals[i] === nm) && (!Xi || Xi.vals[i] !== '')) rows.push(i);
        const pick = a => a && rows.map(i => a[i]), y = pick(c[yi].nums), pct = !(e.e || e.ep || e.em) && o.pct ? y.map(v => Math.abs(v) * o.pct / 100) : null, slot = raw.length, mine = !c[yi].over;
        const S = { col: yi, axis: roles[yi], unit: c[yi].unit, base: c[yi].name, name: nm == null ? o.name || c[yi].name : ys.length > 1 ? `${o.name || c[yi].name}, ${nm}` : nm, group: nm,
          color: all.length < 2 && o.color != null ? L.hues[o.color] : L.hues[slot] || L.off, o, x: Xi ? pick(Xi.kind === 'num' ? Xi.nums : Xi.vals) : rows.map((_, i) => i + 1), y,
          ep: pct || pick(e.ep || e.e) || (e.em ? y.map(() => 0) : null), em: pct || pick(e.em || e.e) || (e.ep ? y.map(() => 0) : null), ex: pick(e.ex) || null, text: l != null && mine ? pick(c[l].vals) : null, size: s != null && mine ? pick(c[s].nums) : null, flags: [], masked: [], fit: null, rows: mine ? rows : null };
        if (!plain && (o.fit?.model || o.out?.by || o.out?.mask?.length)) {
          const F = xa && o.fit?.model ? o.fit : null, O = o.out, key = JSON.stringify([xi, nm, F, O, roles, errOf, o.pct]);
          Object.assign(S, once(c[yi], key, () => {
            S.nx = xa ? S.x.map(xa.to) : null; const sd = S.ep ? S.ep.map((v, i) => (Math.abs(v) + Math.abs(S.em[i])) / 2) : null; let groups = null;
            if (O?.by === 'z') { const m = new Map(); S.x.forEach((v, i) => m.has(v) ? m.get(v).push(i) : m.set(v, [i])); if (m.size < S.x.length / 2.5) groups = [...m.values()]; }
            const R = PlotFit.analyse(S.nx || S.y.map((_, i) => i), y, sd, F, O, [xa?.unit || '', S.unit], groups); return { nx: S.nx, fit: R.fit, flags: R.flags, masked: R.masked || [], limit: R.limit, refit: R.refit, onFit: R.onFit, cut: R.k, why: R.why };
          }));
          if ((S.flags.length || S.masked.length) && O?.show === 'hide') { const out = new Set([...S.flags, ...S.masked]), keep = a => a && a.filter((_, i) => !out.has(i)); S.hid = out.size; for (const k of ['x', 'y', 'ep', 'em', 'ex', 'text', 'size', 'nx', 'rows']) S[k] = keep(S[k]); S.flags = []; S.masked = []; }
        }
        raw.push(S);
      });
    });
    const dup = xk === 'text' && raw.some(q => new Set(q.x).size < q.x.length);
    const S = !dup ? raw : raw.map(q => { const m = new Map(), out = new Set(q.o.out?.refit ? q.flags : []); q.x.forEach((v, i) => { if (out.has(i)) return; m.has(v) ? m.get(v).push(q.y[i]) : m.set(v, [q.y[i]]); }); const v = [...m.values()].map(a => { const u = mean(a); return [u, sdev(a, u)]; }); return { ...q, x: [...m.keys()], y: v.map(a => a[0]), ep: v.map(a => a[1]), em: v.map(a => a[1]), ex: null, text: null, size: null, flags: [], rows: null }; });
    return { t, c, roles, S, raw, X, xk, xa, dup, Z: z != null ? c[z] : null, G: g != null ? c[g] : null, sizeCol: s != null ? c[s] : null, ys, yFor, xFor, numeric: c.filter((k, i) => k.kind === 'num' && roles[i] !== '-' && !ERR.includes(roles[i])) };
  }

  /* ---- long recordings: the lowest and highest reading of each stretch keep every spike in view */
  function thin(s, f) {
    const n = s.y.length, most = f.mini ? 300 : f.most || 3000; if (n <= most) return s; let i0 = 0, i1 = n;
    const X = s.nx || (typeof s.x[0] === 'number' ? s.x : f.xa ? s.x.map(f.xa.to) : null); let up = !!X; if (X) for (let i = 1; i < n && up; i++) if (X[i] < X[i - 1]) up = false;
    if (up && f.win) { const [a, b] = f.win; let lo = 0, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; X[m] < a ? lo = m + 1 : hi = m; } i0 = Math.max(0, lo - 1); hi = n; while (lo < hi) { const m = (lo + hi) >> 1; X[m] <= b ? lo = m + 1 : hi = m; } i1 = Math.min(n, lo + 1); }
    const idx = new Set([0, n - 1]), step = Math.max(1, (i1 - i0) / (most / 2)); for (let a = i0; a < i1; a += step) { const b = Math.min(i1, Math.ceil(a + step)); let p = Math.floor(a), q = p; for (let i = p; i < b; i++) { if (s.y[i] < s.y[p]) p = i; if (s.y[i] > s.y[q]) q = i; } idx.add(p); idx.add(q); }
    const I = [...idx].sort((a, b) => a - b), k = a => a && I.map(i => a[i]); return { ...s, thinned: n, x: k(s.x), y: k(s.y), ep: k(s.ep), em: k(s.em), ex: k(s.ex), text: k(s.text), size: k(s.size), rows: k(s.rows) };
  }

  /* ---- pieces shared by several types */
  function err(s, f) {
    const st = f.err || s.o.err || 'bars'; if (st !== 'bars') return {};
    const b = { type: 'data', symmetric: false, thickness: f.mini ? 1 : 1.3 * f.k, width: f.mini ? 0 : 3.2 * f.k, color: tint(s.color, .75) };
    return { ...(s.ep && { error_y: { ...b, array: s.ep, arrayminus: s.em } }), ...(s.ex && { error_x: { ...b, array: s.ex, arrayminus: s.ex } }) };
  }
  const yax = s => s.axis === 'y2' ? 'y2' : 'y', solid = 'lines', meta = s => ({ col: s.col, group: s.group });
  const ribbon = (s, x, up, dn, a, more) => ({ type: 'scatter', x: [...x, ...[...x].reverse()], y: [...up, ...[...dn].reverse()], fill: 'toself', fillcolor: tint(s.color, a), line: { width: 0 }, mode: solid, hoverinfo: 'skip', showlegend: false, yaxis: yax(s), meta: { ...meta(s), extra: 1 }, ...more });
  const bandOf = s => ribbon(s, s.x, s.y.map((v, i) => v + (s.ep[i] || 0)), s.y.map((v, i) => v - (s.em[i] || 0)), .2);
  const along01 = (a, b, n, log) => Array.from({ length: n }, (_, i) => log && a > 0 ? a * (b / a) ** (i / (n - 1)) : a + (b - a) * i / (n - 1));
  function fitLines(s, C, f) {
    const F = s.fit; if (!F || F.bad || !C.xa) return []; const back = C.xa.back, wide = s.o.fit.ext && C.spanX, [lo, hi] = wide ? C.spanX : [F.lo, F.hi], xs = along01(lo, hi, F.model === 'avg' ? 400 : 180, f.logx), ys = xs.map(F.f), X = xs.map(back), out = [];
    if (s.o.fit.ci && F.band) { const b = xs.map(F.band); out.push(ribbon(s, X, ys.map((v, i) => v + b[i]), ys.map((v, i) => v - b[i]), .16, { name: '95% band' })); }
    if (s.limit && s.o.out?.show !== 'hide') for (const k of [1, -1]) out.push({ type: 'scatter', mode: solid, x: X, y: ys.map((v, i) => v + k * s.limit(xs[i])), line: { color: tint(s.color, .7), width: f.k, dash: 'dot' }, yaxis: yax(s), hoverinfo: 'skip', showlegend: false, meta: { ...meta(s), extra: 1 } });
    out.push({ type: 'scatter', mode: solid, x: X, y: ys, name: `${tx(s.name)}: ${F.low}`, line: { color: s.color, width: f.mini ? 1.5 : 2.2 * f.k, dash: s.md === 'markers' ? 'solid' : 'dash' }, yaxis: yax(s), hoverinfo: 'skip', showlegend: !f.mini, meta: { ...meta(s), extra: 1, fit: 1 } });
    return out;
  }
  const outlierDots = (s, f, more = {}) => f.mini ? [] : [
    ...(s.flags.length ? [{ type: 'scatter', mode: 'markers', x: s.flags.map(i => s.x[i]), y: s.flags.map(i => s.y[i]), name: s.refit ? 'Outlier, left out of the fit' : 'Outlier', legendgroup: 'outlier', marker: { symbol: 'circle-open', size: 13 * f.k, color: f.bad, line: { width: 2 * f.k, color: f.bad } }, yaxis: yax(s), hovertemplate: `%{y:.4~g} ${tx(s.unit)}<extra>Outlier in ${tx(s.name)}</extra>`, meta: { ...meta(s), extra: 1, outlier: 1 }, ...more }] : []),
    ...(s.masked?.length ? [{ type: 'scatter', mode: 'markers', x: s.masked.map(i => s.x[i]), y: s.masked.map(i => s.y[i]), name: 'Masked, left out of the fit', legendgroup: 'masked', marker: { symbol: 'x-open', size: 12 * f.k, color: f.off, line: { width: 2 * f.k, color: f.off } }, yaxis: yax(s), hovertemplate: `%{y:.4~g} ${tx(s.unit)}<extra>Masked in ${tx(s.name)}</extra>`, meta: { ...meta(s), extra: 1, masked: 1 }, ...more }] : []),
  ];
  function lines(C, f, { mode = 'lines', shape = 'linear', fill, group, only } = {}) {
    return C.S.filter(s => !only || only(s)).flatMap(s0 => {
      const st = f.err || s0.o.err || 'bars', md = f.mini ? mode : { line: 'lines', both: 'lines+markers', points: 'markers' }[s0.o.marks] || mode, s = thin(s0, f), n = s.y.length, dense = md !== 'lines' && n > 400 ? .55 : 1; s0.md = md;
      return [...(st === 'band' && s.ep ? [bandOf(s)] : []),
        { type: 'scatter', mode: md, x: s.x, y: s.y, name: tx(s.name), ...(s.text && { text: s.text.map(tx) }), ...(!f.mini && s.rows && { customdata: s.rows }), yaxis: yax(s), meta: meta(s), line: { color: s.color, width: f.mini ? 2 : 2.3 * f.k, shape }, marker: { color: s.color, size: f.mini ? md === 'markers' ? 7 : 5 : (md === 'markers' ? 8 : 6.5) * f.k * dense, line: { color: f.sf, width: md === 'markers' && !f.mini && dense === 1 ? 1.2 * f.k : 0 } },
          ...(fill && { fill, fillcolor: tint(s.color, .25) }), ...(group && { stackgroup: group, fillcolor: tint(s.color, .4) }), ...(group ? {} : err(s, f)), hovertemplate: `${s.text ? '%{text}: ' : ''}%{y:.4~g} ${tx(s.unit)}<extra>${tx(s.name)}</extra>` },
        ...(group ? [] : [...fitLines(s0, C, f), ...outlierDots(s0, f)])];
    });
  }
  const bars = (C, f, more = {}) => C.S.map(s => ({ type: 'bar', x: s.x, y: s.y, name: tx(s.name), meta: meta(s), marker: { color: s.color, cornerradius: 4 * (f.mini ? .6 : f.k) }, ...(more.noerr ? {} : err(s, f)), hovertemplate: `%{y:.4~g} ${tx(s.unit)}<extra>${tx(s.name)}</extra>` }));
  /* Numbers along the bottom of bars are names: 2023, 2024, 2025, not a scale with 2023.5 in it. */
  const named = C => C.xk !== 'num' || C.dup ? C : { ...C, xk: 'text', S: C.S.map(s => ({ ...s, x: s.x.map(v => String(v)) })) };
  const cube = C => { const X = C.X, Y = C.c[C.ys[0]], xs = [...new Set(X.nums)].filter(Number.isFinite).sort((a, b) => a - b), ys = [...new Set(Y.nums)].filter(Number.isFinite).sort((a, b) => a - b), ix = new Map(xs.map((v, i) => [v, i])), iy = new Map(ys.map((v, i) => [v, i])), z = ys.map(() => xs.map(() => null)); C.Z.nums.forEach((v, i) => { const r = iy.get(Y.nums[i]), k = ix.get(X.nums[i]); if (r != null && k != null) z[r][k] = v; }); return { x: xs, y: ys, z }; };
  const bar3 = (C, f) => f.mini ? { showscale: false } : { colorbar: { title: { text: title(C.Z), side: 'right', font: { size: f.fs, color: f.ink } }, thickness: 11 * f.k, outlinewidth: 0, tickfont: { size: f.fs * .92, color: f.mu } } };

  /* ---- needs */
  const needY = C => C.S.length ? '' : 'Needs a Y column';
  const needX = C => needY(C) || (C.X ? '' : 'Needs an X column');
  const along = C => needX(C) || (C.Z ? 'Does not use Z' : '') || (C.xk === 'text' && C.dup ? 'X has repeated names; try bars or boxes' : '');
  const cats = C => needX(C) || (C.S[0].x.length > 24 && C.xk !== 'text' ? 'Needs names along X' : '');
  const grid = C => !C.Z ? 'Needs a Z column' : !C.X || !C.ys.length ? 'Needs X and Y columns' : C.X.uniq * C.c[C.ys[0]].uniq > C.t.n * 3 ? 'X and Y need to form a grid' : '';
  const parts = C => needX(C) || (C.xk !== 'text' ? 'Needs names along X' : C.S[0].x.length > 12 ? 'Too many slices' : C.S[0].y.some(v => v < 0) ? 'Needs positive values' : '');
  /* These put every column on one axis, so only columns in the first one's unit can share it. */
  const alike = C => { const u = C.S[0]?.unit, k = a => a.filter(s => s.unit === u).map(s => ({ ...s, axis: 'y' })); return { ...C, S: k(C.S), raw: k(C.raw) }; };
  const two = C => alike(C).S.length > 1 ? '' : C.S.length > 1 ? 'Needs two Y columns in the same unit' : 'Needs two or more Y columns';
  const many = (C, n = 12) => needY(C) || (C.Z ? 'Does not use Z' : '') || (C.raw[0].y.length < n ? `Needs ${n} or more readings` : '');
  const both = C => C.S.some(s => s.axis === 'y2') && C.S.some(s => s.axis === 'y') ? '' : 'Needs a Y1 and a Y2 column';
  const lower = (f, t) => ({ ...f.ax, title: { ...f.ax.title, text: f.mini ? '' : t } });

  const LP = 'Lines and points', BR = 'Bars', SP = 'Spread of readings', M3 = 'Maps and 3D', RF = 'Round, flow and many columns';
  const TYPES = [
    { id: 'line', fam: LP, name: 'Line', ex: 0, need: along, xy: 1, fig: (C, f) => ({ data: lines(C, f) }) },
    { id: 'both', fam: LP, name: 'Line and points', ex: 0, need: along, xy: 1, fig: (C, f) => ({ data: lines(C, f, { mode: 'lines+markers' }) }) },
    { id: 'points', fam: LP, name: 'Points', ex: 0, need: needX, xy: 1, fig: (C, f) => ({ data: lines({ ...C, S: C.raw }, f, { mode: 'markers' }), layout: { hovermode: 'closest' } }) },
    { id: 'band', fam: LP, name: 'Error band', ex: 0, xy: 1, need: C => along(C) || (C.S.some(s => s.ep) ? '' : 'Needs an error column'), fig: (C, f) => ({ data: lines(C, { ...f, err: 'band' }) }) },
    { id: 'doubley', fam: LP, name: 'Two Y axes', ex: 0, xy: 1, need: C => along(C) || both(C), fig: (C, f) => ({ data: lines(C, f) }) },
    { id: 'panels', fam: LP, name: 'Stacked panels', ex: 0, need: C => along(C) || (C.S.length > 1 ? '' : 'Needs two or more Y columns'), fig: (C, f) => {
      const cs = [...new Set(C.S.map(s => s.col))].slice(0, 6), n = cs.length, gap = .07, h = (1 - gap * (n - 1)) / n, layout = {};
      cs.forEach((c, i) => { const s = C.S.find(q => q.col === c); layout['yaxis' + (i ? i + 1 : '')] = { ...f.ax, title: { text: f.mini ? '' : n > 3 ? tx(s.unit) : tx(s.base) + (s.unit ? `<br>(${tx(s.unit)})` : ''), font: { size: f.fs, color: f.ink } }, domain: [1 - i * (h + gap) - h, 1 - i * (h + gap)], anchor: 'x', overlaying: undefined, side: 'left' }; });
      return { data: lines({ ...C, S: C.S.map(s => ({ ...s, axis: 'y' })) }, f).map(d => { const i = cs.indexOf(d.meta?.col); return { ...d, yaxis: 'y' + (i > 0 ? i + 1 : '') }; }), layout: { ...layout, xaxis: { ...lower(f, title(C.X)), anchor: 'y' + (n > 1 ? n : '') } } }; } },
    { id: 'smooth', fam: LP, name: 'Smooth curve', ex: 0, need: along, xy: 1, fig: (C, f) => ({ data: lines(C, f, { shape: 'spline' }) }) },
    { id: 'step', fam: LP, name: 'Steps', ex: 0, need: along, xy: 1, fig: (C, f) => ({ data: lines(C, f, { shape: 'hv' }) }) },
    { id: 'area', fam: LP, name: 'Area', ex: 1, need: along, xy: 1, fig: (C, f) => ({ data: lines(C, f, { fill: 'tozeroy' }) }) },
    { id: 'stack', fam: LP, name: 'Stacked area', ex: 'runs', xy: 1, need: C => along(C) || two(C), fig: (C, f) => ({ data: lines(alike(C), f, { group: 'a' }) }) },
    { id: 'bubble', fam: LP, name: 'Bubbles', ex: 'bubble', need: C => needX(C) || (C.sizeCol ? '' : 'Needs a Size column'), fig: (C, f) => { const top = Math.max(...C.sizeCol.nums.filter(Number.isFinite)); return { data: lines({ ...C, S: C.raw }, { ...f, most: 1e9 }, { mode: 'markers' }).map(d => d.meta.extra ? d : { ...d, marker: { ...d.marker, opacity: .75, size: C.raw.find(s => s.col === d.meta.col && s.group === d.meta.group).size, sizemode: 'area', sizeref: 2 * top / (f.mini ? 26 : 45 * f.k) ** 2 } }), layout: { hovermode: 'closest' } }; } },
    { id: 'bars', fam: BR, name: 'Bars', ex: 'opts', need: cats, fig: (C, f) => ({ data: bars(named(C), f), names: 1, layout: { barmode: 'group', bargap: .28, bargroupgap: .06 } }) },
    { id: 'hbar', fam: BR, name: 'Sideways bars', ex: 'opts', need: cats, fig: (C, f) => ({ data: bars(named(C), f).map(d => ({ ...d, orientation: 'h', x: d.y, y: d.x, error_x: d.error_y, error_y: undefined, hovertemplate: d.hovertemplate.replace('%{y', '%{x') })), layout: { barmode: 'group', bargap: .28, hovermode: 'closest', xaxis: lower(f, title(C.c[C.ys[0]])), yaxis: { ...f.ax, type: 'category', autorange: 'reversed', showgrid: false, title: { text: '' } } } }) },
    { id: 'sbar', fam: BR, name: 'Stacked bars', ex: 'opts', need: C => cats(C) || two(C), fig: (C, f) => ({ data: bars(named(alike(C)), f, { noerr: 1 }), names: 1, layout: { barmode: 'stack', bargap: .3 } }) },
    { id: 'combo', fam: BR, name: 'Bars and a line', ex: 0, need: C => along(C) || both(C), fig: (C, f) => ({ data: [...bars({ ...C, S: C.S.filter(s => s.axis === 'y') }, f), ...lines(C, f, { mode: 'lines+markers', only: s => s.axis === 'y2' })], layout: { bargap: .2 } }) },
    { id: 'pareto', fam: BR, name: 'Pareto', ex: 'power', need: parts, fig: (C, f) => { const s = C.S[0], p = s.x.map((x, i) => [x, s.y[i]]).sort((a, b) => b[1] - a[1]), sum = p.reduce((a, q) => a + q[1], 0); let run = 0; return { data: [{ type: 'bar', x: p.map(q => q[0]), y: p.map(q => q[1]), name: tx(s.name), meta: meta(s), marker: { color: s.color, cornerradius: 4 * f.k } }, { type: 'scatter', mode: 'lines+markers', x: p.map(q => q[0]), y: p.map(q => (run += q[1]) / sum * 100), yaxis: 'y2', name: 'Running total', line: { color: f.hues[1], width: 2.2 * f.k }, marker: { size: f.mini ? 4 : 7 * f.k }, hovertemplate: '%{y:.0f}%<extra>Running total</extra>' }], layout: { bargap: .2, yaxis2: { ...lower(f, 'Running total (%)'), overlaying: 'y', side: 'right', range: [0, 105], showgrid: false, tickmode: 'auto' } } }; } },
    { id: 'fall', fam: BR, name: 'Waterfall', ex: 'power', need: parts, fig: (C, f) => { const s = C.S[0]; return { data: [{ type: 'waterfall', x: [...s.x, 'Total'], y: [...s.y, 0], measure: [...s.x.map(() => 'relative'), 'total'], increasing: { marker: { color: s.color } }, decreasing: { marker: { color: f.hues[1] } }, totals: { marker: { color: f.off } }, connector: { line: { color: f.axis, width: 1 } }, name: tx(s.name), meta: meta(s) }], layout: { showlegend: false } }; } },
    { id: 'hist', fam: SP, name: 'Histogram', ex: 'wall', need: many, fig: (C, f) => ({ data: alike(C).raw.map(s => ({ type: 'histogram', x: s.y, name: tx(s.name), meta: meta(s), opacity: C.raw.length > 1 ? .68 : 1, marker: { color: s.color, line: { color: f.sf, width: f.mini ? .5 : 1.2 * f.k } }, hovertemplate: '%{y} readings, %{x}<extra></extra>' })), layout: { barmode: 'overlay', hovermode: 'closest', xaxis: lower(f, title(C.c[C.ys[0]])), yaxis: lower(f, 'Readings') } }) },
    ...[['box', 'Boxes', { boxpoints: 'outliers' }], ['violin', 'Violins', { box: { visible: true }, points: false, spanmode: 'hard' }], ['strip', 'Every reading', { boxpoints: 'all', jitter: .6, pointpos: 0, fillcolor: 'rgba(0,0,0,0)', line: { color: 'rgba(0,0,0,0)' } }]].map(([id, name, more]) => ({ id, fam: SP, name, ex: 'wall', spread: 1, need: many, fig: (C, f) => {
      const by = C.xk === 'text' && C.dup, S = alike(C).raw, grp = by && S.length > 1; let first = true;
      return { data: S.flatMap(s => { const out = new Set(f.mini ? [] : s.flags), keep = s.y.map((_, i) => i).filter(i => !out.has(i)), X = i => by ? s.x[i] : tx(s.name);
        const dots = out.size ? [{ ...outlierDots(s, f, { x: s.flags.map(X), showlegend: first })[0], ...(grp && { offsetgroup: tx(s.name) }) }] : []; if (out.size) first = false;
        return [{ type: id === 'violin' ? 'violin' : 'box', y: keep.map(i => s.y[i]), x: keep.map(X), ...(by && { offsetgroup: tx(s.name) }), name: tx(s.name), showlegend: grp, meta: meta(s), marker: { color: s.color, size: f.mini ? id === 'strip' ? 6 : 3 : 4.5 * f.k, opacity: .8 }, line: { color: s.color, width: f.mini ? 1.2 : 1.8 * f.k }, fillcolor: tint(s.color, .22), ...more, ...(s.o.out?.by && id === 'box' && { boxpoints: false }) }, ...dots]; }), layout: { [id === 'violin' ? 'violinmode' : 'boxmode']: grp ? 'group' : 'overlay', ...(grp && { scattermode: 'group', scattergap: .3 }), hovermode: 'closest', xaxis: { ...f.ax, type: 'category', showgrid: false, title: { text: by && !f.mini ? title(C.X) : '' } } } }; } })),
    { id: 'cumul', fam: SP, name: 'Cumulative', ex: 'wall', need: many, fig: (C, f) => ({ data: alike(C).raw.map(s => { const y = [...s.y].sort((a, b) => a - b); return { type: 'scatter', mode: solid, x: y, y: y.map((_, i) => (i + 1) / y.length * 100), name: tx(s.name), meta: meta(s), line: { shape: 'hv', color: s.color, width: 2.2 * f.k }, hovertemplate: '%{y:.0f}% are below %{x}<extra></extra>' }; }), layout: { hovermode: 'closest', xaxis: lower(f, title(C.c[C.ys[0]])), yaxis: lower(f, 'Readings below (%)') } }) },
    { id: 'density', fam: SP, name: 'Density of points', ex: 1, need: C => needX(C) || (C.xk !== 'num' ? 'Needs numbers along X' : many(C, 30)), fig: (C, f) => { const s = thin(C.raw[0], f); return { data: [{ type: 'histogram2dcontour', x: C.raw[0].x, y: C.raw[0].y, colorscale: scale(f), showscale: false, ncontours: 10, line: { width: 0 }, contours: { coloring: 'fill' }, hoverinfo: 'skip' }, { type: 'scatter', mode: 'markers', x: s.x, y: s.y, marker: { size: f.mini ? 2 : 3.5 * f.k, color: f.ink, opacity: .5 }, hovertemplate: '%{x}, %{y}<extra></extra>' }], layout: { showlegend: false, hovermode: 'closest' } }; } },
    { id: 'heat', fam: M3, name: 'Heat map', ex: 'weld', need: grid, fig: (C, f) => ({ data: [{ type: 'heatmap', ...cube(C), colorscale: scale(f), ...bar3(C, f), hovertemplate: `%{x}, %{y}: %{z} ${tx(C.Z.unit)}<extra></extra>` }], layout: { hovermode: 'closest' } }) },
    { id: 'contour', fam: M3, name: 'Contours', ex: 'weld', need: grid, fig: (C, f) => ({ data: [{ type: 'contour', ...cube(C), colorscale: scale(f), ...bar3(C, f), line: { width: f.mini ? .4 : .7 * f.k, color: f.sf }, contours: { showlabels: !f.mini, labelfont: { size: f.fs * .9 } }, hovertemplate: `%{x}, %{y}: %{z} ${tx(C.Z.unit)}<extra></extra>` }], layout: { hovermode: 'closest' } }) },
    { id: 'surface', fam: M3, name: '3D surface', ex: 'weld', d3: 1, need: grid, fig: (C, f) => ({ data: [{ type: 'surface', ...cube(C), colorscale: scale(f), ...bar3(C, f) }] }) },
    { id: 'pts3', fam: M3, name: '3D points', ex: 'weld', d3: 1, need: C => C.Z ? needX(C) : 'Needs a Z column', fig: (C, f) => ({ data: [{ type: 'scatter3d', mode: 'markers', x: C.X.nums, y: C.c[C.ys[0]].nums, z: C.Z.nums, marker: { size: f.mini ? 2 : 2.8 * f.k, color: C.Z.nums, colorscale: scale(f), ...bar3(C, f) } }] }) },
    { id: 'line3', fam: M3, name: '3D lines', ex: 'runs', d3: 1, need: C => along(C) || two(C), fig: (C, f) => ({ data: alike(C).S.map(s => ({ type: 'scatter3d', mode: solid, x: s.x, y: s.x.map(() => tx(s.name)), z: s.y, name: tx(s.name), line: { color: s.color, width: f.mini ? 3 : 4.6 * f.k } })), zt: title(C.c[C.ys[0]]), yt: '' }) },
    { id: 'polar', fam: RF, name: 'Polar', ex: 'ant', need: C => needX(C) || (C.xk === 'text' ? C.S[0].x.length > 16 ? 'Too many names' : '' : C.xk === 'num' && C.X.hi <= 361 && C.X.lo >= -181 && (/angle|azimuth|bearing|phase|°|deg/i.test(heading(C.X)) || C.X.hi - C.X.lo >= 340) ? '' : 'Needs angles along X'), fig: (C, f) => ({ data: C.S.map(s => ({ type: 'scatterpolar', mode: solid, theta: C.xk === 'text' ? [...s.x, s.x[0]] : s.x, r: C.xk === 'text' ? [...s.y, s.y[0]] : s.y, name: tx(s.name), line: { color: s.color, width: f.mini ? 2 : 2.2 * f.k }, fill: 'toself', fillcolor: tint(s.color, .12) })), layout: { polar: { bgcolor: 'rgba(0,0,0,0)', radialaxis: { gridcolor: f.grid, linecolor: f.axis, showticklabels: !f.mini, tickfont: { color: f.mu, size: f.fs * .9 }, title: { text: f.mini ? '' : tx(C.S[0].unit), font: { size: f.fs * .9, color: f.mu } } }, angularaxis: { gridcolor: f.grid, linecolor: f.axis, direction: 'clockwise', rotation: 90, showticklabels: !f.mini, tickfont: { color: f.mu, size: f.fs } } } } }) },
    { id: 'smith', fam: RF, name: 'Smith chart', ex: 'smith', need: C => C.X && C.S.length && /resist|^r$|real/i.test(C.X.name) ? '' : 'Needs resistance and reactance', fig: (C, f) => ({ data: [{ type: 'scattersmith', real: C.S[0].x, imag: C.S[0].y, mode: solid, line: { color: f.hues[0], width: f.mini ? 2 : 2.4 * f.k }, name: tx(C.S[0].name) }], layout: { smith: { bgcolor: 'rgba(0,0,0,0)', realaxis: { gridcolor: f.grid, linecolor: f.axis, showticklabels: !f.mini, tickfont: { color: f.mu } }, imaginaryaxis: { gridcolor: f.grid, linecolor: f.axis, showticklabels: !f.mini, tickfont: { color: f.mu } } } } }) },
    { id: 'donut', fam: RF, name: 'Donut', ex: 'power', need: C => parts(C) || (C.S[0].x.length > 8 ? 'Too many slices' : ''), fig: (C, f) => ({ data: [{ type: 'pie', labels: C.S[0].x.map(tx), values: C.S[0].y, hole: .58, sort: false, marker: { colors: f.hues, line: { color: f.sf, width: 2 } }, ...(f.mini || !f.low ? { textinfo: f.mini ? 'none' : 'label+percent', textposition: 'outside', automargin: !f.mini, textfont: { color: f.ink, size: f.fs } } : { textinfo: 'percent', textposition: 'inside', insidetextorientation: 'horizontal', textfont: { size: f.fs * .9 }, hole: .45, domain: { x: [0, .5] } }) }], layout: f.low && !f.mini ? { showlegend: true, legend: { x: .56, y: .5, yanchor: 'middle', font: { size: f.fs, color: f.ink }, bgcolor: 'rgba(0,0,0,0)' }, margin: { l: f.fs, r: f.fs, t: f.fs * 2.4, b: f.fs } } : { showlegend: false } }) },   /* names round the ring, or in a list when the plot is not tall */
    { id: 'tree', fam: RF, name: 'Tree map', ex: 'power', need: parts, fig: (C, f) => ({ data: [{ type: 'treemap', labels: C.S[0].x.map(tx), parents: C.S[0].x.map(() => ''), values: C.S[0].y, marker: { colors: C.S[0].x.map((_, i) => tint(f.hues[0], Math.max(.2, 1 - i * .1))), line: { color: f.sf, width: 2 } }, textinfo: f.mini ? 'none' : 'label+value', textfont: { size: f.fs * 1.1 }, tiling: { pad: 0 } }] }) },
    { id: 'sankey', fam: RF, name: 'Flow', ex: 'sankey', need: C => C.X && C.xk === 'text' && C.G && C.S.length && C.t.n <= 60 && C.X.vals.some(v => C.G.vals.includes(v)) ? '' : 'Needs From, To and an amount', fig: (C, f) => { const n = [...new Set([...C.X.vals, ...C.G.vals])], v = C.c[C.ys[0]].nums; return { data: [{ type: 'sankey', node: { label: f.mini ? n.map(() => '') : n.map(tx), color: f.hues[0], pad: f.mini ? 8 : 16 * f.k, thickness: f.mini ? 7 : 13 * f.k, line: { width: 0 } }, link: { source: C.X.vals.map(q => n.indexOf(q)), target: C.G.vals.map(q => n.indexOf(q)), value: v, color: tint(f.hues[0], .25) } }] }; } },
    { id: 'splom', fam: RF, name: 'Every pair', ex: 1, need: C => C.numeric.length < 3 ? 'Needs three or more number columns' : C.numeric.length > 6 ? 'Too many columns' : '', fig: (C, f) => { const n = C.numeric.length, L = { hovermode: 'closest', showlegend: false }; for (let i = 1; i <= n; i++) for (const a of ['xaxis', 'yaxis']) L[a + (i > 1 ? i : '')] = { gridcolor: f.grid, linecolor: f.axis, zeroline: false, showticklabels: !f.mini, tickfont: { size: f.fs * .8, color: f.mu }, title: { font: { size: f.fs * .9, color: f.ink } } }; return { data: [{ type: 'splom', dimensions: C.numeric.map(c => ({ label: f.mini ? '' : tx(c.name), values: c.nums })), diagonal: { visible: false }, marker: { color: f.hues[0], size: f.mini ? 2 : 3.4 * f.k, opacity: .7 } }], layout: L }; } },
    { id: 'parco', fam: RF, name: 'Parallel columns', ex: 1, need: C => C.numeric.length < 3 ? 'Needs three or more number columns' : '', fig: (C, f) => { const c = C.c[C.ys[0]] || C.numeric[0]; return { data: [{ type: 'parcoords', dimensions: C.numeric.slice(0, 8).map(k => ({ label: f.mini ? '' : title(k), values: k.nums })), line: { color: c.nums, colorscale: scale(f).slice(1).map(([, v], i, a) => [i / (a.length - 1), v]) }, labelfont: { color: f.ink, size: f.fs }, tickfont: { color: f.mini ? 'rgba(0,0,0,0)' : f.mu, size: f.fs * .9 }, rangefont: { color: 'rgba(0,0,0,0)' } }], layout: { margin: f.mini ? { l: 14, r: 14, t: 14, b: 10 } : { l: f.fs * 4.6, r: f.fs * 4.6, t: f.fs * 4.6, b: f.fs * 2.3 } } }; } },
    { id: 'table', fam: RF, name: 'Table', ex: 0, need: () => '', fig: (C, f) => { const k = C.c.filter((_, i) => C.roles[i] !== '-').slice(0, f.mini ? 3 : 9), h = f.mini ? 14 : f.fs * 2.2; return { data: [{ type: 'table', header: { values: k.map(c => f.mini ? '' : `<b>${title(c)}</b>`), fill: { color: tint(f.hues[0], .16) }, line: { color: f.grid }, height: h, align: 'left', font: { color: f.ink, size: f.fs } }, cells: { values: k.map(c => c.vals.slice(0, 200).map(tx)), fill: { color: 'rgba(0,0,0,0)' }, line: { color: f.grid }, height: h, align: 'left', font: { color: f.ink, size: f.mini ? 8 : f.fs } } }], layout: { margin: f.mini ? { l: 4, r: 4, t: 4, b: 0 } : { l: 4, r: 4, t: 8, b: 8 } } }; } },
  ];
  const typeOf = id => TYPES.find(t => t.id === id) || TYPES[0], PLAIN = ['polar', 'smith', 'donut', 'tree', 'sankey', 'parco', 'table', 'splom'];
  function bestType(C) {
    const ok = id => !typeOf(id).need(C);
    if (C.Z && ok('heat')) return 'heat'; if (C.X && /angle|azimuth|bearing/i.test(C.X.name) && ok('polar')) return 'polar';
    if (C.xk === 'text') return C.dup && ok('box') ? 'box' : ok('bars') ? 'bars' : 'table'; if (ok('doubley')) return 'doubley'; if (ok('line')) return 'line'; return ok('hist') ? 'hist' : 'table';
  }
  const canFit = (id, C) => (typeOf(id).xy && id !== 'stack' || ['panels', 'combo'].includes(id)) && !!C.xa && C.S.length > 0;
  const canMark = (id, C) => canFit(id, C) || !!typeOf(id).spread || id === 'hist' || id === 'points' && C.S.length > 0;
  const canRead = (id, C) => !!typeOf(id).xy && !['stack', 'area'].includes(id) && C.xk === 'num' && C.S.length > 0;

  /* ---- the box of fitted parameters, and how outliers were found, in words */
  const { fmt, pm } = PlotFit;
  const rule = s => { const O = s.o.out || {}, u = s.unit ? ' ' + s.unit : ''; return O.by === 'z' ? `modified z-score above ${fmt(s.cut)}${s.onFit ? ', measured from the fit' : ''}` : O.unit === 'abs' ? `more than ${fmt(s.cut)}${u} from the fit` : O.unit === 'pct' ? `more than ${fmt(s.cut)}% from the fit` : `more than ${fmt(s.cut)} SD (${fmt(s.cut * s.fit.rmse, 3)}${u}) from the fit`; };
  const count = s => { const n = s.flags.length || s.hid || 0; return `${n} outlier${n === 1 ? '' : 's'}`; };
  function facts(s) {
    const F = s.fit, out = []; if (F && !F.bad) {
      if (F.model === 'avg') out.push(F.eq); else { out.push(F.eq); for (const p of F.par) out.push(`${p.k} = ${p.fixed ? fmt(p.v) + (p.unit ? ' ' + p.unit : '') + ', held' : pm(p.v, p.se) + (p.unit ? ' ' + p.unit : '')}`); out.push([F.r2 != null && `R² = ${F.r2.toFixed(F.r2 > .9995 && F.r2 < 1 ? 5 : 3)}`, `SD ${fmt(F.rmse, 3)}${s.unit ? ' ' + s.unit : ''}`, F.weighted && `χ²/ν = ${fmt(F.chi2, 3)}`, `n = ${F.n}`].filter(Boolean).join(', ')); }
    }
    if (s.o.out?.by && !s.why) out.push(`${count(s)}${s.hid ? ' not shown' : s.refit ? ' left out' : ''}: ${s.o.out.by === 'z' ? `modified z above ${fmt(s.cut)}` : rule(s)}`);
    return out;
  }
  function boxText(C, opt) {
    const how = opt.facts || 'full'; const S = C.S.filter(s => s.fit && !s.fit.bad || s.o.out?.by && !s.why); if (!S.length) return ''; if (how === 'off') { const h = S.filter(s => s.hid); return h.map(s => `${tx(s.name)}: ${count(s)} not shown`).join('<br>'); }
    const short = how === 'short' || S.length > 3;
    return S.map(s => { const F = s.fit, a = facts(s).map(tx), n = `<span style="color:${s.color}">●</span> <b>${tx(s.name)}</b>`; if (!short) return [n, ...a].join('<br>'); const eq = !F || F.bad ? '' : F.nums || (F.par.length ? F.par.map(p => `${p.k} = ${fmt(p.v)}`).join(', ') : F.eq); return n + ' ' + tx([eq, F && F.r2 != null && !F.bad && `R² ${F.r2.toFixed(3)}`, s.o.out?.by && !s.why && count(s) + (s.hid ? ' not shown' : '')].filter(Boolean).join(', ')); }).join('<br>');
  }
  /* The box goes in the corner where it covers the fewest readings. If it would cover some in every
     corner, the Y axis reaches a little higher to make room for it. */
  function corner(C, a, text, fs, area, fixed) {
    const row = text.split('<br>').map(t => t.replace(/<[^>]*>/g, '').length), bw = Math.min(.9, (Math.max(...row) * fs * .5 + fs * 1.6) / area[0]) + .02, bh = Math.min(.9, (row.length * fs * 1.22 + fs * 1.5) / area[1]) + .03, pts = [], ends = {}; let grow = !fixed;
    for (const ax of ['y', 'y2']) {
      const S = C.S.filter(s => s.axis === ax); if (!S.length) continue; let lo = Infinity, hi = -Infinity; for (const s of S) s.y.forEach((v, i) => { lo = Math.min(lo, v - (s.em?.[i] || 0)); hi = Math.max(hi, v + (s.ep?.[i] || 0)); }); if (a[ax]?.zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); } const pad = (hi - lo) * .06 || 1; lo = lo === 0 && a[ax]?.zero ? 0 : lo - pad; hi += pad;
      if (a[ax]?.lo != null || a[ax]?.hi != null || a[ax]?.log) grow = false; lo = a[ax]?.lo ?? lo; hi = a[ax]?.hi ?? hi; ends[ax] = [lo, hi];
      for (const s of S) { const X = C.xa ? s.x.map(C.xa.to) : s.x.map((_, i) => i), x0 = C.spanX?.[0] ?? 0, w = (C.spanX?.[1] ?? X.length) - x0 || 1, k = Math.max(1, Math.floor(X.length / 300)); for (let i = 0; i < X.length; i += k) for (const y of [s.y[i] + (s.ep?.[i] || 0), s.y[i] - (s.em?.[i] || 0)]) pts.push([.04 + .92 * (X[i] - x0) / w, (y - lo) / (hi - lo || 1)]); }
    }
    const spots = [[.99, .98], [.01, .98], [.99, .03], [.01, .03]].map(([x, y]) => ({ x, y, over: pts.filter(p => (x > .5 ? p[0] > x - bw : p[0] < x + bw) && (y > .5 ? p[1] > y - bh : p[1] < y + bh)) })), best = spots.reduce((m, q) => q.over.length < m.over.length ? q : m); if (!best.over.length || !grow) return best;
    const up = spots.slice(0, 2).map(q => ({ ...q, need: Math.max(1, ...pts.filter(p => q.x > .5 ? p[0] > q.x - bw : p[0] < q.x + bw).map(p => p[1] / Math.max(.15, .97 - bh))) })).reduce((m, q) => q.need < m.need ? q : m); if (up.need > 1.9) return best;
    return { ...up, ends: Object.fromEntries(Object.entries(ends).map(([k, [lo, hi]]) => [k, [lo, lo + (hi - lo) * up.need]])) };
  }

  /* The whole figure: type, colours, axes and the choices made on the plot.
     extra: curves borrowed from other plots; span: ranges shared by every sheet it can switch to. */
  function figure(id, C, L, opt = {}, { mini = false, fs = 13, clear = true, extra = [], span, win, most, size } = {}) {
    const T = typeOf(id), a = opt.ax || {}, k = mini ? 1 : fs / 13, f = { ...L, mini, fs, k, win, most, xa: C.xa, low: size && size[1] < fs * 24, logx: !!a.x?.log };
    f.ax = { gridcolor: L.grid, gridwidth: Math.max(1, .7 * k), linecolor: L.axis, linewidth: Math.max(1, .8 * k), tickcolor: L.axis, zeroline: false, showline: true, ticks: mini ? '' : 'outside', ticklen: 4 * k, showticklabels: !mini, tickfont: { size: fs, color: L.mu }, automargin: !mini, title: { font: { size: fs, color: L.ink }, standoff: 8 * k }, showgrid: !mini };
    if (C.xa) { let lo = Infinity, hi = -Infinity; for (const s of C.S) for (const v of s.x) { const n = C.xa.to(v); if (n < lo) lo = n; if (n > hi) hi = n; } if (hi >= lo) C.spanX = [lo, hi]; }
    const out = T.fig(C, f), right = out.data.some(d => d.yaxis === 'y2'), xk = out.names ? 'text' : C.xk;
    if (!right) C = { ...C, S: C.S.filter(s => out.data.some(d => d.meta?.col === s.col)).concat(out.data.some(d => d.meta) ? [] : C.S) };
    let first = true, firstM = true; for (const d of out.data) { if (d.meta?.outlier && d.showlegend !== false) { d.showlegend = first; first = false; } if (d.meta?.masked && d.showlegend !== false) { d.showlegend = firstM; firstM = false; } }
    if (T.xy && C.xa && !mini && C.spanX) for (const q of extra) {
      const [lo, hi] = C.spanX, xs = along01(lo, hi, 180, f.logx), col = q.color != null ? L.hues[q.color] || L.off : L.hues[C.S.length] || L.off, y2 = right && q.unit && C.S.some(s => s.axis === 'y2' && s.unit === q.unit) && !C.S.some(s => s.axis === 'y' && s.unit === q.unit);
      const mapX = C.xk === 'date' && q.xa ? v => q.xa.to(C.xa.back(v)) : v => v, pts = xs.map(v => [v, mapX(v)]).filter(([, t2]) => Number.isFinite(t2));
      const seg = (keep, dash, show) => { const i = pts.filter(([, t2]) => keep(t2)); if (i.length > 1) out.data.push({ type: 'scatter', mode: solid, x: i.map(([v]) => C.xa.back(v)), y: i.map(([, t2]) => q.f(t2)), name: tx(q.name), legendgroup: 'c' + q.key, showlegend: show, line: { color: col, width: 2.2 * k, dash }, yaxis: y2 ? 'y2' : 'y', hovertemplate: `%{y:.4~g} ${tx(q.unit)}<extra>${tx(q.name)}</extra>`, meta: { extra: 1, curve: q.key } }); return i.length > 1; };
      const main = seg(v => v >= q.lo && v <= q.hi, 'dash', true); seg(v => v <= q.lo, 'dot', !main); seg(v => v >= q.hi, 'dot', !main && pts[0]?.[1] > q.hi);
    }
    const used = ax => C.S.filter(s => s.axis === ax), shared = cs => { const b = [...new Set(cs.map(c => C.c[c].name))]; if (b.length === 1) return b[0]; const w = b.map(n => n.split(' ')); let i = 0; while (w.every(q => q.length > i + 1 && q[i] === w[0][i])) i++; return i ? w[0].slice(0, i).join(' ') : cs.length < 4 ? b.join(', ') : 'Values'; };
    const nm = ax => { const cs = [...new Set(used(ax).map(s => s.col))], u = cs.length && C.c[cs[0]].unit; return cs.length === 1 ? title(C.c[cs[0]]) : [...new Set(cs.map(c => C.c[c].unit))].length === 1 && cs.length ? tx(shared(cs) + (u ? ` (${u})` : '')) : cs.map(c => title(C.c[c])).join(', '); };
    const dots = ax => { if (!right || C.G) return ''; return [...new Set(used(ax).map(s => s.color))].slice(0, 4).map(c => `<span style="color:${c}">●</span>`).join('') + ' '; };
    /* names too long for the side of the plot: the first and how many more, then cut short */
    const room = (size?.[1] || fs * 30) - fs * 8, wide = t => t.replace(/<[^>]*>/g, '').length * fs * .54, short = (t, ax) => { if (mini || wide(t) <= room) return t; const cs = [...new Set(used(ax).map(s => s.col))], u = [...new Set(cs.map(c => C.c[c].unit))], b = cs.length > 1 ? `${tx(C.c[cs[0]].name)} and ${cs.length - 1} more${u.length === 1 && u[0] ? ` (${tx(u[0])})` : ''}` : t; return wide(b) <= room ? b : cs.length > 1 && u.every(Boolean) && wide(u.join(', ')) <= room ? tx(u.join(', ')) : b.slice(0, Math.max(6, Math.floor(room / fs / .54) - 1)) + '…'; };
    const lg = v => Math.log10(Math.max(v, 1e-12)), own = n => { const cs = L.axisInk && right && n !== 'x' && !C.G ? [...new Set(used(n).map(s => s.color))] : []; return cs.length === 1 ? cs[0] : null; }, axis = (n, text, dot = '') => { const o = a[n] || {}, ink = own(n), r = o.lo != null && o.hi != null ? [o.lo, o.hi] : span?.[n] && !(n === 'x' && xk !== 'num') ? span[n] : null, half = !r && (o.lo != null || o.hi != null) ? [o.lo ?? null, o.hi ?? null] : null, q = r || half;
      return { ...f.ax, title: { ...f.ax.title, ...(ink && { font: { size: fs, color: ink } }), text: mini ? '' : (ink ? '' : dot) + (o.title != null ? tx(o.title) : text) }, ...(o.log && { type: 'log' }), ...(o.zero && !q && { rangemode: 'tozero' }), ...(q && { range: o.log ? q.map(v => v == null ? null : lg(v)) : q }) }; };
    const xn = title(C.X) || (C.S.length ? 'Reading number' : ''), key = !mini && opt.key !== false && out.data.filter(d => d.showlegend !== false).length > 1 && out.layout?.showlegend !== false, top = !mini && opt.title;
    const base = { paper_bgcolor: clear ? 'rgba(0,0,0,0)' : L.sf, plot_bgcolor: 'rgba(0,0,0,0)', font: { family: 'Inter, "Segoe UI", system-ui, sans-serif', size: fs, color: L.ink }, margin: mini ? { l: 8, r: 8, t: 8, b: 8 } : { l: fs * 4.4, r: right ? fs * 4.4 : fs * 1.6, t: (top ? fs * 2.1 : 0) + (key ? fs * 2.3 : fs * 1.1), b: fs * 3.8 }, showlegend: key, legend: { orientation: 'h', x: 0, y: 1.01, yanchor: 'bottom', font: { size: fs, color: L.ink }, bgcolor: 'rgba(0,0,0,0)' }, colorway: L.hues, hovermode: xk === 'text' ? 'x' : 'x unified', hoverdistance: -1, hoverlabel: { bgcolor: L.sf, bordercolor: L.axis, font: { color: L.ink, size: fs } }, dragmode: 'zoom', modebar: { bgcolor: 'rgba(0,0,0,0)', color: L.mu, activecolor: L.ink },
      ...(top && { title: { text: `<b>${tx(opt.title)}</b>`, x: 0, xref: 'paper', xanchor: 'left', y: 1, yref: 'container', yanchor: 'top', pad: { t: fs * .4 }, font: { size: fs * 1.2, color: L.ink } } }) };
    if (T.d3) { const s3 = t => ({ title: { text: mini ? '' : t, font: { size: fs, color: L.ink } }, gridcolor: L.grid, color: L.mu, showticklabels: !mini, showbackground: false, tickfont: { size: fs * .85 }, zeroline: false }); Object.assign(base, { scene: { xaxis: s3(xn), yaxis: s3(out.yt ?? title(C.c[C.ys[0]])), zaxis: s3(out.zt ?? title(C.Z)), camera: { eye: mini ? { x: 1.25, y: -1.3, z: .85 } : { x: 1.35, y: -1.45, z: .8 } }, aspectmode: 'manual', aspectratio: { x: 1.35, y: 1, z: .7 } }, margin: { l: 0, r: 0, t: (top ? fs * 2 : 0) + (key ? fs * 2 : 0), b: 0 }, dragmode: 'orbit' }); }
    else if (!PLAIN.includes(id)) {
      base.xaxis = { ...axis('x', xn), ...(xk === 'text' && { type: 'category', showgrid: false }), ...(xk === 'date' && { type: 'date' }), ...(C.X?.time && { tickformat: C.xa.unit === 's' || C.xa.unit === 'min' ? '%H:%M:%S' : '%H:%M', hoverformat: '%H:%M:%S' }) }; base.yaxis = axis('y', short(nm('y'), 'y'), dots('y'));
      if (right) base.yaxis2 = { ...axis('y2', short(nm('y2'), 'y2'), dots('y2')), overlaying: 'y', side: 'right', showgrid: false, tickmode: 'auto' };
    } else base.margin = mini ? { l: 10, r: 10, t: 10, b: 10 } : { l: fs * 3, r: fs * 3, t: (top ? fs * 2 : 0) + (key ? fs * 3.4 : fs * 2.3), b: fs * 2.3 };
    if (key && PLAIN.includes(id) && size) Object.assign(base.legend, { yref: 'container', y: 1 - (top ? fs * 2.1 : fs * .2) / size[1], yanchor: 'top' });
    const lay = { ...base, ...out.layout, ...(mini && { showlegend: false }) }; if (top && id === 'table') lay.margin = { ...lay.margin, t: fs * 2.2 };
    /* a title or limits typed on an axis also hold where the type draws that axis itself */
    for (const [n, k2] of [['x', 'xaxis'], ['y', 'yaxis']]) if (out.layout?.[k2] && !mini && a[n] && id !== 'panels') { const o = a[n], q = o.lo != null || o.hi != null ? [o.lo ?? null, o.hi ?? null] : null; lay[k2] = { ...lay[k2], ...(o.title != null && { title: { ...f.ax.title, text: tx(o.title) } }), ...(o.log && { type: 'log' }), ...(o.zero && !q && { rangemode: 'tozero' }), ...(q && { range: o.log ? q.map(v => v == null ? null : lg(v)) : q, ...(o.lo != null && o.hi != null && { autorange: false }) }) }; }
    const showRes = !mini && opt.res && !right && T.xy && !['panels', 'stack', 'area'].includes(id) && C.xa && C.S.some(s => s.fit && !s.fit.bad);
    if (showRes) {
      lay.yaxis = { ...lay.yaxis, domain: [.33, 1] }; lay.xaxis = { ...lay.xaxis, anchor: 'y3' };
      lay.yaxis3 = { ...f.ax, domain: [0, .24], anchor: 'x', zeroline: true, zerolinecolor: L.axis, zerolinewidth: 1, nticks: 4, title: { text: 'Residual', font: { size: fs * .9, color: L.mu }, standoff: 6 * k } };
      for (const s0 of C.S) {
        const F = s0.fit; if (!F || F.bad) continue; const s = thin(s0, f), rx = s.x.map(C.xa.to), ry = s.y.map((v, i) => v - F.f(rx[i]));
        out.data.push({ type: 'scatter', mode: 'markers', x: s.x, y: ry, yaxis: 'y3', showlegend: false, marker: { color: s.color, size: 5.5 * k }, hovertemplate: `%{y:.4~g} ${tx(s.unit)}<extra>Residual: ${tx(s.name)}</extra>`, meta: { ...meta(s), extra: 1 } });
        if (s0.limit && s0.o.out?.show !== 'hide') { const xs = along01(F.lo, F.hi, 60, f.logx), X = xs.map(C.xa.back); for (const sg of [1, -1]) out.data.push({ type: 'scatter', mode: solid, x: X, y: xs.map(v => sg * s0.limit(v)), yaxis: 'y3', showlegend: false, hoverinfo: 'skip', line: { color: tint(s0.color, .7), width: k, dash: 'dot' }, meta: { ...meta(s0), extra: 1 } }); }
      }
    }
    if (!mini && (canFit(id, C) || T.spread || id === 'hist')) { const text = boxText({ ...C, S: T.spread || id === 'hist' ? C.raw : C.S }, opt); if (text) { const m = lay.margin, xy = canFit(id, C) && !['panels', 'area'].includes(id), at = opt.box || corner(C, a, text, fs * .92, [Math.max(60, (size?.[0] || fs * 60) - m.l - m.r), Math.max(60, (size?.[1] || fs * 30) - m.t - m.b)], !xy || span || !size || showRes); if (showRes && !opt.box && at.y < .5) at.y = .98; if (at.ends) for (const [n, r] of Object.entries(at.ends)) { const A = lay[n === 'y' ? 'yaxis' : 'yaxis2']; if (A) { A.range = r; delete A.rangemode; } } lay.annotations = [{ name: 'facts', text, xref: 'paper', yref: 'paper', x: at.x, y: at.y, xanchor: at.x > .5 ? 'right' : 'left', yanchor: at.y > .5 ? 'top' : 'bottom', align: 'left', showarrow: false, font: { size: fs * .92, color: L.ink }, bgcolor: L.sf, opacity: .94, bordercolor: L.grid, borderwidth: 1, borderpad: 7 * k }]; } }
    return { data: out.data, layout: lay };
  }

  /* One sentence that says what the plot shows, so a screenshot explains itself. */
  function sentence(C, id) {
    const list = a => a.length > 3 ? `${a[0]}, ${a[1]} and ${a.length - 2} more` : a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a.at(-1) : a[0], n = i => C.c[i].over ? C.S.find(s => s.col === i)?.name ?? C.c[i].name : C.c[i].name, y1 = C.ys.filter(i => C.roles[i] === 'y'), y2 = C.ys.filter(i => C.roles[i] === 'y2');
    if (!C.ys.length) return 'Give at least one column the Y1 role to see a plot.';
    const xs = [...new Set(C.ys.map(i => C.xFor(i)).filter(i => i != null).map(i => C.ys.some(y => C.c[y].over) ? C.c[i].name : i))];
    let s = C.Z ? `${C.Z.name} at each ${C.X?.name ?? 'X'} and ${n(C.ys[0])}` : [y1.length && list(y1.map(n)) + (y2.length ? ' on the left' : ''), y2.length && list(y2.map(n)) + ' on the right'].filter(Boolean).join(', ') + (xs.length > 1 ? ', each against its own X' : C.X ? ` against ${C.X.name}` : ', in reading order');
    if (C.G) s += `, one per ${C.G.name}`;
    const e = C.roles.flatMap((r, i) => ERR.includes(r) ? [[i, C.yFor(i)]] : []).filter(p => p[1] != null);
    if (e.length > 2) s += '. Each has error bars from the error column beside it'; else if (e.length) s += `. Error bars on ${list([...new Set(e.map(p => n(p[1])))])} come from ${list(e.map(p => n(p[0])))}`;
    else if (C.dup) s += '. Repeated readings are averaged and the bars show one standard deviation, except where the graph draws every reading';
    if (id) for (const q of (typeOf(id).spread ? C.raw : C.S).slice(0, 3)) { if (q.fit?.bad) s += `. ${q.name}: no fit, ${q.fit.bad.replace(/^./, c => c.toLowerCase())}`; else if (q.fit && canFit(id, C)) s += `. ${q.name} is fitted with ${{ own: 'your own formula', log: 'a logarithm', sat: 'a curve that levels off' }[q.fit.model] || (/^[aeiouS]-?/.test(q.fit.low) ? 'an ' : 'a ') + q.fit.low}`; if (q.o.out?.by && canMark(id, C)) s += q.why ? `. Outliers in ${q.name}: ${q.why.toLowerCase()}` : `. ${count(q)} in ${q.name}: ${rule(q)}`; }
    if (C.xa?.from && C.S.some(q => q.fit && !q.fit.bad)) s += `. In the fit, x is in ${C.xa.unit === 'days' ? 'days' : { h: 'hours', min: 'minutes', s: 'seconds' }[C.xa.unit]} from ${C.xa.from}`;
    return s + '.';
  }
  /* a smaller copy of a long table, for thumbnails */
  function few(t, roles, max = 400) { if (t.n <= max || roles.includes('z')) return t; const k = Math.ceil(t.n / max), keep = a => a.filter((_, i) => i % k === 0); return { ...t, n: Math.ceil(t.n / k), cols: t.cols.map(c => ({ ...c, vals: keep(c.vals), nums: keep(c.nums) })) }; }
  const mini = (id, t, roles, errOf, L, opt) => { const o = { ...opt, ax: {}, title: '' }; return figure(id, readRoles(few(t, roles), roles, errOf, L, o, true), L, o, { mini: true, fs: 11 }); };
  /* the value of a line at any X, between readings too, with its uncertainty */
  function valueAt(s, x) { const p = s.sorted ||= s.x.map((v, i) => [v, s.y[i], s.ep?.[i]]).sort((a, b) => a[0] - b[0]); if (!p.length || x < p[0][0] || x > p.at(-1)[0]) return null; let lo = 0, hi = p.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; p[m][0] <= x ? lo = m : hi = m; } const a = p[lo], b = p[hi], t = b[0] === a[0] ? 0 : (x - a[0]) / (b[0] - a[0]), m = k => a[k] == null || b[k] == null ? null : a[k] + (b[k] - a[k]) * t; return [m(1), m(2)]; }
  return { HUES, look, tint, TYPES, typeOf, bestType, readRoles, figure, sentence, facts, rule, count, mini, valueAt, canFit, canMark, canRead, xAxis, tx };
})();
