/* ------------------------------------------------------------------ typeset equations
   Text in, MathML out, which every current browser draws by itself. Two ways of writing are read:
   the one plots use for formulas, V*(1 - exp(-t/(R*C))), and the common part of LaTeX.
   Each piece also carries a rough width in ems, so an equation can be sized to its box without
   being measured first. */
const Equation = (() => {
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const GREEK = Object.fromEntries('alpha α beta β gamma γ delta δ epsilon ε varepsilon ε zeta ζ eta η theta θ vartheta ϑ iota ι kappa κ lambda λ mu μ nu ν xi ξ pi π rho ρ varrho ϱ sigma σ tau τ upsilon υ phi φ varphi ϕ chi χ psi ψ omega ω Gamma Γ Delta Δ Theta Θ Lambda Λ Xi Ξ Pi Π Sigma Σ Upsilon Υ Phi Φ Psi Ψ Omega Ω'.split(' ').reduce((a, x, i, all) => i % 2 ? a : [...a, [x, all[i + 1]]], []));
  const UPRIGHT = new Set(['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'atan2', 'sinh', 'cosh', 'tanh', 'ln', 'log', 'log2', 'log10', 'min', 'max', 'mean', 'median', 'sum', 'sd', 'round', 'floor', 'ceil', 'sign', 'if', 'lim', 'det', 'arg', 'deg', 'exp', 'mod', 'gcd', 'sup', 'inf', 'arcsin', 'arccos', 'arctan', 'cot', 'sec', 'csc']);
  const node = (m, w, o = {}) => ({ m, w, p: 9, h: 1, ...o }), row = (...a) => a.length === 1 ? a[0] : node(`<mrow>${a.map(x => x.m).join('')}</mrow>`, a.reduce((s, x) => s + x.w, 0), { h: Math.max(...a.map(x => x.h)) });
  const op = (t, w = 1.1, x = '') => node(`<mo${x}>${esc(t)}</mo>`, w), text = t => node(`<mtext>${esc(t)}</mtext>`, t.length * .5), space = em => node(`<mspace width="${em}em"/>`, em);
  /* A name of two letters is set in italics like a single one; a longer one is a word and stands upright. */
  const slant = t => [...t].map(c => c === 'h' ? 'ℎ' : /[a-z]/.test(c) ? String.fromCodePoint(0x1d44e + c.charCodeAt(0) - 97) : /[A-Z]/.test(c) ? String.fromCodePoint(0x1d434 + c.charCodeAt(0) - 65) : c).join('');
  const letters = t => [...t].length === 1 ? node(`<mi>${esc(t)}</mi>`, .56) : /^[A-Za-z]{2}$/.test(t) ? node(`<mi>${slant(t)}</mi>`, 1.15) : node(`<mi>${esc(t)}</mi>`, [...t].length * .5);
  const sub = (a, b) => node(`<msub>${a.m}${b.m}</msub>`, a.w + b.w * .7, { h: 1.25 }), sup = (a, b) => node(`<msup>${a.m}${b.m}</msup>`, a.w + b.w * .7, { h: a.h + .3 });
  const frac = (a, b) => node(`<mfrac>${a.m}${b.m}</mfrac>`, Math.max(a.w, b.w) + .25, { p: 9, h: a.h + b.h + .15, tall: true });
  const brackets = (a, l = '(', r = ')') => node(`<mrow><mo stretchy="true">${l}</mo>${a.m}<mo stretchy="true">${r}</mo></mrow>`, a.w + .75, { h: a.h });
  /* R_load, R1, tau, omega_n and [Load resistance] */
  function name(t) {
    const at = t.indexOf('_'), num = /^([A-Za-z]|[A-Za-z]+(?=\d))(\d+)$/.exec(t);
    if (at > 0 && at < t.length - 1) { const s = t.slice(at + 1).replace(/_/g, ' '); return sub(name(t.slice(0, at)), GREEK[s] ? letters(GREEK[s]) : s.length === 1 ? letters(s) : node(`<mtext>${esc(s)}</mtext>`, s.length * .5)); }
    if (num && !GREEK[t]) return sub(name(num[1]), node(`<mn>${num[2]}</mn>`, num[2].length * .5));
    return letters(GREEK[t] || t);
  }

  /* ---- the formula way of writing */
  function calc(src) {
    const T = [], re = /\s*(?:(\d+\.?\d*(?:e[+-]?\d+)?|\.\d+(?:e[+-]?\d+)?)|\[([^\]]+)\]|"([^"]*)"|(<=|>=|!=|<>|==|\*\*|[-+*/^%(),<>=×·÷−≤≥≠≈±])|([\p{L}_][\p{L}\p{N}_]*))/giuy; let m; src = src.trimEnd();
    for (re.lastIndex = 0; re.lastIndex < src.length;) { m = re.exec(src); if (!m) return null; T.push(m[1] ? { n: m[1] } : m[2] != null ? { word: m[2] } : m[3] != null ? { word: m[3] } : m[4] ? { op: ({ '**': '^', '×': '*', '·': '*', '÷': '/', '−': '-', '<=': '≤', '>=': '≥', '!=': '≠', '<>': '≠', '==': '=' })[m[4]] || m[4] } : { id: m[5] }); }
    let i = 0, flat = 0; const is = c => T[i]?.op === c, fail = () => { throw Error('unread'); };
    const inner = f => { flat++; try { return f(); } finally { flat--; } }, wrap = (a, p) => a.p < p ? brackets(a) : a, bare = a => a.bare || a;
    const group = () => { const a = list(); if (!is(')')) fail(); i++; return a; };
    function list() { const a = [any()]; while (is(',')) { i++; a.push(op(',', .4), any()); } return a.length > 1 ? row(...a) : a[0]; }
    function any() { let a = side(); while (T[i] && ['=', '≤', '≥', '≠', '<', '>', '≈'].includes(T[i].op)) { const o = T[i++].op; a = { ...row(a, op(o), side()), p: 0 }; } return a; }
    function side() { let a; if (is('-')) { i++; const b = term(); a = { ...row(op('−', .8, ' form="prefix"'), wrap(b, 2)), p: 1 }; } else a = term(); while (is('+') || is('-') || is('±')) { const o = T[i++].op, b = term(); a = { ...row(a, op(o === '-' ? '−' : o), wrap(b, 2)), p: 1 }; } return a; }
    function term() {
      let a = unary(); while (is('*') || is('/') || is('%')) {
        const o = T[i++].op, b = unary();
        if (o === '/') a = flat ? { ...row(wrap(a, 2), op('/', .5, ' lspace="0" rspace="0"'), wrap(b, 3)), p: 2 } : { ...frac(bare(a), bare(b)), p: 3 };
        else { const L = wrap(a, 2), R = wrap(b, 2); a = { ...(o === '%' ? row(L, op('mod', 2), R) : a.num && b.num ? row(L, op('×', 1), R) : b.num || a.word && b.word ? row(L, op('·', .6), R) : row(L, space(.12), R)), p: 2 }; }
      } return a;
    }
    function unary() { if (is('-')) { i++; const a = unary(); return { ...row(op('−', .8, ' form="prefix"'), wrap(a, 2)), p: 1.5 }; } if (is('+')) { i++; return unary(); } return power(); }
    function power() { const a = atom(); if (!is('^')) return a; i++; const b = inner(unary); return { ...sup(a.p < 9 || a.tall ? brackets(bare(a)) : a, bare(b)), p: 9 }; }
    function atom() {
      const t = T[i++]; if (!t) fail();
      if (t.n != null) { const e = /^(.*)e([+-]?\d+)$/i.exec(t.n); return e ? { ...row(node(`<mn>${e[1]}</mn>`, e[1].length * .5), op('×', 1), sup(node('<mn>10</mn>', 1), node(`<mn>${e[2].replace('-', '−').replace('+', '')}</mn>`, e[2].length * .5))), num: true } : node(`<mn>${t.n}</mn>`, t.n.length * .5, { num: true }); }
      if (t.word != null) return node(`<mtext>${esc(t.word)}</mtext>`, t.word.length * .5, { word: true });
      if (t.op === '(') { const a = group(); return { ...brackets(a), bare: a }; } if (t.op) fail();
      if (!is('(')) return { ...name(t.id), word: t.id.length > 2 && !GREEK[t.id] && !/^[A-Za-z]\d+$|^[A-Za-z]_/.test(t.id) };
      i++; const f = t.id, lo = f.toLowerCase();
      if (lo === 'exp') { const a = inner(group); return sup(node('<mi>e</mi>', .5), a); }
      const a = group();
      if (lo === 'sqrt') return node(`<msqrt>${a.m}</msqrt>`, a.w + .9, { h: a.h + .1 }); if (lo === 'abs') return brackets(a, '|', '|');
      if (lo === 'pow') return a; if (lo === 'log2' || lo === 'log10') return row(sub(node('<mi>log</mi>', 1.4), node(`<mn>${lo.slice(3)}</mn>`, .8)), brackets(a));
      return row(UPRIGHT.has(lo) ? node(`<mi>${lo.replace(/^a(sin|cos|tan)2?$/, 'arc$1')}</mi>`, lo.length * .5) : name(f), brackets(a));
    }
    try { const a = list(); return i < T.length ? null : a; } catch (_) { return null; }
  }

  /* ---- LaTeX: fractions, roots, powers, sums and integrals, Greek, accents, brackets, matrices */
  const SIGN = Object.fromEntries('cdot · times × div ÷ pm ± mp ∓ le ≤ leq ≤ ge ≥ geq ≥ ne ≠ neq ≠ approx ≈ equiv ≡ sim ∼ simeq ≃ cong ≅ propto ∝ ll ≪ gg ≫ in ∈ notin ∉ subset ⊂ supset ⊃ cup ∪ cap ∩ forall ∀ exists ∃ to → rightarrow → leftarrow ← Rightarrow ⇒ Leftrightarrow ⇔ leftrightarrow ↔ mapsto ↦ circ ∘ ast ∗ oplus ⊕ otimes ⊗ perp ⊥ parallel ∥ therefore ∴ cdots ⋯ ldots … dots … vdots ⋮ ddots ⋱ mid | land ∧ lor ∨ neg ¬ langle ⟨ rangle ⟩ lfloor ⌊ rfloor ⌋ lceil ⌈ rceil ⌉ lvert | rvert | vert |'.split(' ').reduce((a, x, i, all) => i % 2 ? a : [...a, [x, all[i + 1]]], []));
  const LETTER = { infty: '∞', partial: '∂', nabla: '∇', hbar: 'ℏ', ell: 'ℓ', Re: 'ℜ', Im: 'ℑ', emptyset: '∅', degree: '°', angle: '∠', imath: 'ı', jmath: 'ȷ', prime: '′' }, BIG = { sum: '∑', prod: '∏', int: '∫', iint: '∬', oint: '∮', coprod: '∐' }, ACC = { hat: '^', widehat: '^', bar: '¯', overline: '¯', vec: '→', dot: '˙', ddot: '¨', tilde: '~', widetilde: '~' }, GAP = { ',': .17, ':': .22, ';': .28, '!': -.17, quad: 1, qquad: 2, ' ': .25 };
  const FENCE = { pmatrix: ['(', ')'], bmatrix: ['[', ']'], vmatrix: ['|', '|'], matrix: ['', ''], cases: ['{', ''], aligned: ['', ''], align: ['', ''], array: ['', ''] };
  function latex(src) {
    const T = src.replace(/^\s*\$+|\$+\s*$/g, '').match(/\\[a-zA-Z]+|\\.|[{}^_&]|\d+(?:\.\d+)?|\s+|[\s\S]/gu) || []; let i = 0;
    const gap = () => { while (/^\s+$/.test(T[i] || '')) i++; }, raw = () => { gap(); if (T[i] !== '{') return T[i++] || ''; i++; let d = 1, s = ''; while (i < T.length) { if (T[i] === '{') d++; if (T[i] === '}' && !--d) { i++; break; } s += T[i++]; } return s; };
    const arg = () => { gap(); if (T[i] === '{') { i++; const a = seq('}'); i++; return a; } return one() || node('<mrow></mrow>', 0); };
    function seq(...end) { const out = []; while (i < T.length) { gap(); if (i >= T.length || end.includes(T[i]) || T[i] === '&' || T[i] === '\\\\' || T[i] === '\\end') break; const a = script(); if (a) out.push(a); } return out.length ? { ...row(...out), n: out.length } : node('<mrow></mrow>', 0); }
    function script() {
      const a = one(); let lo = null, hi = null; for (;;) { gap(); if (T[i] === '_' && !lo) { i++; lo = arg(); } else if (T[i] === '^' && !hi) { i++; hi = arg(); } else if (T[i] === "'" && !hi) { let p = ''; while (T[i] === "'") { p += '′'; i++; } hi = op(p, .3 * p.length); } else break; }
      if (!a || !lo && !hi) return a; const w = a.w + Math.max(lo?.w || 0, hi?.w || 0) * .7;
      if (a.big === 'over') return node(lo && hi ? `<munderover>${a.m}${lo.m}${hi.m}</munderover>` : lo ? `<munder>${a.m}${lo.m}</munder>` : `<mover>${a.m}${hi.m}</mover>`, Math.max(a.w, (lo?.w || 0) * .75, (hi?.w || 0) * .75) + .2, { h: 2.4 });
      return node(lo && hi ? `<msubsup>${a.m}${lo.m}${hi.m}</msubsup>` : lo ? `<msub>${a.m}${lo.m}</msub>` : `<msup>${a.m}${hi.m}</msup>`, w, { h: a.h + .3 });
    }
    function table(kind) {
      const rows = [[]]; if (kind === 'array') raw(); for (;;) { rows.at(-1).push(seq()); gap(); if (T[i] === '&') { i++; continue; } if (T[i] === '\\\\') { i++; gap(); if (T[i] !== '\\end') rows.push([]); continue; } break; }
      if (T[i] === '\\end') { i++; raw(); } const [l, r] = FENCE[kind] || ['', ''], left = ['cases', 'aligned', 'align'].includes(kind), cols = Math.max(...rows.map(q => q.length)), wide = Array.from({ length: cols }, (_, c) => Math.max(...rows.map(q => q[c]?.w || 0)));
      return node(`<mrow>${l ? `<mo stretchy="true">${l}</mo>` : ''}<mtable>${rows.map(q => `<mtr>${q.map((c, k) => `<mtd style="text-align:${left ? k % 2 && kind !== 'cases' ? 'left' : kind === 'cases' ? 'left' : 'right' : 'center'};padding:.12em ${left && kind !== 'cases' ? 0 : .4}em">${c.m}</mtd>`).join('')}</mtr>`).join('')}</mtable>${r ? `<mo stretchy="true">${r}</mo>` : ''}</mrow>`, wide.reduce((a, b) => a + b + .8, .8), { h: rows.reduce((a, q) => a + Math.max(...q.map(c => c.h)) + .3, 0) });
    }
    function one() {
      const t = T[i++]; if (t == null) return null; if (t === '{') { const a = seq('}'); i++; return a; } if (t === '}') return null; if (/^\d/.test(t)) return node(`<mn>${t}</mn>`, t.length * .5);
      if (/^\p{L}$/u.test(t)) return letters(t); if (t[0] !== '\\') return t === '-' ? op('−') : /[()[\]|]/.test(t) ? op(t, .35, ' stretchy="false"') : /[,;.]/.test(t) ? op(t, .4) : t === '/' ? op(t, .5) : op(t);
      const c = t.slice(1); if (c in GAP) return space(GAP[c]); if (/^[%#&_{}$|]$/.test(c)) return op(c === '|' ? '‖' : c, .5); if (GREEK[c]) return letters(GREEK[c]); if (LETTER[c]) return letters(LETTER[c]); if (BIG[c]) return { ...op(BIG[c], 1.2), h: 1.8, big: /int/.test(c) ? '' : 'over' }; if (SIGN[c]) return op(SIGN[c]); if (UPRIGHT.has(c)) return { ...node(`<mi>${c}</mi>`, c.length * .5 + .15), big: ['lim', 'max', 'min', 'sup', 'inf'].includes(c) ? 'over' : '' };
      if (c === 'frac' || c === 'dfrac' || c === 'tfrac') { const a = arg(), b = arg(); return frac(a, b); } if (c === 'sqrt') { gap(); let n = null; if (T[i] === '[') { i++; n = seq(']'); i++; } const a = arg(); return node(n ? `<mroot>${a.m}${n.m}</mroot>` : `<msqrt>${a.m}</msqrt>`, a.w + .9, { h: a.h + .1 }); }
      if (ACC[c]) { const a = arg(); return node(`<mover accent="true">${a.m}<mo${/wide|over/.test(c) ? '' : ' stretchy="false"'}>${ACC[c]}</mo></mover>`, a.w, { h: a.h + .2 }); }
      if (['text', 'mathrm', 'operatorname', 'textrm', 'mbox'].includes(c)) { const s = raw(); return node(`<mtext>${esc(s).replace(/ /g, '&nbsp;')}</mtext>`, s.length * .5); } if (['mathbf', 'boldsymbol', 'textbf'].includes(c)) { const a = arg(); return node(`<mrow style="font-weight:700">${a.m}</mrow>`, a.w * 1.1); } if (['mathit', 'displaystyle', 'mathcal', 'limits'].includes(c)) return c === 'displaystyle' || c === 'limits' ? null : arg();
      if (c === 'left') { gap(); const f = x => { x = x === '.' ? '' : x[0] === '\\' ? SIGN[x.slice(1)] || x.slice(1) : x; return x; }, l = f(T[i++] || '.'), a = seq('\\right'); i++; gap(); const r = f(T[i++] || '.'); return node(`<mrow>${l ? `<mo stretchy="true">${esc(l)}</mo>` : ''}${a.m}${r ? `<mo stretchy="true">${esc(r)}</mo>` : ''}</mrow>`, a.w + .8, { h: a.h }); }
      if (c === 'begin') return table(raw()); return text(c);
    }
    const out = []; while (i < T.length) { const was = i; out.push(seq()); if (i < T.length && (T[i] === '&' || T[i] === '\\\\' || T[i] === '\\end')) i++; if (i === was) i++; } return row(...out.filter(x => x.w || x.m.length > 14));
  }

  const isLatex = t => /\\[a-zA-Z]|[{}$]/.test(t), read = t => (isLatex(t) ? null : calc(t)) || latex(t);
  /* One <math> for each line. `w` is the widest line in ems and `h` the height of them all. */
  function render(src) {
    const L = String(src || '').split('\n').map(x => x.trim()).filter(Boolean).map(t => { try { return read(t); } catch (_) { return text(t); } });
    return { lines: L.map(x => `<math display="block">${x.m}</math>`), html: L.map(x => `<math display="block">${x.m}</math>`).join(''), w: Math.max(1, ...L.map(x => x.w)), h: L.reduce((a, x) => a + Math.max(1.05, x.h * .78 + .3) + .3, 0) };
  }
  return { render, name: t => name(t).m, GREEK, isLatex };
})();
