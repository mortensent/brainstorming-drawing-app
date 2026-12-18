// The library stores a portable graph. Only the root carries the template ID,
// and replacing a template never mutates boxes already placed from it.
function systemPart(graph,id,name) {
  const root=graph.nodes.find(n=>!n.parent);
  root.name=name;
  delete root.systemId;
  return {id,name,cat:'Subsystems',shape:root.shape,color:root.color,system:graph};
}
function exampleSystem() {
  const d=builder('CAN interface','')
    .N('module','CAN interface','rounded','teal',0,0,520,210)
    .N('ic','CAN transceiver','chip','violet',30,75,180,90,'module',{ports:[['Controller','com-canio'],['Bus','com-can'],['5V','pwr-5v','in']]})
    .N('jack','J1 · CAN','connector','blue',350,85,140,70,'module',{ports:[['Board','com-can'],['Cable','com-can']]})
    .E('ic','jack','com-can',{fromPort:'bus',toPort:'board'}).done();
  identifySignals(d);
  return {...systemPart({nodes:d.nodes,edges:d.edges,tags:d.tags},'system-can',d.title),builtin:true};
}
function systemSelection(name) {
  const c=clipOfSel();
  if(!c || c.nodes.length<2) return null;
  const boxes=new Map(c.nodes.map(n=>[n.id,n])), ids=new Set(boxes.keys()), external=[], ports=[];
  for(const e of doc.edges) {
    const ends=endsOf(e), inside=ends.filter(x=>ids.has(x.node));
    if(!inside.length || inside.length===ends.length) continue;
    const tag=tagOf(e);
    external.push((tag?.name || e.label || 'Connection')+' · '+inside.map(x=>{
      const n=byId(x.node), port=n.ports?.find(p=>p.id===x.port);
      return n.name+(port?' / '+port.name:'');
    }).join(', '));
    if(tag && inside.length===1) {
      const end=inside[0], n=boxes.get(end.node), type=typeKeyOfTag(tag);
      if(!n.ports?.some(p=>p.id===end.port || p.type===type) && !ports.some(p=>p.n===n && p.port.type===type)) {
        const dir=powerConnection(e)?(end.node===e.from?'out':'in'):e.arrow==='end' && !e.taps?.length?(end.node===e.from?'out':'in'):'bidir';
        ports.push({n,tag,port:{id:uid('p'),name:end.label || tag.name,type,dir,volts:tag.volts || ''}});
      }
    }
    // A split signal bus still links its internal endpoints. Never turn a
    // consumer into a power source when the original supply is outside.
    if(inside.length<2 || (powerConnection(e) && !ids.has(e.from))) continue;
    const copy=structuredClone(e);
    setEnds(copy,inside);
    copy.path=null; copy.waypoints=[]; copy.hub=null;
    if(copy.bus) copy.bus={axis:copy.bus.axis};
    if(copy.pinMap) copy.pinMap=copy.pinMap.filter(m=>ids.has(m.node));
    if(copy.omit) copy.omit=copy.omit.filter(o=>!o.node || ids.has(o.node));
    c.edges.push(copy);
    if(tag && !c.tags.some(t=>t.id===tag.id)) c.tags.push(structuredClone(tag));
  }
  const roots=c.nodes.filter(n=>!n.parent);
  if(roots.length>1) {
    const id=uid('n'), x=Math.min(...roots.map(n=>n.x))-30, y=Math.min(...roots.map(n=>n.y))-55;
    const w=Math.max(...roots.map(n=>n.x+n.w))-x+30, h=Math.max(...roots.map(n=>n.y+n.h))-y+30;
    for(const n of roots) n.parent=id;
    c.nodes.unshift({id,name,x,y,w,h,shape:'rounded',color:'teal',parent:null,props:[],notes:'',ports:[]});
  }
  for(const n of c.nodes) {delete n._parent; delete n.evidence;}
  for(const e of c.edges) delete e.evidence;
  return {graph:{nodes:c.nodes,edges:c.edges,tags:c.tags},external,ports};
}
function saveSystem() {
  const selection=systemSelection('New subsystem');
  if(!selection) return toast('Select a container with contents, or two or more boxes.');
  const {graph,external,ports}=selection, root=graph.nodes.find(n=>!n.parent);
  const original=userParts().find(p=>p.system && p.id===root.systemId);
  const dlg=document.createElement('dialog');
  dlg.className='rail-form';
  dlg.innerHTML=`<form><h3>Save subsystem</h3>
    <label class="fld"><span>Library name</span><input name="title" maxlength="100" required value="${esc(root.name)}"></label>
    <p>${graph.nodes.length} boxes including the container · ${graph.edges.length} internal connections</p>
    <p class="hint-sm">Each placement is an editable copy. Notes and ports are included. Evidence attachments stay in this drawing.</p>
    ${external.length?`<details open><summary>Reconnect after placement (${external.length})</summary><ul>${external.map(s=>'<li>'+esc(s)+'</li>').join('')}</ul></details>`:''}
    ${ports.length?`<p><label><input type="checkbox" name="ports" checked> Add missing ports for ${ports.length} external connection${ports.length===1?'':'s'}</label></p>`:''}
    ${original?`<label><input type="checkbox" name="replace"> Replace “${esc(original.name)}” in the library</label>`:''}
    <div class="btns"><button type="button" class="btn">Cancel</button><button class="btn primary">Save to library</button></div></form>`;
  dlg.querySelector('button').onclick=()=>dlg.close();
  dlg.onkeydown=e=>e.stopPropagation();
  dlg.onclose=()=>dlg.remove();
  dlg.querySelector('form').onsubmit=e=>{
    e.preventDefault();
    const fields=e.target.elements, name=fields.title.value.trim();
    if(!name) return fields.title.focus();
    const list=userParts(), replace=fields.replace?.checked;
    const saved=structuredClone(graph);
    if(fields.ports?.checked) for(const {n,tag,port} of ports) {
      const target=saved.nodes.find(x=>x.id===n.id);
      (target.ports ||= []).push(port);
      if(!saved.tags.some(t=>t.id===tag.id)) saved.tags.push(structuredClone(tag));
    }
    const p=systemPart(saved,replace?original.id:uid('p'),name);
    const idx=replace?list.findIndex(x=>x.id===original.id):-1;
    if(idx>=0) list[idx]=p;
    else list.push(p);
    if(!saveUserParts(list)) return;
    dlg.close();
    partSearch=''; $('#part-search').value='';
    view.ltab='parts'; openPartCats.add('Subsystems');
    appEl.classList.remove('no-left');
    if(innerWidth<=900) {appEl.classList.add('show-left'); appEl.classList.remove('show-right');}
    renderPalette();
    toast('Saved “'+name+'” in Parts → Subsystems');
  };
  document.body.append(dlg); dlg.showModal(); dlg.querySelector('input').select();
}
function placeSystem(part,pt,parent) {
  const graph=part.system, root=graph.nodes.find(n=>!n.parent);
  const at={x:pt.x-root.w/2,y:pt.y-root.h/2};
  view.tool='select'; view.newPart=null;
  pasteData(graph,at,false,{id:part.id,parent:parent && !parent.collapsed?parent.id:null});
  toast('Placed “'+part.name+'” · edit or collapse the container');
}
function importSystem(p) {
  if(typeof p.name!=='string' || !Array.isArray(p.system.nodes) || p.system.nodes.some(n=>typeof n?.name!=='string'))
    throw Error('Invalid subsystem');
  const d=normalize(p.system), root=d.nodes.filter(n=>!n.parent);
  if(root.length!==1 || d.nodes.length<2 || d.nodes.some(n=>![n.x,n.y,n.w,n.h].every(Number.isFinite)))
    throw Error('Invalid subsystem layout');
  return systemPart({nodes:d.nodes,edges:d.edges,tags:d.tags},p.id,p.name);
}
