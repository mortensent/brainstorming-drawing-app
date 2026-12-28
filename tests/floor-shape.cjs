// The outside shape of a floor: joined boxes drawn, dragged and dimensioned with real input.
const {chromium}=require('playwright');
const {reset}=require('./shell.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const url=pathToFileURL(path.resolve('app/floorplan/index.html')).href;
const shots=process.env.SHOTS;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
 try{
  const p=await browser.newPage({viewport:{width:1360,height:840}}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));await p.goto(url);
  const at=(x,y)=>p.evaluate(([x,y])=>{const q=new DOMPoint(x,y).matrixTransform(svg.getScreenCTM());return [q.x,q.y]},[x,y]);
  const drag=async(x,y,u,v)=>{const a=await at(x,y),b=await at(u,v);await p.mouse.move(...a);await p.mouse.down();await p.mouse.move(...b,{steps:6});await p.mouse.up()};
  const click=async(x,y)=>p.mouse.click(...await at(x,y));
  const shot=async n=>{if(shots)await p.screenshot({path:path.join(shots,n+'.png')})};
  const boxes=()=>p.evaluate(()=>floorBoxes().map(b=>[b.x,b.y,b.w,b.h]));
  const valid=()=>p.evaluate(()=>{validateLayout(JSON.parse(JSON.stringify(room)));return true});
  const report=()=>p.evaluate(()=>$('report').textContent);
  const type=async(dim,v)=>{await p.click(`[data-dim="${dim}"]`);await p.keyboard.type(String(v));await p.keyboard.press('Enter')};
  const fresh=async plan=>{await p.selectOption('#plan',plan);await reset(p);await p.keyboard.press('Escape')};

  // A rough porch, then its real size and place.
  await fresh('Blank room');await p.click('#sizeButton');await shot('start');
  await drag(2100,5700,4200,6800);
  assert.equal((await boxes()).length,2);await shot('rough');
  await type('2:w',1830);await type('2:h',1215);await type('2:offset',2345);
  assert.deepEqual(await boxes(),[[0,0,8000,5500],[2345,5500,1830,1215]]);
  assert.deepEqual(await p.evaluate(()=>[room.w,room.h,floorArea()]),[8000,6715,8*5.5+1.83*1.215]);
  // Tab goes round the dimensions of one box; the main floor grows without disturbing the porch.
  await p.click('[data-dim="2:w"]');await p.keyboard.type('1900');await p.keyboard.press('Tab');await p.keyboard.type('1300');await p.keyboard.press('Tab');
  assert.equal(await p.evaluate(()=>document.activeElement.getAttribute('aria-label')),'Offset along the wall in mm');await p.keyboard.press('Escape');
  await type('1:w',9000);
  assert.deepEqual(await boxes(),[[0,0,9000,5500],[2345,5500,1900,1300]]);
  // Slide it, pull its front, undo each.
  await drag(3200,6200,4200,6200);assert.deepEqual((await boxes())[1],[3350,5500,1900,1300]);
  const front=await p.evaluate(()=>{const b=boxNow();return [b.x+b.w/2,b.y+b.h]});
  await drag(...front,front[0],front[1]+700);assert.deepEqual((await boxes())[1],[3350,5500,1900,2000]);
  await p.keyboard.press('Control+z');await p.keyboard.press('Control+z');
  assert.deepEqual((await boxes())[1],[2345,5500,1900,1300]);assert.equal(await p.evaluate(()=>mode),'shape');
  // On the top and left the plan starts again from the new corner.
  await drag(6000,-200,8000,-1500);await drag(-200,3500,-1000,5000);
  let b=await boxes();assert.equal(b.length,4);assert.deepEqual([Math.min(...b.map(q=>q[0])),Math.min(...b.map(q=>q[1]))],[0,0]);await shot('four');
  assert.ok(await valid());
  // Refused, and nothing moves.
  await p.click('[data-dim="2:w"]');await p.keyboard.type('100');await p.keyboard.press('Enter');
  assert.deepEqual(await boxes(),b);assert.match(await p.innerText('#status'),/at least 300/);
  await p.waitForTimeout(400);await p.reload();assert.deepEqual(await boxes(),b,'saved');

  // Parts, walls, doors and services on a shaped floor.
  await fresh('Blank room');
  await p.evaluate(()=>{room.items.push({...item('Door',0,0)},item('Water',4000,5500),item('Window',5000,5500,1500,120));Object.assign(room.items[0],placeIn({...room.items[0],fresh:true},roomEdges()[1],[3000,5500]));const w=item('Wall',0,0);Object.assign(w,wallShape([6800,0],[6800,5500],120));room.items.push(w);room.items.push(item('Chair',200,200));render();save()});
  const plain=await p.evaluate(()=>JSON.stringify(room));
  await p.click('#sizeButton');await type('1:h',6000);
  assert.deepEqual(await p.evaluate(()=>[openCentre(room.items[0])[1],room.items[1].y,room.items[2].y,Math.max(wallLine(room.items[3]).a[1],wallLine(room.items[3]).b[1]),room.items[4].y]),[6000,6000,6000,6000,200],'fixed things follow the wall');
  await p.keyboard.press('Control+z');assert.equal(await p.evaluate(()=>JSON.stringify(room)),plain);
  // A porch over the front door keeps the wall and the door.
  await drag(2000,5700,3900,7000);
  assert.equal(await p.evaluate(()=>isWall(wallUnder(room.items[0]))),true);
  assert.equal(await p.getAttribute('[data-shape=wall]','aria-pressed'),'true');
  assert.match(await report(),/No conflicts/);await p.keyboard.press('Escape');await shot('porch-door');
  // Slide the porch until the door would lose its wall: refused.
  await p.click('#sizeButton');await click(3000,6200);
  // A chair in the porch travels with it.
  await p.evaluate(()=>{room.items.push(item('Chair',boxNow().x+100,6000));render();save()});
  const seat=await p.evaluate(()=>room.items.at(-1).x-boxNow().x);
  await type('2:offset',2200);
  assert.equal(await p.evaluate(()=>room.items.at(-1).x-boxNow().x),seat);
  // Removing the porch takes the chair, and the door goes back to the outside wall.
  await click(3000,6200);await p.keyboard.press('Delete');
  assert.deepEqual(await p.evaluate(()=>[room.shape,room.items.filter(i=>i.type==='Chair').length,!!lineUnder(room.items[0]),room.h]),[undefined,1,true,5500]);
  await p.keyboard.press('Control+z');assert.equal((await boxes()).length,2);
  // Nothing can be put in the space beside the porch.
  await p.keyboard.press('Escape');
  await p.evaluate(()=>{const c=item('Table',5600,5700);confine(c);room.items.push(c);render()});
  assert.ok(await p.evaluate(()=>onFloor(room.items.at(-1))));
  await p.evaluate(()=>{room.items.at(-1).y=5700;render()});assert.match(await report(),/Table is outside the floor/);
  // Walls stop at the shape.
  assert.deepEqual(await p.evaluate(()=>[lineInRoom([1000,5000],[3000,6500]),lineInRoom([3000,5000],[3000,6500]),lastInside([1000,1000],[1000,6500])]),[false,true,[1000,5500]]);

  // A floor with rooms.
  await fresh('Whole floor');await p.click('#sizeButton');
  const rooms=()=>p.evaluate(()=>zones().map(id=>[room.names[id],Math.round(area(id)*100)/100]));
  const total=()=>p.evaluate(()=>Math.abs(zones().reduce((n,id)=>n+area(id),0)-floorArea())<1e-6);
  await drag(1000,8250,4000,9500);
  assert.ok(await total()&&await valid());assert.equal((await rooms()).length,5,'joins the room it touches');
  await p.click('[data-shape=wall]');assert.equal((await rooms()).length,6);assert.ok(await valid());await shot('rooms');
  await p.click('[data-shape=wall]');assert.equal((await rooms()).length,5);await p.click('[data-shape=wall]');
  // Slid across to the workshop, and the shared walls still move without changing the shape.
  await drag(2500,8800,8500,8800);assert.ok(await total()&&await valid());
  const shape=await boxes();await p.keyboard.press('Escape');
  await drag(6200,7000,6700,7000);
  assert.ok(await p.evaluate(()=>edges.some(e=>e.axis==='x'&&e.pos===6700)),'shared wall moved');
  assert.deepEqual(await boxes(),shape);assert.ok(await total()&&await valid());
  // A joined part slides from one room to another and changes hands.
  await fresh('Whole floor');await p.click('#sizeButton');await drag(1000,8250,4000,9500);await drag(2500,8800,8700,8800);
  assert.ok(await total()&&await valid());assert.ok((await rooms()).find(r=>r[0]==='Workshop')[1]>46.4);
  // Its door over an entrance becomes a doorway to its own room.
  await fresh('Whole floor');await p.click('#sizeButton');await drag(-250,3300,-1500,4900);
  assert.deepEqual(await p.evaluate(()=>[room.items.some(i=>i.type==='Door'),room.openings.length,zones().length]),[false,5,6]);assert.ok(await valid());
  await p.keyboard.press('Escape');await shot('entrance');
  // Any mix of edits leaves a floor that opens again.
  const mixed=await p.evaluate(()=>{
   let seed=7,done=0;const r=n=>(seed=seed*48271%2147483647)%n;const bad=[];
   for(const plan of ['Whole floor','Blank floor','Workshop','House']){
    room=sample(plan);
    for(let k=0;k<90;k++){
     const s=shapeOf(),pick=s[r(s.length)],side=['top','bottom','left','right'][r(4)];let out;
     const step=r(5);
     if(step<2)out=reshape([...s,{id:Math.max(...s.map(o=>o.id))+1,on:pick.id,side,offset:r(6000)-500,w:300+r(3000),h:300+r(3000)}],{add:Math.max(...s.map(o=>o.id))+1});
     else if(step===2)out=reshape(s.map(o=>o===pick?{...o,[r(2)?'w':'h']:pick.on===undefined?5000+r(9000):300+r(4000)}:o));
     else if(step===3&&pick.on!==undefined)out=reshape(s.map(o=>o===pick?{...o,offset:r(7000)}:o));
     else if(pick.on!==undefined){const drop=[pick.id];for(const o of s)if(drop.includes(o.on))drop.push(o.id);out=reshape(s.filter(o=>!drop.includes(o.id)),{drop})}
     if(!out||out.error)continue;done++;
     edges=room.cells?partitions():[];
     if(edges.length&&r(2)){partition=r(edges.length);const e=edges[partition];historyStack=[];shiftWall(e,e.pos+(r(2)?1:-1)*50*r(20));edges=partitions()}
     try{validateLayout(JSON.parse(JSON.stringify(room)));if(room.items.some(i=>![i.x,i.y,i.w,i.h].every(Number.isFinite)))throw Error('number')}catch(e){bad.push([plan,k,step,e.message]);break}
    }
   }
   return {done,bad};
  });
  assert.deepEqual(mixed.bad,[]);assert.ok(mixed.done>60,'edits applied: '+mixed.done);
  // Old and damaged files.
  assert.ok(await p.evaluate(()=>{const r=sample('Blank room');validateLayout(r);for(const shape of [[{id:1,w:8000,h:5500}],[{id:1,w:8000,h:5500},{id:2,on:9,side:'top',offset:0,w:900,h:900}],[{id:1,w:8000,h:5500},{id:2,on:1,side:'top',offset:0,w:900,h:900}]])try{validateLayout({...r,shape});return false}catch{}return true}));

  // Phone, by touch.
  const ctx=await browser.newContext({viewport:{width:390,height:800},hasTouch:true,isMobile:true,deviceScaleFactor:2}),m=await ctx.newPage();
  m.on('pageerror',e=>errors.push(e.message));await m.goto(url);await m.selectOption('#plan','Blank room');
  await m.tap('#moreButton');await m.tap('[data-for=sizeButton]');
  const mat=(x,y)=>m.evaluate(([x,y])=>{const q=new DOMPoint(x,y).matrixTransform(svg.getScreenCTM());return {x:q.x,y:q.y}},[x,y]);
  const cdp=await ctx.newCDPSession(m),touch=(type,q)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:q?[q]:[]});
  const path_=[[2000,5800],[3000,6500],[4500,7500]];const pts=[];for(const q of path_)pts.push(await mat(...q));
  await touch('touchStart',pts[0]);await touch('touchMove',pts[1]);await touch('touchMove',pts[2]);await touch('touchEnd');
  assert.equal(await m.evaluate(()=>floorBoxes().length),2);
  await m.fill('[data-box-size=w]','1500');await m.press('[data-box-size=w]','Enter');
  assert.equal(await m.evaluate(()=>boxNow().w),1500);
  if(shots)await m.screenshot({path:path.join(shots,'phone.png')});
  assert.ok(await m.evaluate(()=>document.body.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
  console.log('PASS outside shape: joined parts, typed dimensions, sliding, grips, undo, doors under a porch, rooms, mixed edits, files and phone touch');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
