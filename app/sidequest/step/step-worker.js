/* Reads a STEP, IGES or BREP file off the page's thread, with OpenCascade
   (occt-import-js). Replies with meshes in millimetres. */
onmessage = async ev => {
  try {
    const occt = await occtimportjs({ wasmBinary: ev.data.wasm });
    const { buffer, ext, fine } = ev.data;
    const params = { linearUnit: 'millimeter', linearDeflectionType: 'bounding_box_ratio', linearDeflection: fine ? 0.0004 : 0.001, angularDeflection: fine ? 0.25 : 0.5 };
    const bytes = new Uint8Array(buffer);
    const r = ext === 'iges' || ext === 'igs' ? occt.ReadIgesFile(bytes, params) : ext === 'brep' ? occt.ReadBrepFile(bytes, params) : occt.ReadStepFile(bytes, params);
    if (!r || !r.success) { postMessage({ error: 'OpenCascade could not read this file.' }); return; }
    const transfer = [];
    const meshes = r.meshes.map(m => {
      const pos = new Float32Array(m.attributes.position.array);
      const nor = m.attributes.normal ? new Float32Array(m.attributes.normal.array) : null;
      const idx = new Uint32Array(m.index.array);
      transfer.push(pos.buffer, idx.buffer);
      if (nor) transfer.push(nor.buffer);
      return { name: m.name, color: m.color, faces: m.brep_faces || [], position: pos, normal: nor, index: idx };
    });
    if (!/^(iges|igs|brep)$/.test(ext || '')) try { stepTree(new TextDecoder('latin1').decode(bytes), r.root, meshes); } catch (_) { /* the tree stays as OpenCascade gave it */ }
    postMessage({ meshes, root: r.root }, transfer);
  } catch (e) {
    postMessage({ error: String(e && e.message || e) });
  }
};

/* occt-import-js names the parts of the top assembly, and gives everything inside a sub-assembly to
   that sub-assembly as loose bodies. The file itself says how they are nested: which product is used
   in which, in order, and how many bodies each has. Where that adds up to the bodies found, they are
   given back to their parts. Where it does not, the tree is left alone. */
function stepTree(text, root, meshes) {
  const E = new Map(), solids = new Set(), pds = new Map(), sdr = new Map(), links = new Map(), uses = new Map(), refs = t => (t.match(/#\d+/g) || []), add = (m, k, v) => (m.get(k) || m.set(k, []).get(k)).push(v);
  const word = t => { const m = /'((?:[^']|'')*)'/g, out = []; let x; while (x = m.exec(t)) out.push(x[1]); return out.map(s => s.replace(/''/g, "'").replace(/\\X2\\([0-9A-F]+)\\X0\\/g, (_, h) => h.match(/.{4}/g).map(c => String.fromCharCode(parseInt(c, 16))).join('')).replace(/\\X\\([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))); };
  const re = /#(\d+)\s*=\s*([A-Z_0-9]*)\s*(\((?:'(?:[^']|'')*'|[^';])*\))\s*;/g; let m; const paint = new Map(), look = new Map();
  while (m = re.exec(text)) {
    const id = '#' + m[1], type = m[2], body = m[3];
    if (/^(MANIFOLD_SOLID_BREP|BREP_WITH_VOIDS|FACETED_BREP)$/.test(type)) solids.add(id);
    else if (/^PRODUCT(_DEFINITION(_FORMATION\w*|_SHAPE|_WITH\w*)?)?$/.test(type) || /SHAPE_REPRESENTATION$/.test(type)) E.set(id, { type, body });
    else if (type === 'STYLED_ITEM') { const a = refs(body); paint.set(a.at(-1), a.slice(0, -1)); }
    else if (/^(PRESENTATION_STYLE|SURFACE_S(TY|I)|FILL_AREA_STYLE|COLOUR_RGB|DRAUGHTING_PRE)/.test(type)) look.set(id, type === 'COLOUR_RGB' ? body.replace(/'(?:[^']|'')*'/g, '').match(/[\d.]+(E[+-]?\d+)?/gi).map(Number) : refs(body));
    else if (type === 'SHAPE_DEFINITION_REPRESENTATION') { const [a, b] = refs(body); sdr.set(a, b); }
    else if (type === 'SHAPE_REPRESENTATION_RELATIONSHIP') { const [a, b] = refs(body.replace(/'(?:[^']|'')*'/g, '')); add(links, a, b); add(links, b, a); }
    else if (type === 'NEXT_ASSEMBLY_USAGE_OCCURRENCE') { const [a, b] = refs(body.replace(/'(?:[^']|'')*'/g, '')); add(uses, a, b); }
  }
  for (const [id, e] of E) if (e.type === 'PRODUCT_DEFINITION_SHAPE') { const pd = refs(e.body.replace(/'(?:[^']|'')*'/g, ''))[0], rep = sdr.get(id); if (rep) add(pds, pd, rep); }
  const nameOf = pd => { const f = refs(E.get(pd).body.replace(/'(?:[^']|'')*'/g, ''))[0], p = E.get(f) && refs(E.get(f).body.replace(/'(?:[^']|'')*'/g, ''))[0], w = E.get(p) ? word(E.get(p).body) : []; return w[1] || w[0] || ''; };
  const own = pd => { const seen = new Set(), todo = [...pds.get(pd) || []]; const n = []; while (todo.length) { const r = todo.pop(); if (seen.has(r)) continue; seen.add(r); for (const x of refs(E.get(r)?.body || '')) if (solids.has(x)) n.push(x); todo.push(...links.get(r) || []); } return n; };
  const made = new Map(), build = (pd, deep = 0) => { if (made.has(pd)) return made.get(pd); if (deep > 40) throw Error('too deep'); const kids = (uses.get(pd) || []).map(c => build(c, deep + 1)), o = own(pd), q = { pd, name: nameOf(pd), own: o, kids, total: o.length + kids.reduce((t, k) => t + k.total, 0), mixed: o.length > 0 && kids.length > 0 || kids.some(k => k.mixed) }; made.set(pd, q); return q; };
  const by = new Map(); for (const [id, e] of E) if (/^PRODUCT_DEFINITION(_WITH\w*)?$/.test(e.type)) { const q = build(id); add(by, q.name, q); }
  const shape = new Map(), jobs = [], same = (pd, list) => { const k = list.map(i => meshes[i].index.length).join(), was = shape.get(pd); if (was === undefined) shape.set(pd, k); return was === undefined || was === k; };
  const colour = ids => { const todo = [...ids || []], seen = new Set(); while (todo.length) { const id = todo.shift(), v = look.get(id); if (!v || seen.has(id)) continue; seen.add(id); if (typeof v[0] === 'number') return v.slice(-3); todo.push(...v); } }, tint = (q, list) => { if (q.own.length === list.length) list.forEach((i, k) => { if (!meshes[i].color) meshes[i].color = colour(paint.get(q.own[k])); }); };
  const plan = (q, list) => { if (!q.kids.length) { tint(q, list); if (!same(q.pd, list)) throw Error('the bodies are in another order'); return { name: q.name, meshes: list, children: [] }; } let at = 0; return { name: q.name, meshes: [], children: q.kids.filter(k => k.total).map(k => plan(k, list.slice(at, at += k.total))) }; };
  const walk = n => { if (n.children?.length) { n.children.forEach(walk); return; } const q = (n.meshes || []).length > 1 && (by.get(n.name) || []).find(q => q.kids.length && !q.mixed && q.total === n.meshes.length); if (q) jobs.push([n, plan(q, n.meshes)]); else if (n.meshes?.length) { const p = by.get(n.name)?.[0]; if (p && !p.kids.length) { tint(p, n.meshes); same(p.pd, n.meshes); } } };
  walk(root); const label = n => { for (const i of n.meshes) if (n.name) meshes[i].name = n.name; n.children.forEach(label); }; for (const [n, p] of jobs) { n.meshes = []; n.children = p.children; p.children.forEach(label); }
}
