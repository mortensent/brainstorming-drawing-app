// Local +X runs from the hinge along the closed leaf, +Y along the open leaf.
// Reflecting either axis leaves the opening in exactly the same place.
const openingWidth=d=>d.axis?d.width:quarter(d)%180?d.h:d.w;
const leafWidth=d=>openingWidth(d)/(d.double?2:1);
function doorDepth(d,width=openingWidth(d)){
 if(d.kind==='sliding')return types[doorTypes.sliding][1];
 if(d.kind==='garage')return d.travel??types[doorTypes.garage][1];
 return width/(d.double?2:1);
}
function doorFrame(d){
 const shared=!!d.axis,vertical=d.axis==='x',width=openingWidth(d);
 const angle=shared?(vertical?90:0):d.angle;
 const [x,y]=shared?(vertical?[d.pos,d.start]:[d.start,d.pos]):pivot(d);
 const [u,v]=rotateXY(shared?0:-width/2,shared?0:doorDepth(d)/2,angle);
 const [tx,ty]=rotateXY(1,0,angle);
 const side=(shared?1:-1)*(d.reverseSwing?-1:1),hand=d.reverseHinge?-1:1;
 const offset=d.reverseHinge?width:0;
 return {width,hx:x+u+offset*tx,hy:y+v+offset*ty,ax:tx*hand,ay:ty*hand,bx:-ty*side,by:tx*side};
}
// The opening spans the full width. Each leaf sweeps its own quarter circle.
function doorLeaves(d){
 const frame=doorFrame(d);
 if(!d.double)return [frame];
 const {width,hx,hy,ax,ay}=frame;
 return [{...frame,width:width/2},
  {...frame,width:width/2,hx:hx+ax*width,hy:hy+ay*width,ax:-ax,ay:-ay}];
}
function swingBounds(d,thresholdOnly=false){
 const frame=doorFrame(d),{hx,hy,ax,ay,bx,by}=frame;
 const width=frame.width*(d.kind==='sliding'?2:1);
 const depth=thresholdOnly&&d.kind==='garage'?150:doorDepth(d);
 const cx=hx+(ax*width+bx*depth)/2,cy=hy+(ay*width+by*depth)/2;
 const turn=d.axis?d.axis==='x':quarter(d)%180;
 const w=turn?depth:width,h=turn?width:depth;
 return {x:cx-w/2,y:cy-h/2,w,h,angle:d.angle||0};
}
function blocksDoor(d,obstacle){
 if(!intersects(swingBounds(d,true),obstacle))return false;
 if(d.kind)return true;
 return doorLeaves(d).some(leaf=>blocksLeaf(leaf,obstacle));
}
function blocksLeaf({width,hx,hy,ax,ay,bx,by},obstacle){
 // Clip to the swing quadrant before checking the radius, including rotated furniture.
 let points=corners(obstacle).map(([x,y])=>[(x-hx)*ax+(y-hy)*ay,(x-hx)*bx+(y-hy)*by]);
 for(const axis of [0,1]){
  const clipped=[];
  points.forEach((p,j)=>{
   const q=points[(j+1)%points.length];
   if(p[axis]>=0)clipped.push(p);
   if((p[axis]>=0)!==(q[axis]>=0)){
    const t=p[axis]/(p[axis]-q[axis]);
    clipped.push([p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])]);
   }
  });
  points=clipped;
 }
 return points.some(([x,y],j)=>{
  const [u,v]=points[(j+1)%points.length],dx=u-x,dy=v-y;
  const t=clamp(-(x*dx+y*dy)/(dx*dx+dy*dy||1),0,1);
  return Math.hypot(x+t*dx,y+t*dy)<width-1e-7;
 });
}
// Sliding panels travel one opening width beyond the jamb. Garage tracks
// occupy overhead space, so only the threshold counts as a floor obstruction.
function trackGraphic(d,colour,active,bad){
 const {width:w,hx,hy,ax,ay,bx,by}=doorFrame(d);
 const sliding=d.kind==='sliding',depth=doorDepth(d,w);
 const ink=bad?'#ce542f':active?'#008579':colour;
 const gap=d.axis?'<rect y="-130" width="'+w+'" height="260" fill="transparent"/>':line(0,0,w,0,'#eef3f5',155);
 const arrow=(x,y,u,v)=>{
  const length=Math.min(w*.12,110),angle=Math.atan2(v-y,u-x);
  return line(x,y,u,v,ink,24)+[-.55,.55].map(a=>line(u,v,u-length*Math.cos(angle+a),v-length*Math.sin(angle+a),ink,24)).join('');
 };
 let detail;
 if(sliding){
  detail=`<g class="slide-track">
   <rect width="${w}" y="48" height="92" fill="#cae8eb" stroke="${ink}" stroke-width="20"/>
   <rect x="${w}" width="${w}" y="48" height="92" stroke="${ink}" stroke-width="18" stroke-dasharray="55 30" fill="#75b7bf30"/>
   ${line(0,165,w*2,165,ink,14)}${arrow(.28*w,275,1.72*w,275)}
  </g>`;
 }else{
  const slats=Array.from({length:5},(_,n)=>line(40,depth*(n+1)/6,w-40,depth*(n+1)/6,'#97adba',12)).join('');
  detail=`<g class="garage-track" pointer-events="none">
   <rect width="${w}" height="${depth}" fill="#a5c1d029" stroke="${ink}" stroke-width="18" stroke-dasharray="80 45"/>
   ${slats}${line(45,0,45,depth,ink,22)}${line(w-45,0,w-45,depth,ink,22)}
   ${arrow(w/2,depth*.22,w/2,depth*.78)}
  </g>
  <rect width="${w}" height="150" fill="#d5e5ec" stroke="${ink}" stroke-width="22"/>
  ${line(0,75,w,75,ink,15)}`;
 }
 return `<g transform="matrix(${ax} ${ay} ${bx} ${by} ${hx} ${hy})">
  ${gap}${detail}
  ${active?`<rect x="-30" y="-30" width="${w+60}" height="${depth+60}" fill="none" stroke="#008c80" stroke-width="22" stroke-dasharray="55 35" pointer-events="none"/>`:''}
 </g>`;
}
function trackWarning(d,wall){
 if(!d.kind)return '';
 const travel=swingBounds(d);
 if(d.kind==='sliding'&&wall){
  const from=d.reverseHinge?d.start-d.width:d.start+d.width;
  if(!wallSegments(wall).some(([a,b])=>from>=a&&from+d.width<=b))
   return 'Sliding door needs a clear wall beside the opening. Try reversing the slide.';
 }
 const beside=slideWarning(d);
 if(beside)return beside;
 const b=extent(travel);
 if(b.x<-.01||b.y<-.01||endOf(b,'x')>room.w+.01||endOf(b,'y')>room.h+.01||overVoid(b))
  return d.kind==='garage'?'Garage tracks extend outside the floor.':'Sliding panel travels outside the floor.';
 return '';
}
function doorStyleControls(d,index,disabled){
 const style=doorStyle(d);
 const options=Object.entries(doorTypes).map(([kind,name])=>
  `<option value="${kind}" ${kind===style?'selected':''}>${name}</option>`).join('');
 return `<div class="fields"><label class="wide">Door type<select style="width:100%" data-door-style ${disabled}>${options}</select></label>
 ${style==='garage'?`<label class="wide">Overhead travel · mm<input data-travel type="number" min="300" max="20000" value="${doorDepth(d)}" ${disabled}></label>`:''}</div>`;
}
function changeDoor(door,style,travel=door.travel){
 if(!door||door.locked)return;
 if(mode==='moveDoor')setMode('move');
 const spec={...door,double:style==='double',kind:['garage','sliding'].includes(style)?style:undefined};
 if(style==='garage')spec.travel=travel??types[doorTypes.garage][1];
 else delete spec.travel;
 if(door.axis){
  remember();Object.assign(door,spec);
 }else{
  const next=resizeDoor(door,openingWidth(door),spec),bounds=extent(next);
  if(bounds.x<-.000001||bounds.y<-.000001||endOf(bounds,'x')>room.w+.000001||endOf(bounds,'y')>room.h+.000001||overVoid(bounds))
   return floorMessage('The new door needs more space. Move the opening or reduce its dimensions.');
  if(wallUnder(door)&&!wallUnder(next))return floorMessage('That door is too wide for its wall.');
  if(door.name===doorTypes[doorStyle(door)])next.name=doorTypes[style];
  remember();Object.assign(door,next);
 }
 if(style!=='garage')delete door.travel;
 commit();
}
function inspectorDoor(el){
 const index=el.closest('[data-door-index]').dataset.doorIndex;
 return index===''?current():openings(edges[partition])[+index];
}
function doorGraphic(d,colour,active=false,bad=false){
 if(d.kind)return trackGraphic(d,colour,active,bad);
 const {width,hx,hy,ax,ay,bx,by}=doorFrame(d);
 const shared=!!d.axis;
 const gap=shared?'<rect y="-130" width="'+width+'" height="260" fill="transparent"/>':line(0,0,width,0,'#eef3f5',155);
 const arc=shared?'#668196':colour;
 const base=`<g transform="matrix(${ax} ${ay} ${bx} ${by} ${hx} ${hy})">
  ${gap}
  ${active?`<rect x="-30" y="-30" width="${width+60}" height="${leafWidth(d)+60}" fill="none" stroke="#008c80" stroke-width="22" stroke-dasharray="55 35" pointer-events="none"/>`:''}
 </g>`;
 return base+doorLeaves(d).map(({width:w,hx,hy,ax,ay,bx,by})=>`<g transform="matrix(${ax} ${ay} ${bx} ${by} ${hx} ${hy})">
  <path class="swing" d="M0 0V${w} A${w} ${w} 0 0 0 ${w} 0" stroke="${arc}" stroke-width="16" stroke-dasharray="45 30" fill="${bad?'#ee75512b':shared?'transparent':'#68839810'}"/>
  ${line(0,0,0,w,colour,shared?36:50)}
  <circle r="49" fill="${colour}"/>
 </g>`).join('');
}
function doorButtons(d,index=''){
 const disabled=d.locked?'disabled':'';
 const controls=doorStyleControls(d,index,disabled);
 if(d.kind)return `<div data-door-index="${index}">${controls}
  <p>${d.kind==='sliding'?'Keep '+openingWidth(d)+' mm of wall clear for the panel.':'Only the threshold is checked for floor obstructions. Check overhead clearance separately.'}</p>
  <div class="row"><button data-flip="reverseSwing" ${disabled}>${d.kind==='garage'?'Flip tracks':'Flip wall side'}</button>
  ${d.kind==='sliding'?`<button data-flip="reverseHinge" ${disabled}>Reverse slide</button>`:''}</div></div>`;
 return `<div data-door-index="${index}">${controls}
  <p>${d.double?'2 × '+leafWidth(d)+' mm leaves':'Single leaf · '+leafWidth(d)+' mm'}</p>
  <div class="row"><button data-convert-door ${disabled}>${d.double?'Make single':'Make double'}</button>
  </div><div class="row">
  <button data-flip="reverseSwing" ${disabled}>Flip swing</button>
  ${d.double?'':`<button data-flip="reverseHinge" ${disabled}>Swap hinges</button>`}
 </div></div>`;
}
function openingControls(o,index,wall){
 const opensInto=(wall.axis==='x')!==!!o.reverseSwing?wall.a:wall.b;
 return `<h3>Doorway ${index+1}</h3><p>${o.kind==='garage'?'Tracks in':o.kind==='sliding'?'Panel in':'Opens into'} ${esc(room.names[opensInto.id])}</p>
  <div class="fields">${floorInput('offset-'+index,'Offset · mm',o.start-wall.lo)}${floorInput('width-'+index,'Width · mm',o.width,300)}</div>
  ${doorButtons(o,index)}
  <div class="row"><button data-move-door="${index}">Move to wall</button><button data-close-door="${index}">Close opening</button></div>`;
}
// Resize about the midpoint of the threshold, even for angled or outward-opening doors.
function resizeDoor(d,width,spec=d){
 const old=doorFrame(d),depth=doorDepth(spec,width);
 const [dx,dy]=rotateXY(0,-depth/2,d.angle);
 const turn=quarter(d)%180;
 const next={...spec,w:turn?depth:width,h:turn?width:depth};
 centreOn(next,[old.hx+old.ax*old.width/2+dx,old.hy+old.ay*old.width/2+dy]);
 return next;
}
function dragDoor(x,y){
 const {opening,offset,min,max}=drag;
 const start=clamp(snap((opening.axis==='x'?y:x)+offset),min,max);
 if(start===opening.start)return;
 if(!drag.moved){remember();drag.moved=true}
 opening.start=start;render();
}
function placeOpening(index,x,y,source=null){
 const wall=edges[index],width=source?.width??types[chosenPart][0];
 const mid=wall.axis==='x'?y:x;
 const start=clamp(Math.round(mid-width/2),wall.lo,wall.hi-width);
 if(wall.hi-wall.lo<width||openings(wall).some(o=>o!==source&&start<o.start+o.width&&start+width>o.start))
  return floorMessage('Choose a clear section of wall at least '+width+' mm long.');
 remember();
 const door=source||doorSpec(chosenPart);
 Object.assign(door,{axis:wall.axis,pos:wall.pos,start,width});
 if(!source)room.openings.push(door);
 partition=index;selected=activeRoom=null;setMode('move');save();
}
