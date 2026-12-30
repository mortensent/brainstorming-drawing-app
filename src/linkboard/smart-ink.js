// A proposal references the original strokes. Nothing touches the document
// until the user accepts, and the entire conversion is one undo operation.
function applySmartInk(plan, {diagram, keep, layout, pageSize}) {
  const selected=plan.nodes.filter(n=>n.enabled);
  const ids=new Map(plan.existing.map(n=>[n,n.id]));
  const consumed=new Set(), created=new Set();
  const region=inkBounds(plan.strokes), origin=toWorld(innerWidth/2,innerHeight/2);
  const offset=diagram ? {x:0,y:0} : {x:origin.x-region.x-region.w/2,y:origin.y-region.y-region.h/2};
  function use(row) {
    row.ink.forEach(s=>consumed.add(s));
    if(row.name) row.text.forEach(s=>consumed.add(s));
  }
  mutate(()=>{
    for(const n of selected) {
      const part=n.part && partById(n.part);
      const node=part ? nodeFromPart(part,ctr(n)) :
        {id:uid('n'),shape:n.shape,color:n.shape==='note'?'amber':view.newColor,ports:[],props:[],notes:''};
      node.name=n.name || part?.name || (n.word?'Note':'New box');
      node.w=Math.max(n.w,node.w||0,n.word?150:48);
      node.h=Math.max(n.h,node.h||0,n.word?60:n.shape==='ellipse' && n.w===n.h?48:32);
      node.x=n.x+offset.x+(n.w-node.w)/2;
      node.y=n.y+offset.y+(n.h-node.h)/2;
      doc.nodes.push(node);
      ids.set(n,node.id); created.add(node.id); use(n);
    }
    for(const n of selected) {
      let parent=n.parent;
      while(parent && !ids.has(parent)) parent=parent.parent;
      byId(ids.get(n)).parent=ids.get(parent)||null;
    }
    for(const l of plan.links) {
      if(!l.enabled) continue;
      const e={id:uid('e'),from:null,to:null,style:'solid',tag:null,arrow:'none',label:l.name,note:'',waypoints:[]};
      if(l.bus) {
        e.route='bus';
        const H=l.bus.axis==='h', along=H?offset.x:offset.y;
        e.bus={...l.bus,pos:l.bus.pos+(H?offset.y:offset.x),a:l.bus.a+along,b:l.bus.b+along};
        e.taps=l.targets.map(n=>({node:ids.get(n),side:null,port:null,label:''}));
        if(layout && l.targets.every(n=>created.has(ids.get(n)))) e.bus={cap:'none'};
      } else {
        e.from=ids.get(l.from); e.to=ids.get(l.to);
        if(l.arrow==='start') [e.from,e.to]=[e.to,e.from];
      }
      doc.edges.push(e);
      const tag=l.bundle?.startsWith('tpl:') ? ensureTagFromTemplate(l.bundle.slice(4)) : l.bundle?.slice(4);
      if(tag) applyTag(e,tag);
      e.arrow=l.arrow==='start'?'end':l.arrow;
      use(l);
    }
    if(!keep) {
      if(diagram) doc.diagramInk=(doc.diagramInk||[]).filter(s=>!consumed.has(s));
      else doc.inkNotes={...pageSize,strokes:doc.inkNotes.strokes.filter(s=>!consumed.has(s))};
    }
    if(layout && created.size) {
      layoutDiagram(null,layout,created);
      const placed=[...created].map(byId);
      const dx=region.x+offset.x-Math.min(...placed.map(n=>n.x));
      const dy=region.y+offset.y-Math.min(...placed.map(n=>n.y));
      for(const n of placed) {n.x+=dx;n.y+=dy;}
    }
    view.sel=created;
  });
  if(layout || !diagram) fitView();
}

function reviewSmartInk(panel, strokes, scale, diagram, pageSize) {
  const owner=doc;
  const existing=diagram ? doc.nodes.filter(n=>!isHidden(n) && inDrillScope(n))
    .map(n=>({...box(n),id:n.id,name:n.name,enabled:true})) : [];
  const plan=SmartGeometry.analyse(strokes,scale,existing);
  const rows=[...plan.nodes,...plan.links];
  const parts=allParts().filter(p=>!p.system);
  const bundles=[...doc.tags.map(t=>({id:'doc:'+t.id,name:t.name})),
    ...Array.from(TPL.values(),t=>({id:'tpl:'+t.id,name:t.name}))];
  const options=(pairs)=>pairs.map(([k,v])=>`<option value="${esc(String(k))}">${esc(v)}</option>`).join('');
  const dialog=document.createElement('dialog');
  dialog.className='smart-review';
  dialog.setAttribute('aria-label','Smart Ink preview');
  dialog.innerHTML=`<div class="smart-top"><strong>Smart Ink</strong><span class="smart-info" role="status"></span>
    <button type="button" class="tb smart-cancel">Cancel</button></div>
    <div class="smart-body"><div class="smart-map"><svg aria-label="Conversion preview" tabindex="0"></svg>
    <div class="smart-pick" role="toolbar" aria-label="Set what the picked strokes are"><span class="smart-pick-n">Tap or drag across strokes to correct them</span>
      <button type="button" class="tb" data-role="box" disabled>Box</button><button type="button" class="tb" data-role="wire" disabled>Wire / arrow</button>
      <button type="button" class="tb" data-role="label" disabled>Label</button><button type="button" class="tb" data-role="ink" disabled>Keep as ink</button>
      <button type="button" class="tb" data-role="clear" disabled aria-label="Clear picked strokes">✕</button></div>
    <small><b>●</b> Ready　<i>●</i> Review　<span>●</span> Keep as ink　<em>●</em> Picked</small></div>
    <div class="smart-list"></div></div>
    <div class="smart-bottom"><label><input type="checkbox" class="smart-keep"> Keep all ink</label>
    <select class="smart-layout" aria-label="Layout of new objects"><option value="">As drawn</option><option value="LR">Auto layout →</option><option value="TB">Auto layout ↓</option></select>
    <button type="button" class="tb primary smart-apply">Convert</button></div>`;
  panel.append(dialog);
  const get=s=>dialog.querySelector(s);
  const list=get('.smart-list'), info=get('.smart-info'), map=get('svg');
  const area=inkBounds(strokes), pad=Math.max(area.w,area.h)*.08+4;
  map.setAttribute('viewBox',[area.x-pad,area.y-pad,area.w+pad*2,area.h+pad*2].join(' '));
  const number=r=>rows.includes(r)?rows.indexOf(r)+1:r.number||rows.indexOf(r.orig)+1;
  const targetName=n=>n.id?n.name:'#'+number(n)+(n.name?' '+n.name:'');
  const normalize=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
  function match(r) {
    const key=normalize(r.name);
    if(r.manual) return;
    if(!key) {r.part='';r.bundle='';return;}
    if(r.shape) {
      const alias={mcu:'mcu-generic',gps:'mod-gps',imu:'sens-imu',esp32s3:'mcu-esp32s3'};
      r.part=parts.find(p=>normalize(p.name)===key)?.id || alias[key] || '';
    } else {
      r.bundle=bundles.find(t=>normalize(t.name)===key)?.id ||
        bundles.find(t=>normalize(t.name)===key+'bus')?.id || '';
    }
  }
  let targets=[...plan.nodes.filter(n=>!n.word),...existing];
  const picked=new Set();
  function valid(r) {
    if(!r.enabled) return false;
    if(r.shape) return !r.word || !!r.name;
    if(r.bus) return r.targets.length>=2 && r.targets.every(n=>n.enabled);
    return !!r.from && !!r.to && r.from!==r.to && r.from.enabled && r.to.enabled;
  }
  function draw() {
    const accepted=rows.filter(valid);
    get('.smart-apply').disabled=!accepted.length;
    get('.smart-apply').textContent='Convert ('+accepted.length+')';
    const used=new Set(), overlay=[];
    const markerSize=pad*.42;
    for(const r of rows) {
      const ok=valid(r);
      const uncertain=r.word || r.guess || r.score>.085 || r.text.length && !r.edited || !r.shape;
      const color=!ok?'#94a3b8':uncertain?'#d97706':'#059669';
      r.el.style.setProperty('--mark',color);
      r.el.classList.toggle('skipped',!ok);
      if(!ok) continue;
      r.ink.forEach(s=>used.add(s));
      if(r.name) r.text.forEach(s=>used.add(s));
      const p=r.shape?SmartGeometry.outline(r.shape,r):r.path||[r.a,r.b];
      const [x,y]=r.shape?[r.x,r.y]:[(r.a[0]+r.b[0])/2,(r.a[1]+r.b[1])/2];
      const size=markerSize;
      const path=q=>`<polyline points="${q.map(v=>v.slice(0,2).join(',')).join(' ')}" stroke="${color}" stroke-width="${size*.14}" fill="none"/>`;
      overlay.push(path(p));
      if(r.bus) for(const drop of r.ink.slice(1)) overlay.push(path(drop.points));
      if(!r.shape && !r.bus) {
        const arrow=(a,b)=>{
          const angle=Math.atan2(b[1]-a[1],b[0]-a[0]);
          const tip=t=>[b[0]-size*Math.cos(angle+t),b[1]-size*Math.sin(angle+t)];
          return path([tip(-.5),b,tip(.5)]);
        };
        if(['end','both'].includes(r.arrow)) overlay.push(arrow(r.tailB||r.a,r.b));
        if(['start','both'].includes(r.arrow)) overlay.push(arrow(r.tailA||r.b,r.a));
      }
      overlay.push(`<circle cx="${x}" cy="${y}" r="${size*.79}" fill="${color}"/><text x="${x}" y="${y+size*.32}" text-anchor="middle" font-size="${size}" fill="white">${number(r)}</text>`);
    }
    const line=(s,attrs)=>`<polyline points="${s.points.map(p=>p.slice(0,2).join(',')).join(' ')}" fill="none" ${attrs}/>`;
    map.innerHTML=strokes.map(s=>line(s,`stroke="${picked.has(s)?'#2563eb':'#64748b'}" opacity="${picked.has(s)?1:used.has(s)?.28:.9}" stroke-width="${picked.has(s)?Math.max(s.points[0][2]*1.8,markerSize*.16):s.points[0][2]}"`)).join('')+overlay.join('')+
      `<g class="smart-hits">${strokes.map((s,i)=>line(s,`data-s="${i}" stroke="transparent" stroke-width="${markerSize*.9}" stroke-linecap="round"`)).join('')}</g>`;
    showPick();
  }
  function updateNames() {
    for(const l of plan.links) {
      for(const select of l.el.querySelectorAll('[data-end]')) {
        for(const opt of select.options) {
          const n=targets[+opt.value];
          opt.textContent=targetName(n); opt.hidden=!!n.converted && select.value!==opt.value;
        }
      }
      if(l.bus) l.el.querySelector('small').textContent='Bus · '+l.targets.map(targetName).join(', ');
    }
  }
  function setName(r,value) {
    r.name=value.trim();
    if(!r.manual) {
      if(!r.name) {r.part='';r.bundle='';}
      else match(r);
      r.pick.value=r.shape?r.part||'':r.bundle||'';
      if(r.shape) r.el.querySelector('.smart-kind').disabled=!!r.part;
    }
    updateNames(); draw();
  }
  const reader=nativeApp && window.Capacitor.Plugins?.Handwriting;
  async function readLabel(r) {
    const {text}=await reader.recognize(inkRecognitionInput(r.text));
    if(!dialog.open || r.edited || !text?.trim() || !rows.includes(r)) return;
    r.field.value=text;
    if(r.word && !r.touched) r.check.checked=r.enabled=true;
    setName(r,text);
  }
  // Swap a row between shape or handwriting and connection, keeping its
  // number, so a wrong guess can be fixed without leaving the preview.
  function swap(from,to) {
    const at=rows.indexOf(from);
    rows[at]=to;
    if(from.shape) {
      plan.nodes.splice(plan.nodes.indexOf(from),1); plan.links.push(to);
      from.enabled=false; from.converted=true;
    } else {
      plan.links.splice(plan.links.indexOf(from),1); plan.nodes.push(to);
      to.enabled=true; to.converted=false;
    }
    renderRow(to,from.el);
    updateNames(); draw();
  }
  function toConnection(r) {
    const others=targets.filter(n=>n!==r && !n.converted);
    const link=SmartGeometry.asLink([...r.ink,...r.text],scale,others);
    if(!link || !link.from || !link.to) {
      info.textContent='Draw at least two shapes to connect.';
      r.el.querySelector('.smart-kind').value=r.shape;
      return;
    }
    link.orig=r; link.number=number(r);
    swap(r,link);
    if(reader && link.text.length) readLabel(link).catch(()=>{});
  }
  function renderRow(r,old) {
    const el=document.createElement('section');
    r.el=el;
    const shapeOptions=SHAPES.filter(([k])=>['rect','rounded','ellipse','diamond','triangle','hexagon','parallelogram','pill','note'].includes(k));
    const pick=r.shape?parts.map(p=>[p.id,p.name]):bundles.map(t=>[t.id,t.name]);
    const ends=r.shape || r.bus ? '' : options(targets.map((n,i)=>[i,targetName(n)]));
    const parents=r.shape?plan.nodes.filter(n=>!n.word && n!==r && n.w*n.h>r.w*r.h*1.12):[];
    const directions=[['none','Line'],['end','Forward →'],['start','Reverse ←'],['both','Both ↔']];
    if(r.orig) directions.push(['undo',r.orig.word?'Not a connection (handwriting)':'Not a connection (shape)']);
    el.innerHTML=`<label class="smart-check"><input type="checkbox" ${r.enabled?'checked':''}><b>#${number(r)}</b>
      ${r.shape?r.word?'Handwriting':'Shape':r.bus?'Bus':'Connection'}</label>
      <small>${r.guess?'Check the ends':''}</small>
      ${parents.length?`<select class="smart-parent" aria-label="Container"><option value="">Top level</option>${options(parents.map(n=>[number(n),'Inside #'+number(n)]))}</select>`:''}
      <div class="smart-fields"><input type="text" aria-label="Name or label" placeholder="${r.shape?'Component name':'Wire label'}">
      ${r.shape?`<select aria-label="Object type" class="smart-kind">${options(shapeOptions)}<option value="link">Connection / line</option></select>`:
        r.bus?'':`<select aria-label="Direction" class="smart-kind">${options(directions)}</select>`}
      <select class="smart-match" aria-label="${r.shape?'Library part':'Signal bundle'}"><option value="">${r.shape?'No library part':'No bundle'}</option>${options(pick)}</select></div>
      ${!r.shape && !r.bus?`<div class="smart-fields"><select data-end="from" aria-label="From">${ends}</select><select data-end="to" aria-label="To">${ends}</select></div>`:''}`;
    if(old) old.replaceWith(el); else list.append(el);
    el.querySelector('.smart-check b').onclick=ev=>{
      ev.preventDefault();
      picked.clear(); [...r.ink,...r.text].forEach(x=>picked.add(x)); draw();
    };
    el.querySelector('.smart-check b').title='Pick these strokes in the preview';
    r.check=el.querySelector('input');
    r.check.onchange=()=>{ r.enabled=r.check.checked; r.touched=true; draw(); };
    r.field=el.querySelector('[type=text]');
    r.field.value=r.name||'';
    r.field.oninput=()=>{
      r.edited=true;
      if(r.word && !r.touched) r.check.checked=r.enabled=!!r.field.value.trim();
      setName(r,r.field.value);
    };
    const kind=el.querySelector('.smart-kind');
    r.pick=el.querySelector('.smart-match');
    r.pick.value=(r.shape?r.part:r.bundle)||'';
    r.pick.onchange=()=>{
      r.manual=true;
      if(r.shape) {
        r.part=r.pick.value;
        if(r.part && !r.name) { r.field.value=partById(r.part).name; r.edited=true; setName(r,r.field.value); }
        kind.disabled=!!r.part;
      } else r.bundle=r.pick.value;
      draw();
    };
    if(kind) {
      kind.value=r.shape||r.arrow;
      if(r.shape) kind.disabled=!!r.part;
      kind.onchange=()=>{
        if(kind.value==='link') return toConnection(r);
        if(kind.value==='undo') return swap(r,r.orig);
        if(r.shape) r.shape=kind.value; else r.arrow=kind.value;
        draw();
      };
    }
    const parent=el.querySelector('.smart-parent');
    if(parent) {
      parent.value=r.parent && rows.includes(r.parent) ? number(r.parent) : '';
      parent.onchange=()=>{r.parent=rows[+parent.value-1]; r.parentSet=true; draw();};
    }
    for(const select of el.querySelectorAll('[data-end]')) {
      const key=select.dataset.end;
      select.value=targets.indexOf(r[key]);
      select.onchange=()=>{r[key]=targets[+select.value]; draw();};
    }
  }
  // Stroke-level correction: pick strokes in the preview, then say what they are.
  // Picked strokes leave the rows they were grouped into; a shape keeps its other strokes.
  function showPick() {
    const n=picked.size;
    get('.smart-pick-n').textContent=n?`${n} stroke${n>1?'s':''} picked:`:'Tap or drag across strokes to correct them';
    dialog.querySelectorAll('[data-role]').forEach(b=>b.disabled=!n);
  }
  function dropRow(r) {
    rows.splice(rows.indexOf(r),1);
    for(const list of [plan.nodes,plan.links]) if(list.includes(r)) list.splice(list.indexOf(r),1);
    r.enabled=false; r.converted=true; r.el?.remove();
  }
  function release(set) {
    for(const r of [...rows]) {
      const hadInk=r.ink.length;
      r.ink=r.ink.filter(x=>!set.has(x)); r.text=r.text.filter(x=>!set.has(x));
      const lostInk=r.ink.length<hadInk;
      if(r.word) { if(!r.text.length) dropRow(r); else Object.assign(r,inkBounds(r.text)); continue; }
      if(!lostInk) continue;
      if(!r.ink.length || r.bus || !r.shape && set.has(r.i?.s)) { dropRow(r); continue; }
      if(r.shape) Object.assign(r,inkBounds(r.ink),{score:.2});
    }
  }
  function refit() {
    targets=[...plan.nodes.filter(n=>!n.word),...existing];
    const unit=1/scale;
    for(const l of plan.links) {
      if(l.bus) continue;
      if(!targets.includes(l.from)) l.from=SmartGeometry.attach(l.a,targets.filter(n=>n!==l.to),Infinity,unit);
      if(!targets.includes(l.to)) l.to=SmartGeometry.attach(l.b,targets.filter(n=>n!==l.from),Infinity,unit);
    }
    // Containers follow the corrected shapes, except where the user chose one.
    const boxes=plan.nodes.filter(n=>!n.word).sort((p,q)=>p.w*p.h-q.w*q.h), slack=3/scale;
    for(const n of boxes) if(!n.parentSet || !boxes.includes(n.parent)) n.parent=boxes.find(o=>o!==n && o.w*o.h>n.w*n.h*1.12 &&
      o.x-slack<=n.x && o.y-slack<=n.y && o.x+o.w+slack>=n.x+n.w && o.y+o.h+slack>=n.y+n.h);
    list.replaceChildren();
    for(const r of rows) renderRow(r);
    updateNames(); draw();
  }
  function assign(role) {
    const set=new Set(picked), chosen=strokes.filter(x=>set.has(x));
    if(role==='clear') { picked.clear(); draw(); return; }
    if(role==='wire' && targets.filter(n=>!n.converted).length<2) { info.textContent='A wire needs two boxes. Mark the boxes first.'; return; }
    release(set);
    const fresh=[];
    if(role==='box') {
      const found=SmartGeometry.analyse(chosen,scale).nodes.filter(n=>!n.word);
      if(found.length) fresh.push(...found.map(n=>({...n,enabled:true,manualPick:true})));
      else fresh.push({shape:'rect',score:.2,...inkBounds(chosen),ink:chosen,text:[],name:'',enabled:true,manualPick:true});
      const inked=new Set(fresh.flatMap(n=>[...n.ink,...n.text]));
      const extra=chosen.filter(x=>!inked.has(x));
      if(extra.length) fresh[0].text.push(...extra);
      for(const n of fresh) { plan.nodes.push(n); rows.push(n); }
    } else if(role==='wire') {
      const link=SmartGeometry.asLink(chosen,scale,plan.nodes.filter(n=>!n.word).concat(existing));
      if(link) { plan.links.push(link); rows.push(link); fresh.push(link); }
    } else if(role==='label') {
      const b=inkBounds(chosen), c=[b.x+b.w/2,b.y+b.h/2];
      const holders=plan.nodes.filter(n=>!n.word && c[0]>=n.x && c[0]<=n.x+n.w && c[1]>=n.y && c[1]<=n.y+n.h).sort((p,q)=>p.w*p.h-q.w*q.h);
      let target=holders[0];
      if(!target) {
        let best=48/scale;
        for(const l of plan.links) { if(l.bus) continue; const d=SmartGeometry.segment(c,l.a,l.b); if(d<best) {best=d; target=l;} }
      }
      if(!target) { target={text:[],ink:[],shape:'note',name:'',enabled:true,word:true,...b}; plan.nodes.push(target); rows.push(target); }
      target.text.push(...chosen);
      if(target.word) Object.assign(target,inkBounds(target.text));
      if(reader) { target.edited=false; target.name=''; }
      fresh.push(target);
    }
    picked.clear();
    refit();
    for(const r of fresh) if(reader && r.text.length) readLabel(r).catch(()=>{});
    info.textContent=role==='ink'?'Those strokes stay as ink.':`Updated #${fresh.map(number).join(', #')}. Check the details.`;
  }
  dialog.querySelectorAll('[data-role]').forEach(b=>b.onclick=()=>assign(b.dataset.role));
  // Tap a stroke to pick or unpick it; drag a rectangle to pick everything it touches.
  let band=null;
  const toMap=e=>{ const m=map.getScreenCTM().inverse(); return [m.a*e.clientX+m.c*e.clientY+m.e,m.b*e.clientX+m.d*e.clientY+m.f]; };
  map.addEventListener('pointerdown',e=>{
    if(e.button>0) return;
    try { map.setPointerCapture(e.pointerId); } catch(_) {}
    band={id:e.pointerId,a:toMap(e),b:toMap(e),sx:e.clientX,sy:e.clientY,hit:e.target.dataset?.s};
  });
  map.addEventListener('pointermove',e=>{
    if(band?.id!==e.pointerId) return;
    band.b=toMap(e);
    if(Math.hypot(e.clientX-band.sx,e.clientY-band.sy)<6) return;
    band.moved=true;
    const [x0,y0]=band.a,[x1,y1]=band.b;
    map.querySelector('.smart-band')?.remove();
    map.insertAdjacentHTML('beforeend',`<rect class="smart-band" x="${Math.min(x0,x1)}" y="${Math.min(y0,y1)}" width="${Math.abs(x1-x0)}" height="${Math.abs(y1-y0)}"/>`);
  });
  const endBand=e=>{
    if(band?.id!==e.pointerId) return;
    const bd=band; band=null;
    if(e.type==='pointercancel') { draw(); return; }
    if(bd.moved) {
      const r={x:Math.min(bd.a[0],bd.b[0]),y:Math.min(bd.a[1],bd.b[1])};
      r.w=Math.abs(bd.b[0]-bd.a[0]); r.h=Math.abs(bd.b[1]-bd.a[1]);
      for(const x of strokes) if(x.points.some(([px,py])=>px>=r.x && px<=r.x+r.w && py>=r.y && py<=r.y+r.h)) picked.add(x);
    } else if(bd.hit!=null) {
      const x=strokes[+bd.hit];
      picked.has(x)?picked.delete(x):picked.add(x);
    }
    draw();
  };
  map.addEventListener('pointerup',endBand);
  map.addEventListener('pointercancel',endBand);
  for(const r of rows) renderRow(r);
  const pending=rows.filter(r=>r.text.length);
  info.textContent=!rows.length?'No shapes or connections found.':!reader && pending.length?'Enter labels manually.':'Check the numbered objects.';
  if(!rows.length) list.textContent='Try larger shapes, close the outlines and draw lines up to their edges.';
  get('.smart-cancel').onclick=()=>dialog.close();
  dialog.onclose=()=>dialog.remove();
  get('.smart-apply').onclick=()=>{
    if(doc!==owner) return;
    const ready=rows.filter(valid);
    if(!ready.length) return;
    for(const r of rows) r.enabled=ready.includes(r);
    applySmartInk(plan,{diagram,pageSize,keep:get('.smart-keep').checked,layout:get('.smart-layout').value});
    dialog.close(); panel.close();
  };
  updateNames(); draw(); dialog.showModal();
  if(reader && pending.length) {
    (async()=>{
      let failed=false;
      for(const [index,r] of pending.entries()) {
        if(!dialog.open) return;
        info.textContent='Reading labels '+(index+1)+' / '+pending.length+'…';
        if(!rows.includes(r)) continue;
        try { await readLabel(r); } catch { failed=true; break; }
      }
      info.textContent=failed?'Could not read all labels. Enter them manually.':'Check the suggested labels.';
    })();
  }
}
