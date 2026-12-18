/* Board layers as Altium shows them (user, 6 December 2026): each layer in its
   group (copper, solder mask, paste mask, silkscreen, mechanical, drill), in
   Altium's default colours, drawn in stack order from the side in view; and
   what a net is made of, for the net probe. No browser API here. */

const MID = ['#c8a000', '#66d9f0', '#00c060', '#a070ff', '#ff9900', '#00a0a0', '#d070d0', '#80c040'];
const MECH = ['#ff00ff', '#00b000', '#b0b000', '#00b0b0'];

export const GROUPS = [
  ['copper', 'Copper'], ['mask', 'Solder mask'], ['paste', 'Paste mask'], ['silk', 'Silkscreen'],
  ['mech', 'Mechanical'], ['drill', 'Drill'],
];

const fn = l => (l.function || '').toUpperCase();

/* The group of a layer, from its IPC-2581 function, else its name. */
export function layerKind(l) {
  const f = fn(l), n = l.name || '';
  if (/^DIEL/.test(f) || /dielectric|core|prepreg/i.test(n)) return 'dielectric';
  if (['SIGNAL', 'PLANE', 'MIXED', 'CONDUCTOR', 'CONDFILM', 'CONDFOIL'].includes(f)) return 'copper';
  if (f === 'SOLDERMASK' || /solder|mask/i.test(n)) return 'mask';
  if (f === 'PASTEMASK' || /paste/i.test(n)) return 'paste';
  if (f === 'LEGEND' || f === 'SILKSCREEN' || /overlay|silk|legend/i.test(n)) return 'silk';
  if (f === 'DRILL' || /drill/i.test(n)) return 'drill';
  if (!f && /(^|\s)(top|bottom|bot|inner|mid|layer ?\d|l\d+|cu)/i.test(n) && !/assembly|courtyard|body|designator|component|mech/i.test(n)) return 'copper';
  return 'mech';
}

/* top, bottom or inner. */
export function layerSide(l) {
  const s = (l.side || '').toUpperCase(), n = l.name || '';
  if (/^bottom|^bot\b/i.test(n)) return 'bottom';
  if (/^top/i.test(n)) return 'top';
  if (s === 'TOP') return 'top';
  if (s === 'BOTTOM') return 'bottom';
  return 'inner';
}

/* A colour for each layer, as Altium's defaults. */
export function layerColours(layers) {
  const out = {};
  let mid = 0, mech = 0;
  for (const l of layers) {
    const k = layerKind(l), side = layerSide(l);
    out[l.name] = k === 'copper' ? (side === 'top' ? '#ff2a2a' : side === 'bottom' ? '#3b6cff' : MID[mid++ % MID.length])
      : k === 'silk' ? (side === 'bottom' ? '#a0a000' : '#ffff00')
      : k === 'mask' ? (side === 'bottom' ? '#ff00ff' : '#a020a0')
      : k === 'paste' ? (side === 'bottom' ? '#a00000' : '#909090')
      : k === 'drill' ? '#ff6060'
      : MECH[mech++ % MECH.length];
  }
  return out;
}

/* Layers a person sees first: copper, silkscreen and the board outline layer.
   The rest are one click away. */
export function shownAtFirst(l) {
  const k = layerKind(l);
  return k === 'copper' || k === 'silk' || /^mechanical ?1$/i.test(l.name || '');
}

/* Layer names from the back to the front, seen from the top or the bottom.
   The current layer is drawn last, on top, as in Altium. */
export function drawOrder(layers, { bottom = false, current = null } = {}) {
  const ls = layers.filter(l => layerKind(l) !== 'dielectric');
  const rank = l => {
    const k = layerKind(l), side = layerSide(l);
    const s = side === 'bottom' ? 0 : side === 'top' ? 2 : 1;
    if (k === 'copper') return 10 + (s === 0 ? 0 : s === 2 ? 2 : 1);
    const skin = { mask: 0, paste: 1, mech: 2, silk: 3, drill: 4 }[k] ?? 2;
    return s === 0 ? 5 - skin : s === 2 ? 20 + skin : 15 + skin;
  };
  // Inner copper keeps stack order: the layer nearer the top is in front.
  const idx = new Map(ls.map((l, i) => [l.name, i]));
  let out = [...ls].sort((a, b) => rank(a) - rank(b) || (layerKind(a) === 'copper' ? idx.get(b.name) - idx.get(a.name) : idx.get(a.name) - idx.get(b.name)));
  if (bottom) out.reverse();
  out = out.map(l => l.name);
  if (current && out.includes(current)) out = [...out.filter(n => n !== current), current];
  return out;
}

export const pathLength = pts => pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);

/* What a net is made of: routed length on each copper layer, track widths,
   vias and the pins it joins. */
export function netSummary(model, net) {
  const byLayer = {}, widths = new Set();
  let length = 0;
  for (const l of model.layers || []) {
    if (layerKind(l) !== 'copper') continue;
    for (const t of l.traces || []) {
      if (t.net !== net) continue;
      const d = pathLength(t.pts);
      length += d;
      byLayer[l.name] = (byLayer[l.name] || 0) + d;
      widths.add(+(t.w || 0).toFixed(3));
    }
  }
  const vias = (model.holes || []).filter(h => h.via && h.net === net).length;
  const pins = ((model.nets || []).find(n => n.name === net) || { pins: [] }).pins;
  return { net, length, byLayer, widths: [...widths].sort((a, b) => a - b), vias, pins };
}

/* Where to write a net's name along its tracks, as Altium does: on the
   longest straight run of each track that is long enough for the name, kept
   upright on screen (seen from the bottom, the board is mirrored). At least
   one label when the net has any track. size is the letter height in mm. */
export function netLabels(layers, net, { visible = () => true, bottom = false, size = 0.45 } = {}) {
  const need = Math.max(1, String(net).length * size * 0.62 + size);
  const runs = [];
  for (const l of layers) {
    if (layerKind(l) !== 'copper' || !visible(l.name)) continue;
    for (const t of l.traces || []) {
      if (t.net !== net) continue;
      let best = null;
      for (let i = 1; i < t.pts.length; i++) {
        const [x0, y0] = t.pts[i - 1], [x1, y1] = t.pts[i], d = Math.hypot(x1 - x0, y1 - y0);
        if (!best || d > best.d) best = { d, x0, y0, x1, y1, layer: l.name };
      }
      if (best) runs.push(best);
    }
  }
  if (!runs.length) return [];
  runs.sort((a, b) => b.d - a.d);
  const out = runs.filter(r => r.d >= need);
  return (out.length ? out : runs.slice(0, 1)).map(r => {
    // Direction on screen: y is down; seen from the bottom, x is mirrored.
    let a = Math.atan2(-(r.y1 - r.y0), (bottom ? -1 : 1) * (r.x1 - r.x0)) * 180 / Math.PI;
    if (a > 90) a -= 180;
    if (a <= -90) a += 180;
    return { x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2, angle: Math.round(a * 10) / 10, size, layer: r.layer };
  });
}

/* Where a net connects: each part pin on it, once (a pin has a pad on several
   layers), with the pad's centre and size, for the net probe to mark. */
export function netPins(layers, net) {
  const out = new Map();
  for (const l of layers) {
    for (const p of l.pads || []) {
      if (p.net !== net || !p.comp) continue;
      const k = `${p.comp}.${p.pin}`;
      const r = (p.shape === 'circle' ? (p.d || 0.5) : Math.max(p.w || 0.5, p.h || 0.5)) / 2;
      const o = out.get(k);
      if (!o || r > o.r) out.set(k, { comp: p.comp, pin: p.pin, x: p.x, y: p.y, r, layer: o?.layer || l.name });
    }
  }
  return [...out.values()].sort((a, b) => a.comp.localeCompare(b.comp, undefined, { numeric: true }) || String(a.pin).localeCompare(String(b.pin), undefined, { numeric: true }));
}
