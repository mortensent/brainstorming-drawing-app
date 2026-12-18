/* ------------------------------------------------------------------ follow the event
   Animate and step through sequences of hardware & firmware events across components
   and connections (e.g. button press -> MCU interrupt -> CAN frame -> motor start). */
const EVENT_KINDS = [
  ['hardware', 'Hardware', '#0284c7'],
  ['firmware', 'Firmware', '#7c3aed'],
  ['bus', 'Bus / Comms', '#059669'],
  ['actuation', 'Actuation', '#d97706'],
];
let eventTimer = null;

function activeEvent() {
  if (!view.eventPlay) return null;
  const ev = (doc.events || []).find(x => x.id === view.eventPlay.id);
  if (!ev || !ev.steps?.length) { view.eventPlay = null; return null; }
  const idx = Math.max(0, Math.min(view.eventPlay.step, ev.steps.length - 1));
  view.eventPlay.step = idx;
  return { ev, idx, step: ev.steps[idx] };
}

function eventFocus() {
  const cur = activeEvent();
  if (!cur) return null;
  const nodes = new Set(), edges = new Set();
  for (let i = 0; i <= cur.idx; i++) {
    const st = cur.ev.steps[i];
    if (st.node && byId(st.node)) {
      nodes.add(visibleId(st.node));
      for (const a of ancestors(byId(st.node))) nodes.add(a.id);
    }
    if (st.toNode && byId(st.toNode)) {
      nodes.add(visibleId(st.toNode));
      for (const a of ancestors(byId(st.toNode))) nodes.add(a.id);
    }
    if (st.edge && edgeById(st.edge)) edges.add(st.edge);
  }
  return { nodes, edges };
}

function startEvent(id, autoPlay = false) {
  const ev = (doc.events || []).find(x => x.id === id);
  if (!ev || !ev.steps?.length) { toast('Add at least one step to play this walkthrough.'); return; }
  stopEventTimer();
  view.trace = null; view.netHi = null; view.focusTag = null;
  view.eventPlay = { id: ev.id, step: 0, playing: autoPlay };
  render();
  if (autoPlay) scheduleEventTick();
}

function stopEvent(silent = false) {
  stopEventTimer();
  if (!view.eventPlay) return;
  view.eventPlay = null;
  if (!silent) render();
}

function stopEventTimer() {
  if (eventTimer) { clearTimeout(eventTimer); eventTimer = null; }
}

function scheduleEventTick() {
  stopEventTimer();
  const cur = activeEvent();
  if (!cur || !view.eventPlay?.playing) return;
  const dwell = Math.max(600, Math.min(10000, +cur.step.duration || 1800));
  eventTimer = setTimeout(() => {
    const c = activeEvent();
    if (!c || !view.eventPlay?.playing) return;
    if (c.idx + 1 < c.ev.steps.length) {
      view.eventPlay.step = c.idx + 1;
      renderCanvas(); renderEventBar();
      scheduleEventTick();
    } else {
      view.eventPlay.playing = false;
      renderEventBar();
    }
  }, dwell);
}

function stepEvent(delta) {
  const cur = activeEvent();
  if (!cur) return;
  stopEventTimer();
  view.eventPlay.playing = false;
  view.eventPlay.step = Math.max(0, Math.min(cur.ev.steps.length - 1, cur.idx + delta));
  renderCanvas(); renderEventBar();
}

function toggleEventPlay() {
  const cur = activeEvent();
  if (!cur) return;
  if (view.eventPlay.playing) {
    view.eventPlay.playing = false;
    stopEventTimer();
    renderEventBar();
  } else {
    if (cur.idx >= cur.ev.steps.length - 1) view.eventPlay.step = 0;
    view.eventPlay.playing = true;
    renderCanvas(); renderEventBar();
    scheduleEventTick();
  }
}

function eventOverlaySVG() {
  const cur = activeEvent();
  if (!cur) return '';
  const { step, idx } = cur;
  const kindDef = EVENT_KINDS.find(k => k[0] === step.kind) || EVENT_KINDS[0];
  const col = kindDef[2];
  let s = '<g class="event-overlay">';

  // Active node ring + step badge
  const srcId = step.node && visibleId(step.node);
  const srcNode = srcId && byId(srcId);
  if (srcNode) {
    const b = box(srcNode);
    s += `<rect class="ev-ring" x="${r1(b.x - 6)}" y="${r1(b.y - 6)}" width="${r1(b.w + 12)}" height="${r1(b.h + 12)}" rx="12" style="stroke:${col}"/>`;
    s += `<g class="ev-num" transform="translate(${r1(b.x - 6)},${r1(b.y - 6)})"><circle r="11" style="fill:${col}"/><text y="4" text-anchor="middle">${idx + 1}</text></g>`;
  }

  // Destination node subtle halo
  const dstId = step.toNode && visibleId(step.toNode);
  const dstNode = dstId && dstId !== srcId && byId(dstId);
  if (dstNode) {
    const b = box(dstNode);
    s += `<rect class="ev-target" x="${r1(b.x - 4)}" y="${r1(b.y - 4)}" width="${r1(b.w + 8)}" height="${r1(b.h + 8)}" rx="10" style="stroke:${col}"/>`;
  }

  // Active edge animated signal pulse
  const ed = step.edge && edgeById(step.edge);
  const it = ed && lastRoutes.get(ed.id);
  if (it?.result?.paths?.length) {
    const rad = doc.routeOpts?.corner ?? 10;
    for (const p of it.result.paths) {
      if (!p.pts || p.pts.length < 2) continue;
      let pts = p.pts;
      // Orient pulse from step.node toward step.toNode when the path starts at the destination.
      if (srcNode && dstNode) {
        const sc = ctr(box(srcNode)), dc = ctr(box(dstNode));
        const dStart = dist(pts[0], sc) + dist(pts[pts.length - 1], dc);
        const dRev = dist(pts[0], dc) + dist(pts[pts.length - 1], sc);
        if (dRev < dStart) pts = [...pts].reverse();
      }
      const d = p.bez ? bezD(p.bez) : polyPath(pts, rad, null);
      s += `<path class="ev-path" d="${d}" style="stroke:${col}"/>`;
      s += `<circle class="ev-packet" r="5.5" style="fill:${col}"><animateMotion dur="1.1s" repeatCount="indefinite" path="${d}"/></circle>`;
    }
    if (step.signal) {
      const lp = labelPoint(it.result.paths[0]);
      const tw = Math.max(48, step.signal.length * 6.8 + 18);
      s += `<g class="ev-sig" transform="translate(${r1(lp.x)},${r1(lp.y - 20)})"><rect x="${r1(-tw / 2)}" y="-11" width="${r1(tw)}" height="22" rx="11" style="fill:${col}"/><text y="3.8" text-anchor="middle">${esc(step.signal)}</text></g>`;
    }
  }
  return s + '</g>';
}

function renderEventBar() {
  const bar = $('#event-bar'); if (!bar) return;
  const cur = activeEvent();
  bar.hidden = !cur;
  if (!cur) { bar.innerHTML = ''; return; }
  const { ev, idx, step } = cur;
  const kindDef = EVENT_KINDS.find(k => k[0] === step.kind) || EVENT_KINDS[0];
  const playing = !!view.eventPlay.playing;
  const list = doc.events || [];
  bar.innerHTML = `<div class="ev-top">
      ${list.length > 1 ? `<select class="ev-pick" aria-label="Event sequence">${list.map(x => `<option value="${x.id}"${x.id === ev.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select>` : `<strong class="ev-title">${esc(ev.name)}</strong>`}
      <div class="ev-ctrl">
        <button class="btn sm" data-ev="prev" ${idx === 0 ? 'disabled' : ''} title="Previous step">◀</button>
        <button class="btn sm primary" data-ev="play">${playing ? '⏸ Pause' : '▶ Play'}</button>
        <button class="btn sm" data-ev="next" ${idx >= ev.steps.length - 1 ? 'disabled' : ''} title="Next step">▶</button>
        ${EDIT ? '<button class="btn sm" data-ev="edit">Edit</button>' : ''}
        <button class="btn sm" data-ev="close" title="Close (Esc)">✕</button>
      </div>
    </div>
    <div class="ev-body">
      <span class="ev-badge" style="background:${kindDef[2]}">${esc(kindDef[1])}</span>
      <div class="ev-text"><b>${idx + 1}. ${esc(step.title || 'Untitled step')}</b>${step.signal ? ` <code>${esc(step.signal)}</code>` : ''}${step.detail ? `<p>${esc(step.detail)}</p>` : ''}</div>
    </div>
    <div class="ev-dots">${ev.steps.map((st, i) => `<button class="ev-dot${i === idx ? ' on' : i < idx ? ' done' : ''}" data-ev-step="${i}" title="${i + 1}. ${esc(st.title || '')}">${i + 1}</button>`).join('')}</div>`;
  bar.querySelector('.ev-pick')?.addEventListener('change', e => startEvent(e.target.value, false));
  bar.querySelector('[data-ev="prev"]').onclick = () => stepEvent(-1);
  bar.querySelector('[data-ev="next"]').onclick = () => stepEvent(1);
  bar.querySelector('[data-ev="play"]').onclick = toggleEventPlay;
  bar.querySelector('[data-ev="edit"]')?.addEventListener('click', () => openEvents(ev.id));
  bar.querySelector('[data-ev="close"]').onclick = () => stopEvent();
  bar.querySelectorAll('[data-ev-step]').forEach(b => b.onclick = () => {
    stopEventTimer();
    view.eventPlay.playing = false;
    view.eventPlay.step = +b.dataset.evStep;
    renderCanvas(); renderEventBar();
  });
}

function openEvents(selectId) {
  const dlg = $('#dlg'), body = $('#dlg-body');
  $('#dlg-title').textContent = 'Follow the event · ' + doc.title;
  dlg.className = 'wide';
  let curId = selectId || view.eventPlay?.id || doc.events?.[0]?.id || null;

  const draw = () => {
    const list = doc.events || [];
    const ev = list.find(x => x.id === curId) || list[0] || null;
    curId = ev?.id || null;
    const nodeOpts = sel => `<option value="">— Box —</option>` + doc.nodes.map(n => `<option value="${n.id}"${n.id === sel ? ' selected' : ''}>${esc(n.name)}</option>`).join('');
    const edgeOpts = (nodeId, sel) => {
      const es = nodeId ? doc.edges.filter(e => endNodes(e).includes(nodeId)) : doc.edges;
      return `<option value="">— No connection —</option>` + es.map(e => {
        const t = tagOf(e), names = endNodes(e).map(id => byId(id)?.name || '?').join(' ↔ ');
        return `<option value="${e.id}"${e.id === sel ? ' selected' : ''}>${esc((t?.name || e.label || 'Link') + ' (' + names + ')')}</option>`;
      }).join('');
    };

    body.innerHTML = `<div class="ev-mgr">
      <div class="ev-list">
        <div class="btns" style="margin-top:0;margin-bottom:8px">
          ${EDIT ? '<button class="btn sm primary" data-evm="new">+ New sequence</button>' : ''}
          ${ev && ev.steps.length ? '<button class="btn sm" data-evm="play">▶ Play on canvas</button>' : ''}
        </div>
        ${list.length ? `<div class="list">${list.map(x => `<div class="it${x.id === curId ? ' on' : ''}" data-evm="pick" data-id="${x.id}"><span>${esc(x.name)}</span><span class="m">${x.steps.length} step${x.steps.length === 1 ? '' : 's'}</span></div>`).join('')}</div>`
          : '<p class="hint-sm">No event walkthroughs yet. Create one to animate a sequence of hardware, firmware and bus steps across your diagram.</p>'}
      </div>
      <div class="ev-ed">
        ${ev ? `
          <div class="row">
            <label class="fld" style="margin:0;flex:1"><span>Sequence name</span><input data-evf="name" value="${esc(ev.name)}" ${EDIT ? '' : 'disabled'}></label>
            ${EDIT ? '<button class="btn sm danger" data-evm="del" style="align-self:flex-end">Delete</button>' : ''}
          </div>
          <label class="fld"><span>Summary</span><input data-evf="desc" value="${esc(ev.desc || '')}" placeholder="What system behaviour does this explain?" ${EDIT ? '' : 'disabled'}></label>
          <div class="sub-h">Steps <small>${ev.steps.length}</small></div>
          <div class="ev-steps">${ev.steps.map((st, i) => `
            <div class="ev-step-card" data-i="${i}">
              <div class="ev-step-h">
                <strong>Step ${i + 1}</strong>
                <select data-evs="kind" ${EDIT ? '' : 'disabled'}>${EVENT_KINDS.map(([k, l]) => `<option value="${k}"${st.kind === k ? ' selected' : ''}>${l}</option>`).join('')}</select>
                <input data-evs="title" value="${esc(st.title || '')}" placeholder="What happens at this step?" ${EDIT ? '' : 'disabled'}>
                ${EDIT ? `<button class="x" data-evm="up" data-i="${i}" title="Move up" ${i === 0 ? 'disabled' : ''}>↑</button><button class="x" data-evm="dn" data-i="${i}" title="Move down" ${i === ev.steps.length - 1 ? 'disabled' : ''}>↓</button><button class="x" data-evm="rm-step" data-i="${i}" title="Remove step">✕</button>` : ''}
              </div>
              <div class="ev-step-grid">
                <select data-evs="node" ${EDIT ? '' : 'disabled'}>${nodeOpts(st.node)}</select>
                <select data-evs="edge" ${EDIT ? '' : 'disabled'}>${edgeOpts(st.node, st.edge)}</select>
                <select data-evs="toNode" ${EDIT ? '' : 'disabled'}>${nodeOpts(st.toNode)}</select>
                <input data-evs="signal" value="${esc(st.signal || '')}" placeholder="Signal / message (e.g. CAN 0x210)" ${EDIT ? '' : 'disabled'}>
              </div>
              <input class="ev-detail" data-evs="detail" value="${esc(st.detail || '')}" placeholder="Explanation shown during playback…" ${EDIT ? '' : 'disabled'}>
            </div>`).join('')}</div>
          ${EDIT ? '<div class="btns"><button class="btn sm" data-evm="add-step">+ Add step</button><button class="btn sm primary" data-evm="play">▶ Play on canvas</button><button class="btn sm" data-evm="present">Create slides</button></div>' : ''}
        ` : '<p class="hint-sm">Select or create a sequence to edit its steps.</p>'}
      </div>
    </div>`;

    body.querySelectorAll('[data-evm]').forEach(btn => btn.onclick = () => {
      const act = btn.dataset.evm, i = +btn.dataset.i;
      if (act === 'pick') { curId = btn.dataset.id; draw(); return; }
      if (act === 'play' && ev) { dlg.close(); startEvent(ev.id, true); return; }
      if (act === 'present' && ev) { dlg.close(); generatePresentation(null, ev.id); return; }
      if (!EDIT) return;
      if (act === 'new') {
        const first = [...view.sel].map(byId).find(Boolean) || doc.nodes[0];
        const ne = { id: uid('ev'), name: 'New walkthrough', desc: '', steps: first ? [{ id: uid('st'), kind: 'hardware', title: first.name + ' triggers event', detail: '', node: first.id, edge: '', toNode: '', signal: '', duration: 1800 }] : [] };
        mutate(() => { (doc.events ||= []).push(ne); });
        curId = ne.id; draw(); return;
      }
      if (!ev) return;
      if (act === 'del') { mutate(() => { doc.events = doc.events.filter(x => x.id !== ev.id); }); if (view.eventPlay?.id === ev.id) stopEvent(); curId = doc.events[0]?.id || null; draw(); }
      else if (act === 'add-step') {
        const prev = ev.steps[ev.steps.length - 1];
        const startNode = prev?.toNode || prev?.node || doc.nodes[0]?.id || '';
        mutate(() => { ev.steps.push({ id: uid('st'), kind: 'firmware', title: '', detail: '', node: startNode, edge: '', toNode: '', signal: '', duration: 1800 }); });
        draw();
      } else if (act === 'rm-step') { mutate(() => { ev.steps.splice(i, 1); }); draw(); }
      else if (act === 'up' && i > 0) { mutate(() => { [ev.steps[i - 1], ev.steps[i]] = [ev.steps[i], ev.steps[i - 1]]; }); draw(); }
      else if (act === 'dn' && i < ev.steps.length - 1) { mutate(() => { [ev.steps[i], ev.steps[i + 1]] = [ev.steps[i + 1], ev.steps[i]]; }); draw(); }
    });

    if (EDIT && ev) {
      body.querySelectorAll('[data-evf]').forEach(inp => inp.oninput = () => {
        mutate(() => { ev[inp.dataset.evf] = inp.value; }, 'ev:' + ev.id + ':' + inp.dataset.evf, { fromInspector: true });
      });
      body.querySelectorAll('.ev-step-card').forEach(card => {
        const st = ev.steps[+card.dataset.i];
        card.querySelectorAll('[data-evs]').forEach(inp => {
          const handler = () => {
            const k = inp.dataset.evs;
            mutate(() => {
              st[k] = inp.value;
              if (k === 'edge' && inp.value) {
                const ed = edgeById(inp.value);
                if (ed) {
                  const others = endNodes(ed).filter(id => id !== st.node);
                  if (others.length && !others.includes(st.toNode)) st.toNode = others[0];
                  if (!st.signal) { const t = tagOf(ed); if (t) st.signal = t.name; }
                }
              }
            }, 'evs:' + st.id + ':' + k, { fromInspector: true });
            if (k === 'node' || k === 'edge') draw();
          };
          inp.tagName === 'SELECT' ? (inp.onchange = handler) : (inp.oninput = handler);
        });
      });
    }
  };
  draw();
  if (!dlg.open) dlg.showModal();
}
