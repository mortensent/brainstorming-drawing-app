function beginRotation(e,x,y){
 const i=current(),[cx,cy]=pivot(i);
 drag={id:e.pointerId,rotate:true,sign:Number($('rotateHandle').dataset.side),original:{...i},cx,cy,start:degrees(Math.atan2(y-cy,x-cx))};
 svg.setPointerCapture(e.pointerId);
 e.preventDefault();
}
function dragRotation(x,y){
 const {original,cx,cy,start}=drag;
 if(Math.hypot(x-cx,y-cy)<1)return;
 const angle=snapAngle(original.angle+degrees(Math.atan2(y-cy,x-cx))-start);
 const i=current();
 if(angle===i.angle)return;
 const next=rotated(original,angle,[cx,cy]);
 if(!next){$('status').textContent='That angle does not fit within the floor.';return}
 if(!drag.moved){remember();drag.moved=true}
 Object.assign(i,next);render();
}
svg.onpointerdown=e=>{
 if(e.button!==0||drag)return;
 svg.focus({preventScroll:true});
 const [x,y]=point(e),X=clamp(snap(x),0,room.w),Y=clamp(snap(y),0,room.h);
 if(e.target.closest('#rotateHandle'))return beginRotation(e,x,y);
 if(mode==='wall')return wallDown(e,[x,y]);
 if(mode==='shape')return shapeDown(e,[x,y]);
 const wallEnd=e.target.closest('[data-wall-end]');
 if(wallEnd&&mode==='move')return beginWallDrag(e,[x,y],wallEnd.dataset.wallEnd);
 if(mode.startsWith('split')){
  if(atRoom(x,y)!==activeRoom)return floorMessage('Click inside the highlighted room.');
  // Catch the corners of the floor and of other rooms.
  const axis=mode==='splitX'?'x':'y',at=axis==='x'?x:y;
  const near=room.cells.flatMap(c=>[c[axis],endOf(c,axis)]).filter(n=>Math.abs(n-at)<=reach(e)&&parts(activeRoom).some(c=>c[axis]<n)&&parts(activeRoom).some(c=>endOf(c,axis)>n)).sort((a,b)=>Math.abs(a-at)-Math.abs(b-at))[0];
  return splitSpace(axis,near??(axis==='x'?X:Y));
 }
 if(mode==='measure'){
  if(measure.length===2)measure=[];measure.push([X,Y]);render();return;
 }
 const wallHit=e.target.closest('[data-wall]');
 if(mode==='moveDoor'){
  if(!wallHit)return floorMessage('Choose a shared wall, or press Esc to cancel.');
  return placeOpening(+wallHit.dataset.wall,X,Y,movingDoor);
 }
 if(mode==='place'){
  if(wallHit&&doorPart(chosenPart))return placeOpening(+wallHit.dataset.wall,X,Y);
  const a=item(chosenPart,X,Y);
  if(isOpening(a)){
   const host=nearestLine([x,y],reach(e,20),openWidth(a));
   if(host){
    const fitted=placeIn({...a,fresh:true},host,[x,y]);
    if(!fitted)return floorMessage('No clear '+openWidth(a)+' mm section on that wall.');
    fitted.name=partName(chosenPart);
    remember();room.items.push(fitted);selected=fitted.id;hidden.delete('Layout');setMode('move');save();
    // Keep holding to slide it into place.
    drag={id:e.pointerId,part:true,moved:true,original:{...fitted},x,y,left:fitted.x,top:fitted.y,px:x,py:y};
    svg.setPointerCapture(e.pointerId);return;
   }
  }
  a.name=partName(chosenPart);a.angle=placementAngle;
  if(placementAngle%180)[a.w,a.h]=[a.h,a.w];
  a.x-=a.w/2;a.y-=a.h/2;
  if(wallHit&&service(a)){const wall=edges[+wallHit.dataset.wall];a[wall.axis]=wall.pos}
  if(a.type==='Window'){if(a.w>=a.h)a.y=Y;else a.x=X}
  if(!confine(a))return floorMessage('This part does not fit within the floor.');
  remember();room.items.push(a);selected=a.id;hidden.delete(layer(a));setMode('move');save();return;
 }
 if(wallHit){
  selected=activeRoom=null;partition=+wallHit.dataset.wall;
  const wall=edges[partition];
  const doorHit=e.target.closest('[data-opening]');
  if(doorHit){
   const opening=room.openings[+doorHit.dataset.opening],list=openings(wall),n=list.indexOf(opening);
   const prev=list[n-1],next=list[n+1];
   drag={id:e.pointerId,opening,offset:opening.start-(wall.axis==='x'?y:x),
    min:prev?prev.start+prev.width:wall.lo,max:(next?.start??wall.hi)-opening.width};
  }else drag={id:e.pointerId,wall:true,offset:wall.pos-(wall.axis==='x'?x:y)};
  svg.setPointerCapture(e.pointerId);setMode('move');return;
 }
 partition=null;activeRoom=atRoom(x,y);
 const hit=e.target.closest('[data-id]');
 selected=hit?+hit.dataset.id:null;
 const i=current();
 if(i?.id!==wallLoose)wallLoose=null;
 if(isWall(i)&&!i.locked)beginWallDrag(e,[x,y]);
 else if(i&&!i.locked)drag={id:e.pointerId,part:true,original:{...i},x,y,left:i.x,top:i.y,px:x,py:y};
 else if(!i&&zoom>1)drag={id:e.pointerId,pan:true,x,y};
 if(drag)svg.setPointerCapture(e.pointerId);
 setMode('move');
};
svg.onpointermove=e=>{
 if(mode==='wall'&&(!drag||e.pointerId===drag.id))return wallMove(e,point(e));
 if(!drag||e.pointerId!==drag.id)return;
 const [x,y]=point(e);
 if(drag.shape)return shapeMove(e,[x,y]);
 if(drag.wallEdit)return dragWall(e,[x,y]);
 if(drag.rotate)return dragRotation(x,y);
 if(drag.opening)return dragDoor(x,y);
 if(drag.wall){
  const e=edges[partition];
  if(e&&shiftWall(e,snap((e.axis==='x'?x:y)+drag.offset)))render();
  return;
 }
 if(drag.pan){
  center=[clamp(center[0]+drag.x-x,0,room.w),clamp(center[1]+drag.y-y,0,room.h)];view();return;
 }
 const i=current();if(!i)return;
 drag.px=x;drag.py=y;
 if(isOpening(i)){
  if(dragOpening(e,[x,y]))return;
  const {w,h,angle}=drag.original;Object.assign(i,{w,h,angle});
 }
 const bounds=extent(i),dx=tilt(i)?bounds.x-i.x:0,dy=tilt(i)?bounds.y-i.y:0;
 const X=snap(drag.left+dx+x-drag.x)-dx,Y=snap(drag.top+dy+y-drag.y)-dy;
 if(i.x===X&&i.y===Y)return;
 if(!drag.moved){remember();drag.moved=true}
 i.x=X;i.y=Y;confine(i);render();
};
svg.onpointerup=e=>{if(drag?.drawing&&drag.id===e.pointerId){wallUp();drag=null;render()}};
svg.onpointerleave=()=>{if(mode==='wall'&&!drag&&!wallChain&&wallTip){wallTip=null;paintWallTool()}};
svg.onlostpointercapture=e=>{if(drag?.id!==e.pointerId)return;if(drag.shape)return shapeDone();drag=null;commit()};
