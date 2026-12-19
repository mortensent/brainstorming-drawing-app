/* Small page helpers: elements, dialogs, toasts, formats. Wiring only. */

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* html`...` with ${values} escaped; ${raw(x)} passes markup through. */
export function raw(s) { return { __raw: String(s ?? '') }; }
export function html(strings, ...vals) {
  let out = '';
  strings.forEach((s, i) => {
    out += s;
    if (i < vals.length) {
      const v = vals[i];
      if (v && v.__raw !== undefined) out += v.__raw;
      else if (Array.isArray(v)) out += v.map(x => (x && x.__raw !== undefined) ? x.__raw : esc(x)).join('');
      else out += esc(v);
    }
  });
  return raw(out);
}
export const join = list => raw(list.map(x => (x && x.__raw !== undefined) ? x.__raw : esc(x)).join(''));

export function el(markup) {
  const t = document.createElement('template');
  t.innerHTML = (markup && markup.__raw !== undefined) ? markup.__raw : markup;
  return t.content.firstElementChild;
}
export function setHtml(node, markup) { node.innerHTML = (markup && markup.__raw !== undefined) ? markup.__raw : markup; return node; }
export const webLink = u => (/^https?:\/\/[^\s]+$/i.test(String(u || '').trim()) ? String(u).trim() : '#');
