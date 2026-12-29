// A talk on two devices: Side quest as in the Android app and as in the Windows app, joined by a pretend radio. The
// pages call the same functions as in the apps, the server is the real one, and only the air between them is made up.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const {spawn}=require('node:child_process'),{chromium}=require('playwright');
const HTML=fs.readFileSync('app/sidequest/index.html','utf8').replace(/\}\)\(\);\s*<\/script>\s*<\/body>/,()=>'window.hooks={Twin,TWIN,PR,S,TV,PINK,VAL,live,FILES,LIB,CAMS,decisionSession,DeviceFiles,present,go,setValue,stepDecisions,openDeck,normalize,flushDeck,openTravel,diveTo,sendInk,exitPresent,changed,firstSlide,receiveCam,loadScenario,markOf:d=>Places.versions.markOf(normalize(JSON.parse(JSON.stringify(d)))),Places,get deck(){return deck}};})();</script></body>');
const wait=ms=>new Promise(r=>setTimeout(r,ms)),TMP=fs.mkdtempSync(path.join(os.tmpdir(),'twin-')),servers=new Set();
process.on('exit',()=>{for(const s of servers)s.kill('SIGKILL')});
const freePort=()=>new Promise(ok=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const {port}=s.address();s.close(()=>ok(port))})});
async function server(){const port=await freePort(),at=fs.mkdtempSync(TMP+'/s');const s=spawn('python3',['serve.py','127.0.0.1',String(port)],{env:{...process.env,LINKBOARD_DB:at+'/db',LINKBOARD_DATA:at+'/data'},stdio:'ignore'});servers.add(s);const U=`http://127.0.0.1:${port}`;for(let i=0;i<150;i++){try{if((await fetch(U+'/api/files')).ok)return U}catch{}await wait(60)}throw Error('the server did not start')}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const airs=[],errors=[],U0='https://app.test/sidequest/';
    async function pair({lag=4,rate=0,server:U=null,demo='intro',wifi=false,tabletSize={width:1280,height:800}}={}){
      const air={open:false,up:false,n:0,run:0,lag,rate,sent:0,log:[],online:{tablet:!!U,laptop:!!U},stage:[],lane:null,wifi,parts:{}},pages={};airs.push(air);
      const make=async(role,size)=>{
        const ctx=await browser.newContext({viewport:size,hasTouch:role==='tablet'});ctx.setDefaultTimeout(9000);ctx.on('page',p=>{p.on('pageerror',e=>{errors.push(role+': '+e.message);console.error(role,e)});p.on('console',m=>{if(m.type()==='error'&&!/ERR_|Failed to load/.test(m.text())){errors.push(role+': '+m.text());console.error(role,m.text())}})});
        await ctx.route('**/*',async r=>{
          const u=new URL(r.request().url());if(u.origin!=='https://app.test')return r.abort();
          if(u.pathname.startsWith('/api/')){if(!air.online[role])return r.fulfill({status:503,headers:{'X-Linkboard':'away','X-Why':'off'},body:''});const q=r.request(),a=await fetch(U+u.pathname+u.search,{method:q.method(),headers:q.headers(),body:q.postDataBuffer()||undefined});return r.fulfill({status:a.status,headers:Object.fromEntries(a.headers),body:Buffer.from(await a.arrayBuffer())})}
          if(u.pathname==='/sidequest/'||u.pathname==='/sidequest/index.html')return r.fulfill({contentType:'text/html',body:HTML});const f='app'+u.pathname;return fs.existsSync(f)&&fs.statSync(f).isFile()?r.fulfill({path:f}):r.fulfill({status:404,body:''});
        });
        const p=pages[role]=await ctx.newPage();await p.exposeFunction('air',(what,arg)=>acts[role][what](arg));
        await p.addInitScript(role=>{
          const fns={};window.hear=(k,m)=>fns[k]?.(m);const call=what=>arg=>window.air(what,arg),not=async(k,a)=>{const e=await window.air(k,a);if(e?.error)throw Error(e.error);return e};
          if(role==='tablet')window.Capacitor={isNativePlatform:()=>true,Plugins:{AppUpdates:{installed:async()=>({version:'1.48'})},NotesPen:{setMode:async()=>{}},
            ServerLink:{info:async()=>({address:'http://x',device:'Galaxy Tab'}),setAddress:async()=>({}),request:a=>not('server',a),part:call('part'),more:call('more')},
            WifiLane:{addListener:(k,f)=>{fns['wifi-'+k]=f},start:a=>not('laneStart',a),send:async a=>{if(!await window.air('laneSend',a.text))throw Error('lost')},stop:call('laneStop')},
            BluetoothLink:{addListener:(k,f)=>{fns[k]=f},state:call('state'),allow:call('state'),turnOn:call('state'),showToOthers:async()=>{},settings:async()=>{},open:call('open'),send:async a=>{if(!await window.air('send',a.text))throw Error('lost')},drop:call('drop'),close:call('close')}}};
          else window.desktop={device:'WORK-LAPTOP',server:async()=>'http://x',setServer:async()=>({}),recent:async()=>[],showing:async()=>{},onFlush(){},updates:{installed:async()=>({version:'1.48.0'})},stage:{screens:call('screens'),show:call('show'),hide:call('hide')},
            lane:{on:f=>{fns.lane=f},join:call('laneJoin'),send:call('laneSend'),leave:call('laneStop')},tablet:{on:f=>{fns.tablet=f},list:call('list'),connect:call('connect'),send:call('send'),close:call('close'),settings:call('close')}};
        },role);return p;
      };
      const tell=(role,k,m)=>pages[role].evaluate(([k,m])=>window.hear?.(k,m),[k,m]).catch(()=>{});
      const lose=()=>{if(!air.up)return;air.up=false;tell('tablet','link',{what:'lost',n:air.n});tell('laptop','tablet',{what:'lost',n:air.run,code:10054})};
      const carry=async(to,text)=>{if(!air.up)return false;const n=air.n;air.sent+=text.length;air.log.push([to,text.slice(0,90),text.length]);if(air.watch)air.watch(to,text);await wait(air.lag+(air.rate?text.length/air.rate*1000:0));if(!air.up||n!==air.n)return false;to==='laptop'?tell('laptop','tablet',{what:'line',n:air.run,text}):tell('tablet','line',{n,text});return true};
      const acts={
        tablet:{state:()=>({supported:true,allowed:true,on:true,open:air.open,name:'Galaxy Tab'}),open:()=>{lose();air.open=true},close:()=>{lose();air.open=false},drop:lose,send:t=>carry('laptop',t),
          server:async a=>{if(!air.online.tablet)return{status:503,headers:{'x-linkboard':'away','x-why':'off'},body:''};const up=a.upload&&air.parts[a.upload];if(up)air.pieces=(air.pieces||0)+up.length;const r=await fetch(U+a.path,{method:a.method,headers:a.headers,body:up?.join('')||a.body||undefined}),text=await r.text();air.rest=text.slice(300000);return{status:r.status,headers:Object.fromEntries(r.headers),body:text.slice(0,300000),...(air.rest&&{more:'r1'})}},
          part:a=>{(air.parts[a.id]??=[]).push(a.text);assert.ok(a.text.length<=500000)},more:()=>{const text=air.rest.slice(0,300000);air.rest=air.rest.slice(300000);air.mores=(air.mores||0)+1;return{text,end:!air.rest}},
          laneStart:a=>{if(!air.wifi)return{error:'The tablet could not start a Wi-Fi network.'};air.lane={key:a.key,up:false};return{ssid:'AndroidShare_1',pass:'secret12',sae:false,port:4001,addresses:['192.168.49.1']}},laneSend:async t=>{if(!air.lane?.up)return false;air.laned=(air.laned||0)+t.length;await tell('laptop','lane',{what:'line',text:t});return true},laneStop:()=>{air.lane=null}},
        laptop:{list:()=>({on:true,devices:[{address:'001122334455',name:'Galaxy Tab',kind:1}]}),close:()=>{lose()},send:t=>carry('tablet',t),
          connect:()=>{const run=++air.run;(async()=>{await wait(air.wait||20);if(run!==air.run)return;if(!air.open||air.far)return tell('laptop','tablet',{what:'failed',n:run,code:10060,text:'x'});air.up=true;const n=++air.n;tell('laptop','tablet',{what:'connected',n:run});tell('tablet','link',{what:'connected',n,name:'WORK-LAPTOP'})})();return run},
          screens:()=>[{id:1,label:'This screen',here:true},{id:2,label:'Projector'}],show:id=>{air.stage.push(['show',id])},hide:()=>{air.stage.push(['hide'])},
          laneJoin:async a=>{if(air.wifi==='fails')return{error:'Windows could not join the tablet’s Wi-Fi.'};assert.equal(a.key,air.lane.key);assert.equal(a.pass,'secret12');air.lane.up=true;tell('tablet','wifi-lane',{what:'connected'});return{ok:true}},laneSend:async t=>{if(!air.lane?.up)return false;air.laned=(air.laned||0)+t.length;await tell('tablet','wifi-line',{text:t});return true},laneStop:()=>{}}
      };
      await Promise.all([make('tablet',tabletSize),make('laptop',{width:1440,height:860})]);const {tablet:t,laptop:l}=pages;await Promise.all([t.goto(U0+'?demo='+demo),l.goto(U0+'?demo=pitch')]);
      const say=(p,h)=>p.waitForFunction(h=>[...document.querySelectorAll('#twindlg[open] h2,#twin:not([hidden]) h2')].some(e=>e.textContent===h),h);
      const connect=async()=>{for(const p of [t,l]){await p.click('[data-cmd=menu-present]');await p.click(p===t?'#menu .mi:has-text("Present with a laptop")':'#menu .mi:has-text("Show the tablet’s slides")')}await l.click('.dev:has-text("Galaxy Tab")')};
      const at=(p,id,b)=>p.waitForFunction(([id,b])=>hooks.PR.on&&!hooks.PR.busy&&hooks.PR.id===id&&(b==null||hooks.PR.buildStep===b),[id,b]);
      return{air,t,l,lose,say,connect,at,here:p=>p.evaluate(()=>({id:hooks.PR.id,b:hooks.PR.buildStep,lead:hooks.TWIN.lead,on:hooks.TWIN.on,sim:hooks.TWIN.sim}))};
    }
    const shot=async(p,n)=>{if(process.env.SHOTS){await p.waitForTimeout(500);await p.screenshot({path:process.env.SHOTS+'/twin-'+n+'.png',timeout:4000}).catch(()=>console.log('no picture of',n))}},press=(p,k)=>p.keyboard.press(k),until=async(f,why)=>{for(let i=0;i<120;i++){if(await f())return;await wait(75)}throw Error('waited for: '+why)};
    const ownDeck=(p,o={})=>p.evaluate(o=>{const d=JSON.parse(JSON.stringify(hooks.deck));delete d.demo;Object.assign(d,{id:'kpump',title:'Pump review',...o});hooks.openDeck(d,{save:true});return hooks.markOf(hooks.deck)},o);

    const parts={
      // ---- an example is on one device only: it is sent, shown, and driven from both sides
      async drive(){
        const w=await pair(),{t,l,air,at,say}=w;const first=await l.evaluate(()=>hooks.deck.title);await w.connect();await shot(l,'laptop-lobby');
        await say(t,'Ready');await say(l,'Ready');await shot(t,'ready');await shot(l,'laptop-ready');await t.click('#twindlg [data-act=start]');
        const start=await t.evaluate(()=>hooks.firstSlide());await at(t,start);await at(l,start);assert.deepEqual(air.stage[0],['show',null]);assert.ok(await t.evaluate(()=>hooks.PR.panel),'the tablet has the presenter’s view');assert.equal(await l.evaluate(()=>getComputedStyle(document.querySelector('#meetingBar')).display),'none');
        // the next slide from either side, and back
        const second=await t.evaluate(()=>hooks.S(hooks.PR.id).next);await press(t,'ArrowRight');await at(l,second);await at(t,second);const third=await t.evaluate(()=>hooks.S(hooks.PR.id).next);await press(l,'ArrowRight');await at(t,third);await at(l,third);assert.equal((await w.here(l)).lead,true);assert.equal((await w.here(t)).lead,false);
        await press(t,'ArrowLeft');await at(l,second);await at(t,second);assert.deepEqual(await l.evaluate(()=>hooks.PR.hist.length),await t.evaluate(()=>hooks.PR.hist.length));
        // points one at a time: grey on the tablet, left out on the laptop
        const pts=await t.evaluate(()=>hooks.deck.scenes.find(s=>s.c.builds).id);await t.evaluate(id=>{hooks.TWIN.touch();hooks.go(id,'jump')},pts);await at(l,pts,0);await at(t,pts,0);await wait(400);
        const seen=p=>p.evaluate(()=>[...document.querySelectorAll('#pbox>.slide .pts li')].map(e=>+getComputedStyle(e).opacity));assert.deepEqual((await seen(t)).slice(0,3),[1,.4,.4]);assert.deepEqual((await seen(l)).slice(0,3),[1,0,0]);await shot(t,'points');await shot(l,'laptop-points');
        await press(t,'ArrowRight');await at(l,pts,1);await press(l,'ArrowRight');await at(t,pts,2);await wait(400);assert.deepEqual((await seen(l)).slice(0,3),[1,1,1]);await press(l,'ArrowLeft');await at(t,pts,1);
        // a pen hovering over the tablet does not pull the slides back from somebody using the laptop, and shows its dot once they have stopped
        await t.evaluate(()=>{window.hover=setInterval(()=>{const r=document.querySelector('#player').getBoundingClientRect();document.querySelector('#player').dispatchEvent(new PointerEvent('pointermove',{pointerId:7,pointerType:'pen',bubbles:true,clientX:r.left+r.width/2+Math.random()*9,clientY:r.top+r.height/2}))},15)});
        await press(l,'ArrowRight');await at(t,pts,2);await press(l,'ArrowLeft');await at(t,pts,1);await wait(500);assert.equal((await w.here(l)).b,1);assert.equal((await w.here(l)).lead,true);await l.waitForFunction(()=>hooks.PINK.laser&&!hooks.TWIN.lead);await t.evaluate(()=>clearInterval(hover));
        // black, the map and a dive
        await press(t,'b');await l.waitForSelector('#present.black');await press(l,'b');await t.waitForSelector('#present:not(.black)');
        await press(l,'g');await t.waitForFunction(()=>hooks.TV.on&&!hooks.TV.busy);await l.waitForFunction(()=>hooks.TV.on&&!hooks.TV.busy);await t.evaluate(id=>{hooks.TWIN.touch();hooks.diveTo(id)},third);await at(l,third);await at(t,third);for(const p of [l,t])await p.waitForFunction(()=>!hooks.TV.on&&!hooks.TV.busy);
        // ink by pen, and the scratchpad
        const box=await t.locator('#player').boundingBox();const pen=(steps,up)=>t.evaluate(([b,steps,up])=>{const el=document.elementFromPoint(b.x+b.width*.5,b.y+b.height*.06),f=(ty,k)=>el.dispatchEvent(new PointerEvent(ty,{pointerId:9,pointerType:'pen',bubbles:true,cancelable:true,buttons:1,clientX:b.x+b.width*k,clientY:b.y+b.height*.06,pressure:.5}));f('pointerdown',.4);for(const k of steps)f('pointermove',k);if(up)f('pointerup',steps.at(-1))},[box,steps,up]);
        await pen([.42,.45,.5,.55],true);await l.waitForFunction(()=>{const s=hooks.PINK.strokes[0];const r=document.querySelector('#player').getBoundingClientRect();return s?.end&&Math.abs((s.pts.at(-1)[0]-r.left)/r.width-.55)<.01});
        await press(t,'x');await l.waitForFunction(()=>hooks.live.tool==='pad');air.log.length=0;await t.mouse.move(box.x+200,box.y+200);await t.mouse.down();for(let i=0;i<60;i++)await t.mouse.move(box.x+200+i*4,box.y+200+i*2);await t.mouse.up();await l.waitForFunction(()=>hooks.live.pad[0]?.points.length>=60);
        const pad=await t.evaluate(()=>JSON.stringify(hooks.live.pad));await l.waitForFunction(p=>JSON.stringify(hooks.live.pad)===p,pad);assert.ok(Math.max(...air.log.map(x=>x[2]))<900,'only what is new goes across: '+Math.max(...air.log.map(x=>x[2])));
        const lb=await l.locator('#player').boundingBox();await l.mouse.move(lb.x+300,lb.y+400);await l.mouse.down();await l.mouse.move(lb.x+500,lb.y+420,{steps:5});await l.mouse.up();await t.waitForFunction(()=>hooks.live.pad.length===2);await press(l,'Escape');await t.waitForFunction(()=>!hooks.live.tool);
        // Escape on the laptop asks first; the tablet ends it for both, and the laptop has its own work back
        await press(l,'Escape');await l.waitForSelector('#toast.act:has-text("Stop showing them")');assert.ok(await l.evaluate(()=>hooks.PR.on));await t.evaluate(()=>hooks.exitPresent());await say(l,'The talk has ended');assert.equal(await l.evaluate(()=>hooks.deck.title),first);assert.equal(await l.evaluate(()=>hooks.LIB.list().length),0,'an example is not kept on the laptop');await shot(l,'laptop-ended');
        // and once more, this time from the laptop's own button
        await t.click('.tw-chip');await say(t,'Ready');await t.evaluate(()=>document.querySelector('#twindlg').close());await t.click('[data-cmd=present-start]');await at(l,start);await press(l,'Escape');await l.click('#toast button:has-text("Stop showing them")');await t.waitForFunction(()=>hooks.PR.on&&!hooks.TWIN.on);
        await t.click('#ppanel [data-tw=open]');await t.click('#twindlg [data-act=joinin]');await at(l,start);await t.evaluate(()=>hooks.exitPresent());
      },
      // ---- values, buttons and dice are worked out once, wherever they are used
      async values(){
        const w=await pair({demo:'quote'}),{t,l,air,at,say,lose}=w;await w.connect();await say(t,'Ready');
        const id=await t.evaluate(()=>hooks.deck.scenes.find(s=>s.template==='values'||s.c.values)?.id);assert.ok(id);await t.evaluate(id=>{document.querySelector('#twindlg').close();hooks.present(id)},id);await at(l,id);
        const num=await t.evaluate(()=>hooks.deck.values.find(v=>v.kind==='number'&&!v.calc).id),val=p=>p.evaluate(id=>hooks.VAL.set.get(id),num),set=(p,x)=>p.evaluate(([id,x])=>{hooks.TWIN.touch();hooks.setValue(id,x);hooks.stepDecisions()},[num,x]);
        await set(t,7);await l.waitForFunction(id=>hooks.VAL.set.get(id)===7,num);await set(l,9);await t.waitForFunction(id=>hooks.VAL.set.get(id)===9,num);const calc=p=>p.evaluate(()=>JSON.stringify([...hooks.VAL.calc]));await wait(300);assert.equal(await calc(l),await calc(t));assert.equal(await val(l),9);
        // a quick drag on the laptop is not pulled back by answers that were on their way
        const drag=await l.evaluate(async id=>{const bad=[];for(let i=1;i<=40;i++){hooks.TWIN.touch();hooks.setValue(id,i);hooks.stepDecisions();await new Promise(r=>setTimeout(r,12));if(hooks.VAL.set.get(id)!==i)bad.push([i,hooks.VAL.set.get(id)])}return bad},num);assert.deepEqual(drag,[]);await t.waitForFunction(id=>hooks.VAL.set.get(id)===40,num);await wait(400);assert.equal(await val(l),40);assert.equal(await calc(l),await calc(t));await shot(t,'values');
        // out of reach: the laptop goes on alone and works things out itself. It changed last, so the tablet follows it
        air.far=true;lose();await l.waitForFunction(()=>hooks.TWIN.sim);await t.waitForFunction(()=>/out of reach/.test(document.querySelector('#ppanel .tw-row').textContent));await shot(t,'lost');await set(l,3);await press(l,'ArrowRight');await wait(900);const on=(await w.here(l)).id;assert.notEqual(on,id);assert.equal((await w.here(t)).id,id);air.far=false;await at(t,on);await t.waitForFunction(id=>hooks.VAL.set.get(id)===3,num);await wait(300);assert.equal(await calc(l),await calc(t));assert.equal((await w.here(l)).sim,false);
        // and the other way round
        air.far=true;lose();await t.waitForFunction(()=>!hooks.Twin.state.peer);await wait(200);await set(t,5);await press(t,'ArrowLeft');await at(t,id);air.far=false;await at(l,id);await l.waitForFunction(id=>hooks.VAL.set.get(id)===5,num);assert.equal((await w.here(l)).lead,false);
        // the tablet's app is closed and opened again: it takes up the talk the laptop is still showing
        await press(l,'ArrowRight');const there=await t.evaluate(id=>hooks.S(id).next,id);await wait(900);const now=(await w.here(l)).id;await t.reload();await l.waitForFunction(()=>!hooks.Twin.state.peer);await t.click('[data-cmd=menu-present]');await t.click('#menu .mi:has-text("Present with a laptop")');await say(t,'The laptop is still showing slides');await shot(t,'still');await t.click('#twindlg [data-act=carry]');await at(t,now);await t.waitForFunction(id=>hooks.VAL.set.get(id)===5,num).catch(async e=>{console.log(num,await val(t),await val(l),await w.here(t),await w.here(l));throw e});await press(t,'ArrowLeft');await at(l,(await t.evaluate(()=>hooks.PR.id)));
        await t.evaluate(()=>hooks.exitPresent());await say(l,'The talk has ended');
      },
      async dice(){
        const w=await pair({demo:'chance'}),{t,l,at,say}=w;await w.connect();await say(t,'Ready');
        const [id,node,gid]=await t.evaluate(()=>{for(const s of hooks.deck.scenes){const g=s.c.diagram?.logic,b=g?.nodes.find(n=>n.logic.op==='dice');if(b)return [s.id,b.id,g.id]}});await t.evaluate(id=>{document.querySelector('#twindlg').close();hooks.present(id)},id);await at(l,id);const made=p=>p.evaluate(g=>{const r=hooks.decisionSession.runs.get(g);return JSON.stringify([...r.values])},gid);await wait(300);const was=await made(t);
        for(let i=0;i<4;i++){await l.evaluate(([g,n])=>hooks.decisionSession.runs.get(g).fire(n),[gid,node]);await wait(150)}await wait(400);assert.notEqual(await made(t),was,'pressed on the laptop, rolled on the tablet');assert.equal(await made(l),await made(t));await shot(l,'laptop-dice');
      },
      // ---- different versions: the one that is behind asks the server, and otherwise it goes from device to device
      async versions(){
        const U=await server(),w=await pair({server:U,demo:'pitch'}),{t,l,air,say}=w;const ready=async()=>{await say(t,'Ready');await say(l,'Ready')},title=p=>p.evaluate(()=>hooks.LIB.load('kpump')?.title),again=()=>t.evaluate(()=>hooks.changed()),name=(p,x)=>p.evaluate(async x=>{hooks.deck.title=x;hooks.changed();await new Promise(r=>setTimeout(r,500))},x);
        await ownDeck(t);await t.evaluate(async()=>{const a=new Uint8Array(900000).map((_,i)=>i*7);await hooks.FILES.store('fdoc',new Blob([a],{type:'application/pdf'}));hooks.deck.scenes[1].c.doc={name:'Data – ü.pdf',fileId:'fdoc'};hooks.changed();await new Promise(r=>setTimeout(r,400))});await t.click('#place');await t.click('.pl-pop [data-p=server]');await t.waitForFunction(()=>JSON.parse(localStorage['place.deck.kpump']||'{}').rev>0);const rev=p=>p.evaluate(()=>JSON.parse(localStorage['place.deck.kpump']).rev),saved=(p,was)=>p.waitForFunction(w=>JSON.parse(localStorage['place.deck.kpump']).rev>w,was);
        await w.connect();await ready();assert.equal(await title(l),'Pump review','it came from the server');assert.equal(await rev(l),await rev(t));assert.ok(air.pieces>=3,'a long one goes to the server in pieces');assert.equal(await l.evaluate(async()=>(await hooks.FILES.get('fdoc')).size),900000);assert.ok(air.sent<9000,'and not over Bluetooth: '+air.sent);
        // changed on the tablet and saved: the laptop gets the new version by itself
        await name(t,'Pump review 2');await until(async()=>await title(l)==='Pump review 2','the new version');await ready();
        // the laptop is offline: it is offered, and both ways out work
        air.online.laptop=false;await name(t,'Pump review 3');await say(t,'The laptop has an older version');await shot(t,'older');await t.click('#twindlg [data-act=theirstoo]');await say(t,'Ready');assert.ok(air.mores>=3,'and comes back in pieces');assert.match(await t.textContent('#twindlg .tw-say'),/older version/);
        await t.click('#twindlg [data-act=start]');await l.waitForFunction(()=>hooks.PR.on);assert.equal(await t.evaluate(()=>hooks.deck.title),'Pump review 2');assert.equal(await l.evaluate(()=>hooks.deck.title),'Pump review 2');await t.evaluate(()=>hooks.exitPresent());assert.equal(await t.evaluate(()=>hooks.deck.title),'Pump review 3');assert.equal(await title(t),'Pump review 3','the newer version is untouched');
        await t.click('.tw-chip');await t.evaluate(()=>hooks.changed());await say(t,'The laptop has an older version');await t.click('#twindlg [data-act=send]');await ready();assert.equal(await title(l),'Pump review 3');assert.equal(await rev(l),await rev(t));
        // changed on the laptop while the tablet is offline: the tablet is behind
        air.online={tablet:false,laptop:true};const r3=await rev(l);await l.click('#twin [data-act=off]');await l.evaluate(async()=>{await hooks.openDeck(hooks.LIB.load('kpump'),{save:true});hooks.deck.title='Pump review 4';hooks.changed()});await saved(l,r3);
        await l.click('[data-cmd=menu-present]');await l.click('#menu .mi:has-text("Show the tablet’s slides")');await say(t,'The tablet has an older version');assert.match(await t.textContent('#twindlg'),/could not get the new one from the server/);await t.click('#twindlg [data-act=get]');await ready();assert.equal(await title(t),'Pump review 4');
        // both changed: nothing is overwritten, whichever is used
        air.online={tablet:false,laptop:false};await l.click('#twin [data-act=off]');await l.evaluate(async()=>{await hooks.openDeck(hooks.LIB.load('kpump'),{save:true});hooks.deck.title='Laptop change';hooks.changed();await new Promise(r=>setTimeout(r,400))});await t.evaluate(async()=>{hooks.deck.title='Tablet change';hooks.changed();await new Promise(r=>setTimeout(r,400))});
        await l.click('[data-cmd=menu-present]');await l.click('#menu .mi:has-text("Show the tablet’s slides")');await say(t,'The two versions are different');await shot(t,'both');await shot(l,'laptop-both');await l.click('#twin [data-act=minetoo]');await say(l,'Ready');await l.click('#twin [data-act=start]');await l.waitForFunction(()=>hooks.PR.on);assert.equal(await l.evaluate(()=>hooks.deck.title),'Tablet change');await t.evaluate(()=>hooks.exitPresent());await say(l,'The talk has ended');assert.equal(await title(l),'Laptop change');assert.equal(await title(t),'Tablet change');
      },
      // ---- a large attachment: time is told, Wi-Fi is offered first, a broken transfer goes on where it was
      async large(){
        const w=await pair({demo:'pitch',rate:200000,wifi:'fails'}),{t,l,air,say,lose}=w;await ownDeck(t);await t.evaluate(async()=>{const noise=n=>{const a=new Uint8Array(n);for(let i=0;i<n;i+=65536)crypto.getRandomValues(a.subarray(i,Math.min(n,i+65536)));return new Blob([a],{type:'application/pdf'})};const s=hooks.deck.scenes;for(const [i,id,n] of [[0,'fsmall',90000],[1,'fbig',14e6]]){await hooks.FILES.store(id,noise(n));s[i].c.doc={name:id+'.pdf',fileId:id}}hooks.changed();await new Promise(r=>setTimeout(r,400))});
        await w.connect();await say(t,'The laptop does not have this presentation');const words=await t.textContent('#twindlg .tw-say');assert.match(words,/Send it over Wi-Fi, about \d+ seconds/);assert.match(words,/Over Bluetooth, about (a minute|[1-9] minutes)/);await shot(t,'large');
        await t.click('#twindlg [data-act=sendwifi]');await t.waitForSelector('#twindlg .tw-note');assert.match(await t.textContent('.tw-note'),/could not join/);
        // over Bluetooth, dropped halfway: what arrived whole does not go again
        await t.click('#twindlg [data-act=send]');await say(l,'Sending it to the laptop');await l.waitForFunction(()=>hooks.FILES.mem.has('fsmall'));await shot(l,'laptop-sending');lose();await say(t,'The laptop does not have this presentation');assert.deepEqual(await t.evaluate(()=>hooks.Twin.state.far.lacks),['fbig']);
        air.wifi=true;await t.click('#twindlg [data-act=sendwifi]');await say(t,'Ready');assert.ok(air.laned>18e6);assert.equal(air.lane,null,'the tablet’s own network is gone again');assert.equal(await l.evaluate(async()=>(await hooks.FILES.get('fbig')).size),14e6);const same=p=>p.evaluate(async()=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',await (await hooks.FILES.get('fbig')).arrayBuffer()))].join());assert.equal(await same(l),await same(t));
      },
      // ---- a model: the camera goes across, not the picture
      async model(){
        const w=await pair({demo:'engineering'}),{t,l,air,at,say}=w;await w.connect();await say(t,'Ready');
        const id=await t.evaluate(()=>hooks.deck.scenes.find(s=>s.c.bom||s.template==='bom')?.id);await t.evaluate(id=>{document.querySelector('#twindlg').close();hooks.present(id)},id);await at(l,id);const ready=p=>p.waitForFunction(()=>document.querySelector('#pbox iframe.step-view')?.stepViewer?.mirrored,null,{timeout:40000});await Promise.all([ready(t),ready(l)]);await wait(1200);
        const cam=p=>p.evaluate(()=>JSON.stringify(document.querySelector('#pbox iframe.step-view').stepViewer.mirrored())),turn=async p=>{const b=await p.locator('#pbox iframe.step-view').boundingBox();await p.mouse.move(b.x+b.width*.5,b.y+b.height*.5);await p.mouse.down();await p.mouse.move(b.x+b.width*.7,b.y+b.height*.6,{steps:8});await p.mouse.up();await wait(900)};
        const was=await cam(t);air.log.length=0;await turn(t);assert.notEqual(await cam(t),was);assert.equal(await cam(l),await cam(t));const cams=air.log.filter(x=>x[1].includes('"cam"'));assert.ok(cams.length&&Math.max(...cams.map(x=>x[2]))<600,'small: '+Math.max(...cams.map(x=>x[2])));await shot(t,'model');await shot(l,'laptop-model');const mid=await cam(l);await turn(l);assert.notEqual(await cam(l),mid);assert.equal(await cam(t),await cam(l));
      },
      // ---- a phone in place of the tablet: everything fits
      async phone(){
        const w=await pair({tabletSize:{width:390,height:844}}),{t,l,at,say}=w;await t.evaluate(()=>hooks.Twin.open());await t.waitForSelector('#twindlg[open]');await wait(300);await shot(t,'phone-wait');assert.ok(await t.evaluate(()=>{const r=document.querySelector('#twindlg').getBoundingClientRect();return r.left>=0&&r.right<=390&&r.bottom<=844}));
        await l.evaluate(()=>hooks.Twin.open());await l.click('.dev');await say(t,'Ready');await t.click('#twindlg [data-act=start]');await l.waitForFunction(()=>hooks.PR.on);await shot(t,'phone');assert.equal(await t.evaluate(()=>document.documentElement.scrollWidth),390);assert.ok(!await t.evaluate(()=>hooks.PR.panel));
      }
    };
    const only=process.env.PART?.split(',');let bad=0;const list=Object.entries(parts).filter(([k])=>!only||only.includes(k));const run=async()=>{for(let x;x=list.shift();)await x[1]().then(()=>console.log(x[0],'ok'),e=>{bad++;console.error(x[0],e);if(process.env.LOG)console.error(airs.map(a=>a.log.length+' '+a.log.filter(x=>!/beat|here/.test(x[1])).slice(-(process.env.LOG|0||14)).map(x=>x.join(' ')).join('\n')).join('\n---\n'))});};await Promise.all([run(),run(),run()]);
    assert.deepEqual(errors,[]);assert.equal(bad,0);console.log('twin ok');
  }finally{await browser.close()}
})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)});
