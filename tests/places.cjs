// Where a document is kept besides the app: the server, between two devices, and files, with a stand-in for the
// Windows app. The server is the real one, on a database of its own.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const {spawn}=require('node:child_process'),{chromium}=require('playwright');
const TMP=fs.mkdtempSync(path.join(os.tmpdir(),'places-')),wait=ms=>new Promise(r=>setTimeout(r,ms));
const freePort=()=>new Promise(ok=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const {port}=s.address();s.close(()=>ok(port))})});
// Parts do not depend on each other: each has a server and devices of its own, and they run side by side.
const only=process.env.PART,servers=new Set(),parts={},step={},limit=setTimeout(()=>{console.error('too slow, at',step);process.exit(1)},45000);
process.on('exit',()=>{for(const s of servers)s.kill('SIGKILL')});
async function world(name,browser){
  const port=await freePort(),U=`http://127.0.0.1:${port}/`,at=path.join(TMP,name);let srv=null;fs.mkdirSync(at);
  const up=async()=>{srv=spawn('python3',['serve.py','127.0.0.1',String(port)],{env:{...process.env,LINKBOARD_DB:at+'/db',LINKBOARD_DATA:at+'/data'},stdio:'ignore'});servers.add(srv);for(let i=0;i<150;i++){try{if((await fetch(U+'api/files')).ok)return}catch{}await wait(60)}throw Error('the server did not start')};
  const down=()=>new Promise(r=>{srv.once('exit',r);srv.kill('SIGKILL')});await up();
    const errors=[],list=async()=>(await (await fetch(U+'api/files')).json()).files,get=async(k,id)=>(await fetch(`${U}api/files/${k}/${encodeURIComponent(id)}`)).json();
    const device=async(o={},init)=>{const c=await browser.newContext({viewport:{width:1500,height:950},...o});c.setDefaultTimeout(9000);await c.route(u=>u.hostname!=='127.0.0.1',r=>r.abort());if(init)await init(c);c.on('page',p=>p.on('pageerror',e=>{errors.push(e.message);console.error(e)}));return c};
    const chip=p=>p.locator('#place').textContent(),is=(p,t)=>p.waitForFunction(t=>document.querySelector('#place')?.textContent===t&&!document.querySelector('#place').hidden,t);
    const act=async(p,k)=>{await p.click('#place');await p.click(`.pl-pop [data-p=${k}]`)},look=p=>p.evaluate(()=>dispatchEvent(new Event('focus'))),said=(p,t)=>p.waitForFunction(t=>[...document.querySelectorAll('#toast,#status')].some(e=>e.textContent.includes(t)),t);
    const docs=(p,k)=>p.evaluate(k=>Object.keys(localStorage).filter(x=>x.startsWith(k)).map(x=>JSON.parse(localStorage[x])),k),rename=async(p,sel,v)=>{await p.fill(sel,v);await p.locator(sel).press('Enter');await p.locator(sel).evaluate(e=>e.blur())};
    const until=async(fn,why)=>{for(let i=0;i<120;i++){if(await fn())return;await wait(75)}throw Error('waited for: '+why)};
    const mark=t=>{step[name]=t;if(process.env.STEPS)console.log(name,t)},example=async p=>{await p.goto(U+'partlist/');await p.click('#gallery:not([hidden]) [data-open], [data-e=example]');await p.waitForSelector('#place:not([hidden])')};
    return{U,up,down,errors,list,get,device,chip,is,act,look,said,docs,rename,until,mark,example,stop:()=>srv.kill('SIGKILL')};
}
parts.sync=async w=>{const {U,up,down,list,get,device,is,act,look,said,docs,rename,until,mark,example}=w,A=await device(),B=await device();

    // ---- a parts list with a 3D model goes to the server and opens on another device, model and all
    mark('a parts list with a 3D model goes to the server and opens on');
    const a=await A.newPage(),b=await B.newPage();await example(a);await is(a,'Save to…');
    await act(a,'server');await is(a,'Server');await said(a,'Saved to the server');let l=await list();assert.equal(l.length,1);assert.equal(l[0].kind,'partlist');const id=l[0].id;assert.match((await get('partlist',id)).file,/^data:/,'the model goes with it');
    await b.goto(U+'partlist/');await b.waitForSelector('#place:not([hidden])',{state:'attached'});await b.goto(U+'partlist/?place='+encodeURIComponent('server:partlist:'+id));await is(b,'Server');assert.equal(new URL(b.url()).search,'','the address is tidied');
    assert.equal(await b.inputValue('#title'),l[0].title);
    // a model this device has never had is put away here, and goes back with the next change
    const own=await get('partlist',id),file=own.file;own.id='bmodel';own.title='Own model';own.model.fileId='model-from-a';await fetch(U+'api/files/partlist/bmodel',{method:'PUT',headers:{'If-Match':'0','Content-Type':'application/json'},body:JSON.stringify(own)});
    const c=await B.newPage();await c.goto(U+'partlist/?place=server:partlist:bmodel');await c.waitForFunction(()=>document.querySelector('#title').value==='Own model');await is(c,'Server');assert.ok(await c.evaluate(()=>new Promise((r,no)=>{const q=indexedDB.open('sidequest-files',1);q.onerror=()=>no(q.error);q.onsuccess=()=>{q.result.transaction('f').objectStore('f').get('model-from-a').onsuccess=e=>r(e.target.result?.size||0)}}))>1000,'the model is on the other device');
    await rename(c,'#title','Renamed there');await until(async()=>(await get('partlist','bmodel')).title==='Renamed there','the change');const back=await get('partlist','bmodel');assert.equal(back.model.fileId,'model-from-a');assert.equal(back.file.split(',')[1],file.split(',')[1],'the same model');
    await c.close();await fetch(U+'api/files/partlist/bmodel',{method:'DELETE'});await b.evaluate(()=>{for(const k of Object.keys(localStorage))if(k.endsWith('bmodel'))localStorage.removeItem(k)});

    // ---- changes follow by themselves, both ways, and an unchanged document sends nothing
    mark('changes follow by themselves, both ways, and an unchanged do');
    await rename(a,'#title','Pump, first');await until(async()=>(await list())[0].title==='Pump, first','the new name on the server');await is(a,'Server');await look(b);await b.waitForFunction(()=>document.querySelector('#title').value==='Pump, first');await said(b,'Updated from the server');
    await rename(b,'#title','Pump, second');await until(async()=>(await list())[0].title==='Pump, second','the other name');await look(a);await a.waitForFunction(()=>document.querySelector('#title').value==='Pump, second');
    const rev=(await list())[0].rev;await a.reload();await is(a,'Server');await wait(1500);assert.equal((await list())[0].rev,rev,'opening it is not a change');

    // ---- without the server: work goes on, says it is waiting, and goes once the server is back
    mark('without the server: work goes on, says it is waiting, and go');
    await down();await rename(a,'#title','Pump, offline');await is(a,'Server: waiting');assert.equal((await docs(a,'partlist.bom.'))[0].title,'Pump, offline');await a.reload().catch(()=>{});await up();
    await a.goto(U+'partlist/');await until(async()=>(await list())[0].title==='Pump, offline','work done offline');await is(a,'Server');

    // ---- the answer is lost on the way back: the save is recognised, not taken for somebody else's
    mark('the answer is lost on the way back: the save is recognised,');
    let lost=0;await A.route('**/api/files/partlist/*',async r=>{if(r.request().method()==='PUT'&&!lost++){await r.fetch();return r.abort()}return r.fallback()});await rename(a,'#title','Pump, lost answer');await until(()=>lost,'the save');await is(a,'Server: waiting');await act(a,'again');await is(a,'Server');assert.equal((await list())[0].title,'Pump, lost answer');await A.unroute('**/api/files/partlist/*');

    // ---- changed on both sides: nothing is lost whichever is chosen
    mark('changed on both sides: nothing is lost whichever is chosen');
    await look(b);await b.waitForFunction(()=>document.querySelector('#title').value==='Pump, lost answer');const cut=(c,on)=>on?c.route('**/api/files/**',r=>r.abort()):c.unroute('**/api/files/**');
    await cut(B,true);await rename(b,'#title','B at the desk');await is(b,'Server: waiting');await rename(a,'#title','A on the road');await until(async()=>(await list())[0].title==='A on the road','one side');await cut(B,false);await act(b,'again');await is(b,'Server: changed there too');
    await b.click('#place');await b.click('.pl-ask [data-k=""]');await is(b,'Server: changed there too');await b.click('#place');await b.click('.pl-ask [data-k=mine]');await is(b,'Server');assert.equal((await list())[0].title,'B at the desk');assert.deepEqual((await docs(b,'partlist.bom.')).map(d=>d.title).sort(),['A on the road (from the server)','B at the desk']);
    await cut(A,true);await rename(a,'#title','A again');await is(a,'Server: waiting');await cut(A,false);await look(a);await is(a,'Server: changed there too');await a.click('#place');await a.click('.pl-ask [data-k=theirs]');await is(a,'Server');assert.equal(await a.inputValue('#title'),'B at the desk');assert.deepEqual((await docs(a,'partlist.bom.')).map(d=>d.title).sort(),['A again (my version)','B at the desk']);

    // ---- removed from the server: it stays here, and can go back
    mark('removed from the server: it stays here, and can go back');
    await b.click('#place');await b.click('.pl-pop [data-p=open]');await b.waitForSelector('.pl-open .pl-del');await b.click('.pl-open .pl-del');await b.click('.pl-ask [data-k=yes]');await until(async()=>!(await list()).length,'it is gone');await b.click('.pl-open [data-o=close]');await is(b,'Save to…');
    await look(a);await is(a,'Server: removed there');await act(a,'server');await until(async()=>(await list())[0]?.title==='B at the desk','it is back');await is(a,'Server');await act(a,'stop');await is(a,'Save to…');await rename(a,'#title','Only here');await wait(1800);assert.equal((await list())[0].title,'B at the desk');

};
parts.apps=async w=>{const {U,list,get,device,is,act,said,docs,rename,until,mark,example}=w,A=await device(),B=await device(),a=await A.newPage(),b=await B.newPage();let l;await example(a);await act(a,'server');await is(a,'Server');
    // ---- the other apps. Each saves, and opens on the other device from the app that is open there
    mark('the other apps. Each saves, and opens on the other device fr');
    await a.goto(U);await act(a,'server');await is(a,'Server');await a.goto(U+'sidequest/');await act(a,'server');await is(a,'Server');await a.goto(U+'floorplan/');await act(a,'server');await is(a,'Server');
    await a.goto(U+'plotline/');await a.locator('#gallery [data-open]').last().click();await act(a,'server');await is(a,'Server');await a.goto(U+'guidebook/');await a.click('.g-pic');await act(a,'server');await is(a,'Server');l=await list();assert.deepEqual(l.map(x=>x.kind).sort(),['deck','drawing','floorplan','guide','partlist','plotline']);
    for(const x of l){await b.goto(U+(x.kind==='drawing'?'partlist/':''));await b.waitForSelector('#place:not([hidden])');await b.click('#place');await b.click('.pl-pop [data-p=open]');await b.click(`.pl-open [data-server="${x.kind}:${x.id}"]`);
      await b.waitForURL(u=>u.pathname==='/'+({drawing:'',deck:'sidequest/',floorplan:'floorplan/',plotline:'plotline/',partlist:'partlist/',guide:'guidebook/'}[x.kind]));await is(b,'Server');await said(b,'Opened')}
    if(process.env.SHOTS){await b.goto(U);await b.setViewportSize({width:390,height:800});await b.waitForSelector('#place:not([hidden])');await b.screenshot({path:process.env.SHOTS+'/places-phone.png'});await b.setViewportSize({width:1500,height:950})}

    // ---- a presentation that carries a newer parts list or plot than this device has keeps the newer one
    mark('a presentation that carries a newer parts list or plot than');
    const D=await device(),d=await D.newPage();await example(d);await rename(d,'#title','Old name');await wait(700);
    const old=(await docs(d,'partlist.bom.'))[0];await d.goto(U+'sidequest/');await d.waitForSelector('#place:not([hidden])');const deck=(await get('deck',l.find(x=>x.kind==='deck').id));
    deck.id='kcarried';deck.title='Carried';deck.scenes[0].c.bom={id:old.id};deck.boms={[old.id]:{...old,title:'New name',at:old.updated+1e6}};delete deck.boms[old.id].versions;
    await fetch(U+'api/files/deck/kcarried',{method:'PUT',headers:{'If-Match':'0','Content-Type':'application/json'},body:JSON.stringify(deck)});await d.goto(U+'sidequest/?place=server:deck:kcarried');await is(d,'Server');await wait(500);assert.equal((await docs(d,'sidequest.deck.')).find(x=>x.id==='kcarried').boms[old.id].title,'New name');

    // ---- everything at once
    mark('everything at once');
    const C=await device(),c=await C.newPage();await example(c);await rename(c,'#title','From C');await wait(600);const n=(await list()).length;
    await c.click('#place');await c.click('.pl-pop [data-p=open]');await c.click('.pl-open [data-o=all]');await until(async()=>(await list()).length>n,'everything saved');assert.ok((await list()).some(x=>x.title==='From C'));await c.waitForSelector('.pl-open [data-o=all]',{state:'detached'});

    // ---- no button where there is nothing to connect to: an old server, a page from a file, a viewer
    mark('no button where there is nothing to connect to: an old serve');
    const E=await device({},x=>x.route('**/api/files*',r=>r.fulfill({status:404,contentType:'text/html',body:'no'}))),e=await E.newPage();await e.goto(U);await wait(700);assert.equal(await e.locator('#place').isHidden(),true);

};
parts.files=async v=>{const {U,get,device,chip,is,act,look,said,rename,until,mark,example}=v;
    const s=await (await device()).newPage();await example(s);await act(s,'server');await is(s,'Server');const id=(await v.list())[0].id;
    // ---- files, as the Windows app gives them
    mark('files, as the Windows app gives them');
    const disk=new Map();let t=1,pick=null,open=null;const put=(p,text)=>disk.set(p,{text,stamp:'s'+t++}),name=p=>p.split('\\').pop();
    const fake={pickOpen:()=>open&&{path:open},pickSave:n=>{pick=n;return{path:'C:\\work\\'+n,name:n}},read:p=>disk.has(p)?{path:p,name:name(p),...disk.get(p)}:{error:'The file is not there any more'},
      write:(p,text,stamp)=>{const f=disk.get(p);if(stamp&&!f)return{gone:1};if(stamp&&f.stamp!==stamp)return{changed:1,updated:Date.now()};put(p,text);return{stamp:disk.get(p).stamp}},
      stat:p=>disk.has(p)?{stamp:disk.get(p).stamp,updated:Date.now()}:null,recent:()=>[...disk].map(([p,f])=>({path:p,name:name(p),folder:'C:\\work',kind:JSON.parse(f.text).schemaKind})),server:()=>'',setServer:()=>({url:''}),show:()=>{}};
    const W=await device({},async x=>{for(const k of Object.keys(fake))await x.exposeFunction('fake_'+k,(...v)=>fake[k](...v));await x.addInitScript(ks=>{const d=window.desktop={device:'WORKSHOP-PC',onFlush(f){window.flushAll=f},showing:()=>{},dropped:f=>'C:\\work\\'+f.name,prompt:()=>null};for(const k of ks)d[k]=(...v)=>window['fake_'+k](...v)},Object.keys(fake));
      await x.route('**/api/files**',r=>r.fulfill({status:503,headers:{'X-Linkboard':'away','X-Why':'none'},body:''}))}),w=await W.newPage();
    const file=p=>JSON.parse(disk.get(p).text);await w.goto(U);await is(w,'Save to…');await w.keyboard.press('Control+Shift+s');await until(()=>disk.size,'the file');const F='C:\\work\\'+pick;assert.match(pick,/\.linkboard$/);await is(w,pick);assert.equal(file(F).schemaKind,'drawing');
    await rename(w,'#doc-title','Bench: "A/B"');await until(()=>file(F).title==='Bench: "A/B"','the change in the file');await is(w,pick);
    const x=file(F);x.title='From a colleague';put(F,JSON.stringify(x));await look(w);await w.waitForFunction(()=>document.querySelector('#doc-title').value==='From a colleague');await said(w,'Updated from the file');
    // Ctrl+S sends at once; closing sends what is left
    await w.fill('#doc-title','Quick');await w.keyboard.press('Control+s');await until(()=>file(F).title==='Quick','Ctrl+S');await w.fill('#doc-title','Last words');await w.evaluate(()=>window.flushAll());assert.equal(file(F).title,'Last words');
    // changed in both, then moved away
    put(F,JSON.stringify({...file(F),title:'Theirs'}));await rename(w,'#doc-title','Mine');await is(w,pick+': changed there too');await w.click('#place');await w.click('.pl-ask [data-k=mine]');await is(w,pick);assert.equal(file(F).title,'Mine');
    disk.delete(F);await look(w);await is(w,pick+': file is missing');await act(w,'file');await until(()=>disk.size,'saved again');await is(w,pick);
    // a file from another app opens there; a damaged one says so and changes nothing
    const P='C:\\work\\Rig.partlist';put(P,JSON.stringify({...(await get('partlist',id)),title:'Rig'}));const openFile=p=>w.goto(U+'?place='+encodeURIComponent('file:'+p));await openFile(P);await w.waitForURL('**/partlist/');await is(w,'Rig.partlist');assert.equal(await w.inputValue('#title'),'Rig');
    for(const [n,text] of [['a','{'],['b','{"schemaKind":"partlist","schemaVersion":1,"id":"x","rows":"no"}'],['c','[]'],['d','{"schemaKind":"other"}'],['e',JSON.stringify({...file(P),schemaVersion:99})]]){put('C:\\work\\'+n+'.partlist',text);await w.goto(U+'partlist/?place='+encodeURIComponent('file:C:\\work\\'+n+'.partlist'));await said(w,{a:'damaged',b:'damaged',c:'not a document',d:'not a document',e:'newer version'}[n]).catch(e=>{throw Error(n+': '+e.message)});assert.equal(await w.inputValue('#title'),'Rig',n);assert.equal(await chip(w),'Rig.partlist')}
    for(const n of 'abcde')disk.delete('C:\\work\\'+n+'.partlist');
    // dropped on the window; and another version of what is already here keeps both
    const G='C:\\work\\Other.partlist';put(G,JSON.stringify({...file(P),title:'Other version'}));await w.evaluate(()=>{const d=new DataTransfer();d.items.add(new File(['x'],'Other.partlist'));document.body.dispatchEvent(new DragEvent('drop',{dataTransfer:d,bubbles:true,cancelable:true}))});await is(w,'Other.partlist');assert.equal(await w.inputValue('#title'),'Other version');
    if(process.env.SHOTS){await w.click('#place');await wait(200);await w.screenshot({path:process.env.SHOTS+'/places-panel.png'});await w.click('.pl-pop [data-p=open]');await wait(400);await w.screenshot({path:process.env.SHOTS+'/places-open.png'})}
};
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']});
  try{
    await Promise.all(Object.keys(parts).filter(k=>!only||k===only).map(async k=>{const w=await world(k,browser);try{await parts[k](w);assert.deepEqual(w.errors,[]);console.log(k,'ok')}catch(e){e.message=`${k}, at “${step[k]}”: ${e.message}`;throw e}finally{w.stop()}}));
    console.log('places ok');
  }finally{clearTimeout(limit);await browser.close();fs.rmSync(TMP,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exit(1)});
