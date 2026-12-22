function logicExample(){
  const d=exampleDecisionDrawing(Math.max(0,...doc.nodes.map(n=>n.x+n.w+100)));
  mutate(()=>{
    doc.nodes.push(...d.nodes);doc.edges.push(...d.edges);
    (doc.logicScenarios??=[]).push(...d.logicScenarios);
  });
  fitView();
}
let logicEditKey;
function setDrawingLogic(id,logic,full,first=full){
  const n=byId(id);if(!n)return;
  if(first)logicEditKey=uid('logic');
  mutate(()=>{
    sizeSum(n,n.logic?.op,logic?.op);
    if(logic){
      const generic=n.logic?n.name===Decisions.names[n.logic.op]:n.name==='New box';
      if(logic.op!==n.logic?.op&&generic)n.name=blockName(logic.op,doc.nodes.map(b=>b.name));
      n.logic=logic;
    }else{
      delete n.logic;
      doc.edges=doc.edges.filter(e=>!e.logicWire||(e.to!==id&&e.from!==id));
    }
  },full?null:logicEditKey||'logic:'+id,{fromInspector:!full});
}
function drawingBlock(id){
  const n=byId(id);
  if(!n)return;
  const editor=blockInspector({
    graph:Decisions.model(doc),id,name:n.name,scope:'Saved to drawing',
    rename:name=>mutate(()=>{n.name=name},null,{fromInspector:true}),
    configure:(logic,full,first)=>setDrawingLogic(id,logic,full,first),
    rewire:ids=>mutate(()=>{
      const old=doc.edges.filter(e=>e.to===id&&byId(e.from)?.logic);
      const pending=[...old], ordered=ids.map(from=>{
        const index=pending.findIndex(e=>e.from===from);
        const link=index<0?logicWire(from,id):pending.splice(index,1)[0];
        delete link.logicOff;return link;
      });
      for(const e of pending)e.logicOff=true;
      doc.edges=doc.edges.filter(e=>!old.includes(e)).concat(pending.filter(e=>!e.logicWire),ordered);
    })
  });
  if(n.logic)insp.querySelector('[data-f="n.name"]')?.closest('label')?.remove();
  insp.prepend(editor);
}
function placeDrawingBlock(op,pt){
  if(!EDIT||!Object.hasOwn(Decisions.names,op))return;
  const n=logicBox(blockName(op,doc.nodes.map(b=>b.name)),blockConfig(op),0,0);
  sizeSum(n,null,op);
  const at=pt?{x:snap(pt.x-n.w/2),y:snap(pt.y-n.h/2)}:freeSpot(n.w,n.h);
  n.x=at.x;n.y=at.y;
  setTool('select');
  mutate(()=>{doc.nodes.push(n);view.sel=new Set([n.id])});
  const m=insets(),r=stageRect();
  if(!pt&&(n.y+n.h>(r.height-m.b-view.ty)/view.k||n.x+n.w>(r.width-m.r-view.tx)/view.k||n.x*view.k+view.tx<m.l||n.y*view.k+view.ty<m.t))fitView();
}
function liveDrawing(run){
  // Snapshot the rendered routes, annotations and ink in drawing coordinates.
  const surface=document.createElementNS('http://www.w3.org/2000/svg','svg');
  const shapes=layer.cloneNode(true),ink=$('#diagram-ink').cloneNode(true);
  shapes.removeAttribute('id');ink.removeAttribute('id');
  surface.append(shapes,ink);
  shapes.querySelectorAll('.handle,.rz,.rz-hit,.selbox,.selc,.cbtn-g,.hit,.wp,.wpadd,.segh,.jhit,.busplus,.busend,.zdraft,.temp,.dropbox,.guide,.guide-t').forEach(el=>el.remove());
  shapes.querySelectorAll('.sel').forEach(el=>el.classList.remove('sel'));
  const boxes=[];
  for(const el of shapes.querySelectorAll('.node[data-node]')){
    const id=el.dataset.node;
    if(!run.nodes.has(id))continue;
    boxes.push({id,...box(byId(id))});
    el.remove();
  }
  const {x,y,width:w,height:h}=vp.getBBox();
  surface.setAttribute('viewBox',[x,y,w,h].join(' '));
  surface.style.cssText=`position:absolute;width:${w}px;height:${h}px;overflow:visible;pointer-events:none`;
  return {surface,boxes,bounds:{x,y,w,h},links:doc.edges};
}
$('#blocks-present').onclick=()=>{
  UI.close();view.sel.clear();render();
  const run=Decisions.create(structuredClone(Decisions.model(doc)),performance.now());
  const stage=document.createElement('section');
  stage.id='drawing-presentation';
  stage.innerHTML=`<header><strong>${esc(doc.title)}</strong><button class="btn" data-return>${EDIT?'Back to edit':'Close'}</button></header><div></div>`;
  document.body.append(stage);
  const change=()=>{run.tick(performance.now());board.paint();stack?.paint()};
  let stack=null;
  const first=doc.logicScenarios?.find(s=>s.id&&s.id===doc.logicDefaultScenario);
  if(first)loadScenario(run,first);
  const board=decisionView(stage.lastElementChild,run,{change,drawing:liveDrawing(run),save:EDIT?(item,index)=>{
    mutate(()=>{
      const list=doc.logicScenarios??=[];
      if(index<0)list.push(item);else list[index]=item;
    });
    run.graph.scenarios=structuredClone(doc.logicScenarios);
  }:null});
  const upright=()=>{stack?.el.remove();stack=null;if(UPRIGHT.matches&&run.nodes.size){stack=liveStack(run,{change});stage.append(stack.el)}};
  upright();UPRIGHT.addEventListener('change',upright);
  const timer=setInterval(change,100);
  function leave(){
    clearInterval(timer);UPRIGHT.removeEventListener('change',upright);board.dispose();stage.remove();
    document.removeEventListener('keydown',key,true);appEl.inert=false;fitView();
    $('#blocks-present').focus();
  }
  function key(e){
    if(e.key==='Escape'&&!e.target.closest('.threshold-editor')){e.stopPropagation();leave()}
  }
  const live=run.nodes.size>0;stage.classList.toggle('plain',!live);
  appEl.inert=true;stage.querySelector('[data-return]').onclick=leave;
  stage.querySelector('[data-return]').focus();
  stage.onkeydown=e=>e.stopPropagation();
  document.addEventListener('keydown',key,true);
};

// Scenarios belong to the drawing. Edit them in the drawing's properties.
function drawingScenarios(){
  if(!EDIT||!doc.nodes.some(n=>n.logic))return;
  const graph=Decisions.model(doc);
  insp.prepend(scenarioEditor({graph,defaultId:doc.logicDefaultScenario||null,
    write:list=>mutate(()=>{doc.logicScenarios=list;if(!list.some(s=>s.id===doc.logicDefaultScenario))delete doc.logicDefaultScenario}),
    setDefault:id=>mutate(()=>{if(id)doc.logicDefaultScenario=id;else delete doc.logicDefaultScenario})}));
}

// Android back: leave presentations and transient views, then the app.
backLayers.push(
  ()=>{const b=document.querySelector('#drawing-presentation [data-return]');if(b){b.click();return true}},
  ()=>{if($('#jump-box')&&!$('#jump-box').hidden){closeJumpPalette();return true}},
  ()=>{if(view.eventPlay){stopEvent();return true}},
  ()=>{if(view.exploded){collapseExplode();return true}},
  ()=>{if(view.drillId){drillUp();return true}},
  ()=>{if(appEl.classList.contains('show-left')||appEl.classList.contains('show-right')){ls.set('linkboard.pin','0');appEl.classList.remove('show-left','show-right');UI.placeBar();return true}}
);
