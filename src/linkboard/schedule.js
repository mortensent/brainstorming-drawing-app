/* ================================================================== project schedule
   Tasks are boxes with hours, dates, a status or an owner. The links between them order the work:
   Then, Blocks, Delivers and Reviews run forwards; Depends on and Verifies run backwards (a test
   verifies work that comes first). A task starts when everything before it is finished, or on its
   own start date if later, and takes its hours at the working hours per day, on weekdays. */
const DAY = 864e5;
const PM_ORDER = { 'pm-seq': 1, 'pm-block': 1, 'pm-deliver': 1, 'pm-review': 1, 'pm-dep': -1, 'pm-verify': -1 };
const dayIdx = s => { const t = Date.parse(s + 'T00:00:00Z'); return Number.isFinite(t) ? Math.round(t / DAY) : null; };
const idxDate = i => new Date(i * DAY);
const isWork = i => { const w = idxDate(i).getUTCDay(); return w !== 0 && w !== 6; };
const nextWork = i => { while (!isWork(i)) i++; return i; };
const addWork = (i, n) => { i = nextWork(i); while (n > 0) { i++; if (isWork(i)) n--; } return i; };
const fmtD = i => idxDate(i).toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });
const isTask = n => !isContainer(n) && !!(+n.hours || n.start || n.due || n.status || n.owner);
let schedMemo = { key: '', val: null };
function schedule() {
  const key = JSON.stringify([doc.pm, doc.nodes.map(n => [n.id, n.hours, n.start, n.due, n.status, n.owner, n.shape, n.parent]), doc.edges.map(e => [e.tag, endNodes(e)])]);
  if (schedMemo.key === key) return schedMemo.val;
  const hpd = Math.max(1, +(doc.pm?.hoursPerDay) || 6), tasks = doc.nodes.filter(isTask), ids = new Set(tasks.map(n => n.id));
  const leafs = id => { const n = byId(id); if (!n) return []; if (ids.has(id)) return [id]; return descendants(id).filter(d => ids.has(d.id)).map(d => d.id); };
  const preds = new Map(tasks.map(n => [n.id, new Set()])), succs = new Map(tasks.map(n => [n.id, new Set()]));
  for (const e of doc.edges) {
    const dir = PM_ORDER[tagOf(e)?.src]; if (!dir) continue;
    const ends = endNodes(e), src = ends[0];
    for (const other of ends.slice(1)) { const [a, b] = dir > 0 ? [src, other] : [other, src];
      for (const x of leafs(a)) for (const y of leafs(b)) if (x !== y) { preds.get(y).add(x); succs.get(x).add(y); } }
  }
  const today = Math.floor(Date.now() / DAY), starts = tasks.map(n => dayIdx(n.start)).filter(v => v != null);
  const origin = nextWork(dayIdx(doc.pm?.start) ?? (starts.length ? Math.min(...starts) : today));
  const dur = n => (n.shape === 'diamond' && !+n.hours) ? 0 : Math.max(1, Math.ceil((+n.hours || 0) / hpd));
  const es = new Map(), ef = new Map(), problems = [], state = new Map();
  const visit = id => {
    if (state.get(id) === 2) return; if (state.get(id) === 1) { problems.push({ sev: 'warning', msg: `The plan has a loop through “${byId(id).name}”.`, node: id, key: 'loop' }); return; }
    state.set(id, 1);
    let s = Math.max(origin, dayIdx(byId(id).start) ?? origin);
    for (const p of preds.get(id)) { visit(p); if (ef.has(p)) s = Math.max(s, ef.get(p)); }
    s = nextWork(s); const n = byId(id), d = dur(n);
    es.set(id, s); ef.set(id, d ? addWork(s, d) : s);
    state.set(id, 2);
  };
  tasks.forEach(n => visit(n.id));
  const end = Math.max(origin, ...ef.values());
  const lf = new Map(), ls = new Map();
  const back = id => { if (ls.has(id)) return ls.get(id); let f = end; for (const s of succs.get(id)) f = Math.min(f, back(s)); lf.set(id, f); const d = ef.get(id) - es.get(id); ls.set(id, f - d); return f - d; };
  tasks.forEach(n => back(n.id));
  const rows = tasks.map(n => ({ n, es: es.get(n.id), ef: ef.get(n.id), crit: ls.get(n.id) - es.get(n.id) <= 0 && tasks.length > 1, preds: [...preds.get(n.id)] }));
  for (const r of rows) { const due = dayIdx(r.n.due); if (due != null && r.ef > due + 1 && r.n.status !== 'done') problems.push({ sev: 'warning', msg: `${r.n.name} is planned to finish ${fmtD(r.ef)}, after its due date ${fmtD(due)}.`, node: r.n.id, key: 'late' }); }
  schedMemo = { key, val: { rows, origin, end, problems, hpd } };
  return schedMemo.val;
}
function progressOf(n) {
  if (!isContainer(n)) { const t = +n.hours || (isTask(n) ? 1 : 0); return { done: n.status === 'done' ? t : n.status === 'doing' ? t / 2 : 0, total: t }; }
  return kids(n.id).reduce((s, c) => { const p = progressOf(c); return { done: s.done + p.done, total: s.total + p.total }; }, { done: 0, total: 0 });
}
const pct = p => p.total ? Math.round(p.done / p.total * 100) : 0;
function timelineSVG() {
  const S = schedule(); if (!S.rows.length) return '<p class="hint-sm">Give boxes hours, a status, an owner or dates to plan them here.</p>';
  const groupOf = n => { const a = ancestors(n); return a.length ? a[a.length - 1] : null; };
  const rows = [...S.rows].sort((a, b) => (groupOf(a.n)?.y ?? -1e9) - (groupOf(b.n)?.y ?? -1e9) || (groupOf(a.n)?.name || '').localeCompare(groupOf(b.n)?.name || '') || a.es - b.es || a.ef - b.ef);
  const days = Math.max(5, S.end - S.origin + 3), labelW = 190, dw = Math.max(8, Math.min(30, 820 / days)), RH = 26;
  const lines = []; let g = undefined, y = 30;
  for (const r of rows) { const gg = groupOf(r.n); if (gg !== g) { g = gg; lines.push({ head: gg ? gg.name : 'Ungrouped', y }); y += 24; } lines.push({ r, y }); y += RH; }
  const W = labelW + days * dw + 20, H = y + 10, X = i => labelW + (i - S.origin) * dw;
  let s = `<svg class="gantt" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">`;
  for (let i = S.origin; i <= S.origin + days; i++) { if (!isWork(i)) s += `<rect x="${X(i)}" y="22" width="${dw}" height="${H - 22}" class="g-we"/>`; if (idxDate(i).getUTCDay() === 1) s += `<line x1="${X(i)}" y1="16" x2="${X(i)}" y2="${H}" class="g-wk"/><text x="${X(i) + 3}" y="14" class="g-ax">${fmtD(i)}</text>`; }
  const today = Math.floor(Date.now() / DAY); if (today >= S.origin && today <= S.origin + days) s += `<line x1="${X(today)}" y1="18" x2="${X(today)}" y2="${H}" class="g-today"/><text x="${X(today) + 3}" y="${H - 4}" class="g-ax g-tt">today</text>`;
  const pos = new Map();
  for (const l of lines) {
    if (l.head) { s += `<text x="8" y="${l.y + 16}" class="g-head">${esc(l.head)}</text><line x1="8" y1="${l.y + 21}" x2="${W - 10}" y2="${l.y + 21}" class="g-sep"/>`; continue; }
    const { r } = l, n = r.n, x0 = X(r.es), x1 = X(r.ef), cy = l.y + RH / 2; pos.set(n.id, { x0, x1, cy });
    s += `<g class="g-row" data-dlg-act="show" data-id="${n.id}"><rect x="0" y="${l.y}" width="${W}" height="${RH}" class="g-hit"/><text x="16" y="${cy + 4}" class="g-lbl">${esc(n.name.length > 26 ? n.name.slice(0, 25) + '…' : n.name)}</text>`;
    if (r.ef === r.es) s += `<path d="M${x0},${cy - 8} L${x0 + 8},${cy} L${x0},${cy + 8} L${x0 - 8},${cy}Z" class="g-ms${r.crit ? ' crit' : ''}"/>`;
    else s += `<rect x="${x0}" y="${cy - 8}" width="${Math.max(3, x1 - x0 - 2)}" height="16" rx="4" class="g-bar st-${n.status || 'todo'}${r.crit ? ' crit' : ''}"/>`;
    s += `<text x="${Math.max(x1, x0 + 10) + 6}" y="${cy + 4}" class="g-own">${esc([n.owner, +n.hours ? fmtH(+n.hours) : ''].filter(Boolean).join(' · '))}</text>`;
    const due = dayIdx(n.due); if (due != null) s += `<path d="M${X(due + 1)},${cy - 11} v22" class="g-due${r.ef > due + 1 ? ' late' : ''}"/>`;
    s += '</g>';
  }
  for (const r of rows) for (const p of r.preds) { const a = pos.get(p), b = pos.get(r.n.id); if (!a || !b) continue; const mx = Math.max(a.x1 + 4, b.x0 - 6);
    s += `<path d="M${a.x1},${a.cy} H${mx} V${b.cy} H${b.x0 - 2}" class="g-link"/>`; }
  return s + '</svg>';
}
function workloadHTML() {
  const S = schedule(); if (!S.rows.length) return '<p class="hint-sm">No planned work yet.</p>';
  const cap = Math.max(1, +(doc.pm?.capacity) || 30), wk = i => i - ((idxDate(i).getUTCDay() + 6) % 7);
  const weeks = []; for (let w = wk(S.origin); w <= S.end; w += 7) weeks.push(w);
  const load = new Map();
  for (const r of S.rows) { const h = +r.n.hours || 0; if (!h) continue; const days = []; for (let i = r.es; i < Math.max(r.ef, r.es + 1); i++) if (isWork(i)) days.push(i); if (!days.length) days.push(r.es);
    const who = r.n.owner || 'Unassigned'; if (!load.has(who)) load.set(who, new Map()); const m = load.get(who);
    for (const d of days) m.set(wk(d), (m.get(wk(d)) || 0) + h / days.length); }
  const cell = v => { const f = v / cap; return `<td class="n wl ${!v ? '' : f > 1 ? 'over' : f > .8 ? 'full' : 'ok'}" title="${fmtH(v)} of ${cap}h">${v ? Math.round(v) : ''}</td>`; };
  return `<table class="sum wl-t"><tr><th>Person</th>${weeks.map(w => `<th class="n">${fmtD(w)}</th>`).join('')}<th class="n">Total</th></tr>
    ${[...load].map(([who, m]) => `<tr><td>${esc(who)}</td>${weeks.map(w => cell(m.get(w) || 0)).join('')}<td class="n"><b>${fmtH([...m.values()].reduce((a, b) => a + b, 0))}</b></td></tr>`).join('')}</table>
    <p class="hint-sm">Hours per week, spread evenly over each task's working days. Amber is over 80% of ${cap}h, red is over capacity.</p>`;
}

