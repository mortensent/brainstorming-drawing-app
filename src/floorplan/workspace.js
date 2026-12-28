let room,selected,mode='move',historyStack=[],redoStack=[],drag=null,measure=[],zoom=1,center,hidden=new Set();
const current=()=>room.items.find(i=>i.id===selected);
function remember(){historyStack.push(JSON.stringify(room));if(historyStack.length>80)historyStack.shift();redoStack.length=0}
function refreshHandle(){
 if(!room)return;
 if($('rotateHandle')||$('wallHandles')||$('wallTool')||$('shapeTool'))draw(checks().concat(room.cells?floorConflicts():[]));
 if(typeof shellReady==='function'&&shellReady()){planDistances();UI.placeBar()}
}
new ResizeObserver(refreshHandle).observe(svg);
function fit(){zoom=1;center=[room.w/2,room.h/2];view()}
function view(){
 const scale=Math.max(room.w/8000,room.h/5500);
 let mx=850*scale,my=750*scale;
 for(const d of room.items)if(d.type==='Door'&&d.reverseSwing){
  const b=extent(swingBounds(d));
  mx=Math.max(mx,150-b.x,b.x+b.w-room.w+150);
  my=Math.max(my,150-b.y,b.y+b.h-room.h+150);
 }
 // Room to draw outwards and to read the dimensions.
 if(mode==='shape'){mx*=2.2;my*=2.2}
 const w=(room.w+2*mx)/zoom,h=(room.h+2*my)/zoom;
 svg.setAttribute('viewBox',[center[0]-w/2,center[1]-h/2,w,h].join(' '));
 $('fit').textContent=zoom===1?'Fit':Math.round(100*zoom)+'%';
 refreshHandle();
}
function setMode(m){
 if(m!=='moveDoor')movingDoor=null;
 if(m==='wall')selected=partition=null;else{endChain();wallLast=null}
 const turned=(mode==='shape')!==(m==='shape');
 mode=m;measure=[];if(m==='shape')selected=activeRoom=partition=null;
 document.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('active',b.dataset.mode===m));
 svg.classList.toggle('placing',['measure','place','wall','splitX','splitY','moveDoor'].includes(m));svg.classList.toggle('shaping',m==='shape');
 if(turned)zoom===1?fit():view();
 render();
}
function point(e){
 const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
 return [p.x,p.y];
}
const snap=n=>Math.round(n/+$('snap').value)*+$('snap').value;
const service=i=>!!services[i.type];
const layer=i=>service(i)?i.type:i.type==='Walkway'?'Walkways':'Layout';
const visible=i=>!hidden.has(layer(i));
const solid=i=>!service(i)&&!['Walkway','Door','Window'].includes(i.type);
