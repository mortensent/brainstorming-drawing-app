/* ------------------------------------------------------------------ Markdown to a page, and a page back to Markdown
   html(md)            what a reader sees, with ticks and fold-outs that work
   html(md, true)      the same as plain elements that can be typed in; `md(root)` reads those back
   What this page cannot show, such as a link to a file elsewhere, is kept and written back as it was. */
const Text = (() => {
  const LINK = /^(https?:|mailto:|#)/i, PIC = /^(https?:|data:image\/(png|jpe?g|gif|webp);base64,)/i, URLS = '((?:[^()\\s\\u0001\\u0002]|\\([^()\\s]*\\))+)', TITLE = '(?:\\s+"([^"]*)")?';
  const IMG = RegExp(`!\\[([^\\]]*)\\]\\(\\s*${URLS}${TITLE}\\s*\\)`, 'g'), ANCHOR = RegExp(`\\[((?:[^\\[\\]]|\\[[^\\]]*\\])*)\\]\\(\\s*${URLS}${TITLE}\\s*\\)`, 'g'), BARE = /(?<![\w@/"'=])https?:\/\/[^\s<>\u0001\u0002]*[^\s<>\u0001\u0002.,;:!?)'"*_~]/g;
  function inline(s) {
    const keep = [], hold = h => `\u0001${keep.push(h) - 1}\u0002`, a = (u, t) => hold(LINK.test(u) ? `<a href="${esc(u)}"${t ? ` title="${esc(t)}"` : ''}${u[0] === '#' ? '' : ' target="_blank" rel="noopener"'}>` : `<a class="gone" data-href="${esc(u)}"${t ? ` title="${esc(t)}"` : ''}>`), z = () => hold('</a>');
    s = s.replace(/[\u0001\u0002]/g, '').replace(/\\([\\`*_{}[\]()#+\-.!|>~<])|(`+)(.+?)(?<!`)\2(?!`)/g, (_, c, f, code) => hold(c ? esc(c) : `<code>${esc(code.replace(/^ (.*\S.*) $/, '$1'))}</code>`)).replace(/<br\s*\/?>/gi, () => hold('<br>'));
    s = s.replace(IMG, (_, t, u, n) => hold(PIC.test(u) ? `<img src="${esc(u)}" alt="${esc(t)}"${n ? ` title="${esc(n)}"` : ''} loading="lazy">` : `<img class="gone" data-src="${esc(u)}" data-alt="${esc(t)}" alt="Picture that is not in this guide: ${esc(t || u)}">`));
    s = s.replace(ANCHOR, (_, t, u, n) => a(u, n) + t + z()).replace(/<((?:https?:|mailto:)[^>\s\u0001]+)>/gi, (_, u) => a(u) + hold(esc(u)) + z()).replace(BARE, u => a(u) + hold(esc(u)) + z());
    s = esc(s).replace(/\*\*\*(?=\S)(.+?)(?<=\S)\*\*\*/g, '<strong><em>$1</em></strong>').replace(/\*\*(?=\S)(.+?)(?<=\S)\*\*(?!\*)/g, '<strong>$1</strong>').replace(/(?<!\w)__(?=\S)(.+?)(?<=\S)__(?!\w)/g, '<strong>$1</strong>').replace(/\*(?=\S)(.+?)(?<=\S)\*/g, '<em>$1</em>').replace(/(?<!\w)_(?=\S)(.+?)(?<=\S)_(?!\w)/g, '<em>$1</em>').replace(/~~(?=\S)(.+?)(?<=\S)~~/g, '<s>$1</s>');
    while (s.includes('\u0001')) s = s.replace(/\u0001(\d+)\u0002/g, (_, i) => keep[i]); return s;
  }
  /* A line that ends in two spaces, or a backslash, is a line of its own. */
  const para = L => inline(L.map((l, i) => i === L.length - 1 ? l.trim() : l.trim().replace(/\\$/, '') + (/( {2}|\\)$/.test(l) ? '<br>' : ' ')).join(''));
  const ITEM = /^( *)([-*+]|\d{1,9}[.)])( +|$)(.*)$/, FENCE = /^ {0,3}(`{3,}|~{3,})\s*([^`]*)$/, RULE = /^ {0,3}([-*_])( *\1){2,}\s*$/, SEP = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/, HEAD = /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/, FOLD = /^\s*<details\b[^>]*>/i;
  const lead = l => l.match(/^ */)[0].length, table = (L, i) => /\|/.test(L[i]) && i + 1 < L.length && /\|/.test(L[i + 1]) && SEP.test(L[i + 1]), starts = (L, i) => { const l = L[i]; return HEAD.test(l) || FENCE.test(l) || RULE.test(l) || /^\s*>/.test(l) || FOLD.test(l) || /^\s*<!--/.test(l) || ITEM.test(l) && !!l.match(ITEM)[4] || table(L, i); };
  const NAME = { warning: 'Warning', caution: 'Caution', important: 'Important', tip: 'Tip', note: 'Note' }, LOOK = { caution: 'warning', important: 'warning' };
  const cells = l => l.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '').split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|'));
  function html(md, edit, { id = '', ticks = {}, folds = new Set() } = {}) {
    let fold = 0; const seen = {};
    const run = L => { let out = '', i = 0; while (i < L.length) { const l = L[i]; let m;
      if (!l.trim()) { i++; continue; }
      if (m = l.match(FENCE)) { const b = [], f = m[1], end = RegExp(`^ {0,3}${f[0]}{${f.length},}\\s*$`), n = lead(l); i++; while (i < L.length && !end.test(L[i])) { b.push(L[i].slice(Math.min(n, lead(L[i])))); i++; } i++; out += `<pre${m[2].trim() ? ` data-lang="${esc(m[2].trim())}"` : ''}>${esc(b.join('\n'))}${b.join('') ? '' : '<br>'}</pre>`; continue; }
      if (FOLD.test(l)) {
        let deep = 0, end = i; for (; end < L.length; end++) { deep += (L[end].match(/<details\b/gi) || []).length - (L[end].match(/<\/details>/gi) || []).length; if (deep <= 0) break; }
        const own = L.slice(i, end + 1).join('\n').replace(FOLD, '').replace(/<\/details>\s*$/i, ''), t = own.match(/^\s*<summary>([\s\S]*?)<\/summary>/i), inner = run((t ? own.slice(t[0].length) : own).split('\n')), k = `${id}:${fold++}`; i = end + 1; const name = t ? para(t[1].split('\n')) : '';
        out += edit ? `<div class="fold"><p class="fold-t">${name || '<br>'}</p><div class="fold-b">${inner || '<p><br></p>'}</div></div>` : `<details data-fold="${esc(k)}"${folds.has(k) ? ' open' : ''}><summary>${name || 'More'}</summary><div>${inner}</div></details>`; continue; }
      if (m = l.match(HEAD)) { out += `<h3${m[1].length > 3 ? ` data-h="${m[1].length}"` : ''}>${inline(m[2]) || '<br>'}</h3>`; i++; continue; }
      if (RULE.test(l)) { out += '<hr>'; i++; continue; }
      if (/^\s*<!--/.test(l)) { const b = [l]; while (!/-->/.test(L[i]) && i + 1 < L.length) b.push(L[++i]); i++; if (edit) out += `<pre class="aside">${esc(b.join('\n').replace(/^\s*<!--\s?|\s?-->\s*$/g, ''))}</pre>`; continue; }
      if (/^\s*>/.test(l)) { const b = []; while (i < L.length && (/^\s*>/.test(L[i]) || L[i].trim() && !starts(L, i))) b.push(L[i++].replace(/^\s*>\s?/, '')); const k = b[0].match(/^\[!(\w+)\]\s*$/)?.[1].toLowerCase(), kind = NAME[k] ? k : ''; if (kind) b.shift(); out += `<blockquote data-k="${LOOK[kind] || kind || 'quote'}"${kind ? ` data-t="${kind}" data-l="${NAME[kind]}"` : ''}>${run(b) || '<p><br></p>'}</blockquote>`; continue; }
      if (table(L, i)) { const r = [cells(l)], sep = L[i + 1].trim(); i += 2; while (i < L.length && L[i].trim() && /\|/.test(L[i])) r.push(cells(L[i++])); const al = cells(sep).map(c => /^:.*:$/.test(c) ? 'center' : /:$/.test(c) ? 'right' : ''), n = Math.max(...r.map(c => c.length));
        out += `<table${/:/.test(sep) ? ` data-sep="${esc(sep)}"` : ''}><tbody>${r.map((c, y) => `<tr>${Array.from({ length: n }, (_, x) => { const t = y ? 'td' : 'th'; return `<${t}${al[x] ? ` style="text-align:${al[x]}"` : ''}>${inline(c[x] || '') || '<br>'}</${t}>`; }).join('')}</tr>`).join('')}</tbody></table>`; continue; }
      if (m = l.match(ITEM)) {
        const base = m[1].length, ol = /\d/.test(m[2]), task = t => /^\[[ xX]\](\s|$)/.test(t), tasks = !ol && task(m[4]), first = parseInt(m[2]), items = []; let wide = 0, blank = false;
        while (i < L.length) { const x = L[i], q = x.match(ITEM);
          if (!x.trim()) { let j = i; while (j < L.length && !L[j].trim()) j++; const n = L[j]?.match(ITEM); if (j >= L.length || !(lead(L[j]) >= base + 2 || n && n[1].length <= base + 1 && /\d/.test(n[2]) === ol)) break; items.at(-1).push(''); blank = true; i++; continue; }
          if (q && q[1].length <= base + 1 && !RULE.test(x)) { if (/\d/.test(q[2]) !== ol || (!ol && task(q[4])) !== tasks) break; wide = q[1].length + q[2].length + Math.max(1, q[3].length > 4 ? 1 : q[3].length); items.push([q[4]]); }
          else if (lead(x) >= base + 2) items.at(-1).push(x.slice(Math.min(lead(x), wide)));
          else if (!blank && !starts(L, i)) items.at(-1).push(x); else break;
          blank = false; i++; }
        out += `<${ol ? 'ol' : 'ul'}${tasks ? ' class="tasks"' : ''}${ol && first !== 1 ? ` start="${first}"` : ''}>${items.map(b => { const x = tasks && /^\[[xX]/.test(b[0]); if (tasks) b[0] = b[0].slice(3).trim(); let n = 1; if (starts(b, 0)) n = 0; else while (n < b.length && b[n].trim() && !starts(b, n)) n++; const t = n ? para(b.slice(0, n)) : '', rest = run(b.slice(n));
          if (edit) return `<li${x ? ' class="x"' : ''}>${t || (rest ? '' : '<br>')}${rest}</li>`; if (!tasks) return `<li>${t}${rest}</li>`; const own = `${id}:${b[0]}`, k = own + (seen[own] = (seen[own] || 0) + 1); return `<li><label><input type="checkbox" data-tick="${esc(k)}"${ticks[k] ?? x ? ' checked' : ''}><span>${t}</span></label>${rest}</li>`; }).join('')}</${ol ? 'ol' : 'ul'}>`; continue;
      }
      const b = [l]; i++; while (i < L.length && L[i].trim() && !starts(L, i)) b.push(L[i++]); out += `<p>${para(b)}</p>`;
    } return out; };
    return run(outside(md.replace(/\r/g, ''), l => l.replace(/^[ \t]+/, t => t.replace(/\t/g, '    '))).split('\n'));
  }

  /* ---- back to Markdown */
  const plain = s => s.replace(/\u200b/g, '').replace(/\u00a0/g, ' ').replace(/\s*\n\s*/g, ' ').replace(/[\\*`[\]]/g, '\\$&').replace(/(?<!\w)_|_(?!\w)/g, '\\_').replace(/~~/g, '\\~~').replace(/<(?=\/?(br|details|summary)\b|!--|https?:|mailto:)/gi, '\\<');
  function inl(n) {
    if (n.nodeType === 3) return plain(n.data); if (n.nodeType !== 1) return '';
    const s = kids(n), w = m => s.trim() ? s.replace(/^(\s*)([\s\S]*?)(\s*)$/, `$1${m}$2${m}$3`) : s, name = n.title ? ` "${n.title.replace(/"/g, '’')}"` : '';
    switch (n.tagName) {
      case 'BR': return n.nextSibling ? '<br>' : ''; case 'B': case 'STRONG': return w('**'); case 'I': case 'EM': return w('*'); case 'S': case 'DEL': case 'STRIKE': return w('~~');
      case 'CODE': { const t = n.textContent.replace(/\u200b/g, ''); if (!t) return ''; const f = '`'.repeat(1 + Math.max(0, ...(t.match(/`+/g) || []).map(x => x.length))); return f.length > 1 || /^ .* $/.test(t) ? `${f} ${t} ${f}` : f + t + f; }
      case 'IMG': return `![${(n.dataset.alt ?? n.alt).replace(/[[\]]/g, '')}](${n.dataset.src ?? n.getAttribute('src')}${name})`;
      case 'A': { const u = n.dataset.href ?? n.getAttribute('href') ?? ''; return !s ? '' : n.textContent === u && /^(https?|mailto):/i.test(u) ? `<${u}>` : `[${s}](${u}${name})`; }
      default: return n.style?.fontWeight >= 600 ? w('**') : s;
    }
  }
  const kids = n => [...n.childNodes].map(inl).join('').replace(/\*{4}/g, '');   /* two bold pieces side by side are one */
  const line = n => kids(n).trim(), BLOCK = /^(P|DIV|H[1-6]|UL|OL|BLOCKQUOTE|PRE|TABLE|HR)$/, isBlock = n => n.nodeType === 1 && BLOCK.test(n.tagName), flat = n => isBlock(n) && /^(P|DIV)$/.test(n.tagName) && !n.classList.contains('fold') && ![...n.children].some(isBlock);
  /* Text that would read as a list, a heading or a quote at the start of a line. */
  const safe = s => s.replace(/^(#{1,6}(?=\s|$)|[-+](?=\s|$)|>|\||~{3}|<(?=!--))/, '\\$1').replace(/^(\d{1,9})([.)])(?=\s|$)/, '$1\\$2').replace(/^([-=]{3,})$/, '\\$1');
  function item(li, mark) {
    const all = [...li.childNodes], at = all.findIndex(isBlock); let head = at < 0 ? all : all.slice(0, at), rest = at < 0 ? [] : all.slice(at); if (!head.some(n => n.textContent.trim() || n.tagName === 'IMG') && rest[0] && flat(rest[0])) { head = [...rest[0].childNodes]; rest = rest.slice(1); }
    const t = head.map(inl).join('').replace(/\*{4}/g, '').trim().replace(/<br>$/, ''), b = blocks(rest), pad = ' '.repeat(mark.startsWith('- [') ? 2 : mark.length); return (mark + (mark.startsWith('- [') ? t : safe(t))).trimEnd() + (b ? (/^[UO]L$/.test(rest.find(isBlock)?.tagName) ? '\n' : '\n\n') + b.split('\n').map(x => x && pad + x).join('\n') : '');
  }
  function blocks(nodes) {
    const out = []; let run = ''; const flush = () => { if (run.trim()) out.push(safe(run.trim())); run = ''; };
    for (const n of nodes) { if (!isBlock(n)) { run += inl(n); continue; } flush(); const T = n.tagName; let s = '';
      if (n.classList.contains('fold')) { const t = n.querySelector(':scope>.fold-t'), b = n.querySelector(':scope>.fold-b'); s = `<details><summary>${t ? line(t) : ''}</summary>\n\n${b ? md(b) : ''}\n\n</details>`; }
      else if (T === 'HR') s = '---'; else if (T[0] === 'H') { s = line(n); if (s) s = '#'.repeat(n.dataset.h || 3) + ' ' + s; }
      else if (T === 'UL') { const t = n.classList.contains('tasks'); s = [...n.children].map(l => isBlock(l) ? blocks([l]).split('\n').map(x => x && '  ' + x).join('\n') : item(l, t ? `- [${l.classList.contains('x') ? 'x' : ' '}] ` : '- ')).join('\n'); }
      else if (T === 'OL') { let k = n.start || 1; s = [...n.children].map(l => isBlock(l) ? blocks([l]).split('\n').map(x => x && '   ' + x).join('\n') : item(l, `${k++}. `)).join('\n'); }
      else if (T === 'PRE') { const t = [...n.childNodes].map(function text(c) { return c.nodeType === 3 ? c.data : c.tagName === 'BR' ? '\n' : [...c.childNodes].map(text).join('') + (/^(DIV|P)$/.test(c.tagName) ? '\n' : ''); }).join('').replace(/\u200b/g, '').replace(/\n$/, ''); if (n.classList.contains('aside')) s = t.trim() ? `<!-- ${t.replace(/--+>?/g, '–')} -->` : ''; else { const f = '`'.repeat(Math.max(3, ...(t.match(/`+/g) || []).map(x => x.length + 1))); s = `${f}${n.dataset.lang || ''}\n${t}\n${f}`; } }
      else if (T === 'BLOCKQUOTE') s = (n.dataset.k && n.dataset.k !== 'quote' ? `> [!${(n.dataset.t || n.dataset.k).toUpperCase()}]\n` : '') + md(n).split('\n').map(x => x ? '> ' + x : '>').join('\n');
      else if (T === 'TABLE') { const w = Math.max(...[...n.rows].map(r => r.cells.length)), r = [...n.rows].map(r => '| ' + Array.from({ length: w }, (_, i) => r.cells[i] ? line(r.cells[i]).replace(/\|/g, '\\|') : '').join(' | ') + ' |'), was = n.dataset.sep; r.splice(1, 0, was && cells(was).length === w ? was : '|' + ' --- |'.repeat(w)); s = r.join('\n'); }
      else s = flat(n) ? safe(line(n).replace(/<br>$/, '')) : md(n);
      if (s) out.push(s); }
    const list = t => /^- \[/.test(t) ? 't' : /^- /.test(t) ? 'u' : /^\d+\. /.test(t) ? 'o' : ''; flush(); /* two lists of one kind in a row are one list */ return out.reduce((a, s, i) => a + (!i ? '' : list(s) && list(s) === list(out[i - 1]) ? '\n' : '\n\n') + s, '');
  }
  const md = root => blocks([...root.childNodes]);
  /* Goes through a document line by line; `fn` sees only the lines that are not code. */
  function outside(text, fn) { let f = null; return text.split('\n').map(l => { const m = l.match(/^\s*(`{3,}|~{3,})/); if (m) { if (!f) f = m[1]; else if (m[1][0] === f[0] && m[1].length >= f.length && !l.trim().slice(m[1].length)) f = null; return l; } return f ? l : fn(l); }).join('\n'); }
  const bare = s => { const e = document.createElement('template'); e.innerHTML = inline(s); return e.content.textContent.trim(); };
  return { html, md, inline, outside, bare };
})();
