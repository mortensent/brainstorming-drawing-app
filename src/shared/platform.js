// The same pages run in standalone exports, browsers and the bundled Android WebView.
const nativeApp = window.Capacitor?.isNativePlatform?.() === true;
// Served by a computer that answers /api, directly or through the Windows app.
const hosted = /^https?:$|^app:$/.test(location.protocol) && !nativeApp;
// The address may ask for a document kept elsewhere (places.js). It is taken out before an app reads the rest.
const askedPlace = (() => {
  try {
    const url = new URL(location.href), place = url.searchParams.get('place');
    if (place) { url.searchParams.delete('place'); history.replaceState(null, '', url); }
    return place;
  } catch { return null; }
})();
function appPage(path) {
  return nativeApp && path.endsWith('/') ? path + 'index.html' : path;
}
function presentationTarget() {
  return nativeApp ? window : window.open('about:blank', '_blank');
}
function downloadBlob(name, blob) {
  if (nativeApp) {
    saveDocument(name, blob).catch(e => toast('Could not save file. ' + e.message));
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
}
function download(name, text, type) {
  downloadBlob(name, new Blob([text], { type }));
}
async function saveDocument(name, blob) {
  const files = window.Capacitor.Plugins.Documents;
  const result = await files.create({ name, type: blob.type.split(';')[0] });
  if (result?.cancelled) return;
  try {
    // Bound each bridge message even for presentations with large attachments.
    const size = 384 * 1024;
    for (let offset = 0; offset < blob.size; offset += size) {
      const data = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(reader.error);
        reader.onload = () => resolve(reader.result.split(',')[1]);
        reader.readAsDataURL(blob.slice(offset, offset + size));
      });
      await files.write({ data });
    }
  } finally {
    await files.finish();
  }
  toast('Saved ' + name);
}
// Android back closes the top layer first: a menu, then a dialog, then whatever
// each app registers in order (presentations, drawers, views). The app is left
// only when nothing remains open. Handlers return true when they closed something.
const backLayers = [];
function appBack() {
  try {
    const menu = document.getElementById('menu');
    if (menu && getComputedStyle(menu).display !== 'none') { menu.style.display = 'none'; return true; }
    if (typeof closeApps === 'function' && document.querySelector('#appsw.on')) { closeApps(); return true; }
    const dialog = [...document.querySelectorAll('dialog[open]')].pop();
    if (dialog) {
      const cancel = new Event('cancel', { cancelable: true });
      dialog.dispatchEvent(cancel);
      if (!cancel.defaultPrevented && dialog.open) dialog.close();
      return true;
    }
    if (typeof UI !== 'undefined' && UI.close()) return true;
    const editing = document.activeElement;
    if (editing?.isContentEditable) { editing.blur(); return true; }
    for (const layer of backLayers) if (layer()) return true;
  } catch (e) { console.error(e); }
  return false;
}
window.appBack = appBack;
