// Cross-sections change slope at projected corners. Work in aisle coordinates
// so that a diagonal aisle measures clearance perpendicular to its centre line.
function clearWidth(aisle){
 const horizontal=aisle.w>=aisle.h,half=Math.max(aisle.w,aisle.h)/2,side=Math.min(aisle.w,aisle.h)/2;
 const stops=new Set([-half,half]);
 const blocks=solids().filter(i=>intersects(i,aisle)).map(i=>{
  const poly=corners(i).map(p=>{
   const [x,y]=localPoint(aisle,p);
   return horizontal?[x,y]:[y,x];
  });
  const edges=poly.map(([x,y],j)=>{
   const [u,v]=poly[(j+1)%4];
   if(x>-half&&x<half)stops.add(x);
   return {x,y,u,v};
  });
  return edges;
 });
 let narrowest=2*side;
 for(const at of stops){
  const spans=[];
  for(const edges of blocks){
   const ys=[];
   for(const {x,y,u,v} of edges){
    if(at<Math.min(x,u)||at>Math.max(x,u))continue;
    if(x===u)ys.push(y,v);
    else ys.push(y+(v-y)*(at-x)/(u-x));
   }
   const low=Math.min(...ys),high=Math.max(...ys);
   if(low<side&&high>-side)spans.push([low,high]);
  }
  let last=-side,free=0;
  for(const [lo,hi] of spans.sort((a,b)=>a[0]-b[0])){
   free=Math.max(free,lo-last);last=Math.max(last,hi);
  }
  narrowest=Math.min(narrowest,Math.max(free,side-last));
 }
 return Math.round(narrowest);
}
function checks(){
 const result=[], blocks=solids();
 const found=(b,a)=>result.some(([x,y])=>x.id===b.id&&y.id===a.id&&x.id!==y.id);
 for(const a of room.items.flatMap(wallPieces)){
  const warning=trackWarning(a),host=a.type==='Door'?wallUnder(a)?.id:null;
  if(warning)result.push([a,a,warning]);
  for(const b of blocks){
   // Walls join each other freely, and a door belongs in its own wall.
   if(a.id===b.id||b.id===host||isWall(a)&&isWall(b)||found(b,a)||solid(a)&&a.id>b.id||a.type==='Window')continue;
   if(service(a)){
    if(distance(a,b)<1&&b.type!=='Wall')result.push([b,a,b.name+' covers '+a.name]);
   }else if(a.type==='Door'?blocksDoor(a,b):intersects(a,b)){
    const detail=a.type==='Walkway'?' · '+clearWidth(a)+' mm clear of '+Math.min(a.w,a.h)+' mm':'';
    result.push([b,a,b.name+(a.type==='Walkway'?' blocks ':a.type==='Door'?' obstructs ':' overlaps ')+a.name+detail]);
   }
  }
 }
 // The outside shape can change after things were placed.
 for(const i of room.items)if(!onFloor(i))result.push([i,i,i.name+' is outside the floor']);
 return result;
}
