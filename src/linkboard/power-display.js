// Shared trunks are derived route items only. Each device retains its own
// edge, pins, current estimate and undo history.
function powerConnection(e) {
  const tag=tagOf(e);
  return tag?.cat==='Power' || tag?.src?.startsWith('pwr-');
}
const visibleConnection=e=>!view.hidePower || !powerConnection(e);
function drawnConnections() {
  const edges=doc.edges.filter(visibleConnection);
  if(view.hidePower || doc.separatePower || view.explodeAll) return edges;
  const groups=new Map(), grouped=new Set(), trunks=[];
  for(const e of edges) {
    if(!powerConnection(e) || !['source','linear','switch'].includes(byId(e.from)?.rail?.role) ||
      !e.to || e.bus || e.taps?.length || e.path || e.hub || e.waypoints?.length ||
      e.label || e.fromLabel || e.fromSide || e.toSide || e.route || isExploded(e) ||
      view.sel.has(e.id) || visibleId(e.from)!==e.from || visibleId(e.to)!==e.to) continue;
    const key=JSON.stringify([e.from,e.tag,e.fromPort || '',e.style,e.arrow]);
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(e);
  }
  for(const list of groups.values()) {
    if(list.length<2 || new Set(list.map(e=>e.to)).size!==list.length) continue;
    const first=list[0];
    list.forEach(e=>grouped.add(e));
    trunks.push({...first,id:'power-'+first.id,route:'ortho',members:list,
      taps:list.slice(1).map(e=>({node:e.to,port:e.toPort,label:e.toLabel}))});
  }
  return [...edges.filter(e=>!grouped.has(e)),...trunks];
}
function trunkLabel(it) {
  const edges=it.edges, wires=budgetBadges?.wires;
  if(!wires) return tagOf(it.e).name+' · '+edges.length;
  const branches=edges.map(e=>wires.get(e.id));
  if(branches.some(w=>!w || w.label==='Check rail')) return 'Check rail';
  const ma=branches.reduce((sum,w)=>sum+w.loads.reduce((a,r)=>a+r.input,0),0);
  const v=branches[0].a.v;
  return railFmt(v,'V')+' · '+railFmt(ma,'mA')+' · '+railFmt(v*ma/1000,'W');
}
function trunkMenu(it,point) {
  openMenu(point,[{h:byId(it.e.from).name+' · '+tagOf(it.e).name},
    ...it.edges.map(e=>({label:byId(e.to).name,d:budgetBadges?.wires?.get(e.id)?.label || e.railInput?.name,
      fn:()=>{ view.sel=new Set([e.id]); render(); }}))]);
}
function togglePowerVisibility() {
  view.hidePower=!view.hidePower;
  if(view.hidePower) {
    for(const e of doc.edges) if(powerConnection(e)) view.sel.delete(e.id);
    if(doc.edges.some(e=>powerConnection(e) && e.tag===view.focusTag)) view.focusTag=null;
    if(view.traced && doc.edges.some(e=>powerConnection(e) && view.traced.links.has(e.id))) { view.trace=null; view.netHi=null; }
    hideTip();
  }
  render();
}
