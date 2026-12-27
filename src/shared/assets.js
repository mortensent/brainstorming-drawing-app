const fmtSize = n => n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : n > 1e3 ? Math.round(n / 1e3) + ' kB' : n + ' B';
async function attachmentInventory(current, memory = new Map()) {
  const row = storageDialog('Attachments and storage');
  const refs = new Map();
  function scan(d,label) {
    for (const s of d?.scenes || []) for (const a of [s.c.doc,s.c.signal,s.c.proto]) add(a);
    for (const a of Object.values(d?.data || {})) add(a);
    function add(a) { if (!a?.fileId) return;
      const r = refs.get(a.fileId) || { name:a.name, uses:new Set() };
      r.uses.add(label); refs.set(a.fileId,r);
    }
  }
  scan(current,'Open deck');
  try {
    for (const x of JSON.parse(localStorage.getItem('sidequest.library') || '[]'))
      scan(JSON.parse(localStorage.getItem('sidequest.deck.' + x.id) || 'null'),x.title);
    for (const x of JSON.parse(localStorage.getItem('plotline.index') || '[]'))
      scan(JSON.parse(localStorage.getItem('plotline.doc.' + x.id) || 'null'),x.title);
    const keys = await vaultOp('getAllKeys');
    for (const k of keys) if (['deck','plotline'].some(t => String(k).startsWith(recoveryPrefix(t))))
      for (const r of await vaultOp('get',k) || []) scan(JSON.parse(r.copy),'Recovery');
    const ids = new Set([...refs.keys(),...keys.filter(k => !String(k).startsWith('recovery:'))]);
    let total = 0;
    for (const id of ids) {
      const ref = refs.get(id), b = memory.get(id) || await vaultOp('get',id);
      total += b?.size || 0;
      const label = (ref?.name || id) + ' · ' + (b ? fmtSize(b.size) : 'Missing') + ' · ' + (ref ? [...ref.uses].join(', ') : 'Unused in saved work');
      row(label, b && 'Download', () => download(ref?.name || id,b,b.type));
    }
    row(ids.size + ' attachments · ' + fmtSize(total) + ' total');
  } catch { row('Browser file storage unavailable.'); }
}
