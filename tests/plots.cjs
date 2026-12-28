// Plots on slides: data in, roles, fits, outliers, curves on other plots, steps, reading, switching data,
// recipes, the data folder, a graph read from a picture, old Chart slides, the audience window and exports.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {chromium}=require('playwright');
const HOOKS='st,render,PR,PV,present,exitPresent,mutate,undo,plotById,Plotter,PlotTrace,PlotKit,PlotData,PlotFolder,Recipes,stillsReady,addPlot,normalize,exportHTML,openHandout,wholeDeckRun,copyNow';
const sq=fs.readFileSync('app/sidequest/index.html','utf8').replace(/\}\)\(\);\s*<\/script>\s*<\/body>/,()=>`window.hooks={${HOOKS},get deck(){return deck}};})();</script></body>`);
const TMP=fs.mkdtempSync(path.join(os.tmpdir(),'plots-'));
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const errors=[],shot=async(p,n)=>{if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/plots-'+n+'.png'})};
    const folder=[{path:'runs/week-12.csv',mtime:100,body:'Speed (rpm),Torque (Nm)\n1,2\n2,4\n3,6.1\n4,8\n'},{path:'runs/week-13.csv',mtime:90,body:'Speed (rpm),Torque (Nm)\n1,2.2\n2,4.4\n3,6.5\n4,8.9\n'}];
    const context=async o=>{const ctx=await browser.newContext(o);ctx.setDefaultTimeout(9000);
      ctx.on('page',p=>p.on('pageerror',e=>{errors.push(e.message);console.error(e)}));
      await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!=='https://app.test')return r.abort();if(u.pathname==='/sidequest/')return r.fulfill({contentType:'text/html',body:sq});
        if(u.pathname.startsWith('/api/data')){const n=decodeURIComponent(u.pathname.slice(10)),f=folder.find(x=>x.path===n);if(!n)return r.fulfill({json:{folder:'/srv/data',files:folder.map(f=>({path:f.path,size:f.body.length,mtime:f.mtime}))}});return f?r.fulfill({headers:{'X-Mtime':String(f.mtime)},body:f.body}):r.fulfill({status:404,json:{}})}
        return r.fulfill({path:'app'+(u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname)}).catch(()=>r.abort())});return ctx};
    const ctx=await context({viewport:{width:1500,height:950},acceptDownloads:true}),p=await ctx.newPage();
    const slide=(on=p)=>on.evaluate(()=>hooks.deck.scenes.find(s=>s.id===hooks.st.sel)),draft=f=>p.evaluate(f),settled=(on=p)=>on.evaluate(()=>hooks.stillsReady());
    const pick=async n=>{const shut=p.locator('.pl-files details:not([open]) summary');if(await shut.count())await shut.click();await p.click(`.pl-files button:has-text("${n}")`)};
    const drawn=()=>p.waitForFunction(()=>hooks.Plotter.graph?._fullLayout&&hooks.Plotter.read),done=async()=>{await p.click('.pl-top [data-do=done]');await p.waitForFunction(()=>!hooks.Plotter.on);await settled()};
    const pasteInto=(text)=>p.evaluate(t=>{const d=new DataTransfer();d.setData('text/plain',t);document.body.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}))},text);
    const show=async title=>{await p.evaluate(t=>{const s=hooks.deck.scenes.find(s=>s.c.title===t);hooks.st.view='scene';hooks.st.sel=s.id;hooks.st.edSel=null;hooks.render()},title);await settled()};

    // ---- Chart slides of earlier versions open as plots with the same numbers
    await p.goto('https://app.test/sidequest/?demo=qbr&slide=3');await p.waitForSelector('#edbox .splot');await settled();
    let s=await slide(),d=await p.evaluate(()=>hooks.deck.data);assert.equal(s.c.chart,undefined);assert.equal(s.c.plots.length,1);assert.match(d[s.c.plots[0].data].sheets[0].text,/^Month\tMRR \(£k\)\tTarget \(£k\)\nJan\t610\t600/);
    const old=await p.evaluate(()=>{const c=(t,ch)=>({id:t,template:'chart',x:0,y:0,detours:[],c:{title:t,chart:ch}}),d=hooks.normalize({id:'old',title:'Old',start:'a',scenes:[c('a',{type:'scatter',data:'x,a,b\n1,2,3\n2,4,5',y:'Load',unit:'kN'}),c('b',{type:'bar',data:'North,3\nSouth,5'}),{...c('c',{type:'line',data:'x,y\n1,2'}),template:'bullets'}]});return d.scenes.map(s=>[s.c.plots?.[0]?.type,s.c.plots?.[0]?.opt.ax.y.title,s.c.chart?.data])});
    assert.deepEqual(old,[['points','Load (kN)',undefined],['bars',undefined,undefined],[undefined,undefined,'x,y\n1,2']]);

    // ---- a new plot: example data, a fit with its numbers, outliers both ways
    await p.evaluate(()=>hooks.addPlot());await pick('Spring rate');await drawn();
    assert.deepEqual(await draft(()=>hooks.Plotter.draft.roles),['x','y','e']);
    await p.click('.pl-tools [data-do=fit]');await p.selectOption('.pl-pop [data-k=model]','line');
    assert.match(await p.locator('.pl-pop .par').innerText(),/b\s+0\.718 ± 0\.028 N\/mm/);
    assert.ok((await p.locator('.pl-pop [data-k=ci]').boundingBox()).width<24,'tick boxes keep their size');
    await p.keyboard.press('Escape');await p.click('.pl-tools [data-do=out]');await p.click('.pl-pop [data-seg=by] [data-v=fit]');
    await p.waitForFunction(()=>/^1 outlier/.test(document.querySelector('.pl-tools [data-do=out]').textContent));
    await p.click('.pl-pop [data-seg=by] [data-v=z]');await p.waitForFunction(()=>/^2 outliers/.test(document.querySelector('.pl-tools [data-do=out]').textContent));
    await p.waitForFunction(()=>/2 outliers: modified z above 3.5/.test(document.querySelector('.pl-gd .annotation-text')?.textContent));await shot(p,'editor');
    await p.keyboard.press('Escape');
    // a recipe, then back on the slide beside the first plot
    await p.click('.pl-top [data-do=recipes]');await p.fill('.pl-pop [data-k=name]','Spring check');await p.keyboard.press('Enter');
    await done();s=await slide();assert.equal(s.c.plots.length,2);assert.deepEqual(s.c.plots.map(q=>[q.x,q.w]),[[96,684],[820,684]],'two plots share the slide');
    assert.equal(await p.locator('#edbox .splot img').count(),2);assert.equal(await p.locator('[data-still]').count(),0,'every small picture is drawn');
    const spring=s.c.plots[1].id;await p.evaluate(()=>hooks.undo());assert.equal((await slide()).c.plots.length,1);await p.evaluate(()=>hooks.mutate(()=>{}));

    // ---- the curve of one plot on another, and the recipe on a file with the same headings
    await p.keyboard.press('Control+Shift+Z').catch(()=>{});if((await slide()).c.plots.length<2){await p.evaluate(()=>hooks.addPlot());await pick('Spring rate');await drawn();assert.equal(await draft(()=>hooks.Plotter.draft.opt.all.fit.model),'line','the recipe set the plot up');await done()}
    await show('Next quarter in brief');await pasteInto('Load (mm)\tDeflection (N)\n5\t6\n10\t9.4\n20\t17\n30\t24');await drawn();assert.deepEqual(await draft(()=>hooks.Plotter.draft.roles),['x','y']);
    await p.click('.pl-tools [data-do=fit]');await p.locator('.pl-pop [data-from]').first().check();await p.waitForFunction(()=>hooks.Plotter.graph.data.some(t=>t.meta?.curve));
    assert.match(await p.locator('.pl-gd .legend').textContent(),/Fit of Force, Spring rate/);await p.keyboard.press('Escape');await done();
    s=await slide();assert.equal(s.c.plots[0].curves.length,1);assert.ok(s.c.plots[0].x>=800,'beside the points');

    // ---- roles by keyboard, and a type that needs more
    await p.locator('#edbox .splot').dblclick();await drawn();await p.locator('.pl-cols th[data-c="1"]').click();await p.keyboard.press('2');assert.deepEqual(await draft(()=>hooks.Plotter.draft.roles),['x','y2']);
    await p.keyboard.press('Control+z');assert.deepEqual(await draft(()=>hooks.Plotter.draft.roles),['x','y']);await p.click('[data-do=wall]');await p.click('.pl-wall [data-g=heat]');assert.match(await p.locator('.pl-note').innerText(),/^Heat map: needs/);
    await p.click('.pl-top [data-do=cancel]');

    // ---- the data folder: columns from two files, refresh by hand and by itself
    await show('What worked, what did not');await p.evaluate(()=>hooks.addPlot());await p.click('.pl-files [data-v=cols]');await p.fill('.pl-q','torque week');await p.waitForFunction(()=>document.querySelectorAll('.pl-files [data-pickcol]').length===2);
    for(const i of [0,1])await p.locator('.pl-files [data-pickcol]').nth(i).check();await p.click('[data-do=join]');await drawn();assert.deepEqual(await draft(()=>hooks.Plotter.draft.roles),['x','y','x','y']);await done();
    const joined=()=>p.evaluate(()=>Object.values(hooks.deck.data).find(d=>d.parts));assert.equal((await joined()).files.length,2);
    folder[0].mtime=200;folder[0].body+='5,10.4\n';await p.evaluate(()=>hooks.PlotFolder.check());await p.locator('#toast button',{hasText:'Refresh'}).click();await p.waitForFunction(()=>Object.values(hooks.deck.data).find(d=>d.parts).sheets[0].text.includes('10.4'));
    await p.evaluate(()=>hooks.mutate(()=>{Object.values(hooks.deck.data).find(d=>d.parts).auto=true}));folder[1].mtime=210;folder[1].body+='5,11.7\n';await p.evaluate(()=>hooks.PlotFolder.check());await p.waitForFunction(()=>Object.values(hooks.deck.data).find(d=>d.parts).sheets[0].text.includes('11.7'));

    // ---- a graph read from a picture
    fs.writeFileSync(TMP+'/graph.png',Buffer.from(await p.evaluate(()=>{const c=document.createElement('canvas');c.width=900;c.height=600;const g=c.getContext('2d'),X=v=>90+v*76,Y=v=>530-v*9.6;g.fillStyle='#fdfdfb';g.fillRect(0,0,900,600);g.strokeStyle='#222';g.lineWidth=2;g.beginPath();g.moveTo(90,50);g.lineTo(90,530);g.lineTo(850,530);g.stroke();
      const L=(f,col,dash)=>{g.strokeStyle=col;g.lineWidth=3;g.setLineDash(dash);g.beginPath();for(let x=0;x<=10;x+=.05)g.lineTo(X(x),Y(f(x)));g.stroke()};L(x=>45-.4*x*x,'#d62728',[]);L(x=>20+10*Math.sin(x),'#2ca02c',[10,6]);return c.toDataURL('image/png').split(',')[1]}),'base64'));
    await show('Customer churn');await p.evaluate(()=>hooks.addPlot());const [chooser]=await Promise.all([p.waitForEvent('filechooser'),p.click('[data-do=trace]')]);await chooser.setFiles(TMP+'/graph.png');await p.waitForSelector('#tracer [data-mark=x1]');
    const marks=await p.evaluate(()=>hooks.PlotTrace.state.marks);assert.ok(Math.abs(marks.x1[0]-90)<3&&Math.abs(marks.x2[0]-850)<3&&Math.abs(marks.y2[1]-50)<3,'the axes are found');
    for(const [k,v] of [['x1',0],['x2',10],['y1',0],['y2',50]])await p.fill(`#tracer [data-v=${k}]`,String(v));const onPic=async(x,y)=>{const b=await p.locator('.tr-in').boundingBox(),k=b.width/900;await p.mouse.click(b.x+(90+x*76)*k,b.y+(530-y*9.6)*k)};
    await onPic(3,41.4);await p.click('#tracer [data-do=add]');await onPic(2,20+10*Math.sin(2));await shot(p,'tracer');
    const rows=await p.evaluate(()=>hooks.PlotTrace.result().sheets[0].text.split('\n').slice(1).map(l=>l.split('\t').map(Number)));assert.ok(rows.length>100);
    for(const [i,f] of [[0,x=>45-.4*x*x],[2,x=>20+10*Math.sin(x)]])assert.ok(Math.max(...rows.map(r=>Math.abs(r[i+1]-f(r[i]))))<.5,'the curve is within 1% of the axis');
    await p.click('#tracer [data-do=done]');await drawn();assert.deepEqual(await draft(()=>hooks.Plotter.draft.roles),['x','y','x','y']);await p.keyboard.press('Control+Enter');await p.waitForFunction(()=>!hooks.Plotter.on);await settled();

    // ---- steps, reading and switching data while presenting; the audience window follows
    await show('Pricing: what usage-based does');await p.evaluate(()=>hooks.addPlot());await pick('Run 1');await drawn();await p.click('.pl-tools [data-do=swap]');await p.check('.pl-pop label:has-text("Run 2") input');await p.keyboard.press('Escape');await p.check('.pl-tools [data-k=read]');
    await p.evaluate(()=>Plotly.relayout(hooks.Plotter.graph,{'xaxis.range':[0,1000],'yaxis.range':[1,3]}));await p.click('[data-do=keep]');await p.fill('.pl-pop [data-k=name]','Low speed');await p.keyboard.press('Enter');await done();
    const mine=(await slide()).c.plots.at(-1).id;assert.equal((await slide()).c.plots.at(-1).steps[0].name,'Low speed');
    await p.evaluate(()=>hooks.present(hooks.st.sel));const live='#pbox .splot[data-pid="'+mine+'"]',view=(on=p)=>on.evaluate(m=>[...hooks.PV].find(([k])=>k.endsWith(m))?.[1],mine);
    await p.locator(live+' .spl-live .main-svg').first().waitFor();const [aud]=await Promise.all([ctx.waitForEvent('page'),p.keyboard.press('w')]);await aud.locator(live+' .spl-live .main-svg').first().waitFor();
    const same=async()=>{const v=JSON.stringify(await view());await aud.waitForFunction(([m,v])=>JSON.stringify([...hooks.PV].find(([k])=>k.endsWith(m))?.[1])===v,[mine,v]);return JSON.parse(v)};
    const on=await p.evaluate(()=>hooks.PR.id);await p.waitForFunction(()=>!hooks.PR.busy);await p.keyboard.press('ArrowRight');await p.waitForFunction(m=>[...hooks.PV].find(([k])=>k.endsWith(m))?.[1].step===1,mine);assert.equal(await p.evaluate(()=>hooks.PR.id),on,'→ takes the step, not the next slide');assert.deepEqual((await same()).r.xaxis,[0,1000]);
    await p.click(live+' [data-psrc="1"]');await p.waitForFunction(m=>[...hooks.PV].find(([k])=>k.endsWith(m))?.[1].src===1,mine);assert.equal((await same()).src,1);
    const hand=await p.locator(live+' .spl-hand').boundingBox(),was=(await view()).at;await p.mouse.move(hand.x+hand.width/2,hand.y+hand.height/2);await p.mouse.down();await p.mouse.move(hand.x+hand.width/2+70,hand.y+hand.height/2,{steps:4});await p.mouse.up();assert.ok((await same()).at>was);assert.match(await p.locator(live+' .spl-vals').innerText(),/Torque [\d.]+/);
    await shot(p,'presenting');await p.keyboard.press('ArrowRight');await p.waitForFunction(i=>hooks.PR.id!==i,on);await aud.close();await p.evaluate(()=>hooks.exitPresent());

    // ---- the handout and an exported file carry the plots, with nothing fetched
    const [sheet]=await Promise.all([ctx.waitForEvent('page'),p.evaluate(()=>{hooks.openHandout(hooks.wholeDeckRun())})]);await sheet.waitForFunction(()=>document.images.length>=4&&[...document.images].every(i=>i.src.startsWith('data:')&&i.naturalWidth>1));await sheet.close();
    const [file]=await Promise.all([p.waitForEvent('download'),p.evaluate(()=>hooks.exportHTML('view'))]);await file.saveAs(TMP+'/talk.html');
    const alone=await browser.newContext({viewport:{width:1300,height:800}}),v=await alone.newPage();v.on('pageerror',e=>errors.push(e.message));await alone.route(/^https?:/,r=>r.abort());await v.goto('file://'+TMP+'/talk.html');await v.getByRole('button',{name:'Present'}).first().click();
    for(let i=0;i<2;i++){await v.waitForTimeout(900);await v.keyboard.press('ArrowRight')}await v.locator('#pbox .spl-live .main-svg').first().waitFor();await alone.close();

    // ---- US date warning, log-X Part on show, residuals sub-panel, cross-run fit table, editor refresh
    await p.evaluate(()=>hooks.addPlot());await pasteInto('Date,Val\n03/15/2026,10\n03/16/2026,20\n03/17/2026,30');await drawn();
    assert.match(await p.locator('.pl-note').innerText(),/US MM\/DD\/YYYY/);await p.click('.pl-top [data-do=cancel]');
    await p.evaluate(()=>hooks.addPlot());await pasteInto('Freq (Hz)\tGain (dB)\n1\t2\n10\t20\n100\t40\n1000\t60');await drawn();
    await p.click('.pl-tools [data-do=fit]');await p.selectOption('.pl-pop [data-k=model]','log');await p.check('.pl-pop [data-k=res]');await p.waitForFunction(()=>!!hooks.Plotter.graph._fullLayout.yaxis3);
    await p.evaluate(()=>{hooks.Plotter.draft.opt.ax={x:{log:'1'}}});await p.evaluate(()=>Plotly.relayout(hooks.Plotter.graph,{'xaxis.type':'log','xaxis.range':[1,3]}));
    await p.click('.pl-pop [data-a=shown]');
    const shown=await draft(()=>hooks.Plotter.draft.opt.all.fit);assert.ok(shown.from>=9&&shown.from<=11&&shown.to>=990&&shown.to<=1010,'log-X Part on show converts from log10');
    await p.keyboard.press('Escape');await pick('Run 1');await drawn();await p.click('.pl-tools [data-do=swap]');await p.check('.pl-pop label:has-text("Run 2") input');await p.keyboard.press('Escape');
    await p.click('.pl-tools [data-do=fit]');await p.selectOption('.pl-pop [data-k=model]','poly2');assert.match(await p.locator('.pl-pop').innerText(),/Across switched sheets/);
    await p.keyboard.press('Escape');await p.click('.pl-top [data-do=cancel]');
    folder[0].mtime=300;folder[0].body+='6,12.1\n';await p.evaluate(()=>hooks.PlotFolder.list());
    await p.evaluate(()=>hooks.addPlot());await p.waitForSelector('.pl-files [data-reload]');await p.click('.pl-files [data-reload]');
    await p.waitForFunction(()=>Object.values(hooks.deck.data).some(d=>d.sheets?.[0]?.text.includes('12.1')));await p.click('.pl-top [data-do=cancel]');

    // ---- a phone: one tab at a time, roles as a list, windows from below
    const small=await context({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),m=await small.newPage();await m.goto('https://app.test/sidequest/?demo=qbr&slide=3');await m.waitForSelector('#edbox .splot');
    await m.evaluate(()=>hooks.addPlot());await m.locator('.pl-files summary').tap();await m.locator('.pl-files button',{hasText:'Spring rate'}).tap();await m.locator('.pl-tabs [data-v=cols]').tap();
    assert.equal(await m.locator('.pl-cols .rl').count(),3);await m.locator('.pl-tabs [data-v=graph]').tap();await m.locator('.pl-gd .main-svg').first().waitFor();await m.locator('.pl-tools [data-do=fit]').tap();await m.selectOption('.pl-pop [data-k=model]','line');
    await m.waitForFunction(()=>{const r=document.querySelector('.pl-pop')?.getBoundingClientRect();return r&&r.width>=380&&Math.abs(r.bottom-innerHeight)<4});assert.equal(await m.evaluate(()=>document.documentElement.scrollWidth),390);await shot(m,'phone');
    assert.deepEqual(errors,[]);void spring;console.log('PASS plots: old charts, fits, outliers, borrowed curves, recipes, data folder, tracing, steps, reading, audience, handout, export and phone');
  }finally{await browser.close();fs.rmSync(TMP,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exit(1)});
