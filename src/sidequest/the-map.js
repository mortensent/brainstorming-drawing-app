/* ------------------------------------------------------------------ the map */
const THUMBS = new Map();
function thumbHTML(s, num, at) {
  /* the agenda and the questions hub depend on the rest of the deck, so they are always rebuilt */
  const a = A || reA(), live = s.template === 'agenda' || s.template === 'questions';
  const key = live ? null : [deck.theme, deck.signposts, num, at || '', s.template, JSON.stringify(s.c), s.detours.map(d => d.to + d.anchor + d.label + (a.quest.get(d.to)?.color || '') + (a.quest.get(d.to)?.kind || '')).join()].join('\u0001');
  const ck = s.id + '|' + num + '|' + (at || ''); if (key && THUMBS.get(ck)?.key === key) return THUMBS.get(ck).html;
  const el = makeSlide(s, { num, at }); el.style.transform = `scale(${CW / W})`; const html = el.outerHTML;
  if (key) { THUMBS.set(ck, { key, html }); if (THUMBS.size > 400) THUMBS.delete(THUMBS.keys().next().value); }
  return html;
}
function cardHTML(s, opt = {}) {
  const a = A || reA(), q = a.quest.get(s.id), inT = a.tIdx.has(s.id);
  const cls = ['mcard', inT ? 'trunk' : 'quest', st.sel === s.id && !opt.fly && !opt.present ? 'sel' : '', opt.walked?.has(s.id) ? 'walked' : '', opt.here === s.id ? 'here' : ''].join(' ');
  const miniHTML = thumbHTML(s, opt.fly ? slideNum(s) : '', opt.at);
  const adds = !opt.fly && !opt.present && !VIEWER ? `<button class="cadd nx" data-cadd="next" data-tip="${inT ? 'Next scene' : 'Next in this side quest'}" title="${inT ? 'Add the next scene on the main path' : 'Add the next scene in this side quest'}">+</button>${inT ? '<button class="cadd sq" data-cadd="quest" data-tip="Side quest" title="Add a side quest from this scene (right-click for a detail path)">+</button>' : ''}` : '';
  return `<div class="${cls}" data-card="${s.id}" style="left:${s.x}px;top:${s.y}px;${q ? `--qc:${q.color}` : ''}">${adds}${s.key ? '<div class="star">★</div>' : ''}${q && q.step === 0 && !opt.fly ? `<div class="qtag">${esc(q.name)} · ${fmtM(questCost(q).add, true)}</div>` : ''}<div class="thumb">${miniHTML}</div>${opt.fly ? '' : `<div class="ml"><span class="num">${slideNum(s)}</span><span class="t">${esc(sceneName(s))}</span>${(a.issues.get(s.id) || []).length ? '<span title="Needs attention" style="color:#f59e0b">⚠</span>' : ''}${opt.present ? '' : (x => `<span class="tm${x.src === 'guess' ? ' g' : ''}">${fmtM(x.v)}</span>`)(secs(s))}</div>`}</div>`;
}
function curve(a, b) {
  const ax = a.x + CW / 2, ay = a.y + CH / 2, bx = b.x + CW / 2, by = b.y + CH / 2;
  if (Math.abs(by - ay) < CH * .8) { const p = { x: a.x + (bx > ax ? CW : 0), y: ay }, q = { x: b.x + (bx > ax ? 0 : CW), y: by }, dx = (q.x - p.x) / 2; return { d: `M${p.x},${p.y} C${p.x + dx},${p.y} ${q.x - dx},${q.y} ${q.x},${q.y}`, mx: (p.x + q.x) / 2, my: (p.y + q.y) / 2 }; }
  const down = by > ay, p = { x: ax, y: down ? a.y + CH + 34 : a.y }, q = { x: bx, y: down ? b.y : b.y + CH + 34 }, dy = (q.y - p.y) / 2;
  return { d: `M${p.x},${p.y} C${p.x},${p.y + dy} ${q.x},${q.y - dy} ${q.x},${q.y}`, mx: (p.x + q.x) / 2, my: (p.y + q.y) / 2 };
}
function mapEdgesSVG(opt = {}) {
  const a = A || reA(); let s = '', labels = '';
  const walkedPairs = new Set(); if (opt.path) for (let i = 0; i < opt.path.length - 1; i++) walkedPairs.add(opt.path[i] + '>' + opt.path[i + 1]);
  for (const sc of deck.scenes) {
    const edges = [];
    if (sc.next && S(sc.next)) edges.push({ to: S(sc.next), kind: a.tIdx.has(sc.id) && a.tIdx.has(sc.next) ? 'trunk' : 'quest', rj: a.quest.has(sc.id) && a.tIdx.has(sc.next) });
    sc.detours.forEach((d, i) => { if (S(d.to)) edges.push({ to: S(d.to), kind: 'quest', label: d.label, i }); });
    for (const e of edges) {
      const qi = a.quest.get(e.to.id) || a.quest.get(sc.id), c = curve(sc, e.to), qc = qi?.color || '#94a3b8';
      s += `<path class="me ${e.kind}${e.kind === 'quest' && qi?.kind === 'alt' ? ' alt' : ''}${walkedPairs.has(sc.id + '>' + e.to.id) ? ' walked' : ''}" style="--qc:${qc}" d="${c.d}"/>`;
      if (!opt.fly && e.label) labels += `<div class="mlabel"${opt.present ? '' : ` data-dl="${sc.id}|${e.i}" title="Double-click to rename"`} style="left:${c.mx}px;top:${c.my}px;--qc:${qc}">${esc(e.label)}</div>`;
      if (!opt.fly && e.rj) labels += `<div class="mlabel rj" style="left:${c.mx}px;top:${c.my}px">rejoins</div>`;
    }
  }
  return `<svg class="medges" width="1" height="1">${s}</svg>${labels}`;
}
/* ------------------------------------------------------------------ the map's backdrop
   One picture behind the whole map, so it reads as one place rather than cards floating in a void.
   The painted styles share one imagined landscape: a hill under each scene and a ridge along each
   path, roughened with noise. Islands and Old map draw it as land and sea; Nebula, Silk and
   Watercolour colour it by side quest; Circuit board turns the scenes into chips on a board.
   Contours, Blueprint and Plain are the quiet options, and you can use your own image. Each side
   quest gets a named region. The world has edges: the backdrop fades out at them, and panning and
   zooming stop there. Everything is drawn from the deck (seeded by its id), so the same deck always
   gets the same picture and nothing extra is stored. */
const MPAD = 340;
const BGS = [['islands', 'Islands'], ['oldmap', 'Old map'], ['nebula', 'Nebula'], ['circuit', 'Circuit'], ['watercolour', 'Watercolour'], ['silk', 'Silk'], ['contours', 'Contours'], ['blueprint', 'Blueprint'], ['plain', 'Plain'], ['off', 'Off']];
const BG_RENAMED = { terrain: 'islands', paper: 'oldmap', stars: 'nebula' };
const bgStyle = () => deck.mapbg || 'islands';
const TERRAIN = { midnight: ['#151d38', '#070a16', '#c7d2fe'], paper: ['#efe7d6', '#d6c9ae', '#6b5a3e'], ocean: ['#0b3a4f', '#03161f', '#a5f3fc'], ember: ['#241a14', '#0c0806', '#fed7aa'], mono: ['#eef1f5', '#d5dbe4', '#334155'] };
const PLAIN = { midnight: ['#0f1530', '#05070f'], paper: ['#f4efe5', '#dcd3c1'], ocean: ['#062f42', '#021219'], ember: ['#1b140f', '#080504'], mono: ['#f8f9fb', '#e1e5eb'] };
const BG_LOOKS = {
  islands: { base: '#174a6b', outer: '#061626', ink: '#f8fafc', region: 'sea' },
  oldmap: { base: '#e7d6ac', outer: '#21170d', ink: '#4a3420', region: 'ink' },
  nebula: { base: '#080a18', outer: '#020309', ink: '#e0e7ff', region: 'glow' },
  circuit: { base: '#0f4733', outer: '#03130c', ink: '#f2f7f3', region: 'silk' },
  watercolour: { base: '#f6f1e6', outer: '#cdc3b0', ink: '#3f3a33', region: 'wash' },
  silk: { base: '#0b0d1d', outer: '#03040b', ink: '#e0e7ff', region: 'glow' },
  blueprint: { base: '#123b6d', outer: '#071a35', ink: '#dbeafe', region: 'tint' },
  image: { base: '#1a1d24', outer: '#06070a', ink: '#ffffff', region: 'tint' },
};
function bgLook(style = bgStyle()) {
  let L = BG_LOOKS[style];
  if (style === 'plain') { const [b, o] = PLAIN[deck.theme] || PLAIN.midnight; L = { base: b, outer: o, ink: '#94a3b8', region: 'tint' }; }
  else if (!L) { const [b, o, i] = TERRAIN[deck.theme] || TERRAIN.midnight; L = { base: b, outer: o, ink: i, region: 'tint' }; }
  const n = parseInt(L.base.slice(1), 16), lum = (.3 * (n >> 16) + .59 * (n >> 8 & 255) + .11 * (n & 255)) / 255;
  return { ...L, style, dark: lum < .5 };
}
/* Tile previews in the deck settings: a hint of each style in CSS. */
const BG_SWATCH = {
  islands: 'radial-gradient(ellipse 22% 30% at 30% 58%,#5f9a4f,#a9c77a 55%,#e9d8a6 80%,transparent 86%),radial-gradient(ellipse 15% 22% at 72% 38%,#437a46,#a9c77a 50%,#e9d8a6 78%,transparent 85%),radial-gradient(circle at 50% 50%,#3a9bbf,#123f66 75%)',
  oldmap: 'radial-gradient(ellipse 30% 34% at 42% 55%,#f0e0b8 0 88%,#5a4128 90% 93%,transparent 95%),repeating-radial-gradient(ellipse 30% 34% at 42% 55%,transparent 0 8px,#8a6c4433 9px 10px),radial-gradient(ellipse at 50% 50%,#e4d2a5 40%,#7a5d38)',
  nebula: 'radial-gradient(circle at 28% 55%,#c026d3aa,transparent 42%),radial-gradient(circle at 70% 40%,#2563ebbb,transparent 48%),radial-gradient(circle at 55% 80%,#14b8a688,transparent 40%),#070914',
  circuit: 'radial-gradient(circle at 22% 30%,#d4a84a 0 3px,transparent 4px),radial-gradient(circle at 78% 70%,#d4a84a 0 3px,transparent 4px),linear-gradient(transparent 46%,#3c9b6c 46% 54%,transparent 54%),linear-gradient(90deg,transparent 30%,#3c9b6c 30% 34%,transparent 34%),linear-gradient(135deg,#145a40,#0b3a2a)',
  watercolour: 'radial-gradient(ellipse 34% 40% at 30% 52%,#f59e0b66,#f59e0b33 70%,transparent 74%),radial-gradient(ellipse 30% 38% at 70% 50%,#3b82f666,#3b82f633 70%,transparent 74%),#f6f1e6',
  silk: 'linear-gradient(160deg,transparent 30%,#ffffff22 31%,transparent 33%,transparent 55%,#ffffff1c 56%,transparent 58%),radial-gradient(circle at 25% 40%,#7c3aed,transparent 60%),radial-gradient(circle at 80% 70%,#db2777,transparent 55%),#0b0d1d',
};
const bgSwatch = v => { if (v === 'off') return 'repeating-linear-gradient(45deg,var(--field-h) 0 6px,var(--field) 6px 12px)'; if (BG_SWATCH[v]) return BG_SWATCH[v]; const L = bgLook(v); return `radial-gradient(circle at 50% 60%,${L.base},${L.outer})`; };
/* Your own image: scaled down to 2400 px on its longest side and kept in the deck, so it travels
   with the exported file. It covers the whole map. */
function pickMapImage() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
  inp.onchange = () => {
    const f = inp.files[0]; if (!f) return; const url = URL.createObjectURL(f), im = new Image();
    im.onload = () => {
      const k = Math.min(1, 2400 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      const data = c.toDataURL('image/jpeg', .82);
      mutate(() => { deck.mapimg = data; deck.mapbg = 'image'; });
      toast(`Map image set (${Math.round(data.length / 1024)} KB, saved with the deck)`);
    };
    im.onerror = () => toast('That file could not be read as an image');
    im.src = url;
  };
  inp.click();
}
function mapBounds() {
  if (!deck.scenes.length) return { x0: -MPAD, y0: -MPAD, x1: CW + MPAD, y1: CH + MPAD };
  const xs = deck.scenes.map(s => s.x), ys = deck.scenes.map(s => s.y);
  return { x0: Math.min(...xs) - MPAD, y0: Math.min(...ys) - MPAD, x1: Math.max(...xs) + CW + MPAD, y1: Math.max(...ys) + CH + 40 + MPAD };
}
/* Keep the camera on the backdrop: bigger than the view, its edges never come inside; smaller,
   it never leaves. */
function clampCam(c, vw, vh, b, kmin, kmax) {
  const k = clamp(c.k, kmin, kmax), ax = vw - b.x1 * k, bx = -b.x0 * k, ay = vh - b.y1 * k, by = -b.y0 * k;
  return { k, x: clamp(c.x, Math.min(ax, bx), Math.max(ax, bx)), y: clamp(c.y, Math.min(ay, by), Math.max(ay, by)) };
}
const fitK = (b, vw, vh) => Math.min(vw / (b.x1 - b.x0), vh / (b.y1 - b.y0));
const seeded = seed => { let h = 2166136261; for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ h >>> 15, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; };
/* Contour lines over a height field: a hill under each scene, a ridge along each path between
   scenes, and a gentle swell so the land isn't perfectly regular. Marching squares, 30-unit cells. */
function contourPaths(b, rnd) {
  const C = 30, nx = Math.ceil((b.x1 - b.x0) / C) + 1, ny = Math.ceil((b.y1 - b.y0) / C) + 1, f = new Float32Array(nx * ny), s2 = 2 * 210 * 210;
  const pts = deck.scenes.map(s => [s.x + CW / 2, s.y + CH / 2, 1]);
  for (const a of deck.scenes) for (const id of [a.next, ...a.detours.map(d => d.to)]) { const t = S(id); if (t) for (const u of [.33, .66]) pts.push([a.x + CW / 2 + (t.x - a.x) * u, a.y + CH / 2 + (t.y - a.y) * u, .55]); }
  const p1 = rnd() * 6.3, p2 = rnd() * 6.3, p3 = rnd() * 6.3;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = b.x0 + i * C, y = b.y0 + j * C; let v = 0;
    for (const [px, py, w] of pts) { const d2 = (x - px) ** 2 + (y - py) ** 2; if (d2 < 5 * s2) v += w * Math.exp(-d2 / s2); }
    f[j * nx + i] = v + .17 * (Math.sin(x / 330 + p1) * Math.cos(y / 270 + p2) + .7 * Math.sin((x - 1.3 * y) / 560 + p3));
  }
  const levels = [.05, .2, .36, .54, .74, .96, 1.2, 1.46], out = [];
  levels.forEach((L, li) => {
    let d = '';
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const v = [f[j * nx + i], f[j * nx + i + 1], f[(j + 1) * nx + i + 1], f[(j + 1) * nx + i]];
      const c = v.map(q => q > L); if (c[0] === c[1] && c[1] === c[2] && c[2] === c[3]) continue;
      const x = b.x0 + i * C, y = b.y0 + j * C, P = [];
      const e = (a, z, ax, ay, zx, zy) => { if (c[a] !== c[z]) { const t = (L - v[a]) / (v[z] - v[a]); P.push([ax + (zx - ax) * t, ay + (zy - ay) * t]); } };
      e(0, 1, x, y, x + C, y); e(1, 2, x + C, y, x + C, y + C); e(2, 3, x + C, y + C, x, y + C); e(3, 0, x, y + C, x, y);
      const seg = (a, z) => { d += `M${a[0].toFixed(1)} ${a[1].toFixed(1)}L${z[0].toFixed(1)} ${z[1].toFixed(1)}`; };
      if (P.length === 2) seg(P[0], P[1]);
      else if (P.length === 4) { if ((v[0] + v[1] + v[2] + v[3]) / 4 > L === c[0]) { seg(P[0], P[3]); seg(P[1], P[2]); } else { seg(P[0], P[1]); seg(P[2], P[3]); } }
    }
    out.push(`<path d="${d}" fill="none" stroke-linecap="round" stroke="currentColor" stroke-width="${li % 3 === 2 ? 3.2 : 1.6}" opacity="${li % 3 === 2 ? .3 : .17}"/>`);
  });
  return out.join('');
}
/* ---- painting helpers. The painted styles draw a low-resolution picture on a canvas (soft things:
   water, washes, glow) and put crisp things (coastlines, glyphs, traces, stars) in SVG on top. */
function makeNoise(rnd) {
  const P = new Uint8Array(512), G = new Float32Array(256);
  for (let i = 0; i < 256; i++) { P[i] = i; G[i] = rnd(); }
  for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)), t = P[i]; P[i] = P[j]; P[j] = t; }
  for (let i = 0; i < 256; i++) P[i + 256] = P[i];
  const v = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, X = xi & 255, Y = yi & 255, u = xf * xf * (3 - 2 * xf), w = yf * yf * (3 - 2 * yf);
    const a = G[P[P[X] + Y]], b = G[P[P[X + 1] + Y]], c = G[P[P[X] + Y + 1]], d = G[P[P[X + 1] + Y + 1]], top = a + (b - a) * u;
    return top + (c + (d - c) * u - top) * w;
  };
  /* fractal noise, 0..1 */
  return (x, y, oct = 4) => { let s = 0, amp = .5, f = 1, n = 0; for (let i = 0; i < oct; i++) { s += amp * v(x * f + i * 17.3, y * f - i * 9.1); n += amp; amp *= .5; f *= 2.03; } return s / n; };
}
/* A value sampled on a coarse grid and read back smoothly anywhere (cheap fields). */
function coarse(b, C, fn) {
  const nx = Math.ceil((b.x1 - b.x0) / C) + 2, ny = Math.ceil((b.y1 - b.y0) / C) + 2, f = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) f[j * nx + i] = fn(b.x0 + i * C, b.y0 + j * C);
  const at = (x, y, a = f) => {
    let u = clamp((x - b.x0) / C, 0, nx - 1.001), v = clamp((y - b.y0) / C, 0, ny - 1.001); const i = u | 0, j = v | 0, k = j * nx + i; u -= i; v -= j;
    return (a[k] * (1 - u) + a[k + 1] * u) * (1 - v) + (a[k + nx] * (1 - u) + a[k + nx + 1] * u) * v;
  };
  return { f, nx, ny, C, at };
}
const hexRGB = h => { const n = parseInt(h.slice(1, 7), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function ramp(stops, t, o) {
  let i = 0; while (i < stops.length - 2 && t > stops[i + 1][0]) i++;
  const [ta, ca] = stops[i], [tb, cb] = stops[i + 1], u = clamp((t - ta) / (tb - ta), 0, 1);
  o[0] = ca[0] + (cb[0] - ca[0]) * u; o[1] = ca[1] + (cb[1] - ca[1]) * u; o[2] = ca[2] + (cb[2] - ca[2]) * u; return o;
}
const RS = list => list.map(([t, h]) => [t, hexRGB(h)]);
/* Paint a picture over the bounds, at most ~maxPx pixels; fn(x, y, i, j, out) fills out with RGB. */
function paintRaster(b, maxPx, fn) {
  const w = b.x1 - b.x0, h = b.y1 - b.y0, s = Math.max(2, Math.sqrt(w * h / maxPx)), cw = Math.ceil(w / s), ch = Math.ceil(h / s);
  const d = new Uint8ClampedArray(cw * ch * 4), o = [0, 0, 0];
  for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) { fn(b.x0 + (i + .5) * s, b.y0 + (j + .5) * s, i, j, o); const k = (j * cw + i) * 4; d[k] = o[0]; d[k + 1] = o[1]; d[k + 2] = o[2]; d[k + 3] = 255; }
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; cv.getContext('2d').putImageData(new ImageData(d, cw, ch), 0, 0);
  return `<img src="${cv.toDataURL('image/jpeg', .9)}" alt="">`;
}
/* Where the cards (and the label under each) sit, so glyphs keep clear of them. */
let bgAvoid = [];
const nearCard = (x, y, px = 30, py = 30) => deck.scenes.some(s => x > s.x - px && x < s.x + CW + px && y > s.y - py && y < s.y + CH + 34 + py) || bgAvoid.some(r => x > r.x0 - px && x < r.x1 + px && y > r.y0 - py && y < r.y1 + py);
/* The shared landscape: a hill under each scene, a ridge along each path, a broad swell and a fine
   roughness, sinking into the sea near the world's edges. */
function landscape(b, rnd) {
  const nz = makeNoise(rnd), s2 = 2 * 165 * 165, pts = deck.scenes.map(s => [s.x + CW / 2, s.y + CH / 2, 1]);
  for (const a of deck.scenes) for (const id of [a.next, ...a.detours.map(d => d.to)]) { const t = S(id); if (t) for (const u of [.25, .5, .75]) pts.push([a.x + CW / 2 + (t.x - a.x) * u, a.y + CH / 2 + (t.y - a.y) * u, .45]); }
  for (let i = 0; i < (b.x1 - b.x0) * (b.y1 - b.y0) / 350000; i++) pts.push([b.x0 + 300 + rnd() * (b.x1 - b.x0 - 600), b.y0 + 300 + rnd() * (b.y1 - b.y0 - 600), .55 + rnd() * .3]);
  const edge = (x, y) => { const e = Math.min(x - b.x0, b.x1 - x, y - b.y0, b.y1 - y); return e < 320 ? .8 * (1 - e / 320) ** 2 : 0; };
  /* hills combine like overlapping chances, so a crowd of scenes is no taller than one */
  const base = coarse(b, 24, (x, y) => { let p = 1; for (const [px, py, w] of pts) { const d2 = (x - px) ** 2 + (y - py) ** 2; if (d2 < 5 * s2) p *= 1 - w * Math.exp(-d2 / s2); } return 1 - p + 1.05 * (nz(x / 430, y / 430, 4) - .5) - edge(x, y); });
  const { f, nx } = base, gx = new Float32Array(f.length), gy = new Float32Array(f.length);
  for (let k = 0; k < f.length; k++) { gx[k] = ((f[k + 1] ?? f[k]) - (f[k - 1] ?? f[k])) / 48; gy[k] = ((f[k + nx] ?? f[k]) - (f[k - nx] ?? f[k])) / 48; }
  const det = (x, y) => .13 * (nz(x / 70 + 50, y / 70 + 50, 3) - .5);
  return { nz, base, det, H: (x, y) => base.at(x, y) + det(x, y), gx: (x, y) => base.at(x, y, gx), gy: (x, y) => base.at(x, y, gy) };
}
/* Lines of equal value of fn over the bounds (marching squares), one path d per level. */
function isoLines(b, C, fn, levels) {
  const nx = Math.ceil((b.x1 - b.x0) / C) + 1, ny = Math.ceil((b.y1 - b.y0) / C) + 1, f = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) f[j * nx + i] = fn(b.x0 + i * C, b.y0 + j * C);
  return levels.map(L => {
    let d = '';
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const v = [f[j * nx + i], f[j * nx + i + 1], f[(j + 1) * nx + i + 1], f[(j + 1) * nx + i]], c = v.map(q => q > L);
      if (c[0] === c[1] && c[1] === c[2] && c[2] === c[3]) continue;
      const x = b.x0 + i * C, y = b.y0 + j * C, P = [];
      const e = (a, z, ax, ay, zx, zy) => { if (c[a] !== c[z]) { const t = (L - v[a]) / (v[z] - v[a]); P.push([ax + (zx - ax) * t, ay + (zy - ay) * t]); } };
      e(0, 1, x, y, x + C, y); e(1, 2, x + C, y, x + C, y + C); e(2, 3, x + C, y + C, x, y + C); e(3, 0, x, y + C, x, y);
      const seg = (a, z) => { d += `M${a[0].toFixed(1)} ${a[1].toFixed(1)}L${z[0].toFixed(1)} ${z[1].toFixed(1)}`; };
      if (P.length === 2) seg(P[0], P[1]);
      else if (P.length === 4) { if ((v[0] + v[1] + v[2] + v[3]) / 4 > L === c[0]) { seg(P[0], P[3]); seg(P[1], P[2]); } else { seg(P[0], P[1]); seg(P[2], P[3]); } }
    }
    return d;
  });
}
/* Colour of each part of the map: the trunk's colour, or the side quest's. */
function sceneColours(trunk) { const a = A || reA(); return deck.scenes.map(s => { const q = a.quest.get(s.id); return [s.x + CW / 2, s.y + CH / 2, hexRGB(q?.color || trunk), q ? 1.6 : 1]; }); }

const SEA_LEVEL = .5;
/* Islands: the scenes stand on green islands in a blue sea, the trunk a long island chain. */
function artIslands(b, rnd) {
  const T = landscape(b, rnd), SL = SEA_LEVEL;
  const SEA = RS([[0, '#86d6cc'], [.05, '#4fb3c4'], [.14, '#2a86b0'], [.3, '#1b5f8a'], [.55, '#143f68'], [1, '#0d2b4c']]);
  const LAND = RS([[0, '#ecdcaa'], [.025, '#dcd29a'], [.06, '#b4cd80'], [.15, '#86b566'], [.27, '#5e9852'], [.38, '#467d48'], [.5, '#6f7d5e'], [.58, '#958d7c'], [.66, '#c2bdb1'], [.74, '#f4f3ef']]);
  const img = paintRaster(b, 600000, (x, y, i, j, o) => {
    const dt = T.det(x, y), h = T.base.at(x, y) + dt, ddx = (T.det(x + 6, y) - dt) / 6, ddy = (T.det(x, y + 6) - dt) / 6;
    const sl = -(T.gx(x, y) + .5 * ddx) - (T.gy(x, y) + .5 * ddy);
    if (h < SL) { ramp(SEA, SL - h, o); const k = 1 + clamp(sl * 25, -.08, .08); o[0] *= k; o[1] *= k; o[2] *= k; }
    else { ramp(LAND, h - SL, o); const k = 1 + clamp(sl * 60, -.3, .28); o[0] *= k; o[1] *= k; o[2] *= k; }
  });
  const [coast, r1, r2] = isoLines(b, 12, T.H, [SL, SL - .045, SL - .1]);
  let waves = '';
  for (let i = 0; i < (b.x1 - b.x0) * (b.y1 - b.y0) / 60000; i++) {
    const x = b.x0 + rnd() * (b.x1 - b.x0), y = b.y0 + rnd() * (b.y1 - b.y0); if (T.H(x, y) > SL - .18 || nearCard(x, y)) continue;
    waves += `M${x.toFixed(0)} ${y.toFixed(0)}q7 -6 14 0t14 0`;
  }
  return [img, `<path d="${r2}" fill="none" stroke="#fff" stroke-opacity=".12" stroke-width="1.5" stroke-dasharray="3 9" stroke-linecap="round"/><path d="${r1}" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="1.6" stroke-linecap="round"/><path d="${coast}" fill="none" stroke="#fffdf5" stroke-opacity=".75" stroke-width="2.4" stroke-linecap="round"/><path d="${waves}" fill="none" stroke="#e0f2fe" stroke-opacity=".28" stroke-width="2" stroke-linecap="round"/>`];
}
/* Old map: the same islands inked on stained parchment, with engraved coast ripples, little
   mountains and trees, a compass rose and its bearing lines. */
function artOldMap(b, rnd) {
  const T = landscape(b, rnd), SL = SEA_LEVEL, P = hexRGB('#e9d6a8'), SEA = hexRGB('#d3c8a0'), LANDC = hexRGB('#f0e0b6');
  const img = paintRaster(b, 450000, (x, y, i, j, o) => {
    const h = T.H(x, y), stain = T.nz(x / 260 + 7, y / 260 - 3, 4), grain = T.nz(x / 9, y / 9, 1);
    const e = Math.min(x - b.x0, b.x1 - x, y - b.y0, b.y1 - y), burn = 1 - .55 * (1 - smooth(0, 520, e)) ** 2;
    const land = smooth(SL - .004, SL + .004, h), c = land ? LANDC : SEA, m = land ? .8 : .7;
    const shade = land ? 1 + clamp(-(T.gx(x, y) + T.gy(x, y)) * 55, -.12, .1) : 1 - .05 * smooth(.0, .06, SL - h) - .05 * smooth(.2, .6, SL - h);
    const k = (.86 + .22 * stain) * (.97 + .06 * grain) * shade * burn;
    for (let q = 0; q < 3; q++) o[q] = (P[q] * (1 - m) + c[q] * m) * k - (1 - burn) * [30, 45, 70][q];
  });
  const [coast, r1, r2, r3] = isoLines(b, 12, T.H, [SL, SL - .03, SL - .065, SL - .11]);
  const ink = '#4a3420';
  let glyphs = [];
  for (let gy = b.y0; gy < b.y1; gy += 46) for (let gx = b.x0; gx < b.x1; gx += 46) {
    const x = gx + rnd() * 40, y = gy + rnd() * 40, h = T.H(x, y) - SL; if (h < .07 || nearCard(x, y, 26, 26)) continue;
    const mnt = T.nz(x / 300 + 9, y / 300 + 4, 3), wood = T.nz(x / 220 - 6, y / 220 + 11, 3);
    if (h > .3 && mnt > .5 && rnd() < .7) { const s = 13 + rnd() * 10; glyphs.push([y, `<path d="M${x - s} ${y}L${x - s * .15} ${y - s * 1.35}L${x + s} ${y}" fill="#efe0b8" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/><path d="M${x - s * .1} ${y - s * 1.2}l${s * .35} ${s * .5}M${x + s * .1} ${y - s * .8}l${s * .35} ${s * .5}M${x + s * .3} ${y - s * .4}l${s * .3} ${s * .4}" stroke="${ink}" stroke-width="1.4" stroke-linecap="round"/>`]); }
    else if (h < .6 && wood > .52 && rnd() < .8) { const r = 5 + rnd() * 3; glyphs.push([y, `<path d="M${x} ${y}v${-r}" stroke="${ink}" stroke-width="2"/><circle cx="${x}" cy="${y - r - r * .8}" r="${r}" fill="#c9cf9a" stroke="${ink}" stroke-width="1.6"/>`]); }
  }
  glyphs = glyphs.sort((p, q) => p[0] - q[0]).map(g => g[1]).join('');
  /* the compass sits in the most open sea near a corner */
  let best = null;
  for (const [cx, cy] of [[b.x0 + 330, b.y0 + 330], [b.x1 - 330, b.y0 + 330], [b.x0 + 330, b.y1 - 330], [b.x1 - 330, b.y1 - 330]]) { let v = 0; for (let a = 0; a < 6.28; a += .5) v += Math.max(0, T.H(cx + 120 * Math.cos(a), cy + 120 * Math.sin(a)) - SL + .1) + (nearCard(cx + 110 * Math.cos(a), cy + 110 * Math.sin(a), 0, 0) ? 5 : 0); if (!best || v < best[2]) best = [cx, cy, v]; }
  const [cx, cy] = best; let rose = '', rays = '';
  for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8; rays += `M${cx} ${cy}L${(cx + 4000 * Math.cos(a)).toFixed(0)} ${(cy + 4000 * Math.sin(a)).toFixed(0)}`; }
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4 - Math.PI / 2, L = k % 2 ? 62 : 118, wdt = k % 2 ? 11 : 17, px = Math.cos(a), py = Math.sin(a), qx = -py, qy = px;
    const tip = [cx + px * L, cy + py * L], l = [cx + qx * wdt, cy + qy * wdt], r = [cx - qx * wdt, cy - qy * wdt];
    rose += `<path d="M${cx} ${cy}L${l}L${tip}Z" fill="#efe0b8" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/><path d="M${cx} ${cy}L${r}L${tip}Z" fill="${ink}" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/>`;
  }
  rose = `<path d="${rays}" stroke="${ink}" stroke-opacity=".13" stroke-width="1.3"/><circle cx="${cx}" cy="${cy}" r="86" fill="none" stroke="${ink}" stroke-width="1.6"/><circle cx="${cx}" cy="${cy}" r="78" fill="none" stroke="${ink}" stroke-width="5" stroke-dasharray="1.5 6.6"/>${rose}<circle cx="${cx}" cy="${cy}" r="7" fill="#efe0b8" stroke="${ink}" stroke-width="1.6"/><text x="${cx}" y="${cy - 128}" text-anchor="middle" font-family="Georgia,serif" font-size="30" font-weight="700" fill="${ink}">N</text>`;
  return [img, `<path d="${r3}" fill="none" stroke="${ink}" stroke-opacity=".18" stroke-width="1.2"/><path d="${r2}" fill="none" stroke="${ink}" stroke-opacity=".3" stroke-width="1.2"/><path d="${r1}" fill="none" stroke="${ink}" stroke-opacity=".45" stroke-width="1.3"/><path d="${coast}" fill="none" stroke="${ink}" stroke-width="2.8" stroke-linecap="round"/>${rose}${glyphs}`];
}
/* Nebula: clouds of gas lit in each side quest's colour (the trunk in indigo), with dust lanes,
   stars and a few bright ones with spikes. */
function artNebula(b, rnd) {
  const nz = makeNoise(rnd), w = b.x1 - b.x0, h = b.y1 - b.y0, src = sceneColours('#6366f1'), s2 = 2 * 330 * 330, BASE = hexRGB('#06071a');
  const EXTRA = ['#7c3aed', '#db2777', '#0ea5e9', '#14b8a6', '#f472b6'];
  for (let i = 0; i < 5; i++) src.push([b.x0 + rnd() * w, b.y0 + rnd() * h, hexRGB(EXTRA[i]), .55]);
  const ch = [0, 1, 2].map(q => coarse(b, 30, (x, y) => { let v = 0; for (const [px, py, c, wt = 1] of src) { const d2 = (x - px) ** 2 + (y - py) ** 2; if (d2 < 6 * s2) v += wt * c[q] * Math.exp(-d2 / s2); } return v / 255; }));
  const wt = coarse(b, 30, (x, y) => { let v = 0; for (const [px, py, , w = 1] of src) { const d2 = (x - px) ** 2 + (y - py) ** 2; if (d2 < 6 * s2) v += w * Math.exp(-d2 / s2); } return v; });
  const wx = coarse(b, 30, (x, y) => nz(x / 700, y / 700, 3)), wy = coarse(b, 30, (x, y) => nz(x / 700 + 5.2, y / 700 + 1.3, 3));
  const img = paintRaster(b, 420000, (x, y, i, j, o) => {
    const dens = smooth(.28, .78, nz(x / 520 + 2.4 * wx.at(x, y), y / 520 + 2.4 * wy.at(x, y), 5)), dust = 1 - .55 * smooth(.56, .74, nz(x / 170 + 3, y / 170 - 8, 3));
    const W = wt.at(x, y), I = (1 - Math.exp(-W * 1.1)) * dens * dust, core = I * I * I * 70;
    for (let q = 0; q < 3; q++) o[q] = BASE[q] + 255 * ch[q].at(x, y) / (W + 1e-4) * I * 1.4 + core;
  });
  let stars = '', bright = '';
  for (let i = 0; i < w * h / 6000; i++) { const r = rnd(); stars += `<circle cx="${(b.x0 + rnd() * w).toFixed(0)}" cy="${(b.y0 + rnd() * h).toFixed(0)}" r="${(r < .9 ? .8 + rnd() * 1.4 : 2.2 + rnd() * 1.6).toFixed(1)}" fill="#fff" fill-opacity="${(.3 + rnd() * .6).toFixed(2)}"/>`; }
  for (let i = 0; i < w * h / 500000 + 3; i++) {
    const x = b.x0 + 200 + rnd() * (w - 400), y = b.y0 + 200 + rnd() * (h - 400); if (nearCard(x, y, 40, 40)) continue; const s = 18 + rnd() * 26;
    bright += `<circle cx="${x}" cy="${y}" r="${s * .9}" fill="url(#nbg)"/><path d="M${x - s} ${y}H${x + s}M${x} ${y - s}V${y + s}" stroke="#fff" stroke-opacity=".7" stroke-width="1.3"/><circle cx="${x}" cy="${y}" r="2.6" fill="#fff"/>`;
  }
  return [img, `<defs><radialGradient id="nbg"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>${stars}${bright}`];
}
/* Silk: a soft mesh of colour (side quests and the trunk), combed by a flow of fine threads. */
function artSilk(b, rnd) {
  const nz = makeNoise(rnd), w = b.x1 - b.x0, h = b.y1 - b.y0, src = sceneColours('#4f46e5'), s2 = 2 * 420 * 420, BASE = hexRGB('#070816');
  for (const c of ['#0ea5e9', '#a855f7', '#e11d48', '#14b8a6']) src.push([b.x0 + rnd() * w, b.y0 + rnd() * h, hexRGB(c), .7]);
  const fld = [0, 1, 2, 3].map(q => coarse(b, 30, (x, y) => { let v = 0; for (const [px, py, c, wt = 1] of src) { const d2 = (x - px) ** 2 + (y - py) ** 2; if (d2 < 6 * s2) v += wt * (q < 3 ? c[q] / 255 : 1) * Math.exp(-d2 / s2); } return v; }));
  const img = paintRaster(b, 300000, (x, y, i, j, o) => {
    const W = fld[3].at(x, y), lit = smooth(0, 1.4, W) * (.75 + .25 * nz(x / 400, y / 400, 2)), g = (nz(x / 5, y / 5, 1) - .5) * 10;
    for (let q = 0; q < 3; q++) o[q] = BASE[q] * (1 - lit) + 235 * (fld[q].at(x, y) / (W + 1e-4)) * lit * .8 + g;
  });
  const ang = coarse(b, 40, (x, y) => nz(x / 900, y / 900, 3) * Math.PI * 5), ca = coarse(b, 40, (x, y) => Math.cos(ang.at(x, y))), sa = coarse(b, 40, (x, y) => Math.sin(ang.at(x, y)));
  let d1 = '', d2 = '';
  for (let i = 0; i < w * h / 9000; i++) {
    let x = b.x0 + rnd() * w, y = b.y0 + rnd() * h, d = `M${x.toFixed(0)} ${y.toFixed(0)}`;
    for (let k = 0; k < 34; k++) { const cx = ca.at(x, y), sy = sa.at(x, y), n = Math.hypot(cx, sy) || 1; x += 16 * cx / n; y += 16 * sy / n; d += `L${x.toFixed(0)} ${y.toFixed(0)}`; }
    if (rnd() < .8) d1 += d; else d2 += d;
  }
  return [img, `<path d="${d1}" fill="none" stroke="#fff" stroke-opacity=".08" stroke-width="1.3" stroke-linejoin="round"/><path d="${d2}" fill="none" stroke="#fff" stroke-opacity=".2" stroke-width="1.6" stroke-linejoin="round"/>`];
}
/* Circuit board: each scene is a chip with gold pads; buses of copper traces run under green
   solder mask with vias, small parts with silkscreen names, and mounting holes at the corners. */
function artCircuit(b, rnd) {
  const nz = makeNoise(rnd), w = b.x1 - b.x0, h = b.y1 - b.y0, BASE = hexRGB('#0f4733'), POUR = hexRGB('#176047');
  const img = paintRaster(b, 260000, (x, y, i, j, o) => {
    const p = smooth(.6, .61, nz(x / 380 + 3, y / 380 - 2, 2)), v = .92 + .12 * nz(x / 600, y / 600, 2), sheen = 1 + .1 * Math.exp(-(((x - b.x0) / w - (y - b.y0) / h * .6 - .35) ** 2) / .02);
    for (let q = 0; q < 3; q++) o[q] = (BASE[q] * (1 - p) + POUR[q] * p) * v * sheen;
  });
  const G = 20, sn = v => Math.round(v / G) * G, DIRS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  /* offset a polyline sideways, keeping 45° corners mitred */
  const offset = (P, off) => P.map((p, k) => {
    const a = P[Math.max(0, k - 1)], c = P[Math.min(P.length - 1, k + 1)], d1 = k ? [p[0] - a[0], p[1] - a[1]] : [c[0] - p[0], c[1] - p[1]], d2 = k < P.length - 1 ? [c[0] - p[0], c[1] - p[1]] : d1;
    const n = d => { const l = Math.hypot(d[0], d[1]) || 1; return [-d[1] / l, d[0] / l]; }, n1 = n(d1), n2 = n(d2), dot = n1[0] * n2[0] + n1[1] * n2[1];
    return [p[0] + (n1[0] + n2[0]) / (1 + dot) * off, p[1] + (n1[1] + n2[1]) / (1 + dot) * off];
  });
  const pl = P => 'M' + P.map(p => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L');
  let traces = '', vias = [], pads = '', silk = '';
  const via = (p, big) => vias.push(`<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${big ? 8 : 6}" fill="#cfa548"/><circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${big ? 3.4 : 2.6}" fill="#06231a"/>`);
  /* chips: pads along each card's left and right edges; some pins run out to a via */
  for (const s of deck.scenes) for (const side of [0, 1]) for (let k = 0; k < 5; k++) {
    const y = s.y + 24 + k * 22, x = side ? s.x + CW : s.x - 12; pads += `<rect x="${x}" y="${y - 4}" width="12" height="8" rx="1.5" fill="#d9b25a"/>`;
    if (rnd() < .55) { const sg = side ? 1 : -1, x1 = side ? x + 12 : x, run = 20 + Math.floor(rnd() * 4) * 20, dv = (rnd() < .5 ? -1 : 1) * (20 + Math.floor(rnd() * 3) * 20), P = [[x1, y], [x1 + sg * run, y], [x1 + sg * (run + Math.abs(dv)), y + dv], [x1 + sg * (run + Math.abs(dv) + 40 + rnd() * 80), y + dv]]; traces += pl(P); via(P[3]); }
  }
  /* buses */
  for (let n = 0; n < w * h / 70000; n++) {
    let p = [sn(b.x0 + rnd() * w), sn(b.y0 + rnd() * h)], di = rnd() < .7 ? Math.floor(rnd() * 4) * 2 : Math.floor(rnd() * 8);
    const P = [p.slice()], segs = 2 + Math.floor(rnd() * 4);
    for (let k = 0; k < segs; k++) { const len = (2 + Math.floor(rnd() * 9)) * G, [dx, dy] = DIRS[di]; p = [p[0] + dx * len, p[1] + dy * len]; P.push(p.slice()); di = (di + (rnd() < .5 ? 1 : 7)) % 8; }
    const cnt = 1 + Math.floor(rnd() * 5), wide = rnd() < .15;
    for (let k = 0; k < cnt; k++) { const Q = offset(P, (k - (cnt - 1) / 2) * (wide ? 22 : 13)); traces += wide ? '' : pl(Q); if (wide) pads += `<path d="${pl(Q)}" fill="none" stroke="#2f8a5f" stroke-opacity=".7" stroke-width="12" stroke-linejoin="round"/>`; via(Q[0], wide); via(Q[Q.length - 1], wide); }
  }
  /* small parts with silkscreen outlines and reference names */
  let ref = { R: 1, C: 1, D: 1 };
  for (let n = 0; n < w * h / 160000; n++) {
    const x = sn(b.x0 + 140 + rnd() * (w - 280)), y = sn(b.y0 + 140 + rnd() * (h - 280)); if (nearCard(x, y, 50, 40)) continue;
    const t = 'RCD'[Math.floor(rnd() * 3)], vert = rnd() < .5, a = vert ? `rotate(90 ${x} ${y})` : '';
    silk += `<g transform="${a}"><rect x="${x - 22}" y="${y - 11}" width="44" height="22" rx="3" fill="none" stroke="#f2f7f3" stroke-opacity=".7" stroke-width="1.6"/><rect x="${x - 19}" y="${y - 7}" width="12" height="14" rx="1.5" fill="#d9b25a"/><rect x="${x + 7}" y="${y - 7}" width="12" height="14" rx="1.5" fill="#d9b25a"/></g><text x="${x}" y="${vert ? y - 32 : y - 18}" text-anchor="middle" font-family="ui-monospace,Menlo,monospace" font-size="13" fill="#f2f7f3" fill-opacity=".75">${t}${ref[t]++}</text>`;
  }
  for (const [x, y] of [[b.x0 + 190, b.y0 + 190], [b.x1 - 190, b.y0 + 190], [b.x0 + 190, b.y1 - 190], [b.x1 - 190, b.y1 - 190]]) silk += `<circle cx="${x}" cy="${y}" r="40" fill="#cfa548"/><circle cx="${x}" cy="${y}" r="25" fill="${'#03130c'}"/><circle cx="${x}" cy="${y}" r="52" fill="none" stroke="#f2f7f3" stroke-opacity=".5" stroke-width="1.5"/>`;
  silk += `<rect x="${b.x0 + 110}" y="${b.y0 + 110}" width="${w - 220}" height="${h - 220}" rx="40" fill="none" stroke="#f2f7f3" stroke-opacity=".35" stroke-width="2"/>`;
  return [img, `<path d="${traces}" fill="none" stroke="#3a9a6a" stroke-opacity=".75" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>${pads}${vias.join('')}${silk}`];
}
/* Watercolour: each side quest a wash of its colour on textured paper, darker where the paint
   pooled at the edges; the trunk a cool grey-blue wash; a few splashes. */
function artWatercolour(b, rnd) {
  const nz = makeNoise(rnd), a = A || reA(), w = b.x1 - b.x0, h = b.y1 - b.y0, PAPER = hexRGB('#f7f2e7'), s2 = 2 * 150 * 150;
  const groups = [{ col: '#6b8fb8', ids: a.T.map(s => s.id) }]; const seen = new Set();
  for (const q of a.quest.values()) { const k = q.steps[0]?.id; if (!k || seen.has(k)) continue; seen.add(k); groups.push({ col: q.color, ids: q.steps.map(s => s.id) }); }
  const washes = groups.map((g, gi) => {
    const pts = g.ids.map(S).filter(Boolean).map(s => [s.x + CW / 2, s.y + CH / 2]);
    for (let k = 0, n = pts.length; k < n - 1 && gi === 0; k++) for (const u of [.33, .66]) pts.push([pts[k][0] + (pts[k + 1][0] - pts[k][0]) * u, pts[k][1] + (pts[k + 1][1] - pts[k][1]) * u]);
    return { c: hexRGB(g.col), f: coarse(b, 24, (x, y) => { let v = 0; for (const [px, py] of pts) { const d2 = ((x - px) * .72) ** 2 + (y - py) ** 2; if (d2 < 6 * s2) v += Math.exp(-d2 / s2); } return v; }), k: gi * 13.7, strength: gi ? .5 : .32 };
  });
  const img = paintRaster(b, 450000, (x, y, i, j, o) => {
    const fib = nz(x / 3, y / 30, 1) * .5 + nz(x / 30, y / 3, 1) * .5, tex = .965 + .05 * nz(x / 14, y / 14, 2) + .02 * fib;
    o[0] = PAPER[0] * tex; o[1] = PAPER[1] * tex; o[2] = PAPER[2] * tex;
    for (const W of washes) {
      const m = W.f.at(x, y) + .5 * (nz(x / 170 + W.k, y / 170 - W.k, 4) - .5); if (m < .38) continue;
      const edge = Math.exp(-(m - .38) * 9), gran = .8 + .4 * nz(x / 8 + W.k, y / 8, 2), al = clamp((.28 + .55 * edge) * gran * W.strength * 1.6, 0, .85) * smooth(.38, .4, m);
      for (let q = 0; q < 3; q++) o[q] *= 1 - al * (1 - W.c[q] / 255);
    }
  });
  let spl = '';
  for (const W of washes.slice(1)) for (let n = 0; n < 7; n++) { const x = b.x0 + rnd() * w, y = b.y0 + rnd() * h, m = W.f.at(x, y); if (m < .05 || m > .3 || nearCard(x, y)) continue; for (let k = 0; k < 4; k++) spl += `<circle cx="${(x + (rnd() - .5) * 60).toFixed(0)}" cy="${(y + (rnd() - .5) * 60).toFixed(0)}" r="${(2 + rnd() * 7).toFixed(1)}" fill="rgb(${W.c})" fill-opacity="${(.25 + rnd() * .3).toFixed(2)}"/>`; }
  return [img, `${spl}`];
}
/* Each side quest's region, named in big letters on the side away from the trunk, drawn to suit the
   style: a soft tint (quiet styles), a dashed border (islands), a hand-coloured border band (old
   map), a silkscreen outline (circuit), or just the name where the picture already colours it. */
function questRegions(silk) {
  const a = A || reA(), seen = new Set(), ty = a.T.length ? a.T.reduce((t, s) => t + s.y, 0) / a.T.length : 0, out = [];
  for (const q of a.quest.values()) {
    const k = q.steps[0]?.id; if (!k || seen.has(k)) continue; seen.add(k);
    const xs = q.steps.map(s => s.x), ys = q.steps.map(s => s.y), x0 = Math.min(...xs) - 26, x1 = Math.max(...xs) + CW + 26, y0 = Math.min(...ys) - 44, y1 = Math.max(...ys) + CH + 74, below = (y0 + y1) / 2 > ty + 1;
    /* The name fits its own region, so neighbouring regions' names never run into each other. */
    const name = silk ? `J${out.length + 1} ${q.name}` : q.name, fs = clamp((x1 - x0 - 16) / (name.length * (silk ? .78 : .86)), 15, 40);
    const sub = (q.kind === 'alt' ? `Detail path · instead of ${q.skipped.map(slideNum).join(', ') || '—'}` : `Stub · back at ${q.rejoin ? slideNum(q.rejoin) : 'the end'}`) + ` · ${fmtM(questCost(q).add, true)}`, fs2 = clamp(fs * .52, 15, 20);
    const ly = below ? y1 + 16 + fs : y0 - 16, ly2 = below ? ly + 10 + fs2 : ly - fs - 8;
    out.push({ q, x0, x1, y0, y1, name, fs, tx: (x0 + x1) / 2, ly, sub, fs2, ly2, top: Math.min(ly - fs, ly2 - fs2), bot: Math.max(ly, ly2) + 4 });
  }
  return out;
}
function regionsSVG(L) {
  let defs = '', body = '', n = 0;
  const FONT = { ink: "Georgia,'Times New Roman',serif", wash: "Georgia,'Times New Roman',serif", silk: 'ui-monospace,SFMono-Regular,Menlo,monospace' }[L.region] || 'var(--font)';
  for (const { q, x0, x1, y0, y1, name, fs, tx, ly: ty2, sub, fs2, ly2 } of questRegions(L.region === 'silk')) {
    const id = `rg${n++}`, R = L.region;
    body += `<text x="${tx}" y="${ly2}" font-size="${fs2.toFixed(1)}" text-anchor="middle" style="font-family:${FONT};font-weight:600;letter-spacing:.04em" fill="${R === 'ink' ? L.ink : R === 'wash' ? `color-mix(in srgb,${q.color} 70%,#000)` : R === 'silk' || R === 'sea' ? '#f8fafc' : q.color}" ${R === 'sea' || R === 'glow' ? `stroke="#06182a" stroke-opacity=".75" stroke-width="${(fs2 / 4).toFixed(1)}" paint-order="stroke" stroke-linejoin="round"` : ''} opacity=".92">${esc(sub)}</text>`;
    const text = (fill, extra = '', css = '') => `<text class="rl" x="${tx}" y="${ty2}" font-size="${fs.toFixed(1)}" text-anchor="middle" style="font-family:${FONT};${css}" fill="${fill}" ${extra}>${esc(name)}</text>`;
    if (R === 'tint') {
      defs += `<radialGradient id="${id}"><stop offset="0" stop-color="${q.color}" stop-opacity="${L.dark ? .3 : .22}"/><stop offset=".7" stop-color="${q.color}" stop-opacity="${L.dark ? .14 : .1}"/><stop offset="1" stop-color="${q.color}" stop-opacity="0"/></radialGradient>`;
      body += `<rect x="${x0 - 30}" y="${y0 - 30}" width="${x1 - x0 + 60}" height="${y1 - y0 + 60}" rx="110" fill="url(#${id})"/>
        <rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" rx="56" fill="none" stroke="${q.color}" stroke-opacity=".45" stroke-width="3" stroke-dasharray="2 12" stroke-linecap="round"/>` + text(q.color, `opacity="${L.dark ? .75 : .85}"`);
    } else if (R === 'sea') body += `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" rx="56" fill="none" stroke="#06182a" stroke-opacity=".35" stroke-width="7"/><rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" rx="56" fill="none" stroke="${q.color}" stroke-width="3.5" stroke-dasharray="2 11" stroke-linecap="round"/>` + text('#fff', `stroke="#0b2540" stroke-opacity=".7" stroke-width="${(fs / 5).toFixed(1)}" paint-order="stroke" stroke-linejoin="round"`);
    else if (R === 'ink') body += `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" rx="48" fill="none" stroke="${q.color}" stroke-opacity=".3" stroke-width="16"/><rect x="${x0 - 7}" y="${y0 - 7}" width="${x1 - x0 + 14}" height="${y1 - y0 + 14}" rx="54" fill="none" stroke="#4a3420" stroke-opacity=".7" stroke-width="1.8" stroke-dasharray="10 5 2 5"/>` + text(L.ink, `font-style="italic" stroke="#efe0b8" stroke-width="${(fs / 4).toFixed(1)}" paint-order="stroke" stroke-linejoin="round"`);
    else if (R === 'silk') { const c = 18, br = (x, y, dx, dy) => `M${x + dx * c} ${y}H${x}V${y + dy * c}`; body += `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" rx="6" fill="none" stroke="#f2f7f3" stroke-opacity=".45" stroke-width="1.6"/><path d="${br(x0 - 8, y0 - 8, 1, 1)}${br(x1 + 8, y0 - 8, -1, 1)}${br(x0 - 8, y1 + 8, 1, -1)}${br(x1 + 8, y1 + 8, -1, -1)}" fill="none" stroke="#f2f7f3" stroke-width="2.4"/>` + text('#f2f7f3', 'opacity=".9"'); }
    else if (R === 'wash') body += text(`color-mix(in srgb,${q.color} 75%,#000)`, 'font-style="italic" opacity=".9"', 'text-transform:none;letter-spacing:.04em');
    else body += text(q.color, `stroke="#000" stroke-opacity=".55" stroke-width="${(fs / 5).toFixed(1)}" paint-order="stroke" stroke-linejoin="round"`);
  }
  return `<defs>${defs}</defs>${body}`;
}
const ART = { islands: artIslands, oldmap: artOldMap, nebula: artNebula, circuit: artCircuit, watercolour: artWatercolour, silk: artSilk };
let bgCache = { key: '', html: '' };
function backdropHTML() {
  const style = bgStyle(); if (style === 'off') return '';
  const a = A || reA(), b = mapBounds(), L = bgLook(style), w = b.x1 - b.x0, h = b.y1 - b.y0;
  const key = [style, deck.theme, deck.id, deck.mapimg?.length || 0, deck.scenes.map(s => `${s.x},${s.y},${s.next},${s.detours.map(d => d.to + d.kind).join('+')}`).join(';'), [...a.quest.values()].map(q => q.name + q.color + questCost(q).add).join()].join('|');
  if (bgCache.key === key) return bgCache.html;
  const rnd = seeded(deck.seed || deck.id || deck.title); let art = '', img = '';
  bgAvoid = questRegions(true).map(r => ({ x0: r.tx - Math.max(r.name.length * r.fs, r.sub.length * r.fs2 * 1.1) * .46, x1: r.tx + Math.max(r.name.length * r.fs, r.sub.length * r.fs2 * 1.1) * .46, y0: r.top - r.fs * .1, y1: r.bot }));
  if (ART[style]) [img, art] = ART[style](b, rnd);
  else if (style === 'contours') art = contourPaths(b, rnd);
  else if (style === 'blueprint') art = `<defs><pattern id="bpm" width="40" height="40" patternUnits="userSpaceOnUse" x="${b.x0}" y="${b.y0}"><path d="M40 0H0V40" fill="none" stroke="currentColor" stroke-opacity=".09" stroke-width="1.5"/></pattern><pattern id="bpM" width="200" height="200" patternUnits="userSpaceOnUse" x="${b.x0}" y="${b.y0}"><path d="M200 0H0V200" fill="none" stroke="currentColor" stroke-opacity=".22" stroke-width="2.5"/></pattern></defs><rect x="${b.x0}" y="${b.y0}" width="${w}" height="${h}" fill="url(#bpm)"/><rect x="${b.x0}" y="${b.y0}" width="${w}" height="${h}" fill="url(#bpM)"/><rect x="${b.x0 + 120}" y="${b.y0 + 120}" width="${w - 240}" height="${h - 240}" fill="none" stroke="currentColor" stroke-opacity=".35" stroke-width="3"/>`;
  else if (style === 'image' && deck.mapimg) img = `<img src="${deck.mapimg}" alt="">`;
  const html = `<div class="mapbg bg-${style}" style="left:${b.x0}px;top:${b.y0}px;width:${w}px;height:${h}px;background:radial-gradient(ellipse at 50% 45%,color-mix(in srgb,${L.base} 88%,${L.dark ? '#fff' : '#000'}),${L.base} 70%);color:${L.ink};--o:${L.outer}">${img}<svg viewBox="${b.x0} ${b.y0} ${w} ${h}" width="${w}" height="${h}">${art}${regionsSVG(L)}</svg><div class="fade"></div></div>`;
  bgCache = { key, html };
  return html;
}
/* The backdrop is redrawn only when it changes, and not while a card is being dragged. */
let bgFrozen = false;
function syncBackdrop() {
  const on = (bgStyle()) !== 'off', L = bgLook();
  mapEl.classList.toggle('bg-on', on); mapEl.classList.toggle('bgdark', on && L.dark); mapEl.style.background = on ? L.outer : '';
  if (bgFrozen) return;
  const html = backdropHTML(), el = $('#mbg'); if (el.dataset.key !== bgCache.key || !on) { el.innerHTML = html; el.dataset.key = on ? bgCache.key : ''; }
}
function moveCardLive(s) {
  const mc = $('#mcontent'), el = mc.querySelector(`[data-card="${s.id}"]`); if (!el) { renderMap(); return; }
  el.style.left = s.x + 'px'; el.style.top = s.y + 'px';
  mc.querySelectorAll(':scope > .medges, :scope > .mlabel').forEach(x => x.remove()); mc.insertAdjacentHTML('afterbegin', mapEdgesSVG());
}
function renderMap() {
  reA();
  syncBackdrop();
  $('#mcontent').innerHTML = mapEdgesSVG() + deck.scenes.map(s => cardHTML(s)).join('');
  lastMk = 0; applyMapT();
}
/* While the map is being moved it is treated as one picture (moved and scaled by the graphics
   card); a moment after it stops, it is drawn sharp again. */
let movingT = 0;
function markMoving(el) { if (!el) return; el.classList.add('moving'); clearTimeout(el._mv); el._mv = setTimeout(() => el.classList.remove('moving'), 180); }
/* The few things that stay the same size on screen whatever the zoom get the factor directly, and
   only when the zoom changes: setting it on the whole map would restyle every card's slide. */
let lastMk = 0;
function setCounterScale(root, sel, name, v, force) { root?.querySelectorAll(sel).forEach(e => e.style.setProperty(name, v)); }
function applyMapT() {
  if (bgStyle() !== 'off' && mapEl.clientWidth) {
    /* The side panels float over the map, so the world's edge may slide under them: the clamp
       allows that much slack, and Fit can centre the scenes between the panels. */
    const b0 = mapBounds(), k0 = st.mt.k, l = innerWidth > 1100 ? 290 : 0, r = innerWidth > 820 ? 344 : 0;
    const b = { x0: b0.x0 - l / k0, x1: b0.x1 + r / k0, y0: b0.y0 - 70 / k0, y1: b0.y1 + 90 / k0 };
    st.mt = clampCam(st.mt, mapEl.clientWidth, mapEl.clientHeight, b, fitK(b0, Math.max(300, mapEl.clientWidth - l - r), mapEl.clientHeight) * .8, 2.5);
  }
  $('#mworld').style.transform = `translate(${st.mt.x}px,${st.mt.y}px) scale(${st.mt.k})`; markMoving(mapEl);
  if (st.mt.k !== lastMk) { lastMk = st.mt.k; setCounterScale($('#mcontent'), '.cadd', '--mk', 1 / st.mt.k); zoomLabel(); }
}
function applyEdT() { const h = $('#edhost'); if (h) h.style.transform = `translate(${st.ez.x}px,${st.ez.y}px) scale(${st.ez.k})`; zoomLabel(); }
function zoomLabel() { const z = $('#zlbl'); if (z) z.textContent = Math.round((st.view === 'scene' ? st.ez.k : st.mt.k) * 100) + '%'; }
function fitMap() {
  const r = $('#map').getBoundingClientRect(), l = innerWidth > 1100 ? 290 : 20, rr = innerWidth > 820 ? 344 : 20;
  const xs = deck.scenes.map(s => s.x), ys = deck.scenes.map(s => s.y);
  const x0 = Math.min(...xs) - 40, y0 = Math.min(...ys) - 60, x1 = Math.max(...xs) + CW + 40, y1 = Math.max(...ys) + CH + 70;
  const aw = r.width - l - rr, ah = r.height - 160;
  const k = Math.min(1.1, aw / (x1 - x0), ah / (y1 - y0));
  st.mt = { k, x: l + (aw - (x1 - x0) * k) / 2 - x0 * k, y: 80 + (ah - (y1 - y0) * k) / 2 - y0 * k };
  renderMap();
}
/* Tidy: the trunk in one line; each side quest in a lane below or above, starting under the
   scene it leaves from. Lanes alternate below/above and never overlap. */
function autoLayout() {
  reA();
  const GAP = 330, LANE = 250, T = A.T;
  T.forEach((s, i) => { s.x = i * GAP; s.y = 0; });
  const lanes = new Map(), placed = new Set(T.map(s => s.id));
  for (const b of T) for (const d of b.detours) {
    const info = A.quest.get(d.to); if (!info || placed.has(d.to)) continue;
    const steps = info.steps.filter(x => !placed.has(x.id)); if (!steps.length) continue;
    const nb = info.kind === 'alt' ? S(b.next) : null, x0 = nb ? nb.x + 20 : b.x + 40, x1 = x0 + steps.length * 290;
    let lane = 1;
    for (;; lane++) { const key = lane % 2 ? Math.ceil(lane / 2) : -lane / 2, used = lanes.get(key) || []; if (!used.some(([a, c]) => a < x1 + 20 && c > x0 - 20)) { used.push([x0, x1]); lanes.set(key, used); lane = key; break; } }
    steps.forEach((x, j) => { x.x = x0 + j * 290; x.y = lane * LANE; placed.add(x.id); });
  }
  let stray = 0; for (const s of deck.scenes) if (!placed.has(s.id)) { s.x = stray++ * 290; s.y = -LANE * 2.2; }
}

