// The Windows app itself. LINKBOARD_EXE runs a packed one; otherwise the one in this folder.
// Each part starts its own copy with its own settings, so they run side by side.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const {spawn}=require('node:child_process'),{_electron}=require('playwright');
const ROOT=path.join(__dirname,'../..'),TMP=fs.mkdtempSync(path.join(os.tmpdir(),'desktop-')),WIN=process.platform==='win32',only=process.env.PART,step={},live=new Set(),parts={},wait=ms=>new Promise(r=>setTimeout(r,ms));
const limit=setTimeout(()=>{console.error('too slow, at',step);process.exit(1)},WIN?240000:60000);process.on('exit',()=>{for(const p of live)try{p.kill()}catch{}});
const until=async(fn,why)=>{for(let i=0;i<200;i++){if(await fn())return;await wait(75)}throw Error('waited for: '+why)};
const freePort=()=>new Promise(ok=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const {port}=s.address();s.close(()=>ok(port))})});
async function server(name){const port=await freePort(),url=`http://127.0.0.1:${port}`;fs.mkdirSync(path.join(TMP,name+'-srv'),{recursive:true});const p=spawn(WIN?'python':'python3',['serve.py','127.0.0.1',String(port)],{cwd:ROOT,env:{...process.env,LINKBOARD_DB:path.join(TMP,name+'-srv','db'),LINKBOARD_DATA:TMP+'/none'},stdio:'ignore'});live.add(p);await until(()=>fetch(url+'/api/files').then(r=>r.ok,()=>false),'the server');return{url,list:async()=>(await (await fetch(url+'/api/files')).json()).files,stop:()=>new Promise(r=>{p.once('exit',r);p.kill()})}}
/* starts the app; `state` is what it kept from an earlier run */
async function start(name,{args=[],state}={}){
  const dir=path.join(TMP,name);fs.mkdirSync(dir,{recursive:true});if(state)fs.writeFileSync(path.join(dir,'state.json'),JSON.stringify(state));
  const exe=process.env.LINKBOARD_EXE,flags=WIN?[]:['--ozone-platform=headless','--no-sandbox','--screen-info={1920x1080}','--use-angle=swiftshader','--enable-unsafe-swiftshader'],app=await _electron.launch({...(exe?{executablePath:exe}:{executablePath:require('electron')}),args:[...(exe?[]:[path.join(__dirname,'..')]),...flags,...args],env:{...process.env,LINKBOARD_USER_DATA:dir},timeout:60000});
  live.add(app.process());const page=await app.firstWindow();page.setDefaultTimeout(15000);const errors=[];const hear=p=>p.on('pageerror',e=>{errors.push(e.message);console.error(name,e)});hear(page);app.on('window',hear);await page.waitForSelector('#place:not([hidden])',{state:'attached'});
  return{app,page,dir,errors,close:async()=>{const gone=new Promise(r=>app.process().once('exit',r));await app.evaluate(({BrowserWindow})=>{for(const w of BrowserWindow.getAllWindows())w.close()}).catch(()=>{});await gone;assert.deepEqual(errors,[])}};
}
const is=(p,t)=>p.waitForFunction(t=>document.querySelector('#place')?.textContent===t,t),act=async(p,k)=>{await p.click('#place');await p.click(`.pl-pop [data-p=${k}]`)},read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const answer=(app,save,open)=>app.evaluate(({dialog},[s,o])=>{dialog.showSaveDialog=async()=>s?{canceled:false,filePath:s}:{canceled:true};dialog.showOpenDialog=async()=>o?{canceled:false,filePaths:[o]}:{canceled:true,filePaths:[]}},[save,open]);
const shot=async(app,n)=>{if(process.env.SHOTS){const w=await app.firstWindow();await w.screenshot({path:path.join(process.env.SHOTS,'desktop-'+n+'.png')}).catch(e=>console.log(e.message))}};

// ---- with no network at all: every app opens, looks right, keeps its work between runs, and saves files
parts.offline=async()=>{
  const F=path.join(TMP,'Bench notes.linkboard'),none='http://127.0.0.1:9';let {app,page,close}=await start('offline',{state:{server:none}});step.offline='first window';
  const watch=()=>app.evaluate(({session})=>{globalThis.asked=[];session.defaultSession.webRequest.onSendHeaders({urls:['http://*/*','https://*/*']},d=>asked.push(d.url))}),quiet=async()=>assert.deepEqual((await app.evaluate(()=>asked)).filter(u=>!u.startsWith(none)),[],'nothing is fetched from the internet');await watch();
  assert.equal(await page.evaluate(()=>[location.origin,isSecureContext,typeof require,typeof process].join()),'app://linkboard,true,undefined,undefined');
  await page.waitForFunction(()=>document.fonts.check('600 14px Inter')&&[...document.fonts].some(f=>f.family.replace(/"/g,'')==='Inter'&&f.status==='loaded'));await shot(app,'linkboard');
  step.offline='save to a file';await answer(app,null);await page.keyboard.press('Control+Shift+S');await wait(200);await is(page,'Save to…');await answer(app,F.replace(/\.linkboard$/,''));await page.keyboard.press('Control+Shift+S');await is(page,'Bench notes.linkboard');assert.equal(read(F).schemaKind,'drawing');
  await page.fill('#doc-title','Typed just before closing');step.offline='close';await quiet();await close();assert.equal(read(F).title,'Typed just before closing','closing saves what is left');
  step.offline='second run';({app,page,close}=await start('offline'));await watch();await is(page,'Bench notes.linkboard');assert.equal(await page.inputValue('#doc-title'),'Typed just before closing');
  step.offline='changed outside';fs.writeFileSync(F,JSON.stringify({...read(F),title:'By a colleague'}));await page.evaluate(()=>dispatchEvent(new Event('focus')));await page.waitForFunction(()=>document.querySelector('#doc-title').value==='By a colleague');
  for(const [a,sel] of [['sidequest','#titlebar'],['floorplan','#saved'],['plotline','#gallery'],['partlist','#gallery, [data-e=example]']]){step.offline=a;if(await page.locator('#gallery:not([hidden])').count())await page.keyboard.press('Escape');await page.click('.logo');await page.click(`#appsw [data-app=${a}]`);await page.waitForURL('app://linkboard/'+a+'/');await page.waitForSelector(sel,{state:'attached'});await page.waitForSelector('#place:not([hidden])',{state:'attached'})}
  step.offline='3D model and plot';await page.click('#gallery:not([hidden]) [data-open], [data-e=example]');await page.frameLocator('iframe.step-view').locator('canvas').first().waitFor();const P=path.join(TMP,'Unit.partlist');await answer(app,P);await act(page,'file');await is(page,'Unit.partlist');assert.match(read(P).file,/^data:/);await shot(app,'partlist');
  await page.goto('app://linkboard/plotline/');await page.locator('#gallery [data-open]').last().click();await page.waitForSelector('.js-plotly-plot .main-svg, .main-svg');
  step.offline='server says no';await act(page,'server');await is(page,'Server: waiting');assert.equal(await page.evaluate(()=>fetch('/sidequest/releases',{method:'POST',body:'x'}).then(r=>r.status)),503);
  await quiet();
  step.offline='version';await page.click('.logo');await page.waitForFunction(()=>/^Version \d/.test(document.querySelector('#appsw [data-version]')?.textContent||''));await close();
  const kept=read(path.join(TMP,'offline','state.json'));assert.deepEqual(kept.recent.map(p=>path.basename(p)),['Unit.partlist','Bench notes.linkboard']);assert.equal(kept.app,'plotline');
};

// ---- with the server: save, another computer opens it, the network drops and comes back
parts.server=async()=>{
  const s=await server('server');step.server='address';const a=await start('pc-a',{state:{server:''}});await a.page.click('#place');await a.page.click('.pl-pop [data-p=address]');await a.page.fill('.pl-ask input','not an address at all');await a.page.click('.pl-ask .primary');await a.page.waitForFunction(()=>/not an address/.test(document.querySelector('.pl-say').textContent));
  await a.page.fill('.pl-ask input',s.url.replace('http://',''));await a.page.click('.pl-ask .primary');await a.page.waitForSelector('.pl-ask',{state:'detached'});step.server='save';await act(a.page,'server');await until(async()=>(await s.list()).length===1,'the drawing on the server');await is(a.page,'Server');const [d]=await s.list();assert.equal(d.by,os.hostname());
  step.server='open elsewhere';const b=await start('pc-b',{state:{server:s.url}});await b.page.keyboard.press('Control+o');await b.page.click(`.pl-open [data-server="drawing:${d.id}"]`);await is(b.page,'Server');await b.page.fill('#doc-title','From the other computer');await until(async()=>(await s.list())[0].title==='From the other computer','the change');
  await a.page.evaluate(()=>dispatchEvent(new Event('focus')));await a.page.waitForFunction(()=>document.querySelector('#doc-title').value==='From the other computer');await shot(b.app,'server');
  step.server='close while away';await s.stop();await a.page.fill('#doc-title','Done on the train');await is(a.page,'Server: waiting');await Promise.all([a.close(),b.close()]);
};

// ---- files from Explorer, a second start, windows, questions, and what a page may not do
parts.windows=async()=>{
  const X=path.join(TMP,'From Explorer.partlist');{const s=await server('seed'),t=await start('seed',{state:{server:s.url}});await t.page.goto('app://linkboard/partlist/');await t.page.click('#gallery:not([hidden]) [data-open], [data-e=example]');await answer(t.app,X);await act(t.page,'file');await is(t.page,'From Explorer.partlist');await t.close();await s.stop()}
  step.windows='opened with a file';const {app,page,dir,close}=await start('windows',{args:[X],state:{server:''}});await page.waitForURL('app://linkboard/partlist/');await is(page,'From Explorer.partlist');
  step.windows='opened again';const count=()=>app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().length),again=argv=>app.evaluate(({app},[v,cwd])=>{app.emit('second-instance',{},v,cwd)},[argv,TMP]);await wait(1500);await again(['x',X]);await wait(300);assert.equal(await count(),1,'the window that has it comes to the front');
  const [side]=await Promise.all([app.waitForEvent('window'),again(['x','--app=sidequest'])]);await side.waitForURL('app://linkboard/sidequest/');await side.waitForSelector('#place:not([hidden])',{state:'attached'});assert.equal(await count(),2);
  step.windows='real second start';if(!process.env.LINKBOARD_EXE||WIN){const p=spawn(process.env.LINKBOARD_EXE||require('electron'),[...(process.env.LINKBOARD_EXE?[]:[path.join(__dirname,'..')]),...(WIN?[]:['--ozone-platform=headless','--no-sandbox','--screen-info={1920x1080}','--use-angle=swiftshader','--enable-unsafe-swiftshader']),'--app=floorplan'],{env:{...process.env,LINKBOARD_USER_DATA:dir},stdio:'ignore'});live.add(p);const w=await app.waitForEvent('window');await w.waitForURL('app://linkboard/floorplan/');await until(()=>p.exitCode!==null,'the second one to leave');await w.close()}
  step.windows='window.open';const [pop]=await Promise.all([app.waitForEvent('window'),side.evaluate(()=>{const w=window.open('about:blank','_blank');w.document.title='From here';w.document.body.textContent='hello'})]);assert.equal(await pop.evaluate(()=>document.body.textContent),'hello');await pop.close();
  step.windows='question';const [ask,got]=await Promise.all([app.waitForEvent('window').then(async q=>{await q.waitForSelector('input');assert.equal(await q.inputValue('input'),'View 1');assert.match(await q.textContent('label'),/<b>Name/);await q.fill('input','Front');await q.press('input','Enter').catch(()=>{});return true}),side.evaluate(()=>prompt('<b>Name this view','View 1'))]);assert.ok(ask);assert.equal(got,'Front');
  const [,no]=await Promise.all([app.waitForEvent('window').then(async q=>{await q.waitForSelector('input');await q.press('input','Escape').catch(()=>{})}),side.evaluate(()=>prompt('Again','x'))]);assert.equal(no,null);
  step.windows='not allowed';const secret=path.join(TMP,'secret.txt'),other=path.join(TMP,'other.linkboard');fs.writeFileSync(secret,'s');fs.writeFileSync(other,'{}');
  const tried=await page.evaluate(async([s,o])=>[await desktop.read(s),await desktop.read(o),await desktop.write(o,'x',null),await desktop.write(s,'x',null),await desktop.stat(o),await desktop.dropped(new File(['x'],'x.linkboard')).catch(()=>null),(await fetch('/../../state.json')).status,(await fetch('/%2e%2e/main.js')).status,(await fetch('/..%2fmain.js')).status,(await fetch('/..%5cmain.js')).status],[secret,other]);
  assert.ok(tried[0].error&&tried[1].error&&tried[2].error&&tried[3].error);assert.deepEqual(tried.slice(4),[null,null,404,404,404,404]);assert.equal(fs.readFileSync(other,'utf8'),'{}');
  await app.evaluate(({shell})=>{globalThis.out=[];shell.openExternal=async u=>{out.push(u)}});await page.evaluate(()=>{window.open('https://example.com/a');window.open('file:///C:/Windows/win.ini');location.href='https://example.com/b'});await wait(500);assert.deepEqual(await app.evaluate(()=>out),['https://example.com/a','https://example.com/b']);assert.equal(await page.evaluate(()=>location.origin),'app://linkboard');
  // a site shown inside a slide gets nothing of this computer
  const s=await server('site');await side.evaluate(u=>new Promise(r=>{const f=document.createElement('iframe');f.src=u+'/';f.onload=r;document.body.append(f)}),s.url);const inner=side.frames().find(f=>f.url().startsWith(s.url));assert.ok(inner,'an http page can be shown on a slide');assert.equal(await inner.evaluate(()=>typeof window.desktop),'undefined');await s.stop();
  step.windows='cannot save';await app.evaluate(({dialog})=>{globalThis.warned=0;dialog.showMessageBoxSync=()=>{warned++;return warned>1?1:0}});await page.evaluate(()=>addEventListener('beforeunload',e=>e.preventDefault()));const main=await app.browserWindow(page);await page.click('body',{position:{x:5,y:300}}).catch(()=>{});await main.evaluate(w=>w.close());await until(()=>app.evaluate(()=>warned===1),'the warning');await wait(200);assert.ok(!page.isClosed(),'Stay keeps it');await main.evaluate(w=>w.close());await until(()=>page.isClosed(),'Close anyway');await close();
};

// ---- a tablet over Bluetooth. The packed app has the real helper: a build machine has no radio, so it has to say so.
parts.tablet=async()=>{
  if(!process.env.LINKBOARD_EXE)process.env.LINKBOARD_LINK_HELPER=path.join(__dirname,'tablet.cjs');const {app,page,close}=await start('tablet',{state:{server:''}});const says=t=>page.waitForFunction(t=>document.querySelector('#state')?.textContent===t,t);
  step.tablet='menu';await page.click('.logo');await page.click('#appsw [data-app=link]');await page.waitForURL('app://linkboard/link/');
  if(process.env.LINKBOARD_EXE){
    step.tablet='helper';await says('Bluetooth is off');const list=await page.evaluate(()=>desktop.tablet.list());assert.deepEqual(list,{on:false,devices:[]});
    step.tablet='helper connects';const m=await page.evaluate(()=>new Promise(ok=>{desktop.tablet.on(ok);desktop.tablet.connect('001122334455')}));assert.equal(m.what,'failed');assert.ok(m.code>10000,JSON.stringify(m));
  }else{
    step.tablet='connect';await page.click('.dev:has-text("Tab “S9”")');await says('Connected to Tab “S9”');const slide=n=>page.waitForFunction(n=>document.querySelector('#slides svg:last-child').getAttribute('aria-label')===`Slide ${n} of 4`,n);await slide(2);
    step.tablet='drive';await page.keyboard.press('ArrowRight');await page.waitForFunction(()=>document.querySelector('#load span').textContent==='Motor current: 5 A');await shot(app,'tablet');
    step.tablet='lost and back';await page.keyboard.press('ArrowRight');await page.waitForFunction(()=>/Back in/.test(document.querySelector('#drops ol').textContent));await slide(4);
    step.tablet='refused';await page.click('text=Use another tablet');await page.click('.dev:has-text("Far away")');await page.waitForFunction(()=>/did not answer/.test(document.querySelector('#join').textContent));
    assert.deepEqual(await page.evaluate(async()=>[await desktop.tablet.connect('nonsense'),await desktop.tablet.send('two\nlines')]),[0,false]);
  }
  await close();
};

// ---- the tablet's slides on this computer's whole screen, used from here too, and the window back afterwards
parts.talk=async()=>{
  if(process.env.LINKBOARD_EXE)return;process.env.LINKBOARD_LINK_HELPER=path.join(__dirname,'tablet.cjs');const {app,page,close}=await start('talk',{state:{server:''}}),full=()=>app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].isFullScreen()),head=t=>page.waitForFunction(t=>document.querySelector('#twindlg[open] h2')?.textContent===t,t),slide=t=>page.waitForFunction(t=>document.querySelector('#pbox > .slide:last-of-type')?.textContent.includes(t),t);
  /* without a screen there is no full screen either, so the window only says that it is */
  if(!WIN)await app.evaluate(({BrowserWindow})=>{const w=BrowserWindow.getAllWindows()[0];let on=false;w.isFullScreen=()=>on;w.setFullScreen=x=>{on=x;setTimeout(()=>w.emit(x?'enter-full-screen':'leave-full-screen'),50)}});
  step.talk='open';await page.goto('app://linkboard/sidequest/');await page.click('[data-cmd=menu-present]');await page.click('#menu .mi:has-text("Connect to tablet")');await page.click('.dev:has-text("Talk tablet")');await head('Connected to Talk tablet');await page.waitForSelector('#twindlg li:has-text("From the tablet"):has-text("Only on the tablet")');
  step.talk='first slide';await slide('First slide');await until(full,'the whole screen');step.talk='second slide';await slide('Second slide');await wait(900);await shot(app,'talk');
  step.talk='used from here';await page.keyboard.press('ArrowLeft');await slide('First slide');await slide('Second slide');await wait(900);
  step.talk='tablet off';await page.mouse.move(400,300);await page.click('#meetingBar [data-tw=control]:has-text("Turn off tablet")');await page.keyboard.press('ArrowLeft');await slide('First slide');await wait(700);await slide('First slide');assert.ok(await full(),'the slides stay on the whole screen');
  step.talk='ended';await page.keyboard.press('Escape');await until(async()=>!await full(),'the window');await page.waitForSelector('#present:not(.on)',{state:'attached'});await page.click('.tw-chip');await page.click('#twindlg [data-act=off]');await page.waitForSelector('.tw-chip',{state:'hidden'});
  step.talk='wifi';const lines=[],tab=net.createServer(s=>{s.setEncoding('utf8').on('data',d=>{lines.push(...d.split('\n').filter(Boolean));if(lines.length===2)s.write('{"t":"hi"}\n')})});await new Promise(r=>tab.listen(0,'127.0.0.1',r));
  const got=await page.evaluate(async port=>{const heard=new Promise(ok=>desktop.lane.on(ok)),m={ssid:'AndroidShare',pass:'secret12',sae:false,port,addresses:['127.0.0.1'],key:'0123456789abcdef'},bad=await desktop.lane.join({...m,pass:'x'}),r=await desktop.lane.join(m);await desktop.lane.send('hello');const h=await heard;await desktop.lane.leave();return[bad.error,r,h]},tab.address().port);
  assert.match(got[0],/does not understand/);assert.deepEqual(got.slice(1),[{ok:true},{what:'line',text:'{"t":"hi"}'}]);assert.deepEqual(lines,['0123456789abcdef','hello']);tab.close();await close();
};

// ---- Partlist with the 3D model in a window of its own, for a second screen. The list is in a file, and only one window writes it.
parts.screens=async()=>{
  const {app,page,close}=await start('screens',{state:{server:''}}),X=path.join(TMP,'Two screens.partlist'),drawn=p=>p.frameLocator('iframe.step-view').locator('canvas').first().waitFor({timeout:40000});step.screens='list';await page.goto('app://linkboard/partlist/');await page.click('#gallery:not([hidden]) [data-open], [data-e=example]');await drawn(page);await answer(app,X);await act(page,'file');await is(page,'Two screens.partlist');
  const size=()=>app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().map(w=>w.getBounds())),[big]=await size(),out=()=>Promise.all([app.waitForEvent('window'),page.click('.m-top [data-m=out]')]).then(([q])=>{q.setDefaultTimeout(15000);return q});step.screens='own window';const q=await out();await drawn(q);await page.waitForSelector('.m-away');assert.equal(await page.locator('iframe.step-view').count(),0);assert.ok(await q.evaluate(()=>!!window.desktop));
  step.screens='chosen and judged';const row=page.locator('#view tr:has-text("Bearing block")');await row.locator('[data-k=name]').click();await q.waitForSelector('#solo b:has-text("Bearing block")');await q.click('#solo [data-st=ok]');await page.waitForSelector('#panel .judge .ok[aria-pressed=true]');const id=await row.getAttribute('data-id');await until(()=>read(X).rows.find(r=>r.id===id)?.st==='ok','the file has what was judged in the other window');await wait(1500);await is(page,'Two screens.partlist');
  if(process.env.SHOTS)await q.screenshot({path:path.join(process.env.SHOTS,'desktop-screens.png')});
  step.screens='moved';await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(w=>/screen=model/.test(w.webContents.getURL())).setBounds({x:300,y:120,width:700,height:560}));await wait(300);await Promise.all([q.waitForEvent('close'),page.click('.m-away [data-m=back]')]);await drawn(page);const q2=await out();await drawn(q2);const [a]=(await size()).filter(b=>b.width<big.width);assert.ok(Math.abs(a.x-300)<12&&Math.abs(a.width-700)<24,'where it was left: '+JSON.stringify(a));
  step.screens='its screen is gone';await q2.close();await drawn(page);await page.evaluate(()=>localStorage.setItem('partlist.window','{"x":4000,"y":200,"w":700,"h":560}'));const q3=await out();await drawn(q3);const c=(await size()).find(b=>b.width<big.width);assert.ok(c.x>=0&&c.x<1920-600,'in view: '+JSON.stringify(c));
  step.screens='closed with the list';const kept=()=>read(path.join(TMP,'screens/state.json')).bounds;await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(w=>/screen=model/.test(w.webContents.getURL())).close());await drawn(page);assert.ok(!kept()||kept().width!==700,'the main window keeps its own place');await out();await close();
};

// ---- the connection to a tablet goes on from app to app, and one window at a time has it
parts.carry=async()=>{
  if(process.env.LINKBOARD_EXE)return;process.env.LINKBOARD_LINK_HELPER=path.join(__dirname,'tablet.cjs');const {app,page,close}=await start('carry',{state:{server:''}}),chip=p=>p.waitForSelector('.tw-chip:has-text("Quiet tablet")'),same=p=>p.evaluate(()=>desktop.tablet.resume());
  const ask=async p=>{await p.click('.logo');await p.click('#appsw [data-pair]')};step.carry='connect';await ask(page);await page.click('.dev:has-text("Quiet tablet")');await page.waitForSelector('#twindlg li:has-text("Tablet sketch"):has-text("Only on the tablet")');await page.click('#twindlg [data-act=close]');await chip(page);const n=await same(page);assert.ok(n>0);
  for(const a of ['partlist','plotline','floorplan','sidequest']){step.carry=a;await page.goto(`app://linkboard/${a}/`);await chip(page);assert.equal(await same(page),n,'the same connection in '+a)}
  step.carry='second window';const [q]=await Promise.all([app.waitForEvent('window'),page.evaluate(()=>{window.open('app://linkboard/floorplan/')})]);q.setDefaultTimeout(15000);await q.waitForSelector('.logo');await wait(1500);assert.equal(await q.locator('.tw-chip:visible').count(),0,'it does not take it by itself');await chip(page);
  step.carry='asked for there';await ask(q);await chip(q);await q.waitForSelector('#twindlg li:has-text("Tablet sketch")');await page.waitForSelector('.tw-chip',{state:'hidden'});assert.equal(await same(page),0);
  step.carry='back when that one is closed';await q.close();await chip(page);await close();
};

// ---- an installed copy finds a newer version, and installs it when it is closed. After the rest: it stops every copy.
async function update(){
  const http=require('node:http'),{createHash}=require('node:crypto'),dist=path.join(ROOT,'dist/win'),setup=fs.readdirSync(dist).find(f=>/^Linkboard-Setup-.*\.exe$/.test(f)),body=fs.readFileSync(path.join(dist,setup)),home=path.dirname(process.env.LINKBOARD_EXE),feed=path.join(home,'resources/app-update.yml');
  const sha=createHash('sha512').update(body).digest('base64'),yml=`version: 99.0.0\nfiles:\n  - url: ${setup}\n    sha512: ${sha}\n    size: ${body.length}\npath: ${setup}\nsha512: ${sha}\nreleaseDate: '2026-01-01T00:00:00.000Z'\n`;
  const web=http.createServer((q,s)=>q.url.startsWith('/latest.yml')?s.end(yml):q.url.startsWith('/'+setup)&&!q.url.includes('blockmap')?s.end(body):(s.statusCode=404,s.end()));await new Promise(r=>web.listen(0,'127.0.0.1',r));
  fs.writeFileSync(feed,fs.readFileSync(feed,'utf8').replace(/^url: .*$/m,`url: http://127.0.0.1:${web.address().port}`));step.update='check';const {app,page,close}=await start('update',{state:{server:''}});
  await page.click('.logo');await page.click('[data-update-check]');await page.waitForFunction(()=>/99\.0\.0 is ready/.test(document.querySelector('#appsw [role=status]').textContent),null,{timeout:60000});step.update='install on closing';await close();
  await until(()=>{try{return !fs.readFileSync(feed,'utf8').includes('127.0.0.1')}catch{return false}},'the new version in its place').catch(()=>until(()=>{try{return !fs.readFileSync(feed,'utf8').includes('127.0.0.1')}catch{return false}},'the new version in its place'));web.close();
  await wait(3000);step.update='still starts';const again=await start('update2',{state:{server:''}});await again.close();
}

(async()=>{
  const names=Object.keys(parts).filter(k=>!only||k===only);let bad=0;
  await Promise.all(names.map(k=>parts[k]().then(()=>console.log(k,'ok'),e=>{bad++;console.error(k,'at',step[k],e)})));if(WIN&&process.env.LINKBOARD_EXE&&!only)await update().then(()=>console.log('update ok'),e=>{bad++;console.error('update at',step.update,e)});clearTimeout(limit);for(const p of live)try{p.kill()}catch{} await wait(300);fs.rmSync(TMP,{recursive:true,force:true,maxRetries:8,retryDelay:300});if(!bad)console.log('desktop ok');process.exit(bad?1:0);
})();
