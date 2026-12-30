/* ------------------------------------------------------------------ Venn diagrams
   Members stay ordinary boxes that can be moved, resized and wired. Each has
   venn: { id, key, names }: the diagram it belongs to, its letter there and, on the first letter of a
   region, the names of the overlaps ("ab" is where a and b meet and nothing else does).
   A diagram is whatever members are left, so deleting, copying and undo need nothing special. */
const VENN_MOST = 8, VENN_COLOURS = ['blue', 'amber', 'pink', 'green', 'violet', 'orange', 'teal', 'red'];
const vennMembers = id => doc.nodes.filter(n => n.venn?.id === id);
const inVenn = n => !!n?.venn && !isContainer(n) && vennMembers(n.venn.id).length > 1;
const canVenn = n => !!n && !n.logic && n.shape !== 'breakout' && !isContainer(n);
const vennPicked = () => [...view.sel].map(byId).filter(canVenn);
const vennOffered = () => { const ns = vennPicked(); return ns.length > 1 && ns.length <= VENN_MOST && !(inVenn(ns[0]) && ns.every(n => n.venn?.id === ns[0].venn.id) && ns.length === vennMembers(ns[0].venn.id).length); };

function vennOutline(n) {
  const b = box(n);
  if (n.shape === 'ellipse' || n.shape === 'gear') { const c = ctr(b); return ([x, y]) => ((x - c.x) / b.w * 2) ** 2 + ((y - c.y) / b.h * 2) ** 2 <= 1; }
  const kind = ['diamond', 'triangle', 'hexagon', 'parallelogram', 'pill', 'rounded'].includes(n.shape) ? n.shape : 'rect';
  const poly = SmartGeometry.outline(kind, b);
  return p => SmartGeometry.insidePoly(p, poly);
}
/* Every region of a diagram: which members cover it, the roomiest point in it and how wide it is there.
   Found on a grid, so any mix of shapes works. The result is kept until something moves. */
const vennCache = new Map();
function vennRegions(id) {
  const members = vennMembers(id), sig = members.map(n => { const b = box(n); return [n.id, n.venn.key, n.shape, b.x, b.y, b.w, b.h].join(); }).join('|');
  const kept = vennCache.get(id); if (kept?.sig === sig) return kept.regions;
  const bs = members.map(box), x0 = Math.min(...bs.map(b => b.x)), y0 = Math.min(...bs.map(b => b.y));
  const W = Math.max(...bs.map(b => b.x + b.w)) - x0, H = Math.max(...bs.map(b => b.y + b.h)) - y0;
  const step = Math.max(W, H) / 72, cols = Math.ceil(W / step) + 2, rows = Math.ceil(H / step) + 2, at = (c, r) => [x0 + (c - .5) * step, y0 + (r - .5) * step];
  const covers = members.map(vennOutline), mask = new Uint16Array(cols * rows), room = new Float32Array(cols * rows);
  for (let r = 1; r < rows - 1; r++) for (let c = 1; c < cols - 1; c++) { const p = at(c, r); let m = 0; covers.forEach((f, i) => { if (f(p)) m |= 1 << i; }); mask[r * cols + c] = m; }
  // Distance to the nearest other region, in two sweeps.
  const near = (i, j, d) => { room[i] = Math.min(room[i], mask[j] === mask[i] ? room[j] + d : d / 2); };
  for (let r = 1; r < rows - 1; r++) for (let c = 1; c < cols - 1; c++) { const i = r * cols + c; room[i] = 1e6; near(i, i - 1, 1); near(i, i - cols, 1); near(i, i - cols - 1, 1.41); near(i, i - cols + 1, 1.41); }
  for (let r = rows - 2; r > 0; r--) for (let c = cols - 2; c > 0; c--) { const i = r * cols + c; near(i, i + 1, 1); near(i, i + cols, 1); near(i, i + cols + 1, 1.41); near(i, i + cols - 1, 1.41); }
  const cells = new Map();
  mask.forEach((m, i) => { if (m) (cells.get(m) || cells.set(m, []).get(m)).push(i); });
  const regions = [...cells].map(([m, list]) => {
    const most = list.reduce((v, i) => Math.max(v, room[i]), 0), best = list.filter(i => room[i] > most - .8);
    const mid = best.reduce((s, i) => [s[0] + i % cols / best.length, s[1] + Math.floor(i / cols) / best.length], [0, 0]);
    const off = i => Math.hypot(i % cols - mid[0], Math.floor(i / cols) - mid[1]), i = best.reduce((a, b) => off(b) < off(a) ? b : a);
    let l = i, r = i; while (mask[l - 1] === m) l--; while (mask[r + 1] === m) r++;
    const [, y] = at(0, Math.floor(i / cols)), inside = members.filter((_, k) => m >> k & 1);
    const half = Math.min(i - l, r - i) + .5;
    return { key: inside.map(n => n.venn.key).sort().join(''), members: inside, x: at(i % cols, 0)[0], y, w: half * 2 * step, room: most * step };
  }).filter(g => g.room > 4);
  if (vennCache.size > 40) vennCache.clear();
  vennCache.set(id, { sig, regions });
  return regions;
}
const vennRegion = (id, key) => vennRegions(id).find(g => g.key === key);
const vennHolder = (id, key) => vennMembers(id).find(n => n.venn.key === key[0]);
const vennName = (id, key) => vennHolder(id, key)?.venn.names?.[key] || '';
/* The overlap under a point, or nothing where only one shape is. */
function vennOverlapAt(id, p) {
  const key = vennMembers(id).filter(n => vennOutline(n)([p.x, p.y])).map(n => n.venn.key).sort().join('');
  return key.length > 1 ? vennRegion(id, key) : null;
}
function vennTextSVG(text, g, cls = '') {
  const tall = Math.max(16, g.room * 1.9), far = farK ? 10.5 / farK : 13;
  let size = Math.min(26, Math.max(13, far)), lines;
  for (;; size *= .92) { lines = wrap(text, g.w * .9, Math.max(1, Math.floor(tall / (size * 1.2))), size); if (size < 9.5 || !lines.at(-1)?.endsWith('…') && lines.join(' ') === text.trim().replace(/\s+/g, ' ')) break; }
  return lines.map((l, i) => `<text class="lbl${cls}" style="font-size:${r1(size)}px" x="${r1(g.x)}" y="${r1(g.y + size * .35 + (i - (lines.length - 1) / 2) * size * 1.2)}" text-anchor="middle">${esc(l)}</text>`).join('');
}
/* A member's own name goes where no other shape covers it. */
function vennOwnName(n) {
  const b = box(n), g = vennRegion(n.venn.id, n.venn.key) || { x: b.x + b.w / 2, y: b.y + b.h / 2, w: b.w * .7, room: b.h / 3 };
  return vennTextSVG(n.name, { ...g, x: g.x - b.x, y: g.y - b.y });
}
/* Overlap names, above all the shapes. While the diagram is selected, unnamed overlaps ask for one. */
function vennNamesSVG() {
  let h = '';
  for (const id of new Set(doc.nodes.filter(n => inVenn(n) && !isHidden(n)).map(n => n.venn.id))) {
    const asking = EDIT && !exporting && !(drag?.moved) && vennMembers(id).some(n => view.sel.has(n.id));
    for (const g of vennRegions(id)) {
      if (g.key.length < 2) continue;
      const name = vennName(id, g.key);
      if (name || asking) h += `<g class="venn-name${name ? '' : ' ask'}" data-venn-name="${esc(id)}|${g.key}">${EDIT && !exporting ? `<circle class="venn-hit" cx="${r1(g.x)}" cy="${r1(g.y)}" r="${r1(Math.min(g.room, 26))}"/>` : ''}${vennTextSVG(name || '＋', g)}</g>`;
    }
  }
  return h;
}
function nameOverlap(id, g) {
  if (!EDIT || !g) return;
  const r = stageRect(), at = { x: view.tx + r.left + g.x * view.k - 110, y: view.ty + r.top + g.y * view.k - 20 };
  floatInput(at, vennName(id, g.key), g.members.map(n => n.name).join(' + '), v => {
    const text = v.trim(), holder = vennHolder(id, g.key);
    if (!holder || text === vennName(id, g.key)) return;
    mutate(() => { const names = { ...holder.venn.names, [g.key]: text }; if (!text) delete names[g.key]; holder.venn = { ...holder.venn, names }; });
  });
}
function toVenn(picked = vennPicked()) {
  // Adding a shape to an existing diagram brings the whole diagram along.
  const groups = [...new Set(picked.filter(inVenn).map(n => n.venn.id))];
  const ns = doc.nodes.filter(n => picked.includes(n) || groups.includes(n.venn?.id) && canVenn(n));
  if (ns.length < 2) return;
  if (ns.length > VENN_MOST) { toast(`A Venn diagram can have up to ${VENN_MOST} shapes`); return; }
  const names = groups.flatMap(id => vennMembers(id).flatMap(n => Object.entries(n.venn.names || {}).map(([key, text]) => [[...key].map(k => vennMembers(id).find(m => m.venn.key === k)?.id), text]))).filter(([ids]) => ids.every(Boolean));
  const id = groups[0] || uid('v'), before = ns.filter(inVenn);
  mutate(() => {
    ns.forEach((n, i) => { n.venn = { id, key: 'abcdefgh'[i], names: {} }; });
    for (const [ids, text] of names) { const key = ns.filter(n => ids.includes(n.id)).map(n => n.venn.key).sort().join(''), at = ns.find(n => n.venn.key === key[0]); at.venn.names[key] = text; }
    // Two shapes of one colour cannot show a mix. Shapes that were in the diagram already keep theirs.
    const used = new Set(before.map(n => n.color));
    for (const n of ns) if (!before.includes(n)) { if (used.has(n.color)) n.color = VENN_COLOURS.find(c => !used.has(c) && !ns.some(m => m.color === c)) || n.color; used.add(n.color); }
    bringTogether(id, ns);
    ns.forEach(n => { if (n.parent) growToFit(n); });
    view.sel = new Set(ns.map(n => n.id)); view.tool = 'select';
  });
  toast('Venn diagram made · tap ＋ in an overlap to name it');
}
/* Shapes that already overlap stay where they were put. The others move until they do. */
function bringTogether(id, ns) {
  const joined = () => new Set(vennRegions(id).filter(g => g.members.length > 1).flatMap(g => g.members));
  const still = joined();
  if (!still.size) {
    for (const n of ns) {   // room for a name in each part
      if (n.shape === 'ellipse' && Math.max(n.w, n.h) < 2 * Math.min(n.w, n.h)) n.w = n.h = Math.max(200, n.w, n.h);
      else { n.w = Math.max(220, n.w); n.h = Math.max(160, n.h); }
    }
    const cs = ns.map(n => ctr(box(n))), mean = f => ns.reduce((s, _, i) => s + f(i), 0) / ns.length;
    const cx = mean(i => cs[i].x), cy = mean(i => cs[i].y), rx = mean(i => ns[i].w), ry = mean(i => ns[i].h), n = ns.length;
    const order = ns.map((_, i) => i).sort((a, b) => n === 2 ? cs[a].x - cs[b].x : Math.atan2(cs[a].y - cy, cs[a].x - cx) - Math.atan2(cs[b].y - cy, cs[b].x - cx));
    order.forEach((i, k) => {
      const t = n === 2 ? Math.PI * (1 - k) : -Math.PI / 2 + k * 2 * Math.PI / n, f = n === 2 ? .31 : .36;
      ns[i].x = snap(cx + Math.cos(t) * rx * f - ns[i].w / 2); ns[i].y = snap(cy + Math.sin(t) * ry * f - ns[i].h / 2);
    });
    return;
  }
  for (const n of ns) {
    if (still.has(n)) continue;
    const others = [...still], to = others.map(o => ctr(box(o))).reduce((s, c) => ({ x: s.x + c.x / others.length, y: s.y + c.y / others.length }), { x: 0, y: 0 });
    const from = ctr(box(n)), size = Math.min(n.w, n.h);
    // Go on until the overlap has room for a name.
    for (let k = 1; k <= 40; k++) {
      n.x = snap(from.x + (to.x - from.x) * k / 40 - n.w / 2); n.y = snap(from.y + (to.y - from.y) * k / 40 - n.h / 2);
      if (vennRegions(id).some(g => g.members.length > 1 && g.members.includes(n) && g.room > size * .15)) break;
    }
    still.add(n);
  }
}
function splitVenn(id) {
  mutate(() => vennMembers(id).forEach(n => { delete n.venn; }));
  toast('Separate shapes again · their overlap names are gone, Undo brings them back');
}
function vennMenuItems(n, w) {
  if (!EDIT) return [];
  const out = [];
  if (vennOffered()) out.push({ label: 'Convert to Venn', d: 'mix colours where they overlap', fn: () => toVenn() });
  if (!inVenn(n)) return out;
  const id = n.venn.id, g = vennOverlapAt(id, w);
  if (g) out.push({ label: 'Name this overlap', d: 'double-click', fn: () => setTimeout(() => nameOverlap(id, g), 0) });
  if (view.sel.size < vennMembers(id).length) out.push({ label: 'Select whole Venn', d: 'to move it together', fn: () => { view.sel = new Set(vennMembers(id).map(m => m.id)); render(); } });
  out.push({ label: 'Separate Venn', fn: () => splitVenn(id) });
  return out;
}
/* Copies form a diagram of their own. */
function newVennIds(copies) {
  const ids = new Map();
  for (const n of copies) if (n.venn) { if (!ids.has(n.venn.id)) ids.set(n.venn.id, uid('v')); n.venn = { ...n.venn, id: ids.get(n.venn.id) }; }
}
