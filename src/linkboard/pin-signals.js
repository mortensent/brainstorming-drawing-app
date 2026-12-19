/* ------------------------------------------------------------------ signals: single named wires
   A signal belongs to the drawing (doc.signals) and is given to boxes (n.sigs). Every box that has
   it is on the same wire, so nothing needs drawing between them: each box shows a flag. On a box
   with ports it takes one, a GPIO first, so an MCU's interrupt input uses one of its GPIOs.
   Make one in the Signals tab; drag it onto a box, or click it and click boxes. */
const sigById = id => (doc.signals || []).find(s => s.id === id);
const boxesWith = id => doc.nodes.filter(n => n.sigs?.some(x => x.signal === id));
const SIG_ROLES = [['out', 'Drives it'], ['in', 'Listens'], ['both', 'Both']];
/* A rail is a signal of kind 'rail': its flags sit on the top edge, filled on the box that makes it. */
const RAIL_ROLES = [['out', 'Makes it'], ['in', 'Runs from it']];
const isRailSig = d => d?.kind === 'rail';
const rolesFor = d => isRailSig(d) ? RAIL_ROLES : SIG_ROLES;
const roleGlyph = r => r === 'out' ? '→' : r === 'in' ? '←' : '↔';
const SIG_PORT_TYPES = ['sig-gpio', 'sig-int', 'sig-rst', 'sig-pwm', 'sig-clk', 'sig-an'];

function newSignal(name, kind) {
  name = String(name || '').trim().replace(/\s+/g, '_');
  if (!name) return null;
  const ex = (doc.signals || []).find(s => s.name.toUpperCase() === name.toUpperCase());
  if (ex) { toast(`${ex.name} already exists`); return ex.id; }
  const used = new Set((doc.signals || []).map(s => s.color)), color = kind === 'rail' ? 'red' : ['amber', 'pink', 'violet', 'teal', 'lime', 'sky', 'orange'].find(c => !used.has(c)) || 'amber';
  const s = { id: uid('g'), name, color, note: '' };
  if (kind === 'rail') { s.kind = 'rail'; const v = relVolts(name); if (Number.isFinite(v)) s.volts = relV(v); }
  mutate(() => { (doc.signals ||= []).push(s); });
  return s.id;
}
/* The port a signal uses on a box: a free GPIO first, then any signal-type port. */
function signalPort(n, uses = portUses()) {
  const free = p => { const m = portMax(p); return !m || (uses.get(n.id + ':' + p.id) || 0) < m; };
  const ok = (n.ports || []).filter(p => SIG_PORT_TYPES.includes(p.type));
  return ok.find(p => p.type === 'sig-gpio' && free(p)) || ok.find(free) || null;
}
function assignSignal(nodeId, sigId) {
  const n = byId(nodeId), s = sigById(sigId); if (!n || !s) return;
  if (n.sigs?.some(x => x.signal === sigId)) { toast(`${n.name} already has ${s.name}`); return; }
  const rail = isRailSig(s), port = rail ? null : signalPort(n), first = !boxesWith(sigId).length;
  mutate(() => { (n.sigs ||= []).push({ signal: sigId, role: first ? 'out' : 'in', port: port?.id || null, pin: '' }); });
  toast(`${n.name} ${rail ? (first ? 'makes' : 'runs from') : first ? 'drives' : 'listens to'} ${s.name}${port ? ` on ${port.name}` : ''}`);
}
function removeSignalFrom(nodeId, sigId) { const n = byId(nodeId); if (n) mutate(() => { n.sigs = n.sigs.filter(x => x.signal !== sigId); if (!n.sigs.length) delete n.sigs; }); }
function deleteSignal(id) {
  const s = sigById(id), n = boxesWith(id).length; if (!s) return;
  if (n && !confirm(`Delete ${s.name}? It comes off ${n} box${n === 1 ? '' : 'es'}.`)) return;
  mutate(() => { doc.signals = doc.signals.filter(x => x.id !== id); for (const b of doc.nodes) if (b.sigs) { b.sigs = b.sigs.filter(x => x.signal !== id); if (!b.sigs.length) delete b.sigs; } });
  if (view.armSig === id) view.armSig = null;
  if (view.focusSig === id) view.focusSig = null;
}
function armSignal(id) { view.armSig = view.armSig === id ? null : id; if (view.armSig && view.tool !== 'select') setTool('select'); else { renderPalette(); renderTop(); } }

/* ---- the Signals tab */
function renderSignalPane() {
  const el = $('#sig-list'); if (!el) return;
  const list = doc.signals || [];
  const sub = (s, on) => !on.length ? 'on no boxes yet' : isRailSig(s) ? `rail · ${(on.find(n => n.sigs.find(a => a.signal === s.id).role === 'out') || { name: 'nothing' }).name} makes it · ${on.length} box${on.length === 1 ? '' : 'es'}` : on.map(n => n.name).join(' · ');
  el.innerHTML = list.length ? `<div class="tag-list">${list.slice().sort((a, b) => isRailSig(b) - isRailSig(a)).map(s => { const on = boxesWith(s.id);
    return `<button class="tag-item sig-item${view.armSig === s.id ? ' on' : ''}" draggable="true" data-sigdef="${s.id}" title="Drag onto a box, or click and then click boxes · double-click to rename · right-click for more">
      <span class="dot" style="background:var(--c-${s.color})"></span><span><span class="nm">${esc(s.name)}</span><span class="sg">${esc(sub(s, on))}</span></span></button>`; }).join('')}</div>`
    : '<p class="hint-sm">No signals yet. Name one above, such as IMU_INT or LED_EN.</p>';
}
$('#sig-new')?.addEventListener('submit', e => {
  e.preventDefault(); const inp = $('#sig-new-name'), id = newSignal(inp.value);
  if (id) { inp.value = ''; view.armSig = id; renderPalette(); renderTop(); toast('Drag it onto a box, or click boxes to give it to them'); }
});
document.addEventListener('click', e => {
  const it = e.target.closest?.('#sig-list [data-sigdef]'); if (!it) return;
  armSignal(it.dataset.sigdef);
});
document.addEventListener('dblclick', e => {
  const it = e.target.closest?.('#sig-list [data-sigdef]'); if (!it || !EDIT) return;
  const s = sigById(it.dataset.sigdef); view.armSig = null;
  floatInput(it, s.name, 'Signal name', v => { v = v.trim().replace(/\s+/g, '_'); if (v && v !== s.name) mutate(() => { s.name = v; }); });
});
document.addEventListener('contextmenu', e => {
  const it = e.target.closest?.('#sig-list [data-sigdef]'); if (!it || !EDIT) return;
  e.preventDefault(); const s = sigById(it.dataset.sigdef), a = { x: e.clientX, y: e.clientY };
  openMenu(a, [{ h: s.name },
    { label: 'Highlight its boxes', fn: () => focusSignal(s.id) },
    { label: 'Rename…', d: 'double-click', fn: () => floatInput(a, s.name, 'Signal name', v => { v = v.trim().replace(/\s+/g, '_'); if (v) mutate(() => { s.name = v; }); }) },
    { label: 'Colour', d: '›', fn: () => setTimeout(() => openMenu(a, COLORS.map(c => ({ label: c, cur: s.color === c, fn: () => mutate(() => { s.color = c; }) }))), 0) },
    { label: isRailSig(s) ? 'Treat as a signal, not a rail' : 'Treat as a power rail', fn: () => mutate(() => { if (isRailSig(s)) { delete s.kind; delete s.volts; } else { s.kind = 'rail'; s.color = 'red'; } }) },
    ...(boxesWith(s.id).length > 1 ? [{ label: 'Draw as lines instead', fn: () => flagToLines(s.id) }] : []),
    { sep: true }, { label: isRailSig(s) ? 'Delete rail' : 'Delete signal', fn: () => deleteSignal(s.id) }]);
});

/* ---- on the canvas: one flag per signal along the bottom edge of the box */
function sigFlagsSVG(n, w, h) {
  if (!n.sigs?.length) return '';
  let x = 10, s = '';
  n.sigs.filter(a => !isRailSig(sigById(a.signal))).forEach((a, i) => {
    const d = sigById(a.signal); if (!d) return;
    const port = a.port && n.ports?.find(p => p.id === a.port), where = a.pin || port?.name || '';
    const text = `${roleGlyph(a.role)} ${d.name}${where ? ' · ' + where : ''}`, fw = text.length * 6.1 + 16;
    if (x + fw > w + 40 && i) return;
    const dim = view.focusSig && view.focusSig !== a.signal ? ' quiet' : '';
    s += `<g class="sigflag${dim}${view.focusSig === a.signal ? ' on' : ''}" data-sigflag="${n.id}|${a.signal}" transform="translate(${r1(x)},${r1(h - 9)})"><title>${esc(d.name)}: ${esc(SIG_ROLES.find(r => r[0] === a.role)?.[1] || '')}${where ? ' on ' + esc(where) : ''} · click to see every box on it · double-click to set the pin · right-click for more</title>
      <rect class="pbg pf-${d.color} ps-${d.color}" width="${r1(fw)}" height="18" rx="9"/><text class="pt-${d.color}" x="8" y="12.5">${esc(text)}</text></g>`;
    x += fw + 4;
  });
  return s;
}
/* Rail flags along the top edge, right-aligned: filled where the box makes the rail. */
function railFlagsSVG(n, w) {
  const rs = (n.sigs || []).filter(a => isRailSig(sigById(a.signal))).sort((a, b) => (a.role === 'out') - (b.role === 'out'));
  if (!rs.length) return '';
  let x = w - 12, s = '';
  for (const a of rs.reverse()) {
    const d = sigById(a.signal), fw = d.name.length * 6.4 + 16; x -= fw; if (x < -40) break;
    const cls = `sigflag railflag${a.role === 'out' ? ' src' : ''}${view.focusSig && view.focusSig !== d.id ? ' quiet' : ''}${view.focusSig === d.id ? ' on' : ''}`;
    s += `<g class="${cls}" data-sigflag="${n.id}|${d.id}" transform="translate(${r1(x)},-9)"><title>${esc(d.name)}${d.volts ? ` (${esc(d.volts)} V)` : ''}: ${a.role === 'out' ? `${esc(n.name)} makes this rail` : `${esc(n.name)} runs from it`} · click to see every box on it · right-click for more</title>
      <rect width="${r1(fw)}" height="18" rx="9"/><text x="8" y="12.5">${esc(d.name)}</text></g>`;
    x -= 4;
  }
  return s;
}
function focusSignal(id) { view.focusSig = view.focusSig === id ? null : id; view.trace = null; view.netHi = null; view.focusTag = null; render(); }
function sigFlagMenu(nodeId, sigId, anchor) {
  const n = byId(nodeId), a = n?.sigs?.find(x => x.signal === sigId), d = sigById(sigId); if (!a || !d) return;
  const rail = isRailSig(d), ports = rail ? [] : (n.ports || []).filter(p => SIG_PORT_TYPES.includes(p.type));
  const items = [{ h: `${d.name} on ${n.name}` }, { label: view.focusSig === sigId ? 'Stop highlighting' : 'Highlight every box on it', d: 'click', fn: () => focusSignal(sigId) }];
  if (EDIT) {
    items.push(...rolesFor(d).map(([v, l]) => ({ label: l, cur: a.role === v, fn: () => mutate(() => { a.role = v; }) })));
    if (boxesWith(sigId).length > 1) items.push({ label: 'Draw as lines instead', d: 'every box on it', fn: () => flagToLines(sigId) });
    if (ports.length) items.push({ label: 'Port', d: (ports.find(p => p.id === a.port)?.name || 'none') + ' ›', fn: () => setTimeout(() => openMenu(anchor, [{ h: `Which port carries ${d.name}?` },
      ...ports.map(p => ({ label: p.name, d: typeName(p.type), cur: a.port === p.id, fn: () => mutate(() => { a.port = p.id; }) })), { label: 'None', cur: !a.port, fn: () => mutate(() => { a.port = null; }) }]), 0) });
    items.push({ label: 'Pin…', d: a.pin || 'double-click', fn: () => promptSigPin(nodeId, sigId, anchor) },
      { sep: true }, { label: `Take ${d.name} off ${n.name}`, fn: () => removeSignalFrom(nodeId, sigId) });
  }
  openMenu(anchor, items);
}
function promptSigPin(nodeId, sigId, anchor) {
  const n = byId(nodeId), a = n?.sigs?.find(x => x.signal === sigId); if (!a || !EDIT) return;
  floatInput(anchor, a.pin || '', 'Pin, e.g. PA3 or INT1', v => { v = v.trim(); if (v !== (a.pin || '')) mutate(() => { a.pin = v; }); });
}
/* Right-click a box: give it a signal. */
function boxSignalItems(n, anchor) {
  if (!EDIT) return [];
  const has = s => n.sigs?.some(x => x.signal === s.id);
  return [{ label: 'Add rail flag', d: '›', fn: () => setTimeout(() => openMenu(anchor, [{ h: `Rail for ${n.name}` },
    ...(doc.signals || []).filter(s => isRailSig(s) && !has(s)).map(s => ({ label: s.name, d: boxesWith(s.id).map(b => b.name).join(', ') || 'new', fn: () => assignSignal(n.id, s.id) })),
    { label: 'New rail…', fn: () => floatInput(anchor, '', 'Rail name, e.g. 3V3 or VBAT', v => { const id = newSignal(v, 'rail'); if (id) assignSignal(n.id, id); }) }]), 0) },
    { label: 'Add signal', d: '›', fn: () => setTimeout(() => openMenu(anchor, [{ h: `Signal for ${n.name}` },
    ...(doc.signals || []).filter(s => !isRailSig(s) && !has(s)).map(s => ({ label: s.name, d: boxesWith(s.id).map(b => b.name).join(', ') || 'new', fn: () => assignSignal(n.id, s.id) })),
    { label: 'New signal…', fn: () => floatInput(anchor, '', 'Signal name, e.g. IMU_INT', v => { const id = newSignal(v); if (id) assignSignal(n.id, id); }) }]), 0) }];
}

/* ---- checks */
function signalProblems() {
  const out = [], uses = portUses();
  for (const s of doc.signals || []) {
    const on = boxesWith(s.id); if (!on.length) continue;
    const roles = on.map(n => ({ n, a: n.sigs.find(x => x.signal === s.id) })), rail = isRailSig(s);
    if (on.length === 1) out.push({ sev: 'warning', msg: rail ? `Only ${on[0].name} is on ${s.name}.` : `${s.name} is only on ${on[0].name}. Give it to the box at the other end.`, where: { node: on[0].id }, key: `sig1:${s.id}` });
    const drivers = roles.filter(r => r.a.role === 'out');
    if (drivers.length > 1) out.push({ sev: 'warning', msg: rail ? `${s.name} is made by ${drivers.map(r => r.n.name).join(' and ')}. Check they are meant to share it.` : `${s.name} is driven by ${drivers.map(r => r.n.name).join(' and ')}: two outputs on one wire.`, where: { node: drivers[1].n.id }, key: `sigdrv:${s.id}` });
    if (on.length > 1 && !drivers.length && roles.every(r => r.a.role === 'in')) out.push({ sev: 'warning', msg: rail ? `Nothing makes ${s.name}: ${on.map(n => n.name).join(', ')} only run from it.` : `Nothing drives ${s.name}: ${on.map(n => n.name).join(', ')} only listen.`, where: { node: on[0].id }, key: `signod:${s.id}` });
    if (rail) continue;
    for (const { n, a } of roles) {
      const p = a.port && n.ports?.find(q => q.id === a.port), max = p && portMax(p);
      if (max && (uses.get(n.id + ':' + p.id) || 0) > max) out.push({ sev: 'error', msg: `${n.name} · ${p.name} takes ${max} and is also carrying ${s.name}.`, where: { node: n.id }, key: `sigport:${s.id}:${n.id}` });
    }
  }
  return out;
}
