/* ---- files kept beside the documents, in the browser's own database */
const FILES = {
  mem: new Map(), made: {},   /* files that code can make again, so an example does not have to be stored */
  urls: new Map(), pending:new Set(),
  async store(id,blob) {
    this.pending.add(id);
    try { await vaultOp('put',blob,id); this.pending.delete(id); return true; }
    catch { return false; }
  },
  async put(blob) { const id = uid('f'); this.mem.set(id, blob); if (!(await this.store(id, blob))) toast('This browser could not keep the file: it lasts until the page is closed'); return id; },
  async get(id) {
    if (!id) return null; if (this.mem.has(id)) return this.mem.get(id); if (this.made[id]) { const b = this.made[id](); this.mem.set(id, b); return b; }
    try { const b = await vaultOp('get',id); if (b) this.mem.set(id, b); return b; } catch (_) { return null; }
  },
  async url(id) { if (this.urls.has(id)) return this.urls.get(id); const b = await this.get(id); if (!b) return null; const u = URL.createObjectURL(b); this.urls.set(id, u); return u; },
};
const blobToDataURL = b => new Promise((res, reject) => { const r = new FileReader(); r.onerror = () => reject(r.error); r.onload = () => res(r.result); r.readAsDataURL(b); });
function dataURLToBlob(u) { const [h, b64] = u.split(','), type = (h.match(/^data:([^;]+)/) || [])[1] || 'application/octet-stream', bin = atob(b64), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], { type }); }
