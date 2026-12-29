// The list of slides beside the editor: add, delete and reorder, with side quests kept whole.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const sq=fs.readFileSync('app/sidequest/index.html','utf8').replace(/\}\)\(\);\s*<\/script>\s*<\/body>/,'window.hooks={st,render,analyse,normalize,blankScene,syncStubs,moveSlide,moveQuestSlide,autoLayout,undo,deleteScene,questsFrom,get deck(){return deck},set deck(d){deck=d}};})();</script></body>');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const open=async o=>{const ctx=await browser.newContext(o);ctx.setDefaultTimeout(6000);ctx.on('page',p=>p.on('pageerror',e=>{errors.push(e.message);console.error(e)}));
      await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!=='https://app.test')return r.abort();if(u.pathname==='/sidequest/')return r.fulfill({contentType:'text/html',body:sq});return r.fulfill({path:'app'+(u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname)}).catch(()=>r.fulfill({status:404,body:''}))});
      const p=await ctx.newPage();await p.goto('https://app.test/sidequest/?demo=decisions&slide=1');await p.waitForSelector('#edbox .dbox');return p},errors=[];
    const shot=async(p,n)=>{if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/as-'+n+'.png'})};
    // a b c d e f; b has a side quest (q1 q2); c has a detail path (x) that replaces d
    const setup=p=>p.evaluate(()=>{const H=hooks,mk=(id,next,det=[])=>{const s=H.blankScene('bullets',{title:'Slide '+id.toUpperCase(),body:'One\nTwo'});s.id=id;s.next=next;s.detours=det;return s};
      const d=structuredClone(H.deck);d.start='a';d.scenes=[mk('a','b'),mk('b','c',[{id:'d1',to:'q1',label:'Extra',anchor:null,kind:'stub'}]),mk('c','d',[{id:'d2',to:'x',label:'In depth',anchor:null,kind:'alt'}]),mk('d','e'),mk('e','f'),mk('f',null),mk('q1','q2'),mk('q2','c'),mk('x','e')];
      H.deck=H.normalize(d);H.autoLayout();H.st.view='scene';H.st.sel='a';H.st.edSel=null;H.render()});
    const look=p=>p.evaluate(()=>{const a=hooks.analyse();return {main:a.T.map(s=>s.id).join(''),stray:hooks.deck.scenes.filter(s=>!a.tIdx.has(s.id)&&!a.quest.has(s.id)).length,issues:[...a.issues.values()].flat(),quests:Object.fromEntries([...a.quest].filter(([,q])=>q.step===0).map(([id,q])=>[id,[q.from.id,q.kind,q.skipped.map(s=>s.id).join(''),q.rejoin?.id||'end'].join(' ')]))}});
    const ok=async(p,main,quests)=>{const l=await look(p);assert.deepEqual(l.issues,[]);assert.equal(l.stray,0);assert.equal(l.main,main);if(quests)assert.deepEqual(l.quests,quests)};
    const p=await open({viewport:{width:1366,height:900}}),row=(id,q=p)=>q.locator(`#outline [data-go="${id}"]`),mv=(id,at)=>p.evaluate(([a,b])=>hooks.moveSlide(a,b),[id,at]);
    await setup(p);await ok(p,'abcdef',{q1:'b stub  c',x:'c alt d e'});
    // moving rules
    await mv('b',0);await ok(p,'bacdef',{q1:'b stub  a',x:'c alt d e'});
    await setup(p);await mv('b',6);await ok(p,'acdefb',{q1:'b stub  end',x:'c alt d e'});
    await setup(p);await mv('c',6);await ok(p,'abefcd',{q1:'b stub  e',x:'c alt d end'});await mv('a',6);await ok(p,'befcda',{q1:'b stub  e',x:'c alt d a'});
    await setup(p);await mv('c',0);await ok(p,'cdabef',{q1:'b stub  e',x:'c alt d a'});
    await setup(p);await mv('e',1);await ok(p,'aebcdf',{q1:'b stub  c',x:'c alt d f'});
    await setup(p);await mv('f',3);await ok(p,'abcfde',{q1:'b stub  c',x:'c alt fd e'});await mv('f',5);await ok(p,'abcdfe',{q1:'b stub  c',x:'c alt df e'});await mv('f',6);await ok(p,'abcdef',{q1:'b stub  c',x:'c alt d e'});
    await setup(p);await mv('d',0);await ok(p,'dabcef',{q1:'b stub  c',x:'c stub  e'});assert.match(await p.locator('#toast').innerText(),/ordinary side quest/);
    await p.locator('#toast button').first().click();await ok(p,'abcdef',{q1:'b stub  c',x:'c alt d e'});
    // random talks and random moves: nothing is lost, nothing loops
    const bad=await p.evaluate(()=>{const H=hooks;let seed=7;const R=n=>(seed=(seed*1103515245+12345)&0x7fffffff)%n;
      for(let t=0;t<150;t++){const n=3+R(7),S=[],mk=(id,next)=>{const s=H.blankScene(R(9)?'bullets':'questions',{title:id});s.id=id;s.next=next;S.push(s);return s};
        for(let i=0;i<n;i++)mk('m'+i,i<n-1?'m'+(i+1):null);
        for(let i=0;i<n;i++)for(let k=R(3);k--;){const len=1+R(3),alt=i<n-2&&R(2),back=alt?i+2+R(n-i-2):i+1,id=`q${i}_${k}_`;for(let j=0;j<len;j++)mk(id+j,j<len-1?id+(j+1):back<n?'m'+back:null).template='bullets';S[i].detours.push({id:id+'d',to:id+0,label:id,anchor:null,kind:alt?'alt':'stub'})}
        const d=structuredClone(H.deck);delete d.demo;d.start='m0';d.scenes=S;H.deck=H.normalize(d);H.syncStubs();H.autoLayout();H.st.view='map';
        for(let m=0;m<8;m++){const a=H.analyse(),before=JSON.stringify(H.deck),was=[...a.quest].filter(([,q])=>q.step===0&&q.kind==='alt').map(([id,q])=>[id,q.from.id,q.skipped.map(s=>s.id).join()]),i=R(n),at=R(n+1),id=a.T[i].id,label=`talk ${t}, ${id} to ${at}: ${before.length}`;
          const moved=H.moveSlide(id,at),b=H.analyse();if(b.T.length!==n)return label+' lost main slides';if(b.issues.size)return label+' '+[...b.issues.values()][0];
          if(H.deck.scenes.some(s=>!b.tIdx.has(s.id)&&!b.quest.has(s.id)))return label+' stray';
          if(moved)for(const[q,from,skip]of was){const x=b.quest.get(q);if(x.from.id!==from)return label+' changed its start';if(from===id&&x.skipped.map(s=>s.id).join()!==skip)return label+' lost what it replaces'}
          const xs=H.deck.scenes;if(xs.some((s,i)=>xs.slice(i+1).some(o=>Math.abs(s.x-o.x)<100&&Math.abs(s.y-o.y)<80)))return label+' cards overlap';
          if(moved&&m%3===0){H.undo();if(JSON.stringify(H.deck)!==before)return label+' undo differs'}
          if(m===6){const g=b.T[R(n)].id;H.deleteScene(g);const c=H.analyse();if(H.deck.scenes.some(s=>!c.tIdx.has(s.id)&&!c.quest.has(s.id)))return label+' deleting left a stray';if(c.issues.size)return label+' deleting: '+[...c.issues.values()][0];H.undo()}}}
      return ''});
    assert.equal(bad,'');
    // slides chosen by a dropdown keep their place after the slide that chooses
    await setup(p);await p.evaluate(()=>{const H=hooks,s=H.deck.scenes.find(s=>s.id==='e'),n=H.blankScene('bullets',{title:'Y'});n.id='y';n.next='f';H.deck.scenes.push(n);s.template='diagram';s.c.diagram={boxes:[{id:'pick',label:'Pick',color:'blue',shape:'rounded',x:200,y:300,w:300,h:140}],links:[],logic:{id:'g9',title:'G',scenarios:[],nodes:[{id:'pick',name:'Pick',logic:{op:'choice',options:[{id:'o1',text:'One'},{id:'o2',text:'Two'}],value:'o1'}}],links:[]}};s.route={graph:'g9',node:'pick',to:{o1:'y',o2:'f'}};H.render()});
    await mv('e',1);let l=await look(p);assert.equal(l.main.replace('f',''),'aebcd');assert.deepEqual(l.issues,[]);assert.equal(l.stray,0);assert.equal(l.quests.y.split(' ')[0],'e');
    // dragging with a mouse
    await setup(p);const c=async loc=>{const b=await loc.boundingBox();return[b.x+b.width/2,b.y+b.height/2,b]};
    const drag=async(id,to,edge,name)=>{const[x,y]=await c(row(id));await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x,y+12,{steps:3});const b=await row(to).boundingBox();await p.mouse.move(x,edge==='top'?b.y+6:b.y+b.height-4,{steps:6});if(name){await p.waitForTimeout(80);await shot(p,name)}await p.mouse.up()};
    await drag('b','a','top','drag');await ok(p,'bacdef');assert.equal(await p.evaluate(()=>hooks.st.sel),'b');
    await drag('q1','q2','bottom');await ok(p,'bacdef',{q2:'b stub  a',x:'c alt d e'});
    const[x,y]=await c(row('a'));await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x,y-150,{steps:5});await p.keyboard.press('Escape');await p.mouse.up();await ok(p,'bacdef');
    assert.equal(await p.locator('.drag-tag,.drop-line').count(),0);
    await p.waitForTimeout(300);// the keyboard and the right-click menu
    await row('a').click();await p.keyboard.press('Alt+ArrowUp');await ok(p,'abcdef');
    await row('a').click({button:'right'});assert.equal(await p.locator('#menu .mi',{hasText:'Move up'}).count(),0);await shot(p,'menu');await p.locator('#menu .mi',{hasText:'Move down'}).click();await ok(p,'bacdef');
    // adding: the button stays in view however long the list is
    const add=p.locator('.strip-add');assert.ok((await add.boundingBox()).y+30<900);await row('a').click();await add.click();l=await look(p);assert.equal(l.main.length>6,true);assert.ok(l.main.startsWith('ba'));assert.equal(await p.locator('#outline .oli.sel .t').innerText(),'New slide');
    // deleting: at once for a plain slide, with a choice when a side quest leaves from it
    await p.locator('#outline .oli.sel').hover();await p.locator('#outline .oli.sel .bin').click();await ok(p,'bacdef');await shot(p,'strip');
    await setup(p);await row('b').hover();await row('b').locator('.bin').click();await shot(p,'bin');await p.locator('#menu .mi',{hasText:'Keep its side quest'}).click();await ok(p,'acdef',{q1:'a stub  c',x:'c alt d e'});
    await row('c').click();await p.keyboard.press('Delete');await p.locator('#menu .mi',{hasText:'too'}).click();await ok(p,'adef',{q1:'a stub  d'});
    // a wider list: deeper indents, then detail paths beside the slides they replace
    await p.setViewportSize({width:1366,height:2200});await setup(p);await p.waitForTimeout(150);const size=p.locator('#stripsize'),wide=async dx=>{const[x,y]=await c(size);await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+dx,y,{steps:6});await p.mouse.up();await p.waitForTimeout(80)},box=id=>row(id).boundingBox(),stage=()=>p.locator('#edbox').boundingBox();
    const left=()=>p.locator('#left').boundingBox(),ind=async()=>(await row('q1').locator('.th').boundingBox()).x-(await row('b').locator('.th').boundingBox()).x,i0=await ind(),s0=await stage();
    assert.equal((await left()).width,172);assert.equal(await p.locator('.fork').count(),0);
    await wide(120);assert.ok(await ind()>i0+15);assert.equal(await p.locator('.fork').count(),0);assert.ok((await stage()).width<s0.width);await shot(p,'mid');
    await wide(150);assert.equal(await p.locator('.fork').count(),1);let D=await box('d'),X=await box('x');assert.ok(X.x>=D.x+D.width-1&&Math.abs(X.y-D.y)<4,'side by side');for(const id of ['a','e'])assert.ok((await row(id).locator('.th').boundingBox()).width>(await left()).width-30,'ordinary slides fill the width');assert.ok((await stage()).x>=(await left()).x+(await left()).width);await shot(p,'wide');
    await drag('f','d','top','wide-drag');await ok(p,'abcfde',{q1:'b stub  c',x:'c alt fd e'});assert.equal(await p.locator('.fmain .oli').count(),2);
    await drag('f','a','top');await ok(p,'fabcde',{q1:'b stub  c',x:'c alt d e'});
    // one slide against three: the lone one is larger and no large gap is left beside them
    await p.evaluate(()=>{const H=hooks,x=H.deck.scenes.find(s=>s.id==='x');for(const id of ['x2','x3']){const n=H.blankScene('bullets',{title:'Slide '+id});n.id=id;n.next=id==='x2'?'x3':x.next;H.deck.scenes.push(n)}x.next='x2';H.render()});
    assert.ok((await box('d')).width>(await box('x')).width*1.4);assert.match(await p.locator('.fmain .fnote').innerText(),/3 slides instead of slide 5/);
    const F=await p.locator('.fork').boundingBox(),N=await p.locator('.fnote').boundingBox();assert.ok(F.y+F.height-N.y-N.height<F.height*.18,'gap');await row('x').scrollIntoViewIfNeeded();await shot(p,'uneven');
    await wide(2000);assert.ok((await left()).width<=683);await wide(-2000);assert.equal((await left()).width,150);await shot(p,'narrow');
    await size.focus();await p.keyboard.press('ArrowRight');assert.equal((await left()).width,170);await wide(250);await p.reload();await p.waitForFunction(()=>window.hooks?.deck);await setup(p);assert.ok(Math.abs((await left()).width-420)<=1,'remembered');
    await size.dblclick();assert.equal((await left()).width,172);
    // a tablet: the grip drags, a swipe on the picture does not
    const t=await open({viewport:{width:1200,height:800},hasTouch:true,isMobile:true});await setup(t);const cdp=await t.context().newCDPSession(t),touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
    const swipe=async(loc,dy)=>{const b=await loc.boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2;await touch('touchStart',x,y);for(let i=1;i<=8;i++){await touch('touchMove',x,y+dy*i/8);await t.waitForTimeout(16)}await touch('touchEnd')};
    await swipe(row('b',t).locator('.th'),-60);await ok(t,'abcdef');await t.evaluate(()=>{document.querySelector('#outline').scrollTop=0});await t.waitForTimeout(300);
    await row('a',t).tap();await shot(t,'tablet');const by=(await row('b',t).boundingBox()).y,ay=(await row('a',t).locator('.grip').boundingBox()).y;await swipe(row('a',t).locator('.grip'),by-ay+190);l=await look(t);assert.notEqual(l.main[0],'a');assert.deepEqual(l.issues,[]);
    // the map: the two ＋ buttons on a slide stay small, whatever slides of other kinds call their parts
    const m=await open({viewport:{width:1366,height:900}});await setup(m);await m.evaluate(()=>{hooks.st.view='map';hooks.render()});await m.locator('.mcard[data-card="b"]').hover();
    for(const k of ['nx','sq']){const b=await m.locator(`.mcard[data-card="b"]>.cadd.${k}`).boundingBox();assert.ok(b&&b.width<=40&&b.height<=40,k+' '+JSON.stringify(b))}
    assert.deepEqual(errors,[]);console.log('PASS adding, deleting and reordering slides beside the editor');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
