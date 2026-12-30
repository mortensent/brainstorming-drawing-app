// A fitted curve as a column of the table: the same numbers as the curve on the graph, kept up with it, and
// ready for any other formula.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const PL=fs.readFileSync('app/plotline/index.html','utf8').replace(/\}\)\(\);\s*<\/script>\s*<\/body>/,()=>`window.hooks={Plotter,Prep,Links,PlotPrep,takeBooks,save,get doc(){return doc}};})();</script></body>`);
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const errors=[],ctx=await browser.newContext({viewport:{width:1440,height:860}});ctx.setDefaultTimeout(7000);ctx.on('page',p=>p.on('pageerror',e=>{errors.push(e.message);console.error(e)}));
    await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!=='https://app.test'||u.pathname.startsWith('/api/'))return r.abort();return u.pathname==='/plotline/'?r.fulfill({contentType:'text/html',body:PL}):r.fulfill({path:'app'+u.pathname}).catch(()=>r.abort())});
    const shot=async(p,n)=>{if(process.env.SHOTS){await p.waitForTimeout(700);await p.screenshot({path:process.env.SHOTS+'/fitcol-'+n+'.png'})}};
    const p=await ctx.newPage();await p.goto('https://app.test/plotline/');await p.waitForSelector('#gallery:not([hidden])');await p.click('#gallery button[aria-label=Close], #gallery button:has-text("✕")');
    // a new project with one file: roles are guessed, then set outright where the test needs them
    const load=(name,text,type='points')=>p.evaluate(([name,text,type])=>{hooks.takeBooks([{name,from:'file',sheets:[{name:'',text:text.replace(/,/g,'\t')}]}]);hooks.Plotter.edit(q=>{q.type=type})},[name,text,type]).then(()=>p.waitForFunction(n=>hooks.doc.data[hooks.Plotter.draft.data]?.name===n&&hooks.Plotter.read,name));
    const fit=(f,all=true)=>p.evaluate(f=>hooks.Plotter.edit(q=>{q.opt={...q.opt,all:{...q.opt.all,fit:f}}}),f),col=n=>p.evaluate(n=>{const c=hooks.Plotter.table().cols.find(c=>c.name===n);return c?[...c.nums]:null},n),steps=()=>p.evaluate(()=>{const d=hooks.doc.data[hooks.Plotter.draft.data];return JSON.parse(JSON.stringify(Object.values(d.prep||{})[0]||[]))}),role=n=>p.evaluate(n=>hooks.Plotter.draft.roles[hooks.Plotter.draft.cols.indexOf(n)],n);
    // the largest distance between a column and the curves the graph draws, over the points that were fitted
    const apart=n=>p.evaluate(n=>{const c=hooks.Plotter.table().cols.find(c=>c.name===n);let m=0,k=0;for(const s of hooks.Plotter.read.raw)if(s.fit&&!s.fit.bad)s.nx.forEach((x,i)=>{if(x<s.fit.lo||x>s.fit.hi)return;k++;m=Math.max(m,Math.abs(s.fit.f(x)-c.nums[s.rows[i]]))});return k?m:NaN},n);
    const near=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<=e,`${a} is not ${b}`),window_=async()=>{await p.waitForTimeout(400);/* a button pressed right after its window closed keeps it closed */await p.evaluate(()=>{hooks.Plotter.ui.sel.clear();hooks.Plotter.focus('graph');hooks.Plotter.draw()});await p.click('.pl-tools [data-do=fit]')},undo=()=>p.evaluate(()=>hooks.Plotter.undo());

    // ---- from the Fit window: the values are the straight line, in rows with no reading too
    const X=[0,1,2,3,4,5,6,7,8,9],text='x (s),U (V)\n'+X.map(x=>`${x},${x===4?'':1+2*x+(x%2?.1:-.1)}`).join('\n');await load('line.csv',text);await fit({model:'line'});
    await window_();await shot(p,'window');await p.click('.ui-pop [data-a=predict]');let F=await col('U fit');assert.equal(F.length,10);near(await apart('U fit'),0,1e-9);near(F[4],9,.05);assert.equal(await role('U fit'),'-','the curve is on the graph already');assert.equal(await p.evaluate(()=>hooks.Plotter.table().cols.at(-1).unit),'V');
    // ---- the residual is offered, filled in, and is a formula like any other
    await p.click('#toast button');await p.waitForSelector('.pg-form [data-f=expr]');assert.equal(await p.inputValue('.pg-form [data-f=expr]'),'[U] - [U fit]');await p.click('.pg-form [data-ok]');let R=await col('U residual');const U=await col('U');near(R[3],U[3]-F[3]);assert.ok(Number.isNaN(R[4]));await shot(p,'residual');
    assert.equal(await role('U residual'),'y');assert.equal(await p.evaluate(()=>hooks.Plotter.read.raw.find(s=>s.base==='U residual').fit),null,'the fit is not repeated on the residual');assert.ok(await p.evaluate(()=>hooks.Plotter.read.raw.find(s=>s.base==='U').fit));
    assert.ok(await p.evaluate(()=>hooks.Prep.add({k:'calc',name:'Delta',expr:'100 * ([U] - [U fit]) / [U fit]'})));near((await col('Delta'))[3],100*R[3]/F[3]);

    // ---- another curve on the graph: the column and what is made from it follow, in one step to undo
    await window_();assert.match(await p.locator('.ui-pop').innerText(),/In the table as U fit/);assert.equal(await p.locator('.ui-pop [data-a=predict]').count(),0);await p.selectOption('.ui-pop [data-k=model]','poly3');near(await apart('U fit'),0,1e-9);const F3=await col('U fit');assert.ok(Math.abs(F3[1]-F[1])>1e-4);near((await col('U residual'))[3],U[3]-F3[3]);await p.keyboard.press('Escape');
    await undo();assert.deepEqual(await col('U fit'),F);assert.equal(await p.evaluate(()=>hooks.Plotter.read.raw[0].fit.model),'line');await p.evaluate(()=>hooks.Plotter.redo());assert.deepEqual(await col('U fit'),F3);await undo();
    // part of the range: beyond it the curve goes on, unless only the fitted rows are wanted
    await p.evaluate(()=>hooks.Plotter.edit(q=>{const i=hooks.Plotter.table().cols.findIndex(c=>c.name==='U');q.opt.col={...q.opt.col,[i]:{...q.opt.col?.[i],fit:{model:'line',from:2,to:6}}}}));near(await apart('U fit'),0,1e-9);assert.ok(Number.isFinite((await col('U fit'))[9]));
    const step=async()=>p.evaluate(()=>{const c=hooks.Plotter.table().cols.findIndex(c=>c.name==='U fit');document.querySelector(`#work th[data-c="${c}"]`).dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:400,clientY:150}))}).then(()=>p.click('#menu .mi:has-text("About this fit")'));
    await step();await p.click('.pg-form [data-seg=within] [data-v="1"]');await shot(p,'step');await p.click('.pg-form [data-ok]');let W=await col('U fit');assert.deepEqual(W.map(Number.isFinite),X.map(x=>x>=2&&x<=6));await undo();
    // held: the graph moves on and the window says so
    await step();await p.check('.pg-form [data-f=hold]');await p.click('.pg-form [data-ok]');const kept=await col('U fit');await p.evaluate(()=>hooks.Plotter.edit(q=>{for(const o of Object.values(q.opt.col))if(o.fit?.model==='line')o.fit={model:'poly2'}}));assert.deepEqual(await col('U fit'),kept);await window_();assert.match(await p.locator('.ui-pop .bad').innerText(),/set to keep its own/);await p.keyboard.press('Escape');await undo();await undo();

    // ---- renamed columns are still found, also after the fit changes
    await p.evaluate(()=>{const {Prep,Plotter}=hooks,t=Plotter.table();Prep.rename(t,{c:'U',name:'Voltage',unit:'V'});Prep.rename(Plotter.table(),{c:'U fit',name:'Model',unit:'V'})});near(await apart('Model'),0,1e-9);await p.evaluate(()=>hooks.Plotter.edit(q=>{for(const o of Object.values(q.opt.col))if(o.fit?.model==='line')o.fit={model:'poly2'}}));near(await apart('Model'),0,1e-9);assert.equal((await steps()).find(s=>s.k==='fit').fit.model,'poly2');assert.ok(!(await p.evaluate(()=>hooks.Plotter.table().log.some(g=>g.bad))));
    // ---- a later filter changes the curve but not the column: it is said, and a new column can be made
    await p.evaluate(()=>hooks.Prep.add({k:'keep',c:'x',o:'lt',v:'6'}));assert.ok(await apart('Model')>1e-4);await window_();assert.match(await p.locator('.ui-pop .bad').innerText(),/later change/);await p.click('.ui-pop [data-a=predict]');near(await apart('Voltage fit'),0,1e-9);

    // ---- masked points and outliers left out, weights, and a peak: still the curve on the graph
    await load('peak.csv','x (mm),A (V),A SD (V)\n'+Array.from({length:60},(_,x)=>`${x},${(1+5*Math.exp(-((x-30)**2)/50)+(x*7919%13)/60+(x===14?5:0)).toFixed(4)},${(.05+(x%5)/20).toFixed(3)}`).join('\n'));
    await p.evaluate(()=>hooks.Plotter.edit(q=>{q.opt={all:{fit:{model:'gauss',weight:true,ci:true},out:{by:'fit',k:3,refit:true}}}}));assert.ok(await p.evaluate(()=>hooks.Plotter.read.raw[0].refit));await p.evaluate(()=>hooks.Prep.addFits());near(await apart('A fit'),0,1e-9);let s=(await steps()).at(-1);assert.deepEqual([s.errs,s.fit.ci],[[['A SD','e']],undefined]);
    await p.evaluate(()=>hooks.Plotter.edit(q=>{q.opt={all:{fit:{model:'gauss'},out:{mask:[[14,hooks.Plotter.table().cols[1].nums[14]]]}}}}));near(await apart('A fit'),0,1e-9);assert.ok((await steps()).at(-1).out.mask);
    await fit({model:'own',expr:'a*x + b'});near(await apart('A fit'),0,1e-9);await fit({model:'avg',span:7});near(await apart('A fit'),0,1e-9);
    // no fit any more: the column keeps the last one
    const last=await col('A fit');await fit(undefined);assert.deepEqual(await col('A fit'),last);

    // ---- a line for each group, dates along X
    await load('groups.csv','Time,Run,T (°C)\n'+['A','B'].flatMap((g,j)=>Array.from({length:8},(_,i)=>`2026-12-0${i+1} 06:00,${g},${20+j*5+i*(j+1)+(i%2)*.2}`)).join('\n'));await p.evaluate(()=>hooks.Plotter.edit(q=>{q.roles=['x','g','y']}));await fit({model:'line'});await p.evaluate(()=>hooks.Prep.addFits());near(await apart('T fit'),0,1e-9);assert.equal((await steps()).at(-1).g,'Run');F=await col('T fit');near(F[7]-F[6],1,.1);near(F[15]-F[14],2,.1);

    // ---- several lines at once; another graph of the table keeps what it shows
    await load('two.csv','x,P (W),Q (W)\n'+X.map(x=>`${x},${x*x+(x%3)},${30-x*2+(x%2)}`).join('\n'));await p.evaluate(()=>hooks.Plotter.edit(q=>{q.roles=['x','y','y']}));await fit({model:'poly2'});await p.evaluate(()=>hooks.Prep.addFits());assert.ok(await col('P fit')&&await col('Q fit'));assert.equal((await steps()).filter(s=>s.k==='fit').length,2);
    await p.evaluate(()=>{const d=hooks.doc,q=JSON.parse(JSON.stringify(hooks.Plotter.draft));q.id='other';q.roles=q.cols.map(c=>c==='x'?'x':c==='P fit'?'y':'-');q.opt={};d.plots.push(q);window.was=hooks.Plotter.draft.data});await fit({model:'line'});const split=await p.evaluate(()=>[hooks.Plotter.draft.data!==window.was,hooks.doc.data[window.was].prep[Object.keys(hooks.doc.data[window.was].prep)[0]].find(s=>s.k==='fit').fit.model]);assert.deepEqual(split,[true,'poly2'],'the other graph keeps its curve');near(await p.evaluate(()=>{const c=hooks.Plotter.table().cols.find(c=>c.name==='P fit'),s=hooks.Plotter.read.raw.find(s=>s.base==='P');return Math.max(...s.nx.map((x,i)=>Math.abs(s.fit.f(x)-c.nums[i])))}),0,1e-9);

    // ---- without a fit, More opens the Fit window; saved and opened again the column is the same
    await load('last.csv',text);await p.click('#work td[data-r="2"][data-k="1"]');await p.click('.pl-tools [data-h=more]');await p.click('#menu .mi:has-text("Fit as a column")');await p.selectOption('.ui-pop [data-k=model]','line');await p.click('.ui-pop [data-a=predict]');F=await col('U fit');await p.evaluate(()=>hooks.save());await p.waitForTimeout(500);await p.reload();await p.waitForFunction(()=>hooks.Plotter.read);assert.deepEqual(await col('U fit'),F);
    assert.deepEqual(errors,[]);console.log('PASS Fit as a column: same curve, follows the graph, residuals, ranges, masks, groups, dates, shared tables');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
