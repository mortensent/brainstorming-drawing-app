/* ------------------------------------------------------------------ several tables from the same data
   A linked table is a whole table of its own: it holds the raw text and its own list of steps, so
   nothing breaks when the table or graph it came from is deleted. Its link says where it came from:

   data[id].link = { raw, sheet     the table with the numbers as they were read, however long the chain
                     from, at       the table it was made from
                     seen: [steps]  the steps that one had then
                     stop           the first step that was left behind, when it was made from part of the list
                     auto }         named after its last change

   New numbers in the raw table reach every table linked to it. New steps in the table it was made
   from do not, until they are asked for. */
const Links = (() => {
  const js = JSON.stringify, SEP = ' › ', gone = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
  const rawOf = d => d?.link && doc.data[d.link.raw] || null, parentOf = d => d?.link && doc.data[d.link.from] || null, rootId = d => rawOf(d) ? d.link.raw : d.id, kids = id => Object.values(doc.data).filter(d => d.link?.raw === id && d.id !== id), madeFrom = id => Object.values(doc.data).filter(d => d.link?.from === id && d.id !== id);
  const own = d => prepOf(d, d.link.sheet), withSteps = (d, sheet, steps) => { const prep = { ...d.prep, [sheet]: steps }; if (!steps.length) delete prep[sheet]; return gone({ ...d, prep: Object.keys(prep).length ? prep : undefined }); };
  /* The steps the parent has now, up to where this table left it. */
  function offered(d) { const q = parentOf(d); if (!q) return null; const { at, stop, seen } = d.link, list = prepOf(q, at); if (!stop) return list; const i = list.findIndex(s => js(s) === stop); return list.slice(0, i >= 0 ? i : seen.length); }
  const stale = d => { const o = offered(d); return !!o && js(o) !== js(d.link.seen); };

  /* ---- names: a linked table is called after its last change until it is given a name */
  const short = d => d.name.includes(SEP) ? d.name.slice(d.name.indexOf(SEP) + SEP.length) : dataName(d), clip = (s, n = 34) => s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;
  function rename() {
    const have = new Set(Object.values(doc.data).filter(d => !d.link?.auto || !rawOf(d)).map(d => d.name));
    for (const d of Object.values(doc.data)) { const r = rawOf(d); if (!r || !d.link.auto) continue; const last = own(d).filter(s => !s.off).at(-1), base = sourceName(r, d.link.sheet) + SEP + (last ? clip(PlotPrep.say(last)) : 'raw data'); let name = base, n = 1; while (have.has(name)) name = `${base} (${++n})`; have.add(name); if (name !== d.name) doc.data[d.id] = { ...d, name }; }
  }

  /* ---- making one */
  function make(id, sheet, steps, seen, stop) {
    const d = doc.data[id], sh = sheetIn(d.sheets, sheet), L = rawOf(d) ? d.link : null, n = uid('d');
    doc.data[n] = gone({ ...withSteps({ id: n, name: '' }, sh.name, steps), from: d.from, sheets: [{ ...sh }], fileId: d.fileId, fn: d.fn, when: d.when, files: !d.parts && d.files ? clone(d.files) : undefined, link: gone({ raw: L ? L.raw : id, sheet: sh.name, from: id, at: sh.name, seen: clone(seen), stop, auto: true }) }); rename(); return n;
  }
  /* A new table and a graph of it, set up like the one on show. `upto` leaves the later steps behind. */
  function branch(id, sheet, upto = null) {
    const all = prepOf(doc.data[id], sheet), steps = clone(upto == null ? all : all.slice(0, upto)), was = dataTable(doc.data[id], sheet), like = current()?.data === id && sheetName(id, current().sheet) === sheet ? current() : plotsOn(id, sheet)[0]; let n;
    Plotter.once(() => {
      adopt(); n = make(id, sheet, steps, steps, upto != null && upto < all.length ? js(all[upto]) : undefined); let q; const now = dataTable(doc.data[n], sheet);
      if (like && was && now) { q = clone(bareplot(like)); q.id = uid('p'); q.data = n; q.sheet = sheet; delete q.name; follow(q, was, now); } else q = plotOf(n, sheet); const i = doc.plots.findIndex(p => p === like); doc.plots.splice(i < 0 ? doc.plots.length : i + 1, 0, q); doc.current = q.id; touch();
    }); refreshAll(); toast(`New table and graph, linked to ${clip(sourceName(rawOf(doc.data[n]), doc.data[n].link.sheet))}`); return n;
  }

  /* ---- a change made while other graphs use the same table */
  const same = (a, b, named) => a === b || (named || a.unit === b.unit) && a.vals.length === b.vals.length && a.vals.every((v, i) => v === b.vals[i]);
  /* Whether a graph of this table would look different: only the columns it uses count. */
  function touches(p, before, now, renamed) { const b = bindPlot(p, before), free = now.cols.map(c => c.name); return before.cols.some((c, i) => { if (b.roles[i] === '-') return false; const k = free.indexOf(renamed?.get(c.name) ?? c.name); if (k < 0) return true; free[k] = null; return !same(c, now.cols[k], renamed); }); }
  /* Gives the graph on show a linked table with the change in it. True when it did. */
  function apart(id, sheet, steps, renamed) {
    const p = current(); if (ghost || !p || p.data !== id) return false; const d = doc.data[id], rest = plotsOn(id, sheet).filter(q => q !== p); if (!rest.length) return false;
    const before = dataTable(d, sheet), now = dataTable(withSteps(d, sheet, steps), sheet); if (!before || !now || !rest.some(q => touches(q, before, now, renamed))) return false; let n;
    mutate(() => { n = make(id, sheet, steps, prepOf(d, sheet)); p.data = n; p.sheet = sheet; follow(p, before, now, renamed); });
    toastAct('Only this graph changed. It has a linked table of its own now', `Change ${rest.length > 1 ? `all ${rest.length + 1}` : 'both'} graphs`, () => join(n, true)); return true;
  }

  /* ---- bringing the parent's changes in. Steps made here stay, in their place where there is one. */
  function pairs(a, b) {
    const A = a.map(s => js(s)), B = b.map(s => js(s)), n = A.length, m = B.length, L = Array.from({ length: n + 1 }, () => Array(m + 1).fill(0)), to = Array(n).fill(-1); for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    for (let i = 0, j = 0; i < n && j < m;) if (A[i] === B[j]) to[i++] = j++; else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++;
    /* a step that was edited: the same kind, in the same gap */
    const used = new Set(to); for (let i = 0; i < n; i++) { if (to[i] >= 0) continue; const lo = i ? Math.max(-1, ...to.slice(0, i)) : -1, hi = to.slice(i + 1).find(x => x >= 0) ?? m; for (let j = lo + 1; j < hi; j++) if (!used.has(j) && a[i].k === b[j].k) { to[i] = j; used.add(j); break; } } return to;
  }
  function merge(seen, mine, theirs) {
    const pm = pairs(seen, mine), pt = pairs(seen, theirs), slot = theirs.map(s => [s]), head = [], tail = [], put = (j, i) => { if (i >= seen.length - 1) { tail.push(mine[j]); return; } while (i >= 0 && pt[i] < 0) i--; i < 0 ? head.push(mine[j]) : slot[pt[i]].push(mine[j]); };
    const edited = (i, j) => js(seen[i]) !== js(mine[j]); seen.forEach((s, i) => { const j = pm[i], t = pt[i]; if (t < 0) return; if (j < 0) slot[t] = []; else if (edited(i, j)) slot[t] = [mine[j]]; });
    mine.forEach((s, j) => { const i = pm.indexOf(j); if (i >= 0) { if (pt[i] < 0 && edited(i, j)) put(j, i - 1); return; } let k = seen.length - 1; while (k >= 0 && !(pm[k] >= 0 && pm[k] < j)) k--; put(j, seen.length ? k : 0); });
    return [...head, ...slot.flat(), ...tail];
  }
  /* Columns the parent has renamed since, so the steps made here still find them. */
  function renames(seen, theirs) { const to = pairs(seen, theirs), out = new Map(), hit = new Set(to); seen.forEach((s, i) => { const a = Prep.named(s), b = to[i] >= 0 && Prep.named(theirs[to[i]]); if (a && b && a !== b) out.set(a, b); }); theirs.forEach((s, j) => { if (!hit.has(j) && s.k === 'name' && s.name) out.set(PlotPrep.label(s.c), s.name); }); return out; }
  function pull(id) {
    const d = doc.data[id], theirs = offered(d); if (!theirs) return; const { sheet, seen } = d.link, renamed = renames(seen, theirs), before = dataTable(d, sheet), same = new Set(seen.map(s => js(s))); let mine = own(d); for (const [a, b] of renamed) mine = mine.map(s => same.has(js(s)) ? s : Prep.retell([s], a, b)[0]);
    doc.data[id] = { ...withSteps(d, sheet, clone(merge(seen, mine, theirs))), link: { ...d.link, seen: clone(theirs) } }; const now = dataTable(doc.data[id], sheet); if (before && now) for (const p of plotsOn(id, sheet)) follow(p, before, now, renamed);
  }
  function update(id) { mutate(() => pull(id)); toastAct(`Updated from ${clip(sourceName(parentOf(doc.data[id]), doc.data[id].link.at))}`, 'Undo', Plotter.undo); }
  /* Everything made from a table, and from those in turn. */
  function below(id, seen = new Set([id])) { return madeFrom(id).filter(d => !seen.has(d.id) && seen.add(d.id)).flatMap(d => [d.id, ...below(d.id, seen)]); }
  function updateBelow(id) { let n = 0; mutate(() => { for (const k of below(id)) if (stale(doc.data[k])) { pull(k); n++; } rename(); }); toastAct(`${plural(n, 'table')} updated`, 'Undo', Plotter.undo); }

  /* ---- back to one shared table. keep: the changes made here go into it, and its other graphs show them. */
  function join(id, keep) {
    const d = doc.data[id], home = parentOf(d) || rawOf(d); if (!home) return; const to = home.id, at = parentOf(d) ? d.link.at : d.link.sheet, sheet = d.link.sheet, was = dataTable(d, sheet), old = dataTable(home, at); if (!was || !old) { toast('The table is still being read'); return; } let n = 0;
    mutate(() => {
      if (keep) doc.data[to] = withSteps(home, at, clone(merge(d.link.seen, own(d), prepOf(home, at)))); const now = dataTable(doc.data[to], at), mine = plotsOn(id, sheet); if (keep) for (const p of plotsOn(to, at)) { follow(p, old, now); n++; }
      for (const p of mine) { p.data = to; p.sheet = at; follow(p, was, now); } const ids = new Map([[id, to]]), spot = w => { if (w.d === id) { w.d = to; w.s = at; } };
      for (const p of doc.plots) for (const k of ['swap', 'over']) if (p[k]) { p[k].forEach(spot); p[k] = p[k].filter(w => !(w.d === p.data && w.s === p.sheet)); if (!p[k].length) delete p[k]; }
      for (const q of Object.values(doc.data)) { let x = q; if (Object.values(q.prep || {}).some(a => a.some(s => s.d === id))) { x = { ...q, prep: clone(q.prep) }; for (const a of Object.values(x.prep)) for (const s of a) if (s.d === id) Object.assign(s, { d: to, s: at }); } if (keep && q.link?.from === id) x = { ...x, link: { ...x.link, from: to, at } }; if (x !== q) doc.data[q.id] = x; }
      const { [id]: out, ...rest } = doc.data; doc.data = rest; rename();
    }); toastAct(keep ? `Linked again: ${n ? `${plural(n, 'other graph')} changed too` : 'they share one table'}` : 'Linked again. The changes made here are gone', 'Undo', Plotter.undo);
  }

  /* ---- new numbers in the raw table. Called once doc.data has them. */
  function spread(id, renamed) {
    const r = doc.data[id]; if (!r) return; for (const d of kids(id)) { const { sheet } = d.link, sh = sheetIn(r.sheets, sheet), before = dataTable(d, sheet); if (!sh) continue; let x = gone({ ...d, fileId: r.fileId, sheets: [{ ...sh, name: sheet }], files: !r.parts && r.files ? clone(r.files) : undefined }), list = own(d), seen = d.link.seen;
      for (const [a, b] of renamed || []) if (a !== b) { list = Prep.retell(list, a, b); seen = Prep.retell(seen, a, b); } x = { ...withSteps(x, sheet, list), link: { ...d.link, seen } }; doc.data[d.id] = x; const now = dataTable(x, sheet); if (before && now) for (const p of plotsOn(d.id, sheet)) follow(p, before, now, renamed); }
    if (renamed) { const r2 = doc.data[id]; for (const d of kids(id)) if (d.link.stop && d.link.from === id) { let s = [JSON.parse(d.link.stop)]; for (const [a, b] of renamed) s = Prep.retell(s, a, b); if (prepOf(r2, d.link.at).some(q => js(q) === js(s[0]))) doc.data[d.id] = { ...d, link: { ...d.link, stop: js(s[0]) } }; } } rename();
  }

  /* ---- what the page shows of it */
  /* Tables in the order of the tabs: each sheet that was read in, then the tables linked to it. */
  function ordered() { const all = Object.values(doc.data), out = [], done = new Set(), put = (d, s) => { out.push({ d, s: s.name, name: sourceName(d, s.name) }); done.add(d.id); }; for (const d of all) { if (rawOf(d)) continue; for (const s of d.sheets) { put(d, s); for (const x of kids(d.id)) if (x.link.sheet === s.name && !done.has(x.id)) put(x, x.sheets[0]); } } for (const d of all) if (!done.has(d.id)) for (const s of d.sheets) put(d, s); return out; }
  const line = d => stale(d) ? `<div class="pg-link"><span>${esc(clip(sourceName(parentOf(d), d.link.at), 40))}, which this was made from, has changed.</span><button type="button" data-h="update">Update this table</button></div>` : '';
  function menu(at, d) {
    const home = parentOf(d) || rawOf(d); if (!home) return []; const name = clip(home.link ? short(home) : sourceName(home, d.link.at), 26);
    return [stale(d) && { label: `Update from ${name}`, d: 'it has changed', fn: () => update(d.id) }, { label: `Relink to ${name}…`, fn: () => openMenu(at, [{ h: 'Share one table again' }, { label: 'Keep the changes made here', d: 'its other graphs get them', fn: () => join(d.id, true) }, { label: 'Drop the changes made here', d: 'use that table as it is', fn: () => join(d.id, false) }]) }];
  }
  return { rawOf, parentOf, rootId, stale, short, rename, branch, apart, merge, update, below, updateBelow, join, spread, ordered, line, menu };
})();
