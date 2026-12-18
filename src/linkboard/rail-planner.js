// Planner-created connections are normal diagram edges. Only manage their
// endpoints here while they remain simple, dedicated power feeds.
function feedTag(n) {
  const v=quantity('voltage',n.budget?.voltage,1);
  const standard={5:'pwr-5v',12:'pwr-12v',3.3:'pwr-3v3'}[v];
  if(standard && !String(n.budget.voltage).includes('/')) {
    const existing=railEdges().find(e=>e.from===n.id && tagOf(e)?.src===standard);
    if(existing) return existing.tag;
  }
  return ensureDcTag(v>0 && !String(n.budget.voltage).includes('/')?String(v):'');
}
function plannerFeed(parent,node) {
  const edge={id:uid('e'),from:parent.id,to:node.id,label:'',note:'',taps:[],waypoints:[],planner:true};
  applyTag(edge,feedTag(parent));
  doc.edges.push(edge);
  return edge;
}
function plannerNode(name,role,parent) {
  const x=parent?parent.x+parent.w+210:Math.max(50,...doc.nodes.map(n=>n.x+n.w+180));
  let y=parent?parent.y:90;
  while(doc.nodes.some(n=>n.x<x+215 && n.x+n.w>x-25 && n.y<y+115 && n.y+n.h>y-50)) y+=140;
  const n={id:uid('n'),name,x,y,w:190,h:76,shape:'rounded',color:role==='source'?'red':role==='load'?'blue':'teal',
    parent:null,ports:[],props:[],notes:'',budget:{},rail:{role},planner:true};
  doc.nodes.push(n);
  if(parent) plannerFeed(parent,n);
  return n;
}
function railPlanner(host,i,profile) {
  const {rows}=railAnalysis(i,profile), all=[...rows.values()], rails=all.filter(r=>r.role!=='load');
  const devices=doc.nodes.filter(n=>n.rail?.role==='load' && !isContainer(n) && deviceFeeds(n).length);
  const sources=rails.filter(r=>r.role==='source'), ordered=[], seen=new Set();
  function collect(r,depth) {
    if(seen.has(r)) return;
    seen.add(r); ordered.push({r,depth});
    for(const child of r.children) if(child.role!=='load') collect(child,depth+1);
  }
  for(const r of [...sources,...rails]) collect(r,0);
  const current=ordered.find(({r})=>r.n.id===host.dataset.selected)?.r || ordered[0]?.r;
  const volts=r=>railFmt(r.v,'V'), ma=v=>railFmt(v,'mA');
  const total=sources.reduce((sum,r)=>sum+r.watts,0);
  const incomplete=all.some(r=>r.issues.length);
  const supplyLabel=!sources.length?'Start with an incoming DC supply':incomplete?'Incomplete network':railFmt(total,'W')+' total supply output';
  const overloads=rails.filter(r=>r.over).map(r=>r.n.name);
  const button=(action,text,primary=false)=>`<button class="btn sm${primary?' primary':''}" data-plan="${action}">${text}</button>`;
  const desc=r=>r.n.name+' · '+volts(r);
  const fmt=railFmt;
  function summary(r) {
    const max=quantity('current',r.cfg.max,i);
    return `<span class="rail-demand ${r.status}">${ma(r.output)}${max!=null?' / '+ma(max):''}${r.over?' · OVER':''}</span>
      ${r.util!=null?`<meter min="0" max="100" value="${Math.min(100,r.util)}"></meter> ${fmt(r.util,'%')}`:''}
      ${r.issues.length?'<small>'+esc(r.issues.join(' · '))+'</small>':''}`;
  }
  function breakdown(r) {
    const device=r.children.filter(c=>c.role==='load'), regulators=r.children.filter(c=>c.role!=='load');
    const edit=(c,label)=>button('edit-'+all.indexOf(c),label);
    return `<div class="rail-heading"><b>${esc(desc(r))}</b>${button('device','+ Device',true)}${devices.length?button('input','+ Existing device input'):''}${button('estimate',r.cfg.estimate!=null?'Edit estimate':'+ Estimate')}</div>
      <div class="rail-list"><table><thead><tr><th>Connected item</th><th>Type</th><th>Current on this rail</th><th>Power</th><th></th></tr></thead><tbody>
      ${[...device,...regulators].map(c=>`<tr><td>${esc(inputName(c))}${c.issues.length?'<small>'+esc(c.issues.join(' · '))+'</small>':''}</td><td>${c.role==='load'?(c.inputName?'Device input':'Device'):volts(c)+' regulator'}</td>
        <td>${ma(c.input)}</td><td>${Number.isFinite(c.input) && r.v>0?fmt(c.input*r.v/1000,'W'):'—'}</td><td>${edit(c,'Edit')}</td></tr>`).join('')}
      ${r.cfg.estimate!=null?`<tr class="rail-est"><td>${r.cfg.estimateMode==='whole'?'Whole rail · '+ma(r.estimate):'Unspecified items'}
        <small>${r.exceeded?'Listed demand exceeds the estimate. Using the higher demand.':r.cfg.estimateMode==='whole'?'Only the unallocated remainder is added.':'Added to the listed demand.'}</small></td><td>Estimate</td><td>+ ${ma(r.reserve)}</td><td>${r.v>0?fmt(r.reserve*r.v/1000,'W'):'—'}</td><td>${button('clear','Remove')}</td></tr>`:''}
      ${!r.children.length && r.cfg.estimate==null?'<tr><td colspan="5">Add a device or estimate the whole rail while the parts list is unknown.</td></tr>':''}
      </tbody><tfoot><tr><td colspan="2">Rail demand</td><td>${ma(r.output)}</td><td>${fmt(r.watts,'W')}</td><td></td></tr></tfoot></table></div>`;
  }
  host.innerHTML=`<div class="rail-heading"><b role="status">${supplyLabel}${overloads.length?' · Over capacity · '+esc(overloads.join(', ')):''}</b>
    ${sources.length?button('battery','Battery runtime'):''}${button('source','+ Supply',true)}${rails.length?button('regulator','+ Regulator'):''}${button('assign','Existing boxes')}</div>
    ${sources.filter(r=>r.cfg.battery).map(r=>'<p class="hint-sm">'+esc(batterySummary(r.n,i))+'</p>').join('')}
    ${rails.length?`<div class="rail-list"><table><thead><tr><th>Supply or regulator</th><th>From</th><th>Output</th><th>Demand / rating</th><th>Loss</th><th></th></tr></thead><tbody>
      ${ordered.map(({r,depth},j)=>`<tr data-select="${j}" class="${current===r?'chosen':''}">
        <td style="padding-left:${10+depth*18}px"><button class="rail-pick" data-plan="pick-${j}">${depth?'↳ ':''}${esc(r.n.name)}</button><small>${railRoles[r.role]}${r.role==='switch' && r.cfg.eff?' · '+esc(r.cfg.eff)+'%':''}</small></td>
        <td>${r.parent?esc(desc(r.parent))+'<small>'+ma(r.input)+' input</small>':r.role==='source'?'External':'—'}</td><td>${volts(r)}</td><td>${summary(r)}</td><td>${r.role==='source'?'—':fmt(r.own,'W')}</td><td>${button('edit-'+all.indexOf(r),'Edit')}</td></tr>`).join('')}
      </tbody></table></div>${breakdown(current)}`:'<p class="hint-sm">Add supplies first, then regulators. Select any rail to list its devices. Additions also appear on the drawing.</p>'}
    ${all.some(r=>r.role==='load' && !r.parent)?'<p class="hint-sm">Unconnected devices · '+all.filter(r=>r.role==='load' && !r.parent).map(r=>esc(r.n.name)+' '+button('edit-'+all.indexOf(r),'Edit')).join(' · ')+'</p>':''}`;
  const chosen=host.querySelector('.chosen');
  if(chosen) {
    const list=chosen.closest('.rail-list');
    list.scrollTop=Math.max(0,chosen.getBoundingClientRect().bottom-list.getBoundingClientRect().bottom);
  }
  const refresh=id=>{
    if(id) host.dataset.selected=id;
    railPlanner(host,i,profile);
  };
  host.onclick=e=>{
    const action=e.target.closest('[data-plan]')?.dataset.plan;
    const row=e.target.closest('[data-select]');
    if(!action && !row) return;
    if(!action || action.startsWith('pick-')) return refresh(ordered[row.dataset.select].r.n.id);
    if(action==='battery') return batteryDialog(sources,current,i,refresh);
    if(action==='assign') {
      host.innerHTML=button('back','← Power rails')+'<div class="rail-assign"></div>';
      host.onclick=e=>{if(e.target.closest('[data-plan="back"]'))refresh();};
      railAssignments(host.lastElementChild,i,profile); return;
    }
    if(action==='input') return deviceInputForm(devices[0],null,current.n,refresh,devices);
    if(action==='clear') {
      mutate(()=>{delete current.cfg.estimate; delete current.cfg.estimateMode; delete current.cfg.profiles;});
      return refresh();
    }
    const edit=action.startsWith('edit-')?all[+action.slice(5)]:null;
    if(edit?.role==='load' && deviceFeeds(edit.n).length>1)
      return deviceInputForm(edit.n,edit.inputEdge,current?.n,refresh);
    railForm(action,edit,current,rails,refresh);
  };
}
function railForm(action,edit,current,rails,refresh) {
  const estimate=action==='estimate', load=action==='device' || edit?.role==='load';
  const source=action==='source' || edit?.role==='source', regulator=!estimate && !source && !load;
  const n=edit?.n, cfg=n?.rail || {}, budget=n?.budget || {}, edge=edit?.incoming[0]?.e;
  const fixed=edit && edit.incoming.length && (edit.incoming.length!==1 || !edge.planner || edge.taps?.length || edge.to!==n.id || edge.fromPort || edge.toPort || edge.pinMap?.length);
  const blocked=new Set();
  function exclude(r) {
    if(!r || blocked.has(r)) return;
    blocked.add(r); r.children.forEach(exclude);
  }
  exclude(edit);
  const parents=rails.filter(r=>!blocked.has(r));
  const removable=n?.planner && !fixed && !doc.edges.some(e=>e!==edge && endNodes(e).includes(n.id));
  const dialog=document.createElement('dialog');
  dialog.className='rail-form';
  const input=(key,label,value='',hint='',required=false)=>`<label class="fld"><span>${label}</span><input name="${key}" placeholder="${esc(hint)}" value="${esc(value)}" ${required?'required':''}></label>`;
  const title=estimate?'Estimate · '+current.n.name:(edit?'Edit ':'Add ')+(source?'incoming supply':load?'device':'regulator');
  const options=parents.map((r,j)=>`<option value="${j}" ${r===(edit?.parent || current)?'selected':''}>${esc(r.n.name)} · ${railFmt(r.v,'V')}</option>`).join('');
  const hasPower=load && budget.power!=null;
  dialog.innerHTML=`<form><h3>${esc(title)}</h3>
    ${(estimate || load) && (estimate?current.cfg:cfg).profiles?'<p class="hint-sm">Editing Base. Use Edit profiles to change mode-specific values.</p>':''}
    ${estimate?`<label class="fld"><span>What does the estimate cover?</span><select name="mode">
      <option value="whole">Whole rail, including listed loads</option>
      <option value="extra" ${current.cfg.estimateMode==='extra'?'selected':''}>Unspecified items only</option></select></label>
      ${input('amount','Estimated current (mA)',current.cfg.estimate,'e.g. 150',true)}<p class="hint-sm" data-explanation></p>`:
      input('item','Name',n?.name,source?'48 V DC input':load?'Speaker':'12 V regulator',true)+
      (!source?`<label class="fld"><span>From rail</span><select name="feed" ${fixed?'disabled':'required'}>${fixed?`<option>Managed on canvas · ${esc(edit.parent?.n.name || 'Check connections')}</option>`:options}</select></label>`:'')+
      (load?input('amount',hasPower?'Device power (W)':'Max load (mA)',hasPower?budget.power:budget.current,'e.g. 100',true):
      input('voltage',source?'Incoming voltage (V DC)':'Output voltage (V)',budget.voltage,source?'48':'12',true)+
      input('max','Rated output (mA)',cfg.max,'Optional, e.g. 250'))+
      (regulator?`<label class="fld"><span>Regulator type</span><select name="kind"><option value="switch">Switching</option><option value="linear" ${edit?.role==='linear'?'selected':''}>Linear</option></select></label>
      ${input('eff','Efficiency (%)',cfg.eff,'e.g. 90')}${input('iq','Idle current (mA)',cfg.iq,'0')}`:'' )}
    <p class="hint-sm">A single value applies to all conditions. For separate minimum, typical and maximum loads, enter e.g. 10 / 30 / 100 mA.</p>
    <p class="rail-error" role="alert"></p>
    <div class="btns">${removable?'<button type="button" class="btn" data-remove>Delete box</button>':''}<button type="button" class="btn" data-cancel>Cancel</button><button class="btn primary" type="submit">${edit || estimate?'Save':'Add to drawing'}</button></div>
  </form>`;
  const form=dialog.querySelector('form'), fields=form.elements;
  const fail=message=>dialog.querySelector('[role=alert]').textContent=message;
  const update=()=>{
    if(regulator) {
      fields.eff.closest('label').hidden=fields.kind.value==='linear';
      fields.eff.required=fields.kind.value==='switch';
    }
    if(estimate) dialog.querySelector('[data-explanation]').textContent=fields.mode.value==='whole'?
      'Includes all devices and regulator inputs. Only the difference above listed demand is added.':'Added on top of devices and regulator inputs.';
  };
  form.onchange=update; update();
  dialog.querySelector('[data-cancel]').onclick=()=>dialog.close();
  if(removable) dialog.querySelector('[data-remove]').onclick=()=>{
    if(!confirm('Delete '+n.name+' and its power connection from the drawing?')) return;
    view.sel=new Set([n.id]); deleteSel(); dialog.close(); refresh(edit.parent?.n.id);
  };
  dialog.onkeydown=e=>e.stopPropagation();
  dialog.onclose=()=>dialog.remove();
  form.onsubmit=e=>{
    e.preventDefault();
    const data=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]));
    const valid=(k,v)=>Number.isFinite(quantity(k,v,1));
    if(estimate || load) {
      if(!valid(hasPower?'power':'current',data.amount)) return fail('Enter a non-negative value or three ascending values in the stated units.');
    }
    if(estimate) {
      mutate(()=>Object.assign(current.cfg,{estimate:data.amount,estimateMode:data.mode}));
      dialog.close(); refresh(current.n.id); return;
    }
    if(!data.item) return fail('Enter a name.');
    const parent=fixed?edit.parent:parents[+data.feed];
    if(!source && !parent && !fixed) return fail('Add an upstream supply first.');
    if(!load) {
      if(!valid('voltage',data.voltage) || !(quantity('voltage',data.voltage,0)>0)) return fail('Enter a positive voltage, such as 48VDC or 3V3.');
      if(data.max && !valid('current',data.max)) return fail('Check the rated output current.');
      if(regulator && data.iq && !valid('current',data.iq)) return fail('Check the idle current.');
      if(data.kind==='switch' && !(+data.eff>0 && +data.eff<=100)) return fail('Enter an efficiency above 0 and up to 100%.');
    }
    const role=source?'source':load?'load':data.kind;
    let node;
    mutate(()=>{
      node=n || plannerNode(data.item,role,parent?.n);
      node.name=data.item;
      const b=node.budget ||= {};
      (node.rail ||= {}).role=role;
      if(load) b[hasPower?'power':'current']=data.amount;
      else {
        const changed=b.voltage!==data.voltage;
        b.voltage=data.voltage;
        for(const k of ['max','iq','eff']) {
          if(data[k] && !(k==='eff' && role==='linear')) node.rail[k]=data[k];
          else delete node.rail[k];
        }
        if(changed) for(const out of railEdges()) if(out.planner && out.from===node.id && !out.pinMap?.length) applyTag(out,feedTag(node));
      }
      if(edit && !fixed && parent && parent!==edit.parent) {
        if(edge) { edge.from=parent.n.id; edge.waypoints=[]; edge.path=null; applyTag(edge,feedTag(parent.n)); }
        else plannerFeed(parent.n,node);
      }
    });
    dialog.close(); refresh(load?parent?.n.id:node.id);
    if(!n) requestAnimationFrame(fitView);
  };
  document.body.append(dialog); dialog.showModal();
}
