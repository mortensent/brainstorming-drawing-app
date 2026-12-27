// A plan in a file or on the server. See shared/places.js.
function startPlaces(){
 Places.start({kind:'floorplan',anchor:()=>$('saved'),id:()=>builtIns.has(activeId)?null:activeId,title:planName,busy:()=>!!drag,
  own(){if(builtIns.has(activeId)||storedVersion===null)createPlan(planName(),room);return save()&&activeId},
  flush:()=>!unsaved||save(),check:d=>{readDocument(d);if(builtIns.has(d.id))d.id=uid('p')},
  write(d){const doc=documentFor(d.id,d.title.slice(0,80)||'Untitled floor',d.layout);writePlan(doc);
   const had=Array.from(planSelect.options).find(o=>o.value===doc.id);if(had)had.textContent=doc.title;else planSelect.add(new Option(doc.title,doc.id))},
  open:id=>{$('files').close();openPlan(id)}});
}
