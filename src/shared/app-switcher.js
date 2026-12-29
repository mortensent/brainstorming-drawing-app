const appsMenu = () => document.getElementById('appsw'), appsLogo = () => document.querySelector('#titlebar .logo');
function closeApps() { appsMenu()?.classList.remove('on'); appsLogo()?.classList.remove('open'); appsLogo()?.setAttribute('aria-expanded', 'false'); }

// Use the bundled manifest when apps.json is unavailable, including local files.
function installAppSwitcher(APP_ID, APP_ROOT, saveBeforeSwitch) {
  const APPS_BUILTIN = /* @inline apps.json */;
  let appsList = null;
  const updates = nativeApp ? window.Capacitor?.Plugins?.AppUpdates : window.desktop?.updates;
  const linkable = nativeApp ? window.Capacitor?.Plugins?.BluetoothLink : window.desktop?.tablet;
  let checkPending = false, status = '';
  function updateFooter(m) {
    const button = m.querySelector('[data-update-check]');
    const version = m.querySelector('[data-version]');
    const paint = () => {
      const check = m.querySelector('[data-update-check]');
      if (!check) return;
      check.disabled = checkPending;
      m.querySelector('[role=status]').textContent = status;
    };
    updates.installed().then(info => version.textContent = 'Version ' + info.version)
      .catch(() => version.textContent = 'Version unavailable');
    paint();
    button.onclick = async e => {
      e.stopPropagation();
      if (checkPending) return;
      checkPending = true;
      status = 'Checking for updates…';
      paint();
      try {
        const result = await updates.check();
        const messages = {
          current: 'You’re up to date.',
          installing: 'Installing update…',
          portable: 'Version ' + result.version + ' is out: ' + result.url,
          ready: 'Version ' + result.version + ' is ready. Leave the app to install it.',
          confirm: 'Version ' + result.version + ' is ready. Follow the Android prompts to update.'
        };
        status = messages[result.state] || 'Couldn’t check for updates. Check Tailscale and try again.';
      } catch {
        status = 'Couldn’t check for updates. Try again.';
      } finally {
        checkPending = false;
        paint();
      }
    };
  }
  async function loadApps() {
    if (appsList) return appsList;
    if (location.protocol === 'file:') return APPS_BUILTIN;
    try { const r = await fetch(APP_ROOT + 'apps.json', { cache: 'no-cache' }); if (r.ok) { const j = await r.json(); if (Array.isArray(j.apps) && j.apps.length) appsList = j.apps; } } catch (_) {}
    return (appsList = appsList || APPS_BUILTIN);
  }
  function appHref(app) {
    const path = APP_ROOT + (app.path || '');
    return location.protocol === 'file:' ? path + 'index.html' : appPage(path);
  }
  async function openApps() {
    const m = appsMenu(), logo = appsLogo(); if (!m || !logo) return;
    if (m.classList.contains('on')) { closeApps(); return; }
    const list = await loadApps();
    m.innerHTML = '<div class="ah">Apps</div>' + list.map(a => `<a role="menuitem" href="${esc(appHref(a))}" class="${a.id === APP_ID ? 'cur' : ''}" data-app="${esc(a.id)}"><span class="ai" style="background:${esc(a.bg || '#64748b')}">${a.icon || ''}</span><span class="at"><b>${esc(a.name)}</b><small>${esc(a.tagline || '')}</small></span>${a.id === APP_ID ? '<span class="ck">✓ open</span>' : ''}</a>`).join('')
      + (updates ? `<div class="ft"><div class="update-row"><span data-version>Version…</span>
        <button type="button" role="menuitem" data-update-check>Check for updates</button></div>
        <div role="status" aria-live="polite"></div></div>${linkable ? `${typeof Pair !== 'undefined' && Pair?.role ? `<button type="button" role="menuitem" class="tool" data-pair>${esc(Pair.label())}</button>` : ''}<a role="menuitem" class="tool" href="${appPage(APP_ROOT + 'link/')}" data-app="link">Bluetooth test</a>` : ''}` : `<div class="ft">Ctrl-click to open an app in a new tab.</div>`);
    if (updates) updateFooter(m); const joint = m.querySelector('[data-pair]'); if (joint) joint.onclick = e => { e.stopPropagation(); closeApps(); Pair.openUp(); };
    const r = logo.getBoundingClientRect(); m.style.left = Math.max(8, Math.min(r.left - 6, innerWidth - 338)) + 'px'; m.style.top = (r.bottom + 12) + 'px';
    m.classList.add('on'); logo.classList.add('open'); logo.setAttribute('aria-expanded', 'true'); (m.querySelector('a.cur') || m.querySelector('a'))?.focus();
  }
  const logo = appsLogo();
  if (!logo || logo.classList.contains('apps')) return;
  if (location.protocol === 'file:' && !location.pathname.endsWith('/index.html')) return;
  if (!appsMenu()) document.body.insertAdjacentHTML('beforeend', '<div id="appsw" role="menu" aria-label="Apps"></div>');
  logo.classList.add('apps'); logo.setAttribute('role', 'button'); logo.tabIndex = 0; logo.title = 'Switch app';
  logo.setAttribute('aria-label', 'Switch app');
  logo.setAttribute('aria-haspopup', 'menu');
  logo.setAttribute('aria-controls', 'appsw');
  logo.setAttribute('aria-expanded', 'false');
  logo.addEventListener('click', e => { e.stopPropagation(); openApps(); });
  logo.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); openApps(); } });
  appsMenu().addEventListener('click', async e => {
    const a = e.target.closest('a[data-app]'); if (!a) return; e.stopPropagation();
    if (a.dataset.app === APP_ID) { e.preventDefault(); closeApps(); return; }
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1) { closeApps(); return; }   /* a new tab: let the browser open it */
    e.preventDefault(); closeApps(); if (await saveBeforeSwitch()) location.href = a.href;
  });
  appsMenu().addEventListener('keydown', e => {
    const items = [...appsMenu().querySelectorAll('a,button:enabled')], i = items.indexOf(document.activeElement);
    if (e.key === 'Escape') { closeApps(); logo.focus(); } else if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length]?.focus(); } else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length]?.focus(); }
    e.stopPropagation();
  });
  document.addEventListener('pointerdown', e => { if (appsMenu()?.classList.contains('on') && !e.target.closest('#appsw,#titlebar .logo')) closeApps(); }, true);
}
