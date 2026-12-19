/* ------------------------------------------------------------------ config & storage */
const CONFIG = Object.assign({ storage: 'local', apiBase: '/api' }, window.LINKBOARD_CONFIG || {});
const EMB_EL = document.getElementById('embedded-doc');
let EMBEDDED = null; try { EMBEDDED = JSON.parse(EMB_EL.textContent); } catch (_) {}
const QS = new URLSearchParams(location.search);
const MODE = QS.get('mode') || EMB_EL.dataset.mode || 'edit';
const EDIT = MODE !== 'view';

/* @inline shared/storage.js */
/* @inline shared/assets.js */
const ls = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k,v) { try { localStorage.setItem(k,v); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch {} }
};
/* Storage adapters share one async interface so a database backend can replace browser storage. */
const LocalStore = {
  async list() { try { return JSON.parse(ls.get('linkboard.index') || '[]'); } catch (_) { return []; } },
  async load(id) { try { return JSON.parse(ls.get('linkboard.doc.' + id) || 'null'); } catch (_) { return null; } },
  save(d) {
    saveIndexed('linkboard.doc.' + d.id,d,'linkboard.index',{id:d.id,title:d.title,updated:d.updated});
  },
  async remove(id) {
    ls.del('linkboard.doc.' + id);
    ls.set('linkboard.index', JSON.stringify((await this.list()).filter(x => x.id !== id)));
  },
};
const RestStore = base => {
  const j = async (url, opt) => { const r = await fetch(url, opt); if (!r.ok) throw new Error(r.status + ' ' + url); return r.status === 204 ? null : r.json(); };
  const putJson = (path, body) => j(`${base}/${path}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return {
    list: () => j(`${base}/drafts`),
    load: id => j(`${base}/drafts/${encodeURIComponent(id)}`).catch(() => null),
    save: d => putJson(`drafts/${encodeURIComponent(d.id)}`, d),
    remove: id => j(`${base}/drafts/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    parts: {
      list: () => j(`${base}/parts`),
      save: p => putJson(`parts/${encodeURIComponent(p.id)}`, p),
      remove: id => j(`${base}/parts/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    },
    interfaces: {
      list: () => j(`${base}/interfaces`),
      save: x => putJson(`interfaces/${encodeURIComponent(x.id)}`, x),
      remove: id => j(`${base}/interfaces/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    },
    revisions: {
      list: drawingId => j(`${base}/revisions?drawing=${encodeURIComponent(drawingId)}`),
      save: rev => putJson(`revisions/${encodeURIComponent(rev.id)}`, rev),
    },
    assets: {
      get: async id => { const r = await fetch(`${base}/assets/${encodeURIComponent(id)}`); return r.ok ? r.blob() : null; },
      put: async (id, blob) => { const r = await fetch(`${base}/assets/${encodeURIComponent(id)}`, { method: 'PUT', headers: { 'Content-Type': blob.type || 'application/octet-stream' }, body: blob }); if (!r.ok) throw new Error(r.status + ' asset upload'); },
      remove: id => j(`${base}/assets/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    },
  };
};
const store = CONFIG.storage === 'rest' ? RestStore(CONFIG.apiBase) : LocalStore;

