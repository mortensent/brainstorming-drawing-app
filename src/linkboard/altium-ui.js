/* ------------------------------------------------------------------ release import: the dialog, box details, flags ↔ lines */
let relState = null;

function openReleaseImport(preset) {
  relState = { src: null, err: '', name: '', opts: { fanout: doc.release?.fanout || 4, keepFets: doc.release?.keepFets !== false } };
  $('#dlg').className = 'release';
  $('#dlg-title').textContent = 'Board overview from an Altium release';
  renderReleaseDlg();
  if (!$('#dlg').open) $('#dlg').showModal();
  if (preset) relLoad(preset, 'motor-controller (example)');
}
function relLoad(files, name, board = 0) {
  relState.files = files;
  try { relState.src = parseRelease(files, { board }); relState.name = name; relState.err = ''; }
  catch (e) { relState.src = null; relState.err = e.message; }
  renderReleaseDlg();
}
const relModel = update => analyseRelease(relState.src, { ...relState.opts, netMode: update ? doc.release?.netMode : {} });

function renderReleaseDlg() {
  const st = relState, m = st.src ? relModel(false) : null, upd = !!doc.release && !!m;
  const big = (n, l) => `<div class="rel-n"><b>${n}</b><span>${l}</span></div>`;
  const flagsR = m?.flags.filter(f => f.kind === 'rail') || [], flagsS = m?.flags.filter(f => f.kind === 'signal') || [];
  const edges = m ? m.railLines.length + m.lines.length : 0;
  $('#dlg-body').innerHTML = `
    <div class="rel-drop${m ? ' small' : ''}" id="rel-drop">
      <b>${m ? esc(st.name) : 'Drop the release here'}</b>
      <span>${m ? esc(st.src.used.join(' · ')) : 'The release .zip with its IPC-2581 output and BOM, or a netlist (Protel or WireList .NET) with a BOM (.xlsx or .csv). A pin list CSV with Designator, Pin and Net columns works too.'}</span>
      <span class="rel-btns"><button class="btn sm" data-rel="pick">${m ? 'Choose other files…' : 'Choose files…'}</button>${m ? '' : '<button class="linkbtn" data-rel="example">Try the example release</button>'}</span>
    </div>
    <input type="file" id="rel-in" multiple accept=".zip,.net,.NET,.csv,.txt,.tsv,.xlsx,.xml,.cvg" hidden>
    ${st.err ? `<p class="rel-err">${esc(st.err)}</p>` : ''}
    ${st.src?.boards.length > 1 ? `<label class="rel-name">Board <select id="rel-board">${st.src.boards.map((b, i) => `<option value="${i}"${i === st.src.board ? ' selected' : ''}>${esc(b)}</option>`).join('')}</select></label>` : ''}
    ${st.src?.dnp.length ? `<p class="hint-sm">Left out, not fitted in the BOM: ${esc(st.src.dnp.join(', '))}</p>` : ''}
    ${st.src?.skipped.length ? `<p class="hint-sm">Not used: ${esc(st.src.skipped.join(', '))}</p>` : ''}
    ${!m ? `<p class="hint-sm">Support parts are folded into the chips they serve: decoupling caps, pull-ups, filters, threshold dividers, ESD diodes, crystals, LEDs and test points. Chips, connectors and regulators become boxes. Rails become flags on the boxes, and so do signals that reach many boxes. Values the folded parts set, such as an eFuse's operating range, are written on the box.</p>` : `
    <div class="rel-nums">${big(m.parts, 'parts')}${big('→', '')}${big(m.blocks.length, 'boxes')}${big(flagsR.length, `rail${flagsR.length === 1 ? '' : 's'} as flags`)}${big(flagsS.length, `signal${flagsS.length === 1 ? '' : 's'} as flags`)}${big(edges, 'lines')}</div>
    <div class="rel-opts">
      <label>Signals that reach <input type="number" id="rel-fanout" min="2" max="20" value="${st.opts.fanout}"> or more boxes become flags</label>
      <label><input type="checkbox" id="rel-fets"${st.opts.keepFets ? ' checked' : ''}> Keep transistors as boxes</label>
    </div>
    <div class="rel-go">${upd ? `<button class="btn primary" data-rel="update">Update this drawing</button><button class="btn" data-rel="new">Build a new drawing</button>` : `<button class="btn primary" data-rel="new">Build the overview</button>`}<span class="hint-sm">Afterwards, right-click a line to show it as flags, or a flag to draw it as lines. Double-click a box for the parts folded into it. A newer release keeps your layout.</span></div>
    <div class="rel-cols">
      <div><h3>Folded into the boxes</h3><table class="rel-t">${REL_CATS.filter(([k]) => m.counts[k]).map(([k, l, how]) => `<tr><td class="num">${m.counts[k]}</td><td><b>${esc(l)}</b><br><span>${esc(how)}</span></td></tr>`).join('')}</table></div>
      <div><h3>Rails</h3><table class="rel-t">${[...m.rails.values()].map(r => `<tr><td><span class="rel-flag${r.src ? ' src' : ''}">${esc(r.name)}</span></td><td>${r.src ? `made by <b>${esc(r.src)}</b>` : '<b>nothing on the board makes it</b>'} · ${r.blocks.length} box${r.blocks.length === 1 ? '' : 'es'}${r.aliases.length ? ` · also ${esc(r.aliases.join(', '))}` : ''}</td></tr>`).join('')}</table>
        ${flagsS.length ? `<h3>Signals shown as flags</h3><p class="hint-sm" style="margin-top:0">${flagsS.map(f => `<b>${esc(f.name)}</b> (${f.roles.length} boxes)`).join(', ')}</p>` : ''}
        <h3>Ground</h3><p class="hint-sm" style="margin-top:0">${m.gndNets.length ? `${esc(m.gndNets.join(', '))}: every box has it, so it is not drawn.` : 'No ground net found.'}</p></div>
    </div>
`}`;
}
document.addEventListener('click', e => {
  const b = e.target.closest?.('#dlg.release [data-rel]'); if (!b) return;
  const act = b.dataset.rel;
  if (act === 'pick') $('#rel-in').click();
  else if (act === 'example') relLoad(SAMPLE_RELEASE, 'motor-controller (example)');
  else if (act === 'new' || act === 'update') relBuild(act === 'update');
});
document.addEventListener('change', async e => {
  if (!e.target.closest?.('#dlg.release')) return;
  if (e.target.id === 'rel-in') { const fs = [...e.target.files]; if (fs.length) relLoad(await relReadFiles(fs).catch(err => { relState.err = err.message; return []; }), fs.map(f => f.name).join(' + ')); }
  if (e.target.id === 'rel-board') relLoad(relState.files, relState.name, +e.target.value);
  if (e.target.id === 'rel-fanout') { relState.opts.fanout = Math.max(2, Math.min(20, +e.target.value || 4)); renderReleaseDlg(); }
  if (e.target.id === 'rel-fets') { relState.opts.keepFets = e.target.checked; renderReleaseDlg(); }
});
document.addEventListener('dragover', e => { const z = e.target.closest?.('#rel-drop'); if (z) { e.preventDefault(); z.classList.add('over'); } });
document.addEventListener('dragleave', e => { e.target.closest?.('#rel-drop')?.classList.remove('over'); });
document.addEventListener('drop', async e => {
  const z = e.target.closest?.('#rel-drop'); if (!z) return;
  e.preventDefault(); z.classList.remove('over');
  const fs = [...(e.dataTransfer?.files || [])]; if (!fs.length) return;
  relLoad(await relReadFiles(fs).catch(err => { relState.err = err.message; return []; }), fs.map(f => f.name).join(' + '));
});
async function relBuild(update) {
  const m = relModel(update), name = relState.name;
  if (update) {
    const { doc: d, gone } = buildOverview(m, { prev: doc, name });
    mutate(() => { doc = normalize(d); });
    $('#dlg').close();
    toast(`Updated from ${name}${gone.length ? `: ${gone.join(', ')} left the board` : ''}`);
    return;
  }
  const { doc: d } = buildOverview(m, { name, title: name.replace(/\s*\(example\)$/, '').replace(/\.(zip|net|csv)$/i, '') + ' overview' });
  $('#dlg').close();
  if (await newDoc(d)) toast(`${m.blocks.length} boxes from ${m.parts} parts. Double-click a box to see what was folded into it.`);
}

/* ---- double-click a box from a release: what it is, what was worked out, what was folded in */
function openReleaseBox(id) {
  const n = byId(id); if (!n) return;
  const cats = new Map(REL_CATS.map(c => [c[0], c]));
  const groups = new Map(); for (const f of n.folded || []) (groups.get(f.cat) || groups.set(f.cat, []).get(f.cat)).push(f);
  const rails = (n.sigs || []).map(a => ({ a, s: sigById(a.signal) })).filter(x => x.s);
  $('#dlg').className = 'release';
  $('#dlg-title').textContent = n.ref ? `${n.ref} from the release` : n.name;
  $('#dlg-body').innerHTML = `
    <label class="rel-name">Name <input id="relbox-name" value="${esc(n.name)}"${EDIT ? '' : ' disabled'}></label>
    ${n.facts?.length ? `<h3>Worked out from the parts</h3><table class="rel-t">${n.facts.map(f => `<tr><td>${esc(f[0] || 'Part')}</td><td><b>${esc(f[1])}</b>${f[2] ? `<br><span>${esc(f[2])}</span>` : ''}</td></tr>`).join('')}</table>` : ''}
    ${n.rel?.dividers?.length && EDIT ? `<label class="rel-name">Threshold reference <input id="relbox-vref" type="number" step="0.01" min="0.1" value="${n.rel.vref.v}"> V <span class="hint-sm">${n.rel.vref.known ? 'from the part number' : 'assumed: check the datasheet'}</span></label>` : ''}
    ${rails.length ? `<h3>Flags</h3><p class="hint-sm" style="margin-top:0">${rails.map(({ a, s }) => `<b>${esc(s.name)}</b> ${esc(rolesFor(s).find(r => r[0] === a.role)?.[1].toLowerCase() || '')}`).join(' · ')}</p>` : ''}
    ${groups.size ? `<h3>Folded into this box</h3><table class="rel-t">${[...groups].map(([k, list]) => `<tr><td>${esc(cats.get(k)?.[1] || k)}</td><td>${list.map(f => `<b>${esc(f.ref)}</b> ${esc(f.value)}${f.what ? ` <span>(${esc(f.what)})</span>` : ''}`).join('<br>')}</td></tr>`).join('')}</table>` : '<p class="hint-sm">Nothing was folded into this box.</p>'}
    ${(n.props || []).length ? `<h3>Part</h3><table class="rel-t">${n.props.map(p => `<tr><td>${esc(p[0])}</td><td>${esc(p[1])}</td></tr>`).join('')}</table>` : ''}`;
  $('#relbox-name')?.addEventListener('change', e => { const v = e.target.value.trim(); if (v && v !== n.name) mutate(() => { n.name = v; }); });
  $('#relbox-vref')?.addEventListener('change', e => setReleaseVref(n.id, +e.target.value));
  if (!$('#dlg').open) $('#dlg').showModal();
}
function setReleaseVref(id, v) {
  const n = byId(id); if (!n?.rel || !(v > 0)) return;
  mutate(() => {
    n.rel.vref = { v, known: true };
    const fresh = relDividerFacts(n).map(f => [f[0], f[1], f[2], 'div']), keep = (n.facts || []).filter(f => f[3] !== 'div');
    const at = keep.findIndex(f => f[0]) < 0 ? keep.length : keep.findIndex(f => f[0]);
    n.facts = [...keep.slice(0, at), ...fresh, ...keep.slice(at)];
  });
  if ($('#dlg').open && $('#dlg').className === 'release') openReleaseBox(id);
}
function releaseCanvasItems() {
  if (!doc.release) return [];
  return [{ label: 'Release', d: '›', fn: () => setTimeout(() => openMenu(lastMenuAnchor, [{ h: `From ${doc.release.name}` },
    { label: 'Import a newer release…', d: 'keeps your layout', fn: () => openReleaseImport() },
    { label: 'What was folded…', fn: openReleaseSummary }]), 0) }];
}
let lastMenuAnchor = { x: 200, y: 200 };
function openReleaseSummary() {
  const r = doc.release; if (!r) return;
  const rails = (doc.signals || []).filter(isRailSig), flags = (doc.signals || []).filter(s => !isRailSig(s) && s.rel);
  $('#dlg').className = 'release';
  $('#dlg-title').textContent = `From ${r.name}`;
  $('#dlg-body').innerHTML = `<p class="hint-sm" style="margin-top:0">${esc(r.files.join(' · '))} · imported ${esc(new Date(r.at).toLocaleString())}</p>
    <div class="rel-nums"><div class="rel-n"><b>${r.parts}</b><span>parts</span></div><div class="rel-n"><b>→</b><span></span></div><div class="rel-n"><b>${r.boxes}</b><span>boxes</span></div><div class="rel-n"><b>${rails.length}</b><span>rails as flags</span></div><div class="rel-n"><b>${flags.length}</b><span>signals as flags</span></div></div>
    <h3>Folded into the boxes</h3><table class="rel-t">${REL_CATS.filter(([k]) => r.counts[k]).map(([k, l, how]) => `<tr><td class="num">${r.counts[k]}</td><td><b>${esc(l)}</b><br><span>${esc(how)}</span></td></tr>`).join('')}</table>
    ${Object.keys(r.netMode || {}).length ? `<h3>Your choices, kept on the next import</h3><p class="hint-sm" style="margin-top:0">${Object.entries(r.netMode).map(([k, v]) => `<b>${esc(k)}</b> as ${v === 'flag' ? 'flags' : 'lines'}`).join(' · ')}</p>` : ''}
    <div class="rel-go"><button class="btn primary" data-relsum="again">Import a newer release…</button></div>`;
  $('#dlg-body [data-relsum]').onclick = () => openReleaseImport();
  if (!$('#dlg').open) $('#dlg').showModal();
}

/* ---- a line shown as flags, and flags drawn as lines. On a drawing from a release the choice is
   remembered, so importing the next release does the same. */
function edgeToFlags(e) {
  const t = tagOf(e); if (!t || !conductive(t)) return;
  const group = t.rel ? doc.edges.filter(x => x.tag === t.id) : [e];
  const names = [];
  mutate(() => {
    for (const ed of group) for (const s of sigs(ed)) {
      const dir = sigDir(t, s); if (dir === 'gnd') continue;
      const name = ed.netNames?.[s.id] || s.name, rail = dir === 'power';
      let g = (doc.signals ||= []).find(x => x.name.toUpperCase() === name.toUpperCase());
      if (!g) {
        const used = new Set(doc.signals.map(x => x.color));
        g = { id: uid('g'), name, color: rail ? 'red' : ['amber', 'pink', 'violet', 'teal', 'lime', 'sky', 'orange'].find(c => !used.has(c)) || 'amber', note: '' };
        if (rail) { g.kind = 'rail'; const v = relVolts(name); if (Number.isFinite(v)) g.volts = relV(v); }
        if (ed.rel) g.rel = true;
        doc.signals.push(g);
      }
      for (const en of endsOf(ed)) {
        if (omittedAt(ed, s.id, en.node) || isBreakout(en.node)) continue;
        const n = byId(en.node); if (!n || n.sigs?.some(a => a.signal === g.id)) continue;
        const role = rail || dir === 'out' ? (en.idx === 0 ? 'out' : 'in') : dir === 'in' ? (en.idx === 0 ? 'in' : 'out') : 'both';
        (n.sigs ||= []).push({ signal: g.id, role, port: null, pin: ed.pinMap?.find(p => p.node === n.id && p.signalId === s.id)?.pinId || '' });
      }
      if (!names.includes(name)) names.push(name);
      if (doc.release) (doc.release.netMode ||= {})[name] = 'flag';
    }
    const gone = new Set(group.map(x => x.id));
    doc.edges = doc.edges.filter(x => !gone.has(x.id)); view.sel.clear();
  });
  toast(`${names.join(', ')} ${names.length === 1 ? 'is' : 'are'} now flags${group.length > 1 ? ` (${group.length} lines)` : ''}`);
}
function flagToLines(sigId) {
  const g = sigById(sigId), on = boxesWith(sigId); if (!g) return;
  if (on.length < 2) { toast('Lines need at least two boxes with this flag'); return; }
  const role = n => n.sigs.find(a => a.signal === sigId).role, src = on.find(n => role(n) === 'out') || on[0];
  mutate(() => {
    let tagId;
    if (isRailSig(g)) tagId = ensureDcTag(g.volts || '');
    else {
      let t = doc.tags.find(x => x.flagOf === g.name);
      if (!t) { t = { id: uid('t'), name: g.name, cat: 'Signals', color: g.color, style: 'solid', arrow: 'end', signals: [{ id: uid('s'), name: g.name, detail: '', dir: 'out' }], note: '', flagOf: g.name }; if (g.rel) t.rel = true; doc.tags.push(t); }
      tagId = t.id;
    }
    const t = tagById(tagId), plus = t.signals.find(s => sigDir(t, s) === 'power') || t.signals[0];
    for (const n of on) if (n !== src) {
      const e = { id: uid('e'), from: src.id, to: n.id, taps: [], tag: null, style: 'solid', arrow: 'end', label: isRailSig(g) ? g.name : '', note: '', waypoints: [] };
      applyTag(e, tagId);
      if (isRailSig(g) && plus.name !== g.name) e.netNames = { [plus.id]: g.name };
      if (g.rel) e.rel = true;
      doc.edges.push(e);
    }
    for (const n of on) { n.sigs = n.sigs.filter(a => a.signal !== sigId); if (!n.sigs.length) delete n.sigs; }
    doc.signals = doc.signals.filter(x => x.id !== sigId);
    if (view.focusSig === sigId) view.focusSig = null;
    if (doc.release) (doc.release.netMode ||= {})[g.name] = 'line';
  });
  toast(`${g.name} is drawn as ${on.length - 1} line${on.length === 2 ? '' : 's'} from ${src.name}`);
}
