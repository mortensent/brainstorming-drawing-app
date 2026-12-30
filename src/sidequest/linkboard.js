function lbFocus(d, v) {
  const ns = d.nodes || [], kids = new Map(); for (const n of ns) if (n.parent) (kids.get(n.parent) || kids.set(n.parent, []).get(n.parent)).push(n.id);
  const F = new Set(), addTree = id => { if (F.has(id)) return; F.add(id); for (const c of kids.get(id) || []) addTree(c); };
  for (const g of v.groups || []) addTree(g);
  for (const id of v.nodes || []) F.add(id);
  const tags = new Set(v.tags || []);
  for (const e of d.edges || []) if (tags.has(e.tag)) for (const x of [e.from, e.to, ...(e.taps || []).map(t => t.node)]) if (x) F.add(x);
  return F;
}
function lbToDiagram(d, tpl, frame, view) {
  const all = (d.nodes || []).filter(n => Number.isFinite(n.x)), kids = new Set(all.map(n => n.parent).filter(Boolean));
  if (!all.length) return { boxes: [], links: [] };
  const part = lbViewOn(view), F = part ? lbFocus(d, view) : null, fade = part && view.rest !== 'hide';
  const ns = part && !fade ? all.filter(n => F.has(n.id)) : all, ids = new Set(ns.map(n => n.id)), ghost = id => part && !F.has(id);
  /* the frame is fitted to the part shown (or to the whole drawing, when asked to keep it all in view) */
  const fit = part && view.frame !== 'all' ? all.filter(n => F.has(n.id)) : all;
  const buses = new Map(), drawing = drawingTools(d);
  if (!part) for (const e of d.edges || []) {
    if ((e.route || (e.bus || e.taps?.length ? 'bus' : '')) !== 'bus') continue;
    const nodes = endsOf(e).map(x => ns.find(n => n.id === x.node)).filter(Boolean);
    if (nodes.length >= 2) buses.set(e.id,drawing.bus(e,nodes));
  }
  const extents = [...buses.values()].flat(2).map(p => ({...p,w:0,h:0}));
  const ink=!part&&Array.isArray(d.diagramInk)?d.diagramInk.filter(validInkStroke):[];
  if(ink.length)extents.push(inkBounds(ink));
  const bounds = [...(fit.length ? fit : all),...extents];
  const x0 = Math.min(...bounds.map(n => n.x)), y0 = Math.min(...bounds.map(n => n.y)), x1 = Math.max(...bounds.map(n => n.x + n.w)), y1 = Math.max(...bounds.map(n => n.y + n.h));
  const R = frame?.w > 20 && frame?.h > 20 ? frame : dgRegion(tpl);
  /* A drawing that started on a slide keeps its slide positions while it still fits on the slide. */
  const keep = !frame && !part && d.fromSlide && x0 >= 0 && y0 >= 150 && x1 <= W && y1 <= H;
  const k = keep ? 1 : Math.min(R.w / Math.max(1, x1 - x0), R.h / Math.max(1, y1 - y0), frame ? 6 : part ? 3 : 2.2);
  const ox = keep ? x0 : R.x + (R.w - (x1 - x0) * k) / 2, oy = keep ? y0 : R.y + (R.h - (y1 - y0) * k) / 2;
  const SQS = ['rounded', 'pill', 'circle', 'sticky', 'bar', 'term'];
  const tags = new Map((d.tags || []).map(t => [t.id, t]));
  const info = n => [n.notes, ...(n.props || []).filter(p => p && p[0]).map(p => `${p[0]}: ${p[1] || ''}`), ...(n.ports || []).map(p => `${p.name}${p.volts ? ' · ' + p.volts + ' V' : ''}`).slice(0, 8).map((x, i) => (i ? '' : 'Ports: ') + x)].filter(Boolean).join('\n');
  const diagramInk=ink.map(({color,points})=>({color,points:points.map(([x,y,w])=>[ox+(x-x0)*k,oy+(y-y0)*k,w*k])}));
  return { ...(diagramInk.length?{diagramInk}:{}), ...(d.nodes.some(n=>n.logic) ? {logic:slideDecisionModel(d)} : {}), boxes: ns.map(n => ({ id: n.id, label: n.name, ports: n.ports || [], lbShape:n.sqShape ? null : n.shape, ...(n.venn?.id && n.venn.key && !kids.has(n.id) ? { venn: clone(n.venn) } : {}), sub: n.sqSub || '', info: info(n), color: n.color || 'slate', shape: kids.has(n.id) ? 'group' : SQS.includes(n.sqShape) ? n.sqShape : n.shape === 'pill' ? 'pill' : n.shape === 'ellipse' || n.shape === 'gear' ? 'circle' : n.shape === 'note' ? 'sticky' : 'rounded',
      x: Math.round(ox + (n.x - x0) * k), y: Math.round(oy + (n.y - y0) * k), w: Math.round(n.w * k), h: Math.round(n.h * k), ...(ghost(n.id) ? { ghost: true } : {}) })),
    links: (d.edges || []).flatMap(e => { const handles = endsOf(e); const ends = [e.from, e.to, ...(e.taps || []).map(t => t.node)].filter(x => x && ids.has(x)), t = tags.get(e.tag);
      /* Linkboard's routed paths for this connection, in slide coordinates; each goes to the end it reaches, and any left over (a bus backbone, a tee) rides with the first */
      const paths = (d.layoutCache?.[e.id]?.result?.paths || []).filter(q => q.pts?.length >= 2).map(q => q.pts.map(v => [Math.round(ox + (v.x - x0) * k), Math.round(oy + (v.y - y0) * k)]));
      const box = id => { const n = ns.find(x => x.id === id); return { x: ox + (n.x - x0) * k, y: oy + (n.y - y0) * k, w: n.w * k, h: n.h * k }; }, used = new Set();
      const out = ends.slice(1).map((to, i) => {
        const A_ = box(ends[0]), B_ = box(to); let best = -1, bs = Infinity, rev = false;
        paths.forEach((q, j) => { if (used.has(j)) return; const f = boxDist(q[q.length - 1], B_), r = boxDist(q[0], B_); if (f < bs) { bs = f; best = j; rev = false; } if (r < bs) { bs = r; best = j; rev = true; } });
        let pts = null; if (best >= 0 && bs < 8) { used.add(best); pts = rev ? [...paths[best]].reverse() : paths[best]; if (boxDist(pts[0], A_) >= 6) pts = null; }
        /* in a part view, a connection is shown when both ends are in the part (and, if signals were chosen, it carries one of them); otherwise it is faded or left out */
        const shown = !part || (F.has(ends[0]) && F.has(to) && (!(view.tags || []).length || (view.tags || []).includes(e.tag)));
        if (!shown && !fade) return null;
        return { id: i ? `${e.id}~${i}` : e.id, from: ends[0], to, tag: e.tag || null,
          signals:t?.signals || [], pinMap:(e.pinMap || []).filter(m => m.node === ends[0] || m.node === to),
          fromLabel:handles.find(x => x.node === ends[0])?.label, toLabel:handles.find(x => x.node === to)?.label,
          fromPort:handles.find(x => x.node === ends[0])?.port, toPort:handles.find(x => x.node === to)?.port,
          kind:t?.name || e.label, src:t?.src, volts:t?.volts, direction:e.arrow || 'none',
          ...(e.bus || ends.length > 2 ? {net:e.id,bus:e.bus,route:e.route} : {}), ...(shown ? {} : { ghost: true }), label: i ? '' : t?.name || e.label || '', detail: (t?.signals || []).map(x => x.detail ? `${x.name} — ${x.detail}` : x.name).join('\n') || e.note || '', color: t?.color || 'slate', style: ['dashed','dotted'].includes(e.style) ? e.style : '', arrow: !!e.arrow && e.arrow !== 'none', ...(pts ? { pts } : {}) };
      });
      if (buses.has(e.id)) {
        const [pts,...extra] = buses.get(e.id).map(path => path.map(v => [Math.round(ox + (v.x-x0)*k),Math.round(oy + (v.y-y0)*k)]));
        Object.assign(out[0],{pts,extra,spine:'main',source:{from:e.from,to:e.to,taps:e.taps,bus:e.bus}});
        for (const l of out.slice(1)) l.spine = 'drop';
        return out;
      }
      const rest = paths.filter((_, j) => !used.has(j)); if (rest.length && out[0]?.pts) out[0].extra = rest;
      return out.filter(Boolean); }) };
}
function refreshLbView(s, mutateIt = true) {
  const d = s.c.lb && lbDoc(s.c.lb); if (!d) { toast('The linked drawing is not in this browser'); return; }
  const go = () => { const fr = lbViewOn(s.c.lbView) ? null : s.c.diagram.frame, nd = lbToDiagram(d, s.template, fr, s.c.lbView); if (fr) nd.frame = fr; s.c.diagram = nd; };
  mutateIt ? mutate(go) : go();
}
function setLbView(s, patch) { s.c.lbView = { mode: 'all', groups: [], tags: [], nodes: [], rest: 'fade', frame: 'focus', ...(s.c.lbView || {}), ...patch }; refreshLbView(s); }
function toggleIn(list, v) { const a = [...(list || [])]; const i = a.indexOf(v); i >= 0 ? a.splice(i, 1) : a.push(v); return a; }
/* A new slide after this one with the same drawing: change its view and the step between them morphs. */
function nextView(s) {
  let n;
  mutate(() => { n = blankScene(s.template, { kicker: s.c.kicker, title: s.c.title, lb: s.c.lb, lbView: JSON.parse(JSON.stringify(s.c.lbView || { mode: 'all' })), diagram: JSON.parse(JSON.stringify(s.c.diagram)) }); insertAfter(s, n); st.view = 'scene'; st.edSel = null; });
  toast('Next slide made with the same drawing: choose its view, and the step between the two morphs');
}
function importLinkboard(id) {
  let d; try { d = JSON.parse(ls.get('linkboard.doc.' + id)); } catch (_) {}
  if (!d) { toast('Could not read that diagram'); return; }
  const s = S(st.sel);
  let widened = false;
  mutate(() => {
    if (!['diagram', 'diagram-notes'].includes(s.template)) s.template = 'diagram';
    if (s.template === 'diagram-notes' && (d.nodes || []).length > 8) { s.template = 'diagram'; widened = true; }
    s.c.diagram = lbToDiagram(d, s.template, null, s.c.lb === id ? s.c.lbView : null); if (s.c.lb !== id) delete s.c.lbView; s.c.lb = id;
    if (!s.c.title || /^(Going deeper|In depth|New scene|New slide)$/.test(s.c.title)) s.c.title = d.title;
  });
  toast(widened ? `Using “${d.title}” across the whole slide (it is too big to share it with points; they are kept: Template → Diagram + points brings them back)` : 'Using “' + d.title + '” from Linkboard: changes saved there appear on this slide');
}
/* ---- editing a slide's drawing in Linkboard
   The slide's diagram becomes a Linkboard drawing (same box ids, so morphs still work), saved in
   this browser and opened in Linkboard. Every save there comes back to the slide through browser
   storage. The slide stays linked until you unlink it. */
function diagramToLb(s) {
  const dg = s.c.diagram, groups = dg.boxes.filter(b => b.shape === 'group'), tags = new Map();
  const inside = (b, g) => b !== g && b.x >= g.x && b.y >= g.y && b.x + b.w <= g.x + g.w && b.y + b.h <= g.y + g.h;
  const nodes = dg.boxes.map(b => { const host = groups.filter(g => inside(b, g)).sort((p, q) => p.w * p.h - q.w * q.h)[0];
    const own = b.venn && b.lbShape;   // a Venn keeps shapes that slides do not have themselves
    return { ...(b.venn ? { venn: clone(b.venn) } : {}), id: b.id, name: b.label || '', x: b.x, y: b.y, w: b.w, h: b.h, color: b.color || 'slate', shape: own || (b.shape === 'pill' ? 'pill' : b.shape === 'circle' ? 'ellipse' : b.shape === 'sticky' ? 'note' : 'rounded'), parent: host?.id || null, notes: b.info || '', props: [], ports: b.ports || [], ...(own ? {} : { sqShape: b.shape || 'rounded' }), sqSub: b.sub || '' }; });
  const edges = dg.links.map(l => {
    let tag = null;
    if (l.signals?.length) {
      const key = l.tag || l.net || l.id;
      tag = tags.get(key);
      if (!tag) {
        tag = { id:uid('t'), name:l.kind || l.label || 'Signals', src:l.src, color:l.color || 'slate', style:l.style || 'solid', arrow:l.direction || 'none', signals:l.signals };
        tags.set(key,tag);
      }
    } else if (l.label) { const key = l.label + '|' + (l.color || 'slate'); tag = tags.get(key); if (!tag) { tag = { id: uid('t'), name: l.label, color: l.color || 'slate', style: 'solid', arrow: 'end', signals: lines(l.detail).map(x => { const m = x.match(/^(.+?)(?:\s+[—–-]\s+|:\s+)(.*)$/); return m ? { name: m[1], detail: m[2] } : { name: x }; }) }; tags.set(key, tag); } }
    return { id: l.id, from: l.from, to: l.to, fromPort:l.fromPort, toPort:l.toPort, pinMap:l.pinMap, taps: [], tag: tag?.id || null, style: l.style === 'dashed' ? 'dashed' : 'solid', arrow: l.arrow === false ? 'none' : 'end', label: '', note: l.label ? '' : (l.detail || ''), waypoints: [] };
  });
  if(dg.logic){
    const logic=new Map(dg.logic.nodes.map(n=>[n.id,n.logic]));
    for(const n of nodes)if(logic.has(n.id))n.logic=logic.get(n.id);
    for(const e of edges){const l=dg.logic.links.find(l=>l.from===e.from&&l.to===e.to);if(l?.role)e.logicRole=l.role;else delete e.logicRole}
    for(const e of edges)if(logic.has(e.from)&&logic.has(e.to)&&!dg.logic.links.some(l=>l.from===e.from&&l.to===e.to))e.logicOff=true;
  }
  return { id: uid('d'), ...(dg.diagramInk?{diagramInk:clone(dg.diagramInk)}:{}), ...(dg.logic?{logicScenarios:dg.logic.scenarios}:{}), title: s.c.title || 'Slide drawing', desc: `Drawn for “${deck.title}”, slide ${slideNum(s)}`, nodes, edges, tags: [...tags.values()], fromSlide: true, updated: Date.now() };
}
function lbSave(d) {
  try {
    saveIndexed('linkboard.doc.' + d.id,migrate(d,'drawing'),'linkboard.index',{id:d.id,title:d.title,updated:d.updated});
    return true;
  } catch (e) { toast('Drawing not saved. ' + e.message); return false; }
}
const lbDoc = id => { try { return JSON.parse(ls.get('linkboard.doc.' + id) || 'null'); } catch (_) { return null; } };
function editInLinkboard(s) {
  if (!s) return;
  let id = s.c.lb && lbDoc(s.c.lb) ? s.c.lb : null;
  if (!id) { const d = diagramToLb(s); if (!lbSave(d)) return; id = d.id; mutate(() => {
    const old=s.c.diagram.logic?.id;
    if(old)for(const scene of deck.scenes){
      if(scene.c.diagram?.logic?.id===old){scene.c.diagram.logic.id=id;scene.c.lb=id}
      if(scene.route?.graph===old)scene.route.graph=id;
      for(const o of [scene,...scene.detours])if(o.decision?.graph===old)o.decision.graph=id;
    }
    s.c.lb = id; if (!['diagram', 'diagram-notes'].includes(s.template)) s.template = 'diagram'; }); }
  const url = `../index.html?doc=${encodeURIComponent(id)}&from=sidequest&scene=${encodeURIComponent(s.id)}&n=${encodeURIComponent(slideNum(s))}&deck=${encodeURIComponent(deck.title)}`;
  const w = window.open(url, 'linkboard-' + id);
  if (!w) location.href = url;
  else toast('Drawing opened in Linkboard: save there and this slide updates');
}
function unlinkLinkboard(s) { mutate(() => {
  for (const l of s.c.diagram.links) if (l.spine) { delete l.spine; delete l.pts; delete l.extra; delete l.source; }
  for (const b of s.c.diagram.boxes) delete b.lbShape; delete s.c.lb; delete s.c.lbView; s.c.diagram.boxes = s.c.diagram.boxes.filter(b => !b.ghost); s.c.diagram.links = s.c.diagram.links.filter(l => !l.ghost); }); toast('Unlinked: the slide keeps its copy of what it showed'); }
/* A save in Linkboard (another tab) lands in browser storage: every slide using that drawing updates. */
addEventListener('storage', e => {
  if (VIEWER || AUDIENCE || !e.key?.startsWith('linkboard.doc.') || !e.newValue || !deck) return;
  const id = e.key.slice(14), users = deck.scenes.filter(x => x.c.lb === id); if (!users.length) return;
  let d; try { d = JSON.parse(e.newValue); } catch (_) { return; }
  mutate(() => { for (const x of users) { const fr = lbViewOn(x.c.lbView) ? null : x.c.diagram.frame, nd = lbToDiagram(d, x.template, fr, x.c.lbView); if (fr) nd.frame = fr; x.c.diagram = nd; } });
  toast(users.length > 1 ? `${users.length} slides updated from Linkboard` : `Slide ${slideNum(users[0])} updated from Linkboard`);
});
/* Previews: the move into a scene (or out of it along a path) plays on the slide in the scene
   editor, or in a small window over the map. */
const TR_NAME = { morph: 'Morph', 'zoom-in': 'Zoom into the box', 'zoom-back': 'Zoom back out', rejoin: 'Rejoin', slide: 'Slide', fade: 'Fade', fly: 'Fly over the map', journey: 'Map step' };
function moveInto(s) {
  const p = sceneBefore(s); if (!p) return null;
  const q = A.quest.get(s.id), how = q && q.step === 0 ? 'detour' : 'next';
  return { from: p, how, det: how === 'detour' ? q.detour : null };
}
function previewInto(s) { const m = moveInto(s); if (!m) { toast('Nothing comes before this slide, so there is no transition into it'); return; } previewMove(m.from, s, m.how, m.det); }
let pvRun = 0;
async function previewMove(from, to, how, det) {
  const run = ++pvRun, tr = pickTransition(from, to, how, det), panel = $('#tprev'); let box;
  /* with the audience window open, the preview plays there, full size, rather than in a small window */
  if (audienceLive && bc) { audienceShown = to.id; bc.postMessage({ t: 'show', id: from.id }); setTimeout(() => bc.postMessage({ t: 'go', from: from.id, to: to.id, tr }), 350);
    if (st.view !== 'scene') { panel.classList.remove('on'); toast(`Playing ${TR_NAME[tr.kind] || tr.kind} in the audience window`); return; } }
  if (st.view === 'scene') { renderEditor(); box = $('#edbox'); panel.classList.remove('on'); }
  else {
    panel.innerHTML = `<div class="tpcap"><span>${esc(slideNum(from))} ${esc(sceneName(from))} → ${esc(slideNum(to))} ${esc(sceneName(to))}</span><span>${esc(TR_NAME[tr.kind] || tr.kind)}</span></div><div class="tphost"><div class="stagebox"></div></div>`;
    panel.classList.add('on'); const host = panel.querySelector('.tphost'); box = host.firstChild; fitStage(host, box, 480, 270);
  }
  const cur = makeSlide(from, { num: slideNum(from), at: from.id, present: true }), nxt = makeSlide(to, { num: slideNum(to), at: to.id, present: true });
  box.innerHTML = ''; box.appendChild(cur);
  await new Promise(r => setTimeout(r, 300)); if (run !== pvRun) return;
  await runTransition(box, cur, nxt, tr, from, to);
  await new Promise(r => setTimeout(r, 900)); if (run !== pvRun) return;
  if (st.view === 'scene') renderEditor(); else panel.classList.remove('on');
}

