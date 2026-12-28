/* ------------------------------------------------------------------ names on wires
   A wire's name sits on it, like a net name on a schematic. A slash through the line with a number
   says how many signals it carries. */
const wireNameW = name => textWidth(name) * 11.5 + 10;
/* Finds a clear place for a name: on its own wire where it fits, otherwise a little way off with a dotted lead. */
function placeWireName(field, px, py, w, res, owner, detail) {
  const cands = [], runs = [], dw = detail ? textWidth(detail) * 10.5 + 4 : 0;
  for (const p of res.paths) for (let i = 0; i < p.pts.length - 1; i++) { const a = p.pts[i], b = p.pts[i + 1], L = dist(a, b); if (L > 14) runs.push({ a, b, L, u: unit(a, b) }); }
  runs.sort((a, b) => b.L - a.L);
  const rect = (x, y) => ({ x: x - w / 2 - 1, y: y - 7.5, w: w + 2, h: 15 });
  /* The detail (a bus speed, say) goes across the wire from the name, or under it beside an upright wire. */
  const spot = (on, x, y, side) => {
    const c = { x, y, on, r: rect(x, y) }; c.rs = [c.r];
    if (detail) {
      c.detail = on.H ? { x: on.x - x, y: on.y + (side > 0 ? -14 : 15) - y } : { x: 0, y: 15 };
      c.rs.push({ x: x + c.detail.x - dw / 2, y: y + c.detail.y - 6, w: dw, h: 13 });
    }
    cands.push(c);
  };
  /* Between close parallel wires both go underneath, with the count beside its slash. */
  const under = on => { const c = { x: on.x, y: on.y + 13, on: { ...on, stacked: true }, detail: { x: 0, y: 13 } }; c.r = rect(c.x, c.y); c.rs = [c.r, { x: on.x - dw / 2, y: on.y + 19, w: dw, h: 12 }]; cands.push(c); };
  const at = (r, f) => ({ x: r.a.x + r.u.x * r.L * f, y: r.a.y + r.u.y * r.L * f, H: Math.abs(r.u.x) > .5, L: r.L });
  for (const r of runs) for (const f of [.5, .35, .65, .2, .8]) {
    const on = at(r, f);
    if (on.H) { if (r.L > w * .6) { spot(on, on.x, on.y - 12, -1); spot(on, on.x, on.y + 13, 1); if (detail) under(on); } }
    else if (r.L > 35) { spot(on, on.x + w / 2 + 6, on.y, 1); spot(on, on.x - w / 2 - 6, on.y, -1); }
  }
  for (const r of runs) for (const f of [.5, .25, .75]) for (const k of [18, 26, 36, 48, 60]) {
    const on = at(r, f);
    for (const s of [-1, 1]) spot(on, on.H ? on.x : on.x + s * (w / 2 + k - 10), on.H ? on.y + s * k : on.y, s);
  }
  if (!cands.length) spot({ x: px, y: py, H: true, L: 0 }, px, py, -1);
  return field.pick(cands, owner);
}
function wireNameSVG(attrs, cls, at, name, color, count, detail, sel, flag) {
  const W = wireNameW(name), on = at.on || at, dx = on.x - at.x, dy = on.y - at.y;
  let s = `<g class="pill wire${sel ? ' sel' : ''}${cls}" ${attrs} transform="translate(${r1(at.x)},${r1(at.y)})">`;
  if (Math.abs(dx) > W / 2 + 12 || Math.abs(dy) > 17) s += `<path class="lead s-${color}" d="M${r1(Math.abs(dx) > W / 2 ? Math.sign(dx) * W / 2 : 0)},${r1(Math.abs(dy) > 8 ? Math.sign(dy) * 8 : 0)}L${r1(dx)},${r1(dy)}"/>`;
  s += `<rect class="pbg" x="${r1(-W / 2)}" y="-9" width="${r1(W)}" height="18" rx="5"/><text class="pt-${color}" x="0" y="4" text-anchor="middle">${esc(name)}</text>`;
  if (detail) { const q = at.detail || { x: 0, y: 15 }; s += `<text class="elabel" x="${r1(q.x)}" y="${r1(q.y + 4)}" text-anchor="middle">${esc(detail)}</text>`; }
  if (flag) s += `<g class="flag ${flag}" transform="translate(${r1(W / 2 + 4)},-9)"><circle r="6.5"/><text y="3.3" text-anchor="middle">!</text></g>`;
  s += '</g>';
  if (count) {
    const H = on.H, left = dx < 0, shift = H && detail ? Math.max(0, Math.min(on.L / 2 - 20, textWidth(detail) * 5.25 + 12)) : 0;
    const [x, y, anchor] = on.stacked ? [6, 14, 'start'] : H ? [0, dy > 0 ? 17 : -10, 'middle'] : [left ? -8 : 8, -5, left ? 'end' : 'start'];
    s += `<g class="slash${cls}" transform="translate(${r1(on.x + shift)},${r1(on.y)})"><path class="s-${color}" d="M-4,6.5L4,-6.5"/><text class="pt-${color}" x="${x}" y="${y}" text-anchor="${anchor}">${count}</text></g>`;
  }
  return s;
}
