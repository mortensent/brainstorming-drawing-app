// Store links on the diagram scene. A bundled connection can have different
// destinations for each conductor, even when the display labels coincide.
function probeSources(s) {
  const d=s.c.diagram;
  const rows=d.boxes.filter(b=>!b.ghost).map(b=>({k:'b',id:b.id,name:b.label}));
  for(const l of d.links.filter(l=>!l.ghost)) {
    const name=l.label || 'Connection';
    rows.push({k:'l',id:l.id,name});
    slideSignals(l).forEach((sig,i)=>rows.push({k:'l',id:l.id,name:name+' · '+sig.name,
      trace:JSON.stringify([l.net || l.id,sig.id || i])}));
  }
  return rows;
}
async function probeTargets(s) {
  const {doc,signal,proto}=s.c;
  const choices=[{name:'Overview',view:{}}];
  if(s.template==='document') {
    for(const v of doc?.views || []) choices.push({name:v.name,view:{viewId:v.id}});
    for(const m of doc?.marks || []) choices.push({name:m.name,view:{page:m.page}});
    if(DOCKIND(doc?.name)==='step' && doc.fileId) {
      const blob=await FILES.get(doc.fileId);
      if(blob) {
        const model=await readStep({id:doc.fileId,blob},false);
        const paths=new Map();
        function index(node,parents) {
          const path=[...parents,node.name].filter(Boolean);
          for(const j of node.meshes || []) paths.set(j,path.join(' / '));
          const members=[...(node.meshes || [])];
          for(const child of node.children || []) members.push(...index(child,path));
          if(parents.length && members.length>1) choices.push({name:path.join(' / ')+' · Assembly',view:{body:members}});
          return members;
        }
        if(model.root) index(model.root,[]);
        model.meshes.forEach((m,body)=>choices.push({
          name:[paths.get(body),m.name,'Body '+(body+1)].filter(Boolean).join(' · '),view:{body}
        }));
      }
    }
    if(DOCKIND(doc?.name)==='review') {
      const source=await (await FILES.get(doc.fileId))?.text();
      // Read only the converter's JSON. Board scripts run in the sandbox.
      const json=source?.match(/const payload=(.+);\n/);
      if(json) {
        const data=JSON.parse(json[1]), keys=new Map();
        for(const board of [data.model,data.old].filter(Boolean)) {
          for(const c of board.components) keys.set('part:'+c.ref,c.mpn);
          for(const n of board.nets) if(n.name) keys.set('net:'+n.name,'');
        }
        for(const [key,part] of keys) choices.push({name:key.replace(':',' · ')+(part?' · '+part:''),view:{pcbKey:key}});
      }
    }
  } else if(s.template==='signal') {
    const data=await signalData(s);
    for(const ch of data?.chans || []) choices.push({name:ch.name,view:{channel:ch.name}});
    for(const {name,t0,t1} of signal?.marks || []) choices.push({name,view:{t0,t1}});
  } else {
    for(const {name,i} of proto?.marks || []) choices.push({name,view:{sel:i}});
    const data=await protoData(s);
    for(const m of data?.msgs || []) choices.push({name:data.type+' #'+(m.i+1),view:{sel:m.i}});
  }
  return choices;
}
function probeEditor(s) {
  const sources=probeSources(s), targets=deck.scenes.filter(x=>['document','signal','proto'].includes(x.template));
  const dlg=document.createElement('dialog');
  dlg.className='probe-dialog';
  dlg.innerHTML=`<form method="dialog"><button class="btn sm" style="float:right">Done</button><h3>Viewer links</h3></form>
    <p>In Explore mode (I), click a box or connection to open a linked view.</p>
    <label class="fld"><span>Diagram item</span><select id="source"></select></label>
    <label class="fld"><span>Viewer slide</span><select id="target"></select></label>
    <label class="fld"><span>Focus</span><select id="focus"></select></label>
    <p role="status"></p><button class="btn primary">Add link</button><div class="suggestions"></div><div class="links"></div>`;
  const [from,to,focus]=dlg.querySelectorAll('select'), status=dlg.querySelector('p[role]'), add=dlg.querySelector('.primary');
  const suggestions=dlg.querySelector(".suggestions");
  const options=(select,list)=>select.replaceChildren(...list.map(x=>new Option(x)));
  const labels=new Map(s.c.diagram.boxes.map(b=>[b.id,b.label]));
  const edges=new Map(s.c.diagram.links.map(l=>[l.id,l]));
  options(from,sources.map(x=>{
    const edge=x.k==='l' && edges.get(x.id);
    return edge ? x.name+' · '+labels.get(edge.from)+' → '+labels.get(edge.to) : x.name;
  })); options(to,targets.map(x=>x.c.title || x.template));
  from.selectedIndex=Math.max(0,sources.findIndex(x=>x.k+':'+x.id===st.edSel));
  let choices=[], generation=0;
  function list() {
    if(!add.disabled && choices.length) probeSuggestions(s,sources,targets[to.selectedIndex],choices,suggestions);
    const links=dlg.querySelector('.links');
    links.replaceChildren();
    for(const p of s.c.probes || []) {
      const row=document.createElement('p'), del=document.createElement('button');
      del.className='btn sm danger'; del.textContent='Remove';
      del.onclick=()=>{mutate(()=>s.c.probes.splice(s.c.probes.indexOf(p),1));list();};
      const source=sources.find(x=>x.id===p.id && x.k===p.k && x.trace===p.trace);
      row.append(del,' '+(source?.name || 'Missing item')+' → '+(S(p.target)?.c.title || 'Missing slide')+' · '+p.label);
      links.append(row);
    }
  }
  function suggest() {
    const tokens=x=>String(x).toUpperCase().split(/[^A-Z0-9]+/).filter(t=>t.length>=2);
    const src=sources[from.selectedIndex];
    const names=tokens(src?.trace ? src.name.split(' · ').at(-1) : src?.name);
    const index=choices.findIndex((x,i)=>i && tokens(x.name).some(t=>names.includes(t)));
    focus.selectedIndex=Math.max(0,index);
    status.textContent=index>0?'Suggested by name. Check before adding.':'Choose the view to open.';
  }
  async function populate() {
    const target=targets[to.selectedIndex], g=++generation;
    add.disabled=true; options(focus,[]);
    suggestions.replaceChildren();
    if(!target || !sources.length) { status.textContent='Add a diagram item and a document, capture or protobuf slide first.'; return; }
    status.textContent='Reading viewer…';
    try {
      const result=await probeTargets(target);
      if(g!==generation) return;
      choices=result; options(focus,choices.map(x=>x.name)); suggest(); add.disabled=false; list();
    } catch(e) { if(g===generation) status.textContent='Could not read viewer. '+e.message; }
  }
  add.onclick=()=>{
    const src=sources[from.selectedIndex], dest=choices[focus.selectedIndex];
    const target=targets[to.selectedIndex];
    const p={...src,target:target.id,label:dest.name,view:dest.view,asset:probeAsset(target)};
    if((s.c.probes || []).some(x=>x.id===p.id && x.k===p.k && x.trace===p.trace && x.target===p.target && JSON.stringify(x.view)===JSON.stringify(p.view))) {
      status.textContent='Already linked'; return;
    }
    mutate(()=>{(s.c.probes ||= []).push({...p,key:uid('probe')}); deck.interactive='on';});
    list(); status.textContent='Linked · Explore mode enabled';
  };
  from.onchange=suggest; to.onchange=populate;
  dlg.onkeydown=e=>e.stopPropagation();
  dlg.onclose=()=>dlg.remove(); document.body.append(dlg); dlg.showModal(); list(); populate();
}
document.addEventListener('click',e=>{
  if(e.target.closest('[data-link-viewers]')) probeEditor(S(st.sel));
});
function probeActions(s,h) {
  if(!h.locked) return '';
  const path=h.trace && walkSignal(traceGraph(s.c.diagram.links,slideSignals),h.trace,h.choices || []);
  const shown=new Set();
  return (s.c.probes || []).map((p,j)=>{
    const target=S(p.target);
    if(!target || !(path ? path.seen.has(p.trace) : h.id===p.id && h.k===p.k)) return '';
    const key=JSON.stringify([p.target,p.view]);
    if(shown.has(key)) return '';
    shown.add(key);
    return `<div class="trace-actions"><button data-probe="${j}">↗ ${esc(target.c.title)} · ${esc(p.label)}</button></div>`;
  }).join('');
}
function probeAsset(s) {
  const obj=s.c[s.template==='document'?'doc':s.template];
  return obj?.fileId;
}
function openProbe(p) {
  if(!p || !S(p.target)) return toast('Viewer slide unavailable');
  const target=S(p.target);
  if((p.asset && probeAsset(target)!==p.asset) ||
      (p.view.viewId && !target.c.doc?.views?.some(v=>v.id===p.view.viewId))) {
    return toast('The attachment or saved view changed. Reconnect it in Link viewers.');
  }
  go(p.target,'jump',null,p.view);
}
function reverseProbes(el,s) {
  if(AUDIENCE || !el.closest('#pbox')) return;
  const links=deck.scenes.flatMap(scene=>(scene.c.probes || []).filter(p=>p.target===s.id && (!p.asset || p.asset===probeAsset(s))).map(p=>({scene,p})));
  if(!links.length) return;
  const bar=el.querySelector('.dvbar') || document.createElement('div');
  if(!bar.parentNode) { bar.className='dvbar'; el.prepend(bar); }
  const select=document.createElement('select');
  select.className='probe-back'; select.disabled=PR.busy;
  select.setAttribute('aria-label','Return to diagram');
  select.add(new Option('↩ Diagram…'));
  links.forEach(({scene,p},j)=>{
    const opt=new Option(p.name+' · '+scene.c.title+' · '+p.label,String(j));
    opt.dataset.key=probeKey(p.view);
    select.add(opt);
  });
  select.onchange=async()=>{
    const item=links[Number(select.value)];
    if(!item || PR.busy) { select.selectedIndex=0; return; }
    const {scene,p}=item;
    if(!scene.c.diagram || !probeSources(scene).some(x=>x.id===p.id && x.k===p.k && x.trace===p.trace)) return toast('Diagram item no longer available');
    await go(scene.id,PR.hist.at(-1)?.id===scene.id?'back':'jump');
    PR.inter=true; presentEl.classList.add('inter');
    PR.pin={k:p.k,id:p.id,trace:p.trace,locked:true,choices:[]}; setHL(PR.pin);
  };
  select.onkeydown=e=>e.stopPropagation(); select.onclick=e=>e.stopPropagation(); bar.prepend(select);
  matchReverse(el,probeKey(DVV.get(s.id) || {}));
}
function probeKey(v) {
  if(v.pcbKey) return v.pcbKey;
  for(const k of ['body','channel','sel','viewId','page']) if(v[k]!=null) return k+':'+v[k];
  return '';
}
function matchReverse(el,key) {
  const menu=el?.querySelector('.probe-back');
  if(!menu) return;
  el.querySelector('.probe-match')?.remove();
  const hits=[...menu.options].filter(o=>key && (o.dataset.key===key ||
    (key.startsWith('body:') && o.dataset.key?.startsWith('body:') && o.dataset.key.slice(5).split(',').includes(key.slice(5)))));
  menu.options[0].textContent=hits.length>1?'↩ '+hits.length+' matches…':'↩ Diagram…';
  for(const match of hits.reverse()) menu.options[0].after(match);
  if(hits.length!==1) return;
  const button=document.createElement('button');
  button.className='dvmark probe-match'; button.disabled=PR.busy;
  button.textContent='↩ '+hits[0].textContent.split(' · ')[0];
  button.onclick=e=>{e.stopPropagation();menu.value=hits[0].value;menu.onchange();};
  menu.after(button);
}

// Bulk matches are proposals. Never create a connection on a partial or
// ambiguous hit, and leave the final selection to the presenter.
function probeSuggestions(s,sources,target,choices,host) {
  host.replaceChildren();
  const words=v=>String(v || '').toUpperCase().split(/[^A-Z0-9]+/).filter(x=>x.length>=2);
  const proposals=[];
  for(const src of sources) {
    const name=src.trace?src.name.split(' · ').at(-1):src.name;
    const box=src.k==='b' && s.c.diagram.boxes.find(b=>b.id===src.id);
    const tokens=words(name+' '+(box?.sub || ''));
    let hits=choices.filter(({view:v,name:label})=>{
      if(v.pcbKey?.startsWith('part:') && box)
        return tokens.includes(v.pcbKey.slice(5).toUpperCase()) ||
          label.split(' · ').slice(2).some(x=>x.length>=5 && (box.sub || '').toUpperCase()===x.toUpperCase());
      if(v.body!=null && box)
        return words(label.replace(/Body \d+$/,'')).some(x=>tokens.includes(x) && /\d/.test(x));
      if(box) return false;
      const net=v.channel || (v.pcbKey?.startsWith('net:') && v.pcbKey.slice(4));
      return net && (net.toUpperCase()===name.toUpperCase() ||
        net.toUpperCase().endsWith('_'+name.toUpperCase()) || net.split(' · ').some(x=>x.toUpperCase()===name.toUpperCase()));
    });
    const groups=hits.filter(x=>Array.isArray(x.view.body));
    if(groups.length) hits=groups;
    if(hits.length!==1) continue;
    const dest=hits[0];
    if((s.c.probes || []).some(p=>p.target===target.id && p.k===src.k && p.id===src.id && p.trace===src.trace &&
      probeKey(p.view)===probeKey(dest.view))) continue;
    const row=document.createElement('label'), check=document.createElement('input');
    check.type='checkbox'; check.checked=true;
    row.style.display='block'; row.append(check,' '+src.name+' → '+dest.name);
    host.append(row); proposals.push({check,src,dest});
  }
  if(!proposals.length) return;
  const button=document.createElement('button');
  button.className='btn sm'; button.textContent='Link selected matches';
  button.onclick=()=>{
    const selected=proposals.filter(x=>x.check.checked);
    if(!selected.length) return;
    mutate(()=>{
      for(const {src,dest} of selected)
        (s.c.probes ||= []).push({...src,target:target.id,label:dest.name,view:dest.view,asset:probeAsset(target),key:uid('probe')});
      deck.interactive='on';
    });
    host.closest('dialog').close();
  };
  const heading=document.createElement('h4');
  heading.textContent=proposals.length+' suggested links · '+target.c.title;
  host.prepend(heading); host.append(button);
}
