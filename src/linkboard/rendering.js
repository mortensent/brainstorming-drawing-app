/* ------------------------------------------------------------------ rendering */
function render() { renderCanvas(); renderLegend(); renderPalette(); renderInspector(); renderTop(); renderBreakoutPop(); selectionBar(); if (Phone.pinned) showPanel('right'); }

/* Far out, names are drawn at a size that can still be read. `farK` is the zoom they were drawn for. */
let farK = 0, reachKey = '', exporting = false, typePreview = null;
const farNow = () => !exporting && view.k < .72 ? view.k : 0;
function distantName(n, h, iw, x, dy) {
  const wrapAt = size => { const out = ['']; for (const word of n.name.split(' ')) { const last = out.at(-1), t = last ? last + ' ' + word : word; if (last && textWidth(t) * size > iw) out.push(word); else out[out.length - 1] = t; } return out; };
  let size = Math.min(30, 10.5 / farK), lines;
  for (;; size *= .94) { lines = wrapAt(size); if (size < 9 || lines.length * size * 1.12 <= h - 4 && Math.max(...lines.map(textWidth)) * size <= iw) break; }
  const y = dy + h / 2 - (lines.length - 1) * size * .56 + size * .35;
  return lines.map((l, i) => `<text class="lbl far" style="font-size:${r1(size)}px" x="${r1(x)}" y="${r1(y + i * size * 1.12)}" text-anchor="middle">${esc(l)}</text>`).join('');
}
function applyTransform() {
  const t = `translate(${r1(view.tx)},${r1(view.ty)}) scale(${view.k})`;
  vp.setAttribute('transform', t);
  vp.style.setProperty('--k', view.k);
  layer.classList.toggle('far', view.k < .55);
  const k = farNow(); if (!k !== !farK || k && Math.abs(k / farK - 1) > .08) scheduleCanvas();
  $('#grid').setAttribute('patternTransform', t);
  $('#zoom-lbl').textContent = Math.round(view.k * 100) + '%';
  if (view.boPop) placeBreakoutPop();
  if (typeof renderMinimap === 'function') renderMinimap();
  UI.placeBar();
}

function renderCanvas() {
  if (typeof syncAutoContainers === 'function') syncAutoContainers();
  budgetBadges=view.budget && !(view.hidePower && ['power','current','rails'].includes(view.budget.k)) ? budgetTotals(view.budget.k,view.budget.i,view.budget.profile) : null;
  renderRailControls();
  renderExplodeBar();
  if (typeof renderDrillBar === 'function') renderDrillBar();
  renderEventBar();
  farK = farNow();
  applyTransform();
  const moving = drag && drag.type === 'node' && drag.moved ? drag.moveSet : null;
  view.traced = currentTrace();
  renderNetBar();
  const evFocus = eventFocus();
  const sigFocus = view.focusSig && sigById(view.focusSig) ? new Set(boxesWith(view.focusSig).map(n => n.id)) : (view.focusSig = null);
  const fltEdges = view.filter ? new Set(doc.edges.filter(edgeMatchesFilter).map(e => e.id)) : null;
  const focusEdges = sigFocus ? new Set() : evFocus ? evFocus.edges : view.traced ? new Set(view.traced.links.keys()) : view.focusTag ? new Set(doc.edges.filter(e => e.tag === view.focusTag).map(e => e.id)) : fltEdges;
  const focusNodes = sigFocus ? sigFocus : evFocus ? evFocus.nodes : focusEdges ? new Set(doc.edges.filter(e => focusEdges.has(e.id)).flatMap(e => endNodes(e).flatMap(id => [visibleId(id), ...ancestors(byId(id)).map(a => a.id)]))) : null;
  if (focusNodes && view.filter?.subsystem) { focusNodes.add(view.filter.subsystem); descendants(view.filter.subsystem).forEach(d => focusNodes.add(d.id)); }
  if (typeof initCollabChannel === 'function') initCollabChannel();
  const nodes = doc.nodes.filter(n => !isHidden(n) && !(typeof isFilteredHidden === 'function' && isFilteredHidden(n)))
    .map((n, i) => [n, (moving && moving.has(n.id) ? 1000 : 0) + depth(n), i])
    .sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(x => x[0]);
  const reach = selectionReach(), settling = reachKey !== (reachKey = reach?.key || '');
  let h = '';
  runChecks();
  if (EDIT) for (const z of doc.zones) h += zoneSVG(z);
  h += explodeBackdropSVG();
  const logic=doc.nodes.some(n=>n.logic)?Decisions.create(Decisions.model(doc)):null;
  for (const n of nodes) h += nodeSVG(n, focusNodes,logic,reach);
  h += vennNamesSVG();
  h += edgesSVG(buildRoutes(), focusEdges, reach);
  h += annotationsOverlaySVG();
  h += eventOverlaySVG();
  if (dropTarget) { const n = byId(dropTarget); if (n) { const b = box(n); h += `<rect class="dropbox" x="${b.x - 3}" y="${b.y - 3}" width="${b.w + 6}" height="${b.h + 6}" rx="8"/>`; } }
  if (drag?.type === 'busdraw' && drag.moved && drag.cur) { const H = Math.abs(drag.cur.x - drag.w.x) >= Math.abs(drag.cur.y - drag.w.y); h += `<path class="temp" d="M${drag.w.x},${drag.w.y} L${H ? drag.cur.x : drag.w.x},${H ? drag.w.y : drag.cur.y}"/>`; }
  if (drag?.type === 'zone-new' && drag.moved && drag.cur) { const r = normRect(drag.w, drag.cur); h += `<rect class="zdraft z-${view.zoneKind}" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="8"/>`; }
  if (drag?.guides?.length) h += guidesSVG(drag.guides);
  layer.innerHTML = h;
  layer.classList.toggle('settling', settling);
  renderDiagramInk();
  ensureMarkers();
}

function nodeSVG(n, focusNodes,logic,reach) {
  if (typePreview?.id === n.id) n = { ...n, shape: typePreview.shape, logic: null };
  const b = box(n), { w, h } = b, cont = isContainer(n), venn = inVenn(n), explodedHull = view.exploded?.rootId === n.id;
  const col = n.collapsed && cont && !explodedHull && !isExplodedMember(n.id);
  const sel = view.sel.has(n.id);
  const bExt = typeof isBoundaryExternal === 'function' && isBoundaryExternal(n);
  const cls = `node f-${n.color}${cont ? ' container' : ''}${venn ? ' venn' : ''}${col ? ' folded' : ''}${explodedHull ? ' exploded-hull' : ''}${bExt ? ' boundary-ext' : ''}${sel ? ' sel' : ''}${view.pendingFrom === n.id ? ' pending' : ''}${focusNodes && !focusNodes.has(n.id) ? ' dim' : reach && !reach.nodes.has(n.id) ? ' faint' : ''}`;
  let s = `<g class="${cls}" data-node="${n.id}" transform="translate(${r1(b.x)},${r1(b.y)})"><g class="body">${shapeSVG(n.shape, w, h)}</g>`;
  const hasPM = n.owner || n.hours || n.status || n.due;
  const totalH = cont ? hours(n) : 0;
  if (cont) {
    const maxC = Math.max(4, Math.floor((w - 70) / 7.3));
    const nm = n.name.length > maxC ? n.name.slice(0, maxC - 1) + '…' : n.name;
    s += `<rect class="tab" x="12" y="-12" width="${r1(textWidth(nm) * 13.2 + 14)}" height="24" rx="6"/><text class="ctitle" x="19" y="4.6">${esc(nm)}</text>`;
    if (col) {
      const pg = progressOf(n);
      s += `<text class="sub" x="${w / 2}" y="${h / 2 + 9}" text-anchor="middle">${descendants(n.id).length} inside${totalH ? ' · Σ ' + fmtH(totalH) : ''}${pg.total ? ' · ' + pct(pg) + '%' : ''}</text>`;
    } else {
      const pg = progressOf(n);
      if (totalH || pg.total) s += `<text class="sub" x="${w - 40}" y="24" text-anchor="end">${pg.total ? pct(pg) + '% done' : ''}${totalH && pg.total ? ' · ' : ''}${totalH ? 'Σ ' + fmtH(totalH) : ''}</text>`;
      if (pg.total) s += `<rect class="pbar-bg" x="${w - 120}" y="30" width="80" height="3" rx="1.5"/><rect class="pbar" x="${w - 120}" y="30" width="${r1(80 * pg.done / pg.total)}" height="3" rx="1.5"/>`;
      if (hasPM) s += `<text class="badge" x="14" y="30">${badgeText(n)}</text>`;
    }
    s += `<g class="cbtn-g" data-collapse="${n.id}" transform="translate(${w - 30},8)"><rect class="cbtn" width="22" height="22" rx="7"/><path class="cbtn-i" d="${col ? 'M7,11H15M11,7V15' : 'M7,11H15'}"/></g>`;
  } else if (venn) {
    s += vennOwnName(n);
  } else if (n.logic?.op==='add') {
    s+=`<title>${esc(n.name)}</title><text class="lbl" style="font-size:${Math.min(26,w*.6,h*.6)}px" x="${w/2}" y="${h/2}" dominant-baseline="central" text-anchor="middle">Σ</text>`;
  } else if (logic && n.logic?.op==='ranges') {
    s+=`<title>${esc(rangesText(logic,n.id))}</title>${rangesSVG(logic,n.id,w,h,{colour:`var(--c-${n.color},#6366f1)`})}`;
  } else if (logic && ['dice','histogram','plot'].includes(n.logic?.op)) {
    const top=26,low=h-24,tint=`var(--c-${n.color},#6366f1)`,cut=t=>t.length>w/7?t.slice(0,Math.floor(w/7)-1)+'…':t,note=blockSummary(logic,n.id);
    s+=`<text class="lbl" x="${w/2}" y="19" text-anchor="middle">${esc(cut(n.name))}</text><g transform="translate(14,${top})">${chanceStill(logic,n.id,w-28,Math.max(8,(note?low:h-12)-top),tint)}</g>${note?`<text class="lbl" style="font-size:${Math.min(12,(w-14)/(textWidth(note)||1)).toFixed(1)}px" x="${w/2}" y="${h-9}" text-anchor="middle">${esc(note)}</text>`:''}`;
  } else if (n.shape === 'breakout') {
    s += `<text class="lbl bo-lbl" x="${w / 2}" y="-9" text-anchor="middle">${esc(n.name)}</text>`;
  } else if (n.facts?.length && h >= 44 && !(farK && farK < .55)) {
    /* A box made from a release: its name, then what was worked out from the parts folded into it. */
    const mx = Math.max(6, Math.floor((w - 18) / 6.3)), cut = t => t.length > mx ? t.slice(0, mx - 1) + '…' : t;
    const shown = n.facts.slice(0, Math.max(0, Math.floor((h - 30) / 15)));
    const y0 = r1(h / 2 - (shown.length * 15) / 2 + 4.5 - (hasPM ? 7 : 0));
    s += `<text class="lbl" x="${w / 2}" y="${y0}" text-anchor="middle">${esc(cut(n.name))}</text>`;
    shown.forEach((f, i) => { s += `<text class="fact" x="${w / 2}" y="${r1(y0 + 17 + i * 15)}" text-anchor="middle"><title>${esc(f[2] || '')}</title>${f[0] ? `<tspan class="fk">${esc(f[0])}</tspan> ` : ''}${esc(cut((f[0] ? f[0] + ' ' : '') + f[1]).slice(f[0] ? f[0].length + 1 : 0))}</text>`; });
    if (hasPM) s += `<text class="badge" x="${w / 2}" y="${r1(y0 + 17 + shown.length * 15)}" text-anchor="middle">${badgeText(n)}</text>`;
  } else {
    const f = textFactor[n.shape] || .9, iw = w * f - 8;
    const extra = n.shape === 'person' ? 6 : 0;
    const rule=logic&&n.logic&&blockSummary(logic,n.id);
    const lines = wrap(n.name, iw - extra * 2, Math.max(1, Math.floor((h * (n.shape === 'diamond' ? .6 : 1) - (hasPM ? 18 : 6)) / 16)-(rule?1:0)));
    if(rule)lines.push(rule);
    const cy = h / 2 - (lines.length - 1) * 8 + 4.5 - (hasPM ? 7 : 0) + (n.shape === 'triangle' ? h * .18 : 0);
    if (farK && !rule) { const [top, tall] = n.shape === 'diamond' ? [h * .15, h * .7] : n.shape === 'triangle' ? [h * .32, h * .68] : [0, hasPM ? h - 18 : h]; s += distantName(n, tall, iw - extra * 2, w / 2 + extra, top); }
    else lines.forEach((l, i) => { s += `<text class="lbl" ${rule&&i===lines.length-1?`style="font-size:${Math.min(12,iw/(l.length*.6))}px"`:''} x="${w / 2 + extra}" y="${r1(cy + i * 16)}" text-anchor="middle">${esc(l)}</text>`; });
    if (hasPM) s += `<text class="badge" x="${w / 2}" y="${r1(farK && !rule ? h - 8 : cy + (lines.length - 1) * 16 + 16)}" text-anchor="middle">${badgeText(n)}</text>`;
    if (doc.showPorts && n.ports?.length && h >= 44) s += edgePortsSVG(n, w, h);
  }
  const fl = worst(lastChecks.byNode.get(n.id));
  if (fl) s += `<g class="flag ${fl}" transform="translate(${w - 2},-2)"><title>${esc(lastChecks.byNode.get(n.id).map(p => p.msg).join('\n'))}</title><circle r="7.5"/><text y="3.6" text-anchor="middle">!</text></g>`;
  if (n.icon && !cont) s += `<text class="nicon" x="10" y="16" font-size="13">${esc(n.icon)}</text>`;
  if (n.risk) { const rc = { low: '#059669', med: '#d97706', high: '#dc2626' }[n.risk] || '#64748b'; s += `<circle class="nrisk" cx="8" cy="${h - 8}" r="4.5" fill="${rc}"><title>Risk: ${esc(n.risk)}</title></circle>`; }
  if (drag?.type === 'connect' && drag.moved && drag.cands?.has(n.id)) s += `<rect class="cand ${drag.cands.get(n.id) ? 'ok' : 'bad'}" x="-6" y="-6" width="${w + 12}" height="${h + 12}" rx="10"/>`;
  if (sel) {
    s += `<rect class="selbox" x="-5" y="-5" width="${w + 10}" height="${h + 10}" rx="9"/>`;
    if (!(EDIT && view.sel.size === 1 && !col)) for (const [cx, cy] of [[-5, -5], [w + 5, -5], [-5, h + 5], [w + 5, h + 5]]) s += `<rect class="selc" x="${cx - 3.5}" y="${cy - 3.5}" width="7" height="7" rx="2"/>`;
  }
  if (EDIT) {
    // Every corner resizes. The hit area stays about 18 screen px at any zoom for pens and fingers.
    if (sel && view.sel.size === 1 && !col) for (const [c, cx, cy] of [['nw', -5, -5], ['ne', w + 5, -5], ['sw', -5, h + 5], ['se', w + 5, h + 5]])
      s += `<circle class="rz-hit rz-${c}" data-resize="${n.id}:${c}" cx="${cx}" cy="${cy}" r="9"/><circle class="rz rz-${c}" data-resize="${n.id}:${c}" cx="${cx}" cy="${cy}" r="4"/>`;
    for (const [x, y] of [[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]]) s += `<circle class="handle" data-handle="${n.id}" cx="${x}" cy="${y}" r="4.5"/>`;
  }
  return s + budgetBadge(n,w,h) + sigFlagsSVG(n, w, h) + railFlagsSVG(n, w) + '</g>';
}
const fmtH = v => (Math.round(v * 10) / 10) + 'h';
function badgeText(n) {
  const parts = [];
  if (n.owner) parts.push(esc(n.owner));
  if (+n.hours) parts.push(fmtH(+n.hours));
  if (n.due) parts.push(esc(fmtDate(n.due)));
  const dot = n.status ? `<tspan class="st-${n.status}">●</tspan> ` : '';
  return dot + parts.join(' · ');
}
const fmtDate = d => { const t = new Date(d + 'T00:00:00'); return isNaN(t) ? d : t.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); };

/* Interactive visible port pins along a box's left and right edges when doc.showPorts is enabled. */
function edgePortsSVG(n, w, h) {
  const left = [], right = [];
  for (const p of n.ports || []) {
    if (p.dir === 'in') left.push(p);
    else if (p.dir === 'out') right.push(p);
    else (left.length <= right.length ? left : right).push(p);
  }
  const drawSide = (list, isLeft) => list.map((p, i) => {
    const py = r1((h / (list.length + 1)) * (i + 1));
    const px = isLeft ? 0 : w;
    const tx = isLeft ? 8 : w - 8;
    const tip = [p.name, typeName(p.type), p.dir, p.volts ? p.volts + 'V' : '', p.logicV ? 'logic ' + p.logicV + 'V' : '', p.addr].filter(Boolean).join(' · ');
    return `<g class="portpin" data-port-node="${n.id}" data-port-id="${p.id}" transform="translate(${px},${py})"><title>${esc(tip)}</title><circle r="4.2" style="fill:var(--c-${typeColor(p.type)})"/><text class="portpin-lbl" x="${isLeft ? 8 : -8}" y="3.2" text-anchor="${isLeft ? 'start' : 'end'}">${esc(p.name)}</text></g>`;
  }).join('');
  return `<g class="portpins">${drawSide(left, true)}${drawSide(right, false)}</g>`;
}

