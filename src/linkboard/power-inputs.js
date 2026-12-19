// Keep the original load on the box for compatibility. Additional feeds
// carry their own estimate, so a copied connection keeps its load.
function deviceFeeds(n) {
  return railEdges().filter(e=>e.to===n.id || e.taps?.some(t=>t.node===n.id))
    .sort((a,b)=>Number(!!a.railInput)-Number(!!b.railInput));
}
function inputName(r) {
  return [r.n.name,r.inputName].filter(Boolean).join(' · ');
}
function splitDeviceInputs(rows,i) {
  for(const row of [...rows.values()]) {
    if(row.role!=='load' || !row.incoming.length) continue;
    const feeds=row.incoming.slice().sort((a,b)=>Number(!!a.e.railInput)-Number(!!b.e.railInput));
    row.inputs=feeds.map(({a,e},j)=>{
      const input=j ? {n:row.n,cfg:row.cfg,role:'load',children:[],issues:[]} : row;
      input.secondary=!!j;
      input.incoming=[{a,e}];
      input.inputEdge=e;
      const estimate=e.to===row.n.id && e.railInput;
      input.data=estimate || (j?{}:row.n.budget || {});
      input.inputName=estimate?.name || (j?'Input '+(j+1):row.cfg.inputName);
      input.v=quantity('voltage',input.data.voltage,i);
      if(j) rows.set('input:'+e.id+':'+row.n.id,input);
      return input;
    });
  }
}

// If the original feed is deleted on the canvas, promote a remaining
// estimate without touching the device's mass, cost or other properties.
function promoteRemainingInputs() {
  if(!doc.edges.some(e=>e.railInput)) return;
  const primary=new Set(), candidates=[];
  for(const e of railEdges()) {
    if(e.railInput) candidates.push(e);
    else primary.add(e.to);
    for(const t of e.taps || []) primary.add(t.node);
  }
  for(const e of candidates) {
    const n=byId(e.to);
    if(!n || primary.has(n.id) || n.rail?.role!=='load') continue;
    const d=e.railInput, budget=n.budget ||= {};
    for(const k of ['voltage','current','power']) {
      if(d[k]!=null) budget[k]=d[k]; else delete budget[k];
    }
    if(d.profiles) n.rail.profiles=d.profiles; else delete n.rail.profiles;
    n.rail.inputName=d.name || '';
    delete e.railInput;
    primary.add(n.id);
  }
}

function deviceInputForm(n,edge,initialParent,refresh=()=>{},devices=null) {
  const feeds=deviceFeeds(n);
  const primary=edge && edge===feeds[0] && !edge.railInput;
  const data=(edge?.to===n.id && edge.railInput) || (primary?n.budget:null) || {};
  const parents=doc.nodes.filter(x=>x!==n && !isContainer(x) && ['source','linear','switch'].includes(x.rail?.role));
  const fixed=edge && (edge.taps?.length || edge.bus || edge.pinMap?.length || edge.fromLabel || edge.toLabel || edge.to!==n.id);
  const dialog=document.createElement('dialog');
  dialog.className='rail-form';
  const source=edge?byId(edge.from):initialParent || parents.find(p=>!feeds.some(f=>f.from===p.id));
  const amount=data.power || data.current || '';
  const title=edge?'Edit power input':'Add power input';
  dialog.innerHTML=`<form><h3>${title}${devices?'':' · '+esc(n.name)}</h3>
    ${devices?`<label class="fld"><span>Existing device</span><select name="deviceId">${devices.map(d=>`<option value="${esc(d.id)}" ${d===n?'selected':''}>${esc(d.name)}</option>`).join('')}</select></label>`:''}
    <label class="fld"><span>Input name</span><input name="label" placeholder="e.g. Analogue" value="${esc((primary?n.rail.inputName:data.name) || '')}"></label>
    <label class="fld"><span>From rail</span><select name="parentRail" ${fixed?'disabled':''} required>
      ${parents.map(p=>`<option value="${esc(p.id)}" ${p===source?'selected':''}>${esc(p.name)} · ${railFmt(quantity('voltage',p.budget?.voltage,1),'V')}</option>`).join('')}
    </select></label>
    <label class="fld"><span>Estimate type</span><select name="unit"><option value="current">Current (mA)</option><option value="power" ${data.power?'selected':''}>Power (W)</option></select></label>
    <label class="fld"><span>Base consumption on this input</span><input required name="amount" value="${esc(amount)}" placeholder="e.g. 20 or 5 / 15 / 30"></label>
    <p class="hint-sm">Enter one value or minimum / typical / maximum. Each input draws from its own rail.</p>
    <p class="rail-error" role="alert"></p>
    <div class="btns">${edge && !fixed && !edge.note && !edge.label && !edge.evidence?.length?'<button type="button" class="btn" data-remove>Disconnect input</button>':''}
    <button type="button" class="btn" data-cancel>Cancel</button><button class="btn primary">Save input</button></div></form>`;
  if(devices) dialog.querySelector('[name=deviceId]').onchange=event=>{
    n=byId(event.target.value);
  };
  dialog.onclose=()=>dialog.remove();
  dialog.onkeydown=e=>e.stopPropagation();
  dialog.querySelector('[data-cancel]').onclick=()=>dialog.close();
  const remove=dialog.querySelector('[data-remove]');
  if(remove) remove.onclick=()=>{
    mutate(()=>{
      doc.edges=doc.edges.filter(e=>e!==edge);
      if(feeds.length===1) delete n.rail.role;
    });
    dialog.close(); refresh();
  };
  dialog.querySelector('form').onsubmit=event=>{
    event.preventDefault();
    const {label,parentRail,unit,amount}=Object.fromEntries(new FormData(event.target));
    const parent=fixed?source:byId(parentRail);
    const fail=text=>dialog.querySelector('[role=alert]').textContent=text;
    if(!parent) return fail('Choose a supply or regulator.');
    if(!Number.isFinite(quantity(unit,amount,1))) return fail('Check units and the order of the values.');
    if(!primary && edge && (edge.taps?.length || edge.to!==n.id)) return fail('Use a dedicated connection for this additional input.');
    mutate(()=>{
      const feed=edge || plannerFeed(parent,n);
      if(feed.from!==parent.id) {
        feed.from=parent.id; feed.fromPort=null; feed.fromSide=null;
        feed.path=null; feed.waypoints=[]; feed.hub=null;
        applyTag(feed,feedTag(parent));
      }
      if(primary) {
        n.rail.inputName=label.trim();
        const b=n.budget ||= {};
        delete b.current; delete b.power;
        b[unit]=amount.trim();
      } else feed.railInput={profiles:data.profiles,name:label.trim(),[unit]:amount.trim()};
    });
    dialog.close(); refresh(parent.id);
  };
  document.body.append(dialog); dialog.showModal();
}

function inputControls(n) {
  const feeds=deviceFeeds(n);
  if(!feeds.length) return '';
  return `<div class="rail-inputs">${feeds.map((edge,j)=>{
    const d=(edge.to===n.id && edge.railInput) || (!j?n.budget:null);
    const name=(edge.to===n.id && edge.railInput?.name) || (!j?n.rail.inputName:'') || 'Input '+(j+1);
    const raw=d?.power || d?.current;
    return `<button class="btn sm" data-input-edge="${esc(edge.id)}"><b>${esc(name)} · ${esc(byId(edge.from)?.name || 'Unassigned')}</b><span>${raw?esc(raw)+(/^[.\d ]+$/.test(raw)?(d.power?' W':' mA'):''):'Set estimate'} · Edit</span></button>`;
  }).join('')}<button class="btn sm" data-input-edge="">+ Power input</button><button class="btn sm" data-device-profiles>Edit profiles</button></div>`;
}
insp.addEventListener('click',e=>{
  if(EDIT && e.target.closest('[data-device-profiles]')) return profilesDialog(view.budget?.i ?? 1,()=>{},byId([...view.sel][0]));
  const button=e.target.closest('[data-input-edge]');
  if(!button || !EDIT) return;
  const n=byId([...view.sel][0]);
  if(n) deviceInputForm(n,edgeById(button.dataset.inputEdge));
});
