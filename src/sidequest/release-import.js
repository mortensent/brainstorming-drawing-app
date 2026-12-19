/* The host extracts IPC-2581 and the matching assembly BOM. Only the
   portable comparison is saved to the deck. No archive URLs or tokens. */
async function releaseRequest(body, options, signal) {
  if (!/^https?:$/.test(location.protocol)) throw Error('Open Side quest on the Linkboard host to import ZIPs. Saved reviews work offline.');
  const r = await fetch('/sidequest/releases', {method:'POST', body, signal, headers:{'X-Release':JSON.stringify(options)}});
  if (!r.ok) throw Error(r.headers.get('content-type')?.startsWith('text/plain') ? await r.text() : 'Release import requires the Linkboard host running serve.py.');
  return r;
}

function chooseReleases(s, initial) {
  const dlg = document.createElement('dialog');
  dlg.className = 'release-picker';
  dlg.innerHTML = `<h2>Altium release review</h2>
    <p>Choose a ZIP with IPC-2581 output. Add an earlier ZIP to compare revisions.</p>
    <form>
    ${['Earlier release (optional)', 'Current release'].map((title,i) => `
      <fieldset><legend>${title}</legend>
      <input type="file" accept=".zip,application/zip" aria-label="${title}">
      <span></span><select hidden aria-label="${title} board"></select>
      ${i ? '' : '<button type="button" class="btn sm" data-clear>Clear</button>'}</fieldset>`).join('')}
    <p class="release-status" role="status"></p>
    <p>ZIPs are processed in memory on this host. The slide keeps the selected boards and part data. Up to 200 MB combined.</p>
    <div class="btns"><button type="button" class="btn" data-cancel>Cancel</button>
    <button type="submit" class="btn primary" disabled>Import</button></div></form>`;
  const sets = [...dlg.querySelectorAll('fieldset')], submit = dlg.querySelector('[type=submit]');
  const status = dlg.querySelector('[role=status]'), form = dlg.querySelector('form');
  const job = new AbortController();
  const variant = path => path.match(/(?:^|\/)ASM-([^/]+?)-[a-z]\.\d+\//i)?.[1];
  const update = () => {
    const [a,b] = sets;
    const size = sets.reduce((n,x) => n + (x.zip?.size || 0),0);
    const ready = b.zip && sets.every(x => !x.zip || x.board.value !== '');
    const mismatch = ready && a.zip && variant(a.board.selectedOptions[0].text) !== variant(b.board.selectedOptions[0].text);
    status.textContent = size > 200*1024**2 ? 'Archives exceed 200 MB combined.' :
      mismatch ? 'Different assembly variants selected. Check both paths before comparing.' : '';
    submit.textContent = a.zip ? 'Compare releases' : 'Import board';
    submit.disabled = !ready || size > 200*1024**2;
  };
  async function scan(set, file) {
    set.scan?.abort();
    set.scan = new AbortController();
    const {signal} = set.scan;
    set.zip = file;
    set.board.replaceChildren();
    set.board.hidden = true;
    const info = set.querySelector('span');
    info.textContent = file ? file.name + ' · Reading boards…' : '';
    update();
    if (!file) return;
    try {
      if (file.size > 200*1024**2) throw Error('This file exceeds 200 MB.');
      const paths = await (await releaseRequest(file, {}, signal)).json();
      if (signal.aborted) return;
      if (paths.length > 1) set.board.add(new Option('Choose a board or assembly…',''));
      paths.forEach((path,i) => set.board.add(new Option(path,String(i))));
      set.board.hidden = false;
      info.textContent = file.name + ' · ' + paths.length + (paths.length === 1 ? ' board' : ' boards');
      update();
    } catch (e) { if (!signal.aborted) info.textContent = e.message; }
  }
  for (const set of sets) {
    set.board = set.querySelector('select');
    set.board.onchange = update;
    const input = set.querySelector('input');
    input.onchange = () => scan(set,input.files[0]);
    set.ondragover = e => { e.preventDefault(); e.stopPropagation(); };
    set.ondrop = e => { e.preventDefault(); e.stopPropagation(); input.value = ''; scan(set,e.dataTransfer.files[0]); };
  }
  dlg.querySelector('[data-clear]').onclick = () => { sets[0].querySelector('input').value = ''; scan(sets[0],null); };
  dlg.onkeydown = dlg.onclick = e => e.stopPropagation();
  dlg.querySelector('[data-cancel]').onclick = () => dlg.close();
  dlg.onclose = () => { job.abort(); sets.forEach(x => x.scan?.abort()); dlg.remove(); };
  form.onsubmit = async e => {
    e.preventDefault();
    if (submit.disabled) return;
    const [a,b] = sets;
    submit.disabled = true;
    sets.forEach(x => x.disabled = true);
    status.textContent = 'Building portable review…';
    try {
      const options = {new:+b.board.value};
      if (a.zip) Object.assign(options,{old:+a.board.value, split:a.zip.size});
      const body = new Blob(a.zip ? [a.zip,b.zip] : [b.zip]);
      const response = await releaseRequest(body,options,job.signal);
      const blob = await response.blob();
      if (!dlg.open || S(s.id) !== s) return;
      const fileId = await FILES.put(blob);
      if (!dlg.open || S(s.id) !== s) return;
      const name = b.zip.name.replace(/\.zip$/i,'') + '.pcbreview.html';
      DVV.delete(s.id);
      mutate(() => {
        s.c.doc = {fileId, name, size:blob.size, review:true, sources:sets.filter(x => x.zip).map(x => x.board.selectedOptions[0].text)};
      });
      dlg.close();
      toast('Board review attached. Select a part or net and save the view.');
    } catch (err) {
      sets.forEach(x => x.disabled = false);
      submit.disabled = false;
      status.textContent = err.message;
    }
  };
  document.body.append(dlg);
  dlg.showModal();
  if (initial) scan(sets[1],initial);
}
