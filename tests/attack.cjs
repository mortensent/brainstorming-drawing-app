// Several dice, words from Ranges, how often each range comes up, values on wires, and ＋ New box… for any input.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const hook=(f,names)=>fs.readFileSync(f,'utf8').replace(/\}\)\(\);\s*<\/script>\s*<\/body>/,`window.hooks={${names}};})();</script></body>`);
const pages={'/sidequest/':hook('app/sidequest/index.html','st,render,PR,present,decisionSession,mutate,routeOutcomes,session,get deck(){return deck}'),
  '/':hook('app/index.html','Decisions,mutate,render,fitView,view,logicBox,logicWire,blockConfig,sizeSum,growBox,get doc(){return doc}')};
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const errors=[],open=async o=>{const c=await browser.newContext(o);c.setDefaultTimeout(6000);c.on('page',p=>p.on('pageerror',e=>{errors.push(e.message);console.error(e)}));
      await c.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!=='https://app.test')return r.abort();if(pages[u.pathname])return r.fulfill({contentType:'text/html',body:pages[u.pathname]});const f='app'+(u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname);return fs.existsSync(f)?r.fulfill({path:f}):r.fulfill({status:404,body:''})});return c};
    const shot=async(p,n)=>{if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/at-'+n+'.png'})};
    const c=await open({viewport:{width:1440,height:900}}),p=await c.newPage();
    await p.goto('https://app.test/sidequest/?demo=chance&slide=6');await p.waitForSelector('#edbox .dbox');
    // the still says it all
    const still=await p.locator('#edbox').textContent();for(const t of ['3D6 + 2','Miss','Hit','Critical','· 2'])assert.ok(still.includes(t),t);
    const model=()=>p.evaluate(()=>{const s=hooks.deck.scenes[5],g=s.c.diagram.logic;return {nodes:Object.fromEntries(g.nodes.map(n=>[n.name,n.logic])),links:g.links.map(l=>[g.nodes.find(n=>n.id===l.from).name,g.nodes.find(n=>n.id===l.to).name,l.role]),boxes:s.c.diagram.boxes.map(b=>({name:b.label,x:b.x,y:b.y,w:b.w,h:b.h}))}});
    assert.deepEqual(await p.evaluate(()=>{const g=hooks.deck.scenes[5].c.diagram.logic;return hooks.routeOutcomes(g,g.nodes.find(n=>n.name==='Attack').id).map(o=>o.text)}),['Miss (< AC)','Hit (≤ 19)','Critical (otherwise)']);
    // live: one press rolls everything
    await p.evaluate(()=>hooks.present(hooks.deck.scenes[5].id));const node=n=>p.locator('#present .dv-node').filter({has:p.locator('.dv-why b',{hasText:n})});
    const now=()=>p.evaluate(()=>{const r=[...hooks.decisionSession.runs.values()].find(r=>r.graph.title==='Attack roll'),id=n=>[...r.nodes.values()].find(x=>x.name===n).id;return {d20:r.values.get(id('D20')),dice:r.values.get(id('Damage dice')),faces:r.faces(id('Damage dice'))?.faces,word:r.values.get(id('Outcome')),out:r.values.get(id('Damage')),share:r.share(id('Attack'))}});
    assert.equal(await p.locator('#present .share-clear').isVisible(),false);
    for(let i=1;i<=4;i++){const b=await node('Roll').getByRole('button',{name:'Roll'}).last().boundingBox();await p.mouse.move(b.x+b.width/2,b.y+b.height/2);await p.mouse.down();await p.waitForTimeout(130);await p.mouse.up();await p.waitForTimeout(130);
      const v=await now(),k=v.d20<12?0:v.d20<=19?1:2;assert.equal(v.share.n,i);assert.equal(v.faces.length,3);assert.equal(v.dice,v.faces.reduce((a,b)=>a+b)+2);assert.equal(v.word,['Miss','Hit','Critical'][k]);assert.equal(v.out,v.dice*k)}
    await p.waitForTimeout(1100);const last=await now();assert.ok((await node('Damage dice').textContent()).includes('3D6 + 2 = '+last.dice));
    const table=p.locator('#present .dv-ranges');assert.match(await table.textContent(),/4 rolls/);assert.match(await table.textContent(),/\d+%/);assert.equal(await p.locator('#present .wire-values').count(),0);
    // values on wires, here and in the audience window
    const w=await c.newPage();await w.goto('https://app.test/sidequest/?audience=1&session='+await p.evaluate(()=>hooks.session));await w.locator('#pbox .dv-ranges').waitFor();
    await p.locator('#present [data-dv-more]').click();await p.locator('#present [data-probes]').click();assert.equal(await p.locator('#present .dv-more').isVisible(),false);await p.waitForTimeout(400);await shot(p,'live');
    const labels=await p.locator('#present .wire-values text').allTextContents();for(const v of [last.d20,last.dice,last.out,'12'])assert.ok(labels.includes(String(v)),labels+' '+v);
    const clear=await p.evaluate(()=>{const r=e=>e.getBoundingClientRect(),hit=(a,b)=>a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1,l=[...document.querySelectorAll('#present .wire-values rect')].map(r),n=[...document.querySelectorAll('#present .dv-node')].map(r);return l.every((a,i)=>!n.some(b=>hit(a,b))&&!l.some((b,j)=>j!==i&&hit(a,b)))});assert.ok(clear,'labels keep off boxes and each other');
    assert.deepEqual(await w.locator('#pbox .wire-values text').allTextContents(),labels);assert.match(await w.locator('#pbox .dv-ranges').textContent(),/4 rolls/);assert.ok((await w.locator('#pbox').textContent()).includes('= '+last.dice));await shot(w,'audience');await w.close();
    // another armour class is another set of odds; ↺ also starts the count again
    await node('AC').locator('input').fill('15');await p.waitForTimeout(150);assert.equal((await now()).share.n,0);
    await node('D20').locator('.face-dice button').click();await p.waitForTimeout(150);assert.equal((await now()).share.n,1);await p.locator('#present .share-clear').click();assert.equal((await now()).share.n,0);
    await p.evaluate(()=>document.activeElement?.blur());await p.keyboard.press('Escape');await p.waitForFunction(()=>!hooks.PR.on);
    // Details: how many, which count, words
    const pick=async n=>{await p.evaluate(n=>{hooks.st.edSel='b:'+hooks.deck.scenes[5].c.diagram.boxes.find(b=>b.label===n).id;hooks.render()},n);if(!await p.locator('#insp .block-editor').isVisible())await p.locator('#sel-bar [data-bar=details]').click();await p.locator('#insp .block-editor').waitFor()};
    const enter=async(k,v)=>{const f=p.locator(`#insp [data-prop=${k}]`).first();await f.fill(String(v));await f.blur()};
    await pick('D20');const w1=(await model()).boxes.find(b=>b.name==='D20').w;await enter('count',2);let m=await model();assert.equal(m.nodes.D20.count,2);assert.ok(m.boxes.find(b=>b.name==='D20').w>w1);
    await p.locator('#insp [data-keep]').selectOption('high');m=await model();assert.deepEqual([m.nodes.D20.keep,m.nodes.D20.keepN],['high',1]);assert.ok((await p.locator('#edbox').textContent()).includes('2D20 keep highest'));
    await enter('count',1);m=await model();assert.equal(m.boxes.find(b=>b.name==='D20').w,w1);await enter('count',50);assert.match(await p.locator('#insp [role=alert]').first().textContent(),/1 to 20/);
    await pick('Attack');await p.locator('#insp [data-word=else]').fill('Crit!');await p.locator('#insp [data-word=else]').blur();assert.equal((await model()).nodes.Attack.otherText,'Crit!');assert.ok((await p.locator('#edbox').textContent()).includes('Crit!'));
    // ＋ New box… for a number, a trigger and a limit
    const form=p.locator('#insp .source-form');
    await pick('Damage dice');await p.locator('#insp [data-limit-from=bonus]').selectOption('+');await shot(p,'new');assert.equal(await form.locator('[data-new=name]').inputValue(),'Bonus');assert.equal(await form.locator('[data-new=value]').inputValue(),'2');
    await form.locator('[data-new=name]').fill('Strength');await form.locator('[data-create]').click();m=await model();assert.ok(m.links.some(l=>l.join()==='Strength,Damage dice,bonus'));assert.ok(m.links.some(l=>l[0]==='Roll'&&l[1]==='Damage dice'),'the trigger stays');assert.ok((await p.locator('#edbox').textContent()).includes('3D6 + Strength'));
    await p.keyboard.press('Control+z');m=await model();assert.ok(!m.nodes.Strength);assert.ok(!m.links.some(l=>l[2]==='bonus'));
    await pick('AC');await p.locator('#insp [data-limit-from=max]').selectOption('+');await form.locator('[data-kind=number]').click();assert.equal(await form.locator('[data-new=value]').inputValue(),'25');await form.locator('[data-create]').click();m=await model();assert.ok(m.links.some(l=>l.join()==='Maximum,AC,max'));assert.equal(m.nodes.Maximum.op,'number');
    await pick('D20');await p.locator('#insp [data-limit-from=go]').selectOption('+');assert.deepEqual(await form.locator('[data-kind]').evaluateAll(l=>l.map(b=>b.dataset.kind)),['button','switch','pulse']);await form.locator('[data-kind=pulse]').click();await form.locator('[data-new=rate]').fill('8');await form.locator('[data-create]').click();
    m=await model();assert.equal(m.nodes['Repeat timer'].rate,8);assert.ok(m.links.some(l=>l[0]==='Repeat timer'&&l[1]==='D20'));assert.ok(!m.links.some(l=>l[0]==='Roll'&&l[1]==='D20'));
    // Linkboard: a third thing to multiply, and text for a text box
    for(const [tag,o] of [['desktop',{viewport:{width:1440,height:900}}],['phone',{viewport:{width:390,height:844},hasTouch:true,isMobile:true}]]){
      const lc=await open(o),l=await lc.newPage();await l.goto('https://app.test/');await l.waitForFunction(()=>window.hooks?.doc);
      await l.evaluate(()=>{const h=hooks;h.mutate(()=>{h.doc.nodes=[];h.doc.edges=[];for(const [k,name,x,y,g] of [['a','D20',0,0,{op:'dice',sides:20}],['d','Damage',0,200,{op:'dice',sides:6,count:4,keep:'high',keepN:3}],['m','Total',400,120,{op:'mul'}],['w','Words',400,300,{op:'label'}]]){const n=h.logicBox(name,g,x,y);h.sizeSum(n,null,g.op);h.growBox(n,h.blockConfig(g.op),g);Object.assign(n,{id:k,x,y});h.doc.nodes.push(n)}for(const [f,t] of [['a','m'],['d','m']])h.doc.edges.push(h.logicWire(f,t))});h.render();h.fitView()});
      const add=async(id,kind,fill={})=>{await l.evaluate(id=>{hooks.view.sel=new Set([id]);hooks.render()},id);if(!await l.locator('.block-editor').isVisible())await l.locator('#sel-bar [data-bar=details]').click();await l.locator('.block-editor [data-source]').last().selectOption('+');await l.locator(`.source-form [data-kind=${kind}]`).click();for(const [k,v] of Object.entries(fill))await l.locator(`.source-form [data-new=${k}]`).fill(v);
        const fits=await l.locator('.source-form').evaluate(e=>[...e.querySelectorAll('input,select,button')].every(b=>{const r=b.getBoundingClientRect(),o=e.getBoundingClientRect();return r.left>=o.left&&r.right<=o.right+1}));assert.ok(fits,tag);await shot(l,'lb-'+tag+'-'+kind);await l.locator('.source-form [data-create]').click()};
      await add('m','switch',{name:'Rage'});await add('w','text',{text:'Hello'});
      const g=await l.evaluate(()=>{const r=hooks.Decisions.create(hooks.Decisions.model(hooks.doc)),b=hooks.doc.nodes;return {in:r.inputs.get('m').map(k=>r.nodes.get(k).name),w:r.values.get('w'),off:b.every(a=>!b.some(z=>z!==a&&a.x<z.x+z.w&&z.x<a.x+a.w&&a.y<z.y+z.h&&z.y<a.y+a.h)),dw:b.find(n=>n.id==='d').w,aw:b.find(n=>n.id==='a').w}});
      assert.deepEqual(g.in,['D20','Damage','Rage']);assert.equal(g.w,'Hello');assert.ok(g.off,'new boxes land on free space');assert.ok(g.dw>g.aw);await lc.close();
    }
    assert.deepEqual(errors,[]);console.log('PASS attack: dice, words, shares, wire values, new boxes');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
