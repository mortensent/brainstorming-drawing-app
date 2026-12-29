/* ------------------------------------------------------------------ four slides to drive, and ink that fades
   Both devices draw the slides themselves. Only what changed is sent: which slide, the current, the pen. */
const X = (x, y, s, size, o = '') => `<text x="${x}" y="${y}" font-size="${size}" fill="#eef2ff" ${o}>${s}</text>`, MUTED = 'fill="#9aa6c7"';
const heat = (i, t) => 35 + i * i * .672 * (1 - Math.exp(-t / 7));
function curveSlide(amps) {
  const x = t => 180 + t / 30 * 1240, y = v => 760 - (v - 20) / 200 * 500, end = heat(amps, 30), hot = end >= 120, col = hot ? '#fb7185' : '#2dd4bf'; let d = '';
  for (let t = 0; t <= 30; t += .5) d += (d ? 'L' : 'M') + x(t).toFixed(1) + ' ' + y(heat(amps, t)).toFixed(1);
  return X(110, 140, 'How hot the motor gets', 62, 'font-weight="700"') + X(110, 200, `${amps} A for half an hour`, 34, MUTED) + [40, 80, 120, 160, 200].map(v => `<path d="M180 ${y(v)}H1420" stroke="${v === 120 ? '#fb7185' : '#ffffff'}" stroke-opacity="${v === 120 ? .8 : .14}" stroke-width="2"${v === 120 ? ' stroke-dasharray="12 9"' : ''}/>` + X(160, y(v) + 10, v + ' °C', 26, MUTED + ' text-anchor="end"')).join('')
    + X(190, y(120) - 14, 'Limit', 26, 'style="fill:#fb7185"') + [0, 10, 20, 30].map(t => X(x(t), 810, t + ' min', 26, MUTED + ' text-anchor="middle"')).join('') + `<path d="${d}" fill="none" stroke="${col}" stroke-width="8" stroke-linejoin="round"/><circle cx="${x(30)}" cy="${y(end)}" r="13" fill="${col}"/>` + X(x(30), y(end) - 32, Math.round(end) + ' °C', 48, `font-weight="700" text-anchor="middle" style="fill:${col}"`);
}
const box = (x, name, note, col) => `<rect x="${x}" y="370" width="360" height="190" rx="22" fill="${col}" fill-opacity=".18" stroke="${col}" stroke-width="4"/>` + X(x + 180, 462, name, 44, 'font-weight="650" text-anchor="middle"') + X(x + 180, 512, note, 26, MUTED + ' text-anchor="middle"');
const SLIDES = [
  () => X(110, 430, 'Driven from the tablet', 104, 'font-weight="750" letter-spacing="-2"') + X(110, 510, 'Press Next, or swipe across the slide', 42, MUTED),
  v => curveSlide(v),
  () => X(110, 140, 'Draw on this slide', 62, 'font-weight="700"') + X(110, 200, 'The pen on the tablet, or the mouse on the laptop', 34, MUTED) + box(110, 'Tablet', 'Runs the talk', '#818cf8') + box(620, 'Laptop', 'Shows the slides', '#2dd4bf') + box(1130, 'Projector', 'or a Teams call', '#fbbf24') + `<path d="M480 465H610M990 465H1120" stroke="#eef2ff" stroke-width="5"/>` + X(545, 445, 'Bluetooth', 24, MUTED + ' text-anchor="middle"') + X(1055, 445, 'Cable', 24, MUTED + ' text-anchor="middle"'),
  () => X(110, 430, 'That is the last slide', 104, 'font-weight="750" letter-spacing="-2"') + X(110, 510, 'Now measure the link, then try dropping it', 42, MUTED)
];
const slideSVG = (i, v) => `<svg viewBox="0 0 1600 900" font-family="var(--font)" role="img" aria-label="Slide ${i + 1} of ${SLIDES.length}"><rect width="1600" height="900" fill="#0b1020"/>${SLIDES[i](v)}${X(1510, 850, `${i + 1} / ${SLIDES.length}`, 26, MUTED + ' text-anchor="end"')}</svg>`;
let drawn = null;
function drawSlide(i, v) {
  const at = $('#slides'), old = at.lastElementChild; at.insertAdjacentHTML('beforeend', slideSVG(i, v)); const now = at.lastElementChild, dir = drawn == null ? 0 : Math.sign(i - drawn); drawn = i; $$('svg', at).forEach(e => { if (e !== now && e !== old) e.remove(); });
  if (!old) return; if (!dir || matchMedia('(prefers-reduced-motion:reduce)').matches) { old.remove(); return; } const o = { duration: 420, easing: 'cubic-bezier(.65,0,.25,1)' };
  old.animate([{ transform: 'none', opacity: 1 }, { transform: `translateX(${-dir * 30}%)`, opacity: 0 }], o).finished.then(() => old.remove(), () => old.remove()); now.animate([{ transform: `translateX(${dir * 100}%)` }, { transform: 'none' }], o);
}

/* ---- ink: strokes by name, in fractions of the slide. It fades three seconds after the pen lifts. */
const strokes = new Map(); let inkFrame = 0;
function addInk(id, pts, end) { let s = strokes.get(id); if (!s) strokes.set(id, s = { pts: [], end: 0 }); s.pts.push(...pts); s.last = performance.now(); if (end) s.end = s.last; inkFrame ||= requestAnimationFrame(drawInk); }
function drawInk() {
  inkFrame = 0; const c = $('#ink'), r = c.getBoundingClientRect(), k = devicePixelRatio || 1, g = c.getContext('2d'), now = performance.now(); c.width = r.width * k; c.height = r.height * k; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#ff3b4f'; g.lineWidth = Math.max(2, c.width / 260);
  for (const [id, s] of strokes) { const t = now - (s.end || s.last + 4000); if (t > 4000) { strokes.delete(id); continue; } g.globalAlpha = Math.min(1, Math.max(0, 4 - t / 1000)); g.beginPath(); s.pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x * c.width, y * c.height)); if (s.pts.length === 1) g.lineTo(s.pts[0][0] * c.width + .1, s.pts[0][1] * c.height); g.stroke(); }
  if (strokes.size) inkFrame = requestAnimationFrame(drawInk);
}
