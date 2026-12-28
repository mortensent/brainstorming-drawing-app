// Map backdrops: every style draws, board traces never cross, and movement stays cheap and stops when it should.
const assert=require('node:assert/strict'),fs=require('fs');
const {chromium}=require('playwright');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const html=fs.readFileSync('app/sidequest/index.html','utf8'),at=html.lastIndexOf('})();');
    const body=html.slice(0,at)+';window.__b={BGS,DEMOS,demoDeck,normalize,MO,st,renderMap,setDeck:d=>{deck=d;A=null},get deck(){return deck},get art(){return backdropArt()},motionHost,paintMotion};'+html.slice(at);
    const ctx=await browser.newContext({viewport:{width:1280,height:800}}),errors=[];ctx.setDefaultTimeout(8000);
    ctx.on('page',p=>p.on('pageerror',e=>{errors.push(e.message);console.error(e)}));
    await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!=='https://app.test')return r.abort();
      return u.pathname==='/sidequest/'?r.fulfill({contentType:'text/html',body}):r.fulfill({path:'app'+(u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname)}).catch(()=>r.fulfill({status:404,body:''}))});
    const p=await ctx.newPage();await p.goto('https://app.test/sidequest/?demo=intro');await p.waitForSelector('[data-card]');
    // every style, on the intro deck
    const looks=await p.evaluate(()=>__b.BGS.map(([v])=>{
      __b.deck.mapbg=v;const t=performance.now();__b.renderMap();const ms=performance.now()-t;if(v==='off')return{v,ms,off:!document.querySelector('#mbg .mapbg')};
      const fx=__b.art.fx,h=__b.motionHost();let n=0,cost=0,ink=0;
      if(fx){const c=__b.art,k=Math.min(h.w/c.w,h.h/c.h),cam={k,x:-c.b.x0*k,y:-c.b.y0*k};const q=performance.now();for(;n<20;n++){__b.MO.t+=.7;__b.paintMotion(h,cam)}cost=(performance.now()-q)/n;const cv=document.querySelector('#mbg .mfx'),d=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data;for(let i=3;i<d.length;i+=4)if(d[i]>20)ink++}
      return{v,ms,cost,ink,fx:!!fx,shown:!!document.querySelector('#mbg .bg-'+v)}}));
    console.log(looks.map(l=>`${l.v} ${l.ms.toFixed(0)}ms${l.fx?' + '+l.cost.toFixed(1):''}`).join(', '));
    for(const l of looks){if(l.v==='off'){assert.ok(l.off);continue}assert.ok(l.shown,l.v);assert.ok(l.ms<2500,l.v+' slow to draw');if(l.fx){assert.ok(l.ink>15,l.v+' has nothing moving');assert.ok(l.cost<16,l.v+' costs '+l.cost)}}
    assert.ok(looks.length>=20);assert.equal(await p.locator('#mbg').count(),1);
    // no two nets on the board touch, in any example
    const nets=await p.evaluate(()=>__b.DEMOS.map(m=>{
      __b.setDeck(__b.normalize(__b.demoDeck(m.key)));__b.deck.mapbg='circuit';__b.renderMap();const s=[];__b.art.nets.forEach((q,n)=>q.forEach((v,i)=>i&&s.push([n,q[i-1],v])));
      const o=(a,b,c)=>Math.sign(((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])).toFixed(3)),on=(a,b,c)=>o(a,b,c)===0&&c[0]>=Math.min(a[0],b[0])-.01&&c[0]<=Math.max(a[0],b[0])+.01&&c[1]>=Math.min(a[1],b[1])-.01&&c[1]<=Math.max(a[1],b[1])+.01;let bad=0;
      for(let i=0;i<s.length;i++)for(let j=i+1;j<s.length;j++){if(s[i][0]===s[j][0])continue;const[,a,b]=s[i],[,c,d]=s[j];if(o(a,b,c)*o(a,b,d)<0&&o(c,d,a)*o(c,d,b)<0||on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b))bad++}
      return{k:m.key,nets:__b.art.nets.length,bad}}));
    console.log(nets.map(n=>`${n.k}: ${n.nets} nets, ${n.bad} crossings`).join('\n'));for(const n of nets){assert.ok(n.nets>10,n.k);assert.equal(n.bad,0,n.k)}
    // movement: runs, at 30 a second at most; rests off the map; the switch and reduced motion hold it still
    await p.goto('https://app.test/sidequest/?demo=intro');await p.waitForSelector('[data-card]');
    const frames=async ms=>p.evaluate(ms=>new Promise(r=>{const a=__b.MO.frames;setTimeout(()=>r(__b.MO.frames-a),ms)}),ms);
    const reset=()=>p.evaluate(()=>{__b.MO.lazy=__b.MO.slow=__b.MO.n=0});
    await p.evaluate(()=>{__b.deck.mapbg='koi';__b.renderMap()});await reset();let n=await frames(1000);assert.ok(n>4&&n<=34,'frames '+n);
    await p.locator('[data-card] .thumb').first().dblclick();await p.waitForSelector('#edbox');await p.waitForTimeout(200);assert.equal(await frames(500),0);
    await p.evaluate(()=>SideQuest.present(SideQuest.deck.start));await p.waitForSelector('#present.on');await p.waitForTimeout(1200);assert.equal(await frames(400),0);
    await p.keyboard.press('g');await p.waitForSelector('.travel');await p.waitForTimeout(1500);await reset();assert.ok(await frames(800)>2,'moves on the presenting map');
    await p.keyboard.press('Escape');await p.waitForSelector('.travel',{state:'detached'});await p.keyboard.press('Escape');
    await p.evaluate(()=>document.querySelector('[data-cmd=view-map],[data-v=map]')?.click());await p.evaluate(()=>{__b.st.view='map';__b.renderMap()});
    await p.goto('https://app.test/sidequest/?demo=intro');await p.waitForSelector('[data-card]');
    await p.click('[data-cmd=menu-file]');await p.locator('#menu .mi').filter({hasText:'Map backdrop'}).click();await p.locator('[data-act=mapbg][data-v=metro]').click();
    await p.locator('[data-deck-motion]').uncheck();assert.equal(await p.evaluate(()=>__b.deck.mapmotion),'off');await p.waitForTimeout(200);assert.equal(await frames(400),0);
    assert.ok(await p.evaluate(()=>{const c=document.querySelector('#mbg .mfx');return c.width>100&&c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(v=>v)}),'still drawn');
    await p.locator('[data-deck-motion]').check();await reset();assert.ok(await frames(500)>2);
    await p.emulateMedia({reducedMotion:'reduce'});await p.waitForTimeout(200);assert.equal(await frames(400),0);await p.emulateMedia({reducedMotion:'no-preference'});
    // an edit moves names at once; the picture follows after a pause
    const key=()=>p.evaluate(()=>document.querySelector('#mbg').dataset.key),k0=await key();
    await p.evaluate(()=>{__b.deck.scenes[0].x-=60;__b.renderMap()});assert.equal(await key(),k0);await p.waitForFunction(k=>document.querySelector('#mbg').dataset.key!==k,k0);
    // a device that cannot keep up: movement slows, then stops
    await reset();await p.evaluate(()=>{const f=()=>{const t=performance.now();while(performance.now()-t<45);window.__q=requestAnimationFrame(f)};f()});await p.waitForFunction(()=>__b.MO.lazy>=2,null,{timeout:30000});await p.waitForTimeout(200);assert.equal(await frames(500),0);
    assert.deepEqual(errors,[]);console.log('backdrops: ok');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
