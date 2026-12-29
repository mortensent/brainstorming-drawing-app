// The Bluetooth test page: the tablet's and the laptop's copy joined by a pretend radio. The pages talk to the same
// functions as in the apps, so everything but the radio itself is the real thing.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const HTML=fs.readFileSync('app/link/index.html','utf8').replace(/\}\)\(\);\s*<\/script>\s*<\/body>/,()=>'window.hooks={link,get S(){return S},get drops(){return drops},get rows(){return rows},report,strokes};})();</script></body>');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const errors=[];
    /* one tablet, one laptop and the air between them */
    async function pair({allowed=true,on=true,paired=true,lag=3}={}){
      const air={allowed,on,open:false,n:0,up:false,paired,lag,silent:false,asked:0},pages={};
      const make=async(role,size)=>{
        const ctx=await browser.newContext({viewport:size,hasTouch:role==='tablet'});ctx.setDefaultTimeout(8000);ctx.on('page',p=>p.on('pageerror',e=>{errors.push(role+': '+e.message);console.error(role,e)}));
        await ctx.route('**/*',r=>{const u=new URL(r.request().url());return u.origin==='https://app.test'&&u.pathname==='/link/'?r.fulfill({contentType:'text/html',body:HTML}):r.abort()});
        const p=pages[role]=await ctx.newPage();await p.exposeFunction('air',(what,arg)=>acts[role][what](arg));
        await p.addInitScript(role=>{
          const fns={};window.hear=(k,m)=>fns[k]?.(m);const call=what=>arg=>window.air(what,arg);
          if(role==='tablet')window.Capacitor={isNativePlatform:()=>true,Plugins:{AppUpdates:{installed:async()=>({version:'1.47'})},BluetoothLink:{addListener:(k,f)=>{fns[k]=f},state:call('state'),allow:call('allow'),turnOn:call('turnOn'),showToOthers:call('visible'),settings:call('settings'),open:async()=>{const e=await window.air('open');if(e)throw Object.assign(Error(e),{code:e})},send:async a=>{if(!await window.air('send',a.text))throw Error('lost')},drop:call('drop'),close:call('close')}}};
          else window.desktop={updates:{installed:async()=>({version:'1.47.0'})},tablet:{on:f=>{fns.tablet=f},list:call('list'),connect:call('connect'),send:call('send'),close:call('close'),settings:call('settings')}};
        },role);return p;
      };
      const tell=(role,k,m)=>pages[role].evaluate(([k,m])=>window.hear?.(k,m),[k,m]).catch(()=>{});
      const lose=()=>{if(!air.up)return;air.up=false;const n=air.n;tell('tablet','link',{what:'lost',n});tell('laptop','tablet',{what:'lost',n:air.run,code:10054})};
      const state=()=>({supported:true,allowed:air.allowed,on:air.on,open:air.open,name:'Galaxy Tab'});
      const acts={
        tablet:{state,allow:()=>{air.asked++;air.allowed=true;return state()},turnOn:()=>{air.on=true;return state()},visible:()=>{air.paired=true},settings:()=>{},open:()=>{lose();if(!air.on)return 'OFF';air.open=true},close:()=>{lose();air.open=false},drop:lose,
          send:async text=>{if(!air.up)return false;if(!air.silent){await wait(air.lag);tell('laptop','tablet',{what:'line',n:air.run,text})}return true}},
        laptop:{list:()=>({on:true,devices:[{address:'AABBCCDDEEFF',name:'Headphones',kind:4,connected:true},...(air.paired?[{address:'001122334455',name:'Galaxy Tab',kind:1,connected:false}]:[])]}),settings:()=>{},close:()=>{lose()},
          connect:address=>{assert.equal(address,'001122334455');const run=air.run=(air.run||0)+1;(async()=>{await wait(air.wait??0);if(run!==air.run)return;if(!air.open||!air.on)return tell('laptop','tablet',{what:'failed',n:run,code:air.on?10049:10060,text:'x'});air.up=true;const n=++air.n;tell('laptop','tablet',{what:'connected',n:run});tell('tablet','link',{what:'connected',n,name:'WORK-LAPTOP'})})();return run},
          send:async text=>{if(!air.up)return false;if(!air.silent){await wait(air.lag);tell('tablet','line',{n:air.n,text})}return true}}
      };
      const off=()=>{air.on=false;air.open=false;lose();tell('tablet','link',{what:'stopped',n:0})};
      await Promise.all([make('tablet',{width:1200,height:800}),make('laptop',{width:1440,height:860})]);return{air,lose,off,...pages};
    }
    const says=(p,t)=>p.waitForFunction(t=>document.querySelector('#state').textContent===t,t),slide=(p,i)=>p.waitForFunction(i=>hooks.S.i===i&&document.querySelector('#slides svg:last-child').getAttribute('aria-label').startsWith('Slide '+(i+1)),i),url='https://app.test/link/';
    const shot=async(p,n)=>{if(process.env.SHOTS){await p.waitForTimeout(500);await p.screenshot({path:process.env.SHOTS+'/link-'+n+'.png'})}};

    const parts={
      // ---- from nothing: permission, Bluetooth off, pairing, the wrong device is not chosen for them
      async setup(){
        const {air,tablet:t,laptop:l}=await pair({allowed:false,on:false,paired:false});await t.goto(url);await says(t,'Permission needed');await t.click('text=Allow >> nth=-1');await says(t,'Bluetooth is off');await t.click('text=Turn on Bluetooth');await says(t,'Waiting for the laptop');assert.equal(air.asked,1);await shot(t,'waiting');
        await l.goto(url);await says(l,'Not connected');assert.equal(await l.locator('.dev').count(),1);await t.click('[data-act=visible]');await l.click('[data-act=search]');await l.click('.dev:has-text("Galaxy Tab")');await says(l,'Connected to Galaxy Tab');await says(t,'Connected to WORK-LAPTOP');
        // it is remembered: a reload connects by itself, and takes over where the other one is
        await t.click('#next');await slide(l,1);await l.reload();await says(l,'Connected to Galaxy Tab');await slide(l,1);
        await l.click('text=Use another tablet');await says(l,'Not connected');await says(t,'Waiting for the laptop');
      },
      // ---- driving, both ways, and carrying on alone while the connection is away
      async drive(){
        const {air,lose,off,tablet:t,laptop:l}=await pair();await l.addInitScript(()=>localStorage.setItem('bluetooth-test',JSON.stringify({device:{address:'001122334455',name:'Galaxy Tab'}})));
        await l.goto(url);await l.waitForFunction(()=>/not open on it/.test(document.querySelector('#join').textContent));await t.goto(url);await says(l,'Connected to Galaxy Tab');
        await t.click('#next');await slide(l,1);await t.locator('#load input').fill('14');await l.waitForFunction(()=>hooks.S.v===14&&document.querySelector('#slides').textContent.includes('165 °C'));await shot(t,'tablet');await shot(l,'laptop');
        await l.keyboard.press('ArrowRight');await slide(t,2);const b=await t.locator('#stage').boundingBox();
        await t.evaluate(b=>{const s=document.querySelector('#stage'),f=(type,k)=>s.dispatchEvent(new PointerEvent(type,{pointerId:9,pointerType:'pen',bubbles:true,cancelable:true,clientX:b.x+b.width*k,clientY:b.y+b.height/2,pressure:.5}));f('pointerdown',.2);f('pointermove',.3);f('pointermove',.4);setTimeout(()=>{f('pointermove',.5);f('pointerup',.5)},60)},b);
        await l.waitForFunction(()=>{const s=[...hooks.strokes.values()][0];return s?.end&&s.pts.length===4&&Math.abs(s.pts[3][0]-.5)<.01});
        // out of range: the laptop goes on by itself, and the tablet follows when it is back
        off();await says(l,'Reconnecting');await says(t,'Bluetooth is off');await shot(l,'lost');await l.keyboard.press('ArrowRight');await slide(l,3);assert.equal(await t.evaluate(()=>hooks.S.i),2);air.on=true;await says(t,'Connected to WORK-LAPTOP');await slide(t,3);
        const d=await l.evaluate(()=>hooks.drops);assert.equal(d.length,1);assert.ok(d[0].back>0&&d[0].back<9000);await l.waitForFunction(()=>/Back in/.test(document.querySelector('#drops ol').textContent));
        // the tablet moved last, so it is the laptop that follows this time
        air.wait=1500;lose();await says(t,'Waiting for the laptop');await t.click('#back');await slide(t,2);await slide(l,2);await says(l,'Connected to Galaxy Tab');
        // a connection that has gone quiet without saying so is noticed and made again
        air.wait=0;air.silent=true;await says(l,'Reconnecting').catch(()=>says(l,'Connecting to Galaxy Tab'));air.silent=false;await says(l,'Connected to Galaxy Tab');await t.click('#back');await slide(l,1);
      },
      // ---- the measurements, started from the laptop, end up on both
      async measure(){
        const {tablet:t,laptop:l}=await pair({lag:12});await t.goto(url);await l.goto(url);await l.click('.dev:has-text("Galaxy Tab")');await says(t,'Connected to WORK-LAPTOP');await l.click('#run');await t.waitForFunction(()=>/Pressing Next/.test(document.querySelector('#run').textContent));assert.ok(await t.locator('#run').isDisabled());
        for(const p of [t,l])await p.waitForFunction(()=>hooks.rows?.length===5&&!document.querySelector('#copy').hidden,null,{timeout:70000});const [a,b]=await Promise.all([t,l].map(p=>p.evaluate(()=>hooks.rows)));assert.deepEqual(a,b);
        assert.deepEqual(a.map(r=>r.k),['tap','pen','wake','down','up']);const tap=parseInt(a[0].value);assert.ok(tap>=10&&tap<90,'half of there and back: '+tap);assert.equal(a[0].g,'good');assert.ok(a.slice(3).every(r=>/^\d+ kB\/s$/.test(r.value)));
        const text=await t.evaluate(()=>hooks.report());assert.match(text,/Changing slide: \d+ ms/);assert.match(text,/Laptop: 1\.47\.0, /);assert.match(text,/No dropped connections/);await shot(t,'results');await t.setViewportSize({width:390,height:844});assert.equal(await t.evaluate(()=>document.documentElement.scrollWidth),390);assert.ok(await t.evaluate(()=>{const b=q=>document.querySelector(q).getBoundingClientRect();return b('#stage').height>180&&b('#stage').bottom<b('#drive').top&&b('#drive').bottom<b('aside').top}),'the slide, its buttons and the cards follow each other on a phone');await shot(t,'phone');
      },
      // ---- losing the connection halfway keeps what was measured
      async cut(){
        const {off,tablet:t,laptop:l}=await pair();await t.goto(url);await l.goto(url);await l.click('.dev:has-text("Galaxy Tab")');await says(t,'Connected to WORK-LAPTOP');await t.click('#run');await t.waitForFunction(()=>hooks.rows?.length===1);off();
        for(const p of [t,l])await p.waitForFunction(()=>/lost before the end/.test(document.querySelector('#results').textContent),null,{timeout:9000});
      },
      // ---- in a browser there is no Bluetooth to test
      async browser(){const p=await browser.newPage();await p.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',body:HTML}):r.abort());await p.goto(url);await says(p,'Not connected');assert.match(await p.textContent('#join'),/Open this in the apps/);await p.close()}
    };
    const only=process.env.PART;let bad=0;await Promise.all(Object.entries(parts).filter(([k])=>!only||k===only).map(([k,f])=>f().then(()=>console.log(k,'ok'),e=>{bad++;console.error(k,e)})));
    assert.deepEqual(errors,[]);assert.equal(bad,0);console.log('link ok');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
