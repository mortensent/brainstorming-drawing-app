// Dice, random numbers, normal distributions, repeat timers and the graphs they feed. No browser needed.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {D,C}=new Function(fs.readFileSync('src/shared/chance.js','utf8')+fs.readFileSync('src/shared/decision-engine.js','utf8')+';return {D:Decisions,C:Chance}')();
let seed=1;const random=()=>{seed=(seed+0x6D2B79F5)|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const N=(id,op,x={})=>({id,name:id,logic:{op,...x}}),L=(...a)=>a.map(([from,to,role])=>({from,to,...(role?{role}:{})}));
const make=(nodes,...links)=>D.create({id:'g',nodes,links:L(...links)},0,{random});
const roll=(r,id,n)=>Array.from({length:n},(_,i)=>{r.fire(id);r.tick(i+1);return r.values.get(id)});
// a box has no value until it is clicked, and boxes after it wait rather than fail
let r=make([N('d','dice',{sides:6}),N('s','add'),N('ok','threshold',{test:'≥',limit:4})],['d','s'],['s','ok']);
assert.equal(r.values.get('d'),undefined);for(const id of ['d','s','ok'])assert.equal(r.errors.get(id),D.waiting);
let v=roll(r,'d',12000);assert.deepEqual([...new Set(v)].sort(),[1,2,3,4,5,6]);for(let k=1;k<=6;k++)assert.ok(Math.abs(v.filter(x=>x===k).length-2000)<160);
assert.equal(r.values.get('ok'),v.at(-1)>=4);r.tick(99999);assert.equal(r.values.get('d'),v.at(-1),'time alone does not roll');assert.equal(r.made('d'),12000);
r.reset(0);assert.equal(r.values.get('d'),undefined);
// both ends and every step come up
r=make([N('q','random',{min:0,max:100,step:.25})]);v=roll(r,'q',40000);assert.ok(v.every(x=>x>=0&&x<=100&&Number.isInteger(x*4)));assert.equal(new Set(v).size,401);assert.ok(v.includes(0)&&v.includes(100));
r=make([N('q','random',{min:.1,max:.7,step:.2})]);assert.deepEqual([...new Set(roll(r,'q',200))].sort(),[.1,.3,.5,.7]);
r=make([N('q','random',{min:5,max:1,step:1})]);assert.match(r.errors.get('q'),/above maximum/);
// normal: mean, spread, tails and rounding
r=make([N('n','normal',{mean:50,sd:10,step:.1}),N('h','histogram')],['n','h']);v=roll(r,'n',50000);
const mean=v.reduce((a,b)=>a+b)/v.length,sd=Math.sqrt(v.reduce((a,b)=>a+(b-mean)**2,0)/v.length),within=k=>v.filter(x=>Math.abs(x-50)<=k*10).length/v.length;
assert.ok(Math.abs(mean-50)<.2&&Math.abs(sd-10)<.15,mean+' '+sd);assert.ok(Math.abs(within(1)-.683)<.01&&Math.abs(within(2)-.954)<.005);assert.ok(v.every(x=>Math.abs(x*10-Math.round(x*10))<1e-6));
let c=r.chart('h');assert.equal(c.n,50000);assert.equal(c.counts.reduce((a,b)=>a+b),50000);assert.deepEqual(c.curve,{mean:50,sd:10});assert.ok(c.counts.length>=20&&c.counts.length<=40);
c.counts.forEach((k,i)=>{const x=c.x0+c.w*(i+.5),p=c.n*c.w*Math.exp(-(((x-.05)-50)**2)/200)/(10*Math.sqrt(2*Math.PI));if(p>500)assert.ok(Math.abs(k-p)<p*.12,`bar ${x}: ${k} against ${p}`)});
// even odds give even bars, including the last one
r=make([N('q','random',{min:0,max:100,step:.25}),N('h','histogram')],['q','h']);roll(r,'q',40000);c=r.chart('h');const each=40000/c.counts.length;assert.ok(c.counts.every(k=>Math.abs(k-each)<each*.2),c.counts.join());assert.equal(c.curve,null);
// a timer rolls two dice together; every pair is counted once, however far apart the ticks are
const pair=rate=>make([N('t','pulse',{rate,value:true}),N('a','dice',{sides:6}),N('b','dice',{sides:6}),N('s','add'),N('h','histogram'),N('k','count'),N('p','plot')],['t','a'],['t','b'],['a','s'],['b','s'],['s','h'],['t','k'],['s','p']);
r=pair(100);for(let t=100;t<=10000;t+=100)r.tick(t);c=r.chart('h');assert.ok(Math.abs(c.n-1000)<=1,c.n);assert.equal(r.made('a'),c.n);assert.equal(c.counts.length,11);assert.equal(c.x0,1.5);assert.ok(c.counts[5]>c.counts[0]*2);assert.ok(Math.abs(r.values.get('k')-1000)<=1);
assert.equal(r.chart('p').series[0].points.length,200);assert.equal(r.chart('p').series[0].points.at(-1)[1],r.values.get('s'));
r=pair(2);r.tick(1100);assert.equal(r.chart('h').n,3,'at 0, 0.5 and 1 s');r.settings.set('t',false);r.tick(5000);assert.equal(r.chart('h').n,3);r.settings.set('t',true);r.tick(5001);assert.equal(r.chart('h').n,4);
r.clear('h');assert.equal(r.chart('h').n,0);r.tick(5600);assert.equal(r.chart('h').n,1);
r=pair(1000);const t0=Date.now();r.tick(3600000);assert.ok(Date.now()-t0<1500,'a sleeping page catches up quickly');r.tick(3600100);assert.ok(r.chart('h').n>50);
// settings from other boxes, a trigger from a button, and the graph starting again when the odds change
r=make([N('m','slider',{min:0,max:100,step:1,value:20}),N('go','button'),N('n','normal',{mean:0,sd:1,step:0}),N('h','histogram')],['m','n','mean'],['go','n'],['n','h']);
assert.deepEqual(r.wired('n'),{mean:'m',sd:null,go:'go'});r.settings.set('go',true);r.tick(1);assert.ok(Math.abs(r.values.get('n')-20)<7);assert.equal(r.chart('h').n,1);r.tick(2);assert.equal(r.chart('h').n,1,'held down is one roll');
r.settings.set('go',false);r.tick(3);r.settings.set('m',80);r.tick(4);assert.equal(r.chart('h').n,0);r.settings.set('go',true);r.tick(5);assert.equal(r.chart('h').n,1);assert.equal(r.chart('h').curve.mean,80);
r=make([N('a','switch'),N('b','switch'),N('d','dice',{sides:6})],['a','d'],['b','d']);assert.match(r.errors.get('d'),/One trigger only/);
r=make([N('w','text',{value:'x'}),N('d','dice',{sides:6})],['w','d']);assert.ok(r.errors.has('d')&&r.errors.get('d')!==D.waiting);
// a line graph of ordinary signals follows time; saved diagrams carry on as before
r=make([N('s','slider',{min:0,max:9,step:1,value:3}),N('p','plot')],['s','p']);for(let t=100;t<=1000;t+=100)r.tick(t);assert.equal(r.chart('p').each,false);assert.equal(r.chart('p').series[0].points.length,11);assert.equal(r.chart('p').series[0].points.at(-1)[0],1);
for(const [lo,hi,o]of [[0,1,{}],[1,20,{step:1}],[1,100,{step:1}],[0,0,{step:1}],[-3,3,{step:.01}],[5,5,{}]]){const l=C.layout(lo,hi,o);assert.ok(l.n>=1&&l.n<=60&&l.w>0,JSON.stringify([lo,hi,o,l]));assert.ok(l.x0<=lo&&C.slot(l,hi)===l.n-1)}
console.log('PASS chance, timers and graph samples');
