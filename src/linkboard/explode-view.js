/* ------------------------------------------------------------------ exploded architecture view
   Temporarily spreads out a nested container's contents across the canvas while retaining
   external connections, without mutating saved document coordinates or undo history. */
let explodeRaf = null;

function isExplodedMember(id) {
  return !!view.exploded?.members?.has(id);
}

function explodeLayout(root) {
  const desc = descendants(root.id);
  const members = new Set([root.id, ...desc.map(n => n.id)]);
  const orig = new Map();
  for (const n of doc.nodes) orig.set(n.id, { x: n.x, y: n.y, w: n.w, h: n.h });
  const rootOrig = box(root);
  const rc = ctr(rootOrig);

  // Use each descendant's uncollapsed dimensions so even a collapsed subsystem expands cleanly.
  const leaves = desc.filter(n => !isContainer(n));
  const subConts = desc.filter(n => isContainer(n));
  const items = leaves.length ? leaves : desc;
  const placed = new Map();

  // Preserve relative geometry by scaling offsets outward from the container's centre.
  const scale = items.length <= 2 ? 1.55 : items.length <= 5 ? 1.75 : 1.95;
  for (const n of items) {
    const c = { x: n.x + n.w / 2, y: n.y + n.h / 2 };
    let dx = c.x - rc.x, dy = c.y - rc.y;
    if (Math.hypot(dx, dy) < 1) { dx = 1; dy = 0; }
    const cx = rc.x + dx * scale, cy = rc.y + dy * scale;
    placed.set(n.id, { x: snap(cx - n.w / 2), y: snap(cy - n.h / 2), w: n.w, h: n.h });
  }

  // Iterative overlap separation with generous breathing room for routed bundles & labels.
  const gap = 54;
  const ids = items.map(n => n.id);
  for (let pass = 0; pass < 24; pass++) {
    let moved = false;
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const a = placed.get(ids[i]), b = placed.get(ids[j]);
        const ox = Math.min(a.x + a.w + gap, b.x + b.w + gap) - Math.max(a.x, b.x);
        const oy = Math.min(a.y + a.h + gap, b.y + b.h + gap) - Math.max(a.y, b.y);
        if (ox > 0 && oy > 0) {
          moved = true;
          const ac = ctr(a), bc = ctr(b);
          if (ox <= oy) {
            const s = (bc.x >= ac.x ? 1 : -1) * (ox / 2 + 2);
            a.x -= s; b.x += s;
          } else {
            const s = (bc.y >= ac.y ? 1 : -1) * (oy / 2 + 2);
            a.y -= s; b.y += s;
          }
        }
      }
    }
    if (!moved) break;
  }

  // Fit intermediate sub-containers around their exploded children (bottom-up).
  subConts.sort((a, b) => depth(b) - depth(a));
  for (const sc of subConts) {
    const ch = kids(sc.id).map(k => placed.get(k.id)).filter(Boolean);
    if (!ch.length) { placed.set(sc.id, { x: sc.x, y: sc.y, w: sc.w, h: sc.h }); continue; }
    const x0 = Math.min(...ch.map(r => r.x)) - 22, y0 = Math.min(...ch.map(r => r.y)) - 40;
    const x1 = Math.max(...ch.map(r => r.x + r.w)) + 22, y1 = Math.max(...ch.map(r => r.y + r.h)) + 22;
    placed.set(sc.id, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
  }

  // Compute the exploded hull around all descendants.
  const allDescRects = desc.map(n => placed.get(n.id)).filter(Boolean);
  const hx0 = Math.min(...allDescRects.map(r => r.x)) - 34;
  const hy0 = Math.min(...allDescRects.map(r => r.y)) - 52;
  const hx1 = Math.max(...allDescRects.map(r => r.x + r.w)) + 34;
  const hy1 = Math.max(...allDescRects.map(r => r.y + r.h)) + 34;
  const hull = { x: hx0, y: hy0, w: hx1 - hx0, h: hy1 - hy0 };
  placed.set(root.id, hull);

  // Expand any ancestors of root to enclose the hull.
  const ancs = ancestors(root);
  const ancSet = new Set(ancs.map(a => a.id));
  let childRect = hull;
  for (const a of ancs) {
    const x0 = Math.min(a.x, childRect.x - 24), y0 = Math.min(a.y, childRect.y - 44);
    const x1 = Math.max(a.x + a.w, childRect.x + childRect.w + 24);
    const y1 = Math.max(a.y + a.h, childRect.y + childRect.h + 24);
    childRect = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    placed.set(a.id, childRect);
  }

  // Gently push external boxes that would overlap the exploded hull outward.
  const margin = 44;
  const hc = ctr(hull);
  const extTop = doc.nodes.filter(n => !members.has(n.id) && !ancSet.has(n.id) && (!n.parent || ancSet.has(n.parent)));
  for (const ext of extTop) {
    const eb = box(ext);
    const ox = Math.min(hull.x + hull.w + margin, eb.x + eb.w + margin) - Math.max(hull.x, eb.x);
    const oy = Math.min(hull.y + hull.h + margin, eb.y + eb.h + margin) - Math.max(hull.y, eb.y);
    if (ox > 0 && oy > 0) {
      const ec = ctr(eb);
      const dx = ec.x - hc.x, dy = ec.y - hc.y;
      let sx = 0, sy = 0;
      if (Math.abs(dx) >= Math.abs(dy)) sx = (dx >= 0 ? 1 : -1) * ox;
      else sy = (dy >= 0 ? 1 : -1) * oy;
      for (const n of [ext, ...descendants(ext.id)]) {
        const b = orig.get(n.id);
        placed.set(n.id, { x: b.x + sx, y: b.y + sy, w: b.w, h: b.h });
      }
    }
  }

  // Record start rects (for collapsed containers, children start at the collapsed centre).
  const start = new Map();
  for (const [id, target] of placed) {
    const n = byId(id);
    if (members.has(id) && id !== root.id && root.collapsed) {
      start.set(id, { x: rc.x - target.w / 2, y: rc.y - target.h / 2, w: target.w, h: target.h });
    } else {
      start.set(id, box(n));
    }
  }
  return { rootId: root.id, members, ghostRect: rootOrig, start, target: placed, current: new Map(start), t: 0 };
}

function animateExplode(ex, fromT, toT, done) {
  if (explodeRaf) { cancelAnimationFrame(explodeRaf); explodeRaf = null; }
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const dur = reduced ? 0 : 240;
  const t0 = performance.now();
  const step = now => {
    const u = dur <= 0 ? 1 : Math.min(1, (now - t0) / dur);
    const ease = 1 - Math.pow(1 - u, 3);
    const k = fromT + (toT - fromT) * ease;
    ex.t = k;
    for (const [id, target] of ex.target) {
      const s = ex.start.get(id);
      ex.current.set(id, {
        x: s.x + (target.x - s.x) * k,
        y: s.y + (target.y - s.y) * k,
        w: s.w + (target.w - s.w) * k,
        h: s.h + (target.h - s.h) * k,
      });
    }
    forceFull = true;
    renderCanvas();
    if (u < 1) {
      explodeRaf = requestAnimationFrame(step);
    } else {
      explodeRaf = null;
      if (done) done();
    }
  };
  step(t0);
}

function toggleExplodeView(id) {
  const n = byId(id);
  if (!n || !isContainer(n)) return;
  if (view.exploded?.rootId === id) { collapseExplode(); return; }
  if (view.exploded) collapseExplode(true);
  const ex = explodeLayout(n);
  view.exploded = ex;
  renderTop(); renderInspector(); renderExplodeBar();
  animateExplode(ex, 0, 1, () => {
    fitExplodedHull();
    renderInspector();
    renderExplodeBar();
  });
  toast(`Exploded “${n.name}” · Esc to collapse back`);
}

function collapseExplode(instant = false) {
  const ex = view.exploded;
  if (!ex) return;
  if (explodeRaf) { cancelAnimationFrame(explodeRaf); explodeRaf = null; }
  const finish = () => {
    view.exploded = null;
    forceFull = true;
    render();
    renderExplodeBar();
  };
  if (instant) { finish(); return; }
  animateExplode(ex, ex.t, 0, finish);
}

function fitExplodedHull() {
  const ex = view.exploded; if (!ex) return;
  const hull = ex.target.get(ex.rootId); if (!hull) return;
  const r = stageRect(), m = insets();
  const aw = Math.max(120, r.width - m.l - m.r), ah = Math.max(120, r.height - m.t - m.b);
  const pad = 70;
  const x0 = hull.x - pad, y0 = hull.y - pad, x1 = hull.x + hull.w + pad, y1 = hull.y + hull.h + pad;
  view.k = Math.min(1.25, aw / (x1 - x0), ah / (y1 - y0));
  view.tx = m.l + (aw - (x1 - x0) * view.k) / 2 - x0 * view.k;
  view.ty = m.t + (ah - (y1 - y0) * view.k) / 2 - y0 * view.k;
  applyTransform();
}

function explodeBackdropSVG() {
  const ex = view.exploded;
  if (!ex) return '';
  const g = ex.ghostRect, gc = ctr(g);
  let s = `<g class="explode-layer"><rect class="explode-ghost" x="${r1(g.x)}" y="${r1(g.y)}" width="${r1(g.w)}" height="${r1(g.h)}" rx="10"/>`;
  for (const id of ex.members) {
    if (id === ex.rootId) continue;
    const n = byId(id);
    if (!n || isContainer(n)) continue;
    const cur = ex.current.get(id);
    if (!cur) continue;
    const cc = ctr(cur);
    s += `<line class="explode-tether" x1="${r1(gc.x)}" y1="${r1(gc.y)}" x2="${r1(cc.x)}" y2="${r1(cc.y)}"/>`;
  }
  return s + '</g>';
}

function renderExplodeBar() {
  const bar = $('#explode-bar'); if (!bar) return;
  const ex = view.exploded, root = ex && byId(ex.rootId);
  bar.hidden = !root;
  if (!root) { bar.innerHTML = ''; return; }
  const count = descendants(root.id).filter(n => !isContainer(n)).length;
  bar.innerHTML = `<span class="ex-dot"></span><strong>Exploded: ${esc(root.name)}</strong><span class="ex-meta">${count} part${count === 1 ? '' : 's'} · temporary view</span>
    <button class="btn sm" data-ex="fit">Fit</button>
    <button class="btn sm primary" data-ex="close">Collapse view</button>`;
  bar.querySelector('[data-ex="fit"]').onclick = fitExplodedHull;
  bar.querySelector('[data-ex="close"]').onclick = () => collapseExplode();
}
