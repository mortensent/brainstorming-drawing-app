/* ------------------------------------------------------------------ export */
const fileBase = () => (deck.title || 'presentation').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'presentation';
async function exportHTML(mode) {
  try { await writeExport(mode); } catch (e) { toast('Export failed. ' + e.message); }
}
async function writeExport(mode) {
  const snapshot = JSON.parse(JSON.stringify(deck)), base = fileBase();
  const ids = fileIds(snapshot), files = Object.create(null);
  for (const id of ids) { const b = await FILES.get(id); if (!(b instanceof Blob)) {
    const item = snapshot.scenes.flatMap(s => [s.c.doc,s.c.signal,s.c.proto]).concat(Object.values(snapshot.data || {}), Object.values(snapshot.boms || {}).map(b => b.model)).find(o => o?.fileId === id);
    toast('Missing attachment “' + (item?.name || id) + '”. Reattach it before exporting.'); return;
  } files[id] = await blobToDataURL(b); }
  const json = JSON.stringify(ids.length ? { ...snapshot, _files: files } : snapshot).replace(/</g, '\\u003c'), SC = '<' + '/script>';
  if (mode === 'json') { download(base + '.json',json,'application/json'); return; }
  let assets = '';
  if (snapshot.scenes.some(s => s.c.doc?.fileId && DOCKIND(s.c.doc.name) === 'step' || s.template === 'bom' && snapshot.boms?.[s.c.bom?.id]?.model)) {
    try { assets = JSON.stringify(await getStepAssets()).replace(/</g, '\\u003c'); }
    catch (e) { toast('Cannot include the STEP viewer. ' + e.message); return; }
  }
  let plotly = '';
  if (hasPlots(snapshot)) {
    try { plotly = JSON.stringify(await plotlySource()).replace(/</g, '\\u003c'); }
    catch (e) { toast('Cannot include the graph library. ' + e.message); return; }
  }
  const html = PRISTINE.replace(/(<script id="plotly-asset"[^>]*>)[\s\S]*?<\/script>/, (_, tag) => tag + plotly + SC).replace(/(<script id="step-assets"[^>]*>)[\s\S]*?<\/script>/, (_, tag) => tag + assets + SC).replace(new RegExp('<script id="embedded-deck"[\\s\\S]*?<\\/script>'), () => `<script id="embedded-deck" type="application/json" data-mode="${mode}">${json}${SC}`).replace(/<title>[\s\S]*?<\/title>/, () => `<title>${esc(snapshot.title)}</title>`);
  download(`${base}${mode === 'view' ? '' : '-editable'}.html`, html, 'text/html');
  toast(mode === 'view' ? 'Presentation file downloaded: open it and press Present' : 'Editable file downloaded');
}

