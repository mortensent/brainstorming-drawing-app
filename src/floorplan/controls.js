$('layers').innerHTML=['Layout','Walkways',...Object.keys(services)].map(k=>`<label class="layer">${services[k]?badge(k):''}${k==='Air'?'Compressed air':k}<input type="checkbox" checked value="${k}"></label>`).join('');
$('layers').onchange=e=>{
 const k=e.target.value;e.target.checked?hidden.delete(k):hidden.add(k);
 if(current()&&!visible(current()))selected=null;render();
};
$('roomList').onclick=e=>{const b=e.target.closest('[data-zone]');if(b)selectRoom(+b.dataset.zone)};
for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>b.dataset.mode==='wall'?startWalls():b.dataset.mode==='shape'?startShape():setMode(b.dataset.mode);
$('reset').onclick=()=>{$('files').close();resetPlan();toast('Put back as it was. Undo returns your changes')};
$('undo').onclick=()=>{
 if(mode==='wall'&&undoWall())return;
 if(!historyStack.length)return;
 const drawing=mode==='wall',shaping=mode==='shape',points=wallChain?.points.slice(0,-1);
 redoStack.push(JSON.stringify(room));room=JSON.parse(historyStack.pop());partition=null;if(!current())selected=null;keepRoom();
 if(zoom===1)fit();setMode(drawing?'wall':shaping?'shape':'move');
 if(drawing){wallLast=wallTip=null;wallChain=points?.length?{points}:null;render()}
 save();
};
$('redo').onclick=()=>{
 if(!redoStack.length)return;
 historyStack.push(JSON.stringify(room));room=JSON.parse(redoStack.pop());partition=null;if(!current())selected=null;keepRoom();
 if(zoom===1)fit();setMode(mode==='shape'?'shape':'move');save();
};
$('fit').onclick=fit;
function zoomBy(f){
 if(f>1&&current()){const a=current();center=[a.x+a.w/2,a.y+a.h/2]}
 zoom=clamp(zoom*f,1,5);zoom===1?fit():view();
}
$('minus').onclick=()=>zoomBy(1/1.35);$('plus').onclick=()=>zoomBy(1.35);
function turnDraggedPart(i){
 // Rotate the centre about the grabbed point, then rebase subsequent movement.
 const [cx,cy]=pivot(i),{px,py}=drag;
 const next=rotated(i,i.angle+90,[px-(cy-py),py+(cx-px)]);
 if(!next)return floorMessage('That rotation does not fit within the floor.');
 if(!drag.moved){remember();drag.moved=true}
 Object.assign(i,next);
 Object.assign(drag,{x:px,y:py,left:i.x,top:i.y,original:{...i}});
 render();
}
document.addEventListener('keydown',e=>{
 if(document.querySelector('dialog[open]')||/INPUT|SELECT/.test(e.target.tagName))return;
 if(drag){
  if(drag.part&&e.key===' '&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
   e.preventDefault();
   const i=current();
   if(!e.repeat&&i&&!i.locked&&!service(i))turnDraggedPart(i);
  }
  return;
 }
 if(e.key===' '&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.target.closest('button')){
  if(mode==='place'&&!services[chosenPart]){
   e.preventDefault();
   if(!e.repeat){placementAngle=(placementAngle+90)%360;render()}
  }else if(mode==='move'&&current()&&!service(current())&&!current().locked){
   e.preventDefault();if(!e.repeat)action('rotate');
  }
  return;
 }
 if(mode==='wall'){
  if(e.key==='Escape'||e.key==='Enter'){e.preventDefault();if(wallChain){endChain();render()}else setMode('move');return}
  const field=wallChain&&/^\d$/.test(e.key)&&!e.ctrlKey&&!e.metaKey&&document.querySelector('#sel-bar [data-wall-length]');
  if(field){field.value='';field.focus();return}
 }
 if(e.key==='Escape')setMode('move');
 if(e.key.toLowerCase()==='w'&&!e.ctrlKey&&!e.metaKey&&!e.altKey)return startWalls();
 if((e.ctrlKey||e.metaKey)&&/^[zy]$/i.test(e.key)){e.preventDefault();$(e.shiftKey||e.key.toLowerCase()==='y'?'redo':'undo').click()}
 if(mode==='shape'){if(e.key==='Delete'||e.key==='Backspace')removeBox(boxNow().id);if(e.key==='Enter')setMode('move')}
 if(e.key==='Delete')action('delete');
 if(e.key.toLowerCase()==='r'&&!e.ctrlKey&&!e.metaKey)action('rotate');
 const delta={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key],i=current();
 if(delta&&i&&!i.locked){
  e.preventDefault();
  const by=delta.map(n=>n*$('snap').value),host=lineUnder(i);
  if(isWall(i))return nudgeWall(i,by);
  if(host){
   const next=placeIn(i,host,add2(openCentre(i),by));
   if(next&&(next.x!==i.x||next.y!==i.y)){remember();Object.assign(i,next);commit()}
   return;
  }
  remember();i.x+=delta[0]*+$('snap').value;i.y+=delta[1]*+$('snap').value;confine(i);commit();
 }
});
