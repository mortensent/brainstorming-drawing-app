// How dice, number makers, timers and graphs look: live, on a phone, and as a still in the editors.
const Dice=(()=>{
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],sub=(a,b)=>a.map((v,i)=>v-b[i]),scale=(a,k)=>a.map(v=>v*k);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>scale(a,1/Math.hypot(...a));
  const mean=l=>scale(l.reduce((a,b)=>a.map((v,i)=>v+b[i])),1/l.length);
  const PHI=(1+Math.sqrt(5))/2,turns=l=>l.flatMap(([a,b,c])=>[[a,b,c],[c,a,b],[b,c,a]]),both=[1,-1];
  const cube=both.flatMap(x=>both.flatMap(y=>both.map(z=>[x,y,z])));
  const CORNERS={
    4:()=>[[1,1,1],[1,-1,-1],[-1,1,-1],[-1,-1,1]],6:()=>cube,
    8:()=>turns(both.map(v=>[v,0,0])),
    10:()=>[[0,0,1.2],[0,0,-1.2],...Array.from({length:10},(_,i)=>[Math.cos(i*Math.PI/5),Math.sin(i*Math.PI/5),(i%2?-1:1)*1.2*(1-Math.cos(Math.PI/5))/(1+Math.cos(Math.PI/5))])],
    12:()=>[...cube,...turns(both.flatMap(a=>both.map(b=>[0,a/PHI,b*PHI])))],
    20:()=>turns(both.flatMap(a=>both.map(b=>[0,a,b*PHI])))
  };
  const built={};
  // Faces are found from the corners: every plane with all other corners on one side.
  function solid(sides){
    if(built[sides]||!CORNERS[sides])return built[sides]||null;
    let P=CORNERS[sides]();const size=Math.max(...P.map(p=>Math.hypot(...p)));P=P.map(p=>scale(p,1/size));
    const faces=[];
    for(let i=0;i<P.length;i++)for(let j=i+1;j<P.length;j++)for(let k=j+1;k<P.length;k++){
      let n=cross(sub(P[j],P[i]),sub(P[k],P[i]));if(Math.hypot(...n)<1e-6)continue;
      n=unit(n);if(dot(n,P[i])<0)n=scale(n,-1);
      const d=dot(n,P[i]);if(P.some(p=>dot(n,p)>d+1e-6)||faces.some(f=>dot(f.n,n)>1-1e-6))continue;
      const on=P.filter(p=>dot(n,p)>d-1e-6),c=mean(on);
      const far=on.reduce((a,b)=>Math.hypot(...sub(b,c))>Math.hypot(...sub(a,c))+1e-6?b:a);
      let up=unit(sub(far,c));const right0=cross(up,n);
      on.sort((a,b)=>Math.atan2(dot(sub(a,c),up),dot(sub(a,c),right0))-Math.atan2(dot(sub(b,c),up),dot(sub(b,c),right0)));
      if(sides===6)up=unit(sub(mean([on[0],on[1]]),c));
      const inner=Math.min(...on.map((a,q)=>{const e=unit(sub(on[(q+1)%on.length],a)),v=sub(c,a);return Math.hypot(...sub(v,scale(e,dot(v,e))))}));
      faces.push({n,c,up,right:cross(up,n),on,inner});
    }
    return built[sides]=faces;
  }
  const spin=(axis,a)=>{const [x,y,z]=unit(axis),c=Math.cos(a),s=Math.sin(a),t=1-c;return [[t*x*x+c,t*x*y-s*z,t*x*z+s*y],[t*x*y+s*z,t*y*y+c,t*y*z-s*x],[t*x*z-s*y,t*y*z+s*x,t*z*z+c]]};
  const by=(M,v)=>M.map(r=>dot(r,v)),times=(A,B)=>A.map(r=>[0,1,2].map(j=>r[0]*B[0][j]+r[1]*B[1][j]+r[2]*B[2][j]));
  const TILT={4:[.12,-.18],6:[.42,-.5],8:[.1,-.12],10:[.05,-.1],12:[.1,-.14],20:[.06,-.08]};
  const PIPS={1:[[0,0]],2:[[-1,-1],[1,1]],3:[[-1,-1],[0,0],[1,1]],4:[[-1,-1],[1,-1],[-1,1],[1,1]],5:[[-1,-1],[1,-1],[0,0],[-1,1],[1,1]],6:[[-1,-1],[1,-1],[-1,0],[1,0],[-1,1],[1,1]]};
  const r2=v=>Math.round(v*100)/100;
  // One frame, in a -50…50 square. `turn` is what is left of the tumble; none when it has landed.
  function draw(sides,value,turn=null,colour='#6366f1'){
    const faces=solid(sides),fill=`style="fill:${colour}"`;
    if(!faces){
      const w=turn?Math.abs(Math.cos(turn.angle)):1,label=String(value??'?');
      return `<g transform="scale(${r2(Math.max(.06,w))},1)"><circle r="44" ${fill}/><circle r="37" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="2"/><text y="1" text-anchor="middle" dominant-baseline="central" fill="#fff" font-size="${label.length>3?22:label.length>2?28:36}" font-weight="700">${esc(label)}</text></g>`;
    }
    const at=faces[((value||sides)-1)%faces.length],[tx,ty]=TILT[sides];
    let M=times(times(spin([1,0,0],tx),spin([0,1,0],ty)),[at.right,at.up,at.n]);
    if(turn)M=times(spin(turn.axis,turn.angle),M);
    const R=sides===4?56:sides===6?52:48;let out='';
    const mid=sides===4?by(M,at.c):[0,0,0];
    faces.forEach((f,i)=>{
      const n=by(M,f.n);if(n[2]<=.02)return;
      const p=v=>{const q=by(M,v);return [r2((q[0]-mid[0])*R),r2(-(q[1]-mid[1])*R)]};
      const pts=f.on.map(p).join(' '),light=Math.max(0,Math.min(1,.35*n[0]*-1+.5*n[1]+.72*n[2]));
      out+=`<polygon points="${pts}" ${fill}/><polygon points="${pts}" fill="${light>.7?'#fff':'#000'}" fill-opacity="${r2(light>.7?(light-.7)*.5:(.7-light)*.62)}" stroke="#fff" stroke-opacity=".55" stroke-width="1.1" stroke-linejoin="round"/>`;
      const c=p(f.c),a=by(M,f.right),b=by(M,f.up),k=f.inner*R,m=[a[0],-a[1],-b[0],b[1]].map(r2).join(' ');
      if(sides===6)out+=`<g transform="matrix(${m} ${c})" fill="#fff">${PIPS[i+1].map(([x,y])=>`<circle cx="${r2(x*k*.52)}" cy="${r2(y*k*.52)}" r="${r2(k*.17)}"/>`).join('')}</g>`;
      else out+=`<text transform="matrix(${m} ${c})" text-anchor="middle" dominant-baseline="central" fill="#fff" font-weight="700" font-size="${r2(k*(sides>9?1.15:1.35))}">${i+1}${sides>8&&(i===5||i===8)?'.':''}</text>`;
    });
    return out;
  }
  return {solid,draw};
})();
const CALM=matchMedia('(prefers-reduced-motion:reduce)');
// Axis marks at round numbers.
function axisTicks(lo,hi,want){
  if(!(hi>lo))return [lo];
  const raw=(hi-lo)/want,p=10**Math.floor(Math.log10(raw)),step=[1,2,2.5,5,10].map(k=>k*p).find(s=>s>=raw*.999),out=[];
  for(let v=Math.ceil(lo/step-1e-9)*step;v<=hi+step*1e-6;v+=step)out.push(Number(v.toPrecision(10)));
  return out;
}
const CHART_LINES=['#6366f1','#0ea5a4','#e59a26','#db2777'];
const shortNumber=v=>Math.abs(v)>=1e5?Number((v/1000).toFixed(0))+'k':String(Number(v.toPrecision(6)));
// A graph as SVG, w by h. Used live, in the stack on phones, and for stills.
function chartSVG(c,w,h,colour='#6366f1'){
  const L=34,B=20,T=8,R=8,W=w-L-R,H=h-T-B,f=v=>Math.round(v*10)/10,X0=L,Y0=T+H;
  const frame=body=>`<svg class="live-graph" viewBox="0 0 ${w} ${h}" width="100%" height="100%" role="img">${body}</svg>`;
  const yAxis=(lo,hi,whole)=>axisTicks(lo,hi,Math.max(2,Math.round(H/38))).filter(v=>!whole||Number.isInteger(v)).map(v=>{const y=f(Y0-(v-lo)/(hi-lo||1)*H);return `<path d="M${X0} ${y}H${X0+W}" class="grid"/><text x="${X0-5}" y="${y}" text-anchor="end" dominant-baseline="central">${shortNumber(v)}</text>`}).join('');
  const line=`<path d="M${X0} ${Y0}H${X0+W}" class="axis"/>`,empty=`<text x="${X0+W/2}" y="${T+H/2}" text-anchor="middle" class="none">`;
  if(!c)return frame(line);
  if(c.kind==='bars'){
    const n=c.counts.length,lo=c.x0,hi=c.x0+c.w*(n||1),x=v=>X0+(v-lo)/(hi-lo||1)*W;
    const pdf=v=>c.n*c.w*Math.exp(-((v-c.curve.mean)**2)/(2*c.curve.sd**2))/(c.curve.sd*Math.sqrt(2*Math.PI));
    const top=Math.max(4,...c.counts,c.curve?pdf(c.curve.mean):0)*1.06,bar=W/(n||1),gap=bar>7?Math.min(3,bar*.14):0;
    const bars=c.counts.map((k,i)=>{const y=k/top*H;return k?`<rect x="${f(X0+i*bar+gap/2)}" y="${f(Y0-y)}" width="${f(Math.max(.6,bar-gap))}" height="${f(y)}" rx="${gap?1.5:0}" style="fill:${colour}" ${i===c.last?'class="last"':''}/>`:''}).join('');
    const marks=(c.single&&n<=W/22?c.counts.map((_,i)=>c.x0+c.w*(i+.5)):axisTicks(lo,hi,Math.max(2,Math.round(W/60)))).map(v=>`<text x="${f(x(v))}" y="${Y0+13}" text-anchor="middle">${shortNumber(v)}</text>`).join('');
    const curve=c.curve&&c.n?`<path class="curve" d="${Array.from({length:81},(_,i)=>{const v=lo+(hi-lo)*i/80;return (i?'L':'M')+f(x(v))+' '+f(Y0-pdf(v)/top*H)}).join('')}"/>`:'';
    return frame(yAxis(0,top,true)+bars+line+curve+(n?marks:'')+(c.n?'':empty+'No samples yet</text>'));
  }
  const all=c.series.flatMap(s=>s.points),xs=all.map(p=>p[0]),ys=all.map(p=>p[1]).filter(Number.isFinite);
  if(!ys.length)return frame(line+empty+'No samples yet</text>');
  let x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);if(x1===x0)x1=x0+1;
  const pad=(y1-y0)*.06||Math.max(.5,Math.abs(y0)*.05);y0-=pad;y1+=pad;
  const px=v=>f(X0+(v-x0)/(x1-x0)*W),py=v=>f(Y0-(v-y0)/(y1-y0)*H),several=c.series.length>1;
  const lines=c.series.map((s,i)=>{const col=several?CHART_LINES[i]:colour,p=s.points.filter(q=>Number.isFinite(q[1]));if(!p.length)return '';
    return `<path class="trace" style="stroke:${col}" d="${p.map((q,j)=>(j?'L':'M')+px(q[0])+' '+py(q[1])).join('')}"/><circle cx="${px(p.at(-1)[0])}" cy="${py(p.at(-1)[1])}" r="3" style="fill:${col}"/>`}).join('');
  return frame(yAxis(y0,y1)+line+axisTicks(x0,x1,Math.max(2,Math.round(W/70))).filter(v=>!c.each||Number.isInteger(v)).map(v=>`<text x="${px(v)}" y="${Y0+13}" text-anchor="middle">${shortNumber(v)}${c.each?'':' s'}</text>`).join('')+lines);
}
const chartKey=c=>!c?'':c.kind==='bars'?`<span>${c.n.toLocaleString('en-GB')} sample${c.n===1?'':'s'}${c.full?' · full':''}</span>${c.n>1?`<span>Mean ${Decisions.format(Number(c.mean.toPrecision(4)),c.unit)}</span><span>SD ${Decisions.format(Number(c.sd.toPrecision(3)),c.unit)}</span>`:''}${c.curve&&c.n?`<span class="ck-curve">${c.curve.fitted?'Fitted':'True'} bell curve</span>`:''}`
  :c.series.length>1?c.series.map((s,i)=>`<span><i style="background:${CHART_LINES[i]}"></i>${esc(s.name)}</span>`).join(''):`<span>${c.each?'Each new value':'Over time'}</span>`;
// "4D6 keep highest 3 + Strength"
function diceText(run,id){
  const c=run.nodes.get(id).logic,{sides,count,keep,keepN}=Decisions.pool(c),from=run.wired(id).bonus,add=c.bonus||0;
  return (count>1?count:'')+'D'+sides+(keep==='all'?'':' keep '+(keep==='high'?'highest':'lowest')+(keepN>1?' '+keepN:''))+
    (from!=null?' + '+run.nodes.get(from).name:add?(add<0?' − ':' + ')+Decisions.format(Math.abs(add)):'');
}
const plainDice=(run,id)=>{const c=run.nodes.get(id).logic;return Decisions.pool(c).count===1&&!c.bonus&&run.wired(id).bonus==null};
// All the dice of a box in w by h, as large as they fit. Those left out of the total are faint.
function diceGrid(run,id,w,h,colour,turns){
  const {sides,count,keep,keepN}=Decisions.pool(run.nodes.get(id).logic),got=run.faces?.(id),faces=got?.faces||Array(count).fill(sides),kept=got?.kept||faces.map((_,i)=>keep==='all'||i<keepN);
  let cols=1,cell=0;for(let k=1;k<=faces.length;k++){const s=Math.min(w/k,h/Math.ceil(faces.length/k));if(s>cell+.01){cell=s;cols=k}}
  const rows=Math.ceil(faces.length/cols);
  return faces.map((v,i)=>{const r=Math.floor(i/cols),inRow=r===rows-1?faces.length-r*cols:cols;
    return `<g class="die${kept[i]?'':' out'}" ${kept[i]?'':'opacity=".28"'} transform="translate(${(w/2+(i%cols-(inRow-1)/2)*cell).toFixed(1)} ${(h/2+(r-(rows-1)/2)*cell).toFixed(1)}) scale(${(cell/112).toFixed(3)})">${Dice.draw(sides,v,turns?.[i]||null,colour)}</g>`}).join('');
}
// Settings in a few words, shown on the box in the editors.
function chanceSummary(run,id){
  const c=run.nodes.get(id).logic,v=k=>run.setting(id,k),f=x=>Decisions.format(x,c.unit);
  if(c.op==='dice')return diceText(run,id);
  if(c.op==='random')return `${f(v('min'))} – ${f(v('max'))}${c.step>0?' in '+Decisions.format(c.step)+' steps':''}`;
  if(c.op==='normal')return `Mean ${f(v('mean'))} · SD ${f(v('sd'))}`;
  if(c.op==='pulse'){const r=v('rate');return r>=1?Decisions.format(r)+' per second':'Every '+Decisions.format(Number((1/r).toPrecision(4)))+' s'}
  return '';
}
const hasFace=op=>['dice','random','normal','pulse','histogram','plot'].includes(op);
// The live part of a box: press it, watch it. The host adds the name and the frame.
function liveFace(run,id,{change,readonly=false,colour,size}={}){
  const D=Decisions,c=run.nodes.get(id).logic,op=c.op,name=run.nodes.get(id).name,el=document.createElement('div');
  el.className='face face-'+op;let made=run.made(id),drawn='',frame=0,lastRoll=0;
  const fire=()=>{if(!readonly){run.fire(id);change?.()}};
  if(op==='dice')el.innerHTML=`<button type="button" aria-label="Roll ${esc(name)}"><svg viewBox="-54 -54 108 108"></svg></button>`;
  else if(op==='pulse')el.innerHTML=`<i class="beat"></i><small></small><button type="button"></button>`;
  else if(D.graphs.includes(op))el.innerHTML='<div class="plot-area"></div><div class="plot-key"></div><button type="button" class="face-clear" title="Clear the graph" aria-label="Clear the graph">↺</button>';
  else el.innerHTML='<output></output><small></small><button type="button">Generate</button>';
  const button=el.querySelector('button'),svg=el.querySelector('svg');
  if(readonly)button.disabled=true;
  button.onclick=()=>{if(readonly)return;if(op==='pulse'){run.settings.set(id,!run.settings.get(id));change?.()}else if(D.graphs.includes(op)){run.clear(id);drawn='';change?.()}else fire()};
  // One dice fills the box. Several, or one with something added, also show what they are and their total.
  const single=op==='dice'&&plainDice(run,id),[fw,fh]=op==='dice'&&!single?[size?.[0]||180,(size?.[1]||90)+8]:[];
  if(fw)svg.setAttribute('viewBox',`0 0 ${fw} ${fh}`);
  const frameOf=(v,turns)=>{
    if(single)return Dice.draw(Math.round(c.sides),v,turns?.[0]||null,colour);
    const err=run.errors.get(id),bad=err&&err!==D.waiting,rule=bad?err:diceText(run,id),total=v===undefined||turns||bad?'':' = '+D.format(v),fs=Math.min(fh*.2,20,fw/(textWidth(rule+total)||1)*.98),foot=Math.max(fs*1.25,fh*.16);
    return diceGrid(run,id,fw,fh-foot,colour,turns)+`<text class="dice-total" x="${fw/2}" y="${(fh-foot/2).toFixed(1)}" text-anchor="middle" dominant-baseline="central" style="font-size:${fs.toFixed(1)}px"><tspan class="rule">${esc(rule)}</tspan>${total?`<tspan class="sum">${esc(total)}</tspan>`:''}</text>`;
  };
  const still=v=>{cancelAnimationFrame(frame);svg.style.transform='';svg.innerHTML=frameOf(v)};
  function tumble(v){
    cancelAnimationFrame(frame);
    const now=performance.now(),gap=now-lastRoll;lastRoll=now;
    // Rolls arriving faster than a throw takes are shortened, then simply shown.
    const time=Math.min(900,gap*.85);if(CALM.matches||time<220||!el.isConnected){still(v);return}
    const throws=Array.from({length:D.pool(c).count},()=>({axis:[Math.random()-.5,Math.random()-.5,(Math.random()-.5)*.6].map(x=>x||.1),turns:(2.2+Math.random()*1.2)*Math.PI*2*Math.max(.35,time/900)}));
    const step=t=>{
      const p=Math.min(1,(t-now)/time),e=1-(1-Math.max(0,p))**3;
      svg.innerHTML=frameOf(v,p<1?throws.map(t=>({axis:t.axis,angle:(1-e)*t.turns})):null);
      svg.style.transform=p<1?`translateY(${-Math.abs(Math.sin(p*Math.PI*2.5))*(1-p)*16}%)`:'';
      if(p<1&&el.isConnected)frame=requestAnimationFrame(step);
    };
    frame=requestAnimationFrame(step);
  }
  function paint(){
    const v=run.values.get(id),n=run.made(id),err=run.errors.get(id),wait=err===D.waiting;
    if(op==='dice'){
      const f=run.faces(id),key=JSON.stringify([v,single?0:[f,diceText(run,id),err]]);
      if(n!==made&&v!==undefined)tumble(v);else if(key!==drawn)still(v);
      if(n!==made||key!==drawn)button.title=err&&!wait?err:v===undefined?'Click to roll':'Rolled '+(single?v:f.faces.map((x,i)=>f.kept[i]?x:'('+x+')').join(', ')+' · total '+D.format(v))+'. Click to roll again';
      drawn=key;
    }else if(op==='pulse'){
      const on=run.settings.get(id),text=on?'Stop':'Start';if(button.textContent!==text)button.textContent=text;
      button.setAttribute('aria-pressed',String(!!on));el.classList.toggle('on',!!v);el.classList.toggle('running',!!on&&run.setting(id,'rate')>4);
      const s=err||chanceSummary(run,id),small=el.querySelector('small');if(small.textContent!==s)small.textContent=s;
    }else if(D.graphs.includes(op)){
      const g=err&&!wait?null:run.chart(id),key=JSON.stringify(g)+(err||'');
      if(key!==drawn){drawn=key;const [w,h]=size||[340,170];el.querySelector('.plot-area').innerHTML=err&&!wait?`<p>${esc(err)}</p>`:chartSVG(g,w,h,colour);el.querySelector('.plot-key').innerHTML=chartKey(g)}
    }else{
      const out=el.querySelector('output'),s=err&&!wait?err:v===undefined?'—':D.format(v,c.unit);if(out.textContent!==s)out.textContent=s;
      const small=el.querySelector('small'),t=chanceSummary(run,id);if(small.textContent!==t)small.textContent=t;
      if(n!==made){const now=performance.now(),slow=now-lastRoll>400;lastRoll=now;if(slow&&!CALM.matches)out.animate?.([{opacity:.25,transform:'scale(.94)'},{opacity:1,transform:'none'}],{duration:180})}
    }
    made=n;
  }
  return {el,paint,dispose:()=>cancelAnimationFrame(frame)};
}
// Stills for the editors, w by h. The bell or trace is only a hint of what the box will show.
function chanceStill(run,id,w,h,colour){
  const c=run.nodes.get(id).logic;
  if(c.op==='dice'&&!plainDice(run,id)&&Decisions.pool(c).count>1)return diceGrid(run,id,w,h,colour);
  if(c.op==='dice')return `<svg x="0" y="0" width="${w}" height="${h}" viewBox="-54 -54 108 108">${Dice.draw(Math.round(c.sides),Math.round(c.sides),null,colour)}</svg>`;
  if(c.op==='histogram'){const s=run.inputs.get(id).length?run.chart(id):null,even=s&&!s.curve&&c.curve===undefined&&run.made(run.inputs.get(id)[0])!==undefined&&['dice','random'].includes(run.nodes.get(run.inputs.get(id)[0]).logic.op);
    const n=15,bar=w/n;return `<g style="fill:${colour};opacity:.45">${Array.from({length:n},(_,i)=>{const k=even?.62+((i*7)%5)*.05:Math.exp(-(((i-7)/3.1)**2)/2)*.92+.03;return `<rect x="${(i*bar+bar*.1).toFixed(1)}" y="${(h-k*h).toFixed(1)}" width="${(bar*.8).toFixed(1)}" height="${(k*h).toFixed(1)}" rx="1.5"/>`}).join('')}</g>`}
  if(c.op==='plot')return `<path fill="none" style="stroke:${colour};opacity:.6" stroke-width="2.5" stroke-linejoin="round" d="M0 ${h*.62} ${[.4,.7,.5,.85,.3,.45,.2,.5,.35,.6].map((v,i)=>`L${((i+1)*w/10).toFixed(1)} ${(v*h).toFixed(1)}`).join(' ')}"/>`;
  return '';
}
