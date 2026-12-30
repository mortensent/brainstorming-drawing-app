// Partlist with the 3D model in a window of its own: two real windows of one browser, as on a PC with two screens.
const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const HTML=fs.readFileSync('app/partlist/index.html','utf8').replace(/\}\)\(\);\s*<\/script>\s*<\/body>/,()=>'window.hooks={Bom,BomShelf,BomExample,Model,Panel,Screens,openExample,openList,newList,choose,setState,saveNow,undo,row,get doc(){return doc},get sel(){return sel}};})();</script></body>');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']});
  try{
    const errors=[],shot=async(p,n)=>{if(process.env.SHOTS){await p.waitForTimeout(400);await p.screenshot({path:process.env.SHOTS+'/screens-'+n+'.png'})}},ctx=await browser.newContext({viewport:{width:1400,height:860}});ctx.setDefaultTimeout(9000);ctx.on('page',p=>p.on('pageerror',e=>{errors.push(e.message);console.error(e)}));
    await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!=='https://app.test')return r.abort();if(u.pathname==='/partlist/')return r.fulfill({contentType:'text/html',body:HTML});return r.fulfill({path:'app'+(u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname)}).catch(()=>r.abort())});
    const p=await ctx.newPage(),drawn=on=>on.waitForFunction(()=>hooks.Model.ready&&hooks.Model.viewer,null,{timeout:60000}),part=(on,x)=>on.waitForFunction(x=>hooks.Screens.part===x,x);await p.goto('https://app.test/partlist/');await p.evaluate(()=>hooks.openExample({...hooks.BomExample.doc(),id:'ex-unit'}));await drawn(p);
    // the button beside the model's name. The list then has the room, and the window has only the model
    const [q]=await Promise.all([ctx.waitForEvent('page'),p.click('.m-top [data-m=out]')]);await part(p,'list');await drawn(q);assert.equal(await p.locator('#model iframe').count(),0);assert.ok(!await q.locator('#bar').isVisible());assert.ok(await p.evaluate(()=>hooks.Model.ready),'the checks against the model still work');
    // a line lights its parts there; a part there chooses its line here, opens the assembly it is in and scrolls to it
    const id=await p.evaluate(()=>hooks.doc.rows.find((r,i)=>r.l&&hooks.doc.rows[i+1]?.l<=r.l).id);await p.click(`#view tr[data-id="${id}"] td[data-k=name]`);await q.waitForFunction(id=>hooks.sel===id&&document.querySelector('#model iframe').lit,id);await shot(q,'model');await shot(p,'list');
    const box=await q.locator('#model iframe').boundingBox();let hit=null;for(const [x,y] of [[.5,.5],[.45,.55],[.55,.6],[.4,.45],[.6,.7]]){await q.evaluate(()=>hooks.choose(null));await q.mouse.click(box.x+box.width*x,box.y+box.height*y);await q.waitForTimeout(150);hit=await q.evaluate(()=>hooks.sel);if(hit)break}
    assert.ok(hit,'a part was clicked');await p.waitForFunction(id=>document.querySelector(`#view tr[data-id="${id}"]`)?.getAttribute('aria-selected')==='true',hit);
    // judged there and here, by button and by key; each sees the other's at once, and undo goes back over both
    const id2=await p.evaluate(a=>hooks.doc.rows.find((r,i)=>r.id!==a&&r.l&&!(hooks.doc.rows[i+1]?.l>r.l)).id,hit);await p.evaluate(ids=>ids.forEach(i=>hooks.setState(i,null)),[hit,id2]);await q.waitForFunction(ids=>ids.every(i=>!hooks.row(i).st),[hit,id2]);
    await q.click('#solo [data-st=ok]');await p.waitForFunction(id=>hooks.row(id).st==='ok',hit);await p.evaluate(id=>hooks.setState(id,'fix'),id2);await q.waitForFunction(id=>hooks.row(id).st==='fix',id2);await p.evaluate(()=>hooks.undo());await p.evaluate(()=>hooks.undo());await q.waitForFunction(([a])=>!hooks.row(a).st,[hit]);
    await q.click('#solo [data-st=ask]');await q.keyboard.type('Is this one coated?');await q.keyboard.press('Enter');await p.waitForFunction(id=>hooks.row(id).say?.at(-1).t==='Is this one coated?',hit);await shot(q,'remark');assert.ok(await q.locator('#solo').innerText().then(t=>/coated/.test(t)));
    // changes in both at the same moment, over and over: never a warning about a second tab
    await Promise.all([q,p].map((w,n)=>w.evaluate(async([a,n])=>{for(let i=0;i<12;i++){hooks.setState(a[n],['ok','fix'][i%2]);await new Promise(r=>setTimeout(r,30+n*17))}},[[hit,id2],n])));for(const w of [p,q])assert.ok(!await w.evaluate(()=>document.querySelector('#toast').classList.contains('show')&&/another tab/.test(document.querySelector('#toast').textContent)));await wait(300);assert.equal(await p.evaluate(()=>JSON.stringify(hooks.doc.rows)),await q.evaluate(()=>JSON.stringify(hooks.doc.rows)));
    await q.evaluate(()=>document.activeElement.blur());await q.keyboard.type('x');assert.equal(await q.evaluate(()=>document.querySelectorAll('.ce').length),0,'typing in the model’s window changes no cell');
    // the list window loads again: they find each other. Another list: the window follows
    await p.reload();await part(p,'list');await p.evaluate(id=>hooks.choose(id),id);await q.waitForFunction(id=>hooks.sel===id,id);await p.evaluate(()=>{const d=JSON.parse(JSON.stringify(hooks.doc));d.id='bother';d.title='Second unit';hooks.BomShelf.save(d);hooks.openList(hooks.BomShelf.load('bother'))});await q.waitForFunction(()=>hooks.doc.id==='bother');
    // brought back, and out again by double-clicking the name; closed by its own cross, and by leaving the list
    await Promise.all([q.waitForEvent('close'),p.click('.m-away [data-m=back]')]);await part(p,'both');await drawn(p);const [q2]=await Promise.all([ctx.waitForEvent('page'),p.dblclick('.m-top b')]);await part(p,'list');await q2.close({runBeforeUnload:true});await part(p,'both');
    await p.click('.m-top',{button:'right'});const [q3]=await Promise.all([ctx.waitForEvent('page'),p.click('#menu .mi:has-text("own window")')]);await part(p,'list');await Promise.all([q3.waitForEvent('close',{timeout:9000}),p.goto('https://app.test/plotline/')]);
    assert.deepEqual(errors,[]);console.log('partlist screens ok');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
