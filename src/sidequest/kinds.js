/* ------------------------------------------------------------------ kinds of slide and kinds of item
   A kind of slide registers what it draws and how it behaves here, so the editor, the presenter view,
   the map and the audience window treat every kind the same way:
     html(s, opt)            what is under the title. Also used for small copies, so it must stand still
     setup(s)                fills in a slide that has just been given this layout
     mount(el, s, edit)      makes it work, on the slide being edited or presented
     paint(el, s)            a shared value or the presenter's own state has changed
     steps(s)                how many presses of → it takes before leaving the slide
     press(e, s, p)          a press in the editor. True when it was dealt with
     bar(s, key) act(k, …)   the buttons beside the selected part, and what they do
     menu(e, s) panel(s)     right-click items, and a block for Details
     drop(s, key)            Delete
     stack(s)                the same controls below the slide on an upright phone
   An item is something small that sits on any slide, like a picture: an equation, a requirement, a
   floor plan. s.c.items = [{ id, kind, x, y, w, h, … }]. */
const KINDS = Object.create(null), ITEMS = Object.create(null);
const kindOf = s => KINDS[s?.template] || null, itemsOf = s => s?.c.items || [], itemById = (s, id) => itemsOf(s).find(x => x.id === id);
const itemSel = s => st.view === 'scene' && st.edSel?.startsWith('k:') ? itemById(s, st.edSel.slice(2)) : null, partSel = s => st.view === 'scene' && st.edSel?.startsWith('q:') && kindOf(s) ? st.edSel.slice(2) : null;
const pickPart = key => { st.edSel = key ? 'q:' + key : null; renderEditor(); renderInspector(); };

/* ---- what the presenter has changed on a slide, by slide. It is never saved in the presentation. */
const KV = new Map(), kv = s => KV.get(s.id) || KV.set(s.id, {}).get(s.id), kvLive = (s, opt) => (opt ? opt.present : true) && PR.on ? KV.get(s.id) || {} : {};
const kindLeft = sid => { const v = KV.get(sid); if (v) { delete v.step; delete v.play; delete v.lit; delete v.at; } };
let kindMail = new Set();
function sendKind(sid) { if (AUDIENCE || !bc) return; if (!kindMail.size) requestAnimationFrame(() => { for (const id of kindMail) bc.postMessage({ t: 'kind', sid: id, v: structuredClone(KV.get(id) || {}) }); kindMail = new Set(); }); kindMail.add(sid); }
function setKv(s, patch) { Object.assign(kv(s), patch); paintKinds(s); sendKind(s.id); syncBack(); }
function receiveKind(m) { KV.set(m.sid, m.v); const s = S(m.sid); if (s && PR.id === m.sid) paintKinds(s); }
/* The slide on show, and the controls below it on a phone. */
const kindRoots = s => [pbox?.querySelector(`:scope > .slide[data-sid="${s.id}"]:last-of-type`), presentEl.querySelector('.kind-stack')].filter(Boolean);
function paintKinds(s = S(PR.id)) {
  if (!s || !PR.on) return; const K = kindOf(s);
  for (const el of kindRoots(s)) { K?.paint?.(el, s); for (const it of itemsOf(s)) { const at = el.querySelector(`[data-kid="${CSS.escape(it.id)}"]`); if (at) ITEMS[it.kind]?.paint?.(at, s, it); } }
  paintLayers(s); relight();
}
function kindStep(dir) {
  const s = S(PR.id), n = kindOf(s)?.steps?.(s) || 0; if (AUDIENCE || PR.busy || !n) return false; const at = kv(s).step || 0;
  if (dir > 0 ? at >= n : at <= 0) return false; setKv(s, { step: at + dir, play: 0 }); return true;
}
const kindStepped = () => (KV.get(PR.id)?.step || 0) > 0 && !!kindOf(S(PR.id))?.steps;

/* ---- drawing */
const itemStyle = it => `left:${it.x}px;top:${it.y}px;width:${it.w}px;height:${it.h}px`;
function itemsHTML(s, front, opt) {
  return itemsOf(s).filter(it => ITEMS[it.kind] && (it.z === 'back') !== front).map(it => `<div class="sitem si-${it.kind}${front ? '' : ' back'}${opt.edit && st.edSel === 'k:' + it.id ? ' sel' : ''}" data-mid="k:${it.id}" data-kid="${it.id}" style="${itemStyle(it)}">${ITEMS[it.kind].html(s, it, opt)}${opt.edit ? '<div class="ihandle" title="Drag to resize"></div>' : ''}</div>`).join('');
}
/* Controls on a slide keep their presses to themselves: a click on one does not move on. */
const kindGuard = el => { for (const c of el.querySelectorAll('.kc')) for (const ev of ['pointerdown', 'pointerup', 'pointermove', 'touchstart', 'touchend', 'dblclick', 'keydown']) c.addEventListener(ev, e => { if (ev !== 'keydown' || e.key !== 'Escape') e.stopPropagation(); }, { passive: true }); };
function mountKinds(el, s, edit) {
  const K = kindOf(s); K?.mount?.(el, s, edit); for (const it of itemsOf(s)) { const at = el.querySelector(`[data-kid="${CSS.escape(it.id)}"]`); if (at) ITEMS[it.kind]?.mount?.(at, s, it, edit); }
  if (edit) markLayerPick(el, s); else kindGuard(el);
}
/* A slide that has just been given a layout gets something to start from. */
function setTemplate(s, t) { s.template = t; if (t === 'chart') chartToPlot(deck, s); KINDS[t]?.setup?.(s); }
/* Everything besides the slide itself that its picture depends on. */
const kindStamp = s => [kindOf(s)?.stamp?.(s) || '', ...itemsOf(s).map(it => ITEMS[it.kind]?.stamp?.(s, it) || '')].join('|');

/* ---- in the editor */
function kindPress(e, s, p) {
  if (st.layerPick && layerPress(e, s) || layerChip(e, s)) return true;
  const el = e.target.closest('.sitem'), ih = e.target.closest('.ihandle'), it = el && itemById(s, el.dataset.kid), now = Date.now();
  if (it) {
    e.preventDefault(); if (!ih && edTap && edTap.id === 'k' + it.id && now - edTap.t < 420) { edTap = null; ITEMS[it.kind].edit?.(s, it, slideSelEl() || el); return true; }
    edTap = { id: 'k' + it.id, t: now }; st.edSel = 'k:' + it.id;
    edDrag = { type: ih ? 'iresize' : 'imove', im: it, x0: it.x, y0: it.y, w0: it.w, h0: it.h, p, moved: false, sx: e.clientX, sy: e.clientY, pt: e.pointerType }; renderEditor(); renderInspector(); return true;
  }
  return !!kindOf(s)?.press?.(e, s, p);
}
/* The second of two quick presses on the same thing. Redrawing between them means the browser never reports a double-click. */
function twice(id) { const now = Date.now(), hit = edTap && edTap.id === id && now - edTap.t < 420; edTap = hit ? null : { id, t: now }; return hit; }
function kindMenu(e, s) {
  const el = e.target.closest('.sitem'), it = el && itemById(s, el.dataset.kid);
  if (it) { const K = ITEMS[it.kind]; st.edSel = 'k:' + it.id; renderEditor(); renderInspector(); return [{ h: K.name }, ...(K.menu?.(s, it) || []), { sep: true }, { label: it.z === 'back' ? 'Bring in front of the text' : 'Send behind the text', fn: () => mutate(() => { const q = itemById(slideOf(), it.id); q.z = q.z === 'back' ? 'front' : 'back'; }) }, { label: 'Copy', d: 'Ctrl+C', fn: () => copyNow() }, { sep: true }, { label: 'Delete', d: 'Del', fn: deleteEdSel }]; }
  return kindOf(s)?.menu?.(e, s) || null;
}
const kindSelEl = () => st.edSel?.startsWith('k:') ? $(`#edbox [data-kid="${CSS.escape(st.edSel.slice(2))}"]`) : st.edSel?.startsWith('q:') ? $(`#edbox [data-q="${CSS.escape(st.edSel.slice(2))}"]`) : null;
function kindBar(s, tail) {
  const it = itemSel(s); if (it) return `<span class="ui-name">${ITEMS[it.kind].name}</span>` + (ITEMS[it.kind].bar?.(s, it) || '') + tail;
  const key = partSel(s), html = key && kindOf(s).bar?.(s, key); return html ? html + '<i class="ui-sep"></i>' + uiBtn('more', '⋯', 'More actions') : '';
}
function kindAct(k, at, s) { const it = itemSel(s); if (it) return ITEMS[it.kind].act?.(k, at, s, it); const key = partSel(s); if (key) return kindOf(s).act?.(k, at, s, key); }
function kindDelete(s) {
  const it = itemSel(s); if (it) { mutate(() => { s.c.items = itemsOf(s).filter(x => x.id !== it.id); if (!s.c.items.length) delete s.c.items; st.edSel = null; }); return true; }
  const key = partSel(s); if (key) { kindOf(s).drop?.(s, key); return true; } return false;
}
/* Somewhere free for something of this size: under the title first, then down and across. */
function itemSpot(s, w, h) {
  const box = q => [q.x, q.y, q.x + q.w, q.y + q.h], taken = [...plotsOf(s), ...itemsOf(s), ...(s.c.images || []).filter(i => i.z !== 'back'), ...(['diagram', 'diagram-notes'].includes(s.template) ? s.c.diagram.boxes.filter(b => b.shape !== 'group') : [])].map(box); if (s.c.body && s.template === 'bullets') taken.push([96, 226, 1000, 700]);
  let best = null; for (let y = 226; y <= H - h - 30; y += 30) for (let x = 96; x <= Math.max(96, W - w - 96); x += 40) { const lap = taken.reduce((n, t) => n + Math.max(0, Math.min(x + w, t[2] + 10) - Math.max(x, t[0] - 10)) * Math.max(0, Math.min(y + h, t[3] + 10) - Math.max(y, t[1] - 10)), 0); if (!lap) return { x, y }; if (!best || lap < best.lap) best = { x, y, lap }; }
  return best ? { x: best.x, y: best.y } : { x: 96, y: 226 };
}
function addItem(kind, o = {}, edit = true) {
  const s = slideOf(); if (!s) return null; const w = o.w || 400, h = o.h || 120, it = { id: uid('i'), kind, ...itemSpot(s, w, h), w, h, ...o };
  mutate(() => { (s.c.items ??= []).push(it); st.edSel = 'k:' + it.id; }); if (edit) requestAnimationFrame(() => ITEMS[kind].edit?.(slideOf(), itemById(slideOf(), it.id), slideSelEl())); return it;
}
/* The block a kind adds to Details. */
function kindPanel(s) {
  if (VIEWER || AUDIENCE || st.view !== 'scene') return; const it = itemSel(s), box = document.createElement('div'); box.className = 'sec kind-panel'; box.dataset.uiTab = it ? 'Details' : 'Slide';
  const made = it ? ITEMS[it.kind].panel?.(s, it) : st.edSel ? null : kindOf(s)?.panel?.(s); if (!made && !it) return;
  if (it) box.innerHTML = `<h4>${ITEMS[it.kind].name}</h4>`; if (typeof made === 'string') box.insertAdjacentHTML('beforeend', made); else if (made) box.append(made);
  if (it) $('#insp').prepend(box); else { const at = $('#insp .sec'); at ? at.after(box) : $('#insp').append(box); }
}
/* Text on a slide changed where it stands: a name in a chart, a cell in a table. */
function editHere(el, text, save, o = {}) {
  if (!el) return; el.classList.add('inl'); el.contentEditable = 'plaintext-only'; if (el.contentEditable !== 'plaintext-only') el.contentEditable = 'true'; el.textContent = text; el.focus(); const g = getSelection(), r = document.createRange(); r.selectNodeContents(el); g.removeAllRanges(); g.addRange(r);
  let done = false; const end = (keep, then) => { if (done) return; done = true; const t = el.textContent.replace(/\s+/g, ' ').trim(); el.contentEditable = 'false'; if (keep && t !== text) save(t); else renderEditor(); then?.(); };
  el.addEventListener('blur', () => end(true)); el.addEventListener('pointerdown', e => e.stopPropagation());
  el.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); end(true, o.enter); } else if (e.key === 'Escape') { e.preventDefault(); end(false); } else if (e.key === 'Tab' && o.tab) { e.preventDefault(); const back = e.shiftKey; end(true, () => o.tab(back)); } });
}
/* A change made in a window beside the slide: the window stays, the slide behind it follows. */
let softAt = 0;
function softly(fn) { const now = Date.now(); if (now - softAt > 1500) remember(); softAt = now; fn(); VAL.index = null; changed(true); refreshSoft(); }

/* ---- copies carry what they need from the rest of the presentation: requirements, parts lists */
function packKinds(s) { const out = {}; for (const part of [kindOf(s)?.pack?.(s), ...itemsOf(s).map(it => ITEMS[it.kind]?.pack?.(s, it))]) for (const [k, v] of Object.entries(part || {})) out[k] = Array.isArray(v) ? [...(out[k] || []), ...v] : { ...out[k], ...v }; return out; }
function unpackKinds(c) { for (const r of c.reqs || []) if (!reqById(r.id)) (deck.reqs ??= []).push(clone(r)); for (const [id, b] of Object.entries(c.boms || {})) (deck.boms ??= {})[id] ??= clone(b); }
function pasteItems(c, s) { unpackKinds(c); mutate(() => { for (const x of clone(c.items)) { if (!ITEMS[x.kind]) continue; if (itemById(s, x.id)) { x.id = uid('i'); x.x = clamp(x.x + 40, 0, Math.max(0, W - x.w)); x.y = clamp(x.y + 40, 0, Math.max(0, H - x.h)); } (s.c.items ??= []).push(x); st.view = 'scene'; st.edSel = 'k:' + x.id; } }); }

/* ---- what comes from a file or the clipboard. Names and numbers are escaped where they are drawn;
   this keeps the parts that are not: ids, sizes, and the drawing of a floor plan. */
const SVG_TAGS = new Set('svg g path rect circle ellipse line polyline polygon text tspan defs pattern linearGradient radialGradient stop clipPath mask marker title desc use symbol'.split(' '));
function cleanSvg(t) {
  const doc = new DOMParser().parseFromString(`<svg>${String(t ?? '')}</svg>`, 'text/html'), svg = doc.querySelector('svg'); if (!svg) return '';
  for (const e of [...svg.querySelectorAll('*')]) { if (!SVG_TAGS.has(e.localName)) { e.remove(); continue; } for (const { name, value } of [...e.attributes]) if (/^on/i.test(name) || /href$/i.test(name) && !/^#/.test(value.trim()) || /url\(\s*["']?(?!#)|expression|@import|javascript:/i.test(value)) e.removeAttribute(name); } return svg.innerHTML;
}
const cleanPic = p => p && typeof p === 'object' && Array.isArray(p.layers) ? { ...p, plan: String(p.plan ?? ''), ...Object.fromEntries(['x', 'y', 'w', 'h'].map(k => [k, Number(p[k]) || (k === 'w' || k === 'h' ? 100 : 0)])), base: cleanSvg(p.base), layers: p.layers.map(l => ({ ...l, name: String(l.name ?? ''), svg: cleanSvg(l.svg) })) } : undefined;
const cleanId = v => typeof v === 'string' && /^[\w-]{1,80}$/.test(v) ? v : String(v ?? '').replace(/[^\w-]/g, '').slice(0, 80) || 'x', cleanIds = (o, ...keys) => { if (o && typeof o === 'object') for (const k of keys) if (o[k] !== undefined) o[k] = Array.isArray(o[k]) ? o[k].map(cleanId) : cleanId(o[k]); return o; };
const cleanList = (o, k, ...keys) => { if (o?.[k] === undefined) return; if (!Array.isArray(o[k])) { delete o[k]; return; } o[k] = o[k].filter(x => x && typeof x === 'object'); for (const x of o[k]) cleanIds(x, 'id', ...keys); };
const cleanNum = (o, k) => { if (o[k] !== undefined && !Number.isFinite(o[k])) { const v = typeof o[k] === 'string' && o[k].trim() ? Number(o[k]) : NaN; if (Number.isFinite(v)) o[k] = v; else delete o[k]; } };
function cleanItems(o) { cleanList(o, 'items', 'req'); for (const it of o.items || []) { for (const k of ['x', 'y', 'w', 'h']) it[k] = Number(it[k]) || (k === 'w' || k === 'h' ? 120 : 0); if ('pic' in it && !(it.pic = cleanPic(it.pic))) delete it.pic; } if (o.items) o.items = o.items.filter(it => typeof it.kind === 'string' && Object.hasOwn(ITEMS, it.kind) && (it.kind !== 'plan' || it.pic)); if (o.items && !o.items.length) delete o.items; }
function cleanKinds(d) {
  cleanList(d, 'reqs', 'value', 'at'); if (d.items) cleanItems(d);
  if (d.boms) { const all = {}; for (const [id, b] of Object.entries(typeof d.boms === 'object' ? d.boms : {})) try { all[cleanId(id)] = Object.assign(b, BomShelf.check({ ...b, id: cleanId(id), schemaKind: 'partlist', schemaVersion: 1 })); delete b.schemaKind; delete b.schemaVersion; if (b.model?.pic && !/^data:image\/(jpeg|png|webp);base64,[\w+/=]+$/.test(b.model.pic)) delete b.model.pic; for (const r of b.rows) if (r.st && !['ok', 'ask', 'fix'].includes(r.st)) delete r.st; } catch (_) { /* a list that cannot be read is left out */ } d.boms = all; }
  for (const { c } of d.scenes || []) {
    if (!c) continue; cleanItems(c); cleanList(c, 'layers', 'boxes', 'links'); for (const l of c.layers || []) if (l.plan) cleanIds(l.plan, 'item'); cleanIds(c, 'fnData', 'reqs'); if (c.bom) cleanIds(c.bom, 'id', 'show', 'shut');
    if (c.trade) { if (!Array.isArray(c.trade.criteria) || !Array.isArray(c.trade.options)) delete c.trade; else { cleanList(c.trade, 'criteria'); cleanList(c.trade, 'options'); for (const x of c.trade.criteria) { cleanNum(x, 'weight'); cleanNum(x, 'limit'); x.weight ??= 3; } for (const o of c.trade.options) o.vals = o.vals && typeof o.vals === 'object' ? o.vals : {}; } }
    if (c.seq) { if (!Array.isArray(c.seq.lanes) || !Array.isArray(c.seq.steps)) delete c.seq; else { cleanList(c.seq, 'lanes'); cleanList(c.seq, 'steps', 'from', 'to'); } }
  }
  for (const x of Object.values(d.data || {})) if (x?.fn && (typeof x.fn !== 'object' || !Array.isArray(x.fn.lines))) delete x.fn; return d;
}
