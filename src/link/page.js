/* ------------------------------------------------------------------ the test page. The same page runs on both devices. */
const role = nativeApp && window.Capacitor.Plugins?.BluetoothLink ? 'tablet' : window.desktop?.tablet ? 'laptop' : null, port = role && linkPorts[role](), tablet = role === 'tablet';
const kept = (() => { try { return JSON.parse(localStorage.getItem('bluetooth-test') || '{}'); } catch { return {}; } })(), keep = () => { try { localStorage.setItem('bluetooth-test', JSON.stringify(kept)); } catch { /* full */ } };
let S = { i: 0, v: 8, rev: 0 }, peer = null, version = '', running = false, rows = null, doing = '', lostAt = 0, upAt = 0, drops = [], about = null;
const updates = tablet ? window.Capacitor.Plugins.AppUpdates : window.desktop?.updates; updates?.installed?.().then(r => { version = r.version; }, () => {});

/* ---- the slides */
function paint(what = 'both') { drawSlide(S.i, S.v); $('#load span').textContent = `Motor current: ${S.v} A`; if (what === 'both') $('#load input').value = S.v; $('#load').style.visibility = S.i === 1 ? '' : 'hidden'; $('#back').disabled = !S.i; $('#next').disabled = S.i === SLIDES.length - 1; }
let telling = false;
/* Whoever changes something numbers it. After a dropped connection the higher number wins, so the laptop can carry on alone. */
function change(patch, what) { S = { ...S, ...patch, rev: S.rev + 1 }; paint(what); if (!telling) { telling = true; requestAnimationFrame(() => { telling = false; link?.send({ t: 'state', s: S }); }); } }
function take(s) { if (!s || !SLIDES[s.i] || !(s.rev > S.rev || s.rev === S.rev && !tablet)) return; S = { i: s.i, v: +s.v || 0, rev: s.rev }; paint(); }
const step = d => { const i = S.i + d; if (SLIDES[i]) change({ i }); };
$('#next').onclick = () => step(1); $('#back').onclick = () => step(-1); $('#load input').oninput = e => change({ v: +e.target.value }, 'slide'); $('#full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : $('#stage').requestFullscreen?.().catch(() => {});
addEventListener('keydown', e => { if (e.target.closest?.('input,button,a') && e.key === ' ' || e.target.matches?.('input') || e.ctrlKey || e.altKey || e.metaKey) return; if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); step(1); } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); step(-1); } });
{
  const stage = $('#stage'), at = e => { const r = stage.getBoundingClientRect(); return [+((e.clientX - r.left) / r.width).toFixed(4), +((e.clientY - r.top) / r.height).toFixed(4)]; }; let pen = null, finger = null, n = 0;
  const flush = end => { if (!pen) return; if (pen.pts.length || end) link?.send({ t: 'ink', id: pen.id, p: pen.pts, ...(end && { end: 1 }) }); pen.pts = []; pen.due = 0; };
  stage.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') { finger = { x: e.clientX, y: e.clientY }; return; } if (e.button) return; e.preventDefault(); try { stage.setPointerCapture(e.pointerId); } catch { /* gone already */ } pen = { id: role + ++n + Math.random().toString(36).slice(2, 6), pts: [at(e)], due: 0 }; addInk(pen.id, pen.pts); pen.due = requestAnimationFrame(() => flush()); });
  stage.addEventListener('pointermove', e => { if (!pen || e.pointerType === 'touch') return; const pts = (e.getCoalescedEvents?.() || []).map(at); if (!pts.length) pts.push(at(e)); pen.pts.push(...pts); addInk(pen.id, pts); pen.due ||= requestAnimationFrame(() => flush()); });
  const lift = () => { if (!pen) return; cancelAnimationFrame(pen.due); addInk(pen.id, [], true); flush(true); pen = null; };
  stage.addEventListener('pointerup', e => { if (e.pointerType !== 'touch') return lift(); const f = finger; finger = null; if (!f) return; const dx = e.clientX - f.x; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - f.y) * 1.5) step(dx < 0 ? 1 : -1); });
  stage.addEventListener('pointercancel', () => { finger = null; lift(); });
}

/* ---- what the other device says */
const link = port && makeLink(port, {
  hello: () => ({ role, version, s: S, about: navigator.userAgent }),
  up(m, name) {
    peer = { name: name || (tablet ? 'the laptop' : 'the tablet'), version: m.version, about: m.about }; about = peer; const now = Date.now();
    if (lostAt) { drops[0].back = now - lostAt; lostAt = 0; } upAt = now; take(m.s); if (!tablet) { kept.device = device; keep(); } why = null; show();
  },
  down(reason, more, was) { Measure.stop(); if (was && peer) { lostAt = Date.now(); drops.unshift({ at: lostAt, up: lostAt - upAt }); } peer = null; if (running && !tablet) { running = false; doing = ''; } if (reason === 'failed') why = more; next(reason); show(); },
  message(m) {
    if (m.t === 'state') take(m.s); else if (m.t === 'ink' && Array.isArray(m.p)) addInk(m.id, m.p, m.end); else if (m.t === 'run' && tablet) measure();
    else if (m.t === 'blob') { if (tablet) Measure.got(m); else { heardBytes += m.s.length; if (m.end) { link.send({ t: 'count', n: heardBytes }); heardBytes = 0; } } } else if (m.t === 'count') Measure.counted?.(m.n); else if (m.t === 'want') Measure.pour(link);
    else if (m.t === 'results') { rows = m.rows; doing = m.doing || ''; running = !!m.doing; show(); }
  }
});
let heardBytes = 0;

/* ---- getting connected, and connected again. The tablet waits; the laptop keeps trying. */
let device = kept.device || null, list = null, ready = null, refused = false, opened = false, why = null, retry = 0, looking = false;
function next(reason) { clearTimeout(retry); if (tablet) { if (reason === 'off') opened = false; retry = setTimeout(look, 600); } else if (device) retry = setTimeout(() => join(device), reason === 'failed' ? 1500 : 500); }
/* The tablet: what is still missing before it can wait. Asked again until the laptop is there. */
async function look() {
  clearTimeout(retry); if (looking || !link || link.on) return; looking = true;
  try { ready = await port.ready(); if (ready.supported && ready.allowed && ready.on && (!opened || !ready.open)) { const e = await port.open(); opened = !e; why = e ? { text: 'Bluetooth did not start listening. Trying again.' } : null; } else if (!ready.on) opened = false; } catch (e) { why = { text: String(e.message || e) }; }
  looking = false; show(); if (!link.on) retry = setTimeout(look, 2500);
}
async function join(d) { clearTimeout(retry); device = d; show(); const e = await port.open(d); if (e) { why = { code: 0, text: 'The Bluetooth part of the app did not start' }; next('failed'); show(); } }
async function search() { list = null; show(); try { list = await port.ready(); } catch (e) { list = { error: 'helper', text: e.message }; } show(); }
/* What Windows calls the ways a connection can fail. */
const REASON = { 10049: 'The tablet answered, but this test is not open on it.', 10050: 'Bluetooth is off on this laptop.', 10047: 'This laptop has no Bluetooth that Windows can use.', 10060: 'The tablet did not answer. Is it on, near and running this test?', 10064: 'The tablet did not answer. Is it on, near and running this test?', 10061: 'The tablet refused the connection. Is this test open on it?', 10013: 'Windows did not allow the connection. Remove the tablet in Bluetooth settings and pair it again.' };
const reason = () => why && (REASON[why.code] || `${why.text || 'It did not connect.'}${why.code ? ` (${why.code})` : ''}`);

/* ---- the words around the slide */
const secs = ms => ms < 9950 ? (ms / 1000).toFixed(1) + ' s' : ms < 60000 ? Math.round(ms / 1000) + ' s' : `${Math.floor(ms / 60000)} min ${Math.round(ms % 60000 / 1000)} s`, clock = t => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const B = (act, text, cls = '') => `<button type="button" data-act="${act}" class="${cls}">${text}</button>`;
function joinHTML() {
  if (!role) return ['Not connected', '', '<h2>Open this in the apps</h2><p>The test uses Bluetooth, which a browser page cannot. Open it in the Android app on the tablet and in the Windows app on the laptop: press the logo at the top left, then <b>Bluetooth test</b>.</p>'];
  if (peer) return [`Connected to ${esc(peer.name)}`, 'up', `<h2>Connected</h2><p>Change slides, move the current on slide 2 and draw on slide 3. Both screens should follow.</p>${tablet ? '' : B('other', 'Use another tablet')}`];
  if (tablet) {
    if (!ready) return ['Starting', 'busy', why ? `<h2>Bluetooth did not start</h2><p>${esc(reason())}</p>` : '<h2>Starting Bluetooth</h2>']; if (!ready.supported) return ['No Bluetooth', '', '<h2>This device has no Bluetooth</h2>'];
    if (!ready.allowed) return ['Permission needed', 'busy', `<h2>Allow Bluetooth</h2><p>${refused ? 'Android did not give permission. In Android settings, open Apps → Linkboard → Permissions → Nearby devices, and choose Allow.' : 'Android asks whether Linkboard may use nearby devices. That is how the laptop connects.'}</p>${B('allow', 'Allow', 'primary')}`];
    if (!ready.on) return ['Bluetooth is off', 'busy', `<h2>Bluetooth is off</h2>${B('turnOn', 'Turn on Bluetooth', 'primary')}`];
    return ['Waiting for the laptop', 'busy', `<h2>Waiting for the laptop</h2>${why ? `<p>${esc(reason())}</p>` : ''}<p>This tablet is called <b>${esc(ready.name || 'unknown')}</b>.</p><p>The first time, pair the two:</p><ol><li>On the laptop, open the Bluetooth test and press <b>Bluetooth settings</b>, then <b>Add device</b>.</li><li>Press <b>Make visible</b> here, then choose this tablet on the laptop. Accept the same code on both.</li><li>Back in the test on the laptop, choose this tablet.</li></ol>${B('visible', 'Make visible for 3 minutes', 'primary')}${B('settings', 'Bluetooth settings')}`];
  }
  if (device) return [lostAt ? 'Reconnecting' : 'Connecting', 'busy', `<h2>${lostAt ? 'Lost the tablet. Reconnecting' : `Connecting to ${esc(device.name)}`}</h2><p>${esc(reason() || (lostAt ? 'You can carry on from this laptop. The tablet catches up when it is back.' : 'This can take a few seconds.'))}</p>${B('other', 'Choose another tablet')}${B('settings', 'Bluetooth settings')}`];
  if (!list) return ['Looking', 'busy', '<h2>Looking for paired devices</h2>'];
  if (list.error) return ['Not available', '', list.error === 'windows' ? '<h2>This needs Windows</h2><p>The laptop side of the test only works in the Windows app.</p>' : `<h2>The Bluetooth part did not start</h2><p>Windows or its virus scanner may have stopped LinkboardBluetooth.exe. (${esc(list.text)})</p>${B('search', 'Try again', 'primary')}`];
  if (!list.on) return ['Bluetooth is off', '', `<h2>Bluetooth is off or missing</h2><p>Turn it on for this laptop, then look again.</p>${B('settings', 'Bluetooth settings', 'primary')}${B('search', 'Look again')}`];
  const found = [...list.devices].sort((a, b) => (a.kind === 4) - (b.kind === 4)); /* headphones and speakers last */
  return ['Not connected', '', `<h2>${found.length ? 'Choose the tablet' : 'No paired devices yet'}</h2>${found.map((d, i) => `<button type="button" class="dev" data-dev="${i}"><span>${esc(d.name || d.address)}</span>${d.connected ? '<small>nearby</small>' : ''}</button>`).join('')}<p style="margin-top:14px">${found.length ? 'Not in the list? Pair it first:' : 'Pair the tablet first:'}</p><ol><li>On the tablet, open the Bluetooth test and press <b>Make visible</b>.</li><li>Press <b>Bluetooth settings</b> below, then <b>Add device</b>, and choose the tablet. In Windows 11, if it is not shown, set <b>Bluetooth devices discovery</b> to <b>Advanced</b>.</li><li>Come back and press <b>Look again</b>.</li></ol>${B('settings', 'Bluetooth settings')}${B('search', 'Look again')}`, found];
}
let found = [], shownJoin = '';
function show() {
  const [text, cls, html, devs] = joinHTML(); found = devs || []; const s = $('#state'); if (s.textContent !== text) s.textContent = text; s.className = cls; if (html !== shownJoin) { shownJoin = html; $('#join').innerHTML = html; }
  document.body.classList.toggle('alone', !peer); $('#talk').hidden = !role; $('#test').hidden = !peer && !rows; $('#run').disabled = !peer || running; $('#run').textContent = running ? doing || 'Measuring' : rows ? 'Measure again' : 'Start, 40 seconds'; $('#how').textContent = running ? 'Leave both devices alone until it is done.' : 'Measures how fast slides and pen strokes arrive.';
  $('#results').innerHTML = !rows ? '' : (running ? '' : `<p class="sum">${rows.length === 5 ? verdict(rows) : 'The connection was lost before the end.'}</p>`) + rows.map(r => `<div class="row ${['good', 'fair'].includes(r.g) ? r.g : 'poor'}"><div><span>${esc(r.name)}</span><b>${esc(r.value)}</b></div><small>${esc(r.note)}</small></div>`).join(''); $('#copy').hidden = running || !rows;
  $('#drops').hidden = !peer && !drops.length; $('#drops ol').innerHTML = drops.slice(0, 8).map(d => `<li>${clock(d.at)}, after ${secs(d.up)}. ${d.back ? `Back in ${secs(d.back)}` : 'Not back yet'}</li>`).join('');
}
async function measure() {
  if (running || !link.on) return; running = true; rows = []; const tell = () => { link.send({ t: 'results', rows, doing }); show(); }, step = (d, r) => { if (d) doing = d; if (r) rows = r; tell(); };
  try { await Measure.run(link, step); } catch { /* the rows that were done stay */ } running = false; doing = ''; tell();
}
$('#run').onclick = () => tablet ? measure() : link.send({ t: 'run' });
function report() {
  const other = tablet ? 'Laptop' : 'Tablet', me = tablet ? 'Tablet' : 'Laptop';
  return [`Linkboard Bluetooth test, ${new Date().toLocaleString()}`, rows.length === 5 ? verdict(rows) : 'Stopped before the end', '', ...rows.map(r => `${r.name}: ${r.value} (${r.g}). ${r.note}`), '', drops.length ? 'Dropped: ' + drops.map(d => `${clock(d.at)} after ${secs(d.up)}, ${d.back ? 'back in ' + secs(d.back) : 'not back'}`).join('; ') : 'No dropped connections', `${me}: ${version || '?'}, ${navigator.userAgent}`, ...(about ? [`${other}: ${about.version || '?'}, ${about.about}`] : [])].join('\n');
}
$('#copy').onclick = async () => { const text = report(), b = $('#copy'); let ok = true; try { await navigator.clipboard.writeText(text); } catch { const t = document.createElement('textarea'); t.value = text; document.body.append(t); t.select(); ok = document.execCommand('copy'); t.remove(); } b.textContent = ok ? 'Copied' : 'Could not copy'; setTimeout(() => { b.textContent = 'Copy the results'; }, 2200); };
$('#join').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return; if (b.dataset.dev) { why = null; join(found[+b.dataset.dev]); return; } const act = b.dataset.act;
  if (act === 'allow') { ready = await port.allow().catch(() => ready); refused = !ready?.allowed; show(); look(); } else if (act === 'turnOn') { await port.turnOn().catch(() => {}); look(); } else if (act === 'visible') port.visible().catch(() => {}); else if (act === 'settings') port.settings(); else if (act === 'search') search();
  else if (act === 'other') { clearTimeout(retry); device = null; why = null; delete kept.device; keep(); const n = drops.length; if (link.on) await port.drop(); else await port.close(); drops = drops.slice(drops.length - n); lostAt = 0; search(); }
};
addEventListener('pagehide', () => { port?.close(); });
paint(); show();
if (link) link.start().then(() => { if (tablet) look(); else if (device) join(device); else search(); });
