/* ------------------------------------------------------------------ the deck model
   Scenes form a graph. Each scene has one `next` (where Continue goes) and any number of
   `detours` (side quests). The TRUNK is the chain from the start scene along `next`. A scene off
   the trunk is in a side quest; following `next` from it should come back to the trunk further
   on than where the quest left, so the talk resumes without backtracking.
   A side quest is one of two kinds (detour.kind):
   - a STUB: extra slides (graphs, data, the detail behind a point) that come back to the very next
     slide on the main path. Its last scene's Continue follows the main path automatically.
   - a DETAIL PATH: the in-depth version of the next few slides. Taking it skips them: it rejoins
     the main path further on, so you pick the brief way or the detailed way, never both. */
let deck, st = { view: 'map', sel: null, edSel: null, mt: { x: 330, y: 260, k: .75 }, ez: { k: 1, x: 0, y: 0 } };
const undoStack = [];
const S = id => deck.scenes.find(s => s.id === id);
function trunk() { const out = [], seen = new Set(); let s = S(deck.start); while (s && !seen.has(s.id)) { out.push(s); seen.add(s.id); s = S(s.next); } return out; }
function analyse() {
  const T = trunk(), tIdx = new Map(T.map((s, i) => [s.id, i])), quest = new Map(), issues = new Map();
  let qi = 0; const qCount = new Map();
  for (const b of T) for (const d of pathsOut(b)) {
    if (tIdx.has(d.to)) { if (!d.route && tIdx.get(d.to) <= tIdx.get(b.id)) (issues.get(b.id) || issues.set(b.id, []).get(b.id)).push(`Detour “${d.label}” jumps back to scene ${tIdx.get(d.to) + 1}: the talk would backtrack.`); continue; }
    const steps = [], seen = new Set(); let s = S(d.to);
    while (s && !tIdx.has(s.id) && !seen.has(s.id)) { steps.push(s); seen.add(s.id); s = S(s.next); }
    const rejoin = s && tIdx.has(s.id) ? s : null, color = QCOL[qi++ % QCOL.length], bi = tIdx.get(b.id), ri = rejoin ? tIdx.get(rejoin.id) : -1;
    /* a detail path that runs to the end of the talk replaces everything after its start */
    const kind = d.kind || (ri > bi + 1 ? 'alt' : 'stub'), toEnd = !s && kind === 'alt' && bi < T.length - 1, skipped = toEnd ? T.slice(bi + 1) : kind === 'alt' && ri > bi + 1 ? T.slice(bi + 1, ri) : [];
    const qn = qCount.get(b.id) || 0; qCount.set(b.id, qn + 1);
    const info = { from: b, detour: d, steps, rejoin, color, kind, skipped, qn, route: !!d.route, name: d.label || steps[0]?.c.title || 'Side quest' };
    steps.forEach((x, i) => { if (!quest.has(x.id)) quest.set(x.id, { ...info, step: i }); });
    const msg = d.route ? (!rejoin && s ? 'loops back on itself and never rejoins the trunk.' : null) : !rejoin ? (s ? 'loops back on itself and never rejoins the trunk.' : toEnd || kind === 'stub' && !b.next ? null : 'ends without rejoining the trunk.') : tIdx.get(rejoin.id) < tIdx.get(b.id) ? `rejoins at scene ${tIdx.get(rejoin.id) + 1}, before it started: the talk would backtrack.` : tIdx.get(rejoin.id) === tIdx.get(b.id) ? (b.template === 'questions' ? null : 'returns to where it started, so that scene is shown twice.') : null;
    if (msg) for (const x of [b, ...steps]) (issues.get(x.id) || issues.set(x.id, []).get(x.id)).push(`Side quest “${info.name}” ${msg}`);
  }
  /* a slide on one path can choose again: those slides hang off the same main-path slide */
  for (const [id, q] of quest) for (const d of routeBranches(S(id))) {
    if (tIdx.has(d.to) || quest.has(d.to)) continue;
    const steps = []; let s = S(d.to); while (s && !tIdx.has(s.id) && !quest.has(s.id) && !steps.includes(s)) { steps.push(s); s = S(s.next); }
    const rejoin = s && tIdx.has(s.id) ? s : quest.get(s?.id)?.rejoin || null;
    steps.forEach((x, step) => quest.set(x.id, { ...q, detour: d, steps, rejoin, color: QCOL[qi % QCOL.length], route: true, nested: true, name: d.label, step })); qi++;
  }
  for (const v of quest.values()) v.many = qCount.get(v.from.id) > 1;
  return { T, tIdx, quest, issues };
}
let A = null; const reA = () => { VAL.index = null; A = analyse(); return A; };
/* How a side quest reads in lists and banners: "2 scenes · back at Power architecture" or
   "3 scenes · instead of 4 Power architecture". */
const kindName = q => q?.route ? 'Path' : q?.kind === 'alt' ? 'Detail path' : 'Side quest';
function questNote(q) {
  const n = `${q.steps.length} scene${q.steps.length === 1 ? '' : 's'}`;
  if (q.kind === 'alt' && q.skipped.length) return `${n} · instead of ${q.skipped.map(x => `${slideNum(x)} ${sceneName(x)}`).join(', ')}${q.rejoin ? '' : ', then the end'}`;
  return `${n} · ${q.rejoin ? 'back at ' + sceneName(q.rejoin) : 'then the end'}`;
}
/* The last scene of the side quest a detour starts (null if the detour goes straight to the trunk). */
function questLast(d, tset) { let s = S(d.to), last = null; const seen = new Set(); while (s && !tset.has(s.id) && !seen.has(s.id)) { seen.add(s.id); last = s; s = S(s.next); } return last; }
/* A stub always comes back to the next slide on the main path, even after scenes are added,
   moved or deleted around it. */
function syncStubs() {
  if (!deck) return; const T = trunk(), tset = new Set(T.map(x => x.id));
  /* a stub off a questions hub comes back to the hub, so the next question (or Carry on) can be chosen there */
  for (const b of T) for (const d of b.detours) { if (d.kind !== 'stub') continue; const last = questLast(d, tset), to = b.template === 'questions' ? b.id : b.next; if (last && last.next !== to) last.next = to; }
}
const sceneName = s => s ? (fillText(s.c.title) || TEMPLATES.find(t => t[0] === s.template)?.[1] || 'Scene') : '—';
function blankScene(template = 'bullets', c = {}) {
  return { id: uid('s'), template, key: false, x: 0, y: 0, transition: 'auto', next: null, detours: [], showChoices: false,
    c: { kicker: '', title: '', sub: '', body: '', stat: '', statLabel: '', quote: '', cite: '', leftTitle: '', left: '', rightTitle: '', right: '', notes: '', diagram: { boxes: [], links: [] }, images: [], signal: { source: 'bytes', proto: 'i2c', text: '0x48 W 0x01 0xA5\n0x48 R 0x3C 0x9A', rate: '100k', marks: [] },
    proto: { schema: PB_SAMPLE_SCHEMA, type: 'Reading', format: 'hex', text: PB_SAMPLE_DATA, marks: [] }, doc: { marks: [] }, chart: { type: 'line', data: 'Month,Plan,Actual\nJan,10,8\nFeb,20,17\nMar,30,31\nApr,40,38\nMay,50,55\nJun,60,63', x: '', y: '', unit: '', zero: true }, ...c } };
}

