// What the apps say and make room for as you work: the bar beside a selection, choosing a type, dropping
// a connection in space, deletes and undo, an empty drawing, the talk's map and the upright phone.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {cmd}=require('./shell.cjs');
const {chromium}=require('playwright');
const hook=(app,names)=>fs.readFileSync('app/'+app+'index.html','utf8').replace(/\}\)\(\);\s*<\/script>\s*<\/body>/,'window.hooks={'+names+'};})();</script></body>');
const pages={'/':hook('','view,get doc(){return doc}'),'/sidequest/':hook('sidequest/','st,PR,undo,get deck(){return deck}'),'/floorplan/':fs.readFileSync('app/floorplan/index.html','utf8')};
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const errors=[];
    const open=async(url,o={})=>{
      const ctx=await browser.newContext({viewport:{width:1366,height:900},...o});ctx.setDefaultTimeout(6000);
      ctx.on('page',p=>p.on('pageerror',e=>{errors.push(e.message);console.error(e)}));
      await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!=='https://app.test')return r.abort();const body=pages[u.pathname];return body?r.fulfill({contentType:'text/html',body}):r.fulfill({path:'app'+u.pathname}).catch(()=>r.fulfill({status:404,body:''}))});
      const p=await ctx.newPage();await p.goto('https://app.test'+url);await p.waitForTimeout(400);return p;
    };
    const box=async(p,q)=>p.locator(q).first().evaluate(e=>{const r=e.getBoundingClientRect();return{l:r.left,t:r.top,r:r.right,b:r.bottom}});
    const apart=(a,b)=>a.r<=b.l||b.r<=a.l||a.b<=b.t||b.b<=a.t;
    const phone={viewport:{width:390,height:844},hasTouch:true,isMobile:true};

    /* ---- Linkboard */
    let p=await open('/');const node=t=>p.locator('.node:not(.container)').filter({hasText:t}).first(),count=()=>p.evaluate(()=>[hooks.doc.nodes.length,hooks.doc.edges.length]);
    const toast=q=>p.locator('#toast').filter({hasText:q}).waitFor();
    for(const name of ['Data Flash','ESP32-S3','GPS Module','Li-ion Cell']){
      await node(name).click();await p.waitForTimeout(120);
      const id=await p.evaluate(()=>[...hooks.view.sel][0]);
      assert.ok(apart(await box(p,'#sel-bar'),await box(p,`[data-node="${id}"] .body`)),'the bar covers '+name);
    }
    // everything a selection does not touch steps back, and returns afterwards
    await node('Data Flash').click();await p.waitForTimeout(400);
    const seen=t=>node(t).evaluate(e=>+getComputedStyle(e).opacity);
    assert.ok(await seen('GPS Module')<.6);assert.equal(await seen('ESP32-S3'),1);
    await p.keyboard.press('Escape');await p.waitForTimeout(400);assert.equal(await seen('GPS Module'),1);

    // the type strip has shapes, common logic and the way to everything else
    await node('Data Flash').click();await p.click('#sel-bar [data-bar=type]');
    const strip=p.locator('.type-strip');
    assert.ok(await strip.locator('[data-pick-shape]').count()>=5);assert.ok(await strip.locator('[data-block=and]').isVisible());assert.ok(await strip.locator('[data-block=threshold]').isVisible());
    const flash=()=>p.evaluate(()=>hooks.doc.nodes.find(n=>n.name==='Data Flash'));
    await strip.locator('[data-block=and]').click();assert.equal((await flash()).logic.op,'and');
    await p.keyboard.press('Control+z');assert.ok(!(await flash()).logic);
    await p.click('#sel-bar [data-bar=type]');await p.click('[data-all-types]');
    assert.ok(await p.locator('.ui-pop [data-block]').count()>12);await p.keyboard.press('Escape');

    // a delete says what went and offers it back
    const before=await count();
    await p.keyboard.press('Delete');await toast('Deleted “Data Flash” and 1 connection');
    assert.equal((await count())[0],before[0]-1);
    await p.locator('#toast button',{hasText:'Undo'}).click();assert.deepEqual(await count(),before);
    await p.keyboard.press('Control+Shift+z');await toast('removed');await p.keyboard.press('Control+z');await toast('“Data Flash” is back');

    // a connection let go in clear space makes the box it goes to
    await p.keyboard.press('Escape');const b=await node('Debug Header').boundingBox();
    await p.mouse.move(b.x+b.width/2,b.y+b.height/2);await p.mouse.move(b.x+b.width/2,b.y+b.height);await p.waitForTimeout(100);
    await p.mouse.down();await p.mouse.move(b.x+b.width/2,b.y+b.height+60,{steps:4});await p.mouse.move(b.x-80,b.y+b.height+80,{steps:6});await p.mouse.up();
    assert.deepEqual(await count(),[before[0]+1,before[1]+1]);await p.keyboard.press('Escape');await p.keyboard.press('Escape');

    // an empty drawing starts with a card, which goes once something is drawn
    await cmd(p,'menu-new');await p.getByText('Blank drawing',{exact:true}).click();
    await p.locator('#start-card').waitFor();if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/start.png'});
    await p.locator('[data-start=insert]').click();await p.locator('#left [data-shape=rect], [data-shape=rect]').first().click();
    await p.locator('#start-card').waitFor({state:'detached'});assert.equal((await count())[0],1);
    console.log('PASS the bar keeps clear, focus, type strip, delete and undo messages, drop to create and the start card');

    /* ---- Side quest */
    p=await open('/sidequest/');
    const places=()=>p.evaluate(()=>hooks.deck.scenes.map(s=>[s.id,s.x,s.y])),was=await places();
    const line=await p.evaluate(()=>{const o=[],by=new Map(hooks.deck.scenes.map(s=>[s.id,s]));for(let s=by.get(hooks.deck.start);s;s=by.get(s.next)){const r=document.querySelector(`.mcard[data-card="${s.id}"]`).getBoundingClientRect();o.push([Math.round(r.left),Math.round(r.top)])}return o});
    assert.ok(line.length>6);for(let i=1;i<line.length;i++)assert.ok(line[i][0]>line[i-1][0]||line[i][1]>line[i-1][1]+20&&line[i][0]===line[0][0],'slide '+(i+1)+' is out of reading order');
    const shown=await p.locator('.mcard').count();
    await p.locator('.qfold').first().click();await p.waitForTimeout(400);
    assert.ok(await p.locator('.mcard').count()>shown);assert.equal(await p.locator('.qfold').first().getAttribute('aria-expanded'),'true');
    await p.locator('.qfold').first().click();await p.waitForTimeout(400);
    assert.deepEqual(await places(),was,'folding does not move the slides that are saved');
    // undo and redo
    const total=was.length;await p.locator('.mcard').first().click();await p.click('#dock [data-cmd=add-after]');await p.waitForTimeout(150);
    assert.equal((await places()).length,total+1);
    await p.locator('[data-cmd=undo]:visible').first().click();assert.equal((await places()).length,total);
    await p.locator('[data-cmd=redo]:visible').first().click();assert.equal((await places()).length,total+1);

    p=await open('/sidequest/',phone);await p.tap('[data-view=scene]');await p.locator('#film').waitFor();
    await p.locator('#film [data-go]').nth(1).tap();await p.waitForTimeout(300);
    assert.equal(await p.locator('#film .on').evaluate(e=>[...e.parentElement.children].indexOf(e)),1);
    await p.fill('#film textarea','Say hello');await p.locator('#film textarea').blur();
    assert.equal(await p.evaluate(()=>hooks.deck.scenes.find(s=>s.id===hooks.st.sel).c.notes),'Say hello');
    await p.tap('[data-cmd=present-phone]');await p.locator('#desk').waitFor();await p.waitForTimeout(700);
    await p.locator('#desk header button').tap();assert.match(await p.innerText('#desk header'),/hidden/);
    const at=await p.evaluate(()=>hooks.PR.id);await p.locator('#desk [data-to=next]').tap();await p.waitForFunction(at=>hooks.PR.id!==at&&!hooks.PR.busy,at);
    assert.match(await p.innerText('#desk header'),/hidden/,'notes stay hidden on the next slide');
    console.log('PASS map in reading order, folding, undo and redo, and the upright phone');

    /* ---- Floorplan */
    p=await open('/floorplan/');const plan=()=>p.evaluate(()=>JSON.stringify(room).replace(/"id":\d+,/g,'')),fresh=await plan();
    assert.ok(await p.locator('#sel-bar').isHidden(),'a plan opens with nothing selected');
    const mill=()=>p.evaluate(()=>{const i=room.items.find(i=>i.name==='Mill');selected=i.id;setMode('move')});
    await mill();await p.click('#sel-bar [data-bar=delete]');const without=await plan();assert.notEqual(without,fresh);
    await p.click('#undo');assert.equal(await plan(),fresh);await p.click('#redo');assert.equal(await plan(),without);
    await p.click('#fileMenu');await p.click('#reset');assert.equal(await plan(),fresh);
    // changing plan drops the room that was picked in the last one
    await p.selectOption('#plan','Whole floor');const s=await box(p,'#drawing');await p.mouse.click((s.l+s.r)/2,(s.t+s.b)/2);
    await p.selectOption('#plan','Blank floor');await p.waitForTimeout(100);assert.ok(await p.locator('#sel-bar').isHidden());
    p=await open('/floorplan/',phone);await p.tap('#moreButton');await p.locator('.more-list [data-for=layersButton]').tap();
    assert.ok(await p.locator('#layers').isVisible());
    console.log('PASS Floorplan undo, redo, reset and the phone list');
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
