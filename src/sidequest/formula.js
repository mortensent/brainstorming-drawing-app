/* ------------------------------------------------------------------ equations, and curves drawn from them
   The Formula layout sets an equation, the sliders for what is in it, and the plot it draws side by
   side. The equation belongs to a data set (deck.data[id].fn), so any plot can use it, and its letters
   are the deck's shared values. An equation on its own is an item that can go on any slide. */
const fnOf = s => deck.data?.[s?.c.fnData]?.fn || null;
const symbolHTML = n => /^[\p{L}_][\p{L}\p{N}_]*$/u.test(n) && (n.length < 3 || /_|\d$/.test(n) || Equation.GREEK[n]) ? `<span class="eqn"><math>${Equation.name(n)}</math></span>` : esc(n);
/* An equation at the largest size that fits its box. */
function eqHTML(text, w, h, max = 64) { const e = Equation.render(text || 'y = m*x + c'); return `<div class="eqn" role="math" aria-label="${esc(text)}" style="font-size:${clamp(Math.min(max, w / (e.w * 1.06 + .3), h / e.h), 12, max).toFixed(1)}px">${e.lines.map(l => `<div>${l}</div>`).join('')}</div>`; }
const fnValue = n => valueNumber(n);
/* Numbers the equation works out on the way, such as a time constant, shown under it. */
const fnNumbers = fn => { const w = Curves.work(fn, fnValue); return w.numbers.map(l => `<span><i>${symbolHTML(l.name)}</i> = <b>${esc(tidyNum(l.number))}</b> ${esc(l.unit)}</span>`).join('') + w.errors.slice(0, 2).map(t => `<span class="bad">${esc(t)}</span>`).join(''); };

/* Every letter without a value becomes one, with a range to slide over. */
function giveValues(fn) { const made = []; for (const n of Curves.needs(fn)) if (!(deck.values || []).some(v => v.name === n)) { const v = { id: uid('v'), name: n, kind: 'number', value: 1, min: 0, max: 10, step: .1, unit: '' }; (deck.values ??= []).push(v); made.push(v); } VAL.index = null; return made; }
const fnValues = fn => Curves.needs(fn).map(n => (deck.values || []).find(v => v.name === n) || valueByName(n)).filter(v => v?.kind === 'number');
/* The plot keeps its columns in step with the curves of the formula. */
function fitPlots(id) {
  const d = deck.data[id], t = dataTable(d, ''); d.sheets = [{ name: '', text: fnText(d) }]; if (!t?.cols.length) return;
  for (const s of deck.scenes) for (const p of plotsOf(s)) if (p.data === id) { const was = p.cols || [], keep = p.opt?.col || {}, col = {}; t.cols.forEach((c, i) => { const k = was.length === t.cols.length ? i : was.indexOf(c.name); if (keep[k]) col[i] = keep[k]; }); const role = i => { const k = was.length === t.cols.length ? i : was.indexOf(t.cols[i].name); return i && k > 0 ? p.roles[k] : i ? 'y' : 'x'; }; p.roles = t.cols.map((c, i) => role(i)); p.cols = t.cols.map(c => c.name); p.opt = { ...p.opt, ...(Object.keys(col).length ? { col } : {}) }; if (!Object.keys(col).length) delete p.opt.col; p.errOf = {}; }
}
function newFormula(fn) {
  const id = uid('d'), preset = fn.set || {}; delete fn.set; (deck.data ??= {})[id] = { id, name: 'Formula', from: 'formula', fn, sheets: [{ name: '', text: '' }] };
  for (const v of giveValues(fn)) Object.assign(v, preset[v.name] || {}); const t = dataTable(deck.data[id], '');
  deck.data[id].sheets[0].text = fnText(deck.data[id]); return { id, plot: { id: uid('p'), data: id, sheet: '', type: 'line', cols: t.cols.map(c => c.name), roles: t.cols.map((c, i) => i ? 'y' : 'x'), errOf: {}, opt: {} } };
}
const FN_START = () => ({ x: { name: 't', unit: 'ms', from: '0', to: '50' }, n: 241, lines: ['tau (ms) = R*C', 'v_C (V) = V*(1 - exp(-t/tau))'], set: { R: { value: 10, min: 1, max: 47, step: 1, unit: 'kΩ' }, C: { value: 1, min: .1, max: 4.7, step: .1, unit: 'µF' }, V: { value: 5, min: 1, max: 12, step: .5, unit: 'V' } } });
const FN_BOX = { x: 640, y: 226, w: 864, h: 610 };

KINDS.formula = {
  html(s, opt) {
    const fn = fnOf(s); if (!fn) return `<div class="splot-none"${opt.edit ? ' data-fx' : ''}>${opt.edit ? '<b>Write a formula</b><span>Click to write it. The curve, the equation and its sliders follow</span>' : ''}</div>`;
    return `<div class="fx${opt.edit ? ' can' : ''}"><div class="fx-eq"${opt.edit ? ' data-fx data-q="fx" title="Double-click to change the formula"' : ''}>${eqHTML(Curves.equation(fn), 490, 210, 46)}</div><div class="fx-num">${fnNumbers(fn)}</div>${valuesHTML(s, false)}</div>`;
  },
  values: s => fnOf(s) ? fnValues(fnOf(s)) : [],
  setup(s) { if (fnOf(s)) return; const { id, plot } = newFormula(FN_START()); s.c.fnData = id; s.c.plots = [...plotsOf(s), { ...plot, ...FN_BOX }]; if (!s.c.title || s.c.title === 'New slide') s.c.title = 'Charging a capacitor'; },
  press(e, s) { if (!e.target.closest('[data-fx]')) return false; e.preventDefault(); if (!fnOf(s) || twice('fx')) openFormula(e.target.closest('[data-fx]'), s, s.c.fnData); else pickPart('fx'); return true; },
  bar: () => `<span class="ui-name">Formula</span>` + uiBtn('fx', 'Edit the formula'), act: (k, at, s) => openFormula(slideSelEl() || at, s, s.c.fnData),
  menu: (e, s) => e.target.closest('.fx') ? [{ h: 'Formula' }, { label: 'Edit the formula…', d: 'double-click', fn: () => openFormula($('#edbox .fx-eq'), s, s.c.fnData) }, { label: 'Ranges of the sliders…', fn: () => openFormula($('#edbox .fx-eq'), s, s.c.fnData) }] : null,
  paint(el, s) { const fn = fnOf(s), at = el.querySelector('.fx-num'), h = fn && fnNumbers(fn); if (at && at.dataset.was !== h) { at.dataset.was = h; at.innerHTML = h; } },
  panel: s => { const b = document.createElement('div'); b.innerHTML = `<h4>Formula</h4><p class="hint">The letters are values shared by the whole presentation: move one while presenting and the curve follows.</p><div class="btns"><button type="button" class="btn sm primary">Edit the formula…</button></div>`; b.querySelector('button').onclick = e => openFormula(e.currentTarget, s, s.c.fnData); return b; },
  stamp: s => JSON.stringify(fnOf(s))
};

/* ---- the window the formula is written in */
const FN_HELP = 'Write one line for each curve, such as v_C (V) = V*(1 - exp(-t/tau)). A line that does not use the bottom axis is a number the others can use. ^ is a power, _ a subscript, and sqrt, exp, ln, sin, abs, min, max and if(test, a, b) all work.';
function openFormula(at, s, id) {
  if (!id) { mutate(() => KINDS.formula.setup(s)); id = s.c.fnData; at = $('#edbox .fx-eq') || at; }
  const d = () => deck.data?.[id], el = document.createElement('div'); if (!d()?.fn) return;
  const paintVars = () => { const list = Curves.needs(d().fn).map(n => [n, (deck.values || []).find(v => v.name === n) || valueByName(n)]); $('.fxe-vars', el).innerHTML = list.length ? `<div class="fxe-row head"><span>Value</span><span>Now</span><span>From</span><span>To</span><span>Unit</span></div>` + list.map(([n, v]) => !v ? '' : isWorkedOut(v) ? `<div class="fxe-row"><b>${symbolHTML(v.name)}</b><span class="wide">${esc(showValue(v))}, worked out elsewhere</span></div>` : `<div class="fxe-row" data-id="${v.id}"><b>${symbolHTML(v.name)}</b>${['value', 'min', 'max'].map(k => `<input type="number" step="any" data-k="${k}" value="${v[k] ?? ''}" aria-label="${esc(v.name)} ${{ value: 'now', min: 'from', max: 'to' }[k]}">`).join('')}<input data-k="unit" value="${esc(v.unit || '')}" aria-label="${esc(v.name)} unit" list="fx-units"></div>`).join('') : ''; };
  const check = () => { const w = Curves.work(d().fn, fnValue), eq = $('.fxe-eq', el); eq.innerHTML = eqHTML(Curves.equation(d().fn), 420, 150, 30); $('.fxe-say', el).textContent = w.errors[0] || (w.curves.length ? '' : 'Nothing to draw yet: use ' + (d().fn.x.name || 'x') + ' in a line'); };
  const x = d().fn.x; el.className = 'fxe';
  el.innerHTML = `<div class="fxe-eq"></div><textarea data-focus rows="4" spellcheck="false" aria-label="Formula">${esc(d().fn.lines.join('\n'))}</textarea><p class="fxe-say" role="status"></p>
    <div class="fxe-x"><span>Along the bottom</span><input data-x="name" value="${esc(x.name)}" aria-label="Name along the bottom"><span>from</span><input data-x="from" value="${esc(x.from)}" aria-label="From"><span>to</span><input data-x="to" value="${esc(x.to)}" aria-label="To"><input data-x="unit" value="${esc(x.unit || '')}" placeholder="unit" aria-label="Unit"></div>
    <div class="fxe-vars"></div><details><summary>How to write it</summary><p class="hint">${esc(FN_HELP)}</p></details><datalist id="fx-units">${Decisions.units.filter(Boolean).map(u => `<option value="${esc(u)}">`).join('')}</datalist>`;
  const put = fn => softly(() => { fn(d().fn); giveValues(d().fn); fitPlots(id); }); let wait = 0;
  el.addEventListener('input', e => { e.stopPropagation(); const f = e.target; if (f.tagName === 'TEXTAREA' || f.dataset.x) { clearTimeout(wait); wait = setTimeout(() => { put(fn => { fn.lines = $('textarea', el).value.split('\n').map(t => t.trim()).filter(Boolean); for (const q of $$('[data-x]', el)) fn.x[q.dataset.x] = q.value.trim(); fn.x.name ||= 'x'; }); paintVars(); check(); UI.place(); }, 260); } });
  el.addEventListener('change', e => { e.stopPropagation(); const f = e.target, v = valueById(f.closest('[data-id]')?.dataset.id), k = f.dataset.k; if (!v) return; const n = f.valueAsNumber;
    if (k !== 'unit' && f.value !== '' && !Number.isFinite(n) || k === 'value' && f.value === '') { f.value = v[k] ?? ''; return; } if (k === 'min' && n >= v.max || k === 'max' && n <= v.min) { f.value = v[k]; toast('“From” must be below “To”'); return; }
    softly(() => { if (k === 'unit') v.unit = f.value.trim(); else if (f.value === '') delete v[k]; else v[k] = n; if (k === 'value') { if (n < v.min) v.min = n; if (n > v.max) v.max = n; } v.value = Math.min(v.max ?? Infinity, Math.max(v.min ?? -Infinity, v.value)); if (Number.isFinite(v.min) && Number.isFinite(v.max)) v.step = niceStep(v.max - v.min); spreadValue(v); fitPlots(id); }); paintVars(); check(); });
  paintVars(); check(); UI.open(at, el, { width: 470, label: 'Formula', cls: 'fxe-pop', onclose: () => { clearTimeout(wait); render(); } });
}
const niceStep = w => { const p = 10 ** Math.floor(Math.log10(w / 100)); return [1, 2, 5, 10].map(k => k * p).find(k => w / k <= 120) || p; };
/* A formula plot on a slide that already has something on it. */
function addFormulaPlot() {
  const s = slideOf(), empty = !plotsOf(s).length && !itemsOf(s).length && !s.c.diagram.boxes.length && !s.c.body?.trim() && ['bullets', 'diagram', 'chart'].includes(s.template);
  if (empty) { mutate(() => setTemplate(s, 'formula')); requestAnimationFrame(() => openFormula($('#edbox .fx-eq'), s, s.c.fnData)); return; }
  let id; mutate(() => { const at = plotSpace(s), n = newFormula(FN_START()); id = n.id; (s.c.plots ??= []).push({ ...n.plot, ...at }); st.edSel = 'p:' + n.plot.id; }); requestAnimationFrame(() => openFormula(slideSelEl(), s, id));
}

/* ---- an equation by itself */
ITEMS.eq = {
  name: 'Equation', html: (s, it) => eqHTML(it.text, it.w, it.h, 200),
  edit(s, it, at) {
    const el = document.createElement('div'); el.className = 'fxe'; el.innerHTML = `<div class="fxe-eq"></div><textarea data-focus rows="3" spellcheck="false" aria-label="Equation">${esc(it.text)}</textarea><p class="hint">Write it as a formula, P = I^2 * R_load, or in LaTeX, \\frac{1}{2} m v^2. One line for each equation.</p>`;
    const t = $('textarea', el), show = () => { $('.fxe-eq', el).innerHTML = eqHTML(t.value, 380, 150, 34); }; show();
    t.oninput = e => { e.stopPropagation(); show(); softly(() => { const q = itemById(S(s.id), it.id), e2 = Equation.render(t.value); if (!q) return; const size = q.h / Equation.render(q.text).h; q.text = t.value; q.w = Math.round(clamp(size * (e2.w * 1.06 + .3), 60, W - 60)); q.h = Math.round(q.w / (e2.w * 1.06 + .3) * e2.h); }); };
    UI.open(at || slideSelEl(), el, { width: 430, label: 'Equation', cls: 'fxe-pop', onclose: render });
  },
  bar: () => uiBtn('eq', 'Edit'), act: (k, at, s, it) => ITEMS.eq.edit(s, it, slideSelEl()), menu: (s, it) => [{ label: 'Edit…', d: 'double-click', fn: () => ITEMS.eq.edit(s, it) }],
  panel: () => '<p class="hint">Double-click it to change it. Drag the corner to resize it. Keep it on the next slide and it morphs there.</p>'
};
const addEquation = () => { const text = 'P = I^2 * R_load', e = Equation.render(text); addItem('eq', { text, w: Math.round(44 * (e.w * 1.06 + .3)), h: Math.round(44 * e.h) }); };
