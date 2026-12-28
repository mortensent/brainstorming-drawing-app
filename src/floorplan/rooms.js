// Rooms are connected groups of rectangles. Matching edges form one shared partition.
let activeRoom=null, partition=null, edges=[],movingDoor=null,roomPicked=false;
// After undo or redo: the room that was picked stays picked if it is still there.
function keepRoom(){if(!room.cells?.some(c=>c.id===activeRoom)){activeRoom=room.cells?.[0]?.id;roomPicked=false}}
const colours=['#cce9f4','#fbe6c8','#c9eee3','#e4dff9','#fae1da','#deedc7'];
const zones=()=>Object.keys(room.names||{}).map(Number);
const parts=id=>room.cells.filter(c=>c.id===id);
const area=id=>parts(id).reduce((a,c)=>a+c.w*c.h,0)/1e6;
function atRoom(x,y){
 return room.cells?.find(c=>x>=c.x&&x<=c.x+c.w&&y>=c.y&&y<=c.y+c.h)?.id;
}
const objectRoom=i=>atRoom(...pivot(i));
const lengthKey=axis=>axis==='x'?'w':'h';
const across=axis=>axis==='x'?'y':'x';
const endOf=(c,axis)=>c[axis]+c[lengthKey(axis)];
function neighbours(cells){
 const result=[];
 for(const a of cells)for(const b of cells)for(const axis of ['x','y']){
  if(endOf(a,axis)!==b[axis])continue;
  const cross=across(axis),lo=Math.max(a[cross],b[cross]),hi=Math.min(endOf(a,cross),endOf(b,cross));
  if(lo<hi)result.push({a,b,axis,pos:b[axis],lo,hi});
 }
 return result;
}
function partitions(cells=room.cells){
 const result=[];
 for(const e of neighbours(cells).filter(e=>e.a.id!==e.b.id).sort((a,b)=>a.lo-b.lo)){
  const prior=result.find(p=>p.axis===e.axis&&p.pos===e.pos&&p.a.id===e.a.id&&p.b.id===e.b.id&&p.hi===e.lo);
  if(prior)prior.hi=e.hi;else result.push(e);
 }
 return result;
}
const belongs=(o,e)=>o.axis===e.axis&&o.pos===e.pos&&o.start>=e.lo&&o.start+o.width<=e.hi;
const openings=e=>room.openings.filter(o=>belongs(o,e)).sort((a,b)=>a.start-b.start);
function wallSegments(e){
 let from=e.lo;const spans=[];
 for(const o of openings(e)){spans.push([from,o.start]);from=o.start+o.width}
 spans.push([from,e.hi]);return spans.filter(([a,b])=>a<b);
}
function roomDrawing(){
 let out='';
 for(const c of room.cells){
  out+='<rect data-room="'+c.id+'" x="'+c.x+'" y="'+c.y+'" width="'+c.w+'" height="'+c.h+'" fill="'+colours[(c.id-1)%colours.length]+'" opacity="'+(activeRoom===c.id?.76:.35)+'"/>';
 }
 for(const id of zones()){
  const c=parts(id).sort((a,b)=>b.w*b.h-a.w*a.h)[0];
  const name=room.names[id],size=Math.min(240,c.w*1.48/Math.max(6,name.length),c.h/4);
  const width=Math.max(6,name.length)*size*.62;
  const obstacles=room.items.filter(visible).map(i=>i.type==='Door'?swingBounds(i):i).concat(room.openings.map(swingBounds));
  const candidates=[];
  for(const fy of [.5,.35,.65,.22,.78])for(const fx of [.5,.35,.65,.22,.78]){
   const x=c.x+c.w*fx,y=c.y+c.h*fy;
   const box={x:x-width/2,y:y-size*1.3,w:width,h:size*2.6};
   if(box.x<c.x||box.y<c.y||box.x+box.w>c.x+c.w||box.y+box.h>c.y+c.h)continue;
   if(!obstacles.some(a=>intersects(a,box)))candidates.push({x,y,d:Math.hypot(fx-.5,fy-.5)});
  }
  if(!candidates.length)continue;
  const {x,y}=candidates.sort((a,b)=>a.d-b.d)[0];
  out+=label(x,y-size*.5,name,size,activeRoom===id?'#00665a':'#324c62')+label(x,y+size*.65,area(id).toFixed(1)+' m²',size*.8,'#52687a');
 }
 return out;
}
function wallDrawing(){
 let out='';
 edges.forEach((e,index)=>{
  const vertical=e.axis==='x',colour=partition===index?'#078a7b':'#344f60';
  const path=(a,b,c,w)=>vertical?line(e.pos,a,e.pos,b,c,w):line(a,e.pos,b,e.pos,c,w);
  out+='<g data-wall="'+index+'" style="cursor:'+(vertical?'ew':'ns')+'-resize">';
  out+=path(e.lo,e.hi,'transparent',260);
  for(const [from,to] of wallSegments(e))out+=path(from,to,colour,125);
  for(const o of openings(e)){
   const moving=drag?.opening===o||movingDoor===o;
   out+='<g data-opening="'+room.openings.indexOf(o)+'" class="'+(moving?'movingDoor':'')+'"><title>Drag along the wall to move this doorway</title>'+
    doorGraphic(o,moving?'#087e74':colour)+'</g>';
  }
  out+='</g>';
 });
 return out;
}
function floorConflicts(){
 const issues=[];
 for(const e of edges){
  for(const a of room.items.filter(i=>solid(i)&&!isWall(i)||i.type==='Walkway')){
   if(wallSegments(e).some(([lo,hi])=>intersects(a,e.axis==='x'?
     {x:e.pos-62.5,y:lo,w:125,h:hi-lo}:{x:lo,y:e.pos-62.5,w:hi-lo,h:125})))
    issues.push([a,a,a.name+' crosses the wall between '+room.names[e.a.id]+' and '+room.names[e.b.id]]);
  }
  for(const o of openings(e)){
   const warning=trackWarning(o,e);
   if(warning)issues.push([o,o,warning]);
   for(const a of solids())if(blocksDoor(o,a))
    issues.push([a,a,a.name+(o.kind==='sliding'?' blocks the sliding panel':o.kind==='garage'?' blocks the garage threshold':' obstructs a doorway')]);
  }
 }
 return issues;
}
function selectRoom(id){
 activeRoom=id;partition=selected=null;setMode('move');
}
function floorInput(key,title,value,min=0){
 return '<label>'+title+'<input type="number" data-floor="'+key+'" min="'+min+'" value="'+value+'"></label>';
}
function floorInspector(panel){
 const e=edges[partition];
 if(e){
  const names=esc(room.names[e.a.id])+' / '+esc(room.names[e.b.id]);
  panel.innerHTML='<h3>Shared wall · '+metres(e.hi-e.lo)+'</h3><h2>'+names+'</h2><div class="fields">'+floorInput('position',e.axis==='x'?'From left · mm':'From top · mm',e.pos)+'</div>'+
   '<p>Drag the partition or type a position. Aligned sections move together.</p>'+
   openings(e).map((o,i)=>openingControls(o,i,e)).join('')+
   '<div class="row"><button data-floor-action="door">Add doorway</button><button data-floor-action="double">Add double doors</button></div><div class="row"><button data-floor-action="sliding">Sliding door</button><button data-floor-action="garage">Garage door</button></div><div class="row"><button data-floor-action="merge">Merge rooms</button></div>';
  return;
 }
 const contents=room.items.filter(i=>objectRoom(i)===activeRoom);
 const cells=parts(activeRoom);
 panel.innerHTML='<h3>Selected room · '+area(activeRoom).toFixed(2)+' m²</h3><div class="fields"><label class="wide">Room name<input data-floor="name" maxlength="36" value="'+esc(room.names[activeRoom])+'"></label></div>'+
 '<p>'+cells.map(c=>metres(c.w)+' × '+metres(c.h)).join(' + ')+'</p>'+
 '<div class="row"><button data-mode="splitX">Split ↔</button><button data-mode="splitY">Split ↕</button></div>'+
 '<p>Select a shared wall to move it, add a doorway or merge rooms.</p><h3>Connections</h3>'+
 (contents.filter(service).map(i=>'<button class="point" data-issue="'+i.id+'">'+badge(i.type)+' '+esc(i.name)+' · '+i.height+' mm high</button>').join('')||'<p>No connection points</p>');
}
function floorMessage(msg){render();$('status').textContent=msg}
function splitSpace(axis,pos){
 const candidates=parts(activeRoom),newId=Math.max(...zones())+1, cells=[];
 for(const c of candidates){
  if(pos<=c[axis]||pos>=endOf(c,axis)){cells.push({...c,id:c[axis]>=pos?newId:activeRoom});continue}
  if(Math.min(pos-c[axis],endOf(c,axis)-pos)<300)return floorMessage('Leave at least 300 mm on both sides of the split.');
  cells.push({...c,[lengthKey(axis)]:pos-c[axis]},{...c,[axis]:pos,[lengthKey(axis)]:endOf(c,axis)-pos,id:newId});
 }
 for(const id of [activeRoom,newId]){
  const group=cells.filter(c=>c.id===id);
  if(!group.length)return floorMessage('Click inside the selected room.');
  const connected=new Set([group[0]]),pairs=neighbours(group);
  for(const c of connected)for(const {a,b} of pairs)if(a===c||b===c)connected.add(a===c?b:a);
  if(connected.size!==group.length)return floorMessage('This split would leave disconnected spaces. Try a different position.');
 }
 const prior=room.cells;
 const updated=prior.filter(c=>c.id!==activeRoom).concat(cells);
 const walls=partitions(updated);
 if(room.openings.some(o=>!walls.some(e=>belongs(o,e))))return floorMessage('Move the doorway away from this split first.');
 remember();room.cells=updated;
 room.names[newId]='Room '+newId;selectRoom(newId);save();
}
function shiftWall(e,value){
 const axis=e.axis,delta=value-e.pos,dim=lengthKey(axis),cross=across(axis);
 if(!delta)return false;
 const run=room.shape?wallRun(e):edges.filter(w=>w.axis===axis&&w.pos===e.pos),moves=o=>run.some(w=>belongs(o,w));
 const before=room.cells.filter(c=>endOf(c,axis)===e.pos),after=room.cells.filter(c=>c[axis]===e.pos);
 if(!room.shape&&(before.some(c=>c[dim]+delta<300)||after.some(c=>c[dim]-delta<300)))return false;
 // Preserve door offsets on a moving wall, and keep perpendicular openings clear of junctions.
 for(const o of room.openings)if(o.axis===cross){
  const wall=edges.find(w=>belongs(o,w));
  if(wall&&((wall.lo===e.pos&&value>o.start)||(wall.hi===e.pos&&value<o.start+o.width)))return false;
 }
 // Validate the resulting junctions before applying a drag across another partition.
 const trial=room.shape?cellsAfterShift(run,value):room.cells.map(c=>before.includes(c)?{...c,[dim]:c[dim]+delta}:after.includes(c)?{...c,[axis]:value,[dim]:c[dim]-delta}:c);
 if(!trial)return false;
 const next=partitions(trial);
 if(room.openings.some(o=>!next.some(w=>belongs(moves(o)?{...o,pos:value}:o,w))))return false;
 // Drawn walls that end on this one stretch with it.
 const ends=new Map(),items=copyItems(),n=axis==='x'?0:1;
 for(const l of wallsOf(items))for(const k of ['a','b'])if(Math.abs(l[k][n]-e.pos)<1&&run.some(w=>l[k][1-n]>=w.lo&&l[k][1-n]<=w.hi)){
  const p=[...l[k]];p[n]=value;ends.set(l.id,{...(ends.get(l.id)||{a:l.a,b:l.b}),[k]:p});
 }
 if(ends.size&&wallChanges(items,ends).error)return false;
 if(!drag?.moved)remember();
 if(drag)drag.moved=true;
 if(ends.size)applyWalls(items,ends);
 for(const o of room.openings.filter(moves))o.pos=value;
 if(room.shape)room.cells=trial;
 else{for(const c of before)c[dim]+=delta;for(const c of after){c[axis]=value;c[dim]-=delta}}
 for(const i of room.items)if(service(i)&&i[axis]===e.pos&&run.some(w=>i[cross]>=w.lo&&i[cross]<=w.hi))i[axis]=value;
 partition=partitions().findIndex(w=>w.axis===axis&&(room.shape?w.pos===value&&w.a.id===e.a.id&&w.b.id===e.b.id:w.a===e.a&&w.b===e.b));
 if(partition<0)partition=null;
 return true;
}
function editFloor(input){
 const k=input.dataset.floor,e=edges[partition];
 if(k==='name'){
  const name=input.value.trim();if(name){remember();room.names[activeRoom]=name}
 }else{
  const value=Math.round(input.valueAsNumber);
  if(!Number.isFinite(value)||value<+input.min)return render();
  if(k==='position'){
   if(!shiftWall(e,value))return floorMessage('Keep at least 300 mm on each side and leave all doorways clear.');
  }else{
   const [key,index]=k.split('-'),o=openings(e)[index];
   const start=key==='offset'?e.lo+value:o.start,width=key==='width'?value:o.width;
   if(start+width>e.hi||openings(e).some(a=>a!==o&&start<a.start+a.width&&start+width>a.start))return floorMessage('Doorways must fit on the wall without overlapping.');
   remember();Object.assign(o,{start,width});
  }
 }
 commit();
}
function floorAction(b){
 if(mode==='moveDoor')setMode('move');
 const e=edges[partition],k=b.dataset.floorAction;
 if(b.dataset.mode){setMode(b.dataset.mode);return}
 if(!e)return;
 if(b.dataset.moveDoor!==undefined){
  movingDoor=openings(e)[b.dataset.moveDoor];
  setMode('moveDoor');svg.focus({preventScroll:true});return;
 }
 if(k==='merge'){
  remember();
  const removed=e.b.id;
  for(const c of parts(e.b.id))c.id=e.a.id;
  delete room.names[removed];
  const remaining=partitions();
  room.openings=room.openings.filter(o=>remaining.some(w=>belongs(o,w)));
  selectRoom(e.a.id);
 }else if(Object.hasOwn(doorTypes,k)){
  const type=doorTypes[k],width=types[type][0];
  const spans=wallSegments(e);
  const span=(k==='sliding'&&spans.find(([a,b])=>b-a>=width*2))||spans.find(([a,b])=>b-a>=width);
  if(!span)return floorMessage('No uninterrupted '+width+' mm section available. You can also convert a narrower doorway.');
  const occupied=k==='sliding'?Math.min(span[1]-span[0],2*width):width;
  remember();room.openings.push({axis:e.axis,pos:e.pos,start:Math.round((span[0]+span[1]-occupied)/2),width,...doorSpec(type)});
 }else if(b.dataset.closeDoor!==undefined){
  remember();room.openings.splice(room.openings.indexOf(openings(e)[b.dataset.closeDoor]),1);
 }else return;
 commit();
}
