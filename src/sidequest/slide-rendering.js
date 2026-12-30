/* ------------------------------------------------------------------ slide rendering */
const lines = t => String(t || '').split('\n').map(x => x.trim()).filter(Boolean);
const hd = (c, noSub) => `<header class="hd">${c.kicker ? `<div class="kick stext" data-mid="kicker" data-field="kicker">${esc(c.kicker)}</div><br>` : ''}<h2 class="stext" data-mid="title" data-field="title">${esc(c.title || 'Untitled')}</h2>${c.sub && !noSub ? `<br><p class="hsub stext" data-mid="hsub" data-field="sub">${esc(c.sub)}</p>` : ''}</header>`;
/* A line never runs behind an unrelated box, which would make it look connected to that box. */
function clearRoute(pts, a, b, others) {
  const O = others.filter(o => o !== a && o !== b && !['group', 'bar', 'term'].includes(o.shape) && !o.ghost); if (!O.length) return pts;
  const hits = P => { let n = 0; for (let i = 1; i < P.length; i++) { const p = P[i - 1], q = P[i], x0 = Math.min(p.x, q.x), x1 = Math.max(p.x, q.x), y0 = Math.min(p.y, q.y), y1 = Math.max(p.y, q.y); for (const o of O) if (x1 > o.x - 4 && x0 < o.x + o.w + 4 && y1 > o.y - 4 && y0 < o.y + o.h + 4) n++; } return n; };
  if (!hits(pts)) return pts;
  const A = { x: a.x + a.w / 2, y: a.y + a.h / 2 }, B = { x: b.x + b.w / 2, y: b.y + b.h / 2 }, P = (x, y) => ({ x, y }), C = [], gap = 26;
  const r = B.x > A.x, d = B.y > A.y, ax = r ? a.x + a.w : a.x, ay = d ? a.y + a.h : a.y, bx = r ? b.x : b.x + b.w, by = d ? b.y : b.y + b.h;
  if ((B.x - ax) * (r ? 1 : -1) > gap && (by - A.y) * (d ? 1 : -1) > gap) C.push([P(ax, A.y), P(B.x, A.y), P(B.x, by)]);
  if ((bx - A.x) * (r ? 1 : -1) > gap && (B.y - ay) * (d ? 1 : -1) > gap) C.push([P(A.x, ay), P(A.x, B.y), P(bx, B.y)]);
  const xs = O.flatMap(o => [o.x - gap, o.x + o.w + gap]).concat((ax + bx) / 2), ys = O.flatMap(o => [o.y - gap, o.y + o.h + gap]).concat((ay + by) / 2);
  for (const x of xs) for (const [e, f] of [[ax, bx], [a.x + a.w, b.x + b.w], [a.x, b.x]]) if (Math.abs(x - e) > 12 && Math.abs(x - f) > 12 && (x > a.x + a.w || x < a.x) && (x > b.x + b.w || x < b.x)) C.push([P(x > A.x ? a.x + a.w : a.x, A.y), P(x, A.y), P(x, B.y), P(x > B.x ? b.x + b.w : b.x, B.y)]);
  for (const y of ys) if ((y > a.y + a.h + 8 || y < a.y - 8) && (y > b.y + b.h + 8 || y < b.y - 8)) C.push([P(A.x, y > A.y ? a.y + a.h : a.y), P(A.x, y), P(B.x, y), P(B.x, y > B.y ? b.y + b.h : b.y)]);
  const cost = Q => hits(Q) * 5000 + Q.length * 40 + Q.reduce((t, q, i) => i ? t + Math.abs(q.x - Q[i - 1].x) + Math.abs(q.y - Q[i - 1].y) : 0, 0);
  return [pts, ...C].reduce((m, Q) => cost(Q) < cost(m) ? Q : m);
}
function route(a, b, others = []) {
  const ac = { x: a.x + a.w / 2, y: a.y + a.h / 2 }, bc2 = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  let pts;
  if (a.shape === 'bar' || b.shape === 'bar') {
    /* A box over the line drops straight onto it; a box at an end, level with the line, is the
       end of the line (a controller, a gateway); one beyond its end otherwise comes round with an elbow. */
    const bar = a.shape === 'bar' ? a : b, o = bar === a ? b : a, oc = bar === a ? bc2 : ac, above = oc.y < bar.y, by = above ? bar.y : bar.y + bar.h, my = bar.y + bar.h / 2;
    if (oc.x >= bar.x + 12 && oc.x <= bar.x + bar.w - 12) { const oy = above ? o.y + o.h : o.y; pts = [{ x: oc.x, y: oy }, { x: oc.x, y: by }]; }
    else if (o.y < my && o.y + o.h > my && (o.x + o.w <= bar.x + 4 || o.x >= bar.x + bar.w - 4)) { const left = o.x + o.w <= bar.x + 4; pts = [{ x: left ? o.x + o.w : o.x, y: my }, { x: left ? bar.x : bar.x + bar.w, y: my }]; }
    else { const left = oc.x < bar.x, x = left ? bar.x + 24 : bar.x + bar.w - 24; pts = [{ x: left ? o.x + o.w : o.x, y: oc.y }, { x, y: oc.y }, { x, y: by }]; }
    if (bar === a) pts.reverse();
  } else {
    const dx = bc2.x - ac.x, dy = bc2.y - ac.y;
    if (Math.abs(dx) - (a.w + b.w) / 2 >= Math.abs(dy) - (a.h + b.h) / 2) {
      const r = dx > 0, p1 = { x: r ? a.x + a.w : a.x, y: ac.y }, p2 = { x: r ? b.x : b.x + b.w, y: bc2.y }, mx = (p1.x + p2.x) / 2;
      pts = Math.abs(p1.y - p2.y) < 2 ? [p1, { x: p2.x, y: p1.y }] : [p1, { x: mx, y: p1.y }, { x: mx, y: p2.y }, p2];
    } else {
      const d = dy > 0, p1 = { x: ac.x, y: d ? a.y + a.h : a.y }, p2 = { x: bc2.x, y: d ? b.y : b.y + b.h }, my = (p1.y + p2.y) / 2;
      pts = Math.abs(p1.x - p2.x) < 2 ? [p1, { x: p1.x, y: p2.y }] : [p1, { x: p1.x, y: my }, { x: p2.x, y: my }, p2];
    }
  }
  return roundPath(a.shape === 'bar' || b.shape === 'bar' ? pts : clearRoute(pts, a, b, others));
}
/* Wires into a Ranges box each end at the row they supply. They turn in lanes of their own, in an
   order that keeps them from crossing, so each can be followed back to its source. */
function slotRoutes(dg, run, boxes) {
  const out = new Map(), sets = new Map();
  for (const l of dg.links) { const a = boxes.get(l.from), b = boxes.get(l.to), y = a && b ? inputSlotY(run, l.from, l.to, b.h) : null; if (y !== null) { if (!sets.has(b)) sets.set(b, []); sets.get(b).push({ l, a, b, y: b.y + y, sy: a.y + a.h / 2 }); } }
  for (const [b, list] of sets) {
    const ahead = list.filter(x => x.a.x + x.a.w <= b.x - 24), behind = list.filter(x => !ahead.includes(x)), turn = ahead.filter(x => Math.abs(x.y - x.sy) >= 2);
    const down = turn.filter(x => x.y > x.sy).sort((p, q) => p.y - q.y), up = turn.filter(x => x.y < x.sy).sort((p, q) => q.y - p.y), lanes = [...down, ...up];
    const gap = b.x - Math.max(b.x - 400, ...ahead.map(x => x.a.x + x.a.w)), step = Math.min(22, gap / (lanes.length + 1)), first = b.x - Math.min(Math.max(34, step), gap - step * lanes.length);
    const O = dg.boxes.filter(o => o !== b && !['group', 'bar', 'term'].includes(o.shape) && !o.ghost);
    const clear = (x, e) => O.every(o => o === e.a || !(x > o.x - 6 && x < o.x + o.w + 6 && Math.max(e.y, e.sy) > o.y - 6 && Math.min(e.y, e.sy) < o.y + o.h + 6) && !(o.x < x && o.x + o.w > e.a.x + e.a.w && e.sy > o.y - 4 && e.sy < o.y + o.h + 4) && !(o.x + o.w > x && o.x < b.x && e.y > o.y - 4 && e.y < o.y + o.h + 4));
    for (const e of ahead) {
      const i = lanes.indexOf(e), from = e.a.x + e.a.w, P = (x, y) => ({ x, y });
      if (i < 0) { out.set(e.l.id, [P(from, e.sy), P(b.x, e.sy)]); continue; }
      let x = first - i * step; if (!clear(x, e)) for (let t = b.x - 14; t > from + 12; t -= 11) if (clear(t, e)) { x = t; break; }
      out.set(e.l.id, [P(from, e.sy), P(x, e.sy), P(x, e.y), P(b.x, e.y)]);
    }
    behind.forEach((e, i) => { const x = Math.min(e.a.x, b.x) - 34 - (lanes.length + i) * 18; out.set(e.l.id, [{ x: e.a.x, y: e.sy }, { x, y: e.sy }, { x, y: e.y }, { x: b.x, y: e.y }]); });
  }
  return out;
}
/* A polyline with rounded corners, the middle of its longest run (for the tag) and its end angle (for the arrow). */
function roundPath(pts, rad = 18) {
  let d = `M${pts[0].x},${pts[0].y}`;
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i], q = pts[i - 1], n = pts[i + 1];
    if (!n) { d += ` L${p.x},${p.y}`; break; }
    const l1 = Math.hypot(p.x - q.x, p.y - q.y), l2 = Math.hypot(n.x - p.x, n.y - p.y), r = Math.min(rad, l1 / 2, l2 / 2);
    d += ` L${p.x - (p.x - q.x) / (l1 || 1) * r},${p.y - (p.y - q.y) / (l1 || 1) * r} Q${p.x},${p.y} ${p.x + (n.x - p.x) / (l2 || 1) * r},${p.y + (n.y - p.y) / (l2 || 1) * r}`;
  }
  let bi = 0, bl = -1; for (let i = 0; i < pts.length - 1; i++) { const l = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y); if (l > bl) { bl = l; bi = i; } }
  const e = pts[pts.length - 1], f = pts[pts.length - 2], ang = Math.atan2(e.y - f.y, e.x - f.x);
  return { d, mx: (pts[bi].x + pts[bi + 1].x) / 2, my: (pts[bi].y + pts[bi + 1].y) / 2, end: e, ang };
}
/* The rectangle the whole diagram covers: its boxes and any routed lines. */
function dgBounds(dg) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  for (const b of dg.boxes) if (!b.ghost) { add(b.x, b.y); add(b.x + b.w, b.y + b.h); }
  for (const l of dg.links) if (!l.ghost) for (const q of [...(l.pts || []), ...(l.extra || []).flat()]) add(q[0], q[1]);
  for(const stroke of dg.diagramInk||[])if(validInkStroke(stroke)){
    const b=inkBounds([stroke]);add(b.x,b.y);add(b.x+b.w,b.y+b.h);
  }
  return x0 === Infinity ? { x: 0, y: 0, w: 0, h: 0 } : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
/* Move and scale the whole diagram: every box, and the routed lines with them. */
function dgTransform(dg, src, ax, ay, k, dx = 0, dy = 0) {
  const T = (x, y) => [Math.round(ax + (x - ax) * k + dx), Math.round(ay + (y - ay) * k + dy)];
  src.boxes.forEach((b0, i) => { const b = dg.boxes[i], [x, y] = T(b0.x, b0.y); b.x = x; b.y = y; b.w = Math.max(4, Math.round(b0.w * k)); b.h = Math.max(4, Math.round(b0.h * k)); });
  src.links.forEach((l0, i) => { const l = dg.links[i]; if (l0.pts) l.pts = l0.pts.map(q => T(q[0], q[1])); if (l0.extra) l.extra = l0.extra.map(e => e.map(q => T(q[0], q[1]))); });
  if(src.diagramInk)dg.diagramInk=src.diagramInk.filter(validInkStroke).map(({color,points})=>({color,points:points.map(([x,y,w])=>[ax+(x-ax)*k+dx,ay+(y-ay)*k+dy,w*k])}));
  dg.frame = dgBounds(dg);
}
/* The space a diagram has on its template. */
const dgRegion = tpl => tpl === 'diagram-notes' ? { x: 80, y: 225, w: 960, h: 630 } : { x: 70, y: 220, w: 1460, h: 640 };
function dgFit(s, how) {
  const dg = s.c.diagram, f = dgBounds(dg), R = dgRegion(s.template); if (!f.w) return;
  const k = how === 'fit' ? Math.min(R.w / f.w, R.h / f.h, 4) : how === 'grow' ? 1.1 : how === 'shrink' ? 1 / 1.1 : 1;
  const nw = f.w * k, nh = f.h * k, cx = how === 'fit' || how === 'centre' ? R.x + (R.w - nw) / 2 : f.x + (f.w - nw) / 2, cy = how === 'fit' || how === 'centre' ? R.y + (R.h - nh) / 2 : f.y + (f.h - nh) / 2;
  mutate(() => { dgTransform(dg, clone(dg), f.x, f.y, k, cx - f.x, cy - f.y); st.edSel = 'dg'; });
}
function deleteDiagram(s) {
  const n = s.c.diagram.boxes.length;
  mutate(() => { s.c.diagram = { boxes: [], links: [] }; delete s.c.lb; st.edSel = null; });
  toast(`Diagram removed (${n} box${n === 1 ? '' : 'es'}). Ctrl+Z brings it back`);
}
/* How far a point is from a box (0 on or inside it). */
const boxDist = (p, b) => Math.hypot(Math.max(b.x - p[0], 0, p[0] - b.x - b.w), Math.max(b.y - p[1], 0, p[1] - b.y - b.h));
/* Text that fits its box: the largest size, up to the target, at which the label wraps into the box. */
function fitFont(label, w, h, target, min = 9) {
  const words = String(label || '').split(/\s+/).filter(Boolean); if (!words.length) return target;
  for (let f = target; f > min; f -= .5) {
    const cw = f * .56, perLine = Math.max(1, Math.floor(w / cw));
    if (Math.max(...words.map(x => x.length)) > perLine) continue;
    let lines = 1, len = 0; for (const x of words) { if (len && len + 1 + x.length > perLine) { lines++; len = x.length; } else len += (len ? 1 : 0) + x.length; }
    if (lines * f * 1.18 <= h) return f;
  }
  return min;
}
const r1 = v => Math.round(v * 10) / 10, rh = v => Math.round(v * 2) / 2;
const ctr = b => ({x:b.x+b.w/2,y:b.y+b.h/2}), snap = v => Math.round(v/10)*10, SP = 17;
function drawingTools(doc) {
  const byId = id => doc.nodes.find(n => n.id === id);
/* @inline shared/shapes.js */
/* @inline shared/endpoints.js */
/* @inline shared/ports.js */
/* @inline shared/bus.js */
/* @inline shared/caps.js */

  function check() {
    const TPL = new Map(), tagOf = e => doc.tags.find(t => t.id === e.tag);
    const edgeById = id => doc.edges.find(e => e.id === id);
    const routeOf = e => e.route || (e.bus || e.taps?.length ? 'bus' : 'ortho');
    const schedule = () => ({problems:[]}); // A wiring exercise has no project schedule.
/* @inline shared/compatibility.js */
/* @inline shared/choices.js */
/* @inline shared/rules.js */

    return runChecks();
  }
  function bus(e,nodes) {
    const it = {e,ends:nodes.map(n => ({n,nid:n.id,box:n}))};
    const result = busLineGeom(it);
    return result.paths.map(p => p.pts);
  }
  return {check,bus,busCaps,endsOf,shapeSVG,busEnd};
}
const checkWiring = d => drawingTools(d).check();
const {shapeSVG,endsOf} = drawingTools({nodes:[]});
/* @inline shared/signal-trace.js */
function diagramHTML(dg, edit, marks) {
  const tools = drawingTools({nodes:dg.boxes});

  const bx = new Map(dg.boxes.map(b => [b.id, b]));
  /* Text, borders, tags and lines follow the drawing's density: hand-placed slide boxes (about
     110 high) keep the full size; a dense drawing from Linkboard gets proportionally smaller type,
     nudged up for legibility and shrunk per box until each label fits. */
  const hs = dg.boxes.filter(b => !b.ghost && !['group', 'bar', 'term'].includes(b.shape)).map(b => b.h).sort((p, q) => p - q);
  const ts = clamp((hs[hs.length >> 1] || 110) / 110, .3, 1.15), lw = Math.max(2, 5 * ts);
  let svg = `<svg class="dlinks" viewBox="0 0 1600 900">`, pills = '';
  const logic = dg.logic ? seedRun(Decisions.create(dg.logic)) : null, slots = slotRoutes(dg, logic, bx);
  for (const l of dg.links) {
    const a = bx.get(l.from), b = bx.get(l.to); if (!a || !b) continue;
    /* Linkboard's own route, while both ends still touch their boxes (move a box and the slide routes it afresh) */
    if (l.spine) {
      if (l.spine === 'drop') continue;
      const pts = l.pts, A = {x:pts[0][0],y:pts[0][1]}, B = {x:pts[1][0],y:pts[1][1]};
      const H = A.y === B.y, c = PAL[l.color] || PAL.slate;
      const d = [pts,...l.extra].map(path => roundPath(path.map(([x,y]) => ({x,y})),0).d).join('');
      const caps = tools.busCaps({bl:{A,B,H},e:l.source},'bus',1,false);
      const arrows = [[A,'a',H ? 180 : -90],[B,'b',H ? 0 : 90]].map(([pt,end,angle]) =>
        tools.busEnd(l.source,end).cap === 'arrow' ? `<path transform="translate(${pt.x} ${pt.y}) rotate(${angle})" d="M0 0 L-14 -7 L-14 7 Z"/>` : '').join('');
      svg += `<g data-lid="${l.id}" style="--c:${c};fill:${c}"><path class="dlink-hit" data-link="${l.id}" d="${d}"/><path class="dl ${l.style}" d="${d}" style="stroke-width:${lw}"/>${caps}${arrows}</g>`;
      if (l.label) pills += `<div class="dpill" data-mid="l:${l.id}" data-pl="${l.id}" style="left:${(A.x+B.x)/2}px;top:${(A.y+B.y)/2}px;--c:${c}">${esc(l.label)}</div>`;
      continue;
    }
    const own = l.pts?.length >= 2 && boxDist(l.pts[0], a) < 6 && boxDist(l.pts[l.pts.length - 1], b) < 6 && (!slots.has(l.id) || Math.abs(l.pts.at(-1)[1] - slots.get(l.id).at(-1).y) < 6);
    const r = own ? roundPath(l.pts.map(q => ({ x: q[0], y: q[1] })), 18 * ts) : slots.has(l.id) ? roundPath(slots.get(l.id), 12 * ts) : route(a, b, dg.boxes), c = PAL[l.color] || PAL.slate, sel = edit && st.edSel === 'l:' + l.id;
    const extra = own ? (l.extra || []).map(e => roundPath(e.map(q => ({ x: q[0], y: q[1] })), 18 * ts).d).join('') : '';
    svg += `<g data-lid="${l.id}"${l.ghost ? ' class="ghost"' : ''} style="--c:${c}"><path class="dlink-hit" data-link="${l.id}" d="${r.d}${extra}"/><path class="dl ${l.style || ''}${sel ? ' sel' : ''}" style="stroke-width:${lw.toFixed(1)}px" d="${r.d}${extra}"/>`;
    if (l.arrow !== false && b.shape !== 'bar') { const s = Math.max(8, 16 * ts), a1 = r.ang + 2.6, a2 = r.ang - 2.6; svg += `<path class="darrow" d="M${r.end.x},${r.end.y} L${r.end.x + Math.cos(a1) * s},${r.end.y + Math.sin(a1) * s} L${r.end.x + Math.cos(a2) * s},${r.end.y + Math.sin(a2) * s}Z"/>`; }
    if (l.direction === 'both' && l.pts?.length && own) {
      const [[x,y],[nx,ny]] = l.pts, angle = Math.atan2(y-ny,x-nx)*180/Math.PI;
      svg += `<path class="darrow" transform="translate(${x} ${y}) rotate(${angle}) scale(${ts})" d="M0 0 L-14 -8 L-14 8 Z"/>`;
    }
    if (own) for (const [label,pt] of [[l.fromLabel,l.pts[0]],[l.toLabel,l.pts.at(-1)]]) {
      if (label) svg += `<text x="${pt[0]}" y="${pt[1]-6}" font-size="${Math.max(10,16*ts)}" fill="var(--s-ink)">${esc(label)}</text>`;
    }
    svg += '</g>';
    if (l.label && !l.ghost) pills += `<div class="dpill" data-mid="l:${l.id}" data-pl="${l.id}" style="left:${r.mx}px;top:${r.my}px;--c:${c}">${esc(l.label)}</div>`;
  }
  /* groups first, the biggest at the back, so a group inside a group sits on top of it */
  const isG = b => b.shape === 'group', tab = ts < .8;
  const boxes = [...dg.boxes].sort((a, b) => isG(b) - isG(a) || (isG(a) && isG(b) ? b.w * b.h - a.w * a.h : 0)).map(b => { const m = marks?.get(b.id);
    const rule=logic&&blockSummary(logic,b.id);
    const own=logic?.nodes.get(b.id)?.logic, sum=own?.op==='add'&&!(own.shared&&b.w>=180);
    const title=sum?` title="${esc(b.label)}"`:'';
    const op=logic?.nodes.get(b.id)?.logic.op,still=['dice','histogram','plot'].includes(op)&&b.h>90?`<svg class="chance-still" viewBox="0 0 ${+b.w} ${+b.h}"><g transform="translate(${b.w*.07},${b.h*.2})">${chanceStill(logic,b.id,b.w*.86,b.h*(op==='dice'?.6:.7),PAL[b.color]||PAL.slate)}</g></svg>`:op==='ranges'?`<svg class="chance-still ranges-still" viewBox="0 0 ${+b.w} ${+b.h}" role="img" aria-label="${esc(rangesText(logic,b.id))}">${rangesSVG(logic,b.id,+b.w,+b.h,{colour:PAL[b.color]||PAL.slate,ink:'var(--s-ink)'})}</svg>`:'';
    if(sum)b={...b,label:'Σ',sub:''};
    else if(op==='ranges')b={...b,label:'',sub:''};
    else if(rule)b={...b,sub:rule};
    const pad = [10 * ts, 16 * ts], bw = Math.max(1.5, 3 * ts), target = clamp(30 * ts * 1.3, 11, 30);
    const venn = !own && vennLabel(dg, b, target);
    const f = venn ? venn.f : isG(b) ? clamp(24 * ts * 1.3, 11, 24) : b.shape === 'bar' ? clamp(22 * ts * 1.2, 11, 22) : fitFont(b.label, b.w - 2 * (pad[1] + bw), (b.h - 2 * (pad[0] + bw)) * (b.sub ? .66 : 1), still ? Math.min(target, 24) : target);
    const sty = ts < .999 ? `;--ts:${ts.toFixed(3)};padding:${pad[0].toFixed(1)}px ${pad[1].toFixed(1)}px;border-width:${bw.toFixed(1)}px;border-radius:${b.shape === 'pill' || b.shape === 'circle' ? '' : (22 * ts).toFixed(1) + 'px'}` : '';
    const native = b.lbShape && !isG(b) && !['rounded','pill','ellipse','note'].includes(b.lbShape);
    const silhouette = native ? `<svg viewBox="0 0 ${+b.w} ${+b.h}" preserveAspectRatio="none">${shapeSVG(b.lbShape,clamp(+b.w,1,5000),clamp(+b.h,1,5000))}</svg>` : '';
    return `<div class="dbox${native ? ' native-shape' : ''}${venn ? ' venn' : ''} sh-${b.shape || 'rounded'}${b.ghost ? ' ghost' : ''}${isG(b) && tab ? ' tabbed' : ''}${edit && st.edSel === 'b:' + b.id ? ' sel' : ''}${m ? ' sq-anchor' : ''}${still ? ' has-still' : ''}" data-mid="b:${b.id}" data-bid="${b.id}"${title} style="left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px;--c:${PAL[b.color] || PAL.slate}${m ? `;--qc:${m.color}` : ''}${sty}">${silhouette}${still}${b.shape === 'term' ? '' : `<div class="dl1"${venn ? ` style="${venn.style}"` : f !== 30 ? ` style="font-size:${f.toFixed(1)}px"` : ''}>${esc(b.label)}</div>`}${b.sub && !venn ? `<div class="ds"${f !== 30 ? ` style="font-size:${Math.max(9, f * .66).toFixed(1)}px"` : ''}>${esc(b.sub)}</div>` : ''}${m ? `<div class="sqb" data-choice="${m.i}" title="Side quest ${m.i + 1}: ${esc(m.label)}">${m.i + 1}</div>` : ''}${edit ? '<div class="dhandle" title="Drag to another box to connect"></div>' : ''}</div>`; }).join('');
  if(dg.diagramInk?.length)svg+=`<g class="slide-ink" fill="none" stroke-linecap="round" stroke-linejoin="round" pointer-events="none">${diagramStrokesSVG(dg.diagramInk.filter(validInkStroke))}</g>`;
  const groups = boxes; // groups sorted first so they sit underneath
  /* In the editor the whole diagram has a frame: click empty space inside it (or its tab) to pick
     the diagram up as one thing, then drag to move it, drag a corner to resize it, Delete to remove it. */
  let frame = '';
  if (edit && dg.boxes.length) { const f = dgBounds(dg), on = st.edSel === 'dg', P = 16;
    frame = `<div class="dgframe${on ? ' sel' : ''}" data-dgframe style="left:${f.x - P}px;top:${f.y - P}px;width:${f.w + 2 * P}px;height:${f.h + 2 * P}px"><div class="dgtab" data-dgframe title="Select the whole diagram (Ctrl+A)">Diagram · ${dg.boxes.length} box${dg.boxes.length === 1 ? '' : 'es'}</div>${on ? ['nw', 'ne', 'sw', 'se'].map(c => `<div class="dgh ${c}" data-dgh="${c}" title="Drag to resize the whole diagram"></div>`).join('') : ''}</div>`; }
  return `<div class="dg"${ts < .999 ? ` style="--ts:${ts.toFixed(3)}"` : ''}>${frame}${svg}</svg>${groups}${vennNamesHTML(dg, edit, clamp(30 * ts * 1.3, 11, 30))}${pills}</div>`;
}
/* Signposts: a side quest that explains a box on the slide marks that box with its number;
   the others are numbered tabs at the slide's edge. The number is the key that takes it. */
function signposts(s) {
  const a = A || reA(), dia = ['diagram', 'diagram-notes'].includes(s.template), ids = new Set(dia ? s.c.diagram.boxes.filter(b => !['bar', 'term'].includes(b.shape)).map(b => b.id) : []);
  const marks = new Map(), tabs = [];
  s.detours.forEach((d, i) => { const to = S(d.to); if (!to || i > 8) return;
    const x = { i, color: a.quest.get(d.to)?.color || '#818cf8', label: d.label || sceneName(to), kind: kindName(a.quest.get(d.to)) };
    if (d.anchor && ids.has(d.anchor) && !marks.has(d.anchor)) marks.set(d.anchor, x); else tabs.push(x); });
  return { marks, tabs };
}
const listLI = (t, edit) => lines(t).map(x => `<li>${esc(x)}</li>`).join('') || (edit ? '<li class="ph">Click to add points</li>' : '');
function slideHTML(s, opt = {}) {
  const c = s.c, t = s.template, sg = (opt.present || opt.edit) && deck.signposts !== 'off' ? signposts(s) : null;
  let h = '';
  if (t === 'title') h = `<div class="t-title"><div class="rule"></div>${c.kicker ? `<div class="kick stext" data-mid="kicker" data-field="kicker">${esc(c.kicker)}</div><br>` : ''}<h1 class="stext" data-mid="title" data-field="title">${esc(c.title || 'Title')}</h1><br><p class="sub stext" data-mid="sub" data-field="sub">${esc(c.sub)}</p></div>`;
  else if (t === 'section') h = `<div class="t-section"><div class="big stext" data-mid="kicker" data-field="kicker">${esc(c.kicker || '01')}</div><br><h1 class="stext" data-mid="title" data-field="title" style="font-size:90px">${esc(c.title || 'Section')}</h1><br><p class="sub stext" data-mid="sub" data-field="sub">${esc(c.sub)}</p></div>`;
  else if (t === 'bullets') h = hd(c) + `<ul class="pts" data-mid="body" data-list="body">${listLI(c.body, opt.edit)}</ul>`;
  else if (t === 'diagram') h = hd(c) + diagramHTML(c.diagram, opt.edit, sg?.marks);
  else if (t === 'diagram-notes') h = hd(c) + diagramHTML(c.diagram, opt.edit, sg?.marks) + `<ul class="pts side" data-mid="body" data-list="body">${listLI(c.body, opt.edit)}</ul>`;
  else if (t === 'stat') h = hd({ ...c, title: c.title }, true) + `<div class="stat stext" data-mid="stat" data-field="stat">${esc(c.stat || '42')}</div><div class="statl stext" data-mid="statl" data-field="statLabel">${esc(c.statLabel)}</div><div class="stat-sub stext" data-field="sub">${esc(c.sub)}</div>`;
  else if (t === 'quote') h = `<div class="quote stext" data-mid="quote" data-field="quote">${esc(c.quote || 'A quote worth hearing.')}</div><div class="cite stext" data-field="cite">${c.cite ? '— ' + esc(c.cite) : ''}</div>`;
  else if (t === 'compare') h = hd(c) + `<div class="cmp"><div class="col" data-mid="cmpL"><h3 class="stext" data-field="leftTitle">${esc(c.leftTitle || 'Option A')}</h3><ul data-list="left">${listLI(c.left, opt.edit)}</ul></div><div class="col" data-mid="cmpR"><h3 class="stext" data-field="rightTitle">${esc(c.rightTitle || 'Option B')}</h3><ul data-list="right">${listLI(c.right, opt.edit)}</ul></div></div>`;
  else if (t === 'agenda') {
    const T = (A || reA()).T, keys = T.filter(x => x.key && !x.hidden && x.template !== 'title' && x.template !== 'agenda'), pos = opt.at ? (A.tIdx.get(opt.at) ?? -1) : -1;
    h = hd(c) + `<div class="agenda" data-mid="body">${keys.map((k, i) => { const ki = A.tIdx.get(k.id); return `<div class="ai${pos > ki ? ' done' : ''}${pos === ki ? ' now' : ''}"><span class="n">${String(i + 1).padStart(2, '0')}</span>${esc(sceneName(k))}</div>`; }).join('') || '<div class="ai">Mark main-path slides as key points to fill the agenda</div>'}</div>`;
  } else if (t === 'signal' || t === 'proto' || t === 'document') h = hd(c) + `<div class="dv dv-${t}" data-mid="dv" data-sid="${s.id}">${dvStatic(s)}</div>`;
  else if (t === 'wipe') h = hd(c) + wipeHTML(s);
  else if (t === 'firmware') h = hd(c) + firmwareSlideHTML(s);
  else if (t === 'chart') h = hd(c) + (plotsOf(s).length ? '' : plotPlaceholder(opt.edit));
  else if (t === 'values') h = hd(c) + valuesHTML(s, opt.edit);
  else if (KINDS[t]) h = hd(c) + KINDS[t].html(s, opt);
  else if (t === 'questions') {
    /* A card's title and subtitle are its stub's own title and subtitle, so editing either here edits that slide. */
    const q = (A || reA()).quest, n = s.detours.length + (s.next ? 1 : 0) + (opt.edit ? 1 : 0), seen = opt.present && PR.on ? new Set([...PR.hist.map(h => h.id), PR.id]) : new Set();
    h = hd(c) + `<div class="choices${n > 4 ? ' c3' : ''}${n > 6 ? ' compact' : ''}">${s.detours.map((d, i) => { const info = q.get(d.to), t2 = S(d.to), own = hubOwn(s, d), sub = own ? t2.c.sub : '';
      const done = info && info.steps.some(x => seen.has(x.id)), note = info ? (info.rejoin === s ? `${info.steps.length} scene${info.steps.length === 1 ? '' : 's'}, then back here` : questNote(info)) : sceneName(t2);
      return `<div class="choice${done ? ' done' : ''}" data-choice="${i}" style="--qc:${info?.color || '#818cf8'}"><div class="k">${done ? '✓' : i + 1}</div><div class="cb"><b${own ? ' data-ct' : ''}>${esc(d.label || sceneName(t2))}</b>${sub || (opt.edit && own) ? `<span class="cs${sub ? '' : ' ph'}" data-cs>${esc(sub || 'Add a subtitle')}</span>` : ''}<small>${done ? 'covered · ' : ''}${esc(note)}</small></div></div>`; }).join('')}${s.next ? `<div class="choice cont" data-choice="next"><div class="k">→</div><div class="cb"><b>Carry on</b><small>${esc(sceneName(S(s.next)))}</small></div></div>` : ''}${opt.edit ? '<div class="choice add" data-hubadd><div class="k">＋</div><div class="cb"><b>Add a choice</b><small>a stub: extra slides, then on to the next one</small></div></div>' : ''}</div>`;
  }
  /* Pictures sit on any slide, in front of the content or behind it. A tinted one takes the
     theme's ink or accent colour, so a logo or line drawing suits every theme. */
  const pics = front => (c.images || []).filter(im => (im.z === 'back') !== front).map(im => { const tc = im.tint === 'ink' ? 'var(--s-ink)' : im.tint === 'accent' ? 'var(--s-accent)' : '';
    return `<div class="simg${front ? '' : ' back'}${tc ? ' tint' : ''}${opt.edit && st.edSel === 'i:' + im.id ? ' sel' : ''}" data-mid="i:${im.id}" data-iid="${im.id}" style="left:${im.x}px;top:${im.y}px;width:${im.w}px;height:${im.h}px${tc ? `;--tc:${tc};--im:url('${im.src}')` : ''}">${tc ? '' : `<img src="${im.src}" alt="" draggable="false">`}${opt.edit ? '<div class="ihandle" title="Drag to resize"></div>' : ''}</div>`; }).join('');
  h = pics(false) + plotsHTML(s, false, opt) + itemsHTML(s, false, opt) + h + plotsHTML(s, true, opt) + itemsHTML(s, true, opt) + pics(true) + layersHTML(s, opt);
  const no = opt.num && !s.hidden ? `<div class="slno">${esc(opt.num)}</div>` : '';
  const tabs = sg && sg.tabs.length && t !== 'questions' ? `<div class="sqtabs">${sg.tabs.map(x => `<div class="sqt" data-choice="${x.i}" style="--qc:${x.color}" title="Side quest ${x.i + 1}"><b>${x.i + 1}</b><span><small>${x.kind}</small>${esc(x.label)}</span></div>`).join('')}</div>` : '';
  return h + buttonsHTML(s) + tabs + no;
}
function makeSlide(s, opt = {}) {
  const el = document.createElement('div');
  el.className = `slide th-${deck.theme} signs-${deck.signposts || 'badges'} dens-${densityOf(s)}${s.template === 'document' ? ' docfull' : ''}${opt.edit ? ' edit' : ''}${opt.edit && st.lbPick && s.c.lb ? ' lbpick' : ''}`; el.dataset.sid = s.id;
  const bs = brandStyle(); if (bs) el.style.cssText = bs;
  el.innerHTML = slideHTML(s, opt) + brandHTML(s, opt);
  fillTokens(el);
  applyLayers(el, s, opt);
  if (opt.edit || opt.present && PR.on) { mountValues(el, s, !!opt.edit); mountKinds(el, s, !!opt.edit); } else el.querySelectorAll('.vals,.vbtns').forEach(x => { x.inert = true; });
  if (opt.present) { addPulloutPins(el,s); if(PR.on)mountDecisionSlide(el,s); }
  if (opt.present && isPuzzle(s) && el.querySelector('.dg')) {
    el.classList.add('pzon'); el.querySelector('.dg .dlinks').insertAdjacentHTML('afterend', `<svg class="pzwires" viewBox="0 0 ${W} ${H}"></svg>`);
    el.insertAdjacentHTML('beforeend', `<div class="pzbar"><b>Wire it yourself</b><span class="pzs"></span><button data-pz="check">Check</button><button data-pz="reveal">Show the answer</button><button data-pz="reset" title="Take every wire away">Start again</button></div>`);
    pzDraw(el);
  }
  return el;
}
function slideNum(s) { const a = A || reA(); if (s.hidden) return '–'; if (a.tIdx.has(s.id)) return String(trunkNo(s.id)); const q = a.quest.get(s.id), L = n => String.fromCharCode(97 + n); return q ? `${trunkNo(q.from.id)}${q.many ? L(q.qn) + (q.step ? q.step + 1 : '') : L(q.step)}` : ''; }

