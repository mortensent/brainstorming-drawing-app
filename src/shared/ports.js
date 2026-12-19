function sideInset(shape, b, side, t) {
  const horiz = side === 'top' || side === 'bottom', half = horiz ? b.h / 2 : b.w / 2, u = Math.min(1, Math.abs(2 * t - 1));
  switch (shape) {
    case 'ellipse': case 'gear': return half * (1 - Math.sqrt(Math.max(0, 1 - u * u)));
    case 'diamond': return half * u;
    case 'hexagon': return horiz ? 0 : Math.min(b.w * .2, b.h * .5) * u;
    case 'parallelogram': { if (horiz) return 0; const i = Math.min(b.w * .18, 22); return side === 'left' ? i * (1 - t) : i * t; }
    case 'triangle': return side === 'bottom' ? 0 : side === 'top' ? b.h * u : b.w / 2 * (1 - t);
    case 'cylinder': { if (!horiz) return 0; const ry = Math.min(12, b.h * .16); return ry * (1 - Math.sqrt(Math.max(0, 1 - u * u))); }
    default: return 0;
  }
}
function portPoint(n, b, side, along) {
  const horiz = side === 'top' || side === 'bottom', t = .5 + along / (horiz ? b.w : b.h), ins = sideInset(n.shape, b, side, t);
  const p = side === 'top' ? { x: b.x + b.w * t, y: b.y + ins } : side === 'bottom' ? { x: b.x + b.w * t, y: b.y + b.h - ins }
    : side === 'left' ? { x: b.x + ins, y: b.y + b.h * t } : { x: b.x + b.w - ins, y: b.y + b.h * t };
  return { x: rh(p.x), y: rh(p.y) };
}
