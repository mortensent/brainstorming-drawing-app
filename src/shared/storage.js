// Documents without a schema version predate the versioned format.
function migrate(d, kind) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) throw Error('Invalid document');
  const version = d.schemaVersion ?? 0;
  if (![0, 1].includes(version) || (d.schemaKind && d.schemaKind !== kind))
    throw Error('Unsupported document format. Open it in a newer version.');
  const items = kind === 'drawing' ? d.nodes : d.scenes;
  if (!Array.isArray(items) || (kind === 'deck' && !items.length)) throw Error('Invalid ' + kind);
  const ids = new Map();
  for (const item of items) {
    if (!item || typeof item.id !== 'string' || !item.id || ids.has(item.id)) throw Error('Missing or duplicate item ID');
    ids.set(item.id, item);
  }
  if (kind === 'deck') {
    for (const s of items) {
      if (s.c == null) s.c = {};
      if (typeof s.c !== 'object' || Array.isArray(s.c) || (s.detours && !Array.isArray(s.detours)))
        throw Error('Invalid slide data');
      for (const a of [s.c.doc,s.c.signal,s.c.proto]) if (a?.fileId && (typeof a.fileId !== 'string' || a.fileId.startsWith('recovery:')))
        throw Error('Invalid attachment ID');
      if (s.c.plots != null && (!Array.isArray(s.c.plots) || s.c.plots.some(p => !p || typeof p.id !== 'string' || !Array.isArray(p.roles))))
        throw Error('Invalid plot');
    }
    if (d.data != null && (typeof d.data !== 'object' || Array.isArray(d.data) || Object.values(d.data).some(a => !a || !Array.isArray(a.sheets) || a.fileId && (typeof a.fileId !== 'string' || a.fileId.startsWith('recovery:')))))
      throw Error('Invalid plot data');
  }
  if (kind === 'drawing') {
    for (const n of items) {
      const seen = new Set();
      for (let p = n; p; p = ids.get(p.parent)) {
        if (seen.has(p)) throw Error('A box cannot contain itself');
        seen.add(p);
      }
    }
  }
  d.schemaVersion = 1;
  d.schemaKind = kind;
  return d;
}

// Do not acknowledge a write until both the document and its library entry exist.
function saveIndexed(key, data, indexKey, entry) {
  const old = localStorage.getItem(key);
  let index = [];
  try { const parsed = JSON.parse(localStorage.getItem(indexKey) || '[]'); if (Array.isArray(parsed)) index = parsed; } catch {}
  const next = JSON.stringify([entry, ...index.filter(x => x.id !== entry.id)]);
  localStorage.setItem(key, JSON.stringify(data));
  try { localStorage.setItem(indexKey, next); }
  catch (e) {
    if (old == null) localStorage.removeItem(key); else localStorage.setItem(key, old);
    throw e;
  }
}
function saveAlert(message, backup, retry) {
  let bar = document.getElementById('save-alert');
  if (!message) { bar?.remove(); return; }
  if (!bar) { bar = document.createElement('div'); bar.id = 'save-alert'; document.body.append(bar); }
  bar.style.cssText = 'position:fixed;bottom:18px;left:50%;transform:translateX(-50%);z-index:99999;background:#801b26;color:white;padding:12px 18px;border-radius:10px;font:15px system-ui;max-width:95vw';
  bar.setAttribute('role','alert');
  bar.textContent = message;
  for (const [name,fn] of [['Download backup',backup],['Retry',retry]]) if (fn) {
    const b = document.createElement('button'); b.textContent = name; b.onclick = fn;
    b.style.cssText = 'margin:4px 0 4px 12px;padding:6px 10px;border-radius:6px;color:#471720;background:white;cursor:pointer'; bar.append(b);
  }
}

// The same IndexedDB database holds binary attachments and rolling recovery
// copies. The original 'f' store remains compatible with earlier Side quest files.
let vaultDB;
function vault() {
  return vaultDB ||= new Promise((resolve,reject) => {
    const req = indexedDB.open('sidequest-files', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('f');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }).catch(e => { vaultDB = null; throw e; });
}
async function vaultOp(method, ...args) {
  const db = await vault();
  return new Promise((resolve,reject) => {
    const tx = db.transaction('f', ['get','getAllKeys'].includes(method) ? 'readonly' : 'readwrite');
    const req = tx.objectStore('f')[method](...args);
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = () => reject(tx.error || Error('Storage unavailable'));
  });
}
const recoveryPrefix = kind => 'recovery:' + kind + ':';
const recoveryJobs = new Map();
function checkpoint(kind, d) {
  if (d.demo) return;
  const key = recoveryPrefix(kind) + d.id;
  const copy = JSON.stringify(d);
  const task = (recoveryJobs.get(key) || Promise.resolve()).then(async () => {
    const list = await vaultOp('get',key) || [];
    if (list[0]?.copy === copy) return;
    // Keep a current copy and four earlier points, spaced a minute apart.
    const at = Date.now();
    if (list.length > 1 && at - list[1].at < 60000) list.shift();
    await vaultOp('put', [{at,copy}, ...list].slice(0,5), key);
  }).catch(() => { console.warn('Recovery storage unavailable'); });
  recoveryJobs.set(key,task);
  task.then(() => { if (recoveryJobs.get(key) === task) recoveryJobs.delete(key); });
}
function storageDialog(title) {
  const dlg = document.createElement('dialog');
  dlg.style.cssText = 'color:#182337;background:#fff;padding:22px;border:0;border-radius:14px;width:min(660px,90vw);max-height:80vh;overflow:auto;font:15px/1.5 system-ui;margin:auto';
  const heading = document.createElement('h2'); heading.textContent = title; dlg.append(heading);
  function row(label,button,action) {
    const line = document.createElement('div'); line.style.cssText='display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid #dae1ed;overflow-wrap:anywhere';
    const text = document.createElement('span'); text.style.flex = '1'; text.textContent = label; line.append(text);
    if (button) {
      const b = document.createElement('button'); b.textContent = button;
      b.style.cssText='padding:7px 12px;background:#e8effc;color:#183960;border:0;border-radius:7px;cursor:pointer';
      b.onclick = async () => { try { await action(dlg,line); } catch(e) { alert(e.message); } }; line.append(b);
    }
    dlg.append(line);
  }
  row('Stored in this browser on this device', 'Close', () => dlg.close());
  document.body.append(dlg); dlg.onclose = () => dlg.remove(); dlg.showModal();
  return row;
}
async function recoverCopies(kind, restore) {
  const row = storageDialog('Recovery copies');
  try {
    await Promise.all(recoveryJobs.values());
    const keys = (await vaultOp('getAllKeys')).filter(k => String(k).startsWith(recoveryPrefix(kind)));
    if (!keys.length) row('No recovery copies yet.');
    for (const key of keys) {
      const list = await vaultOp('get',key);
      for (const {at,copy} of list || []) {
        const d = JSON.parse(copy);
        row(d.title + ' · ' + new Date(at).toLocaleString(), 'Open as copy', dlg => {
          d.id = uid(kind === 'drawing' ? 'd' : 'k'); d.title += ' (recovered)';
          dlg.close(); return restore(d);
        });
      }
      row('Retained even after deletion', 'Forget history', async dlg => {
        if (!confirm('Remove these recovery copies permanently?')) return;
        await vaultOp('delete',key); dlg.close(); recoverCopies(kind,restore);
      });
    }
  } catch { row('Recovery storage is unavailable in this browser.'); }
}
