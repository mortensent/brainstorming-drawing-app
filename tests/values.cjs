// Values shared by every slide: text, charts, diagrams, buttons, reset, hidden slides and the next slide.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const sq=fs.readFileSync('app/sidequest/index.html','utf8').replace(/\}\)\(\);\s*<\/script>\s*<\/body>/,'window.hooks={st,render,PR,VAL,present,exitPresent,go,jump,goNext,goBack,mutate,undo,valueByName,valueNow,showValue,sceneName,slideNum,toggleHidden,handoutHTML,wholeDeckRun,lastRun,trunkLen,openSlideProperties,command,presenterCmd,openTravel,closeTravel,get deck(){return deck}};})();</script></body>');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const errors=[],shot=async(p,n)=>{if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/values-'+n+'.png'})};
    const context=async(o)=>{const ctx=await browser.newContext(o);ctx.setDefaultTimeout(6000);
      ctx.on('page',p=>p.on('pageerror',e=>{errors.push(e.message);console.error(e)}));
      await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!=='https://app.test')return r.abort();if(u.pathname==='/sidequest/')return r.fulfill({contentType:'text/html',body:sq});return r.fulfill({path:'app'+(u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname)}).catch(()=>r.fulfill({status:404,body:''}))});return ctx};
    const ctx=await context({viewport:{width:1366,height:900}}),p=await ctx.newPage();
    await p.goto('https://app.test/sidequest/?demo=quote&slide=1');await p.waitForSelector('#edbox .slide');
    const now=n=>p.evaluate(n=>hooks.valueNow(hooks.valueByName(n)),n),text=(q,on=p)=>on.locator(q).first().innerText();
    const id=t=>p.evaluate(t=>hooks.deck.scenes.find(s=>s.c.title===t).id,t);
    const at=async t=>{const i=await id(t);await p.waitForFunction(i=>hooks.PR.id===i&&!hooks.PR.busy,i)},go=async t=>{const i=await id(t);await p.evaluate(i=>hooks.jump(i),i);await at(t)};
    const ASK='What do you need?',PRICE='Your price',OVER='Ways to bring the price down',WORKS='How the price is worked out',SPLIT='Where the {Price} goes',SUM='Next steps for {Client}';

    // ---- the editor shows defaults, results included
    assert.equal(await text('#edbox [data-field=title]'),'Monitoring for Northgate Storage');
    assert.equal(await now('Price'),4*12*85+4*540);
    // editing shows the name, and { offers the rest
    await p.locator('#edbox [data-field=sub]').click();
    assert.equal(await text('#edbox [data-field=sub]'),'{Sites} sites, {Sensors per site} sensors at each');
    await p.keyboard.press('Control+A');await p.keyboard.type('Priced at {pri');
    await p.locator('.token-pop button',{hasText:'Price'}).waitFor();await p.keyboard.press('Enter');await p.keyboard.type(' in all');await p.keyboard.press('Enter');
    assert.equal(await p.evaluate(()=>hooks.deck.scenes[0].c.sub),'Priced at {Price} in all');
    assert.equal(await text('#edbox [data-field=sub]'),'Priced at £6,240 in all');

    // ---- the table of values
    await p.locator('#slidetools [data-cmd=values]').click();
    const card=n=>p.locator('.values-edit .vcard').filter({has:p.locator(`[data-k=name][value="${n}"]`)});
    await card('Client').locator('[data-k=name]').fill('Customer');await p.keyboard.press('Enter');
    assert.equal(await p.evaluate(()=>hooks.deck.scenes[0].c.title),'Monitoring for {Customer}');
    assert.equal(await p.evaluate(()=>hooks.deck.scenes.find(s=>s.template==='compare').c.title),'Next steps for {Customer}');
    await p.locator('.values-edit [data-new=choice]').click();
    const last=p.locator('.values-edit .vcard').last();await last.locator('[data-o="0"]').fill('Red');await p.keyboard.press('Enter');
    assert.deepEqual(await p.evaluate(()=>{const v=hooks.deck.values.at(-1);return [v.value,v.options.map(o=>o.text)]}),['Red',['Red','Option 2']]);
    await last.locator('[data-do=drop]').click();
    assert.equal(await p.evaluate(()=>hooks.deck.values.length),12);
    await p.keyboard.press('Escape');
    await p.evaluate(()=>hooks.mutate(()=>{for(const s of hooks.deck.scenes)s.c=JSON.parse(JSON.stringify(s.c).replaceAll('{Customer}','{Client}'));hooks.valueByName('Customer').name='Client'}));
    // a default set on the slide moves the linked box in the drawing
    await p.evaluate(i=>{hooks.st.sel=i;hooks.render()},await id(ASK));
    await p.locator('#edbox input[aria-label=Sites][type=number]').fill('5');await p.keyboard.press('Enter');
    assert.equal(await p.evaluate(()=>hooks.deck.scenes.find(s=>s.hidden).c.diagram.logic.nodes.find(n=>n.name==='Sites').logic.value),5);
    assert.equal(await now('Price'),5*12*85+5*540);
    await p.evaluate(()=>hooks.undo());assert.equal(await now('Price'),6240);

    // ---- presenting
    await p.evaluate(i=>hooks.present(i),await id(ASK));
    const sites=p.locator('#pbox input[aria-label=Sites][type=number]'),out=p.locator('#pbox .made output'),next=p.locator('#meetingBar .go');
    assert.equal(await p.locator('#slideCount').innerText(),'2 of 5');
    await sites.fill('8');await p.keyboard.press('Enter');
    await p.locator('#pbox [data-pick=Full]').click();
    const big=8*12*85+8*1320;assert.equal(await now('Price'),big);assert.equal(await out.innerText(),'£18,720');
    assert.equal(await p.evaluate(()=>hooks.valueByName('Sites').value),4,'presenting never changes the default');
    await sites.fill('99');await p.keyboard.press('Enter');assert.equal(await now('Sites'),20,'kept within the limits');
    await p.locator('#pbox [data-v="v-sites"] [data-default]').click();assert.equal(await now('Sites'),4);
    await sites.fill('8');await p.keyboard.press('Enter');
    await shot(p,'ask');

    // ---- the values hold on later slides and choose the next one
    await p.evaluate(()=>hooks.goNext());await at(PRICE);
    assert.equal(await text('#pbox .stat'),'£18,720');assert.equal(await next.innerText(),'Next: '+OVER+' ›');
    // a button opens the hidden slide, Next comes back, and a box there changes the value
    await p.locator('#pbox [data-vbtn="0"]').click();await at(WORKS);
    assert.equal(await p.locator('#slideCount').innerText(),'Hidden');assert.equal(await next.innerText(),'Next: '+PRICE+' ›');
    const slider=p.locator('#pbox input[aria-label=Sites]');assert.equal(await slider.inputValue(),'8');
    await shot(p,'workings');
    await slider.evaluate(e=>{e.value=9;e.dispatchEvent(new Event('input',{bubbles:true}))});
    assert.equal(await now('Sites'),9);await p.evaluate(()=>hooks.goNext());await at(PRICE);
    assert.equal(await text('#pbox .statl'),'for 108 sensors across 9 sites');
    await p.evaluate(()=>hooks.goNext());await at(OVER);
    for(let i=0;i<3;i++)await p.locator(`#pbox [data-vbtn="${i}"]`).click();
    assert.equal(await now('Support plan'),'Basic');assert.equal(await text('#pbox .kick'),('£6,120 against a budget of £10,000').toUpperCase());
    await p.evaluate(()=>hooks.goBack());await at(PRICE);assert.equal(await next.innerText(),'Next: Where the £6,120 goes ›','within budget now');
    await p.evaluate(()=>hooks.goNext());await at(SPLIT);
    await p.locator('#pbox .spl-live .main-svg').first().waitFor();const before=await p.evaluate(()=>JSON.stringify(document.querySelector('#pbox .spl-live').data[0].y));
    await p.evaluate(()=>{hooks.VAL.set.set('v-fast-delivery',true)});await p.waitForFunction(b=>JSON.stringify(document.querySelector('#pbox .spl-live').data[0].y)!==b,before);

    // ---- reset asks first, and can be undone
    await go(SUM);const reset=p.locator('#pbox [data-vbtn="0"]');
    await reset.click();assert.equal(await reset.innerText(),'Press again to reset');assert.equal(await now('Sites'),9);
    await reset.click();assert.equal(await now('Sites'),4);assert.equal(await now('Support plan'),'Standard');assert.match(await text('#pbox .cmp'),/£6,240/);
    await p.locator('#toast button',{hasText:'Undo'}).click();assert.equal(await now('Sites'),9);

    // ---- stopping keeps them for the handout and for carrying on; reset from the ⋯ menu
    await p.evaluate(()=>hooks.exitPresent());
    const sheet=await p.evaluate(()=>hooks.handoutHTML(hooks.lastRun()));assert.ok(/9<\/span> sites/.test(sheet)||sheet.includes('9 sites'));
    assert.ok(!(await p.evaluate(()=>hooks.handoutHTML(hooks.wholeDeckRun()))).includes('How the price is worked out</h3>'));
    assert.equal(await now('Sites'),4,'the editor still shows defaults');
    await p.evaluate(i=>hooks.present(i),await id(SUM));assert.equal(await now('Sites'),9);
    await p.locator('#moreMeeting').click();
    assert.equal(await p.locator('#menu .mi',{hasText:WORKS}).count(),1);
    await p.locator('#menu .mi',{hasText:'Reset values'}).click();assert.equal(await now('Sites'),9);
    await p.locator('#toast button',{hasText:'Reset'}).click();assert.equal(await now('Sites'),4);

    // ---- a slide that sets values does so going forward, not going back
    await p.evaluate(()=>hooks.exitPresent());
    await p.evaluate(()=>hooks.mutate(()=>{hooks.deck.scenes.find(s=>s.c.title==='Your price').sets={'v-sites':3}}));
    await p.evaluate(i=>hooks.present(i),await id(ASK));await p.evaluate(()=>hooks.goNext());await at(PRICE);assert.equal(await now('Sites'),3);
    await p.evaluate(()=>hooks.goBack());await at(ASK);await sites.fill('6');await p.keyboard.press('Enter');
    await go(SUM);await p.evaluate(()=>hooks.goBack());await at(ASK);assert.equal(await now('Sites'),6);

    // ---- the audience window: values follow, hidden slides stay private
    const [aud]=await Promise.all([ctx.waitForEvent('page'),p.evaluate(()=>hooks.presenterCmd('audience'))]);
    await aud.waitForFunction(()=>document.querySelector('#pbox .made output')?.textContent==='£9,360');
    assert.ok(await aud.locator('#pbox .vals input').first().isDisabled());
    await sites.fill('7');await p.keyboard.press('Enter');await aud.waitForFunction(()=>document.querySelector('#pbox .made output')?.textContent==='£10,920');
    await go(WORKS);await p.waitForTimeout(300);assert.match(await text('#pbox h2',aud),/What do you need/);
    await go(SUM);await aud.waitForFunction(()=>/Next steps/.test(document.querySelector('#pbox')?.innerText));
    await p.evaluate(()=>hooks.openTravel());await p.locator('.travel').waitFor();assert.equal(await p.locator('.travel [data-card]').count(),6);await p.waitForTimeout(1100);await p.keyboard.press('Escape');await p.waitForFunction(()=>!document.querySelector('.travel'));
    await aud.close();await p.evaluate(()=>hooks.exitPresent());

    // ---- hiding a slide on the main path
    const split=await id(SPLIT);await p.evaluate(i=>hooks.toggleHidden(hooks.deck.scenes.find(s=>s.id===i)),split);
    assert.equal(await p.evaluate(()=>hooks.trunkLen()),4);assert.equal(await p.evaluate(()=>hooks.slideNum(hooks.deck.scenes.find(s=>s.template==='compare'))),'4');
    await p.evaluate(i=>hooks.present(i),await id(OVER));assert.match(await next.innerText(),/Next steps/);await p.evaluate(()=>hooks.exitPresent());

    // ---- sharing a box from its Details
    await p.evaluate(i=>{const s=hooks.deck.scenes.find(s=>s.id===i);hooks.st.view='scene';hooks.st.sel=i;hooks.st.edSel='b:'+s.c.diagram.boxes.find(b=>b.label==='Fast delivery fee').id;hooks.render();hooks.openSlideProperties()},await id(WORKS));
    await p.locator('.shared-row select').selectOption('+');
    assert.deepEqual(await p.evaluate(()=>{const v=hooks.valueByName('Fast delivery fee');return [v.kind,v.value,v.unit]}),['number',1500,'£']);

    // ---- the quiz: nothing is picked until it is tapped, and the score picks the ending
    await p.goto('https://app.test/sidequest/?demo=quiz&slide=1');await p.waitForSelector('#edbox .slide');
    await p.evaluate(()=>hooks.present(hooks.deck.scenes[1].id));assert.equal(await p.locator('#pbox .tiles [aria-pressed=true]').count(),0);
    for(const [i,a] of ['Pacific','11 km','Dolphin'].entries()){await p.waitForFunction(i=>hooks.PR.id===hooks.deck.scenes[i+1].id&&!hooks.PR.busy,i);await p.locator(`#pbox [data-pick="${a}"]`).click();if(i<2)await p.evaluate(()=>hooks.goNext())}
    assert.equal(await now('Level'),'Expert');await p.evaluate(()=>hooks.goNext());await p.waitForFunction(()=>/3 out of 3/.test(document.querySelector('#pbox').innerText)&&!hooks.PR.busy);await shot(p,'quiz');
    await p.evaluate(()=>hooks.goNext());await p.waitForFunction(()=>!hooks.PR.busy&&document.querySelector('#pbox [data-vbtn]'));
    await p.locator('#pbox [data-vbtn]').click();await p.locator('#pbox [data-vbtn]').click();await p.waitForFunction(()=>hooks.PR.id===hooks.deck.start);assert.equal(await now('Score'),0);
    await ctx.close();

    // ---- an upright phone gets the controls below the slide
    const small=await context({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),m=await small.newPage();
    await m.goto('https://app.test/sidequest/?demo=quote&slide=2');await m.waitForSelector('#edbox .slide');await m.evaluate(()=>hooks.present(hooks.deck.scenes[1].id));
    const stack=m.locator('.live-stack');await stack.locator('[data-pick=Basic]').tap();
    assert.equal(await stack.locator('.made output').innerText(),'£4,080');
    assert.ok((await stack.locator('[data-pick=Basic]').boundingBox()).height>=42);await shot(m,'phone');
    assert.deepEqual(errors,[]);console.log('PASS shared values, live text, buttons, reset, hidden slides and routes');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
