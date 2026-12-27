// Keep the original five slots readable. Named plans use a separate key per
// document, so creating a plan or importing a file never replaces an example.
const planPrefix='floorplan.plan.';
const planSelect=$('plan');
const builtIns=new Set(Array.from(planSelect.options,o=>o.value));
const planName=()=>planSelect.selectedOptions[0].textContent;
const uid=prefix=>prefix+Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(36)).join('-');
let activeId,storedVersion,unsaved=false;
function toast(message){
 if($('files').open)$('fileFeedback').textContent=message;
 else $('status').textContent=message;
}
function documentFor(id,title,layout){
 return {schemaKind:'floorplan',schemaVersion:1,id,title,layout};
}
function snapshot(){return documentFor(activeId,planName(),room)}
function downloadPlan(){
 const filename=planName().replace(/[^a-z0-9_-]+/gi,'-').slice(0,80);
 download(filename+'.floorplan.json',JSON.stringify(snapshot(),null,2),'application/json');
}
function writePlan(doc){
 localStorage.setItem(planPrefix+doc.id,JSON.stringify(doc));
 checkpoint('floorplan',doc);
}
function save(){
 $('undo').disabled=!historyStack.length;$('redo').disabled=!redoStack.length;
 const doc=snapshot();
 try{
  const stored=localStorage.getItem(planPrefix+activeId);
  if(stored!==storedVersion)throw Error('This plan changed in another tab.');
  const next=JSON.stringify(doc);
  if(next!==storedVersion)writePlan(doc);
  storedVersion=next;
  unsaved=false;
  $('saved').textContent='Saved locally';
  $('saved').classList.remove('failure');
  saveAlert('');
  return true;
 }catch(e){
  unsaved=true;
  $('saved').textContent='Unsaved changes';
  $('saved').classList.add('failure');
  saveAlert('Floorplan could not save. '+e.message,downloadPlan,save);
  return false;
 }
}
function activate(id,layout,raw){
 activeId=id;room=layout;storedVersion=raw;
 planSelect.value=id;historyStack=[];redoStack=[];drag=null;hidden.clear();
 serial=Math.max(serial,...room.items.map(i=>i.id));
 activeRoom=room.cells?.[0]?.id;partition=null;
 selected=null;roomPicked=false;
 $('reset').hidden=!builtIns.has(id);
 $('undo').disabled=$('redo').disabled=true;
 document.title=planName()+' · Floorplan';
 $('saved').textContent=raw?'Saved locally':'Local plan';
 $('saved').classList.remove('failure');
 unsaved=false;saveAlert('');
 fit();setMode('move');
 try{localStorage.setItem('floorplan.current',id)}catch{}
}
function resetPlan(){
 if(!builtIns.has(activeId))return;
 remember();
 room=sample(activeId);
 selected=null;roomPicked=false;
 activeRoom=room.cells?.[0]?.id;partition=null;hidden.clear();
 fit();setMode('move');save();
}
function openPlan(id){
 if(unsaved){planSelect.value=activeId;return toast('Back up or save your changes before switching.')}
 try{
  const raw=localStorage.getItem(planPrefix+id);
  let layout;
  if(raw!==null)layout=readDocument(JSON.parse(raw)).layout;
  else if(builtIns.has(id)){
   const old=localStorage.getItem('floorplan.prototype.'+id);
   layout=old===null?sample(id):validateLayout(JSON.parse(old));
  }else throw Error('This plan is no longer available.');
  activate(id,layout,raw);
  // A reload may have interrupted the last asynchronous recovery write.
  if(raw)checkpoint('floorplan',snapshot());
 }catch(e){
  if(activeId)planSelect.value=activeId;
  else{
   // Never save a fallback over a document that could not be read.
   const fallback=uid('p');
   planSelect.add(new Option('Temporary plan',fallback));
   activate(fallback,sample('Blank floor'),null);
  }
  toast('Cannot open this plan. '+e.message);
 }
}
function createPlan(title,layout){
 const names=new Set(Array.from(planSelect.options,o=>o.textContent));
 const base=title.trim().slice(0,80)||'Untitled floor';
 let name=base;
 for(let n=2;names.has(name);n++)name=base+' ('+n+')';
 const doc=documentFor(uid('p'),name,layout);
 try{writePlan(doc)}
 catch(e){throw Error('Cannot create a local plan. '+e.message)}
 planSelect.add(new Option(name,doc.id));
 $('files').close();
 activate(doc.id,layout,JSON.stringify(doc));
}
function startPlans(){
 let chosen='Workshop';
 try{
  for(let i=0;i<localStorage.length;i++){
   const key=localStorage.key(i);
   if(!key.startsWith(planPrefix))continue;
   const id=key.slice(planPrefix.length);
   if(builtIns.has(id))continue;
   try{
    const doc=JSON.parse(localStorage.getItem(key));
    if(doc.id===id&&typeof doc.title==='string')planSelect.add(new Option(doc.title,id));
   }catch{} // One damaged record must not hide the rest of the library.
  }
  const last=localStorage.getItem('floorplan.current');
  if(Array.from(planSelect.options).some(o=>o.value===last))chosen=last;
 }catch{}
 const url=new URL(location.href);
 if(url.searchParams.has('floor')){
  chosen='Whole floor';
  url.searchParams.delete('floor');
  history.replaceState(null,'',url);
 }
 openPlan(chosen);
}
planSelect.onchange=()=>openPlan(planSelect.value);
$('fileMenu').onclick=()=>{
 $('fileFeedback').textContent='';
 $('planTitle').value='';
 $('startFrom').value='copy';
 $('fileSummary').textContent=planName()+' · '+(room.w*room.h/1e6).toFixed(1)+' m² · '+room.items.length+' items';
 $('planPlaces').replaceChildren(...Places.menu().map(m=>{const b=document.createElement('button');b.type='button';b.textContent=m.label;b.onclick=()=>{$('files').close();m.fn()};return b}));
 $('files').showModal();
};
$('createPlan').onsubmit=e=>{
 e.preventDefault();
 const source=$('startFrom').value;
 if(!$('planTitle').value.trim())return toast('Enter a plan name.');
 if(unsaved&&source!=='copy')return toast('Save a copy of the current plan first.');
 try{createPlan($('planTitle').value,source==='copy'?room:sample(source))}
 catch(error){toast(error.message)}
};
$('exportPlan').onclick=downloadPlan;
$('recoverPlan').onclick=()=>{
 if(unsaved)return toast('Save a copy of the current plan first.');
 $('files').close();
 recoverCopies('floorplan',doc=>createPlan(doc.title,readDocument(doc).layout));
};
$('importPlan').onclick=()=>$('planFile').click();
$('planFile').onchange=async e=>{
 const file=e.target.files[0];if(!file)return;
 e.target.value='';
 try{
  const doc=readDocument(JSON.parse(await file.text()));
  if(unsaved)return toast('Save a copy of the current plan first.');
  createPlan(doc.title,doc.layout);
 }catch(error){toast('Cannot open backup. '+error.message)}
};
window.addEventListener('beforeunload',e=>{
 if(unsaved){e.preventDefault();e.returnValue=''}
});
