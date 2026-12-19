/* ------------------------------------------------------------------ export / import */
function download(name, text, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
const fileBase = () => (doc.title || 'diagram').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'diagram';
function exportHTML(mode) {
  const d = JSON.parse(JSON.stringify(doc)); d.updated = Date.now(); d.layoutCache = cacheForDoc();
  const json = JSON.stringify(d).replace(/</g, '\\u003c');
  const SC = '<' + '/script>';
  const tag = `<script id="embedded-doc" type="application/json" data-mode="${mode}">${json}${SC}`;
  let html = PRISTINE.replace(new RegExp('<script id="embedded-doc"[\\s\\S]*?<\\/script>'), () => tag);
  html = html.replace(/<title>[\s\S]*?<\/title>/, () => `<title>${esc(doc.title)}</title>`);
  download(`${fileBase()}-${mode === 'view' ? 'view' : 'editable'}.html`, html, 'text/html');
  toast(mode === 'view' ? 'View-only HTML downloaded — anyone can open it in a browser' : 'Editable HTML downloaded — opens straight into the editor');
}
function downloadJSON() { download(fileBase() + '.json', JSON.stringify(doc, null, 2), 'application/json'); }
function exportSVG() {
  const cs = getComputedStyle(document.documentElement);
  const clone = svg.cloneNode(true);
  clone.querySelectorAll('.handle,.rz,.selbox,.selc,.cbtn-g,.hit,.wp,.wpadd,.segh,.jhit,.zone').forEach(x => x.remove());
  const bs = doc.nodes.filter(n => !isHidden(n)).map(box);
  if (!bs.length) { toast('Nothing visible to export.'); return; }
  const x0 = Math.min(...bs.map(b => b.x)) - 40, y0 = Math.min(...bs.map(b => b.y)) - 40;
  const x1 = Math.max(...bs.map(b => b.x + b.w)) + 40, y1 = Math.max(...bs.map(b => b.y + b.h)) + 40;
  clone.setAttribute('viewBox', `${x0} ${y0} ${x1 - x0} ${y1 - y0}`); clone.setAttribute('width', x1 - x0); clone.setAttribute('height', y1 - y0);
  clone.querySelector('#viewport').removeAttribute('transform');
  clone.querySelector('rect[fill="url(#grid)"]').remove();
  const vars = [...COLORS.map(c => '--c-' + c), '--canvas', '--surface', '--ink', '--ink2', '--muted', '--faint', '--panel', '--line', '--accent', '--st-todo', '--st-doing', '--st-done', '--st-blocked', '--font', '--mono'];
  const rootVars = vars.map(v => `${v}:${cs.getPropertyValue(v)}`).join(';');
  const css = [...document.styleSheets].flatMap(s => { try { return [...s.cssRules].map(r => r.cssText); } catch (_) { return []; } })
    .filter(t => /^(\.node|\.edge|\.pill|\.elabel|\.siglbl|\.endlbl|\.f-|\.s-|\.t-|\.p[fst]-|\.st-|\.agg|\.container|\.icon)/.test(t)).join('\n');
  clone.insertAdjacentHTML('afterbegin', `<style>svg{${rootVars};background:var(--canvas)}${css}</style>`);
  download(fileBase() + '.svg', new XMLSerializer().serializeToString(clone), 'image/svg+xml');
}
$('#file-in').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const text = await f.text();
  try {
    let d;
    if (/^\s*</.test(text)) { const m = text.match(/<script id="embedded-doc"[^>]*>([\s\S]*?)<\/script>/); d = m && JSON.parse(m[1]); }
    else d = JSON.parse(text);
    if (!d || !Array.isArray(d.nodes)) throw new Error('No diagram found in that file');
    await restoreEvidence(d);
    if (await newDoc(d)) toast('Opened ' + f.name);
  } catch (err) { toast('Could not open: ' + err.message); }
});

/* ------------------------------------------------------------------ summary dialog */
let summaryTab = 'overview';
function openSummary() {
  const tasks = doc.nodes.filter(n => !isContainer(n) && (n.owner || +n.hours || n.status));
  const people = new Map();
  for (const n of tasks) {
    const k = n.owner || 'Unassigned'; if (!people.has(k)) people.set(k, { n: 0, h: 0, byS: {} });
    const p = people.get(k); p.n++; p.h += +n.hours || 0; p.byS[n.status || 'todo'] = (p.byS[n.status || 'todo'] || 0) + (+n.hours || 0);
  }
  const total = [...people.values()].reduce((s, p) => s + p.h, 0);
  const tops = doc.nodes.filter(n => !n.parent && isContainer(n) && progressOf(n).total);
  const sc = { todo: 'var(--st-todo)', doing: 'var(--st-doing)', done: 'var(--st-done)', blocked: 'var(--st-blocked)' };
  const bar = p => `<div class="bar">${['done', 'doing', 'blocked', 'todo'].map(s => p.byS[s] ? `<i style="width:${p.byS[s] / (p.h || 1) * 100}%;background:${sc[s]}" title="${s}: ${fmtH(p.byS[s])}"></i>` : '').join('')}</div>`;
  const tagUse = new Map(); for (const e of doc.edges) { const t = tagOf(e); const k = t ? t.cat || 'Custom' : 'Untagged'; tagUse.set(k, (tagUse.get(k) || 0) + 1); }
  const S = schedule();
  const tabs = [['overview', 'Overview'], ['timeline', 'Timeline'], ['workload', 'Workload'], ['swimlanes', 'Swimlanes'], ['trace', 'Traceability'], ['harness', 'Harness & Pinouts']];
  let body = '';
  if (summaryTab === 'timeline') body = `<p class="hint-sm" style="margin-top:0">${S.rows.length ? `From ${fmtD(S.origin)} to ${fmtD(S.end)} · ${S.hpd} working hours a day · red outline = critical path (no slack). Click a row to show it on the canvas.` : ''}</p><div class="gantt-wrap">${timelineSVG()}</div>`;
  else if (summaryTab === 'workload') body = workloadHTML();
  else if (summaryTab === 'swimlanes') body = swimlanesHTML();
  else if (summaryTab === 'trace') body = traceabilityHTML();
  else if (summaryTab === 'harness') body = harnessHTML();
  else body = `${tasks.length ? `<h4 style="margin:0">People & hours <span style="color:var(--muted);font-weight:500">· ${fmtH(total)} total${S.rows.length ? ` · finishes ${fmtD(S.end)}` : ''}</span></h4>
    <table class="sum"><tr><th>Owner</th><th class="n">Items</th><th class="n">Hours</th><th>Progress (by hours)</th></tr>
    ${[...people].sort((a, b) => b[1].h - a[1].h).map(([k, p]) => `<tr><td>${esc(k)}</td><td class="n">${p.n}</td><td class="n">${fmtH(p.h)}</td><td>${bar(p)}</td></tr>`).join('')}</table>
    <p class="hint-sm"><span style="color:var(--st-done)">■</span> done <span style="color:var(--st-doing)">■</span> in progress <span style="color:var(--st-blocked)">■</span> blocked <span style="color:var(--st-todo)">■</span> to do</p>
    ${tops.length ? `<h4 style="margin:18px 0 0">By group</h4><table class="sum"><tr><th>Group</th><th class="n">Hours</th><th class="n">Done</th><th>Progress</th></tr>${tops.map(n => { const pg = progressOf(n); return `<tr><td>${esc(n.name)}</td><td class="n">${fmtH(hours(n))}</td><td class="n">${pct(pg)}%</td><td><div class="bar"><i style="width:${pct(pg)}%;background:var(--st-done)"></i></div></td></tr>`; }).join('')}</table>` : ''}`
    : '<p class="hint-sm" style="margin-top:0">Add an owner, hours or status to boxes (details → Project) to see a people & hours breakdown, a timeline and workload here.</p>'}
    <h4 style="margin:18px 0 0">Connections by category</h4>
    <table class="sum"><tr><th>Category</th><th class="n">Connections</th></tr>${[...tagUse].map(([k, v]) => `<tr><td>${esc(k)}</td><td class="n">${v}</td></tr>`).join('') || '<tr><td colspan=2>None yet</td></tr>'}</table>`;
  $('#dlg-title').textContent = 'Summary';
  $('#dlg-body').innerHTML = `<div class="seg dtabs">${tabs.map(([k, l]) => `<button data-dlg-act="sum-tab" data-v="${k}" class="${summaryTab === k ? 'on' : ''}">${l}</button>`).join('')}</div><div style="margin-top:14px">${body}</div>`;
  $('#dlg').className = summaryTab === 'overview' ? '' : 'wide';
  $('#dlg-body').querySelectorAll('[data-swim-focus]').forEach(btn => btn.onclick = () => { $('#dlg').close(); view.sel = new Set([btn.dataset.swimFocus]); render(); const n = byId(btn.dataset.swimFocus); if (n) fitViewToNodes([n]); });
  const harnBtn = $('#harn-exp-html'); if (harnBtn) harnBtn.onclick = exportHarnessSheetHTML;
  if (!$('#dlg').open) $('#dlg').showModal();
}

/* ------------------------------------------------------------------ misc ui */
let toastT;
function toast(msg, action) {
  const t = $('#toast'); t.innerHTML = esc(msg) + (action ? ` <button>${esc(action.label)}</button>` : '');
  if (action) t.querySelector('button').onclick = () => { action.fn(); t.classList.remove('show'); };
  t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), action ? 8000 : 2600);
}
function showPanel(side) { if (innerWidth <= 900) { appEl.classList.add('show-' + side); appEl.classList.remove('show-' + (side === 'left' ? 'right' : 'left')); } }
function hidePanelsSm() { if (innerWidth <= 900) appEl.classList.remove('show-left', 'show-right'); }
function cycleTheme() {
  const cur = document.documentElement.dataset.theme || 'auto';
  const next = cur === 'auto' ? 'dark' : cur === 'dark' ? 'light' : 'auto';
  applyTheme(next); ls.set('linkboard.theme', next); toast('Theme: ' + next);
}
function applyTheme(t) { if (t === 'auto' || !t) delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t; }

document.addEventListener('keydown', e => {
  const tag = e.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.querySelector('dialog[open]')) return;
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); openJumpPalette(); return; }
  if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (!EDIT) return; e.shiftKey ? redo() : undo(); return; }
  if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); if (EDIT) redo(); return; }
  if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); if (EDIT) duplicateSel(); return; }
  if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); if (EDIT) saveNow().then(ok => { if (ok) toast('Saved'); }); return; }
  if (mod && e.key.toLowerCase() === 'a') { e.preventDefault(); view.sel = new Set(doc.nodes.filter(n => !isHidden(n)).map(n => n.id)); render(); return; }
  if (mod) return;
  switch (e.key) {
    case 'Delete': case 'Backspace': if (EDIT) { e.preventDefault(); deleteSel(); } break;
    case 'Escape': if ($('#jump-box') && !$('#jump-box').hidden) { closeJumpPalette(); break; } if (view.eventPlay) { stopEvent(); break; } if (view.exploded) { collapseExplode(); break; } if (view.drillId && !view.sel.size) { drillUp(); break; } view.trace = null; view.netHi = null; view.armSig = null; view.focusSig = null; view.sel.clear(); view.pendingFrom = null; view.branchFor = null; view.focusTag = null; if (EDIT) view.tool = 'select'; closeMenu(); render(); break;
    case ' ': if (view.eventPlay) { e.preventDefault(); toggleEventPlay(); } break;
    case 'm': case 'M': toggleMinimap(); break;
    case 'v': case 'V': if (EDIT) setTool('select'); break;
    case 'b': case 'B': if (EDIT) setTool('box'); break;
    case 'c': case 'C': if (EDIT) setTool('connect'); break;
    case 'l': case 'L': if (EDIT) setTool('busline'); break;
    case 'f': case 'F': fitView(); break;
    case 'e': case 'E': { const id = [...view.sel].find(edgeById); if (id) toggleExpand(id); break; }
    case 'Enter': case 'F2': { const id = [...view.sel].find(byId); if (id && EDIT) { e.preventDefault(); inlineRename(id, true); } break; }
    case '+': case '=': zoomCenter(1.2); break;
    case '-': zoomCenter(1 / 1.2); break;
    case 'ArrowLeft': case 'ArrowRight': case 'ArrowUp': case 'ArrowDown': {
      if (view.eventPlay && !view.sel.size && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); stepEvent(e.key === 'ArrowRight' ? 1 : -1); return; }
      const ns = [...view.sel].map(byId).filter(Boolean); if (!ns.length || !EDIT) return; e.preventDefault();
      const st = e.shiftKey ? GRID * 5 : GRID, dx = e.key === 'ArrowLeft' ? -st : e.key === 'ArrowRight' ? st : 0, dy = e.key === 'ArrowUp' ? -st : e.key === 'ArrowDown' ? st : 0;
      const roots = ns.filter(n => !ancestors(n).some(a => view.sel.has(a.id)));
      mutate(() => roots.forEach(r => [r, ...descendants(r.id)].forEach(n => { n.x += dx; n.y += dy; })), 'nudge');
    }
  }
});
window.addEventListener('beforeunload', e => { if (saveT) saveNow(); if (saveFailed) { e.preventDefault(); e.returnValue = ''; } });

/* Embedding API: a host page can drive the editor through postMessage. */
window.addEventListener('message', async e => {
  if (window.parent === window || e.source !== window.parent || e.origin !== hostOrigin || e.origin === 'null') return;
  const m = e.data;
  if (!m || m.source !== 'linkboard-host') return;
  if (m.type === 'get') e.source.postMessage({source:'linkboard',type:'doc',doc,requestId:m.requestId}, e.origin);
  if (m.type === 'load') {
    try {
      const d = migrate(m.doc,'drawing');
      if (!Array.isArray(d.edges) || !Array.isArray(d.tags) ||
          d.nodes.some(n => !Number.isFinite(n.x) || !Number.isFinite(n.y)) ||
          [...d.nodes,...d.edges,...d.tags].some(x => !x || typeof x.id !== 'string' || !/^[a-z0-9_.:-]+$/i.test(x.id)))
        throw Error('Invalid drawing data');
      if ((saveT || saveFailed) && !(await saveNow())) return;
      loadDoc(d);
    } catch (err) { toast('Drawing rejected. ' + err.message); }
  }
});
window.Linkboard = { get doc() { return doc; }, load: d => loadDoc(d), exportHTML, config: CONFIG };

