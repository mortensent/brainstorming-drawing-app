/* ------------------------------------------------------------------ requirements, and whether they are met
   deck.reqs = [{ id, name: 'REQ-402', text, value, test, limit, limit2, status, at }]
   With a shared value, a requirement checks itself against its limit all the time: the number may come
   from a slider, a formula, a parts list or a trade study. Without one, somebody says whether it is met.
   A badge puts one on any slide; the Requirements layout lists them. `at` is the slide with the evidence. */
const REQ_TESTS = { '<=': ['≤', 'at most'], '>=': ['≥', 'at least'], '<': ['<', 'below'], '>': ['>', 'above'], '=': ['=', 'equal to'], between: ['–', 'between'] };
const reqById = id => (deck?.reqs || []).find(r => r.id === id);
/* { state: 'ok' | 'bad' | 'open', now, limit } */
function reqState(r) {
  const v = r.value && valueById(r.value), x = v ? valueNow(v) : undefined, show = n => v ? showValue(v, n) : String(n), limit = !v ? '' : v.kind === 'number' ? r.limit === undefined ? '' : r.test === 'between' ? `${show(r.limit)} to ${show(r.limit2)}` : `${REQ_TESTS[r.test || '<='][0]} ${show(r.limit)}` : v.kind === 'yesno' ? 'Yes' : r.limit === undefined ? '' : show(r.limit);
  if (!v) return { state: r.status === 'met' ? 'ok' : r.status === 'failed' ? 'bad' : 'open', now: '', limit: '' };
  if (x === undefined || x === null || x === '' || v.kind !== 'yesno' && r.limit === undefined) return { state: 'open', now: x === undefined ? '' : show(x), limit };
  const eps = Math.abs(r.limit) * 1e-9 || 1e-12, ok = v.kind === 'yesno' ? x === true : typeof x !== 'number' ? String(x) === String(r.limit) : ({ '<=': x <= r.limit + eps, '>=': x >= r.limit - eps, '<': x < r.limit, '>': x > r.limit, '=': Math.abs(x - r.limit) <= eps, between: x >= r.limit - eps && x <= r.limit2 + eps })[r.test || '<=']; return { state: ok ? 'ok' : 'bad', now: show(x), limit };
}
const REQ_WORD = { ok: 'Met', bad: 'Not met', open: 'Not checked' }, reqMark = st => `<svg class="rq-mark" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11"/>${st === 'ok' ? '<path d="M7 12.5l3.4 3.4L17.2 8.6"/>' : st === 'bad' ? '<path d="M8 8l8 8M16 8l-8 8"/>' : '<path d="M7.5 12h9"/>'}</svg>`;
const reqSort = list => [...list].sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
const reqCount = list => { const n = { ok: 0, bad: 0, open: 0 }; for (const r of list) n[reqState(r).state]++; return n; };

/* ---- a badge on a slide */
ITEMS.req = {
  name: 'Requirement',
  html(s, it) { const r = reqById(it.req); if (!r) return `<div class="rq q-open" style="font-size:${it.h * .3}px"><span class="rq-t">This requirement was removed</span></div>`; const q = reqState(r); return `<div class="rq q-${q.state}" data-req="${r.id}" style="font-size:${(it.h * .3).toFixed(1)}px" title="${esc(r.name + ': ' + r.text)}">${reqMark(q.state)}<span class="rq-t"><b>${esc(r.name)}</b> ${esc(fillText(r.text))}</span><span class="rq-v">${esc(q.now || REQ_WORD[q.state])}</span></div>`; },
  paint(el, s, it) { const h = ITEMS.req.html(s, it), box = el.firstElementChild; if (box.dataset.was !== h) { el.innerHTML = h; el.firstElementChild.dataset.was = h; } },
  stamp: (s, it) => { const r = reqById(it.req); return r ? JSON.stringify([r, reqState(r)]) : ''; }, pack: (s, it) => ({ reqs: [reqById(it.req)].filter(Boolean) }),
  edit: (s, it, at) => openReqs(at || slideSelEl(), it.req), bar: () => uiBtn('edit', 'Edit') + uiBtn('swap', 'Another…'), act: (k, at, s, it) => k === 'swap' ? pickReq(at, id => mutate(() => { itemById(S(s.id), it.id).req = id; })) : openReqs(at, it.req),
  menu: (s, it) => [{ label: 'Edit…', d: 'double-click', fn: () => openReqs(slideSelEl(), it.req) }, { label: 'Show another requirement…', fn: () => pickReq(slideSelEl(), id => mutate(() => { itemById(S(s.id), it.id).req = id; })) }, { label: 'This slide is its evidence', d: reqById(it.req)?.at === s.id ? '✓' : '', fn: () => mutate(() => { const r = reqById(it.req); if (r.at === s.id) delete r.at; else r.at = s.id; }) }],
  panel: (s, it) => { const r = reqById(it.req); return r ? `<p class="hint">${esc(r.name)}: ${esc(r.text)}. ${REQ_WORD[reqState(r).state]}.</p>` : ''; }
};
function pickReq(at, then) { const list = reqSort(deck.reqs || []); openMenu(at, [{ h: 'Requirement' }, ...list.slice(0, 40).map(r => ({ label: `${r.name}  ${r.text}`.slice(0, 60), d: REQ_WORD[reqState(r).state], fn: () => then(r.id) })), ...(list.length ? [{ sep: true }] : []), { label: '＋ New requirement', fn: () => { let r; mutate(() => { r = newReq(); }); then(r.id); requestAnimationFrame(() => openReqs(slideSelEl() || at, r.id)); } }, { label: 'All requirements…', d: 'edit, paste, import', fn: () => openReqs(at) }]); }
const addReq = at => pickReq(at, id => addItem('req', { req: id, w: 620, h: 84 }, false));
function newReq(o = {}) { const names = new Set((deck.reqs || []).map(r => r.name)); let n = (deck.reqs || []).reduce((m, r) => Math.max(m, +(/(\d+)$/.exec(r.name)?.[1] || 0)), 0) + 1; while (names.has('REQ-' + n)) n++; const r = { id: uid('r'), name: 'REQ-' + n, text: 'What it has to do', ...o }; (deck.reqs ??= []).push(r); return r; }

/* ---- the list as a slide */
KINDS.reqs = {
  setup(s) { if (['', 'New slide'].includes(s.c.title)) s.c.title = 'Requirements'; },
  html(s, opt) {
    const all = reqSort(deck.reqs || []), list = s.c.reqs ? all.filter(r => s.c.reqs.includes(r.id)) : all, n = reqCount(list), h = clamp(530 / Math.max(list.length, 1), 34, 74), fs = clamp(h * .4, 16, 27);
    if (!list.length) return `<div class="splot-none"${opt.edit ? ' data-rq-add' : ''}>${opt.edit ? '<b>Add requirements</b><span>Click to write them, paste them from a spreadsheet, or take them from Linkboard</span>' : ''}</div>`;
    return `<div class="rqs" data-rqs style="--rh:${h.toFixed(1)}px;--fs:${fs.toFixed(1)}px"><div class="rqs-sum"><b>${n.ok} of ${list.length} met</b>${n.bad ? `<span class="q-bad">${n.bad} not met</span>` : ''}${n.open ? `<span>${n.open} not checked</span>` : ''}<i><u class="q-ok" style="flex:${n.ok}"></u><u class="q-bad" style="flex:${n.bad}"></u><u style="flex:${n.open}"></u></i></div>
      <table><tbody>${list.map(r => { const q = reqState(r), at = r.at && S(r.at); return `<tr class="q-${q.state}" data-req="${r.id}"><td class="m">${reqMark(q.state)}</td><td class="id">${esc(r.name)}</td><td class="t">${esc(fillText(r.text))}</td><td class="l">${esc(q.limit)}</td><td class="v">${esc(q.now || REQ_WORD[q.state])}</td><td class="e">${at ? `<button type="button" class="kc" data-req-go="${at.id}" title="${esc(sceneName(at))}">Slide ${slideNum(at)}</button>` : ''}</td></tr>`; }).join('')}</tbody></table></div>${opt.edit ? '<button type="button" class="vadd rq-edit" data-rq-add>Edit requirements</button>' : ''}`;
  },
  paint(el, s) { const at = el.querySelector('[data-rqs]'); if (!at) return; const h = KINDS.reqs.html(s, { present: true }); if (at.dataset.was === h) return; const box = document.createElement('div'); box.innerHTML = h; const n = box.firstElementChild; n.dataset.was = h; at.replaceWith(n); kindGuard(n.parentElement); },
  press(e, s) { const r = e.target.closest('#edbox tr[data-req]'), b = e.target.closest('[data-rq-add]'); if (!r && !b) return false; e.preventDefault(); openReqs(b || r, r?.dataset.req); return true; },
  menu: (e, s) => e.target.closest('#edbox .rqs') ? [{ h: 'Requirements' }, { label: 'Edit…', d: 'click one', fn: () => openReqs($('#edbox .rq-edit')) }, ...(e.target.closest('tr[data-req]') && (deck.reqs || []).length > 1 ? [{ label: 'Leave this one off the slide', fn: () => mutate(() => { const id = e.target.closest('tr[data-req]').dataset.req; s.c.reqs = (s.c.reqs || deck.reqs.map(r => r.id)).filter(x => x !== id); }) }] : []), ...(s.c.reqs ? [{ label: 'Show them all', fn: () => mutate(() => { delete s.c.reqs; }) }] : [])] : null,
  panel(s) { const b = document.createElement('div'); b.innerHTML = `<h4>Requirements</h4>${reqSort(deck.reqs || []).map(r => `<label class="chk"><input type="checkbox" data-id="${r.id}"${!s.c.reqs || s.c.reqs.includes(r.id) ? ' checked' : ''}> ${esc(r.name)}</label>`).join('')}<div class="btns"><button type="button" class="btn sm">Edit requirements…</button></div>`; b.querySelector('button').onclick = e => openReqs(e.currentTarget); b.onchange = e => { e.stopPropagation(); const on = [...b.querySelectorAll('[data-id]')].filter(x => x.checked).map(x => x.dataset.id); mutate(() => { if (on.length === deck.reqs.length) delete s.c.reqs; else s.c.reqs = on; }); }; return b; },
  stamp: s => JSON.stringify([(deck.reqs || []).map(r => [r, reqState(r), r.at && S(r.at) ? slideNum(S(r.at)) : ''])]), pack: () => ({ reqs: deck.reqs || [] })
};
presentEl.addEventListener('click', e => { const b = e.target.closest('[data-req-go]'); if (!b || AUDIENCE) return; e.stopPropagation(); if (S(b.dataset.reqGo)) jump(b.dataset.reqGo); }, true);

/* ---- editing them */
function reqsEditor(first) {
  const el = document.createElement('div'); el.className = 'values-edit reqs-edit'; let open = first;
  const paint = () => {
    const list = reqSort(deck.reqs || []), vals = deck.values || [], n = reqCount(list);
    el.innerHTML = `${list.length ? `<p class="hint">${n.ok} of ${list.length} met${n.bad ? `, ${n.bad} not met` : ''}${n.open ? `, ${n.open} not checked` : ''}</p>` : '<p class="hint">Write what the design has to do. Tie one to a shared value and it checks itself, live, wherever its badge is.</p>'}` + list.map(r => {
      const q = reqState(r), v = r.value && valueById(r.value); if (open !== r.id) return `<button type="button" class="rq-line q-${q.state}" data-open="${r.id}">${reqMark(q.state)}<b>${esc(r.name)}</b><span>${esc(r.text)}</span><small>${esc(q.now || '')}</small></button>`;
      return `<div class="vcard" data-id="${r.id}"><div class="vline"><input data-k="name" value="${esc(r.name)}" maxlength="24" aria-label="Number" style="flex:0 1 7.5em"><small class="q-${q.state}">${REQ_WORD[q.state]}</small><button type="button" data-do="drop" aria-label="Remove ${esc(r.name)}" title="Remove">×</button></div><textarea data-k="text" rows="2" maxlength="300" aria-label="Requirement">${esc(r.text)}</textarea>
        <div class="vline"><label>Checked by <select data-k="value"><option value="">someone, by hand</option>${vals.map(x => `<option value="${x.id}"${x.id === r.value ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label></div>
        ${!v ? `<div class="vline"><span class="seg">${[['', 'Not checked'], ['met', 'Met'], ['failed', 'Not met']].map(([k, l]) => `<button type="button" data-status="${k}" class="${(r.status || '') === k ? 'on' : ''}">${l}</button>`).join('')}</span></div>` : v.kind === 'number' ? `<div class="vline"><select data-k="test" aria-label="Test">${Object.entries(REQ_TESTS).map(([k, [, l]]) => `<option value="${k}"${(r.test || '<=') === k ? ' selected' : ''}>${l}</option>`).join('')}</select><input type="number" step="any" data-k="limit" value="${r.limit ?? ''}" placeholder="limit" aria-label="Limit">${r.test === 'between' ? `and <input type="number" step="any" data-k="limit2" value="${r.limit2 ?? ''}" aria-label="Upper limit">` : ''} ${esc(v.unit || '')}</div><p>Now ${esc(showValue(v))}</p>` : v.kind === 'yesno' ? `<p>Met when it is Yes. Now ${esc(showValue(v))}</p>` : `<div class="vline"><label>Has to be <input data-k="limit" value="${esc(r.limit ?? '')}" aria-label="Has to be"></label></div>`}
        <div class="vline"><label>Evidence <select data-k="at"><option value="">No slide</option>${deck.scenes.map(x => `<option value="${x.id}"${r.at === x.id ? ' selected' : ''}>${esc((x.hidden ? '' : slideNum(x) + ' · ') + sceneName(x))}</option>`).join('')}</select></label></div></div>`; }).join('') + `<div class="vnew"><button type="button" data-do="add">＋ Requirement</button><button type="button" data-do="paste">Paste a list…</button><button type="button" data-do="lb">From Linkboard…</button></div>`;
  };
  const get = f => reqById(f.closest('[data-id]')?.dataset.id), soft = fn => { softly(fn); };
  el.addEventListener('input', e => e.stopPropagation());
  el.addEventListener('change', e => {
    e.stopPropagation(); const f = e.target, r = get(f), k = f.dataset.k; if (!r || !k) return; const t = f.value.trim();
    if (k === 'name' && (!t || (deck.reqs || []).some(x => x !== r && x.name === t))) { f.value = r.name; toast(t ? 'Another requirement has that number' : 'A requirement needs a number or name'); return; }
    soft(() => { if (k === 'value') { if (t) { r.value = t; delete r.status; r.test ??= '<='; } else delete r.value; } else if ((k === 'limit' || k === 'limit2') && f.type === 'number') { if (t === '') delete r[k]; else r[k] = f.valueAsNumber; } else if (t === '' && ['at', 'limit'].includes(k)) delete r[k]; else r[k] = t; if (r.test === 'between' && r.limit2 === undefined && r.limit !== undefined) r.limit2 = r.limit; }); paint(); renderEditor(); UI.place();
  });
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; e.stopPropagation(); const r = get(b);
    if (b.dataset.open) { open = b.dataset.open; paint(); UI.place(); } else if ('status' in b.dataset) { soft(() => { if (b.dataset.status) r.status = b.dataset.status; else delete r.status; }); paint(); renderEditor(); }
    else if (b.dataset.do === 'drop') { mutate(() => { deck.reqs = deck.reqs.filter(x => x !== r); if (!deck.reqs.length) delete deck.reqs; for (const s of deck.scenes) if (s.c.reqs) s.c.reqs = s.c.reqs.filter(x => x !== r.id); }); open = null; paint(); }
    else if (b.dataset.do === 'add') { soft(() => { open = newReq().id; }); paint(); renderEditor(); UI.place(); const f = el.querySelector('[data-k=text]'); f?.focus(); f?.select(); }
    else if (b.dataset.do === 'paste') { el.innerHTML = `<p class="hint">One line for each: number, then text. A spreadsheet can also have columns for the value, the limit and the unit.</p><textarea rows="8" data-list aria-label="Requirements" placeholder="REQ-401	Runs for 8 hours on one charge&#10;REQ-402	Mass under 15 kg"></textarea><div class="btns"><button type="button" class="btn sm primary" data-do="take">Add them</button><button type="button" class="btn sm" data-do="back">Back</button></div>`; el.querySelector('textarea').focus(); UI.place(); }
    else if (b.dataset.do === 'take') { const n = takeReqs(el.querySelector('[data-list]').value); if (!n) { toast('No requirements found in that text'); return; } toast(`${n} requirement${n === 1 ? '' : 's'} added or updated`); paint(); renderEditor(); } else if (b.dataset.do === 'back') paint(); else if (b.dataset.do === 'lb') reqsFromLinkboard(b);
  });
  paint(); return el;
}
function openReqs(at, first) { const p = UI.open(at || { x: innerWidth / 2 - 230, y: 90 }, reqsEditor(first), { width: 460, cls: 'values-pop', label: 'Requirements', onclose: render }); if (p) { p.insertAdjacentHTML('afterbegin', '<h5>Requirements</h5>'); UI.place(); p.querySelector('.vcard')?.scrollIntoView({ block: 'nearest' }); } }
/* A limit is read from the words when it can be: "under 15 kg" finds a value measured in kg only when there is just one. */
function takeReqs(text) {
  const rows = PlotData.parseCsv(text).map(r => r.map(c => c.trim())).filter(r => r.some(Boolean)), lines = rows.length && rows.some(r => r.length > 1) ? rows : text.split('\n').map(t => t.trim()).filter(Boolean).map(t => { const m = /^([A-Za-z]+[-_ ]?\d[\w.-]*)\s*[:.)\-–—]?\s+(.+)$/.exec(t); return m ? [m[1], m[2]] : ['', t]; }); if (!lines.length) return 0;
  const head = /^(id|no\.?|number|req|requirement)$/i.test(lines[0][0]) ? lines.shift().map(h => h.toLowerCase()) : null, col = (re, d) => { const i = head ? head.findIndex((h, k) => re.test(h) && k !== 0) : -1; return i >= 0 ? i : d; }, ti = col(/text|desc|requirement|shall|name|title/, 1), vi = col(/value|parameter|measure/, -1), li = col(/limit|target|max|min/, -1); let n = 0;
  mutate(() => { for (const r of lines) { const name = r[0], txt = r[ti] || (r.length === 1 ? r[0] : ''); if (!txt && !name) continue; const o = { text: txt || name }, v = vi >= 0 && valueByName(r[vi]), m = li >= 0 && /^\s*(<=|>=|≤|≥|<|>)?\s*(-?[\d.,]+)/.exec(r[li] || ''); if (v) o.value = v.id; if (m) { o.limit = PlotData.num(m[2]); o.test = { '≤': '<=', '≥': '>=' }[m[1]] || m[1] || '<='; } const have = name && (deck.reqs || []).find(x => x.name === name); if (have) Object.assign(have, o); else newReq({ ...(name && r.length > 1 && { name }), ...o }); n++; } }); return n;
}
/* Boxes that stand for requirements in a Linkboard drawing, with how far their tests have got. */
function reqsFromLinkboard(at) {
  let idx = []; try { idx = JSON.parse(ls.get('linkboard.index') || '[]'); } catch (_) {} if (!idx.length) { toast('No Linkboard diagrams saved in this browser yet'); return; }
  const isReq = n => n.shape === 'document' || /^req/i.test(n.name || '') || (n.props || []).some(([k]) => /^req/i.test(k));
  const list = idx.map(d => { let doc = null; try { doc = JSON.parse(ls.get('linkboard.doc.' + d.id)); } catch (_) {} return doc && { doc, hits: (doc.nodes || []).filter(isReq) }; }).filter(x => x?.hits.length); if (!list.length) { toast('No drawing has requirement boxes: Document boxes, or names that start with REQ'); return; }
  openMenu(at, [{ h: 'Requirements in a drawing' }, ...list.slice(0, 12).map(({ doc, hits }) => ({ label: doc.title || 'Untitled', d: String(hits.length), fn: () => { mutate(() => { for (const n of hits) { const m = /^([A-Za-z]+[-_ ]?\d[\w.-]*)\s*[:.\-–—]?\s*(.*)$/.exec(n.name || ''), name = m ? m[1] : '', text = (m ? m[2] : n.name) || n.notes || n.name, tests = (doc.edges || []).filter(e => { const t = (doc.tags || []).find(x => x.id === e.tag); return t && (t.src === 'pm-verifies' || /verif/i.test(t.name)) && [e.from, e.to].includes(n.id); }).map(e => doc.nodes.find(x => x.id === (e.from === n.id ? e.to : e.from))).filter(Boolean), done = tests.length && tests.every(t => t.status === 'done'), had = name && (deck.reqs || []).find(r => r.name === name), o = { text, ...(done && { status: 'met' }) }; if (had) Object.assign(had, o); else newReq({ ...(name && { name }), ...o }); } }); toast(`${hits.length} requirement${hits.length === 1 ? '' : 's'} from “${doc.title}”`); openReqs(at); } }))]);
}
