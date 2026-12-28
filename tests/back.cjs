// Android back calls appBack() and leaves the app only when it returns false.
const {cmd,pin,tab}=require('./shell.cjs');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),errors=[];
    ctx.setDefaultTimeout(5000);
    ctx.on('page',p=>p.on('pageerror',e=>{errors.push(e.message);console.error(e)}));
    await ctx.route('**/*',r=>{
      const u=new URL(r.request().url());
      if(u.origin!=='https://app.test')return r.abort();
      return r.fulfill({path:'app'+(u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname)}).catch(()=>r.fulfill({status:404,body:''}));
    });
    const p=await ctx.newPage();
    const back=()=>p.evaluate(()=>appBack());
    // Side quest: presentation, then scene view, then map view, then exit.
    await p.goto('https://app.test/sidequest/?demo=decisions&slide=1');
    await p.waitForSelector('#edbox .dbox');
    await p.evaluate(()=>SideQuest.present(SideQuest.deck.start));
    await p.waitForSelector('#present.on');
    await p.evaluate(()=>document.querySelector('#menu').style.display='block');
    assert.equal(await back(),true);
    assert.ok(await p.isVisible('#present.on'));
    assert.equal(await back(),true);
    assert.equal(await p.locator('#present.on').count(),0);
    await p.locator('#edbox .dbox').filter({hasText:'Within budget'}).tap();
    await p.locator('#sel-bar button').filter({hasText:'Details'}).tap();
    assert.equal(await back(),true);
    assert.equal(await p.locator('#right.drawer-open').count(),0);
    assert.ok(await p.isVisible('#edbox'));
    assert.equal(await back(),true);
    await p.waitForFunction(()=>!document.querySelector('#edbox')?.offsetParent);
    assert.equal(await back(),false);
    // Linkboard: dialogs and the live presentation close before the app exits.
    await p.goto('https://app.test/');
    await p.waitForSelector('[data-node]');
    await p.evaluate(()=>Linkboard.load({id:'back',title:'Back',nodes:[
      {id:'speed',name:'Speed',x:0,y:0,w:190,h:74,logic:{op:'slider',value:25,min:0,max:100,step:1}}],edges:[],tags:[]}));
    await p.click('#blocks-present');
    await p.waitForSelector('#drawing-presentation');
    await cmd(p,'ink-notes').catch(()=>{});
    await p.evaluate(()=>document.querySelector('#appsw')?.classList.add('on'));
    assert.equal(await back(),true);
    assert.ok(await p.isVisible('#drawing-presentation'));
    assert.equal(await back(),true);
    assert.equal(await p.locator('#drawing-presentation').count(),0);
    await cmd(p,'ink-notes');
    await p.waitForSelector('dialog[open]');
    assert.equal(await back(),true);
    assert.equal(await p.locator('dialog[open]').count(),0);
    assert.equal(await back(),false);
    // Floorplan: an open dialog closes first.
    await p.goto('https://app.test/floorplan/');
    await p.locator('#moreButton').tap();await p.locator('[data-for=fileMenu]').tap();
    await p.waitForSelector('dialog[open]');
    assert.equal(await back(),true);
    assert.equal(await back(),false);
    assert.deepEqual(errors,[]);
    console.log('PASS Android back: menus, dialogs, presentations, drawers and Side quest scene to map before exit');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
