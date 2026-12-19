// Compare model values independently of property order and routing caches.
function revisionValue(v) {
  if (Array.isArray(v)) return v.map(revisionValue);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map(k=>[k,revisionValue(v[k])]));
  return v;
}
const revEqual = (a,b) => JSON.stringify(revisionValue(a)) === JSON.stringify(revisionValue(b));
const revIndex = xs => new Map(xs.map(x=>[x.id,x]));
function revisionModel(d) {
  const nodes = revIndex(d.nodes), tags = revIndex(d.tags), edges = revIndex(d.edges);
  const node = id => nodes.get(id)?.name || 'Unconnected';
  const tag = e => tags.get(e.tag);
  const graph = traceGraph(d.edges,e=>carried(e,tag(e)),{breakout:id=>nodes.get(id)?.shape === 'breakout'});
  const port = end => nodes.get(end.node)?.ports?.find(p=>p.id === end.port)?.name;
  function edgeName(e) {
    return [tag(e)?.name || e.label || 'Connection',endsOf(e).map(x=>node(x.node)).join(' ↔ ')].join(' · ');
  }
  function pins(e) {
    return (e.pinMap || []).flatMap(m => {
      const sig = tag(e)?.signals.find(s=>s.id === m.signalId);
      if (!sig || !endsOf(e).some(x=>x.node === m.node && (x.port || '') === m.port)) return [];
      return [[m.node,m.port,m.signalId,m.pinId]];
    }).sort();
  }
  return {nodes,edges,tags,node,tag,edgeName,pins,graph,port};
}
function revisionDiff(before,after) {
  const a = revisionModel(before.doc), b = revisionModel(after.doc), changes = [];
  const union = (x,y) => new Set([...x.keys(),...y.keys()]);
  const text = x => x == null || x === '' ? '—' : Array.isArray(x) ?
    x.map(v=>Array.isArray(v) ? v.join(' ') : text(v)).join(', ') :
    typeof x === 'object' ? Object.entries(x).map(([k,v])=>k+' '+text(v)).join(', ') : String(x);
  const delta = (name,x,y) => name.charAt(0).toUpperCase()+name.slice(1)+' '+text(x)+' → '+text(y);
  for (const type of ['nodes','edges']) for (const id of union(a[type],b[type])) {
    const x = a[type].get(id), y = b[type].get(id), box = type === 'nodes';
    const name = box ? (y || x).name : y ? b.edgeName(y) : a.edgeName(x);
    const details = [], layout = [], affected = new Set();
    const compare = (label,old,now,format=text) => {
      if (!revEqual(old,now)) details.push(delta(label,format(old),format(now)));
    };
    if (x && y) {
      compare('Findings',(x.evidence || []).map(v=>v.summary),(y.evidence || []).map(v=>v.summary));
      if (box) {
        for (const k of ['name','notes','props','owner','hours','start','due','status','part','volts','budget','limits','rail'])
          compare(k,x[k],y[k]);
        if (x.parent !== y.parent) details.push(delta('Group',x.parent && a.node(x.parent),y.parent && b.node(y.parent)));
        const sigsOf = (d,n) => (n.sigs || []).map(s=>[(d.signals || []).find(g=>g.id===s.signal)?.name,s.role,s.pin].filter(Boolean).join(' ')).sort();
        compare('Signals',sigsOf(before.doc,x),sigsOf(after.doc,y),v=>v.join(', ') || 'none');
        const oldPorts = revIndex(x.ports || []), newPorts = revIndex(y.ports || []);
        for (const p of union(oldPorts,newPorts)) {
          const from = oldPorts.get(p), to = newPorts.get(p);
          const port = (to || from).name;
          if (!from || !to) details.push((to ? 'Added' : 'Removed')+' port '+port);
          else for (const k of new Set([...Object.keys(from),...Object.keys(to)]))
            compare(port+' · '+k,from[k],to[k]);
        }
        if (x.x !== y.x || x.y !== y.y) layout.push(delta('Position',x.x+', '+x.y,y.x+', '+y.y));
        if (x.w !== y.w || x.h !== y.h) layout.push(delta('Size',x.w+' × '+x.h,y.w+' × '+y.h));
        for (const k of ['shape','color','collapsed']) if (x[k] !== y[k]) layout.push(delta(k,x[k],y[k]));
      } else {
        for (const k of ['label','arrow','note','railInput']) compare(k,x[k],y[k]);
        const t = a.tag(x), u = b.tag(y);
        for (const k of ['name','src','volts','note']) compare('Bundle '+k,t?.[k],u?.[k]);
        const signals = z => (z?.signals || []).map(s=>[s.name,s.detail,DIR_GLYPH[sigDir(z,s)]].filter(Boolean).join(' · '));
        compare('Signals',signals(t),signals(u),v=>v.join(', '));
        const ends = e => endsOf(e).map(p=>[p.node,p.port || '',p.label || '']);
        const describe = (m,e) => endsOf(e).map(p=>[m.node(p.node),m.port(p),p.label].filter(Boolean).join(' / ')).join(' ↔ ');
        if (!revEqual(ends(x),ends(y))) details.push(delta('Endpoints',describe(a,x),describe(b,y)));
        const pins = (m,e) => new Map(m.pins(e).map(([node,port,sig,pin])=>[JSON.stringify([node,port,sig]),pin]));
        const fromPins = pins(a,x), toPins = pins(b,y);
        for (const pin of union(fromPins,toPins)) {
          const [n,,id] = JSON.parse(pin);
          const sig = [...(u?.signals || []),...(t?.signals || [])].find(v=>v.id===id);
          compare((b.nodes.get(n) || a.nodes.get(n))?.name+' · '+sig.name+' pin',fromPins.get(pin),toPins.get(pin));
        }
        const sigName = id => [...(u?.signals || []),...(t?.signals || [])].find(v=>v.id===id)?.name || 'signal';
        const left = (m,e) => (e.omit || []).map(o=>sigName(o.signalId)+(o.node ? ' at '+m.node(o.node) : '')).sort();
        compare('Signals left out',left(a,x),left(b,y),v=>v.join(', ') || 'none');
        const nets = e => Object.entries(e.netNames || {}).map(([k,v])=>sigName(k)+' '+v).sort();
        compare('Net names',nets(x),nets(y),v=>v.join(', ') || 'none');
        compare('Bus ends',x.bus?.ends,y.bus?.ends);
        compare('Termination',x.bus?.cap,y.bus?.cap);
        const route = (e,tag) => [e.style,tag?.color,e.route,e.waypoints,e.path,e.hub,e.expanded,
          e.bus?.axis,e.bus?.pos,e.bus?.a,e.bus?.b,endsOf(e).filter(p=>p.side).map(p=>[p.node,p.side])];
        if (!revEqual(route(x,t),route(y,u))) layout.push('Routing or appearance changed');
      }
      if (!details.length && !layout.length) continue;
    }
    const kind = !x ? 'added' : !y ? 'removed' : details.length ? 'changed' : 'layout';
    if (kind !== 'layout') for (const m of [a,b]) {
      if (box) {
        for (const e of m.edges.values()) if (endNodes(e).includes(id))
          for (const n of endNodes(e)) if (n !== id) affected.add(n);
      } else if (m.edges.has(id)) for (const n of endNodes(m.edges.get(id))) affected.add(n);
    }
    changes.push({type,id,name,kind,details,layout,affected:[...affected].map(n=>(b.nodes.get(n) || a.nodes.get(n))?.name || 'Unknown')});
  }
  if(!!before.doc.separatePower!==!!after.doc.separatePower)
    changes.push({kind:'layout',name:'Power routing',details:[],layout:[after.doc.separatePower?'Separated branches':'Shared power buses'],affected:[]});
  if((before.doc.currency || 'GBP')!==(after.doc.currency || 'GBP')) changes.push({kind:'changed',name:'Currency',details:[delta('Currency',before.doc.currency || 'GBP',after.doc.currency || 'GBP')],layout:[],affected:[]});
  if(!revEqual(before.doc.limits || {},after.doc.limits || {}))
    changes.push({kind:'changed',name:'Drawing budget',details:[delta('Limits',before.doc.limits,after.doc.limits)],layout:[],affected:[]});
  // Each trace is walked once per connected component, including cycles.
  function paths(m) {
    const groups = new Map();
    for (const [key,row] of m.graph.rows) {
      if (groups.has(key)) continue;
      const trace = walkSignal(m.graph,key);
      const path = {ids:[...trace.nodes].sort(),names:[...trace.nodes].map(m.node),keys:[...trace.seen].sort()};
      for (const k of trace.seen) groups.set(k,path);
    }
    return groups;
  }
  const old = paths(a), now = paths(b), signals = [], signalSummary = [], unique = new Set();
  for (const key of union(old,now)) {
    const p = old.get(key), q = now.get(key);
    if (revEqual(p?.ids,q?.ids) && revEqual(p?.keys,q?.keys)) continue;
    const pair = JSON.stringify([p?.keys,q?.keys]);
    if (unique.has(pair)) continue;
    unique.add(pair);
    const label = (b.graph.rows.get(key) || a.graph.rows.get(key)).signal.name;
    signals.push(delta(label,p?.names.join(', '),q?.names.join(', ')));
    const added = (q?.ids || []).filter(id=>!p?.ids.includes(id)).map(b.node);
    const removed = (p?.ids || []).filter(id=>!q?.ids.includes(id)).map(a.node);
    const event = [added.length && 'added '+added.join(', '),removed.length && 'removed '+removed.join(', ')].filter(Boolean);
    const summary = !p ? 'new path through '+q.names.join(', ') :
      !q ? 'removed path through '+p.names.join(', ') :
      event.join(' · ') || 'changed connections between the same endpoints';
    signalSummary.push(label+' · '+summary);
  }
  const checks = (r,m) => new Map(r.checks.map(p=>{
    const e = m.edges.get(p.edge);
    return [JSON.stringify([p.key,p.edge,p.node,p.sev]),(e ? m.edgeName(e)+' · ' : '')+p.msg];
  }));
  const prior = checks(before,a), current = checks(after,b);
  return {changes,signals,signalSummary, introduced:[...current].filter(([k])=>!prior.has(k)).map(x=>x[1]),
    resolved:[...prior].filter(([k])=>!current.has(k)).map(x=>x[1])};
}
