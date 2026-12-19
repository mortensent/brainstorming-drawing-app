/* ------------------------------------------------------------------ shapes */
/* @inline shared/shapes.js */
function clip(n, b, target) {
  const c = ctr(b), dx = target.x - c.x, dy = target.y - c.y;
  if (!dx && !dy) return c;
  const hw = b.w / 2, hh = b.h / 2;
  let t;
  switch (n.shape) {
    case 'ellipse': case 'gear': t = 1 / Math.hypot(dx / hw, dy / hh); break;
    case 'diamond': t = 1 / (Math.abs(dx) / hw + Math.abs(dy) / hh); break;
    default: t = Math.min(dx ? hw / Math.abs(dx) : Infinity, dy ? hh / Math.abs(dy) : Infinity);
  }
  t = Math.min(t, 1);
  return { x: c.x + dx * t, y: c.y + dy * t };
}
function wrap(text, maxW, maxLines, fs = 13) {
  const maxC = Math.max(3, Math.floor(maxW / (fs * 0.57)));
  const words = String(text || '').split(/\s+/).filter(Boolean); const lines = []; let cur = '';
  for (let w of words) {
    if ((cur ? cur + ' ' + w : w).length <= maxC) { cur = cur ? cur + ' ' + w : w; continue; }
    if (cur) lines.push(cur);
    while (w.length > maxC) { lines.push(w.slice(0, maxC)); w = w.slice(maxC); }
    cur = w;
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) { lines.length = maxLines; const l = lines[maxLines - 1]; lines[maxLines - 1] = l.slice(0, Math.max(1, maxC - 1)) + '…'; }
  return lines;
}
const textFactor = { diamond: .55, ellipse: .75, gear: .6, hexagon: .72, triangle: .5, parallelogram: .78 };

