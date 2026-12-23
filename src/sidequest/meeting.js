/* Private presenter controls and meeting records. These never enter deck or PR.run. */
const meetingBar = document.createElement('div');
meetingBar.id = 'meetingBar';
if (!AUDIENCE) {
  presentEl.append(meetingBar);
  meetingBar.innerHTML = `<div id="routeTime"><progress max="100"></progress></div>
    <div class="meetRow"><button id="prevMeeting" aria-label="Previous slide">‹</button><small id="slideCount"></small><button data-pgo="next" class="go" aria-label="Next slide"></button>
    <i class="msep"></i><button data-tool="ink" title="Fading ink (D)">✎<span> Ink</span></button><button id="askMeeting" title="Capture a question (N)">＋<span> Question</span></button>
    <button id="resumeMeeting" hidden>Resume</button><button id="moreMeeting" aria-haspopup="menu" aria-label="More presenting tools">⋯</button></div>
    <div id="padTools" class="meetRow" hidden><button data-mode="pen">Pen</button><button data-mode="arrow">Arrow</button><button data-mode="box">Box</button><button data-mode="text">Text</button>
    <button id="padBG">Show slide</button><button id="padUndo">Undo</button><button id="padClear">Clear</button><button id="padSave">Save to notes</button><button data-tool="pad">Done</button></div>`;
  $('#moreMeeting').onclick = e => { e.stopPropagation(); const spare = deck.scenes.filter(x => x.hidden && x.id !== PR.id).slice(0, 5); const n = meetingNotes().filter(x => !x.done && x.kind !== 'Note').length;
    openMenu(e.currentTarget, [{ label: 'Presenter view', d: 'P', fn: () => presenterCmd('panel') }, { label: 'Map', d: 'G', fn: () => presenterCmd('map') }, { label: 'Audience window', fn: () => presenterCmd('audience') }, { sep: true },
      ...(Phone.on ? [{ label: 'Ink', fn: () => selectLive('ink') }, { label: 'Capture a question', fn: () => captureMeeting() }, ...($('#routeBar .route-override') ? [{ label: $('#routeBar .route-override').textContent, fn: () => $('#routeBar .route-override').click() }] : [])] : []),
      { label: 'Spotlight', d: 'S', fn: () => selectLive('spot') }, { label: 'Scratchpad', d: 'W', fn: () => selectLive('pad') }, { label: 'Black screen', d: 'B', fn: () => presenterCmd('black') }, { sep: true },
      ...spare.map(x => ({ label: 'Open “' + sceneName(x) + '”', d: 'hidden', fn: () => jump(x.id) })), ...(deck.values?.length ? [{ label: 'Reset values to defaults…', fn: () => toastAct('Reset every value and diagram to its default?', 'Reset', resetValues) }] : []), ...(spare.length || deck.values?.length ? [{ sep: true }] : []),
      { label: 'Questions and notes', d: n ? n + ' open' : '', fn: () => reviewMeeting() }, { label: 'End presentation', d: 'Esc', fn: exitPresent }]); };
  $('#prevMeeting').onclick = e => { e.stopPropagation(); goBack(); };
  $('#askMeeting').onclick = () => captureMeeting();
  $('#resumeMeeting').onclick = () => {
    if (PR.busy) return;
    const id = PR.resume; PR.resume = null; $('#resumeMeeting').hidden = true; if (id !== PR.id) go(id, 'return');
  };
  meetingBar.addEventListener('click', e => e.target.closest('button')?.blur());
}
function startMeeting() {
  PR.resume = null; PR.progress = null;
  live.pad = []; live.white = true; live.mode = 'pen';
  resetLive();

  if (!AUDIENCE) {
    $('#resumeMeeting').hidden = true;
    wakeMeetingBar();
  }
}
function updateMeeting() {
  PR.bounds = routeBounds();
  updateProgress();
  const s = S(PR.id), main = A.tIdx.has(s.id), more = $('#moreMeeting');
  more.dataset.open = meetingNotes().filter(x => !x.done && x.kind !== 'Note').length || '';
  $('#slideCount').textContent = s.hidden ? 'Hidden' : main ? `${trunkNo(s.id)} of ${trunkLen()}` : slideNum(s);
  paintNext();
  $('#prevMeeting').disabled = !PR.hist.length && !PR.buildStep;
}
function updateProgress() {
  if (!PR.bounds || !PR.run) return;
  const p = pace(), here = Math.max(0, visitTarget(S(PR.id)) - p.here);
  const [lo,hi] = PR.bounds.map(t => t + here);
  const q = A.quest.get(PR.id);
  const main = q ? sumT(A.T.slice(A.tIdx.get(q.from.id) + 1)) : here + timeToGo(PR.id);
  const pct = clamp(Math.round(10 * main / (trunkTime() || 1)) * 10, 0, 100);
  const minutes = t => Math.round(t / 60);
  const range = hi < 30 ? '<1 min' : minutes(lo) === minutes(hi) ? minutes(hi) + ' min' : (minutes(lo) || '<1') + '–' + minutes(hi) + ' min';
  const left = '~' + pct + '% remaining · ' + range;
  $('#routeTime progress').value = 100 - pct;
  $('#routeTime').title = left + '\nShortest ' + fmtM(lo) + ' · Current ' + fmtM(p.end - p.el) + ' · Longest ' + fmtM(hi) + (p.B ? ' · Budget left ' + fmtM(p.B - p.el) : '');
  $('#phud .prog i').style.width = (100 - pct) + '%';
  if (PR.progress !== pct) {
    PR.progress = pct;
    bc?.postMessage({t:'progress',pct});
  }
}
const meetingCache = new Map();
const meetingKey = () => 'sidequest.notes.' + runKey();
function meetingNotes() {
  const key = meetingKey();
  if (!meetingCache.has(key)) {
    let data;
    try { data = JSON.parse(ls.get(key)); } catch {}
    meetingCache.set(key, Array.isArray(data) ? data : []);
  }
  return meetingCache.get(key);
}
function persistMeeting() {
  const ok = ls.set(meetingKey(), JSON.stringify(meetingNotes()));
  if (PR.on) { updateMeeting(); wakeMeetingBar(); }
  if (!ok) {
    const warning = 'Notes kept in this tab only. Export before closing.';
    const dlg = $('dialog.meetingDialog[open] p');
    if (dlg) dlg.textContent = warning;
    else toast(warning);
  }
  return ok;
}
function meetingDialog(html) {
  const dlg = document.createElement('dialog');
  dlg.className = 'meetingDialog';
  dlg.innerHTML = html;
  dlg.onkeydown = e => e.stopPropagation();
  dlg.onclick = e => e.stopPropagation();
  dlg.onclose = () => dlg.remove();
  document.body.append(dlg); dlg.showModal();
  $('[data-dismiss]', dlg).onclick = () => dlg.close();
  return dlg;
}
function slideStamp() {
  const s = S(PR.id);
  return {id:s.id, label:'Slide ' + slideNum(s) + ' · ' + sceneName(s), at:Date.now()};
}
function captureMeeting() {
  const stamp = slideStamp();
  const d = meetingDialog(`<header><b>Capture a question</b><button data-dismiss aria-label="Close">×</button></header>
    <p>${esc(stamp.label)}</p><select aria-label="Entry type"><option>Question</option><option>Action</option><option>Note</option></select>
    <textarea autofocus placeholder="Type here, sketch below, or both…" aria-label="Meeting note"></textarea>
    <canvas width="1080" height="300" aria-label="Handwriting area"></canvas>
    <footer><button class="undoDraw">Undo stroke</button><small>Hidden in Audience</small><button class="saveEntry">Save · Ctrl+Enter</button></footer>`);
  const canvas = $('canvas',d), input = $('textarea',d), strokes = [];
  const render = () => drawMarks(canvas, strokes);
  bindDrawing(canvas, () => 'pen', strokes, render);
  $('.undoDraw',d).onclick = () => { strokes.pop(); render(); };
  function save() {
    if (!input.value.trim() && !strokes.length) { input.focus(); return; }
    meetingNotes().push({...stamp, kind:$('select',d).value, text:input.value.trim(), image:strokes.length ? canvas.toDataURL() : ''});
    input.blur(); d.close(); if (persistMeeting()) toast('Saved to meeting notes');
  }
  $('.saveEntry',d).onclick = save;
  d.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); save(); } });
  input.focus();
}
function meetingRecord(x, exporting = false) {
  return `<strong>${esc(x.kind)} · ${esc(x.label)}</strong><small> · ${esc(new Date(x.at).toLocaleString())}</small>
    <div style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(x.text)}</div>
    ${exporting && x.followup ? `<p>Follow-up · ${esc(x.followup)}</p>` : ''}
    ${x.image ? `<img style="width:100%;background:white" alt="Sketch" src="${esc(x.image)}">` : ''}`;
}
function reviewMeeting() {
  const entries = meetingNotes();
  const d = meetingDialog(`<header><b>Questions &amp; actions</b><button data-dismiss aria-label="Close">×</button></header>
    <p>${esc(deck.title)} · Saved in this browser across meetings</p>
    <div class="records"></div><footer><button class="exportNotes">Export notes</button></footer>`);
  const list = $('.records',d);
  if (!entries.length) list.textContent = 'Press N while presenting to capture your first question.';
  entries.forEach(x => {
    const row = document.createElement('article');
    row.innerHTML = (S(x.id) ? `<div class="noteThumb" inert>${thumb(S(x.id),112)}</div>` : '') + meetingRecord(x) + `
      <input type="text" aria-label="Follow-up" placeholder="Answer, owner or next step…" value="${esc(x.followup)}">
      <footer><label><input type="checkbox" ${x.done?'checked':''}> ${x.kind === 'Question'?'Answered':'Done'}</label>
      <button class="removeNote">Delete</button><button class="returnNote" ${S(x.id)?'':'disabled'}>Go to slide</button></footer>`;
    $('input[type=text]',row).oninput = e => { x.followup = e.target.value; persistMeeting(); };
    $('input[type=checkbox]',row).onchange = e => { x.done = e.target.checked; persistMeeting(); };
    $('.removeNote',row).onclick = e => {
      if (e.target.textContent === 'Delete') { e.target.textContent = 'Confirm delete'; return; }
      entries.splice(entries.indexOf(x),1); persistMeeting(); row.remove();
    };
    $('.returnNote',row).onclick = () => {
      if (PR.busy) return;
      d.close();
      if (!PR.on) return present(x.id);
      if (x.id === PR.id) return;
      PR.resume ||= PR.id;
      $('#resumeMeeting').hidden = false;
      $('#resumeMeeting').textContent = 'Resume ' + slideNum(S(PR.resume));
      jump(x.id);
    };
    list.prepend(row);
  });
  $('.exportNotes',d).onclick = () => download(fileBase()+'-meeting.html',
    '<!doctype html><meta charset="utf-8"><title>Meeting notes</title><style>body{font:16px/1.6 system-ui;max-width:800px;margin:3em auto}article{padding:1em;border-top:1px solid #ddd;break-inside:avoid}</style><h1>'+esc(deck.title)+'</h1>'+
    entries.map(x=>'<article>'+(x.done?'✓ ':x.kind==='Note'?'':'Open · ')+meetingRecord(x,true)+'</article>').join(''),'text/html');
}
