// The outside shape of the floor: a main box, and boxes joined to its faces. A joined box is
// stored by its face, offset, width and depth, so each dimension moves one thing. A plain
// rectangle has no `shape`; room.w and room.h are always the overall size.
let chosenBox=null,shapeDraft=null;
const SMALLEST=300,sideAxis=side=>side==='top'||side==='bottom'?'x':'y';
const shapeOf=(r=room)=>r.shape||[{id:1,w:r.w,h:r.h}];
class ShapeError extends Error{}
const refuse=m=>{throw new ShapeError(m)};
const overlap=(a,b)=>{
 const x=Math.max(a.x,b.x),y=Math.max(a.y,b.y),w=Math.min(a.x+a.w,b.x+b.w)-x,h=Math.min(a.y+a.h,b.y+b.h)-y;
 return w>0&&h>0?{x,y,w,h}:null;
};
// Where each box lies when the main box starts at (x, y).
function placeBoxes(shape,x=0,y=0){
 const out=[];
 for(const s of shape){
  if(s.on===undefined){out.push({id:s.id,x,y,w:s.w,h:s.h});continue}
  const p=out.find(b=>b.id===s.on),r={id:s.id,on:s.on,side:s.side,w:s.w,h:s.h};
  if(sideAxis(s.side)==='x'){r.x=p.x+s.offset;r.y=s.side==='top'?p.y-s.h:p.y+p.h}
  else{r.y=p.y+s.offset;r.x=s.side==='left'?p.x-s.w:p.x+p.w}
  out.push(r);
 }
 return out;
}
const lowest=boxes=>[Math.min(...boxes.map(b=>b.x)),Math.min(...boxes.map(b=>b.y))];
function checkBoxes(boxes){
 for(const b of boxes){
  if(!(b.w>=SMALLEST&&b.h>=SMALLEST))refuse('Each part of the floor must be at least '+SMALLEST+' mm wide and deep.');
  if(b.w>50000||b.h>50000)refuse('Each part of the floor can be up to 50 m.');
  if(b.on!==undefined&&jointOf(boxes,b).length<100)refuse('The added part has to stay joined to its wall.');
  if(boxes.some(o=>o!==b&&overlap(o,b)))refuse('That would overlap another part of the floor.');
 }
 return boxes;
}
// The stretch of wall two boxes share.
function jointOf(boxes,b){
 const p=boxes.find(o=>o.id===b.on),axis=sideAxis(b.side),lo=Math.max(p[axis],b[axis]),hi=Math.min(endOf(p,axis),endOf(b,axis));
 const pos=b.side==='top'?p.y:b.side==='bottom'?p.y+p.h:b.side==='left'?p.x:p.x+p.w;
 return {axis:axis==='x'?'y':'x',pos,lo,hi,length:hi-lo,a:axis==='x'?[lo,pos]:[pos,lo],b:axis==='x'?[hi,pos]:[pos,hi]};
}

// ---- what the shape means for everything else on the floor
let outlineKey='',outlineNow=null;
function outline(){
 const key=JSON.stringify([room.w,room.h,room.shape]);
 if(key===outlineKey)return outlineNow;
 const raw=placeBoxes(shapeOf()),[mx,my]=lowest(raw),boxes=raw.map(b=>({...b,x:b.x-mx,y:b.y-my}));
 const cuts=axis=>[...new Set(boxes.flatMap(b=>[b[axis],endOf(b,axis)]))].sort((a,b)=>a-b),xs=cuts('x'),ys=cuts('y');
 const filled=(i,j)=>i>=0&&j>=0&&i<xs.length-1&&j<ys.length-1&&boxes.some(b=>xs[i]>=b.x&&xs[i+1]<=b.x+b.w&&ys[j]>=b.y&&ys[j+1]<=b.y+b.h);
 const voids=[],lines=[];
 for(let j=0;j<ys.length-1;j++)for(let i=0;i<xs.length-1;i++)if(!filled(i,j))voids.push({x:xs[i],y:ys[j],w:xs[i+1]-xs[i],h:ys[j+1]-ys[j]});
 const trace=(count,along,pos,at,point,normal)=>{
  for(let k=0;k<pos.length;k++){
   let run=null;
   for(let m=0;m<count;m++){
    const before=at(k-1,m),after=at(k,m),n=before===after?0:after?1:-1;
    if(run&&run.n===n)run.hi=along[m+1];
    else{if(run)lines.push(run);run=n?{n,lo:along[m],hi:along[m+1],pos:pos[k],point,normal}:null}
   }
   if(run)lines.push(run);
  }
 };
 trace(xs.length-1,xs,ys,(k,m)=>filled(m,k),(s,p)=>[s,p],n=>[0,n]);
 trace(ys.length-1,ys,xs,(k,m)=>filled(k,m),(s,p)=>[p,s],n=>[n,0]);
 const walls=lines.map(l=>segment(l.point(l.lo,l.pos),l.point(l.hi,l.pos),125,{edge:true,n:l.normal(l.n)}));
 outlineKey=key;return outlineNow={boxes,voids,walls};
}
const floorBoxes=()=>outline().boxes;
const floorVoids=()=>room.shape?outline().voids:[];
const floorArea=()=>floorBoxes().reduce((a,b)=>a+b.w*b.h,0)/1e6;
const inRoom=([x,y],slack=.01)=>floorBoxes().some(b=>x>=b.x-slack&&y>=b.y-slack&&x<=b.x+b.w+slack&&y<=b.y+b.h+slack);
const overVoid=b=>floorVoids().some(v=>intersects(v,{x:b.x+.5,y:b.y+.5,w:Math.max(0,b.w-1),h:Math.max(0,b.h-1)}));
// How far along a line each side of a box is crossed.
function crossings(a,d){
 return floorBoxes().flatMap(b=>[[0,b.x],[0,b.x+b.w],[1,b.y],[1,b.y+b.h]].filter(([k])=>Math.abs(d[k])>1e-9).map(([k,at])=>(at-a[k])/d[k]));
}
function lineInRoom(a,b,slack=.01){
 if(!inRoom(a,slack)||!inRoom(b,slack))return false;
 if(!room.shape)return true;
 const d=sub2(b,a),ts=[0,...crossings(a,d).filter(t=>t>0&&t<1),1].sort((p,q)=>p-q);
 return ts.slice(1).every((t,k)=>inRoom(add2(a,d,(t+ts[k])/2),slack));
}
// The furthest point towards `to` that can be reached without leaving the floor.
function lastInside(from,to){
 if(lineInRoom(from,to))return to;
 const d=sub2(to,from);
 for(const t of crossings(from,d).filter(t=>t>=0&&t<1).sort((a,b)=>b-a)){const p=add2(from,d,t);if(lineInRoom(from,p))return p}
 return from;
}
function nearestInside(p){
 if(inRoom(p))return p;
 return floorBoxes().map(b=>[clamp(p[0],b.x,b.x+b.w),clamp(p[1],b.y,b.y+b.h)]).sort((a,b)=>gap2(a,p)-gap2(b,p))[0];
}
function onFloor(i){
 if(isWall(i)){const l=wallLine(i);return lineInRoom(l.a,l.b,1)}
 if(isOpening(i)){const c=openCentre(i),u=openAlong(i),half=openWidth(i)/2-1;return lineInRoom(add2(c,u,-half),add2(c,u,half),1)}
 if(!i.w&&!i.h)return inRoom([i.x,i.y],1);
 const b=extent(i);
 return b.x>=-1&&b.y>=-1&&b.x+b.w<=room.w+1&&b.y+b.h<=room.h+1&&!floorVoids().some(v=>intersects(v,{...i,...centredSize(i,-1)}));
}
function centredSize(i,by){return {x:i.x-by/2,y:i.y-by/2,w:Math.max(0,i.w+by),h:Math.max(0,i.h+by)}}
// Move a part the shortest way off the space outside the walls.
function keepOnFloor(i,hw,hh){
 const flat=i.type==='Window'&&!tilt(i),fits=()=>{
  const [x,y]=pivot(i);
  return flat||!i.w&&!i.h?lineInRoom([x-hw,y-hh],[x+hw,y+hh]):!floorVoids().some(v=>intersects(v,i));
 };
 if(fits())return true;
 const from=pivot(i),tries=(k,half,max,far)=>[from[k],...floorVoids().flatMap(v=>k?[v.y-half,v.y+v.h+half]:[v.x-half,v.x+v.w+half])].filter(n=>n>=half-1e-6&&n<=far-half+1e-6);
 const spots=tries(0,hw,0,room.w).flatMap(x=>tries(1,hh,0,room.h).map(y=>[x,y])).sort((a,b)=>gap2(a,from)-gap2(b,from));
 for(const s of spots){centreOn(i,s);if(fits())return true}
 centreOn(i,from);return false;
}

// ---- rooms are kept as boxes too, so they can be cut and joined
function carve(cells,r){
 return cells.flatMap(c=>{
  const o=overlap(c,r);if(!o)return [c];
  return [{x:c.x,y:c.y,w:c.w,h:o.y-c.y},{x:c.x,y:o.y+o.h,w:c.w,h:c.y+c.h-o.y-o.h},{x:c.x,y:o.y,w:o.x-c.x,h:o.h},{x:o.x+o.w,y:o.y,w:c.x+c.w-o.x-o.w,h:o.h}].filter(p=>p.w>0&&p.h>0).map(p=>({...p,id:c.id}));
 });
}
function tidyCells(cells){
 cells=cells.map(c=>({...c}));
 for(let again=true;again;){
  again=false;
  for(const {a,b,axis} of neighbours(cells)){
   const cross=across(axis);
   if(a.id!==b.id||a[cross]!==b[cross]||endOf(a,cross)!==endOf(b,cross))continue;
   a[lengthKey(axis)]+=b[lengthKey(axis)];cells.splice(cells.indexOf(b),1);again=true;break;
  }
 }
 return cells;
}
function groups(cells){
 const pairs=neighbours(cells),left=new Set(cells),out=[];
 while(left.size){
  const group=new Set([left.values().next().value]);
  for(const c of group)for(const {a,b} of pairs)if(a===c)group.add(b);else if(b===c)group.add(a);
  for(const c of group)left.delete(c);
  out.push([...group]);
 }
 return out;
}
// The room that shares the most wall with these cells.
function besideMost(cells,group){
 const shared=new Map(),own=new Set(group),id=group[0].id;
 for(const {a,b,lo,hi} of neighbours(cells))if(own.has(a)!==own.has(b)){const o=own.has(a)?b:a;if(o.id!==id)shared.set(o.id,(shared.get(o.id)||0)+hi-lo)}
 return [...shared].sort((a,b)=>b[1]-a[1])[0]?.[0];
}
// A shared wall moves by handing the strip it passes over from one room to the other.
function wallRun(e){
 const run=new Set([e]);
 for(const r of run)for(const o of edges)if(o.axis===e.axis&&o.pos===e.pos&&(o.lo===r.hi||o.hi===r.lo))run.add(o);
 return [...run];
}
function cellsAfterShift(run,value){
 const {axis,pos}=run[0],cross=across(axis),forward=value>pos;let cells=room.cells;
 for(const {a,b,lo,hi} of run){
  const strip=(from,to,id)=>({id,[axis]:Math.min(from,to),[lengthKey(axis)]:Math.abs(to-from),[cross]:lo,[lengthKey(cross)]:hi-lo});
  const giver=forward?b.id:a.id,need=strip(pos,value+(forward?SMALLEST:-SMALLEST),giver);
  const had=parts(giver).reduce((n,c)=>{const o=overlap(c,need);return n+(o?o.w*o.h:0)},0);
  if(Math.abs(had-need.w*need.h)>1)return null;
  const s=strip(pos,value,forward?a.id:b.id);
  cells=carve(cells,s).concat(s);
 }
 return tidyCells(cells);
}

// ---- changing the shape. Everything fixed to a wall goes with it, and what stands in a
// joined box moves with the box. `at` is where the main box starts, seen from the old plan.
function reshape(next,{at,add=null,drop=[]}={}){
 const base=room;
 try{
  const old=floorBoxes(),raw=checkBoxes(placeBoxes(next,...(at||[old[0].x,old[0].y])));
  const moves=old.filter(b=>!drop.includes(b.id)).map(b=>{
   const n=raw.find(o=>o.id===b.id),shift=(k,far)=>{const l=n[k]-b[k],r=endOf(n,k)-endOf(b,k);return {l,r,mid:l===r?l:!l||!r?0:b.side===far?r:l}};
   return {b,x:shift('x','left'),y:shift('y','top')};
  });
  const by=(v,b,s,k)=>Math.abs(v-b[k])<=1?s.l:Math.abs(v-endOf(b,k))<=1?s.r:s.mid;
  const within=(b,[x,y],d=1)=>x>=b.x-d&&x<=b.x+b.w+d&&y>=b.y-d&&y<=b.y+b.h+d;
  const moved=p=>{
   const m=[...moves].reverse().find(({b})=>within(b,p)&&!within(b,p,-1.001))||moves.find(({b})=>within(b,p));
   return m?[by(p[0],m.b,m.x,'x'),by(p[1],m.b,m.y,'y')]:[0,0];
  };
  const carried=p=>{const m=moves.find(({b})=>within(b,p,0));return m?[m.x.mid,m.y.mid]:[0,0]};
  room=JSON.parse(JSON.stringify(base));
  const gone=old.filter(b=>drop.includes(b.id)),fixed=new Set(room.items.filter(i=>isOpening(i)&&lineUnder(i)).map(i=>i.id));
  if(gone.length){
   // What stands in a removed box goes too. Doors in the wall it was joined to stay.
   const kept=(b,p)=>{const j=jointOf(old,b);return Math.abs((j.axis==='x'?p[0]:p[1])-j.pos)<=1};
   room.items=room.items.filter(i=>!gone.some(b=>{
    if(isWall(i)){const l=wallLine(i);return within(b,l.a)&&within(b,l.b)}
    const p=isOpening(i)?openCentre(i):pivot(i);return within(b,p)&&!kept(b,p);
   }));
  }
  const items=copyItems(),ends=new Map();
  for(const l of wallsOf(items)){const [a,b]=[l.a,l.b].map(p=>add2(p,moved(p)));if(gap2(a,l.a)>1e-6||gap2(b,l.b)>1e-6)ends.set(l.id,{a,b})}
  const {out,error}=wallChanges(items,ends,true);if(error)refuse(error);
  const placed=new Map(out),held=new Set(items.filter(i=>isOpening(i)&&wallUnder(i,items)).map(i=>i.id));
  for(const i of room.items){
   if(placed.has(i.id))Object.assign(i,placed.get(i.id));
   if(isWall(i)||held.has(i.id))continue;
   const d=isOpening(i)?moved(openCentre(i)):service(i)?moved([i.x,i.y]):carried(pivot(i));
   i.x+=d[0];i.y+=d[1];
  }
  // Start again from the top left corner of the new shape.
  const [mx,my]=lowest(raw),shift=[-mx,-my],boxes=raw.map(b=>({...b,x:b.x-mx,y:b.y-my}));
  for(const i of room.items){i.x-=mx;i.y-=my}
  room.w=Math.max(...boxes.map(b=>b.x+b.w));room.h=Math.max(...boxes.map(b=>b.y+b.h));
  if(next.length>1)room.shape=next;else delete room.shape;
  // A box drawn over a door keeps the wall the door is in.
  let lost=room.items.filter(i=>fixed.has(i.id)&&!lineUnder(i)),own=false;
  if(lost.length&&add!==null){
   const joint=jointOf(boxes,boxes.find(b=>b.id===add)),l=segment(joint.a,joint.b,125);
   if(lost.every(i=>sitsIn(l,i))){
    if(room.cells){
     own=true;
     for(const d of lost)if(d.type==='Door'){room.openings.push(asDoorway(d,joint));room.items.splice(room.items.indexOf(d),1)}
    }else room.items.push(jointWall(joint));
    lost=[];
   }
  }
  if(drop.length)room.items=room.items.filter(i=>!lost.includes(i));
  else if(lost.length)refuse(lost[0].name+' would be left without a wall. Move or remove it first.');
  if(room.cells)reshapeRooms({moves,boxes,shift,add,own,moved,dropping:!!drop.length,before:base.openings.length});
  return {shift};
 }catch(e){
  room=base;if(!(e instanceof ShapeError))throw e;
  return {error:e.message};
 }
}
function reshapeRooms({moves,boxes,shift:[sx,sy],add,own,moved,dropping,before}){
 let cells=[];
 for(const {b,x,y} of moves)for(const c of room.cells){
  const o=overlap(c,b);if(!o)continue;
  const to=(v,s,k)=>v===b[k]?v+s.l:v===endOf(b,k)?v+s.r:v+s.mid;
  const l=to(o.x,x,'x'),r=to(o.x+o.w,x,'x'),t=to(o.y,y,'y'),u=to(o.y+o.h,y,'y');
  if(r-l<Math.min(o.w,SMALLEST)||u-t<Math.min(o.h,SMALLEST))refuse('Leave at least '+SMALLEST+' mm for '+room.names[c.id]+'.');
  cells.push({id:c.id,x:l+sx,y:t+sy,w:r-l,h:u-t});
 }
 if(add!==null){
  const {x,y,w,h}=boxes.find(b=>b.id===add),id=Math.max(...zones())+1,cell={id,x,y,w,h};
  cells.push(cell);
  if(own)room.names[id]='Room '+id;else cell.id=besideMost(cells,[cell]);
 }
 // A box that slid away from its room joins the one it reached.
 for(const id of new Set(cells.map(c=>c.id)))for(const group of groups(cells.filter(c=>c.id===id)).sort((a,b)=>b.reduce((n,c)=>n+c.w*c.h,0)-a.reduce((n,c)=>n+c.w*c.h,0)).slice(1)){
  const to=besideMost(cells,group);if(to===undefined)refuse('That would leave part of a room on its own.');
  for(const c of group)c.id=to;
 }
 room.cells=tidyCells(cells);
 for(const id of zones())if(!cells.some(c=>c.id===id))delete room.names[id];
 room.openings.forEach((o,k)=>{
  // Doorways made just now are already in their new place.
  if(k>=before)return;
  const mid=o.start+o.width/2,[dx,dy]=moved(o.axis==='x'?[o.pos,mid]:[mid,o.pos]);
  o.pos+=o.axis==='x'?dx+sx:dy+sy;o.start+=o.axis==='x'?dy+sy:dx+sx;
 });
 const walls=partitions(),fits=o=>walls.some(e=>belongs(o,e));
 if(dropping)room.openings=room.openings.filter(fits);
 else if(!room.openings.every(fits))refuse('A doorway is in the way. Move or close it first.');
}
const jointWall=j=>({...item('Wall',0,0),...wallShape(j.a,j.b,125)});
// The same door as an opening in a shared wall, hung and swinging as before.
function asDoorway(d,{axis,pos}){
 const c=openCentre(d),width=Math.round(openWidth(d)),was=doorFrame(d),o={axis,pos,start:Math.round(c[axis==='x'?1:0]-width/2),width,...doorSpec(doorTypes[doorStyle(d)])};
 if(d.travel)o.travel=d.travel;
 const off=v=>{const f=doorFrame({...o,...v});return Math.hypot(f.hx-was.hx,f.hy-was.hy)+width*Math.hypot(f.bx-was.bx,f.by-was.by)};
 return {...o,...[false,true].flatMap(reverseSwing=>[false,true].map(reverseHinge=>({reverseSwing,reverseHinge}))).sort((a,b)=>off(a)-off(b))[0]};
}

// ---- edits
const boxNow=()=>floorBoxes().find(b=>b.id===chosenBox)||floorBoxes()[0];
function applyShape(next,how){
 const was=JSON.stringify(room),{error,shift}=reshape(next,how);
 if(error){floorMessage(error);return false}
 historyStack.push(was);if(historyStack.length>80)historyStack.shift();redoStack.length=0;
 settleShape(shift);return true;
}
function settleShape([x,y]){
 if(!floorBoxes().some(b=>b.id===chosenBox))chosenBox=floorBoxes()[0].id;
 partition=null;keepRoom();
 if(zoom===1)fit();else{center=[center[0]+x,center[1]+y];view()}
 commit();
}
function setDimension(id,k,value){
 value=Math.round(value);
 const s=shapeOf().find(b=>b.id===id);
 if(!s||!Number.isFinite(value)||s[k]===value)return true;
 return applyShape(shapeOf().map(b=>b.id===id?{...b,[k]:value}:b));
}
function removeBox(id){
 const boxes=floorBoxes();if(id===boxes[0].id)return floorMessage('The main floor stays. Change its size instead.');
 const drop=[id];for(const b of boxes)if(drop.includes(b.on))drop.push(b.id);
 const had=room.items.length,parent=boxes.find(b=>b.id===id).on;
 if(!applyShape(shapeOf().filter(b=>!drop.includes(b.id)),{drop}))return;
 chosenBox=parent;const n=had-room.items.length;
 floorMessage(n?'Removed with '+n+(n===1?' item':' items')+' in it. Undo brings everything back.':'Removed.');
}
// Is the joined box closed off from the floor it is joined to?
function boxWall(b){
 if(room.cells){
  const inside=new Set(room.cells.filter(c=>overlap(c,b)).map(c=>c.id));
  return !room.cells.some(c=>inside.has(c.id)&&!(c.x>=b.x&&c.y>=b.y&&c.x+c.w<=b.x+b.w&&c.y+c.h<=b.y+b.h));
 }
 const j=jointOf(floorBoxes(),b);
 return room.items.find(i=>{if(!isWall(i))return false;const l=wallLine(i);return gap2(l.a,j.a)<=1&&gap2(l.b,j.b)<=1||gap2(l.a,j.b)<=1&&gap2(l.b,j.a)<=1})||false;
}
function toggleBoxWall(b){
 const wall=boxWall(b);
 if(!room.cells){
  remember();
  if(wall){const go=[wall,...inWall(wall)];room.items=room.items.filter(i=>!go.includes(i))}else room.items.push(jointWall(jointOf(floorBoxes(),b)));
  return commit();
 }
 let cells,name=null;const inside=c=>!!overlap(c,b);
 if(wall){
  const ids=new Set(room.cells.filter(inside).map(c=>c.id)),group=room.cells.filter(c=>ids.has(c.id)).map(c=>({...c,id:-1})),rest=room.cells.filter(c=>!ids.has(c.id));
  const to=besideMost([...rest,...group],group);
  cells=[...rest,...group.map(c=>({...c,id:to}))];
 }else{
  name=Math.max(...zones())+1;cells=carve(room.cells,b).concat({id:name,x:b.x,y:b.y,w:b.w,h:b.h});
  if(zones().some(id=>groups(cells.filter(c=>c.id===id)).length>1))return floorMessage('That would split another room in two.');
 }
 cells=tidyCells(cells);const walls=partitions(cells),fits=o=>walls.some(e=>belongs(o,e));
 if(!wall&&!room.openings.every(fits))return floorMessage('A doorway is in the way. Move or close it first.');
 remember();room.cells=cells;room.openings=room.openings.filter(fits);
 if(name)room.names[name]='Room '+name;
 for(const id of zones())if(!cells.some(c=>c.id===id))delete room.names[id];
 partition=null;keepRoom();commit();
}

// ---- drawing and dragging boxes
// Line up with the other boxes first, then with the snap step from `origin`.
function boxSnap(value,axis,origin,boxes,skip,e){
 const near=boxes.filter(b=>b.id!==skip).flatMap(b=>[b[axis],endOf(b,axis)]).map(v=>[Math.abs(v-value),v]).filter(([d])=>d<=reach(e,9,200)).sort((a,b)=>a[0]-b[0])[0];
 return near?near[1]:origin+snap(value-origin);
}
// The box someone means by dragging from p to q: whatever lies beyond the wall it touches.
function draftBox(p,q,boxes,e){
 const r={x:Math.min(p[0],q[0]),y:Math.min(p[1],q[1]),w:Math.abs(p[0]-q[0]),h:Math.abs(p[1]-q[1])},close=mmPerPixel()*34,found=[];
 for(const b of boxes)for(const side of ['top','bottom','left','right']){
  const axis=sideAxis(side),out=across(axis),low=side==='top'||side==='left',face=low?b[out]:endOf(b,out);
  if(low?endOf(r,out)<face-close:r[out]>face+close)continue;
  const far=boxSnap(low?r[out]:endOf(r,out),out,face,boxes,null,e),depth=Math.round(low?face-far:far-face);
  const lo=boxSnap(r[axis],axis,b[axis],boxes,null,e),hi=boxSnap(endOf(r,axis),axis,b[axis],boxes,null,e),size=Math.round(hi-lo);
  if(depth<SMALLEST||size<SMALLEST)continue;
  const s={on:b.id,side,offset:Math.round(lo-b[axis]),[lengthKey(axis)]:size,[lengthKey(out)]:depth};
  const box={[axis]:lo,[out]:low?face-depth:face,w:s.w,h:s.h};
  if(Math.min(hi,endOf(b,axis))-Math.max(lo,b[axis])<100||boxes.some(o=>overlap(o,box)))continue;
  found.push([size*depth,s]);
 }
 return found.sort((a,b)=>b[0]-a[0])[0]?.[1];
}
// One side of a box moved to `pos`. Boxes joined further along keep their place.
function sideMoved(id,side,pos){
 const boxes=floorBoxes(),b=boxes.find(o=>o.id===id),axis=across(sideAxis(side)),low=side==='left'||side==='top',size=lengthKey(axis);
 const by=Math.round(pos-(low?b[axis]:endOf(b,axis))),at=[boxes[0].x,boxes[0].y],along=b.on===undefined||sideAxis(b.side)===axis;
 const next=shapeOf().map(s=>{
  if(s.id===id){const n={...s,[size]:s[size]+(low?-by:by)};if(low&&along&&s.on!==undefined)n.offset+=by;return n}
  return low&&s.on===id&&sideAxis(s.side)===axis?{...s,offset:s.offset-by}:s;
 });
 if(low&&b.on===undefined)at[axis==='x'?0:1]+=by;
 return [next,{at}];
}
function shapeDown(e,p){
 if(e.target.closest('[data-dim]'))return;
 const grip=e.target.closest('[data-grip]')?.dataset.grip,hit=e.target.closest('[data-box]');
 const id=grip?chosenBox:hit?+hit.dataset.box:null;
 drag={id:e.pointerId,shape:grip?'side':id&&id!==floorBoxes()[0].id?'slide':'draw',box:id,side:grip,base:room,from:p,shift:[0,0],sx:e.clientX,sy:e.clientY,
  frame:svg.getAttribute('viewBox').split(' ').map(Number),chosen:chosenBox};
 svg.setPointerCapture(e.pointerId);
}
function shapeMove(e,at){
 if(!drag?.shape)return;
 if(!drag.pulled&&Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)<6)return;
 drag.pulled=true;if(drag.shape==='slide')chosenBox=drag.box;
 const p=sub2(at,drag.shift),live=room,shift=drag.shift;room=drag.base;
 const boxes=floorBoxes(),b=boxes.find(o=>o.id===drag.box);let next,how={};shapeDraft=null;
 if(drag.shape==='side'){
  const axis=across(sideAxis(drag.side)),low=drag.side==='left'||drag.side==='top',k=axis==='x'?0:1;
  const start=low?b[axis]:endOf(b,axis),origin=low?endOf(b,axis):b[axis];
  [next,how]=sideMoved(b.id,drag.side,boxSnap(start+p[k]-drag.from[k],axis,origin,boxes,b.id,e));
 }else if(drag.shape==='slide'){
  const axis=sideAxis(b.side),k=axis==='x'?0:1,parent=boxes.find(o=>o.id===b.on),size=b[lengthKey(axis)],want=b[axis]+p[k]-drag.from[k];
  const lo=boxSnap(want,axis,parent[axis],boxes,b.id,e),hi=boxSnap(want+size,axis,parent[axis]+size,boxes,b.id,e)-size;
  next=shapeOf().map(s=>s.id===b.id?{...s,offset:Math.round((Math.abs(hi-want)<Math.abs(lo-want)?hi:lo)-parent[axis])}:s);
 }else{
  const s=draftBox(drag.from,p,boxes,e),id=Math.max(...shapeOf().map(o=>o.id))+1;
  if(s){next=[...shapeOf(),{id,...s}];how={add:id};chosenBox=id}
  else{chosenBox=drag.chosen;drag.shift=[0,0];drag.note='Draw the box against an outside wall';shapeDraft=[drag.from,p]}
 }
 if(next){
  const {error,shift:to}=reshape(next,how);
  if(error){drag.note=error;if(drag.shape==='draw'){chosenBox=drag.chosen;drag.shift=[0,0];shapeDraft=[drag.from,p]}else{room=live;drag.shift=shift}}
  else{drag.note='';drag.shift=to}
 }
 const [x,y,w,h]=drag.frame;
 svg.setAttribute('viewBox',[x+drag.shift[0],y+drag.shift[1],w,h].join(' '));render();
}
function shapeDone(){
 const {base,shift,pulled,box,note}=drag;drag=null;shapeDraft=null;
 if(!pulled){if(box)chosenBox=box;render();return}
 if(JSON.stringify(base)===JSON.stringify(room)){room=base;view();return note?floorMessage(note):render()}
 historyStack.push(JSON.stringify(base));if(historyStack.length>80)historyStack.shift();redoStack.length=0;
 settleShape(shift);
}

// ---- dimensions on the plan
// Each one: the two points it measures between, and the way out from the floor.
function dimensions(){
 const boxes=floorBoxes(),main=boxes[0],s=mmPerPixel(),gap=30*s,out=[];
 const add=(b,k,a,c,n)=>out.push({id:b.id,k,a:add2(a,n,n[0]?gap*1.4:gap),b:add2(c,n,n[0]?gap*1.4:gap),n,value:shapeOf().find(o=>o.id===b.id)[k]});
 const wide=(b,k,low,beyond=0)=>k==='w'?add(b,k,[b.x,low?b.y-beyond:b.y+b.h+beyond],[b.x+b.w,low?b.y-beyond:b.y+b.h+beyond],[0,low?-1:1]):
  add(b,k,[low?b.x-beyond:b.x+b.w+beyond,b.y],[low?b.x-beyond:b.x+b.w+beyond,b.y+b.h],[low?-1:1,0]);
 const used=side=>boxes.filter(b=>b.on===main.id&&b.side===side);
 for(const [k,first,other] of [['w','bottom','top'],['h','left','right']]){
  const side=!used(first).length?first:!used(other).length?other:null;
  wide(main,k,(side||first)==='top'||(side||first)==='left',side?0:Math.max(...used(first).map(b=>b[k==='w'?'h':'w']))+gap*1.6);
 }
 for(const b of boxes.slice(1)){
  const axis=sideAxis(b.side),low=b.side==='top'||b.side==='left',size=lengthKey(axis),depth=lengthKey(across(axis));
  wide(b,size,low);wide(b,depth,false);
  const parent=boxes.find(o=>o.id===b.on),face=jointOf(boxes,b).pos;
  if(b.offset!==0&&Math.abs(b[axis]-parent[axis])>0&&(b.id===chosenBox||boxes.filter(o=>o.on===b.on&&o.side===b.side).length===1)){
   const [p,q]=[Math.min(parent[axis],b[axis]),Math.max(parent[axis],b[axis])];
   add(b,'offset',axis==='x'?[p,face]:[face,p],axis==='x'?[q,face]:[face,q],axis==='x'?[0,low?-1:1]:[low?-1:1,0]);
  }
 }
 return out;
}
const dimensionNames={w:'Width',h:'Depth',offset:'Offset along the wall'};
function shapeArt(){
 const s=mmPerPixel(),chosen=boxNow(),boxes=floorBoxes();let out='';
 for(const b of boxes)out+=`<rect data-box="${b.id}" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="#0d9488" fill-opacity="${b.id===chosen.id?.14:.03}" stroke="#0d9488" stroke-opacity="${b.id===chosen.id?1:.35}" stroke-width="${2*s}" stroke-dasharray="${b.id===chosen.id?'none':6*s+' '+4*s}" style="cursor:${b.on===undefined?'crosshair':sideAxis(b.side)==='x'?'ew-resize':'ns-resize'}"/>`;
 const attached={top:'bottom',bottom:'top',left:'right',right:'left'}[chosen.side];
 for(const side of ['top','bottom','left','right'])if(side!==attached){
  const flat=sideAxis(side)==='x',x=flat?chosen.x+chosen.w/2:side==='left'?chosen.x:chosen.x+chosen.w,y=flat?side==='top'?chosen.y:chosen.y+chosen.h:chosen.y+chosen.h/2;
  out+=`<g data-grip="${side}" transform="translate(${x} ${y}) scale(${s})" style="cursor:${flat?'ns':'ew'}-resize"><title>Drag to change the size</title><rect x="-20" y="-20" width="40" height="40" fill="transparent"/><rect x="${flat?-13:-5}" y="${flat?-5:-13}" width="${flat?26:10}" height="${flat?10:26}" rx="5" fill="white" stroke="#087e74" stroke-width="2.5"/></g>`;
 }
 for(const d of dimensions()){
  const flat=d.a[1]===d.b[1],tick=add2([0,0],d.n,7*s),on=d.id===chosen.id,ink=on?'#0f766e':'#64748b',mid=[(d.a[0]+d.b[0])/2,(d.a[1]+d.b[1])/2],text=String(d.value),w=(text.length*8+16)*s;
  const tight=flat&&gap2(d.a,d.b)<w+6*s,c=tight?add2(mid,d.n,15*s):!flat&&gap2(d.a,d.b)<30*s?add2(mid,d.n,w/2+6*s):mid;
  out+=`<path pointer-events="none" d="M${d.a}L${d.b}M${sub2(d.a,tick)}L${add2(d.a,tick)}M${sub2(d.b,tick)}L${add2(d.b,tick)}" stroke="${ink}" stroke-width="${1.4*s}" fill="none"/>`+
   `<g data-dim="${d.id}:${d.k}" transform="translate(${c})" style="cursor:text"><title>${dimensionNames[d.k]} · click to type a size</title><rect x="${-w/2-4*s}" y="${-15*s}" width="${w+8*s}" height="${30*s}" fill="transparent"/><rect x="${-w/2}" y="${-11.5*s}" width="${w}" height="${23*s}" rx="${6*s}" fill="white" stroke="${ink}" stroke-width="${s}"/>${label(0,0,text,13*s,ink)}</g>`;
 }
 if(shapeDraft){const [[x,y],[u,v]]=shapeDraft;out+=`<rect pointer-events="none" x="${Math.min(x,u)}" y="${Math.min(y,v)}" width="${Math.abs(x-u)}" height="${Math.abs(y-v)}" fill="none" stroke="#c2410c" stroke-width="${2*s}" stroke-dasharray="${6*s} ${5*s}"/>`}
 return '<g id="shapeTool">'+out+'</g>';
}
// Type over a dimension where it stands. Tab goes on to the next one of the same box.
function editDimension(id,k){
 $('dimension')?.remove();
 if(chosenBox!==id){chosenBox=id;render()}
 const tag=svg.querySelector(`[data-dim="${id}:${k}"]`),s=shapeOf().find(b=>b.id===id);if(!tag)return;
 const at=tag.getBoundingClientRect(),input=document.createElement('input');let done=false;
 input.id='dimension';input.type='number';input.value=s[k];input.setAttribute('aria-label',dimensionNames[k]+' in mm');
 input.style.left=clamp(at.left+at.width/2-46,8,innerWidth-100)+'px';input.style.top=at.top+at.height/2-17+'px';
 const finish=keep=>{
  if(done)return true;done=true;const v=input.valueAsNumber;input.remove();
  return !keep||setDimension(id,k,v);
 };
 input.onblur=()=>finish(true);
 input.onkeydown=e=>{
  e.stopPropagation();
  if(e.key==='Escape'){finish(false);svg.focus({preventScroll:true})}
  if(e.key==='Enter'){finish(true);svg.focus({preventScroll:true})}
  if(e.key==='Tab'){
   e.preventDefault();if(!finish(true))return;
   const keys=['w','h','offset'].filter(n=>svg.querySelector(`[data-dim="${id}:${n}"]`));
   editDimension(id,keys[(keys.indexOf(k)+(e.shiftKey?keys.length-1:1))%keys.length]);
  }
 };
 $('app').append(input);input.focus();input.select();
}
svg.addEventListener('click',e=>{
 const tag=mode==='shape'&&e.target.closest('[data-dim]');
 if(tag){const [id,k]=tag.dataset.dim.split(':');editDimension(+id,k)}
});
svg.addEventListener('dblclick',e=>{
 if(mode!=='move'||current())return;
 const p=point(e);if(!roomEdges().some(l=>lineDistance(l,p)<=reach(e,14)))return;
 startShape(floorBoxes().find(b=>p[0]>=b.x-200&&p[0]<=b.x+b.w+200&&p[1]>=b.y-200&&p[1]<=b.y+b.h+200)?.id);
});
function startShape(id){closeDetails();chosenBox=id??floorBoxes()[0].id;setMode('shape');svg.focus({preventScroll:true})}
function shapeHint(){
 const click=matchMedia('(pointer:coarse)').matches?'Tap':'Click';
 return drag?.note||(chosenBox===floorBoxes()[0].id?'Drag out from a wall to add a part':'Drag the part along its wall')+' · '+click+' a dimension to type it';
}
function shapeBar(){
 const b=boxNow(),main=b.on===undefined,s=shapeOf().find(o=>o.id===b.id),field=(k,l)=>`<label class="ui-value"><small>${l}</small><input type="number" data-box-size="${k}" value="${s[k]}" aria-label="${dimensionNames[k]} in mm"></label>`;
 const html=`<span class="ui-name">${main?'Main floor':'Added part'}</span>`+field('w','W')+field('h','D')+(main?'':field('offset','Offset')+`<button type="button" data-shape="wall" aria-pressed="${!!boxWall(b)}" title="Put a wall between this part and the floor it joins">Wall between</button><button type="button" data-shape="remove">Remove</button>`)+'<i class="ui-sep"></i><button type="button" data-shape="done">Done</button>';
 UI.select('shape'+b.id,html,root=>{
  for(const f of root.querySelectorAll('[data-box-size]'))f.onchange=()=>{const k=f.dataset.boxSize;setDimension(b.id,k,f.valueAsNumber);f.value=shapeOf().find(o=>o.id===b.id)?.[k]??f.value};
  root.onclick=e=>{const k=e.target.closest('[data-shape]')?.dataset.shape;if(k==='done')setMode('move');if(k==='remove')removeBox(b.id);if(k==='wall')toggleBoxWall(boxNow())};
 },()=>({left:0,right:innerWidth,width:innerWidth,top:50,bottom:54}));
}
// Checked on the way in from a file.
function validShape(layout){
 const {shape}=layout;if(shape===undefined)return true;
 const whole=Number.isSafeInteger;
 if(!Array.isArray(shape)||shape.length<2||shape.length>200)return false;
 for(const [n,s] of shape.entries()){
  if(!s||!whole(s.id)||s.id<1||!whole(s.w)||!whole(s.h)||shape.slice(0,n).some(o=>o.id===s.id))return false;
  if(n?!shape.slice(0,n).some(o=>o.id===s.on)||!['top','bottom','left','right'].includes(s.side)||!whole(s.offset):s.on!==undefined)return false;
 }
 try{checkBoxes(placeBoxes(shape))}catch{return false}
 const boxes=placeBoxes(shape),[x,y]=lowest(boxes);
 return Math.max(...boxes.map(b=>b.x+b.w))-x===layout.w&&Math.max(...boxes.map(b=>b.y+b.h))-y===layout.h;
}
