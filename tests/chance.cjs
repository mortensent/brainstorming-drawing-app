// Dice, random numbers, timers and graphs in both apps, on a phone and in the audience window.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const hook=(f,names)=>fs.readFileSync(f,'utf8').replace(/\}\)\(\);\s*<\/script>\s*<\/body>/,`window.hooks={${names}};})();</script></body>`);
const pages={'/sidequest/':hook('app/sidequest/index.html','st,render,PR,present,decisionSession,stepDecisions,startDecisionSession,mutate,Decisions,session,get deck(){return deck}')};
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const errors=[],open=async o=>{const c=await browser.newContext(o);c.setDefaultTimeout(6000);c.on('page',p=>p.on('pageerror',e=>{errors.push(e.message);console.error(e)}));
      await c.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!=='https://app.test')return r.abort();if(pages[u.pathname])return r.fulfill({contentType:'text/html',body:pages[u.pathname]});const f='app'+(u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname);return fs.existsSync(f)?r.fulfill({path:f}):r.abort()});return c};
    const shot=async(p,n)=>{if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/ch-'+n+'.png'})};
    const c=await open({viewport:{width:1440,height:900}}),p=await c.newPage();
    await p.goto('https://app.test/sidequest/?demo=chance&slide=1');await p.waitForSelector('#edbox .dbox');assert.equal(await p.locator('#edbox .chance-still').count(),3);await shot(p,'edit-dice');
    const value=(name,g)=>p.evaluate(name=>{for(const r of hooks.decisionSession.runs.values())for(const [id,n] of r.nodes)if(n.name===name)return {v:r.values.get(id),made:r.made(id),n:r.chart(id)?.n,err:r.errors.get(id)}},name);
    const live=name=>p.locator('#present .dv-node').filter({has:p.locator('.dv-why b',{hasText:name})});
    // Presenting: nothing until a click, then one roll each and one sample for the pair
    await p.evaluate(()=>hooks.present(hooks.deck.start));await live('Red dice').waitFor();await p.waitForTimeout(700);
    assert.equal((await value('Total')).err,'No value yet');assert.equal(await p.locator('#present .dv-health').innerText(),'');await shot(p,'before');
    await live('Red dice').locator('.face-dice button').click();let r=await value('Red dice');assert.equal(r.made,1);assert.ok(r.v>=1&&r.v<=6);
    await p.waitForTimeout(250);const mid=await live('Red dice').locator('svg').innerHTML();await shot(p,'tumble');await p.waitForTimeout(900);const end=await live('Red dice').locator('svg').innerHTML();assert.notEqual(mid,end,'it tumbles');
    await p.waitForTimeout(300);assert.equal(await live('Red dice').locator('svg').innerHTML(),end,'and lies still');assert.equal((await value('Red dice')).v,r.v);
    await live('Blue dice').locator('.face-dice button').click();assert.equal((await value('How often each total comes up')).n,1);
    await live('Roll them').locator('.face-pulse button').click();await p.waitForTimeout(1300);await live('Roll them').locator('.face-pulse button').click();r=await value('How often each total comes up');assert.ok(r.n>=5&&r.n<=8,String(r.n));
    await p.waitForTimeout(400);assert.equal((await value('How often each total comes up')).n,r.n,'stopped');await shot(p,'dice');
    await live('How often').locator('.face-clear').click();assert.equal((await value('How often each total comes up')).n,0);
    // The bell curve fills in, and starts again when its odds change
    await p.keyboard.press('Escape');await p.waitForFunction(()=>!hooks.PR.on);await p.evaluate(()=>hooks.present(hooks.deck.scenes[1].id));await live('One sample').waitFor();await p.waitForTimeout(500);
    await live('One sample').locator('.face-normal button').click();assert.equal((await value('One sample')).made,1);await live('Sample').first().locator('.face-pulse button').click();await p.waitForTimeout(1500);await shot(p,'bell-early');
    await p.evaluate(()=>{const run=[...hooks.decisionSession.runs.values()][1],now=performance.now();for(const n of run.nodes.values())if(n.logic.op==='normal')for(let i=0;i<4000;i++){run.fire(n.id);run.tick(now)}});await p.waitForTimeout(200);await shot(p,'bell');
    assert.ok((await value('All samples')).n>4050);assert.match(await live('All samples').locator('.plot-key').innerText(),/samples.*Mean.*SD.*True bell curve/s);
    await live('Mean').locator('input').fill('70');await p.waitForTimeout(400);r=await value('All samples');assert.ok(r.n<60,String(r.n));
    // The audience window shows the same roll, timer and graph
const w=await c.newPage();await w.goto('https://app.test/sidequest/?audience=1&session='+await p.evaluate(()=>hooks.session));
    await w.locator('#pbox .dv-node .plot-key').waitFor();await w.waitForFunction(()=>/samples/.test(document.querySelector('.plot-key').textContent)&&document.querySelectorAll('.live-graph rect').length>3);assert.ok(await w.locator('.face-pulse button').isDisabled());
    await live('Sample').first().locator('.face-pulse button').click();await p.waitForTimeout(400);assert.equal(await w.locator('#pbox .dv-node .plot-key').innerText(),await live('All samples').locator('.plot-key').innerText());assert.equal(await w.locator('.face-normal output').innerText(),await live('One sample').locator('output').innerText());assert.equal(await w.locator('.face-pulse button').innerText(),'Start');await shot(w,'audience');await w.close();
    await p.evaluate(()=>document.activeElement?.blur());
    await p.keyboard.press('Escape');await p.waitForFunction(()=>!hooks.PR.on);
    // Editing: the bar changes a dice, Details adds a timer and a graph
    await p.evaluate(()=>{const s=hooks.deck.scenes[0];hooks.mutate(()=>{s.c.diagram={boxes:[],links:[]}});hooks.st.sel=s.id;hooks.st.view='scene';hooks.st.edSel=null;hooks.render()});
    await p.locator('[data-cmd=insert]').click();await p.locator('.ui-pop input').fill('dice');await p.locator('.ui-pop [data-block=dice]').click();
    await p.locator('#sel-bar [data-q=sides]').selectOption('20');const logic=()=>p.evaluate(()=>hooks.deck.scenes[0].c.diagram.logic);assert.equal((await logic()).nodes[0].logic.sides,20);
    await p.locator('#sel-bar [data-bar=details]').click();await p.locator('#insp [data-companion=pulse]').click();await p.locator('#edbox .dbox').filter({hasText:'Dice'}).click({position:{x:10,y:45}});assert.equal(await p.locator('#insp [data-companion=pulse]').count(),0,'one timer is enough');
    await p.locator('#insp [data-companion=histogram]').click();let g=await logic();assert.deepEqual(g.nodes.map(n=>n.logic.op),['dice','pulse','histogram']);assert.equal(g.links.length,2);assert.equal((await p.evaluate(()=>hooks.deck.scenes[0].c.diagram.links.length)),2);
    const bs=await p.evaluate(()=>hooks.deck.scenes[0].c.diagram.boxes);for(const a of bs)for(const b of bs)if(a!==b)assert.ok(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y,'boxes overlap');await shot(p,'edit');
    await p.locator('#insp [data-curve]').selectOption('on');assert.equal((await logic()).nodes[2].logic.curve,true);await p.locator('#insp [data-prop=bars]').fill('500');await p.locator('#insp [data-prop=bars]').blur();assert.match(await p.locator('#insp .block-editor [role=alert]').innerText(),/2 to 100/);
    await p.waitForTimeout(500);await p.locator('#edbox .dbox').filter({hasText:'Dice'}).click({position:{x:10,y:45}});await p.locator('#insp [data-prop=sides]').fill('7');await p.locator('#insp [data-prop=sides]').blur();assert.equal((await logic()).nodes[0].logic.sides,7);
    // Linkboard: the same boxes, saved and presented
    await p.goto('https://app.test/');await p.waitForFunction(()=>window.Linkboard?.doc);
    const L=()=>p.evaluate(()=>JSON.parse(JSON.stringify(Linkboard.doc.nodes.filter(n=>n.logic).map(n=>({name:n.name,w:n.w,h:n.h,logic:n.logic})))));
    await p.locator('[data-cmd=insert]').first().click();await p.locator('#ins-search').fill('normal');await p.locator('#ins-blocks [data-block=normal]').click();
    if(!await p.locator('#insp [data-companion=histogram]').isVisible())await p.locator('#sel-bar [data-bar=details]').click();
    await p.locator('#insp [data-companion=histogram]').click();let n=await L();assert.deepEqual(n.map(x=>x.logic.op),['normal','histogram']);assert.deepEqual([n[1].w,n[1].h],[360,230]);await shot(p,'lb-edit');
    await p.locator('#blocks-present').evaluate(b=>b.click());const face=p.locator('#drawing-presentation .face-normal button');await face.waitFor();for(let i=0;i<5;i++)await face.click();assert.match(await p.locator('#drawing-presentation .plot-key').innerText(),/5 samples/);await shot(p,'lb');
    // Upright phone: everything is in the stack at a usable size
    const m=await open({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),q=await m.newPage();await q.goto('https://app.test/sidequest/?demo=chance&slide=1');await q.waitForFunction(()=>window.hooks?.deck);await q.evaluate(()=>hooks.present(hooks.deck.start));
    const die=q.locator('.live-stack .face-dice button').first();await die.waitFor();await die.tap();await q.waitForTimeout(1100);await shot(q,'phone');assert.ok((await die.boundingBox()).height>=100);assert.equal(await q.locator('.live-stack [data-face]').count(),4);
    assert.ok(await q.evaluate(()=>document.querySelector('.live-stack').scrollWidth<=innerWidth));
    assert.deepEqual(errors,[]);console.log('PASS dice, random numbers, timers and graphs in both apps and on a phone');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
