/* ------------------------------------------------------------------ what every small app on this site needs: short names,
   messages, menus and a text box that floats where it is wanted. Plotline and Partlist share it. */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = p => p + Math.random().toString(36).slice(2, 9), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), clone = x => JSON.parse(JSON.stringify(x));
const ls = { get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); return true; } catch (_) { return false; } }, del(k) { try { localStorage.removeItem(k); } catch (_) {} } };
const plural = (n, w) => `${n.toLocaleString('en-GB')} ${w}${n === 1 ? '' : 's'}`;

/* ---- messages, menus and a small text box */
let toastT = 0;
function toast(m) { const t = $('#toast'); t.textContent = m; t.className = 'show'; clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2800 + m.length * 25); }
function toastAct(m, label, fn) {
  const t = $('#toast'); t.innerHTML = `<span>${esc(m)}</span><button type="button">${esc(label)}</button><button type="button" class="x" aria-label="Close">✕</button>`; t.className = 'show act'; const shut = () => t.classList.remove('show'); clearTimeout(toastT);
  const [b, x] = $$('button', t); b.onclick = () => { shut(); fn(); }; x.onclick = shut; toastT = setTimeout(shut, 9000);
}
let menuFns = [], menuAt = null;
const closeMenu = () => { const m = $('#menu'), was = m.style.display === 'block'; m.style.display = 'none'; return was; };
function openMenu(anchor, items) {
  UI.close(); const m = $('#menu'); menuFns = []; m.innerHTML = items.filter(Boolean).map(it => it.sep ? '<div class="sep"></div>' : it.h ? `<div class="mh">${esc(it.h)}</div>` : (menuFns.push(it.fn), `<button type="button" role="menuitem" class="mi" data-mi="${menuFns.length - 1}"${it.off ? ' disabled' : ''}>${esc(it.label)}${it.d ? `<span class="d">${esc(it.d)}</span>` : ''}</button>`)).join('');
  m.style.display = 'block'; m.scrollTop = 0; const r = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: anchor.x, top: anchor.y, bottom: anchor.y }, h = m.offsetHeight, below = r.bottom + 6; menuAt = anchor.getBoundingClientRect ? anchor : null;
  m.style.left = clamp(r.left, 8, Math.max(8, innerWidth - m.offsetWidth - 8)) + 'px'; m.style.top = (below + h < innerHeight - 8 || r.top < h + 14 ? clamp(below, 8, Math.max(8, innerHeight - h - 8)) : r.top - h - 6) + 'px'; $('.mi:enabled', m)?.focus({ preventScroll: true });
}
document.addEventListener('pointerdown', e => { if (!e.target.closest('#menu')) { const on = menuAt?.contains(e.target); if (closeMenu() && on) menuAt.shut = Date.now(); } }, true);
document.addEventListener('click', e => { const b = e.target.closest('#menu [data-mi]'); if (b) { b.blur(); closeMenu(); menuFns[+b.dataset.mi]?.(); } });
$('#menu').addEventListener('keydown', e => { const all = $$('#menu .mi:enabled'), i = all.indexOf(document.activeElement); e.stopPropagation(); if (e.key === 'Escape') { closeMenu(); menuAt?.focus?.(); } if (/^Arrow(Up|Down)$/.test(e.key)) { e.preventDefault(); all[(i + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length]?.focus(); } });
/* The same button pressed again closes its menu. */
const menuOn = (b, items) => { if (b.shut && Date.now() - b.shut < 350) { b.shut = 0; return; } openMenu(b, items); };
function floatInput(anchor, value, placeholder, done) {
  const i = $('#float-input'), r = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: anchor.x, bottom: anchor.y - 4 }; Object.assign(i.style, { left: clamp(r.left, 8, innerWidth - 300) + 'px', top: clamp(r.bottom + 4, 8, innerHeight - 48) + 'px', display: 'block' }); i.value = value || ''; i.placeholder = placeholder || ''; i.setAttribute('aria-label', placeholder || 'Name');
  let open = true; const end = ok => { if (!open) return; open = false; i.onkeydown = i.onblur = null; i.blur(); i.style.display = 'none'; if (ok) done(i.value.trim()); }; i.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') end(true); else if (e.key === 'Escape') end(false); }; i.onblur = () => end(true); i.focus(); i.select();
}
/* Over plain http a copy event is the only way to the clipboard, so one is raised. */
let forcedCopy = null;
function toSystemClipboard(text) { if (navigator.clipboard && window.isSecureContext) { navigator.clipboard.writeText(text).catch(() => {}); return; } forcedCopy = text; try { document.execCommand('copy'); } catch (_) {} forcedCopy = null; }
document.addEventListener('copy', e => { if (forcedCopy != null) { e.preventDefault(); e.stopImmediatePropagation(); e.clipboardData.setData('text/plain', forcedCopy); } }, true);
