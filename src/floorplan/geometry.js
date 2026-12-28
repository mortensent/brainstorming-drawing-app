// Saved quarter turns already swap w and h. Keep that convention and apply
// only the remaining angle to the rectangle and its local axes.
const quarter=i=>Math.round((i.angle||0)/90)*90;
const tilt=i=>(i.angle||0)-quarter(i);
const radians=a=>a*Math.PI/180;
const degrees=a=>a*180/Math.PI;
const normalAngle=a=>((Math.round((a%360)*10)+3600)%3600)/10;
function snapAngle(a){
 const nearest=Math.round(a/45)*45;
 return normalAngle(Math.abs(a-nearest)<=2+1e-8?nearest:a);
}
function rotateXY(x,y,a){
 const t=radians(a),c=Math.cos(t),s=Math.sin(t);
 return [x*c-y*s,x*s+y*c];
}
function pivot(i){
 if(i.type==='Window')return i.w>=i.h?[i.x+i.w/2,i.y]:[i.x,i.y+i.h/2];
 return [i.x+i.w/2,i.y+i.h/2];
}
function centreOn(i,[x,y]){
 const [cx,cy]=pivot(i);
 i.x+=x-cx;i.y+=y-cy;
}
function corners(i){
 const [cx,cy]=pivot(i);
 return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>{
  const [x,y]=rotateXY(a*i.w/2,b*i.h/2,tilt(i));
  return [cx+x,cy+y];
 });
}
function extent(i){
 const [cx,cy]=pivot(i),t=radians(tilt(i)),c=Math.abs(Math.cos(t)),s=Math.abs(Math.sin(t));
 const w=i.w*c+i.h*s,h=i.h*c+i.w*s;
 return {x:cx-w/2,y:cy-h/2,w,h};
}
function rotated(i,angle,centre=pivot(i)){
 const next={...i,angle:normalAngle(angle)};
 if((quarter(next)-quarter(i))%180)[next.w,next.h]=[i.h,i.w];
 centreOn(next,centre);
 return confine(next)?next:null;
}
function rotateSelection(angle){
 const i=current();
 if(!i||i.locked||service(i))return;
 if(lineUnder(i)){
  if(i.type==='Door'){remember();i.reverseSwing=!i.reverseSwing;commit()}
  return;
 }
 const next=rotated(i,angle);
 if(!next)return floorMessage('That rotation does not fit within the floor.');
 if(next.angle===i.angle)return;
 remember();Object.assign(i,next);commit();
}
function localPoint(i,[x,y]){
 const [cx,cy]=pivot(i);
 return rotateXY(x-cx,y-cy,-tilt(i));
}
function pointDistance(i,p){
 const [x,y]=localPoint(i,p);
 return Math.hypot(Math.max(0,Math.abs(x)-i.w/2),Math.max(0,Math.abs(y)-i.h/2));
}
function distance(a,b){
 if(!a.w&&!a.h)return pointDistance(b,pivot(a));
 if(!b.w&&!b.h)return pointDistance(a,pivot(b));
 if(intersects(a,b))return 0;
 return Math.min(...corners(a).map(p=>pointDistance(b,p)),...corners(b).map(p=>pointDistance(a,p)));
}
// Separating axes of both rectangles. Edge contact alone is allowed.
function intersects(a,b){
 const [ax,ay]=pivot(a),[bx,by]=pivot(b);
 for(const box of [a,b]){
  const [x,y]=rotateXY(bx-ax,by-ay,-tilt(box)),other=box===a?b:a;
  const t=radians(tilt(other)-tilt(box)),c=Math.abs(Math.cos(t)),s=Math.abs(Math.sin(t));
  if(2*Math.abs(x)>=box.w+c*other.w+s*other.h-1e-7||
     2*Math.abs(y)>=box.h+s*other.w+c*other.h-1e-7)return false;
 }
 return true;
}
function confine(i){
 if(isWall(i)){
  // A wall may run right up to, or along, the outside wall.
  const {a,b}=wallLine(i),shift=(k,max)=>{const lo=Math.min(a[k],b[k]),hi=Math.max(a[k],b[k]);return hi-lo>max+1e-7?null:lo<0?-lo:hi>max?max-hi:0};
  const dx=shift(0,room.w),dy=shift(1,room.h);
  if(dx===null||dy===null)return false;
  i.x+=dx;i.y+=dy;return true;
 }
 const {w,h}=extent(i);
 if(w>room.w+1e-7||h>room.h+1e-7)return false;
 const [cx,cy]=pivot(i),windowLine=i.type==='Window'&&!tilt(i);
 const dx=windowLine&&i.h>i.w?0:w/2,dy=windowLine&&i.w>=i.h?0:h/2;
 centreOn(i,[clamp(cx,dx,room.w-dx),clamp(cy,dy,room.h-dy)]);
 return !room.shape||keepOnFloor(i,dx,dy);
}
