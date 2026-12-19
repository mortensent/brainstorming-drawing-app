// Use the power connections as the only record of a box's upstream rail.
// The context menu and inspector both operate on the same selection.
function boxRailOptions(nodes) {
  if(!EDIT || !nodes.length || nodes.some(n=>!n || isContainer(n))) return {};
  const edges=railEdges(), feeds=new Map(), blocked=new Set(nodes.map(n=>n.id));
  const outgoing=new Map();
  for(const e of edges) {
    if(!outgoing.has(e.from)) outgoing.set(e.from,[]);
    const ends=endsOf(e).filter(x=>x.idx>0);
    for(const end of ends) {
      outgoing.get(e.from).push(end.node);
      if(!feeds.has(end.node)) feeds.set(end.node,[]);
      feeds.get(end.node).push(e);
    }
  }
  // Never offer a downstream regulator as the input, even for a hand-drawn path.
  for(const id of blocked) for(const dest of outgoing.get(id) || []) blocked.add(dest);
  const i=view.budget?.i ?? 1;
  const allRails=doc.nodes.filter(n=>!isContainer(n) && ['source','switch','linear'].includes(n.rail?.role));
  const rails=allRails.filter(n=>!blocked.has(n.id));
  const n=nodes.length===1?nodes[0]:null;
  const choices=[];
  const current=nodes.map(x=>feeds.get(x.id) || []);
  const multiple=current.some(list=>list.length>1);
  const isSupply=nodes.some(x=>x.rail?.role==='source');
  const canLoad=!isSupply && !multiple && nodes.every(x=>!outgoing.has(x.id) || ['switch','linear'].includes(x.rail?.role));
  const assigned=nodes.every(x=>['load','switch','linear'].includes(x.rail?.role));
  const parentIds=new Set(current.map(list=>list[0]?.from));
  const selected=!multiple && assigned && parentIds.size===1?current[0][0]?.from:null;
  const labels=rails.map(x=>x.name+' · '+railFmt(quantity('voltage',x.budget?.voltage,i),'V'));
  if(canLoad) {
    rails.forEach((rail,j)=>{
      const label=labels[j]+(labels.indexOf(labels[j])!==labels.lastIndexOf(labels[j])?' · '+(j+1):'');
      choices.push({label,value:rail.id,cur:selected===rail.id,fn:()=>setBoxRail(nodes,rail,feeds)});
    });
    if(current.some(list=>list.length)) choices.push({label:'Disconnect power',value:'disconnect',fn:()=>setBoxRail(nodes,null,feeds)});
  }
  if(n) {
    const role=n.rail?.role;
    if(role==='load' && current[0].length) {
      if(multiple) deviceFeeds(n).forEach((e,j)=>choices.push({label:'Edit input '+(j+1)+' · '+byId(e.from).name,value:'edit-'+e.id,fn:()=>deviceInputForm(n,e)}));
      choices.push({label:'Add power input…',value:'add-input',fn:()=>deviceInputForm(n)});
    }
    if(!current[0].length && (!role || role==='source' || role==='ignore'))
      choices.push({label:role==='source'?'Edit supply…':'Use as supply…',value:'source',fn:()=>boxSupplyForm(n,'source',rails)});
    if((rails.length || role==='linear' || role==='switch') && role!=='source' && !multiple)
      choices.push({label:['switch','linear'].includes(role)?'Edit regulator…':'Use as regulator…',value:'regulator',fn:()=>boxSupplyForm(n,'regulator',rails)});
  }
  choices.push({label:'Manage power rails…',value:'manage',fn:()=>openBudget('rails')});
  const prompt=multiple?'Multiple power inputs':isSupply?'External supply':parentIds.size>1?'Mixed rails':
    current[0][0] && !selected?'Existing power connection':'Select a rail…';
  return {choices,prompt,selected};
}

function boxSupplyForm(n,action,rails) {
  const rows=railAnalysis(view.budget?.i ?? 1).rows;
  const incoming=railEdges().filter(e=>e.to===n.id || e.taps?.some(t=>t.node===n.id)).map(e=>({e}));
  const existing=rows.get(n.id);
  const edit={n,incoming,children:[],parent:rows.get(incoming[0]?.e.from),role:existing?.role==='load'?null:existing?.role};
  railForm(action,edit,null,rails.map(r=>rows.get(r.id)),()=>{});
}

function setBoxRail(nodes,parent,feeds) {
  const actions=nodes.map(n=>({n,e:feeds.get(n.id)?.[0]})).filter(({n,e})=>
    parent ? e?.from!==parent.id || !['switch','linear','load'].includes(n.rail?.role) : e);
  if(!actions.length) return;
  const moved=new Set(actions.map(a=>a.n.id));
  for(const {e,n} of actions) {
    if(!e || e.from===parent?.id) continue;
    const end=endsOf(e).find(x=>x.node===n.id);
    const removingEdge=!parent && endsOf(e).slice(1).every(x=>moved.has(x.node));
    if(e.pinMap?.length || e.bus || end?.label || e.fromLabel || (removingEdge && (e.note || e.label || e.evidence?.length))) {
      renderInspector();
      return toast('Edit this power connection on the canvas to preserve its pins, labels or evidence.');
    }
  }
  mutate(()=>{
    for(const {n,e} of actions) {
      if(e && e.from!==parent?.id) {
        if(e.taps?.length) {
          setEnds(e,endsOf(e).filter(x=>x.node!==n.id));
          e.path=null;
          if(parent) plannerFeed(parent,n);
        } else if(parent) {
          e.from=parent.id; e.fromPort=null; e.fromSide=null; e.fromLabel='';
          e.path=null; e.waypoints=[]; e.hub=null;
          applyTag(e,feedTag(parent));
        } else doc.edges=doc.edges.filter(x=>x!==e);
      } else if(!e && parent) plannerFeed(parent,n);
      if(!['switch','linear'].includes(n.rail?.role)) {
        if(parent) (n.rail ||= {}).role='load';
        else if(n.rail?.role==='load') delete n.rail.role;
      }
    }
  });
  if(parent && nodes.some(n=>n.rail?.role==='load' && !n.budget?.current && !n.budget?.power))
    toast('Rail connected. Enter the device load in the box inspector.');
}
function boxRailHTML(nodes) {
  const {choices,prompt,selected}=boxRailOptions(nodes);
  if(!choices) return '';
  const n=nodes.length===1?nodes[0]:null;
  const load=n?.rail?.role==='load', key=n?.budget?.power?'power':'current';
  return `<label class="fld"><span>Power rail</span><select data-box-rail>
    ${!selected?`<option value="" disabled selected>${esc(prompt)}</option>`:''}
    ${choices.map(c=>`<option value="${esc(c.value)}" ${c.cur?'selected':''}>${esc(c.label)}</option>`).join('')}
    </select></label>
    ${load?inputControls(n):''}
    ${load && deviceFeeds(n).length<=1?`<label class="fld"><span>${key==='power'?'Device power (W)':'Device load (mA)'}</span>
      <input data-quantity="${key}" data-load-entry value="${esc(n.budget?.[key] ?? '')}" placeholder="e.g. 75 or 5 / 30 / 75"></label>`:''}`;
}
insp.addEventListener('change',e=>{
  if(!EDIT || !e.target.matches('[data-box-rail]')) return;
  const options=boxRailOptions([...view.sel].map(byId).filter(Boolean));
  const choice=options.choices?.find(c=>c.value===e.target.value);
  if(!choice) return;
  e.target.value=options.selected || '';
  choice.fn();
});
function boxRailMenu(nodes,point) {
  const {choices,prompt,selected}=boxRailOptions(nodes);
  if(!choices) return;
  openMenu(point,[{h:selected?'Power rail':prompt},...choices]);
}
