// Random numbers and the samples behind the graph boxes. No drawing here, so tests can run it alone.
const Chance=(()=>{
  const tidy=v=>Number(v.toPrecision(12));
  // One result. A step makes every allowed value equally likely, both ends included.
  function draw(op,p,random){
    if(op==='dice')return 1+Math.floor(random()*p.sides);
    if(op==='random'){
      if(!(p.step>0))return p.min+random()*(p.max-p.min);
      return tidy(p.min+Math.floor(random()*(Math.floor((p.max-p.min)/p.step+1e-9)+1))*p.step);
    }
    const v=p.mean+p.sd*Math.sqrt(-2*Math.log(1-random()))*Math.cos(2*Math.PI*random());
    return p.step>0?tidy(Math.round(v/p.step)*p.step):v;
  }
  // Several dice in one go. `kept` marks the ones that count when only the best or worst do.
  function roll({sides,count=1,keep='all',keepN=1},random){
    const faces=Array.from({length:count},()=>draw('dice',{sides},random)), order=faces.map((_,i)=>i);
    if(keep==='high'||keep==='low')order.sort((a,b)=>(keep==='high'?faces[b]-faces[a]:faces[a]-faces[b])||a-b).splice(keepN);
    const kept=faces.map((_,i)=>order.includes(i));
    return {faces,kept,sum:faces.reduce((t,v,i)=>t+(kept[i]?v:0),0)};
  }
  // Bars for values between lo and hi. Values on a step get whole steps per bar, so no bar is favoured.
  function layout(lo,hi,{step=0,base=0,bars=0}={}){
    if(!(hi>lo)){const half=step>0?step/2:Math.max(.5,Math.abs(lo)*.05);return {x0:lo-half,w:half*2,n:1}}
    if(step>0){
      const i0=Math.floor((lo-base)/step+1e-9),count=Math.ceil((hi-base)/step-1e-9)-i0+1;
      if(count<=(bars||40))return {x0:base+(i0-.5)*step,w:step,n:count};
      const want=count/(bars||25);let k=Math.max(2,Math.round(want));
      for(const c of [count-1,count]){let best=null;for(let d=2;d<=count/8&&d<=want*1.7;d++)if(c%d===0&&d>=want*.6&&(best===null||Math.abs(d-want)<Math.abs(best-want)))best=d;if(best){k=best;break}}
      const rest=count%k;
      return {x0:base+i0*step,w:k*step,n:Math.floor(count/k)+(rest>k*.25?1:0)};
    }
    const n=bars||25;return {x0:lo,w:(hi-lo)/n,n};
  }
  const slot=(l,v)=>Math.min(l.n-1,Math.max(0,Math.floor((v-l.x0)/l.w+1e-9)));
  const LIMIT=200000;
  const fresh=()=>({data:[],lo:Infinity,hi:-Infinity,mean:0,sq:0,n:0,lay:null,counts:null,done:0});
  function add(m,v){
    if(m.n>=LIMIT)return;
    m.data.push(v);m.n++;m.lo=Math.min(m.lo,v);m.hi=Math.max(m.hi,v);
    const d=v-m.mean;m.mean+=d/m.n;m.sq+=d*(v-m.mean);
  }
  // Counts are kept between calls and redone only when the bars themselves change.
  function bars(m,shape,opt){
    const lo=Math.min(m.lo,shape?.lo??Infinity),hi=Math.max(m.hi,shape?.hi??-Infinity),sd=m.n>1?Math.sqrt(m.sq/(m.n-1)):0;
    if(!(hi>=lo))return {kind:'bars',x0:0,w:1,counts:[],n:0};
    const lay=layout(lo,hi,{step:shape?.step||0,base:shape?.base||0,bars:opt.bars}),same=m.lay&&m.lay.x0===lay.x0&&m.lay.w===lay.w&&m.lay.n===lay.n;
    if(!same){m.lay=lay;m.counts=Array(lay.n).fill(0);m.done=0}
    while(m.done<m.data.length)m.counts[slot(lay,m.data[m.done++])]++;
    const known=shape?.sd!==undefined,want=opt.curve??known;
    const curve=!want?null:known?{mean:shape.mean,sd:shape.sd}:sd>0?{mean:m.mean,sd,fitted:true}:null;
    return {kind:'bars',x0:lay.x0,w:lay.w,single:shape?.step===lay.w,counts:m.counts.slice(),n:m.n,mean:m.mean,sd,full:m.n>=LIMIT,last:m.n?slot(lay,m.data[m.n-1]):-1,curve:curve?.sd>0?curve:null};
  }
  return {draw,roll,layout,slot,fresh,add,bars,LIMIT};
})();
