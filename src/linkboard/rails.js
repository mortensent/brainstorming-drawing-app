// Power edges run from source to consumer. Each supply has one output rail.
// Keep the graph separate from containment: only loads and losses add to watts.
const railRoles={source:'Supply',switch:'Switching',linear:'Linear',load:'Load',ignore:'Exclude'};
const railFmt=(v,unit)=>Number.isFinite(v)?+v.toPrecision(5)+' '+unit:'—';
function railEdges() {
  return doc.edges.filter(e=>{
    const t=tagOf(e);
    return (t?.cat==='Power' || t?.src?.startsWith('pwr-')) && !['pwr-ac','pwr-3ph'].includes(t.src);
  });
}
function railAnalysis(i,profile='Base') {
  const rows=new Map(), wires=new Map(), edges=railEdges();
  const parents=new Set(doc.nodes.map(n=>n.parent));
  const fmt=railFmt;
  for(const n of doc.nodes) {
    if(parents.has(n.id)) continue;
    const cfg=n.rail || {}, role=cfg.role;
    if(!role || role==='ignore') continue;
    rows.set(n.id,{n,role,cfg,issues:[],children:[],incoming:[],v:quantity('voltage',n.budget?.voltage,i)});
  }
  for(const e of edges) {
    const a=rows.get(e.from);
    for(const id of new Set([e.to,...(e.taps || []).map(t=>t.node)])) {
      const b=rows.get(id);
      if(b) {
        b.incoming.push({a,e});
        if(a && a.role==='load') a.issues.push('Load cannot feed a rail');
      }
      else if(a && byId(id)?.rail?.role!=='ignore') a.issues.push('Unassigned load');
    }
  }
  splitDeviceInputs(rows,i);
  for(const r of rows.values()) {
    if(r.incoming.length>1 || r.role==='source') {
      for(const {a} of r.incoming) if(a) a.issues.push('Ambiguous output');
    }
    if(r.role==='source') {
      if(r.incoming.length) r.issues.push('Supply has an input');
    } else if(r.incoming.length!==1) r.issues.push(r.incoming.length?'Multiple inputs':'Missing input');
    else {
      const {a,e}=r.incoming[0];
      if(!a || a.role==='load') r.issues.push('Invalid upstream supply');
      else {
        r.parent=a; a.children.push(r);
        if(!wires.has(e.id)) wires.set(e.id,{a,loads:[]});
        wires.get(e.id).loads.push(r);
        const tag=tagOf(e), fixed={'pwr-5v':5,'pwr-12v':12,'pwr-3v3':3.3}[tag.src] ?? quantity('voltage',tag.volts,i);
        if(fixed>0 && a.v!==fixed) r.issues.push('Connection voltage mismatch');
      }
    }
  }
  function visit(r) {
    if(r.done) return;
    if(r.busy) { r.issues.push('Supply cycle'); return; }
    r.busy=true;
    const {role,n,cfg,issues}=r, vin=r.parent?.v;
    const override=profileOwner(r).profiles?.[profile];
    if(role==='load') {
      if(r.v!=null && r.v!==vin) issues.push('Load voltage mismatch');
      const data=override?{[profileUnit(override)]:override}:r.data;
      const w=quantity('power',data?.power,i);
      r.input=w==null?quantity('current',data?.current,i):vin>0?w*1000/vin:null;
      if(!Number.isFinite(r.input)) issues.push('Missing load');
      r.own=vin>0 && Number.isFinite(r.input)?vin*r.input/1000:null;
      r.v=vin;
    } else {
      if(!(r.v>0)) issues.push('Set output voltage');
      const estimate=r.estimate=quantity('current',cfg.estimate==null?null:override || cfg.estimate,i);
      if(Number.isNaN(estimate)) issues.push('Invalid estimate');
      if(!r.children.length && estimate==null) issues.push('No loads assigned');
      for(const c of r.children) visit(c);
      if(r.children.some(c=>c.issues.length || !Number.isFinite(c.input))) issues.push('Incomplete downstream');
      r.output=r.children.reduce((a,c)=>a+(Number.isFinite(c.input)?c.input:0),0);
      // An inclusive estimate is a floor. The remainder shrinks as
      // devices and downstream regulator inputs become known.
      r.listed=r.output;
      r.reserve=0;
      if(Number.isFinite(estimate)) {
        r.reserve=cfg.estimateMode==='whole'?Math.max(0,estimate-r.listed):estimate;
        r.exceeded=cfg.estimateMode==='whole' && r.listed>estimate+1e-9;
        r.output+=r.reserve;
      }
      r.watts=r.v>0?r.output*r.v/1000:null;
      const max=quantity('current',cfg.max,i);
      if(max>0) r.util=r.output/max*100;
      r.over=max!=null && r.output>max*(1+1e-12);
      if(role==='source') r.own=0;
      else {
        const iq=quantity('current',cfg.iq,i) ?? 0, eff=Number(cfg.eff);
        if(!(vin>0)) issues.push('Missing input voltage');
        if(role==='linear' && vin<r.v) issues.push('Input below output');
        if(role==='switch' && !(eff>0 && eff<=100)) issues.push('Set efficiency');
        if(vin>0 && r.watts!=null && (role==='linear'?vin>=r.v:eff>0 && eff<=100)) {
          r.input=(role==='linear'?r.output:r.watts*1000/(vin*eff/100))+iq;
          r.own=Math.max(0,vin*r.input/1000-r.watts);
        }
      }
    }
    r.done=true;
    r.label=role==='load'?fmt(r.input,'mA')+' · '+fmt(r.own,'W'):
      fmt(r.output,'mA')+(r.util!=null?' · '+fmt(r.util,'%'):'')+(role==='source'?' · '+fmt(r.watts,'W'):' · '+fmt(r.own,'W')+' loss');
    r.status=r.over?'over':issues.length?'partial':'ok';
    if(r.reserve) r.label+=' · '+fmt(r.reserve,'mA')+' est.';
    if(r.exceeded) r.label+=' · Above estimate';
    if(r.over) r.label+=' · OVER';
    if(issues.length) r.label+=' · '+issues[0];
  }
  for(const r of rows.values()) visit(r);
  for(const w of wires.values()) {
    const ma=w.loads.reduce((a,r)=>a+(r.input || 0),0);
    w.ma=ma; w.watts=ma*w.a.v/1000;
    w.label=w.loads.some(r=>r.issues.length) || w.a.issues.length || !(w.a.v>0)?'Check rail':
      fmt(w.a.v,'V')+' · '+fmt(ma,'mA')+' · '+fmt(ma*w.a.v/1000,'W');
  }
  return {rows,wires};
}
function railAssignments(host,i,profile) {
  const analysis=railAnalysis(i,profile), nodes=treeOrder().map(([n])=>n).filter(n=>!isContainer(n));
  const ids=new Set(railEdges().flatMap(e=>[e.from,e.to,...(e.taps || []).map(t=>t.node)]));
  const field=(n,k,v,ph)=>`<input data-rail="${k}" aria-label="${esc(n.name)} ${k}" value="${esc(v ?? '')}" placeholder="${ph}">`;
  const supplies=[...analysis.rows.values()].filter(r=>r.role==='source');
  const total=supplies.reduce((sum,r)=>sum+r.watts,0);
  const incomplete=[...analysis.rows.values()].some(r=>r.issues.length);
  const overloads=[...analysis.rows.values()].filter(r=>r.over).map(r=>r.n.name);
  host.innerHTML=`<p class="hint-sm">Draw DC power connections from supply to load, including taps. Set each output voltage here. Enter device current or power in the budget grid. Efficiency excludes any separate idle current. A dash means unknown.</p>
    <p role="status"><b>${!supplies.length?'Assign a supply to start':incomplete?'Incomplete network · check flagged rows':railFmt(total,'W')+' total supply output'}</b>${overloads.length?' · Over capacity: '+esc(overloads.join(', ')):''}</p>
    <div class="budget-grid"><table><thead><tr><th>Component</th><th>Role</th><th>Output V</th><th>Max or load mA</th><th>Eff. %</th><th>Idle mA</th><th>Input</th><th>Demand · utilisation · loss</th></tr></thead>
    <tbody>${nodes.map((n,j)=>{
      const r=analysis.rows.get(n.id), cfg=n.rail || {}, supply=r && r.role!=='load';
      return `<tr data-row="${j}"><td>${esc(n.name)}</td><td><select data-rail="role" aria-label="${esc(n.name)} role"><option value="">${ids.has(n.id)?'Unassigned':'—'}</option>${Object.entries(railRoles).map(([key,label])=>`<option value="${key}" ${cfg.role===key?'selected':''}>${label}</option>`).join('')}</select></td>
      <td>${supply?field(n,'voltage',n.budget?.voltage,'V'):''}</td><td>${supply?field(n,'max',cfg.max,'optional'):r?.role==='load'?(n.budget?.power?esc(n.budget.power)+' (power)':field(n,'current',n.budget?.current,'mA')):''}</td>
      <td>${r?.role==='switch'?field(n,'eff',cfg.eff,'1–100'):''}</td><td>${supply && r.role!=='source'?field(n,'iq',cfg.iq,'0'):''}</td>
      <td>${r?.parent?esc(r.parent.n.name)+' · '+railFmt(r.input,'mA'):''}</td><td class="${r?.status || ''}">${esc(r?.label || '')}</td></tr>`;
    }).join('')}</tbody></table></div>`;
  host.onchange=({target:t})=>{
    const key=t.dataset.rail, v=t.value.trim(), n=nodes[t.closest('tr').dataset.row];
    if(v && key!=='role' && (key==='eff'?!(+v>0 && +v<=100):!Number.isFinite(quantity(key==='voltage'?'voltage':'current',v,i)))) {
      toast('Check the value and units'); railAssignments(host,i,profile); return;
    }
    mutate(()=>{
      const data=['voltage','current'].includes(key)?(n.budget ||= {}):(n.rail ||= {});
      if(v) data[key]=v; else delete data[key];
    });
    const scroll=host.querySelector('.budget-grid').scrollTop;
    const next=[...host.querySelectorAll('[data-rail]')].indexOf(t)+1;
    railAssignments(host,i,profile); host.querySelector('.budget-grid').scrollTop=scroll;
    if(key!=='role') host.querySelectorAll('[data-rail]')[next]?.focus({preventScroll:true});
  };
}
function exampleRails() {
  const d=builder('Cascaded supplies','Illustrative loads. Change Typical to Maximum and check the 12 V supply.')
    .N('s','12 V supply','rounded','red',30,150,180,80,null,{budget:{voltage:'12'},rail:{role:'source',max:'150'}})
    .N('a','5 V buck','rounded','orange',400,150,180,80,null,{budget:{voltage:'5'},rail:{role:'switch',eff:'85',max:'400'}})
    .N('b','3.3 V buck','rounded','teal',770,150,180,80,null,{budget:{voltage:'3.3'},rail:{role:'switch',eff:'90',max:'600'}})
    .N('c','Device','rounded','blue',1140,150,180,80,null,{budget:{current:'50 / 100 / 500 mA'},rail:{role:'load'}})
    .E('s','a','pwr-12v').E('a','b','pwr-5v').E('b','c','pwr-3v3').done();
  return d;
}
