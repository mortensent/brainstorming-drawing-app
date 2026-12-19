/* ------------------------------------------------------------------ wire it yourself
   A diagram slide set to "Wire it yourself" is presented without its connections. Drag from a
   box to the box it connects to; click a wire to take it away. Check marks each wire right or
   wrong and counts what is still missing; Show the answer brings the real connections back.
   The audience window follows. */
const PZ = new Map();
function isPuzzle(s) { return !!s?.puzzle && ['diagram', 'diagram-notes'].includes(s.template); }
const pzState = sid => PZ.get(sid) || (PZ.set(sid, { wires: [], checked: false, reveal: false }), PZ.get(sid));
const pairKey = (a, b) => JSON.stringify(a < b ? [a,b] : [b,a]);
const pzBoxes = s => s.c.diagram.boxes.filter(b => !b.ghost && b.shape !== 'group');
function puzzleSettings(s) {
  const ports = s.c.diagram?.boxes?.some(b => b.ports?.length);
  return `<label class="chk"><input type="checkbox" data-f="puzzle"${s.puzzle ? ' checked' : ''}> Wire it yourself</label>${s.puzzle ? `
    <label class="fld"><span>Grading</span><select data-f="level">
    <option value="connect">Connectivity · box pairs</option>
    <option value="engineering" ${s.level === 'engineering' ? 'selected' : ''}>Engineering · type and direction</option>
    <option value="expert" ${s.level === 'expert' ? 'selected' : ''} ${ports ? '' : 'disabled'}>Expert · ports and checks</option></select></label>
    <p class="hint">Drag between boxes. Connectivity counts each pair once. Engineering counts each wire separately. Expert uses Linkboard ports and checks the wiring. ${ports ? '' : 'Use a linked drawing with ports for Expert.'}</p>` : ''}`;
}
const detailed = s => ['engineering','expert'].includes(s.level);
function puzzleLinks(s) {
  const ok = new Set(pzBoxes(s).map(b => b.id));
  return s.c.diagram.links.filter(l => !l.ghost && ok.has(l.from) && ok.has(l.to) && l.from !== l.to);
}
const linkType = l => l.kind || l.label || 'Untyped';
const linkDir = l => l.direction || (l.arrow === false ? 'none' : 'end');
function wireKey(s,w) {
  if (!detailed(s)) return pairKey(w.a,w.b);
  const ends = [[w.a,s.level === 'expert' ? w.pa || '' : ''],[w.b,s.level === 'expert' ? w.pb || '' : '']];
  if (w.direction !== 'end' && w.a > w.b) ends.reverse();
  return JSON.stringify([ends,w.kind,w.direction]);
}
function pzScore(s,z) {
  const remaining = new Map();
  for (const l of puzzleLinks(s)) {
    const key = wireKey(s,{a:l.from,b:l.to,kind:linkType(l),direction:linkDir(l),pa:l.fromPort,pb:l.toPort});
    remaining.set(key, detailed(s) ? (remaining.get(key) || 0) + 1 : 1);
  }
  const total = [...remaining.values()].reduce((a,b) => a+b,0);
  const matches = z.wires.map(w => {
    const key = wireKey(s,w), count = remaining.get(key);
    if (!count) return false;
    remaining.set(key,count-1); return true;
  });
  const right = matches.filter(Boolean).length;
  return {matches,total,right,wrong:matches.length-right,missing:total-right};
}
function expertIssues(s,z) {
  const links = puzzleLinks(s), nodes = pzBoxes(s).map(b => ({id:b.id,name:b.label,ports:b.ports || []}));
  const tags = new Map(), edges = [], nets = new Map();
  for (const [i,w] of z.wires.entries()) {
    const l = links.find(x => linkType(x) === w.kind && pairKey(w.a,w.b) === pairKey(x.from,x.to)) || links.find(x => linkType(x) === w.kind);
    if (l?.tag) tags.set(l.tag,{id:l.tag,name:w.kind,src:l.src,volts:l.volts});
    const e = {id:'wire'+i,tag:l?.tag,from:w.a,to:w.b,fromPort:w.pa,toPort:w.pb};
    if (l?.net && [w.a,w.b].includes(l.from) && [w.a,w.b].includes(l.to)) {
      if (e.from !== l.from) { [e.from,e.to] = [e.to,e.from]; [e.fromPort,e.toPort] = [e.toPort,e.fromPort]; }
      const root = nets.get(l.net);
      if (root && root.fromPort === e.fromPort) { root.taps.push({node:e.to,port:e.toPort}); continue; }
      e.taps = []; e.bus = l.bus; e.route = l.route; nets.set(l.net,e);
    }
    edges.push(e);
  }
  return checkWiring({nodes,edges,tags:[...tags.values()]}).all.filter(p => !p.accepted);
}
function chooseWire(s,sl,z,a,b) {
  const boxes = pzBoxes(s), types = [...new Set(puzzleLinks(s).map(linkType))].sort();
  const dlg = document.createElement('dialog');
  dlg.style.cssText = 'margin:auto;border:none;border-radius:14px;padding:24px;background:#fff;color:#172235;font:17px system-ui;max-width:90vw';
  const ports = (box,key) => s.level !== 'expert' ? '' : `<label>${esc(box.label)}<select name="${key}"><option value="">No port</option>${(box.ports || []).map(p => `<option value="${esc(p.id)}">${esc(p.name)} · ${esc(p.type)}</option>`).join('')}</select></label>`;
  const x = boxes.find(n => n.id === a), y = boxes.find(n => n.id === b);
  dlg.innerHTML = `<form method="dialog" style="display:grid;gap:14px"><b>${esc(x.label)} → ${esc(y.label)}</b>
    <label>Connection<select name="kind">${types.map(t => `<option>${esc(t)}</option>`).join('')}</select></label>
    <label>Direction<select name="direction"><option value="end">→ As drawn</option><option value="reverse">← Reverse</option><option value="both">↔ Both</option><option value="none">— No arrow</option></select></label>
    ${ports(x,'pa')}${ports(y,'pb')}<div><button value="cancel">Cancel</button> <button value="add">Add wire</button></div></form>`;
  for (const el of dlg.querySelectorAll('select,button')) el.style.cssText = 'margin-left:12px;padding:9px;background:#e5edff;color:#153064;border:0;border-radius:6px;font:inherit;cursor:pointer';
  dlg.onkeydown = e => e.stopPropagation();
  dlg.onclick = e => e.stopPropagation();
  dlg.onclose = () => {
    if (dlg.returnValue === 'add' && sl.isConnected) {
      const w = {a,b,...Object.fromEntries(new FormData(dlg.querySelector('form')))};
      if (w.direction === 'reverse') { w.direction = 'end'; [w.a,w.b] = [w.b,w.a]; [w.pa,w.pb] = [w.pb,w.pa]; }
      z.wires.push(w); z.checked = false; pzDraw(sl); pzSend(s.id);
    }
    dlg.remove();
  };
  document.body.append(dlg); dlg.showModal();
}
/* where the line from a box's centre towards a point leaves the box */
function edgeOf(b, p) {
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2, dx = p.x - cx, dy = p.y - cy;
  if (!dx && !dy) return { x: cx, y: cy };
  const t = Math.min(dx ? (b.w / 2) / Math.abs(dx) : Infinity, dy ? (b.h / 2) / Math.abs(dy) : Infinity);
  return { x: cx + dx * Math.min(1, t), y: cy + dy * Math.min(1, t) };
}
function pzWiresSVG(s, z, temp) {
  const bx = new Map(pzBoxes(s).map(b => [b.id, b])), ans = z.checked || z.reveal ? pzScore(s,z).matches : null;
  /* a long wire bows (upwards, or sideways when it runs up and down) so it clears the boxes in between */
  let lane = 0, mid;
  const line = (a, b, cls) => { const ca = { x: a.x + a.w / 2, y: a.y + a.h / 2 }, cb = { x: b.x + b.w / 2, y: b.y + b.h / 2 }, dx = cb.x - ca.x, dy = cb.y - ca.y, len = Math.hypot(dx, dy) || 1;
    const bend = (len < 320 ? 0 : Math.min(len * .22, 170)) + lane; let nx = dy / len, ny = -dx / len; if (ny > 0 || (!ny && nx < 0)) { nx = -nx; ny = -ny; }
    const c = { x: (ca.x + cb.x) / 2 + nx * bend, y: (ca.y + cb.y) / 2 + ny * bend }, pa = edgeOf(a, bend ? c : cb), pb = edgeOf(b, bend ? c : ca);
    mid = [(pa.x + pb.x + 2*c.x)/4,(pa.y + pb.y + 2*c.y)/4];
    return `<path class="${cls}" d="M${pa.x.toFixed(1)},${pa.y.toFixed(1)} Q${c.x.toFixed(1)},${c.y.toFixed(1)} ${pb.x.toFixed(1)},${pb.y.toFixed(1)}"/>`; };
  let h = z.wires.map((w, i) => { const a = bx.get(w.a), b = bx.get(w.b); if (!a || !b) return '';
    const st = ans ? (ans[i] ? ' right' : ' wrong') : '';
    const parallel = z.wires.filter(v => pairKey(v.a,v.b) === pairKey(w.a,w.b));
    lane = (parallel.indexOf(w) - (parallel.length-1)/2)*72;
    const name = w.kind ? w.kind + ' ' + (w.direction === 'both' ? '↔' : w.direction === 'none' ? '—' : '→ ' + b.label) : '';
    return `<g class="pzw${st}" data-pzw="${i}">${line(a, b, 'hit')}${line(a, b, 'w')}${name ? `<text x="${mid[0]}" y="${mid[1]-6}" text-anchor="middle" font-size="17" fill="var(--s-ink)" stroke="var(--s-bg)" stroke-width="5" paint-order="stroke">${esc(name)}</text>` : ''}</g>`; }).join('');
  if (temp) { const a = bx.get(temp.a); if (a) { const pa = edgeOf(a, temp); h += `<line class="pztemp" x1="${pa.x}" y1="${pa.y}" x2="${temp.x}" y2="${temp.y}"/>`; } }
  return h;
}
function pzDraw(slideEl, temp) {
  const s = S(slideEl?.dataset.sid); if (!s || !isPuzzle(s)) return;
  const z = pzState(s.id), sc = pzScore(s, z);
  slideEl.classList.toggle('pzreveal', z.reveal);
  slideEl.querySelector('.pzwires').innerHTML = pzWiresSVG(s, z, temp);
  const msg = z.reveal ? `The answer: ${sc.total} connection${sc.total === 1 ? '' : 's'}${z.wires.length ? ` · you had ${sc.right} right${sc.wrong ? `, ${sc.wrong} wrong` : ''}` : ''}`
    : z.checked ? (sc.right === sc.total && !sc.wrong ? `All ${sc.total} connections right ✓` : `${sc.right} of ${sc.total} right${sc.wrong ? ` · ${sc.wrong} wrong` : ''}${sc.missing ? ` · ${sc.missing} still to find` : ''}`)
    : z.wires.length ? `${z.wires.length} wire${z.wires.length === 1 ? '' : 's'} drawn · ${sc.total} to find` : `${sc.total} connection${sc.total === 1 ? '' : 's'} to find: drag from box to box`;
  const bar = slideEl.querySelector('.pzbar');
  const issues = z.checked && s.level === 'expert' ? expertIssues(s,z) : [];
  bar.classList.toggle('done', z.checked && sc.total > 0 && sc.right === sc.total && !sc.wrong && !issues.length);
  const status = bar.querySelector('.pzs');
  bar.querySelector('[data-pz="check"]').disabled = sc.total === 0;
  status.style.maxWidth = '600px';
  status.textContent = !sc.total ? 'No connections to grade' : issues.length ? sc.right + '/' + sc.total + ' matched · ' + issues.length + ' checks · ' + issues[0].msg : !detailed(s) ? msg + ' · box pairs only' : msg;
  status.title = issues.map(i => i.msg).join('\n');
  bar.querySelector('[data-pz="reveal"]').textContent = z.reveal ? 'Hide the answer' : 'Show the answer';
}
function pzSend(sid) { if (!AUDIENCE) bc?.postMessage({ t: 'pz', sid, z: PZ.get(sid) || null }); }
function pzCmd(sid, c) {
  const z = pzState(sid);
  if (c === 'check') { z.checked = true; }
  else if (c === 'reveal') z.reveal = !z.reveal;
  else if (c === 'reset') { z.wires = []; z.checked = false; z.reveal = false; }
  pzDraw(pbox.querySelector(`:scope > .slide[data-sid="${sid}"]`)); pzSend(sid);
}
let pzDrag = null, pzEat = 0;
function pzPoint(slideEl, e) { const r = slideEl.getBoundingClientRect(), k = r.width / W; return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k }; }
$('#pstage').addEventListener('pointerdown', e => {
  if (!PR.on || AUDIENCE || TV.on || PR.busy || e.button !== 0) return;
  const box = e.target.closest?.('#pbox > .slide.pzon .dbox'); if (!box || box.classList.contains('sh-group')) return;
  const sl = box.closest('.slide'); e.stopPropagation(); e.preventDefault();
  pzDrag = { sid: sl.dataset.sid, a: box.dataset.bid, el: sl, moved: false, sx: e.clientX, sy: e.clientY };
}, true);
addEventListener('pointermove', e => {
  if (!pzDrag) return;
  if (!pzDrag.moved && Math.hypot(e.clientX - pzDrag.sx, e.clientY - pzDrag.sy) < 6) return;
  pzDrag.moved = true; const p = pzPoint(pzDrag.el, e); pzDraw(pzDrag.el, { a: pzDrag.a, ...p });
  pzDrag.el.querySelectorAll('.dbox.pzover').forEach(x => x.classList.remove('pzover'));
  const over = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.dbox'); if (over && over.dataset.bid !== pzDrag.a && !over.classList.contains('sh-group')) over.classList.add('pzover');
});
addEventListener('pointerup', e => {
  const d = pzDrag; if (!d) return; pzDrag = null; pzEat = d.moved ? Date.now() : 0;   /* the click that ends a drag does not move the talk on */
  d.el.querySelectorAll('.dbox.pzover').forEach(x => x.classList.remove('pzover'));
  const over = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.dbox'), b = over?.dataset.bid, z = pzState(d.sid);
  if (d.moved && b && b !== d.a && !over.classList.contains('sh-group')) {
    if (detailed(S(d.sid))) { pzDraw(d.el); chooseWire(S(d.sid),d.el,z,d.a,b); return; }
    const k = pairKey(d.a, b), i = z.wires.findIndex(w => pairKey(w.a, w.b) === k);
    if (i >= 0) z.wires.splice(i, 1); else z.wires.push({ a: d.a, b });
    z.checked = false;
  }
  pzDraw(d.el); pzSend(d.sid);
});

