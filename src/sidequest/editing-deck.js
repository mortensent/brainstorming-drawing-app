/* ------------------------------------------------------------------ editing: deck, outline, inspector */
function mutate(fn) { undoStack.push(JSON.stringify(deck)); if (undoStack.length > 120) undoStack.shift(); fn(); changed(); }
let saveT, dirty = false;
function flushDeck() {
  clearTimeout(saveT); saveT = null;
  if (!dirty || VIEWER || AUDIENCE || !deck || deck.demo) return true;
  dirty = !LIB.save(deck);
  return !dirty;
}
async function retryDeck() {
  for (const id of fileIds(deck)) if (FILES.pending.has(id)) await FILES.store(id,FILES.mem.get(id));
  dirty = true; flushDeck();
}
function changed(soft) {
  if (deck.demo && !VIEWER && !AUDIENCE) forkDemo();
  syncStubs(); reA(); if (!soft) render(); clearTimeout(saveT);
  dirty = !VIEWER && !AUDIENCE;
  saveT = setTimeout(() => { flushDeck(); bc?.postMessage({ t:'deck', deck }); }, 250);
}
function undo() {
  if (!undoStack.length) return; deck = JSON.parse(undoStack.pop());
  /* undoing the first edit of an example stays in your copy */
  if (deck.demo && forked?.demo === deck.demo) { delete deck.demo; Object.assign(deck, { id: forked.id, title: forked.title, from: forked.demo }); }
  changed();
}
function render() {
  reA();
  $('#deck-title').value = deck.title;
  $$('#viewseg button').forEach(b => b.classList.toggle('on', b.dataset.view === st.view));
  $('#map').classList.toggle('on', st.view === 'map'); $('#scene').classList.toggle('on', st.view === 'scene');
  $('#dock').style.display = st.view === 'map' ? '' : 'none';
  $('#edtools').style.display = st.view === 'scene' ? '' : 'none';
  syncShell(); renderOutline();
  if (st.view === 'map') renderMap(); else renderEditor();
  placeAroundSlide();
  renderInspector();
  audienceFollow();
}
const stripThumb = s => st.view === 'scene' && $('#app').classList.contains('strip-on') ? `<span class="th"><span>${thumbHTML(s, '', '')}</span></span>` : '';
function renderOutline() {
  if (st.view === 'map') { $('#outline').innerHTML = ''; return; }
  const T = A.T, B = budgetS(), tt = trunkTime(); let h = T.length ? `<div class="oltime" title="The main path${B ? ', against the time for the talk' : ''}">⏱ Main path <b>${fmtM(tt)}</b>${B ? ` of ${fmtM(B)}${tt > B ? ' <b class="over">over</b>' : ''}` : ''}</div>` : '';
  const tm = s => { const x = secs(s); return `<span class="tm${x.src === 'guess' ? ' g' : ''}" title="${x.src === 'plan' ? 'Set by hand' : x.src === 'take' ? 'From rehearsals' : 'A guess: rehearse to measure it'}">${fmtM(x.v)}</span>`; };
  const tools = VIEWER ? '' : ROW_TOOLS;
  const mainRow = (s, i) => `<div class="oli${st.sel === s.id ? ' sel' : ''}${s.hidden ? ' hid' : ''}" data-go="${s.id}">${stripThumb(s)}${tools}<span class="num">${slideNum(s)}</span><span class="t">${esc(sceneName(s))}</span>${s.key ? '<span class="star">★</span>' : ''}${tm(s)}</div>`;
  const questRow = (q, x, j) => `<div class="oli q${st.sel === x.id ? ' sel' : ''}${x.hidden ? ' hid' : ''}" data-go="${x.id}" style="--qc:${q.color}">${stripThumb(x)}${tools}<span class="t">${j === 0 ? '<b>' + esc(q.name) + '</b> · ' : ''}${esc(sceneName(x))}</span>${j === 0 ? `<span class="tm qc" title="${esc(kindName(q))}: what taking it adds to the talk">${fmtM(questCost(q).add, true)}</span>` : ''}${j === q.steps.length - 1 ? `<span class="rj">↩ ${q.rejoin ? trunkNo(q.rejoin.id) : 'end'}</span>` : ''}</div>`;
  const questRows = (s, list) => list.map(q => q.steps.map((x, j) => A.quest.get(x.id).from === s ? questRow(q, x, j) : '').join('')).join('');
  const forks = stripForks();
  for (let i = 0, end = 0, open = null; i < T.length; i++) {
    const s = T[i], fork = open ? null : forks.get(i), quests = questsFrom(s);
    h += mainRow(s, i) + questRows(s, quests.filter(q => !fork?.paths.includes(q)));
    if (fork) { open = fork; end = i + fork.n; h += `<div class="fork" style="--fm:${fork.share}%"><div class="fmain">`; }
    else if (open && i === end) { h += (open.short === 'main' ? forkNote(open) : '') + '</div><div class="falt">' + questRows(open.from, open.paths) + (open.short === 'alt' ? forkNote(open) : '') + '</div></div>'; open = null; }
  }
  const stray = deck.scenes.filter(s => !A.tIdx.has(s.id) && !A.quest.has(s.id));
  for (const [head, list] of [['Hidden slides', stray.filter(s => s.hidden)], ['Not reachable yet', stray.filter(s => !s.hidden)]])
    if (list.length) h += `<div class="hint" style="padding:8px 10px 0">${head}</div>` + list.map(s => `<div class="oli q${st.sel === s.id ? ' sel' : ''}${s.hidden ? ' hid' : ''}" data-go="${s.id}" style="--qc:var(--faint)">${stripThumb(s)}<span class="t">${esc(sceneName(s))}</span></div>`).join('');
  const host = $('#outline'), was = host.dataset.sel; host.innerHTML = h; host.dataset.sel = st.sel || '';
  if (was !== host.dataset.sel) host.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
}
const opts = (cur, list, none = '— none —') => `<option value="">${none}</option>` + list.map(s => `<option value="${s.id}"${cur === s.id ? ' selected' : ''}>${esc(slideNum(s) + ' · ' + sceneName(s))}</option>`).join('');
const segH = (act, cur, list) => `<div class="seg">${list.map(([v, l]) => `<button data-act="${act}" data-v="${v}" class="${cur === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
const tplMini = t => `<div class="mini">${(TEMPLATES.find(x => x[0] === t)?.[2] || []).map(([x, y, w, h]) => `<i style="left:${x}%;top:${y}%;width:${w}%;height:${h}%"></i>`).join('')}</div>`;
function sceneSettings(s) {
  const q = A.quest.get(s.id), issues = A.issues.get(s.id) || [], others = deck.scenes.filter(x => x.id !== s.id);
  const anchors = s.c.diagram.boxes.filter(b => !['bar', 'term'].includes(b.shape));
  return `<div class="sec"><h4>${A.tIdx.has(s.id) ? `Trunk scene ${s.hidden ? '· hidden' : trunkNo(s.id)}` : q ? `<span><span class="sw" style="background:${q.color}"></span> ${kindName(q)} · ${esc(q.name)}</span>` : s.hidden ? 'Trunk scene · hidden' : 'Unreachable scene'}<small>${slideNum(s)}</small></h4>
    ${q?.route ? `<div class="ok">Shown when <b>${esc(q.name)}</b> is chosen${q.nested ? '' : ` on <b>${esc(sceneName(q.from))}</b>`}. ${q.rejoin ? `It carries on to <b>${trunkNo(q.rejoin.id)} · ${esc(sceneName(q.rejoin))}</b>.` : 'The talk ends there.'}</div>` : q ? `<div class="${q.rejoin || q.kind === 'stub' && !q.from.next || q.kind === 'alt' && q.skipped.length ? 'ok' : 'warn'}">${q.rejoin ? `${q.kind === 'alt' ? 'Detail path' : 'Stub'} from <b>${esc(sceneName(q.from))}</b>, step ${q.step + 1} of ${q.steps.length}. ${q.kind === 'alt' ? `It replaces <b>${q.skipped.map(x => esc(slideNum(x) + ' ' + sceneName(x))).join(', ')}</b> and rejoins` : 'It comes back'} at <b>${trunkNo(q.rejoin.id)} · ${esc(sceneName(q.rejoin))}</b>.` : q.kind === 'stub' && !q.from.next ? `Stub from <b>${esc(sceneName(q.from))}</b>, step ${q.step + 1} of ${q.steps.length}: extra slides after the last scene, so the talk ends after it.` : q.kind === 'alt' && q.skipped.length ? `Detail path from <b>${esc(sceneName(q.from))}</b>, step ${q.step + 1} of ${q.steps.length}. It replaces the rest of the talk and ends there.` : 'This side quest does not come back to the trunk yet: set the last scene’s Continue to a trunk scene.'}</div>` : ''}
    ${issues.map(m => `<div class="warn">⚠ ${esc(m)}</div>`).join('')}
    <label class="fld"><span>Title</span><input data-f="title" value="${esc(s.c.title)}"></label>
    <div class="fld"><span>Template</span><div class="tpls">${TEMPLATES.map(([k, l]) => `<button class="tpl${s.template === k ? ' on' : ''}" data-act="tpl" data-v="${k}">${tplMini(k)}${l}</button>`).join('')}</div></div>
    <label class="chk"><input type="checkbox" data-f="key"${s.key ? ' checked' : ''}> ★ Key point: on the agenda and in fast travel</label>
    ${['diagram', 'diagram-notes'].includes(s.template) ? puzzleSettings(s) : ''}
    ${(() => { const x = secs(s), g = { ...s, time: 0 }, gx = secs(g); return `<label class="fld"><span>Time on this slide <small class="autok">${x.src === 'plan' ? 'set by hand' : x.src === 'take' ? 'from rehearsals' : 'a guess'}</small></span><input data-f="time" value="${s.time ? fmtM(s.time) : ''}" placeholder="${fmtM(gx.v)}${gx.src === 'guess' ? ' (a guess)' : ' (rehearsed)'}"></label>
      <p class="hint" style="margin-top:4px">${s.takes?.length ? `Rehearsed: ${s.takes.map(t => fmtM(t)).join(', ')} · middle ${fmtM(median(s.takes))}. <a href="#" data-act="takes-clear1">Forget</a>` : 'Not rehearsed yet. Type a time (1:30, 90s, 2m) or rehearse to measure it.'}</p>`; })()}
    <div class="fld"><span>Transition into this scene${(() => { const m = moveInto(s); return m ? `<small class="autok">plays as ${esc(TR_NAME[pickTransition(m.from, s, m.how, m.det).kind] || '')}</small>` : ''; })()}</span>${segH('trans', s.transition || 'auto', TRANS)}</div>
    <div class="btns" style="margin-top:6px"><button class="btn sm" data-act="prev-into">▶ Preview</button>${s.next ? '<button class="btn sm" data-act="prev-next">▶ Preview the next step</button>' : ''}</div>
    <p class="hint">Choosing a transition plays it. Auto morphs boxes shared with the scene before, steps out to the map when a side quest starts or ends (deck settings), zooms into the box a side quest explains, and otherwise slides the way the map runs.</p></div>
    <div class="sec"><h4>Paths from here</h4>
    <label class="fld" style="margin-top:0"><span>Continue (→)</span><select data-f="next">${opts(s.next, others, '— end of talk —')}</select></label>
    <div class="btns" style="margin-top:6px"><button class="btn sm" data-act="add-next" title="A new scene straight after this one">＋ Next scene${q ? ' in this side quest' : A.tIdx.has(s.id) ? ' on the main path' : ''}</button>${q ? `<button class="btn sm" data-act="add-main" title="A new main-path scene after ${esc(sceneName(q.from))}">＋ Main-path scene after ${slideNum(q.from)}</button>` : ''}</div>
    ${s.detours.map((d, i) => detourRow(s, d, i, anchors, others)).join('')}
    <div class="btns"><button class="btn sm" data-act="add-quest" title="Extra slides that come back to the next slide">＋ Stub: extra slides</button><button class="btn sm" data-act="add-alt" title="An in-depth version of the next slides: take it or the main path, not both">＋ Detail path</button><button class="btn sm" data-act="add-detour">＋ Jump to a scene</button></div>
    <p class="hint">${s.detours.length ? (deck.signposts === 'off' ? 'Signposts are off for this presentation (deck settings). ' : 'On the slide, a side quest from a box glows on that box with its number; the others are numbered tabs at the edge. ') + `Presenting: right-click takes it${s.detours.length > 1 ? ', or picks from a numbered list' : ''}. ` : ''}A <b>stub</b> is extra slides (graphs, data, the detail behind a point) that come back to the next slide; skip it and nobody misses it. A <b>detail path</b> is the in-depth version of the next slides: take it and those are skipped.</p></div>`;
}
/* One side quest in the inspector: its name, where it goes, its kind, where it comes back, and
   whether it starts from the whole slide or zooms out of one box. */
function detourRow(s, d, i, anchors, others) {
  const qi = A.quest.get(d.to), bi = A.tIdx.get(s.id), T = A.T;
  const kind = qi && bi !== undefined ? `<select data-f="dkind" data-i="${i}" class="full" title="What kind of side quest"><option value="stub"${qi.kind !== 'alt' ? ' selected' : ''}>Stub · extra slides, then back to the next slide</option><option value="alt"${qi.kind === 'alt' ? ' selected' : ''}${T.length > bi + 2 ? '' : ' disabled'}>Detail path · instead of the next slides</option></select>` : '';
  const rej = qi?.kind === 'alt' && bi !== undefined ? `<select data-f="drejoin" data-i="${i}" class="full" title="Where it rejoins the main path">${T.slice(bi + 2).map(t => `<option value="${t.id}"${qi.rejoin?.id === t.id ? ' selected' : ''}>Rejoins at ${trunkNo(t.id)} · ${esc(sceneName(t))} (skips ${T.slice(bi + 1, A.tIdx.get(t.id)).map(x => slideNum(x)).join(', ')})</option>`).join('')}</select>` : '';
  const own = hubOwn(s, d), tt = S(d.to);
  return `<div class="dt"><span class="n" style="background:${qi?.color || '#94a3b8'}">${i + 1}</span><input data-f="dname" data-i="${i}" value="${esc(own ? d.label || tt.c.title : d.label)}" placeholder="${own ? 'Title of its first slide' : 'Label'}" title="${own ? 'This is the title of the side quest’s first slide' : 'Label shown for this path'}"><button class="x" data-act="ddel" data-i="${i}" title="Remove detour">✕</button>${own ? `<input class="full" data-f="dsub" data-i="${i}" value="${esc(tt.c.sub || '')}" placeholder="Subtitle (shown on its slide and its card)">` : ''}<select data-f="dto" data-i="${i}" title="Goes to">${opts(d.to, others, '— choose —')}</select>${kind}${rej}<select data-f="danchor" data-i="${i}" title="Where it starts on this slide" class="full"><option value="">Starts from the whole slide (a tab at the edge)</option>${anchors.map(b => `<option value="${b.id}"${d.anchor === b.id ? ' selected' : ''}>Starts from the box “${esc(b.label)}” (zooms into it)</option>`).join('')}</select><div class="dmv"><button class="btn sm" data-act="prev-detour" data-i="${i}" title="Preview taking it">▶ Preview</button><span style="flex:1"></span><button class="btn sm" data-act="dmup" data-i="${i}" title="Move up (earlier number)"${i ? '' : ' disabled'}>↑</button><button class="btn sm" data-act="ddown" data-i="${i}" title="Move down (later number)"${i < s.detours.length - 1 ? '' : ' disabled'}>↓</button><button class="btn sm" data-act="dopen" data-i="${i}" title="Open its first slide">Open</button></div></div>`;
}
function renderInspector() {
  const s = S(st.sel); let h = '';
  if (st.view === 'map' || !s) {
    if (!s) { h = `<div class="sec"><h4>${esc(deck.title)}</h4><p class="hint" style="margin-top:0">${A.T.length} trunk scenes, ${A.quest.size} side-quest scenes, ${deck.scenes.filter(x => x.key).length} key points.</p>
      <div class="fld"><span>Slide theme</span>${segH('theme', deck.theme, THEMES)}</div>
      <div class="fld"><span>Layout</span>${segH('density', deck.density || 'normal', DENSITIES)}</div>
      <p class="hint">Dense fits more on a slide; Sparse gives a point room to breathe. Right-click a slide to set its own. Logo, brand colours, footer and the company template are in the Theme menu.</p></div>
      <div class="sec"><h4>Presenting</h4>
      <div class="fld" style="margin-top:0"><span>Side-quest signposts on slides</span>${segH('signposts', deck.signposts, [['badges', 'Badges'], ['subtle', 'Subtle'], ['off', 'Off']])}</div>
      <p class="hint">Badges: the box a side quest explains glows with its number, and the others show as numbered tabs at the edge. Subtle: numbers only.</p>
      <div class="fld"><span>Interactive diagrams</span>${segH('interactive', deck.interactive, [['off', 'Off'], ['key', 'Press I'], ['on', 'Always on']])}</div>
      <p class="hint">Exploring: point at or tap a box or connection to light up what it connects to and show its detail and signals.</p>
      <div class="fld"><span>The map in transitions</span>${segH('mapmoves', deck.mapmoves, [['off', 'Off'], ['quests', 'Side quests'], ['all', 'Every step']])}</div>
      <p class="hint">${deck.mapmoves === 'off' ? 'Scenes change without leaving the slide.' : deck.mapmoves === 'all' ? 'Every step rises to the map, follows the path and settles into the next scene. Stepping onto a side quest, its region lights up and its name is announced.' : 'Stepping onto a side quest rises to the map: its region lights up, its name is announced, and the path draws in. Coming back to the trunk says so. Steps along the trunk keep their own transitions.'} A scene’s own transition (not Auto) always wins.</p></div>
      ${timingSection()}
      <div class="sec"><h4>Map backdrop</h4>
      ${BG_GROUPS.map(([g, list]) => `<div class="bggroup">${g}</div><div class="bgtiles">${list.map(([v, l]) => `<button class="bgtile${bgStyle() === v ? ' on' : ''}" data-act="mapbg" data-v="${v}" style="--sw:${bgSwatch(v)}"><i></i>${l}</button>`).join('')}</div>`).join('')}
      <label class="chk"><input type="checkbox" data-deck-motion${deck.mapmotion === 'off' ? '' : ' checked'}> Small movements, such as boats, trains and drifting clouds</label>
      <div class="btns"><button class="btn sm${deck.mapbg === 'image' ? ' primary' : ''}" data-act="mapimg">${deck.mapimg ? 'Change image…' : 'Use your own image…'}</button>${deck.mapimg ? `${deck.mapbg !== 'image' ? '<button class="btn sm" data-act="mapbg" data-v="image">Show image</button>' : ''}<button class="btn sm danger" data-act="mapimg-del">Remove image</button>` : ''}</div>
      <p class="hint">One picture behind the whole map, here and when presenting, drawn from your scenes and paths. Side quests get a named region. The map fades out at its edges and panning stops there. Presenting, <kbd>G</kbd> pulls back to it.</p></div>
      <div class="sec"><h4>How it works</h4><ul class="hint" style="padding-left:18px;margin:0">
      <li>Sketch the talk on the map: point at a card and click its blue <b>+</b> for the next scene, or its amber <b>+</b> for a side quest (right-click it for a detail path). Name the new card and press <b>Tab</b> to add another, <b>Shift+Tab</b> for a side quest from it, <b>Esc</b> to take it back. Double-click a card to edit what you clicked; double-click its name to rename it.</li>
      <li>A <b>stub</b> is extra slides that come back to the next slide. A <b>detail path</b> is the in-depth version of the next slides, taken instead of them.</li>
      <li>Slides can hold pictures (double-click one to remove its background), interactive charts, and diagrams drawn in Linkboard (<b>✎ Edit in Linkboard</b>).</li>
      <li>In the scene editor, select a box and choose <b>Side quest from this box</b>: taking it zooms into that box.</li>
      <li>Presenting: <kbd>Space</kbd> or click continues; right-click takes the side quest (with more than one, pick by number); <kbd>1</kbd>–<kbd>9</kbd> take one directly; <kbd>←</kbd> back; <kbd>I</kbd> explore the diagram; <kbd>G</kbd> (or a pinch) pulls back to the map to fly anywhere; <kbd>/</kbd> search; <kbd>P</kbd> presenter view.</li>
      <li>Tablet: swipe to move on or back, long-press for side quests; pinch to zoom the map. Right-click or long-press a card or box for Copy, Paste and more.</li></ul></div>`; }
    else h = `<div class="sec" style="padding-bottom:12px"><div class="btns" style="margin-top:0"><button class="btn sm primary" data-act="present-here">▶ Present from here</button><button class="btn sm" data-act="edit">Edit scene</button><button class="btn sm" data-act="dup">Duplicate</button><button class="btn sm danger" data-act="del">Delete</button></div></div>` + sceneSettings(s);
  } else h = editorInspector(s);
  $('#insp').innerHTML = h + (s ? decisionInspector(s) : '');
  if(s&&st.view==='scene'&&st.edSel?.startsWith('b:'))slideBlock(s,st.edSel.slice(2));
  else if(s){slideScenarios(s);slideRoute(s);slideValues(s)}
  arrangeSlideDetails(s);
  renderBar();
}
function timingSection() {
  const T = A.T, tt = trunkTime(), B = budgetS(), qs = questsOnce(), all = tt + qs.reduce((t, q) => t + Math.max(0, questCost(q).add), 0);
  const src = deck.scenes.reduce((m, s) => (m[secs(s).src]++, m), { plan: 0, take: 0, guess: 0 }), r = lastRun();
  const bar = (v, c) => `<span class="tbar"><b style="width:${Math.min(100, v / Math.max(B || all, 1) * 100)}%;background:${c}"></b>${B ? '<u></u>' : ''}</span>`;
  return `<div class="sec"><h4>Timing <small>main path ${fmtM(tt)}</small></h4>
    <label class="fld" style="margin-top:0"><span>Time for the talk (minutes)</span><input data-deck="budget" type="number" min="0" step="1" value="${deck.budget || ''}" placeholder="No limit"></label>
    <div class="trow"><span>Main path</span>${bar(tt, tt > B && B ? '#ef4444' : '#6366f1')}<b>${fmtM(tt)}</b></div>
    ${qs.map(q => { const c = questCost(q); return `<div class="trow q" title="${esc(kindName(q))}: ${c.own}s of slides${q.kind === 'alt' ? ', instead of ' + sumT(q.skipped) + 's' : ''}"><span><i style="background:${q.color}"></i>${esc(q.name)}</span>${bar(Math.abs(c.add), q.color)}<b>${fmtM(c.add, true)}</b></div>`; }).join('')}
    ${qs.length ? `<div class="trow"><span>With every side quest</span>${bar(all, '#94a3b8')}<b>${fmtM(all)}</b></div>` : ''}
    ${B ? `<p class="hint">${tt > B ? `<b style="color:#ef4444">The main path alone is ${fmtM(tt - B)} over.</b>` : `${fmtM(B - tt)} to spare for side quests.`}</p>` : ''}
    <p class="hint">${src.take} slide${src.take === 1 ? '' : 's'} timed by rehearsal, ${src.plan} set by hand, ${src.guess} guessed from the kind of slide. A slide’s own time (its settings) wins over rehearsals.</p>
    <div class="btns"><button class="btn sm primary" data-act="rehearse">⏱ Rehearse</button>${src.take ? '<button class="btn sm" data-act="takes-clear">Forget rehearsals</button>' : ''}${r ? '<button class="btn sm" data-act="handout">Handout of the last run</button>' : ''}</div>
    <p class="hint">Rehearsing is presenting with a stopwatch: each slide is timed, <kbd>H</kbd> pauses, <kbd>Q</kbd> tracks Q&amp;A separately, and at the end you can keep the times. Presenting with a time set, the presenter view (<kbd>P</kbd>) says when you will finish and which side quests still fit.</p></div>`;
}
function viewSection(s, d) {
  const v = { mode: 'all', groups: [], tags: [], nodes: [], rest: 'fade', frame: 'focus', ...(s.c.lbView || {}) }, part = v.mode === 'part';
  const kids = new Set((d.nodes || []).map(n => n.parent).filter(Boolean)), groups = (d.nodes || []).filter(n => kids.has(n.id));
  const used = new Set((d.edges || []).map(e => e.tag).filter(Boolean)), tags = (d.tags || []).filter(t => used.has(t.id));
  const name = id => (d.nodes || []).find(n => n.id === id)?.name || '?';
  const F = part ? lbFocus(d, v) : null;
  return `<div class="sec"><h4>View of the drawing <small>${part ? `${F.size} of ${(d.nodes || []).length} boxes` : 'all of it'}</small></h4>
    ${segH('lbv-mode', v.mode, [['all', 'Whole drawing'], ['part', 'Part of it']])}
    ${part ? `${groups.length ? `<div class="fld"><span>Groups (with what is inside)</span><div class="vchips">${groups.map(g => `<button class="vchip${v.groups.includes(g.id) ? ' on' : ''}" data-act="lbv-group" data-v="${g.id}"><i style="background:${PAL[g.color] || PAL.slate}"></i>${esc(g.name)}</button>`).join('')}</div></div>` : ''}
      ${tags.length ? `<div class="fld"><span>Signals (with the boxes they join)</span><div class="vchips">${tags.map(t => `<button class="vchip${v.tags.includes(t.id) ? ' on' : ''}" data-act="lbv-tag" data-v="${t.id}"><i style="background:${PAL[t.color] || PAL.slate};border-radius:50%"></i>${esc(t.name)}</button>`).join('')}</div></div>` : ''}
      <div class="fld"><span>Boxes picked by hand</span><div class="vchips">${v.nodes.map(id => `<button class="vchip on" data-act="lbv-node" data-v="${id}">${esc(name(id))}<span class="x">✕</span></button>`).join('')}<button class="vchip${st.lbPick ? ' on' : ''}" data-act="lbv-pick">${st.lbPick ? '✓ Picking: click boxes on the slide' : '＋ Pick on the slide'}</button></div></div>
      <div class="fld"><span>The rest of the drawing</span>${segH('lbv-rest', v.rest, [['fade', 'Fade it'], ['hide', 'Hide it']])}</div>
      <div class="fld"><span>Framing</span>${segH('lbv-frame', v.frame, [['focus', 'Zoom to the part'], ['all', 'Keep it all in view']])}</div>
      ${F.size ? '' : '<p class="hint">Choose a group, a signal or some boxes to show.</p>'}` : ''}
    <div class="btns"><button class="btn sm" data-act="lbv-refresh">Refresh drawing</button><button class="btn sm" data-act="lbv-next">＋ Next slide: another view</button></div>
    <p class="hint">Show part of the drawing on this slide; another slide can show another part. Boxes keep their identity, so stepping between views of the same drawing morphs like a camera move, and every save in Linkboard updates every view.</p></div>`;
}
/* CAN payloads decoded with a .proto: schema, message type, length prefix and an optional ID map. */
function canPayloadFields(s, g, fld) {
  let types = []; try { types = g.pbSchema ? parseProto(g.pbSchema).messages : []; } catch (_) {}
  return `<div class="sub-h">Payload <small>decode with a .proto</small></div>
    ${fld('signal', 'pbSchema', 'Schema (.proto)', 'message MotorStatus { uint32 rpm = 1; … }', 100)}
    ${types.length ? `<label class="fld"><span>Message type</span><select data-dv="signal.pbType">${types.map(x => `<option${x === (g.pbType || types[0]) ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
    <label class="fld"><span>Payload</span><select data-dv="signal.pbLen"><option value="prefix"${(g.pbLen || 'prefix') === 'prefix' ? ' selected' : ''}>First byte is the message length</option><option value="whole"${g.pbLen === 'whole' ? ' selected' : ''}>The whole data field</option></select></label>
    ${fld('signal', 'pbMap', 'Type per ID (optional: without it, every CAN FD frame is decoded)', '0x18FF50E5 = MotorStatus', 44)}` : ''}
    <p class="hint">${g.pbSchema ? 'Each frame’s message shows in a row of its own; hover it for the fields. CAN FD lengths are fixed (12, 16, 20 … 64), so a length byte says where the message ends and the padding starts.' : '<button class="linkbtn" data-act="can-pb-example">Use an example schema</button> to see it work.'}</p>`;
}
function dvInspector(s) {
  const t = s.template, fld = (o, k, label, ph = '', ta) => `<label class="fld"><span>${label}</span>${ta ? `<textarea data-dv="${o}.${k}" spellcheck="false" placeholder="${esc(ph)}" style="min-height:${ta}px;font:12.5px/1.45 var(--mono);white-space:pre;overflow-x:auto">${esc(s.c[o]?.[k] || '')}</textarea>` : `<input data-dv="${o}.${k}" value="${esc(s.c[o]?.[k] || '')}" placeholder="${esc(ph)}">`}</label>`;
  const marks = (o, what, val) => `<div class="sub-h">Waypoints <small>buttons on the slide</small></div>${(s.c[o]?.marks || []).map((m, i) => `<div class="sigrow"><input data-dvmark-name="${o}" data-i="${i}" value="${esc(m.name)}"><input value="${esc(val(m))}" disabled><button class="x" data-act="dv-mark-del" data-v="${o}" data-i="${i}" title="Remove">✕</button></div>`).join('')}<div class="btns" style="margin-top:6px"><button class="btn sm" data-act="dv-mark-add" data-v="${o}">＋ Waypoint: ${what}</button></div>`;
  if (t === 'signal') { const g = s.c.signal || {}, cap = g.source === 'capture', d = DVD.get(s.id)?.data;
    return `<div class="sec"><h4>Signals</h4>${segH('dv-src', cap ? 'capture' : 'bytes', [['bytes', 'From bytes'], ['capture', 'Logic capture']])}
      ${cap ? `<div class="btns"><button class="btn sm primary" data-act="dv-file" data-v="signal">${g.fileId ? 'Replace the capture…' : 'Bring in a capture (CSV)…'}</button></div>${g.fileId ? `<p class="hint">${esc(g.name || '')} · ${d ? `${d.chans.length} channels, ${fmtT(d.T)}` : ''}</p>` : '<p class="hint">A CSV export from a logic analyser (Saleae Logic, sigrok/PulseView): time in seconds, then a 0/1 column per channel.</p>'}
        <div class="fld"><span>Decode as</span>${segH('dv-dec', g.decoder || 'none', [['none', 'Nothing'], ['i2c', 'I2C'], ['uart', 'UART'], ['spi', 'SPI'], ['can', 'CAN']])}</div>
        ${g.decoder === 'can' && d ? `<div class="pe-size" style="flex-wrap:wrap;gap:6px;margin-top:8px"><label style="font-size:11px;font-weight:600;color:var(--muted)">CAN_H or RX <select data-dvmap="rx">${(d.src || d.chans).map((ch, i) => `<option value="${i}"${+((g.map || {}).rx ?? 0) === i ? ' selected' : ''}>${esc(ch.name)}</option>`).join('')}</select></label><label style="font-size:11px;font-weight:600;color:var(--muted)">CAN_L <select data-dvmap="canl"><option value="">— none: RX is a logic level —</option>${(d.src || d.chans).map((ch, i) => `<option value="${i}"${String((g.map || {}).canl ?? '') === String(i) ? ' selected' : ''}>${esc(ch.name)}</option>`).join('')}</select></label></div>${fld('signal', 'rate', 'Bit rate (arbitration / data)', '500k / 2M')}<p class="hint">Pick CAN_H and CAN_L to read the bus as a differential pair (dominant when CAN_H is 0.9 V above CAN_L); they are drawn together in one lane.</p>` : ''}
        ${g.decoder && !['none', 'can'].includes(g.decoder) && d ? `<div class="pe-size" style="flex-wrap:wrap;gap:6px;margin-top:8px">${(g.decoder === 'i2c' ? ['sda', 'scl'] : g.decoder === 'uart' ? ['rx'] : ['cs', 'clk', 'mosi', 'miso']).map((k, j) => `<label style="font-size:11px;font-weight:600;color:var(--muted)">${k.toUpperCase()} <select data-dvmap="${k}">${d.chans.map((ch, i) => `<option value="${i}"${+((g.map || {})[k] ?? j) === i ? ' selected' : ''}>${esc(ch.name)}</option>`).join('')}</select></label>`).join('')}</div>${g.decoder === 'uart' ? fld('signal', 'rate', 'Baud rate', '115200') : ''}` : ''}`
      : `<div class="fld"><span>As</span>${segH('dv-proto', g.proto || 'i2c', [['i2c', 'I2C'], ['uart', 'UART'], ['spi', 'SPI'], ['can', 'CAN / FD'], ['raw', 'Raw bits'], ['analog', 'Analogue']])}</div>
        ${fld('signal', 'text', 'Data', '', 110)}<p class="hint" style="margin-top:4px">${{ i2c: 'A transaction per line: address, R or W, then the bytes, in hex: <code>0x48 W 01 A5</code>. A read’s last byte is not acknowledged; put ! after a byte to NACK it.', uart: 'Bytes in hex (<code>48 65 6C</code>) or text in quotes (<code>"Hello"</code>).', spi: '<code>MOSI: 9F 00 00</code> and, if you like, <code>MISO: FF EF 40</code>.', raw: 'A line per signal: <code>CLK: 01010101</code>.', can: 'A frame per line: <code>0x123: 11 22 33</code>, a 29-bit ID <code>0x18FF50E5: 01 02</code>, CAN FD <code>fd 0x123: …</code> (up to 64 bytes) or <code>fd brs 0x123: …</code> to switch to the data rate, a remote frame <code>0x123 r</code>. Drawn as CAN_H and CAN_L with stuff bits, CRC and ACK.', analog: 'A channel per line: <code>V_3V3 (V): ramp 0..3.3 + ripple 0.08 8kHz</code>, <code>pulse</code>, <code>damped</code>, <code>sine</code>, or comma-separated samples. Oscilloscope CSVs auto-detect analogue columns too.' }[g.proto || 'i2c']}</p>
        ${fld('signal', 'rate', g.proto === 'uart' ? 'Baud rate' : g.proto === 'analog' ? 'Sample rate' : g.proto === 'can' ? 'Bit rate (arbitration / data)' : 'Clock', g.proto === 'uart' ? '115200' : g.proto === 'spi' ? '1M' : g.proto === 'raw' ? '1k' : g.proto === 'analog' ? '500k' : g.proto === 'can' ? '500k / 2M' : '100k')}`}
      ${(cap ? g.decoder === 'can' : g.proto === 'can') ? canPayloadFields(s, g, fld) : ''}
      ${marks('signal', 'this view', m => `${fmtT(m.t0)} – ${fmtT(m.t1)}`)}
      <p class="hint">Presenting: drag to pan, scroll to zoom, double-click for everything, click the strip at the bottom to jump. Search the decoded values; waypoints jump straight to a moment. The audience window follows.</p></div>`; }
  if (t === 'proto') { const g = s.c.proto || {}, d = DVD.get(s.id)?.data;
    return `<div class="sec"><h4>Protobuf messages</h4>${fld('proto', 'schema', 'Schema (.proto)', 'message Reading { … }', 120)}
      ${d?.types?.length ? `<label class="fld"><span>Each message is a</span><select data-dv="proto.type">${d.types.map(x => `<option${x === (g.type || d.type) ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></label>` : ''}
      <div class="fld"><span>The data</span>${segH('dv-pbfmt', g.format || 'hex', [['hex', 'Hex lines'], ['base64', 'Base64 lines'], ['delimited', 'File: length-prefixed'], ['single', 'File: one message']])}</div>
      ${g.format === 'delimited' || g.format === 'single' ? `<div class="btns"><button class="btn sm primary" data-act="dv-file" data-v="proto">${g.fileId ? 'Replace the file…' : 'Bring in a file…'}</button></div>${g.fileId ? `<p class="hint">${esc(g.name || '')}</p>` : ''}` : fld('proto', 'text', 'Messages, one per line', '08 07 15 00 00 AC 41 …', 110)}
      ${d ? `<p class="hint">${d.msgs.length} message${d.msgs.length === 1 ? '' : 's'} decoded${d.err ? ' · ' + esc(d.err) : ''}.</p>` : ''}
      ${marks('proto', 'the open message', m => '#' + (m.i + 1))}
      <p class="hint">Presenting: click a message to open it, scroll the list, search any field or value (Enter for the next). Fields the schema does not know still show, by number.</p></div>`; }
  const g = s.c.doc || {};
  return `<div class="sec"><h4>Document</h4>
    <button class="btn sm" data-act="dv-release">Import Altium release ZIPs…</button><div class="btns" style="margin-top:0"><button class="btn sm primary" data-act="dv-file" data-v="doc">${g.fileId ? 'Replace the file…' : 'Bring in a file…'}</button>${g.fileId ? '<button class="btn sm" data-act="dv-file-del" data-v="doc">Remove the file</button>' : ''}</div>
    ${g.fileId ? `<p class="hint">${esc(g.name)} · ${DOCNAME[DOCKIND(g.name)]} · ${fmtSize(g.size || 0)}</p>` : ''}
    ${fld('doc', 'url', 'Viewer link (optional)', 'https://…/releases/…')}
    ${g.fileId && (DOCKIND(g.name) === 'step' || g.review) ? `
    ${g.review ? `<p class="hint" style="overflow-wrap:anywhere">${(g.sources || []).map(esc).join('<br>')}</p>` : ''}
    ${g.url ? `<button class="btn sm" data-act="dv-step-source">${g.useLink ? (g.review ? 'Show board review' : 'Show local STEP model') : 'Show linked viewer instead'}</button>` : ''}
    ${DOCKIND(g.name) === 'step' ? `<div class="btns" style="margin-top:6px"><button class="btn sm" data-act="dv-step-compare">${g.compareFileId ? 'Replace comparison STEP…' : 'Compare with earlier STEP…'}</button>${g.compareFileId ? '<button class="btn sm" data-act="dv-step-compare-del">Clear comparison</button>' : ''}</div>${g.compareFileId ? `<p class="hint">Comparing against ${esc(g.compareName || 'earlier STEP')} · use Side by side, Taken away, Added, and Explode in the 3D toolbar.</p>` : ''}` : ''}
    ${g.review ? '<p class="hint">Pan or zoom either board. Select a net or part to highlight it in both views.</p>' : `<p class="hint">Drag to rotate, right-drag to pan, scroll to zoom. Choose Measure and pick two features for the distance in mm. Shift-click for a point on a surface. Measurements follow the mesh. Use Finer mesh for small features.</p>`}
    <div class="sub-h">Saved views <small>first opens by default</small></div>
    ${(g.views || []).map((m,i) => `<div class="sigrow"><input data-view-name="${i}" value="${esc(m.name)}"><button class="x" data-act="dv-view-del" data-i="${i}" title="Remove saved view">✕</button></div>`).join('')}
    <button class="btn sm" data-act="dv-view-save">＋ Save current view</button>` : `
    <p class="hint">PDFs, pictures, text and STEP models (.step or .stp) open directly. A viewer link can show an Altium release or another hosted page.</p>
    <div class="sub-h">Waypoints <small>pages to jump to</small></div>${(g.marks || []).map((m, i) => `<div class="sigrow"><input data-dvmark-name="doc" data-i="${i}" value="${esc(m.name)}"><input data-dvmark-page data-i="${i}" type="number" min="1" value="${m.page}"><button class="x" data-act="dv-mark-del" data-v="doc" data-i="${i}" title="Remove">✕</button></div>`).join('')}
    <div class="btns" style="margin-top:6px"><button class="btn sm" data-act="dv-mark-add" data-v="doc">＋ Waypoint: a page</button></div>`}
    <p class="hint">Presenting: the document scrolls and zooms in place; click outside it on the slide (or press → after clicking the slide’s edge) to move on.</p></div>`;
}
function editorInspector(s) {
  const c = s.c, t = s.template, sel = st.edSel, dg = c.diagram;
  const f = (k, l, ta, ph = '') => `<label class="fld"><span>${l}</span>${ta ? `<textarea data-c="${k}" placeholder="${esc(ph)}">${esc(c[k])}</textarea>` : `<input data-c="${k}" value="${esc(c[k])}" placeholder="${esc(ph)}">`}</label>`;
  let h = `<div class="sec"><h4>Scene ${slideNum(s)} <small>${esc(TEMPLATES.find(x => x[0] === t)?.[1])}</small></h4>
    <div class="tpls">${TEMPLATES.map(([k, l]) => `<button class="tpl${t === k ? ' on' : ''}" data-act="tpl" data-v="${k}">${tplMini(k)}${l}</button>`).join('')}</div>`;
  h += f('kicker', t === 'section' ? 'Number' : 'Kicker', false, t === 'section' ? '02' : 'Small heading') + f('title', 'Title');
  if (t !== 'quote') h += f('sub', t === 'stat' ? 'Supporting text' : 'Subtitle', true, t === 'title' || t === 'section' || t === 'stat' ? '' : 'Optional line under the title');
  if (['bullets', 'diagram-notes'].includes(t)) h += f('body', 'Points (one per line)', true);
  if (t === 'stat') h += f('stat', 'Big number') + f('statLabel', 'Label');
  if (t === 'quote') h += f('quote', 'Quote', true) + f('cite', 'Who said it');
  if (t === 'compare') h += f('leftTitle', 'Left heading') + f('left', 'Left points', true) + f('rightTitle', 'Right heading') + f('right', 'Right points', true);
  if (t === 'chart') { const ch = c.chart || {}, D = chartData(fillChart(ch));
    h += `<div class="fld"><span>Kind of chart</span>${segH('ch-type', ch.type || 'line', [['line', 'Line'], ['area', 'Area'], ['bar', 'Bars'], ['scatter', 'Points']])}</div>
    <label class="fld"><span>Data · paste from a spreadsheet</span><textarea data-ch="data" spellcheck="false" style="min-height:170px;font:12.5px/1.45 var(--mono);white-space:pre;overflow-x:auto">${esc(ch.data || '')}</textarea></label>
    <p class="hint" style="margin-top:4px">First column along the bottom (numbers, dates or names); one column per series; the first row names them. ${D ? `Reading ${D.xs.length} rows, ${D.series.length} series, ${D.xkind === 'num' ? 'numbers' : D.xkind === 'date' ? 'dates' : 'names'} along the bottom.` : 'Nothing readable yet.'}</p>
    <label class="fld"><span>Along the bottom</span><input data-ch="x" value="${esc(ch.x || '')}" placeholder="${esc(D?.xname || 'e.g. Time (s)')}"></label>
    <label class="fld"><span>Up the side</span><input data-ch="y" value="${esc(ch.y || '')}" placeholder="e.g. Current"></label>
    <label class="fld"><span>Unit after each value</span><input data-ch="unit" value="${esc(ch.unit || '')}" placeholder="e.g.  mA, %, °C"></label>
    <label class="chk"><input type="checkbox" data-ch="zero"${ch.zero !== false ? ' checked' : ''}> Start the side axis at zero</label>
    <p class="hint">Presenting: point at it to read values, drag across to zoom in (drag a box to zoom both ways), scroll to zoom, double-click to reset, click a name in the key to hide it. The audience window shows the same.</p>`; }
  if (t === 'questions') h += `<p class="hint"><b>On the slide:</b> click a card’s title or subtitle to edit it (they are its stub’s own title and subtitle, so its slide changes too; Tab moves on), drag a card to reorder (its number is its key when presenting), <b>＋ Add a choice</b> adds a stub without leaving this slide. Click the number to find it under Paths; Ctrl+click (Cmd+click) a card to open its slide.</p>`;
  if (t === 'questions-old') h += `<p class="hint">Each detour from this scene becomes a choice card. Add them under Paths in the Map view or with <b>Side quest</b> below.</p>`;
  h += `<p class="hint">Click text on the slide to edit it in place.</p></div>`;
  if (t === 'signal' || t === 'proto' || t === 'document') h += dvInspector(s);
  if (sel === 'dg' && dg.boxes.length) { const f = dgBounds(dg);
    h = `<div class="sec"><h4>Whole diagram <small>${dg.boxes.length} boxes · ${dg.links.length} connections · ${Math.round(f.w)} × ${Math.round(f.h)}</small></h4>
      <div class="btns" style="margin-top:0"><button class="btn sm primary" data-act="dg-fit">Fit to the slide</button><button class="btn sm" data-act="dg-centre">Centre</button><button class="btn sm" data-act="dg-shrink">− Smaller</button><button class="btn sm" data-act="dg-grow">＋ Larger</button></div>
      <div class="btns"><button class="btn sm" data-act="lb-edit">✎ Edit in Linkboard</button><button class="btn sm danger" data-act="dg-del">Delete the diagram</button></div>
      <p class="hint">Drag inside the frame to move it, drag a corner to resize it (text, tags and lines scale with it), Delete removes it, Ctrl+C copies it to paste into another slide. Click a box to work on that box again.${c.lb ? ' It stays linked to Linkboard and keeps this size and place when the drawing is saved there.' : ''}</p></div>` + h; }
  const im = sel?.startsWith('i:') && imgById(s, sel.slice(2));
  if (im) h += `<div class="sec"><h4>Picture <small>${im.w} × ${im.h}</small></h4>
    <div class="btns" style="margin-top:0"><button class="btn sm primary" data-act="img-bg">Remove the background…</button><button class="btn sm" data-act="img-replace">Replace…</button>${im.orig ? '<button class="btn sm" data-act="img-orig">Back to the original</button>' : ''}</div>
    <div class="fld"><span>Colour</span>${segH('img-tint', im.tint || 'none', [['none', 'As it is'], ['ink', 'Theme text'], ['accent', 'Theme accent']])}</div>
    <p class="hint">Theme text or accent paints the picture’s shape in the theme’s colour: good for logos, icons and line drawings once the background is gone.</p>
    <div class="fld"><span>Layer</span>${segH('img-z', im.z || 'front', [['front', 'In front'], ['back', 'Behind the text']])}</div>
    <div class="btns"><button class="btn sm" data-act="img-fit">Fill the slide width</button><button class="btn sm danger" data-act="img-del">Delete</button></div>
    <p class="hint">Drag to move, drag the corner to resize (Shift to stretch). Keep the same picture in the next scene and it morphs there.</p></div>`;
  if (['diagram', 'diagram-notes'].includes(t)) {
    if (sel?.startsWith('b:')) { const b = dg.boxes.find(x => x.id === sel.slice(2));
      if (b) h += `<div class="sec"><h4>Box</h4><label class="fld" style="margin-top:0"><span>Label</span><input data-b="label" value="${esc(b.label)}"></label><label class="fld"><span>Detail</span><input data-b="sub" value="${esc(b.sub || '')}"></label>
        <label class="fld"><span>More detail · shown when exploring with I</span><textarea data-b="info" placeholder="Part numbers, ratings, why it is there…">${esc(b.info || '')}</textarea></label>
        <div class="fld"><span>Colour</span><div class="swatches">${Object.keys(PAL).map(k => `<button class="swb${b.color === k ? ' on' : ''}" data-act="bcolor" data-v="${k}" style="background:${PAL[k]}"></button>`).join('')}</div></div>
        <div class="fld"><span>Shape</span>${segH('bshape', b.shape || 'rounded', [['rounded', 'Rounded'], ['pill', 'Pill'], ['circle', 'Circle'], ['sticky', 'Note'], ['group', 'Group'], ['bar', 'Bus'], ['term', 'Term.']])}</div>
        ${b.shape === 'bar' ? ['left', 'right'].map(side => { const st2 = barEnd(dg, b, side); return `<div class="fld"><span>${side === 'left' ? 'Left' : 'Right'} end${st2.dev ? ` · ${esc(st2.dev.label || 'device')}` : ''}</span>${segH('bend-' + side, st2.kind, [['term', 'Terminator'], ['device', 'Device'], ['plain', 'Plain']])}</div>`; }).join('') + '<p class="hint">A device at an end is where the line stops: a controller, a gateway, a node with the terminator built in. Drag a box level with an end and connect it to the line, or choose Device.</p>' : ''}
        <div class="btns"><button class="btn sm primary" data-act="quest-from-box">Side quest from this box</button><button class="btn sm danger" data-act="bdel">Delete box</button></div>
        <p class="hint">Keep the same box in the next scene and it morphs there. Drag the dot on its right edge to another box to connect them.</p></div>`; }
    else if (sel?.startsWith('l:')) { const l = dg.links.find(x => x.id === sel.slice(2));
      if (l) h += `<div class="sec"><h4>Connection</h4><label class="fld" style="margin-top:0"><span>Tag</span><input data-l="label" value="${esc(l.label || '')}" placeholder="e.g. I2C, 3V3, CAN"></label>
        <label class="fld"><span>Signals or detail · shown when exploring with I</span><textarea data-l="detail" placeholder="One per line, e.g.&#10;SCL — clock&#10;SDA — data">${esc(l.detail || '')}</textarea></label>
        <div class="fld"><span>Colour</span><div class="swatches">${Object.keys(PAL).map(k => `<button class="swb${l.color === k ? ' on' : ''}" data-act="lcolor" data-v="${k}" style="background:${PAL[k]}"></button>`).join('')}</div></div>
        <div class="fld"><span>Line</span>${segH('lstyle', l.style || '', [['', 'Solid'], ['dashed', 'Dashed']])}</div>
        <label class="chk"><input type="checkbox" data-l="arrow"${l.arrow !== false ? ' checked' : ''}> Arrow</label>
        <div class="btns"><button class="btn sm" data-act="lflip">Reverse</button><button class="btn sm danger" data-act="ldel">Delete connection</button></div></div>`; }
    else { const lbd = c.lb && lbDoc(c.lb);
      h += `<div class="sec"><h4>Diagram</h4><p class="hint" style="margin-top:0">${dg.boxes.length} boxes, ${dg.links.length} connections. Add boxes with the toolbar, drag to place, drag a box’s dot to connect. <b>Continue diagram</b> copies the scene before so shared boxes morph between scenes.</p>
        ${lbd ? `<div class="ok">Drawn in Linkboard: <b>${esc(lbd.title)}</b>. Saves there update this slide (changes made here are replaced by the next one).</div>` : ''}
        <div class="btns"><button class="btn sm primary" data-act="lb-edit">✎ ${lbd ? 'Edit in Linkboard' : 'Open in Linkboard'}</button>${lbd ? '<button class="btn sm" data-act="lb-unlink">Unlink</button>' : ''}<button class="btn sm" data-act="lb-pick">Use a saved drawing…</button></div>
        <p class="hint">Linkboard is the full drawing app: ports, signal tags, buses, routing, parts. Work there without the slideshow and the slide follows.</p></div>${lbd ? viewSection(s, lbd) : ''}`; }
  }
  h += pulloutSettings(s);
  h += `<div class="sec"><h4>Speaker notes</h4><textarea class="inp" data-c="notes" style="min-height:90px" placeholder="Only you see these, in the presenter view">${esc(c.notes)}</textarea></div>`;
  h += sceneSettings(s);
  if (["diagram","diagram-notes"].includes(t)) h = `<div class="sec"><button class="btn sm primary" data-link-viewers>Link viewers · ${c.probes?.length || 0}</button></div>` + h;
  return h;
}

