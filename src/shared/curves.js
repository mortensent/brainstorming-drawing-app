/* ------------------------------------------------------------------ curves from a formula
   d.fn = { x: { name, unit, from, to }, n, lines: ['tau = R*C', 'v_C (V) = V*(1 - exp(-t/tau))'] }
   A data set with `fn` has no rows of its own: they are worked out from the formulas whenever they are
   needed, so a value moved on a slide moves the curve. A line that does not use the variable along the
   bottom is a number, and the lines after it can use it by name. */
const Curves = (() => {
  const ID = /\[([^\]]+)\]|([\p{L}_][\p{L}\p{N}_]*)(\s*\()?/gu, KNOWN = new Set(['pi', 'π', 'e', 'and', 'or', 'not', 'row']);
  /* "v_C (V) = V*2" → its name, its unit and the formula. Without a name the formula names itself. */
  function line(text, i = 0) {
    const t = String(text).trim(), m = /^\s*(?:\[([^\]]+)\]|([\p{L}_][\p{L}\p{N}_ ]*?))\s*(?:\(([^()]*)\)|\[([^\]]*)\])?\s*=(?!=)\s*(.+)$/u.exec(t);
    /* f(t) = … names a function of the variable, not a unit */
    return m ? { name: (m[1] || m[2]).trim(), unit: (m[3] ?? m[4] ?? '').trim(), expr: m[5].trim() } : { name: i ? 'y' + (i + 1) : 'y', unit: '', expr: t };
  }
  const uses = expr => { const out = []; for (const m of String(expr).replace(/"[^"]*"|\d+\.?\d*e[+-]?\d+/gi, ' ').matchAll(ID)) { if (m[3] && PlotPrep.FN[m[2].toLowerCase()]) continue; const n = m[1]?.trim() || m[2]; if (!KNOWN.has(n) && !out.includes(n)) out.push(n); } return out; };
  const lines = fn => { const xn = fn.x?.name || 'x'; return (fn.lines || []).map(t => String(t).trim()).filter(Boolean).map((t, i) => { const l = line(t, i); if (l.unit === xn) { l.unit = ''; l.ofX = true; } return l; }); };
  /* The names that need a value from outside: neither the variable, nor worked out on a line of its own. */
  function needs(fn) { const own = new Set([fn.x?.name || 'x']), out = []; for (const t of [fn.x?.from, fn.x?.to]) for (const n of uses(t ?? '')) out.includes(n) || out.push(n); for (const l of lines(fn)) { for (const n of uses(l.expr)) own.has(n) || out.includes(n) || out.push(n); own.add(l.name); } return out.filter(n => !own.has(n)); }
  /* `value(name)` gives the number of a value of that name, or undefined. */
  function work(fn, value) {
    const vars = Object.create(null), x = fn.x || {}, xn = x.name || 'x', out = { x: [], curves: [], numbers: [], errors: [] };
    for (const n of needs(fn)) { const v = value(n); if (Number.isFinite(v)) vars[n] = v; }
    const L = lines(fn), num = t => { const v = PlotPrep.formula(String(t), [], vars); if (Array.isArray(v) || !Number.isFinite(+v)) throw Error('needs a number'); return +v; };
    /* a line that only needs numbers can be used in the range as well */
    for (const l of L) if (!l.ofX && !uses(l.expr).some(n => n === xn || !(n in vars))) try { vars[l.name] = num(l.expr); l.number = vars[l.name]; } catch (e) { l.why = e.message; }
    let a = 0, b = 1; try { a = num(x.from ?? 0); b = num(x.to ?? 10); if (!(b > a)) throw Error('must end after it starts'); } catch (e) { out.errors.push(`${xn}: ${e.message}`); a = 0; b = 1; }
    const n = Math.max(2, Math.min(2000, fn.n || 241)); out.x = Array.from({ length: n }, (_, i) => +(a + (b - a) * i / (n - 1)).toPrecision(9)); vars[xn] = out.x;
    for (const l of L) {
      if (l.number !== undefined) { out.numbers.push(l); continue; } if (l.why) { out.errors.push(`${l.name}: ${l.why}`); continue; }
      try { const v = PlotPrep.formula(l.expr, [], vars); vars[l.name] = v; if (!Array.isArray(v)) l.flat = true; out.curves.push({ ...l, y: Array.isArray(v) ? v.map(Number) : Array(n).fill(+v) }); } catch (e) { out.errors.push(`${l.name}: ${e.message}`); }
    }
    return out;
  }
  const head = (n, u) => n.replace(/[\t\n]/g, ' ') + (u ? ` (${u})` : '');
  function text(fn, value) {
    const w = work(fn, value), cell = v => Number.isFinite(v) ? String(+v.toPrecision(7)) : ''; if (!w.curves.length) return '';
    return [[head(fn.x?.name || 'x', fn.x?.unit), ...w.curves.map(c => head(plain(c.name), c.unit))], ...w.x.map((x, i) => [cell(x), ...w.curves.map(c => cell(c.y[i]))])].map(r => r.join('\t')).join('\n');
  }
  /* Headings and axis names cannot be typeset, so v_C is written v C and tau is written τ. */
  const plain = n => n.split('_').map(p => Equation.GREEK[p] || p).join(' ');
  const equation = fn => lines(fn).map(l => `${/^[\p{L}_][\p{L}\p{N}_]*$/u.test(l.name) ? l.name : `[${l.name}]`} = ${l.expr}`).join('\n');
  return { line, lines, needs, work, text, equation, plain, uses };
})();
