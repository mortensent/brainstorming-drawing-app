const scenarioChips=(list,current)=>list.length?`<button data-chip="" aria-pressed="${current<0}">Start values</button>`+list.map((s,i)=>`<button data-chip="${i}" aria-pressed="${i===current}">${esc(s.name)}</button>`).join(''):'';
const rowOptions=(run,id,pick)=>run.rowsOf(id).map(r=>`<option value="${esc(r.id)}" ${r.id===pick?'selected':''}>${esc(run.label(id,r.id))}</option>`).join('');
// Limits set by other boxes move while presenting. Set them before the value.
function paintLimits(run,id,field){
  const {min,max}=run.limits(id);
  if(field.min!==String(min))field.min=min;
  if(field.max!==String(max))field.max=max;
}
const limitText=(run,id)=>{
  const from=run.limitFrom(id),unit=run.nodes.get(id).logic.unit;if(from.min===null&&from.max===null)return '';
  const {min,max}=run.limits(id);return Decisions.format(min,unit)+' – '+Decisions.format(max,unit);
};
// On an upright phone a diagram is too small to operate. The same run is shown
// as a stack: each input with the limits it feeds, then the results.
const UPRIGHT=matchMedia('(max-width:640px) and (orientation:portrait)');
function liveStack(run,{change,tint=()=>undefined}){
  const D=Decisions,el=document.createElement('div');el.className='live-stack';
  const nodes=[...run.nodes.values()],feeds=id=>run.graph.links.filter(l=>l.from===id).map(l=>run.nodes.get(l.to)).filter(Boolean);
  const tables=nodes.filter(n=>n.logic.op==='ranges'),inputs=nodes.filter(n=>D.controls.includes(n.logic.op)&&n.logic.op!=='elapsed'&&run.follows(n.id)===null),faces=nodes.filter(n=>hasFace(n.logic.op)),results=nodes.filter(n=>!hasFace(n.logic.op)&&(run.follows(n.id)!==null||['status','warning','lamp','display','gauge','label'].includes(n.logic.op)||(D.type(n.logic.op)==='boolean'&&!D.controls.includes(n.logic.op)&&!feeds(n.id).length)));
  const face=n=>`<section data-face="${esc(n.id)}" ${n.logic.op==='dice'&&!plainDice(run,n.id)?'class="several"':n.logic.op==='dice'&&faces.filter(f=>f.logic.op==='dice'&&plainDice(run,f.id)).length===1?'class="alone"':''}><div><span>${esc(n.name)}</span></div></section>`;
  el.innerHTML='<div class="dv-chips"></div>'+faces.filter(n=>!D.graphs.includes(n.logic.op)&&n.logic.op!=='dice').map(face).join('')+`<div class="ls-dice">${faces.filter(n=>n.logic.op==='dice').map(face).join('')}</div>`+faces.filter(n=>D.graphs.includes(n.logic.op)).map(face).join('')+inputs.map(n=>{const c=n.logic,id=esc(n.id),name=esc(n.name);
    const field=c.op==='slider'||c.op==='number'?`<input type="range" min="${+c.min}" max="${+c.max}" step="${+c.step||'any'}" aria-label="${name}">`:c.op==='choice'?`<select aria-label="${name}">${rowOptions(run,n.id)}</select>`:c.op==='text'?`<input type="text" aria-label="${name}">`:c.op==='button'?`<button type="button">Hold</button>`:`<button type="button" role="switch" aria-label="${name}"></button>`;
    return `<section data-in="${id}" class="k-${c.op}"><div><span>${name}</span><b></b><i></i></div>${field}</section>`}).join('')+tables.map(n=>`<section data-table="${esc(n.id)}"><div><span>${esc(n.name)}</span></div></section>`).join('')+(results.length?`<div class="ls-out">${results.map(n=>`<p data-out="${esc(n.id)}"><span>${esc(n.name)}</span><b></b></p>`).join('')}</div>`:'');
  const live=[...el.querySelectorAll('[data-face]')].map(s=>{const f=liveFace(run,s.dataset.face,{change,size:[330,190],colour:tint(s.dataset.face)});s.append(f.el);return f});
  for(const s of el.querySelectorAll('[data-table]')){const id=s.dataset.table,f=rangesFace(run,id,{w:330,h:Math.round(30*rangeUnits(run.nodes.get(id).logic,false)),colour:tint(id),title:false,change});s.append(f.el);live.push(f)}
  let list='';
  const put=(id,v)=>{if(run.locked?.has(id))return;run.settings.set(id,v);change()};
  el.querySelector('.dv-chips').onclick=e=>{const b=e.target.closest('[data-chip]');if(b){loadScenario(run,b.dataset.chip===''?null:run.graph.scenarios[+b.dataset.chip]);change();paint()}};
  for(const s of el.querySelectorAll('[data-in]')){
    const id=s.dataset.in,op=run.nodes.get(id).logic.op,f=s.querySelector('input,select,button');
    if(op==='switch')f.onclick=()=>put(id,!run.settings.get(id));
    else if(op==='button'){f.onpointerdown=()=>put(id,true);f.onpointerup=f.onpointercancel=f.onpointerleave=()=>{if(run.settings.get(id))put(id,false)}}
    else f.oninput=()=>put(id,f.type==='range'?f.valueAsNumber:f.value);
  }
  for(const ev of ['pointerdown','pointerup','click','touchstart','touchend','keydown'])el.addEventListener(ev,e=>e.stopPropagation());
  function paint(){
    const sc=run.graph.scenarios||[],cur=sc.findIndex(s=>s.id&&s.id===run.scenario),html=scenarioChips(sc,cur);
    if(html!==list){list=html;el.querySelector('.dv-chips').innerHTML=html}
    for(const f of live)f.paint();
    for(const s of el.querySelectorAll('[data-in]')){
      const id=s.dataset.in,c=run.nodes.get(id).logic,v=run.values.get(id),f=s.querySelector('input,select,button');
      if(f)f.disabled=!!run.locked?.has(id);
      s.querySelector('b').textContent=c.op==='switch'||c.op==='choice'?'':D.format(v,c.unit);
      if(['slider','number'].includes(c.op))paintLimits(run,id,f);
      const lim=c.op==='slider'||c.op==='number'?limitText(run,id):'';
      s.querySelector('i').innerHTML=(lim?`<em>${esc(lim)}</em>`:'')+feeds(id).filter(n=>n.logic.op==='threshold'||['range','outside'].includes(n.logic.op)||n.logic.op==='compare'&&run.inputs.get(n.id).length===1).map(n=>`<em class="${run.values.get(n.id)?'':'no'}">${esc(thresholdLabel(run,n.id)||n.logic.op==='compare'&&(n.logic.test||'≥')+' '+D.format(n.logic.limit??0,c.unit)||n.logic.min+' – '+n.logic.max+(c.unit?' '+c.unit:''))}</em>`).join('');
      if(c.op==='switch')f.setAttribute('aria-checked',String(!!v));else if(c.op!=='button'&&document.activeElement!==f||f.type==='range')f.value=c.op==='choice'?run.row(id)?.id??'':v??'';
    }
    for(const p of el.querySelectorAll('[data-out]')){const n=run.nodes.get(p.dataset.out),v=run.values.get(n.id);const wait=run.errors.get(n.id)===D.waiting;p.className=v===false?'no':v===true?'ok':'';p.querySelector('b').textContent=wait?'—':run.errors.has(n.id)?'Check inputs':n.logic.op==='warning'&&v?n.logic.message:run.show(n.id)}
  }
  paint();return {el,paint};
}
// Small labels that say what each wire carries. Each sits on the clearest stretch of its wire, and
// one is enough where wires from the same box run close together.
function wireProbes(run,wires,boxes,surface,size,edge){
  const D=Decisions, pad=size*.45, high=size*1.5, room=new Map(), spots=new Map();
  let layer=null,seen='';
  const text=({from,to})=>{
    const n=run.nodes.get(from),{op,unit}=n.logic,v=run.values.get(from);
    if(op==='pulse'||run.errors.has(from)||v==null)return '';
    const words=['string','choice'].includes(D.spec(run.nodes.get(to).logic.op)[2]);
    if(words&&(op==='ranges'||op==='choice'))return op==='ranges'?run.word(from):String(v);
    const x=op==='choice'?run.number(from):v;
    return x===undefined?'':typeof x==='number'?D.format(Number(x.toPrecision(6)),unit):D.format(x);
  };
  function place(texts){
    const lines=wires.map(({paths})=>{const p=paths[0],n=p?.getTotalLength?.()||0,out=[];for(let t=0;t<=n;t+=5){const {x,y}=p.getPointAtLength(t);out.push([x,y])}return out});
    const blocks=boxes.filter(b=>b.w>0&&b.h>0).map(b=>[b.x-3,b.y-3,b.x+b.w+3,b.y+b.h+3]), placed=[];
    for(const t of surface.querySelectorAll('[data-edge] text')){const b=t.getBBox();if(b.width)blocks.push([b.x,b.y,b.x+b.width,b.y+b.height])}
    for(const p of surface.querySelectorAll('.dpill')){const x=parseFloat(p.style.left),y=parseFloat(p.style.top);blocks.push([x-p.offsetWidth/2,y-p.offsetHeight/2,x+p.offsetWidth/2,y+p.offsetHeight/2])}
    spots.clear();
    wires.forEach(({link},i)=>{
      const w=room.get(link.id),line=lines[i];if(!w||line.length<2)return;
      let best=null,least=Infinity;
      line.forEach(([x,y],k)=>{
        const r=[x-w/2,y-high/2,x+w/2,y+high/2],hits=b=>b[0]<r[2]&&b[2]>r[0]&&b[1]<r[3]&&b[3]>r[1];
        const cost=(r[0]<edge[0]||r[1]<edge[1]||r[2]>edge[2]||r[3]>edge[3]?3000:0)+blocks.filter(hits).length*4000+placed.filter(p=>hits(p.r)).length*4000+lines.filter((l,j)=>j!==i&&wires[j].link.from!==link.from&&l.some(([a,b])=>a>r[0]&&a<r[2]&&b>r[1]&&b<r[3])).length*600+Math.abs(k/(line.length-1)-.5)*60;
        if(cost<least){least=cost;best={x,y,r,cost}}
      });
      if(least>=4000||placed.some(p=>p.from===link.from&&p.text===texts[i]&&Math.hypot(p.x-best.x,p.y-best.y)<size*16))return;
      placed.push({...best,from:link.from,text:texts[i]});spots.set(link.id,best);
    });
  }
  function paint(){
    if(!run.probes){layer?.remove();layer=null;seen='';return}
    const texts=wires.map(w=>text(w.link));
    let moved=!layer;
    wires.forEach(({link},i)=>{const w=texts[i]?textWidth(texts[i])*size+pad*2:0;if(w>(room.get(link.id)||0)){room.set(link.id,w+size*.6);moved=true}});
    const root=wires[0]?.group.closest('svg');if(!root)return;
    if(moved)place(texts);
    if(!layer){layer=document.createElementNS('http://www.w3.org/2000/svg','g');layer.setAttribute('class','wire-values');root.append(layer)}
    const html=wires.map(({link,group,paths},i)=>{
      const at=spots.get(link.id);if(!at||!texts[i]||group.style.visibility==='hidden')return '';
      const w=textWidth(texts[i])*size+pad*2;
      return `<g transform="translate(${at.x.toFixed(1)} ${at.y.toFixed(1)})" ${group.style.opacity?'opacity=".5"':''}><rect x="${(-w/2).toFixed(1)}" y="${-high/2}" width="${w.toFixed(1)}" height="${high}" rx="${high*.3}" style="stroke:${paths[0].style.stroke}"/><text text-anchor="middle" dominant-baseline="central" style="font-size:${size}px">${esc(texts[i])}</text></g>`;
    }).join('');
    if(html!==seen){seen=html;layer.innerHTML=html}
  }
  return {paint};
}
// The live view never mutates the drawing. The caller owns the clock and session.
function decisionView(host, run, {change, save, readonly=false,drawing}={}) {
  const D=Decisions, nodes=[...run.nodes.values()], scenarios=()=>run.graph.scenarios||[];
  host.classList.add('decision-view');
  const opts=list=>list.map((x,i)=>`<option value="${i}">${esc(x)}</option>`).join('');
  host.innerHTML=`<div class="dv-tools"><span class="dv-chips" role="group" aria-label="Scenarios"></span><span class="dv-health" role="status"></span>
    <button data-dv-more aria-expanded="false" aria-label="More for this diagram">⋯</button>
    <div class="dv-more" hidden><button data-reset>Reset</button>
    <select aria-label="Load scenario" data-scenario></select>
    ${save?'<button data-save title="Save the current inputs and thresholds as a new scenario">Save as new</button><button data-update hidden>Update</button>':''}
    <button data-trace>Signal history</button>
    <button data-probes aria-pressed="false" title="Show what each connection carries">Values on wires</button>
    <button data-fit>Fit</button><button data-zoom="-1" aria-label="Zoom out">−</button><button data-zoom="1" aria-label="Zoom in">+</button></div>
    </div><div class="dv-workspace"><div class="dv-scroll"><div class="dv-map"></div></div></div>
    <div class="dv-detail" hidden></div><div class="dv-history" hidden></div>`;
  const q=s=>host.querySelector(s), map=q('.dv-map'), scroll=q('.dv-scroll');
  // Use the original diagram as the live surface. Its routed wires, labels,
  // ink and non-interactive shapes stay in their authored positions.
  const {surface,boxes,bounds,links}=drawing, cards=new Map(), wires=[];
  const positions=new Map(boxes.map(b=>[b.id,b]));
  const width=bounds.w+40,height=bounds.h+40;
  map.style.width=width+'px';map.style.height=height+'px';
  const drawingIsSvg=surface instanceof SVGElement;
  surface.style.left=(drawingIsSvg?20:20-bounds.x)+'px';
  surface.style.top=(drawingIsSvg?20:20-bounds.y)+'px';
  if(!drawingIsSvg){
    surface.style.width='1600px';surface.style.height='900px';
    for(const el of surface.querySelectorAll('.dbox[data-bid]')){
      if(!run.nodes.has(el.dataset.bid)||!positions.has(el.dataset.bid))continue;
      el.classList.add('dv-replaced');
      el.querySelectorAll('.dl1,.ds').forEach(label=>label.remove());
    }
  }
  map.append(surface);
  let zoom=0, selected=null;
  function fit(){
    const scale=zoom||Math.min(2,scroll.clientWidth/width,scroll.clientHeight/height)||1;
    map.style.zoom=scale;
  }
  q('[data-fit]').onclick=()=>{zoom=0;fit()};
  host.querySelectorAll('[data-zoom]').forEach(b=>b.onclick=()=>{
    zoom=Math.max(.35,Math.min(2.5,+map.style.zoom+.15*Number(b.dataset.zoom)));fit();
  });
  const observer=new ResizeObserver(fit);observer.observe(scroll);
  const update=()=>change?.();
  function put(id,v){
    if(readonly)return;
    run.settings.set(id,v);update();
  }
  let editor=null;
  function closeProperties(){
    editor?.el.remove();editor=null;
    map.querySelector('.chosen')?.classList.remove('chosen');
    fit();
  }
  function properties(n,el){
    if(readonly)return;
    const open=el.classList.contains('chosen');
    closeProperties();
    if(open)return;
    selected=null;
    el.classList.add('chosen');
    editor=thresholdEditor(run,n.id,{
      scope:'This run only',close:closeProperties,
      write:patch=>{run.setThreshold(n.id,patch);update()}
    });
    q('.dv-workspace').append(editor.el);
    paint();fit();
  }
  function reset(s){closeProperties();loadScenario(run,s);update();menu()}
  q('[data-reset]').onclick=()=>reset();
  // The list belongs to the host, which may replace it after a save or an edit elsewhere.
  let listed='';
  q('[data-dv-more]').onclick=e=>{const more=q('.dv-more');more.hidden=!more.hidden;e.currentTarget.setAttribute('aria-expanded',String(!more.hidden))};
  q('.dv-chips').onclick=e=>{const b=e.target.closest('[data-chip]');if(b)reset(b.dataset.chip===''?null:scenarios()[+b.dataset.chip])};
  function menu(){
    const list=scenarios(), current=list.findIndex(s=>s.id&&s.id===run.scenario);
    const key=JSON.stringify([list.map(s=>s.name),current]);
    if(key===listed)return;
    listed=key;
    const select=q('[data-scenario]');
    select.innerHTML=`<option value="">${list.length?'Scenarios':'No scenarios'}</option>`+opts(list.map(s=>s.name));
    select.value=current<0?'':String(current);
    q('.dv-chips').innerHTML=scenarioChips(list,current);
    const updateButton=q('[data-update]');
    if(updateButton){
      updateButton.hidden=current<0;
      updateButton.textContent=current<0?'Update':'Update “'+list[current].name+'”';
    }
  }
  q('[data-scenario]').onchange=e=>{
    if(e.target.value==='')reset();
    else reset(scenarios()[+e.target.value]);
  };
  const snapshot=()=>({values:Object.fromEntries([...run.settings].filter(([id])=>run.follows(id)===null)),
    ...(run.overrides.size?{thresholds:Object.fromEntries([...run.overrides].map(([id])=>[id,{test:run.nodes.get(id).logic.test||'≥',limit:run.nodes.get(id).logic.limit??0}]))}:{})});
  if(save){
    q('[data-save]').onclick=()=>{
      const name=prompt('Scenario name')?.trim();
      if(!name)return;
      const item={id:scenarioUid(),name,...snapshot()};
      save(item,-1);run.scenario=item.id;menu();
    };
    q('[data-update]').onclick=()=>{
      const index=scenarios().findIndex(s=>s.id===run.scenario);
      if(index<0)return;
      save({...scenarios()[index],...snapshot()},index);listed='';menu();
    };
  }
  menu();
  for(const n of nodes){
    const box=positions.get(n.id);
    if(!box)continue; // A partial view can still use signals from hidden boxes.
    const c=n.logic, op=c.op, {x,y,w,h}=box;
    if(hasFace(op)&&w>0&&h>0){
      const base=op==='dice'?[130,150]:D.graphs.includes(op)?[360,230]:op==='pulse'?[190,110]:[190,120], k=Math.min(w/base[0],h/base[1]);
      const el=document.createElement('div'), f=liveFace(run,n.id,{change:()=>change?.(),readonly,colour:box.tint,size:[w/k-20,h/k-62]});
      el.className='dv-node dv-face';el.dataset.op=op;el.dataset.blockId=n.id;
      el.style.cssText=`left:${x-bounds.x+20}px;top:${y-bounds.y+20}px;width:${w/k}px;height:${h/k}px;transform:scale(${k});transform-origin:0 0`;
      el.innerHTML=`<button class="dv-why" title="Explain result"><b>${esc(n.name)}</b></button>`;el.append(f.el);
      el.querySelector('.dv-why').onclick=()=>{closeProperties();selected=selected===n.id?null:n.id;paint();fit()};
      map.append(el);cards.set(n.id,{el,face:f});continue;
    }
    if(op==='ranges'&&w>0&&h>0){
      const el=document.createElement('div'), f=rangesFace(run,n.id,{w,h,colour:box.tint,change,readonly});
      el.className='dv-node dv-ranges';el.dataset.op=op;el.dataset.blockId=n.id;
      el.style.cssText=`left:${x-bounds.x+20}px;top:${y-bounds.y+20}px;width:${w}px;height:${h}px`;
      el.append(f.el);f.el.insertAdjacentHTML('beforebegin',`<button class="dv-why" title="Explain result" aria-label="Explain ${esc(n.name)}"></button>`);
      el.querySelector('.dv-why').onclick=()=>{closeProperties();selected=selected===n.id?null:n.id;paint();fit()};
      map.append(el);cards.set(n.id,{el,face:f});continue;
    }
    const gate=Object.hasOwn(D.groups.Gates,op);
    // A result other slides use says what it is.
    const symbol=c.shared&&w>=180?undefined:({add:'Σ',sub:'−',mul:'×',div:'÷'})[op];
    if(!(w>0&&h>0))continue;
    const scale=symbol?Math.min(w,h)/64:Math.min(w/196,h/(gate?76:94));
    const el=document.createElement('div');
    el.className='dv-node';el.dataset.op=op;
    el.style.cssText=`left:${x-bounds.x+20}px;top:${y-bounds.y+20}px;width:${w/scale}px;height:${h/scale}px;transform:scale(${scale});transform-origin:0 0`;
    el.dataset.blockId=n.id;if(box.tint)el.style.setProperty('--c',box.tint);
    const label=esc(n.name), unit=run.nodes.get(run.inputs.get(n.id)[0])?.logic.unit;
    let control='';
    if(op==='switch')control='<button role="switch"></button>';
    if(op==='button')control='<button class="dv-push">Hold</button>';
    if(op==='slider'||op==='number')control=`<input type="${op==='slider'?'range':'number'}" min="${+c.min}" max="${+c.max}" step="${+c.step}">`;
    if(op==='text')control='<input type="text">';
    if(op==='choice')control='<select>'+rowOptions(run,n.id)+'</select>';
    if(op==='gauge')control=`<meter min="${+c.min}" max="${+c.max}"></meter>`;
    let detail=D.names[op]||'Unknown';
    const does=inputRule(run,n.id);
    if(op==='compare'&&!does)detail=(c.test||'≥')+' '+D.format(c.limit,unit);
    if(['range','outside','clamp'].includes(op))detail=(op==='outside'?'Outside ':'')+c.min+' – '+c.max+(unit?' '+unit:'');
    if(['onDelay','offDelay'].includes(op))detail+=' '+c.seconds+' s';
    if(op==='scale')detail='× '+c.factor+(c.offset?(c.offset<0?' − ':' + ')+Math.abs(c.offset):'');
    if(does||detail===n.name||D.controls.includes(op)||op==='status')detail=op==='number'?c.unit||'':'';
    el.innerHTML=`<button class="dv-why" title="Explain result"><b>${label}</b><small>${esc(detail)}</small></button>${does?`<div class="dv-rule" title="${esc(does)}">${esc(does)}</div>`:''}
      <output></output><div class="dv-control">${control}</div>`;
    const threshold=isThreshold(c,run.inputs.get(n.id).length);
    if(symbol){
      el.classList.add('dv-operator');
      if(op==='add')el.classList.add('dv-sum');
      const result=op!=='add'&&!run.graph.links.some(l=>l.from===n.id);
      el.innerHTML=`<button class="dv-why" aria-label="${label}" title="${label}">${symbol}</button>${result?'<output></output>':''}${does?`<div class="dv-rule">${esc(does)}</div>`:''}`;
    }
    if(gate){
      el.classList.add('dv-gate');
      el.innerHTML=`<button class="dv-why" title="Explain result"><b>${label}</b>${detail?'<small>'+esc(detail)+'</small>':''}</button><output></output>`;
    }
    if(threshold){
      el.classList.add('dv-threshold');
      el.innerHTML=`<button class="dv-why" title="Threshold properties"><b>${label}</b></button>
        <div class="dv-verdict"><b></b><output></output></div><div class="dv-source"></div>`;
      if(!readonly)el.onclick=()=>properties(n,el);
    }
    if(op==='lamp')el.classList.add('dv-lamp');
    if(run.follows(n.id)!==null){el.classList.add('dv-follows');el.querySelector('.dv-control').innerHTML='';el.querySelector('.dv-why small').textContent='Follows '+run.nodes.get(run.follows(n.id)).name}
    map.append(el);
    const field=el.querySelector('.dv-control > *');
    if(!threshold)el.querySelector('.dv-why').onclick=()=>{closeProperties();selected=selected===n.id?null:n.id;paint();fit()};
    if(field){
      field.setAttribute('aria-label',n.name);
      if(op==='switch')field.onclick=()=>put(n.id,!run.settings.get(n.id));
      else if(op==='button'){
        const down=()=>put(n.id,true), up=()=>{if(run.settings.get(n.id))put(n.id,false)};
        field.onpointerdown=e=>{field.setPointerCapture(e.pointerId);down()};
        field.onlostpointercapture=field.onblur=field.onpointerup=field.onpointercancel=up;
        field.onkeydown=e=>{if(!e.repeat&&['Enter',' '].includes(e.key))down()};
        field.onkeyup=up;
      }else if(op!=='gauge'){
        field.oninput=()=>{
          if(op==='number'||op==='slider'){
            if(field.validity.valid&&Number.isFinite(field.valueAsNumber))put(n.id,field.valueAsNumber);
          }else put(n.id,field.value);
        };
        field.onblur=()=>field.value=op==='choice'?run.row(n.id)?.id??'':run.values.get(n.id)??run.settings.get(n.id);
      }
    }
    cards.set(n.id,{el,field,out:el.querySelector('output')});
  }
  const connections=new Map(links.map(l=>[l.id,l]));
  for(const group of surface.querySelectorAll('[data-edge],[data-lid]')){
    const link=connections.get(group.dataset.edge||group.dataset.lid);
    if(!link||link.logicOff||!cards.has(link.from)||!cards.has(link.to))continue;
    if(!run.inputs.get(link.to)?.includes(link.from))continue;
    wires.push({link,group,paths:group.querySelectorAll('.line,.dl')});
  }
  const probes=wireProbes(run,wires,boxes,surface,drawingIsSvg?12:17,[bounds.x-16,bounds.y-16,bounds.x+bounds.w+16,bounds.y+bounds.h+16]);
  q('[data-probes]').hidden=!wires.length;
  q('[data-probes]').onclick=()=>{run.probes=!run.probes;q('[data-dv-more]').click();update();paint()};
  const history=q('.dv-history'), numeric=nodes.filter(n=>n.logic.op==='choice'?!n.logic.hideValues&&run.rowsOf(n.id).some(r=>r.value!==undefined):D.type(n.logic.op)!=='string');
  history.innerHTML=`<div><select aria-label="History signal">${opts(numeric.map(n=>n.name))}</select>
    <select aria-label="Compare signal"><option value="">Compare with…</option>${opts(numeric.map(n=>n.name))}</select>
    <small></small></div><div class="dv-plots"></div>`;
  q('[data-trace]').disabled=!numeric.length;
  q('[data-trace]').onclick=()=>{history.hidden=!history.hidden;paint()};
  history.onchange=()=>paint();
  function trace(){
    const h=run.history;
    if(!numeric.length||!h.length)return;
    const t0=h[0].time,dt=h.at(-1).time-t0;
    history.querySelector('small').textContent=`${(t0/1000).toFixed(1)} – ${((t0+dt)/1000).toFixed(1)} s`;
    const signals=[...history.querySelectorAll('select')].filter(s=>s.value!=='').map(s=>numeric[+s.value]);
    history.querySelector('.dv-plots').innerHTML=signals.map(n=>{
      const data=h.map(p=>[p.time,p.data.get(n.id)]);
      const vals=data.map(p=>p[1]).filter(v=>v!=null).map(Number);
      if(!vals.length)return '<span>No samples</span>';
      const binary=D.type(n.logic.op)==='boolean';
      const lo=binary?0:Math.min(...vals),hi=binary?1:Math.max(...vals);
      const fmt=v=>binary?(v?'On':'Off'):D.format(v,n.logic.unit);
      let gap=true;
      const path=data.map(([t,v])=>{
        if(v==null){gap=true;return ''}
        const x=720*(t-t0)/(dt||1),y=75-66*(+v-lo)/(hi-lo||1);
        const segment=gap?'M'+x+' '+y:'H'+x+' V'+y;
        gap=false;return segment;
      }).join(' ');
      return `<div><span>${esc(n.name)}<br>${esc(fmt(lo))} – ${esc(fmt(hi))}</span><svg viewBox="0 0 720 84" preserveAspectRatio="none"><path d="${path}" stroke="#818cf8" stroke-width="2.5" fill="none"/></svg></div>`;
    }).join('');
  }
  function paint(){
    for(const [id,{el,field,out,face}] of cards){
      const c=run.nodes.get(id).logic, v=run.values.get(id), err=run.errors.get(id);
      el.hidden=!!c.visible && run.values.get(c.visible)!==true;
      const wait=err===D.waiting;
      el.dataset.state=wait?'waiting':err?'error':face?'value':typeof v==='boolean'?String(v):'value';
      if(face){face.paint();continue}
      if(!out)continue;
      const threshold=el.classList.contains('dv-threshold');
      if(threshold){
        const source=run.inputs.get(id)[0],input=run.nodes.get(source);
        const rule=thresholdLabel(run,id), caption=input?input.name+' · '+run.show(source):'Connect a number';
        const b=el.querySelector('.dv-verdict b'), sub=el.querySelector('.dv-source');
        if(b.textContent!==rule)b.title=b.textContent=rule;
        if(sub.textContent!==caption)sub.textContent=caption;
      }
      const text=wait?'—':err||(threshold?(v?'Pass':'Fail'):(c.op==='warning'&&v)?'⚠ '+c.message:run.show(id));
      if(out.textContent!==text)out.title=out.textContent=text;
      el.classList.toggle('dv-warn',c.op==='warning'&&!!v);
      if(!field)continue;
      if(run.locked)field.disabled=readonly||run.locked.has(id);
      if(c.op==='slider'||c.op==='number'){
        paintLimits(run,id,field);
        const small=el.querySelector('.dv-why small'), text=limitText(run,id)||(c.op==='number'?c.unit||'':'');
        if(small.textContent!==text)small.textContent=text;
      }
      if(c.op==='switch'){
        if(field.getAttribute('aria-checked')!==String(!!v)){
          field.textContent=v?'On':'Off';field.setAttribute('aria-checked',String(!!v));
        }
      }
      else if(c.op==='button')field.setAttribute('aria-pressed',String(!!v));
      else if(document.activeElement!==field||c.op==='slider')field.value=c.op==='choice'?run.row(id)?.id??'':v??'';
    }
    for(const {link,group,paths} of wires){
      const v=run.values.get(link.from);
      group.style.visibility=cards.get(link.from).el.hidden||cards.get(link.to).el.hidden?'hidden':'';
      // A timer can switch many times a second, so its wires keep one colour while it runs.
      const timer=run.nodes.get(link.from).logic.op==='pulse', idle=run.errors.get(link.from)===D.waiting||timer&&!run.settings.get(link.from);
      const color=idle?'#94a3b8':timer?'#10b981':run.errors.has(link.to)&&run.errors.get(link.to)!==D.waiting||v==null?'#e59a26':v===false?'#f87171':v===true?'#10b981':'#818cf8';
      // A result that is not the one in use steps back.
      const row=run.band(link.to), uses=row===null?[]:Object.entries(run.wired(link.to)).filter(([,k])=>k===link.from).map(([key])=>key);
      group.style.opacity=uses.length&&uses.every(k=>k.startsWith('to-')&&k!=='to-'+row)?.35:'';
      for(const path of paths)path.style.stroke=color;
      if(group.hasAttribute('data-lid'))group.style.setProperty('--c',color);
    }
    q('[data-probes]').setAttribute('aria-pressed',String(run.probes));
    probes.paint();
    editor?.paint();
    const detail=q('.dv-detail');
    detail.hidden=selected===null;
    if(selected!==null)detail.textContent=run.explain(selected);
    const faults=[...run.errors.values()].filter(e=>e!==D.waiting).length;
    q('.dv-health').textContent=faults?faults+' invalid · check connections':'';
    menu();
    if(!history.hidden)trace();
  }
  if(readonly)host.querySelectorAll('button,input,select').forEach(el=>el.disabled=true);
  for(const event of ['pointerdown','pointerup','click','keydown','wheel','touchstart','touchend']){
    host.addEventListener(event,e=>{
      if(event==='keydown'&&(e.key==='Escape'||(e.target.tagName==='BUTTON'&&![' ','Enter'].includes(e.key))))return;
      e.stopPropagation();
    });
  }
  paint();fit();
  return {paint,dispose:()=>{observer.disconnect();for(const c of cards.values())c.face?.dispose()}};
}
