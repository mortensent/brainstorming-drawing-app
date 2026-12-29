/* ------------------------------------------------------------------ values shared by the whole deck
   deck.values = [{id, name, kind, value, unit, min, max, step, options}]. `value` is the default.
   Slides use one by name, as {Water depth}. An input box in a diagram can be linked to one
   (logic.shared = its id), and then both always agree; any other box can save its result as one.
   While presenting, a change holds until something else changes it or the values are reset. */
const VALUE_KINDS = { number: 'Number', text: 'Text', choice: 'Choice', yesno: 'Yes / No' };
const VALUE_INPUTS = { slider: 'number', number: 'number', switch: 'yesno', choice: 'choice', text: 'text' };
const VAL = { set: new Map(), calc: new Map(), index: null, still: 0, sent: '' };
const valueById = id => (deck?.values || []).find(v => v.id === id);
/* R and r can be two values: the exact name wins, and any other spelling still finds one. */
const valueByName = n => { const t = String(n).trim(), all = deck?.values || []; return all.find(v => v.name.trim() === t) || all.find(v => v.name.trim().toLowerCase() === t.toLowerCase()); };
const valueNumber = n => { const v = valueByName(n), x = v && valueNow(v); return typeof x === 'number' && Number.isFinite(x) ? x : typeof x === 'boolean' ? +x : undefined; };
/* A value worked out by a formula, a trade study or a parts list: v.calc = { t, … }. */
const CALC = { formula: { of: v => 'the formula ' + v.calc.expr, get: v => { const vars = Object.create(null); for (const n of Curves.uses(v.calc.expr)) { const x = valueByName(n) === v ? undefined : valueNumber(n); if (x !== undefined) vars[n] = x; } const x = PlotPrep.formula(v.calc.expr, [], vars); return Array.isArray(x) ? undefined : x; } } };
let calcDepth = 0;
function calcNow(v) { if (calcDepth > 12) return undefined; calcDepth++; try { return CALC[v.calc.t]?.get(v); } catch (_) { return undefined; } finally { calcDepth--; } }
const valuesLive = () => PR.on && !VAL.still;
/* What each value is linked to, and which box works it out. Rebuilt with the deck analysis. */
function valueIndex() {
  if (VAL.index) return VAL.index;
  const from = new Map(), used = new Map(), known = new Set((deck?.values || []).map(v => v.id));
  if (known.size) for (const s of deck.scenes) for (const n of s.c.diagram?.logic?.nodes || []) {
    const id = n.logic.shared; if (!known.has(id)) continue;
    if (VALUE_INPUTS[n.logic.op]) used.set(id, (used.get(id) || 0) + 1); else if (!from.has(id)) from.set(id, { graph: s.c.diagram.logic.id, node: n.id, name: n.name, scene: s.id });
  }
  return VAL.index = { from, used, calc: null };
}
const isWorkedOut = v => !!v.calc || valueIndex().from.has(v.id);
const resultOf = (run, id) => run.errors.has(id) ? undefined : run.nodes.get(id).logic.op === 'ranges' && run.word(id) ? run.word(id) : run.values.get(id);
/* Results with every input at its default, for the editor. A result can feed another diagram. */
function defaultResults() {
  const ix = valueIndex(); if (ix.calc) return ix.calc;
  const out = ix.calc = new Map(); if (!ix.from.size) return out;
  const graphs = [...decisionGraphs().values()].filter(g => g.nodes.some(n => n.logic.shared));
  for (let pass = 0, was = ''; pass < 6; pass++) {
    for (const g of graphs) {
      const run = Decisions.create(g);
      for (const n of g.nodes) if (VALUE_INPUTS[n.logic.op] && out.has(n.logic.shared)) putSetting(run, n.id, out.get(n.logic.shared));
      run.tick(0); for (const [id, f] of ix.from) if (f.graph === g.id) out.set(id, resultOf(run, f.node));
    }
    const now = JSON.stringify([...out]); if (now === was) break; was = now;
  }
  return out;
}
function valueNow(v) {
  if (v.calc) return calcNow(v);
  if (isWorkedOut(v)) return valuesLive() && VAL.calc.has(v.id) ? VAL.calc.get(v.id) : defaultResults().get(v.id);
  return valuesLive() && VAL.set.has(v.id) ? VAL.set.get(v.id) : v.value;
}
const isMoney = u => /^[£$€]$/.test(u || '');
function showValue(v, x = valueNow(v)) {
  if (x === undefined || x === null || x === '') return '—';
  if (typeof x === 'boolean') return x ? 'Yes' : 'No';
  if (typeof x !== 'number') return String(x);
  const unit = v.unit || valueUnit(v), whole = Number.isInteger(x), n = Math.abs(x).toLocaleString('en-GB', isMoney(unit) && !whole ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 4 });
  return (x < 0 ? '−' : '') + (isMoney(unit) ? unit + n : unit === '%' ? n + '%' : n + (unit ? ' ' + unit : ''));
}
/* A result takes the unit of the box that works it out. */
function valueUnit(v) { const f = valueIndex().from.get(v.id), n = f && decisionGraphs().get(f.graph)?.nodes.find(x => x.id === f.node); return n?.logic.unit || ''; }

/* ---- in text */
const TOKEN = /\{([^{}\n]{1,60})\}/g;
const hasToken = t => t && t.includes('{') && deck?.values?.length;
const fillText = t => hasToken(t) ? String(t).replace(TOKEN, (all, n) => { const v = valueByName(n); return v ? showValue(v) : all; }) : t;
/* Chart data takes bare numbers, so a unit or a thousands comma cannot break a row. */
const fillData = t => hasToken(t) ? String(t).replace(TOKEN, (all, n) => { const v = valueByName(n), x = v && valueNow(v); return !v ? all : typeof x === 'number' ? String(x) : showValue(v, x).replace(/[,;\t]/g, ' '); }) : t;
function fillTokens(root) {
  if (!deck?.values?.length || !root.textContent.includes('{')) return;
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), found = [];
  while (walk.nextNode()) if (hasToken(walk.currentNode.data) && !walk.currentNode.parentElement.closest('.dv,.vals,textarea,style')) found.push(walk.currentNode);
  for (const t of found) {
    const svg = t.parentElement.namespaceURI.endsWith('svg'), bits = document.createDocumentFragment(); let at = 0, hit = false;
    for (const m of t.data.matchAll(TOKEN)) {
      const v = valueByName(m[1]); if (!v) continue; hit = true;
      bits.append(t.data.slice(at, m.index)); at = m.index + m[0].length;
      const el = svg ? document.createElementNS('http://www.w3.org/2000/svg', 'tspan') : document.createElement('span');
      el.setAttribute('class', 'val'); el.dataset.val = v.id; el.dataset.raw = m[0]; el.textContent = showValue(v); bits.append(el);
    }
    if (hit) { bits.append(t.data.slice(at)); t.replaceWith(bits); }
  }
}
/* Editing shows what was typed. */
function rawTokens(el) { el.querySelectorAll('.val').forEach(x => x.replaceWith(x.dataset.raw)); el.normalize(); }

/* ---- diagrams and values agree */
const asSetting = (run, id, x) => run.nodes.get(id).logic.op === 'choice' ? Decisions.findRow(run.rowsOf(id), x)?.id : x;
function putSetting(run, id, x) { const y = asSetting(run, id, x); if (y !== undefined && typeof y === typeof run.settings.get(id)) run.settings.set(id, y); }
const readSetting = (run, id) => { const x = run.settings.get(id); return run.nodes.get(id).logic.op === 'choice' ? Decisions.findRow(run.rowsOf(id), x)?.text : x; };
const linkedNodes = run => [...run.nodes.values()].filter(n => n.logic.shared && valueById(n.logic.shared));
/* A box that was moved changes its value; otherwise the value moves the box. Then everything is
   worked out again until the results stop changing. */
function stepValues(now) {
  const runs = [...decisionSession.runs.values()], linked = (deck.values || []).length ? runs.map(r => [r, linkedNodes(r)]).filter(x => x[1].length) : [];
  for (const [run, list] of linked) for (const n of list) {
    if (!VALUE_INPUTS[n.logic.op]) continue;
    const v = valueById(n.logic.shared), last = (run.agreed ??= new Map()), x = readSetting(run, n.id);
    if (last.has(n.id) && last.get(n.id) !== x && !isWorkedOut(v)) VAL.set.set(v.id, x);
  }
  const share = () => { for (const [run, list] of linked) for (const n of list) if (VALUE_INPUTS[n.logic.op]) { putSetting(run, n.id, valueNow(valueById(n.logic.shared))); (run.agreed ??= new Map()).set(n.id, readSetting(run, n.id)); } };
  share(); for (const run of runs) run.tick(now);
  for (let pass = 0; pass < 6; pass++) {
    let moved = false;
    for (const [run, list] of linked) for (const n of list) if (!VALUE_INPUTS[n.logic.op] && valueIndex().from.get(n.logic.shared)?.node === n.id) {
      const x = resultOf(run, n.id); if (!VAL.calc.has(n.logic.shared) || !Object.is(VAL.calc.get(n.logic.shared), x)) { VAL.calc.set(n.logic.shared, x); moved = true; }
    }
    if (!moved) break; share(); for (const [run] of linked) run.tick(now);
  }
  for (const [run, list] of linked) run.locked = new Set(list.filter(n => VALUE_INPUTS[n.logic.op] && isWorkedOut(valueById(n.logic.shared))).map(n => n.id));
  keepValues();
}
/* A drawing in the editor shows what other drawings feed it. */
function seedRun(run) {
  const list = (deck?.values || []).length ? linkedNodes(run).filter(n => VALUE_INPUTS[n.logic.op] && isWorkedOut(valueById(n.logic.shared))) : [];
  if (list.length) { for (const n of list) putSetting(run, n.id, valueNow(valueById(n.logic.shared))); run.tick(0); }
  return run;
}
/* A scenario that opens with a slide changes only the shared values it names. */
function holdShared(run, named = {}) { for (const n of linkedNodes(run)) if (VALUE_INPUTS[n.logic.op] && !(n.id in (named || {}))) run.agreed?.delete(n.id); }
function setValue(id, x) { const v = valueById(id); if (!v || isWorkedOut(v) || !okValue(v, x)) return; VAL.set.set(id, x); }
const okValue = (v, x) => v.kind === 'number' ? Number.isFinite(x) : v.kind === 'yesno' ? typeof x === 'boolean' : v.kind === 'choice' ? (v.options || []).some(o => o.text === x) : typeof x === 'string';

/* ---- keeping them. A pause in the talk or a reload keeps the values; closing the tab does not,
   so one client's figures never greet the next. */
const valueKey = () => 'sidequest.values.' + deck.id;
function keepValues() { if (AUDIENCE) return; try { VAL.set.size ? sessionStorage.setItem(valueKey(), JSON.stringify([...VAL.set])) : sessionStorage.removeItem(valueKey()); } catch (_) {} }
const changedValues = () => (deck.values || []).filter(v => !isWorkedOut(v) && VAL.set.has(v.id) && VAL.set.get(v.id) !== v.value);
function loadValues() {
  VAL.set.clear(); VAL.calc.clear(); VAL.sent = ''; let list = []; try { list = JSON.parse(sessionStorage.getItem(valueKey())) || []; } catch (_) {}
  for (const [id, x] of list) setValue(id, x);
  if (changedValues().length) setTimeout(() => { if (PR.on) toastAct('Using the values from before', 'Reset to defaults', resetValues); }, 400);
}
function resetValues() {
  if (PR.run && VAL.set.size) PR.run.values = [...VAL.set];
  const was = new Map(VAL.set), boxes = [...decisionSession.runs].map(([id, r]) => [id, new Map(r.settings), r.scenario]);
  VAL.set.clear(); for (const run of decisionSession.runs.values()) { run.agreed?.clear(); loadScenario(run, null); }
  stepDecisions();
  toastAct('Everything is back to its defaults', 'Undo', () => {
    for (const [k, x] of was) VAL.set.set(k, x);
    for (const [id, set, sc] of boxes) { const r = decisionSession.runs.get(id); if (!r) continue; for (const [k, x] of set) r.settings.set(k, x); r.scenario = sc; r.agreed?.clear(); }
    if (PR.on) stepDecisions(); else keepValues();
  });
}
/* A slide can set values as it opens. Going back does not set them again. */
function arriveValues(s, how) {
  const sets = Object.entries(s?.sets || {}); if (AUDIENCE || how === 'back' || how === 'return' || !sets.length) return;
  for (const [id, x] of sets) setValue(id, x); stepValues(performance.now());
}

/* ---- on the slide: a table of values, and buttons */
const shownValues = s => { const all = deck.values || []; if (kindOf(s)?.values) return kindOf(s).values(s); return s.c.values ? s.c.values.map(valueById).filter(Boolean) : all; };
/* A question on its own shows no answer until one is tapped. */
const pickedNow = v => valuesLive() && !VAL.set.has(v.id) ? null : valueNow(v);
const valuePick = (v, x) => (v.options || []).map(o => `<button type="button" data-pick="${esc(o.text)}" aria-pressed="${o.text === x}">${esc(o.text)}</button>`).join('');
function valueControl(v, x) {
  const name = `aria-label="${esc(v.name)}"`;
  if (isWorkedOut(v)) return `<output>${esc(showValue(v, x))}</output>`;
  if (v.kind === 'yesno') return `<div class="vseg" role="group" ${name}><button type="button" data-yes="1" aria-pressed="${x === true}">Yes</button><button type="button" data-yes="" aria-pressed="${x === false}">No</button></div>`;
  if (v.kind === 'choice') return (v.options || []).length <= 4 && (v.options || []).reduce((t, o) => t + o.text.length, 0) < 42 ? `<div class="vseg" role="group" ${name}>${valuePick(v, x)}</div>` : `<select ${name}>${(v.options || []).map(o => `<option${o.text === x ? ' selected' : ''}>${esc(o.text)}</option>`).join('')}</select>`;
  if (v.kind === 'text') return `<input type="text" ${name} maxlength="120" value="${esc(x ?? '')}">`;
  const span = Number.isFinite(v.min) && Number.isFinite(v.max) && v.max > v.min, lim = (Number.isFinite(v.min) ? ` min="${v.min}"` : '') + (Number.isFinite(v.max) ? ` max="${v.max}"` : '');
  return (span ? `<input type="range"${lim} step="${v.step > 0 ? v.step : 'any'}" value="${x}" ${name}>` : '') + `<span class="vnum">${isMoney(v.unit) ? `<i>${esc(v.unit)}</i>` : ''}<input type="number"${lim} step="any" value="${x}" ${name}>${v.unit && !isMoney(v.unit) ? `<i>${esc(v.unit)}</i>` : ''}</span>`;
}
const valueNote = v => isWorkedOut(v) ? '' : valuesLive() && VAL.set.has(v.id) && VAL.set.get(v.id) !== v.value ? `<button type="button" data-default title="Back to the default">Default ${esc(showValue(v, v.value))} ↺</button>` : '';
function valuesHTML(s, edit) {
  const list = shownValues(s), one = list.length === 1 && list[0].kind === 'choice' && !isWorkedOut(list[0]);
  if (one) return `<div class="vals tiles n${list[0].options.length}" data-mid="body"><div class="vrow" data-v="${list[0].id}">${valuePick(list[0], pickedNow(list[0]))}</div></div>`;
  return `<div class="vals${list.length > 5 ? ' c2' : ''}${list.length > 10 ? ' tight' : ''}" data-mid="body">${list.map(v => `<div class="vrow${isWorkedOut(v) ? ' made' : ''}${v === list.at(-1) && list.length % 2 ? ' last' : ''}" data-v="${v.id}"><div class="vname"><b>${kindOf(s)?.values ? symbolHTML(v.name) : esc(v.name)}</b><small>${valueNote(v)}</small></div><div class="vctl">${valueControl(v, valueNow(v))}</div></div>`).join('')}${edit ? `<button type="button" class="vadd" data-values-edit>${list.length ? 'Edit values' : '＋ Add the first value'}</button>` : ''}</div>`;
}
const buttonsHTML = s => s.buttons?.length ? `<div class="vbtns${['diagram', 'diagram-notes'].includes(s.template) ? ' up' : ''}">${s.buttons.map((b, i) => `<button type="button" data-vbtn="${i}">${esc(b.label || buttonName(b))}</button>`).join('')}</div>` : '';
const buttonName = b => b.do === 'reset' ? 'Reset to defaults' : b.do === 'go' ? S(b.go) ? 'Open ' + sceneName(S(b.go)) : 'Next slide' : valueById(b.value) ? `${valueById(b.value).name}: ${showValue(valueById(b.value), b.to)}` : 'Button';
function pressButton(s, i, el) {
  const b = s.buttons[i]; if (!b) return;
  if (b.do === 'reset') {
    if (!el.classList.contains('sure')) { el.classList.add('sure'); const was = el.textContent; el.textContent = 'Press again to reset'; setTimeout(() => { if (el.isConnected) { el.classList.remove('sure'); el.textContent = was; } }, 3000); return; }
    el.classList.remove('sure'); el.textContent = b.label || buttonName(b); resetValues();
  } else if (b.do === 'set') { setValue(b.value, b.to); stepDecisions(); }
  if (b.go === 'next') goNext(); else if (S(b.go)) jump(b.go);
}
/* The controls work on the slide being presented or edited, and in the stack on phones. */
function mountValues(root, s, edit) {
  const parts = [...root.querySelectorAll('.vals,.vbtns')]; if (!parts.length) return;
  if (AUDIENCE || VIEWER && edit) { parts.forEach(p => p.querySelectorAll('input,select,button').forEach(b => { b.disabled = true; })); return; }
  const write = (id, x, done) => {
    const v = valueById(id); if (!v || isWorkedOut(v) || !okValue(v, x)) return;
    if (v.kind === 'number') x = Math.min(v.max ?? Infinity, Math.max(v.min ?? -Infinity, x));
    if (!edit) { setValue(id, x); stepDecisions(); } else if (done) mutate(() => { v.value = x; spreadValue(v); });
  };
  for (const p of parts) {
    for (const ev of ['pointerdown', 'pointerup', 'pointermove', 'touchstart', 'touchend', 'dblclick', 'wheel']) p.addEventListener(ev, e => { if (e.target.closest('input,select,button')) e.stopPropagation(); }, { passive: true });
    p.addEventListener('keydown', e => { if (e.key !== 'Escape' && !(e.target.tagName === 'BUTTON' && !['Enter', ' '].includes(e.key))) e.stopPropagation(); if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.target.blur(); });
    p.addEventListener('click', e => {
      e.stopPropagation(); const b = e.target.closest('button'), id = b?.closest('[data-v]')?.dataset.v; if (!b) return;
      if (b.dataset.vbtn !== undefined) { if (!edit) pressButton(s, +b.dataset.vbtn, b); else { st.edSel = null; openSlideProperties('Live'); } }
      else if ('valuesEdit' in b.dataset) openValues(b);
      else if ('default' in b.dataset) { VAL.set.delete(id); stepDecisions(); }
      else if (b.dataset.pick !== undefined) write(id, b.dataset.pick, true);
      else if (b.dataset.yes !== undefined) write(id, !!b.dataset.yes, true);
      if (!edit) b.blur();
    });
    const field = (e, done) => { const f = e.target, id = f.closest('[data-v]')?.dataset.v; if (!id) return; e.stopPropagation();
      const x = ['number', 'range'].includes(f.type) ? f.valueAsNumber : f.value;
      if (f.type === 'range') f.parentElement.querySelector('[type=number]').value = x;
      if (done || f.type === 'range' || f.type === 'text' && !edit) write(id, x, done);
      if (done && !edit) paintValueRows(p, true); };
    p.addEventListener('input', e => field(e, false)); p.addEventListener('change', e => field(e, true));
  }
}
function paintValueRows(root, all) {
  for (const row of root.querySelectorAll('.vrow')) {
    const v = valueById(row.dataset.v); if (!v) continue; const x = valueNow(v), out = row.querySelector('output'), note = row.querySelector('small'), say = valueNote(v);
    if (out && out.textContent !== showValue(v, x)) out.textContent = showValue(v, x);
    if (note && note.dataset.was !== say) { note.dataset.was = say; note.innerHTML = say; }
    for (const f of row.querySelectorAll('input,select')) if (all || document.activeElement !== f) { if (f.value !== String(x ?? '')) f.value = x ?? ''; }
    for (const b of row.querySelectorAll('[data-pick]')) b.setAttribute('aria-pressed', String(b.dataset.pick === (row.parentElement.classList.contains('tiles') ? pickedNow(v) : x)));
    for (const b of row.querySelectorAll('[data-yes]')) b.setAttribute('aria-pressed', String(!!b.dataset.yes === x));
  }
}
function paintTokens(root) { for (const t of root?.querySelectorAll('.val[data-val]') || []) { const v = valueById(t.dataset.val), x = v && showValue(v); if (v && t.textContent !== x) t.textContent = x; } }
const valueStamp = () => deck.values?.length ? JSON.stringify(deck.values.map(v => showValue(v))) : '';
/* Everything on show that uses a value. */
function paintSharedValues() {
  if (!deck.values?.length || !PR.on) return;
  paintTokens(presentEl);
  for (const p of presentEl.querySelectorAll('#pbox .vals,.live-stack .vals')) paintValueRows(p);
  repaintPlots(); paintKinds();
  if (AUDIENCE) return;
  const pack = JSON.stringify([[...VAL.set], [...VAL.calc].map(([k, x]) => [k, x ?? null])]);
  if (pack !== VAL.sent) { VAL.sent = pack; sendValues(); const n = $('#ppanel .notes'); if (n && !presentEl.contains(document.activeElement?.closest?.('#ppanel'))) n.textContent = fillText(S(PR.id).c.notes || '—'); }
}
const sendValues = () => { if (audienceLive || TWIN.on) bc?.postMessage({ t: 'values', set: [...VAL.set], calc: [...VAL.calc] }); };
function receiveValues(m) { VAL.set = new Map(m.set); VAL.calc = new Map(m.calc); paintSharedValues(); }
/* On an upright phone the slide is too small to operate, so its values and buttons go below it. */
function valueStack(s) {
  const K = kindOf(s), list = s.template === 'values' || !!K?.values, btns = s.buttons?.length, more = K?.stack?.(s); if (!list && !btns && !more) return null;
  const el = document.createElement('div'); el.className = 'live-stack value-stack'; el.innerHTML = (list ? valuesHTML(s) : '') + (more ? `<div class="kind-stack">${more}</div>` : '') + buttonsHTML(s); mountValues(el, s, false); if (more) K.mount?.(el.querySelector('.kind-stack'), s, false);
  return { el, paint: () => paintValueRows(el) };
}

/* ---- one definition. Editing a value moves the boxes linked to it, and the other way round. */
function spreadValue(v) {
  for (const s of deck.scenes) for (const n of s.c.diagram?.logic?.nodes || []) {
    if (n.logic.shared !== v.id || !VALUE_INPUTS[n.logic.op]) continue;
    const c = { ...n.logic, value: v.value };
    if (v.kind === 'number') { for (const k of ['min', 'max', 'step']) if (Number.isFinite(v[k])) c[k] = v[k]; if (v.unit) c.unit = v.unit; else delete c.unit; }
    if (v.kind === 'choice') { const own = Decisions.rows(n.logic); c.options = v.options.map(o => ({ id: o.id, text: o.text, ...((x => x && 'value' in x ? { value: x.value } : {})(own.find(r => r.id === o.id) || own.find(r => Decisions.sameText(r.text, o.text)))) })); c.value = v.options.find(o => o.text === v.value)?.id ?? v.options[0]?.id; }
    n.logic = c; n.logicOverride = c;
  }
  VAL.index = null;
}
function boxToValue(n) {
  const v = n && valueById(n.logic.shared), c = n?.logic; if (!v) return;
  if (VALUE_INPUTS[c.op] !== v.kind) { if (VALUE_INPUTS[c.op]) delete c.shared; VAL.index = null; return; }
  if (isWorkedOut(v)) return;
  Object.assign(v, takeFrom(c)); spreadValue(v);
}
function takeFrom(c) {
  const kind = VALUE_INPUTS[c.op];
  if (kind === 'number') return { value: c.value, min: c.min, max: c.max, step: c.step, unit: c.unit || '' };
  if (kind === 'choice') { const list = Decisions.rows(c); return { options: list.map(({ id, text }) => ({ id, text })), value: (Decisions.findRow(list, Decisions.initial(c)) || list[0])?.text || '' }; }
  return { value: kind === 'yesno' ? !!c.value : String(c.value ?? '') };
}
const outputKind = n => n.logic.op === 'ranges' && (n.logic.otherText || Decisions.bands(n.logic).some(b => b.text)) ? 'text' : { number: 'number', string: 'text', boolean: 'yesno' }[Decisions.type(n.logic.op)];
const newValueName = t => { const names = (deck.values || []).map(v => v.name); t = String(t || 'Value').replace(/[{}\n]/g, '').trim().slice(0, 60) || 'Value'; return valueByName(t) ? numberedName(t, names) : t; };
function linkBox(s, id, to) {
  mutate(() => {
    const n = s.c.diagram.logic.nodes.find(x => x.id === id), input = VALUE_INPUTS[n.logic.op], kind = input || outputKind(n); let v = to === '+' ? null : valueById(to);
    if (to === '+') { v = { id: uid('v'), name: newValueName(n.name), kind, value: kind === 'number' ? 0 : kind === 'yesno' ? false : '', ...(input ? takeFrom(n.logic) : {}) }; (deck.values ??= []).push(v); }
    const c = { ...n.logic }; if (v) c.shared = v.id; else delete c.shared; n.logic = c; n.logicOverride = c; VAL.index = null;
    if (v && input) spreadValue(v);
    const b = s.c.diagram.boxes.find(x => x.id === id); if (v && n.logic.op === 'add' && b.w < 180) { b.x -= (200 - b.w) / 2; b.y -= (112 - b.h) / 2; b.w = 200; b.h = 112; }
    syncBlockModel(s);
  });
  const v = valueById(s.c.diagram.logic.nodes.find(x => x.id === id)?.logic.shared); if (to === '+' && v) toast('Any slide can now use {' + v.name + '}');
}
function linkRow(s, id) {
  const n = s.c.diagram.logic?.nodes.find(x => x.id === id), op = n?.logic.op; if (!n || ['button', 'pulse', 'histogram', 'plot'].includes(op)) return null;
  const input = VALUE_INPUTS[op], g = s.c.diagram.logic; if (input && op === 'choice' && Decisions.create(g).follows(id) !== null) return null;
  const kind = input || outputKind(n), el = document.createElement('label'); el.className = 'shared-row';
  el.innerHTML = `${input ? 'Shared value' : 'Save result as'}<select aria-label="${input ? 'Shared value' : 'Save result as'}"><option value="">${input ? 'Only this diagram' : 'Not saved'}</option>${(deck.values || []).filter(v => v.kind === kind || v.id === n.logic.shared).map(v => `<option value="${v.id}"${v.id === n.logic.shared ? ' selected' : ''}>${esc(v.name)}</option>`).join('')}<option value="+">＋ Share with every slide</option></select>`;
  el.querySelector('select').onchange = e => { e.stopPropagation(); linkBox(s, id, e.target.value); };
  return el;
}
/* A new name is followed everywhere it is used. */
function renameValue(v, name) {
  const from = '{' + v.name.toLowerCase() + '}', to = '{' + name + '}', fix = x => {
    if (typeof x === 'string') return x.toLowerCase().includes(from) ? x.replace(TOKEN, m => m.toLowerCase() === from ? to : m) : x;
    if (Array.isArray(x)) return x.map(fix); if (x && typeof x === 'object') { for (const k of Object.keys(x)) if (!['src', 'orig', 'ink'].includes(k)) x[k] = fix(x[k]); } return x; };
  /* formulas name a value without curly brackets */
  const old = v.name, id = /^[\p{L}_][\p{L}\p{N}_]*$/u.test(name) ? name : `[${name}]`, sw = t => typeof t !== 'string' || !Curves.uses(t).includes(old) ? t : t.replaceAll(`[${old}]`, id).replace(/\[[^\]]*\]|"[^"]*"|[\p{L}_][\p{L}\p{N}_]*/gu, m => m === old ? id : m);
  for (const d of Object.values(deck.data || {})) if (d.fn && Curves.needs(d.fn).includes(old)) { d.fn.lines = d.fn.lines.map(l => { const i = l.search(/=(?!=)/); return i < 0 ? sw(l) : l.slice(0, i + 1) + sw(l.slice(i + 1)); }); d.fn.x.from = sw(d.fn.x.from); d.fn.x.to = sw(d.fn.x.to); }
  for (const x of deck.values || []) if (x.calc?.t === 'formula') x.calc.expr = sw(x.calc.expr); for (const r of deck.reqs || []) r.text = fix(r.text);
  for (const s of deck.scenes) { fix(s.c); fix(s.detours); fix(s.buttons || []); } fix(Object.values(deck.data || {}).map(d => sheetsOf(d) || d.sheets)); v.name = name;
}
function valueUses(v) {
  const t = '{' + v.name.toLowerCase() + '}';
  const inData = p => plotSources(p).some(x => (sheetsOf(deck.data?.[x.d] || {}) || deck.data?.[x.d]?.sheets)?.some(q => q.text?.toLowerCase().includes(t)));
  return deck.scenes.filter(s => { const { images, ...c } = s.c; return JSON.stringify(c).toLowerCase().includes(t) || plotsOf(s).some(inData) || s.c.values?.includes(v.id) || fnOf(s) && Curves.needs(fnOf(s)).includes(v.name) || s.c.items?.some(i => reqById(i.req)?.value === v.id) || s.c.diagram?.logic?.nodes.some(n => n.logic.shared === v.id) || v.id in (s.sets || {}) || s.buttons?.some(b => b.value === v.id) || s.route?.graph === 'values' && s.route.node === v.id; });
}
function dropValue(v) {
  deck.values = deck.values.filter(x => x !== v);
  for (const s of deck.scenes) {
    for (const n of s.c.diagram?.logic?.nodes || []) if (n.logic.shared === v.id) { delete n.logic.shared; if (n.logicOverride) delete n.logicOverride.shared; }
    if (s.c.values) s.c.values = s.c.values.filter(x => x !== v.id); if (s.sets) delete s.sets[v.id];
    if (s.buttons) s.buttons = s.buttons.filter(b => b.value !== v.id); if (s.route?.graph === 'values' && s.route.node === v.id) delete s.route;
  }
}

/* ---- the table of values, in the editor */
const unitOptions = u => [...new Set([...Decisions.units, u || ''])].map(x => `<option value="${esc(x)}"${x === (u || '') ? ' selected' : ''}>${esc(x || 'No unit')}</option>`).join('');
const calcRow = v => v.calc.t === 'formula' ? `<div class="vline"><input data-k="expr" value="${esc(v.calc.expr)}" aria-label="Formula" placeholder="[Mass] * 9.81" spellcheck="false"><select data-k="cunit" aria-label="Unit">${unitOptions(v.unit)}</select></div><p>${valueNow(v) === undefined ? 'That does not work out yet. Use value names, with [square brackets] around names with spaces.' : '= ' + esc(showValue(v))}</p>` : `<p>${esc(showValue(v))} · worked out by ${esc(CALC[v.calc.t]?.of(v) || 'something that is gone')}</p>`;
const valueField = (v, x, key) => v.kind === 'yesno' ? `<select data-k="${key}" aria-label="${esc(v.name)}"><option value="1"${x ? ' selected' : ''}>Yes</option><option value=""${x ? '' : ' selected'}>No</option></select>`
  : v.kind === 'choice' ? `<select data-k="${key}" aria-label="${esc(v.name)}">${(v.options || []).map(o => `<option${o.text === x ? ' selected' : ''}>${esc(o.text)}</option>`).join('')}</select>`
  : `<input data-k="${key}" type="${v.kind === 'number' ? 'number' : 'text'}" step="any" value="${esc(x ?? '')}" aria-label="${esc(v.name)}">`;
const readField = (v, f) => v.kind === 'yesno' ? !!f.value : v.kind === 'number' ? f.valueAsNumber : f.value;
function valuesEditor() {
  const el = document.createElement('div'); el.className = 'values-edit'; const open = new Set();
  /* Typing in one field keeps the next one mounted. */
  const soft = fn => { remember(); fn(); VAL.index = null; changed(true); refreshSoft(); };
  const paint = () => {
    const list = deck.values || [];
    el.innerHTML = (list.length ? '' : '<p class="hint">Something the whole presentation shares, such as a name, a number or a choice. Any slide can set it, and any text can show it: type its name in curly brackets, like {Price}.</p>') +
      list.map(v => { const f = valueIndex().from.get(v.id), n = valueUses(v).length;
        return `<div class="vcard" data-id="${v.id}"><div class="vline"><input data-k="name" value="${esc(v.name)}" maxlength="60" aria-label="Name"><small>${n ? n + (n === 1 ? ' slide' : ' slides') : 'Not used yet'}</small><button type="button" data-do="drop" aria-label="Remove ${esc(v.name)}" title="Remove">×</button></div>` +
          (f ? `<p>${esc(showValue(v))} · worked out by <b>${esc(f.name)}</b> on ${esc(sceneName(S(f.scene)))}</p>` : v.calc ? calcRow(v) :
          `<div class="vline"><select data-k="kind" aria-label="Kind">${Object.entries(VALUE_KINDS).map(([k, l]) => `<option value="${k}"${v.kind === k ? ' selected' : ''}>${l}</option>`).join('')}</select><label>Default ${valueField(v, v.value, 'value')}</label>${v.kind === 'number' ? `<select data-k="unit" aria-label="Unit">${[...new Set([...Decisions.units, v.unit || ''])].map(u => `<option value="${esc(u)}"${u === (v.unit || '') ? ' selected' : ''}>${esc(u || 'No unit')}</option>`).join('')}</select>` : ''}</div>` +
          (v.kind === 'number' ? (open.has(v.id) || Number.isFinite(v.min) || Number.isFinite(v.max) ? `<div class="vline">${[['min', 'From'], ['max', 'To'], ['step', 'Steps of']].map(([k, l]) => `<label>${l} <input data-k="${k}" type="number" step="any" value="${v[k] ?? ''}" placeholder="Any"></label>`).join('')}</div>` : '<button type="button" class="vlink" data-do="limits">＋ Limits, for a slider</button>') : '') +
          (v.kind === 'choice' ? `<div class="vopts">${(v.options || []).map((o, i) => `<span><input data-o="${i}" value="${esc(o.text)}" maxlength="90" aria-label="Option ${i + 1}">${v.options.length > 1 ? `<button type="button" data-do="opt-drop" data-i="${i}" aria-label="Remove ${esc(o.text)}">×</button>` : ''}</span>`).join('')}<button type="button" class="vlink" data-do="opt">＋ Option</button></div>` : '')) + '</div>'; }).join('') +
      `<div class="vnew">${Object.entries(VALUE_KINDS).map(([k, l]) => `<button type="button" data-new="${k}">＋ ${l}</button>`).join('')}<button type="button" data-new="formula" title="Worked out from other values">＋ Formula</button></div>${list.length ? '<p class="hint">Show one in any text or chart by typing { and picking it. Link a diagram’s boxes to one in their Details.</p>' : ''}`;
  };
  for (const ev of ['input', 'focusin', 'keydown']) el.addEventListener(ev, e => { e.stopPropagation(); if (ev === 'keydown' && e.key === 'Enter' && e.target.tagName === 'INPUT') e.target.blur(); });
  el.addEventListener('change', e => {
    e.stopPropagation(); const f = e.target, v = valueById(f.closest('[data-id]')?.dataset.id), k = f.dataset.k; if (!v) return;
    if (f.dataset.o !== undefined) { const o = v.options[+f.dataset.o], t = f.value.trim(); if (!t || v.options.some(x => x !== o && Decisions.sameText(x.text, t))) { f.value = o.text; toast(t ? 'That option is already there' : 'An option needs text'); return; }
      soft(() => { const was = o.text; o.text = t; if (v.value === was) v.value = t; for (const s of deck.scenes) { if (s.sets?.[v.id] === was) s.sets[v.id] = t; for (const b of s.buttons || []) if (b.value === v.id && b.to === was) b.to = t; } spreadValue(v); }); paint(); return; }
    if (k === 'name') { const t = f.value.replace(/[{}\n]/g, '').trim(); if (!t || valueByName(t) && valueByName(t) !== v) { f.value = v.name; toast(t ? 'Another value has that name' : 'A value needs a name'); return; } f.value = t; soft(() => renameValue(v, t)); return; }
    if (k === 'expr' || k === 'cunit') { soft(() => { if (k === 'expr') v.calc.expr = f.value.trim(); else v.unit = f.value; }); paint(); return; }
    if (k === 'kind') { mutate(() => { v.kind = f.value; for (const q of ['min', 'max', 'step', 'unit', 'options']) delete v[q]; if (v.kind === 'choice') v.options = [{ id: rowId(), text: 'Option 1' }, { id: rowId(), text: 'Option 2' }]; v.value = v.kind === 'number' ? 0 : v.kind === 'yesno' ? false : v.kind === 'choice' ? 'Option 1' : ''; for (const s of deck.scenes) { if (s.sets) delete s.sets[v.id]; if (s.buttons) s.buttons = s.buttons.filter(b => b.value !== v.id); if (s.route?.graph === 'values' && s.route.node === v.id) delete s.route; for (const n of s.c.diagram?.logic?.nodes || []) if (n.logic.shared === v.id) delete n.logic.shared; } VAL.index = null; }); paint(); return; }
    if (k === 'value') { const x = readField(v, f); if (!okValue(v, x)) { f.value = v.value; return; } soft(() => { v.value = v.kind === 'number' ? Math.min(v.max ?? Infinity, Math.max(v.min ?? -Infinity, x)) : x; spreadValue(v); }); if (v.kind === 'number') f.value = v.value; return; }
    if (k === 'unit') { soft(() => { v.unit = f.value; spreadValue(v); }); return; }
    const x = f.valueAsNumber, next = { ...v, [k]: Number.isFinite(x) ? x : undefined };
    if (next.min >= next.max || k === 'step' && x <= 0) { f.value = v[k] ?? ''; toast(k === 'step' ? 'Steps must be above zero' : '“From” must be below “To”'); return; }
    soft(() => { if (next[k] === undefined) delete v[k]; else v[k] = next[k]; v.value = Math.min(v.max ?? Infinity, Math.max(v.min ?? -Infinity, v.value)); spreadValue(v); }); el.querySelector(`[data-id="${v.id}"] [data-k=value]`).value = v.value;
  });
  el.addEventListener('click', e => {
    e.stopPropagation(); const b = e.target.closest('button'), v = valueById(b?.closest('[data-id]')?.dataset.id); if (!b) return;
    if (b.dataset.new) { const kind = b.dataset.new, n = { id: uid('v'), name: newValueName({ number: 'Number', text: 'Name', choice: 'Choice', yesno: 'Yes or no', formula: 'Result' }[kind]), kind: kind === 'formula' ? 'number' : kind, ...(kind === 'formula' && { calc: { t: 'formula', expr: (deck.values || []).find(v => v.kind === 'number')?.name.replace(/^(?![\p{L}_][\p{L}\p{N}_]*$).*$/u, '[$&]') || '1' } }), value: kind === 'number' || kind === 'formula' ? 0 : kind === 'yesno' ? false : kind === 'choice' ? 'Option 1' : '', ...(kind === 'choice' ? { options: [{ id: rowId(), text: 'Option 1' }, { id: rowId(), text: 'Option 2' }] } : {}) };
      mutate(() => { (deck.values ??= []).push(n); VAL.index = null; }); const live = el.isConnected ? el : document.querySelector('#insp .values-edit'); if (el.isConnected) paint(); const f = (live || el).querySelector(`[data-id="${n.id}"] [data-k=name]`); f?.focus(); f?.select(); f?.scrollIntoView({ block: 'nearest' }); return; }
    if (b.dataset.do === 'limits') { open.add(v.id); paint(); el.querySelector(`[data-id="${v.id}"] [data-k=min]`).focus(); return; }
    if (b.dataset.do === 'drop') { const n = valueUses(v); if (n.length && !confirm(`“${v.name}” is used on ${n.map(sceneName).join(', ')}. Remove it anyway?`)) return; mutate(() => { dropValue(v); VAL.index = null; }); }
    if (b.dataset.do === 'opt') { let i = v.options.length + 1; while (v.options.some(o => Decisions.sameText(o.text, 'Option ' + i))) i++; mutate(() => { v.options.push({ id: rowId(), text: 'Option ' + i }); spreadValue(v); }); }
    if (b.dataset.do === 'opt-drop') mutate(() => { const [o] = v.options.splice(+b.dataset.i, 1); if (v.value === o.text) v.value = v.options[0].text; spreadValue(v); });
    if (el.isConnected) paint();
  });
  paint(); return el;
}
function openValues(at) { const p = UI.open(at, valuesEditor(), { width: 440, cls: 'values-pop', label: 'Values' }); if (p) p.insertAdjacentHTML('afterbegin', '<h5>Values shared by every slide</h5>'); }

/* ---- what one slide does with them */
function slideValues(s) {
  if (VIEWER || AUDIENCE) return; const host = $('#insp'), all = deck.values || [], can = all.filter(v => !isWorkedOut(v));
  if (s.template === 'values' && st.view === 'scene') {
    const box = document.createElement('div'), on = s.c.values; box.className = 'sec value-config'; box.dataset.uiTab = 'Slide';
    box.innerHTML = '<h4>Values on this slide</h4>' + all.map(v => `<label class="chk"><input type="checkbox" data-show="${v.id}"${!on || on.includes(v.id) ? ' checked' : ''}> ${esc(v.name)}</label>`).join('') + '<div class="btns"><button type="button" class="btn sm" data-edit>Edit values</button></div>';
    box.addEventListener('change', e => { e.stopPropagation(); const ids = [...box.querySelectorAll('[data-show]')].filter(x => x.checked).map(x => x.dataset.show); mutate(() => { if (ids.length === all.length) delete s.c.values; else s.c.values = ids; }); });
    box.querySelector('[data-edit]').onclick = e => openValues(e.currentTarget); host.append(box);
  }
  const box = document.createElement('div'); box.className = 'sec value-config'; box.dataset.uiTab = 'Live';
  const pick = (id, cls) => `<select data-${cls} aria-label="Value">${can.map(v => `<option value="${v.id}"${v.id === id ? ' selected' : ''}>${esc(v.name)}</option>`).join('')}</select>`;
  box.innerHTML = `<h4>Values</h4>${can.length ? `<div class="sub-h">When this slide opens, set</div>${Object.entries(s.sets || {}).filter(([id]) => can.some(v => v.id === id)).map(([id, x]) => `<div class="vset" data-set="${id}">${pick(id, 'which')}${valueField(valueById(id), x, 'to')}<button type="button" data-x aria-label="Remove">×</button></div>`).join('')}<button type="button" class="vlink" data-add-set>＋ Set a value</button>
    ` : ''}<div class="sub-h">Buttons on this slide</div>${(s.buttons || []).map((b, i) => `<div class="vbtn-edit" data-b="${i}"><div class="vset"><input data-label value="${esc(b.label || '')}" placeholder="${esc(buttonName(b))}" maxlength="60" aria-label="Button text"><button type="button" data-x aria-label="Remove">×</button></div>${b.do !== 'set' ? '' : `<div class="vset">${pick(b.value, 'which')}${valueById(b.value) ? valueField(valueById(b.value), b.to, 'to') : ''}</div>`}<div class="vset"><select data-then aria-label="Then">${b.do === 'go' ? '' : '<option value="">Then stay on this slide</option>'}<option value="next"${b.go === 'next' ? ' selected' : ''}>${b.do === 'go' ? 'Go' : 'Then go'} to the next slide</option>${deck.scenes.filter(x => x !== s).map(x => `<option value="${x.id}"${b.go === x.id ? ' selected' : ''}>${b.do === 'go' ? 'Go' : 'Then go'} to ${esc((x.hidden ? '' : slideNum(x) + ' · ') + sceneName(x))}</option>`).join('')}</select></div></div>`).join('')}
    <div class="btns">${can.length ? '<button type="button" class="btn sm" data-add="set">＋ Set a value</button>' : ''}<button type="button" class="btn sm" data-add="go">＋ Open a slide</button><button type="button" class="btn sm" data-add="reset">＋ Reset to defaults</button></div><button type="button" class="vlink" data-edit>Edit the shared values…</button>`;
  for (const ev of ['input', 'focusin', 'keydown']) box.addEventListener(ev, e => e.stopPropagation());
  box.addEventListener('change', e => {
    e.stopPropagation(); const f = e.target, set = f.closest('[data-set]')?.dataset.set, b = s.buttons?.[+f.closest('[data-b]')?.dataset.b];
    if ('which' in f.dataset) { const v = valueById(f.value); mutate(() => { if (b) { b.value = v.id; b.to = v.value; } else { if (v.id in s.sets) return; s.sets = Object.fromEntries(Object.entries(s.sets).map(([k, x]) => k === set ? [v.id, v.value] : [k, x])); } }); }
    else if (f.dataset.k === 'to') { const v = valueById(b ? b.value : set), x = readField(v, f); if (!okValue(v, x)) return; mutate(() => { if (b) b.to = x; else s.sets[set] = x; }); }
    else if ('label' in f.dataset) mutate(() => { b.label = f.value.trim(); }); else if ('then' in f.dataset) mutate(() => { if (f.value) b.go = f.value; else delete b.go; });
  });
  box.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return; e.stopPropagation();
    if ('edit' in t.dataset) openValues(t);
    else if ('addSet' in t.dataset) { const v = can.find(x => !(x.id in (s.sets || {}))); if (v) mutate(() => { (s.sets ??= {})[v.id] = v.value; }); else toast('Every value is already set here'); }
    else if (t.dataset.add) mutate(() => { (s.buttons ??= []).push(t.dataset.add === 'reset' ? { do: 'reset' } : t.dataset.add === 'go' ? { do: 'go', go: 'next' } : { do: 'set', value: can[0].id, to: can[0].value }); });
    else if ('x' in t.dataset) mutate(() => { const b = t.closest('[data-b]'), set = t.closest('[data-set]'); if (b) { s.buttons.splice(+b.dataset.b, 1); if (!s.buttons.length) delete s.buttons; } else { delete s.sets[set.dataset.set]; if (!Object.keys(s.sets).length) delete s.sets; } });
  });
  /* Where there is no drawing, what the values do comes first. */
  const live = host.querySelector('.decision-config'); if (live && !s.c.diagram?.logic) live.before(box); else host.append(box);
}

/* ---- typing { offers the values */
let tokenPop = null;
const closeTokens = () => { tokenPop?.el.remove(); tokenPop = null; };
function offerTokens(e) {
  const t = e.target, box = t.isContentEditable ? t.closest('[contenteditable=true]') : t.matches?.('textarea,input[type=text],input:not([type])') ? t : null;
  if (!box || PR.on || VIEWER || !deck?.values?.length || !box.closest('#edbox,#insp,.ui-pop') || box.closest('.values-edit')) return closeTokens();
  const sel = getSelection(), node = box.isContentEditable ? sel.anchorNode : null, text = node ? node.data || '' : box.value || '', at = node ? sel.anchorOffset : box.selectionStart, m = /\{([^{}\n]*)$/.exec(text.slice(0, at));
  const hits = m ? deck.values.filter(v => v.name.toLowerCase().includes(m[1].trim().toLowerCase())).slice(0, 8) : []; if (!hits.length) return closeTokens();
  closeTokens(); const el = document.createElement('div'); el.className = 'token-pop'; el.innerHTML = hits.map((v, i) => `<button type="button" data-t="${i}" class="${i ? '' : 'on'}"><b>${esc(v.name)}</b><span>${esc(showValue(v))}</span></button>`).join('');
  let r; if (node) { const g = document.createRange(); g.setStart(node, m.index); g.setEnd(node, at); r = g.getBoundingClientRect(); } else r = box.getBoundingClientRect();
  document.body.append(el); el.style.left = Math.max(8, Math.min(r.left, innerWidth - el.offsetWidth - 8)) + 'px'; el.style.top = (r.bottom + 6 + el.offsetHeight > innerHeight ? r.top - el.offsetHeight - 6 : r.bottom + 6) + 'px';
  const put = i => { const word = '{' + hits[i].name + '}', rest = text.slice(at).replace(/^\}/, ''), next = text.slice(0, m.index) + word + rest, end = m.index + word.length; closeTokens();
    if (node) { node.data = next; const g = document.createRange(); g.setStart(node, end); g.collapse(true); sel.removeAllRanges(); sel.addRange(g); } else { box.value = next; box.setSelectionRange(end, end); box.dispatchEvent(new Event('input', { bubbles: true })); } };
  el.onpointerdown = ev => { ev.preventDefault(); ev.stopPropagation(); const b = ev.target.closest('[data-t]'); if (b) put(+b.dataset.t); };
  tokenPop = { el, put, i: 0, n: hits.length };
}
document.addEventListener('input', offerTokens, true);
document.addEventListener('focusout', () => setTimeout(closeTokens, 0));
document.addEventListener('keydown', e => {
  if (!tokenPop) return; const k = e.key;
  if (k === 'ArrowDown' || k === 'ArrowUp') { tokenPop.i = (tokenPop.i + (k === 'ArrowDown' ? 1 : -1) + tokenPop.n) % tokenPop.n; [...tokenPop.el.children].forEach((b, i) => b.classList.toggle('on', i === tokenPop.i)); }
  else if (k === 'Enter' || k === 'Tab') tokenPop.put(tokenPop.i); else if (k === 'Escape') closeTokens(); else return;
  e.preventDefault(); e.stopImmediatePropagation();
}, true);

/* ---- a value can choose the next slide */
function valueOutcomes(id) {
  const v = valueById(id), f = v && valueIndex().from.get(id); if (!v) return null;
  if (f) return routeOutcomes(decisionGraphs().get(f.graph), f.node)?.map(o => v.kind === 'yesno' && o.key === 'on' ? { ...o, text: 'Yes' } : v.kind === 'yesno' && o.key === 'off' ? { ...o, text: 'No' } : o) || null;
  return v.kind === 'choice' ? v.options.map(o => ({ key: o.id, text: o.text })) : v.kind === 'yesno' ? [{ key: 'on', text: 'Yes' }, { key: 'off', text: 'No' }] : null;
}
/* On the map, “Within budget: No” says more than “No”. */
const longOutcomes = ref => outcomesOf(ref)?.map(o => valueById(ref.node)?.kind === 'yesno' ? { ...o, long: valueById(ref.node).name + ': ' + o.text } : o);
function valueOutcome(id) {
  const v = valueById(id), f = v && valueIndex().from.get(id); if (!v) return null;
  if (f) return routeOutcome(decisionSession.runs.get(f.graph), f.node);
  const x = valueNow(v); return v.kind === 'choice' ? v.options.find(o => o.text === x)?.id ?? null : v.kind === 'yesno' ? x ? 'on' : 'off' : null;
}
const outcomesOf = ref => ref.graph === 'values' ? valueOutcomes(ref.node) : routeOutcomes(decisionGraphs().get(ref.graph), ref.node);
const outcomeOf = ref => ref.graph === 'values' ? valueOutcome(ref.node) : routeOutcome(decisionSession.runs.get(ref.graph), ref.node);

/* ---- hidden slides: left out of the talk, the agenda, the map and handouts, but there when needed */
function visibleNext(id) { const seen = new Set(); let n = S(id); while (n?.hidden && !seen.has(n.id)) { seen.add(n.id); n = S(n.next); } return n && !n.hidden ? n : null; }
/* Leaving a hidden slide goes back to where it was opened from, and the audience never sees it. */
function trackHidden(from, to, how) { PR.back = to.hidden && !from.hidden && (how === 'jump' || how === 'back') ? from.id : to.hidden && from.hidden ? PR.back : null; }
const QUIET = ['hl', 'live', 'tv', 'plot', 'dv', 'pz', 'wipe', 'kind', 'build', 'cam', 'board'];
if (bc && !AUDIENCE) { const post = bc.postMessage.bind(bc); bc.postMessage = m => { if (!(PR.on && S(PR.id)?.hidden && QUIET.includes(m.t))) post(m); }; }
const trunkNo = id => { const a = A || reA(), i = a.tIdx.get(id); return i === undefined ? 0 : a.T.slice(0, i + 1).filter(s => !s.hidden).length; };
const trunkLen = () => (A || reA()).T.filter(s => !s.hidden).length;
const firstSlide = () => (visibleNext(deck.start) || S(deck.start)).id;
const toggleHidden = s => { mutate(() => { if (s.hidden) delete s.hidden; else s.hidden = true; }); toast(s.hidden ? 'Hidden: skipped when presenting. Open it from ⋯ while presenting.' : 'Shown again'); };
const hideItem = s => ({ label: s.hidden ? 'Show this slide' : 'Hide this slide', d: s.hidden ? 'hidden now' : 'skipped when presenting', fn: () => toggleHidden(s) });
/* The deck as it was during a talk, for its handout. */
function withValues(list, fn) {
  if (!list?.length || !deck.values?.length) return fn();
  const keep = deck; deck = clone(deck); VAL.still++; VAL.index = null;
  try { for (const [id, x] of list) { const v = valueById(id); if (v && okValue(v, x)) { v.value = x; spreadValue(v); } } reA(); return fn(); } finally { deck = keep; VAL.still--; VAL.index = null; reA(); }
}
