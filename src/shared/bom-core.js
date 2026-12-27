/* ------------------------------------------------------------------ bills of materials: what is in them and what it adds up to
   A BOM is { id, title, pn, rev, build, spare, cur, leadMax, rows, model, revs }. Its rows are in
   order with a level, so a row's parts are the deeper rows right after it:
     { id, l, pn, name, qty, unit, make: 'make' | 'buy' | '', mfr, mpn, sup, spn, mat, cost, mass (kg), lead (weeks),
       refs, note, out (not fitted), part (its name in the 3D model), x: { other columns }, st, say: [{ t, at }] }
   A figure given on an assembly is used as it stands. Without one, an assembly is the sum of its parts.
   Partlist edits these, and Side quest shows them on slides; both use what is here. */
const Bom = (() => {
  const COLS = [
    { k: 'pn', name: 'Part number', w: 150, re: /^(part ?(number|no|num|#)|p ?\/? ?n|item ?(number|no|code)|component|internal ?(pn|part ?number)|stock ?code|material ?number|number|sku|part)$/ },
    { k: 'name', name: 'Name', w: 230, re: /^(name|description|title|part ?name|item|item ?name|desc|component ?name)$/ },
    { k: 'qty', name: 'Qty', w: 64, num: 1, re: /^(qty|quantity|qnty|count|per ?(assembly|assy|unit)|qty ?per ?\w*|amount|no ?off|quantity ?per ?\w*)$/ },
    { k: 'unit', name: 'Unit', w: 60, re: /^(uom|unit|units|unit ?of ?measure)$/ },
    { k: 'make', name: 'Make or buy', w: 96, re: /^(make ?\/? ?(or ?)?buy|procurement|procurement ?type|source ?type|m ?\/ ?b)$/ },
    { k: 'mfr', name: 'Manufacturer', w: 140, re: /^(manufacturer|mfr|mfg|maker|brand|manufacturer ?name|manufacturer ?1)$/ },
    { k: 'mpn', name: 'Maker\'s number', w: 150, re: /^(mpn|maker'?s ?(part ?)?(number|no)|manufacturer ?(part ?(number|no|num|#)|pn|p ?\/ ?n)( ?1)?|(mfr|mfg)\.? ?(part ?(number|no|#)?|pn|p ?\/ ?n))$/ },
    { k: 'sup', name: 'Supplier', w: 130, re: /^(supplier|vendor|distributor|supplier ?1|supplier ?name)$/ },
    { k: 'spn', name: 'Order code', w: 130, re: /^((supplier|vendor|distributor) ?(part ?(number|no|#)?|pn|p ?\/ ?n)( ?1)?|order ?(code|number))$/ },
    { k: 'mat', name: 'Material', w: 130, re: /^(material|mat|material ?spec|finish ?and ?material)$/ },
    { k: 'cost', name: 'Cost each', w: 100, num: 1, re: /^(unit ?(cost|price)|cost|price|cost ?(each|per ?unit)|price ?(each|per ?unit)|each|std ?cost|standard ?cost|supplier ?unit ?price( ?1)?)$/ },
    { k: 'mass', name: 'Mass each', w: 96, num: 1, re: /^((unit ?)?(mass|weight)( ?each)?)$/ },
    { k: 'lead', name: 'Lead time', w: 92, num: 1, re: /^(lead ?time|lead|lt|leadtime|delivery)$/ },
    { k: 'refs', name: 'References', w: 150, re: /^(designators?|references?|ref ?des|refdes|reference ?designators?|location|refs?)$/ },
    { k: 'note', name: 'Note', w: 200, re: /^(notes?|remarks?|comments?)$/ }];
  const col = k => COLS.find(c => c.k === k), LEVEL = /^(level|lvl|indent|bom ?level|structure ?level|depth|indentation)$/, POS = /^(#|pos|position|find ?(no|number)?|item ?#|line|structure|hierarchy|no)$/, PARENT = /^(parent|parent ?(part|item|number|pn|part ?number)|used ?(in|on)|next ?higher ?assy|nha)$/;
  const clean = t => String(t ?? '').toLowerCase().replace(/[._\-:*]+/g, ' ').replace(/\s+/g, ' ').trim(), norm = t => String(t ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const uid = () => 'r' + Math.random().toString(36).slice(2, 9), round = v => +v.toPrecision(10);

  /* ---- numbers as people write them: "£3.20", "250 g", "10 days" */
  const plain = t => { const m = /-?[\d][\d.,\s]*/.exec(String(t ?? '')); return m ? PlotData.typed(m[0].replace(/\s/g, '').replace(/[.,]$/, '')) : NaN; };
  const MASS = { kg: 1, g: .001, mg: 1e-6, lb: .45359237, lbs: .45359237, oz: .028349523, t: 1000 }, TIME = [[/^mo/, 52 / 12], [/^(d|working d)/, 1 / 7], [/^y/, 52], [/^w/, 1]];
  const mass = (t, unit = 'kg') => { const v = plain(t), u = (/[a-z]+\s*$/i.exec(String(t).trim())?.[0] || unit).trim().toLowerCase(); return Number.isFinite(v) ? round(v * (MASS[u] ?? MASS[unit] ?? 1)) : NaN; };
  const weeks = (t, unit = 'weeks') => { const v = plain(t), u = (/[a-z ]+\s*$/i.exec(String(t).trim())?.[0] || unit).trim().toLowerCase(); return Number.isFinite(v) ? +(v * (TIME.find(q => q[0].test(u))?.[1] ?? 1)).toFixed(2) : /stock/i.test(t) ? 0 : NaN; };
  const read = (k, t, unit) => { t = String(t ?? '').trim(); if (!t) return undefined; if (k === 'mass') { const v = mass(t, unit); return Number.isFinite(v) ? v : undefined; } if (k === 'lead') { const v = weeks(t, unit); return Number.isFinite(v) ? v : undefined; } if (col(k)?.num) { const v = plain(t); return Number.isFinite(v) ? v : undefined; } if (k === 'make') return /^(m|make|made|manufactured|fab)/i.test(t) ? 'make' : /^(b|buy|bought|purchased?)/i.test(t) ? 'buy' : ''; return t; };
  const say = { qty: v => Number.isFinite(v) ? v.toLocaleString('en-GB', { maximumFractionDigits: 4 }) : '', cost: (v, b) => Number.isFinite(v) ? (b?.cur ?? '£') + v.toLocaleString('en-GB', { minimumFractionDigits: v % 1 || v < 1000 ? 2 : 0, maximumFractionDigits: v < .1 ? 4 : 2 }) : '', mass: v => !Number.isFinite(v) ? '' : v && v < 1 ? `${(v * 1000).toLocaleString('en-GB', { maximumSignificantDigits: 4 })} g` : `${v.toLocaleString('en-GB', { maximumSignificantDigits: 5 })} kg`, lead: v => !Number.isFinite(v) ? '' : v === 0 ? 'in stock' : v % 1 ? `${Math.round(v * 7)} days` : `${v} week${v === 1 ? '' : 's'}`, make: v => ({ make: 'Make', buy: 'Buy' })[v] || '' };
  const show = (k, r, b) => k in say ? say[k](r[k], b) : k.startsWith('x:') ? r.x?.[k.slice(2)] ?? '' : r[k] ?? '';

  /* ---- a table from a file or a spreadsheet, whatever its headings are called */
  function readTable(rows) {
    rows = rows.map(r => r.map(c => String(c ?? ''))); const what = h => { const t = clean(h).replace(/\s*[([].*$/, ''); if (LEVEL.test(t)) return 'level'; if (PARENT.test(t)) return 'parent'; if (POS.test(t)) return 'pos'; return COLS.find(c => c.re.test(t))?.k || null; };
    /* the headings are the row that says the most: files often start with a title block */
    let head = 0, best = 0; rows.slice(0, 25).forEach((r, i) => { const n = new Set(r.map(what).filter(Boolean)).size; if (n > best) { best = n; head = i; } }); if (best < 2) return null;
    const H = rows[head], keys = H.map(what), unit = H.map(h => /[([]\s*([a-z]+)\s*[)\]]\s*$/i.exec(h)?.[1]?.toLowerCase()), seen = new Set(); let cur;
    /* the first column of a kind wins; "Item" counts the lines unless it holds words; Altium's Comment is the value or part */
    H.forEach((h, i) => { let k = keys[i]; if (/^item$/.test(clean(h))) { const v = rows.slice(head + 1).map(r => r[i]?.trim()).filter(Boolean); k = v.length && v.every(t => /^[\d.]+$/.test(t)) ? 'pos' : seen.has('name') || keys.some((q, j) => q === 'name' && j !== i) ? 'pn' : 'name'; } if (k && seen.has(k)) k = null; if (k) seen.add(k); keys[i] = k; });
    const review = H.findIndex(h => clean(h) === 'review'), at = k => keys.indexOf(k), comment = H.findIndex(h => clean(h) === 'comment'); if (comment >= 0 && at('pn') < 0 && at('refs') >= 0) keys[comment] = at('mpn') < 0 ? 'mpn' : 'pn';
    const extra = []; H.forEach((h, i) => { if (!keys[i] && h.trim() && !/^(total|ext(ended)?|review)\b/.test(clean(h)) && rows.slice(head + 1).some(r => r[i]?.trim())) { keys[i] = 'x:' + h.trim(); extra.push(h.trim()); } });
    const out = [], parents = new Map(), lead0 = t => /^[\s.\u00a0]*/.exec(t)[0].length; let steps = [];
    for (const r of rows.slice(head + 1)) {
      if (!r.some(c => c.trim())) continue; const o = { id: uid(), l: 0 };
      keys.forEach((k, i) => { const t = (r[i] ?? '').trim(); if (!k || !t || ['level', 'parent', 'pos'].includes(k)) return; if (k.startsWith('x:')) { (o.x ??= {})[k.slice(2)] = t; return; } if (k === 'cost') cur ??= /[£$€¥]/.exec(t)?.[0] || /[£$€¥]/.exec(H[i])?.[0] || { gbp: '£', usd: '$', eur: '€' }[unit[i]]; const v = read(k, ['pn', 'name'].includes(k) ? t.replace(/^[.\s]+(?=\S)/, '') : t, unit[i]); if (v !== undefined && v !== '') o[k] = v; else if (t && col(k).num) o.bad = [...(o.bad || []), `${col(k).name}: ${t}`]; });
      const rv = clean(r[review] ?? ''); if (rv) { const st = Object.keys(ST).find(k => clean(ST[k]) === rv); if (st) o.st = st; }
      if (!o.pn && !o.name && !o.mpn && !o.refs) continue; if (/^(sub ?)?total/i.test(o.pn || o.name || '')) continue;
      const li = at('level'), pi = at('pos'), par = at('parent'), lt = li >= 0 ? r[li].trim() : ''; if (lt) o.l = /^\.*\d+$/.test(lt) ? parseInt(lt.replace(/\./g, ''), 10) : lt.split('.').length - 1; else if (pi >= 0 && /^\d+(\.\d+)+$/.test(r[pi].trim())) o.l = r[pi].trim().split('.').length - 1; else if (par >= 0) o.par = r[par].trim();
      else { const ti = at('pn') >= 0 ? at('pn') : at('name'), d = lead0(r[ti] ?? ''); while (steps.length && steps.at(-1) >= d) steps.pop(); o.l = steps.length; steps.push(d); }
      if (at('qty') < 0) o.qty = o.refs ? refList(o.refs).length : 1; out.push(o);
    }
    if (at('parent') >= 0) nest(out); else { const low = Math.min(...out.map(o => o.l)); let last = -1; for (const o of out) { o.l = Math.min(o.l - low, last + 1); last = o.l; } }
    if (at('pn') >= 0 && at('name') < 0) for (const o of out) o.name ??= '';
    return { rows: out, extra, cur, columns: keys.filter(k => k && !['level', 'parent', 'pos'].includes(k)) };
  }
  /* Rows that name their parent, put in order below it. */
  function nest(rows) { const by = new Map(); for (const r of rows) { const k = norm(r.par); (by.get(k) || by.set(k, []).get(k)).push(r); } const have = new Set(rows.map(r => norm(r.pn || r.name))), out = [], put = (r, l, seen) => { r.l = l; out.push(r); const k = norm(r.pn || r.name); if (seen.includes(k)) return; for (const c of by.get(k) || []) if (k && !out.includes(c)) put(c, l + 1, [...seen, k]); }; for (const r of rows) if ((!norm(r.par) || !have.has(norm(r.par))) && !out.includes(r)) put(r, 0, []); for (const r of rows) if (!out.includes(r)) put(r, 0, []); rows.splice(0, rows.length, ...out); for (const r of rows) delete r.par; }
  /* "R1, R4-R6" → R1 R4 R5 R6 */
  const refList = t => String(t || '').split(/[,;\s]+(?![-–]\s)/).filter(Boolean).flatMap(p => { const m = /^([A-Za-z]+)(\d+)\s*[-–]\s*\1?(\d+)$/.exec(p); return m && +m[3] >= +m[2] && m[3] - m[2] < 500 ? Array.from({ length: m[3] - m[2] + 1 }, (_, i) => m[1] + (+m[2] + i)) : [p]; });

  /* ---- what it adds up to */
  const kidsOf = (rows, i) => { let n = i + 1; while (n < rows.length && rows[n].l > rows[i].l) n++; return n - i - 1; };   /* how many rows are inside row i */
  function calc(b) {
    const rows = b.rows, R = rows.map((r, i) => ({ r, i, up: -1, kids: [], ext: 0 })), stack = []; for (const q of R) { while (stack.length && stack.at(-1).r.l >= q.r.l) stack.pop(); if (stack.length) { q.up = stack.at(-1).i; stack.at(-1).kids.push(q.i); } stack.push(q); }
    for (const q of R) { const n = Number.isFinite(q.r.qty) ? q.r.qty : 1; q.ext = q.r.out ? 0 : n * (q.up < 0 ? 1 : R[q.up].ext); }
    const sum = (q, k) => { let t = 0, miss = 0; for (const c of q.kids) { const x = R[c], n = Number.isFinite(x.r.qty) ? x.r.qty : 1; if (x.r.out) continue; if (Number.isFinite(x[k])) t += n * x[k]; miss += x[k + 'Miss']; } return [round(t), miss]; };
    for (let i = R.length - 1; i >= 0; i--) {
      const q = R[i], r = q.r; for (const k of ['cost', 'mass']) { const own = Number.isFinite(r[k]) ? r[k] : k === 'mass' && Number.isFinite(r.est) ? r.est : NaN; if (q.kids.length) { const [t, miss] = sum(q, k); q[k + 'Sum'] = t; q[k + 'Miss'] = Number.isFinite(own) ? 0 : miss; q[k] = Number.isFinite(own) ? own : miss && !t ? NaN : t; } else { q[k] = own; q[k + 'Miss'] = Number.isFinite(own) || r.out ? 0 : 1; } }
      q.lead = Math.max(Number.isFinite(r.lead) ? r.lead : -1, ...q.kids.filter(c => !R[c].r.out).map(c => R[c].lead)); q.reviewed = !q.kids.length ? r.st === 'ok' : q.kids.every(c => R[c].reviewed) && r.st === 'ok';
    }
    const top = R.filter(q => q.up < 0 && !q.r.out), n = q => Number.isFinite(q.r.qty) ? q.r.qty : 1, add = k => round(top.reduce((t, q) => t + (Number.isFinite(q[k]) ? q[k] * n(q) : 0), 0)), leaves = R.filter(q => !q.kids.length && !q.r.out), lead = Math.max(-1, ...top.map(q => q.lead));
    return { R, total: { cost: add('cost'), mass: add('mass'), costMiss: top.reduce((t, q) => t + q.costMiss, 0), massMiss: top.reduce((t, q) => t + q.massMiss, 0), lead: lead < 0 ? NaN : lead, leadOf: leaves.find(q => q.lead === lead && lead > 0)?.r || null, lines: rows.length, parts: round(leaves.reduce((t, q) => t + q.ext, 0)), kinds: new Set(leaves.map(q => keyOf(q.r))).size, ok: rows.filter(r => r.st === 'ok').length, open: rows.filter(r => r.st === 'ask' || r.st === 'fix').length } };
  }
  const keyOf = r => norm(r.pn || r.mpn || r.name) || r.id, label = r => r.pn && r.name ? `${r.pn} ${r.name}` : r.pn || r.name || r.mpn || r.refs || 'Unnamed line';
  /* Every different part once, with how many a build of `build` needs. */
  function buyList(b, build = b.build || 1, spare = b.spare || 0) {
    const { R } = calc(b), by = new Map(); for (const q of R) { if (q.kids.length || q.r.out) continue; const k = keyOf(q.r), e = by.get(k) || by.set(k, { r: q.r, each: 0, in: new Map(), rows: [] }).get(k); e.each += q.ext; e.rows.push(q.r.id); const up = q.up < 0 ? null : R[q.up].r, n = up ? label(up) : b.title; e.in.set(n, (e.in.get(n) || 0) + q.ext); }
    return [...by.values()].map(e => { const whole = !e.r.unit || /^(ea|each|pcs?|no|off|x|set)$/i.test(e.r.unit), need = e.each * build * (1 + spare / 100), n = whole ? Math.ceil(need - 1e-9) : round(need), cost = e.rows.map(id => b.rows.find(r => r.id === id).cost).find(Number.isFinite); return { ...e, each: round(e.each), need: n, cost, sum: Number.isFinite(cost) ? round(cost * n) : NaN }; });
  }

  /* ---- things worth a look. `m3` is what the 3D model says, when there is one. */
  function checks(b, m3) {
    const { R } = calc(b), out = [], add = (id, t, bad, k) => out.push({ id, t, bad: !!bad, k }), some = k => b.rows.some(r => r[k] !== undefined && r[k] !== ''), use = { mpn: some('mpn'), cost: some('cost'), mass: some('mass'), pn: some('pn'), lead: some('lead') }, limit = b.leadMax ?? 12;
    const by = new Map(); for (const q of R) if (q.r.pn) { const k = norm(q.r.pn); (by.get(k) || by.set(k, []).get(k)).push(q.r); }
    for (const q of R) {
      const r = q.r, leaf = !q.kids.length; if (r.out) continue; for (const t of r.bad || []) add(r.id, `Could not read ${t}`, 1, 'read'); if (use.pn && !r.pn) add(r.id, 'No part number', 1, 'pn'); if (!r.name && !r.pn) add(r.id, 'No name', 1, 'name'); if (!Number.isFinite(r.qty)) add(r.id, 'No quantity, counted as 1', 1, 'qty'); else if (r.qty <= 0) add(r.id, 'The quantity is ' + r.qty, 1, 'qty');
      if (leaf && use.mpn && !r.mpn && r.make !== 'make') add(r.id, 'No maker\'s number', 0, 'mpn'); if (use.cost && q.costMiss && leaf) add(r.id, 'No cost', 0, 'cost'); if (use.mass && q.massMiss && leaf) add(r.id, 'No mass', 0, 'mass'); if (leaf && Number.isFinite(r.lead) && r.lead > limit) add(r.id, `Takes ${say.lead(r.lead)}`, 0, 'lead');
      if (r.refs) { const n = refList(r.refs), dup = n.find((x, i) => n.indexOf(x) !== i); if (Number.isFinite(r.qty) && n.length !== r.qty) add(r.id, `${n.length} references, quantity ${say.qty(r.qty)}`, 1, 'refs'); if (dup) add(r.id, dup + ' is listed twice', 1, 'refs'); }
      if (!leaf) for (const k of ['cost', 'mass']) if (Number.isFinite(r[k]) && q[k + 'Sum'] > 0 && Math.abs(r[k] - q[k + 'Sum']) > .1 * q[k + 'Sum']) add(r.id, `${k === 'cost' ? 'Cost' : 'Mass'} is ${say[k](r[k], b)}, its parts add up to ${say[k](q[k + 'Sum'], b)}`, 0, k);
    }
    for (const list of by.values()) if (list.length > 1) for (const [k, w] of [['name', 'names'], ['mpn', 'maker\'s numbers'], ['cost', 'costs'], ['mass', 'masses'], ['mat', 'materials']]) { const v = new Set(list.map(r => r[k] === undefined ? '' : typeof r[k] === 'number' ? r[k] : norm(r[k])).filter(x => x !== '')); if (v.size > 1) add(list.find(r => r[k] !== undefined && (typeof r[k] === 'number' ? r[k] : norm(r[k])) !== [...v][0])?.id || list[1].id, `${list[0].pn} has ${v.size} different ${w}`, 1, k); }
    const refs = new Map(); for (const q of R) if (q.r.refs && !q.r.out) for (const x of new Set(refList(q.r.refs))) { const k = (q.up < 0 ? '' : R[q.up].r.id) + x; if (refs.has(k) && refs.get(k) !== q.r.id) add(q.r.id, `${x} is also on another line`, 1, 'refs'); refs.set(k, q.r.id); }
    if (m3) { const told = new Set(); for (const q of R) { const g = m3.map.get(q.r.id); if (!g) { if (!q.r.out && !q.kids.length && ![...up(R, q)].some(u => m3.map.has(u.r.id) && !u.kids.length)) add(q.r.id, 'Not in the 3D model', 0, '3d'); continue; } if (told.has(g)) continue; told.add(g); const n = R.filter(x => m3.map.get(x.r.id) === g).reduce((t, x) => t + x.ext, 0); if (n !== g.count) add(q.r.id, `${g.count} in the 3D model, ${say.qty(n)} in the list`, 1, '3d'); } for (const g of m3.extra) out.push({ id: null, g, t: `“${g.name}”${g.count > 1 ? ` × ${g.count}` : ''} is in the 3D model but not in the list`, bad: true, k: '3d' }); }
    return out;
  }
  function* up(R, q) { while (q.up >= 0) yield q = R[q.up]; }

  /* ---- the 3D model: which of its parts is which line. CAD adds an instance number to names, "Bracket:2" or "Bracket<2>". */
  const partName = t => String(t || '').replace(/\s*(:\d+|<\d+>|\(\d+\)|\.\d{3})\s*$/, '').trim();
  function match3d(b, model) {
    const by = new Map(), chain = new Map(), walk = (n, path) => { const name = partName(n.name), k = norm(name); let g = null; if (k && path.length) { g = by.get(k) || by.set(k, { k, name, count: 0, meshes: [], inst: [], leaf: true, in: new Set() }).get(k); g.count++; } const here = g ? [...path, g] : path.length ? path : [null], own = []; for (const m of n.meshes || []) { own.push(m); chain.set(m, here.filter(Boolean)); } for (const c of n.children || []) own.push(...walk(c, here)); if (g) { g.meshes.push(...own); g.inst.push(own); if (n.children?.length) g.leaf = false; for (const p of path) if (p) g.in.add(p); } return own; };
    const root = model.root || { children: [], meshes: model.meshes.map((_, i) => i) }; let top = root; while (!norm(top.name) && !(top.meshes || []).length && top.children?.length === 1) top = top.children[0]; walk(top, []);
    /* A single part: the file's own name is the part. */
    if (!by.size) for (const [i, m] of model.meshes.entries()) { const name = partName(m.name), k = norm(name) || 'body'; const g = by.get(k) || by.set(k, { k, name: name || 'Body', count: 0, meshes: [], inst: [], leaf: true, in: new Set() }).get(k); g.count++; g.meshes.push(i); g.inst.push([i]); chain.set(i, [g]); }
    const G = [...by.values()], has = (a, x) => x.length > 2 && ` ${a} `.includes(` ${x} `), map = new Map(), rowsOf = new Map(), take = (r, g) => { if (!g || map.has(r.id)) return; map.set(r.id, g); (rowsOf.get(g) || rowsOf.set(g, []).get(g)).push(r.id); };
    /* numbers first, for every line. A name on its own only counts for a part no number has claimed. */
    for (const r of b.rows) { const pn = norm(r.pn), mpn = norm(r.mpn), part = norm(partName(r.part)); take(r, part ? by.get(part) : by.get(pn) || by.get(norm(`${r.pn || ''} ${r.name || ''}`)) || by.get(mpn) || pn && G.find(g => has(g.k, pn)) || mpn && G.find(g => has(g.k, mpn))); }
    for (const r of b.rows) { const nm = norm(r.name); if (r.part || !nm || map.has(r.id)) continue; take(r, by.get(nm) && !rowsOf.has(by.get(nm)) ? by.get(nm) : G.find(g => has(g.k, nm) && !rowsOf.has(g))); } const whole = new Set(b.rows.filter((r, i) => !kidsOf(b.rows, i)).map(r => map.get(r.id)).filter(Boolean));
    const extra = G.filter(g => g.leaf && g.meshes.length && !map_has(map, g) && ![...g.in].some(p => whole.has(p))), byMesh = new Map(); for (const [m, list] of chain) for (let i = list.length - 1; i >= 0; i--) if (rowsOf.has(list[i])) { byMesh.set(m, rowsOf.get(list[i])); break; }
    return { map, extra, byMesh, groups: G };
  }
  const map_has = (map, g) => { for (const x of map.values()) if (x === g) return true; return false; };
  /* The bodies a line stands for: its own, or those of the parts inside it. */
  function meshesOf(b, m3, id) { const i = b.rows.findIndex(r => r.id === id); if (i < 0 || !m3) return []; const g = m3.map.get(id); if (g?.meshes.length) return g.meshes; return [...new Set(b.rows.slice(i + 1, i + 1 + kidsOf(b.rows, i)).flatMap(r => m3.map.get(r.id)?.meshes || []))]; }
  /* A parts list made from the structure of the model: the same part twice in an assembly is one line. */
  function fromModel(model) {
    const rows = [], root = model.root || { children: [] }; let top = root; while (!norm(top.name) && !(top.meshes || []).length && top.children?.length === 1) top = top.children[0];
    const put = (n, l) => { const by = new Map(); for (const c of n.children || []) { const name = partName(c.name) || 'Part', k = norm(name); if (by.has(k)) by.get(k).n++; else by.set(k, { c, name, n: 1 }); } for (const { c, name, n: q } of by.values()) { const m = /^([A-Z]{0,5}[-_]?\d[\w-]*\d[\w-]*|[A-Z]{1,5}[-_ ]\d[\w-]*)[\s_-]+(.+)$/i.exec(name); rows.push({ id: uid(), l, ...(m ? { pn: m[1], name: m[2].replace(/_/g, ' ') } : { name }), qty: q, part: name }); if (c.children?.length) put(c, l + 1); } };
    put(top, 0); if (!rows.length) for (const n of new Set(model.meshes.map(m => partName(m.name) || 'Part'))) rows.push({ id: uid(), l: 0, name: n, qty: model.meshes.filter(m => (partName(m.name) || 'Part') === n).length, part: n }); return { rows, title: partName(top.name) };
  }
  /* Mass of what the model shows, where the material is known: volume times density. */
  const DENSITY = [[/stainless|\b(304|316)\b/, 8], [/steel|iron|\b(s235|s275|s355|en ?24|4140|8\.8|10\.9)\b/, 7.85], [/titan|ti-?6/, 4.43], [/alumin|\b(6061|6082|7075|5083|5052|2024)\b|dural/, 2.7], [/brass/, 8.5], [/bronze/, 8.8], [/copper/, 8.96], [/nylon|\bpa ?(6|12|66)\b/, 1.14], [/\babs\b/, 1.05], [/\bpla\b/, 1.24], [/petg/, 1.27], [/polycarb|\bpc\b/, 1.2], [/acetal|\bpom\b|delrin/, 1.41], [/ptfe|teflon/, 2.2], [/peek/, 1.32], [/acrylic|pmma/, 1.18], [/fr-?4|\bpcb\b/, 1.85], [/glass/, 2.5], [/rubber|epdm|nbr|silicone/, 1.15], [/carbon|cfrp/, 1.6], [/oak|plywood|wood/, .65]], densityOf = t => DENSITY.find(d => d[0].test(String(t || '').toLowerCase()))?.[1];
  const volumes = new WeakMap(), volume = m => { if (!volumes.has(m)) volumes.set(m, volumeOf(m)); return volumes.get(m); };
  function volumeOf(m) { const p = m.position, x = m.index; let v = 0; for (let i = 0; i < x.length; i += 3) { const a = x[i] * 3, b = x[i + 1] * 3, c = x[i + 2] * 3; v += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]); } return Math.abs(v) / 6; }
  /* One of a line, in kg, or nothing when the material or the shape is not known. mm³ × g/cm³ = 1e-6 kg. */
  function estimate(r, m3, model) { const d = densityOf(r.mat), g = m3?.map.get(r.id); if (!d || !g?.inst[0]?.length) return undefined; return +(g.inst[0].reduce((t, i) => t + volume(model.meshes[i]), 0) * d * 1e-6).toPrecision(4); }

  /* ---- versions */
  const WATCH = ['name', 'qty', 'unit', 'make', 'mfr', 'mpn', 'sup', 'spn', 'mat', 'cost', 'mass', 'lead', 'refs', 'out'];
  /* Where a line sits counts too: the same screw in two assemblies is two lines. */
  const paths = rows => { const out = new Map(), stack = [], n = new Map(); for (const r of rows) { stack.length = Math.min(stack.length, r.l); stack[r.l] = keyOf(r); let k = stack.slice(0, r.l + 1).join(' › '); n.set(k, (n.get(k) || 0) + 1); if (n.get(k) > 1) k += '#' + n.get(k); out.set(k, r); } return out; };
  function diff(a, b) {
    const A = paths(a), B = paths(b), out = [], left = new Map(), free = [...A].filter(([k]) => !B.has(k)).map(([, r]) => r), change = (r, was) => WATCH.filter(k => (r[k] ?? '') !== (was[k] ?? '')).map(k => ({ k, from: was[k], to: r[k] }));
    for (const [k, r] of B) { const was = A.get(k) || free.find(x => x.id === r.id && !left.has(x)); if (!was) { out.push({ kind: 'added', r }); continue; } left.set(was, 1); const what = change(r, was); if ((was.pn || '') !== (r.pn || '')) what.unshift({ k: 'pn', from: was.pn, to: r.pn }); if (what.length) out.push({ kind: 'changed', r, was, what }); }
    for (const r of free) if (!left.has(r)) out.push({ kind: 'removed', r }); return out;
  }
  /* A newer export of the same list: lines keep their review unless something about them changed. */
  function update(rows, fresh) {
    const was = paths(rows), out = []; let kept = 0, reset = 0; for (const [k, r] of paths(fresh)) { const o = was.get(k); if (!o) { out.push(r); continue; } const n = { ...r, id: o.id }; if (o.mass === undefined && Number.isFinite(o.est) && Math.abs(n.mass - o.est) < 1e-6) delete n.mass; for (const q of ['say', 'part', 'st', 'by']) if (o[q] !== undefined && n[q] === undefined) n[q] = o[q]; for (const q of WATCH) if (n[q] === undefined && o[q] !== undefined && q !== 'out') n[q] = o[q]; if (n.note === undefined && o.note) n.note = o.note; if (n.st === 'ok' && WATCH.some(q => (n[q] ?? '') !== (o[q] ?? ''))) { delete n.st; reset++; } kept++; out.push(n); } return { rows: out, kept, reset };
  }

  /* ---- out again */
  const cell = v => { let t = String(v ?? ''); if (/^[=+@]|^-\D/.test(t)) t = "'" + t; return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; }, sheet = rows => rows.map(r => r.map(cell).join(',')).join('\r\n');
  const used = b => [...COLS.filter(c => ['pn', 'name', 'qty'].includes(c.k) || b.rows.some(r => r[c.k] !== undefined && r[c.k] !== '')).map(c => c.k), ...(b.extra || []).map(n => 'x:' + n)];
  const headOf = (k, b) => k === 'cost' ? `Cost each (${b.cur || '£'})` : k === 'mass' ? 'Mass each (kg)' : k === 'lead' ? 'Lead time (weeks)' : k.startsWith('x:') ? k.slice(2) : col(k).name, ST = { ok: 'OK', ask: 'Question', fix: 'Change needed' };
  function toCsv(b) { const { R } = calc(b), ks = used(b), rev = b.rows.some(r => r.st || r.say?.length); return sheet([['Level', ...ks.map(k => headOf(k, b)), 'Total qty', ...(ks.includes('cost') ? [`Total cost (${b.cur || '£'})`] : []), ...(ks.includes('mass') ? ['Total mass (kg)'] : []), ...(rev ? ['Review', 'Remarks'] : [])], ...R.map(q => [q.r.l + 1, ...ks.map(k => k.startsWith('x:') ? q.r.x?.[k.slice(2)] ?? '' : k === 'make' ? say.make(q.r.make) : q.r[k] ?? (k === 'mass' && !q.kids.length ? q.r.est : undefined) ?? ''), round(q.ext), ...['cost', 'mass'].filter(k => ks.includes(k)).map(k => Number.isFinite(q[k]) ? round(q[k] * q.ext) : ''), ...(rev ? [ST[q.r.st] || '', (q.r.say || []).map(s => s.t).join(' / ')] : [])])]); }
  function buyCsv(b, build, spare) { const ks = used(b).filter(k => !['qty', 'refs', 'make'].includes(k) && !k.startsWith('x:')); return sheet([[...ks.map(k => headOf(k, b)), 'In one', 'To buy', `Total cost (${b.cur || '£'})`, 'Used in'], ...buyList(b, build, spare).map(e => [...ks.map(k => e.r[k] ?? ''), e.each, e.need, Number.isFinite(e.sum) ? e.sum : '', [...e.in].map(([n, q]) => `${n} × ${q}`).join('; ')])]); }
  return { COLS, col, norm, read, show, say, readTable, kidsOf, calc, buyList, checks, match3d, meshesOf, fromModel, estimate, densityOf, diff, update, toCsv, buyCsv, used, headOf, label, keyOf, refList, uid, ST };
})();

/* ------------------------------------------------------------------ Partlist's documents, as both apps see them
   partlist.bom.<id> one BOM, partlist.index [{ id, title, rev, updated, lines, example }], newest first. */
const BomShelf = (() => {
  const KEY = 'partlist.bom.', INDEX = 'partlist.index', read = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (_) { return null; } };
  const list = () => { const a = read(INDEX); return Array.isArray(a) ? a.filter(x => x && typeof x.id === 'string') : []; };
  function check(d) {
    if (!d || typeof d !== 'object' || d.schemaKind !== 'partlist') throw Error('This is not a Partlist file'); if (d.schemaVersion !== 1) throw Error('This parts list needs a newer version of Partlist'); if (!/^[\w-]{1,80}$/.test(d.id) || !Array.isArray(d.rows)) throw Error('This parts list is damaged');
    let last = -1; const seen = new Set(); for (const r of d.rows) { if (!r || typeof r !== 'object') throw Error('A line in this parts list is damaged'); if (!/^[\w-]{1,80}$/.test(r.id) || seen.has(r.id)) r.id = Bom.uid(); seen.add(r.id); r.l = Math.max(0, Math.min(last + 1, Math.round(+r.l) || 0)); last = r.l; for (const k of ['qty', 'cost', 'mass', 'lead', 'est']) if (r[k] !== undefined && !Number.isFinite(r[k])) delete r[k]; }
    if (d.model && !/^[\w-]{1,80}$/.test(d.model.fileId || '')) delete d.model; d.title = String(d.title || 'Untitled').slice(0, 200); return d;
  }
  const load = id => { const d = read(KEY + id); if (!d) return null; try { return check(d); } catch (_) { return null; } };
  const save = d => saveIndexed(KEY + d.id, d, INDEX, { id: d.id, title: d.title, rev: d.rev || '', updated: d.updated, lines: d.rows.length, ...(d.model && { model: true }), ...(d.example && { example: true }) });
  function remove(id) { localStorage.removeItem(KEY + id); localStorage.setItem(INDEX, JSON.stringify(list().filter(x => x.id !== id))); }
  const blank = title => ({ schemaKind: 'partlist', schemaVersion: 1, id: 'b' + Math.random().toString(36).slice(2, 10), title, rev: 'A', updated: Date.now(), build: 1, cur: '£', rows: [] });
  /* What a presentation carries: no remarks, no earlier versions. */
  const forDeck = d => { const { revs, schemaKind, schemaVersion, updated, example, about, ...b } = d; return { ...b, rows: d.rows.map(({ say, by, note, ...r }) => r) }; };
  const version = d => { const t = JSON.stringify(forDeck(d)); let h = 5381; for (let i = 0; i < t.length; i++) h = (h * 33 ^ t.charCodeAt(i)) >>> 0; return h.toString(36) + t.length.toString(36); };
  /* A model may be shared by a list, its copies and slides. */
  const uses = fileId => { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^(partlist\.bom|sidequest\.deck)\./.test(k) && localStorage.getItem(k).includes(fileId)) return true; } return false; };
  return { KEY, INDEX, list, check, load, save, remove, blank, forDeck, version, uses };
})();
