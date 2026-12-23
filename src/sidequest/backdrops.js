/* ------------------------------------------------------------------ the map's backdrop
   One picture behind the whole map, so the talk reads as a place. Every style is drawn from the
   deck itself: where the scenes are, how the path runs and which side quests leave it. The same
   deck always gives the same picture, so nothing extra is stored. The art is in backdrop-art.js
   and the small movements on top of it in backdrop-motion.js. */
const MPAD = 340;
const BG_GROUPS = [
  ['Places', [['islands', 'Archipelago'], ['oldmap', 'Old map'], ['city', 'Night city'], ['zen', 'Zen garden'], ['koi', 'Koi pond'], ['deep', 'Deep sea'], ['contours', 'Survey map']]],
  ['Engineering', [['circuit', 'Circuit board'], ['blueprint', 'Blueprint'], ['scope', 'Oscilloscope'], ['metro', 'Metro']]],
  ['Quiet', [['nebula', 'Nebula'], ['silk', 'Silk'], ['watercolour', 'Watercolour'], ['plain', 'Plain'], ['off', 'Off']]],
  ['Oddballs', [['quest', '8-bit quest'], ['knit', 'Knitted'], ['crops', 'Crop circles'], ['cells', 'Microscope'], ['pizza', 'Pizza']]],
];
const BGS = BG_GROUPS.flatMap(g => g[1]);
const BG_RENAMED = { terrain: 'islands', paper: 'oldmap', stars: 'nebula' };
const bgStyle = () => deck.mapbg || 'islands';
/* Survey map and Plain follow the slide theme: ground, edge, ink. */
const GROUND = { midnight: ['#151d38', '#070a16', '#c7d2fe'], paper: ['#efe7d6', '#d6c9ae', '#6b5a3e'], ocean: ['#0b3a4f', '#03161f', '#a5f3fc'], ember: ['#2a1c14', '#0c0806', '#fed7aa'], mono: ['#f3f5f8', '#d5dbe4', '#334155'], slate: ['#232a34', '#0f1319', '#cbd5e1'], forest: ['#13281f', '#060f0b', '#bbf7d0'], sand: ['#efe5d3', '#d3c3a6', '#6b4f2f'], blueprint: ['#0d3a72', '#061d3c', '#dbeafe'], contrast: ['#0a0a0a', '#000000', '#ffffff'], clean: ['#f4f6f9', '#d8dee7', '#33415c'] };
/* base: ground colour. outer: what it fades to. ink: text. region: how side quests are marked.
   road, roadUnder: the main path, drawn as part of the picture. */
const BG_LOOKS = {
  islands: { base: '#1d6f8f', outer: '#0b3346', ink: '#f8fafc', region: 'halo', road: '#fff7e0', roadUnder: '#0c3b52', dash: '2 13' },
  oldmap: { base: '#e7d6ac', outer: '#2b1d10', ink: '#4a3420', region: 'ink', road: '#a3341f', roadUnder: '#f0e0b6', dash: '16 11' },
  city: { base: '#0c1220', outer: '#04060c', ink: '#dbe6ff', region: 'glow', road: '#ffc76b', roadUnder: '#3a2c14' },
  zen: { base: '#dcd3c0', outer: '#a79c86', ink: '#4b4538', region: 'soft', road: '#8f3b2e', roadUnder: '#efe8d9', dash: '1 15' },
  koi: { base: '#0f3d40', outer: '#051a1c', ink: '#e6fffb', region: 'glow', road: '#e9dcc0', roadUnder: '#0a2a2c', dash: '20 13' },
  deep: { base: '#04203a', outer: '#010810', ink: '#c9f5ff', region: 'glow', road: '#5ff5e0', roadUnder: '#04303d' },
  circuit: { base: '#0b3a30', outer: '#031511', ink: '#e8f3ec', region: 'silk', road: '#e9c46a', roadUnder: '#0a2c25' },
  scope: { base: '#06140f', outer: '#010504', ink: '#a7f3d0', region: 'trace', road: '#7dffb8', roadUnder: '#0a3d26' },
  metro: { base: '#f3f1ea', outer: '#d9d5c9', ink: '#20242c', region: 'zone', road: '#d92d3a', roadUnder: '#ffffff', wide: 1 },
  nebula: { base: '#070817', outer: '#020309', ink: '#e0e7ff', region: 'glow', road: '#a5b4fc', roadUnder: '#11143a' },
  silk: { base: '#0f1026', outer: '#05060f', ink: '#e0e7ff', region: 'glow', road: '#c7d2fe', roadUnder: '#1b1c44' },
  watercolour: { base: '#f6f1e6', outer: '#d6ccb8', ink: '#3f3a33', region: 'wash', road: '#4b6a92', roadUnder: '#fbf7ee' },
  blueprint: { base: '#134074', outer: '#081f3d', ink: '#dbeafe', region: 'draft', road: '#ffffff', roadUnder: '#134074', dash: '26 9 4 9' },
  quest: { base: '#5a9e4b', outer: '#1b3a2a', ink: '#ffffff', region: 'pixel', road: '#fff2b8', roadUnder: '#6b4a26', dash: '10 12', square: 1 },
  knit: { base: '#24395b', outer: '#101b2e', ink: '#fdf6e7', region: 'halo', road: '#f3e7cf', roadUnder: '#1a2a45', dash: '13 9' },
  crops: { base: '#c79a3e', outer: '#4d3a14', ink: '#fffbe9', region: 'halo', road: '#fff6d2', roadUnder: '#7c5c1f' },
  cells: { base: '#07060f', outer: '#020206', ink: '#e9ddff', region: 'glow', road: '#c4b5fd', roadUnder: '#1b1440' },
  pizza: { base: '#f0b552', outer: '#3b2414', ink: '#fffaf0', region: 'halo', road: '#fff3d6', roadUnder: '#8a3d17', dash: '3 14' },
  image: { base: '#1a1d24', outer: '#06070a', ink: '#ffffff', region: 'halo', road: '#ffffff', roadUnder: '#0b0d12' },
};
function bgLook(style = bgStyle()) {
  let L = BG_LOOKS[style];
  if (!L) { const [base, outer, ink] = GROUND[deck.theme] || GROUND.midnight; L = { base, outer, ink, region: 'tint' }; if (style === 'contours') Object.assign(L, { road: '#e4572e', roadUnder: base, dash: '14 10' }); }
  const [r, g, b] = hexRGB(L.base);
  return { ...L, style, dark: (.3 * r + .59 * g + .11 * b) / 255 < .5 };
}
/* Pickers show the real thing: small pictures made by tools/backdrop-thumbs.cjs. */
const bgSwatch = v => v === 'off' ? 'repeating-linear-gradient(45deg,var(--field-h) 0 6px,var(--field) 6px 12px)' : BG_THUMBS[v] ? `url(${BG_THUMBS[v]}) center/cover` : (L => `radial-gradient(circle at 50% 60%,${L.base},${L.outer})`)(bgLook(v));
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

/* Paint a picture over the bounds, at most ~maxPx pixels; fn(x, y, out) fills out with RGB. */
function paintRaster(b, maxPx, fn, q = .88) {
  const w = b.x1 - b.x0, h = b.y1 - b.y0, s = Math.max(1, Math.sqrt(w * h / (maxPx * bgFine))), cw = Math.ceil(w / s), ch = Math.ceil(h / s), d = new Uint8ClampedArray(cw * ch * 4), o = [0, 0, 0];
  for (let j = 0, k = 0; j < ch; j++) for (let i = 0; i < cw; i++, k += 4) { fn(b.x0 + (i + .5) * s, b.y0 + (j + .5) * s, o); d[k] = o[0]; d[k + 1] = o[1]; d[k + 2] = o[2]; d[k + 3] = 255; }
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; cv.getContext('2d').putImageData(new ImageData(d, cw, ch), 0, 0);
  return `<img src="${cv.toDataURL('image/jpeg', q)}" alt="">`;
}
/* The same with canvas drawing commands, in map coordinates. */
function paintCanvas(b, maxPx, fn, { type = 'image/jpeg', cls = '' } = {}) {
  const w = b.x1 - b.x0, h = b.y1 - b.y0, s = Math.min(1, Math.sqrt(maxPx / (w * h))), cv = document.createElement('canvas'); cv.width = Math.ceil(w * s); cv.height = Math.ceil(h * s);
  const c = cv.getContext('2d'); c.scale(s, s); c.translate(-b.x0, -b.y0); fn(c, s);
  return `<img class="${cls}" src="${cv.toDataURL(type, .86)}" alt="">`;
}
/* Nearest and second nearest of a jittered set of points: cells, foam, light on water. */
function worley(rnd, C) {
  const T = Float32Array.from({ length: 2048 }, rnd), jx = (i, j) => T[(i * 73 + j * 151) & 2047], jy = (i, j) => T[(i * 197 + j * 59 + 811) & 2047], o = { a: 0, b: 0, i: 0, j: 0, x: 0, y: 0 };
  return (x, y) => { x /= C; y /= C; const I = Math.floor(x), J = Math.floor(y); let a = 9, b = 9; for (let j = J - 1; j <= J + 1; j++) for (let i = I - 1; i <= I + 1; i++) { const X = i + .12 + .76 * jx(i, j) - x, Y = j + .12 + .76 * jy(i, j) - y, d = X * X + Y * Y; if (d < a) { b = a; a = d; o.i = i; o.j = j; o.x = -X * C; o.y = -Y * C; } else if (d < b) b = d; } o.a = Math.sqrt(a) * C; o.b = Math.sqrt(b) * C; return o; };
}
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const rgb = c => `rgb(${c.map(v => Math.round(v))})`;
const f0 = v => v.toFixed(0), f1 = v => v.toFixed(1);
/* What every style draws from: the scenes, the path as points, and the side quests' regions. */
function bgScene(b, rnd) {
  const a = A || reA(), cards = deck.scenes.map(s => ({ x: s.x, y: s.y, cx: s.x + CW / 2, cy: s.y + CH / 2, q: a.quest.get(s.id), trunk: a.tIdx.has(s.id) }));
  const run = (s, t) => { const c = curve(s, t).c, out = []; for (let i = 0; i <= 18; i++) { const u = i / 18, v = 1 - u; out.push([v * v * v * c[0].x + 3 * v * v * u * c[1].x + 3 * v * u * u * c[2].x + u * u * u * c[3].x, v * v * v * c[0].y + 3 * v * v * u * c[1].y + 3 * v * u * u * c[2].y + u * u * u * c[3].y]); } return out; };
  const legs = [], road = [];
  a.T.forEach((s, i) => { const n = a.T[i + 1]; if (n) { const p = run(s, n); legs.push(p); road.push([s.x + CW / 2, s.y + CH / 2], ...p); } else road.push([s.x + CW / 2, s.y + CH / 2]); });
  const branches = deck.scenes.flatMap(s => [...(a.quest.has(s.id) && s.next ? [s.next] : []), ...pathsOut(s).map(d => d.to)].map(S).filter(Boolean).map(t => ({ p: run(s, t), q: a.quest.get(t.id) || a.quest.get(s.id) })));
  const regions = questRegions(), blocks = [...cards.map(c => ({ x0: c.x, y0: c.y, x1: c.x + CW, y1: c.y + CH + 34 })), ...regions];
  const near = (x, y, m = 24) => blocks.some(r => x > r.x0 - m && x < r.x1 + m && y > r.y0 - m && y < r.y1 + m);
  /* distance to the nearest card, and to the road */
  const card = (x, y) => { let m = 1e9; for (const c of cards) { const dx = Math.max(Math.abs(x - c.cx) - CW / 2 + 14, 0), dy = Math.max(Math.abs(y - c.cy - 10) - CH / 2, 0), d = dx * dx + dy * dy; if (d < m) m = d; } return Math.sqrt(m) - 14; };
  const seg = (pts, x, y) => { let m = 1e9; for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], bx = pts[i][0] - ax, by = pts[i][1] - ay, t = clamp(((x - ax) * bx + (y - ay) * by) / (bx * bx + by * by || 1), 0, 1), d = (x - ax - bx * t) ** 2 + (y - ay - by * t) ** 2; if (d < m) m = d; } return Math.sqrt(m); };
  const roadD = coarse(b, 26, (x, y) => seg(road, x, y));
  /* free spots, spread out */
  const spots = (n, m, gap, pad = 170) => { const out = []; for (let i = 0; i < n * 14 && out.length < n; i++) { const x = b.x0 + pad + rnd() * (b.x1 - b.x0 - 2 * pad), y = b.y0 + pad + rnd() * (b.y1 - b.y0 - 2 * pad); if (!near(x, y, m) && roadD.at(x, y) > m && !out.some(p => (p[0] - x) ** 2 + (p[1] - y) ** 2 < gap * gap)) out.push([x, y]); } return out; };
  return { b, rnd, w: b.x1 - b.x0, h: b.y1 - b.y0, nz: makeNoise(rnd), cards, regions, legs, road, branches, near, card, seg, roadD, spots, colours: trunk => cards.map(c => [c.cx, c.cy, hexRGB(c.q?.color || trunk), c.q ? 1.6 : 1]) };
}
/* Each side quest's plot: its cards, room for their titles, and its name along the bottom edge. */
function questRegions() {
  const a = A || reA(), seen = new Set(), out = [];
  for (const q of a.quest.values()) {
    const k = q.steps[0]?.id; if (!k || seen.has(k)) continue; seen.add(k);
    const xs = q.steps.map(s => s.x), ys = q.steps.map(s => s.y), x0 = Math.min(...xs) - 26, x1 = Math.max(...xs) + CW + 26, y0 = Math.min(...ys) - 24, y1 = Math.max(...ys) + CH + 76;
    const fs = clamp((x1 - x0 - 30) / (q.name.length * .7), 11, 25), big = clamp((x1 - x0 - 44) / (q.name.length * .7), 11, 34);
    const sub = (q.kind === 'alt' ? `Instead of ${q.skipped.map(slideNum).join(', ') || '—'}` : `Back at ${q.rejoin ? slideNum(q.rejoin) : 'the end'}`) + ` · ${fmtM(questCost(q).add, true)}`;
    out.push({ q, x0, x1, y0, y1, name: q.name, fs, big, sub, tx: (x0 + x1) / 2, ty: (y0 + y1) / 2, top: y0, bot: y1 });
  }
  return out;
}
const RFONT = { ink: "Georgia,'Times New Roman',serif", wash: "Georgia,'Times New Roman',serif", soft: "Georgia,'Times New Roman',serif", silk: 'ui-monospace,Menlo,monospace', trace: 'ui-monospace,Menlo,monospace', draft: 'ui-monospace,Menlo,monospace', pixel: 'ui-monospace,Menlo,monospace' };
/* A folded side quest shows its name in the middle of its plot. Open, the name sits under its cards. */
function regionsSVG(L, fold) {
  let defs = '', body = '', n = 0; const R = L.region, font = RFONT[R] || 'var(--font)', serif = /Georgia/.test(font);
  for (const g of questRegions()) {
    const { q, x0, x1, y0, y1, tx, ty } = g, closed = fold && folded(q.steps[0].id), id = `rg${n++}`, w = x1 - x0, h = y1 - y0, c = q.color, inkC = L.dark ? L.ink : `color-mix(in srgb,${c} 62%,${L.ink})`;
    const box = (rx, extra) => `<rect x="${x0}" y="${y0}" width="${w}" height="${h}" rx="${rx}" fill="none" ${extra}/>`;
    if (R === 'tint' || R === 'soft') { defs += `<radialGradient id="${id}"><stop offset="0" stop-color="${c}" stop-opacity="${L.dark ? .26 : .2}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`; body += `<rect x="${x0 - 30}" y="${y0 - 30}" width="${w + 60}" height="${h + 60}" rx="90" fill="url(#${id})"/>` + (R === 'tint' ? box(30, `stroke="${c}" stroke-opacity=".5" stroke-width="2.5" stroke-dasharray="2 10" stroke-linecap="round"`) : ''); }
    else if (R === 'glow') body += box(34, `stroke="${c}" stroke-opacity=".16" stroke-width="12"`) + box(34, `stroke="${c}" stroke-opacity=".75" stroke-width="2"`);
    else if (R === 'halo') body += `<rect x="${x0}" y="${y0}" width="${w}" height="${h}" rx="30" fill="#000" fill-opacity=".14"/>` + box(30, `stroke="${c}" stroke-width="4"`) + box(30, 'stroke="#fff" stroke-opacity=".55" stroke-width="1.5"');
    else if (R === 'ink') body += box(20, `stroke="${c}" stroke-opacity=".28" stroke-width="13"`) + `<rect x="${x0 - 6}" y="${y0 - 6}" width="${w + 12}" height="${h + 12}" rx="24" fill="none" stroke="#4a3420" stroke-opacity=".75" stroke-width="1.6" stroke-dasharray="9 5 2 5"/>`;
    else if (R === 'silk' || R === 'draft' || R === 'trace') { const d = 20, br = (x, y, dx, dy) => `M${x + dx * d} ${y}H${x}V${y + dy * d}`, col = R === 'silk' ? '#e8f3ec' : R === 'draft' ? '#ffffff' : c; body += box(3, `stroke="${col}" stroke-opacity=".32" stroke-width="1.4"${R === 'draft' ? ' stroke-dasharray="7 6"' : ''}`) + `<path d="${br(x0 - 7, y0 - 7, 1, 1)}${br(x1 + 7, y0 - 7, -1, 1)}${br(x0 - 7, y1 + 7, 1, -1)}${br(x1 + 7, y1 + 7, -1, -1)}" fill="none" stroke="${R === 'silk' ? c : col}" stroke-width="2.6"/>`; }
    else if (R === 'zone') body += `<rect x="${x0}" y="${y0}" width="${w}" height="${h}" rx="26" fill="#fff" fill-opacity=".9"/><rect x="${x0}" y="${y0}" width="${w}" height="${h}" rx="26" fill="${c}" fill-opacity=".16" stroke="#fff" stroke-width="3"/>`;
    else if (R === 'pixel') body += `<rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="#1a1c2c" fill-opacity=".3"/><rect x="${x0 + 4}" y="${y0 + 4}" width="${w - 8}" height="${h - 8}" fill="none" stroke="${c}" stroke-width="8"/><rect x="${x0 - 2}" y="${y0 - 2}" width="${w + 4}" height="${h + 4}" fill="none" stroke="#1a1c2c" stroke-width="4"/>`;
    const halo = R === 'wash' ? '' : `stroke="${L.dark || ['halo', 'pixel'].includes(R) ? '#05070c' : L.base}" stroke-opacity="${L.dark || ['halo', 'pixel'].includes(R) ? .72 : .85}" paint-order="stroke" stroke-linejoin="round"`, fill = ['halo', 'pixel'].includes(R) ? '#fff' : inkC;
    const line = (y, fs, t, o, wt) => `<text x="${tx}" y="${f1(y)}" font-size="${f1(fs)}" text-anchor="middle" style="font-family:${font};font-weight:${wt};letter-spacing:${serif ? '.02em' : '.04em'}${serif ? ';font-style:italic' : ''}" fill="${fill}" ${halo} stroke-width="${f1(fs / 5)}" opacity="${o}">${esc(t)}</text>`;
    body += closed ? line(ty + 2, g.big, g.name, 1, 750) + line(ty + 30, 15, g.sub, .82, 600) : line(y1 - 13, g.fs, g.name, 1, 750);
  }
  return `<defs>${defs}</defs>${body}`;
}
let bgCache = { key: '', html: '', fx: null, region: '' };
let bgDue = false;
function backdropKey() { const style = bgStyle(), a = A || reA(); return [style, deck.theme, deck.id, style === 'oldmap' || !deck.id ? deck.title : '', deck.mapimg?.length || 0, deck.scenes.map(s => `${s.x},${s.y},${s.next},${pathsOut(s).map(d => d.to + d.kind).join('+')}`).join(';'), [...a.quest.values()].map(q => q.name + q.color).join()].join('|'); }
const backdropStale = () => bgCache.key !== backdropKey();
/* Share of the usual pixels to draw. A slow device settles on fewer. */
let bgFine = 1;
function backdropArt() {
  const style = bgStyle(), b = mapBounds(), L = bgLook(style), w = b.x1 - b.x0, h = b.y1 - b.y0, key = backdropKey();
  if (bgCache.key === key) return bgCache;
  const t0 = performance.now(), G = bgScene(b, seeded(deck.seed || deck.id || deck.title)), art = style === 'image' ? { img: deck.mapimg ? `<img src="${deck.mapimg}" alt="">` : '' } : ART[style]?.(G, L) || {};
  bgCache = { key, b, w, h, L, G, fx: art.fx || null, nets: art.nets, over: art.over || '', html: `${art.img || ''}<svg viewBox="${b.x0} ${b.y0} ${w} ${h}" width="${w}" height="${h}">${art.svg || ''}</svg>`, soft: art.soft !== false };
  if (performance.now() - t0 > 900) bgFine = Math.max(.35, bgFine * .6);
  return bgCache;
}
function backdropHTML(fold = false, live = true) {
  if (bgStyle() === 'off') return '';
  const { b, w, h, L, html, soft, over, fx } = backdropArt();
  return `<div class="mapbg bg-${L.style}" style="left:${b.x0}px;top:${b.y0}px;width:${w}px;height:${h}px;background:${L.base};color:${L.ink};--o:${L.outer}">${html}${fx && live ? '<canvas class="mfx" width="1" height="1" aria-hidden="true"></canvas>' : ''}${over ? `<svg class="over" viewBox="${b.x0} ${b.y0} ${w} ${h}" width="${w}" height="${h}">${over}</svg>` : ''}<svg class="rgs" viewBox="${b.x0} ${b.y0} ${w} ${h}" width="${w}" height="${h}">${regionsSVG(L, fold)}</svg>${soft ? '<div class="fade"></div>' : ''}</div>`;
}
const roadVars = (el, L = bgLook()) => { el.style.setProperty('--road', L.road || ''); el.style.setProperty('--road-under', L.roadUnder || 'transparent'); el.style.setProperty('--road-dash', L.dash || 'none'); el.style.setProperty('--road-cap', L.square ? 'butt' : 'round'); el.style.setProperty('--road-w', L.wide ? 11 : 6); el.classList.toggle('roads', !!L.road); };
/* The backdrop is redrawn only when it changes, and not while a card is being dragged. Folding a
   side quest only redraws the names. */
let bgFrozen = false, bgLate = 0;
function syncBackdrop() {
  const on = bgStyle() !== 'off', L = bgLook(), el = $('#mbg');
  mapEl.classList.toggle('bg-on', on); mapEl.classList.toggle('bgdark', on && L.dark); mapEl.style.background = on ? L.outer : ''; roadVars(mapEl, on ? L : {});
  if (bgFrozen) return;
  if (!on) { el.innerHTML = ''; el.dataset.key = ''; return; }
  /* While you edit, the names move at once and the picture catches up when you pause. */
  const same = style => [style, deck.id, deck.theme].join('|'), quick = el.dataset.of === same(bgStyle()) && el.querySelector('.rgs') && !bgDue; clearTimeout(bgLate);
  if (quick && backdropStale()) { el._rg = regionsSVG(L, true); el.querySelector('.rgs').innerHTML = el._rg; bgLate = setTimeout(() => { if (bgFrozen) return; bgDue = true; try { syncBackdrop(); } finally { bgDue = false; } drawMotion(); }, 260); return; }
  el.dataset.of = same(bgStyle());
  const key = backdropArt().key;
  if (el.dataset.key !== key) { el.innerHTML = backdropHTML(true); el.dataset.key = key; el._rg = regionsSVG(L, true); }
  else { const r = regionsSVG(L, true); if (el._rg !== r) { el._rg = r; el.querySelector('.rgs').innerHTML = r; } }
}
