// Dropdowns carry text and a number, and one can drive others.
const {pin}=require('./shell.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const D=new Function(fs.readFileSync('src/shared/decision-engine.js','utf8')+';return Decisions')();
const row=(id,text,value)=>({id,text,...(value===undefined?{}:{value})});
const N=(id,op,x={})=>({id,name:id,logic:{op,...x}}),L=(...a)=>a.map(([from,to])=>({from,to}));
function engine(){
  const nodes=[N('level','choice',{options:[row('h','High'),row('m','Medium'),row('l','Low')],value:'m'}),
    N('rate','choice',{unit:'£',options:[row('h','High',500),row('x','low',100),row('m','Medium',0)]}),
    N('days','choice',{unit:'days',options:[row('h','High',10),row('m','Medium',5)]}),
    N('cost','add'),N('is','match',{match:'High',matchId:'h'}),N('say','label'),N('ok','threshold',{test:'≤',limit:200}),N('dcost','add')];
  const links=L(['level','rate'],['level','days'],['rate','cost'],['level','is'],['rate','say'],['rate','ok'],['days','dcost']);
  const run=D.create({id:'g',nodes,links});
  assert.equal(run.show('level'),'Medium');assert.equal(run.show('rate'),'Medium · £0');assert.equal(run.values.get('cost'),0);
  run.settings.set('level','h');run.tick(1);
  assert.equal(run.show('rate'),'High · £500');assert.equal(run.show('days'),'High · 10 days');assert.equal(run.values.get('cost'),500);
  assert.equal(run.values.get('is'),true);assert.equal(run.values.get('say'),'High');assert.equal(run.values.get('ok'),false);
  // a follower ignores its own setting; its rows match by text whatever the ids
  run.settings.set('rate','m');run.settings.set('level','l');run.tick(2);
  assert.equal(run.values.get('cost'),100);assert.match(run.errors.get('dcost'),/“Low” has no value in days/);assert.ok(!run.errors.has('days'));
  // renaming on the leader carries through
  nodes[0].logic.options[0].text='Premium';const r2=D.create({id:'g',nodes,links});r2.settings.set('level','h');r2.tick(1);
  assert.equal(r2.show('rate'),'Premium · £500');assert.equal(r2.values.get('is'),true);
  // mixed units, circles and wrong inputs are refused
  const bad=D.create({id:'b',nodes:[...nodes,N('mix','add'),N('s','slider',{min:0,max:9,step:1,value:1}),N('c1','choice',{options:['A']}),N('p','choice',{options:['A']}),N('q','choice',{options:['A']})],links:[...links,...L(['rate','mix'],['days','mix'],['s','c1'],['p','q'],['q','p'])]});
  assert.match(bad.errors.get('mix'),/Different units/);assert.match(bad.errors.get('c1'),/only follow another dropdown/);assert.ok(bad.errors.has('p'));
  // old drawings: plain text options, a saved text value and text scenarios
  const old=D.create({id:'o',nodes:[N('a','choice',{options:['Low','High'],value:'High'}),N('t','match',{match:'Low'})],links:L(['a','t'])});
  assert.equal(old.show('a'),'High');old.reset(0,{a:'Low'});assert.equal(old.values.get('t'),true);
  // slider limits from other boxes: one minimum, one maximum, and what is left of a budget
  const lev=N('lev','choice',{options:[row('h','High',50),row('l','Low',10),row('n','None')]}),bud=N('bud','number',{min:0,max:1000,step:1,value:80,unit:'£'}),S=(id,value)=>N(id,'slider',{min:0,max:100,step:1,value,unit:'£'});
  const lim=D.create({id:'l',nodes:[lev,bud,S('a',30),S('b',60),N('left','sub',{unit:'£'})],links:[{from:'lev',to:'a',role:'min'},...L(['bud','a'],['bud','left'],['a','left'],['left','b'])]});
  assert.deepEqual(lim.limits('a'),{min:50,max:80});assert.equal(lim.values.get('a'),50);assert.equal(lim.values.get('left'),30);assert.equal(lim.values.get('b'),30);
  lim.settings.set('lev','l');lim.tick(1);assert.equal(lim.values.get('a'),30);assert.equal(lim.values.get('b'),50);
  lim.settings.set('bud',5);lim.tick(2);assert.match(lim.errors.get('a'),/Minimum £10 is above maximum £5/);
  lim.settings.set('bud',400);lim.reset(3,{bud:400,a:250});assert.equal(lim.values.get('a'),250);
  lim.settings.set('lev','n');lim.tick(4);assert.match(lim.errors.get('a'),/“None” has no value/);
  const mixed=D.create({id:'m',nodes:[N('d','number',{min:0,max:9,step:1,value:5,unit:'days'}),S('a',30)],links:L(['d','a'])});assert.match(mixed.errors.get('a'),/Different units/);
}
const sq=fs.readFileSync('app/sidequest/index.html','utf8').replace(/\}\)\(\);\s*<\/script>\s*<\/body>/,'window.hooks={st,render,get deck(){return deck}};})();</script></body>');
(async()=>{
  engine();
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const ctx=await browser.newContext({viewport:{width:1366,height:900}}),errors=[],asked=[];ctx.setDefaultTimeout(6000);await pin(ctx);
    ctx.on('page',p=>{p.on('pageerror',e=>{errors.push(e.message);console.error(e)});p.on('dialog',d=>{asked.push(d.message());d.dismiss()})});
    await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!=='https://app.test')return r.abort();if(u.pathname==='/sidequest/')return r.fulfill({contentType:'text/html',body:sq});return r.fulfill({path:'app'+(u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname)}).catch(()=>r.fulfill({status:404,body:''}))});
    const shot=async(p,n)=>{if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/dd-'+n+'.png'})};
    const p=await ctx.newPage();await p.goto('https://app.test/');await p.waitForSelector('[data-node]');
    await p.evaluate(()=>Linkboard.load({id:'dd',title:'Quote',nodes:[{id:'lv',name:'Effort',color:'blue',shape:'rounded',x:100,y:200,w:190,h:74,logic:{op:'choice',options:['Low','High']}},
      {id:'eq',name:'Is high',color:'green',shape:'rounded',x:100,y:420,w:190,h:74,logic:{op:'match',match:'High'}},{id:'sum',name:'Total',color:'violet',shape:'rounded',x:800,y:200,w:48,h:48,logic:{op:'add'}}],
      edges:[{id:'e1',from:'lv',to:'eq',logicWire:true,arrow:'end',style:'solid',waypoints:[],taps:[]}],tags:[],logicScenarios:[{id:'s1',name:'Busy',values:{lv:'High'}}]}));
    const node=id=>p.locator(`[data-node="${id}"]`),T=p.locator('#insp .opt-table'),doc=()=>p.evaluate(()=>Linkboard.doc??Linkboard.get?.());
    await node('lv').click();await T.waitFor();
    const texts=()=>T.locator('[data-opt=text]').evaluateAll(a=>a.map(x=>x.value));
    assert.deepEqual(await texts(),['Low','High']);
    // plus adds a named row, ready to type over; a repeat name is refused
    await T.locator('[data-opt-add]').click();await p.waitForTimeout(80);await p.keyboard.type('High');await p.keyboard.press('Tab');assert.match(await p.locator('#insp .block-editor [role=alert]').innerText(),/already an option/);
    await T.locator('[data-opt=text]').nth(2).fill('Medium');await T.locator('[data-opt=text]').nth(2).press('Tab');assert.deepEqual(await texts(),['Low','High','Medium']);
    // renaming keeps the scenario and Text equals; removing it asks first
    await T.locator('[data-opt=text]').nth(1).fill('Premium');await T.locator('[data-opt=text]').nth(1).press('Tab');
    await T.locator('[data-opt=remove]').nth(1).click();assert.match(asked.at(-1),/scenario “Busy”, “Is high”/);assert.equal((await texts()).length,3);
    await T.locator('[data-opt=remove]').nth(2).click();assert.deepEqual(await texts(),['Low','Premium']);
    // a linked copy: same options, own numbers, no choice of its own
    await T.locator('[data-opt-link]').click();await p.locator('#insp .opt-table.linked').waitFor();
    assert.equal(await T.locator('[data-opt=text]').count(),0);assert.match(await T.innerText(),/come from Effort/);
    await p.locator('#insp [data-block-name]').fill('Hourly cost');await p.locator('#insp [data-block-name]').press('Tab');
    await p.locator('#insp [data-prop=unit]').selectOption('£');
    await T.locator('[data-opt=value]').nth(0).fill('100');await T.locator('[data-opt=value]').nth(0).press('Enter');await p.keyboard.type('500');await p.keyboard.press('Tab');
    assert.deepEqual(await T.locator('[data-opt=value]').evaluateAll(a=>a.map(x=>x.value)),['100','500']);await shot(p,'follower');
    // a second one, from the follower, still follows the first
    await T.locator('[data-opt-link]').click();await p.waitForTimeout(100);assert.match(await T.innerText(),/come from Effort/);
    await p.locator('#insp [data-block-name]').fill('Time');await p.locator('#insp [data-block-name]').press('Tab');await p.locator('#insp [data-prop=unit]').selectOption('days');
    await T.locator('[data-opt=value]').nth(1).fill('12');await T.locator('[data-opt=value]').nth(1).press('Tab');
    // feed the sum from the hourly cost
    await node('sum').click();const src=p.locator('#insp [data-source="0"]');assert.ok((await src.locator('option').allInnerTexts()).includes('Hourly cost'));await src.selectOption({label:'Hourly cost'});
    // Text equals offers the options
    await node('eq').click();assert.equal(await p.locator('#insp [data-match]').evaluate(s=>s.selectedOptions[0].text),'Premium');
    await node('lv').click();await T.waitFor();await shot(p,'leader');
    // present: one choice moves all three
    await p.click('#blocks-present');const live=p.locator('#drawing-presentation');await live.locator('.dv-node').first().waitFor();
    assert.equal(await live.locator('select[aria-label=Effort]').count(),1);assert.equal(await live.locator('select[aria-label="Hourly cost"]').count(),0);
    const out=name=>live.locator('.dv-node').filter({has:p.locator('b',{hasText:new RegExp('^'+name+'$')})}).locator('output');
    assert.ok(await out('Hourly cost').isVisible());assert.equal(await out('Hourly cost').innerText(),'Low · £100');await live.locator('select[aria-label=Effort]').selectOption({label:'Premium'});
    assert.equal(await out('Hourly cost').innerText(),'Premium · £500');assert.equal(await out('Time').innerText(),'Premium · 12 days');assert.equal(await out('Is high').innerText(),'On');await shot(p,'present');
    // on an upright phone the followers read out under the one control
    await p.setViewportSize({width:390,height:844});await p.waitForTimeout(150);const stack=live.locator('.live-stack');assert.equal(await stack.locator('select').count(),1);
    await stack.locator('select').selectOption({label:'Low'});assert.match(await stack.locator('.ls-out').innerText(),/Hourly cost[\s\S]*Low · £100/);await shot(p,'phone');
    await p.setViewportSize({width:1366,height:900});await live.locator('[data-return]').click();
    await p.setViewportSize({width:390,height:844});await p.waitForTimeout(200);await shot(p,'phone-edit');await p.setViewportSize({width:1366,height:900});
    // a slider takes its minimum from the dropdown and its maximum from a budget
    await p.evaluate(()=>Linkboard.load({id:'lim',title:'Limits',nodes:[{id:'lv',name:'Priority',color:'blue',shape:'rounded',x:100,y:100,w:190,h:74,logic:{op:'choice',unit:'£',options:[{id:'l',text:'Low',value:10},{id:'h',text:'High',value:50}]}},
      {id:'bd',name:'Budget',color:'blue',shape:'rounded',x:100,y:260,w:190,h:74,logic:{op:'number',unit:'£',min:0,max:1000,step:10,value:80}},{id:'sl',name:'Labour',color:'blue',shape:'rounded',x:420,y:180,w:190,h:90,logic:{op:'slider',unit:'£',min:0,max:100,step:1,value:20}}],edges:[],tags:[]}));
    await node('sl').click();await p.locator('#insp [data-limit-from=min]').selectOption({label:'Priority'});await p.locator('#insp [data-limit-from=max]').selectOption({label:'Budget'});
    assert.equal(await p.locator('#insp [data-prop=min]').count(),0);assert.deepEqual(await p.evaluate(()=>Linkboard.doc.edges.map(e=>[e.from,e.logicRole])),[['lv','min'],['bd','max']]);await shot(p,'limits');
    await p.click('#blocks-present');const sl=live.locator('input[aria-label=Labour]');const range=()=>sl.evaluate(e=>[e.min,e.max,e.value]);
    assert.deepEqual(await range(),['10','80','20']);await live.locator('select[aria-label=Priority]').selectOption({index:1});assert.deepEqual(await range(),['50','80','50']);await shot(p,'limits-live');
    await live.locator('select[aria-label=Priority]').selectOption({index:0});assert.deepEqual(await range(),['10','80','20']);await live.locator('[data-return]').click();
    await p.waitForTimeout(600);await node('sl').click();await p.locator('#insp [data-limit-from=min]').selectOption('');assert.equal(await p.locator('#insp [data-prop=min]').inputValue(),'0');assert.equal(await p.evaluate(()=>Linkboard.doc.edges.length),1);
    // Side quest: the same on a slide
    await p.goto('https://app.test/sidequest/?demo=decisions&slide=1');await p.waitForSelector('#edbox .dbox');
    await p.evaluate(()=>{const s=hooks.deck.scenes.find(x=>x.id===hooks.st.sel),g=s.c.diagram;delete s.c.lb;g.boxes=g.boxes.slice(0,1);g.links=[];const b=g.boxes[0];Object.assign(b,{x:200,y:300,w:300,h:130,label:'Effort'});g.logic={id:'m',title:'x',scenarios:[],links:[],nodes:[{id:b.id,name:'Effort',logic:{op:'choice',options:['Low','High']}}]};hooks.render()});
    await p.waitForFunction(()=>document.querySelectorAll('#edbox .dbox').length===1);
    await p.locator('#edbox .dbox .ie select').selectOption({label:'High'});
    await p.locator('#edbox .dbox').click({button:'right',position:{x:12,y:12}});await p.locator('#menu .mi').filter({hasText:'Add linked dropdown'}).click();
    await p.locator('#insp .opt-table.linked').waitFor();assert.equal(await p.locator('#edbox .dbox').count(),2);
    await p.locator('#insp [data-prop=unit]').selectOption('£');await T.locator('[data-opt=value]').nth(1).fill('500');await T.locator('[data-opt=value]').nth(1).press('Tab');
    assert.match(await p.locator('#edbox .dbox').nth(1).innerText(),/High · £500/);await shot(p,'slide');
    // and a slider on the slide limited by it
    await p.evaluate(()=>{const g=hooks.deck.scenes.find(x=>x.id===hooks.st.sel).c.diagram,from=g.boxes[1].id;g.boxes.push({id:'sl',label:'Labour',color:'blue',shape:'rounded',x:200,y:560,w:300,h:140});g.logic.nodes.push({id:'sl',name:'Labour',logic:{op:'slider',unit:'£',min:0,max:900,step:10,value:100}});hooks.render()});
    await p.locator('#edbox [data-bid=sl]').click({position:{x:14,y:14}});
    await p.locator('#insp [data-limit-from=min]').selectOption({index:2});assert.equal(await p.locator('#edbox [data-bid=sl] input').evaluate(e=>e.min+'/'+e.value),'500/500');
    assert.deepEqual(errors,[]);console.log('dropdown: ok');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
