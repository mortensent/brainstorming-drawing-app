// The interactive examples: each opens from the menu, runs without errors and gives the right answers.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const body=fs.readFileSync('app/index.html','utf8').replace(/\}\)\(\);\s*<\/script>\s*<\/body>/,`window.hooks={view,Decisions,LIVE_EXAMPLES,get doc(){return doc},routes:()=>lastRoutes};})();</script></body>`);
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const errors=[];
    const open=async(url,o={})=>{
      const ctx=await browser.newContext({viewport:{width:1366,height:900},...o});ctx.setDefaultTimeout(6000);
      await ctx.route('**/*',r=>{const u=new URL(r.request().url());return u.origin==='https://app.test'&&u.pathname==='/'?r.fulfill({contentType:'text/html',body}):r.abort()});
      const p=await ctx.newPage();p.on('pageerror',e=>{errors.push(e.message);console.error(e)});await p.goto('https://app.test'+url);await p.waitForTimeout(400);return p;
    };
    let p=await open('/');
    // Every example settles, wires every box, uses only its own ids and has no fault but waiting for a roll.
    const all=await p.evaluate(()=>Object.entries(hooks.LIVE_EXAMPLES).map(([key,[label,,make]])=>{
      const D=hooks.Decisions,d=make(),run=D.create(D.model(d)),ids=new Set(d.nodes.map(n=>n.id)),faults=()=>[...run.errors.values()].filter(e=>e!==D.waiting);
      const bad=faults();
      for(const s of d.logicScenarios||[]){run.reset(0,s.values);bad.push(...faults(),...Object.entries(s.values).filter(([id,v])=>!ids.has(id)||run.settings.get(id)!==v).map(([id,v])=>s.name+' ignores '+v))}
      return {key,label,title:d.title,bad,loose:d.nodes.filter(n=>!d.edges.some(e=>e.from===n.id||e.to===n.id)).map(n=>n.name),clash:d.nodes.flatMap((a,i)=>d.nodes.slice(i+1).filter(b=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h).map(b=>a.name+' on '+b.name))};
    }));
    assert.deepEqual(all.map(x=>x.key),['dice','battery','tolerance','interlock','order','approval']);
    for(const x of all){assert.deepEqual([x.bad,x.loose,x.clash],[[],[],[]],x.label);assert.equal(x.label,x.title)}

    // Worked by hand, in the engine.
    const work=(key,steps)=>p.evaluate(([key,steps])=>{
      const D=hooks.Decisions,d=hooks.LIVE_EXAMPLES[key][2](),run=D.create(D.model(d)),id=n=>d.nodes.find(b=>b.name===n).id;
      return steps.map(([time,set,read])=>{for(const [k,v] of Object.entries(set))run.settings.set(id(k),v);run.tick(time);return read.map(n=>run.values.get(id(n)))});
    },[key,steps]);
    assert.deepEqual(await work('battery',[[0,{},['Battery life','Lasts long enough']],[1,{'Awake per day':3},['Battery life','Lasts long enough']]]),[[94,true],[17,false]]);
    assert.deepEqual(await work('order',[[0,{},['Order total','Within budget']],[1,{Quantity:100},['Order total','Within budget']],[2,{Quantity:9,Assembly:'bare'},['Order total','Within budget']]]),[[2750,true],[4350,false],[682,true]]);
    const M=['Motor','Up to speed','Overheating'];
    assert.deepEqual(await work('interlock',[[0,{Start:true},M],[100,{Start:false},M],[3200,{},M],[3300,{'Motor temperature':85},M],[3400,{'Motor temperature':75},M],[3500,{'Motor temperature':60},M],[3600,{Start:true},M],[3700,{Start:false,'Guard closed':false},M]]),
      [[true,false,false],[true,false,false],[true,true,false],[false,false,true],[false,false,true],[false,false,false],[true,false,false],[false,false,false]]);

    // Dice game, from the menu to a roll. A miss gives 0, a hit the dice, and 19 or 20 double.
    const pick=async name=>{await p.locator('[data-cmd=menu-file]').first().click();for(const t of ['New drawing','From an example']){await p.locator('#menu .mi',{hasText:t}).click();await p.waitForTimeout(60)}
      if(name)await p.locator('#menu .mi',{hasText:name}).click()};
    await pick('Dice game');await p.locator('[data-node]',{hasText:'Raw damage'}).waitFor();
    assert.equal(await p.locator('#stage [data-node].node').count(),11);
    assert.equal(await p.evaluate(()=>[...hooks.routes().values()].flatMap(r=>(r.paths||r.result?.paths||[]).flatMap(q=>(q.hops||[]).flat())).filter(x=>x!==undefined).length),1,'one wire hops over another');
    await p.locator('#toast button').filter({hasText:'Present'}).click();
    const at=n=>p.locator('.dv-node').filter({has:p.locator('.dv-why b',{hasText:n})}).first();
    const push=p.locator('.dv-push'),out=n=>at(n).locator('output').textContent();
    const seen=new Set();
    for(let i=0;i<60&&seen.size<3;i++){
      await push.hover();await p.mouse.down();await p.waitForTimeout(20);await p.mouse.up();await p.waitForTimeout(60);
      const raw=+await out('Raw damage'),total=+await out('Numeric display');
      assert.ok(raw>=3&&raw<=18,'three dice give '+raw);assert.ok([0,raw,2*raw].includes(total),raw+' gave '+total);seen.add(total/raw);
    }
    assert.equal(seen.size,3,'60 rolls include a miss, a hit and a critical');

    // The tolerance example builds on its own, and a scenario narrows the limits.
    p=await open('/?example=tolerance');await p.click('#blocks-present');await p.waitForTimeout(1500);
    assert.match(await p.locator('.dv-ranges').textContent(),/[1-9]\d* samples/);
    await p.locator('.dv-chips button',{hasText:'Tight housing'}).click();assert.match(await p.locator('.dv-node',{hasText:'Shortest allowed'}).first().textContent(),/49\.95/);

    // On an upright phone the list opens, scrolls and loads.
    p=await open('/',{viewport:{width:390,height:844},hasTouch:true,isMobile:true});
    await pick();
    const menu=p.locator('#menu');await menu.locator('.mh',{hasText:'Interactive'}).waitFor();
    const m=await menu.boundingBox();assert.ok(m.x>=0&&m.x+m.width<=390&&m.y>=0&&m.y+m.height<=844);
    if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/menu-phone.png'});
    await menu.locator('.mi',{hasText:'Machine interlock'}).click();await p.locator('[data-node]',{hasText:'Must stop'}).first().waitFor();
    await p.locator('#toast button').click();await p.locator('.live-stack').waitFor();
    if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/interlock-phone.png'});
    p=await open('/?example=order');assert.match(p.url(),/\?doc=/);assert.equal(await p.evaluate(()=>hooks.doc.title),'Price breaks');
    assert.deepEqual(errors,[]);
    console.log('live examples ok');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
