const typeKeyOfTag = t => !t ? null : (t.src || 'custom:' + String(t.name || '').trim().toLowerCase());
function typeName(k) {
  if (!k) return 'Untyped';
  if (TPL.has(k)) return TPL.get(k).name;
  const t = doc.tags.find(x => typeKeyOfTag(x) === k);
  return t ? t.name : k.startsWith('custom:') ? k.slice(7) : k;
}
const typeColor = k => TPL.get(k)?.color || doc.tags.find(x => typeKeyOfTag(x) === k)?.color || 'slate';
const FAMILY = { 'pwr-5v': 'dc', 'pwr-3v3': 'dc', 'pwr-12v': 'dc', 'pwr-dc': 'dc', 'pwr-vsys': 'dc', 'pwr-vbat': 'dc', 'pwr-poe': 'dc', 'pwr-ac': 'ac', 'pwr-3ph': 'motor-phase',
  'com-usb': 'usb', 'com-usbc': 'usb', 'com-uart': 'serial', 'com-sensor': 'serial', 'com-swd': 'debug', 'com-jtag': 'debug-jtag' };
function familyOf(k) {
  if (!k || k === 'any') return null;
  if (k.startsWith('pm-')) return null;                 // project links are not checked
  return FAMILY[k] || k;
}
const isPowerType = k => ['dc', 'ac'].includes(familyOf(k));
const DEFAULT_VOLTS = { 'pwr-5v': '5', 'pwr-3v3': '3.3', 'pwr-12v': '12', 'pwr-vsys': '3.4-5.5', 'pwr-vbat': '3.0-4.2', 'pwr-poe': '37-57', 'pwr-ac': '230' };
/* Types that run point to point: a port of one of these takes a single connection unless told otherwise. */
const POINT_TO_POINT = new Set(['com-uart', 'com-usb', 'com-usbc', 'com-eth', 'com-swd', 'com-jtag', 'com-rf', 'com-sensor', 'sig-enc', 'mec-coupling', 'mec-key', 'mec-spline']);
const ADDRESSED = new Set(['com-i2c', 'com-can', 'com-485', 'com-1w']);
function voltsOf(p, k) {
  const raw = String((p && p.volts) || DEFAULT_VOLTS[p?.type || k] || '').replace(/[^\d.\-–]/g, '').replace('–', '-');
  if (!raw) return null;
  const [a, b] = raw.split('-').filter(Boolean).map(Number);
  if (!Number.isFinite(a)) return null;
  return [a, Number.isFinite(b) ? b : a];
}
const fmtV = v => v[0] === v[1] ? `${v[0]} V` : `${v[0]}–${v[1]} V`;
const portMax = p => p.max ? +p.max : POINT_TO_POINT.has(p.type) ? 1 : null;
function compatible(a, b) {
  if (!a || !b || a === b) return { ok: true };
  const fa = familyOf(a), fb = familyOf(b);
  if (fa === null || fb === null) return { ok: true };
  if (fa === fb) return fa === 'dc' || fa === 'ac' ? { ok: true } : { ok: true, sev: 'warning', msg: `${typeName(a)} meets ${typeName(b)}: same family, different kind` };
  return { ok: false, sev: 'error', msg: `${typeName(a)} cannot join ${typeName(b)}` };
}
const voltsFit = (src, snk) => !src || !snk || !(src[1] < snk[0] - 1e-9 || src[0] > snk[1] + 1e-9);
function portUses() {
  const m = new Map();
  for (const e of doc.edges) for (const en of endsOf(e)) if (en.port) { const k = en.node + ':' + en.port; m.set(k, (m.get(k) || 0) + 1); }
  for (const n of doc.nodes) for (const a of n.sigs || []) if (a.port) { const k = n.id + ':' + a.port; m.set(k, (m.get(k) || 0) + 1); }
  return m;
}
/* The best port on a box for a type: exact type first, then same family, free before full. */
function bestPort(n, k, uses = portUses(), exclude = null) {
  if (!n?.ports?.length || !k || familyOf(k) === null) return null;
  const free = p => { const m = portMax(p); return !m || (uses.get(n.id + ':' + p.id) || 0) < m; };
  return n.ports.filter(p => p.id !== exclude && compatible(p.type, k).ok && familyOf(p.type) !== null)
    .map(p => ({ p, s: (p.type === k ? 0 : 2) + (free(p) ? 0 : 5) + (compatible(p.type, k).sev ? 1 : 0) }))
    .sort((x, y) => x.s - y.s)[0]?.p || null;
}
