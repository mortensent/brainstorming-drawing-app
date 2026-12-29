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
    peer = { name: name || (tablet ? 'the laptop' : 'the tablet'), version: m.version, about: m.about, other: m.page === 'sidequest' }; about = peer; const now = Date.now();
    if (lostAt) { drops[0].back = now - lostAt; lostAt = 0; } upAt = now; take(m.s); join.up(); show();
  },
  down(reason, more, was) { Measure.stop(); if (was && peer) { lostAt = Date.now(); drops.unshift({ at: lostAt, up: lostAt - upAt }); } peer = null; if (running && !tablet) { running = false; doing = ''; } join.down(reason, more); show(); },
  message(m) {
    if (m.t === 'state') take(m.s); else if (m.t === 'ink' && Array.isArray(m.p)) addInk(m.id, m.p, m.end); else if (m.t === 'run' && tablet) measure();
    else if (m.t === 'blob') { if (tablet) Measure.got(m); else { heardBytes += m.s.length; if (m.end) { link.send({ t: 'count', n: heardBytes }); heardBytes = 0; } } } else if (m.t === 'count') Measure.counted?.(m.n); else if (m.t === 'want') Measure.pour(link);
    else if (m.t === 'results') { rows = m.rows; doing = m.doing || ''; running = !!m.doing; show(); }
  }
});
let heardBytes = 0;

/* ---- the words around the slide */
const secs = ms => ms < 9950 ? (ms / 1000).toFixed(1) + ' s' : ms < 60000 ? Math.round(ms / 1000) + ' s' : `${Math.floor(ms / 60000)} min ${Math.round(ms % 60000 / 1000)} s`, clock = t => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const B = (act, text, cls = '') => `<button type="button" data-act="${act}" class="${cls}">${text}</button>`;
/* Getting connected, and connected again: shared/link-join.js. */
const join = link && makeJoin(port, link, { kept, keep, changed: () => show(), words: { page: 'the Bluetooth test', open: 'open the Bluetooth test', alone: 'You can carry on from this laptop. The tablet catches up when it is back.' } });
function joinHTML() {
  if (!role) return ['Not connected', '', '<h2>Open this in the apps</h2><p>The test uses Bluetooth, which a browser page cannot. Open it in the Android app on the tablet and in the Windows app on the laptop: press the logo at the top left, then <b>Bluetooth test</b>.</p>'];
  if (peer?.other) return ['Not the test', '', `<h2>Side quest is open on the other device</h2><p>Open the Bluetooth test there too, or use Side quest on both.</p>`];
  if (peer) return [`Connected to ${esc(peer.name)}`, 'up', `<h2>Connected</h2><p>Change slides, move the current on slide 2 and draw on slide 3. Both screens should follow.</p>${tablet ? '' : B('other', 'Use another tablet')}`];
  return join.view(!!lostAt);
}
let shownJoin = '';
function show() {
  const [text, cls, html] = joinHTML(), s = $('#state'); if (s.textContent !== text) s.textContent = text; s.className = cls; if (html !== shownJoin) { shownJoin = html; $('#join').innerHTML = html; }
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
  const b = e.target.closest('button'); if (!b) return; const n = drops.length, act = b.dataset.act; await join.press(b); if (act === 'other') { drops = drops.slice(drops.length - n); lostAt = 0; show(); }
};
addEventListener('pagehide', () => { port?.close(); });
paint(); show();
if (link) link.start().then(() => join.begin());
