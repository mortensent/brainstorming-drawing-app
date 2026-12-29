/* ------------------------------------------------------------------ timing: rehearsals, a budget, what each path costs
   Every slide has a time: the one typed on it, else the middle of its last rehearsals, else a
   guess from its kind. Paths add their slides up: the main path is the talk; a stub adds its
   slides; a detail path swaps its slides for the ones it skips. With a time for the talk, the
   presenter view says when you will finish and greys out the side quests that no longer fit. */
const GUESS = { title: 30, section: 15, agenda: 30, questions: 30, stat: 30, quote: 25, bullets: 60, compare: 60, diagram: 75, 'diagram-notes': 75, chart: 75, signal: 90, proto: 90, document: 90, formula: 90, sequence: 90, trade: 90, reqs: 60, bom: 90 };
const median = a => { const b = [...a].sort((x, y) => x - y), n = b.length; return n ? (n % 2 ? b[n >> 1] : (b[n / 2 - 1] + b[n / 2]) / 2) : 0; };
function secs(s) {
  if (!s) return { v: 0, src: 'none' };
  if (s.time > 0) return { v: s.time, src: 'plan' };
  if (s.takes?.length) return { v: Math.round(median(s.takes)), src: 'take' };
  return { v: GUESS[s.template] ?? 60, src: 'guess' };
}
const slideT = s => secs(s).v;
const fmtM = (t, sign) => { const a = Math.round(Math.abs(t)); return `${t < 0 ? '−' : sign ? '+' : ''}${Math.floor(a / 60)}:${String(a % 60).padStart(2, '0')}`; };
/* "1:30", "90", "90s", "1.5m", "2 min" */
function parseD(v) {
  v = String(v ?? '').trim().toLowerCase(); if (!v) return 0;
  let m = v.match(/^(\d+):(\d{1,2})$/); if (m) return +m[1] * 60 + +m[2];
  m = v.match(/^(\d+(?:\.\d+)?)\s*(s|sec|secs|seconds?|m|min|mins|minutes?)?$/); if (!m) return NaN;
  return Math.round(+m[1] * (m[2] && m[2][0] === 'm' ? 60 : 1));
}
const sumT = list => list.reduce((t, s) => t + (s.hidden ? 0 : slideT(s)), 0);
const trunkTime = () => sumT((A || reA()).T);
const budgetS = () => deck.budget > 0 ? deck.budget * 60 : 0;
/* What taking a side quest costs on top of the main path. */
function returnTime(hub) {
  return hub.returnTakes?.length ? median(hub.returnTakes) : 5;
}
function hubCost(q) {
  return q.from?.template === 'questions' && q.rejoin === q.from ? returnTime(q.from) : 0;
}
function questCost(q) {
  const own = sumT(q.steps);
  return { own, add: own + hubCost(q) - (q.kind === 'alt' ? sumT(q.skipped) : 0) };
}
const questsOnce = () => { const seen = new Set(), out = []; for (const q of (A || reA()).quest.values()) { const k = q.steps[0]?.id; if (k && !seen.has(k)) { seen.add(k); out.push(q); } } return out; };
/* The main path still to come after this slide (finishing a side quest first). */
function timeToGo(id) {
  const a = A || reA(), q = a.quest.get(id); let t = 0, from = a.T.length;
  if (a.tIdx.has(id)) from = a.tIdx.get(id) + 1;
  else if (q) { t += sumT(q.steps.slice(q.step + 1)); t += hubCost(q); if (q.rejoin) from = a.tIdx.get(q.rejoin.id) + (q.rejoin === q.from ? 1 : 0); }
  return t + sumT(a.T.slice(from));
}
/* While presenting: when the talk will end at this rate, and how much room is left for side quests. */
function visitTarget(s) {
  if (s?.template === 'questions' && PR.run?.visits.some(v => v.id === s.id))
    return returnTime(s);
  return slideT(s);
}
function discussionMs(now) {
  return (PR.qaMs || 0) + (PR.qaStart ? now - PR.qaStart : 0);
}
function toggleQA() {
  if (!PR.run?.rehearse || PR.pauseAt) return;
  const now = Date.now();
  if (PR.qaStart) { PR.qaMs = discussionMs(now); PR.qaStart = 0; }
  else PR.qaStart = now;
  rehearseHud();
}
function pace() {
  const now = PR.pauseAt || Date.now(), el = (now - PR.t0) / 1000, here = (now - PR.arr - discussionMs(now)) / 1000, s = S(PR.id);
  const end = el + Math.max(0, visitTarget(s) - here) + timeToGo(PR.id), B = budgetS();
  return { el, here, end, B, slack: B ? B - end : Infinity };
}
const fits = (q, p) => !p.B || questCost(q).add <= p.slack;

/* ---- recording what happened: every visit, in order, with how long it lasted */
/* What the tablet looks at by itself during a talk on two devices is no visit; `told` says the laptop was on that slide. */
function logVisit(id = PR.id, told) { if (!PR.run || TWIN.peek && !told) return; const now = PR.pauseAt || Date.now(); PR.run.visits.push({ id, ms: now - PR.arr, qa:discussionMs(now) }); PR.qaMs = PR.qaStart = 0; PR.arr = now; }
const runKey = () => 'sidequest.run.' + (deck.demo ? 'demo:' + deck.demo : deck.id);
const liveRuns = new Map();
function saveRun(run) {
  liveRuns.set(runKey(),run);
  try { localStorage.setItem(runKey(),JSON.stringify(run)); }
  catch { toast('This route is only available until you close this tab. Download the handout now.'); }
}
function lastRun() { if (liveRuns.has(runKey())) return liveRuns.get(runKey()); try { return JSON.parse(localStorage.getItem(runKey()) || 'null'); } catch { return null; } }
/* A slide's time in one run: all its visits added up. Passing through (under 3 s) is not a take. */
function runTotals(run) { const m = new Map(); for (const v of run.visits) m.set(v.id, (m.get(v.id) || 0) + v.ms); return m; }
function runTakes(run) {
  const first = new Map(), returns = new Map();
  for (const v of run.visits) {
    const ms = v.ms - (v.qa || 0);
    if (!first.has(v.id)) first.set(v.id,ms);
    else if (ms >= 3000 && S(v.id)?.template === 'questions') {
      if (!returns.has(v.id)) returns.set(v.id,[]);
      returns.get(v.id).push(ms);
    }
  }
  for (const [id,t] of first) if (t < 3000) first.delete(id);
  first.returns = returns;
  return first;
}
function togglePause() {
  if (!PR.run) return;
  if (PR.pauseAt) { const d = Date.now() - PR.pauseAt; PR.t0 += d; PR.arr += d; if (PR.qaStart) PR.qaStart += d; PR.pauseAt = 0; }
  else PR.pauseAt = Date.now();
  presentEl.classList.toggle('paused', !!PR.pauseAt); rehearseHud();
}
function rehearseHud() {
  const el = $('#prehearse'); if (!el) return;
  if (!PR.on || !PR.run?.rehearse || AUDIENCE) { el.innerHTML = ''; return; }
  const p = pace(), s = S(PR.id), e = visitTarget(s), over = p.here > e;
  el.innerHTML = `<span class="rk">${PR.pauseAt ? 'Paused' : '● Rehearsing'}</span><span class="rt${over ? ' over' : ''}" title="On this slide · its time">${fmtM(p.here)} <small>/ ${fmtM(e)}</small></span><span class="rt" title="The talk so far${p.B ? ' · the time for it' : ''}">${fmtM(p.el)}${p.B ? ` <small>/ ${fmtM(p.B)}</small>` : ''}</span>${p.B ? `<span class="rt ${p.slack < 0 ? 'over' : 'tok'}" title="When the talk will end at this rate">${p.slack < 0 ? fmtM(-p.slack) + ' over' : fmtM(p.slack) + ' spare'}</span>` : ''}<button data-pcmd="discussion">${PR.qaStart ? 'End Q&A' : 'Q&A'} (Q)</button><button data-pcmd="pause">${PR.pauseAt ? 'Resume (H)' : 'Pause (H)'}</button><button data-pcmd="exit">Finish</button>`;
}
setInterval(() => { if (PR.on && PR.run?.rehearse && !PR.pauseAt) rehearseHud(); if (PR.on && PR.panel) panelTime(); if (PR.on && !AUDIENCE) updateProgress(); }, 1000);
function panelTime() {
  const el = $('#ptime'); if (!el) return; const p = pace();
  el.querySelector('.timer').textContent = fmtM(p.el);
  const f = el.querySelector('.pfin'); if (f) f.innerHTML = finishLine(p);
}
const finishLine = p => p.B ? `Ends about <b>${fmtM(p.end)}</b> of ${fmtM(p.B)} · <b class="${p.slack < 0 ? 'tover' : 'tok'}">${p.slack < 0 ? fmtM(-p.slack) + ' over' : fmtM(p.slack) + ' spare for side quests'}</b>` : `The main path from here: about <b>${fmtM(p.end - p.el)}</b> · set a time for the talk to see what fits`;
/* A path's cost and whether it fits, for the presenter's lists. */
function costNote(q, p) {
  if (!q) return ''; const c = questCost(q);
  return `<span class="cost${fits(q, p) ? '' : ' nofit'}">${fmtM(c.add, true)}${fits(q, p) ? '' : ' · won’t fit'}</span>`;
}

/* ---- after a rehearsal: how long each slide took against what was expected */
function rehearsalSummary(run) {
  const takes = runTakes(run), order = [...new Set(run.visits.map(v => v.id))].filter(id => S(id) && takes.has(id)), total = run.visits.reduce((t, v) => t + v.ms, 0) / 1000, B = run.budget > 0 ? run.budget * 60 : 0;
  const max = Math.max(1, ...order.map(id => Math.max(takes.get(id) / 1000, slideT(S(id)))));
  const el = $('#rehearsal');
  el.innerHTML = `<div class="rbox"><div class="rhead"><div><h2>Rehearsal · ${fmtM(total)}</h2><p>${B ? (total > B ? `<b class="tover">${fmtM(total - B)} over</b> the ${fmtM(B)} for the talk` : `<b class="tok">${fmtM(B - total)} to spare</b> of the ${fmtM(B)} for the talk`) : 'Set a time for the talk (deck settings) to see how it fits.'} · ${order.length} slide${order.length === 1 ? '' : 's'} timed</p></div><button class="btn" data-rh="close">✕</button></div>
    <div class="rrows">${order.map(id => { const s = S(id), t = takes.get(id) / 1000, x = secs(s), d = t - x.v, q = A.quest.get(id);
      return `<div class="rrow"><span class="n">${esc(slideNum(s))}</span><span class="t">${q ? `<i style="background:${q.color}"></i>` : ''}${esc(sceneName(s))}</span><span class="bar"><b style="width:${t / max * 100}%"></b><u style="left:${x.v / max * 100}%" title="Expected"></u></span><span class="v">${fmtM(t)}</span><span class="d ${Math.abs(d) < 5 ? '' : d > 0 ? 'tover' : 'tok'}" title="Against ${x.src === 'plan' ? 'the time set on the slide' : x.src === 'take' ? 'earlier rehearsals' : 'a guess'}">${Math.abs(d) < 5 ? '≈' : fmtM(d, true)}</span></div>`; }).join('') || '<p class="hint">Nothing was on screen for long enough to time.</p>'}</div>
    <p class="hint">First visits set slide times. Hub returns are timed separately. ${[...takes.returns].map(([id,list]) => esc(sceneName(S(id))) + ' · ' + fmtM(median(list)/1000) + ' per return.').join(' ')} Q&amp;A (${fmtM(run.visits.reduce((t,v) => t + (v.qa || 0),0)/1000)}) counts towards the talk only.</p>
    <p class="hint">The bar is this rehearsal; the tick is what was expected. Keeping the times adds this rehearsal to each slide’s last five; a slide’s time is the middle of those, unless you typed one on it.</p>
    <div class="btns"><button class="btn primary" data-rh="keep"${order.length || takes.returns.size ? '' : ' disabled'}>Keep these times</button><button class="btn" data-rh="handout">Handout of this run</button><button class="btn" data-rh="close">Discard</button></div></div>`;
  el.classList.add('on');
  el.onclick = e => { const b = e.target.closest('[data-rh]'); if (!b && e.target !== el) return; const a = b?.dataset.rh || 'close';
    if (a === 'keep') { mutate(() => {
      for (const [id,ms] of takes.returns) {
        const s = S(id); s.returnTakes = [...(s.returnTakes || []),Math.round(median(ms)/1000)].slice(-5);
      }
      for (const id of order) { const s = S(id); s.takes = [...(s.takes || []), Math.round(takes.get(id) / 1000)].slice(-5); } }); toast(`Times kept for ${order.length} slide${order.length === 1 ? '' : 's'}`); }
    if (a === 'handout') { openHandout(run); return; }
    el.classList.remove('on'); };
}
function rehearse(startId) { present(startId || firstSlide(), { rehearse: true }); }

/* ---- the handout: the talk as it was given, in the order it was given */
async function openHandout(run, opt = {}) {
  const w = window.open('', '_blank'); if (!w) { toast('The browser blocked the new tab: allow pop-ups for this page'); return; }
  if (hasPlots(deck)) { w.document.write('<p style="font:18px system-ui;padding:40px;color:#475569">Drawing the plots…</p>'); await drawAllStills(() => handoutHTML(run, opt)); }
  w.document.open(); w.document.write(stillsInside(handoutHTML(run, opt))); w.document.close();
}
function wholeDeckRun() { return { whole: true, at: Date.now(), visits: (A || reA()).T.filter(s => !s.hidden).map(s => ({ id: s.id, ms: slideT(s) * 1000 })) }; }

/* Mutually exclusive branches compete for the shortest/longest suffix.
   Returning choices at a questions hub can each be taken once before leaving. */
function routeBounds() {
  const seen = new Set([PR.id, ...(PR.run?.visits || []).map(v => v.id)]);
  const suffix = new Map();
  for (let i = A.T.length - 1; i >= 0; i--) {
    const s = A.T[i], next = suffix.get(s.next) || [0, 0];
    let [lo, hi] = next, optional = 0;
    for (const d of pathsOut(s)) {
      if (seen.has(d.to)) continue;
      const q = A.quest.get(d.to);
      if (q?.from === s && q.rejoin === s && s.template === 'questions') {
        optional += sumT(q.steps) + returnTime(s);
        continue;
      }
      const tail = q ? (q.rejoin ? suffix.get(q.rejoin.id) : [0, 0]) : suffix.get(d.to);
      if (!tail) continue;
      const cost = q ? sumT(q.steps) : 0;
      lo = Math.min(lo, cost + tail[0]);
      hi = Math.max(hi, cost + tail[1]);
    }
    const duration = s.id === PR.id || s.hidden ? 0 : slideT(s);
    suffix.set(s.id, [duration + lo, duration + hi + optional]);
  }
  const q = A.quest.get(PR.id);
  if (!q) return suffix.get(PR.id) || [0, 0];
  const rest = sumT(q.steps.slice(q.step + 1));
  const hub = q.rejoin === q.from && q.from.template === 'questions';
  const tail = suffix.get(q.rejoin?.id) || [0, 0];
  return tail.map(t => t + rest + (hub ? returnTime(q.from) - slideT(q.from) : 0));
}
