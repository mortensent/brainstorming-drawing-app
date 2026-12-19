/* ------------------------------------------------------------------ design review annotations
   Pinned questions, decisions, and risks on boxes and connections, with replies,
   resolution status, canvas pins, and one-click Side quest Questions Hub export. */
const ANN_META = {
  question: { sym: '?', label: 'Question', color: '#0284c7' },
  decision: { sym: '✓', label: 'Decision', color: '#059669' },
  risk: { sym: '!', label: 'Risk', color: '#dc2626' },
};

function annotationsFor(targetId) {
  return (doc.annotations || []).filter(a => a.targetId === targetId);
}

function addAnnotation(targetType, targetId, kind, text) {
  const clean = String(text || '').trim();
  if (!clean) return;
  const author = ls.get('linkboard.author') || 'Reviewer';
  mutate(() => {
    (doc.annotations ||= []).push({
      id: uid('an'),
      targetType,
      targetId,
      kind: ANN_META[kind] ? kind : 'question',
      status: 'open',
      author,
      text: clean,
      replies: [],
      at: Date.now(),
    });
  });
}

function toggleAnnotationStatus(id) {
  const a = (doc.annotations || []).find(x => x.id === id);
  if (!a) return;
  mutate(() => { a.status = a.status === 'resolved' ? 'open' : 'resolved'; });
}

function deleteAnnotation(id) {
  mutate(() => { doc.annotations = (doc.annotations || []).filter(x => x.id !== id); });
}

function addAnnotationReply(id, text) {
  const clean = String(text || '').trim();
  const a = (doc.annotations || []).find(x => x.id === id);
  if (!clean || !a) return;
  const author = ls.get('linkboard.author') || 'Reviewer';
  mutate(() => {
    (a.replies ||= []).push({ id: uid('rp'), author, text: clean, at: Date.now() });
  });
}

function annotationsOverlaySVG() {
  const list = (doc.annotations || []).filter(a => a.status !== 'resolved');
  if (!list.length) return '';
  const grouped = new Map();
  for (const a of list) {
    const key = a.targetType + ':' + a.targetId;
    (grouped.get(key) || grouped.set(key, []).get(key)).push(a);
  }
  let s = '<g class="ann-layer">';
  for (const [, items] of grouped) {
    const first = items[0];
    let pt = null;
    if (first.targetType === 'node') {
      const id = visibleId(first.targetId), n = id && byId(id);
      if (n) { const b = box(n); pt = { x: b.x + 6, y: b.y - 6 }; }
    } else if (first.targetType === 'edge') {
      const it = lastRoutes.get(first.targetId);
      if (it?.result?.paths?.[0]) { const lp = labelPoint(it.result.paths[0]); pt = { x: lp.x + 28, y: lp.y - 18 }; }
    }
    if (!pt) continue;
    const m = ANN_META[first.kind] || ANN_META.question;
    const txt = items.length > 1 ? String(items.length) : m.sym;
    s += `<g class="ann-pin" data-ann-target="${first.targetId}" transform="translate(${r1(pt.x)},${r1(pt.y)})"><title>${esc(items.map(x => `[${x.kind}] ${x.text}`).join('\n'))}</title><circle r="10" style="fill:${m.color}"/><text y="3.8" text-anchor="middle">${esc(txt)}</text></g>`;
  }
  return s + '</g>';
}

function annotationInspectorHTML(targetType, targetId) {
  const list = annotationsFor(targetId);
  const openCnt = list.filter(a => a.status !== 'resolved').length;
  return `<div class="sub-h">Review notes <small>${openCnt} open${list.length > openCnt ? ` · ${list.length - openCnt} resolved` : ''}</small></div>
    ${list.map(a => {
      const m = ANN_META[a.kind] || ANN_META.question;
      return `<div class="ann-card${a.status === 'resolved' ? ' done' : ''}">
        <div class="ann-h"><span class="ann-tag" style="background:${m.color}">${esc(m.label)}</span><span class="ann-who">${esc(a.author || 'Reviewer')}</span>
          <button class="x" data-act="ann-toggle" data-id="${a.id}" title="${a.status === 'resolved' ? 'Reopen' : 'Mark resolved'}">${a.status === 'resolved' ? '↺' : '✓'}</button>
          <button class="x" data-act="ann-del" data-id="${a.id}" title="Delete">✕</button></div>
        <p>${esc(a.text)}</p>
        ${(a.replies || []).length ? `<div class="ann-replies">${a.replies.map(r => `<div class="ann-rep"><b>${esc(r.author || 'Reviewer')}:</b> ${esc(r.text)}</div>`).join('')}</div>` : ''}
        ${EDIT || MODE === 'comment' ? `<div class="ann-rep-add"><input class="ann-rep-in" data-rep-for="${a.id}" placeholder="Reply…"><button class="btn sm" data-act="ann-reply" data-id="${a.id}">Reply</button></div>` : ''}
      </div>`;
    }).join('')}
    ${EDIT || MODE === 'comment' ? `<div class="ann-add">
      <select id="ann-kind"><option value="question">Question</option><option value="decision">Decision</option><option value="risk">Risk</option></select>
      <input id="ann-text" placeholder="Add review question or decision…">
      <button class="btn sm" data-act="ann-add" data-v="${targetType}" data-id="${targetId}">Add</button>
    </div>` : ''}`;
}

function openAnnotationsDialog() {
  const dlg = $('#dlg'), body = $('#dlg-body');
  const list = doc.annotations || [];
  const openQs = list.filter(a => a.status !== 'resolved');
  $('#dlg-title').textContent = `Design review · ${openQs.length} open`;
  dlg.className = 'wide';
  const targetName = a => a.targetType === 'node' ? (byId(a.targetId)?.name || 'Box') : (tagOf(edgeById(a.targetId))?.name || edgeById(a.targetId)?.label || 'Connection');
  body.innerHTML = `
    <div class="btns" style="margin-top:0;margin-bottom:12px">
      <button class="btn sm primary" data-annd="slides" ${openQs.length ? '' : 'disabled'}>Turn ${openQs.length} open item${openQs.length === 1 ? '' : 's'} into Side quest slides</button>
    </div>
    ${list.length ? `<div class="ev-steps">${list.map(a => {
      const m = ANN_META[a.kind] || ANN_META.question;
      return `<div class="ann-card${a.status === 'resolved' ? ' done' : ''}">
        <div class="ann-h"><span class="ann-tag" style="background:${m.color}">${esc(m.label)}</span><b>${esc(targetName(a))}</b><span class="ann-who">${esc(a.author || 'Reviewer')} · ${a.status}</span>
          <button class="btn sm" data-annd="focus" data-id="${a.targetId}">Focus</button>
          ${EDIT ? `<button class="btn sm" data-annd="toggle" data-id="${a.id}">${a.status === 'resolved' ? 'Reopen' : 'Resolve'}</button>` : ''}</div>
        <p>${esc(a.text)}</p>
        ${(a.replies || []).length ? `<div class="ann-replies">${a.replies.map(r => `<div class="ann-rep"><b>${esc(r.author || 'Reviewer')}:</b> ${esc(r.text)}</div>`).join('')}</div>` : ''}
        ${EDIT || MODE === 'comment' ? `<div class="ann-rep-add"><input class="ann-rep-in" data-dlg-rep="${a.id}" placeholder="Add reply…"><button class="btn sm" data-annd="reply" data-id="${a.id}">Reply</button></div>` : ''}
      </div>`;
    }).join('')}</div>` : '<p class="hint-sm">No review annotations yet. Select any box or connection and add a Question, Decision, or Risk in the inspector.</p>'}`;

  body.querySelectorAll('[data-annd]').forEach(btn => btn.onclick = () => {
    const act = btn.dataset.annd;
    if (act === 'focus') { dlg.close(); view.sel = new Set([btn.dataset.id]); render(); }
    else if (act === 'toggle') { toggleAnnotationStatus(btn.dataset.id); openAnnotationsDialog(); }
    else if (act === 'reply') { const inp = body.querySelector(`[data-dlg-rep="${btn.dataset.id}"]`); if (inp?.value.trim()) { addAnnotationReply(btn.dataset.id, inp.value); openAnnotationsDialog(); } }
    else if (act === 'slides') { dlg.close(); exportQuestionsToSidequest(openQs); }
  });
  if (!dlg.open) dlg.showModal();
}

async function exportQuestionsToSidequest(items) {
  if (!/^https?:$/.test(location.protocol)) {
    toast('Open Linkboard on the shared host to generate a Side quest presentation.');
    return;
  }
  if (EDIT && !(await saveNow())) return;
  const win = window.open('about:blank', '_blank');
  if (!win) { toast('Allow pop-ups to open Side quest.'); return; }
  const id = uid('review');
  const snapshot = JSON.parse(JSON.stringify(doc));
  snapshot.layoutCache = cacheForDoc();
  const payload = {
    id,
    type: 'questions',
    title: doc.title,
    doc: snapshot,
    items: items.map(a => ({
      id: a.id,
      kind: a.kind,
      targetType: a.targetType,
      targetId: a.targetId,
      targetName: a.targetType === 'node' ? (byId(a.targetId)?.name || 'Box') : (tagOf(edgeById(a.targetId))?.name || 'Connection'),
      text: a.text,
      author: a.author || 'Reviewer',
    })),
  };
  revisionOp('reviews', 'add', payload)
    .then(() => { win.location.href = new URL('sidequest/?review=' + id, location.href).href; })
    .catch(e => { win.close(); toast('Could not open presentation. ' + e.message); });
}

function openShareLinkDialog() {
  const dlg = $('#dlg'), body = $('#dlg-body');
  $('#dlg-title').textContent = 'Create share link';
  dlg.className = '';
  body.innerHTML = `<p class="hint-sm" style="margin-top:0">Choose the access role for this diagram${CONFIG.storage === 'rest' ? ' (backed by the shared server).' : ' (local URL mode; connect the shared server for token-enforced permissions).'}</p>
    <label class="fld"><span>Role</span><select id="sh-role"><option value="viewer">Viewer (read-only)</option><option value="commenter">Commenter (read + review notes &amp; replies)</option><option value="editor">Editor (full edit access)</option></select></label>
    <div class="btns"><button class="btn sm primary" id="sh-gen">Generate link</button></div>
    <div id="sh-out" style="margin-top:10px"></div>`;
  $('#sh-gen').onclick = async () => {
    const role = $('#sh-role').value;
    let url = '';
    if (CONFIG.storage === 'rest') {
      try {
        await saveNow();
        const r = await fetch(`${CONFIG.apiBase}/shares`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'drawing', docId: doc.id, role }) });
        if (!r.ok) throw new Error(r.statusText);
        const sh = await r.json();
        const u = new URL(location.href); u.search = `?share=${encodeURIComponent(sh.token)}&mode=${role === 'viewer' ? 'view' : role === 'commenter' ? 'comment' : 'edit'}`;
        url = u.href;
      } catch (err) { toast('Share link failed: ' + err.message); return; }
    } else {
      const u = new URL(location.href); u.search = `?mode=${role === 'viewer' ? 'view' : role === 'commenter' ? 'comment' : 'edit'}`;
      url = u.href;
    }
    $('#sh-out').innerHTML = `<input class="inp" style="width:100%" readonly value="${esc(url)}">`;
    const inp = $('#sh-out input'); inp.select();
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => toast('Share link copied'), () => {});
  };
  if (!dlg.open) dlg.showModal();
}
