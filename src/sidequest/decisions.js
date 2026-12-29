// A deck carries a portable copy. Repeated views of one drawing share one run.
function decisionGraphs(){
  const result=new Map();
  for(const s of deck.scenes){
    const graph=s.c.diagram?.logic;
    if(graph?.nodes?.length&&!result.has(graph.id))result.set(graph.id,graph);
  }
  return result;
}
function decisionTargets(s){
  return [...(s.next?[{to:s.next,key:'next',owner:s}]:[]),
    ...s.detours.map((d,i)=>({to:d.to,key:String(i),owner:d}))].filter(r=>S(r.to));
}
function decisionInspector(s){
  const graphs=decisionGraphs(), current=s.c.diagram?.logic, opts=[];
  const targets=decisionTargets(s);
  if(!graphs.size&&!targets.some(r=>r.owner.decision))return '';
  for(const [id,g] of graphs)for(const n of g.nodes){
    if(Decisions.type(n.logic.op)==='boolean')opts.push({id,node:n.id,label:(g.title||id)+' · '+n.name});
  }
  const select=(key,field,items,v)=>`<select data-route-key="${key}" data-route-field="${field}">${items.map(([value,label])=>`<option value="${esc(value)}" ${value===v?'selected':''}>${esc(label)}</option>`).join('')}</select>`;
  const rows=targets.map(({to,key,owner})=>{
    const rule=owner.decision, ref=rule?JSON.stringify([rule.graph,rule.node]):'';
    const choices=[['','No condition'],...opts.map(o=>[JSON.stringify([o.id,o.node]),o.label])];
    if(rule&&!choices.some(([k])=>k===ref))choices.push([ref,'Missing decision']);
    return `<label class="fld"><span>${key==='next'?'Continue':'Side quest '+(+key+1)} · ${esc(sceneName(S(to)))}</span>
      ${select(key,'source',choices,ref)}</label>
      ${rule?select(key,'when',[['true','When on'],['false','When off']],String(rule.when))+
      select(key,'mode',[['recommend','Recommend'],['restrict','Restrict unless true'],['auto','Automatic on change']],rule.mode):''}`;
  }).join('');
  if(!current&&!rows)return '';
  return `<div class="sec decision-config"><h4>Live decisions</h4>
    ${current?select('view','view',[['live','Interactive boxes'],['drawing','Original diagram']],s.c.decisionView||'live'):''}
    ${rows}<p class="hint">Inputs persist across slides using the same drawing. Automatic routes fire when a condition changes from unmet to met. The presenter can override restrictions.</p></div>`;
}
document.addEventListener('change',e=>{
  const field=e.target.dataset.routeField;
  if(!field)return;
  const s=S(st.sel), key=e.target.dataset.routeKey, v=e.target.value;
  const owner=decisionTargets(s).find(r=>r.key===key)?.owner;
  mutate(()=>{
    if(field==='view'){s.c.decisionView=v;return}
    if(!owner)return;
    if(field==='source'){
      if(!v){delete owner.decision;return}
      const [graph,node]=JSON.parse(v);
      owner.decision={graph,node,when:true,mode:'recommend'};
    }else if(field==='when')owner.decision.when=v==='true';
    else if(field==='mode')owner.decision.mode=v;
  });
});
const decisionSession={runs:new Map(),previous:new Map(),views:new Map()};
function stopDecisionSession(){
  clearInterval(decisionSession.timer);
  for(const view of decisionSession.views.values())view.dispose();
  decisionSession.views.clear();decisionSession.runs.clear();decisionSession.previous.clear();
  $('#routeBar')?.remove();phoneStack?.el.remove();phoneStack=null;$('#desk')?.remove();delete presentEl.dataset.fit;presentEl.classList.remove('stacked','desked');
}
// Buttons are pressed where the drawing is worked out, which can be the other device.
function newRun(id,g,now){
  const run=Decisions.create(g,now),own={fire:run.fire,clear:run.clear};
  for(const k of ['fire','clear'])run[k]=(...a)=>TWIN.sim?own[k](...a):TWIN.act(id,k,a);
  return run;
}
function startDecisionSession(){
  stopDecisionSession();
  const now=performance.now();
  for(const [id,g] of decisionGraphs())decisionSession.runs.set(id,newRun(id,g,now));
  if(!AUDIENCE&&TWIN.sim)stepValues(now);
  if(!AUDIENCE&&decisionSession.runs.size)decisionSession.timer=setInterval(stepDecisions,100);
}
function mountDecisionSlide(el,s){
  const graph=s.c.diagram?.logic, run=decisionSession.runs.get(graph?.id);
  if(!run||s.c.decisionView==='drawing'||isPuzzle(s)||!el.querySelector('.dg'))return;
  const r=dgRegion(s.template), host=document.createElement('div');
  host.style.cssText=`position:absolute;left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px;z-index:4`;
  const surface=el.querySelector('.dg'),dg=s.c.diagram;
  surface.replaceWith(host);
  const drawing={surface,boxes:dg.boxes.filter(b=>!b.ghost).map(b=>({...b,tint:PAL[b.color]||PAL.slate})),bounds:dgBounds(dg),links:dg.links};
  const save=AUDIENCE||VIEWER?null:(item,index)=>{
    const list=clone(run.graph.scenarios||[]);
    if(index<0)list.push(item);else list[index]=item;
    mutate(()=>setDeckScenarios(graph.id,list));
  };
  const view=decisionView(host,run,{change:stepDecisions,readonly:AUDIENCE,drawing,save});
  decisionSession.views.set(host,view);
}
// On an upright phone the inputs sit under the slide at a usable size.
let phoneStack=null;
function mountLiveStack(){
  phoneStack?.el.remove();phoneStack=null;
  const s=S(PR.id),own=UPRIGHT.matches&&!AUDIENCE?valueStack(s):null,run=UPRIGHT.matches&&!AUDIENCE&&s.c.decisionView!=='drawing'&&!isPuzzle(s)&&decisionSession.runs.get(s.c.diagram?.logic?.id);
  const split=()=>presentEl.matches('.stacked,.desked'),was=split();presentEl.classList.toggle('stacked',!!(run||own));phoneDesk();
  if(run){phoneStack=liveStack(run,{change:stepDecisions,tint:id=>PAL[s.c.diagram.boxes.find(b=>b.id===id)?.color]});presentEl.append(phoneStack.el);if(own)phoneStack.el.prepend(...own.el.childNodes)}else if(own){phoneStack=own;presentEl.append(own.el)}
  phoneStack?.el.classList.add('th-'+deck.theme);
  if(was!==split())requestAnimationFrame(()=>{if(PR.on&&!PR.busy){const old=presentEl.dataset.fit;if(old!==PR.id){presentEl.dataset.fit=PR.id;layoutPlayer();showNow()}}});
}
function paintDecisionSlides(){
  phoneStack?.paint();
  for(const [host,v] of decisionSession.views){
    if(host.isConnected)v.paint();
    else {v.dispose();decisionSession.views.delete(host)}
  }
}
function sendDecisions(){
  if(!bc||!(audienceLive||TWIN.on&&TWIN.sim)||AUDIENCE)return;
  const run=decisionSession.runs.get(S(PR.shown||PR.id)?.c.diagram?.logic?.id);
  if(run)bc.postMessage({t:'decision',id:run.graph.id,values:run.values,errors:run.errors,thresholds:run.overrides,settings:run.settings,scenario:run.scenario??null,chance:run.shared()});
}
function receiveDecisions(m){
  const run=decisionSession.runs.get(m.id);
  if(!run)return;
  run.clearThresholds();
  for(const [id,patch] of m.thresholds||[])run.setThreshold(id,patch);
  if(m.chance)run.receive(m.chance);
  for(const [id,v] of m.settings||[])run.settings.set(id,v);
  if('scenario' in m)run.scenario=m.scenario;
  run.values.clear();run.errors.clear();
  for(const [id,v] of m.values)run.values.set(id,v);
  for(const [id,v] of m.errors)run.errors.set(id,v);
  paintDecisionSlides();if(!AUDIENCE){updateDecisionRoutes();paintNext()}
}
function stepDecisions(){
  if(!PR.on||AUDIENCE)return;
  if(!TWIN.sim){TWIN.settings();paintDecisionSlides();paintSharedValues();return}
  stepValues(performance.now());
  paintDecisionSlides();paintSharedValues();sendDecisions();updateDecisionRoutes();paintNext();
}
// Why, in one line per condition: what it needs and whether it is met.
function whyHtml({graph,node}){
  const run=decisionSession.runs.get(graph),n=run?.nodes.get(node);if(!n)return '<p>Drawing unavailable</p>';
  const from=run.inputs.get(node),ids=Object.hasOwn(Decisions.groups.Gates,n.logic.op)&&from.length?from:[node];
  const line=id=>{const a=run.nodes.get(id),on=run.values.get(id)===true,src=run.inputs.get(id)[0],s=run.nodes.get(src),rule=thresholdLabel(run,id);
    const text=run.errors.get(id)||(s?run.show(src)+' '+(rule||(['range','outside'].includes(a.logic.op)?(a.logic.op==='range'?'inside ':'outside ')+a.logic.min+' – '+a.logic.max:'')):on?'On':'Off');
    return `<p class="${on?'yes':'no'}"><b>${on?'✓':'✕'}</b> ${esc(a.name)} <span>${esc(text)}</span></p>`};
  return `<h6>${esc(n.name)}: ${run.values.get(node)?'yes':'no'}</h6>`+ids.map(line).join('');
}
function routeResult(rule){
  const run=decisionSession.runs.get(rule.graph);
  return {met:run?.values.get(rule.node)===rule.when,why:run?.explain(rule.node)||'Drawing unavailable'};
}
function routeAllowed(id,how){
  if(AUDIENCE||how==='back'||decisionSession.override)return true;
  const route=decisionTargets(S(PR.id)).find(r=>how==='next'?r.key==='next':r.to===id);
  const rule=route?.owner.decision;
  if(rule?.mode!=='restrict'||routeResult(rule).met)return true;
  toast('Condition not met. Use Override to continue manually.');
  return false;
}
// A slide can open with a scenario. Returning to it keeps any changes made since.
function applySlideScenario(){
  const s=S(PR.id), id=s?.c.decisionScenario, run=decisionSession.runs.get(s?.c.diagram?.logic?.id);
  if(!run||!id||run.scenario===id||!TWIN.sim)return;
  const item=(run.graph.scenarios||[]).find(x=>x.id===id);
  if(!item)return;
  holdShared(run,item.values);loadScenario(run,item);
  if(PR.on)stepDecisions();
}
function setDeckScenarios(graphId,list){
  for(const scene of deck.scenes){
    const g=scene.c.diagram?.logic;
    if(g?.id===graphId){g.scenarios=clone(list);g.scenariosEdited=true}
    if(scene.c.decisionScenario&&g?.id===graphId&&!list.some(x=>x.id===scene.c.decisionScenario))delete scene.c.decisionScenario;
  }
  const run=decisionSession.runs.get(graphId);
  if(run)run.graph.scenarios=clone(list);
}
function slideScenarios(s){
  const graph=s.c.diagram?.logic;
  if(VIEWER||AUDIENCE||!graph?.nodes?.length)return;
  const editor=scenarioEditor({graph,defaultId:s.c.decisionScenario||null,defaultLabel:'Load when this slide opens',
    write:list=>mutate(()=>setDeckScenarios(graph.id,list)),
    setDefault:id=>mutate(()=>{if(id)s.c.decisionScenario=id;else delete s.c.decisionScenario})});
  const anchor=$('#insp .decision-config');
  if(anchor)anchor.after(editor);else $('#insp').append(editor);
}
function setupDecisionRoutes(){
  if(AUDIENCE)return;
  applySlideScenario();
  $('#routeBar')?.remove();
  decisionSession.previous.clear();decisionSession.override=false;
  const routes=decisionTargets(S(PR.id)).filter(r=>r.owner.decision);
  mountLiveStack();
  meetingBar.classList.toggle('routed',routes.some(r=>r.key==='next'));
  if(!routes.length)return;
  const bar=document.createElement('div');bar.id='routeBar';
  for(const r of routes){
    const button=document.createElement('button');button.dataset.rule=r.key;
    button.onclick=()=>r.key==='next'?goNext():goDetour(+r.key);
    bar.append(button);
  }
  const why=document.createElement('button');why.textContent='Why?';
  const override=document.createElement('button');override.textContent='Override';override.className='route-override';
  const reasons=document.createElement('div');reasons.hidden=true;
  why.onclick=()=>{reasons.hidden=!reasons.hidden;why.setAttribute('aria-expanded',String(!reasons.hidden))};
  override.onclick=()=>{
    decisionSession.override=!decisionSession.override;
    override.textContent=decisionSession.override?'Resume rules':'Override';
    updateDecisionRoutes();
  };
  bar.append(why,...(routes.some(r=>r.owner.decision.mode!=='recommend')?[override]:[]),reasons);
  bar.onclick=e=>e.stopPropagation();
  $('#meetingBar .go').after(bar);updateDecisionRoutes();
}
function updateDecisionRoutes(){
  const bar=$('#routeBar');if(!bar)return;
  const reasons=[], prev=decisionSession.previous;
  let auto=null;
  for(const {key,to:fixed,owner} of decisionTargets(S(PR.id))){
    const to=key==='next'?nextScene(owner)?.id:fixed, rule=owner.decision;if(!rule)continue;
    const {met,why}=routeResult(rule), label=sceneName(S(to));
    const button=bar.querySelector('[data-rule="'+key+'"]');if(!button)continue;
    const locked=!decisionSession.override&&rule.mode==='restrict'&&!met;
    const note=locked?'Locked':met?(rule.mode==='recommend'?'Recommended':'Ready'):'Unmet', plain=note==='Unmet'||label.startsWith(note);
    button.disabled=locked;button.classList.toggle('met',met);
    const text=(plain?'':note+' · ')+label+' ›';if(button.textContent!==text)button.textContent=text;
    button.title=why;
    for(const el of presentEl.querySelectorAll('[data-choice="'+key+'"],[data-pgo="'+key+'"],[data-pchoice="'+key+'"]')){
      el.classList.toggle('route-locked',locked);
      el.classList.toggle('route-met',met);
    }
    reasons.push(whyHtml(rule));
    if(rule.mode==='auto'&&met&&prev.get(key)===false&&!decisionSession.override&&!PR.busy&&!TV.on&&!PR.pauseAt&&!$('.ovl.on')&&!document.querySelector('dialog[open]'))auto??=to;
    prev.set(key,met);
  }
  const detail=bar.querySelector('div'), html=[...new Set(reasons)].join('');
  if(bar.dataset.why!==html){bar.dataset.why=html;detail.innerHTML=html}
  if(auto&&TWIN.sim){TWIN.touch();go(auto,'jump')}
}

// Each drawing has one shared decision model in a deck. Slide edits belong
// to that deck, even when Linkboard later refreshes the linked drawing.
function slideDecisionModel(d){
  const graph=Decisions.model(d);
  const saved=deck?.scenes?.find(s=>s.c.diagram?.logic?.id===d.id)?.c.diagram.logic;
  for(const n of graph.nodes){
    const prior=saved?.nodes.find(a=>a.id===n.id);
    if(prior?.logicOverride){n.logicOverride=prior.logicOverride;n.logic=clone(prior.logicOverride)}
    if(prior?.nameOverride)n.name=n.nameOverride=prior.nameOverride;
    const override=prior?.thresholdOverride;
    if(override&&isThreshold(n.logic,graph.links.filter(l=>l.to===n.id).length)){
      n.thresholdOverride=override;
      n.logic={...n.logic,...override};
    }
  }
  // Scenarios edited in the deck stay with the deck when the drawing refreshes.
  if(saved?.scenariosEdited)return {...graph,title:d.title,scenarios:clone(saved.scenarios||[]),scenariosEdited:true};
  return {...graph,title:d.title};
}
// A drawing can appear on several slides. Properties belong
// to its model, while the slide boxes retain their own positions and sizes.
function slideModel(s){
  const dg=s.c.diagram;
  return dg.logic??={id:s.c.lb||uid('model'),title:sceneName(s),nodes:[],links:[],scenarios:[]};
}
function syncBlockModel(s,structural=false){
  const dg=s.c.diagram, graph=dg.logic;
  if(!graph)return;
  const siblings=deck.scenes.filter(scene=>scene!==s&&scene.c.diagram?.logic?.id===graph.id);
  if(structural){
    // A different set of wires needs its own run. Leave other slides linked.
    if(siblings.length){
      const old=graph.id;
      graph.id=uid('model');
      if(s.route?.graph===old)s.route.graph=graph.id;
      for(const owner of [s,...s.detours])if(owner.decision?.graph===old)owner.decision.graph=graph.id;
    }
    if(s.c.lb||siblings.length){
      delete s.c.lb;delete s.c.lbView;
      toast('This slide now has its own diagram. Other slides and the source drawing are unchanged.');
    }
    if(!graph.nodes.length)delete dg.logic;
  }else{
    for(const scene of siblings){
      const other=scene.c.diagram;
      const previous=other.logic;
      other.logic=clone(graph);
      for(const box of other.boxes){
        const node=graph.nodes.find(n=>n.id===box.id);
        const before=previous.nodes.find(n=>n.id===box.id)?.logic;
        if(node){sizeSum(box,before?.op,node.logic.op,true);growBox(box,before,node.logic)}
        if(node?.nameOverride)box.label=node.name;
      }
    }
  }
}
function renameSlideBlock(s,box,name){
  box.label=name;
  const node=s.c.diagram.logic?.nodes.find(n=>n.id===box.id);
  if(node){node.name=name;node.nameOverride=name;syncBlockModel(s)}
}
function configureSlideBlock(s,id,logic,full,first){
  const dg=s.c.diagram,box=dg.boxes.find(b=>b.id===id);if(!box)return;
  const apply=()=>{
        const g=slideModel(s),node=g.nodes.find(n=>n.id===id);
        sizeSum(box,node?.logic.op,logic?.op,true);growBox(box,node?.logic,logic);
        if(logic?.op==='ranges')box.y=Math.max(150,Math.min(box.y,880-box.h));
        if(!logic){
          g.nodes=g.nodes.filter(n=>n.id!==id);
          g.links=g.links.filter(l=>l.from!==id&&l.to!==id);
          dg.links=dg.links.filter(l=>!l.logicWire||(l.from!==id&&l.to!==id));
        }else if(node){
          if(node.logic.op!==logic.op&&node.name===Decisions.names[node.logic.op])
            box.label=node.name=node.nameOverride=blockName(logic.op,dg.boxes.map(b=>b.label));
          if(node.logic.shared&&!logic.shared&&node.logic.op===logic.op)logic={...logic,shared:node.logic.shared};
          node.logic=logic;node.logicOverride=logic;boxToValue(node);
          delete node.thresholdOverride;
        }else{
          if(box.label==='New box')box.label=blockName(logic.op,dg.boxes.map(b=>b.label));
          g.nodes.push({id,name:box.label,logic});
          for(const l of dg.links)if((l.to===id||l.from===id)&&g.nodes.some(n=>n.id===l.to)&&g.nodes.some(n=>n.id===l.from))
            g.links.push({from:l.from,to:l.to,...(l.logicRole?{role:l.logicRole}:{})});
        }
        syncBlockModel(s,!node||!logic);
      };
      if(full){mutate(apply);return}
      if(first)remember();
      apply();changed(true);refreshSoft();
    }
function slideBlock(s,id){
  if(VIEWER||AUDIENCE)return;
  const dg=s.c.diagram, box=dg.boxes.find(b=>b.id===id);
  if(!box||['bar','group','term'].includes(box.shape))return;
  const graph=dg.logic||{nodes:[],links:[]};
  const editor=blockInspector({
    graph,id,name:box.label,scope:'Saved in this deck',
    rename:name=>mutate(()=>renameSlideBlock(s,box,name)),
    configure:(logic,full,first)=>configureSlideBlock(s,id,logic,full,first),linkCopy:from=>addLinkedSlideDropdown(s,from),companion:(op,into)=>addSlideCompanion(s,id,op,into),
    rewire:(ids,roles,logic)=>rewireSlide(s,id,ids,roles,logic),source:box=>addSlideSource(s,id,box)
  });
  if(editor.querySelector('[data-block-name]'))$('#insp').querySelector('[data-b="label"]')?.closest('label')?.remove();
  $('#insp').prepend(editor);
  const link=linkRow(s,id);if(link)editor.append(link);
}
// Replace what feeds a box, keeping the wires that stay. Its settings can change in the same step.
function rewireSlide(s,id,ids,roles,logic,first){
  const dg=s.c.diagram,graph=dg.logic;
  mutate(()=>{
      first?.();
      const node=graph.nodes.find(n=>n.id===id),box=dg.boxes.find(b=>b.id===id);
      if(logic){growBox(box,node.logic,logic);node.logic=logic;node.logicOverride=logic}
      graph.links=graph.links.filter(l=>l.to!==id);
      graph.links.push(...ids.map((from,i)=>({from,to:id,...(roles?{role:roles[i]}:{})})));
      const incoming=l=>l.to===id&&graph.nodes.some(n=>n.id===l.from);
      const pending=dg.links.filter(incoming);
      const links=ids.map((from,i)=>{
        const index=pending.findIndex(l=>l.from===from);
        const link=index<0?{...logicWire(from,id),color:'slate',arrow:true,label:''}:pending.splice(index,1)[0];
        if(roles)link.logicRole=roles[i];else delete link.logicRole;return link;
      });
      dg.links=dg.links.filter(l=>!incoming(l)).concat(links);
      syncBlockModel(s,true);
  });
}
// A new box that supplies another, placed beside it and connected.
function addSlideSource(s,id,{logic,name,key,wires}){
  const dg=s.c.diagram;if(VIEWER||AUDIENCE||!dg.boxes.some(b=>b.id===id))return;
  const n=logicBox(name,logic,0,0),box={id:n.id,label:name,color:n.color,shape:'rounded',w:250,h:112,x:0,y:0};
  sizeSum(box,null,logic.op,true);growBox(box,{op:logic.op},logic);
  fitSlideBox(s,box,sourceSpots(Decisions.create(dg.logic),id,key,new Map(dg.boxes.map(b=>[b.id,b])),box,90));
  const {ids,roles}=wires(n.id);
  rewireSlide(s,id,ids,roles,null,()=>{dg.boxes.push(box);dg.logic.nodes.push({id:n.id,name,logic})});toast('Added “'+name+'”');
}
// The first free place: the preferred ones, then anywhere on the slide, then the middle.
function fitSlideBox(s,box,spots=[]){
  const r=dgRegion(s.template),all=[...spots];
  for(let y=r.y+10;y+box.h<=r.y+r.h;y+=40)for(let x=r.x+10;x+box.w<=r.x+r.w;x+=40)all.push([x,y]);
  const free=([x,y])=>x>=r.x&&y>=r.y&&x+box.w<=r.x+r.w&&y+box.h<=r.y+r.h&&!s.c.diagram.boxes.some(b=>b.shape!=='group'&&b.x<x+box.w+8&&b.x+b.w+8>x&&b.y<y+box.h+8&&b.y+b.h+8>y);
  [box.x,box.y]=all.find(free)||[r.x+(r.w-box.w)/2,r.y+(r.h-box.h)/2];
}
// A timer or graph beside the box it belongs with, already connected.
function addSlideCompanion(s,id,op,into){
  const dg=s.c.diagram,src=dg.boxes.find(b=>b.id===id);if(!src||VIEWER||AUDIENCE)return;
  mutate(()=>{
    const n=logicBox(blockName(op,dg.boxes.map(b=>b.label)),blockConfig(op),0,0),box={id:n.id,label:n.name,color:n.color,shape:'rounded',w:250,h:112,x:0,y:0};
    sizeSum(box,null,op,true);
    const mid=src.y+(src.h-box.h)/2,x=src.x+(src.w-box.w)/2,left=[src.x-box.w-80,mid],right=[src.x+src.w+80,mid],below=[[x,src.y+src.h+50],[x,src.y-box.h-50]];
    fitSlideBox(s,box,into?[left,...below,right]:[right,...below,left]);
    const [from,to]=into?[box.id,id]:[id,box.id];
    dg.boxes.push(box);dg.links.push({...logicWire(from,to),color:'slate',arrow:true,label:''});
    dg.logic.nodes.push({id:box.id,name:box.label,logic:n.logic});dg.logic.links.push({from,to});
    syncBlockModel(s,true);st.edSel='b:'+box.id;
  });
}
function addLinkedSlideDropdown(s,id){
  const dg=s.c.diagram,src=dg.boxes.find(b=>b.id===id),logic=dg.logic?.nodes.find(n=>n.id===id)?.logic;
  if(!src||logic?.op!=='choice'||VIEWER||AUDIENCE)return;
  mutate(()=>{
    const box={...clone(src),id:uid('n'),label:numberedName(src.label,dg.boxes.map(b=>b.label))};
    delete box.sub;
    fitSlideBox(s,box,[[src.x+src.w+80,src.y],[src.x,src.y+src.h+40],[src.x+src.w+80,src.y+src.h+40],[src.x-src.w-80,src.y],[src.x,src.y-src.h-40]]);
    dg.boxes.push(box);dg.links.push({...logicWire(id,box.id),color:'slate',arrow:true,label:''});
    dg.logic.nodes.push({id:box.id,name:box.label,logic:linkedChoice(logic)});dg.logic.links.push({from:id,to:box.id});
    syncBlockModel(s,true);st.edSel='b:'+box.id;
  });
}
function addSlideBlock(op){
  const s=S(st.sel);
  if(!s||!Object.hasOwn(Decisions.names,op)||VIEWER||AUDIENCE)return;
  mutate(()=>{
    if(!['diagram','diagram-notes'].includes(s.template))s.template='diagram';
    const dg=s.c.diagram,r=dgRegion(s.template),g=slideModel(s);
    const n=logicBox(blockName(op,dg.boxes.map(b=>b.label)),blockConfig(op),0,0);
    const box={id:n.id,label:n.name,color:n.color,shape:'rounded',w:250,h:112,x:r.x,y:r.y};
    sizeSum(box,null,op,true);
    const cols=Math.floor(r.w/280),rows=Math.floor(r.h/135);
    // Room for a timer on its left and a graph on its right.
    if(box.w>250||box.h>112)fitSlideBox(s,box,[[r.x+r.w*.42-box.w/2-(box.w<300?120:0),r.y+(r.h-box.h)/2]]);
    else for(let i=0;i<cols*rows;i++){
      box.x=r.x+10+(i%cols)*280;box.y=r.y+10+Math.floor(i/cols)*135;
      if(!dg.boxes.some(b=>b.shape!=='group'&&b.x<box.x+box.w&&b.x+b.w>box.x&&b.y<box.y+box.h&&b.y+b.h>box.y))break;
      if(i===cols*rows-1){box.x=r.x+(r.w-box.w)/2;box.y=r.y+(r.h-box.h)/2}
    }
    dg.boxes.push(box);g.nodes.push({id:n.id,name:n.name,logic:n.logic});
    syncBlockModel(s,true);st.edSel='b:'+box.id;
  });
}
function slideWire(s,l){
  const g=s.c.diagram.logic;
  if(!g||!g.nodes.some(n=>n.id===l.from)||!g.nodes.some(n=>n.id===l.to))return;
  g.links.push({from:l.from,to:l.to});l.logicWire=true;syncBlockModel(s,true);
}
function removeSlideItem(s,key){
  const dg=s.c.diagram,g=dg.logic,id=key.slice(2);
  let edited=false;
  if(key.startsWith('b:')){
    dg.boxes=dg.boxes.filter(b=>b.id!==id);
    dg.links=dg.links.filter(l=>l.from!==id&&l.to!==id);
    if(g?.nodes.some(n=>n.id===id)){
      g.nodes=g.nodes.filter(n=>n.id!==id);
      g.links=g.links.filter(l=>l.from!==id&&l.to!==id);
      edited=true;
    }
  }else{
    const link=dg.links.find(l=>l.id===id);
    dg.links=dg.links.filter(l=>l.id!==id);
    const index=g?.links.findIndex(l=>l.from===link?.from&&l.to===link?.to);
    if(index>=0){g.links.splice(index,1);edited=true}
  }
  if(edited)syncBlockModel(s,true);
  st.edSel=null;
}

// Android back: close presentations, overlays and drawers, return from scene to
// map view, and only then leave the app.
backLayers.push(
  ()=>{if(!PR.on)return;if(AUDIENCE)return false;if($('.ovl.on'))closeOverlays();else exitPresent();return true},
  ()=>{for(const id of ['library','rehearsal','imgtool'])if($('#'+id)?.classList.contains('on')){id==='library'?closeLibrary():$('#'+id).classList.remove('on');return true}},
  ()=>{if($('#right').classList.contains('drawer-open')){ls.set('sidequest.pin','0');closeSlideProperties();return true}},
  ()=>{if(st.view!=='map'){setView('map');return true}}
);

document.addEventListener('pointerdown',e=>{const d=$('#routeBar div');if(d&&!d.hidden&&!e.target.closest('#routeBar'))d.hidden=true},true);
