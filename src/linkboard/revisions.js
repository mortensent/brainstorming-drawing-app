function captureRevision(name,author='',note='',released=false,parent=null) {
  const prior = {...view};
  try {
    Object.assign(view,{hidePower:false,budget:null,trace:null,exploded:null,eventPlay:null,focusTag:null,explodeAll:false,sel:new Set(),pendingFrom:null});
    const image = buildExport({transparent:true,theme:'light'});
    return {id:uid('r'),drawing:doc.id,at:Date.now(),parent,name,author,note,released,image,
      doc:JSON.parse(JSON.stringify(doc)),checks:lastChecks.all.filter(p=>!p.accepted)};
  } finally {
    Object.assign(view,prior); renderCanvas();
  }
}
const revisionPolicy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">`;

async function openRevisions(showSaved = false) {
  if (!EDIT) return;
  const dlg = $('#dlg'), body = $('#dlg-body'), source = doc;
  $('#dlg-title').textContent = 'Revisions · '+doc.title;
  dlg.className='wide revisions';
  body.innerHTML='<p>Reading history…</p>';
  dlg.showModal();
  const fail = e => {
    const status = body.querySelector('[role=status]') || body;
    status.textContent = 'Could not complete revision action. '+e.message;
  };
  let records;
  try {
    records = await revisionOp('snapshots','list',doc.id);
    records.sort((a,b)=>b.at-a.at);
  } catch(e) { fail(e); return; }
  if (source !== doc || !dlg.open) return;
  const draft = captureRevision('Working draft');
  draft.id = 'draft';
  body.innerHTML = `
    <form class="rev-form">
      <input class="inp" name="revision" placeholder="Revision name" aria-label="Revision name" maxlength="80" required>
      <input class="inp" name="author" placeholder="Author" aria-label="Author" maxlength="80" value="${esc(ls.get('linkboard.author'))}">
      <input class="inp" name="note" placeholder="What changed?" aria-label="Description" maxlength="500">
      <label><input name="released" type="checkbox"> Released</label>
      <button class="btn primary">Save revision</button>
    </form>
    <div class="rev-status" role="status"></div>
    <div class="rev-main"><div class="rev-history"></div>
    <div class="rev-work"><div class="rev-tools">
      <select class="inp" aria-label="Earlier version"></select> → <select class="inp" aria-label="Later version"></select>
      <button class="btn sm" data-timemachine>Time machine</button>
      <button class="btn sm" data-review>Generate change review</button></div>
      <div class="rev-summary"></div><div class="rev-compare"></div>
    </div></div>
    <p class="hint-sm">Revisions stay in this browser. Release status is a label. Restore saves a copy of your current draft first.</p>`;
  const form = body.querySelector('form'), status = body.querySelector('[role=status]');
  const historyList = body.querySelector('.rev-history'), work = body.querySelector('.rev-compare');
  const [left,right] = body.querySelectorAll('select'), review = body.querySelector('[data-review]'), tmBtn = body.querySelector('[data-timemachine]');
  const get = id => id === 'draft' ? draft : records.find(r=>r.id===id);
  let pair, stopTM = null, tmOpen = false;
  function closeTM() { if (stopTM) { stopTM(); stopTM = null; } tmOpen = false; tmBtn.classList.remove('on'); }
  function compare() {
    closeTM();
    const a = get(left.value), b = get(right.value);
    review.disabled = !a || a===b;
    tmBtn.disabled = !records.length;
    const summary = body.querySelector('.rev-summary');
    if (review.disabled) {
      work.innerHTML = '<p class="hint-sm">'+(a ? 'Choose two different versions.' : 'Save your first revision to compare it with future edits.')+'</p>';
      summary.textContent = ''; return;
    }
    const diff = revisionDiff(a,b);
    const html = comparisonHTML(a,b,diff);
    pair = {a,b,diff,html};
    const count = k => diff.changes.filter(x=>x.kind === k).length;
    summary.textContent = `${count('added')} added · ${count('removed')} removed · ${count('changed')} changed · ${count('layout')} layout only · ${diff.introduced.length} new checks`;
    const f = document.createElement('iframe'); f.title = 'Compare drawings';
    f.setAttribute('sandbox','allow-scripts');
    f.srcdoc = revisionPolicy+html;
    work.replaceChildren(f);
  }
  left.onchange = right.onchange = compare;
  tmBtn.onclick = () => {
    if (tmOpen) { compare(); return; }
    const timeline = [...records].reverse().concat([draft]);
    if (timeline.length < 2) return;
    tmOpen = true; tmBtn.classList.add('on');
    body.querySelector('.rev-summary').textContent = `${timeline.length} snapshots in chronological order · scrub or play to trace how the design evolved`;
    stopTM = mountTimeMachine(work, timeline, {
      onComparePair: (aId, bId) => { left.value = aId; right.value = bId; compare(); },
      onClose: () => compare(),
    });
  };
  function refresh(saved = false) {
    historyList.replaceChildren(); left.replaceChildren(); right.replaceChildren();
    for (const [i,r] of records.entries()) {
      const title = r.name+(r.released ? ' · released' : '');
      left.add(new Option(title,r.id)); right.add(new Option(title,r.id));
      const card = document.createElement('article');
      card.innerHTML = `<button class="rev-pick" title="Compare with working draft"><img alt=""><strong>${esc(title)}</strong></button>
        <small>${esc([r.author,new Date(r.at).toLocaleString()].filter(Boolean).join(' · '))}</small>
        ${r.note ? '<p>'+esc(r.note)+'</p>' : ''}
        <div class="btns"><button class="btn sm" data-restore>Restore</button><button class="btn sm" data-branch>Branch</button>
        ${r.released ? '' : '<button class="btn sm" data-release>Mark released</button>'}</div>`;
      card.querySelector('img').src = 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(r.image.svg);
      card.querySelector('.rev-pick').onclick = ()=>{ left.value=r.id; right.value='draft'; compare(); };
      card.querySelector('[data-restore]').onclick = ()=>run(async()=>{
        if (!confirm('Restore “'+r.name+'”? The current draft will be saved as a revision first.')) return;
        const backup = captureRevision('Before restoring '+r.name,ls.get('linkboard.author') || '','Automatic backup',false,records[0]?.id);
        await revisionOp('snapshots','add',backup);
        if (!dlg.open || doc !== source) return;
        const restored = {...r.doc,updated:Date.now()};
        await store.save(restored);
        loadDoc(restored); notifyHost(); dlg.close(); toast('Restored '+r.name+' · previous draft kept in history');
      });
      card.querySelector('[data-branch]').onclick = ()=>run(async()=>{
        const title = prompt('Name the new drawing',r.doc.title+' · '+r.name)?.trim();
        if (!title) return;
        const copy = {...r.doc,id:uid('d'),title,updated:Date.now()};
        const base = {...r,id:uid('r'),drawing:copy.id,parent:r.id,doc:copy,at:copy.updated};
        await revisionOp('snapshots','add',base);
        await store.save(copy);
        loadDoc(copy);
        const url = new URL(location.href);
        if (url.searchParams.has('doc')) {
          url.searchParams.set('doc',copy.id);
          window.history.replaceState(null,'',url);
        }
        notifyHost(); dlg.close(); toast('Opened branch '+title);
      });
      const release = card.querySelector('[data-release]');
      if (release) release.onclick = ()=>run(async()=>{
        await revisionOp('snapshots','put',{...r,released:true});
        r.released=true; release.remove(); card.querySelector('strong').textContent += ' · released';
        for (const select of [left,right]) select.options[i].text = r.name+' · released';
      });
      historyList.append(card);
    }
    if (!records.length) historyList.innerHTML='<p class="hint-sm">Your named versions will appear here.</p>';
    right.add(new Option('Working draft','draft')); right.value='draft';
    if (saved && records.length>1) { left.value=records[1].id; right.value=records[0].id; }
    compare();
  }
  let busy = false;
  dlg.oncancel = e=>{ if (busy) e.preventDefault(); };
  dlg.addEventListener('close',()=>{ closeTM(); dlg.oncancel = null; },{once:true});
  async function run(action) {
    if (busy || doc !== source) return;
    busy=true; dlg.inert=true; status.textContent='';
    try {
      if (!await saveNow()) throw Error('Save the working draft first.');
      await action();
    } catch(e) { fail(e); }
    finally { busy=false; dlg.inert=false; }
  }
  form.onsubmit = e=>{
    e.preventDefault();
    const data = new FormData(form), name = data.get('revision').trim(), author = data.get('author').trim();
    if (!name || name.toLowerCase() === 'working draft' || records.some(r=>r.name.toLowerCase()===name.toLowerCase())) {
      status.textContent='Choose a unique revision name.'; return;
    }
    run(async()=>{
      const r = captureRevision(name,author,data.get('note').trim(),data.has('released'),records[0]?.id);
      await revisionOp('snapshots','add',r);
      records.unshift(r); ls.set('linkboard.author',author);
      form.reset(); form.elements.author.value = author;
      refresh(true);
      status.textContent='Saved '+name;
    });
  };
  review.onclick = ()=>{
    if (!/^https?:$/.test(location.protocol)) {
      status.textContent='Open Linkboard on the shared host to generate a Side quest presentation.'; return;
    }
    const win = presentationTarget();
    if (!win) { status.textContent='Allow pop-ups to open Side quest.'; return; }
    const id = uid('review');
    const meta = r=>({name:r.name,doc:r.doc,note:r.note});
    revisionOp('reviews','add',{id,a:meta(pair.a),b:meta(pair.b),diff:pair.diff,html:pair.html})
      .then(()=>{ win.location.href = new URL(appPage('sidequest/') + '?review='+id,location.href).href; })
      .catch(e=>{if (!nativeApp) win.close();fail(e);});
  };
  refresh(showSaved);
}
