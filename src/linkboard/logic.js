function logicExample(){
  const d=exampleDecisionDrawing(Math.max(0,...doc.nodes.map(n=>n.x+n.w+100)));
  mutate(()=>{
    doc.nodes.push(...d.nodes);doc.edges.push(...d.edges);
    (doc.logicScenarios??=[]).push(...d.logicScenarios);
  });
  fitView();
}
function drawingBlock(id){
  const n=byId(id);
  if(!n)return;
  let key;
  const editor=blockInspector({
    graph:Decisions.model(doc),id,name:n.name,scope:'Saved to drawing',
    rename:name=>mutate(()=>{n.name=name},null,{fromInspector:true}),
    configure:(logic,full,first)=>{
      if(first)key=uid('threshold');
      mutate(()=>{
        sizeSum(n,n.logic?.op,logic?.op);
        if(logic){
          if(n.logic&&logic.op!==n.logic.op&&n.name===Decisions.names[n.logic.op])
            n.name=blockName(logic.op,doc.nodes.map(b=>b.name));
          n.logic=logic;
        }
        else{
          delete n.logic;
          doc.edges=doc.edges.filter(e=>!e.logicWire||(e.to!==id&&e.from!==id));
        }
      },full?null:key,{fromInspector:!full});
    },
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
  const m=insets(), r=stageRect(), width=r.width-m.l-m.r,height=r.height-m.t-m.b;
  const centre=pt||toWorld(m.l+width/2,m.t+height/2);
  const n=logicBox(blockName(op,doc.nodes.map(b=>b.name)),blockConfig(op),snap(centre.x-95),snap(centre.y-37));
  sizeSum(n,null,op);
  if(!pt){
    const left=snap((m.l-view.tx)/view.k+16), top=snap((m.t-view.ty)/view.k+16);
    const free=()=>!doc.nodes.some(b=>b.x<n.x+n.w+12&&n.x<b.x+b.w+12&&b.y<n.y+n.h+12&&n.y<b.y+b.h+12);
    if(!free()){
      const cols=Math.max(1,Math.floor(width/view.k/220));
      for(let i=0;i<=doc.nodes.length*8+1;i++){
        n.x=left+(i%cols)*220;n.y=top+Math.floor(i/cols)*100;
        if(free())break;
      }
    }
  }
  setTool('select');
  mutate(()=>{doc.nodes.push(n);view.sel=new Set([n.id])});
  if(!pt&&(n.y+n.h>(r.height-m.b-view.ty)/view.k||n.x+n.w>(r.width-m.r-view.tx)/view.k))fitView();
  appEl.classList.remove('no-right');$('#right').scrollTop=0;
  if(Phone.on)openProperties();else hidePanelsSm();
}
const quickBlocks=$('#block-quick');
for(const [op,icon] of Object.entries({slider:'↔',switch:'◉',number:'#',threshold:'≤',add:'Σ',mul:'×',and:'∧',or:'∨'})){
  const button=document.createElement('button');
  button.dataset.block=op;button.draggable=true;
  button.innerHTML=`<b>${icon}</b>${Decisions.names[op]}`;
  button.onclick=()=>placeDrawingBlock(op);
  quickBlocks.append(button);
}
$('#block-add').innerHTML=blockOptions('','All box types…');
$('#block-add-dock').innerHTML=blockOptions('','+ Logic');
$('#block-add-dock').onchange=e=>{const op=e.target.value;e.target.value='';placeDrawingBlock(op)};
$('#block-add').onchange=e=>{const op=e.target.value;e.target.value='';placeDrawingBlock(op)};
$('[data-example]').onclick=logicExample;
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
  if(!doc.nodes.some(n=>n.logic))return;
  const run=Decisions.create(structuredClone(Decisions.model(doc)),performance.now());
  const stage=document.createElement('section');
  stage.id='drawing-presentation';
  stage.innerHTML=`<header><strong>${esc(doc.title)}</strong><button class="btn" data-return>${EDIT?'Back to edit':'Close'}</button></header><div></div>`;
  document.body.append(stage);
  const change=()=>{run.tick(performance.now());board.paint()};
  const first=doc.logicScenarios?.find(s=>s.id&&s.id===doc.logicDefaultScenario);
  if(first)loadScenario(run,first);
  const board=decisionView(stage.lastElementChild,run,{change,drawing:liveDrawing(run),save:EDIT?(item,index)=>{
    mutate(()=>{
      const list=doc.logicScenarios??=[];
      if(index<0)list.push(item);else list[index]=item;
    });
    run.graph.scenarios=structuredClone(doc.logicScenarios);
  }:null});
  const timer=setInterval(change,100);
  function leave(){
    clearInterval(timer);board.dispose();stage.remove();
    document.removeEventListener('keydown',key,true);appEl.inert=false;
    $('#blocks-present').focus();
  }
  function key(e){
    if(e.key==='Escape'&&!e.target.closest('.threshold-editor')){e.stopPropagation();leave()}
  }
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

// Phones: properties open in a bottom sheet from the selection bar or the long-press menu.
function openProperties(){
  appEl.classList.remove('no-right');showPanel('right');insp.parentElement.scrollTop=0;
  if(!Phone.on)return;
  const id=[...view.sel][0], el=id&&document.querySelector('#canvas [data-node="'+CSS.escape(id)+'"]');
  if(!el)return;
  // Keep the selected box in view above the sheet.
  requestAnimationFrame(()=>{
    const r=el.getBoundingClientRect(), bottom=innerHeight-$('#right').offsetHeight-12, top=130;
    let dy=r.bottom>bottom?bottom-r.bottom:0;
    if(r.top+dy<top)dy=top-r.top;
    if(dy){view.ty+=dy;applyTransform()}
  });
}
function phoneSelection(){
  if(!EDIT||!Phone.on){Phone.select(null);return}
  const ids=[...view.sel], n=ids.length===1&&byId(ids[0]), e=ids.length===1&&edgeById(ids[0]);
  Phone.title(n?n.name:e?'Connection':ids.length?ids.length+' selected':'Drawing');
  if(!ids.length||(!n&&!e&&!ids.some(byId))){Phone.select(null);return}
  const actions=[{label:'Properties',primary:true,fn:openProperties}];
  if(ids.some(byId))actions.push({label:'Duplicate',fn:duplicateSel});
  actions.push({label:'Delete',danger:true,fn:deleteSel});
  Phone.select({title:n?n.name:e?'Connection':ids.length+' selected',actions});
}
Phone.init({panel:$('#right'),open:openProperties,close:hidePanelsSm,refresh:()=>render()});
// Android back: leave presentations and transient views, then the app.
backLayers.push(
  ()=>{const b=document.querySelector('#drawing-presentation [data-return]');if(b){b.click();return true}},
  ()=>{if($('#jump-box')&&!$('#jump-box').hidden){closeJumpPalette();return true}},
  ()=>{if(view.eventPlay){stopEvent();return true}},
  ()=>{if(view.exploded){collapseExplode();return true}},
  ()=>{if(view.drillId){drillUp();return true}},
  ()=>{if(appEl.classList.contains('show-left')||appEl.classList.contains('show-right')){appEl.classList.remove('show-left','show-right');return true}}
);
