function field(k,title,v,min=0){
 return `<label>${title}<input aria-label="${title}" type="number" data-field="${k}" min="${min}" step="1" value="${v}"></label>`;
}
function inspect(){
 const i=current(),panel=$('properties');
 if(!i&&room.cells&&(edges[partition]||activeRoom))return floorInspector(panel);
 if(!i){
  panel.innerHTML=`<h3>${room.cells?'Floor':'Room'} · mm</h3><h2>${esc(planName())}</h2>${room.shape?`<p>${metres(room.w)} × ${metres(room.h)} overall</p>`:`<div class="fields">${field('w','Width',room.w,2500)}${field('h','Depth',room.h,2500)}</div>`}<div class="row"><button data-floor-shape>Floor shape</button></div><p>${floorArea().toFixed(1)} m² · Select an item to edit its position.</p>`;
  return;
 }
 if(isWall(i)){
  const l=wallLine(i),inside=inWall(i);
  panel.innerHTML=`<h3>Wall · mm</h3><div class="fields"><label class="wide">Label<input data-field="name" value="${esc(i.name)}" maxlength="40"></label>
  ${field('length','Length',Math.round(l.length),100)}${field('thick','Thickness',Math.round(l.t),20)}<label class="wide">Angle (°)<input type="number" data-field="angle" step="0.1" value="${wallAngle(l)}"></label></div>
  <p>Drag the wall sideways to move it, or an end to stretch or turn it. Joined walls follow.</p>
  ${inside.length?'<h3>In this wall</h3>'+inside.map(d=>`<button class="point" data-issue="${d.id}">${esc(d.name)} · ${Math.round(openWidth(d))} mm</button>`).join(''):''}`;
  if(i.locked)panel.querySelectorAll('input').forEach(b=>b.disabled=true);
  return;
 }
 const bounds=tilt(i)?extent(i):i;
 panel.innerHTML=`<h3>${i.type==='Door'?doorTypes[doorStyle(i)]:i.type} · mm</h3><div class="fields"><label class="wide">Label<input data-field="name" value="${esc(i.name)}" maxlength="40"></label>
 ${field('x',service(i)?'X':'Left',Math.round(bounds.x))}${field('y',service(i)?'Y':'Top',Math.round(bounds.y))}
 ${service(i)?field('height','Above floor',i.height):isOpening(i)?field('w','Opening width',Math.round(openWidth(i)),100):field('w','Width',i.w,100)+field('h','Depth',i.h,100)}</div>
 ${service(i)?'':`<div class="fields"><label class="wide">Angle (°)<input type="number" data-field="angle" step="0.1" value="${i.angle}"></label></div>`}
 <p>Measured from the top-left corner.${service(i)||i.locked?'':' Space turns 90°. Drag the circular handle to rotate freely.'}</p>
 ${i.type==='Door'?doorButtons(i):''}
 <div class="row"><button data-action="lock">${i.locked?'Unlock':'Lock'}</button>${service(i)?'':'<button data-action="rotate">Rotate 90°</button>'}</div>
 <div class="row"><button data-action="copy">Duplicate</button><button data-action="delete">Remove</button></div>`;
 if(i.locked)panel.querySelectorAll('input,button[data-action=rotate],button[data-action=delete]').forEach(b=>b.disabled=true);
}
function render(){
 const i=current();
 if(i){activeRoom=objectRoom(i);partition=null}
 edges=room.cells?partitions():[];
 const issues=checks().concat(room.cells?floorConflicts():[]);
 $('roomList').innerHTML=room.cells?'<h3>Rooms · '+zones().length+'</h3>'+zones().map(id=>
  '<button data-zone="'+id+'" style="--zone:'+colours[(id-1)%colours.length]+'" class="'+(id===activeRoom?'active':'')+'"><small>'+area(id).toFixed(1)+' m²</small>'+esc(room.names[id])+'</button>').join(''):'';
 draw(issues);inspect();
 $('status').textContent=mode==='place'?'Click to place '+partName(chosenPart)+' · Esc cancels':mode==='measure'?measure.length===2?'Distance: '+Math.round(Math.hypot(measure[1][0]-measure[0][0],measure[1][1]-measure[0][1]))+' mm · Click to measure again':measure.length?'Pick the end point':'Pick a starting point':i?i.name+(i.locked?' · Locked in place':' · Drag to move or edit dimensions'):'Select an object or adjust the room dimensions';
 if(i&&!service(i)&&!i.locked&&mode==='move')$('status').textContent=i.name+' · '+i.angle+'°'+(drag?.rotate?(i.angle%45===0?' · Snapped':' · Rotating'):' · Space turns 90° · Drag the handle to rotate');
 if(i&&mode==='move'&&lineUnder(i))$('status').textContent=i.name+' · Drag along the wall, or onto another';
 if(isWall(i)&&mode==='move')$('status').textContent=drag?.note||i.name+' · '+Math.round(wallLine(i).length)+' mm';
 if(mode==='wall')$('status').textContent=wallHint();
 if(mode==='shape')$('status').textContent=shapeHint();
 if(room.cells&&mode==='move'&&!i)$('status').textContent=edges[partition]?'Drag the wall to resize rooms or drag a doorway along it':activeRoom?room.names[activeRoom]+' · '+area(activeRoom).toFixed(2)+' m² · Select a wall or split this room':'Select a room or a shared wall';
 if(mode==='place'&&!services[chosenPart])$('status').textContent='Place '+partName(chosenPart)+' · '+placementAngle+'° · Space turns 90° · Esc cancels';
 if(mode==='moveDoor')$('status').textContent='Click a shared wall for the doorway · Esc cancels';
 if(drag?.opening)$('status').textContent='Doorway · '+(drag.opening.start-edges[partition].lo)+' mm from wall start · Drag along wall';
 if(mode.startsWith('split'))$('status').textContent='Click inside '+room.names[activeRoom]+' to add a '+(mode==='splitX'?'vertical':'horizontal')+' wall · Esc cancels';
 $('readout').textContent=metres(room.w)+' × '+metres(room.h)+'  ·  '+floorArea().toFixed(1)+' m²';
 $('distances').innerHTML=i&&!service(i)&&solid(i)&&i.type!=='Wall'?'<h3>Nearest connections'+(room.cells?' · '+esc(room.names[objectRoom(i)]):'')+'</h3>'+Object.keys(services).map(k=>{
  const nearest=room.items.filter(a=>a.type===k&&(!room.cells||objectRoom(a)===objectRoom(i))).sort((a,b)=>distance(a,i)-distance(b,i))[0];
  return `<div class="distance">${badge(k)} ${k==='Air'?'Compressed air':k}<b>${nearest?metres(distance(nearest,i)):'—'}</b></div>`;
 }).join(''):'';
 if(i?.type==='Walkway')$('distances').innerHTML='<h3>Narrowest open width</h3><b>'+clearWidth(i)+' mm</b> of '+Math.min(i.w,i.h)+' mm';
 $('report').innerHTML=issues.length?issues.map(([a,b,t])=>`<button ${a.axis?'data-wall-issue="'+edges.findIndex(e=>belongs(a,e))+'"':'data-issue="'+a.id+'"'}>${esc(t)}</button>`).join(''):'<div class="good">✓ No conflicts detected</div>';
 for(const b of $('layers').querySelectorAll('input'))b.checked=!hidden.has(b.value);
 if(typeof shellRender==='function'&&shellReady())shellRender(issues);
}
function commit(){
 if(zoom===1&&current()?.type==='Door')view();
 save();render();
}
function action(k){
 const i=current();if(!i||i.locked&&!['copy','lock'].includes(k))return;
 if(k==='rotate')return rotateSelection(i.angle+90);
 remember();
 if(k==='delete'){
  const gone=isWall(i)?[i,...inWall(i)]:[i];
  room.items=room.items.filter(a=>!gone.includes(a));selected=null;
 }
 if(k==='copy'){
  const a={...i,id:++serial,x:i.x+250,y:i.y+250,locked:false};
  confine(a);room.items.push(a);selected=a.id;
 }
 if(k==='lock')i.locked=!i.locked;
 commit();
}
$('properties').onchange=e=>{
 const input=e.target,k=input.dataset.field,i=current(),target=i||room;
 if(input.hasAttribute('data-door-style'))return changeDoor(inspectorDoor(input),input.value);
 if(input.hasAttribute('data-travel')){
  if(!input.value||!input.checkValidity())return inspect();
  return changeDoor(inspectorDoor(input),'garage',input.valueAsNumber);
 }
 if(input.dataset.floor)return editFloor(input);
 if(!k)return;
 if(k==='angle'){
  if(!Number.isFinite(input.valueAsNumber))return inspect();
  if(isWall(i))return setWallAngle(i,input.valueAsNumber);
  rotateSelection(input.valueAsNumber);inspect();return;
 }
 let value=k==='name'?input.value.trim():Math.round(input.valueAsNumber);
 if(k==='name'?!value:!Number.isFinite(value)||value<Number(input.min)||value>50000){inspect();return}
 if(k==='length')return setWallLength(i,value);
 if(k==='thick')return setWallThickness(i,value);
 if(i){
  const next=isOpening(i)&&k==='w'?resizeOpening(i,value):{...i,[k]:value};
  if(k==='w'&&wallUnder(i)&&!wallUnder(next))return floorMessage('That is too wide for its wall.');
  if(tilt(i)&&(k==='x'||k==='y'))next[k]+=i[k]-extent(i)[k];
  if(!confine(next))return floorMessage('Those dimensions do not fit within the floor.');
  remember();Object.assign(i,next);commit();return;
 }
 const {moved,error}=i?{moved:new Map()}:edgeChanges(k,value);
 if(error)return floorMessage(error);
 if(room.items.some(a=>{
  if(isWall(a)){
   const l=wallLine({...a,...moved.get(a.id)}),n=k==='w'?0:1;
   return Math.max(l.a[n],l.b[n])>value+1e-7;
  }
  if(moved.has(a.id))return false;
  const axis=k==='w'?'x':'y';
  if(room.cells&&service(a)&&a[axis]===room[k])return false;
  const b=extent(a);
  return endOf(b,axis)>value+1e-7;
 })){
  inspect();$('status').textContent='Move items inside the new boundary before shrinking the room.';return;
 }
 if(!i&&room.cells){
  const axis=k==='w'?'x':'y',outer=room.cells.filter(c=>endOf(c,axis)===room[k]);
  if(outer.some(c=>value-c[axis]<300)||room.openings.some(o=>o.axis!==axis&&o.start+o.width>value))return floorMessage('Leave space for each room and doorway.');
  remember();
  for(const c of outer)c[k]=value-c[axis];
  for(const a of room.items)if(service(a)&&a[axis]===room[k])a[axis]=value;
 }else remember();
 target[k]=value;
 for(const [id,next] of moved)Object.assign(room.items.find(a=>a.id===id),next);
 fit();
 commit();
};
$('inspector').onclick=e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.hasAttribute('data-floor-shape'))return startShape();
 if(b.hasAttribute('data-wall-issue')){
  selected=activeRoom=null;partition=+b.dataset.wallIssue;setMode('move');return;
 }
 if(b.dataset.flip||b.hasAttribute('data-convert-door')){
  const door=inspectorDoor(b);
  if(!door||door.locked)return;
  if(!b.dataset.flip)return changeDoor(door,door.double?'door':'double');
  if(mode==='moveDoor')setMode('move');
  remember();door[b.dataset.flip]=!door[b.dataset.flip];commit();return;
 }
 if(b.matches('[data-floor-action],[data-mode],[data-close-door],[data-move-door]'))return floorAction(b);
 const {action:k,issue}=b.dataset;
 if(k)action(k);
 if(issue){selected=+issue;hidden.delete(layer(current()));setMode('move')}
};
