// Drawing and arranging walls in Floorplan with real pointer, keyboard and touch input.
const {chromium}=require('playwright');
const {reset,first}=require('./shell.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const url=pathToFileURL(path.resolve('app/floorplan/index.html')).href;
const shots=process.env.SHOTS;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
 try{
  const p=await browser.newPage({viewport:{width:1360,height:840}}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto(url);
  const at=(x,y)=>p.evaluate(([x,y])=>{const q=new DOMPoint(x,y).matrixTransform(svg.getScreenCTM());return [q.x,q.y]},[x,y]);
  const move=async(x,y)=>p.mouse.move(...await at(x,y),{steps:4});
  const click=async(x,y)=>{await move(x,y);await p.mouse.down();await p.mouse.up()};
  const drag=async(x,y,u,v)=>{await move(x,y);await p.mouse.down();await move(u,v);await p.mouse.up()};
  const walls=()=>p.evaluate(()=>wallsOf(room.items).map(l=>[l.a,l.b].map(q=>q.map(n=>Math.round(n)||0)).sort((a,b)=>a[0]-b[0]||a[1]-b[1]).flat()));
  const report=()=>p.evaluate(()=>$('report').innerText||$('report').textContent);
  const shot=async n=>{if(shots)await p.screenshot({path:path.join(shots,n+'.png')})};
  const fresh=async plan=>{await p.selectOption('#plan',plan);await reset(p);await p.keyboard.press('Escape')};

  // Click from corner to corner: one run, square corners, no conflicts.
  await fresh('Blank room');
  await p.click('#wallButton');
  await click(3010,20);await move(3030,2480);await shot('drawing');await click(3030,2480);
  assert.deepEqual(await walls(),[[3000,0,3000,2500]],'starts on the outside wall and straightens');
  await click(20,2510);
  assert.deepEqual(await walls(),[[3000,0,3000,2500],[0,2500,3000,2500]]);
  assert.equal(await p.evaluate(()=>wallChain),null,'reaching a wall finishes the run');
  assert.match(await report(),/No conflicts/);
  // Type a length while drawing.
  await click(5000,5480);await move(5010,4000);
  await p.keyboard.type('1800');await p.keyboard.press('Enter');
  assert.deepEqual((await walls())[2],[5000,3700,5000,5500]);
  await move(6000,3710);await p.keyboard.type('1200');await p.keyboard.press('Enter');
  assert.deepEqual((await walls())[3],[5000,3700,6200,3700]);
  // Undo steps back one corner and carries on from there.
  await p.keyboard.press('Control+z');
  assert.equal((await walls()).length,3);
  await click(8000,3720);
  assert.deepEqual((await walls())[3],[5000,3700,8000,3700]);
  // Drag to draw a single wall, then correct its length.
  await drag(6500,1000,6500,2000);
  assert.deepEqual((await walls())[4],[6500,1000,6500,2000]);
  await p.fill('#sel-bar [data-wall-length]','1500');await p.keyboard.press('Tab');
  assert.deepEqual((await walls())[4],[6500,1000,6500,2500]);
  await p.keyboard.press('Escape');await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(()=>mode),'move');

  // Sideways drags keep corners joined and neighbours on their own lines.
  await click(3000,1000);await drag(3000,1000,3600,1300);
  assert.deepEqual((await walls()).slice(0,2),[[3600,0,3600,2500],[0,2500,3600,2500]]);
  await shot('moved');
  await p.keyboard.press('Control+z');
  assert.deepEqual((await walls()).slice(0,2),[[3000,0,3000,2500],[0,2500,3000,2500]],'one undo');
  // Pull the corner by its handle: both walls follow.
  await click(3000,1000);await drag(3000,2500,3000,3000);
  assert.deepEqual((await walls()).slice(0,2),[[3000,0,3000,3000],[0,2500,3000,3000]]);
  await p.keyboard.press('Control+z');
  // Detach leaves the neighbour where it was.
  await click(3000,1000);await p.click('[data-bar=detach]');
  await drag(3000,1000,3500,1000);
  assert.deepEqual((await walls()).slice(0,2),[[3500,0,3500,2500],[0,2500,3000,2500]]);
  await p.keyboard.press('Control+z');
  // Typed length and thickness.
  await click(6500,1500);
  await p.fill('#sel-bar [data-size=thick]','200');await p.keyboard.press('Tab');
  await p.fill('#sel-bar [data-size=length]','1200');await p.keyboard.press('Tab');
  assert.deepEqual(await p.evaluate(()=>{const l=wallLine(current());return [l.t,l.length]}),[200,1200]);
  // A free wall moves whole and catches on another wall.
  await drag(6500,1500,6400,3940-1200+300);
  assert.ok(await p.evaluate(()=>Math.abs(Math.max(wallLine(current()).a[1],wallLine(current()).b[1])-3700)<1),'lower end lands on the wall below');
  await p.keyboard.press('Delete');assert.equal((await walls()).length,4);

  // Doors and windows fit into walls, slide along them and move with them.
  await click(3000,1000);await p.click('[data-bar=addDoor]');
  const door=()=>p.evaluate(()=>{const d=room.items.find(i=>i.type==='Door');return d&&openCentre(d).map(Math.round)});
  assert.equal((await door())[0],3000);
  assert.match(await report(),/No conflicts/);
  await shot('door');
  await drag(...(await p.evaluate(()=>pivot(room.items.find(i=>i.type==='Door')))),2700,900);
  const slid=await door();assert.equal(slid[0],3000,'stays on its wall');
  await click(3000,2300);await drag(3000,2300,3400,2300);
  assert.deepEqual(await door(),[3400,slid[1]],'moves with its wall');
  assert.match(await report(),/No conflicts/);
  assert.ok(await p.evaluate(()=>{const c=openCentre(room.items.find(i=>i.type==='Door'));return !solids().some(b=>intersects(b,{x:c[0]-20,y:c[1]-20,w:40,h:40,angle:0}))}),'the doorway is open');
  await p.evaluate(()=>{room.items.push(item('Chair',3600,openCentre(room.items.find(i=>i.type==='Door'))[1]-250));room.items.push(item('Chair',2800,openCentre(room.items.find(i=>i.type==='Door'))[1]-250));render()});
  assert.match(await report(),/Chair obstructs Door/);
  await p.evaluate(()=>{room.items=room.items.filter(i=>i.type!=='Chair');render()});
  await p.click('#browse');await p.fill('#query','');await p.click('[data-part=Window]');await click(1500,2560);
  assert.deepEqual(await p.evaluate(()=>{const w=current();return [w.type,...openCentre(w),w.w,w.h]}),['Window',1500,2500,1500,120]);
  await drag(1500,2500,100,1200);
  assert.deepEqual(await p.evaluate(()=>{const w=current();return [openCentre(w)[0],w.w,w.h]}),[0,120,1500],'hops to the outside wall and turns');
  await p.keyboard.press('Control+z');
  // Too short for its door: refused, nothing moves.
  await click(3400,200);const before=await walls();
  await p.fill('#sel-bar [data-size=length]','600');await p.keyboard.press('Tab');
  assert.deepEqual(await walls(),before);assert.match(await p.innerText('#status'),/too short/);
  // Removing a wall takes its openings; undo brings them back.
  await click(3400,200);await p.keyboard.press('Delete');assert.equal(await door(),undefined);
  await p.keyboard.press('Control+z');assert.ok(await door());
  // Locked walls hold still.
  await click(300,2500);await p.click('[data-bar=lock]');
  await click(3400,200);await drag(3400,200,3000,200);
  assert.deepEqual(await walls(),before);
  await click(300,2500);await p.click('[data-bar=lock]');

  // Any angle, with doors.
  await fresh('Blank room');await p.keyboard.press('w');
  await click(2000,1000);await click(4000,3000);await click(6000,2300);await p.keyboard.press('Escape');await p.keyboard.press('Escape');
  assert.deepEqual((await walls())[0],[2000,1000,4000,3000]);
  assert.deepEqual((await walls())[1],[4000,3000,6000,2300]);
  await click(2500,1500);await p.click('[data-bar=addDoor]');
  assert.match(await report(),/No conflicts/);await shot('angled');
  const spot=await p.evaluate(()=>{const l=wallLine(room.items[0]);return [0.12,.12].map((f,k)=>l.a[k]+(l.b[k]-l.a[k])*f)});
  await click(...spot);await drag(...spot,spot[0]-400,spot[1]+400);
  assert.ok(await p.evaluate(()=>{const d=room.items.find(i=>i.type==='Door');return wallUnder(d)===room.items[0]}));
  await p.waitForTimeout(400);await p.reload();
  assert.equal(await p.evaluate(()=>room.items.length),3,'saved');
  assert.ok(await p.evaluate(()=>validateLayout(JSON.parse(JSON.stringify(room)))));

  // Whole-room changes carry walls fixed to the outside.
  await fresh('Blank room');await p.keyboard.press('w');
  await click(4000,0);await click(4000,5500);await p.keyboard.press('Escape');
  await p.evaluate(()=>{activeRoom=null;openDetails();render()});await p.fill('[data-field=h]','6000');await p.keyboard.press('Tab');
  assert.deepEqual(await walls(),[[4000,0,4000,6000]]);
  await p.fill('[data-field=h]','5000');await p.keyboard.press('Tab');
  assert.deepEqual(await walls(),[[4000,0,4000,5000]]);
  await p.evaluate(()=>closeDetails());

  // On a floor with rooms, a wall right across a room divides it.
  await fresh('Blank floor');await p.keyboard.press('w');
  await click(5000,0);await click(5000,8000);
  assert.deepEqual(await p.evaluate(()=>[zones().length,room.items.length]),[2,0]);
  await click(5000,3000);await click(8000,3000);await p.keyboard.press('Escape');await p.keyboard.press('Escape');
  assert.deepEqual(await walls(),[[5000,3000,8000,3000]]);
  await drag(5000,5000,4500,5000);
  assert.deepEqual(await walls(),[[4500,3000,8000,3000]],'stays joined to the shared wall');

  // Plans saved before this change still open, and their walls behave.
  await p.selectOption('#plan','House');await reset(p);
  assert.match(await report(),/No conflicts/);await shot('house');
  await p.evaluate(()=>{room.items=room.items.filter(i=>i.type!=='Wall');room.items.push(item('Wall',3200,0,120,3000),item('Wall',0,3000,2100,120),item('Wall',3000,3000,320,120));render()});
  await click(3260,1500);await drag(3260,1500,3560,1500);
  assert.equal((await walls())[0][0],3550);
  assert.deepEqual(errors,[]);

  // Phone, by touch: tap corners, drag a wall, everything on screen.
  const ctx=await browser.newContext({viewport:{width:390,height:800},hasTouch:true,isMobile:true,deviceScaleFactor:2}),m=await ctx.newPage();
  m.on('pageerror',e=>errors.push(e.message));await m.goto(url);await m.selectOption('#plan','Blank room');
  const mat=(x,y)=>m.evaluate(([x,y])=>{const q=new DOMPoint(x,y).matrixTransform(svg.getScreenCTM());return {x:q.x,y:q.y}},[x,y]);
  const tap=async(x,y)=>{const q=await mat(x,y);await m.touchscreen.tap(q.x,q.y)};
  const mw=()=>m.evaluate(()=>wallsOf(room.items).map(l=>[l.a,l.b].flat().map(Math.round)));
  await m.tap('#wallButton');
  await tap(3000,60);await tap(3050,2500);
  if(shots)await m.screenshot({path:path.join(shots,'phone-draw.png')});
  await tap(60,2550);
  assert.deepEqual(await m.evaluate(()=>[room.items.length,wallChain]),[2,null]);
  await m.tap('[data-wall-done]');await tap(3000,1200);
  assert.equal(await m.evaluate(()=>current()?.type),'Wall','a finger can pick a thin wall');
  const cdp=await ctx.newCDPSession(m),touch=(type,q)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:q?[q]:[]});
  await touch('touchStart',await mat(3000,1200));for(const x of [3200,3500,3800])await touch('touchMove',await mat(x,1200));await touch('touchEnd');
  const after=await mw();assert.ok(after[0][0]>=3700&&after[1].includes(after[0][0]),'joined corner follows');
  if(shots)await m.screenshot({path:path.join(shots,'phone-edit.png')});
  assert.ok(await m.evaluate(()=>document.body.scrollWidth<=innerWidth));
  assert.ok(await m.evaluate(()=>[...document.querySelectorAll('#dock button')].filter(b=>b.offsetWidth).every(b=>{const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&b.scrollWidth<=b.clientWidth+1})),'dock fits');
  assert.deepEqual(errors,[]);
  console.log('PASS wall drawing, typed lengths, snapping, joined corners, detach, openings in walls, angles, room size, dividing rooms, older plans and phone touch');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
