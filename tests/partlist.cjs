// Partlist: a list from a file, by hand or from a 3D model; reviewing it beside the model; what to buy; revisions;
// and slides in Side quest that show the same list.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {chromium}=require('playwright');
const page=(file,names)=>fs.readFileSync(file,'utf8').replace(/\}\)\(\);\s*<\/script>\s*<\/body>/,()=>`window.hooks={${names}};})();</script></body>`);
const PL=page('app/partlist/index.html','Bom,BomShelf,BomExample,FILES,Model,Checks,Gallery,saveNow,readBackup,row,shut,get doc(){return doc},get C(){return C},get sel(){return sel},get cell(){return cell}');
const SQ=page('app/sidequest/index.html','st,mutate,undo,BomShelf,flushDeck,CALC,valueNow,present,PR,get deck(){return deck}');
const TMP=fs.mkdtempSync(path.join(os.tmpdir(),'partlist-'));
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']});
  try{
    const errors=[],shot=async(p,n)=>{if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/partlist-'+n+'.png'})};
    const context=async(o={})=>{const ctx=await browser.newContext({viewport:{width:1500,height:950},acceptDownloads:true,...o});ctx.setDefaultTimeout(9000);
      ctx.on('page',p=>p.on('pageerror',e=>{errors.push(e.message);console.error(e)}));
      await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!=='https://app.test')return r.abort();if(u.pathname==='/partlist/')return r.fulfill({contentType:'text/html',body:PL});if(u.pathname==='/sidequest/')return r.fulfill({contentType:'text/html',body:SQ});return r.fulfill({path:'app'+(u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname)}).catch(()=>r.abort())});return ctx};
    const ctx=await context(),p=await ctx.newPage(),lines=(on=p)=>on.evaluate(()=>hooks.doc.rows.map(r=>r.l+(r.pn||r.name||'')).join()),doc=(on=p)=>on.evaluate(()=>JSON.parse(JSON.stringify(hooks.doc))),item=(t,on=p)=>on.click(`#menu .mi:has-text("${t}")`);
    const paste=(text,on=p)=>on.evaluate(t=>{const d=new DataTransfer();d.setData('text/plain',t);(document.activeElement||document.body).dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}))},text),td=(pn,k)=>`#view tr:has(td[data-k=pn] b:text-is("${pn}")) td[data-k="${k}"]`,at=(pn,on=p)=>on.evaluate(n=>hooks.doc.rows.find(r=>r.pn===n),pn);
    const file=async(how,name,body)=>{const f=path.join(TMP,name);fs.writeFileSync(f,body);const [c]=await Promise.all([p.waitForEvent('filechooser'),how()]);await c.setFiles(f)},ready=(on=p)=>on.waitForFunction(()=>hooks.Model.ready&&hooks.Model.viewer,null,{timeout:60000});

    // ---- typed in: Enter goes down, Tab goes right, Ctrl+Enter adds a line, Alt with the arrows moves it
    await p.goto('https://app.test/partlist/');await p.click('[data-e=type]');await p.keyboard.type('100');await p.keyboard.press('Tab');assert.equal(await p.evaluate(()=>hooks.cell),'name');await p.keyboard.press('Enter');await p.keyboard.type('Frame');await p.keyboard.press('Enter');
    await p.keyboard.press('Control+Enter');await p.keyboard.type('110');await p.keyboard.press('Enter');await p.keyboard.press('Alt+ArrowRight');assert.equal(await lines(),'0100,1110');await p.keyboard.press('Control+Enter');await p.keyboard.type('120');await p.keyboard.press('Enter');assert.equal(await lines(),'0100,1110,1120');
    await p.keyboard.press('Alt+ArrowUp');assert.equal(await lines(),'0100,1120,1110');await p.keyboard.press('Alt+ArrowLeft');assert.equal(await lines(),'0100,1110,0120','a line taken out goes below its assembly');await p.keyboard.press('Control+z');assert.equal(await lines(),'0100,1120,1110');
    await p.keyboard.press('ArrowRight');await p.keyboard.press('ArrowRight');await p.keyboard.type('4');await p.keyboard.press('Enter');assert.equal((await at('120')).qty,4);await p.keyboard.press('ArrowUp');await p.keyboard.press('Enter');await p.keyboard.press('Control+a');await p.keyboard.type('lots');await p.keyboard.press('Escape');assert.equal((await at('120')).qty,4,'Escape keeps what was there');
    await p.keyboard.press('Delete');assert.equal(await lines(),'0100,1110');await p.click('#toast button:has-text("Undo")');assert.equal(await lines(),'0100,1120,1110');
    await p.keyboard.press('Escape');assert.equal(await p.evaluate(()=>hooks.sel),null);await p.waitForTimeout(700);assert.equal(await p.evaluate(()=>hooks.BomShelf.list().length),1,'kept by itself');

    // ---- columns, one of them the user's own; cells pasted over what is there
    await p.click('[data-do=cols]');await p.check('.ui-pop [value=cost]');await p.check('.ui-pop [value=mass]');await p.fill('.own input','Finish');await p.click('.own button');await p.click(td('110','cost'));await paste('1.50\t20 g\n£2.25\t0.1');
    // the row below 110 does not exist yet, so it is added
    let d=await doc();assert.equal(d.rows.length,4);assert.equal(d.rows[2].cost,1.5);assert.equal(d.rows[2].mass,.02);assert.equal(d.rows[3].cost,2.25);await p.keyboard.press('Control+z');assert.equal((await doc()).rows.length,3);
    await p.dblclick(td('110','x:Finish'));await p.keyboard.type('Anodised');await p.keyboard.press('Enter');assert.equal((await at('110')).x.Finish,'Anodised');
    await p.click('th[data-k="x:Finish"]',{button:'right'});await item('Rename');await p.keyboard.press('Control+a');await p.keyboard.type('Coating');await p.keyboard.press('Enter');assert.equal((await at('110')).x.Coating,'Anodised');
    // dragged by its number to the top
    const a=await p.locator(td('110','pn')).boundingBox(),b=await p.locator(td('100','pn')).boundingBox();await p.mouse.move(a.x+60,a.y+15);await p.mouse.down();await p.mouse.move(a.x+40,a.y-10,{steps:4});await p.mouse.move(b.x+20,b.y+3,{steps:5});await p.mouse.up();assert.equal(await lines(),'0110,0100,1120');

    // ---- a file: on an empty list it fills it, on a full one it asks what to do
    const csv='Level,Part Number,Description,Qty,Unit cost,Manufacturer Part Number\n1,A,Top,1,,\n2,B,Bolt,4,£0.20,M4\n2,C,Cap,2,£1.00,CC1\n';
    await p.click('#file');await item('New list');await file(()=>p.click('[data-e=file]'),'Pump assembly.csv',csv);await p.waitForFunction(()=>hooks.doc.rows.length===3);assert.equal(await p.inputValue('#title'),'Pump assembly');assert.equal(await lines(),'0A,1B,1C');assert.match(await p.locator('#sum').innerText(),/£2\.80/);
    await p.click(td('B','pn'));await p.keyboard.press('Space');assert.equal((await at('B')).st,'ok');assert.equal(await p.evaluate(()=>hooks.row(hooks.sel).pn),'C','on to the next');await p.keyboard.press('?');await p.waitForTimeout(50);await p.keyboard.type('Which colour?');await p.keyboard.press('Enter');d=await at('C');assert.equal(d.st,'ask');assert.equal(d.say[0].t,'Which colour?');
    await file(async()=>{await p.click('#file');await item('Update from a file')},'Pump v2.csv',csv.replace('4,£0.20','6,£0.20').replace('2,C,Cap','2,D,Dowel,1,£3,DD\n2,C,Cap'));await p.waitForFunction(()=>hooks.doc.rows.length===4);assert.equal((await at('B')).st,undefined,'changed, so to be looked at again');assert.equal((await at('C')).say.length,1,'the remark is still there');await p.keyboard.press('Control+z');assert.equal((await doc()).rows.length,3);
    // headings that say nothing: the columns are asked for
    await p.click('#file');await item('New list');await file(()=>p.click('[data-e=file]'),'odd.csv','Teil,Menge,Zeug\nX1,3,red\nX2,4,blue\n');await p.waitForSelector('.askcols');await p.selectOption('[name=c0]','Part number');await p.selectOption('[name=c1]','Qty');await p.selectOption('[name=c2]','=');await shot(p,'columns');await p.click('.askcols [type=submit]');assert.equal(await lines(),'0X1,0X2');assert.equal((await at('X2')).x.Zeug,'blue');assert.equal((await at('X2')).qty,4);

    // ---- the example, in 3D
    await p.click('#all');await shot(p,'lists');await p.fill('#gal-find','cap');assert.equal(await p.locator('.g-hit').count()>0,true);await p.fill('#gal-find','');await p.click('.g-card[data-id=ex-unit] .g-pic');await ready();await p.waitForTimeout(500);await shot(p,'example');
    assert.equal(await p.locator('#panel .chk-line').count(),5);const lit=()=>p.evaluate(()=>document.querySelector('#model iframe').lit||'');await p.click(td('MDU-210','name'));assert.equal((await lit()).split(',').length>=2,true);await p.click(td('MDU-200','name'));const many=(await lit()).split(',').length;assert.ok(many>=6);
    // a press on a body picks its line, and a second press on a part used twice picks the other line
    const body=await p.evaluate(()=>hooks.Model.m3.map.get(hooks.doc.rows.find(r=>r.pn==='BL-4224').id).meshes[0]);await p.evaluate(i=>document.querySelector('#model iframe').onBody(i),body);assert.equal(await p.evaluate(()=>hooks.row(hooks.sel).pn),'BL-4224');await shot(p,'line');
    // a real press on the picture reaches the same place
    const f=p.frameLocator('#model iframe');await f.locator('section canvas').first().click({position:{x:285,y:215}});await p.waitForTimeout(400);
    // what the model has and the list does not is added where it belongs
    await p.click('[data-ptab=checks]');await p.click('.chk-line:has-text("PG7")');await p.click('[data-p=addextra]');assert.equal(await p.evaluate(()=>hooks.Checks.all.some(c=>/PG7/.test(c.t))),false);assert.equal((await doc()).rows.find(r=>/gland/.test(r.name)).l,1);
    await p.click(td('M6x16','qty'));await p.keyboard.type('6');await p.keyboard.press('Enter');assert.equal(await p.evaluate(()=>hooks.Checks.all.some(c=>/M6x16/.test(c.t)||/in the list/.test(c.t))),false);
    // not fitted: out of the totals
    const cost=await p.evaluate(()=>hooks.C.total.cost);await p.click(td('BL-4224','name'),{button:'right'});await item('Not fitted');assert.equal(await p.evaluate(()=>hooks.C.total.cost),+(cost-214).toFixed(2));await p.keyboard.press('Control+z');
    // an assembly closes and opens
    await p.click(`${td('MDU-300','pn')} .tw`);assert.equal(await p.locator(td('MDU-310','pn')).count(),0);await p.keyboard.press('Control+k');await p.keyboard.type('mdu-310');await p.keyboard.press('Enter');await p.waitForSelector(td('MDU-310','pn'));

    // ---- what to buy, as a file too
    await p.click('[data-view=buy]');await p.fill('[data-b=build]','20');await p.keyboard.press('Tab');assert.match(await p.locator('#view tr:has-text("M4x12")').innerText(),/80/);await shot(p,'buy');const [dl]=await Promise.all([p.waitForEvent('download'),p.click('[data-b=csv]')]);const text=fs.readFileSync(await dl.path(),'utf8');assert.match(text,/M4x12.*,4,80,/);assert.match(dl.suggestedFilename(),/to buy for 20/);

    // ---- approving a revision keeps it; changes since then are listed
    await p.click('[data-view=revs]');assert.match(await p.locator('.rv-diff').innerText(),/Housing lid/);await p.click('[data-r=save]');await p.fill('[name=by]','Sam');await p.fill('[name=note]','Pilot');await p.click('.approve [type=submit]');d=await doc();assert.equal(d.rev,'C');assert.equal(d.revs.at(-1).by,'Sam');assert.match(await p.locator('.rv-diff').innerText(),/No line is different/);
    await p.click('[data-view=list]');await p.click(td('KTR-19','lead'));await p.keyboard.type('5 weeks');await p.keyboard.press('Enter');await p.click('[data-view=revs]');assert.match(await p.locator('.rv-diff').innerText(),/14 weeks.*5 weeks/s);await shot(p,'revisions');
    await p.click('.rv[data-rev]:has-text("Pilot") [data-r=more]');await item('Go back to it');assert.equal((await at('KTR-19')).lead,14);await p.keyboard.press('Control+z');assert.equal((await at('KTR-19')).lead,5);

    // ---- a backup carries the model, and opens as a list of its own
    await p.click('#share');const [bk]=await Promise.all([p.waitForEvent('download'),item('Backup')]),saved=JSON.parse(fs.readFileSync(await bk.path(),'utf8'));assert.match(saved.file,/^data:/);
    const fresh=await context(),q=await fresh.newPage();await q.goto('https://app.test/partlist/');await q.evaluate(t=>hooks.readBackup(new File([t],'x.partlist.json')),JSON.stringify(saved));await ready(q);assert.equal((await doc(q)).rows.length,19);assert.equal((await doc(q)).revs.length,2);
    // a backup made to harm: names are text, not markup
    await q.evaluate(()=>hooks.readBackup(new File([JSON.stringify({schemaKind:'partlist',schemaVersion:1,id:'evil',title:'<img src=x onerror=window.bad=1>',model:{fileId:'nope',pic:'"><img src=x onerror=window.bad=1>'},extra:['<img src=x onerror=window.bad=1>'],rows:[{id:'a',l:0,pn:'<img src=x onerror=window.bad=1>',name:'"><script>window.bad=1</scr'+'ipt>',qty:1,say:[{t:'<img src=x onerror=window.bad=1>',at:1}],x:{'<img src=x onerror=window.bad=1>':'<b>x'}}]})],'x.partlist.json')));await q.waitForTimeout(200);for(const v of ['buy','revs','list'])await q.click(`[data-view=${v}]`);await q.click('#view td[data-k=name]');await q.click('#all');await q.waitForTimeout(200);assert.equal(await q.evaluate(()=>window.bad),undefined);await fresh.close();

    // ---- into a presentation; what changes here changes there
    await p.click('#add');const [s]=await Promise.all([ctx.waitForEvent('page'),item('A new presentation')]);await s.waitForFunction(()=>window.hooks?.deck?.boms);let n=await s.evaluate(()=>{const id=Object.keys(hooks.deck.boms)[0],x=hooks.deck.scenes.find(x=>x.c.bom);return{rows:hooks.deck.boms[id].rows.length,said:JSON.stringify(hooks.deck.boms).includes('sooner'),t:x.template,title:x.c.title}});assert.equal(n.rows,19);assert.equal(n.said,false,'remarks stay in Partlist');await s.waitForTimeout(700);await s.evaluate(()=>hooks.flushDeck());
    await p.bringToFront();await p.click('[data-view=list]');await p.click(td('MDU-001','qty'));await p.keyboard.type('2');await p.keyboard.press('Enter');await s.waitForFunction(()=>Object.values(hooks.deck.boms)[0].rows[0].qty===2,null,{timeout:8000});
    // added again while it is open: it goes into the open tab
    const before=await s.evaluate(()=>hooks.deck.scenes.length);await p.click('#add');await item('already there');await s.waitForFunction(k=>hooks.deck.scenes.length===k+1,before);

    // ---- gone and brought back
    await p.click('#file');await item('Delete this list');await p.waitForSelector('#gallery:not([hidden])');const left=await p.evaluate(()=>hooks.BomShelf.list().length);await p.click('#toast button:has-text("Bring it back")');assert.equal(await p.evaluate(()=>hooks.BomShelf.list().length),left+1);

    // ---- on a phone: one part at a time, nothing wider than the page
    const ph=await context({viewport:{width:390,height:780},hasTouch:true,isMobile:true}),m=await ph.newPage();await m.goto('https://app.test/partlist/');await shot(m,'phone-empty');await m.tap('[data-e=example]');await m.waitForSelector('#view tr[data-id]');assert.ok(await m.evaluate(()=>document.querySelector('#bar').offsetHeight)<110,'two rows');await shot(m,'phone-list');const wide=()=>m.evaluate(()=>document.documentElement.scrollWidth-innerWidth);assert.equal(await wide(),0);
    await m.tap(td('KTR-19','name'));await m.tap('#tabs [data-tab=panel]');await m.waitForSelector('.judge');await shot(m,'phone-review');await m.tap('.judge .ok');assert.equal((await at('KTR-19',m)).st,'ok');await m.tap('#tabs [data-tab=model]');await ready(m);await m.waitForTimeout(400);await shot(m,'phone-3d');
    for(const v of ['buy','revs']){await m.tap(`[data-view=${v}]`);assert.equal(await wide(),0);await shot(m,'phone-'+v)}await ph.close();
    const dark=await context({colorScheme:'dark'}),k=await dark.newPage();await k.goto('https://app.test/partlist/');await k.click('[data-e=example]');await ready(k);await k.click(td('KTR-19','name'));await k.waitForTimeout(400);await shot(k,'dark');await dark.close();
    assert.deepEqual(errors,[]);console.log('partlist ok');
  }finally{await browser.close();fs.rmSync(TMP,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exit(1)});
