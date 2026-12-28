// Plotline: several tables and graphs from the same data. A linked table is a copy that remembers where it
// came from; changes stay with one graph unless asked; updating, relinking, and lines from other tables.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const page=(file,names)=>fs.readFileSync(file,'utf8').replace(/\}\)\(\);\s*<\/script>\s*<\/body>/,()=>`window.hooks={${names}};})();</script></body>`);
const PL=page('app/plotline/index.html','Plotter,PlotShelf,Prep,Links,Grid,save,takeBooks,openProject,copyProject,plotParts,partsC,dataTable,PlotFolder,bigData,get doc(){return doc}');
const SQ=page('app/sidequest/index.html','deckNow:()=>deck,Plotter,stillsReady,plotParts,partsC');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const errors=[],shot=async(p,n)=>{if(process.env.SHOTS){await p.waitForTimeout(500);await p.screenshot({path:process.env.SHOTS+'/links-'+n+'.png'})}};
    const file={mtime:100,body:'Time (s),Torque (Nm),Temp (°C)\n'+Array.from({length:12},(_,i)=>`${i},${i*2+(i%2)},${20+i}`).join('\n')};
    const context=async(o={})=>{const ctx=await browser.newContext({viewport:{width:1500,height:950},...o});ctx.setDefaultTimeout(9000);ctx.on('page',p=>p.on('pageerror',e=>{errors.push(e.message);console.error(e)}));
      await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!=='https://app.test')return r.abort();u.pathname=u.pathname.replace(/index\.html$/,'');if(u.pathname==='/plotline/')return r.fulfill({contentType:'text/html',body:PL});if(u.pathname==='/sidequest/')return r.fulfill({contentType:'text/html',body:SQ});
        if(u.pathname.startsWith('/api/data')){if(u.pathname.length<11)return r.fulfill({json:{folder:'/srv',files:[{path:'Run.csv',size:9,mtime:file.mtime}]}});return r.fulfill({headers:{'X-Mtime':String(file.mtime)},body:file.body})}
        return r.fulfill({path:'app'+(u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname)}).catch(()=>r.abort())});return ctx};
    const ctx=await context(),p=await ctx.newPage();await p.goto('https://app.test/plotline/');await p.waitForSelector('.g-doc');await p.click('#gal-new');
    const open=()=>p.evaluate(async()=>{const b=await hooks.PlotFolder.open('Run.csv');hooks.takeBooks([{...b,from:'folder'}])});
    /* every graph as [table name, X values drawn, number of steps], in the order of the tabs */
    const graphs=()=>p.evaluate(()=>window.hooks?.doc.plots.map(q=>{const d=hooks.doc.data[q.data],c=hooks.partsC(hooks.plotParts(q));return{id:q.id,name:d.name,n:c.S[0].x.length,x:c.S[0].x,y:c.S.map(s=>s.base),roles:q.roles,steps:(d.prep?.[q.sheet]||[]).map(s=>s.k),link:d.link,data:q.data}}));
    const add=s=>p.evaluate(s=>hooks.Prep.add(s),s),list=async()=>{if(await p.locator('.pg-list').count())return;await p.waitForTimeout(350);await p.click('[data-h=tables]')},tab=(k,i)=>({click:async o=>{if(k==='table')await list();await p.locator(`${k==='table'?'.pg-list':'#bar'} [data-h=${k}]`).nth(i).click(o)}}),change=async n=>{await p.waitForTimeout(350);await p.click('[data-h=steps]');await p.click(`.pg-steps button:has-text("${n}")`)},graph=async()=>{await p.click('[data-h=newplot]');await p.click('[data-make]')},item=t=>p.click(`#menu .mi:has-text("${t}")`),menu=async(k,i,t)=>{await tab(k,i).click({button:'right'});await item(t)},toast=async()=>{await p.waitForSelector('#toast button');await p.click('#toast button')},undo=()=>p.keyboard.press('Control+z');
    const tabs=async()=>{await list();const a=await p.$$eval('.pg-list [data-h=table]',a=>a.map(e=>e.textContent));await p.keyboard.press('Escape');return a};
    await open();await p.waitForFunction(()=>window.hooks?.Plotter.table()?.n===12);

    // ---- 4: a new column joins the graph on show and leaves the table's other graphs alone
    await graph();let g=await graphs();assert.equal(g.length,2);const y0=g[0].y.join();await add({k:'calc',name:'Power',unit:'Nm',expr:'[Torque] * 3'});g=await graphs();
    assert.equal(g[0].data,g[1].data,'a column nobody else uses needs no table of its own');assert.equal(g[0].y.join(),y0,'the first graph is as it was');assert.ok(g[1].y.includes('Power'));assert.equal((await tabs())[0],'Run');await undo();

    // ---- 3: a filter changes only the graph on show, which gets a linked table; the toast changes both instead
    await add({k:'keep',c:'Time',o:'between',v:'3',v2:'8'});g=await graphs();assert.deepEqual([g[0].n,g[1].n],[12,6]);assert.equal(g[1].name,'Run › Keep Time 3 to 8');assert.equal(g[1].link.raw,g[0].data);assert.deepEqual(await tabs(),['Run','↳Keep Time 3 to 8']);await shot(p,'own-table');
    await toast();g=await graphs();assert.deepEqual([g[0].n,g[1].n,g[0].data===g[1].data],[6,6,true]);assert.equal((await tabs()).length,1);await undo();g=await graphs();assert.deepEqual([g[0].n,g[1].n],[12,6],'undone in one step');
    // what is done to a graph with a table of its own stays there, with no further copy
    await add({k:'sort',c:'Time',desc:1});g=await graphs();assert.equal((await tabs()).length,2);assert.deepEqual([g[0].x[0],g[1].x[0]],[0,8]);assert.equal(g[1].name,'Run › Sort by Time, highest first');

    // ---- 1 and 2: a table made from the changed one still links to the raw data
    await menu('table',1,'New table from this one');await add({k:'calc',name:'Twice',unit:'Nm',expr:'[Torque] * 2'});g=await graphs();assert.equal(g.length,3);assert.deepEqual(g[2].steps,['keep','sort','calc']);assert.equal(g[2].link.raw,g[0].data,'the raw table, not the one in between');assert.equal(g[2].link.from,g[1].data);assert.deepEqual((await tabs()).length,3);
    // from a step in the middle of the list
    await change('Keep Time');await p.click('[data-st=branch]');g=await graphs();const mid=g.findIndex(x=>x.steps.join()==='keep'&&x.link);assert.ok(mid>0);assert.equal(g[mid].n,6);await undo();
    // from the raw data, without any of the changes
    await tab('table',1).click();await menu('table',1,'New table from the raw data');g=await graphs();const raw=g.find(x=>x.name==='Run › raw data');assert.equal(raw.n,12);assert.deepEqual(raw.steps,[]);await undo();assert.equal((await tabs()).length,3);

    // ---- a change to the one in between waits to be asked for; the steps made since stay
    await tab('table',1).click();await change('Keep Time');await p.fill('[data-f=v]','5');await p.click('[data-ok]');g=await graphs();const [A,B]=[1,2].map(i=>g[i]);assert.deepEqual([A.n,B.n],[4,6],'not by itself');await list();assert.equal(await p.locator('.pg-list .dot').count(),1);await p.keyboard.press('Escape');assert.equal(await p.locator('#bar [data-h=plot] .dot').count(),1);
    await tab('table',2).click();await p.waitForSelector('.pg-link');await shot(p,'has-changed');await p.click('[data-h=update]');g=await graphs();assert.deepEqual([g[2].n,g[2].steps],[4,['keep','sort','calc']]);assert.equal(await p.locator('.pg-link,.dot').count(),0);await undo();assert.equal((await graphs())[2].n,6);
    // the same from the table it was made from, for all of them at once
    await menu('table',1,'Update what was made from this');assert.equal((await graphs())[2].n,4);
    // one more step in between goes before the steps made here
    await tab('table',1).click();await add({k:'drop',cols:['Temp']});await menu('plot',2,'Update from');g=await graphs();assert.deepEqual(g[2].steps,['keep','sort','drop','calc']);
    // edits on both sides: mine stays, theirs come in
    const m=await p.evaluate(()=>{const a={k:'keep',c:'T',v:'1'},b={k:'sort',c:'T'},c={k:'calc',name:'C',expr:'[T]'},a2={...a,v:'2'},b2={...b,desc:1},n={k:'fill',how:'zero'},M=hooks.Links.merge,s=l=>l.map(q=>q===a||q===a2?q.v:q.k+(q.desc||'')).join();return[s(M([a,b],[a,b2,c],[a2,b])),s(M([a,b],[b],[a2,b])),s(M([a,b],[a,b],[b])),s(M([],[c],[a])),s(M([a,b],[a,c,b],[a,b,n])),s(M([a],[a2],[a,b]))]});
    assert.deepEqual(m,['2,sort1,calc','sort','sort','1,calc','1,calc,sort,fill','2,sort']);

    // ---- nothing breaks when the graph and the table in between are deleted
    await menu('table',1,'Delete');g=await graphs();assert.deepEqual([g.length,g[1].n,g[1].steps],[2,4,['keep','sort','drop','calc']]);assert.deepEqual((await tabs()).length,2);await undo();assert.equal((await graphs()).length,3);
    // nor when the raw table is
    await menu('table',0,'Delete');g=await graphs();assert.deepEqual(g.map(x=>x.n),[4,4]);assert.deepEqual((await tabs()).length,2);await undo();

    // ---- relinked: keeping what was done here, or dropping it
    await menu('table',2,'Relink to');await item('Drop the changes made here');g=await graphs();assert.equal(g[1].data,g[2].data);assert.deepEqual(g[2].steps,['keep','sort','drop']);assert.equal((await tabs()).length,2);await undo();
    await menu('table',2,'Relink to');await item('Keep the changes made here');g=await graphs();assert.equal(g[1].data,g[2].data);assert.deepEqual(g[1].steps,['keep','sort','drop','calc']);await undo();

    // ---- 5: raw and changed on one graph
    await tab('plot',0).click();const lines=()=>p.evaluate(()=>window.hooks?.Plotter.read.S.map(s=>[s.name,s.x.length,s.color,s.axis,!!s.fit])),before=(await lines()).length;await p.click('[data-do=compare]');await item('Overlay');await p.waitForSelector('.pl-pop h5');await shot(p,'overlay-list');
    await p.locator('.pl-pop h5:has-text("highest first") + .pl-ticks label:has-text("Torque"),.pl-pop h5:has-text("Without Temp") + .pl-ticks label:has-text("Torque")').first().click();let l=await lines();assert.equal(l.length,before+1);assert.deepEqual([l.at(-1)[1],l.at(-1)[3]],[4,l[0][3]]);assert.match(l.at(-1)[0],/^Torque, /);assert.equal(new Set(l.map(x=>x[2])).size,l.length,'a colour each');await p.keyboard.press('Escape');
    await p.waitForFunction(n=>hooks.Plotter.graph?.data?.filter(d=>d.meta&&!d.meta.extra).length===n,before+1);assert.match(await p.locator('.pl-say').textContent(),/^Torque and Torque, .+ on the left, Temp on the right against Time/);await shot(p,'overlay');
    // it can be named, coloured and fitted like any line, and it keeps that when the first table gets a column
    await p.evaluate(()=>window.hooks?.Plotter.edit(q=>{q.over[0].opt={color:4,name:'Middle part',fit:{model:'line'}}}));l=await lines();assert.deepEqual([l.at(-1)[0],l.at(-1)[4],l[0][4]],['Middle part',true,false]);await add({k:'calc',name:'Extra',expr:'[Temp]'});l=await lines();assert.equal(l.at(-1)[0],'Middle part');await undo();
    const fitFor=await p.evaluate(()=>{document.querySelector('[data-do=fit]').click();const s=document.querySelector('.pl-pop [data-k=col]');return[...s.options].map(o=>o.textContent)});assert.ok(fitFor.includes('Middle part'));await p.keyboard.press('Escape');
    // the other table's own window is not needed to change the line: a fit for it alone, by the window
    await p.waitForTimeout(400);await p.click('[data-do=fit]');await p.selectOption('.pl-pop [data-k=col]',{label:'Middle part'});await p.selectOption('.pl-pop [data-k=model]','poly2');l=await lines();assert.deepEqual([l.at(-1)[4],l[0][4]],[true,false]);assert.equal(await p.evaluate(()=>window.hooks?.Plotter.draft.over[0].opt.fit.model),'poly2');await p.keyboard.press('Escape');
    // it stays when the project is saved and opened again, and in a copy of the project
    assert.ok(await p.evaluate(()=>window.hooks?.save()));await p.reload();await p.waitForFunction(()=>window.hooks?.Plotter.read);assert.equal((await lines()).at(-1)[0],'Middle part');
    const copy=await p.evaluate(()=>{const q=hooks.copyProject(hooks.PlotShelf.load(hooks.doc.id),'Copy'),ids=Object.keys(q.data);return{over:ids.includes(q.plots[0].over[0].d),links:Object.values(q.data).filter(d=>d.link).map(d=>ids.includes(d.link.raw)&&ids.includes(d.link.from))}});assert.deepEqual(copy,{over:true,links:[true,true]});
    // on a slide it comes with both tables and no trace of the links
    await p.click('#share');await item('Add to a presentation');const [q]=await Promise.all([ctx.waitForEvent('page'),item('A new presentation')]);await q.waitForFunction(()=>window.hooks?.deckNow()?.scenes.some(s=>s.c.plots?.[0]?.over));const on=await q.evaluate(()=>{const d=hooks.deckNow(),x=d.scenes.find(s=>s.c.plots?.[0]?.over).c.plots[0];return{names:hooks.partsC(hooks.plotParts(x)).S.map(s=>s.name),links:Object.values(d.data).filter(t=>t.link).length}});assert.equal(on.names.at(-1),'Middle part');assert.equal(on.links,0);await q.close();await p.bringToFront();
    // taking the other table away takes the line away and leaves the graph
    g=await graphs();const od=await p.evaluate(()=>window.hooks?.doc.plots[0].over[0].d),oi=await list().then(()=>p.$$eval('.pg-list [data-h=table]',(a,d)=>a.findIndex(e=>e.dataset.d===d),od));await menu('table',oi,'Delete');assert.equal(await p.evaluate(()=>window.hooks?.doc.plots[0].over),undefined);await undo();

    // ---- new numbers in the raw file reach every table linked to it
    file.mtime=200;file.body=file.body.replace('\n6,12,26','\n6,99,26');await p.evaluate(async()=>{await hooks.PlotFolder.list();await hooks.PlotFolder.refresh([hooks.doc.plots[0].data])});const v=await p.evaluate(()=>window.hooks?.doc.plots.map(q=>{const t=hooks.dataTable(hooks.doc.data[q.data],q.sheet);return t.cols.find(c=>c.name==='Torque').vals.includes('99')}));assert.deepEqual(v,[true,true,true]);
    // and so do cells typed into a table made here, with a heading renamed there
    await p.click('#file');await item('New project');await p.evaluate(()=>window.hooks?.takeBooks([{name:'Typed',from:'typed',sheets:[{name:'',text:'A\tB\n1\t2\n2\t4\n3\t6',grid:1}]}]));await menu('table',0,'New table from this one');await add({k:'calc',name:'C',expr:'[B] * 10'});await tab('table',0).click();await p.click('#work td[data-r="0"][data-k="1"]');await p.keyboard.type('7');await p.keyboard.press('Enter');
    const C=()=>p.evaluate(()=>{const q=hooks.doc.plots[1],t=hooks.dataTable(hooks.doc.data[q.data],q.sheet);return t.cols.at(-1).vals.join()+(t.log.at(-1).bad||'')});assert.equal(await C(),'70,40,60');await p.locator('#work th[data-c="1"]').dblclick();await p.fill('[data-f=name]','Load');await p.keyboard.press('Enter');assert.equal(await C(),'70,40,60','its formula follows the new heading');
    // typing in a linked table is a step there, and the raw one keeps its number
    await tab('table',1).click();await p.click('#work td[data-r="1"][data-k="1"]');await p.keyboard.type('5');await p.keyboard.press('Enter');g=await graphs();assert.deepEqual(g[1].steps,['calc','set']);assert.deepEqual(g[0].steps,[]);

    // ---- a big table is kept once, however many are linked to it
    await p.click('#file');await item('New project');await p.evaluate(()=>{const text='a\tb\n'+Array.from({length:20000},(_,i)=>`${i}\t${Math.sin(i/500).toFixed(4)}`).join('\n');hooks.takeBooks([{name:'Long.csv',from:'file',sheets:[{name:'',text}]}])});await menu('table',0,'New table from this one');await add({k:'keep',c:'a',o:'lt',v:'9000'});assert.ok(await p.evaluate(()=>window.hooks?.save()));
    const big=await p.evaluate(()=>Object.values(hooks.PlotShelf.load(hooks.doc.id).data).map(d=>[d.fileId,d.sheets[0].text]));assert.ok(big[0][0]);assert.equal(big[0][0],big[1][0]);assert.equal(big[1][1],undefined);await p.reload();await p.waitForFunction(()=>window.hooks?.Plotter.table()?.n===9000);assert.deepEqual((await graphs()).map(x=>x.n),[20000,9000]);

    // ---- a graph split by group takes a line from another table as one line; the group's own lines keep their colours
    await p.click('#file');await item('New project');await p.evaluate(()=>{hooks.takeBooks([{name:'Limit',from:'file',sheets:[{name:'',text:'x (s)\tMax (V)\n1\t9\n5\t9'}]}]);hooks.takeBooks([{name:'Runs',from:'file',sheets:[{name:'',text:'x (s)\tRun\tU (V)\n1\ta\t1\n2\ta\t2\n3\ta\t4\n1\tb\t2\n2\tb\t3\n3\tb\t5'}]}])});
    await p.evaluate(()=>hooks.Plotter.edit(q=>{q.roles=['x','g','y'];q.type='line'}));const two=(await lines()).map(x=>x[2]);assert.equal(two.length,2);await p.click('[data-do=compare]');await item('Overlay');await p.locator('.pl-pop label:has-text("Max")').click();l=await lines();assert.deepEqual(l.map(x=>x[1]),[3,3,2]);assert.deepEqual(l.slice(0,2).map(x=>x[2]),two);assert.equal(l[2][0],'Max, Limit');await p.keyboard.press('Escape');

    // ---- the same button in Side quest's own editor
    const s2=await ctx.newPage();await s2.goto('https://app.test/sidequest/');await s2.waitForFunction(()=>window.hooks?.deckNow());await s2.evaluate(()=>{const T=(name,text)=>({name,from:'file',sheets:[{name:'',text}]}),s=hooks.deckNow().scenes[0];hooks.Plotter.open(s,null,[T('One.csv','t (s)\tU (V)\n0\t1\n1\t3\n2\t4'),T('Two.csv','t (s)\tU (V)\n0\t2\n2\t6')])});await s2.waitForFunction(()=>hooks.Plotter.read);await s2.click('[data-do=over]');await s2.locator('.pl-pop label:has-text("U")').first().click();await s2.keyboard.press('Escape');await s2.click('[data-do=done]');
    await s2.waitForFunction(()=>hooks.deckNow().scenes[0].c.plots?.length);const put=await s2.evaluate(()=>{const d=hooks.deckNow(),x=d.scenes[0].c.plots.at(-1);return[hooks.partsC(hooks.plotParts(x)).S.map(s=>s.x.length).sort(),!!d.data[x.over[0].d]]});assert.deepEqual(put,[[2,3],true]);await s2.close();

    // ---- on a phone the marks and menus are there too
    const mob=await context({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),k=await mob.newPage();await k.goto('https://app.test/plotline/');await k.waitForSelector('.g-doc');await k.tap('.g-doc:has-text("Motor torque") .g-pic');await k.waitForFunction(()=>window.hooks?.Plotter.read);
    await k.evaluate(()=>{const p=hooks.Plotter.draft;hooks.Links.branch(p.data,p.sheet)});await k.tap('#views [data-view=cols]');await k.tap('[data-h=tables]');await k.waitForSelector('.pg-list .linked');assert.equal(await k.$$eval('.pg-list [data-h=table]',a=>a.findIndex(e=>e.classList.contains('linked'))),1,'right after its own sheet');await k.keyboard.press('Escape');await k.evaluate(()=>window.hooks?.Prep.add({k:'keep',c:'Speed',o:'lt',v:'900'}));assert.ok(await k.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await shot(k,'phone');
    await k.tap('#views [data-view=graph]');await k.evaluate(()=>document.querySelector('[data-do=compare]').click());await k.click('#menu .mi:has-text("Overlay")');await k.waitForSelector('.pl-pop h5');await k.locator('.pl-pop .chk').first().tap();await shot(k,'phone-overlay');assert.equal(await k.evaluate(()=>window.hooks?.Plotter.draft.over.length),1);
    assert.deepEqual(errors,[]);console.log('PASS Linked tables: one graph at a time, update, relink, deletion, overlay, raw changes, big tables, phone');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
