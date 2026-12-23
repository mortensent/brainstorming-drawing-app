// Ranges boxes, and On/Off signals used as numbers. No browser needed.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {D}=new Function(fs.readFileSync('src/shared/chance.js','utf8')+fs.readFileSync('src/shared/decision-engine.js','utf8')+';return {D:Decisions}')();
const N=(id,op,x={})=>({id,name:id,logic:{op,...x}}),S=(id,value,x={})=>N(id,'slider',{min:0,max:100,step:1,value,...x});
const make=(nodes,...links)=>D.create({id:'g',nodes,links:links.map(([from,to,role])=>({from,to,...(role?{role}:{})}))},0);
const rng=(bands,other,x={})=>N('r','ranges',{bands,other,...x});
const at=(r,id,v)=>{r.settings.set(id,v);r.tick(1);return [r.band('r'),r.values.get('r')]};
// fixed limits: below leaves the limit out, up to includes it
let r=make([S('v',0),rng([{id:'a',test:'<',limit:19,to:1},{id:'b',test:'≤',limit:70,to:2}],3)],['v','r']);
for(const [v,b,x]of [[18,'a',1],[19,'b',2],[70,'b',2],[71,'else',3]])assert.deepEqual(at(r,'v',v),[b,x]);
assert.deepEqual(r.wired('r').value,'v');assert.equal(r.bandText('r','b'),'≤ 70');
// limits and results from other boxes; one wire can fill several cells
r=make([S('v',10),S('lo',30),S('hi',9),rng([{id:'a',test:'<',limit:0,to:0},{id:'b',test:'≤',limit:70,to:0}],0)],['v','r','value,to-a'],['lo','r','limit-a'],['hi','r','to-else']);
assert.deepEqual(at(r,'v',10),['a',10]);assert.deepEqual(at(r,'v',30),['b',0]);assert.deepEqual(at(r,'v',90),['else',9]);
r.settings.set('lo',80);r.tick(1);assert.match(r.errors.get('r'),/out of order · lo 80 is above 70/);assert.equal(r.band('r'),null);
// only the row in use needs its result
r=make([S('v',10),N('d','dice',{sides:6}),rng([{id:'a',test:'<',limit:50,to:4}],0)],['v','r','value'],['d','r','to-else']);
assert.deepEqual(at(r,'v',10),['a',4]);assert.equal(at(r,'v',60)[1],undefined);assert.equal(r.errors.get('r'),D.waiting);assert.equal(r.band('r'),'else');
r.fire('d');r.tick(2);assert.equal(r.values.get('r'),r.values.get('d'));
// what is wrong is said, not guessed
r=make([rng([{id:'a',limit:1,to:1}],0)]);assert.ok(r.errors.has('r'));
r=make([N('s','switch'),rng([{id:'a',limit:1,to:1}],0)],['s','r']);assert.match(r.errors.get('r'),/Needs number/);
r=make([S('v',1,{unit:'V'}),S('l',5,{unit:'A'}),rng([{id:'a',limit:1,to:1}],0)],['v','r','value'],['l','r','limit-a']);assert.match(r.errors.get('r'),/Different units/);
r=make([S('v',1,{unit:'V'}),S('l',5,{unit:'£'}),rng([{id:'a',limit:9,to:1}],0,{unit:'£'})],['v','r','value'],['l','r','to-a']);assert.equal(r.values.get('r'),5);
r=make([S('v',1),rng([{id:'a',limit:9,to:1}],0),N('x','add')],['v','r','value'],['r','x'],['x','r','to-a']);assert.ok(r.errors.has('r')||r.errors.has('x'));
// wires with no place of their own fill the free ones in order
r=make([S('v',10),S('l',20),rng([{id:'a',test:'<',limit:0,to:1}],0)],['v','r'],['l','r']);assert.deepEqual([r.wired('r').value,r.wired('r')['limit-a']],['v','l']);assert.equal(r.values.get('r'),1);
// On is 1 and Off is 0 in a sum or a product, and nowhere else
r=make([S('v',50),N('t','threshold',{test:'≥',limit:30}),N('u','threshold',{test:'>',limit:70}),N('s','add'),N('m','mul'),N('q','max')],['v','t'],['v','u'],['t','s'],['u','s'],['v','m'],['t','m'],['v','q'],['t','q']);
assert.equal(r.values.get('s'),1);assert.equal(r.values.get('m'),50);assert.ok(r.errors.has('q'));r.settings.set('v',80);r.tick(1);assert.equal(r.values.get('s'),2);
console.log('PASS ranges and On/Off sums');
