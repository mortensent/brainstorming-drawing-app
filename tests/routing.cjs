// Connections stay out of boxes, however tightly the boxes are packed.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const hook=(f,names)=>fs.readFileSync(f,'utf8').replace(/\}\)\(\);\s*<\/script>\s*<\/body>/,`window.hooks={${names}};})();</script></body>`);
const pages={'/':hook('app/index.html','mutate,render,fitView,loadDoc,box,routes:()=>[...lastRoutes.values()],cache:()=>routeCache,get doc(){return doc}'),'/sidequest/':hook('app/sidequest/index.html','st,render,mutate,get deck(){return deck}')};
const D=s=>({op:'dice',sides:s});
// Reported 2026-12-22: three dice 15 apart, rolled by one button and summed
const N=[['ac','AC',{op:'slider',min:0,max:30,step:1,value:10},200,-240,130,70],['d1','Dice',D(20),200,-70,130,170],['d2','Dice 2',D(6),220,193,90,100],['d3','Dice 3',D(6),220,308,90,90],['d4','Dice 4',D(6),220,413,90,90],['r','Roll',{op:'button'},70,292,70,70],['s','Total',{op:'add'},426,244,48,48],
  ['g','Ranges',{op:'ranges',bands:[{id:'a',test:'<',limit:10,to:0},{id:'b',test:'≤',limit:18,to:1}],other:2},400,-30,200,155]];
const E=[['r','d1'],['r','d2'],['r','d3'],['r','d4'],['d2','s'],['d3','s'],['d4','s'],['d1','g','value'],['ac','g','limit-a']];
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const errors=[],p=await browser.newPage({viewport:{width:1200,height:1000}});p.on('pageerror',e=>{errors.push(e.message);console.error(e)});
    await p.route('**/*',r=>{const u=new URL(r.request().url());if(pages[u.pathname])return r.fulfill({contentType:'text/html',body:pages[u.pathname]});const f='app'+u.pathname;return fs.existsSync(f)&&fs.statSync(f).isFile()?r.fulfill({path:f}):r.abort()});
    await p.goto('https://app.test/');await p.waitForFunction(()=>window.hooks?.doc);
    const load=(N,E,arrow='end')=>p.evaluate(([N,E,arrow])=>hooks.loadDoc({id:'t'+Math.random(),title:'t',desc:'',tags:[],nodes:N.map(([id,name,logic,x,y,w,h])=>({id,name,...(logic?{logic}:{}),x,y,w,h,color:'blue',shape:'rounded',ports:[],props:[],parent:null})),edges:E.map(([from,to,role],i)=>({id:'e'+i,from,to,arrow,style:'solid',waypoints:[],taps:[],...(role?{logicRole:role}:{})}))}),[N,E,arrow]);
    // Every box a route enters, its own two ends included
    const through=()=>p.evaluate(()=>hooks.routes().flatMap(it=>it.result.paths.flatMap(q=>q.pts.slice(1).flatMap((b,i)=>{const a=q.pts[i];return hooks.doc.nodes.filter(n=>{const r=hooks.box(n);return Math.max(a.x,b.x)>r.x+1&&Math.min(a.x,b.x)<r.x+r.w-1&&Math.max(a.y,b.y)>r.y+1&&Math.min(a.y,b.y)<r.y+r.h-1}).map(n=>it.id+' through '+n.id)}))));
    await load(N,E,'none');await p.waitForTimeout(300);assert.deepEqual(await through(),[]);
    let r=await p.evaluate(()=>Object.fromEntries(hooks.routes().map(i=>[i.id,i.ends.map(e=>e.side).join('-')])));assert.equal(r.e1,'right-left');assert.equal(r.e6.split('-')[0],'right');
    assert.equal(await p.evaluate(()=>hooks.routes().find(i=>i.id==='e7').result.paths[0].pts.length),2,'level with its row, so straight');
    assert.ok(await p.evaluate(()=>hooks.doc.edges.every(e=>e.arrow==='end')),'pen-drawn logic wires get their direction back');
    await p.evaluate(()=>{hooks.mutate(()=>{hooks.doc.edges[0].arrow='none'})});const saved=await p.evaluate(()=>JSON.stringify(hooks.doc));await p.evaluate(d=>hooks.loadDoc(JSON.parse(d)),saved);assert.equal(await p.evaluate(()=>hooks.doc.edges[0].arrow),'none','but can be taken off');
    if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/routing.png'});
    // A drawing saved with the old route through Dice 3 is put right when it opens
    await p.evaluate(()=>{const c=hooks.cache().get('e6');c.sides=['top','bottom'];c.result={paths:[{pts:[{x:265,y:413},{x:265,y:363},{x:450,y:363},{x:450,y:292}],ea:0,eb:1}],dots:[]};hooks.render()});assert.deepEqual(await through(),[]);
    // Random grids with gaps from 6 to 40
    let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
    for(let k=0;k<40;k++){
      const n=[],e=[],g=6+rnd()*34;for(let i=0;i<4;i++)for(let j=0;j<3;j++)if(rnd()<.8)n.push(['n'+i+j,'N',null,Math.round(i*(90+g)),Math.round(j*(60+g)),90,60]);
      for(let i=0;i<7;i++){const a=n[Math.floor(rnd()*n.length)],b=n[Math.floor(rnd()*n.length)];if(a!==b)e.push([a[0],b[0]])}
      await load(n,e);assert.deepEqual(await through(),[],'layout '+k+', gap '+g.toFixed(1));
    }
    // The same diagram on a slide
    await p.goto('https://app.test/sidequest/?demo=chance&slide=1');await p.waitForSelector('#edbox .dbox');
    const hits=await p.evaluate(([N,E])=>{const s=hooks.deck.scenes[0],k=1,bx=N.map(([id,label,logic,x,y,w,h])=>({id,label,color:'blue',shape:'rounded',x:300+x*k,y:300+y*k,w:w*k,h:h*k}));hooks.mutate(()=>{s.c.diagram={boxes:bx,links:E.map(([from,to,role],i)=>({id:'l'+i,from,to,color:'slate',arrow:true,label:'',logicWire:true,...(role?{logicRole:role}:{})})),logic:{id:'m',title:'t',scenarios:[],nodes:N.map(([id,name,logic])=>({id,name,logic})),links:E.map(([from,to,role])=>({from,to,...(role?{role}:{})}))}}});hooks.render();
      return [...document.querySelectorAll('#edbox [data-lid]')].flatMap(g=>{const l=g.querySelector('.dl'),n=l.getTotalLength(),[f,t]=E[+g.dataset.lid.slice(1)],out=new Set;for(let d=0;d<=n;d+=3){const q=l.getPointAtLength(d);for(const b of bx)if(b.id!==f&&b.id!==t&&q.x>b.x+1&&q.x<b.x+b.w-1&&q.y>b.y+1&&q.y<b.y+b.h-1)out.add(f+'→'+t+' through '+b.id)}return [...out]})},[N,E]);
    await p.waitForTimeout(300);if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/routing-slide.png'});assert.deepEqual(hits,[]);
    assert.deepEqual(errors,[]);console.log('PASS connections stay out of boxes in both apps');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
