/* ------------------------------------------------------------------ the app switcher
   Click the logo to move between the apps in this series. The list is read from apps.json beside
   the apps, so adding an app means adding one entry there; this copy is the fallback when that file
   cannot be read. Work is saved before leaving. Not shown in exported files, which stand alone. */
const APP_ID = 'sidequest', APP_ROOT = '../';
const APPS_BUILTIN = [{"id": "linkboard", "name": "Linkboard", "tagline": "Drawings: boxes, signals, buses and parts", "path": "", "bg": "linear-gradient(135deg,#34d399,#059669)", "icon": "<svg viewBox=\"0 0 20 20\" fill=\"none\" stroke=\"#fff\" stroke-width=\"1.8\"><rect x=\"2\" y=\"3\" width=\"7\" height=\"5\" rx=\"1.5\" fill=\"#fff\" stroke=\"none\"/><rect x=\"11\" y=\"12\" width=\"7\" height=\"5\" rx=\"1.5\" fill=\"#fff\" stroke=\"none\"/><path d=\"M5.5 8v4a2.5 2.5 0 0 0 2.5 2.5h3\"/></svg>"}, {"id": "sidequest", "name": "Side quest", "tagline": "Presentations with side quests and a map", "path": "sidequest/", "bg": "linear-gradient(135deg,#818cf8,#4f46e5)", "icon": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke-linecap=\"round\"><path d=\"M3 15h18\" stroke=\"#fff\" stroke-width=\"2.2\"/><path d=\"M7.5 15c0-6 9-6 9 0\" stroke=\"#fbbf24\" stroke-width=\"2.2\"/><circle cx=\"3.5\" cy=\"15\" r=\"1.8\" fill=\"#fff\"/><circle cx=\"20.5\" cy=\"15\" r=\"1.8\" fill=\"#fff\"/></svg>"}];
let appsList = null;
async function loadApps() {
  if (appsList) return appsList;
  try { const r = await fetch(APP_ROOT + 'apps.json', { cache: 'no-cache' }); if (r.ok) { const j = await r.json(); if (Array.isArray(j.apps) && j.apps.length) appsList = j.apps; } } catch (_) {}
  return (appsList = appsList || APPS_BUILTIN);
}
const appsMenu = () => document.getElementById('appsw'), appsLogo = () => document.querySelector('#titlebar .logo');
function closeApps() { appsMenu()?.classList.remove('on'); appsLogo()?.classList.remove('open'); }
async function openApps() {
  const m = appsMenu(), logo = appsLogo(); if (!m || !logo) return;
  if (m.classList.contains('on')) { closeApps(); return; }
  const list = await loadApps();
  m.innerHTML = '<div class="ah">Apps</div>' + list.map(a => `<a href="${esc(APP_ROOT + (a.path || ''))}" class="${a.id === APP_ID ? 'cur' : ''}" data-app="${esc(a.id)}"><span class="ai" style="background:${esc(a.bg || '#64748b')}">${a.icon || ''}</span><span class="at"><b>${esc(a.name)}</b><small>${esc(a.tagline || '')}</small></span>${a.id === APP_ID ? '<span class="ck">✓ open</span>' : ''}</a>`).join('')
    + `<div class="ft">Your work is saved as you go, so switching loses nothing. Ctrl-click opens an app in a new tab.${list.length < 3 ? ' More apps in this series will appear here.' : ''}</div>`;
  const r = logo.getBoundingClientRect(); m.style.left = Math.max(8, r.left - 6) + 'px'; m.style.top = (r.bottom + 12) + 'px';
  m.classList.add('on'); logo.classList.add('open'); (m.querySelector('a.cur') || m.querySelector('a'))?.focus();
}
function setupApps() {
  const logo = appsLogo(); if (!logo || VIEWER || AUDIENCE || EMB || location.protocol === 'file:') return;
  if (!appsMenu()) document.body.insertAdjacentHTML('beforeend', '<div id="appsw" role="menu"></div>');
  logo.classList.add('apps'); logo.setAttribute('role', 'button'); logo.tabIndex = 0; logo.title = 'Switch app';
  logo.addEventListener('click', e => { e.stopPropagation(); openApps(); });
  logo.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openApps(); } });
  appsMenu().addEventListener('click', async e => {
    const a = e.target.closest('a[data-app]'); if (!a) return; e.stopPropagation();
    if (a.dataset.app === APP_ID) { e.preventDefault(); closeApps(); return; }
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1) { closeApps(); return; }   /* a new tab: let the browser open it */
    e.preventDefault(); closeApps(); if (flushDeck()) location.href = a.href;
  });
  appsMenu().addEventListener('keydown', e => {
    const items = [...appsMenu().querySelectorAll('a')], i = items.indexOf(document.activeElement);
    if (e.key === 'Escape') { closeApps(); logo.focus(); } else if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length]?.focus(); } else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length]?.focus(); }
    e.stopPropagation();
  });
  document.addEventListener('pointerdown', e => { if (appsMenu()?.classList.contains('on') && !e.target.closest('#appsw,#titlebar .logo')) closeApps(); }, true);
}
