// Run with the same Chromium configuration as tests/mobile.cjs.
const {cmd,pin,tab}=require('./shell.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {chromium} = require('playwright');
const geometry = vm.runInNewContext(['shared/diagram-strokes','linkboard/diagram-ink','shared/venn','linkboard/smart-geometry'].map(file =>
  fs.readFileSync('src/'+file+'.js','utf8')).join('\n') + '\nSmartGeometry');
const stroke = (...points) => ({color:'#e3404c', points:points.map(([x,y])=>[x,y,2])});
const rect = (x,y,w,h)=>stroke([x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]);
const outline = (kind,x,y,w,h) => stroke(...geometry.outline(kind,{x,y,w,h}));
for(const kind of ['rect','rounded','ellipse','diamond','triangle','hexagon','parallelogram','pill']) {
  const shape=outline(kind,40,80,kind==='pill'?240:140,100);
  assert.equal(geometry.analyse([shape],1).nodes[0].shape,kind);
  assert.ok(geometry.snapped(shape,1));
}
// Handwriting and U-shaped wires are open. They are not shapes.
const turn=(cx,cy,rx,ry,from,to)=>Array.from({length:40},(_,i)=>{const t=(from+(to-from)*i/39)*Math.PI/180;return [cx+rx*Math.cos(t),cy+ry*Math.sin(t)];});
for(const [name,points] of Object.entries({
  C:turn(25,35,22,32,-50,-310), e:[[5,35],[42,32],...turn(25,35,20,30,-10,-320)], 6:[[38,0],[15,20],...turn(22,48,18,20,190,-180)],
  G:[...turn(25,35,22,32,-50,-350),[47,35],[28,35]], wire:[[0,0],[200,0],[200,70],[0,70]]
})) assert.equal(geometry.classify(points,1),undefined,name+' is not a closed shape');
const boxA=rect(60,100,150,100), boxB=outline('ellipse',350,100,140,100);
const sideBox=boxA.points.slice(1).map((p,i)=>stroke(boxA.points[i],p));
assert.equal(geometry.analyse([sideBox[1],sideBox[3],sideBox[0],sideBox[2]],1).nodes[0].shape,'rect');
// Pen mode joins strokes with missed, crossed or overlapping ends. Three sides stay open.
const side=(a,b)=>Array.from({length:12},(_,i)=>[a[0]+(b[0]-a[0])*i/11,a[1]+(b[1]-a[1])*i/11]);
const sides=[side([0,8],[150,-4]),side([143,96],[4,104]),side([-6,-8],[2,92]),side([158,6],[149,112])];
const kindOf=strokes=>{const hit=geometry.closeShape(strokes,1); return hit && geometry.classify(hit.path,1,24)?.shape;};
assert.equal(kindOf(sides),'rect');
assert.equal(kindOf(sides.slice(0,3)),null);
assert.equal(kindOf([turn(60,60,50,50,80,280),turn(60,60,50,50,-100,110)]),'ellipse','two overlapping arcs');
assert.equal(kindOf([[...side([0,0],[0,100]),...side([0,100],[150,100]),...side([150,100],[150,0])],side([150,-6],[8,4])]),'rect','three sides and a lid');
assert.equal(kindOf([side([60,0],[0,100]),side([62,4],[120,100]),side([0,104],[118,98])]),'triangle');
const wire=stroke([211,150],[348,150]);
const arrow=stroke([331,141],[348,150],[331,160]);
const reverse=stroke([228,141],[211,150],[228,160]);
for(const [heads,direction] of [[[],'none'],[[arrow],'end'],[[reverse],'start'],[[arrow,reverse],'both']]) {
  const result=geometry.analyse([boxA,boxB,wire,...heads],1);
  assert.equal(result.links.length,1);
  assert.equal(result.links[0].arrow,direction);
}
const oneStroke=stroke([212,150],[348,150],[331,140],[348,150],[331,160]);
assert.equal(geometry.analyse([boxA,boxB,oneStroke],1).links[0].arrow,'end');
const bus=[boxA,boxB,stroke([10,300],[520,300]),stroke([135,201],[135,299]),stroke([420,301],[420,201])];
assert.equal(geometry.analyse(bus,1).links[0].targets.length,2);
const diagram=[
  stroke([93,147],[100,133],[109,147]),boxA,boxB,rect(20,20,510,220),
  stroke([55,62],[68,50],[79,62]),wire,arrow,stroke([274,131],[278,121],[284,131])
];
const proposal=geometry.analyse(diagram,1);
assert.equal(proposal.nodes.length,3);
assert.equal(proposal.nodes.find(n=>n.shape==='rect' && n.parent).text[0],diagram[0]);
assert.equal(proposal.nodes.find(n=>!n.parent).text[0],diagram[4]);
assert.equal(proposal.links[0].text[0],diagram[7]);
// Real pen wires: wobble, stop short, run into a box, bend, or carry a loose head.
const wobble=(a,b,n=14,amp=2.5)=>Array.from({length:n+1},(_,i)=>{
  const t=i/n; return [a[0]+(b[0]-a[0])*t+Math.sin(i*1.7)*amp,a[1]+(b[1]-a[1])*t+Math.cos(i*2.3)*amp];
});
const sketched=[
  ['wobbly, stops 30 short',[stroke(...wobble([240,152],[322,148]))],'none'],
  ['runs 35 into each box',[stroke(...wobble([175,150],[385,152]))],'none'],
  ['head with a gap',[stroke(...wobble([214,150],[334,150])),stroke([318,138],[333,149],[317,163])],'end'],
  ['head in one stroke',[stroke(...wobble([214,150],[345,150]),[330,139],[346,151],[331,162])],'end'],
  ['head as two wings',[stroke(...wobble([214,150],[345,150])),stroke([331,139],[345,150]),stroke([345,151],[331,162])],'end'],
  ['elbow',[stroke(...wobble([135,201],[135,260],6),...wobble([135,260],[420,262],12),...wobble([420,262],[420,202],6))],'none'],
];
for(const [name,wires,direction] of sketched) {
  const result=geometry.analyse([boxA,boxB,...wires],1);
  assert.equal(result.links.length,1,name);
  assert.equal(result.links[0].enabled,true,name);
  assert.equal(result.links[0].arrow,direction,name);
  assert.equal(result.nodes.filter(n=>n.word).length,0,name+' left handwriting');
}
const close=[rect(60,100,150,100),rect(250,100,150,100),stroke(...wobble([212,150],[246,150],6,1),[238,143],[247,150],[238,157])];
assert.equal(geometry.analyse(close,1).links[0]?.arrow,'end','short arrow between close boxes');
// Too far from the second box to be sure: offered, but unticked.
assert.equal(geometry.analyse([boxA,boxB,stroke([214,150],[290,150])],1).links[0].enabled,true,'60 short of a box');
const unsure=geometry.analyse([boxA,outline('ellipse',450,100,140,100),stroke([214,150],[290,150])],1);
assert.equal(unsure.links.length,1);
assert.equal(unsure.links[0].enabled,false);
assert.equal(unsure.links[0].to.shape,'ellipse');
const [ell,box]=['ellipse','rect'].map(k=>unsure.nodes.find(n=>n.shape===k));
// Review fallback: handwriting row with a wire, a loose head and a label.
const label=stroke([270,120],[276,108],[282,120]);
const manual=geometry.asLink([stroke([214,150],[300,153],[348,150]),arrow,label],1,unsure.nodes);
assert.equal(manual.arrow,'end');
assert.equal(manual.from,box);
assert.equal(manual.to,ell);
assert.deepEqual(manual.text,[label]);
console.log('PASS outlines, separate sides, nested text, lines, arrows and bus geometry');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    const page=await browser.newPage({hasTouch:true,isMobile:true,viewport:{width:1280,height:800}});
    page.setDefaultTimeout(4500);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>route.request().url()==='https://localhost/'?
      route.fulfill({path:'app/index.html'}):route.abort());
    await page.addInitScript(()=>{
      window.Capacitor={isNativePlatform:()=>true,Plugins:{Handwriting:{
        recognize:async({strokes})=>({text:({16:'MCU',24:'PCB',10:'CAN'})[strokes[0].at(-1)[0]-strokes[0][0][0]]||'Other'})
      }}};
    });
    await page.goto('https://localhost/');
    await page.waitForSelector('[data-node]');
    async function open(strokes) {
      await page.evaluate(diagramInk=>Linkboard.load({id:'inkdemo',nodes:[{id:'existing',x:650,y:100,w:100,h:60,name:'Existing'}],edges:[],tags:[],diagramInk}),strokes);
      await cmd(page,'draw-ink');
      await page.locator('#ink-smart').tap();
      await page.locator('#ink-all').tap();
      await page.waitForSelector('.smart-review[open]');
    }
    const getDoc=()=>page.evaluate(()=>Linkboard.doc);
    const apply=async()=>{
      await page.locator('.smart-apply').tap();
      await page.waitForSelector('#ink-notes',{state:'detached'});
    };
    await open(diagram);
    await page.locator('.smart-cancel').tap();
    assert.equal((await getDoc()).diagramInk.length,diagram.length);
    await page.locator('#ink-all').tap();
    await page.waitForFunction(()=>document.querySelector('.smart-info')?.textContent.includes('suggested'));
    if(process.env.SMART_SCREEN) await page.screenshot({path:'/tmp/smart-preview.png'});
    await page.locator('.smart-layout').selectOption('LR');
    await apply();
    const converted=await getDoc();
    assert.equal(converted.nodes.length,4);
    assert.equal(converted.nodes.find(n=>n.name==='Existing').x,650);
    const mcu=converted.nodes.find(n=>n.name==='MCU');
    assert.equal(mcu.part,'mcu-generic');
    assert.ok(mcu.ports.length>0);
    assert.equal(mcu.parent,converted.nodes.find(n=>n.name==='PCB').id);
    assert.equal(converted.edges[0].from,mcu.id);
    assert.equal(converted.edges[0].arrow,'end');
    assert.equal(converted.tags.find(t=>t.id===converted.edges[0].tag).src,'com-can');
    assert.equal(converted.diagramInk.length,0);
    await page.locator('#dock [data-cmd=undo]').tap();
    assert.equal((await getDoc()).diagramInk.length,diagram.length);
    assert.equal((await getDoc()).nodes.length,1);
    await open(bus);
    await page.locator('.smart-list section').last().locator('input[type=text]').fill('CAN');
    await apply();
    const linked=await getDoc();
    assert.equal(linked.edges[0].route,'bus');
    assert.equal(linked.edges[0].taps.length,2);
    assert.equal(linked.tags[0].src,'com-can');
    // A wire read as handwriting can be turned into a connection, and back.
    await open([boxA,boxB,stroke([270,300],[300,300])]);
    await page.waitForFunction(()=>document.querySelector('.smart-info')?.textContent.includes('suggested'));
    const row=()=>page.locator('.smart-list section').nth(2);
    assert.match(await row().locator('.smart-check').textContent(),/Handwriting/);
    await row().locator('.smart-kind').selectOption('link');
    assert.match(await row().locator('.smart-check').textContent(),/#3\s+Connection/);
    assert.ok(await row().locator('input[type=checkbox]').isChecked());
    await row().locator('.smart-kind').selectOption('undo');
    assert.match(await row().locator('.smart-check').textContent(),/Handwriting/);
    await row().locator('.smart-kind').selectOption('link');
    await row().locator('.smart-kind').selectOption('end');
    await apply();
    const wired=await getDoc();
    assert.equal(wired.edges.length,1);
    assert.equal(wired.edges[0].arrow,'end');
    assert.notEqual(wired.edges[0].from,wired.edges[0].to);
    assert.equal(wired.diagramInk.length,0);
    // Correct grouping in the preview: pick strokes, then say what they are.
    const stray=stroke([270,300],[300,300]);
    await open([boxA,boxB,stray]);
    await page.waitForFunction(()=>document.querySelector('.smart-info')?.textContent.includes('suggested'));
    assert.equal(await page.locator('.smart-pick [data-role=wire]').isDisabled(),true);
    await page.locator('.smart-hits [data-s="2"]').dispatchEvent('pointerdown',{pointerId:5,button:0});
    await page.locator('.smart-map svg').dispatchEvent('pointerup',{pointerId:5});
    assert.match(await page.locator('.smart-pick-n').textContent(),/1 stroke picked/);
    await page.locator('.smart-pick [data-role=wire]').click();
    let kinds=await page.locator('.smart-list .smart-check').allTextContents();
    assert.deepEqual(kinds.map(k=>k.replace(/\s+/g,' ').trim()),['#1 Shape','#2 Shape','#3 Connection']);
    // Number badge picks a row's strokes; Keep as ink removes the row.
    await page.locator('.smart-list section').nth(1).locator('.smart-check b').click();
    assert.match(await page.locator('.smart-pick-n').textContent(),/1 stroke picked/);
    await page.locator('.smart-pick [data-role=ink]').click();
    kinds=await page.locator('.smart-list .smart-check').allTextContents();
    assert.equal(kinds.length,2);
    assert.match(kinds[1],/Connection/);
    assert.equal(await page.locator('.smart-list section').nth(1).locator('input[type=checkbox]').isChecked(),true);
    await apply();
    let fixed=await getDoc();
    assert.equal(fixed.nodes.length,2,'existing plus box A');
    assert.equal(fixed.edges.length,1);
    assert.equal(fixed.diagramInk.length,1,'box B outline kept as ink');
    // Drag a rectangle in the preview to pick strokes; clear the pick.
    const merged=stroke([60,100],[210,100],[210,200],[60,200],[60,100]);
    await open([merged,boxB,wire,arrow]);
    await page.locator('.smart-list section').first().locator('input[type=checkbox]').uncheck();
    const svgBox=await page.locator('.smart-map svg').boundingBox();
    const toScreen=await page.evaluate(([x,y])=>{const m=document.querySelector('.smart-map svg').getScreenCTM();return [m.a*x+m.c*y+m.e,m.b*x+m.d*y+m.f];},[200,120]);
    const toScreen2=await page.evaluate(([x,y])=>{const m=document.querySelector('.smart-map svg').getScreenCTM();return [m.a*x+m.c*y+m.e,m.b*x+m.d*y+m.f];},[355,180]);
    assert.ok(toScreen[0]>svgBox.x);
    await page.mouse.move(...toScreen); await page.mouse.down();
    await page.mouse.move(...toScreen2,{steps:5}); await page.mouse.up();
    assert.match(await page.locator('.smart-pick-n').textContent(),/strokes picked/);
    await page.locator('.smart-pick [data-role=clear]').click();
    assert.match(await page.locator('.smart-pick-n').textContent(),/Tap or drag/);
    await page.locator('.smart-cancel').tap();
    // Removing one stroke from a shape keeps the shape with its other strokes.
    await page.locator('#ink-done').tap();
    await open([...sideBox,boxB,stroke([210,104],[348,150])]);
    const shapeRow=page.locator('.smart-list section',{hasText:'Shape'}).filter({has:page.locator('.smart-kind option:checked',{hasText:'Rectangle'})});
    await shapeRow.locator('.smart-check b').click();
    assert.match(await page.locator('.smart-pick-n').textContent(),/4 strokes picked/);
    await page.locator('.smart-pick [data-role=clear]').click();
    await page.locator('.smart-hits [data-s="0"]').dispatchEvent('pointerdown',{pointerId:6,button:0});
    await page.locator('.smart-map svg').dispatchEvent('pointerup',{pointerId:6});
    await page.locator('.smart-pick [data-role=ink]').click();
    assert.equal(await page.locator('.smart-list section',{hasText:'Shape'}).count(),2);
    await shapeRow.locator('.smart-check b').click();
    assert.match(await page.locator('.smart-pick-n').textContent(),/3 strokes picked/);
    await apply();
    assert.equal((await getDoc()).diagramInk.length,1,'only the released side stays as ink');
    await page.setViewportSize({width:390,height:844});
    await open([boxA,boxB,wire,arrow,stroke([10,355],[600,354])]);
    if(process.env.SMART_SCREEN) await page.screenshot({path:'/tmp/smart-phone.png'});
    // At phone zoom the stray line reaches box A, so it is offered unticked.
    assert.equal(await page.locator('.smart-list section').count(),4);
    assert.equal(await page.locator('.smart-list section').last().locator('input[type=checkbox]').isChecked(),false);
    await page.locator('.smart-list section').first().locator('input[type=checkbox]').uncheck();
    await apply();
    assert.equal((await getDoc()).nodes.length,2);
    assert.equal((await getDoc()).edges.length,0);
    assert.equal((await getDoc()).diagramInk.length,4);
    await page.evaluate(()=>Linkboard.load({id:'hold',nodes:[],edges:[],tags:[]}));
    await cmd(page,'draw-ink');
    await page.locator('#ink-smart').tap();
    await page.locator('#ink-hold').check();
    await page.mouse.move(55,315); await page.mouse.down();
    for(const [x,y] of [[284,319],[286,473],[52,471],[58,317]]) await page.mouse.move(x,y,{steps:5});
    await page.waitForFunction(()=>document.querySelector('#ink-input').textContent.includes('Lift'));
    await page.mouse.up();
    await page.waitForSelector('.smart-review[open]');
    await page.locator('.smart-fields input').fill('Motor');
    await apply();
    assert.equal((await getDoc()).nodes[0].name,'Motor');
    assert.equal((await getDoc()).diagramInk.length,0);
    await page.locator('[data-cmd=menu-more]').tap();await page.locator('#menu [data-menu=undo]').tap();await page.waitForTimeout(60);
    assert.equal((await getDoc()).diagramInk.length,1);
    await cmd(page,'draw-ink');
    await page.locator('#ink-smart').tap();
    await page.mouse.move(27,286); await page.mouse.down();
    await page.mouse.move(324,510,{steps:6}); await page.mouse.up();
    await page.waitForSelector('.smart-review[open]');
    await page.locator('.smart-keep').check();
    await apply();
    assert.equal((await getDoc()).diagramInk.length,1);
    console.log('PASS phone, excluded nodes, dependent edges, untouched ink, hold to straighten, region and keep-ink');
    assert.deepEqual(errors,[]);
    console.log('PASS preview, cancel, recognition adapter, library part, nested conversion, layout, bundle, undo and native bus');
  } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
