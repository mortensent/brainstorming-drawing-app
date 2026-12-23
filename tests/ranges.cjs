// The Ranges box in both apps: wires meet their rows, a wire can be dropped on a row, and it runs live.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const hook=(f,names)=>fs.readFileSync(f,'utf8').replace(/\}\)\(\);\s*<\/script>\s*<\/body>/,`window.hooks={${names}};})();</script></body>`);
const pages={'/sidequest/':hook('app/sidequest/index.html','st,render,PR,present,decisionSession,mutate,normalize,Decisions,setRoute,nextScene,session,get deck(){return deck}'),'/':hook('app/index.html','Decisions,mutate,render,fitView,view,get doc(){return doc}')};
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const errors=[],open=async o=>{const c=await browser.newContext(o);c.setDefaultTimeout(6000);c.on('page',p=>p.on('pageerror',e=>{errors.push(e.message);console.error(e)}));
      await c.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!=='https://app.test')return r.abort();if(pages[u.pathname])return r.fulfill({contentType:'text/html',body:pages[u.pathname]});const f='app'+(u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname);return fs.existsSync(f)?r.fulfill({path:f}):r.abort()});return c};
    const shot=async(p,n)=>{if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/rg-'+n+'.png'})};
    const c=await open({viewport:{width:1440,height:900}}),p=await c.newPage();
    // A slide with every kind of input: value, two limits, two results
    const setup=(p,x=0)=>p.evaluate(()=>{const s=hooks.deck.scenes[0];hooks.mutate(()=>{
      const list=[['v','Reading',{op:'slider',min:0,max:100,step:1,value:45},60,200],['lo','Low limit',{op:'slider',min:0,max:100,step:1,value:30},60,330],['hi','High limit',{op:'slider',min:0,max:100,step:1,value:70},60,460],['x','Plain score',{op:'number',min:0,max:100,step:1,value:6},60,590],['y','Doubled score',{op:'scale',factor:2,offset:0},60,720],
        ['r','Which score',{op:'ranges',bands:[{id:'a',test:'<',limit:0,to:0},{id:'b',test:'≤',limit:0,to:0}],other:0},620,300],['o','Result',{op:'display'},1240,420]];
      const links=[['v','r','value'],['lo','r','limit-a'],['hi','r','limit-b'],['x','r','to-b'],['y','r','to-else'],['x','y'],['r','o']];
      s.template='diagram';s.c.diagram={boxes:list.map(([id,label,logic,x,y])=>({id,label,color:id==='r'?'violet':'blue',shape:'rounded',x,y,w:id==='r'?460:250,h:id==='r'?330:100})),links:links.map(([from,to,role],i)=>({id:'l'+i,from,to,color:'slate',arrow:true,label:'',logicWire:true,...(role?{logicRole:role}:{})})),
        logic:{id:'m1',title:'t',scenarios:[],nodes:list.map(([id,name,logic])=>({id,name,logic})),links:links.map(([from,to,role])=>({from,to,...(role?{role}:{})}))}}});hooks.st.sel=s.id;hooks.st.view='scene';hooks.st.edSel=null;hooks.render()});
    await p.goto('https://app.test/sidequest/?demo=chance&slide=1');await p.waitForSelector('#edbox .dbox');await setup(p);await p.waitForTimeout(300);await shot(p,'edit');
    const svg=await p.locator('#edbox .ranges-still').evaluate(e=>e.textContent);for(const t of ['Which score','Reading','Low limit','High limit','Plain score','Doubled score','otherwise'])assert.ok(svg.includes(t),t);
    // each wire ends at its own height on the left edge, and no two share a vertical run
    const ends=await p.evaluate(()=>[...document.querySelectorAll('#edbox [data-lid]')].slice(0,5).map(g=>{const d=g.querySelector('.dl').getAttribute('d'),n=d.match(/-?[\d.]+/g).map(Number);const seg=d.split('L').map(s=>s.match(/-?[\d.]+/g).map(Number));return {x:n.at(-2),y:n.at(-1),turn:n[2]}}));
    assert.ok(ends.every(e=>Math.abs(e.x-620)<1),JSON.stringify(ends));assert.equal(new Set(ends.map(e=>Math.round(e.y))).size,5);for(let i=1;i<5;i++)assert.ok(ends[i].y>ends[i-1].y);assert.equal(new Set(ends.map(e=>Math.round(e.turn))).size,5,JSON.stringify(ends));
    // Live: the row in use, its result, and what happens when the limits cross
    await p.evaluate(()=>hooks.present(hooks.deck.scenes[0].id));const node=p.locator('#present .dv-ranges');await node.waitFor();await p.waitForTimeout(700);
    const val=()=>p.evaluate(()=>{const r=hooks.decisionSession.runs.get('m1');return {row:r.band('r'),v:r.values.get('r'),err:r.errors.get('r')}});assert.deepEqual(await val(),{row:'b',v:6,err:undefined});await shot(p,'live');
    const set=(n,v)=>p.locator('#present .dv-node').filter({has:p.locator('.dv-why b',{hasText:n})}).locator('input').first().fill(String(v));
    await set('Reading',71);assert.deepEqual(await val(),{row:'else',v:12,err:undefined});await set('Low limit',80);await p.waitForTimeout(250);assert.match((await val()).err,/out of order/);assert.match(await node.textContent(),/Low limit 80 is above High limit 70/);await shot(p,'crossed');await set('Low limit',20);
    const w=await c.newPage();await w.goto('https://app.test/sidequest/?audience=1&session='+await p.evaluate(()=>hooks.session));await w.locator('#pbox .dv-ranges').waitFor();await p.waitForTimeout(400);assert.equal(await w.locator('#pbox .ranges-face svg').innerHTML(),await p.locator('#present .ranges-face svg').innerHTML());await w.close();
    await p.evaluate(()=>document.activeElement?.blur());await p.keyboard.press('Escape');await p.waitForFunction(()=>!hooks.PR.on);
    // Details: the box grows with a row, and removing one takes its wires with it
    const logic=()=>p.evaluate(()=>{const d=hooks.deck.scenes[0].c.diagram;return {n:d.logic.nodes.find(n=>n.id==='r').logic,in:d.logic.links.filter(l=>l.to==='r'),wires:d.links.filter(l=>l.to==='r').length,h:d.boxes.find(b=>b.id==='r').h}});
    await p.locator('#edbox .dbox[data-bid=r]').click({position:{x:15,y:10}});await p.locator('#sel-bar [data-bar=details]').click();await p.locator('#insp .ranges-edit').waitFor();await shot(p,'details');
    await p.locator('#insp [data-add-band]').click();let g=await logic();assert.equal(g.n.bands.length,3);assert.equal(g.n.bands[2].limit,110);assert.ok(g.h>370);
    await p.locator('#insp .ranges-edit [data-band]').nth(1).locator('[data-drop]').click();g=await logic();assert.equal(g.n.bands.length,2);assert.deepEqual(g.in.map(l=>l.role),['value','limit-a','to-else']);assert.equal(g.wires,3);assert.ok(Math.abs(g.h-330)<=1);
    await p.locator('#insp [data-slot=to-a]').first().selectOption('v');g=await logic();assert.equal(g.in[0].role,'value,to-a');assert.equal(g.wires,3,'one wire for both uses');
    await p.keyboard.press('Control+z');g=await logic();assert.equal(g.in[0].role,'value');
    // Drop a wire on the result of the second row
    const box=await p.locator('#edbox .dbox[data-bid=r]').boundingBox();await p.locator('#edbox .dbox[data-bid=x]').click({position:{x:15,y:10}});const h=await p.locator('#edbox .dbox[data-bid=x] .dhandle').boundingBox();
    await p.mouse.move(h.x+h.width/2,h.y+h.height/2);await p.mouse.down();await p.mouse.move(box.x+box.width*.8,box.y+box.height*(1.2+1.15+1.5)/5.55,{steps:6});await p.mouse.up();
    g=await logic();assert.equal(g.in.find(l=>l.from==='x').role,'to-'+g.n.bands[1].id);
    // ＋ New box… makes a source with its starting values, already wired, in one undo step
    const all=()=>p.evaluate(()=>{const d=hooks.deck.scenes[0].c.diagram;return {n:d.logic.nodes,l:d.logic.links,b:d.boxes,w:d.links}});
    await p.locator('#edbox .dbox[data-bid=r]').click({position:{x:15,y:10}});await p.locator('#insp .ranges-edit').waitFor();const before=await all();
    await p.locator('#insp [data-slot=limit-a]').selectOption('+');const form=p.locator('#insp .source-form');await form.waitFor();
    assert.equal(await form.locator('[data-new=value]').inputValue(),'30','starts from the number it replaces');await form.locator('[data-new=name]').fill('Pass mark');await form.locator('[data-new=max]').fill('5');await form.locator('[data-create]').click();assert.match(await form.locator('[role=alert]').innerText(),/between/);
    await form.locator('[data-new=max]').fill('40');await form.locator('[data-new=step]').fill('5');await shot(p,'new');await form.locator('[data-create]').click();
    let a=await all(),made=a.n.find(n=>n.name==='Pass mark');assert.deepEqual([made.logic.op,made.logic.min,made.logic.max,made.logic.step,made.logic.value],['slider',0,40,5,30]);assert.ok(a.l.some(l=>l.from===made.id&&l.to==='r'&&l.role==='limit-a'));assert.ok(!a.l.some(l=>l.from==='lo'&&l.to==='r'),'the old source lets go');assert.equal(a.w.filter(l=>l.to==='r').length,a.l.filter(l=>l.to==='r').length);
    const mb=a.b.find(b=>b.id===made.id);assert.ok(a.b.every(b=>b===mb||b.x>=mb.x+mb.w||mb.x>=b.x+b.w||b.y>=mb.y+mb.h||mb.y>=b.y+b.h),'no overlap');await shot(p,'new-done');
    await p.keyboard.press('Control+z');a=await all();assert.equal(a.n.length,before.n.length);assert.equal(a.b.length,before.b.length);assert.ok(a.l.some(l=>l.from==='lo'&&l.to==='r'));
    await p.locator('#insp [data-slot=to-else]').selectOption('+');await form.locator('[data-kind=dice]').click();await shot(p,'new-dice');await form.locator('[data-sides="20"]').click();await form.locator('[data-create]').click();a=await all();made=a.n.at(-1);assert.deepEqual([made.logic.op,made.logic.sides],['dice',20]);assert.ok(!('unit' in made.logic));
    await p.locator('#insp [data-slot=value]').selectOption('+');await form.waitFor();await form.locator('[data-cancel]').click();assert.equal(await form.count(),0);assert.equal(await p.locator('#insp [data-slot=value]').inputValue(),'v');
    // The row can choose the next slide
    await p.evaluate(()=>{const s=hooks.deck.scenes[0];hooks.setRoute(s,{graph:s.c.diagram.logic.id,node:'r'},'a',hooks.deck.scenes[2].id)});assert.ok(await p.evaluate(()=>hooks.deck.scenes[0].route.to.a));
    // Linkboard: same table, wires routed to their rows, and dropping on a row
    await p.goto('https://app.test/');await p.waitForFunction(()=>window.hooks?.doc);
    await p.evaluate(()=>{hooks.mutate(()=>{const d=hooks.doc;d.nodes=[];d.edges=[];const add=(id,name,logic,x,y,w=190,h=74)=>d.nodes.push({id,name,logic,x,y,w,h,color:id==='r'?'violet':'blue',shape:'rounded',ports:[],props:[],parent:null});
      add('v','Reading',{op:'slider',min:0,max:100,step:1,value:45},0,0);add('lo','Low limit',{op:'slider',min:0,max:100,step:1,value:30},0,110);add('hi','High limit',{op:'slider',min:0,max:100,step:1,value:70},0,220);add('y','Doubled score',{op:'number',min:0,max:100,step:1,value:12},0,330);
      add('r','Which score',{op:'ranges',bands:[{id:'a',test:'<',limit:0,to:0},{id:'b',test:'≤',limit:50,to:1}],other:2},340,100,280,170);add('o','Result',{op:'display'},720,150);
      const e=(from,to,logicRole)=>d.edges.push({id:'e'+from+to,from,to,logicWire:true,arrow:'end',style:'solid',waypoints:[],taps:[],...(logicRole?{logicRole}:{})});e('v','r','value');e('lo','r','limit-a');e('y','r','to-else');e('r','o')});hooks.fitView()});await p.waitForTimeout(400);
    const from=await p.locator('.node[data-node=hi]').boundingBox(),to=await p.locator('.node[data-node=r] .body').boundingBox();await p.locator('.node[data-node=hi]').hover();
    const hd=await p.locator('.node[data-node=hi] .handle').nth(1).boundingBox();await p.mouse.move(hd.x+hd.width/2,hd.y+hd.height/2);await p.mouse.down();await p.mouse.move(to.x+to.width*.2,to.y+to.height*(1.2+1.15+1.5)/5.55,{steps:8});await p.mouse.up();
    let e=await p.evaluate(()=>hooks.doc.edges.filter(e=>e.to==='r').map(e=>[e.from,e.logicRole]));assert.deepEqual(e,[['v','value'],['lo','limit-a'],['hi','limit-b'],['y','to-else']]);
    await p.waitForTimeout(300);await shot(p,'lb');const y=await p.evaluate(()=>['ev','elo','ehi','ey'].map(k=>hooks.doc.edges.find(e=>e.from===k.slice(1)&&e.to==='r').id).map(id=>{const n=document.querySelector(`[data-edge="${id}"] .line`).getAttribute('d').match(/-?[\d.]+/g).map(Number);return n.slice(-2)}));
    assert.ok(y.every(q=>Math.abs(q[0]-340)<8),JSON.stringify(y));for(let i=1;i<4;i++)assert.ok(y[i][1]>y[i-1][1]+8,JSON.stringify(y));
    const turns=await p.evaluate(()=>['v','lo','hi','y'].map(k=>{const l=document.querySelector(`[data-edge="${hooks.doc.edges.find(e=>e.from===k&&e.to==='r').id}"] .line`),n=l.getTotalLength(),pts=Array.from({length:200},(_,i)=>l.getPointAtLength(i*n/199));let best=0,x=0;for(let i=1;i<200;i++){const d=Math.abs(pts[i].y-pts[i-1].y);if(d>best){best=d;x=pts[i].x}}return Math.round(x)}));
    assert.equal(new Set(turns).size,4,'wires turn apart: '+turns);assert.ok(turns.every((x,i)=>turns.every((z,j)=>i===j||Math.abs(x-z)>=6)),String(turns));
    assert.ok(!(await p.locator('.node[data-node=r]').evaluate(e=>[...e.querySelectorAll('text')].map(t=>t.lastChild.textContent).join('|'))).includes('…'),'names are whole');
    // Details in Linkboard, with the pane's own styles around it: rows stack, nothing spills or is squashed
    const tidy=p=>p.evaluate(()=>{const e=document.querySelector('#insp .ranges-edit'),pane=document.querySelector('#insp'),b=e.getBoundingClientRect(),rows=[...e.querySelectorAll('.ranges-row')].map(r=>r.getBoundingClientRect()),f=[...e.querySelectorAll('select,input:not([type=checkbox])')].map(x=>x.getBoundingClientRect());
      return {spill:pane.scrollWidth-pane.clientWidth,stacked:rows.every((r,i)=>!i||r.top>=rows[i-1].bottom-1),inside:f.every(r=>r.left>=b.left-1&&r.right<=b.right+1),narrow:Math.round(Math.min(...f.map(r=>r.width)))}});
    const good=(t,n)=>{assert.ok(t.spill<=1&&t.stacked&&t.inside&&t.narrow>=48,n+' '+JSON.stringify(t))};
    await p.locator('#sel-bar [data-bar=details]').click();await p.locator('#insp .ranges-edit').waitFor();good(await tidy(p),'desktop');
    await p.locator('#insp [data-slot=limit-b]').selectOption('');await p.locator('#insp [data-fixed=limit-b]').waitFor();await p.locator('#insp [data-add-band]').click();good(await tidy(p),'fixed limits');await shot(p,'lb-details');await p.setViewportSize({width:820,height:1180});await p.waitForTimeout(300);good(await tidy(p),'tablet');await shot(p,'lb-tablet');
    await p.setViewportSize({width:390,height:844});await p.waitForTimeout(400);if(!await p.locator('#insp .ranges-edit').isVisible())await p.locator('#sel-bar [data-bar=details]').click();await p.waitForTimeout(400);good(await tidy(p),'phone');await p.locator('#insp .ranges-edit').scrollIntoViewIfNeeded();await shot(p,'lb-phone');await p.setViewportSize({width:1440,height:900});await p.waitForTimeout(300);
    // An empty Ranges box in Linkboard, filled entirely from its own settings
    await p.evaluate(()=>{hooks.mutate(()=>{const d=hooks.doc;d.edges=[];d.nodes=d.nodes.filter(n=>n.id==='r');const n=d.nodes[0];n.logic={op:'ranges',bands:[{id:'a',test:'<',limit:19,to:1}],other:2};n.h=125});hooks.fitView()});await p.waitForTimeout(300);
    if(!await p.locator('#insp .ranges-edit').isVisible())await p.locator('#sel-bar [data-bar=details]').click();
    const make=async(slot,kind)=>{await p.locator(`#insp [data-slot=${slot}]`).selectOption('+');await p.locator(`#insp .source-form [data-kind=${kind}]`).click();good(await tidy(p),'form');await p.locator('#insp .source-form [data-create]').click()};
    await make('value','dice');await make('limit-a','slider');await make('to-else','normal');await p.waitForTimeout(300);await shot(p,'lb-new');
    made=await p.evaluate(()=>({n:hooks.doc.nodes.map(n=>[n.id,n.name,n.logic.op,n.x,n.y,n.w,n.h]),e:hooks.doc.edges.map(e=>[e.from,e.to,e.logicRole])}));assert.deepEqual(made.n.map(n=>n[2]),['ranges','dice','slider','normal']);assert.deepEqual(made.e.map(e=>e[2]).sort(),['limit-a','to-else','value']);
    for(const a of made.n)for(const b of made.n)if(a!==b)assert.ok(a[3]+a[5]<=b[3]||b[3]+b[5]<=a[3]||a[4]+a[6]<=b[4]||b[4]+b[6]<=a[4],'overlap '+a[1]+' '+b[1]);
    const ys=['dice','slider','normal'].map(o=>made.n.find(n=>n[2]===o)[4]);assert.ok(ys[0]<ys[1]&&ys[1]<ys[2],'sources in row order '+ys);
    await p.setViewportSize({width:390,height:844});await p.waitForTimeout(400);if(!await p.locator('#insp .ranges-edit').isVisible())await p.locator('#sel-bar [data-bar=details]').click();await p.locator('#insp [data-slot=limit-a]').selectOption('+');await p.waitForTimeout(500);good(await tidy(p),'phone form');await shot(p,'lb-new-phone');await p.locator('#insp .source-form [data-cancel]').click();await p.setViewportSize({width:1440,height:900});await p.waitForTimeout(300);
    await p.locator('#blocks-present').evaluate(b=>b.click());await p.locator('#drawing-presentation .dv-ranges').waitFor();await p.waitForTimeout(300);await shot(p,'lb-live');
    // Upright phone
    const m=await open({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),q=await m.newPage();await q.goto('https://app.test/sidequest/?demo=chance&slide=1');await q.waitForFunction(()=>window.hooks?.deck);await setup(q);await q.waitForTimeout(400);
    await q.locator('#edbox .dbox[data-bid=r]').tap();await q.locator('#sel-bar [data-bar=details]').tap();await q.locator('#insp .ranges-edit').waitFor();await q.waitForTimeout(400);await q.locator('#insp .ranges-edit').scrollIntoViewIfNeeded();await shot(q,'phone-details');assert.ok(await q.evaluate(()=>{const e=document.querySelector('#insp .ranges-edit');return e.scrollWidth<=e.clientWidth+1}));
    await q.evaluate(()=>hooks.present(hooks.deck.scenes[0].id));const t=q.locator('.live-stack [data-table=r] svg');await t.waitFor();await q.waitForTimeout(400);
    // The slide may redraw as it settles, so find and scroll in one step rather than holding on to an element.
    await q.evaluate(()=>document.querySelector('.live-stack [data-table=r] svg').scrollIntoView({block:'center'}));await q.waitForTimeout(400);await shot(q,'phone');assert.ok((await t.boundingBox()).width>280);
    assert.deepEqual(errors,[]);console.log('PASS ranges in both apps and on a phone');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
