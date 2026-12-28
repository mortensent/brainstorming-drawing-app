/* ------------------------------------------------------------------ the stage: a 1600×900 box fitted into a host */
function fitStage(host, box, maxW, maxH) {
  const k = Math.min(maxW / W, maxH / H);
  host.style.width = W * k + 'px'; host.style.height = H * k + 'px';
  box.style.transform = `scale(${k})`;
  return k;
}
const stageScale = box => box.getBoundingClientRect().width / W;
function rectIn(box, el) { const k = stageScale(box), r = el.getBoundingClientRect(), b = box.getBoundingClientRect(); return { x: (r.left - b.left) / k, y: (r.top - b.top) / k, w: r.width / k, h: r.height / k }; }

/* ------------------------------------------------------------------ transitions
   Diagrams lead: boxes that appear in both scenes MORPH to their new place, a side quest ZOOMS into
   the box it explains, a rejoin pulls back out, and fast travel FLIES across the map. */
const EASE = 'cubic-bezier(.65,0,.25,1)';
function pickTransition(from, to, how, detour, last) {
  if (how === 'jump' || how === 'return') return { kind: 'fly' };
  if (how === 'back') {
    if (last?.kind === 'zoom-in') return { kind: 'zoom-back', anchor: last.anchor };
    if (last?.kind === 'slide') return { kind: 'slide', dir: { x: -last.dir.x, y: -last.dir.y } };
    return { kind: ['morph', 'fly', 'journey'].includes(last?.kind) ? last.kind : 'fade' };
  }
  const forced = to.transition && to.transition !== 'auto' ? to.transition : null;
  const shared = from && to ? sharedBoxes(from, to) + 2 * plotsOf(to).filter(p => plotById(from, p.id)).length : 0;
  if (forced === 'fly') return { kind: 'fly' };
  /* The map joins in: on every step, or (the default) whenever you step onto or off a side quest. */
  const mm = deck.mapmoves || 'quests', qk = s => (A || reA()).quest.get(s.id)?.steps[0]?.id || '';
  if (forced === 'map' || !forced && from && (mm === 'all' || mm === 'quests' && qk(from) !== qk(to))) return { kind: 'journey', anchor: how === 'detour' ? detour?.anchor : null };
  if (forced === 'fade') return { kind: 'fade' };
  if (forced === 'morph' || (!forced && shared >= 2 && how !== 'detour')) return { kind: 'morph' };
  if ((forced === 'zoom' || (!forced && how === 'detour')) && detour?.anchor && from.c.diagram.boxes.some(b => b.id === detour.anchor)) return { kind: 'zoom-in', anchor: detour.anchor };
  if (!forced && how === 'next' && A.quest.has(from.id) && A.tIdx.has(to.id)) return { kind: 'rejoin', dir: dirOf(from, to) };
  if (forced === 'zoom') return { kind: 'rejoin', dir: { x: 0, y: 0 } };
  return { kind: 'slide', dir: dirOf(from, to) };
}
function dirOf(a, b) { const dx = b.x - a.x, dy = b.y - a.y; return Math.abs(dx) >= Math.abs(dy) ? { x: Math.sign(dx) || 1, y: 0 } : { x: 0, y: Math.sign(dy) }; }
const sharedBoxes = (a, b) => { const ids = new Set(a.c.diagram.boxes.map(x => x.id)); return ['diagram', 'diagram-notes'].includes(a.template) && ['diagram', 'diagram-notes'].includes(b.template) ? b.c.diagram.boxes.filter(x => ids.has(x.id)).length : 0; };
async function runTransition(box, curEl, nxtEl, tr, from, to) {
  const anim = (el, kf, o) => el.animate(kf, { duration: 650, easing: EASE, fill: 'both', ...o }).finished;
  box.appendChild(nxtEl);
  const done = () => { curEl.remove(); nxtEl.getAnimations({ subtree: true }).forEach(a => a.cancel()); nxtEl.style.background = ''; };
  try {
    if (tr.kind === 'morph') {
      const olds = new Map($$('[data-mid]', curEl).map(e => [e.dataset.mid, e])), news = $$('[data-mid]', nxtEl);
      nxtEl.style.background = 'transparent'; nxtEl.classList.add('nobefore');
      const jobs = [];
      for (const e of news) {
        const o = olds.get(e.dataset.mid);
        if (o) {
          const a = rectIn(box, o), b = rectIn(box, e); o.style.visibility = 'hidden';
          e.style.transformOrigin = '0 0';
          jobs.push(anim(e, [{ transform: `translate(${a.x - b.x}px,${a.y - b.y}px) scale(${a.w / (b.w || 1)},${a.h / (b.h || 1)})` }, { transform: 'none' }], { duration: 800 }));
        } else jobs.push(anim(e, [{ opacity: 0, transform: 'scale(.92)' }, { opacity: 1, transform: 'none' }], { duration: 450, delay: 380 }));
      }
      for (const p of $$('.dl', nxtEl)) { const L = p.getTotalLength(); p.style.strokeDasharray = p.classList.contains('dashed') ? '' : `${L}`; if (!p.classList.contains('dashed')) jobs.push(anim(p, [{ strokeDashoffset: L }, { strokeDashoffset: 0 }], { duration: 500, delay: 520 })); }
      for (const p of $$('.darrow', nxtEl)) jobs.push(anim(p, [{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: 950 }));
      for (const t of $$('.sqtabs', nxtEl)) jobs.push(anim(t, [{ opacity: 0, transform: 'translateX(40px)' }, { opacity: 1, transform: 'none' }], { duration: 450, delay: 700 }));
      jobs.push(anim(curEl, [{ opacity: 1 }, { opacity: 0 }], { duration: 380 }).then(() => { curEl.style.opacity = 0; }));
      const bg = document.createElement('div'); bg.className = `slide th-${deck.theme}`; box.insertBefore(bg, curEl);
      await Promise.all(jobs); bg.remove(); $$('.dl', nxtEl).forEach(p => p.style.strokeDasharray = '');
      nxtEl.classList.remove('nobefore');
    } else if (tr.kind === 'zoom-in' || tr.kind === 'zoom-back') {
      const host = tr.kind === 'zoom-in' ? curEl : nxtEl, a = $(`[data-bid="${tr.anchor}"]`, host), R = a ? rectIn(box, a) : { x: W / 2 - 100, y: H / 2 - 60, w: 200, h: 120 };
      const k = W / R.w, cy = R.y + R.h / 2 - H * R.w / W / 2;
      const into = `translate(${-R.x * k}px,${-(R.y + R.h / 2) * k + H / 2}px) scale(${k})`, small = `translate(${R.x}px,${cy}px) scale(${R.w / W})`;
      curEl.style.transformOrigin = nxtEl.style.transformOrigin = '0 0';
      if (tr.kind === 'zoom-in') await Promise.all([anim(curEl, [{ transform: 'none', opacity: 1 }, { transform: into, opacity: 0 }], { duration: 850 }), anim(nxtEl, [{ transform: small, opacity: 0, borderRadius: '40px' }, { transform: 'none', opacity: 1, borderRadius: '0px' }], { duration: 850 })]);
      else { box.insertBefore(nxtEl, curEl); await Promise.all([anim(curEl, [{ transform: 'none', opacity: 1, borderRadius: '0px' }, { transform: small, opacity: 0, borderRadius: '40px' }], { duration: 800 }), anim(nxtEl, [{ transform: into, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 800 })]); }
    } else if (tr.kind === 'rejoin') {
      const d = tr.dir || { x: 0, y: 0 };
      await Promise.all([anim(curEl, [{ transform: 'none', opacity: 1 }, { transform: `translate(${-d.x * 200}px,${-d.y * 120}px) scale(.62)`, opacity: 0 }], { duration: 750 }),
        anim(nxtEl, [{ transform: `translate(${d.x * 220}px,${d.y * 140}px) scale(1.18)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 750 })]);
    } else if (tr.kind === 'fade') {
      await anim(nxtEl, [{ opacity: 0 }, { opacity: 1 }], { duration: 450 });
    } else if (tr.kind === 'fly') {
      await flyTransition(box, curEl, nxtEl, from, to);
    } else if (tr.kind === 'journey') {
      await journeyTransition(box, curEl, nxtEl, from, to, tr);
    } else {
      const d = tr.dir || { x: 1, y: 0 };
      await Promise.all([anim(curEl, [{ transform: 'none', opacity: 1 }, { transform: `translate(${-d.x * 520}px,${-d.y * 300}px) scale(.96)`, opacity: 0 }]),
        anim(nxtEl, [{ transform: `translate(${d.x * W}px,${d.y * H}px)` }, { transform: 'none' }])]);
    }
  } finally { done(); }
}
/* Fly over the map: the slide becomes its card on the map, the camera pulls out to show both
   ends, travels, and dives into the target card, which becomes the next slide. */
function flyWorld(opt = {}) {
  const w = document.createElement('div'); w.className = 'flyworld'; roadVars(w, bgStyle() === 'off' ? {} : bgLook());
  w.innerHTML = backdropHTML(false, false) + mapEdgesSVG(opt) + deck.scenes.map(s => cardHTML(s, opt)).join('');
  return w;
}
async function flyTransition(box, curEl, nxtEl, from, to) {
  const bg = document.createElement('div'); bg.className = 'flybg'; bg.style.background = bgLook().outer;
  const world = flyWorld({ fly: true });
  const layer = document.createElement('div'); layer.style.cssText = 'position:absolute;inset:0;overflow:hidden';
  layer.append(bg, world); box.appendChild(layer);
  nxtEl.style.opacity = 0; curEl.style.opacity = 0;
  const focus = s => { const k = W / CW; return `translate(${-s.x * k}px,${-s.y * k}px) scale(${k})`; };
  const x0 = Math.min(from.x, to.x) - 160, y0 = Math.min(from.y, to.y) - 140, x1 = Math.max(from.x, to.x) + CW + 160, y1 = Math.max(from.y, to.y) + CH + 160;
  const k2 = Math.min(W / (x1 - x0), H / (y1 - y0), 2.2), mid = `translate(${(W - (x1 - x0) * k2) / 2 - x0 * k2}px,${(H - (y1 - y0) * k2) / 2 - y0 * k2}px) scale(${k2})`;
  await world.animate([{ transform: focus(from), offset: 0 }, { transform: mid, offset: .45 }, { transform: mid, offset: .55 }, { transform: focus(to), offset: 1 }], { duration: 1900, easing: 'cubic-bezier(.6,0,.3,1)', fill: 'both' }).finished;
  nxtEl.style.opacity = 1;
  await layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'both' }).finished;
  layer.remove();
}
/* A map step: the slide sinks back into its card, the camera rises just far enough to show where
   you are going over the backdrop, a line draws along the path, and the camera settles into the next
   card. Stepping onto a side quest, the box it explains pulses first, the quest's region lights up
   while the rest of the map dims, and a banner names it; stepping back onto the trunk, the region
   lets go and the banner says so. */
async function journeyTransition(box, curEl, nxtEl, from, to, tr) {
  const a = A || reA(), qf = a.quest.get(from.id), qt = a.quest.get(to.id), kf = qf?.steps[0]?.id || '', kt = qt?.steps[0]?.id || '';
  const entering = !!kt && kt !== kf, leaving = !!kf && kf !== kt && !entering, q = entering ? qt : leaving ? qf : null;
  const reg = q && questRegions(false).find(r => r.q.steps[0].id === q.steps[0].id);
  nxtEl.style.opacity = 0;
  const anchor = entering && tr.anchor && $(`[data-bid="${tr.anchor}"]`, curEl);
  if (anchor) await anchor.animate([{ boxShadow: `0 0 0 0 ${q.color}` }, { boxShadow: `0 0 0 14px ${q.color}`, offset: .5 }, { boxShadow: `0 0 0 0 ${q.color}` }], { duration: 460, easing: "ease-in-out" }).finished;
  const D = q ? 1700 : 1200, o1 = q ? .36 : .42, o2 = q ? .64 : .58, col = q?.color || '#fbbf24';
  const bg = document.createElement('div'); bg.className = 'flybg'; bg.style.background = bgLook().outer;
  const world = flyWorld({ fly: true }), layer = document.createElement('div'); layer.style.cssText = 'position:absolute;inset:0;overflow:hidden';
  /* the region's spotlight: everything else dims */
  let spot = null;
  if (reg) {
    const B = mapBounds(), p = 28, x0 = reg.x0 - p, x1 = reg.x1 + p, y0 = Math.min(reg.y0, reg.top - 14) - p, y1 = Math.max(reg.y1, reg.bot + 10) + p, R = 64;
    const hole = `M${x0 + R} ${y0}H${x1 - R}A${R} ${R} 0 0 1 ${x1} ${y0 + R}V${y1 - R}A${R} ${R} 0 0 1 ${x1 - R} ${y1}H${x0 + R}A${R} ${R} 0 0 1 ${x0} ${y1 - R}V${y0 + R}A${R} ${R} 0 0 1 ${x0 + R} ${y0}Z`;
    spot = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); spot.setAttribute('class', 'medges'); spot.setAttribute('width', 1); spot.setAttribute('height', 1);
    spot.innerHTML = `<path d="M${B.x0 - 4000} ${B.y0 - 4000}H${B.x1 + 4000}V${B.y1 + 4000}H${B.x0 - 4000}Z${hole}" fill-rule="evenodd" fill="#05070c" fill-opacity="${bgLook().dark ? .55 : .42}"/><path d="${hole}" fill="${q.color}" fill-opacity=".07" stroke="${q.color}" stroke-width="5"/>`;
    world.appendChild(spot);
  }
  /* the path, drawn as you go */
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); line.setAttribute('class', 'medges jline'); line.setAttribute('width', 1); line.setAttribute('height', 1);
  line.innerHTML = `<path d="${curve(from, to).d}" pathLength="100" stroke="#05070c" stroke-opacity=".45" stroke-width="15"/><path d="${curve(from, to).d}" pathLength="100" stroke="${col}" stroke-width="8"/>`;
  world.appendChild(line);
  let banner = null;
  if (q) {
    banner = document.createElement('div'); banner.className = 'jbanner'; banner.style.setProperty('--qc', q.color);
    banner.innerHTML = entering ? `<small>${kindName(q)}</small><b>${esc(q.name)}</b><span>${esc(questNote(q))}</span>` : `<small>Back on the main path</small><b>${esc(sceneName(to))}</b><span>leaving ${esc(q.name)}</span>`;
  }
  layer.append(bg, world); if (banner) layer.append(banner); box.appendChild(layer);
  world.style.transform = camT(focusCam(from));
  await Promise.race([Promise.all($$('img', world).map(i => i.decode().catch(() => {}))), new Promise(r => setTimeout(r, 150))]);
  nxtEl.style.opacity = 0; curEl.style.opacity = 0;
  /* frame both cards, and the region when there is one, leaving room for the banner */
  let x0 = Math.min(from.x, to.x) - 150, y0 = Math.min(from.y, to.y) - 120, x1 = Math.max(from.x, to.x) + CW + 150, y1 = Math.max(from.y, to.y) + CH + 120;
  if (reg) { x0 = Math.min(x0, reg.x0 - 60); x1 = Math.max(x1, reg.x1 + 60); y0 = Math.min(y0, reg.y0 - 40, reg.top - 40); y1 = Math.max(y1, reg.y1 + 40, reg.bot + 40); }
  const top = q ? 190 : 0, k = Math.min(W / (x1 - x0), (H - top) / (y1 - y0), q ? 2.1 : 1.5), mid = { k, x: (W - (x1 - x0) * k) / 2 - x0 * k, y: top + (H - top - (y1 - y0) * k) / 2 - y0 * k };
  const opt = { duration: D, fill: 'both' }, jobs = [];
  jobs.push(world.animate([{ transform: camT(focusCam(from)), offset: 0, easing: 'cubic-bezier(.5,0,.3,1)' }, { transform: camT(mid), offset: o1 }, { transform: camT(mid), offset: o2, easing: 'cubic-bezier(.6,0,.4,1)' }, { transform: camT(focusCam(to)), offset: 1 }], opt).finished);
  const tf = world.querySelector(`[data-card="${from.id}"] .thumb`), tt = world.querySelector(`[data-card="${to.id}"] .thumb`);
  if (tf) tf.animate([{ borderRadius: '0px', outlineWidth: '0px' }, { borderRadius: '12px', outlineWidth: '2px', offset: o1 * .6 }, { borderRadius: '12px', outlineWidth: '2px' }], opt);
  if (tt) tt.animate([{ borderRadius: '12px', outlineWidth: '2px' }, { borderRadius: '12px', outlineWidth: '2px', offset: o2 + .1 }, { borderRadius: '0px', outlineWidth: '0px' }], opt);
  for (const p of line.querySelectorAll('path')) p.animate([{ strokeDasharray: '0 100', offset: 0 }, { strokeDasharray: '0 100', offset: o1 * .5 }, { strokeDasharray: '100 0', opacity: 1, offset: o2 }, { strokeDasharray: '100 0', opacity: 0, offset: Math.min(.95, o2 + .16) }, { strokeDasharray: '100 0', opacity: 0 }], opt);
  if (spot) spot.animate(entering ? [{ opacity: 0 }, { opacity: 1, offset: o1 }, { opacity: 1, offset: o2 + .08 }, { opacity: 0, offset: .97 }, { opacity: 0 }] : [{ opacity: 1 }, { opacity: 1, offset: o1 * .7 }, { opacity: 0, offset: o2 }, { opacity: 0 }], opt);
  if (banner) banner.animate([{ opacity: 0, transform: 'translateX(-50%) translateY(-14px)' }, { opacity: 0, transform: 'translateX(-50%) translateY(-14px)', offset: o1 * .55 }, { opacity: 1, transform: 'translateX(-50%)', offset: o1 }, { opacity: 1, transform: 'translateX(-50%)', offset: o2 + .08 }, { opacity: 0, transform: 'translateX(-50%) translateY(-8px)', offset: o2 + .22 }, { opacity: 0 }], opt);
  await Promise.all(jobs);
  nxtEl.style.opacity = 1;
  await layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'both' }).finished;
  layer.remove();
}

