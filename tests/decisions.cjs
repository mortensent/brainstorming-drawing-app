const {cmd,pin,tab}=require('./shell.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright');
const D=require('node:vm').runInNewContext(fs.readFileSync('src/shared/decision-engine.js','utf8')+'\nDecisions');
function model(spec){
  const nodes=[],links=[];
  for(const [id,[op,from,config]] of Object.entries(spec)){
    nodes.push({id,name:id,logic:{op,...config}});
    for(const source of from||[])links.push({from:source,to:id});
  }
  return D.create({nodes,links});
}
const r=model({
  b:['number',[],{value:5}],cmp:['compare',['pressure','b'],{test:'>',limit:100}],
  fixed:['threshold',['pressure'],{test:'≤',limit:6}],
  a:['switch'], reset:['button'], clock:['elapsed',[],{unit:'s'}],
  count:['count',['a','reset']],latched:['latch',['a','reset']],rising:['rise',['a']],falling:['fall',['a']],
  on:['onDelay',['a'],{seconds:2}],off:['offDelay',['a'],{seconds:1}],
  bad:['and',['a','clock']], loop:['not',['loop']],
  pressure:['slider',[],{value:6,unit:'bar'}],check:['compare',['pressure'],{test:'≥',limit:5,band:.5}],
  fee:['number',[],{value:12,unit:'£'}],cost:['mul',['fee','clock']],mix:['add',['fee','clock']],
  table:['truth',['a','reset'],{rows:[['00',true],['10',false]]}], safe:['div',['fee','clock']]
});
const get=k=>r.values.get(k);
function set(k,v,t){r.settings.set(k,v);r.tick(t)}
assert.equal(get('fixed'),true);assert.equal(get('cmp'),true);
r.setThreshold('fixed',{test:'<',limit:6});r.tick(0);assert.equal(get('fixed'),false);
r.reset(0);assert.equal(get('fixed'),true);
assert.equal(get('off'),false);assert.equal(get('table'),true);
for(const k of ['bad','loop','mix','safe'])assert.ok(r.errors.has(k));
set('a',true,100);assert.equal(get('rising'),true);assert.equal(get('count'),1);
assert.equal(get('table'),false);r.tick(2099);assert.equal(get('on'),false);assert.equal(get('rising'),false);
r.tick(2100);assert.equal(get('on'),true);assert.equal(get('clock'),2.1);assert.equal(get('count'),1);
set('a',false,2200);assert.equal(get('latched'),true);assert.equal(get('falling'),true);
r.tick(3199);assert.equal(get('off'),true);r.tick(3200);assert.equal(get('off'),false);
set('reset',true,4000);assert.equal(get('count'),0);assert.equal(get('latched'),false);assert.equal(get('cost'),48);
set('pressure',4.8,4010);assert.equal(get('check'),true);set('pressure',4.4,4020);assert.equal(get('check'),false);
r.reset(5000);assert.equal(get('clock'),0);assert.equal(get('pressure'),6);
console.log('PASS clock, edge detection, timers, reset, counter, latch, hysteresis, truth table and invalid signals');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
 try{
  const ctx=await browser.newContext({viewport:{width:1366,height:820}}),errors=[];
  ctx.setDefaultTimeout(5000);
  ctx.on('page',p=>p.on('pageerror',e=>{errors.push(e.message);console.error(e)}));
  const sq=fs.readFileSync('app/sidequest/index.html','utf8').replace(/\}\)\(\);\s*<\/script>\s*<\/body>/,
   'window.hooks={writeExport,session,PR,build,loadDeck,importLinkboard,st,render,goNext,goDetour,decisionSession};})();</script></body>');
  await ctx.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!=='https://app.test')return r.abort();
   if(u.pathname==='/sidequest/')return r.fulfill({contentType:'text/html',body:sq});
   if(u.pathname==='/')return r.fulfill({path:'app/index.html'});
   return r.abort();
  });
  await pin(ctx);const p=await ctx.newPage();
  await p.goto('https://app.test/');
  await p.waitForSelector('[data-node]');
  await p.evaluate(()=>Linkboard.load({id:'mixed',title:'Workshop',nodes:[
    {id:'motor',name:'Motor drive',x:-270,y:-60,w:180,h:80,color:'blue'},
    {id:'speed',name:'Speed',x:0,y:-60,w:190,h:74,logic:{op:'slider',value:25,min:0,max:100,step:1,unit:'rpm'}},
    {id:'guard',name:'Speed limit',x:300,y:-60,w:190,h:74,logic:{op:'threshold',test:'≤',limit:50}}
  ],edges:[{id:'ordinary',from:'motor',to:'speed'},{id:'signal',from:'speed',to:'guard',logicWire:true}],
  diagramInk:[{color:'#e3404c',points:[[-270,40,3],[-90,44,3]]}]}));
  await p.click('#blocks-present');
  const live=p.locator('#drawing-presentation');
  await live.locator('.dv-map input[type=range]').press('End');
  assert.match(await live.locator('.dv-threshold').innerText(),/Fail/);
  assert.equal(await live.locator('[data-node=motor]').textContent(),'Motor drive');
  assert.equal(await live.locator('[data-edge=ordinary] .line').count(),1);
  assert.equal(await live.locator('g[stroke="#e3404c"] path').count(),1);
  await p.click('[data-return]');
  assert.equal(await p.evaluate(()=>Linkboard.doc.nodes[1].logic.value),25);
  await p.evaluate(()=>Linkboard.load({id:'conversion',nodes:[
    {id:'sensor',name:'Probe',x:0,y:0,logic:{op:'number',min:-50,max:150,step:.5,value:19.5,unit:'°C'}},
    {id:'condition',name:'Temperature limit',x:250,y:0}
  ],edges:[]}));
  await p.click('#canvas [data-node=condition]');
  await p.click('#sel-bar [data-bar=type]');await p.click('.ui-pop [data-block=threshold]');
  await p.getByRole('combobox',{name:'Input',exact:true}).selectOption('sensor');
  await p.fill('#insp [data-limit]','19.5');
  assert.match(await p.innerText('#insp .th-result'),/Pass/);
  await p.click('#insp [data-down]');
  assert.equal(await p.inputValue('#insp [data-limit]'),'19');
  assert.match(await p.innerText('#insp .th-margin'),/0.5 °C above threshold/);
  await p.locator('#insp [data-slider]').press('ArrowRight');
  assert.equal(await p.inputValue('#insp [data-limit]'),'19.5');
  assert.equal(await p.evaluate(()=>Linkboard.doc.nodes[1].logic.op),'threshold');
  await p.click('[data-cmd=insert]');await p.click('#left [data-block=add]');
  const sumBox=p.locator('#canvas [data-node]').filter({hasText:/Σ/});
  assert.equal(await sumBox.locator('.lbl').textContent(),'Σ');
  const size=()=>p.evaluate(()=>{const {w,h}=Linkboard.doc.nodes.at(-1);return [w,h]});
  assert.deepEqual(await size(),[48,48]);
  await p.selectOption('#insp [data-type]','mul');
  assert.deepEqual(await size(),[190,74]);
  await p.selectOption('#insp [data-type]','add');
  await p.selectOption('#insp [data-source="0"]','sensor');
  await p.click('#canvas [data-node=condition]',{position:{x:15,y:15}});
  await p.selectOption('#insp [data-source="0"]',{label:'Sum'});
  await p.click('#blocks-present');
  assert.equal(await p.innerText('.dv-sum'),'Σ');
  assert.match(await p.innerText('.dv-source'),/Sum · 19.5/);
  await p.click('[data-return]');
  await p.evaluate(()=>Linkboard.load({id:'testLogic',title:'Decision model',nodes:[{id:'context',name:'Project notes',x:0,y:0,w:180,h:80}],diagramInk:[{color:'#e3404c',points:[[0,85,3],[180,93,3]]}],edges:[],tags:[]}));
  await p.click('[data-cmd=insert]');await p.click('[data-example]');await p.click('#blocks-present');
  const result=p.getByText('Ready to proceed',{exact:true});
  await result.waitFor();
  await p.click('[data-dv-more]');await p.selectOption('[data-scenario]','0');await p.getByText('Review requirements',{exact:true}).waitFor();
  await p.click('.dv-node .dv-why:has-text("Proceed")');
  assert.match(await p.innerText('.dv-detail'),/£12,500/);
  p.once('dialog',dialog=>dialog.accept('Too expensive'));
  await p.click('[data-save]');await p.click('[data-reset]');await result.waitFor();
  await p.click('[data-trace]');await p.waitForSelector('.dv-history path',{state:'attached'});
  await p.selectOption('[aria-label="Compare signal"]',{label:'Proceed'});
  assert.equal(await p.locator('.dv-history path').count(),2);
  await p.click('[data-return]');
  await p.click('[data-cmd=insert]');await p.click('#left [data-block=slider]');
  const setField=async(sel,value)=>{await p.fill(sel,value);await p.locator(sel).press('Tab')};
  await setField('[data-block-name]','Current');
  await p.selectOption('[data-prop=unit]','A');
  await setField('[data-prop=value]','20');
  await p.click('[data-cmd=insert]');await p.click('#left [data-block=threshold]');
  await setField('[data-block-name]','Current limit');
  await p.selectOption('[data-source="0"]',{label:'Current'});
  await p.selectOption('#insp [data-test]','≥');
  await p.fill('#insp [data-limit]','15');
  await p.click('#blocks-present');
  const current=p.locator('.dv-threshold:has-text("Current limit")');
  assert.equal(await current.locator('output').innerText(),'Pass');
  await current.click();
  await p.fill('.decision-view [data-limit]','25');
  assert.equal(await current.locator('output').innerText(),'Fail');
  await p.click('.decision-view [data-undo]');
  assert.equal(await current.locator('output').innerText(),'Pass');
  await p.click('[data-return]');
  const box=p.locator('#canvas [data-node]').filter({hasText:'On schedule'});
  await box.click();
  assert.equal(await p.inputValue('#insp [data-limit]'),'21');
  await p.click('#insp [data-up]');
  assert.equal(await p.inputValue('#insp [data-limit]'),'22');
  await p.selectOption('#insp [data-test]','>');
  assert.match(await box.textContent(),/22 days · Fail/);
  await p.click('#insp [data-undo]');
  await p.fill('#insp [data-limit]','24');
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem('linkboard.doc.testLogic'))?.nodes.find(n=>n.name==='On schedule')?.logic.limit===24);
  await p.reload();await box.waitFor();assert.match(await box.textContent(),/24 days · Pass/);
  await p.click('#blocks-present');await p.click('[data-dv-more]');await p.selectOption('[data-scenario]',{label:'Too expensive'});
  await p.getByText('Review requirements',{exact:true}).waitFor();
  await p.goto('https://app.test/sidequest/');
  await p.waitForFunction(()=>window.hooks&&window.SideQuest?.deck);
  await p.evaluate(()=>{
    const {build,loadDeck,importLinkboard,st}=hooks;
    loadDeck(build('Decision demo','paper',[
      {k:'a',t:'diagram',next:'b',det:[['c','Review']],c:{title:'Evaluate'}},
      {k:'b',t:'diagram',c:{title:'Proceed'}},
      {k:'c',t:'title',next:'b',c:{title:'Review'}}
    ]));
    const d=SideQuest.deck;d.mapmoves='off';
    for(const i of [1,0]){st.sel=d.scenes[i].id;importLinkboard('testLogic')}
  });
  const route=k=>p.locator('[data-route-key="'+k+'"][data-route-field=source]');
  await tab(p,'Live');
  await route('next').selectOption({label:'Decision model · Proceed'});
  await p.selectOption('[data-route-key=next][data-route-field=mode]','restrict');
  await route('0').selectOption({label:'Decision model · Proceed'});
  await p.selectOption('[data-route-key="0"][data-route-field=when]','false');
  const [download]=await Promise.all([p.waitForEvent('download'),p.evaluate(()=>hooks.writeExport('view'))]);
  const offline=await browser.newContext();
  offline.setDefaultTimeout(5000);
  const standalone=await offline.newPage();
  standalone.on('pageerror',e=>errors.push(e.message));
  const backup=await download.path();
  await standalone.route('**/*',r=>r.request().url()==='https://offline.test/deck.html'?
    r.fulfill({contentType:'text/html',body:fs.readFileSync(backup)}):r.abort());
  await standalone.goto('https://offline.test/deck.html');
  await standalone.evaluate(()=>SideQuest.present(SideQuest.deck.start));
  await standalone.locator('#pbox .dv-map [data-bid=context]').waitFor();
  await standalone.locator('#pbox .slide-ink path').waitFor();
  await standalone.click('#pbox [role=switch]');
  assert.ok(await standalone.isDisabled('#routeBar [data-rule=next]'));
  await offline.close();
  await p.evaluate(()=>SideQuest.present(SideQuest.deck.start));
  await p.waitForSelector('#pbox .decision-view');
  const audience=await ctx.newPage();
  await audience.goto('https://app.test/sidequest/?audience=1&session='+await p.evaluate(()=>hooks.session));
  await audience.waitForSelector('#pbox .decision-view');
  await audience.locator('#pbox .dv-map [data-bid=context]').waitFor();
  await p.locator('#pbox .dv-map [data-bid=context]').waitFor();
  const deadline=p.locator('#pbox .dv-threshold').filter({hasText:'On schedule'});
  await deadline.click();await p.fill('#pbox [data-limit]','10');
  await audience.waitForFunction(()=>[...document.querySelectorAll('#pbox .dv-threshold')].some(n=>n.innerText.includes('10 days')&&n.innerText.includes('Fail')));
  assert.equal(await audience.locator('.threshold-editor').count(),0);
  assert.ok(await p.isDisabled('#routeBar [data-rule=next]'));
  assert.equal(await p.evaluate(()=>SideQuest.deck.scenes[0].c.diagram.logic.nodes.find(n=>n.name==='On schedule').logic.limit),24);
  await p.click('#pbox [data-dv-more]');await p.click('#pbox [data-reset]');
  assert.match(await deadline.innerText(),/24 days/);
  await p.click('#pbox [role=switch]');
  await audience.getByText('Review requirements',{exact:true}).first().waitFor();
  assert.ok(await p.isDisabled('#routeBar [data-rule=next]'));
  assert.match(await p.innerText('#routeBar'),/Recommended/);
  await p.evaluate(()=>hooks.goNext());
  assert.ok(await p.evaluate(()=>hooks.PR.id===SideQuest.deck.start));
  await p.click('#routeBar button:has-text("Override")');
  await p.click('#routeBar [data-rule=next]');
  await p.waitForFunction(()=>!hooks.PR.busy&&hooks.PR.id===SideQuest.deck.scenes[1].id);
  assert.equal(await p.getAttribute('#pbox [role=switch]','aria-checked'),'false');
  await p.evaluate(()=>{SideQuest.exit();SideQuest.deck.scenes[0].detours[0].decision.mode='auto';SideQuest.present(SideQuest.deck.start)});
  assert.equal(await p.getAttribute('#pbox [role=switch]','aria-checked'),'true');
  await p.click('#pbox [role=switch]');
  await p.waitForFunction(()=>!hooks.PR.busy&&hooks.PR.id===SideQuest.deck.scenes[2].id,null,{timeout:15000});
  await p.goto('https://app.test/sidequest/?demo=decisions&slide=1');
  await p.locator('#edbox .dbox').filter({hasText:'On schedule'}).click();
  await p.fill('#insp [data-limit]','12');
  assert.match(await p.innerText('#insp .th-result'),/Fail/);
  assert.deepEqual(await p.evaluate(()=>SideQuest.deck.scenes.filter(s=>s.c.diagram.logic).map(s=>s.c.diagram.logic.nodes.find(n=>n.name==='On schedule').logic.limit)),[12,12]);
  await p.click('[data-cmd=present-start]');
  await deadline.click();
  assert.equal(await p.inputValue('#pbox [data-limit]'),'12');
  await p.fill('#pbox [data-limit]','25');
  assert.ok(!await p.isDisabled('#routeBar [data-rule=next]'));
  await p.evaluate(()=>{SideQuest.exit();SideQuest.present(SideQuest.deck.start)});
  assert.match(await deadline.innerText(),/12 days/);
  await p.click('#pbox [data-dv-more]');await p.selectOption('#pbox [data-scenario]','0');
  await p.waitForSelector('#routeBar [data-rule=next]:disabled');
  await p.click('#routeBar button:has-text("Why?")');
  assert.match(await p.innerText('#routeBar div'),/£12,500/);
  await p.evaluate(()=>{SideQuest.exit();hooks.st.sel=SideQuest.deck.start;hooks.st.view='scene';hooks.render()});
  const shared=()=>p.evaluate(()=>SideQuest.deck.scenes.map(s=>s.c.diagram.logic).filter(Boolean).map(g=>[g.id,g.nodes.length]));
  const before=await shared();
  const add=async op=>{await p.click('#edtools [data-cmd=insert]');await p.click('.ui-pop [data-block='+op+']')};
  await add('mul');
  const after=await shared();
  assert.notEqual(after[0][0],after[1][0]);
  assert.equal(after[0][1],before[0][1]+1);
  assert.deepEqual(after[1],before[1]);
  // Insert opens again straight after choosing a block, however quickly it is pressed.
  assert.ok(await p.evaluate(()=>{
    const insert=()=>document.querySelector('#edtools [data-cmd=insert]').click();
    insert();document.querySelector('.ui-pop [data-block=number]').click();insert();
    return !!document.querySelector('.ui-pop [data-block]');
  }));
  await p.keyboard.press('Escape');
  await p.evaluate(()=>{SideQuest.exit();hooks.loadDeck(hooks.build('Canvas','paper',[{k:'a',t:'diagram',c:{title:'Example'}}]));hooks.st.sel=SideQuest.deck.start;hooks.st.view='scene';hooks.render()});
  await add('number');await setField('[data-prop=value]','12');
  await add('slider');await setField('[data-prop=value]','3');
  await add('mul');
  await p.selectOption('[data-source="0"]',{label:'Number'});
  await p.selectOption('[data-source="1"]',{label:'Slider'});
  const product=p.locator('#edbox .dbox').filter({hasText:/Multiply|Σ/});
  assert.match(await product.innerText(),/36/);
  await p.selectOption('#insp [data-type]','add');
  assert.equal(await product.innerText(),'Σ');
  assert.equal(await product.evaluate(el=>el.offsetWidth),80);
  const start=await product.boundingBox();
  await p.mouse.move(start.x+18,start.y+18);await p.mouse.down();
  await p.mouse.move(start.x+18,start.y+125,{steps:5});await p.mouse.up();
  assert.ok((await product.boundingBox()).y>start.y+70);
  await p.keyboard.press('Control+c');await p.keyboard.press('Control+v');
  await p.waitForFunction(()=>SideQuest.deck.scenes[0].c.diagram.logic.nodes.length===4);
  await p.keyboard.press('Delete');
  assert.equal(await p.evaluate(()=>SideQuest.deck.scenes[0].c.diagram.logic.nodes.length),3);
  await add('threshold');
  await p.selectOption('[data-source="0"]',{label:'Sum'});
  assert.match(await p.innerText('#edbox .dbox:has-text("Threshold")'),/15/);
  await add('switch');await add('switch');await add('and');
  const switches=await p.evaluate(()=>SideQuest.deck.scenes[0].c.diagram.logic.nodes.filter(n=>n.logic.op==='switch').map(n=>n.id));
  for(const [i,id] of switches.entries())await p.selectOption('[data-source="'+i+'"]',id);
  await p.click('[data-cmd=present-start]');
  assert.equal(await p.innerText('#pbox .dv-sum'),'Σ');
  assert.match(await p.innerText('#pbox .dv-source'),/Sum · 15/);
  for(const sw of await p.locator('#pbox [role=switch]').all())await sw.click();
  assert.equal(await p.innerText('#pbox .dv-node:has-text("AND") output'),'On');
  assert.deepEqual(errors,[]);
  console.log('PASS editor, scenarios, persistence, presentation input sharing, audience, recommended, restricted, automatic and overridden routes');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
