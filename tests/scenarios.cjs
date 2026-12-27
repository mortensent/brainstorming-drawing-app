// Scenario editing in both editors, slide-themed live views and the phone properties sheet.
const {cmd,pin,tab}=require('./shell.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright');
const sq=fs.readFileSync('app/sidequest/index.html','utf8').replace(/\}\)\(\);\s*<\/script>\s*<\/body>/,
  'window.hooks={build,loadDeck,importLinkboard,st,render,decisionSession,PR};})();</script></body>');
async function open(browser,options={}){
  const ctx=await browser.newContext({viewport:{width:1366,height:900},...options}),errors=[];
  ctx.setDefaultTimeout(5000);
  ctx.on('page',p=>{p.on('pageerror',e=>{errors.push(e.message);console.error(e)});p.on('dialog',d=>d.accept('Busy day'))});
  await ctx.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.origin!=='https://app.test')return r.abort();
    if(u.pathname==='/sidequest/')return r.fulfill({contentType:'text/html',body:sq});
    if(u.pathname==='/')return r.fulfill({path:'app/index.html'});
    return r.abort();
  });
  return {ctx,errors,page:await ctx.newPage()};
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    // Linkboard: edit scenarios in the drawing's properties.
    const {ctx,errors,page:p}=await open(browser);
    await p.goto('https://app.test/');
    await p.waitForSelector('[data-node]');
    await p.evaluate(()=>Linkboard.load({id:'scenarios',title:'Scenarios',nodes:[],edges:[],tags:[]}));
    await p.click('[data-cmd=insert]');await p.click('[data-example]');await cmd(p,'scenarios');
    const ed=p.locator('#insp .scenario-editor');
    assert.deepEqual(await ed.locator('[data-pick]').allInnerTexts(),['Over budget','Late delivery']);
    await ed.locator('[data-new]').click();
    assert.equal(await ed.locator('[data-name]').inputValue(),'Scenario 3');
    await ed.locator('[data-name]').fill('Rush job');await ed.locator('[data-name]').press('Enter');
    const lead=ed.locator('.sc-field').filter({hasText:'Lead time'});
    await lead.locator('[data-val]').fill('7');await lead.locator('[data-val]').press('Enter');
    await lead.locator('[data-nudge="1"]').click();
    const budget=ed.locator('.sc-th').filter({hasText:'Within budget'});
    await budget.locator('[data-limit]').fill('9000');await budget.locator('[data-limit]').press('Enter');
    await ed.locator('[data-default]').check();
    const saved=()=>p.evaluate(()=>[Linkboard.doc.logicScenarios.at(-1),Linkboard.doc.logicDefaultScenario]);
    let [rush,first]=await saved();
    assert.equal(rush.name,'Rush job');
    assert.equal(Object.values(rush.values)[0],8);
    assert.deepEqual(Object.values(rush.thresholds),[{limit:9000}]);
    assert.equal(first,rush.id);
    await ed.locator('summary').click();
    assert.match(await ed.locator('.sc-table').innerText(),/Rush job[\s\S]*8 days[\s\S]*≤ £9,000/);
    // The default loads when presenting. Update overwrites it from the live values.
    await p.click('#blocks-present');
    const live=p.locator('#drawing-presentation');
    assert.equal(await live.locator('[data-scenario]').evaluate(s=>s.selectedOptions[0].text),'Rush job');
    assert.match(await live.locator('.dv-threshold').filter({hasText:'Within budget'}).innerText(),/≤ £9,000/);
    await live.locator('.dv-node[data-op=number] input').fill('11');
    await live.locator('[data-dv-more]').click();await live.locator('[data-update]').click();
    [rush]=await saved();
    assert.equal(Object.values(rush.values).includes(11),true);
    assert.equal(Object.values(rush.thresholds)[0].limit,9000);
    await live.locator('[data-save]').click();
    assert.equal(await live.locator('[data-scenario]').evaluate(s=>s.selectedOptions[0].text),'Busy day');
    await live.locator('[data-return]').click();
    await ed.locator('[data-pick]').filter({hasText:'Busy day'}).click();
    await ed.locator('[data-delete]').click();
    assert.deepEqual(await ed.locator('[data-pick]').allInnerTexts(),['Over budget','Late delivery','▶ Rush job']);

    // Side quest: per-slide default scenario, kept when the slide is revisited.
    await p.goto('https://app.test/sidequest/?demo=decisions&slide=1');
    await p.click('#scenechips [data-scene-set]:nth-child(3)');await p.click('#scenechips [data-scene-edit]');
    await p.waitForSelector('#insp .scenario-editor');
    const sqEd=p.locator('#insp .scenario-editor');
    await sqEd.locator('[data-pick]').filter({hasText:'Late delivery'}).click();
    await sqEd.locator('[data-default]').check();
    const late=await p.evaluate(()=>SideQuest.deck.scenes[0].c.decisionScenario);
    assert.ok(late);
    await p.click('[data-cmd=present-start]');
    await p.waitForSelector('#pbox .decision-view');
    assert.equal(await p.evaluate(()=>hooks.decisionSession.runs.values().next().value.scenario),late);
    assert.match(await p.locator('#pbox .dv-threshold').filter({hasText:'On schedule'}).innerText(),/Fail/);
    // Slide themes, not the device theme, colour the live view.
    await p.evaluate(()=>{SideQuest.exit();SideQuest.deck.theme='midnight';SideQuest.present(SideQuest.deck.start)});
    await p.waitForSelector('#pbox .decision-view');
    const colours=await p.evaluate(()=>{const v=document.querySelector('#pbox .decision-view');return [getComputedStyle(v).color,getComputedStyle(document.querySelector('#pbox .dv-node')).backgroundColor]});
    assert.equal(colours[0],'rgb(238, 242, 255)');assert.ok(colours[1].match(/[\d.]+/g).slice(-3).every(v=>+v<.4),'dark tint '+colours[1]);
    await p.evaluate(()=>SideQuest.exit());
    assert.deepEqual(errors,[]);
    await ctx.close();

    // Phone: a selection bar and a bottom sheet replace the side panel.
    const phone=await open(browser,{viewport:{width:390,height:844},hasTouch:true,isMobile:true});
    const m=phone.page;
    await m.goto('https://app.test/');
    await m.waitForSelector('[data-node]');
    await m.evaluate(()=>Linkboard.load({id:'phone',title:'Phone',nodes:[
      {id:'speed',name:'Speed',x:0,y:-60,w:190,h:74,logic:{op:'slider',value:25,min:0,max:100,step:1,unit:'rpm'}},
      {id:'guard',name:'Speed limit',x:0,y:80,w:190,h:74,logic:{op:'threshold',test:'≤',limit:50}}],
      edges:[{id:'signal',from:'speed',to:'guard',logicWire:true}]}));
    await m.tap('[data-node=guard]');
    assert.equal(await m.isVisible('#right'),false);
    await m.locator('#sel-bar button').filter({hasText:'Details'}).tap();
    await m.locator('#right .threshold-editor').waitFor();
    await m.waitForTimeout(400);
    const sheet=await m.locator('#right').boundingBox();
    assert.ok(sheet.y>300&&sheet.y+sheet.height<=845,JSON.stringify(sheet));
    const box=await m.locator('[data-node=guard]').boundingBox();
    assert.ok(box.y+box.height<=sheet.y);
    await m.locator('#right [data-up]').tap();
    assert.equal(await m.evaluate(()=>Linkboard.doc.nodes[1].logic.limit),51);
    await m.locator('.sheet-close').tap();
    await m.touchscreen.tap(30,200);
    await m.click('[data-cmd=insert]');await m.click('#left [data-block=add]');await m.locator('#sel-bar button').filter({hasText:'Details'}).tap();
    await m.locator('#right [data-source="0"]').selectOption({label:'Speed'});
    assert.equal(await m.evaluate(()=>Linkboard.doc.edges.filter(e=>e.to===Linkboard.doc.nodes[2].id).length),1);
    await m.goto('https://app.test/sidequest/?demo=decisions&slide=1');
    await m.locator('#edbox .dbox').filter({hasText:'Within budget'}).tap();
    await m.locator('#sel-bar button').filter({hasText:'Details'}).tap();
    await m.locator('#right.drawer-open .threshold-editor').waitFor();
    await m.waitForTimeout(400);
    const slide=await m.locator('#edbox').boundingBox(), panel=await m.locator('#right').boundingBox();
    assert.ok(slide.y+slide.height<=panel.y+1);
    assert.deepEqual(phone.errors,[]);
    console.log('PASS scenario editing, defaults, update and save, slide-themed live views, phone selection bar and properties sheet');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
