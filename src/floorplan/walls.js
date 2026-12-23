// A wall is a line with a thickness. It is stored as the same rectangle as any
// other part, so older plans open unchanged, but drawn and edited by its ends.
let wallThickness=types.Wall[1],wallChain=null,wallTip=null,wallLast=null,wallLoose=null;
const isWall=i=>i?.type==='Wall';
const isOpening=i=>i?.type==='Door'||i?.type==='Window';
const add2=(p,q,k=1)=>[p[0]+q[0]*k,p[1]+q[1]*k];
const sub2=(p,q)=>[p[0]-q[0],p[1]-q[1]];
const dot2=(p,q)=>p[0]*q[0]+p[1]*q[1];
const cross2=(p,q)=>p[0]*q[1]-p[1]*q[0];
const gap2=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
const mmPerPixel=()=>1/svg.getScreenCTM().a;
const reach=(e,px=12,limit=300)=>Math.min(limit,mmPerPixel()*(e?.pointerType==='touch'||e?.pointerType==='pen'?px*1.6:px));
function segment(a,b,t,extra={}){
 const length=gap2(a,b);
 return {a,b,t,length,u:length?[(b[0]-a[0])/length,(b[1]-a[1])/length]:[1,0],...extra};
}
function wallLine(i){
 const flat=i.w>=i.h,length=Math.max(i.w,i.h),r=tilt(i)+(flat?0:90);
 const u=r===0?[1,0]:r===90?[0,1]:rotateXY(1,0,r),c=pivot(i);
 return {a:add2(c,u,-length/2),b:add2(c,u,length/2),t:Math.min(i.w,i.h),length,u,id:i.id};
}
// The rectangle for a wall between two points.
function wallShape(a,b,t){
 const angle=(degrees(Math.atan2(b[1]-a[1],b[0]-a[0]))+360)%180,length=gap2(a,b),turn=Math.round(angle/90)%2;
 const w=turn?t:length,h=turn?length:t;
 return {x:(a[0]+b[0])/2-w/2,y:(a[1]+b[1])/2-h/2,w,h,angle};
}
const wallsOf=items=>items.filter(isWall).map(wallLine);
const roomEdges=()=>[
 segment([0,0],[room.w,0],125,{edge:true,n:[0,1]}),segment([0,room.h],[room.w,room.h],125,{edge:true,n:[0,-1]}),
 segment([0,0],[0,room.h],125,{edge:true,n:[1,0]}),segment([room.w,0],[room.w,room.h],125,{edge:true,n:[-1,0]})];
const partitionLines=()=>edges.map(e=>e.axis==='x'?segment([e.pos,e.lo],[e.pos,e.hi],125):segment([e.lo,e.pos],[e.hi,e.pos],125));
const along=(l,p)=>dot2(sub2(p,l.a),l.u);
const offLine=(l,p)=>cross2(l.u,sub2(p,l.a));
const parallel=(u,v)=>Math.abs(cross2(u,v))<.005;
function lineDistance(l,p){return gap2(p,add2(l.a,l.u,clamp(along(l,p),0,l.length)))}
function crossing(p,u,q,v){
 const d=cross2(u,v);
 return Math.abs(d)<.005?null:add2(p,u,cross2(sub2(q,p),v)/d);
}
// An end rests on a line when it lands inside that line's thickness.
const restsOn=(l,p)=>Math.abs(offLine(l,p))<=l.t/2+1&&along(l,p)>=-l.t/2-1&&along(l,p)<=l.length+l.t/2+1;
const inRoom=([x,y])=>x>=-.01&&y>=-.01&&x<=room.w+.01&&y<=room.h+.01;

// ---- doors and windows in a wall
const openWidth=d=>d.type==='Window'?Math.max(d.w,d.h):openingWidth(d);
const openNormal=d=>rotateXY(0,-1,d.angle);
const openCentre=d=>d.type==='Window'?pivot(d):add2(pivot(d),openNormal(d),-doorDepth(d)/2);
const openAlong=d=>d.type==='Window'?rotateXY(1,0,tilt(d)+(d.w>=d.h?0:90)):rotateXY(1,0,d.angle);
function sitsIn(l,d){
 const c=openCentre(d),s=along(l,c),half=openWidth(d)/2;
 return Math.abs(offLine(l,c))<=l.t/2+1&&parallel(l.u,openAlong(d))&&s-half>=-1&&s+half<=l.length+1;
}
const wallUnder=(d,items=room.items)=>isOpening(d)?items.find(i=>isWall(i)&&sitsIn(wallLine(i),d)):undefined;
const inWall=(wall,items=room.items)=>items.filter(d=>isOpening(d)&&wallUnder(d,items)===wall);
const lineUnder=d=>{const w=wallUnder(d);return w?wallLine(w):isOpening(d)?roomEdges().find(l=>sitsIn(l,d)):undefined};
function openingAt(d,c,n){
 const width=openWidth(d);
 if(d.type==='Window'){
  const s=wallShape(add2(c,[n[1],-n[0]],-width/2),add2(c,[n[1],-n[0]],width/2),Math.min(d.w,d.h));
  const next={...d,w:s.w,h:s.h,angle:s.angle};centreOn(next,c);return next;
 }
 const depth=doorDepth(d),angle=(degrees(Math.atan2(n[0],-n[1]))+360)%360,turn=Math.round(angle/90)%2;
 const next={...d,angle,w:turn?depth:width,h:turn?width:depth};
 centreOn(next,add2(c,n,depth/2));return next;
}
// Keep an opening clear of whatever meets the wall at each end.
function endInset(l,p){
 if(l.edge)return 0;
 const met=[...roomEdges(),...partitionLines(),...wallsOf(room.items).filter(o=>o.id!==l.id)].filter(o=>!parallel(o.u,l.u)&&restsOn(o,p));
 return Math.max(0,...met.map(o=>o.t/2));
}
function freeSpans(l,skip){
 const taken=room.items.filter(d=>d!==skip&&d.id!==skip?.id&&isOpening(d)&&sitsIn(l,d)).map(d=>{const s=along(l,openCentre(d)),h=openWidth(d)/2;return [s-h,s+h]});
 if(!l.edge)for(const o of wallsOf(room.items))if(o.id!==l.id&&!parallel(o.u,l.u))for(const p of [o.a,o.b])
  if(restsOn(l,p)){const s=along(l,p);if(s>o.t&&s<l.length-o.t)taken.push([s-o.t/2,s+o.t/2])}
 let from=endInset(l,l.a);const spans=[];
 for(const [lo,hi] of taken.sort((a,b)=>a[0]-b[0])){if(lo>from)spans.push([from,lo]);from=Math.max(from,hi)}
 const end=l.length-endInset(l,l.b);
 if(end>from)spans.push([from,end]);
 return spans;
}
function placeIn(d,l,p){
 const width=openWidth(d),axis=Math.abs(l.u[0])===1?0:Math.abs(l.u[1])===1?1:-1;
 let start=along(l,p)-width/2;
 start=axis<0?snap(start):(snap(l.a[axis]+l.u[axis]*start)-l.a[axis])*l.u[axis];
 const spans=freeSpans(l,d).filter(([a,b])=>b-a>=width-.01);
 if(!spans.length)return null;
 const fits=spans.map(([a,b])=>clamp(start,a,b-width)).sort((a,b)=>Math.abs(a-start)-Math.abs(b-start))[0];
 let n=l.n;
 if(!n){
  n=[-l.u[1],l.u[0]];const facing=dot2(n,openNormal(d));
  if(d.type==='Door'&&(d.id&&Math.abs(facing)>.3&&!d.fresh?facing<0:offLine(l,p)<0))n=[-n[0],-n[1]];
 }
 const next=openingAt(d,add2(l.a,l.u,fits+width/2),n);
 delete next.fresh;return next;
}
function nearestLine(p,tol,width){
 return [...wallsOf(room.items.filter(visible)),...roomEdges()].filter(l=>l.length>=width).map(l=>[lineDistance(l,p),l]).filter(([d,l])=>d<=Math.max(tol,l.t/2)).sort((a,b)=>a[0]-b[0])[0]?.[1];
}
function addToWall(type){
 const wall=current();if(!isWall(wall))return;
 const l=wallLine(wall),d=item(type,0,0),width=openWidth(d);
 const span=freeSpans(l).sort((a,b)=>b[1]-b[0]-a[1]+a[0])[0];
 if(!span||span[1]-span[0]<width)return floorMessage('This wall needs '+width+' mm of clear length for that.');
 remember();
 room.items.push(openingAt(d,add2(l.a,l.u,(span[0]+span[1])/2),[-l.u[1],l.u[0]]));
 selected=d.id;commit();
}
// What is left of a wall once its doorways are cut out.
function wallPieces(i){
 if(!isWall(i))return [i];
 const l=wallLine(i),doors=inWall(i).filter(d=>d.type==='Door');
 if(!doors.length)return [i];
 let from=0;const spans=[];
 for(const [lo,hi] of doors.map(d=>{const s=along(l,openCentre(d)),h=openingWidth(d)/2;return [s-h,s+h]}).sort((a,b)=>a[0]-b[0])){spans.push([from,lo-1]);from=hi+1}
 spans.push([from,l.length]);
 return spans.filter(([a,b])=>b-a>2).map(([a,b])=>({...i,...wallShape(add2(l.a,l.u,a),add2(l.a,l.u,b),l.t),piece:true}));
}
// A piece can be shorter than the wall is thick, so its direction is not read back.
const solids=()=>room.items.filter(solid).flatMap(wallPieces);
function slideWarning(d){
 const wall=d.kind==='sliding'&&!d.axis&&wallUnder(d);if(!wall)return '';
 const l=wallLine(wall),{hx,hy,ax,ay,width}=doorFrame(d),far=[hx+ax*width*1.5,hy+ay*width*1.5],s=along(l,far);
 return freeSpans(l,d).some(([a,b])=>s-width/2>=a-1&&s+width/2<=b+1)?'':'Sliding door needs a clear wall beside the opening. Try reversing the slide.';
}

// ---- moving walls. Everything is worked out from where the walls were when the
// drag began: `ends` maps wall id to its new {a,b}.
function meeting(lines,p,except){
 return lines.filter(l=>l.id!==except).flatMap(l=>['a','b'].filter(k=>gap2(l[k],p)<=1).map(k=>({l,k})));
}
function heldBy(lines,l,k){
 const p=l[k];
 if(meeting(lines,p,l.id).length)return true;
 return [...roomEdges(),...partitionLines(),...lines.filter(o=>o.id!==l.id)].some(o=>!parallel(o.u,l.u)&&restsOn(o,p));
}
const wallHeld=i=>{const lines=wallsOf(room.items),l=lines.find(o=>o.id===i.id);return i.id!==wallLoose&&(heldBy(lines,l,'a')||heldBy(lines,l,'b'))};
const wallJoined=i=>{const lines=wallsOf(room.items),l=lines.find(o=>o.id===i.id);return heldBy(lines,l,'a')||heldBy(lines,l,'b')||lines.some(o=>o.id!==i.id&&(restsOn(l,o.a)||restsOn(l,o.b)))};
// Walls that end against a wall which moved stretch or shorten to stay on it.
function follow(lines,ends){
 for(const [id,next] of [...ends]){
  const was=lines.find(l=>l.id===id),now=segment(next.a,next.b,was.t);
  for(const l of lines){
   if(ends.has(l.id)||l.id===id)continue;
   for(const k of ['a','b']){
    if(!restsOn(was,l[k])||parallel(l.u,was.u))continue;
    const p=crossing(l[k],l.u,now.a,now.u);
    if(p)ends.set(l.id,{...(ends.get(l.id)||{a:l.a,b:l.b}),[k]:p});
   }
  }
 }
 return ends;
}
function endMoved(lines,id,k,p){
 const l=lines.find(o=>o.id===id),ends=new Map([[id,{a:l.a,b:l.b,[k]:p}]]);
 if(id===wallLoose)return ends;
 for(const m of meeting(lines,l[k],id))ends.set(m.l.id,{a:m.l.a,b:m.l.b,[m.k]:p});
 return follow(lines,ends);
}
function wallShifted(lines,id,d){
 const l=lines.find(o=>o.id===id),shift=p=>add2(p,d);
 if(id===wallLoose)return new Map([[id,{a:shift(l.a),b:shift(l.b)}]]);
 // Lengths of wall in one straight run move as one.
 const run=new Set([l]);
 for(const o of run)for(const k of ['a','b'])for(const m of meeting(lines,o[k],o.id))if(parallel(m.l.u,l.u))run.add(m.l);
 const ends=new Map(),put=(o,k,p)=>ends.set(o.id,{...(ends.get(o.id)||{a:o.a,b:o.b}),[k]:p});
 const hosts=[...roomEdges(),...partitionLines(),...lines.filter(o=>!run.has(o))];
 for(const o of run)for(const k of ['a','b']){
  const p=o[k],others=meeting(lines,p,o.id).filter(m=>!run.has(m.l)),guide=others[0]?.l||hosts.find(h=>!parallel(h.u,l.u)&&restsOn(h,p));
  let to=guide?crossing(shift(p),l.u,guide.a,guide.u):shift(p);
  if(!to)to=shift(p);
  if(guide&&!others.length){
   // Older plans butt walls together: carry the overlapping end along as a corner.
   const rest=lines.filter(o=>!run.has(o)),end=guide.id&&['a','b'].find(m=>gap2(guide[m],p)<=guide.t+l.t&&!heldBy(rest,guide,m));
   if(end)put(guide,end,add2(guide[end],sub2(to,p)));
   else if(!restsOn(guide,to))return null;
  }
  put(o,k,to);for(const m of others)put(m.l,m.k,to);
 }
 return follow(lines,ends);
}
// Turn new ends into item changes, carrying doors and windows along. Null if it cannot be done.
function wallChanges(items,ends){
 const out=[];
 for(const [id,{a,b}] of ends){
  const i=items.find(o=>o.id===id),was=wallLine(i);
  if(gap2(a,was.a)<1e-6&&gap2(b,was.b)<1e-6)continue;
  const now=segment(a,b,was.t);
  if(i.locked)return {error:i.name+' is locked.'};
  if(!inRoom(a)||!inRoom(b))return {error:'Walls stay inside the room.'};
  if(now.length<=was.t||now.length<100)return {error:'That would leave a wall too short.'};
  const held=gap2(a,was.a)<1e-6||Math.abs(now.length-was.length)<1e-6?'a':gap2(b,was.b)<1e-6?'b':'';
  // Only a wall swung by one end may turn round.
  if(!held&&dot2(now.u,was.u)<=0)return {error:'That would turn a wall inside out.'};
  out.push([id,wallShape(a,b,was.t)]);
  const spans=[];
  for(const d of inWall(i,items)){
   const half=openWidth(d)/2,c=openCentre(d),s0=held==='a'?along(was,c):held==='b'?now.length-was.length+along(was,c):along(now,c);
   if(now.length<2*half)return {error:'The wall is too short for its '+d.name.toLowerCase()+'.'};
   const s=clamp(s0,half,now.length-half),side=dot2(openNormal(d),[-was.u[1],was.u[0]])<0?-1:1;
   if(spans.some(([lo,hi])=>s-half<hi-.01&&s+half>lo+.01))return {error:'The wall is too short for its openings.'};
   spans.push([s-half,s+half]);
   const {x,y,w,h,angle}=openingAt(d,add2(now.a,now.u,s),[-now.u[1]*side,now.u[0]*side]);
   out.push([d.id,{x,y,w,h,angle}]);
  }
 }
 return {out};
}
function applyWalls(items,ends){
 const {out,error}=ends?wallChanges(items,ends):{error:'Walls stay joined to what they meet. Choose Detach to pull this one free.'};
 if(error){$('status').textContent=error;return false}
 // Anything touched earlier in this drag returns to where it started first.
 for(const was of items)if(isWall(was)||isOpening(was)){const i=room.items.find(o=>o.id===was.id);if(i)Object.assign(i,{x:was.x,y:was.y,w:was.w,h:was.h,angle:was.angle})}
 for(const [id,next] of out)Object.assign(room.items.find(o=>o.id===id),next);
 return true;
}
const copyItems=()=>room.items.map(i=>({...i}));

// ---- snapping
const snapPoints=lines=>lines.flatMap(l=>[l.a,l.b]);
function snapWallPoint(p,{from=null,skip=[],event=null}={}){
 const inside=([x,y])=>[clamp(x,0,room.w),clamp(y,0,room.h)];
 p=inside(p);
 if(event?.altKey)return {p:p.map(Math.round),guides:[]};
 const tol=reach(event),fine=tol/2,step=+$('snap').value;
 const lines=[...wallsOf(room.items.filter(visible)).filter(l=>!skip.includes(l.id)),...roomEdges(),...partitionLines()],points=snapPoints(lines).concat(wallChain?.points||[]);
 const usable=q=>!from||gap2(q,from)>wallThickness;
 const near=points.filter(usable).map(q=>[gap2(p,q),q]).filter(([d])=>d<=tol).sort((a,b)=>a[0]-b[0])[0];
 if(near)return {p:near[1],kind:'end',guides:[]};
 const align=(value,axis)=>points.map(q=>[Math.abs(q[axis]-value),q]).filter(([d])=>d<=fine).sort((a,b)=>a[0]-b[0])[0]?.[1];
 const touching=q=>lines.filter(l=>usable(q)&&lineDistance(l,q)<=tol).sort((a,b)=>lineDistance(a,q)-lineDistance(b,q))[0];
 if(from){
  const v=sub2(p,from),angle=degrees(Math.atan2(v[1],v[0])),eighth=Math.round(angle/45);
  if(event?.shiftKey||Math.abs(angle-eighth*45)<=7){
   const [ux,uy]=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]][(eighth+8)%8],k=ux&&uy?Math.SQRT1_2:1,u=[ux*k,uy*k],s=dot2(v,u);
   const meet=lines.map(l=>[l,crossing(from,u,l.a,l.u)]).filter(([l,q])=>q&&usable(q)&&lineDistance(l,q)<=1&&Math.abs(dot2(sub2(q,from),u)-s)<=tol).sort((a,b)=>gap2(a[1],p)-gap2(b[1],p))[0];
   if(meet)return {p:inside(meet[1]),kind:'wall',guides:[]};
   const q=add2(from,u,s);
   for(const axis of [0,1])if(u[axis]){
    const other=align(q[axis],axis);
    if(other&&usable(other)){const to=add2(from,u,(other[axis]-from[axis])/u[axis]);if(inRoom(to)&&gap2(to,from)>wallThickness)return {p:to,kind:'align',guides:[[other,to]]}}
   }
   const n=Math.round(s*k/step)*step,to=add2(from,[ux,uy],n);
   return {p:inRoom(to)?to:from.map((c,axis)=>c+[ux,uy][axis]*Math.min(...[0,1].filter(a=>[ux,uy][a]).map(a=>[ux,uy][a]>0?[room.w,room.h][a]-from[a]:from[a]))),guides:[]};
  }
 }
 const l=touching(p);
 if(l){
  const axis=Math.abs(l.u[0])===1?0:Math.abs(l.u[1])===1?1:-1;
  if(axis<0)return {p:add2(l.a,l.u,clamp(snap(along(l,p)),0,l.length)),kind:'wall',guides:[]};
  const other=align(p[axis],axis),q=[...l.a];q[axis]=clamp(other?other[axis]:snap(p[axis]),Math.min(l.a[axis],l.b[axis]),Math.max(l.a[axis],l.b[axis]));
  return {p:q,kind:'wall',guides:other?[[other,q]]:[]};
 }
 const ox=align(p[0],0),oy=align(p[1],1),q=inside([ox?ox[0]:snap(p[0]),oy?oy[1]:snap(p[1])]);
 return {p:q,kind:ox||oy?'align':'',guides:[ox,oy].filter(Boolean).map(o=>[o,q])};
}

// ---- drawing walls
function endChain(){wallChain=null;wallTip=null}
function startWalls(){endChain();wallLast=null;setMode('wall');svg.focus({preventScroll:true})}
function addWall(a,b){
 const length=gap2(a,b);
 if(length<=wallThickness||length<100)return false;
 // Across a whole room of a multi-room floor, a wall makes two rooms.
 if(room.cells){
  const axis=a[0]===b[0]?'x':a[1]===b[1]?'y':'',id=axis&&atRoom((a[0]+b[0])/2,(a[1]+b[1])/2),cell=id&&parts(id)[0],n=axis==='x'?0:1;
  if(cell&&parts(id).length===1&&Math.min(a[1-n],b[1-n])===cell[across(axis)]&&Math.max(a[1-n],b[1-n])===endOf(cell,across(axis))){
   const before=zones().length;activeRoom=id;splitSpace(axis,a[n]);
   if(zones().length>before){wallLast=null;setMode('wall');floorMessage('Room divided. Select the wall to move it or add a doorway.');return true}
  }
 }
 const lines=wallsOf(room.items),u=segment(a,b,0).u;
 const met=meeting(lines,a),prior=met.length===1&&met[0];
 remember();
 if(prior&&prior.l.t===wallThickness&&Math.abs(cross2(prior.l.u,u))<1e-6&&dot2(prior.l.u,u)*(prior.k==='b'?1:-1)>0&&!room.items.find(i=>i.id===prior.l.id).locked){
  // Carrying straight on makes one longer wall.
  const i=room.items.find(o=>o.id===prior.l.id);
  Object.assign(i,wallShape(prior.k==='b'?prior.l.a:prior.l.b,b,wallThickness));wallLast={id:i.id,to:b};
 }else{
  const i={...item('Wall',0,0),...wallShape(a,b,wallThickness)};
  room.items.push(i);wallLast={id:i.id,to:b};
 }
 hidden.delete('Layout');save();return true;
}
function wallTo(hit){
 const from=wallChain.points.at(-1);
 if(gap2(from,hit.p)<=Math.max(wallThickness,reach(null,8))){endChain();render();return}
 const closed=hit.kind==='end'||hit.kind==='wall';
 if(!addWall(from,hit.p))return floorMessage('A wall must be longer than it is thick.');
 if(closed)endChain();else{wallChain.points.push(hit.p);wallTip={...hit,guides:[]}}
 render();
}
function wallDown(e,p){
 const from=wallChain?.points.at(-1);
 if(!from)wallTip=snapWallPoint(p,{event:e});
 else wallTip=snapWallPoint(p,{from,event:e});
 drag={id:e.pointerId,drawing:true,sx:e.clientX,sy:e.clientY,from:from||wallTip.p,fresh:!from};
 svg.setPointerCapture(e.pointerId);paintWallTool();
}
function wallMove(e,p){
 if(drag&&!drag.drawing)return;
 if(drag&&!drag.pulled&&Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)>6)drag.pulled=true;
 const from=drag?(drag.fresh&&!drag.pulled?null:drag.from):wallChain?.points.at(-1);
 if(drag?.fresh&&!drag.pulled)return;
 wallTip=snapWallPoint(p,{from,event:e});paintWallTool();
}
function wallUp(){
 const {fresh,pulled,from}=drag,tip=wallTip;
 if(!fresh)return wallTo(tip);
 if(!pulled){wallChain={points:[from]};wallTip=null;render();return}
 if(!addWall(from,tip.p))floorMessage('Drag further, or click each corner in turn.');
 wallTip=null;render();
}
function wallLength(value){
 if(!Number.isFinite(value)||value<=0)return;
 if(wallChain){
  const from=wallChain.points.at(-1),way=wallTip&&gap2(wallTip.p,from)>1?segment(from,wallTip.p,0).u:wallChain.points.length>1?segment(wallChain.points.at(-2),from,0).u:[1,0];
  const to=add2(from,way,value).map(n=>Math.round(n*1000)/1000);
  if(!inRoom(to))return floorMessage('That length runs outside the room.');
  return wallTo({p:to,guides:[]});
 }
 const i=wallLast&&room.items.find(o=>o.id===wallLast.id);
 if(i){setWallLength(i,value,wallLast.to);const l=wallLine(i);wallLast.to=gap2(l.a,wallLast.to)<gap2(l.b,wallLast.to)?l.a:l.b}
}
// Change length by moving one end: the free one if the other is joined.
function setWallLength(i,value,end=null){
 const lines=wallsOf(room.items),l=lines.find(o=>o.id===i.id);
 const k=end?(gap2(l.a,end)<gap2(l.b,end)?'a':'b'):heldBy(lines,l,'b')&&!heldBy(lines,l,'a')?'a':'b',other=k==='a'?'b':'a';
 const to=add2(l[other],l.u,k==='b'?value:-value),items=copyItems();
 remember();
 if(!applyWalls(items,endMoved(lines,i.id,k,to))){historyStack.pop();const m=$('status').textContent;return floorMessage(m)}
 commit();
}
// Shown anticlockwise from horizontal. Turns about the joined end.
const wallAngle=l=>Math.round((360-degrees(Math.atan2(l.u[1],l.u[0])))%180*10)/10;
function setWallAngle(i,value){
 const lines=wallsOf(room.items),l=lines.find(o=>o.id===i.id),k=heldBy(lines,l,'b')&&!heldBy(lines,l,'a')?'a':'b',other=k==='a'?'b':'a';
 const by=((wallAngle(l)-value)%180+270)%180-90,items=copyItems();
 const to=add2(l[other],rotateXY(...sub2(l[k],l[other]),by));
 if(Math.abs(by)<.05)return;
 remember();
 if(!applyWalls(items,endMoved(lines,i.id,k,to))){historyStack.pop();const m=$('status').textContent;return floorMessage(m)}
 commit();
}
function resizeOpening(i,value){
 if(i.type==='Door')return resizeDoor(i,value);
 const [u,v]=openAlong(i);
 return openingAt({...i,[i.w>=i.h?'w':'h']:value},pivot(i),[-v,u]);
}
function setWallThickness(i,value){
 const l=wallLine(i);
 if(!(value>=20&&value<l.length&&value<=1000))return floorMessage('Thickness must be between 20 mm and the length of the wall.');
 remember();Object.assign(i,wallShape(l.a,l.b,value));commit();
}

// ---- moving with the pointer or the arrow keys
function beginWallDrag(e,p,k=null){
 const i=current();
 drag={id:e.pointerId,wallEdit:k||'body',items:copyItems(),lines:wallsOf(room.items),from:p,guides:[]};
 svg.setPointerCapture(e.pointerId);
}
function dragWall(e,p){
 const i=current(),{lines,items,wallEdit:k,from}=drag,l=lines.find(o=>o.id===i.id);
 let ends,guides=[];
 if(k!=='body'){
  const moved=i.id===wallLoose?[]:meeting(lines,l[k],i.id).map(m=>m.l.id);
  const hit=snapWallPoint(add2(l[k],sub2(p,from)),{from:l[k==='a'?'b':'a'],skip:[i.id,...moved],event:e});
  guides=hit.guides;ends=endMoved(lines,i.id,k,hit.p);drag.spot=hit.kind?hit.p:null;
 }else{
  const move=sub2(p,from),held=i.id!==wallLoose&&(heldBy(lines,l,'a')||heldBy(lines,l,'b')),n=[-l.u[1],l.u[0]];
  const axis=Math.abs(n[0])===1?0:Math.abs(n[1])===1?1:-1;
  if(held&&axis<0)ends=wallShifted(lines,i.id,[n[0]*snap(dot2(move,n)),n[1]*snap(dot2(move,n))]);
  else if(held){
   const at=l.a[axis]+move[axis],points=snapPoints(lines.filter(o=>o.id!==i.id&&!parallel(o.u,l.u)?false:o.id!==i.id)).filter(q=>gap2(q,l.a)>1&&gap2(q,l.b)>1);
   const near=e?.altKey?null:points.map(q=>[Math.abs(q[axis]-at),q]).filter(([d])=>d<=reach(e)/2).sort((a,b)=>a[0]-b[0])[0]?.[1];
   const d=[0,0];d[axis]=clamp(near?near[axis]:snap(at),0,axis?room.h:room.w)-l.a[axis];
   if(near){const q=add2(l.a,d);guides=[[near,q]]}
   ends=wallShifted(lines,i.id,d);
  }else{
   // A free wall catches on whatever either end comes near.
   const hits=['a','b'].map(end=>{const q=add2(l[end],move);return [snapWallPoint(q,{skip:[i.id],event:e}),l[end],q]});
   const [hit,was]=hits.filter(h=>h[0].kind).sort((a,b)=>gap2(a[0].p,a[2])-gap2(b[0].p,b[2]))[0]||hits[0];
   let d=sub2(hit.p,was);
   for(const a of [0,1])d[a]=clamp(d[a],-Math.min(l.a[a],l.b[a]),(a?room.h:room.w)-Math.max(l.a[a],l.b[a]));
   guides=hit.guides;ends=wallShifted(lines,i.id,d);
  }
 }
 if(!drag.moved){
  if(gap2(p,from)<mmPerPixel()*3)return;
  remember();drag.moved=true;
 }
 drag.guides=guides;
 if(applyWalls(items,ends)){drag.note='';render()}else{drag.note=$('status').textContent;render();$('status').textContent=drag.note}
}
function nudgeWall(i,delta){
 const lines=wallsOf(room.items),l=lines.find(o=>o.id===i.id),n=[-l.u[1],l.u[0]],held=wallHeld(i);
 const d=held?[n[0]*dot2(delta,n),n[1]*dot2(delta,n)]:delta;
 if(Math.hypot(...d)<1e-6)return;
 const items=copyItems();remember();
 if(!applyWalls(items,wallShifted(lines,i.id,d))){historyStack.pop();return}
 commit();
}
// Doors and windows slide along the wall under the pointer and hop between walls.
function dragOpening(e,p){
 const i=current(),was=drag.original,c=add2(openCentre(was),[p[0]-drag.x,p[1]-drag.y]);
 const l=nearestLine(c,reach(e,20),openWidth(was));
 if(!l)return false;
 const next=placeIn({...was,angle:i.angle,w:i.w,h:i.h,x:i.x,y:i.y},l,c);
 if(!next)return true;
 if(next.x===i.x&&next.y===i.y&&next.angle===i.angle)return true;
 if(!drag.moved){remember();drag.moved=true}
 Object.assign(i,next);render();return true;
}
function wallCursor(l){
 const a=Math.abs(degrees(Math.atan2(l.u[1],l.u[0])))%180;
 return a<23||a>157?'ns-resize':a>67&&a<113?'ew-resize':l.u[0]*l.u[1]>0?'nesw-resize':'nwse-resize';
}

// ---- drawing
function wallLayer(bad){
 const walls=room.items.filter(i=>isWall(i)&&visible(i)),lines=walls.map(wallLine),wide=mmPerPixel()*26;let out='';
 // Fill the notch where two walls meet at a corner.
 for(let i=0;i<lines.length;i++)for(let j=i+1;j<lines.length;j++)for(const k of ['a','b'])for(const m of ['a','b'])if(gap2(lines[i][k],lines[j][m])<=1){
  const p=lines[i][k],q=add2(p,lines[i].u,k==='a'?2:-2),r=add2(p,lines[j].u,m==='a'?2:-2);
  out+=`<path d="M${q}L${p}L${r}" fill="none" stroke="#334d61" stroke-width="${Math.min(lines[i].t,lines[j].t)}" stroke-linejoin="miter" stroke-miterlimit="6"/>`;
 }
 walls.forEach((i,n)=>{
  const l=lines[n],colour=selected===i.id?'#078a7b':bad.has(i.id)?'#ce542f':'#334d61';
  const doors=inWall(i).filter(d=>d.type==='Door').map(d=>{const s=along(l,openCentre(d)),h=openingWidth(d)/2;return [s-h,s+h]}).sort((a,b)=>a[0]-b[0]);
  let from=0,body='';
  for(const [lo,hi] of [...doors,[l.length,l.length]]){
   if(lo>from)body+=line(...add2(l.a,l.u,from),...add2(l.a,l.u,lo),colour,l.t);
   from=Math.max(from,hi);
  }
  out+=`<g data-id="${i.id}" data-free-wall style="cursor:${i.locked?'default':wallCursor(l)}"><title>${esc(i.name)}${i.locked?' · Locked':''}</title>${line(...l.a,...l.b,'transparent',Math.max(l.t,wide))}${body}</g>`;
 });
 return out;
}
function lengthTag(a,b,t,extra=''){
 const s=mmPerPixel(),l=segment(a,b,t);let n=[-l.u[1],l.u[0]];if(n[1]>0||n[1]===0&&n[0]>0)n=[-n[0],-n[1]];
 const text=Math.round(l.length)+' mm'+extra,c=add2(add2(a,l.u,l.length/2),n,-(t/2+17*s)),w=(text.length*7.4+14)*s;
 let angle=degrees(Math.atan2(l.u[1],l.u[0]));if(angle>90)angle-=180;if(angle<=-90)angle+=180;
 if(l.length<w)angle=0;
 return `<g transform="translate(${c}) rotate(${angle})" pointer-events="none"><rect x="${-w/2}" y="${-11*s}" width="${w}" height="${22*s}" rx="${7*s}" fill="white" stroke="#0d9488" stroke-width="${s}"/>${label(0,0,text,12.5*s,'#0f766e')}</g>`;
}
function guideLines(guides){
 const s=mmPerPixel();
 return guides.map(([a,b])=>`<path d="M${a}L${b}" stroke="#d946ef" stroke-width="${1.5*s}" stroke-dasharray="${6*s} ${4*s}" pointer-events="none"/><circle cx="${a[0]}" cy="${a[1]}" r="${3.5*s}" fill="#d946ef" pointer-events="none"/>`).join('');
}
function wallHandles(i){
 const l=wallLine(i),s=mmPerPixel();
 return '<g id="wallHandles">'+guideLines(drag?.guides||[])+lengthTag(l.a,l.b,l.t)+(i.locked?'':['a','b'].map(k=>`<g data-wall-end="${k}" transform="translate(${l[k]}) scale(${s})" style="cursor:move"><title>Drag to stretch or turn this wall</title><circle r="20" fill="transparent"/><circle r="9" fill="white" stroke="#087e74" stroke-width="3"/></g>`).join(''))+'</g>';
}
function wallToolArt(){
 const s=mmPerPixel(),from=drag?.drawing?(drag.fresh&&!drag.pulled?null:drag.from):wallChain?.points.at(-1),tip=wallTip;let out='';
 if(tip)out+=guideLines(tip.guides);
 if(from&&tip&&gap2(from,tip.p)>1){
  const l=segment(from,tip.p,wallThickness),angle=Math.round(Math.abs(degrees(Math.atan2(l.u[1],l.u[0])))*10)/10;
  out+=`<path d="M${from}L${tip.p}" stroke="#078a7b" stroke-opacity=".65" stroke-width="${wallThickness}"/>`+lengthTag(from,tip.p,wallThickness,angle%90?' · '+Math.round((angle>90?180-angle:angle)*10)/10+'°':'');
 }
 for(const [p,on] of [[from,false],[tip?.p,true]])if(p)out+=`<circle cx="${p[0]}" cy="${p[1]}" r="${(on&&tip.kind&&tip.kind!=='align'?9:5)*s}" fill="${on&&tip.kind&&tip.kind!=='align'?'white':'#078a7b'}" stroke="#078a7b" stroke-width="${3*s}"/>`;
 return out;
}
function paintWallTool(){
 const g=$('wallTool');if(g)g.innerHTML=wallToolArt();
 const from=drag?.drawing?drag.from:wallChain?.points.at(-1),field=document.querySelector('#sel-bar [data-wall-length]');
 if(field&&wallChain)field.placeholder=from&&wallTip?Math.round(gap2(from,wallTip.p)):'';
}
function wallHint(){
 const click=matchMedia('(pointer:coarse)').matches?'tap':'click',Click=click==='tap'?'Tap':'Click';
 return wallChain?`${Click} the next corner, or type a length · ${Click} the last point again to finish`:`Drag to draw a wall, or ${click} each corner in turn`;
}
function wallBar(){
 const last=!wallChain&&wallLast&&room.items.find(i=>i.id===wallLast.id);
 const html='<span class="ui-name">Walls</span>'+`<label class="ui-value"><small>Thick</small><input type="number" min="20" max="1000" data-wall-thick value="${wallThickness}" aria-label="Wall thickness in mm"></label>`+
  (wallChain||last?`<label class="ui-value"><small>Length</small><input type="number" min="1" data-wall-length value="${last?Math.round(wallLine(last).length):''}" aria-label="Wall length in mm"></label>`:'')+
  `<i class="ui-sep"></i><button type="button" data-wall-done>${wallChain?'Finish wall':'Done'}</button>`;
 UI.select('walls',html,root=>{
  root.querySelector('[data-wall-thick]').onchange=e=>{const v=Math.round(e.target.valueAsNumber);if(v>=20&&v<=1000)wallThickness=v;else e.target.value=wallThickness;paintWallTool()};
  const field=root.querySelector('[data-wall-length]');
  const use=()=>{const v=field.valueAsNumber;if(!Number.isFinite(v))return;if(wallChain)field.value='';field.blur();wallLength(v);svg.focus({preventScroll:true})};
  if(field)if(wallChain)field.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();use()}};else field.onchange=use;
  root.onclick=e=>{if(!e.target.closest('[data-wall-done]'))return;if(wallChain){endChain();render()}else setMode('move')};
 },()=>({left:0,right:innerWidth,width:innerWidth,top:50,bottom:54}));
}
function undoWall(){
 // Step back one corner at a time while a run of walls is being drawn.
 const points=wallChain?.points;
 if(points?.length===1){endChain();render();return true}
 return false;
}
// The outer walls take whatever is fixed to them when the room changes size.
function edgeChanges(k,value){
 const axis=k==='w'?0:1,items=copyItems(),lines=wallsOf(room.items),at=room[k],ends=new Map(),moved=new Map();
 for(const l of lines)for(const e of ['a','b'])if(Math.abs(l[e][axis]-at)<1){const p=[...(ends.get(l.id)||l)[e]];p[axis]=value;ends.set(l.id,{...(ends.get(l.id)||{a:l.a,b:l.b}),[e]:p})}
 const edge=roomEdges()[axis?1:3];
 for(const d of room.items)if(isOpening(d)&&!wallUnder(d)&&sitsIn(edge,d))moved.set(d.id,{[axis?'y':'x']:d[axis?'y':'x']+value-at});
 const old=room[k];room[k]=Math.max(old,value);const {out,error}=wallChanges(items,ends);room[k]=old;
 if(error)return {error};
 for(const [id,next] of out)moved.set(id,next);
 return {moved};
}
