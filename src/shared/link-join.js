/* ------------------------------------------------------------------ getting two devices connected, and connected again
   The tablet waits; the laptop chooses a paired tablet once and from then on keeps trying it. Used by the Bluetooth
   test and by the connection between the apps (pair.js). `view` gives what to say and which buttons to show, `press` does what they say. */
/* What Windows calls the ways a connection can fail. */
const linkReason = page => ({ 10049: `The tablet answered, but ${page === 'the Bluetooth test' ? 'this test' : 'Linkboard'} is not open on it.`, 10050: 'Bluetooth is off on this laptop.', 10047: 'This laptop has no Bluetooth that Windows can use.', 10060: 'The tablet did not answer. Is it on, near and waiting for the laptop?', 10064: 'The tablet did not answer. Is it on, near and waiting for the laptop?', 10061: 'The tablet refused the connection. Is it waiting for the laptop?', 10013: 'Windows did not allow the connection. Remove the tablet in Bluetooth settings and pair it again.' });
function makeJoin(port, link, { kept, keep, changed, words, resume }) {
  const tablet = port.role === 'tablet', REASON = linkReason(words.page), B = (act, text, cls = '') => `<button type="button" data-act="${act}" class="${cls}">${text}</button>`;
  let device = kept.device || null, list = null, ready = null, refused = false, opened = false, why = null, retry = 0, looking = false, found = [], idle = true, fails = 0;
  const reason = () => why && (REASON[why.code] || `${why.text || 'It did not connect.'}${why.code ? ` (${why.code})` : ''}`);
  function next(how) { clearTimeout(retry); if (idle) return; if (tablet) { if (how === 'off') opened = false; retry = setTimeout(look, 600); } else if (device) retry = setTimeout(() => to(device), how !== 'failed' ? 500 : ++fails < 20 ? 1500 : 10000); }
  /* The tablet: what is still missing before it can wait. Asked again until the laptop is there. */
  async function look() {
    clearTimeout(retry); if (looking || link.on || idle) return; looking = true;
    try { ready = await port.ready(); if (ready.supported && ready.allowed && ready.on && (!opened || !ready.open) && !idle) { const e = await port.open(); opened = !e; why = e ? { text: 'Bluetooth did not start listening. Trying again.' } : null; } else if (!ready.on) opened = false; } catch (e) { why = { text: String(e.message || e) }; }
    looking = false; changed(); if (!link.on && !idle) retry = setTimeout(look, 2500);
  }
  async function to(d) { clearTimeout(retry); device = d; changed(); const e = await port.open(d); if (e) { why = { code: 0, text: 'The Bluetooth part of the app did not start' }; next('failed'); changed(); } }
  async function search() { list = null; changed(); try { list = await port.ready(); } catch (e) { list = { error: 'helper', text: e.message }; } changed(); }
  return {
    get device() { return device; }, get idle() { return idle; },
    async begin() { idle = false; if (resume && (tablet || device) && await port.resume(device)) { if (tablet) opened = true; else return; } if (idle) return; if (tablet) look(); else if (device) to(device); else search(); },
    async end() { idle = true; opened = false; why = null; clearTimeout(retry); await port.close(); },
    up() { fails = 0; if (!tablet) { kept.device = device; keep(); } why = null; },
    down(how, more) { if (how === 'failed') why = more; next(how); },
    async press(b) {
      if (b.dataset.dev) { why = null; to(found[+b.dataset.dev]); return true; } const act = b.dataset.act;
      if (act === 'allow') { ready = await port.allow().catch(() => ready); refused = !ready?.allowed; changed(); look(); } else if (act === 'turnOn') { await port.turnOn().catch(() => {}); look(); } else if (act === 'visible') port.visible().catch(() => {}); else if (act === 'settings') port.settings(); else if (act === 'search') search();
      else if (act === 'other') { clearTimeout(retry); device = null; why = null; delete kept.device; keep(); if (link.on) await port.drop(); else await port.close(); search(); } else return false; return true;
    },
    /* [a few words, how it is going, what to show] */
    view(lost) {
      found = [];
      if (tablet) {
        if (!ready) return ['Starting', 'busy', why ? `<h2>Bluetooth did not start</h2><p>${esc(reason())}</p>` : '<h2>Starting Bluetooth</h2>']; if (!ready.supported) return ['No Bluetooth', '', '<h2>This device has no Bluetooth</h2>'];
        if (!ready.allowed) return ['Permission needed', 'busy', `<h2>Allow Bluetooth</h2><p>${refused ? 'Android did not give permission. In Android settings, open Apps → Linkboard → Permissions → Nearby devices, and choose Allow.' : 'Android asks whether Linkboard may use nearby devices. That is how the laptop connects.'}</p>${B('allow', 'Allow', 'primary')}`];
        if (!ready.on) return ['Bluetooth is off', 'busy', `<h2>Bluetooth is off</h2>${B('turnOn', 'Turn on Bluetooth', 'primary')}`];
        return ['Waiting for the laptop', 'busy', `<h2>Waiting for the laptop</h2>${why ? `<p>${esc(reason())}</p>` : ''}${words.first ? `<p>${words.first}</p>` : ''}<p>This tablet is called <b>${esc(ready.name || 'unknown')}</b>.</p><p>The first time, pair the two:</p><ol><li>On the laptop, ${words.open} and press <b>Bluetooth settings</b>, then <b>Add device</b>.</li><li>Press <b>Make visible</b> here, then choose this tablet on the laptop. Accept the same code on both.</li><li>Back in the app on the laptop, choose this tablet.</li></ol>${B('visible', 'Make visible for 3 minutes', words.first ? '' : 'primary')}${B('settings', 'Bluetooth settings')}`];
      }
      if (device) return [lost ? 'Reconnecting' : 'Connecting', 'busy', `<h2>${lost ? 'Lost the tablet. Reconnecting' : `Connecting to ${esc(device.name)}`}</h2><p>${esc(reason() || (lost ? words.alone : 'This can take a few seconds.'))}</p>${B('other', 'Choose another tablet')}${B('settings', 'Bluetooth settings')}`];
      if (!list) return ['Looking', 'busy', '<h2>Looking for paired devices</h2>'];
      if (list.error) return ['Not available', '', list.error === 'windows' ? '<h2>This needs Windows</h2><p>The laptop side only works in the Windows app.</p>' : `<h2>The Bluetooth part did not start</h2><p>Windows or its virus scanner may have stopped LinkboardBluetooth.exe. (${esc(list.text)})</p>${B('search', 'Try again', 'primary')}`];
      if (!list.on) return ['Bluetooth is off', '', `<h2>Bluetooth is off or missing</h2><p>Turn it on for this laptop, then look again.</p>${B('settings', 'Bluetooth settings', 'primary')}${B('search', 'Look again')}`];
      found = [...list.devices].sort((a, b) => (a.kind === 4) - (b.kind === 4)); /* headphones and speakers last */
      return ['Not connected', '', `<h2>${found.length ? 'Choose the tablet' : 'No paired devices yet'}</h2>${found.map((d, i) => `<button type="button" class="dev" data-dev="${i}"><span>${esc(d.name || d.address)}</span>${d.connected ? '<small>nearby</small>' : ''}</button>`).join('')}<p style="margin-top:14px">${found.length ? 'Not in the list? Pair it first:' : 'Pair the tablet first:'}</p><ol><li>On the tablet, ${words.open} and press <b>Make visible</b>.</li><li>Press <b>Bluetooth settings</b> below, then <b>Add device</b>, and choose the tablet. In Windows 11, if it is not shown, set <b>Bluetooth devices discovery</b> to <b>Advanced</b>.</li><li>Come back and press <b>Look again</b>.</li></ol>${B('settings', 'Bluetooth settings')}${B('search', 'Look again')}`];
    }
  };
}
