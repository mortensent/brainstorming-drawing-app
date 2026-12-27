// Parts lists without a browser: reading files, what they add up to, what is flagged, the 3D model, revisions, and out again.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=f=>fs.readFileSync(f,'utf8'),same=(a,b,m)=>assert.deepEqual(JSON.parse(JSON.stringify(a)),b,m);
const ctx=vm.createContext({console,clone:x=>JSON.parse(JSON.stringify(x)),localStorage:{},DOMParser:class{}});
vm.runInContext(['plot-data','bom-core','step-make','bom-example'].map(f=>read(`src/shared/${f}.js`)).join('\n')+'\nglobalThis.X={Bom,BomExample,PlotData,BomShelf,makeStep}',ctx);
const {Bom,BomExample,PlotData,BomShelf,makeStep}=ctx.X,csv=t=>Bom.readTable(PlotData.parseCsv(t,true));
(async()=>{
  // ---- structure from a level, a numbered position, a parent, or indented part numbers
  const lines=t=>t.rows.map(r=>r.l+r.pn+(r.qty??'')).join();
  assert.equal(lines(csv('Level,Part Number,Description,Qty\n1,A,Aa,1\n2,B,Bb,2\n3,C,Cc,3\n1,D,Dd,1')),'0A1,1B2,2C3,0D1');
  assert.equal(lines(csv('Item,Part Number,Description,QTY\n1,A,Aa,1\n1.1,B,Bb,2\n1.1.1,C,Cc,3\n2,D,Dd,1')),'0A1,1B2,2C3,0D1');
  assert.equal(lines(csv('Part Number,Description,QTY\nA,Aa,1\n  B,Bb,2\n    C,Cc,3\nD,Dd,1')),'0A1,1B2,2C3,0D1');
  const par=csv('Assembly list\n\nParent,Part No.,Description,Qty per assy,Weight (g),Unit price,Lead time (days)\n,A1,Top,1,,,\nP3,P4,Pin,1,3,$1.00,7\nA1,P2,Bolt,4,12,$0.20,10\nA1,P3,Sub,2,,,');
  assert.equal(lines(par),'0A11,1P24,1P32,2P41');assert.equal(par.cur,'$');const bolt=par.rows.find(r=>r.pn==='P2');assert.equal(bolt.mass,.012);assert.equal(bolt.lead,1.43);assert.equal(bolt.cost,.2);
  // a parent that names itself, or two that name each other, still end
  assert.equal(csv('Parent,Part Number,Qty\nA,B,1\nB,A,1').rows.length,2);
  const alt=csv(read('tests/fixtures/motor-controller-BOM.csv'));assert.equal(alt.rows.length,47);assert.ok(alt.rows.every(r=>r.refs));same(Bom.refList('R1, R4-R6 C2'),['R1','R4','R5','R6','C2']);
  assert.equal(csv('Foo,Bar\n1,2'),null);
  same([Bom.read('mass','250 g'),Bom.read('mass','1 lb'),Bom.read('lead','10 days'),Bom.read('lead','2 months'),Bom.read('lead','in stock'),Bom.read('cost','£1,234.50'),Bom.read('cost','€3,50'),Bom.read('cost','1.234,50 €'),Bom.read('qty','1,500'),Bom.read('qty','four')??null,Bom.read('make','Purchased')],[.25,.45359237,1.43,8.67,0,1234.5,3.5,1234.5,1500,null,'buy']);
  assert.match(csv('Part Number,Qty,Unit cost\nA,two,3').rows[0].bad[0],/Qty: two/);

  // ---- what it adds up to
  const b=rows=>({id:'b',title:'T',rows:rows.map(([l,pn,qty,o],i)=>({id:'r'+i,l,pn,name:pn+' name',qty,...o}))});
  const u=b([[0,'S',2,{}],[1,'A',3,{cost:2,mass:.5,lead:4}],[1,'B',1,{cost:5,mass:1,lead:9}],[1,'N',7,{cost:100,mass:9,lead:50,out:true}],[0,'A',1,{cost:2,mass:.5,lead:4}]]),c=Bom.calc(u);
  assert.equal(c.R[0].cost,11);assert.equal(c.total.cost,24);assert.equal(c.total.mass,5.5);assert.equal(c.total.lead,9);assert.equal(c.total.leadOf.pn,'B');assert.equal(c.total.parts,9);assert.equal(c.total.kinds,2);
  const buy=Bom.buyList(u,10,5);assert.equal(buy.length,2);same([buy[0].each,buy[0].need,buy[0].sum],[7,74,148]);assert.equal(buy[0].in.size,2);
  // an assembly's own figure is used, and said when its parts disagree
  u.rows[0].cost=20;assert.equal(Bom.calc(u).total.cost,42);assert.ok(Bom.checks(u).some(x=>/Cost is £20.00, its parts add up to £11.00/.test(x.t)));

  // ---- the example with its 3D model: sub-assemblies come back, masses are worked out, the slips are found
  const step=BomExample.step();assert.equal(step,BomExample.step());vm.runInThisContext(read('app/sidequest/step/step-worker.js'));
  const occt=await require('../app/sidequest/step/occt-import-js.js')({locateFile:()=>'app/sidequest/step/occt-import-js.wasm'}),got=occt.ReadStepFile(new TextEncoder().encode(step),{linearUnit:'millimeter',linearDeflectionType:'bounding_box_ratio',linearDeflection:.001,angularDeflection:.3});
  assert.ok(got.success);stepTree(step,got.root,got.meshes.map(m=>({name:m.name,index:m.index.array})));const deep=n=>1+Math.max(0,...n.children.map(deep));assert.ok(deep(got.root)>=3,'nested');
  const model={root:got.root,meshes:got.meshes.map(m=>({name:m.name,position:m.attributes.position.array,index:m.index.array}))},d=BomExample.doc(),m3=Bom.match3d(d,model);
  for(const r of d.rows){const e=Bom.estimate(r,m3,model);if(e!==undefined&&r.mass===undefined){assert.ok(Math.abs(r.est/e-1)<.02,`${r.pn}: ${r.est} in the example, ${e} from the model`);r.est=e}}
  const T=Bom.calc(d).total;assert.equal(T.cost,598.18);assert.ok(Math.abs(T.mass-6.489)<.01,T.mass);assert.equal(T.lead,14);assert.equal(T.parts,31);
  // the base plate: volume of the shape times the density of aluminium
  assert.ok(Math.abs(d.rows[0].est-1.8)<1&&d.rows[0].est>.5);assert.equal(m3.map.get(d.rows.find(r=>r.pn==='6202-2RS').id).count,2);
  const found=Bom.checks(d,m3).map(x=>(d.rows.find(r=>r.id===x.id)?.pn||'-')+': '+x.t);assert.equal(found.length,5,found.join('\n'));for(const t of ['M6x16: 6 in the 3D model, 8 in the list','-: “PG7 Cable gland” is in the 3D model but not in the list','KTR-19: Takes 14 weeks','MDU-320: No cost'])assert.ok(found.includes(t),t);
  const asm=d.rows.find(r=>r.pn==='MDU-200');assert.ok(Bom.meshesOf(d,m3,asm.id).length>=6);
  const made=Bom.fromModel(model);assert.ok(made.rows.some(r=>r.l===1));assert.equal(made.rows.find(r=>/M4x12/.test(r.pn||r.name)).qty,4);
  // a line named by hand is found by the name it was given
  const odd={...d,rows:[{id:'z',l:0,pn:'999',name:'Cover',qty:1,part:'MDU-001 Base plate'}]};assert.ok(Bom.match3d(odd,model).map.get('z'));

  // ---- revisions, and a newer export that keeps what was reviewed
  const D=Bom.diff(d.revs[0].rows,d.rows);same(D.map(x=>x.kind),['changed','changed','added']);
  const fresh=csv(Bom.toCsv(d));assert.equal(fresh.rows.length,d.rows.length);assert.equal(fresh.rows.map(r=>r.l).join(''),d.rows.map(r=>r.l).join(''));assert.equal(fresh.cur,'£');assert.equal(fresh.extra.length,0);
  for(const r of fresh.rows)delete r.st;fresh.rows.find(r=>r.pn==='BL-4224').cost=300;fresh.rows.push({id:'n1',l:0,pn:'NEW',qty:1});const up=Bom.update(d.rows,fresh.rows);
  assert.equal(up.reset,1);assert.equal(up.rows.find(r=>r.pn==='BL-4224').st,undefined);assert.equal(up.rows.find(r=>r.pn==='MDU-110').st,'ok');assert.equal(up.rows.find(r=>r.pn==='KTR-19').say.length,1);assert.equal(up.rows.at(-1).pn,'NEW');
  // text that a spreadsheet would run as a formula is kept as text
  assert.match(Bom.toCsv({title:'x',rows:[{id:'a',l:0,pn:'=HYPERLINK("x")',name:'a,b',qty:1}]}),/'=HYPERLINK/);
  // a damaged file is repaired where it can be and refused where it cannot
  const bad=BomShelf.check({schemaKind:'partlist',schemaVersion:1,id:'q',title:'q',rows:[{id:'a',l:5,qty:NaN},{id:'a',l:9}]});same(bad.rows.map(r=>r.l),[0,1]);assert.notEqual(bad.rows[0].id,bad.rows[1].id);assert.equal(bad.rows[0].qty,undefined);
  for(const x of [null,{},{schemaKind:'partlist',schemaVersion:2,id:'q',rows:[]},{schemaKind:'partlist',schemaVersion:1,id:'<img>',rows:[]}])assert.throws(()=>BomShelf.check(x));
  // what a presentation gets has no remarks in it
  assert.ok(!JSON.stringify(BomShelf.forDeck(d)).includes('coupling we can get sooner'));
  console.log('bom engine ok');
})().catch(e=>{console.error(e);process.exit(1)});
