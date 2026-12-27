// Reading data, fits checked against published answers, and outliers.
const fs=require('node:fs'),assert=require('node:assert/strict');
const F=new Function(fs.readFileSync('src/shared/plot-fit.js','utf8')+';return PlotFit')();
const D=new Function('blobToDataURL','inflate',fs.readFileSync('src/shared/plot-data.js','utf8')+';return PlotData')();
const near=(a,b,rel=1e-6,what='')=>assert.ok(Math.abs(a-b)<=rel*Math.max(Math.abs(b),1e-12),`${what} ${a} is not ${b}`),par=(r,k)=>r.par.find(p=>p.k===k);
const X=(a,b,n)=>Array.from({length:n},(_,i)=>a+(b-a)*i/(n-1));let seed=7;const R=()=>(seed=seed*16807%2147483647)/2147483647,gauss=()=>Math.sqrt(-2*Math.log(R()))*Math.cos(2*Math.PI*R());

// ---- tables: separators, decimal commas, units, notes above the headings, errors beside their column
let t=D.tabulate(D.parseCsv('Speed (rpm),Torque (Nm),Torque SD\n0,1.2,.1\n100,1.5,.1\n200,,.2\n'));
assert.deepEqual(t.cols.map(c=>[c.name,c.unit,c.kind]),[['Speed','rpm','num'],['Torque','Nm','num'],['Torque SD','','num']]);assert.equal(t.n,3);assert.ok(Number.isNaN(t.cols[1].nums[2]));
assert.deepEqual(D.guess(t),['x','y','e']);
t=D.tabulate(D.parseCsv('x;y\n1,5;2,25\n2,5;3,75\n'));assert.deepEqual([...t.cols[1].nums],[2.25,3.75]);
t=D.tabulate(D.parseCsv('Rig 4\nOperator: AB\nt (s),u (V),i (A)\n0,1,.1\n1,2,.2\n2,3,.3\n'));assert.deepEqual(D.guess(t),['x','y','y2']);assert.equal(t.cols[0].name,'t');
t=D.tabulate(D.parseCsv('Flow (L/min),A (bar),Flow (L/min),B (bar)\n1,2,1.5,3\n2,3,2.5,4\n'));assert.deepEqual(D.guess(t),['x','y','x','y'],'each curve has its own X');
t=D.tabulate(D.parseCsv('Day,Load\n2026-10-05,3\n2026-10-06,4\n'));assert.equal(t.cols[0].kind,'date');

// ---- fits: Anscombe's first set, and NIST Misra1a with its certified values
let r=F.fit([10,8,13,9,11,14,6,4,12,7,5],[8.04,6.95,7.58,8.81,8.33,9.96,7.24,4.26,10.84,4.82,5.68],null,{model:'line'});
near(par(r,'a').v,3.0000909);near(par(r,'b').v,.5000909);near(par(r,'a').se,1.1247468);near(par(r,'b').se,.1179055,1e-5);near(r.r2,.6665425);near(r.rmse,1.2366033);
const mx=[77.6,114.9,141.1,190.8,239.9,289,332.8,378.4,434.8,477.3,536.8,593.1,689.1,760],my=[10.07,14.73,17.94,23.93,29.61,35.18,40.02,44.82,50.76,55.05,61.01,66.40,75.47,81.78];
r=F.fit(mx,my,null,{model:'own',expr:'b1*(1-exp(-b2*x))',start:{b1:250,b2:5e-4}});near(par(r,'b1').v,238.94212918);near(par(r,'b1').se,2.7070075241,1e-4);near(par(r,'b2').v,5.5015643181e-4);near(par(r,'b2').se,7.2668688436e-6,1e-4);
for(const [model,f,x,want] of [['poly2',v=>3-2*v+.5*v*v,X(0,10,30),{a:3,b:-2,c:.5}],['exp',v=>5+8*Math.exp(-v/3),X(0,20,40),{'y₀':5,A:8,t:3}],['power',v=>2.5*v**1.7,X(.1,20,40),{a:2.5,b:1.7}],['log',v=>2+3*Math.log(v),X(.1,20,40),{a:2,b:3}],['sat',v=>90*v/(12+v),X(0,100,30),{A:90,k:12}],['gauss',v=>1+6*Math.exp(-((v-40)**2)/50),X(0,100,101),{xc:40,w:5,A:6}],['lorentz',v=>1-6/(1+((v-40)/4)**2),X(0,100,101),{xc:40,w:4,A:-6}],['logistic',v=>1+6/(1+Math.exp(-(v-4)/.7)),X(0,10,50),{xc:4,w:.7,A:6}],['sine',v=>2+3*Math.sin(2*Math.PI*(v-.4)/1.7),X(0,20,200),{T:1.7,A:3,xc:.4}]]){
  r=F.fit(x,x.map(v=>f(v)+gauss()*.02),null,{model});assert.ok(!r.bad,model+' '+r.bad);for(const [k,v] of Object.entries(want)){const p=par(r,k);assert.ok(Math.abs(p.v-v)<Math.max(5*p.se,1e-6),`${model} ${k} ${p.v} ± ${p.se}, not ${v}`)}assert.equal(r.loose,false,model+' is settled');
}
r=F.fit([1,2,5,10,20,50,100],[5,11,30,52,71,88,95],null,{model:'logistic'});assert.equal(r.loose,true,'seven points on a levelling curve leave an S-curve open');
r=F.fit(X(0,10,20),X(0,10,20).map(v=>2*v+4),null,{model:'line',fix:{a:4}});assert.equal(par(r,'a').fixed,true);near(par(r,'b').v,2);
r=F.fit(X(0,10,11),X(0,10,11).map(v=>v<5?v:100),null,{model:'line',from:0,to:4});near(par(r,'b').v,1);assert.equal(r.n,5);
assert.match(F.fit([1,1],[1,2],null,{model:'line'}).bad,/same X/);assert.match(F.fit([1,2,3],[1,2,3],null,{model:'own',expr:'a*sin(b*x'}).bad,/bracket/);
for(const e of ['constructor(x)','alert(1)','x;1','this.x'])assert.throws(()=>{const q=F.formula(e);if(!q.names.length)return;throw Error('only a name')},e);
assert.equal(F.pm(1.23456,.0123),'1.235 ± 0.012');

// ---- outliers: distance from the fit in SD, in units and in percent, and the modified z-score
const z=F.zscores([1,2,3,4,100]);near(z[4],.6745*97,1e-9);near(z[0],-.6745*2,1e-9);assert.ok(F.zscores([5,5,5,5,9])[4]>3.5,'more than half alike');
const ox=X(0,40,21),oy=ox.map(v=>1.8+.74*v+gauss()*.3);oy[7]+=5;oy[16]-=4;const out=o=>F.analyse(ox,oy,null,{model:'line'},o,['mm','N']);
assert.deepEqual([...out({by:'fit',unit:'abs',k:2}).flags],[7,16]);assert.deepEqual([...out({by:'z'}).flags],[7,16]);const again=out({by:'z',refit:true});assert.deepEqual([...again.flags],[7,16]);assert.ok(again.fit.rmse<.45,'fitted again without them');near(par(again.fit,'b').v,.74,.03);
// ---- moving average readings count, logistic canonicalization & held params, manual mask, US date warning
const avg5=F.fit(X(0,1999,2000),X(0,1999,2000).map(v=>Math.sin(v/100)),null,{model:'avg',span:5});assert.equal(avg5.eq,'mean of 5 readings');
const lx=X(0,10,40),ly=lx.map(x=>2+8/(1+Math.exp((x-5)/.8))+Math.sin(x*13)*.15);
const lp=F.fit(lx,ly,null,{model:'logistic',start:{'y₀':10,A:-8,xc:5,w:.8}}),ln=F.fit(lx,ly,null,{model:'logistic',start:{'y₀':2,A:8,xc:5,w:-.8}});
near(par(ln,'y₀').se,par(lp,'y₀').se,1e-4,'canonicalized logistic SE matches');near(ln.band(0),lp.band(0),1e-4,'canonicalized logistic band matches');
const lf=F.fit(lx,ly,null,{model:'logistic',fix:{'y₀':2}});assert.equal(par(lf,'y₀').v,2,'held logistic y0 stays held');assert.equal(par(lf,'y₀').fixed,true);
const masked=F.analyse(ox,oy,null,{model:'line'},{mask:[[ox[7],oy[7]],[ox[16],oy[16]]]},['mm','N']);assert.deepEqual(masked.masked,[7,16]);assert.ok(masked.fit.rmse<.45,'masked points left out of fit');
const usd=D.tabulate(D.parseCsv('Date,Val\n03/15/2026,10\n03/16/2026,20\n03/17/2026,30\n'));assert.equal(usd.cols[0].kind,'text');assert.deepEqual(usd.usDates,['Date']);
// ---- changing a table: formulas
const P=new Function('PlotData','textHash',fs.readFileSync('src/shared/plot-prep.js','utf8')+';return PlotPrep')(D,x=>String(x.length)+x.slice(-40));
const T=(csv,key)=>Object.assign(D.tabulate(D.parseCsv(csv)),key&&{key}),col=(t,n)=>t.cols[P.find(t.cols,n)],vals=(t,n)=>col(t,n).vals.join(),calc=(t,e)=>P.run(t,[{k:'calc',name:'r',expr:e}]),of=(t,e)=>{const r=calc(t,e);assert.ok(!r.log[0].bad,`${e}: ${r.log[0].bad}`);return vals(r,'r')};
const m=T('Time (s),Torque (Nm),Speed (rpm),Name\n0,2,100,a\n1,4,200,b\n2,,300,b\n3,8,400,c\n');
assert.equal(of(m,'[Torque]*2'),'4,8,,16');assert.equal(of(m,'-2^2'),'-4,-4,-4,-4');assert.equal(of(m,'2^3^2'),'512,512,512,512');assert.equal(of(m,'2^-1'),'0.5,0.5,0.5,0.5');assert.equal(of(m,'torque × 2 − 1'),'3,7,,15');
assert.equal(of(m,'[Speed (rpm)]/max([Speed])'),'0.25,0.5,0.75,1');assert.equal(of(m,'mean([Torque])').slice(0,8),'4.666666');assert.equal(of(m,'if([Speed]>150 and [Name]="b",1,0)'),'0,1,1,0');assert.equal(of(m,'not [Speed]>150'),'1,0,0,0');
assert.equal(of(m,'total([Speed])'),'100,300,600,1000');assert.equal(of(m,'prev([Speed])'),',100,200,300');assert.equal(of(m,'change([Speed])'),',100,100,100');assert.equal(of(m,'slope([Speed],[Time])'),'100,100,100,100');assert.equal(of(m,'area([Speed],[Time])'),'0,150,400,750');assert.equal(of(m,'smooth([Speed],3)'),'150,200,300,350');assert.equal(of(m,'row'),'1,2,3,4');assert.equal(of(m,'round(pi,2)'),'3.14,3.14,3.14,3.14');
for(const [e,say] of [['[Nope]+1',/no column “Nope”/],['([Torque]',/bracket/],['[Torque]*',/stops early/],['constructor(1)',/not a function/],['alert(1)',/not a function/],['[Torque];1',/not understood/],['',/Write a formula/],['mean',/needs brackets/]])assert.match(calc(m,e).log[0].bad,say,e);
const day=T('When,V\n2026-10-05 10:00:00,1\n2026-10-05 10:00:30,2\n');assert.equal(of(day,'[When]'),'0,30','times count in seconds from the first');

// ---- each kind of step, and one that cannot be done says why and leaves the table as it was
const run=(t,...s)=>P.run(t,s),ok=(t,...s)=>{const r=run(t,...s),bad=r.log.find(l=>l.bad);assert.ok(!bad,bad?.bad);return r};
let q=ok(m,{k:'set',cells:{'2|Torque':'6','5|Time':'9'}});assert.equal(vals(q,'Torque'),'2,4,6,8,,');assert.equal(q.n,6);assert.equal(col(m,'Torque').vals[2],'','the file\'s own numbers are untouched');
assert.equal(vals(ok(m,{k:'keep',c:'Speed',o:'between',v:'150',v2:'300'}),'Time'),'1,2');assert.equal(vals(ok(m,{k:'keep',c:'Name',o:'is',v:'a, c'}),'Time'),'0,3');assert.equal(vals(ok(m,{k:'keep',c:'Name',o:'is',v:'b',out:1}),'Time'),'0,3');assert.equal(vals(ok(m,{k:'keep',c:'Torque',o:'full'}),'Time'),'0,1,3');
assert.equal(vals(ok(m,{k:'sort',c:'Speed',desc:1}),'Time'),'3,2,1,0');assert.equal(vals(ok(m,{k:'rows',rows:[[1,2]]}),'Time'),'0,3');assert.equal(vals(ok(m,{k:'rows',rows:[[1,2]],only:1}),'Time'),'1,2');assert.equal(ok(m,{k:'drop',cols:['Name','Speed']}).cols.length,2);
assert.equal(vals(ok(m,{k:'fill',how:'line'}),'Torque'),'2,4,6,8');assert.equal(vals(ok(m,{k:'fill',how:'prev',c:'Torque'}),'Torque'),'2,4,4,8');assert.equal(vals(ok(m,{k:'fill',how:'zero',c:'Torque'}),'Torque'),'2,4,0,8');
assert.equal(vals(ok(m,{k:'even',c:'Time',step:.5}),'Speed'),'100,150,200,250,300,350,400');q=ok(m,{k:'name',c:'Torque',name:'Load',unit:'Nm'},{k:'calc',name:'Half',expr:'[Load]/2'});assert.equal(vals(q,'Half'),'1,2,,4');
q=ok(m,{k:'group',by:['Name'],vals:['Speed'],how:['mean','sd','n']});assert.deepEqual(q.cols.map(c=>c.name),['Name','Speed','Speed SD','Readings']);assert.equal(vals(q,'Speed'),'100,250,400');assert.equal(vals(q,'Readings'),'1,2,1');near(col(q,'Speed SD').nums[1],70.7106781);assert.deepEqual(D.guess(q).slice(0,3),['x','y','e'],'a summary plots with its error bars');
q=ok(m,{k:'long',cols:['Torque','Speed'],name:'What',value:'Reading'});assert.equal(q.n,8);assert.equal(vals(q,'What'),'Torque,Torque,Torque,Torque,Speed,Speed,Speed,Speed');q=ok(q,{k:'wide',names:'What',vals:'Reading',by:'Time'});assert.equal(vals(q,'Speed'),'100,200,300,400','there and back');
q=ok(T('Part,Mass,Cost\nA,1,2\nB,3,4\n'),{k:'flip'});assert.deepEqual(q.cols.map(c=>c.name),['Part','A','B']);assert.equal(vals(q,'B'),'3,4');
q=run(m,{k:'keep',c:'Gone',o:'full'},{k:'calc',name:'r',expr:'[Time]+1'},{k:'sort',c:'Time',desc:1,off:1},{k:'nonsense'});assert.match(q.log[0].bad,/no column “Gone”/);assert.equal(vals(q,'r'),'1,2,3,4');assert.equal(q.log[2].off,1);assert.match(q.log[3].bad,/newer version/);assert.match(run(m,{k:'keep',c:'Speed',o:'gt',v:'9000'}).log[0].bad,/No row/);
const twice=T('Flow,A,Flow,B\n1,2,3,4\n');assert.equal(of(twice,'[Flow\u00a62]'),'3');

// ---- units, a spectrum with known peaks, and two tables together
for(const [a,b,v,want] of [['°C','°F',100,212],['°F','°C',32,0],['K','°C',273.15,0],['Nm','lbf·ft',1.3558179,1],['in','mm',1,25.4],['rpm','rad/s',60,2*Math.PI],['bar','kPa',1,100],['Wh','kJ',1,3.6]]){const got=P.convert(a,b)(v);assert.ok(Math.abs(got-want)<1e-5,`${v} ${a} is ${got} ${b}`)}
assert.equal(P.convert('Nm','V'),null);assert.match(run(m,{k:'unit',c:'Torque',unit:'V'}).log[0].bad,/does not turn into/);
q=ok(T('T (°C),T SD (°C)\n20,1\n25,2\n'),{k:'unit',c:'T',unit:'°F',all:1});assert.equal(vals(q,'T'),'68,77');assert.equal(vals(q,'T SD'),'1.8,3.6','a spread in degrees has no zero to shift');
q=ok(T('t (s),a (g)\n'+X(0,2,2001).map(t=>`${t},${2*Math.sin(2*Math.PI*50*t)+.5*Math.sin(2*Math.PI*120*t)+3}`).join('\n')),{k:'spec',x:'t',c:'a'});{const f=col(q,'Frequency'),a=q.cols[1],top=[...a.nums].map((v,i)=>[v,f.nums[i]]).sort((x,y)=>y[0]-x[0]);assert.equal(f.unit,'Hz');assert.ok(Math.abs(top[0][1]-50)<.6&&Math.abs(top[0][0]-2)<.3,'50 Hz at 2 g: '+top[0]);const side=[...a.nums].filter((_,i)=>Math.abs(f.nums[i]-120)<1);assert.ok(Math.abs(Math.max(...side)-.5)<.08)}
const extra=T('Speed (rpm),Temp (°C)\n100,20\n300,40\n','k2'),both=Object.assign({},m,{key:'k1'}),join=(s,o)=>P.run(both,[{d:'d2',s:'',name:'Temps',own:'Run',...s}],undefined,()=>o);
assert.equal(vals(join({k:'beside',on:'Speed'},extra),'Temp'),'20,,40,');assert.equal(vals(join({k:'beside',on:'Speed',between:1},extra),'Temp'),'20,30,40,');assert.match(join({k:'beside',on:'Speed'},undefined).log[0].bad,/not here any more/);assert.match(join({k:'beside',on:'Speed'},null).log[0].bad,/still being read/);assert.equal(vals(join({k:'beside',on:'Speed'},extra),'Temp'),'20,,40,','and once it has been read');
assert.equal(vals(join({k:'beside',on:'Speed'},T('Speed (rpm),Temp (°C)\n100,99\n','k3')),'Temp'),'99,,,','a changed table comes through');q=join({k:'under'},T('Torque (mNm),Speed (rpm)\n5000,500\n','k4'));assert.equal(vals(q,'Torque'),'2,4,,8,5','units are brought into line');assert.equal(vals(q,'Source'),'Run,Run,Run,Run,Temps');
{const big=T('a,b\n'+Array.from({length:1e5},(_,i)=>`${i},${i%97}`).join('\n'),'big'),at=Date.now();q=ok(big,{k:'calc',name:'s',expr:'smooth([b],101)*2'},{k:'keep',c:'a',o:'gt',v:'5000'},{k:'group',by:['b'],vals:['s'],how:['mean','max']});assert.equal(q.n,97);assert.ok(Date.now()-at<3000,'100,000 rows in '+(Date.now()-at)+' ms')}
console.log('PASS reading tables, fits against published values, your own formula, outliers, table steps, units, joins');
