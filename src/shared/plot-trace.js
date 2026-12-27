/* ------------------------------------------------------------------ reading a curve off a picture
   A graph in a datasheet or a photo becomes columns. Two points on each axis with their values place
   the picture; then a click on a line follows its colour left and right, or points are clicked one by
   one. The four marks may lie anywhere, so a slightly turned photo still reads correctly. */
const PlotTrace = (() => {
  const { num } = PlotData, el = document.createElement('section'); el.id = 'tracer'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Read a graph from a picture'); document.body.append(el);
  const q = s => el.querySelector(s), INKS = ['#e11d48', '#2563eb', '#059669', '#d97706', '#7c3aed', '#0891b2'];
  let pic = null, px = null, st0 = null, then = null, zoom = 1, drag = null, past = [];
  const fresh = (w, h) => ({ marks: { x1: [.12 * w, .88 * h], x2: [.92 * w, .88 * h], y1: [.12 * w, .88 * h], y2: [.12 * w, .08 * h] }, vals: { x1: '', x2: '', y1: '', y2: '' }, log: { x: false, y: false }, names: { x: 'X', xu: '', y: 'Y', yu: '' }, curves: [{ name: 'Curve 1', pts: [], by: '' }], cur: 0, tool: 'follow', tol: 42 });

  function open(file, done) {
    if (!file) { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.onchange = () => i.files[0] && open(i.files[0], done); i.click(); return; }
    const url = typeof file === 'string' ? file : URL.createObjectURL(file), im = new Image(); im.onerror = () => toast('That file could not be read as a picture');
    im.onload = () => {
      const k = Math.min(1, 2400 / Math.max(im.naturalWidth, im.naturalHeight)) || 1, c = document.createElement('canvas'); c.width = Math.max(1, Math.round((im.naturalWidth || 1200) * k)); c.height = Math.max(1, Math.round((im.naturalHeight || 800) * k)); const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
      pic = c; px = g.getImageData(0, 0, c.width, c.height).data; st0 = fresh(c.width, c.height); then = done; past = []; const guess = findAxes(); if (guess) Object.assign(st0.marks, guess); PlotTrace.on = true; el.hidden = false; $('#app').inert = true; frame(); draw(); if (typeof file !== 'string') URL.revokeObjectURL(url);
    }; im.src = url;
  }
  function close() { PlotTrace.on = false; el.hidden = true; el.innerHTML = ''; pic = px = null; if (!Plotter.on) $('#app').inert = false; }

  /* The longest dark lines down and across are most likely the axes. */
  function findAxes() {
    const w = pic.width, h = pic.height, dark = i => px[i] + px[i + 1] + px[i + 2] < 330; const run = (n, len, at) => { let best = 0, from = 0, end = 0, s = -1, gap = 0; for (let i = 0; i < len; i++) { if (at(n, i)) { if (s < 0) s = i; gap = 0; if (i - s > best) { best = i - s; from = s; end = i; } } else if (s >= 0 && ++gap > 2) s = -1; } return [best, from, end]; };
    let row = [0], col = [0]; for (let y = h - 1; y > h * .4; y--) { const r = run(y, w, (n, i) => dark((n * w + i) * 4)); if (r[0] > row[0] * 1.05) row = [...r, y]; } for (let x = 0; x < w * .5; x++) { const r = run(x, h, (n, i) => dark((i * w + n) * 4)); if (r[0] > col[0] * 1.05) col = [...r, x]; }
    if (row[0] < w * .35 || col[0] < h * .35) return null; const x0 = col[3], y0 = row[3], x1 = row[2], y1 = col[1]; return x1 - x0 < w * .25 || y0 - y1 < h * .25 ? null : { x1: [x0, y0], x2: [x1, y0], y1: [x0, y0], y2: [x0, y1] };
  }

  /* ---- picture to values. X is measured along x1→x2 and Y along y1→y2, whatever their angle. */
  function mapping() {
    const { marks: m, vals, log } = st0, v = Object.fromEntries(Object.entries(vals).map(([k, t]) => [k, num(t)])); if (Object.values(v).some(n => !Number.isFinite(n))) return { why: 'Type the value at each of the four marks' }; if (v.x1 === v.x2 || v.y1 === v.y2) return { why: 'The two values on an axis must be different' }; if (log.x && !(v.x1 > 0 && v.x2 > 0) || log.y && !(v.y1 > 0 && v.y2 > 0)) return { why: 'A log axis needs values above zero' };
    const a = [m.x2[0] - m.x1[0], m.x2[1] - m.x1[1]], b = [m.y2[0] - m.y1[0], m.y2[1] - m.y1[1]], det = a[0] * b[1] - a[1] * b[0]; if (Math.abs(det) < 100) return { why: 'The marks of the two axes are in one line' }; const f = (k, lg) => t => lg ? 10 ** (Math.log10(v[k + 1]) + t * (Math.log10(v[k + 2]) - Math.log10(v[k + 1]))) : v[k + 1] + t * (v[k + 2] - v[k + 1]), fx = f('x', log.x), fy = f('y', log.y);
    /* p = x1 + s·a + (anything)·b gives s; p = y1 + t·b + (anything)·a gives t */
    return { at: (x, y) => { const p = [x - m.x1[0], y - m.x1[1]], r = [x - m.y1[0], y - m.y1[1]]; return [fx((p[0] * b[1] - p[1] * b[0]) / det), fy((a[0] * r[1] - a[1] * r[0]) / det)]; } };
  }

  /* ---- following a line by its colour, one column of pixels at a time, stepping over gaps and crossings */
  const shade = (x, y) => { const i = (Math.round(y) * pic.width + Math.round(x)) * 4; return [px[i], px[i + 1], px[i + 2]]; };
  function follow(x0, y0) {
    const w = pic.width, h = pic.height, L = 0, R = w - 1, T = 0, B = h - 1, maxRun = Math.max(36, h * .25);
    /* the pixel furthest from the background near the click is on the line */
    let c = null, far = -1; const bg = [255, 255, 255]; { const n = new Map(); for (let i = 0; i < px.length; i += 4 * 97) { const k = (px[i] >> 3) << 10 | (px[i + 1] >> 3) << 5 | px[i + 2] >> 3; n.set(k, (n.get(k) || 0) + 1); } const k = [...n].sort((a, b) => b[1] - a[1])[0][0]; bg[0] = (k >> 10) << 3; bg[1] = (k >> 5 & 31) << 3; bg[2] = (k & 31) << 3; }
    const dist = (a, b) => Math.sqrt((2 * (a[0] - b[0]) ** 2 + 4 * (a[1] - b[1]) ** 2 + 3 * (a[2] - b[2]) ** 2) / 9); for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) { const x = Math.round(x0 + dx), y = Math.round(y0 + dy); if (x < 0 || y < 0 || x >= w || y >= h) continue; const p = shade(x, y), d = dist(p, bg) - Math.hypot(dx, dy) * 9; if (d > far && dist(p, bg) > 40) { far = d; c = [p, x, y]; } }
    if (!c) return null; const [ink, sx, sy] = c, tol = st0.tol, hit = (x, y) => { const i = (y * w + x) * 4; return dist([px[i], px[i + 1], px[i + 2]], ink) < tol; }, runs = x => { const out = []; let s = -1; for (let y = T; y <= B + 1; y++) { const on = y <= B && hit(x, y); if (on && s < 0) s = y; if (!on && s >= 0) { if (y - s <= maxRun) out.push([s, y - 1]); s = -1; } } return out; };
    const first = runs(sx).filter(r => sy >= r[0] - 3 && sy <= r[1] + 3)[0]; if (!first) return null; const out = new Map([[sx, (first[0] + first[1]) / 2]]);
    for (const dir of [1, -1]) {
      let y = (first[0] + first[1]) / 2, slope = 0, gap = 0, was = first; for (let x = sx + dir; x >= L && x <= R; x += dir) {
        const want = y + slope * (gap + 1), reach = 5 + Math.abs(slope) * 2 + gap * 1.2, list = runs(x).map(r => { const near = clamp(want, r[0], r[1]), touch = gap === 0 && r[0] <= was[1] + 1 && r[1] >= was[0] - 1; return [r, Math.abs(near - want), touch]; }).filter(r => r[2] || r[1] <= reach).sort((a, b) => a[1] - b[1]);
        if (!list.length) { if (++gap > Math.max(14, w * .025)) break; continue; } const r = list[0][0], tall = r[1] - r[0] > 24, mid = (r[0] + r[1]) / 2, yy = tall ? clamp(want, r[0], r[1]) : mid, s = (yy - y) / (gap + 1); slope = clamp(slope * .75 + s * .25, -12, 12); y = tall ? (Math.abs(r[0] - y) > Math.abs(r[1] - y) ? r[0] : r[1]) : yy; was = r; gap = 0; out.set(x, tall ? mid : yy);
      }
    }
    const pts = [...out].sort((a, b) => a[0] - b[0]); if (pts.length < 4) return null; const n = Math.min(160, pts.length), step = (pts.length - 1) / (n - 1), win = Math.max(1, Math.round(step / 2)); return Array.from({ length: n }, (_, i) => { const k = Math.round(i * step), part = pts.slice(Math.max(0, k - win), k + win + 1); return i === 0 || i === n - 1 ? pts[k] : [part.reduce((a, p) => a + p[0], 0) / part.length, part.reduce((a, p) => a + p[1], 0) / part.length]; });
  }

  /* ---- the window */
  const box = (k, label) => `<label>${label}<input data-v="${k}" inputmode="decimal" value="${esc(st0.vals[k])}" placeholder="value"></label>`;
  function frame() {
    el.innerHTML = `<header class="pl-top"><b>Read a graph from a picture</b><span class="pl-note" role="status"></span><button type="button" data-do="undo">Undo</button><button type="button" data-do="cancel">Cancel</button><button type="button" class="main" data-do="done">Use these points</button></header>
      <div class="tr-main"><div class="tr-pic"><div class="tr-in"><canvas></canvas><svg></svg></div></div><aside class="tr-side"></aside></div><canvas class="tr-lens" width="150" height="150" hidden></canvas>`; const c = q('.tr-in canvas'); c.width = pic.width; c.height = pic.height; c.getContext('2d').drawImage(pic, 0, 0); fit(); side();
  }
  function fit() { const r = q('.tr-pic').getBoundingClientRect(); zoom = Math.min((r.width - 24) / pic.width, (r.height - 24) / pic.height, 3); const d = q('.tr-in'); d.style.width = pic.width * zoom + 'px'; d.style.height = pic.height * zoom + 'px'; }
  function side() {
    const s = st0, c = s.curves[s.cur], N = s.names; q('.tr-side').innerHTML = `<h4>1. Place the axes</h4><p>Drag the four marks onto two known points of each axis, then type the value at each.</p>
      <div class="tr-ax"><b style="--c:#2563eb">Along the bottom</b>${box('x1', 'at X1')}${box('x2', 'at X2')}<label class="chk"><input type="checkbox" data-log="x"${s.log.x ? ' checked' : ''}> Log</label><label class="nm">Name<input data-n="x" value="${esc(N.x)}"></label><label>Unit<input data-n="xu" value="${esc(N.xu)}"></label></div>
      <div class="tr-ax"><b style="--c:#b45309">Up the side</b>${box('y1', 'at Y1')}${box('y2', 'at Y2')}<label class="chk"><input type="checkbox" data-log="y"${s.log.y ? ' checked' : ''}> Log</label><label class="nm">Unit<input data-n="yu" value="${esc(N.yu)}"></label></div>
      <h4>2. Click on a line</h4><span class="seg" role="group">${[['follow', 'Follow the line'], ['points', 'Click points']].map(([k, n]) => `<button type="button" data-tool="${k}" aria-pressed="${s.tool === k}">${n}</button>`).join('')}</span><p>${s.tool === 'follow' ? 'Click anywhere on the line and it is followed by its colour. If it stops early or jumps to another line, change how strict the match is.' : 'Click along the curve. Click a point again to remove it.'}</p>${s.tool === 'follow' ? `<label class="rng">Colour match<input type="range" data-tol min="8" max="120" value="${s.tol}"></label>` : ''}
      <div class="tr-curves">${s.curves.map((x, i) => `<div class="${i === s.cur ? 'on' : ''}"><button type="button" data-cur="${i}" aria-pressed="${i === s.cur}" style="--c:${INKS[i % 6]}" aria-label="Curve ${i + 1}"><i></i></button><input data-cn="${i}" value="${esc(x.name)}" aria-label="Curve name"><small>${x.pts.length ? x.pts.length + ' points' : 'no points yet'}</small>${s.curves.length > 1 || x.pts.length ? `<button type="button" data-del="${i}" aria-label="Remove ${esc(x.name)}">✕</button>` : ''}</div>`).join('')}</div><button type="button" data-do="add"${c.pts.length ? '' : ' disabled'}>＋ Another curve</button><p class="tr-out" role="status"></p>`;
  }
  function draw() {
    const s = st0, svg = q('svg'), r = 1 / zoom, M = mapping(); svg.setAttribute('viewBox', `0 0 ${pic.width} ${pic.height}`); const mark = (k, col) => { const [x, y] = s.marks[k], a = 11 * r, up = k[0] === 'x'; return `<g data-mark="${k}" style="--c:${col}"><circle cx="${x}" cy="${y}" r="${20 * r}" fill="transparent"/><path d="M${x - a} ${y}H${x + a}M${x} ${y - a}V${y + a}" stroke="#fff" stroke-width="${5 * r}"/><path d="M${x - a} ${y}H${x + a}M${x} ${y - a}V${y + a}" stroke="${col}" stroke-width="${2.2 * r}"/><text x="${x + (up ? 0 : 15 * r)}" y="${y + (up ? -16 * r : 5 * r)}" text-anchor="${up ? 'middle' : 'start'}" font-size="${14 * r}" fill="${col}" stroke="#fff" stroke-width="${4 * r}" paint-order="stroke">${k.toUpperCase()}</text></g>`; };
    svg.innerHTML = s.curves.map((c, i) => c.pts.length ? (c.by === 'follow' ? `<polyline points="${c.pts.map(p => p.map(n => n.toFixed(1)).join()).join(' ')}" fill="none" stroke="#fff" stroke-width="${6 * r}" opacity=".75"/><polyline points="${c.pts.map(p => p.map(n => n.toFixed(1)).join()).join(' ')}" fill="none" stroke="${INKS[i % 6]}" stroke-width="${2.6 * r}"/>` : c.pts.map((p, k) => `<circle data-pt="${i}:${k}" cx="${p[0]}" cy="${p[1]}" r="${6 * r}" fill="${INKS[i % 6]}" stroke="#fff" stroke-width="${2 * r}"/>`).join('')) : '').join('') + mark('x1', '#2563eb') + mark('x2', '#2563eb') + mark('y1', '#b45309') + mark('y2', '#b45309');
    const out = q('.tr-out'), c = s.curves[s.cur], got = s.curves.some(x => x.pts.length > 1); q('[data-do=done]').disabled = !!M.why || !got; q('[data-do=undo]').disabled = !past.length; out.textContent = M.why && got ? M.why + '.' : !M.why && c.pts.length > 1 ? (([a, b]) => `${c.name} runs from ${PlotFit.fmt(a[0], 3)}, ${PlotFit.fmt(a[1], 3)} to ${PlotFit.fmt(b[0], 3)}, ${PlotFit.fmt(b[1], 3)}.`)([M.at(...c.pts[0]), M.at(...c.pts.at(-1))]) : '';
  }
  const keep = () => { past.push(JSON.stringify(st0)); if (past.length > 60) past.shift(); }, spot = e => { const r = q('.tr-in').getBoundingClientRect(); return [clamp((e.clientX - r.left) / zoom, 0, pic.width - 1), clamp((e.clientY - r.top) / zoom, 0, pic.height - 1)]; };
  function lens(e, on) { const c = q('.tr-lens'); c.hidden = !on; if (!on) return; const [x, y] = spot(e), g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.fillStyle = '#fff'; g.fillRect(0, 0, 150, 150); g.drawImage(pic, x - 12.5, y - 12.5, 25, 25, 0, 0, 150, 150); g.strokeStyle = '#e11d48'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(75, 0); g.lineTo(75, 150); g.moveTo(0, 75); g.lineTo(150, 75); g.stroke(); c.style.left = clamp(e.clientX + 24, 8, innerWidth - 160) + 'px'; c.style.top = clamp(e.clientY - 174, 8, innerHeight - 160) + 'px'; }
  function refollow() { const c = st0.curves[st0.cur]; if (!c.seed) return; const p = follow(...c.seed); if (p) { c.pts = p; c.by = 'follow'; } draw(); }
  el.addEventListener('pointerdown', e => {
    if (!e.target.closest('.tr-in') || e.button) return; e.preventDefault(); document.activeElement?.blur?.(); const m = e.target.closest('[data-mark]')?.dataset.mark, pt = e.target.dataset.pt, c = st0.curves[st0.cur];
    if (m) { keep(); drag = { m, p: spot(e), was: [...st0.marks[m]] }; el.setPointerCapture(e.pointerId); lens(e, true); return; } keep();
    if (pt) { const [i, k] = pt.split(':'); st0.curves[+i].pts.splice(+k, 1); } else if (st0.tool === 'points') { if (c.by === 'follow') c.pts = []; c.by = 'points'; c.pts.push(spot(e)); }
    else { const p = follow(...spot(e)); if (!p) { past.pop(); q('.pl-note').textContent = 'No line was found there. Click right on it, or use Click points.'; return; } Object.assign(c, { pts: p, by: 'follow', seed: spot(e) }); q('.pl-note').textContent = ''; } side(); draw();
  });
  el.addEventListener('pointermove', e => { if (!drag) return; const p = spot(e); st0.marks[drag.m] = [clamp(drag.was[0] + p[0] - drag.p[0], 0, pic.width - 1), clamp(drag.was[1] + p[1] - drag.p[1], 0, pic.height - 1)]; draw(); const r = q('.tr-in').getBoundingClientRect(), [x, y] = st0.marks[drag.m]; lens({ clientX: r.left + x * zoom, clientY: r.top + y * zoom }, true); });
  for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, e => { if (drag) { drag = null; lens(e, false); } });
  el.addEventListener('input', e => { const x = e.target, d = x.dataset; if (d.v) st0.vals[d.v] = x.value; else if (d.n) st0.names[d.n] = x.value; else if (d.cn) st0.curves[+d.cn].name = x.value; else if ('tol' in d) { st0.tol = +x.value; refollow(); return; } else return; draw(); });
  el.addEventListener('change', e => { const x = e.target; if (x.dataset.log) { st0.log[x.dataset.log] = x.checked; draw(); } else if ('tol' in x.dataset) side(); });
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset; if (d.tool) { st0.tool = d.tool; side(); } else if (d.cur) { st0.cur = +d.cur; side(); } else if (d.del) { keep(); if (st0.curves.length > 1) st0.curves.splice(+d.del, 1); else st0.curves[0].pts = []; st0.cur = Math.min(st0.cur, st0.curves.length - 1); side(); draw(); }
    else if (d.do === 'add') { keep(); st0.curves.push({ name: `Curve ${st0.curves.length + 1}`, pts: [], by: '' }); st0.cur = st0.curves.length - 1; side(); draw(); } else if (d.do === 'undo') { st0 = JSON.parse(past.pop()); side(); draw(); } else if (d.do === 'cancel') close(); else if (d.do === 'done') { const f = then, bk = result(); close(); f?.(bk); }
  });
  /* Each curve is an X and a Y column, so curves need not share their X values. */
  function result() {
    const M = mapping(), N = st0.names, list = st0.curves.filter(c => c.pts.length > 1), u = (n, unit) => n.trim() + (unit.trim() ? ` (${unit.trim()})` : ''), r = n => String(+n.toPrecision(5)); const cols = list.flatMap(c => { const p = c.pts.map(q2 => M.at(...q2)); if (c.by === 'follow') p.sort((a, b) => a[0] - b[0]); return [[u(N.x || 'X', N.xu), ...p.map(q2 => r(q2[0]))], [u(c.name || N.y, N.yu), ...p.map(q2 => r(q2[1]))]]; });
    return { name: list.length > 1 ? 'Curves from a picture' : (list[0].name === 'Curve 1' ? 'Curve from a picture' : list[0].name), from: 'curve', sheets: [{ name: '', text: PlotData.toText(Array.from({ length: Math.max(...cols.map(c => c.length)) }, (_, i) => cols.map(c => c[i] ?? ''))) }] };
  }
  addEventListener('keydown', e => { if (!PlotTrace.on) return; e.stopImmediatePropagation(); if (e.key === 'Escape') { if (e.target.matches?.('input')) e.target.blur(); else if (!past.length) close(); else q('.pl-note').textContent = 'Press Cancel to leave without the points'; } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.target.matches?.('input') && past.length) { e.preventDefault(); st0 = JSON.parse(past.pop()); side(); draw(); } }, true);
  addEventListener('resize', () => { if (PlotTrace.on) { fit(); draw(); } });
  return { on: false, open, close, follow, get state() { return st0; }, result, redraw: () => { side(); draw(); } };
})();
