// A box on a slide chooses the slide that Next goes to.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const sq=fs.readFileSync('app/sidequest/index.html','utf8').replace(/\}\)\(\);\s*<\/script>\s*<\/body>/,'window.hooks={st,render,PR,present,analyse,normalize,deleteScene,insertAfter,blankScene,mutate,get deck(){return deck},set deck(d){deck=d}};})();</script></body>');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const ctx=await browser.newContext({viewport:{width:1366,height:900}}),errors=[];ctx.setDefaultTimeout(6000);
    ctx.on('page',p=>p.on('pageerror',e=>{errors.push(e.message);console.error(e)}));
    await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!=='https://app.test')return r.abort();if(u.pathname==='/sidequest/')return r.fulfill({contentType:'text/html',body:sq});return r.fulfill({path:'app'+(u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname)}).catch(()=>r.fulfill({status:404,body:''}))});
    const shot=async(p,n)=>{if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/cs-'+n+'.png'})};
    const p=await ctx.newPage();await p.goto('https://app.test/sidequest/?demo=decisions&slide=1');await p.waitForSelector('#edbox .dbox');
    // Three slides: Choose (dropdown) → Summary → Close.
    const setup=()=>p.evaluate(()=>{const H=hooks,mk=(id,t,title,next,x={})=>{const s=H.blankScene(t,{title,...x});s.id=id;s.next=next;return s};
      const box=(id,label,x,y)=>({id,label,color:'blue',shape:'rounded',x,y,w:320,h:140});
      const d=structuredClone(H.deck);d.mapmoves='off';d.start='choose';d.scenes=[mk('choose','diagram','Which option?','sum',{diagram:{boxes:[box('pick','Option',180,330),box('big','Is Premium',900,330)],links:[],logic:{id:'g1',title:'Options',scenarios:[],
        nodes:[{id:'pick',name:'Option',logic:{op:'choice',options:[{id:'a',text:'Basic'},{id:'b',text:'Standard'},{id:'c',text:'Premium'}],value:'a'}},{id:'big',name:'Is Premium',logic:{op:'match',match:'Premium',matchId:'c'}}],links:[{from:'pick',to:'big'}]}}}),
        mk('sum','bullets','Summary','end'),mk('end','bullets','Close',null)];
      d.scenes.forEach((s,i)=>{s.x=i*330;s.y=0});H.deck=H.normalize(d);H.st.view='scene';H.st.sel='choose';H.st.edSel=null;H.render()});
    await setup();
    const title=id=>p.evaluate(id=>hooks.deck.scenes.find(s=>s.id===id)?.c.title,id),scene=id=>p.evaluate(id=>hooks.deck.scenes.find(s=>s.id===id),id);
    await p.locator('#edbox [data-bid=pick]').click({position:{x:14,y:14}});
    await p.locator('#sel-bar [data-bar=route]').click();const ed=p.locator('.ui-pop .route-edit');await ed.waitFor();
    assert.deepEqual(await ed.locator('label span').allInnerTexts(),['Basic','Standard','Premium','Anything else']);
    // one existing slide, one made here; Basic keeps the normal Continue
    await ed.locator('[data-out=b]').selectOption('end');await ed.locator('[data-out=c]').selectOption('+');
    let s=await scene('choose');assert.equal(s.route.to.b,'end');assert.equal(s.route.to.a,undefined);
    const prem=s.route.to.c;assert.equal(await title(prem),'Premium');assert.equal((await scene(prem)).next,'sum');await shot(p,'editor');
    // on the map every choice is a path, with nothing unreachable
    const an=()=>p.evaluate(()=>{const a=hooks.analyse();return {stray:hooks.deck.scenes.filter(s=>!a.tIdx.has(s.id)&&!a.quest.has(s.id)).length,issues:a.issues.size}});
    assert.deepEqual(await an(),{stray:0,issues:0});
    await p.keyboard.press('Escape');await p.evaluate(()=>{hooks.st.view='map';hooks.render()});
    assert.ok((await p.locator('#mcontent .mlabel').allInnerTexts()).includes('Premium'));await shot(p,'map');
    // presenting: Next names the slide and goes there
    const go=p.locator('#meetingBar .go'),at=id=>p.waitForFunction(id=>hooks.PR.id===id&&!hooks.PR.busy,id),pick=p.locator('#present select[aria-label=Option]');
    await p.evaluate(()=>hooks.present('choose'));await pick.waitFor();
    assert.equal(await go.innerText(),'Next: Summary ›');
    await pick.selectOption({label:'Premium'});assert.equal(await go.innerText(),'Next: Premium ›');await shot(p,'present');
    await pick.evaluate(e=>e.blur());await p.keyboard.press('ArrowRight');await at(prem);
    await p.keyboard.press('ArrowRight');await at('sum');
    await p.keyboard.press('ArrowLeft');await at(prem);await p.keyboard.press('ArrowLeft');await at('choose');
    assert.equal(await go.innerText(),'Next: Premium ›','the choice is remembered');
    await pick.selectOption({label:'Standard'});await go.click();await at('end');assert.ok(await go.isDisabled());
    await p.evaluate(()=>hooks.present('choose'));await pick.waitFor();await go.click();await at('sum');
    await p.keyboard.press('Escape');await p.waitForFunction(()=>!hooks.PR.on);
    // a restricted Continue still holds, whichever slide was chosen
    await p.evaluate(()=>{const s=hooks.deck.scenes[0];s.decision={graph:'g1',node:'big',when:true,mode:'restrict'};hooks.present('choose')});await pick.waitFor();
    await pick.selectOption({label:'Standard'});await pick.evaluate(e=>e.blur());await p.keyboard.press('ArrowRight');await p.waitForTimeout(300);assert.equal(await p.evaluate(()=>hooks.PR.id),'choose');
    await pick.selectOption({label:'Premium'});assert.match(await p.locator('#routeBar [data-rule=next]').innerText(),/Premium/);await pick.evaluate(e=>e.blur());await p.keyboard.press('ArrowRight');await at(prem);
    await p.keyboard.press('Escape');await p.waitForFunction(()=>!hooks.PR.on);
    // a slide for each, all coming back to the same place; a slide added after stays on every path
    await setup();await p.locator('#edbox [data-bid=pick]').click({position:{x:14,y:14}});await p.locator('#sel-bar [data-bar=route]').click();await ed.locator('[data-all]').click();
    s=await scene('choose');assert.equal(Object.keys(s.route.to).length,3);for(const id of Object.values(s.route.to))assert.equal((await scene(id)).next,'sum');
    assert.equal(await ed.locator('[data-all]').count(),0);await shot(p,'each');await p.keyboard.press('Escape');
    await p.evaluate(()=>hooks.mutate(()=>hooks.insertAfter(hooks.deck.scenes[0],hooks.blankScene('bullets',{title:'Common'}))));
    s=await scene('choose');assert.equal(await title(s.next),'Common');for(const id of Object.values(s.route.to))assert.equal((await scene(id)).next,s.next);
    // deleting a chosen slide falls back to Continue; renaming an option keeps its slide
    await p.evaluate(id=>hooks.deleteScene(id),s.route.to.b);s=await scene('choose');assert.deepEqual(Object.keys(s.route.to),['a','c']);assert.deepEqual(await an(),{stray:0,issues:0});
    // a yes/no box, and a later slide steered by an earlier one from Details
    await setup();await p.locator('#edbox [data-bid=big]').click({position:{x:14,y:14}});await p.locator('#sel-bar [data-bar=route]').click();
    assert.deepEqual(await ed.locator('label span').allInnerTexts(),['On','Off','Anything else']);await ed.locator('[data-out=on]').selectOption('end');await p.keyboard.press('Escape');
    await p.evaluate(()=>{hooks.st.sel='sum';hooks.st.edSel=null;hooks.render()});await p.evaluate(()=>document.querySelector('#insp [data-route-by]')?.closest('.ui-pane')?.dataset.tab).then(t=>assert.equal(t,'Live'));
    await p.evaluate(()=>{const x=document.querySelector('#insp [data-route-by]');x.value=JSON.stringify(['g1','pick']);x.dispatchEvent(new Event('change',{bubbles:true}));const y=document.querySelector('#insp [data-out=a]');y.value='+';y.dispatchEvent(new Event('change',{bubbles:true}))});
    s=await scene('sum');assert.deepEqual([s.route.graph,s.route.node],['g1','pick']);
    await p.evaluate(()=>hooks.present('choose'));await pick.waitFor();assert.equal(await go.innerText(),'Next: Summary ›');await go.click();await at('sum');assert.equal(await go.innerText(),'Next: Basic ›');
    await p.keyboard.press('Escape');await p.waitForFunction(()=>!hooks.PR.on);
    // a phone, upright
    await setup();await p.setViewportSize({width:390,height:844});await p.waitForTimeout(200);await p.locator('#edbox [data-bid=pick]').click({position:{x:8,y:8}});await p.locator('#sel-bar [data-bar=route]').click();await ed.waitFor();await ed.locator('[data-all]').click();await shot(p,'phone');
    const b=await p.locator('.ui-pop').boundingBox();assert.ok(b.x>=0&&b.x+b.width<=390);await p.keyboard.press('Escape');
    await p.evaluate(()=>hooks.present('choose'));await p.waitForTimeout(500);await p.locator('.live-stack select').selectOption({label:'Premium'});await p.waitForTimeout(150);assert.match(await go.innerText(),/Premium/);await shot(p,'phone-present');
    assert.deepEqual(errors,[]);console.log('choose slide: ok');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
