function currentTrace() {
  if (view.netHi) { const t = netTrace(view.netHi); if (t) return t; view.netHi = null; }
  if (!view.trace) return null;
  const graph = traceGraph(doc.edges.filter(visibleConnection),sigs,{breakout:isBreakout});
  const result = walkSignal(graph,view.trace.start,view.trace.choices);
  if (!result.seen.size) { view.trace = null; return null; }
  view.trace.choices = result.previews;
  return {...result,graph};
}
function traceInspector(ids) {
  const trace = view.traced;
  const graph = trace?.graph || (ids.length === 1 && traceGraph(doc.edges.filter(visibleConnection),sigs,{breakout:isBreakout}));
  if (!graph) return '';
  const nodeName = id => byId(id)?.name || 'Unnamed';
  const buttons = [...graph.rows.values()].filter(r => ids.length === 1 &&
    (r.edge.id === ids[0] || r.ends.some(x => x.node === ids[0])));
  const ends = row => row.ends.map(x => nodeName(x.node)).join(' ↔ ');
  const start = buttons.map(r => `<button class="btn sm${trace?.seen.has(r.key) ? ' primary' : ''}" data-trace="${esc(r.key)}" title="${esc(ends(r))}">${esc(r.signal.name)}${byId(ids[0]) ? ' · ' + esc(r.ends.filter(x=>x.node !== ids[0]).map(x=>nodeName(x.node)).join(', ')) : ''}</button>`).join('');
  if (!start && !trace) return '';
  let detail = '';
  if (trace) {
    const {seen,options} = trace;
    const rows = [...seen].map(key => {
      const row = graph.rows.get(key);
      return `<div class="trace-hop"><b>${esc(row.signal.name)}</b> · ${esc([tagOf(row.edge)?.name,row.edge.label].filter(Boolean).join(' · '))}
        ${row.ends.map((en,i) => {
          const n = byId(en.node), port = n?.ports?.find(p => p.id === en.port);
          const path = n ? [...ancestors(n).reverse(),n].map(x=>x.name).join(' › ') : '';
          const local = endSignalName(row,en), named = local !== row.signal.name ? ' · '+esc(local) : '';
          return `<div class="trace-end"><span title="${esc(path)}">${esc(path)}${port ? ' · '+esc(port.name) : ''}${named}</span>
            ${EDIT ? `<input class="inp" aria-label="Pin on ${esc(path)}" data-pin-key="${esc(key)}" data-end="${i}" value="${esc(en.pin || '')}" placeholder="Pin">` : esc(en.pin || '')}</div>`;
        }).join('')}</div>`;
    }).join('');
    detail = `<div class="trace-header"><b>${trace.net ? 'Net '+esc(trace.net.name)+' · ' : ''}${trace.nodes.size} boxes · ${seen.size} connections</b><button class="btn sm" data-trace-clear>Clear</button></div>
      ${view.trace?.choices.length ? '<p class="hint-sm">Includes a temporary continuation. <button class="btn sm" data-trace-back>Step back</button></p>' : ''}
      ${rows}
      ${options.size ? '<div class="sub-h">Unconfirmed paths</div><p class="hint-sm">Preview a possible continuation without changing the drawing.</p>' + [...options].map(([key,node]) => {
        const r = graph.rows.get(key);
        return `<button class="btn sm" data-trace-next="${esc(key)}">${esc(nodeName(node))} → ${esc(r.ends.filter(x=>x.node !== node).map(x=>nodeName(x.node)).join(', '))} · ${esc(r.signal.name)}</button>`;
      }).join('') : ''}
      ${EDIT ? '<p class="hint-sm">At a connector, give both conductors the same pin ID to join them. Pins are local to each box. Leave blank to use the matching signal on a shared port.</p>' : ''}`;
  }
  return `<div class="sec trace-panel"><h3>${trace?.net ? 'Net' : 'Trace signal'}</h3>${start ? '<div class="btns">'+start+'</div>' : ''}${detail}</div>`;
}

insp.addEventListener('click', e => {
  const b = e.target.closest('.trace-panel button');
  if (!b) return;
  if (b.dataset.trace) view.trace = {start:b.dataset.trace,choices:[]};
  else if (b.dataset.traceNext) view.trace?.choices.push(b.dataset.traceNext);
  else if (b.hasAttribute('data-trace-back')) view.trace?.choices.pop();
  else { view.trace = null; view.netHi = null; }
  if (b.dataset.trace) view.netHi = null;
  view.focusTag = null;
  render();
});
insp.addEventListener('change', e => {
  const key = e.target.dataset.pinKey;
  if (!EDIT || !key) return;
  const row = view.traced?.graph.rows.get(key), en = row?.ends[+e.target.dataset.end];
  if (!en) return;
  const pinId = e.target.value.trim();
  mutate(() => {
    const id = row.signal.id;
    const edge = row.edge;
    const port = en.through ? '' : en.port;
    edge.pinMap = (edge.pinMap || []).filter(m => m.node !== en.node || (!en.through && m.port !== port) || m.signalId !== id);
    if (pinId) edge.pinMap.push({node:en.node,port,signalId:id,pinId});
  });
});
