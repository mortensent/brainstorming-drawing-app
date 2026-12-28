/* ------------------------------------------------------------------ who sends what to whom, and when
   s.c.seq = { view: 'seq' | 'time', unit, limit, limitName, each, lanes: [{ id, name, color }],
               steps: [{ id, from, to, text, kind: 'msg' | 'reply' | 'work' | 'note', at, d }] }
   Sequence: time runs down and every message is an arrow between two lifelines.
   Timeline: time runs across, drawn to scale, with the limit it has to stay inside.
   A step starts when the one before it ends unless `at` says otherwise. `at` and `d` may name a
   shared value, as {CAN delay}, so a slider can show what a slower link does to the whole. */
const SEQ_KINDS = { msg: 'Message', reply: 'Reply', work: 'Work', note: 'Note' };
const SEQ_SAMPLE = () => ({ view: 'seq', unit: 'ms', each: true, lanes: [['Operator', 'sky'], ['Gateway', 'violet'], ['Motor controller', 'amber']].map(([name, color]) => ({ id: uid('a'), name, color })), steps: [] });
const seqOf = s => s.c.seq;
const seqNum = t => { if (t === undefined || t === null || t === '') return NaN; if (typeof t === 'number') return t; const n = Number(fillData(String(t)).replace(',', '.')); return n; };
/* Start and end of every step, in the slide's unit. */
function seqTimes(q) {
  let now = 0, timed = false; const out = q.steps.map(x => { const at = seqNum(x.at), d = seqNum(x.d); if (d > 0 || at >= 0) timed = true; const a = at >= 0 ? at : now, b = a + (d > 0 ? d : 0); now = Math.max(now, b); if (at >= 0) now = b; return { a, b, d: d > 0 ? d : 0 }; });
  return { list: out, timed, end: out.reduce((m, x) => Math.max(m, x.b), 0) };
}
const seqFmt = (v, u) => `${+v.toPrecision(4)}${u ? ' ' + u : ''}`;
const seqLimit = q => { const v = seqNum(q.limit); return v > 0 ? v : null; };
/* Text in at most `n` lines of about `w` pixels. */
function wrapText(t, w, size, n = 2) { const per = Math.max(4, Math.floor(w / (size * .54))), out = ['']; for (const x of String(t).split(/\s+/)) { const l = out.at(-1); if (!l) out[out.length - 1] = x; else if ((l + ' ' + x).length <= per) out[out.length - 1] = l + ' ' + x; else out.push(x); } if (out.length > n) { out.length = n; out[n - 1] = out[n - 1].slice(0, per - 1) + '…'; } return out; }
const seqHead = (x, y, dir, c, open) => open ? `<path d="M${x - dir * 13} ${y - 8}L${x} ${y}L${x - dir * 13} ${y + 8}" fill="none" stroke="${c}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>` : `<path d="M${x} ${y}L${x - dir * 17} ${y - 9}L${x - dir * 17} ${y + 9}Z" fill="${c}"/>`;
const seqText = (L, x, y, size, o = {}) => L.map((t, i) => `<text x="${x}" y="${y + i * size * 1.18}" font-size="${size}" text-anchor="${o.at || 'middle'}" fill="${o.fill || 'var(--s-ink)'}" font-weight="${o.w || 600}">${esc(fillText(t))}</text>`).join('');

/* ---- the two drawings. Both use the space under the title: 96..1504 across, 214..850 down. */
function seqLayout(s) {
  const q = seqOf(s), n = Math.max(1, q.lanes.length), T = seqTimes(q), x0 = T.timed ? 176 : 96, wide = 1504 - x0, gap = wide / n, size = clamp(27 - Math.max(0, q.steps.length - 7) * 1.1, 15, 26), top = 306, room = 836 - top;
  const h = q.steps.map(x => { const a = q.lanes.findIndex(l => l.id === x.from), b = q.lanes.findIndex(l => l.id === x.to), span = x.kind === 'note' ? gap * 1.5 : x.kind === 'work' || a === b ? gap * .8 : Math.abs(a - b) * gap - 40; return wrapText(fillText(x.text) || '…', span, size).length; }), need = h.reduce((t, k) => t + k * size * 1.18 + size * 1.25, 0), k = need > room ? room / need : Math.min(1.35, room / Math.max(need, 1));
  let y = top; const rows = q.steps.map((x, i) => { const hh = (h[i] * size * 1.18 + size * 1.25) * k, r = { y, h: hh, mid: y + hh - size * .55 * Math.min(1, k) - 4 }; y += hh; return r; });
  return { q, T, x0, gap, size: size * Math.min(1, Math.max(.72, k)), top, end: Math.max(y + 6, 420), rows, lx: i => x0 + gap * (i + .5) };
}
function seqSVG(s, opt) {
  const g = seqLayout(s), { q, T, size } = g, shown = seqShown(s, opt), idx = id => q.lanes.findIndex(l => l.id === id), sel = opt.edit ? partSel(s) : null; let h = '';
  q.lanes.forEach((l, i) => {
    const x = g.lx(i), c = PAL[l.color] || PAL.slate, w = Math.min(g.gap - 18, 300), L = wrapText(fillText(l.name) || 'Name', w - 24, 25);
    h += `<g data-q="lane:${l.id}" data-hx="${esc(l.name)}" class="sq-lane${sel === 'lane:' + l.id ? ' sel' : ''}"><path d="M${x} 288V${g.end}" stroke="${c}" stroke-width="3" stroke-dasharray="3 9" stroke-linecap="round" opacity=".7"/><path class="sq-hit" data-lane-line="${l.id}" d="M${x} 292V${g.end}" stroke="transparent" stroke-width="40"/><rect x="${x - w / 2}" y="218" width="${w}" height="70" rx="16" fill="color-mix(in srgb,${c} 16%,var(--s-box))" stroke="${c}" stroke-width="3"/>${seqText(L, x, L.length > 1 ? 247 : 262, L.length > 1 ? 22 : 25, { w: 700 })}</g>`;
  });
  q.steps.forEach((x, i) => {
    const a = idx(x.from), b = x.to ? idx(x.to) : a, r = g.rows[i], c = PAL[q.lanes[a]?.color] || PAL.slate, state = shown < 0 || i < shown - 1 ? '' : i === shown - 1 ? ' now' : ' off'; if (a < 0) return; const xa = g.lx(a), xb = g.lx(b < 0 ? a : b), y = r.mid, t = T.list[i]; let m = '';
    if (x.kind === 'note') { const w = Math.min(g.gap * 1.7, 520), x1 = clamp(xa - w / 2, g.x0, 1504 - w), L = wrapText(fillText(x.text) || 'Note', w - 30, size, 2), hh = L.length * size * 1.18 + 14; m = `<rect x="${x1}" y="${r.y + r.h - hh - 4}" width="${w}" height="${hh}" rx="8" fill="color-mix(in srgb,var(--s-accent2) 18%,var(--s-box))"/>${seqText(L, x1 + w / 2, r.y + r.h - hh - 4 + size + 2, size, { w: 500 })}`; }
    else if (x.kind === 'work' || a === b) { const w = Math.min(g.gap * .86, 380), L = wrapText(fillText(x.text) || 'Work', w - 26, size, 2), hh = Math.max(size * 1.7, L.length * size * 1.18 + 12), y1 = r.y + r.h - hh - 4; m = `<rect x="${xa - w / 2}" y="${y1}" width="${w}" height="${hh}" rx="9" fill="color-mix(in srgb,${c} 30%,var(--s-box))" stroke="${c}" stroke-width="2.5"/>${seqText(L, xa, y1 + (hh - L.length * size * 1.18) / 2 + size * .92, size)}`; }
    else { const dir = xb > xa ? 1 : -1, L = wrapText(fillText(x.text) || '…', Math.abs(xb - xa) - 40, size, 2), reply = x.kind === 'reply'; m = `<path d="M${xa} ${y}H${xb - dir * (reply ? 3 : 14)}" stroke="${c}" stroke-width="3.5"${reply ? ' stroke-dasharray="11 8"' : ''}/>${seqHead(xb - dir * 2, y, dir, c, reply)}<circle cx="${xa}" cy="${y}" r="5.5" fill="${c}"/>${seqText(L, (xa + xb) / 2, y - 10 - (L.length - 1) * size * 1.18, size)}`; }
    const time = T.timed && x.kind !== 'note' ? `<text x="${g.x0 - 14}" y="${y + 5}" text-anchor="end" font-size="${Math.min(20, size)}" fill="var(--s-muted)" font-weight="500">${esc(seqFmt(t.a, q.unit))}</text>` : '';
    h += `<g data-q="step:${x.id}" data-hx="${esc(x.text)}" class="sq-step${state}${sel === 'step:' + x.id ? ' sel' : ''}"><rect class="sq-hit" x="${Math.min(xa, xb) - (a === b || x.kind === 'note' ? 190 : 0)}" y="${r.y}" width="${Math.max(380, Math.abs(xb - xa))}" height="${r.h}" fill="transparent"/>${time}${m}</g>`;
  });
  return h;
}
const timeSpan = q => Math.max(seqTimes(q).end, seqLimit(q) || 0) * 1.06 || 1, timeX = (q, t) => 350 + t / timeSpan(q) * 1140;
function timeSVG(s, opt) {
  const q = seqOf(s), T = seqTimes(q), n = Math.max(1, q.lanes.length), lim = seqLimit(q), span = timeSpan(q), x0 = 350, W1 = 1490 - x0, X = t => x0 + t / span * W1, y0 = 240, rowH = Math.min(150, 520 / n), y = i => y0 + rowH * (i + .5), bottom = y0 + rowH * n, shown = seqShown(s, opt), sel = opt.edit ? partSel(s) : null, over = lim && T.end > lim + 1e-9; let h = '';
  const step = [1, 2, 5, 10].map(k => k * 10 ** Math.floor(Math.log10(span / 8))).find(k => span / k <= 9); for (let t = 0; t <= span + 1e-9; t += step) h += `<path d="M${X(t)} ${y0}V${bottom}" stroke="var(--s-line)" stroke-width="1.5"/><text x="${X(t)}" y="${bottom + 32}" text-anchor="middle" font-size="20" fill="var(--s-muted)">${esc(seqFmt(+t.toPrecision(6)))}</text>`;
  h += `<text x="${x0 + W1}" y="${bottom + 62}" text-anchor="end" font-size="20" font-weight="600" fill="var(--s-muted)">Time${q.unit ? ` (${esc(q.unit)})` : ''}</text>`;
  q.lanes.forEach((l, i) => { const c = PAL[l.color] || PAL.slate, L = wrapText(fillText(l.name), 220, 25); h += `<g data-q="lane:${l.id}" data-hx="${esc(l.name)}" class="sq-lane${sel === 'lane:' + l.id ? ' sel' : ''}"><rect class="sq-hit" x="96" y="${y(i) - 32}" width="240" height="64" fill="transparent"/><rect x="96" y="${y(i) - 26}" width="8" height="52" rx="4" fill="${c}"/>${seqText(L, 118, y(i) + (L.length > 1 ? -4 : 9), 25, { at: 'start', w: 700 })}<path d="M${x0} ${y(i)}H${x0 + W1}" stroke="${c}" stroke-width="2.5" opacity=".4"/></g>`; });
  const used = [], place = (x, yy, w) => { let k = 0; while (used.some(u => Math.abs(u.y - (yy - k * 24)) < 22 && x < u.x + u.w && x + w > u.x) && k < 3) k++; used.push({ x, y: yy - k * 24, w }); return yy - k * 24; };
  q.steps.forEach((x, i) => {
    const a = q.lanes.findIndex(l => l.id === x.from), b = x.to ? q.lanes.findIndex(l => l.id === x.to) : a, t = T.list[i], c = PAL[q.lanes[a]?.color] || PAL.slate, state = shown < 0 || i < shown - 1 ? '' : i === shown - 1 ? ' now' : ' off'; if (a < 0) return; let m; const size = 19, label = fillText(x.text) || '…', tw = Math.min(label.length, 34) * size * .54;
    if (x.kind === 'work' || a === b && x.kind !== 'note') { const w = Math.max(6, X(t.b) - X(t.a)), inside = w > tw + 16; m = `<rect x="${X(t.a)}" y="${y(a) - 19}" width="${w}" height="38" rx="7" fill="color-mix(in srgb,${c} 45%,var(--s-box))" stroke="${c}" stroke-width="2.5"/>` + (inside ? seqText([label], X(t.a) + w / 2, y(a) + 7, size) : (() => { const lx = clamp(X(t.a) - 2, x0, 1500 - tw), ly = place(lx, y(a) - 27, tw); return seqText([label], lx, ly, size, { at: 'start' }); })()); }
    else if (x.kind === 'note') { const lx = clamp(X(t.a) + 8, x0, 1500 - tw), ly = place(lx, y(a) - 27, tw); m = `<circle cx="${X(t.a)}" cy="${y(a)}" r="6" fill="var(--s-accent2)"/>` + seqText([label], lx, ly, size, { at: 'start', w: 500, fill: 'var(--s-muted)' }); }
    else { const xa = X(t.a), xb = X(t.b), ya = y(a), yb = y(b), ang = Math.atan2(yb - ya, xb - xa), ux = Math.cos(ang), uy = Math.sin(ang), reply = x.kind === 'reply', mx = (xa + xb) / 2, my = (ya + yb) / 2, right = mx + 14 + tw < 1502, lx = right ? mx + 12 : mx - 12 - tw, slope = (yb - ya) / Math.max(1, Math.abs(xb - xa)) * (xb < xa ? -1 : 1), flat = Math.abs(slope) < 2.5, ly = place(lx, my + (!flat ? 7 : slope * (right ? 1 : -1) > 0 ? -4 : size + 6), tw); m = `<path d="M${xa} ${ya}L${xb - ux * 8} ${yb - uy * 8}" stroke="${c}" stroke-width="3.5"${reply ? ' stroke-dasharray="10 7"' : ''}/><g transform="translate(${xb} ${yb}) rotate(${ang * 180 / Math.PI})">${seqHead(0, 0, 1, c, reply)}</g><circle cx="${xa}" cy="${ya}" r="5.5" fill="${c}"/>${seqText([label], lx, ly, size, { at: 'start' })}`; }
    h += `<g data-q="step:${x.id}" data-hx="${esc(x.text)}" class="sq-step${state}${sel === 'step:' + x.id ? ' sel' : ''}">${m}</g>`;
  });
  if (lim) h += `<g class="sq-limit${over ? ' over' : ''}"><path d="M${X(lim)} ${y0 - 14}V${bottom}" stroke-width="3.5" stroke-dasharray="4 7"/><text x="${X(lim) + (X(lim) > 1250 ? -10 : 10)}" y="${y0 - 4}" text-anchor="${X(lim) > 1250 ? 'end' : 'start'}" font-size="20" font-weight="700">${esc(q.limitName || 'Limit')} ${esc(seqFmt(lim, q.unit))}</text></g>`;
  h += `<text x="96" y="${bottom + 62}" font-size="25" font-weight="700" fill="${over ? 'var(--bad,#ef4444)' : 'var(--s-ink)'}">${T.timed ? `Total ${esc(seqFmt(T.end, q.unit))}${lim ? over ? `, ${esc(seqFmt(T.end - lim, q.unit))} over` : `, ${esc(seqFmt(lim - T.end, q.unit))} to spare` : ''}` : 'Give the steps times to draw them to scale'}</text>`;
  if (PR.on && opt.present && kvLive(s).play && shown > 0) { const t = T.list[shown - 1]; if (t) h += `<path class="sq-cursor" d="M${X(t.b)} ${y0 - 10}V${bottom}"/>`; }
  return h;
}
/* How many steps are on show: -1 is all of them, which is what still copies draw. */
const seqShown = (s, opt) => opt.present && PR.on && seqOf(s).each && seqOf(s).steps.length ? kvLive(s).step || 0 : -1;
const seqInner = (s, opt) => { const v = kvLive(s, opt).view || seqOf(s).view; return `<svg class="sq" viewBox="0 0 1600 900" role="img" aria-label="${esc(seqToText(seqOf(s)))}">${v === 'time' ? timeSVG(s, opt) : seqSVG(s, opt)}</svg>`; };

KINDS.sequence = {
  html(s, opt) {
    const q = seqOf(s) || (s.c.seq = SEQ_SAMPLE()), v = kvLive(s, opt).view || q.view, live = opt.present && PR.on && !AUDIENCE;
    return `<div class="sqw${opt.edit ? ' can' : ''}">${seqInner(s, opt)}${opt.edit || live ? `<div class="sq-tools kc"><span class="kseg" role="group" aria-label="View"><button type="button" data-sv="seq" aria-pressed="${v !== 'time'}">Sequence</button><button type="button" data-sv="time" aria-pressed="${v === 'time'}">Timeline</button></span>${opt.edit ? '<button type="button" data-sq="step">＋ Step</button><button type="button" data-sq="lane">＋ Participant</button><button type="button" data-sq="text">As text…</button>' : q.each && q.steps.length ? '<button type="button" data-sq="play">▶ Play</button>' : ''}</div>` : ''}${opt.edit && !q.steps.length ? '<div class="sq-hint">Drag from one line to another to add a message, or press ＋ Step</div>' : ''}</div>`;
  },
  setup(s) { if (seqOf(s)) return; const prev = sceneBefore(s), dg = [s, prev].find(x => x?.c.diagram.boxes.length)?.c.diagram; s.c.seq = SEQ_SAMPLE(); if (dg) seqLanes(s.c.seq, dg); },
  steps: s => seqOf(s)?.each ? seqOf(s).steps.length : 0,
  paint(el, s) { const at = el.querySelector('.sqw .sq'); if (!at) return; const h = seqInner(s, { present: true }); if (at.outerHTML !== h) at.outerHTML = h; const v = kvLive(s).view || seqOf(s).view; el.querySelectorAll('[data-sv]').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.sv === 'time') === (v === 'time')))); const p = el.querySelector('[data-sq=play]'); if (p) p.textContent = kvLive(s).play ? '❚❚ Stop' : '▶ Play'; relight(); },
  mount(el, s, edit) { if (!edit) el.querySelector('.sq-tools')?.addEventListener('click', e => { e.stopPropagation(); const b = e.target.closest('button'); if (!b) return; if (b.dataset.sv) setKv(s, { view: b.dataset.sv }); else seqPlay(s); b.blur(); }); },
  press(e, s, p) { return seqPress(e, s, p); },
  bar(s, key) {
    const q = seqOf(s), [k, id] = key.split(':'); if (k === 'lane') { const l = q.lanes.find(x => x.id === id); return l && `<span class="ui-name">${esc(l.name || 'Participant')}</span>` + uiBtn('name', 'Rename') + uiBtn('colour', `<i class="ui-dot" style="--c:${PAL[l.color] || PAL.slate}"></i>`, 'Colour') + uiBtn('left', '◀', 'Move left') + uiBtn('right', '▶', 'Move right') + uiBtn('cut', 'Remove'); }
    const x = q.steps.find(y => y.id === id); return x && uiBtn('kind', SEQ_KINDS[x.kind] + ' ▾', 'What this step is') + uiBtn('name', 'Text', 'Change what it says') + `<span class="ui-value">takes <input type="text" data-sqd value="${esc(x.d ?? '')}" aria-label="How long it takes" placeholder="0" style="width:4.6em"> ${esc(q.unit || '')}</span>` + (x.kind === 'msg' || x.kind === 'reply' ? uiBtn('flip', '⇄', 'Other way round') : '') + uiBtn('up', '↑', 'Earlier') + uiBtn('down', '↓', 'Later') + uiBtn('cut', 'Remove');
  },
  bind(root, s, key) { const f = root.querySelector('[data-sqd]'); if (f) f.onchange = () => { const t = f.value.trim(), n = t === '' ? undefined : /\{/.test(t) ? t : Number(t.replace(',', '.')); if (typeof n === 'number' && !(n >= 0)) { toast('Give a number, or a shared value in curly brackets'); return; } mutate(() => { const x = seqOf(s).steps.find(y => 'step:' + y.id === key); if (n === undefined) delete x.d; else x.d = n; }); }; },
  act(k, at, s, key) {
    const q = seqOf(s), [t, id] = key.split(':'), list = t === 'lane' ? q.lanes : q.steps, i = list.findIndex(x => x.id === id), x = list[i], move = d => { if (i + d < 0 || i + d >= list.length) return; mutate(() => { list.splice(i, 1); list.splice(i + d, 0, x); }); }; if (!x) return;
    ({ name: () => seqRename(s, key), colour: () => slideColour(at, x.color, c => { x.color = c; }), left: () => move(-1), right: () => move(1), up: () => move(-1), down: () => move(1), cut: () => KINDS.sequence.drop(s, key), flip: () => mutate(() => { [x.from, x.to] = [x.to, x.from]; }), kind: () => openMenu(at, Object.entries(SEQ_KINDS).map(([v, l]) => ({ label: l, d: { msg: 'solid arrow', reply: 'dashed arrow', work: 'one participant is busy', note: 'a remark' }[v], fn: () => mutate(() => { x.kind = v; if (v === 'work' || v === 'note') x.to = x.from; else if (x.to === x.from) x.to = q.lanes.find(l => l.id !== x.from)?.id || x.from; }) }))) })[k]?.();
  },
  drop(s, key) { const q = seqOf(s), [t, id] = key.split(':'); mutate(() => { if (t === 'lane') { q.lanes = q.lanes.filter(l => l.id !== id); q.steps = q.steps.filter(x => x.from !== id && x.to !== id); } else q.steps = q.steps.filter(x => x.id !== id); st.edSel = null; }); },
  menu(e, s) {
    const g = e.target.closest('#edbox [data-q]'), q = seqOf(s); if (!g) return e.target.closest('.sqw') ? [{ h: 'Sequence' }, { label: 'Add a step', fn: () => seqAdd(s) }, { label: 'Add a participant', fn: () => seqAddLane(s) }, { label: 'As text…', d: 'type it, or paste Mermaid', fn: () => seqTextPop($('#edbox .sq-tools'), s) }, { label: 'Participants from a diagram…', fn: () => seqFromDiagram(pt(e), s) }, { sep: true }, { label: (q.each ? '✓ ' : '') + 'One step at a time when presenting', fn: () => mutate(() => { q.each = !q.each; }) }, { label: 'Time limit and unit…', fn: () => { st.edSel = null; openSlideProperties('Slide'); } }] : null;
    pickPart(g.dataset.q); const lane = g.dataset.q.startsWith('lane'); return [{ h: lane ? 'Participant' : 'Step' }, { label: 'Rename', d: 'double-click', fn: () => seqRename(s, g.dataset.q) }, ...(lane ? [] : [{ label: 'Add a step after this', fn: () => seqAdd(s, g.dataset.q.slice(5)) }, { label: 'Starts at a set time…', d: 'instead of after the one before', fn: () => { const x = q.steps.find(y => 'step:' + y.id === g.dataset.q), r = pt(e); floatInput({ x: r.x, y: r.y }, String(x.at ?? ''), 'Starts at, in ' + (q.unit || 'time'), v => mutate(() => { v = v.trim(); if (v === '') delete x.at; else x.at = /\{/.test(v) ? v : Number(v) || 0; })); } }]), { sep: true }, { label: 'Delete', d: 'Del', fn: deleteEdSel }];
  },
  panel(s) {
    const q = seqOf(s), b = document.createElement('div'); if (!q) return null; b.innerHTML = `<h4>Sequence</h4><label class="chk"><input type="checkbox" data-k="each"${q.each ? ' checked' : ''}> One step at a time when presenting</label><label class="fld"><span>Unit of time</span><input data-k="unit" value="${esc(q.unit || '')}" placeholder="ms"></label><label class="fld"><span>Time limit</span><input data-k="limit" value="${esc(q.limit ?? '')}" placeholder="None"></label><label class="fld"><span>What the limit is called</span><input data-k="limitName" value="${esc(q.limitName || '')}" placeholder="Limit"></label><label class="chk"><input type="checkbox" data-k="total"${seqTotal(s) ? ' checked' : ''}> Save the total time as a shared value</label><p class="hint">Times can name a shared value, such as {CAN delay}, so a slider changes the whole timeline.</p>`;
    b.onchange = e => { e.stopPropagation(); const k = e.target.dataset.k; if (k === 'total') { const on = e.target.checked; mutate(() => { if (on) (deck.values ??= []).push({ id: uid('v'), name: newValueName('Total time'), kind: 'number', value: 0, unit: q.unit || '', calc: { t: 'seq', slide: s.id } }); else dropValue(seqTotal(s)); VAL.index = null; }); if (on) toast('Text and requirements can now use it'); return; } const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value.trim(); mutate(() => { if (v === '' || v === false) delete q[k]; else q[k] = k === 'limit' && Number.isFinite(+v) ? +v : v; }); }; return b;
  }
};

/* The whole time can be a shared value, so a requirement can hold the design to it. */
CALC.seq = { of: v => 'the sequence on ' + sceneName(S(v.calc.slide)), get: v => { const q = S(v.calc.slide)?.c.seq, T = q && seqTimes(q); return T?.timed ? +T.end.toPrecision(9) : undefined; } };
const seqTotal = s => (deck.values || []).find(v => v.calc?.t === 'seq' && v.calc.slide === s.id);

/* ---- editing on the slide */
function seqPress(e, s, p) {
  const q = seqOf(s), b = e.target.closest('.sq-tools button'); if (!q) return false;
  if (b) { e.preventDefault(); if (b.dataset.sv) { if (q.view !== b.dataset.sv) mutate(() => { q.view = b.dataset.sv; }); } else ({ step: () => seqAdd(s), lane: () => seqAddLane(s), text: () => seqTextPop(b, s) })[b.dataset.sq]?.(); return true; }
  const g = e.target.closest('[data-q]'); if (!g || !g.closest('.sq')) return false; e.preventDefault(); const key = g.dataset.q; if (twice(key)) { seqRename(s, key); return true; }
  const line = e.target.closest('[data-lane-line]')?.dataset.laneLine; st.edSel = 'q:' + key; seqDrag = { s, key, line, p, sx: e.clientX, sy: e.clientY, moved: false }; renderEditor(); renderInspector(); return true;
}
let seqDrag = null;
document.addEventListener('pointermove', e => {
  const d = seqDrag; if (!d) return; if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 7) return; d.moved = true; const p = edPoint(e), svg = $('#edbox .sq'); if (!svg || seqOf(d.s).view === 'time') return; let t = $('#sqtmp'); if (!t) { svg.insertAdjacentHTML('beforeend', '<path id="sqtmp" class="edtmp"/>'); t = $('#sqtmp'); }
  if (d.line) t.setAttribute('d', `M${d.p.x},${d.p.y}L${p.x},${d.p.y}`); else if (d.key.startsWith('step')) { const g = seqLayout(d.s), i = seqDropRow(g, p.y); d.to = i; const y = i < g.rows.length ? g.rows[i].y : g.end - 4; t.setAttribute('d', `M96,${y}H1504`); }
});
const seqDropRow = (g, y) => { const i = g.rows.findIndex(r => y < r.y + r.h / 2); return i < 0 ? g.rows.length : i; };
document.addEventListener('pointerup', e => {
  const d = seqDrag; seqDrag = null; if (!d?.moved) return; $('#sqtmp')?.remove(); const s = d.s, q = seqOf(s), p = edPoint(e); if (q.view === 'time') return; const g = seqLayout(s);
  if (d.line) { const i = clamp(Math.round((p.x - g.x0) / g.gap - .5), 0, q.lanes.length - 1), to = q.lanes[i].id, x = { id: uid('x'), from: d.line, to, kind: to === d.line ? 'work' : 'msg', text: '' }; mutate(() => { q.steps.splice(seqDropRow(g, d.p.y), 0, x); st.edSel = 'q:step:' + x.id; }); requestAnimationFrame(() => seqRename(s, 'step:' + x.id)); }
  else if (d.key.startsWith('step') && d.to !== undefined) { const i = q.steps.findIndex(x => 'step:' + x.id === d.key), to = d.to > i ? d.to - 1 : d.to; if (i !== to) mutate(() => { const [x] = q.steps.splice(i, 1); q.steps.splice(to, 0, x); }); }
});
function seqRename(s, key) {
  const [t, id] = key.split(':'), x = (t === 'lane' ? seqOf(s).lanes : seqOf(s).steps).find(y => y.id === id), el = $(`#edbox [data-q="${CSS.escape(key)}"]`); if (!x || !el) return; const r = (el.querySelector('text') || el).getBoundingClientRect();
  floatInput({ x: Math.max(8, r.left + r.width / 2 - 140), y: r.top - 8 }, t === 'lane' ? x.name : x.text, t === 'lane' ? 'Who or what it is' : 'What is sent or done', v => { v = v.trim(); if (v && v !== (t === 'lane' ? x.name : x.text)) mutate(() => { x[t === 'lane' ? 'name' : 'text'] = v; }); });
}
function seqAdd(s, after) { const q = seqOf(s); if (!q.lanes.length) { seqAddLane(s); return; } const i = after ? q.steps.findIndex(x => x.id === after) + 1 : q.steps.length, prev = q.steps[i - 1], from = prev?.to || q.lanes[0].id, k = q.lanes.findIndex(l => l.id === from), to = (q.lanes[k + 1] || q.lanes[k - 1] || q.lanes[k]).id, x = { id: uid('x'), from, to, kind: to === from ? 'work' : 'msg', text: '' }; mutate(() => { q.steps.splice(i, 0, x); st.edSel = 'q:step:' + x.id; }); requestAnimationFrame(() => seqRename(s, 'step:' + x.id)); }
function seqAddLane(s) { const q = seqOf(s), l = { id: uid('a'), name: 'Participant ' + (q.lanes.length + 1), color: Object.keys(PAL)[(q.lanes.length * 3 + 7) % 12] }; mutate(() => { q.lanes.push(l); st.edSel = 'q:lane:' + l.id; }); requestAnimationFrame(() => seqRename(s, 'lane:' + l.id)); }
/* The boxes of a diagram as participants, left to right, under the same names. */
function seqLanes(q, dg) { const list = dg.boxes.filter(b => !b.ghost && !['group', 'bar', 'term', 'sticky'].includes(b.shape) && b.label).sort((a, b) => a.x - b.x || a.y - b.y).slice(0, 7); if (list.length < 2) return; const have = new Set(q.steps.length ? q.lanes.map(l => l.name) : []); if (!q.steps.length) q.lanes = []; for (const b of list) if (!have.has(b.label)) q.lanes.push({ id: uid('a'), name: b.label, color: b.color || 'slate' }); }
function seqFromDiagram(at, s) { const list = deck.scenes.filter(x => x.c.diagram.boxes.length > 1); if (!list.length) { toast('No slide has a diagram yet'); return; } openMenu(at, [{ h: 'Participants from the boxes on' }, ...list.map(x => ({ label: sceneName(x), d: 'slide ' + slideNum(x), fn: () => mutate(() => seqLanes(seqOf(s), x.c.diagram)) }))]); }

/* ---- the same thing as text. Reads what it writes, and Mermaid's sequence diagrams. */
const seqToText = q => { const nm = id => q.lanes.find(l => l.id === id)?.name || '?', d = x => (x.at !== undefined ? ` @${x.at}` : '') + (x.d ? ` [${x.d}]` : ''); return [q.lanes.map(l => l.name).join(' | '), ...q.steps.map(x => x.kind === 'note' ? `Note ${nm(x.from)}: ${x.text}` : x.kind === 'work' || x.from === x.to ? `${nm(x.from)}: ${x.text}${d(x)}` : `${nm(x.from)} ${x.kind === 'reply' ? '-->' : '->'} ${nm(x.to)}: ${x.text}${d(x)}`)].join('\n'); };
function seqFromText(text, q) {
  const lanes = [], alias = new Map(), steps = [], bad = [], lane = n => { n = n.trim().replace(/^["']|["']$/g, ''); n = alias.get(n) || n; let l = lanes.find(x => x.name.toLowerCase() === n.toLowerCase()); if (!l) { const was = q.lanes.find(x => x.name.toLowerCase() === n.toLowerCase()); lanes.push(l = was ? { ...was, name: n } : { id: uid('a'), name: n, color: Object.keys(PAL)[(lanes.length * 3 + 7) % 12] }); } return l.id; };
  const tail = t => { const o = { text: t.trim() }; let m = /\s*\[([^\]]*)\]\s*$/.exec(o.text); if (m) { const v = m[1].trim(), n = /^\{/.test(v) ? v : parseFloat(v); if (typeof n === 'string' || Number.isFinite(n)) { o.d = n; o.text = o.text.slice(0, m.index); } } m = /\s*@\s*(\{[^}]+\}|[\d.]+)\s*$/.exec(o.text); if (m) { o.at = /^\{/.test(m[1]) ? m[1] : +m[1]; o.text = o.text.slice(0, m.index); } return o; };
  for (const raw of String(text).split('\n')) {
    const t = raw.trim(); let m; if (!t || /^(sequenceDiagram|autonumber|activate|deactivate|%%|end$|alt |else|opt |loop |par |rect |title )/i.test(t)) continue;
    if (m = /^(?:participant|actor)\s+(.+?)(?:\s+as\s+(.+))?$/i.exec(t)) { if (m[2]) alias.set(m[1].trim(), m[2].trim()); lane(m[2] || m[1]); continue; }
    if (!t.includes(':') && t.includes('|')) { t.split('|').forEach(n => n.trim() && lane(n)); continue; }
    if (m = /^note\s+(?:(?:over|left of|right of)\s+)?([^:,]+)(?:,[^:]*)?:\s*(.+)$/i.exec(t)) { const id = lane(m[1]); steps.push({ id: uid('x'), from: id, to: id, kind: 'note', text: m[2].trim() }); continue; }
    if (m = /^(.+?)\s*(<?-{1,2}(?:>>|>|x|\)))\s*[+-]?\s*([^:]+?)\s*(?::\s*(.*))?$/.exec(t)) { const from = lane(m[1]), to = lane(m[3]); steps.push({ id: uid('x'), from, to, kind: from === to ? 'work' : m[2].startsWith('--') ? 'reply' : 'msg', ...tail(m[4] || '') }); continue; }
    if (m = /^([^:]+):\s*(.+)$/.exec(t)) { const id = lane(m[1]); steps.push({ id: uid('x'), from: id, to: id, kind: 'work', ...tail(m[2]) }); continue; }
    bad.push(t);
  }
  /* steps that did not change keep who they are, so the slide before still morphs into this one */
  for (const x of steps) { const was = q.steps.find(y => y.from === x.from && y.to === x.to && y.text === x.text && !steps.some(z => z.id === y.id)); if (was) x.id = was.id; } return { lanes, steps, bad };
}
function seqTextPop(at, s) {
  const q = seqOf(s), el = document.createElement('div'); el.className = 'fxe'; el.innerHTML = `<textarea data-focus rows="${clamp(q.steps.length + 3, 7, 15)}" spellcheck="false" aria-label="Sequence as text">${esc(seqToText(q))}</textarea><p class="fxe-say" role="status"></p><p class="hint">Phone -> Gateway: protobuf over MQTT [12]<br>Gateway: check and forward [0.4]<br>Motor --> Gateway: status [0.3]<br>Note Motor: runs at 10 kHz<br>The number in [ ] is how long it takes. @5 starts it at 5. Mermaid sequence diagrams can be pasted in.</p>`;
  const t = $('textarea', el); let wait = 0; t.oninput = e => { e.stopPropagation(); clearTimeout(wait); wait = setTimeout(() => { const r = seqFromText(t.value, q); $('.fxe-say', el).textContent = r.bad.length ? `Not understood: ${r.bad[0]}` : ''; softly(() => { q.lanes = r.lanes; q.steps = r.steps; }); renderEditor(); }, 250); };
  UI.open(at, el, { width: 520, label: 'Sequence as text', cls: 'fxe-pop', onclose: () => { clearTimeout(wait); render(); } });
}
/* Runs through the steps by itself, each for as long as it takes compared with the others. */
let seqTimer = 0;
function seqPlay(s) {
  clearTimeout(seqTimer); if (kv(s).play) { setKv(s, { play: 0 }); return; } const q = seqOf(s), T = seqTimes(q), total = clamp(q.steps.length * 700, 2500, 9000), n = q.steps.length; setKv(s, { step: (kv(s).step || 0) >= n ? 0 : kv(s).step || 0, play: 1 });
  const next = () => { if (!PR.on || PR.id !== s.id || !kv(s).play) return; const i = kv(s).step || 0; if (i >= n) { setKv(s, { play: 0 }); return; } const d = T.list[i], ms = T.timed && T.end ? clamp(d.d / T.end * total, 260, 2600) : 700; setKv(s, { step: i + 1, play: 1 }); seqTimer = setTimeout(next, ms); }; seqTimer = setTimeout(next, 200);
}
