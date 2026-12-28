/* ------------------------------------------------------------------ state */
let doc = null;
const view = {
  tx: 0, ty: 0, k: 1, tool: 'select', sel: new Set(), newShape: 'rounded', newColor: 'blue',
  activeTag: null, focusTag: null, explodeAll: false, pendingFrom: null, branchFor: null, zoneKind: 'channel', search: '', legendOpen: false,
};
let drag = null, pinch = null, lastTap = null, hoverKey = null, dropTarget = null, aggMap = new Map();
const pointers = new Map();
const undoStack = [], redoStack = [];
let lastKey = null, lastTime = 0;

const svg = $('#canvas'), vp = $('#viewport'), layer = $('#layer'), overlay = $('#overlay');
const appEl = $('#app'), insp = $('#insp'), tip = $('#tooltip');

/* ------------------------------------------------------------------ model helpers */
const byId = id => doc.nodes.find(n => n.id === id);
const edgeById = id => doc.edges.find(e => e.id === id);
const tagById = id => doc.tags.find(t => t.id === id);
const tagOf = e => (e.tag ? tagById(e.tag) : null);
const kids = id => doc.nodes.filter(n => n.parent === id);
const isContainer = n => doc.nodes.some(c => c.parent === n.id);
function descendants(id, out = []) { for (const c of kids(id)) { out.push(c); descendants(c.id, out); } return out; }
function ancestors(n) { const a = []; let p = n.parent && byId(n.parent); while (p) { a.push(p); p = p.parent && byId(p.parent); } return a; }
const depth = n => ancestors(n).length;
const isHidden = n => !isExplodedMember(n.id) && ancestors(n).some(a => a.collapsed);
function visibleId(id) {
  const n = byId(id); if (!n) return null;
  if (isExplodedMember(id)) return id;
  let v = n; for (const a of ancestors(n)) if (a.collapsed) v = a;
  return v.id;
}
function box(n) {
  if (view.exploded?.current?.has(n.id)) return view.exploded.current.get(n.id);
  if (n.collapsed && isContainer(n)) return { x: n.x, y: n.y, w: Math.min(n.w, 240), h: 66 };
  return { x: n.x, y: n.y, w: n.w, h: n.h };
}
const ctr = b => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
/* Effective signals of a tag, including any signals inherited via t.extends (child overrides parent by name). */
function effectiveSignals(t, seen = new Set()) {
  if (!t || seen.has(t.id)) return [];
  seen.add(t.id);
  const own = t.signals || [];
  if (!t.extends) return own;
  const par = tagById(t.extends);
  if (!par) return own;
  const inherited = effectiveSignals(par, seen);
  const ownNames = new Set(own.map(s => String(s.name || '').trim().toLowerCase()));
  return [...inherited.filter(s => !ownNames.has(String(s.name || '').trim().toLowerCase())), ...own];
}
function effectiveProto(t, seen = new Set()) {
  if (!t || seen.has(t.id)) return {};
  seen.add(t.id);
  const par = t.extends ? tagById(t.extends) : null;
  return { ...(par ? effectiveProto(par, seen) : {}), ...(t.proto || {}) };
}
function tagExtends(t, ancestorId, seen = new Set()) {
  if (!t || !ancestorId || seen.has(t.id)) return false;
  seen.add(t.id);
  if (t.extends === ancestorId) return true;
  return t.extends ? tagExtends(tagById(t.extends), ancestorId, seen) : false;
}
/* The signals a connection carries: its tag's effective signals, less any it leaves out (e.omit without a node). */
const carried = (e, t) => { const all = effectiveSignals(t); return e.omit?.length ? all.filter(s => !e.omit.some(o => !o.node && o.signalId === s.id)) : all; };
const sigs = e => carried(e, tagOf(e));
/* Direction of a signal, seen from the first end of its connection: out (the first end drives it),
   in (the other ends drive it), bidir, power or gnd. Tags made before directions existed take
   them from their palette template. */
const SIG_DIRS = [['', 'Not set'], ['out', 'Out →'], ['in', '← In'], ['bidir', 'Both ↔'], ['power', 'Power'], ['gnd', 'Ground']];
function sigDir(t, s) {
  if (!s) return '';
  if (s.dir != null) return s.dir;
  return TPL.get(t?.src)?.signals.find(x => x.name === s.name)?.dir || '';
}
const NON_ELECTRICAL = new Set(['Mechanical', 'Fluid & Thermal', 'Project']);
/* Tags whose signals are wires: nets, directions and conductor checks apply only to these. */
const conductive = t => !!t && effectiveSignals(t).length > 0 && !NON_ELECTRICAL.has(t.cat || TPL.get(t.src)?.cat);
/* A breakout is a passive box: conductors pass through it and join by name unless a pin says otherwise. */
const isBreakout = id => byId(id)?.shape === 'breakout';
const isExploded = e => sigs(e).length > 0 && (e.expanded || view.explodeAll || view.traced?.links.has(e.id));
const hours = n => (+n.hours || 0) + kids(n.id).reduce((s, c) => s + hours(c), 0);
function treeOrder() { const out = []; const walk = (p, d) => doc.nodes.filter(n => (n.parent || null) === p).forEach(n => { out.push([n, d]); walk(n.id, d + 1); }); walk(null, 0); return out; }

function identifySignals(d) {
  for (const t of d.tags) for (const s of t.signals || []) s.id ||= uid('s');
}
function normalize(d) {
  migrate(d, 'drawing');
  d.id = d.id || uid('d');
  d.title = d.title || 'Untitled diagram';
  d.desc = d.desc || '';
  d.nodes = Array.isArray(d.nodes) ? d.nodes : [];
  d.edges = Array.isArray(d.edges) ? d.edges : [];
  d.tags = Array.isArray(d.tags) ? d.tags : [];
  for (const n of d.nodes) { n.ports = Array.isArray(n.ports) ? n.ports.filter(Boolean).map(p => ({ ...p, id: p.id || uid('p'), dir: p.dir || 'bidir' })) : []; n.props = n.props || []; n.w = n.w || 140; n.h = n.h || 56; n.color = COLOR_DEF[n.color] ? n.color : 'slate'; n.shape = n.shape || 'rounded'; }
  for (const t of d.tags) { t.signals = t.signals || []; t.color = COLOR_DEF[t.color] ? t.color : 'slate'; if (t.extends && !d.tags.some(x => x.id === t.extends)) delete t.extends; }
  for(const n of d.nodes)if(n.logic?.op==='add'&&n.w===190&&n.h===74&&!n.beforeSum)sizeSum(n,null,'add');
  identifySignals(d);
  const ids = new Set(d.nodes.map(n => n.id));
  for (const n of d.nodes) if (n.parent && !ids.has(n.parent)) n.parent = null;
  for (const e of d.edges) {
    e.taps = (Array.isArray(e.taps) ? e.taps : []).filter(t => t && ids.has(t.node));
    const ends = endsOf(e).filter(x => ids.has(x.node));
    e.ok = !!e.bus || (ends.length >= 2 && new Set(ends.map(x => x.node)).size >= 2);
    if (e.ok && ends.length !== 2 + e.taps.length) setEnds(e, ends);
    e.style = e.style || 'solid'; e.arrow = e.arrow || 'none'; e.waypoints = Array.isArray(e.waypoints) ? e.waypoints : [];
    if (e.path && !(Array.isArray(e.path.pts) && e.path.pts.length >= 2)) e.path = null;
    if (e.omit) { e.omit = Array.isArray(e.omit) ? e.omit.filter(o => o && typeof o.signalId === 'string' && (!o.node || ids.has(o.node))) : []; if (!e.omit.length) delete e.omit; }
    if (e.netNames) { e.netNames = e.netNames && typeof e.netNames === 'object' && !Array.isArray(e.netNames) ? Object.fromEntries(Object.entries(e.netNames).filter(([k, v]) => typeof v === 'string' && v.trim())) : {}; if (!Object.keys(e.netNames).length) delete e.netNames; }
  }
  d.edges = d.edges.filter(e => { const ok = e.ok; delete e.ok; return ok; });
  d.zones = (Array.isArray(d.zones) ? d.zones : []).filter(z => z && z.w > 0 && z.h > 0);
  d.events = Array.isArray(d.events) ? d.events.filter(ev => ev && typeof ev.id === 'string').map(ev => ({ ...ev, steps: Array.isArray(ev.steps) ? ev.steps : [] })) : [];
  d.signals = Array.isArray(d.signals) ? d.signals.filter(s => s && typeof s.id === 'string' && s.name).map(s => ({ ...s, color: COLOR_DEF[s.color] ? s.color : 'amber' })) : [];
  { const sids = new Set(d.signals.map(s => s.id));
    for (const n of d.nodes) if (n.sigs) { n.sigs = Array.isArray(n.sigs) ? n.sigs.filter(a => a && sids.has(a.signal)).map(a => ({ role: 'in', pin: '', port: null, ...a })) : []; if (!n.sigs.length) delete n.sigs; } }
  d.annotations = Array.isArray(d.annotations) ? d.annotations.filter(a => a && typeof a.id === 'string') : [];
  d.pm = { hoursPerDay: 6, capacity: 30, ...(d.pm || {}) };
  d.routeOpts = { ...ROUTE_DEFAULTS, ...(d.routeOpts || {}) };
  d.routing = d.routing || 'ortho';
  if (d.hops === undefined) d.hops = true;
  return d;
}

/* A new type keeps its usual colour unless another type on the drawing already has it. */
function freeColour(usual) {
  const used = new Set(doc.tags.map(t => t.color));
  return used.has(usual) ? ['teal', 'pink', 'lime', 'sky', 'violet', 'amber', 'blue', 'green', 'orange', 'indigo', 'red'].find(c => !used.has(c)) || usual : usual;
}
function ensureTagFromTemplate(tplId) {
  const ex = doc.tags.find(t => t.src === tplId); if (ex) return ex.id;
  const t = TPL.get(tplId); if (!t) return null;
  const tag = { id: uid('t'), src: tplId, name: t.name, cat: t.cat, color: freeColour(t.color), style: t.style, arrow: t.arrow, signals: t.signals.map(s => ({ ...s })), note: '' };
  doc.tags.push(tag); return tag.id;
}
/* A DC supply at a voltage the user chooses (24, 36, 48 V…). One tag per voltage; the voltage
   is the rail voltage the checks hold every load on the connection to. */
const cleanVolts = v => String(v ?? '').trim().replace(/\s*v(dc)?$/i, '').replace('–', '-').trim();
const dcTagName = v => `${v}V DC`;
function ensureDcTag(v) {
  v = cleanVolts(v); if (!v) return ensureTagFromTemplate('pwr-dc');
  const ex = doc.tags.find(t => t.src === 'pwr-dc' && cleanVolts(t.volts) === v); if (ex) return ex.id;
  const tag = { id: uid('t'), src: 'pwr-dc', volts: v, name: dcTagName(v), cat: 'Power', color: freeColour('red'), style: 'solid', arrow: 'end',
    signals: [{ name: `+${v}V`, detail: `+${v} V supply`, dir: 'power' }, { name: 'GND', detail: 'Ground return', dir: 'gnd' }], note: '' };
  doc.tags.push(tag); return tag.id;
}
function askVolts(anchor, done) {
  const go = v => { v = cleanVolts(v); if (!v || !/^\d+(\.\d+)?(-\d+(\.\d+)?)?$/.test(v)) { if (v) toast('Use a number like 24, or a range like 20-28'); return; } done(v); };
  openMenu(anchor, [{ h: 'DC supply voltage' }, ...['5', '12', '24', '36', '48', '60', '72'].map(v => ({ label: v + ' V', fn: () => go(v) })),
    { sep: true }, { label: 'Other voltage…', d: 'e.g. 400 or 20-28', fn: () => go(prompt('Supply voltage in volts (a number, or a range like 20-28):', '') || '') }]);
}
function resolveActiveTag() {
  const a = view.activeTag; if (!a) return null;
  return a.kind === 'tpl' ? ensureTagFromTemplate(a.id) : (tagById(a.id) ? a.id : null);
}
function applyTag(e, tagId) {
  if (e.tag !== tagId) delete e.pinMap;
  e.tag = tagId || null;
  const t = tagId && tagById(tagId);
  if (t) { e.style = t.style || 'solid'; e.arrow = t.arrow || 'none'; autoPorts(e); }
}
function growToFit(n) {
  let c = n, p = c.parent && byId(c.parent);
  while (p) {
    const padX = 16, padTop = 38, padB = 16;
    const cb = box(c);
    if (cb.x - padX < p.x) { const d = p.x - (cb.x - padX); p.x -= d; p.w += d; }
    if (cb.y - padTop < p.y) { const d = p.y - (cb.y - padTop); p.y -= d; p.h += d; }
    if (cb.x + cb.w + padX > p.x + p.w) p.w = cb.x + cb.w + padX - p.x;
    if (cb.y + cb.h + padB > p.y + p.h) p.h = cb.y + cb.h + padB - p.y;
    c = p; p = c.parent && byId(c.parent);
  }
}
function fitToContents(n) {
  const ch = kids(n.id); if (!ch.length) return;
  const bs = ch.map(box);
  const x0 = Math.min(...bs.map(b => b.x)), y0 = Math.min(...bs.map(b => b.y));
  const x1 = Math.max(...bs.map(b => b.x + b.w)), y1 = Math.max(...bs.map(b => b.y + b.h));
  n.x = snap(x0 - 20); n.y = snap(y0 - 40); n.w = snap(x1 - n.x + 20); n.h = snap(y1 - n.y + 20);
  growToFit(n);
}

