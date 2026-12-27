let lastChecks = { all: [], byEdge: new Map(), byNode: new Map(), errors: 0, warnings: 0 };
// A prefix is needed only to distinguish a low-valued 10-bit address.
function i2cAddress(input) {
  const m = String(input).trim().match(/^(?:(7|10):\s*)?(0x[0-9a-f]+|\d+)$/i);
  if (!m) return null;
  const value = Number(m[2]), bits = Number(m[1]) || (value > 127 ? 10 : 7);
  return value < 2 ** bits ? bits + ':' + value : null;
}
function runChecks() {
  const probs = [], uses = portUses();
  const add = (sev, msg, where, key) => {
    const host = where.edge ? edgeById(where.edge) : byId(where.node);
    probs.push({ sev, msg, ...where, key, accepted: sev !== 'error' && !!host?.accept?.includes(key) });
  };
  for (const e of doc.edges) {
    const t = tagOf(e), tk = typeKeyOfTag(t), fam = familyOf(tk);
    const ends = endsOf(e).map(en => { const n = byId(en.node); return { en, n, p: n?.ports?.find(q => q.id === en.port) || null }; }).filter(x => x.n);
    for (const x of ends) {
      if (!x.n.ports?.length) continue;
      if (!x.p) {
        if (!tk || fam === null) continue;
        const fit = bestPort(x.n, tk, uses);
        if (fit) add('warning', `${x.n.name} is not attached to a port; “${fit.name}” would fit.`, { edge: e.id, node: x.n.id }, `noport:${x.n.id}`);
        else add('error', `${x.n.name} has no ${typeName(tk)} port.`, { edge: e.id, node: x.n.id }, `noport:${x.n.id}`);
        continue;
      }
      if (tk) { const c = compatible(x.p.type, tk); if (c.sev) add(c.sev, `${x.n.name} · ${x.p.name}: ${c.msg}.`, { edge: e.id, node: x.n.id }, `type:${x.n.id}:${x.p.id}`); }
      const max = portMax(x.p), used = uses.get(x.n.id + ':' + x.p.id) || 0;
      if (max && used > max) add('error', `${x.n.name} · ${x.p.name} takes ${max} connection${max > 1 ? 's' : ''} and has ${used}.`, { edge: e.id, node: x.n.id }, `max:${x.n.id}:${x.p.id}`);
    }
    const ps = ends.filter(x => x.p);
    if (!tk && !ps.length && ends.length >= 2 && ends.every(x => x.n.ports?.length)) {
      const ch = connectChoices(ends[0].n, ends[1].n);
      if (!ch.length) add('error', `${ends[0].n.name} and ${ends[1].n.name} have no ports that can join: ${ends[0].n.ports.map(q => typeName(q.type)).join(', ')} against ${ends[1].n.ports.map(q => typeName(q.type)).join(', ')}.`, { edge: e.id }, 'nofit');
      else add('warning', `Not attached to ports. It could be ${ch.map(c => typeName(c.k)).join(' or ')}: pick a connection type or the ports.`, { edge: e.id }, 'unported');
    }
    if (!tk) for (let i = 1; i < ps.length; i++) { const c = compatible(ps[0].p.type, ps[i].p.type); if (c.sev) add(c.sev, `${ps[0].n.name} · ${ps[0].p.name} to ${ps[i].n.name} · ${ps[i].p.name}: ${c.msg}.`, { edge: e.id }, `pair:${ps[i].n.id}`); }
    const pw = ps.filter(x => isPowerType(x.p.type));
    if (pw.length || isPowerType(tk)) {
      const src = pw.filter(x => x.p.dir === 'out'), snk = pw.filter(x => x.p.dir === 'in');
      for (const s of src) for (const k of snk) { const vs = voltsOf(s.p), vk = voltsOf(k.p); if (!voltsFit(vs, vk)) add('error', `${s.n.name} supplies ${fmtV(vs)}; ${k.n.name} · ${k.p.name} accepts ${fmtV(vk)}.`, { edge: e.id, node: k.n.id }, `volt:${s.n.id}:${k.n.id}`); }
      const railV = tk && isPowerType(tk) ? voltsOf(t?.volts ? { volts: t.volts } : null, tk) : null;
      if (!src.length && railV) for (const k of snk) { const vk = voltsOf(k.p); if (!voltsFit(railV, vk)) add('error', `This is a ${t?.name || typeName(tk)} rail (${fmtV(railV)}); ${k.n.name} · ${k.p.name} accepts ${fmtV(vk)}.`, { edge: e.id, node: k.n.id }, `rail:${k.n.id}`); }
      for (let i = 0; i < src.length; i++) for (let j = i + 1; j < src.length; j++) {
        const a = voltsOf(src[i].p), b = voltsOf(src[j].p);
        if (a && b && (a[0] !== b[0] || a[1] !== b[1])) add('error', `Two supplies at different voltages are joined: ${src[i].n.name} (${fmtV(a)}) and ${src[j].n.name} (${fmtV(b)}).`, { edge: e.id }, `vv:${src[i].n.id}:${src[j].n.id}`);
        else add('warning', `${src[i].n.name} and ${src[j].n.name} both supply this rail.`, { edge: e.id }, `par:${src[i].n.id}:${src[j].n.id}`);
      }
      if (!src.length && snk.length && ps.length === ends.length && ends.length >= 2) add('warning', `Nothing supplies this ${t?.name || typeName(tk || snk[0].p.type)} connection.`, { edge: e.id }, 'nosupply');
    } else if (fam && ps.length >= 2) {
      const outs = ps.filter(x => x.p.dir === 'out');
      if (outs.length > 1) add('warning', `${outs.length} outputs drive one ${typeName(tk)} connection (${outs.map(x => x.n.name).join(', ')}).`, { edge: e.id }, 'outs');
      if (!outs.length && ps.every(x => x.p.dir === 'in')) add('warning', `Only inputs on this ${typeName(tk)} connection: nothing drives it.`, { edge: e.id }, 'ins');
      for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
        const va = ps[i].p.logicV ? voltsOf({ volts: ps[i].p.logicV }) : null;
        const vb = ps[j].p.logicV ? voltsOf({ volts: ps[j].p.logicV }) : null;
        if (va && vb && (va[1] < vb[0] || vb[1] < va[0]))
          add('error', `Logic voltage mismatch: ${ps[i].n.name} · ${ps[i].p.name} (${fmtV(va)}) to ${ps[j].n.name} · ${ps[j].p.name} (${fmtV(vb)}).`, { edge: e.id }, `logicv:${ps[i].n.id}:${ps[j].n.id}`);
      }
      const tvRaw = typeof effectiveProto === 'function' ? effectiveProto(t).voltage : null;
      const tv = tvRaw ? voltsOf({ volts: tvRaw }) : null;
      if (tv) for (const x of ps) {
        const vx = x.p.logicV ? voltsOf({ volts: x.p.logicV }) : null;
        if (vx && (vx[1] < tv[0] || tv[1] < vx[0]))
          add('error', `${t?.name || typeName(tk)} expects ${fmtV(tv)} logic; ${x.n.name} · ${x.p.name} uses ${fmtV(vx)}.`, { edge: e.id, node: x.n.id }, `tagv:${x.n.id}:${x.p.id}`);
      }
    }
    const seen = new Map();
    for (const x of ps) {
      const raw = String(x.p.addr ?? '').trim().toLowerCase();
      if (!raw) continue;
      const a = (tk || x.p.type) === 'com-i2c' ? i2cAddress(raw) : raw;
      if (!a) {
        add('error', x.n.name + ' has an invalid I2C address. Use 0–127 or 10:0–1023.', {edge:e.id,node:x.n.id}, 'badaddr:' + x.n.id);
      } else if (seen.has(a)) {
        add('error', 'Address ' + raw + ' is used twice on this ' + typeName(tk || x.p.type) + ': ' + seen.get(a) + ' and ' + x.n.name + '.', {edge:e.id,node:x.n.id}, 'addr:' + a);
      } else seen.set(a, x.n.name);
    }
    if (fam === 'com-can' && routeOf(e) === 'bus' && endNodes(e).length >= 2 && !busTerminated(e))
      add('warning', 'A CAN bus should be terminated at both ends. Set each end to Terminated, or make it a Device with the terminator built in.', { edge: e.id }, 'canterm');
    if (t && (t.cat === 'Mechanical' || TPL.get(t.src)?.cat === 'Mechanical') && typeof effectiveProto === 'function') {
      const gr = String(effectiveProto(t).gearRatio || '').trim();
      if (gr) {
        const m = gr.match(/^(\d+(?:\.\d+)?)\s*(?::\s*(\d+(?:\.\d+)?))?$/);
        const val = m ? (+m[1] / (m[2] ? +m[2] : 1)) : NaN;
        if (!Number.isFinite(val) || val <= 0) add('error', `${t.name}: invalid gear ratio “${gr}”. Use e.g. 5:1 or 2.5.`, { edge: e.id }, 'gear:' + e.id);
      }
    }
  }
  if (typeof netProblems === 'function') for (const p of netProblems()) add(p.sev, p.msg, p.where, p.key);
  if (typeof signalProblems === 'function') for (const p of signalProblems()) add(p.sev, p.msg, p.where, p.key);
  for (const n of doc.nodes) for (const p of n.ports || []) if (p.req && !uses.get(n.id + ':' + p.id)) add('warning', `${n.name} · ${p.name} must be connected.`, { node: n.id }, `req:${p.id}`);
  for (const s of schedule().problems) probs.push({ ...s, accepted: !!byId(s.node)?.accept?.includes(s.key) });
  const live = probs.filter(p => !p.accepted), byEdge = new Map(), byNode = new Map();
  for (const p of live) { if (p.edge) (byEdge.get(p.edge) || byEdge.set(p.edge, []).get(p.edge)).push(p); if (p.node && !p.edge) (byNode.get(p.node) || byNode.set(p.node, []).get(p.node)).push(p); }
  lastChecks = { all: probs, byEdge, byNode, errors: live.filter(p => p.sev === 'error').length, warnings: live.filter(p => p.sev === 'warning').length };
  return lastChecks;
}
