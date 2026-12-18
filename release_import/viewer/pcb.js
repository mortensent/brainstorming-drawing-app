/* IPC-2581 board viewer, laid out as Altium's (user, 6 December 2026): a
   layers panel by group (copper, masks, silkscreen, mechanical, drill) where
   each layer is shown, hidden or viewed alone; top and bottom views; a net
   probe (point at copper to see its net, click to light the whole net and see
   its length, widths, vias and pins); parts by their body outlines; and the
   changes from an earlier revision (new parts green, removed red, changed or
   moved amber).

   Against an earlier revision it shows the two boards side by side (user,
   6 December 2026): the earlier revision on the left, this one on the right,
   with one view, one choice of layers and side, and one selected net or part
   for both. Or one board, with the changes marked on it. Layer rules are in
   lib/pcb.js. */

const f3 = v => (+v).toFixed(3);
const f2 = v => (+v).toFixed(2);
const ring = pts => pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]} ${-p[1]}`).join('') + 'Z';
const box = pts => [Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))];
/* Parts by their body outlines; a part with no outline gets a small box. */
const partOutline = c => {
  if ((c.outline || []).length >= 3) return c.outline;
  const s = 0.6;
  return [[c.x - s, c.y - s], [c.x + s, c.y - s], [c.x + s, c.y + s], [c.x - s, c.y + s]];
};

export async function mount({ stage, tools, extra, data }) {
  /* data: boards handed in, not files of the register (the standalone
     compare page): { model, old, diff, tagOld, tagNew, labelOld, labelNew }. */
  const {model, diff, old} = data;
  const tagOld = data.tagOld || 'Earlier', tagNew = data?.tagNew || 'This rev';
  const b = model.board;
  // One frame for both boards, so the same view shows the same place on each.
  const bbs = [b.bbox, old?.board.bbox].filter(Boolean);
  const minX = Math.min(...bbs.map(x => x[0])), minY = Math.min(...bbs.map(x => x[1]));
  const maxX = Math.max(...bbs.map(x => x[2])), maxY = Math.max(...bbs.map(x => x[3]));
  const usable = m => (m?.layers || []).filter(l => layerKind(l) !== 'dielectric');
  const layers = [...usable(model), ...usable(old).filter(l => !usable(model).some(n => n.name === l.name))];
  const colour = layerColours(layers);
  const hasContent = l => (l.traces || []).length + (l.pads || []).length + (l.polys || []).length > 0;

  const hidden = new Set(layers.filter(l => !shownAtFirst(l)).map(l => l.name));
  let bottom = false, solo = null, current = null, showParts = true, showDiff = !!diff, flash = null;
  let net = null, comp = null, picked = null, measure = false, picks = [], tab = diff ? 'diff' : 'bom', panelOpen = true;
  let side = !!old;
  // Net probe: the net under the pointer is lit while probing; a click keeps it.
  let probe = false, hoverNet = null;
  const shownNet = () => (probe && hoverNet) || net;

  stage.style.cssText += ';background:#c8c8c8;overflow:hidden;position:relative;user-select:none';
  const tip = el('<div style="position:fixed;pointer-events:none;background:rgba(20,20,20,.92);color:#fff;font:12px var(--mono);padding:3px 7px;border-radius:4px;display:none;white-space:nowrap;z-index:50"></div>');
  const badge = el('<div style="position:absolute;bottom:10px;right:12px;background:rgba(20,20,20,.9);color:#fbbf24;font:12px var(--mono);padding:5px 10px;border-radius:6px;display:none;z-index:3"></div>');
  const lp = el('<div class="pcb-layers" style="flex:none;width:212px;overflow:auto;background:#1c1c1e;color:#ddd;font-size:12px;padding:6px 0"></div>');
  const area = el('<div style="flex:1;min-width:0;display:flex;gap:2px;position:relative"></div>');
  const frame = el('<div style="position:absolute;inset:0;display:flex"></div>');
  frame.append(lp, area);
  const selBox = el('<div style="position:absolute;top:28px;right:10px;z-index:6;width:min(400px,46%);background:#fff;color:#111;border-radius:8px;box-shadow:0 4px 18px rgba(0,0,0,.35);padding:7px 10px;font-size:13px;display:none"></div>');
  area.after(selBox);
  let selOpen = false;
  stage.append(frame, badge);
  document.body.appendChild(tip);

  /* One pane for each board shown: its model, its change marks and its svg. */
  let panes = [];
  const makePanes = () => {
    area.innerHTML = '';
    const list = side ? [{ model: old, role: 'old', label: data.labelOld || tagOld }, { model, role: 'new', label: data.labelNew || tagNew }]
      : [{ model, role: 'one', label: tagNew }];
    panes = list.map(p => {
      const host = el(`<div style="flex:1;min-width:0;position:relative;overflow:hidden;background:#c8c8c8">
        ${p.label ? `<div style="position:absolute;top:0;left:0;right:0;z-index:2;background:rgba(23,32,42,.85);color:#fff;font-size:12px;padding:3px 10px">${esc(p.label)}</div>` : ''}<div class="pv" style="position:absolute;inset:0"></div></div>`);
      area.appendChild(host);
      const byName = Object.fromEntries(usable(p.model).map(l => [l.name, l]));
      return { ...p, host, pv: host.querySelector('.pv'), byName, svg: null, holes: (p.model.holes || []).filter(h => !h.cutout) };
    });
    panes.forEach(wire);
  };
  const paneOf = node => panes.find(p => p.host.contains(node));

  /* View box in board millimetres (y down = -board y), shared by the panes.
     Zoom by the wheel about the pointer; drag to pan. Drawn as vectors, so it
     stays sharp. */
  const pad0 = Math.max(2, Math.max(maxX - minX, maxY - minY) * 0.08);
  let view = { x: minX - pad0, y: -maxY - pad0, w: (maxX - minX) + pad0 * 2, h: (maxY - minY) + pad0 * 2 };
  const applyView = () => { panes.forEach(p => p.svg && p.svg.setAttribute('viewBox', `${view.x} ${view.y} ${view.w} ${view.h}`)); queueLabels(); };
  const paneSize = () => { const r = panes[0]?.host.getBoundingClientRect(); return [r?.width || 600, r?.height || 500]; };
  const fit = () => {
    const [W, H] = paneSize();
    const bw = (maxX - minX) + pad0 * 2, bh = (maxY - minY) + pad0 * 2;
    const k = Math.max(bw / W, bh / H);
    view = { w: W * k, h: H * k, x: minX - pad0 - (W * k - bw) / 2, y: -maxY - pad0 - (H * k - bh) / 2 };
    applyView();
  };
  // Where a screen point is in the view box (meet: the box is centred in the pane).
  const viewPoint = (p, e) => {
    const r = p.host.getBoundingClientRect(), k = Math.max(view.w / r.width, view.h / r.height);
    return [view.x + (view.w - r.width * k) / 2 + (e.clientX - r.left) * k, view.y + (view.h - r.height * k) / 2 + (e.clientY - r.top) * k, k];
  };
  const toBoard = (p, e) => { const [x, y] = viewPoint(p, e); return [bottom ? minX + maxX - x : x, -y]; };

  let drag = null, moved = false;
  const onMove = e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
    view = { ...view, x: drag.v.x - dx * drag.k, y: drag.v.y - dy * drag.k }; applyView();
  };
  const up = () => { drag = null; };
  addEventListener('pointermove', onMove);
  addEventListener('pointerup', up);

  function wire(p) {
    p.host.addEventListener('wheel', e => {
      e.preventDefault();
      const [px, py] = viewPoint(p, e);
      const z = Math.exp(e.deltaY * 0.0015), nw = Math.min(Math.max(view.w * z, 0.3), 2000), f = nw / view.w;
      view = { x: px - (px - view.x) * f, y: py - (py - view.y) * f, w: nw, h: view.h * f };
      applyView();
    }, { passive: false });
    p.host.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      const r = p.host.getBoundingClientRect();
      drag = { x: e.clientX, y: e.clientY, v: { ...view }, k: Math.max(view.w / r.width, view.h / r.height) }; moved = false;
    });
    p.host.addEventListener('pointermove', e => hover(p, e));
    p.host.addEventListener('pointerleave', () => { tip.style.display = 'none'; if (probe && hoverNet) { hoverNet = null; paintSelection(); renderSel(); } });
    p.host.addEventListener('click', e => click(p, e));
  }

  /* SVG for one layer: pours (with their cut-outs), tracks, then pads. */
  const padSvg = (p, ln, i) => {
    const a = `data-net="${esc(p.net || '')}" data-k="p" data-l="${esc(ln)}" data-i="${i}"${p.comp ? ` data-comp="${esc(p.comp)}"` : ''}`;
    if (p.shape === 'rect') {
      const r = Math.min(p.r || 0, p.w / 2, p.h / 2);
      return `<rect ${a} x="${p.x - p.w / 2}" y="${-p.y - p.h / 2}" width="${p.w}" height="${p.h}"${r ? ` rx="${r}"` : ''}${p.rot ? ` transform="rotate(${-p.rot} ${p.x} ${-p.y})"` : ''}/>`;
    }
    if (p.shape === 'poly' && p.pts) {
      const t = Math.PI * (p.rot || 0) / 180, c = Math.cos(t), s = Math.sin(t);
      return `<path ${a} d="${ring(p.pts.map(([x, y]) => [p.x + x * c - y * s, p.y + x * s + y * c]))}"/>`;
    }
    return `<circle ${a} cx="${p.x}" cy="${-p.y}" r="${Math.max(0.05, (p.d || 0.5) / 2)}"/>`;
  };
  const layerSvg = l => {
    const ln = l.name, col = colour[ln], k = layerKind(l);
    const op = k === 'mask' || k === 'paste' ? ' opacity=".55"' : '';
    const polys = (l.polys || []).map((p, i) => `<path data-net="${esc(p.net || '')}" data-k="g" data-l="${esc(ln)}" data-i="${i}" fill-rule="evenodd" d="${ring(p.pts)}${(p.holes || []).map(ring).join('')}"/>`).join('');
    const traces = (l.traces || []).map((t, i) => `<path data-net="${esc(t.net || '')}" data-k="t" data-l="${esc(ln)}" data-i="${i}" fill="none" stroke-width="${Math.max(0.02, t.w || 0.1)}" d="${t.pts.map((p, j) => `${j ? 'L' : 'M'}${p[0]} ${-p[1]}`).join('')}"/>`).join('');
    const pads = (l.pads || []).map((p, i) => padSvg(p, ln, i)).join('');
    return `<g class="ly" data-layer="${esc(ln)}" fill="${col}" stroke="${col}" stroke-linecap="round" stroke-linejoin="round"${op}${(solo ? solo !== ln : hidden.has(ln)) ? ' style="display:none"' : ''}>
      <g stroke="none">${polys}</g>${traces}<g stroke="none">${pads}</g></g>`;
  };

  /* Change marks. One board: all on it. Side by side: what went (removed,
     and where moved parts were) on the earlier board; what came (new, and
     where changed parts are now) on this one. */
  function diffSvg(p) {
    if (!diff || !showDiff) return '';
    const by = Object.fromEntries((model.components || []).map(c => [c.ref, c]));
    const ob = Object.fromEntries((old?.components || []).map(c => [c.ref, c]));
    const mark = (pts, col, dash, key, label, strike) => {
      const [x0, y0, x1, y1] = box(pts), on = flash === key;
      return `<path d="${ring(pts)}" fill="${col}" fill-opacity=".28" stroke="${col}" stroke-width="${on ? 0.3 : 0.16}"${dash ? ' stroke-dasharray=".4 .25"' : ''}/>
        ${on ? `<circle cx="${(x0 + x1) / 2}" cy="${-(y0 + y1) / 2}" r="${Math.max(x1 - x0, y1 - y0) * 0.9 + 0.6}" fill="none" stroke="${col}" stroke-width=".2"/>` : ''}
        ${label ? `<text x="${(x0 + x1) / 2}" y="${-y0 + 1.1}" text-anchor="middle" fill="${col}" font-size="0.9" font-family="monospace"${strike ? ' text-decoration="line-through"' : ''}${bottom ? ` transform="translate(${x0 + x1} 0) scale(-1 1)"` : ''}>${esc(label)}</text>` : ''}`;
    };
    const showOld = p.role !== 'new', showNew = p.role !== 'old';
    let out = '';
    if (showNew) out += diff.components.added.map(c => mark(partOutline(by[c.ref] || c), '#16a34a', false, `part:${c.ref}`)).join('');
    if (showOld) out += diff.components.removed.map(c => mark(partOutline(c), '#dc2626', true, `part:${c.ref}`, p.role === 'one' ? c.ref : '', p.role === 'one')).join('');
    out += diff.components.changed.map(c => {
      const n = by[c.ref], o = ob[c.ref], pts = partOutline(n || c);
      if (p.role === 'old') return o ? mark(partOutline(o), '#f59e0b', c.moved, `part:${c.ref}`) : '';
      let s = '';
      if (p.role === 'one' && c.moved && n) {
        const dx = c.from[0] - c.to[0], dy = c.from[1] - c.to[1];
        s += mark(pts.map(q => [q[0] + dx, q[1] + dy]), '#f59e0b', true, '') + `<line x1="${c.from[0]}" y1="${-c.from[1]}" x2="${c.to[0]}" y2="${-c.to[1]}" stroke="#f59e0b" stroke-width=".18" marker-end="url(#arr)"/>`;
      }
      return s + mark(pts, '#f59e0b', false, `part:${c.ref}`);
    }).join('');
    return `<g class="diff" pointer-events="none">${out}</g>`;
  }

  function buildPane(p) {
    const m = p.model, bb = m.board;
    const order = drawOrder(layers, { bottom, current: solo || current });
    const body = order.map(n => p.byName[n]).filter(Boolean).map(layerSvg).join('');
    const parts = (m.components || []).map(c => `<path data-comp="${esc(c.ref)}" data-k="c" d="${ring(partOutline(c))}" fill="none" stroke="${c.fitted === false ? '#f87171' : '#e5e5e5'}" stroke-opacity="${(c.side === 'BOTTOM') === bottom ? (c.fitted === false ? 0.8 : 0.45) : 0.18}" stroke-width="${c.fitted === false ? '.1' : '.08'}"${c.fitted === false ? ' stroke-dasharray=".3 .2"' : ''} pointer-events="stroke"/>`).join('');
    const holes = p.holes.map((h, i) => `<circle data-hole="${i}" cx="${h.x}" cy="${-h.y}" r="${Math.max(0.05, h.d / 2)}" fill="#262626"${h.plated ? '' : ' stroke="#888" stroke-width=".06"'}/>`).join('');
    const [x0, y0, x1, y1] = bb.bbox || [minX, minY, maxX, maxY];
    const outline = bb.outline?.length ? ring(bb.outline) : ring([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
    const cuts = (bb.cutouts || []).map(ring).join('');
    p.pv.innerHTML = `<svg width="100%" height="100%" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg" style="display:block">
      <defs><marker id="arr-${p.role}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M0 0L10 5L0 10z" fill="#f59e0b"/></marker></defs>
      <style class="pcbsel"></style>
      <g transform="${bottom ? `translate(${minX + maxX} 0) scale(-1 1)` : ''}">
        <path d="${outline}${cuts}" fill-rule="evenodd" fill="#0b0b0b"/>
        <g class="lys">${body}</g>
        <g class="holes">${holes}</g>
        <g class="parts"${showParts ? '' : ' style="display:none"'}>${parts}</g>
        <path d="${outline}${cuts}" fill="none" stroke="#000" stroke-width=".22"/>
        <g class="dg">${diffSvg(p).replace(/url\(#arr\)/g, `url(#arr-${p.role})`)}</g>
        <g class="netlbl" pointer-events="none"></g>
        <g class="meas"></g>
      </g></svg>`;
    p.svg = p.pv.firstElementChild;
  }
  function build() {
    panes.forEach(buildPane);
    applyView(); paintSelection(); drawMeasure();
  }

  /* The selected net or part is lit on every board; everything else is
     greyed, as Altium's net highlight. CSS only, so it is quick. */
  /* The net's name along its tracks on each board, upright on screen and the
     same size on screen at any zoom (about 11 px), as Altium writes it. */
  let lblQueued = false;
  function paintLabels() {
    const visible = n => (solo ? n === solo : !hidden.has(n));
    panes.forEach(p => {
      const g = p.svg?.querySelector('.netlbl');
      if (!g) return;
      const r = p.host.getBoundingClientRect(), size = 11 * Math.max(view.w / (r.width || 1), view.h / (r.height || 1));
      const n = shownNet();
      if (!n) { g.innerHTML = ''; return; }
      // Where the net connects: a ring on each pin it joins, named part.pin.
      const pins = netPins(usable(p.model), n).map(q => `<circle cx="${q.x}" cy="${-q.y}" r="${q.r + size * 0.25}" fill="none" stroke="#fff" stroke-width="${size * 0.16}"/>
        <text transform="translate(${q.x} ${-q.y - q.r - size * 0.9})${bottom ? ' scale(-1 1)' : ''}" text-anchor="middle" dominant-baseline="central" font-size="${size}" font-family="monospace" font-weight="700"
          fill="#fbbf24" stroke="#000" stroke-width="${size * 0.22}" paint-order="stroke">${esc(q.comp)}.${esc(q.pin)}</text>`).join('');
      g.innerHTML = pins + netLabels(usable(p.model), n, { visible, bottom, size }).map(l => `<text transform="translate(${l.x} ${-l.y})${bottom ? ' scale(-1 1)' : ''} rotate(${l.angle})" text-anchor="middle" dominant-baseline="central"
          font-size="${l.size}" font-family="monospace" font-weight="700" fill="#fff" stroke="#000" stroke-width="${l.size * 0.22}" paint-order="stroke">${esc(n)}</text>`).join('');
    });
  }
  const queueLabels = () => { if (!shownNet() || lblQueued) return; lblQueued = true; requestAnimationFrame(() => { lblQueued = false; paintLabels(); }); };
  function paintSelection() {
    const q = v => CSS.escape(v);
    const n = shownNet();
    const css = n ? `.lys [data-net]:not([data-net="${q(n)}"]){opacity:.18;filter:grayscale(1)}`
      : comp ? `.lys [data-comp="${q(comp)}"]{fill:#fff!important} .parts [data-comp="${q(comp)}"]{stroke:#fbbf24;stroke-opacity:1;stroke-width:.2}` : '';
    panes.forEach(p => { const st = p.svg?.querySelector('.pcbsel'); if (st) st.textContent = css; });
    paintLabels();
  }
  const refreshDiff = () => panes.forEach(p => { const g = p.svg?.querySelector('.dg'); if (g) g.innerHTML = diffSvg(p).replace(/url\(#arr\)/g, `url(#arr-${p.role})`); });
  function drawMeasure() {
    const s = picks.map(p => `<circle cx="${p.x}" cy="${-p.y}" r="${Math.max(0.4, p.d / 2 + 0.25)}" fill="none" stroke="#fbbf24" stroke-width=".15"/>`).join('')
      + (picks.length === 2 ? `<line x1="${picks[0].x}" y1="${-picks[0].y}" x2="${picks[1].x}" y2="${-picks[1].y}" stroke="#fbbf24" stroke-width=".12" stroke-dasharray=".5 .3"/>` : '');
    panes.forEach(p => { const g = p.svg?.querySelector('.meas'); if (g) g.innerHTML = s; });
  }

  /* What the pointer is on: a track, pour or pad (with its net), a hole or a part. */
  const describe = (p, t) => {
    const l = p.byName[t.dataset.l], i = +t.dataset.i;
    if (!l) return null;
    if (t.dataset.k === 't') { const tr = l.traces[i]; return { kind: 'Track', layer: l.name, net: tr.net, width: tr.w, length: pathLength(tr.pts), at: tr.pts[0] }; }
    if (t.dataset.k === 'g') { const g = l.polys[i]; return { kind: 'Pour', layer: l.name, net: g.net }; }
    if (t.dataset.k === 'p') {
      const d = l.pads[i];
      return { kind: d.via ? 'Via' : 'Pad', layer: l.name, net: d.net, comp: d.comp, pin: d.pin, at: [d.x, d.y],
        size: d.shape === 'circle' ? `Ø${f3(d.d)}` : d.shape === 'rect' ? `${f3(d.w)} × ${f3(d.h)}` : 'shaped' };
    }
    return null;
  };
  const tipText = d => [d.net || 'no net', d.kind, d.layer, d.comp ? `${d.comp}.${d.pin}` : '', d.width ? `${f3(d.width)} mm` : '', d.size ? `${d.size} mm` : ''].filter(Boolean).join(' · ');
  function hover(p, e) {
    if (drag && moved) { tip.style.display = 'none'; return; }
    const t = e.target.closest?.('[data-k],[data-hole]');
    let text = '';
    if (t?.dataset.k === 'c') { const c = p.model.components.find(x => x.ref === t.dataset.comp); text = c ? `${c.ref} · ${c.mpn || c.package}${c.fitted === false ? ' · not fitted' : ''}` : ''; }
    else if (t?.dataset.hole != null) { const h = p.holes[+t.dataset.hole]; text = `Hole Ø${f3(h.d)} mm · ${h.via ? 'via' : h.plated ? 'plated' : 'not plated'}${h.net ? ' · ' + h.net : ''}`; }
    else if (t?.dataset.k) { const d = describe(p, t); text = d ? tipText(d) : ''; }
    if (probe) {
      const hn = t?.dataset.hole != null ? p.holes[+t.dataset.hole].net || null : t?.dataset.k && t.dataset.k !== 'c' ? describe(p, t)?.net || null : null;
      if (hn !== hoverNet) { hoverNet = hn; paintSelection(); renderSel(); }
    }
    const [x, y] = toBoard(p, e);
    text = text ? `${text}   (${f2(x)}, ${f2(y)})` : '';
    tip.style.display = text ? 'block' : 'none';
    if (text) { tip.textContent = text; tip.style.left = `${e.clientX + 14}px`; tip.style.top = `${e.clientY + 14}px`; }
  }
  const pick = d => { picks = picks.length >= 2 ? [d] : [...picks, d]; showMeasure(); drawMeasure(); };
  function click(p, e) {
    if (moved) return;
    const t = e.target.closest?.('[data-k],[data-hole]');
    if (t?.dataset.hole != null) {
      const h = p.holes[+t.dataset.hole];
      if (measure) { pick(h); return; }
      picked = { kind: h.via ? 'Via hole' : 'Hole', net: h.net, at: [h.x, h.y], size: `Ø${f3(h.d)}`, layer: h.plated ? 'plated' : 'not plated', role: p.role };
      net = h.net || null; comp = null;
    } else if (t?.dataset.k === 'c') {
      comp = comp === t.dataset.comp ? null : t.dataset.comp; net = null; picked = null;
    } else if (t?.dataset.k) {
      const d = describe(p, t);
      if (!d) return;
      if (measure && d.at && d.kind !== 'Track') { pick({ x: d.at[0], y: d.at[1], d: 0.3, name: d.comp ? `${d.comp}.${d.pin}` : d.kind }); return; }
      picked = { ...d, role: p.role };
      net = d.net || null; comp = null;
    } else { net = null; comp = null; picked = null; }
    paintSelection(); renderPanel();
  }
  const showMeasure = () => {
    if (picks.length === 2) {
      const dx = Math.abs(picks[1].x - picks[0].x), dy = Math.abs(picks[1].y - picks[0].y);
      badge.textContent = `${picks[0].name || 'A'} ↔ ${picks[1].name || 'B'}: ${f2(Math.hypot(dx, dy))} mm (ΔX ${f2(dx)}, ΔY ${f2(dy)})`;
    } else badge.textContent = picks.length ? 'Click a second hole or pad…' : 'Click two holes or pads to measure…';
    badge.style.display = 'block';
  };

  /* The layers panel, by group. A row's eye shows or hides the layer; a click
     on its name views that layer alone (click again for all layers). */
  function renderLayers() {
    lp.style.display = panelOpen ? 'block' : 'none';
    if (!panelOpen) return;
    const rows = GROUPS.map(([k, label]) => {
      const ls = layers.filter(l => layerKind(l) === k);
      if (!ls.length) return '';
      const allOn = ls.every(l => !hidden.has(l.name));
      return `<div style="padding:5px 10px 2px;color:#9ca3af;display:flex;justify-content:space-between;align-items:center"><span>${label}</span>
          <a href="javascript:void 0" data-grp="${k}" style="color:#9ca3af" title="${allOn ? 'Hide' : 'Show'} the group">${allOn ? '◉' : '○'}</a></div>`
        + ls.map(l => {
          const on = solo ? solo === l.name : !hidden.has(l.name), empty = !hasContent(l);
          return `<div style="display:flex;align-items:center;gap:7px;padding:2px 10px;${solo === l.name ? 'background:#3a3a3e' : ''}${empty ? ';opacity:.45' : ''}">
            <span style="width:11px;height:11px;border-radius:2px;background:${colour[l.name]};flex:none"></span>
            <a href="javascript:void 0" data-solo="${esc(l.name)}" style="flex:1;color:${on ? '#f3f4f6' : '#8b8b8b'};text-decoration:none" title="View this layer alone">${esc(l.name)}${empty ? ' (empty)' : ''}</a>
            <a href="javascript:void 0" data-eye="${esc(l.name)}" style="color:${on ? '#e5e7eb' : '#6b7280'};text-decoration:none" title="Show or hide">${on ? '👁' : '–'}</a></div>`;
        }).join('');
    }).join('');
    lp.innerHTML = `<div style="display:flex;gap:4px;padding:2px 8px 6px">
        <button class="small ${bottom ? '' : 'on'}" data-side="top">Top</button><button class="small ${bottom ? 'on' : ''}" data-side="bottom">Bottom</button>
        <button class="small" data-all title="Show every layer that has content">All</button></div>
      ${solo ? `<div style="padding:2px 10px 6px;color:#fbbf24">Viewing ${esc(solo)} alone · <a href="javascript:void 0" data-unsolo style="color:#fbbf24">all layers</a></div>` : ''}
      ${rows}
      <div style="padding:5px 10px 2px;color:#9ca3af">Other</div>
      <div style="display:flex;align-items:center;gap:7px;padding:2px 10px"><span style="width:11px;height:11px;border:1px solid #e5e5e5;flex:none"></span>
        <a href="javascript:void 0" data-parts style="flex:1;color:${showParts ? '#f3f4f6' : '#8b8b8b'};text-decoration:none">Part outlines</a><span>${showParts ? '👁' : '–'}</span></div>`;
    lp.querySelectorAll('[data-side]').forEach(x => x.onclick = () => { bottom = x.dataset.side === 'bottom'; build(); renderLayers(); });
    lp.querySelector('[data-all]').onclick = () => { solo = null; hidden.clear(); layers.filter(l => !hasContent(l)).forEach(l => hidden.add(l.name)); build(); renderLayers(); };
    lp.querySelector('[data-unsolo]')?.addEventListener('click', () => { solo = null; build(); renderLayers(); });
    lp.querySelector('[data-parts]').onclick = () => { showParts = !showParts; build(); renderLayers(); };
    lp.querySelectorAll('[data-grp]').forEach(x => x.onclick = () => {
      const ls = layers.filter(l => layerKind(l) === x.dataset.grp), allOn = ls.every(l => !hidden.has(l.name));
      ls.forEach(l => (allOn ? hidden.add(l.name) : hidden.delete(l.name))); solo = null; build(); renderLayers();
    });
    lp.querySelectorAll('[data-eye]').forEach(x => x.onclick = () => {
      const n = x.dataset.eye;
      if (solo) { solo = null; hidden.clear(); layers.forEach(l => l.name !== n && hidden.add(l.name)); }
      else if (hidden.has(n)) hidden.delete(n); else hidden.add(n);
      build(); renderLayers();
    });
    lp.querySelectorAll('[data-solo]').forEach(x => x.onclick = () => { solo = solo === x.dataset.solo ? null : x.dataset.solo; current = x.dataset.solo; build(); renderLayers(); });
  }

  /* The pins a net joins; side by side, a pin new since the earlier revision
     is green and a pin it no longer joins is red, struck through. */
  const connects = (ns, nsOld) => {
    const key = q => `${q.comp}.${q.pin}`, now = new Set(ns.pins.map(key)), was = new Set((nsOld?.pins || []).map(key));
    const gone = (nsOld?.pins || []).filter(q => !now.has(key(q)));
    if (!ns.pins.length && !gone.length) return html`<span class="muted">no part pins</span>`;
    return html`${ns.pins.map(q => html`<a href="javascript:void 0" data-pcomp="${q.comp}" class="mono" style="${nsOld && !was.has(key(q)) ? 'color:var(--ok);font-weight:700' : ''}" title="${nsOld && !was.has(key(q)) ? 'New since the earlier revision' : ''}">${key(q)}</a> `)}${gone.map(q => html`<a href="javascript:void 0" data-pcomp="${q.comp}" class="mono" style="color:var(--error);text-decoration:line-through" title="On this net in the earlier revision only">${key(q)}</a> `)}`;
  };
  /* The selected net or part, in a card over the boards, so it is always in
     sight (user, 6 December 2026). Folded: the name and one line; unfolded:
     length by layer, widths, vias and pins, for each revision. */
  function renderSel() {
    const n = shownNet();
    if (!n && !comp && !probe) { selBox.style.display = 'none'; return; }
    selBox.style.display = 'block';
    const selComp = !n && comp && (model.components.find(c => c.ref === comp) || old?.components.find(c => c.ref === comp));
    const compOld = comp && !model.components.some(c => c.ref === comp);
    const ns = n && netSummary(model, n), nsOld = n && old && side ? netSummary(old, n) : null;
    if (!ns && !selComp) {
      setHtml(selBox, html`<div class="small"><b>Probe on.</b> Point at a track, pad or via to see its net and where it connects. Click to keep it.</div>`);
      return;
    }
    const lenRow = (label, a, z) => html`<tr><td>${label}</td>${nsOld ? html`<td class="mono nowrap">${z}</td>` : ''}<td class="mono nowrap">${a}</td></tr>`;
    const layerNames = ns ? [...new Set([...Object.keys(ns.byLayer), ...Object.keys(nsOld?.byLayer || {})])] : [];
    const both = (a, z) => (nsOld ? `${z} → ${a}` : `${a}`);
    const head = ns ? html`${probe && hoverNet ? html`<span class="pill p-info">probe</span> ` : ''}<b>Net <code>${ns.net}</code></b> <span class="small mono">${both(f3(ns.length), f3(nsOld?.length || 0))} mm · ${both(ns.pins.length, nsOld?.pins.length)} pins</span>
        <div class="small" style="margin-top:2px">Connects: ${connects(ns, nsOld)}</div>`
      : html`<b class="mono">${selComp?.ref || comp}</b>${compOld ? html` <span class="pill p-red">removed</span>` : ''}${selComp?.fitted === false ? html` <span class="pill p-red">not fitted</span>` : ''} <span class="small mono">${selComp?.mpn || ''}</span>`;
    setHtml(selBox, html`<div class="row" style="gap:6px;align-items:flex-start;flex-wrap:nowrap">
        <a href="javascript:void 0" data-exp title="${selOpen ? 'Fold' : 'Show the details'}" style="text-decoration:none">${selOpen ? '▾' : '▸'}</a>
        <div style="flex:1;min-width:0">${head}</div>
        <a href="javascript:void 0" data-clear title="Clear the selection" style="text-decoration:none">✕</a></div>
      ${selOpen ? html`<div style="max-height:60vh;overflow:auto;margin-top:4px">
        ${ns ? html`<table class="small">
          <tr><th>mm</th>${nsOld ? html`<th>${tagOld}</th>` : ''}<th>${nsOld ? tagNew : ''}</th></tr>
          ${lenRow('Routed length', f3(ns.length), f3(nsOld?.length || 0))}
          ${layerNames.map(l => lenRow(html`<span style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${colour[l]}"></span> ${l}`, ns.byLayer[l] ? f3(ns.byLayer[l]) : '—', nsOld?.byLayer[l] ? f3(nsOld.byLayer[l]) : '—'))}
          ${lenRow('Track width', ns.widths.join(', ') || '—', nsOld?.widths.join(', ') || '—')}
          ${lenRow('Vias', ns.vias, nsOld?.vias ?? '')}
          ${lenRow('Pins', ns.pins.length, nsOld?.pins.length ?? '')}
        </table>
        ${picked && picked.net === ns.net ? html`<div class="small" style="margin-top:4px">${side ? html`<span class="muted">${picked.role === 'old' ? tagOld : tagNew}:</span> ` : ''}<b>${picked.kind}</b> on ${picked.layer}${picked.width ? html` · width <span class="mono">${f3(picked.width)} mm</span>` : ''}${picked.length ? html` · length <span class="mono">${f3(picked.length)} mm</span>` : ''}${picked.size ? html` · <span class="mono">${picked.size} mm</span>` : ''}${picked.at ? html` · at <span class="mono">X ${f3(picked.at[0])}, Y ${f3(picked.at[1])}</span>` : ''}</div>` : ''}
        <div class="small" style="margin-top:4px">${ns.pins.length} pin(s): ${ns.pins.map(p => html`<a href="javascript:void 0" data-pcomp="${p.comp}" class="mono">${p.comp}.${p.pin}</a> `)}</div>` : ''}
        ${selComp ? html`<div class="small">
          ${selComp.fitted === false ? html`<span class="pill p-red">not fitted${model.variant ? ` in ${model.variant}` : ''}</span><br>` : ''}
          ${selComp.mpn ? html`${selComp.manufacturer ? html`${selComp.manufacturer} ` : ''}<code class="mono">${selComp.mpn}</code>${selComp.lib_id ? html` <span class="muted" title="Library ID in the board file">(${selComp.lib_id})</span>` : ''}<br>` : ''}
          <span class="muted">${selComp.desc || selComp.value || ''}${selComp.desc || selComp.value ? html`<br>` : ''}${selComp.package} · ${selComp.side === 'BOTTOM' ? 'bottom' : 'top'} side · X ${f2(selComp.x)}, Y ${f2(selComp.y)} mm · ${selComp.rot}°${selComp.height ? html` · ${f2(selComp.height)} mm tall` : ''}</span>
          ${Object.keys(selComp.pins || {}).length ? html`<table class="small" style="margin-top:4px">${Object.entries(selComp.pins).sort((a, z) => (+a[0] || 0) - (+z[0] || 0) || String(a[0]).localeCompare(z[0])).map(([p, n]) => html`<tr><td class="mono">${p}</td><td><a href="javascript:void 0" data-pnet="${n}" class="mono">${n}</a></td></tr>`)}</table>` : ''}
          </div>` : ''}
      </div>` : ''}`);
    selBox.querySelector('[data-exp]').onclick = () => { selOpen = !selOpen; renderSel(); };
    selBox.querySelectorAll('[data-pcomp]').forEach(x => x.onclick = () => { selectComp(x.dataset.pcomp, true); });
    selBox.querySelectorAll('[data-pnet]').forEach(x => x.onclick = () => { net = x.dataset.pnet; comp = null; picked = null; paintSelection(); renderPanel(); });
    selBox.querySelectorAll('[data-clear]').forEach(x => x.onclick = () => { net = null; comp = null; picked = null; paintSelection(); renderPanel(); });
  }

  function renderPanel() {
    renderSel();
    const bx = extra();
    if (!bx) return;
    const mhs = model.mounting_holes || [];
    setHtml(bx, html`
      <h3>Board</h3>
      <div class="small">
        <div>Size: <b class="mono">${f2(b.width_mm)} × ${f2(b.height_mm)} mm</b> (${b.area_cm2} cm²)</div>
        <div>Copper layers: <b>${b.layer_count}</b> · Parts: <b>${model.components.length}</b> · Nets: <b>${model.nets.length}</b></div>
        ${b.mh_pitch ? html`<div>Mounting holes: <b>${mhs.length}</b> · Pitch <b class="mono">${b.mh_pitch.dx} × ${b.mh_pitch.dy} mm</b></div>` : ''}
        <div class="muted">Point at copper to see its net. Click to light the whole net${side ? ' on both boards' : ''}.</div>
      </div>
      <div class="row" style="margin:10px 0 6px">
        ${diff ? html`<button class="chip ${tab === 'diff' ? 'on' : ''}" data-t="diff">Changes</button>` : ''}
        <button class="chip ${tab === 'bom' ? 'on' : ''}" data-t="bom">Parts (${model.components.length})</button>
        <button class="chip ${tab === 'nets' ? 'on' : ''}" data-t="nets">Nets (${model.nets.length})</button>
        <button class="chip ${tab === 'holes' ? 'on' : ''}" data-t="holes">Holes (${mhs.length})</button>
      </div>
      ${tab === 'diff' && diff ? html`<div class="small">
        ${diff.size_changed ? html`<div class="note amber">Board size changed: ${diff.old_size.join('×')} → ${diff.new_size.join('×')} mm</div>` : ''}
        <div><b>Parts:</b> +${diff.components.added.length} new, −${diff.components.removed.length} removed, ${diff.components.changed.length} changed</div>
        ${diff.components.added.map(c => html`<div style="color:var(--ok)">+ <a href="javascript:void 0" data-pcomp="${c.ref}">${c.ref}</a> ${c.mpn}</div>`)}
        ${diff.components.removed.map(c => html`<div style="color:var(--error)">− <a href="javascript:void 0" data-pcomp="${c.ref}">${c.ref}</a> ${c.mpn}</div>`)}
        ${diff.components.changed.map(c => html`<div style="color:var(--warn)">↻ <a href="javascript:void 0" data-pcomp="${c.ref}">${c.ref}</a>: ${c.changes.join(', ')}</div>`)}
        <div style="margin-top:6px"><b>Nets:</b> +${diff.nets.added.length} new, −${diff.nets.removed.length} removed, ${diff.nets.changed.length} changed</div>
      </div>` : ''}
      ${tab === 'bom' ? html`<div style="max-height:260px;overflow-y:auto">${model.components.map(c => html`
        <div class="file" style="padding:4px 6px;cursor:pointer;${comp === c.ref ? 'background:var(--accent-soft)' : ''}" data-pcomp="${c.ref}">
          <div class="name"><b class="mono">${c.ref}</b> <span class="small mono muted">${c.mpn || ''}</span>${c.fitted === false ? html` <span class="pill p-red">not fitted</span>` : ''}
            <small>${c.desc || c.value || c.package || ''}</small></div>
        </div>`)}</div>` : ''}
      ${tab === 'nets' ? html`<div style="max-height:260px;overflow-y:auto">${model.nets.map(n => html`
        <div class="file" style="padding:4px 6px;cursor:pointer;${net === n.name ? 'background:var(--accent-soft)' : ''}" data-pnet="${n.name}">
          <div class="name"><b class="mono">${n.name}</b> <small>${n.pins.length} pin(s)</small></div>
        </div>`)}</div>` : ''}
      ${tab === 'holes' ? html`<table class="small"><tr><th>ID</th><th>X</th><th>Y</th><th>Ø</th><th>Type</th></tr>
        ${mhs.map(h => html`<tr><td class="mono">${h.name}</td><td class="mono">${f2(h.x)}</td><td class="mono">${f2(h.y)}</td><td class="mono">${f2(h.d)}</td><td>${h.cutout ? 'board cut-out' : h.plated ? 'PTH' : 'NPTH'}</td></tr>`)}</table>` : ''}
    `);
    bx.querySelectorAll('[data-t]').forEach(x => x.onclick = () => { tab = x.dataset.t; renderPanel(); });
    bx.querySelectorAll('[data-pcomp]').forEach(x => x.onclick = () => { selectComp(x.dataset.pcomp, true); });
    bx.querySelectorAll('[data-pnet]').forEach(x => x.onclick = () => { net = net === x.dataset.pnet ? null : x.dataset.pnet; comp = null; picked = null; paintSelection(); renderPanel(); });
    bx.querySelectorAll('[data-clear]').forEach(x => x.onclick = () => { net = null; comp = null; picked = null; paintSelection(); renderPanel(); });
  }

  /* Centre the view on a board point. */
  const centreOn = (x, y) => {
    const vx = bottom ? minX + maxX - x : x;
    view = { ...view, x: vx - view.w / 2, y: -y - view.h / 2 }; applyView();
  };
  const where = ref => {
    const c = model.components.find(x => x.ref === ref) || diff?.components.removed.find(x => x.ref === ref);
    return c && [c.x, c.y];
  };
  function selectComp(ref, centre) {
    comp = model.components.some(c => c.ref === ref) || old?.components.some(c => c.ref === ref) ? ref : null; net = null; picked = null;
    const p = where(ref);
    if (centre && p) centreOn(p[0], p[1]);
    paintSelection(); renderPanel();
  }

  setHtml(tools, html`
    <button data-lp class="on" title="Layers panel">Layers</button>
    <button data-fit>Fit</button>
    <button data-flip title="View from the other side">Flip side</button>
    <button data-probe title="Point at copper to light its net and where it connects; click to keep it">Probe</button>
    <button data-meas>Measure</button>
    <button data-clr>Clear</button>
    ${diff ? html`<span class="sep"></span><span class="small">Compare with ${tagOld}:</span>
      <button data-m="side" class="${side ? 'on' : ''}" title="The earlier revision on the left, this one on the right; one view for both">Side by side</button>
      <button data-m="one" class="${side ? '' : 'on'}" title="This revision, with the changes marked on it">One board</button>
      <button data-chg class="on" title="Green: new parts. Red: removed parts, where they were. Amber: changed or moved.">Changes: +${diff.components.added.length} −${diff.components.removed.length} ↻${diff.components.changed.length}</button>` : ''}
  `);
  tools.querySelector('[data-fit]').onclick = fit;
  tools.querySelector('[data-probe]').onclick = e => {
    probe = !probe; hoverNet = null;
    e.currentTarget.classList.toggle('on', probe);
    panes.forEach(p => { p.host.style.cursor = probe ? 'crosshair' : ''; });
    paintSelection(); renderSel();
  };
  tools.querySelector('[data-lp]').onclick = e => { panelOpen = !panelOpen; e.currentTarget.classList.toggle('on', panelOpen); renderLayers(); requestAnimationFrame(fit); };
  const chgBtn = tools.querySelector('[data-chg]');
  if (chgBtn) chgBtn.onclick = () => { showDiff = !showDiff; chgBtn.classList.toggle('on', showDiff); refreshDiff(); };
  tools.querySelectorAll('[data-m]').forEach(x => x.onclick = () => {
    side = x.dataset.m === 'side';
    tools.querySelectorAll('[data-m]').forEach(y => y.classList.toggle('on', y === x));
    makePanes(); build(); renderPanel(); requestAnimationFrame(fit);
  });
  tools.querySelector('[data-flip]').onclick = () => { bottom = !bottom; build(); renderLayers(); };
  tools.querySelector('[data-meas]').onclick = e => {
    measure = !measure; picks = [];
    e.currentTarget.classList.toggle('on', measure);
    if (measure) showMeasure(); else badge.style.display = 'none';
    drawMeasure();
  };
  tools.querySelector('[data-clr]').onclick = () => {
    net = null; comp = null; picked = null; picks = []; measure = false; badge.style.display = 'none';
    tools.querySelector('[data-meas]').classList.remove('on'); paintSelection(); drawMeasure(); renderPanel();
  };

  makePanes(); build(); renderLayers(); renderPanel();
  requestAnimationFrame(fit);
  const onResize = () => fit();
  addEventListener('resize', onResize);

  const changes = () => {
    const out = [];
    if (diff.size_changed) out.push({ key: 'board', kind: 'changed', label: 'Board size', detail: `${diff.old_size.join(' × ')} → ${diff.new_size.join(' × ')} mm` });
    diff.components.added.forEach(c => out.push({ key: `part:${c.ref}`, kind: 'added', label: `${c.ref} ${c.mpn || ''}`.trim(), detail: `New part${c.desc ? ': ' + c.desc : ''}` }));
    diff.components.removed.forEach(c => out.push({ key: `part:${c.ref}`, kind: 'removed', label: `${c.ref} ${c.mpn || ''}`.trim(), detail: `Removed${c.desc ? ': ' + c.desc : ''}` }));
    diff.components.changed.forEach(c => out.push({ key: `part:${c.ref}`, kind: c.only_moved ? 'moved' : 'changed', label: `${c.ref} ${c.mpn || ''}`.trim(), detail: c.changes.join('; ') }));
    diff.nets.added.forEach(n => out.push({ key: `net:${n}`, kind: 'added', label: `Net ${n}`, detail: 'New net' }));
    diff.nets.removed.forEach(n => out.push({ key: `net:${n}`, kind: 'removed', label: `Net ${n}`, detail: 'Removed net' }));
    diff.nets.changed.forEach(n => out.push({ key: `net:${n}`, kind: 'changed', label: `Net ${n}`, detail: 'Other pins on this net' }));
    return out;
  };
  /* Pointing at a change lights it on the boards; a click also selects it and
     centres the view (pointing only redraws the change marks, so the list stays still). */
  const focusChange = (key, sticky) => {
    flash = key;
    refreshDiff();
    if (!sticky) return;
    if (key.startsWith('part:')) selectComp(key.slice(5), true);
    else if (key.startsWith('net:')) {
      const n = key.slice(4);
      net = model.nets.some(x => x.name === n) || old?.nets.some(x => x.name === n) ? n : null; comp = null; picked = null; paintSelection(); renderPanel();
    }
  };
  return {
    snapshot: () => ({view, bottom, solo, current, showParts, showDiff, side, net, comp,
      hidden: [...hidden], panelOpen}),
    restore(state) {
      if (!state?.view || !['x','y','w','h'].every(k => Number.isFinite(state.view[k])) ||
          state.view.w <= 0 || state.view.h <= 0 || !Array.isArray(state.hidden)) return;
      ({bottom, solo, current, showParts, showDiff, net, comp, panelOpen} = state);
      side = !!(old && state.side);
      view = {...state.view};
      hidden.clear();
      state.hidden.forEach(name => hidden.add(name));
      flash = hoverNet = picked = null;
      measure = probe = false;
      picks = [];
      badge.style.display = 'none';
      tools.querySelector('[data-lp]').classList.toggle('on', panelOpen);
      tools.querySelectorAll('[data-probe],[data-meas]').forEach(b => b.classList.remove('on'));
      tools.querySelectorAll('[data-m]').forEach(b => b.classList.toggle('on', side === (b.dataset.m === 'side')));
      chgBtn?.classList.toggle('on', showDiff);
      makePanes(); build(); renderLayers(); renderPanel();
    },
    changes: diff ? changes : undefined, focusChange,
    destroy: () => { removeEventListener('resize', onResize); removeEventListener('pointerup', up); removeEventListener('pointermove', onMove); tip.remove(); },
  };
}
