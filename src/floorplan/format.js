// Check imported values before using them in the SVG or replacing the live layout.
function readDocument(doc){
 if(doc?.schemaKind!=='floorplan'||doc.schemaVersion!==1||typeof doc.title!=='string')
  throw Error('Choose a Floorplan JSON backup.');
 return {title:doc.title,layout:validateLayout(doc.layout)};
}
function validateLayout(layout){
 const ensure=ok=>{if(!ok)throw Error('Invalid floor plan data.')};
 const positive=n=>Number.isFinite(n)&&n>0;
 const validId=n=>Number.isSafeInteger(n)&&n>0&&n<Number.MAX_SAFE_INTEGER;
 const dimensions=a=>positive(a.w)&&positive(a.h);
 function checkDoor(d){
  ensure(d.kind===undefined||['garage','sliding'].includes(d.kind));
  if(d.travel!==undefined)ensure(positive(d.travel));
 }
 ensure(layout&&dimensions(layout)&&Array.isArray(layout.items));
 ensure(validShape(layout));
 const ids=new Set();
 for(const i of layout.items){
  ensure(i&&validId(i.id)&&!ids.has(i.id));
  ids.add(i.id);
  ensure(typeof i.type==='string'&&Object.hasOwn(types,i.type)&&typeof i.name==='string');
  ensure([i.x,i.y,i.w,i.h,i.angle,i.height].every(Number.isFinite));
  ensure(service(i)?i.w===0&&i.h===0:dimensions(i));
  ensure(i.axis===undefined&&(i.kind===undefined||i.type==='Door'));
  checkDoor(i);
 }
 if(layout.cells===undefined){
  ensure(layout.names===undefined&&layout.openings===undefined);
  return layout;
 }
 const {cells,names,openings:doors}=layout;
 ensure(Array.isArray(cells)&&cells.length&&names&&typeof names==='object'&&Array.isArray(doors));
 const rooms=new Set();
 let total=0;
 for(const c of cells){
  ensure(c&&validId(c.id)&&typeof names[c.id]==='string'&&dimensions(c));
  ensure(Number.isFinite(c.x)&&Number.isFinite(c.y)&&c.x>=0&&c.y>=0);
  ensure(c.x+c.w<=layout.w&&c.y+c.h<=layout.h);
  rooms.add(c.id);total+=c.w*c.h;
 }
 const boxes=placeBoxes(layout.shape||[{id:1,w:layout.w,h:layout.h}]),[left,top]=lowest(boxes);
 for(const b of boxes){b.x-=left;b.y-=top}
 ensure(cells.every(c=>boxes.reduce((n,b)=>{const o=overlap(b,c);return n+(o?o.w*o.h:0)},0)===c.w*c.h));
 ensure(total===boxes.reduce((n,b)=>n+b.w*b.h,0)&&rooms.size===Object.keys(names).length);
 for(let i=0;i<cells.length;i++)for(let j=0;j<i;j++){
  const a=cells[i],b=cells[j];
  ensure(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y);
 }
 const walls=partitions(cells);
 for(const o of doors){
  ensure(o&&Number.isFinite(o.start)&&positive(o.width)&&walls.some(e=>belongs(o,e)));
  checkDoor(o);
  ensure(!doors.some(b=>o!==b&&o.axis===b.axis&&o.pos===b.pos&&o.start<b.start+b.width&&o.start+o.width>b.start));
 }
 return layout;
}
