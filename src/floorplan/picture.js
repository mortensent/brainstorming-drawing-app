// Side quest puts plans on slides. It opens this page out of sight with ?picture and asks for a plan;
// the answer is its drawing, one part for each layer, so a slide can switch the layers on and off.
// Nothing is saved or changed here: the current plan stays the current plan.
const pictureMode=new URLSearchParams(location.search).has('picture')&&parent!==window;
function planPicture(id){
 const raw=localStorage.getItem(planPrefix+id),built=builtIns.has(id);
 if(raw===null&&!built)throw Error('This plan is no longer in Floorplan.');
 const old=built&&raw===null&&localStorage.getItem('floorplan.prototype.'+id);
 room=raw!==null?readDocument(JSON.parse(raw)).layout:old?validateLayout(JSON.parse(old)):sample(id);
 selected=null;roomPicked=false;mode='picture';measure=[];activeRoom=null;partition=null;
 const kinds=[...new Set(room.items.map(layer))].filter(k=>k!=='Layout');
 hidden.clear();for(const k of kinds)hidden.add(k);
 draw([]);
 const base=svg.innerHTML;hidden.clear();
 const layers=kinds.map(k=>({name:k,color:services[k]?.[1]||'#38866e',names:room.items.filter(i=>layer(i)===k).map(i=>i.name),svg:room.items.filter(i=>layer(i)===k).map(i=>shape(i,false)).join('')}));
 return {plan:id,title:raw!==null?JSON.parse(raw).title||id:id,x:-850,y:-750,w:room.w+1150,h:room.h+1050,base,layers};
}
function planList(){
 const own=[];
 for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k.startsWith(planPrefix))try{const d=JSON.parse(localStorage.getItem(k));own.push({id:d.id,title:d.title})}catch{}}
 return [...own,...[...builtIns].filter(id=>!own.some(p=>p.id===id)&&!id.startsWith('Blank')).map(id=>({id,title:id,example:true}))];
}
function servePictures(){
 addEventListener('message',e=>{
  if(e.source!==parent||e.origin!==location.origin||!e.data?.floorplan)return;
  const {n,get}=e.data;let answer;
  try{answer=get?{picture:planPicture(get)}:{list:planList()}}catch(x){answer={error:x.message}}
  parent.postMessage({floorplan:1,n,...answer},location.origin);
 });
 parent.postMessage({floorplan:1,ready:true},location.origin);
}
