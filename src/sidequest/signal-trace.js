/* The slide carries its own pin mappings so tracing works in portable talks.
   Never travel through a hidden portion of a filtered drawing. */
// Native diagram connections can list one signal per line. Ordinary prose
// stays in the detail card. Linked drawings keep their stable signal IDs.
function slideSignals(l) {
  if (l.signals) return l.signals;
  return lines(l.detail).flatMap(line => {
    const pair = line.match(/^(.+?)(?:\s+[—–-]\s+|:\s+|\s*\|\s*)(.*)$/);
    if (pair) return [{name:pair[1],detail:pair[2]}];
    return /^[\w+./-]{1,40}$/.test(line) ? [{name:line}] : [];
  });
}
function slideTrace(D,h,bx,dg) {
  const graph = traceGraph(D.links,slideSignals);
  const rows = [...graph.rows.values()].filter(r => h.k === 'l' ? r.links.has(h.id) : r.ends.some(x=>x.node === h.id));
  if (!rows.length) return '';
  const name = id => bx.get(id)?.label || 'Unnamed';
  const button = (attr,value,text) => `<button ${attr}="${esc(value)}">${esc(text)}</button>`;
  if (!h.trace) {
    if (!h.locked) return '<div class="go">Click to trace a signal</div>';
    return `<div class="trace-actions">${rows.map(row => {
      const duplicate = rows.some(r => r !== row && r.signal.name === row.signal.name);
      const dest = row.ends.filter(x=>x.node !== h.id).map(x=>name(x.node)).join(', ');
      return button('data-follow',row.key,'Trace ' + row.signal.name + (duplicate ? ' · ' + dest : ''));
    }).join('')}</div>`;
  }
  const root = graph.rows.get(h.trace);
  if (!root) return '';
  const result = walkSignal(graph,h.trace,h.choices);
  const source = h.k === 'b' && bx.get(h.id)?.shape !== 'bar' ? h.id : null;
  const reveal = !source || h.reveal;
  const endpoints = [...result.nodes].filter(id => id !== source && bx.get(id)?.shape !== 'bar');
  for (const el of dg.querySelectorAll('[data-lid],[data-pl]')) {
    el.classList.toggle('hl',result.links.has(el.dataset.lid || el.dataset.pl));
  }
  for (const el of dg.querySelectorAll('.dbox')) {
    const id = el.dataset.bid;
    el.classList.toggle('hl',result.nodes.has(id) && (reveal || id === source || bx.get(id)?.shape === 'bar'));
    el.classList.toggle('trace-source',id === source);
  }
  const labels = [...new Set([...result.seen].map(key=>graph.rows.get(key).signal.name))];
  const options = [...result.options].map(([key,node]) => {
    const to = graph.rows.get(key).ends.filter(x=>x.node !== node).map(x=>name(x.node)).join(', ');
    return button('data-preview-path',key,name(node)+' → '+to);
  });
  return `<div class="k">${h.choices?.length ? 'Preview · unconfirmed path' : 'Signal trace'}</div>
    <h4>${esc(labels.join(' / '))}</h4>
    ${source ? `<div class="sub">From ${esc(name(source))}</div>` : ''}
    ${reveal ? `<div class="info">${esc(endpoints.map(name).join(' · '))}</div>` : ''}
    <div class="trace-actions">
      ${source ? button('data-reveal-path','',reveal ? 'Hide endpoints' : 'Reveal endpoints ('+endpoints.length+')') : ''}
      ${button('data-clear-path','','Reset')}
    </div>
    ${options.length ? '<div class="go">Unconfirmed · preview only</div><div class="trace-actions">'+options.join('')+'</div>' : ''}`;
}
function traceCommand(el) {
  const h = PR.pin;
  if (!h || !el.closest('.itip')) return false;
  const d = el.closest('button')?.dataset;
  if (!d) return true;
  if (d.follow) PR.pin = {...h,trace:d.follow,choices:[],reveal:false};
  if (d.previewPath) PR.pin = {...h,choices:[...h.choices,d.previewPath],reveal:true};
  if ('revealPath' in d) PR.pin = {...h,reveal:!h.reveal};
  if ('clearPath' in d) PR.pin = null;
  setHL(PR.pin);
  return true;
}
