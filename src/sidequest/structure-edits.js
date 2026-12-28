/* ------------------------------------------------------------------ structure edits */
/* Put scene n straight after s on s's path, making room on the map. */
function insertAfter(s, n) { keepTidy(() => placeAfter(s, n)); }
function placeAfter(s, n) {
  const a = reA(), si = a.tIdx.get(s.id);
  /* which main-path scene each card hangs off: itself, the scene a stub leaves from, or the first scene a detail path replaces */
  const owner = x => a.tIdx.has(x.id) ? a.tIdx.get(x.id) : a.quest.has(x.id) ? a.tIdx.get(a.quest.get(x.id).from.id) + (a.quest.get(x.id).kind === 'alt' ? 1 : 0) : null;
  const shift = si !== undefined ? deck.scenes.filter(x => { const o = owner(x); return o !== null && o > si; }) : deck.scenes.filter(x => x.x >= s.x + 329 && Math.abs(x.y - s.y) < 60);
  /* chosen slides that came back to the old next slide now come back to this one, as stubs do */
  if (s.route && s.next && !Object.values(s.route.to).includes(s.next)) for (const d of routeBranches(s)) { const last = questLast(d, new Set(a.T.map(x => x.id))); if (last?.next === s.next) last.next = n.id; }
  n.next = s.next; s.next = n.id; n.x = s.x + 330; n.y = s.y;
  for (const x of shift) x.x += 330;
  deck.scenes.push(n); st.sel = n.id;
}
function addAfter(id) {
  const s = S(id); if (!s) return;
  mutate(() => {
    const tpl = ['diagram', 'diagram-notes'].includes(s.template) ? s.template : 'bullets';
    insertAfter(s, blankScene(tpl, { title: 'New slide', diagram: JSON.parse(JSON.stringify(s.c.diagram)) }));
  });
}
function dupScene(s) { mutate(() => { const n = JSON.parse(JSON.stringify(s)); n.id = uid('s'); n.detours = []; delete n.route; n.key = false; insertAfter(s, n); }); }
function questSpot(s, x, w = CW) {
  const free = y => !deck.scenes.some(o => o.x < x + w + 30 && o.x + CW > x - 30 && o.y < y + CH + 70 && o.y + CH > y - 50);
  for (const dy of [250, -250, 500, -500, 750, -750, 1000]) if (free(s.y + dy)) return s.y + dy;
  return s.y + 1250;
}
function addQuest(fromId, anchorBox, kind = 'stub', o = {}) {
  const s = S(fromId); reA();
  const q = A.quest.get(s.id), inT = A.tIdx.has(s.id), bi = A.tIdx.get(s.id);
  if (kind === 'alt' && (!inT || !A.T[bi + 2])) { toast(inT ? 'A detail path replaces slides on the main path: it needs at least two slides after this one' : 'Detail paths start from the main path'); kind = 'stub'; }
  let rejoin = kind === 'alt' ? A.T[bi + 2].id : inT ? (s.template === 'questions' ? s.id : s.next) : q?.rejoin?.id || null;
  let n;
  mutate(() => keepTidy(() => {
    const title = o.sketch ? '' : anchorBox ? anchorBox.label : kind === 'alt' ? 'In depth' : 'Going deeper';
    n = blankScene(o.tpl || (anchorBox ? 'diagram' : 'bullets'), { kicker: kind === 'alt' ? 'In depth' : 'Side quest', title, body: o.sketch ? '' : kind === 'alt' ? 'The full story, step by step\nThe numbers behind it\nWhat we decided and why' : 'The detail behind the headline\nWhat we measured\nWhat it means', notes: kind === 'alt' ? 'Take this path when there is time for the detail; it covers what the next slides say briefly.' : 'Take this if someone asks for the detail.' });
    if (anchorBox) n.c.diagram = { boxes: [{ ...anchorBox, id: anchorBox.id, x: 560, y: 300, w: 480, h: 220, sub: anchorBox.sub || '' }], links: [] };
    n.next = rejoin; n.x = kind === 'alt' && S(s.next) ? S(s.next).x + 20 : s.x + 40; n.y = questSpot(s, n.x);
    s.detours.push({ id: uid('d'), to: n.id, label: o.sketch || o.stay ? '' : title, anchor: anchorBox?.id || null, kind: inT ? kind : 'stub' });
    deck.scenes.push(n); st.sel = o.stay ? s.id : n.id;
  }));
  toast(kind === 'alt' ? `Detail path added: instead of ${sceneName(S(s.next))}, it rejoins at ${sceneName(S(rejoin))}` : `Side quest added: it comes back to ${rejoin ? sceneName(S(rejoin)) : 'the end'}${o.sketch ? '. Link it to a box later in the inspector' : ''}`);
  return n;
}
/* Deleting a slide keeps the paths around it whole: whatever led to it now leads on to what came
   after it. A side quest's choice (its card on a questions hub, its tab or badge) follows it to its
   next slide, and goes when it was the side quest's only slide. Side quests that branch off it move
   to the slide before it, or go too with withQuests. */
function deleteScene(id, o = {}) {
  const s = S(id); if (!s) return;
  if (deck.start === id && !s.next) { toast('A presentation needs at least one slide'); return; }
  const a = reA(), ownQuests = o.withQuests ? pathsOut(s).map(d => a.quest.get(d.to)).filter(q => q && q.from === s) : [];
  const gone = new Set([id, ...ownQuests.flatMap(q => q.steps.map(x => x.id))]);
  const nextOf = x => { let n = x.next; while (n && gone.has(n)) n = S(n)?.next; return n || null; };
  const inQuest = n => n && !a.tIdx.has(n) && !gone.has(n);
  let cards = 0; const after = nextOf(s), kept = o.withQuests ? null : rehangQuests(s, a);
  mutate(() => keepTidy(() => {
    kept?.move();
    for (const x of deck.scenes) {
      if (gone.has(x.id)) continue;
      if (gone.has(x.next)) x.next = nextOf(x);
      x.detours = x.detours.flatMap(d => { if (!gone.has(d.to)) return [d]; const n = nextOf(S(d.to)); if (inQuest(n)) return [{ ...d, to: n }]; cards++; return []; });
    }
    dropRoutes(gone, to => { const n = nextOf(S(to)); return inQuest(n) ? n : null; });
    if (gone.has(deck.start)) deck.start = nextOf(s);
    deck.scenes = deck.scenes.filter(x => !gone.has(x.id)); st.sel = after || deck.start; st.edSel = null;
  }));
  const n = gone.size;
  toastAct(`Deleted ${n > 1 ? `${n} slides` : `“${sceneName(s)}”`}${cards ? ` and its choice${cards > 1 ? 's' : ''} on the slide${cards > 1 ? 's' : ''} it branched from` : ''}${kept ? `. Its side quest${kept.n > 1 ? 's' : ''} now leave${kept.n > 1 ? '' : 's'} from “${sceneName(kept.host)}”` : ''}`, 'Undo', undoThis());
}
/* Delete a whole side quest: all its slides, and its choice where it starts. */
function deleteQuest(q) {
  const ids = new Set(q.steps.map(x => x.id));
  mutate(() => keepTidy(() => {
    q.from.detours = q.from.detours.filter(d => d !== q.detour && !ids.has(d.to));
    for (const x of deck.scenes) if (!ids.has(x.id)) x.detours = x.detours.filter(d => !ids.has(d.to));
    dropRoutes(ids);
    deck.scenes = deck.scenes.filter(x => !ids.has(x.id)); st.sel = q.from.id; st.edSel = null;
  }));
  toast(`Deleted the side quest “${q.name}” (${ids.size} slide${ids.size > 1 ? 's' : ''}) and its choice. Ctrl+Z brings it back`);
}
/* The right-click menu for a slide, from the Journey list (and shared by anything else that lists slides). */
function sceneMenuItems(s, opt = {}) {
  const a = reA(), q = a.quest.get(s.id), own = pathsOut(s).map(d => a.quest.get(d.to)).filter(x => x && x.from === s), ownN = own.reduce((t, x) => t + x.steps.length, 0);
  return [{ h: `${slideNum(s)} · ${sceneName(s)}` }, { label: 'Open', d: 'click', fn: () => { st.sel = s.id; st.edSel = null; st.view = 'scene'; render(); } },
    { label: 'Rename', d: 'double-click', fn: () => opt.rename ? opt.rename() : renameScene(s) }, { label: '▶ Present from here', fn: () => present(s.id) }, { sep: true }, { label: 'New slide after', fn: () => addAfter(s.id) }, { label: 'Duplicate', d: 'Ctrl+D', fn: () => dupScene(s) }, hideItem(s), ...stepItems(s), { sep: true },
    { label: q && q.steps.length === 1 && q.step === 0 ? 'Delete this slide and its choice' : 'Delete this slide', d: 'Del', fn: () => deleteScene(s.id) },
    ...(q && q.steps.length > 1 ? [{ label: `Delete the whole side quest (${q.steps.length} slides)`, fn: () => deleteQuest(q) }] : []),
    ...(own.length ? [{ label: `Delete it with its side quest${own.length > 1 ? 's' : ''} (${ownN + 1} slides)`, fn: () => deleteScene(s.id, { withQuests: true }) }] : [])];
}

function setQuestKind(s, d, kind, rejoinId) {
  const T = A.T, bi = A.tIdx.get(s.id), last = questLast(d, new Set(T.map(x => x.id)));
  if (!last) return;
  if (kind === 'alt' && !rejoinId && !T[bi + 2]) { toast('A detail path needs at least two slides after this one on the main path'); render(); return; }
  mutate(() => { d.kind = kind; if (kind === 'alt') last.next = rejoinId || (last.next && A.tIdx.get(last.next) > bi + 1 ? last.next : T[bi + 2].id); });
  autoLayout(); changed();
}
