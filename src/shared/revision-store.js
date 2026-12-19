// Indexed separately from rolling recovery and presentation attachments.
// Each entry is an immutable drawing snapshot plus its release metadata.
let revisionDB;
function revisionStore() {
  return revisionDB ||= new Promise((resolve,reject) => {
    const req = indexedDB.open('linkboard-revisions',1);
    req.onupgradeneeded = () => {
      const history = req.result.createObjectStore('snapshots',{keyPath:'id'});
      history.createIndex('drawing','drawing');
      req.result.createObjectStore('reviews',{keyPath:'id'});
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }).catch(e=>{ revisionDB = null; throw e; });
}
async function revisionOp(table,method,arg) {
  const db = await revisionStore();
  return new Promise((resolve,reject) => {
    const tx = db.transaction(table,['get','list'].includes(method) ? 'readonly' : 'readwrite');
    const store = tx.objectStore(table);
    const r = method === 'list' ? store.index('drawing').getAll(arg) : store[method](arg);
    tx.oncomplete = () => resolve(r.result);
    tx.onabort = () => reject(tx.error || Error('Revision storage unavailable'));
  });
}
