// The shell: actions beside the selection, Insert, Find, Details on request, values on the slide.
const {cmd}=require('./shell.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  const errors=[];
  const open=async o=>{const c=await browser.newContext(o);c.setDefaultTimeout(5000);c.on('page',p=>p.on('pageerror',e=>{errors.push(e.message);console.error(e)}));
    await c.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!=='https://app.test')return r.abort();
      const file='app'+(u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname);return fs.existsSync(file)?r.fulfill({path:file}):r.abort()});return c};
  // Nothing may sit off-screen or overlap, at any size.
  const layout=async(p,sels)=>{
    const boxes=await p.evaluate(sels=>sels.map(s=>{const e=document.querySelector(s),r=e?.getBoundingClientRect();return r&&r.width?{s,x:r.x,y:r.y,r:r.right,b:r.bottom,clip:!/edhost|scenechips|pstage/.test(s)&&(c=>c.scrollWidth>c.clientWidth+2)(s==='#left'&&document.querySelector('#outline')||e)}/* the list's drag handle hangs outside #left */:null}).filter(Boolean),sels),{width,height}=p.viewportSize();
    for(const b of boxes){assert.ok(b.x>=0&&b.r<=width+1&&b.y>=0&&b.b<=height+1,JSON.stringify(b));assert.ok(!b.clip,'clipped '+b.s)}
    for(const a of boxes)for(const b of boxes)if(a!==b)assert.ok(a.r<=b.x+1||b.r<=a.x+1||a.b<=b.y+1||b.b<=a.y+1,a.s+' overlaps '+b.s+' at '+width);
  };
  try{
    const ctx=await open({viewport:{width:1440,height:900}}),p=await ctx.newPage();
    await p.goto('https://app.test/');await p.waitForSelector('[data-node]');
    for(const [width,height] of [[1440,900],[1180,760],[1024,700],[800,900],[390,844]]){await p.setViewportSize({width,height});await layout(p,['#titlebar','#actions','#dock','#zoombar'])}
    await p.setViewportSize({width:1440,height:900});
    assert.equal(await p.isVisible('#right'),false);assert.equal(await p.isVisible('#left'),false);
    // Box type is one choice across shapes and logic. The value is edited beside the box.
    await p.evaluate(()=>Linkboard.load({id:'ui',title:'UI',nodes:[{id:'a',name:'Speed',x:0,y:0,w:190,h:74,logic:{op:'slider',value:25,min:0,max:100,step:1,unit:'rpm'}},{id:'b',name:'Limit',x:400,y:0,w:190,h:74}],edges:[],tags:[]}));
    await p.click('[data-node=b]');
    assert.equal(await p.isVisible('#right'),false);
    await p.click('#sel-bar [data-bar=type]');await p.click('.ui-pop [data-block=threshold]');
    await p.click('[data-node=a]');await p.click('#sel-bar [data-bar=connect]');await p.click('[data-node=b]');
    await p.keyboard.press('Escape');await p.click('[data-node=b]');
    assert.match(await p.innerText('#sel-bar [data-result]'),/Pass/);
    await p.fill('#sel-bar [data-q=limit]','20');await p.keyboard.press('Enter');
    assert.match(await p.innerText('#sel-bar [data-result]'),/Fail/);
    assert.equal(await p.evaluate(()=>Linkboard.doc.nodes[1].logic.limit),20);
    // Details: fields in tabs, empty ones folded behind Add.
    await p.click('#sel-bar [data-bar=details]');
    await p.click('#insp [data-ui-tab=Work]');
    assert.equal(await p.locator('#insp [data-f="n.owner"]').isVisible(),false);
    await p.locator('.ui-add button',{hasText:'Owner'}).click();
    await p.fill('#insp [data-f="n.owner"]','Sam');
    assert.ok(await p.evaluate(()=>[...document.querySelectorAll('#right button,#right input,#right select,#right textarea')].filter(x=>x.getClientRects().length).length)<25);
    await p.click('.sheet-close');
    // Find runs commands, including the ones that open a menu.
    await p.keyboard.press('Escape');await p.keyboard.press('Control+k');
    await p.fill('.ui-finder input','bom');await p.keyboard.press('Enter');
    await p.locator('#menu .mi',{hasText:'BOM (CSV)'}).waitFor();
    await p.keyboard.press('Escape');
    // Parts found by search are placed straight away.
    await p.click('[data-cmd=insert]');await p.fill('#ins-search','gps');await p.click('#part-list [data-part=mod-gps]');await p.keyboard.press('Enter');
    assert.equal(await p.evaluate(()=>Linkboard.doc.nodes.length),3);

    // Side quest: values on the slide, scenarios as buttons, wires clear of unrelated boxes.
    await p.goto('https://app.test/sidequest/?demo=decisions&slide=1');await p.waitForSelector('#edbox .ie');
    for(const [width,height] of [[1440,900],[1180,760],[1024,700],[800,900]]){await p.setViewportSize({width,height});await p.waitForTimeout(80);await layout(p,['#titlebar','#actions','#edtools','#zoombar','#left','#edhost','#scenechips','#slidetools'].slice(0,width<900?3:9))}
    await p.setViewportSize({width:1440,height:900});await p.waitForTimeout(80);
    const box=t=>p.locator('#edbox .dbox').filter({hasText:t});
    const limit=box('Within budget').locator('input');
    await limit.fill('7000');await limit.press('Enter');
    assert.match(await box('Within budget').innerText(),/Fail/);assert.match(await box('Recommendation').innerText(),/Review requirements/);
    await p.keyboard.press('Control+z');assert.equal(await limit.inputValue(),'10000');
    await p.locator('#scenechips button',{hasText:'Late delivery'}).click();
    assert.equal(await box('Lead time').locator('input').inputValue(),'35');
    await box('Lead time').locator('input').fill('40');await p.keyboard.press('Enter');
    const saved=await p.evaluate(()=>{const g=SideQuest.deck.scenes[0].c.diagram.logic,n=g.nodes.find(n=>n.name==='Lead time');return [n.logic.value,g.scenarios.find(s=>s.name==='Late delivery').values[n.id]]});
    assert.deepEqual(saved,[14,40],'a scenario edit leaves the drawing value alone');
    const crossings=await p.evaluate(()=>{const boxes=[...document.querySelectorAll('#edbox .dbox')].map(b=>({id:b.dataset.bid,r:b.getBoundingClientRect()})),links=SideQuest.deck.scenes[0].c.diagram.links;let n=0;
      for(const l of links){const path=document.querySelector(`#edbox [data-lid="${l.id}"] .dl`),m=path.getScreenCTM(),len=path.getTotalLength();for(let i=0;i<=60;i++){const q=path.getPointAtLength(len*i/60),x=q.x*m.a+m.e,y=q.y*m.d+m.f;if(boxes.some(b=>b.id!==l.from&&b.id!==l.to&&x>b.r.left+1&&x<b.r.right-1&&y>b.r.top+1&&y<b.r.bottom-1))n++}}return n});
    assert.equal(crossings,0,'no wire runs behind an unrelated box');
    // Presenting: the bar has its own strip under the slide.
    await p.locator('#scenechips button',{hasText:'Drawing values'}).click();
    await p.click('#actions [data-cmd=present-start]');await p.waitForSelector('#pbox .decision-view');
    const [slide,bar]=await Promise.all(['#pbox','#meetingBar'].map(s=>p.locator(s).boundingBox()));
    assert.ok(slide.y+slide.height<=bar.y,'the bar never covers the slide');
    await p.locator('#pbox .dv-chips button',{hasText:'Over budget'}).click();
    assert.match(await p.innerText('#routeBar'),/Recommended · Review requirements/);
    await p.click('#routeBar button:has-text("Why?")');assert.match(await p.innerText('#routeBar .no'),/Within budget/);
    await p.click('#moreMeeting');await p.locator('#menu .mi',{hasText:'End presentation'}).click();
    assert.equal(await p.locator('#present.on').count(),0);

    // A long talk opens readable, with side quests folded until asked for.
    await p.goto('https://app.test/sidequest/?demo=intro');await p.waitForSelector('[data-card]');
    if(await p.locator('#viewseg [data-view=map].on').count()===0)await p.click('#viewseg [data-view=map]');
    const map=await p.evaluate(()=>({n:SideQuest.deck.scenes.length,cards:document.querySelectorAll('#mcontent [data-card]').length,w:document.querySelector('#mcontent .thumb').getBoundingClientRect().width}));
    assert.ok(map.n>12&&map.cards<map.n&&map.w>120,JSON.stringify(map));
    await p.locator('[data-fold]').first().click();
    assert.ok(await p.locator('#mcontent [data-card]').count()>map.cards);

    // Upright phone: the inputs become a stack under the slide.
    const phone=await open({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),m=await phone.newPage();
    await m.goto('https://app.test/sidequest/?demo=decisions&slide=1');await m.waitForSelector('#edbox .ie');
    await layout(m,['#titlebar','#slidetools','#edtools']);
    await m.click('#titlebar [data-cmd=present-phone]');
    const cost=m.locator('.live-stack section',{hasText:'Project cost'});await cost.waitFor();
    assert.ok((await cost.locator('input').boundingBox()).width>280);
    await cost.locator('input').press('End');assert.match(await cost.innerText(),/£20,000/);
    assert.match(await m.innerText('.ls-out'),/Review requirements/);
    await layout(m,['#pstage','.live-stack','#meetingBar']);

    // Floorplan: size beside the item, distances on the plan.
    await p.goto('https://app.test/floorplan/');await p.waitForSelector('#drawing [data-id]');assert.equal(await p.locator('#sel-bar:not([hidden])').count(),0);
    for(const [width,height] of [[1440,900],[1024,700],[390,844]]){await p.setViewportSize({width,height});await layout(p,width<640?['#titlebar','#dock']:['#titlebar','#actions','#dock','#zoombar'])}
    await p.setViewportSize({width:1440,height:900});
    await p.locator('#drawing [data-id]').filter({hasText:'Assembly bench'}).click();
    await p.fill('#sel-bar [data-size=w]','2000');await p.keyboard.press('Enter');
    assert.match(await p.textContent('#planDistances'),/2900.*2400/);
    assert.deepEqual(errors,[]);
    console.log('PASS selection bar, box types, Details tabs, Find, Insert, values on slides, clear wires, presenter bar, readable map, phone stack and layout at every size');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
