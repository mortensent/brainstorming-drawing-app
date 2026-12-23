// Several dice in a box, words from Ranges, and how often each range comes up. No browser needed.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {D,C}=new Function(fs.readFileSync('src/shared/chance.js','utf8')+fs.readFileSync('src/shared/decision-engine.js','utf8')+';return {D:Decisions,C:Chance}')();
const N=(id,op,x={})=>({id,name:id,logic:{op,...x}}),S=(id,value,x={})=>N(id,'slider',{min:0,max:100,step:1,value,...x});
const seeded=(s=7)=>()=>{s=(s*1103515245+12345)%2147483648;return s/2147483648};
const make=(nodes,...links)=>D.create({id:'g',nodes,links:links.map(([from,to,role])=>({from,to,...(role?{role}:{})}))},0,{random:seeded()});
const list=(...v)=>{let i=0;return ()=>v[i++%v.length]};   // set faces of a D6: (face-1)/6
const d6=(...f)=>list(...f.map(v=>(v-.5)/6));
// several dice
assert.deepEqual(C.roll({sides:6,count:3},d6(2,5,5)),{faces:[2,5,5],kept:[true,true,true],sum:12});
assert.deepEqual(C.roll({sides:6,count:4,keep:'high',keepN:3},d6(2,5,1,2)),{faces:[2,5,1,2],kept:[true,true,false,true],sum:9});
assert.deepEqual(C.roll({sides:6,count:2,keep:'low',keepN:1},d6(4,4)).kept,[true,false]);
let r=make([N('d','dice',{sides:6,count:3,bonus:2})]);
assert.equal(r.errors.get('d'),D.waiting);assert.equal(r.faces('d'),null);
for(let i=1;i<300;i++){r.fire('d');r.tick(i);const f=r.faces('d');assert.equal(f.faces.length,3);assert.ok(f.faces.every(v=>v>=1&&v<=6));assert.equal(r.values.get('d'),f.faces.reduce((a,b)=>a+b)+2);assert.equal(r.made('d'),i)}
// an older dice has none of the new settings
r=make([N('d','dice',{sides:20})]);r.fire('d');r.tick(1);assert.equal(r.faces('d').faces.length,1);assert.equal(r.values.get('d'),r.faces('d').faces[0]);
assert.deepEqual(D.pool({sides:6,count:99,keep:'high',keepN:0}),{sides:6,count:20,keep:'high',keepN:1});assert.equal(D.pool({sides:6,count:1,keep:'high'}).keep,'all');
// the number added can come from another box, and follows it
r=make([N('d','dice',{sides:6,count:2,bonus:9}),S('strength',3)],['strength','d','bonus']);r.fire('d');r.tick(1);const sum=r.faces('d').sum;
assert.equal(r.values.get('d'),sum+3);r.settings.set('strength',5);r.tick(2);assert.equal(r.values.get('d'),sum+5);assert.equal(r.made('d'),1);
// its bar graph knows the ends
r=make([N('d','dice',{sides:6,count:4,keep:'high',keepN:3,bonus:1}),N('h','histogram')],['d','h']);r.fire('d');r.tick(1);let h=r.chart('h');
assert.deepEqual([h.x0,h.w,h.counts.length],[3.5,1,16]);
// words: a box that takes text gets the word, a box that takes numbers gets the number
const attack=(x={},more=[],wires=[])=>make([N('d','dice',{sides:20}),S('ac',12),N('r','ranges',{bands:[{id:'m',test:'<',limit:12,to:0,text:'Miss'},{id:'h',test:'≤',limit:18,to:1,text:'Hit'}],other:2,otherText:'Critical',...x}),N('w','label'),N('n','display'),...more],['d','r','value'],['ac','r','limit-m'],['r','w'],['r','n'],...wires);
r=attack();assert.equal(r.errors.get('w'),D.waiting);
const seen={};
for(let i=1;i<=400;i++){r.fire('d');r.tick(i);const v=r.values.get('d'),want=v<12?['Miss',0]:v<=18?['Hit',1]:['Critical',2];assert.deepEqual([r.values.get('w'),r.values.get('n')],want);assert.equal(r.show('r'),want.join(' · '));seen[want[0]]=(seen[want[0]]||0)+1}
assert.equal(D.gives('ranges','string'),true);assert.equal(D.gives('dice','string'),false);
// how often each row came up
let s=r.share('r');assert.equal(s.n,400);assert.deepEqual([s.rows.m,s.rows.h,s.rows.else],[seen.Miss,seen.Hit,seen.Critical]);assert.equal(s.dice,true);
r.tick(5000);assert.equal(r.share('r').n,400,'waiting is not a roll');
r.settings.set('ac',15);r.tick(5001);assert.equal(r.share('r').n,0,'other odds start again');r.fire('d');r.tick(5002);assert.equal(r.share('r').n,1);
r.clear('r');assert.equal(r.share('r').n,0);r.reset(6000);assert.equal(r.share('r').n,0);
assert.equal(attack({hideShare:true}).share('r'),null);
assert.equal(make([S('v',1),N('r','ranges',{bands:[{id:'a',limit:5,to:1}],other:0})],['v','r']).share('r'),null,'nothing left to chance');
// a slider added to the roll changes the odds, and moving it is not a roll
r=make([N('d','dice',{sides:20}),S('b',2),N('t','add'),N('r','ranges',{bands:[{id:'a',limit:12,to:0}],other:1})],['d','t'],['b','t'],['t','r']);
for(let i=1;i<6;i++){r.fire('d');r.tick(i)}assert.equal(r.share('r').n,5);r.settings.set('b',3);r.tick(9);assert.equal(r.share('r').n,0);
// a repeat timer and a button trigger rolls without changing the odds
r=make([N('b','button'),N('d','dice',{sides:20}),N('r','ranges',{bands:[{id:'a',limit:12,to:0}],other:1})],['b','d'],['d','r']);
for(let i=1;i<=6;i++){r.settings.set('b',i%2===1);r.tick(i)}assert.equal(r.share('r').n,3);
r=make([N('p','pulse',{rate:100,value:true}),N('d','dice',{sides:20}),N('r','ranges',{bands:[{id:'a',test:'≤',limit:9,to:0}],other:1})],['p','d'],['d','r']);r.tick(20000);
s=r.share('r');assert.ok(s.n>1900);assert.ok(Math.abs(s.rows.a/s.n-.45)<.05);
// text equals remembers the row, so its word can change
r=attack({},[N('q','match',{match:'Old word',matchId:'h'})],[['r','q']]);for(let i=1;i<60;i++){r.fire('d');r.tick(i);assert.equal(r.values.get('q'),r.band('r')==='h')}
// a row without a word says so
r=attack({otherText:'',bands:[{id:'m',test:'<',limit:99,to:0}]});r.fire('d');r.tick(1);assert.match(r.errors.get('w'),/No word for “(< ac|otherwise)” in r/);assert.equal(typeof r.values.get('n'),'number');
// the audience window is sent the faces, the shares and whether wires show values
r=attack();for(let i=1;i<9;i++){r.fire('d');r.tick(i)}r.probes=true;const b=attack();b.receive(structuredClone(r.shared()));
assert.deepEqual(b.faces('d'),r.faces('d'));assert.deepEqual(b.share('r'),r.share('r'));assert.equal(b.probes,true);
console.log('attack-engine ok');
