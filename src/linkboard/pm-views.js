/* ------------------------------------------------------------------ M5: PM swimlanes, traceability matrix & safe Markdown notes */

function renderMarkdown(text) {
  const src = String(text || '').trim();
  if (!src) return '';
  const inline = s => esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  const lines = src.split(/\r?\n/);
  let html = '', inUl = false;
  for (const raw of lines) {
    const m = raw.match(/^\s*[-*]\s+(.+)$/);
    if (m) {
      if (!inUl) { html += '<ul class="md-ul">'; inUl = true; }
      html += `<li>${inline(m[1])}</li>`;
    } else {
      if (inUl) { html += '</ul>'; inUl = false; }
      if (raw.trim()) html += `<p class="md-p">${inline(raw)}</p>`;
    }
  }
  if (inUl) html += '</ul>';
  return html;
}

function swimlanesHTML() {
  const tasks = doc.nodes.filter(n => !isContainer(n) && (n.owner || +n.hours || n.status || n.risk));
  if (!tasks.length) return '<p class="hint-sm" style="margin-top:0">Assign an Owner, Status or Hours to boxes to populate swimlanes.</p>';
  const lanes = new Map();
  for (const n of tasks) {
    const k = n.owner || 'Unassigned';
    if (!lanes.has(k)) lanes.set(k, []);
    lanes.get(k).push(n);
  }
  return `<div class="swim-wrap">${[...lanes].map(([owner, list]) => `<div class="swim-lane">
    <div class="swim-h"><b>${esc(owner)}</b><span>${list.length} item${list.length === 1 ? '' : 's'} · ${fmtH(list.reduce((s, x) => s + (+x.hours || 0), 0))}</span></div>
    <div class="swim-cards">${list.map(n => `<button class="swim-card" data-swim-focus="${n.id}"><span class="st-${n.status || 'todo'}">●</span><b>${esc(n.name)}</b>${n.hours ? `<small>${fmtH(+n.hours)}</small>` : ''}${n.risk ? `<span class="risk-dot r-${n.risk}" title="Risk: ${n.risk}"></span>` : ''}</button>`).join('')}</div>
  </div>`).join('')}</div>`;
}

function buildTraceabilityMatrix() {
  const rows = [];
  const isVerifies = e => { const t = tagOf(e); return t && (t.src === 'pm-verifies' || /verif/i.test(t.name)); };
  const isDelivers = e => { const t = tagOf(e); return t && (t.src === 'pm-delivers' || /deliver|implement|satisf/i.test(t.name)); };
  const isReq = n => n.shape === 'document' || /^req/i.test(n.name) || (n.props || []).some(([k]) => /^req/i.test(k));
  const reqNodes = doc.nodes.filter(n => isReq(n) || doc.edges.some(e => (isDelivers(e) || isVerifies(e)) && endNodes(e).includes(n.id)));
  const seen = new Set();
  for (const n of reqNodes) {
    if (seen.has(n.id)) continue;
    seen.add(n.id);
    const blocks = [], tests = [];
    for (const e of doc.edges) {
      const ns = endNodes(e);
      if (!ns.includes(n.id)) continue;
      const others = ns.filter(id => id !== n.id).map(byId).filter(Boolean);
      if (isVerifies(e)) tests.push(...others);
      else if (isDelivers(e)) blocks.push(...others);
    }
    if (!isReq(n) && !tests.length && !blocks.length) continue;
    for (const b of blocks) {
      for (const e of doc.edges) {
        if (!isVerifies(e)) continue;
        const ns = endNodes(e);
        if (ns.includes(b.id)) for (const id of ns) if (id !== b.id && id !== n.id && !tests.some(t => t.id === id)) { const o = byId(id); if (o) tests.push(o); }
      }
    }
    rows.push({
      req: n.name,
      reqId: n.id,
      blocks: blocks.map(b => b.name),
      tests: tests.map(t => ({ name: t.name, status: t.status || 'todo' })),
      verified: tests.length > 0 && tests.every(t => t.status === 'done'),
      covered: tests.length > 0,
    });
  }
  return rows;
}

function traceabilityHTML() {
  const rows = buildTraceabilityMatrix();
  if (!rows.length) return '<p class="hint-sm" style="margin-top:0">Connect Document/Requirement boxes with <b>Delivers</b> and <b>Verifies</b> connections to populate the traceability matrix.</p>';
  return `<table class="sum"><tr><th>Requirement / Item</th><th>Design Block</th><th>Verification</th><th>Coverage</th></tr>
    ${rows.map(r => `<tr><td><button class="linkbtn" data-swim-focus="${r.reqId}">${esc(r.req)}</button></td>
      <td>${r.blocks.length ? esc(r.blocks.join(', ')) : '<span style="color:var(--muted)">—</span>'}</td>
      <td>${r.tests.length ? r.tests.map(t => `<span class="st-${t.status}">●</span> ${esc(t.name)}`).join(', ') : '<span style="color:var(--st-blocked)">Unverified</span>'}</td>
      <td>${r.verified ? '<b style="color:var(--st-done)">Verified</b>' : r.covered ? '<b style="color:var(--st-doing)">In progress</b>' : '<b style="color:var(--st-blocked)">Gap</b>'}</td></tr>`).join('')}</table>`;
}
