let shellUp=false;function shellReady(){return shellUp}
// The plan fills the window. Sizes and the first actions sit beside the item,
// distances are drawn on the plan, and Details holds the rest.
const store_=k=>{try{return localStorage.getItem(k)}catch{return null}},keep_=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
const panel_=$('right'),detailsOpen=()=>panel_.classList.contains('drawer-open');
function openDetails(){UI.close();panel_.classList.add('drawer-open');UI.placeBar()}
function closeDetails(){panel_.classList.remove('drawer-open');UI.placeBar();shellBar()}
Phone.init({panel:panel_,open:openDetails,close:closeDetails,refresh:()=>render(),pinned:()=>store_('floorplan.pin')==='1',pin:on=>{keep_('floorplan.pin',on?'1':'0');if(on)openDetails()}});
function planDistances(){
 svg.querySelector('#planDistances')?.remove();
 const i=current();if(!i||service(i)||drag?.rotate||['Door','Window','Walkway'].includes(i.type)||mode!=='move'||isWall(i)&&tilt(i))return;
 const b=extent(i),cy=b.y+b.h/2,cx=b.x+b.w/2,others=solids().filter(a=>a.id!==i.id&&visible(a)&&(isWall(a)?!tilt(a):!isWall(i))).map(a=>extent(a));
 // To the nearest thing on each side: another item, or the outer wall.
 const across=others.filter(o=>o.y<cy&&o.y+o.h>cy),down=others.filter(o=>o.x<cx&&o.x+o.w>cx);
 const left=Math.max(0,...across.filter(o=>o.x+o.w<=b.x+1).map(o=>o.x+o.w)),right=Math.min(room.w,...across.filter(o=>o.x>=b.x+b.w-1).map(o=>o.x));
 const top=Math.max(0,...down.filter(o=>o.y+o.h<=b.y+1).map(o=>o.y+o.h)),bottom=Math.min(room.h,...down.filter(o=>o.y>=b.y+b.h-1).map(o=>o.y));
 const s=Math.max(room.w/8000,room.h/5500)/zoom,part=(x,y,X,Y)=>{const d=Math.round(Math.hypot(X-x,Y-y));if(d<30)return'';const mx=(x+X)/2,my=(y+Y)/2,w=String(d).length*82*s+90*s;
  return `<path d="M${x} ${y}L${X} ${Y}" stroke="#0d9488" stroke-width="${16*s}" stroke-dasharray="${50*s} ${38*s}" fill="none"/>`+(d>w*1.1||y!==Y&&d>190*s?`<rect x="${mx-w/2}" y="${my-85*s}" width="${w}" height="${170*s}" rx="${40*s}" fill="white"/>${label(mx,my,String(d),125*s,'#0f766e')}`:'')};
 const g=document.createElementNS('http://www.w3.org/2000/svg','g');g.id='planDistances';g.setAttribute('pointer-events','none');
 // A wall only needs the clear space on either side of it.
 const sides=!isWall(i)||b.h>b.w,ends=!isWall(i)||b.w>=b.h;
 g.innerHTML=(sides?part(left,cy,b.x,cy)+part(b.x+b.w,cy,right,cy):'')+(ends?part(cx,top,cx,b.y)+part(cx,b.y+b.h,cx,bottom):'');
 const handle=$('rotateHandle')||$('wallHandles');handle?svg.insertBefore(g,handle):svg.append(g);clearDistances(g);
}
// A figure on a distance slides along its line until it is clear of the names on the plan.
function clearDistances(g){
 const names=[...svg.querySelectorAll('text')].filter(t=>!g.contains(t)).map(t=>t.getBoundingClientRect()),k=svg.getScreenCTM().a;
 for(const box of g.querySelectorAll('rect')){
  const [x,y,X,Y]=box.previousElementSibling.getAttribute('d').match(/-?[\d.]+/g).map(Number),up=x===X,b=box.getBoundingClientRect(),room=(Math.hypot(X-x,Y-y)*k-(up?b.height:b.width))/2;
  const hits=d=>names.some(n=>{const l=b.left+(up?0:d),t=b.top+(up?d:0);return n.left<l+b.width+3&&n.right>l-3&&n.top<t+b.height+3&&n.bottom>t-3});
  if(!hits(0))continue;
  for(let d=4;d<room;d+=4){const to=!hits(d)?d:!hits(-d)?-d:0;if(!to)continue;const by=up?`translate(0 ${to/k})`:`translate(${to/k} 0)`,t=box.nextElementSibling;box.setAttribute('transform',by);t.setAttribute('transform',by+' '+(t.getAttribute('transform')||''));break}
 }
}
// The bar keeps off names, distances and, where it can, the other items.
function planAround(){
 const box=e=>e.getBoundingClientRect(),i=current(),own=i&&svg.querySelector('[data-id="'+i.id+'"]'),near={hard:[],soft:[box($('checkPill'))]};
 for(const t of svg.querySelectorAll('text'))if(!own?.contains(t))near.hard.push(box(t));
 for(const r of svg.querySelectorAll('#planDistances rect'))near.hard.push(box(r));
 for(const t of svg.querySelectorAll('[data-id]'))if(t!==own){const r=box(t);if(r.width<600)near.soft.push(r)}
 return near;
}
function shellBar(){
 const i=current(),btn=(k,l,t='')=>`<button type="button" data-bar="${k}" title="${t||l}">${l}</button>`,sep='<i class="ui-sep"></i>',tail=sep+`<button type="button" data-bar="details" aria-pressed="${detailsOpen()}">Details</button>`;
 const num=(k,l,v)=>`<label class="ui-value"><small>${l}</small><input type="number" data-size="${k}" value="${v}" aria-label="${l==='W'?'Width':'Depth'} in mm"></label>`;
 let html='',rect=null;
 if(mode==='wall')return wallBar();
 if(mode!=='move')html='';
 else if(isWall(i)){
  const l=wallLine(i),field=(k,name,full,v)=>`<label class="ui-value"><small>${name}</small><input type="number" data-size="${k}" value="${Math.round(v)}" aria-label="${full} in mm"></label>`;
  html=`<span class="ui-name">${esc(i.name)}</span>`+field('length','Length','Length',l.length)+field('thick','Thick','Thickness',l.t)+btn('addDoor','＋ Door')+btn('addWindow','＋ Window')+
   (wallJoined(i)?`<button type="button" data-bar="detach" aria-pressed="${wallLoose===i.id}" title="Move this wall without the walls it joins">Detach</button>`:'')+btn('lock',i.locked?'Unlock':'Lock')+btn('delete','Remove','Remove with its doors and windows')+tail;
  rect=()=>svg.querySelector('[data-id="'+i.id+'"]')?.getBoundingClientRect();
 }
 else if(i){
  html=`<span class="ui-name">${esc(i.name)}</span>`+(service(i)?'':isOpening(i)?num('w','W',Math.round(openWidth(i))):num('w','W',i.w)+num('h','D',i.h))+(service(i)?'':lineUnder(i)?i.type==='Door'?btn('rotate','Flip','Open the other way (Space)'):'':btn('rotate','⟳ 90°','Rotate (Space)'))+btn('lock',i.locked?'Unlock':'Lock')+(!service(i)&&solid(i)?btn('near','Services','Nearest power, network, air and water'):'')+btn('copy','Duplicate')+btn('delete','Remove')+tail;
  rect=()=>{ // clear of the rotate handle as well as the item
   const a=svg.querySelector('[data-id="'+i.id+'"]')?.getBoundingClientRect(),h=$('rotateHandle')?.getBoundingClientRect();if(!a||!h)return a;
   const top=Math.min(a.top,h.top),bottom=Math.max(a.bottom,h.bottom);return{left:a.left,right:a.right,width:a.width,top,bottom}};
 }else if(room.cells&&edges[partition]){
  html=`<span class="ui-name">Shared wall</span><button data-floor-action="door">＋ Doorway</button><button data-floor-action="double">＋ Double doors</button>`+tail;
  rect=()=>svg.querySelector('[data-wall="'+partition+'"]')?.getBoundingClientRect();
 }else if(room.cells&&activeRoom&&roomPicked){
  html=`<span class="ui-name">${esc(room.names[activeRoom])}</span>`+'<button type="button" class="phone-only" data-bar="insert">＋ Insert</button>'+btn('splitX','Split ↔')+btn('splitY','Split ↕')+tail;
  rect=()=>{const c=room.cells&&parts(activeRoom)[0];if(!c)return null;const m=svg.getScreenCTM(),x=c.x*m.a+m.e,y=c.y*m.d+m.f;return{left:x,right:x+c.w*m.a,width:c.w*m.a,top:y+70,bottom:y+c.h*m.d}};
 }
 UI.select(String(selected??partition??activeRoom),html,root=>{
  for(const f of root.querySelectorAll('[data-size]'))f.onchange=()=>{const field=$('properties').querySelector('[data-field="'+f.dataset.size+'"]');if(!field)return;field.value=f.value;field.dispatchEvent(new Event('change',{bubbles:true}));const now=current(),l=isWall(now)&&wallLine(now);f.value=l?Math.round(f.dataset.size==='length'?l.length:l.t):isOpening(now)?Math.round(openWidth(now)):now?.[f.dataset.size]??f.value};
  root.onclick=e=>{const b=e.target.closest('button');if(!b)return;
   if(b.dataset.floorAction)return floorAction(b);
   const k=b.dataset.bar;
   if(k==='details')return detailsOpen()?(keep_('floorplan.pin','0'),closeDetails()):(openDetails(),shellBar());
   if(k==='insert')return openCatalogue();
   if(k==='near'){UI.open(b,$('distances').innerHTML,{width:230,label:'Nearest connections'});return}
   if(k==='addDoor')return addToWall('Door');
   if(k==='addWindow')return addToWall('Window');
   if(k==='detach'){wallLoose=wallLoose===i.id?null:i.id;return shellBar()}
   if(k.startsWith('split'))return setMode(k);
   action(k)};
  if(i?.locked)root.querySelectorAll('[data-size],[data-bar=rotate],[data-bar=delete]').forEach(x=>x.disabled=true);
 },rect,planAround);
}
svg.addEventListener('pointerup',()=>{roomPicked=true;setTimeout(shellBar)});
function shellRender(issues){
 planDistances();shellBar();
 const pill=$('checkPill');pill.textContent=issues.length?issues.length+(issues.length===1?' conflict':' conflicts'):'✓ No conflicts';pill.classList.toggle('bad',!!issues.length);
 // Hints appear only while placing, measuring or turning something.
 $('status').dataset.quiet=String(mode==='move'&&!drag?.rotate&&!drag?.opening&&!drag?.note);
 statusText=$('status').textContent;
 $('roomsButton').hidden=!room.cells;
 const i=current();Phone.title(i?i.name:room.cells&&edges[partition]?'Shared wall':room.cells&&activeRoom?room.names[activeRoom]:planName());
 if(Phone.pinned)panel_.classList.add('drawer-open');
}
let statusText='';
new MutationObserver(()=>{if($('status').textContent===statusText)return;$('status').dataset.quiet='false';clearTimeout(shellRender.t);shellRender.t=setTimeout(()=>{if(mode==='move'&&!drag)$('status').dataset.quiet='true'},4500)}).observe($('status'),{childList:true,characterData:true,subtree:true});
$('checkPill').onclick=()=>{openDetails();$('report').scrollIntoView({block:'nearest'})};
const layersBox=$('layers'),roomBox=$('roomList'),spare=$('spare');
$('layersButton').onclick=e=>UI.open(e.currentTarget,layersBox,{width:220,label:'Layers',onclose:()=>spare.append(layersBox)});
$('roomsButton').onclick=e=>UI.open(e.currentTarget,roomBox,{width:250,label:'Rooms',onclose:()=>spare.append(roomBox)});
roomBox.addEventListener('click',e=>{if(e.target.closest('[data-zone]')){roomPicked=true;UI.close();shellBar()}});
$('findButton').onclick=e=>UI.finder(e.currentTarget,'Find an item, room or command',q=>[
 ...room.items.filter(i=>i.name.toLowerCase().includes(q)).map(i=>({label:i.name,kind:service(i)?'Service':'Item',fn:()=>{selected=i.id;setMode('move')}})),
 ...(room.cells?zones().filter(z=>room.names[z].toLowerCase().includes(q)).map(z=>({label:room.names[z],kind:'Room',fn:()=>{selectRoom(z);roomPicked=true;shellBar()}})):[]),
 ...[['Insert a part','browse'],['Draw walls','wallButton'],['Measure a distance','measureButton'],['Room size','sizeButton'],['Show or hide layers','layersButton'],['Plans, backups and recovery','fileMenu'],['Layout checks','checkPill'],['Undo','undo'],['Redo','redo'],...($('reset').hidden?[]:[['Reset to the original','reset']])].filter(c=>c[0].toLowerCase().includes(q)).map(([label,id])=>({label,kind:'Command',fn:()=>$(id).click()}))]);
// A phone keeps one row at the top; the rest is behind ⋯.
$('moreButton').onclick=e=>{
 const p=UI.open(e.currentTarget,'<div class="more-list">'+[['Find an item or command','findButton'],...(room.cells?[['Rooms','roomsButton']]:[]),['Layers','layersButton'],['Room size','sizeButton'],['Layout checks','checkPill'],['File','fileMenu']].map(([l,id])=>`<button type="button" data-for="${id}">${l}</button>`).join('')+'</div>',{width:230,label:'More'});
 if(p)p.onclick=v=>{const b=v.target.closest('[data-for]');if(b){UI.close();$(b.dataset.for).click()}};
};
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();$('findButton').click()}});
$('sizeButton').addEventListener('click',()=>{openDetails();setMode('move')});
addEventListener('resize',()=>UI.placeBar());
if(Phone.pinned)openDetails();
backLayers.push(()=>{if(wallChain){endChain();render();return true}if(mode!=='move'){setMode('move');return true}},()=>{if(detailsOpen()){keep_('floorplan.pin','0');closeDetails();return true}});
shellUp=true;
