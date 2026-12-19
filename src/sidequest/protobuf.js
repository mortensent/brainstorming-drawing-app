const PB_SCALAR = new Set(['double', 'float', 'int32', 'int64', 'uint32', 'uint64', 'sint32', 'sint64', 'fixed32', 'fixed64', 'sfixed32', 'sfixed64', 'bool', 'string', 'bytes']);
/* the .proto subset that matters for reading data: packages, nested messages and enums, oneofs, maps, repeated */
function parseProto(src) {
  const toks = String(src).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').match(/"[^"]*"|[A-Za-z_.][\w.]*|-?\d+|[{}=;<>\[\],()]/g) || [];
  let i = 0, pkg = '';
  const types = new Map(), peek = () => toks[i], next = () => toks[i++], skipTo = c => { let depth = 0; while (i < toks.length) { const t = next(); if (t === '{') depth++; else if (t === '}') { if (--depth <= 0 && c === '}') return; } else if (t === c && depth === 0) return; } };
  function msg(prefix) {
    const name = next(), full = prefix ? prefix + '.' + name : name, m = { kind: 'message', name: full, fields: new Map() }; types.set(full, m); next();
    while (i < toks.length && peek() !== '}') {
      const t = next();
      if (t === 'message') msg(full); else if (t === 'enum') en(full);
      else if (t === 'oneof') { next(); next(); while (peek() !== '}' && i < toks.length) field(m, null); next(); }
      else if (t === 'option' || t === 'reserved' || t === 'extensions') skipTo(';');
      else if (t === ';') continue;
      else { i--; field(m, null); }
    }
    next();
  }
  function field(m) {
    let label = null, t = next();
    if (t === 'repeated' || t === 'optional' || t === 'required') { label = t; t = next(); }
    if (t === 'map') { next(); const k = next(); next(); const val = next(); next(); const nm = next(); next(); const num = +next(); if (peek() === '[') skipTo(']'); if (peek() === ';') next(); m.fields.set(num, { name: nm, type: val, keyType: k, map: true, repeated: true, scope: m.name }); return; }
    const nm = next(); next(); const num = +next(); if (peek() === '[') skipTo(']'); if (peek() === ';') next();
    m.fields.set(num, { name: nm, type: t, repeated: label === 'repeated', scope: m.name });
  }
  function en(prefix) { const name = next(), full = prefix ? prefix + '.' + name : name, e = { kind: 'enum', name: full, values: new Map() }; types.set(full, e); next();
    while (i < toks.length && peek() !== '}') { const k = next(); if (k === 'option' || k === 'reserved') { skipTo(';'); continue; } if (k === ';') continue; next(); const v = +next(); if (peek() === '[') skipTo(']'); if (peek() === ';') next(); e.values.set(v, k); } next(); }
  while (i < toks.length) { const t = next(); if (t === 'package') { pkg = next(); next(); } else if (t === 'message') msg(''); else if (t === 'enum') en(''); else if (t === 'syntax' || t === 'import' || t === 'option') skipTo(';'); else if (t === 'service') skipTo('}'); }
  const resolve = (name, scope) => { name = name.replace(/^\./, '').replace(pkg ? new RegExp('^' + pkg.replace(/\./g, '\\.') + '\\.') : /^$/, ''); let sc = scope; while (sc) { if (types.has(sc + '.' + name)) return types.get(sc + '.' + name); sc = sc.includes('.') ? sc.slice(0, sc.lastIndexOf('.')) : ''; } return types.get(name) || null; };
  return { types, resolve, pkg, messages: [...types.values()].filter(t => t.kind === 'message').map(t => t.name) };
}
function pbVarint(b, p) { let r = 0n, s = 0n; for (;;) { if (p.i >= b.length) throw new Error('truncated'); const x = b[p.i++]; if (s === 63n && x > 1) throw Error('Varint exceeds 64 bits'); r |= BigInt(x & 127) << s; if (!(x & 128)) return r; s += 7n; if (s > 70n) throw new Error('bad varint'); } }
const pbNum = v => v >= -9007199254740991n && v <= 9007199254740991n ? Number(v) : v.toString();
const hexOf = (b, n = 24) => [...b.slice(0, n)].map(x => x.toString(16).padStart(2, '0')).join(' ') + (b.length > n ? ` … (${b.length} bytes)` : '');
const printable = u => { try { const s = new TextDecoder('utf-8', { fatal: true }).decode(u); return /^[\x09\x0a\x0d\x20-\x7e\u00a0-\uffff]*$/.test(s) ? s : null; } catch (_) { return null; } };
/* decode one message: a list of { name, num, type, value } or { …, kids } */
function pbTake(bytes,p,n) {
  if (!Number.isSafeInteger(n) || n < 0 || n > bytes.length - p.i) throw Error('Truncated field at byte ' + p.i);
  p.i += n;
  return bytes.subarray(p.i - n,p.i);
}
function pbWire(type,sub) {
  if (sub?.kind === 'message' || type === 'string' || type === 'bytes') return 2;
  if (['double','fixed64','sfixed64'].includes(type)) return 1;
  if (['float','fixed32','sfixed32'].includes(type)) return 5;
  return 0;
}
function pbScalar(bytes,p,wire,type,sub) {
  if (!wire) {
    let v = pbVarint(bytes,p);
    if (type === 'bool') return v ? 'true' : 'false';
    if (type === 'sint32' || type === 'sint64') v = (v >> 1n) ^ -(v & 1n);
    if (type === 'int32' || sub?.kind === 'enum') v = BigInt.asIntN(32,v);
    if (type === 'int64') v = BigInt.asIntN(64,v);
    return sub?.values?.get(pbNum(v)) ?? pbNum(v);
  }
  const part = pbTake(bytes,p,wire === 1 ? 8 : 4);
  const dv = new DataView(part.buffer,part.byteOffset,part.byteLength);
  if (wire === 1) return type === 'double' ? dv.getFloat64(0,true) : pbNum(type === 'sfixed64' ? dv.getBigInt64(0,true) : dv.getBigUint64(0,true));
  return type === 'float' ? +dv.getFloat32(0,true).toPrecision(7) : type === 'sfixed32' ? dv.getInt32(0,true) : dv.getUint32(0,true);
}
function pbDecode(b, msgT, S, depth = 0) {
  const out = [], p = { i:0 };
  if (depth > 12) throw Error('Message nesting exceeds the viewer limit');
  while (p.i < b.length) {
    const key = Number(pbVarint(b,p)), num = Math.floor(key / 8), wt = key & 7;
    if (!num || num > 0x1fffffff || ![0,1,2,5].includes(wt)) throw Error('Invalid or unsupported field at byte ' + p.i);
    const f = msgT?.fields.get(num), ft = f?.type, sub = ft && !PB_SCALAR.has(ft) ? S.resolve(ft,f.scope) : null;
    const rec = {name:f?.name || '#' + num, num, type:f ? (f.map ? `map<${f.keyType},${ft}>` : ft) : ['varint','fixed64','bytes','','','fixed32'][wt]};
    const wire = f?.map ? 2 : pbWire(ft,sub);
    const packed = wt === 2 && f?.repeated && wire !== 2 && (PB_SCALAR.has(ft) || sub?.kind === 'enum');
    if (!packed && (PB_SCALAR.has(ft) || sub) && wire !== wt) throw Error('Wrong wire type for ' + rec.name);
    if (wt !== 2) rec.value = pbScalar(b,p,wt,ft,sub);
    else {
      const u = pbTake(b,p,Number(pbVarint(b,p)));
      if (packed) {
        const q = {i:0}, vals = [];
        while (q.i < u.length) vals.push(pbScalar(u,q,wire,ft,sub));
        rec.value = '[' + vals.join(', ') + ']';
      } else if (f?.map) {
        const fields = new Map([[1,{name:'key',type:f.keyType,scope:f.scope}],[2,{name:'value',type:ft,scope:f.scope}]]);
        rec.kids = pbDecode(u,{fields},S,depth+1);
      } else if (ft === 'string') rec.value = new TextDecoder('utf-8',{fatal:true}).decode(u);
      else if (ft === 'bytes') rec.value = hexOf(u);
      else if (sub?.kind === 'message') rec.kids = pbDecode(u,sub,S,depth+1);
      else {
        let kids;
        try { if (depth < 6 && u.length) kids = pbDecode(u,null,S,depth+1); } catch {}
        const txt = printable(u);
        if (txt !== null && (!kids || txt.length > 2)) rec.value = txt;
        else if (kids) rec.kids = kids;
        else rec.value = hexOf(u);
      }
    }
    out.push(rec);
  }
  return out;
}
function pbSplit(bytes,text,format) {
  if (format === 'hex' || format === 'base64') return String(text).split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => {
    if (format === 'base64') return Uint8Array.from(atob(l),c => c.charCodeAt(0));
    const h = l.replace(/0x|[\s,:_-]/gi,'');
    if (!/^(?:[0-9a-f]{2})+$/i.test(h)) throw Error('Expected complete hex byte pairs');
    return Uint8Array.from(h.match(/../g),v => parseInt(v,16));
  });
  if (!bytes) return [];
  if (format === 'single') return [bytes];
  const out = [], p = {i:0};
  while (p.i < bytes.length) out.push(pbTake(bytes,p,Number(pbVarint(bytes,p))));
  return out;
}
const pbFlat = (fs, pre = '') => fs.flatMap(f => f.kids ? pbFlat(f.kids, pre + f.name + '.') : [`${pre}${f.name}: ${f.value}`]);
async function protoData(s) {
  const g = s.c.proto || {}, key = JSON.stringify([g.schema, g.type, g.format, g.text, g.fileId]);
  if (DVD.get(s.id)?.key === key) return DVD.get(s.id).data;
  let S = { resolve: () => null, messages: [] }, err = null; try { S = parseProto(g.schema || ''); } catch (e) { err = 'The .proto file could not be read: ' + e.message; }
  const T = S.types?.get(g.type) || S.types?.get(S.messages?.[0]) || null;
  let bytes = null; if (g.fileId && g.format !== 'hex' && g.format !== 'base64') { const b = await FILES.get(g.fileId); bytes = b ? new Uint8Array(await b.arrayBuffer()) : null; }
  let raws = []; try { raws = pbSplit(bytes, g.text || '', g.format || 'hex'); } catch (e) { err = 'The data could not be split into messages: ' + e.message; }
  const msgs = raws.map((u, i) => { try { const f = pbDecode(u, T, S); return { i, size: u.length, fields: f, flat: pbFlat(f).join('\n') }; } catch (e) { return { i, size: u.length, fields: [{ name: 'error', value: e.message }], flat: 'error ' + e.message, bad: true }; } });
  const d = { msgs, type: T?.name || '(no schema)', types: S.messages || [], err };
  DVD.set(s.id, { key, data: d }); return d;
}
function pbTree(fs, depth = 0) { return fs.map(f => f.kids ? `<div class="pbf" style="--d:${depth}"><b>${esc(f.name)}</b><small>${esc(f.type || '')}</small></div>${pbTree(f.kids, depth + 1)}` : `<div class="pbf" style="--d:${depth}"><b>${esc(f.name)}</b><small>${esc(f.type || '')}</small><span>${esc(String(f.value))}</span></div>`).join(''); }
const PBROW = 46;
function protoInner(s, d, v) {
  const g = s.c.proto || {};
  if (!d) return '<div class="dvmsg">Loading the messages…</div>';
  if (!d.msgs.length) return `<div class="dvmsg">${esc(d.err || 'Paste messages, or bring in a file of them, in the side panel')}</div>`;
  const sel = clamp(v.sel ?? 0, 0, d.msgs.length - 1), m = d.msgs[sel], q = (v.q || '').toLowerCase(), hits = q ? d.msgs.filter(x => x.flat.toLowerCase().includes(q)).map(x => x.i) : [];
  const top = clamp(v.scroll ?? Math.max(0, sel * PBROW - 200), 0, Math.max(0, d.msgs.length * PBROW - 470)), first = Math.floor(top / PBROW), rows = d.msgs.slice(first, first + 14);
  const sum = x => x.flat.split('\n').slice(0, 3).map(l => l.replace(/^[\w.]*\./, '')).join(' · ');
  return `<div class="dvbar"><div class="dvmarks">${(g.marks || []).map((k, i) => `<button class="dvmark" data-dvmark="${i}">${esc(k.name)}</button>`).join('') || `<span class="dvhint">${d.msgs.length} ${esc(d.type)} message${d.msgs.length === 1 ? '' : 's'} · click one to open it</span>`}</div>
    <div class="dvfind"><input class="dvq" data-dvq placeholder="Search any field or value…" value="${esc(v.q || '')}"><span class="dvn">${q ? (hits.length ? `${hits.indexOf(sel) + 1 || '–'} of ${hits.length}` : 'none') : ''}</span><button data-dvstep="-1" title="Previous">‹</button><button data-dvstep="1" title="Next">›</button></div></div>
    <div class="pblist" data-pblist style="--top:${top}px"><div class="pbspace" style="height:${d.msgs.length * PBROW}px">${rows.map(x => `<div class="pbrow${x.i === sel ? ' on' : ''}${hits.includes(x.i) ? ' hit' : ''}${x.bad ? ' bad' : ''}" data-pbrow="${x.i}" style="top:${x.i * PBROW}px"><i>#${x.i + 1}</i><span>${esc(sum(x))}</span></div>`).join('')}</div></div>
    <div class="pbdet"><div class="pbh">#${m.i + 1} · ${esc(d.type)} <small>${m.size} bytes</small></div>${pbTree(m.fields)}</div>`;
}

/* ================================================================ documents */
