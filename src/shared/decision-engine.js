// A drawing supplies the wiring. Only nodes with an explicit logic type participate.
// Time is supplied by the caller in monotonic milliseconds, including in tests.
const Decisions = (() => {
  const groups = {
    Controls: {switch:'Switch',button:'Momentary button',slider:'Slider',number:'Number',choice:'Dropdown',text:'Text',elapsed:'Elapsed time'},
    Gates: {and:'AND',or:'OR',not:'NOT',xor:'XOR',nand:'NAND',nor:'NOR',xnor:'XNOR'},
    Decisions: {threshold:'Threshold',compare:'Compare',range:'Inside range',outside:'Outside range',match:'Text equals',status:'Conditional text',select:'Choose number',ranges:'Ranges',lookup:'Lookup table',truth:'Truth table'},
    Maths: {add:'Sum',sub:'Subtract',mul:'Multiply',div:'Divide',min:'Minimum',max:'Maximum',avg:'Average',scale:'Scale + offset',percent:'Percentage',clamp:'Clamp',round:'Round'},
    Sequence: {latch:'Latch',onDelay:'On delay',offDelay:'Off delay',count:'Counter',rise:'Rising edge',fall:'Falling edge'},
    Chance: {dice:'Dice',random:'Random number',normal:'Normal distribution',pulse:'Repeat timer'},
    Graphs: {histogram:'Bar graph',plot:'Line graph'},
    Outputs: {lamp:'Indicator',display:'Numeric display',gauge:'Gauge',warning:'Warning',label:'Text display'}
  };
  const names = Object.assign({}, ...Object.values(groups));
  const units = ['','s','ms','min','h','days','£','$','€','V','mV','A','mA','mAh','W','kW','Wh','kWh','°C','°F','K','rpm','Hz','bar','Pa','kg','mm','m','m/s','%'];
  const controls = Object.keys(groups.Controls);
  // Boxes that make a new value when clicked, or when a wired On/Off signal turns on.
  const makers=['dice','random','normal'], graphs=['histogram','plot'];
  // Settings another box can supply, in the order an undescribed wire fills them.
  const linkable={slider:['max','min'],number:['max','min'],random:['max','min'],dice:['bonus'],normal:['mean','sd'],pulse:['rate']};
  // The dice in one box, with older drawings and odd numbers put right.
  const pool=c=>{const count=Math.min(20,Math.max(1,Math.round(c.count)||1)),keep=count>1&&['high','low'].includes(c.keep)?c.keep:'all';
    return {sides:Math.round(c.sides),count,keep,keepN:keep==='all'?count:Math.min(count,Math.max(1,Math.round(c.keepN)||1))}};
  // Rows of a Ranges box: {id,test,limit,to,text}. The first that fits wins, and `other` and `otherText`
  // cover the rest. A row gives its number, and its text to boxes that take text.
  const bands=c=>Array.isArray(c.bands)?c.bands:[];
  const slots=c=>c.op!=='ranges'?linkable[c.op]||[]:['value',...bands(c).map(b=>'limit-'+b.id),...bands(c).map(b=>'to-'+b.id),'to-else'];
  const waiting='No value yet';
  const bool = 'boolean', num = 'number', str = 'string';
  function type(op) {
    if (['choice','text','status','label'].includes(op)) return str;
    if (['slider','number','elapsed','count','display','gauge','select','lookup','ranges',...makers,...graphs].includes(op) || Object.hasOwn(groups.Maths,op)) return num;
    return bool;
  }
  // A dropdown gives its text, or its number, or its selection to another dropdown.
  const gives = (op,kind) => ['maker','tally'].includes(kind)?type(op)!==str||op==='choice':op==='choice'?[str,num,'choice'].includes(kind):op==='ranges'?[str,num].includes(kind):type(op)===kind;
  // Dropdown rows: {id,text,value}. Older drawings hold plain text, whose id is that text.
  const rows = c => (Array.isArray(c.options)?c.options:[]).map(o=>typeof o==='string'?{id:o,text:o}:
    {id:String(o.id),text:String(o.text??''),...(Number.isFinite(o.value)?{value:o.value}:{})});
  const findRow = (list,v) => list.find(r=>r.id===v)||list.find(r=>r.text===v);
  const sameText = (a,b) => a.trim().toLowerCase()===b.trim().toLowerCase();
  // Nearest allowed value: inside the limits and on a step.
  const fit = (step,{min,max},v) => {
    const base=Number.isFinite(min)?min:0;
    v=Math.min(max??Infinity,Math.max(min??-Infinity,v));
    if(step>0)v=Number((base+Math.round((v-base)/step)*step).toPrecision(14));
    return Math.min(max??Infinity,v);
  };
  function spec(op) {
    if (op==='choice') return [0,1,'choice'];
    if (makers.includes(op)) return [0,Infinity,'maker'];   // a trigger and its settings, checked when it runs
    if (Object.hasOwn(linkable,op)) return [0,linkable[op].length,num];
    if (op==='ranges') return [0,Infinity,num];
    if (['add','mul'].includes(op)) return [1,Infinity,'tally'];   // On counts as 1 and Off as 0
    if (op==='plot') return [1,4,num];
    if (op==='histogram') return [1,1,num];
    if (controls.includes(op)) return [0,0];
    if (['match','label'].includes(op)) return [1,1,str];
    if (op==='threshold') return [1,1,num];
    if (op==='compare') return [1,2,num];
    if (['sub','div','percent'].includes(op)) return [2,2,num];
    if (['min','max','avg'].includes(op)) return [1,Infinity,num];
    if (['range','outside','scale','clamp','round','lookup','display','gauge'].includes(op)) return [1,1,num];
    if (['latch','count'].includes(op)) return [1,2,bool];
    if (op==='truth') return [1,12,bool];
    if (Object.hasOwn(groups.Gates,op) && op!=='not') return [2,Infinity,bool];
    return [1,1,bool];
  }
  function model(d) {
    const nodes=d.nodes.filter(n=>n.logic).map(n=>({id:n.id,name:n.name,logic:n.logic}));
    const ids=new Set(nodes.map(n=>n.id));
    const links=d.edges.filter(e=>ids.has(e.from)&&ids.has(e.to)&&!e.logicOff)
      .map(e=>({from:e.from,to:e.to,...(e.logicRole?{role:e.logicRole}:{})}));
    return {id:d.id,nodes,links,scenarios:d.logicScenarios||[]};
  }
  const initial = c => c.op==='button'?false:['switch','pulse'].includes(c.op)?!!c.value:
    c.op==='choice'?((findRow(rows(c),c.value)||rows(c)[0])?.id||''):c.op==='text'?String(c.value??''):Number(c.value??0);
  // Whole amounts have no pennies, and long ones are grouped: £10,000 but £9.50.
  const money = (v,unit) => {const n=Math.round(Math.abs(v)*100)/100;return (v<0&&n?'-':'')+unit+n.toLocaleString('en-GB',{minimumFractionDigits:Number.isInteger(n)?0:2})};
  const format = (v,unit='') => v==null?'—':typeof v==='boolean'?(v?'On':'Off'):
    typeof v==='string'?v:/^[£$€]$/.test(unit)?money(v,unit):Number(v.toFixed(5))+(unit?' '+unit:'');
  function calculate(c, args, m, time) {
    const [a,b]=args, op=c.op, lo=c.min??0, hi=c.max??100;
    const rising=a===true && m.last===false, falling=a===false && m.last===true;
    m.last=a;
    switch(op) {
      case 'elapsed':return time/({ms:1,s:1000,min:60000,h:3600000,days:86400000}[c.unit]||1000);
      case 'and':case 'nand':return args.every(Boolean)===(op==='and');
      case 'or':case 'nor':return args.some(Boolean)===(op==='or');
      case 'xor':case 'xnor':return (args.filter(Boolean).length%2===1)===(op==='xor');
      case 'not':return !a;
      case 'threshold':case 'compare':{
        const x=b??c.limit??0, h=Math.max(0,c.band||0), d=m.on?h:0;
        return m.on=({'≥':a>=x-d,'>':a>x-d,'≤':a<=x+d,'<':a<x+d,'=':a===x,'≠':a!==x})[c.test||'≥'];
      }
      case 'range':case 'outside':return (a>=lo&&a<=hi)===(op==='range');
      case 'match':return a===c.match;
      case 'status':case 'select':return a?c.yes:c.no;
      case 'lookup':case 'truth':{
        const key=op==='truth'?args.map(Number).join(''):String(a);
        const row=c.rows?.find(r=>r[0]===key);
        if (!row) throw Error('No row for '+key);
        return row[1];
      }
      case 'add':return args.reduce((x,y)=>x+y,0);
      case 'sub':return a-b;
      case 'mul':return args.reduce((x,y)=>x*y,1);
      case 'div':case 'percent':if(!b)throw Error('Cannot divide by zero');return a/b*(op==='percent'?100:1);
      case 'avg':return args.reduce((x,y)=>x+y,0)/args.length;
      case 'min':return Math.min(...args);
      case 'max':return Math.max(...args);
      case 'scale':return a*c.factor+c.offset;
      case 'clamp':return Math.min(hi,Math.max(lo,a));
      case 'round':return Math.round(a);
      case 'latch':return m.on=b?false:!!(m.on||a);
      case 'count':return m.total=b?0:(m.total||0)+Number(rising);
      case 'rise':return rising;
      case 'fall':return falling;
      case 'onDelay':case 'offDelay':{
        const on=op==='onDelay';
        if(a!==on){m.since=null;m.armed=true;return a}
        if(!on&&!m.armed)return false;
        m.since??=time;
        return time-m.since>=c.seconds*1000?on:!on;
      }
      case 'histogram':case 'plot':case 'lamp':case 'display':case 'gauge':case 'label':case 'warning':return a;
      default:throw Error('Unknown operation');
    }
  }
  function create(graph,start=0,{random=Math.random}={}) {
    // Keep live property changes separate from saved defaults and deck exports.
    const nodes=new Map(graph.nodes.map(n=>[n.id,{...n,logic:{...n.logic}}])), inputs=new Map(), roles=new Map(), memory=new Map();
    const overrides=new Map();
    function setThreshold(id,patch){
      if(!nodes.has(id))return;
      Object.assign(nodes.get(id).logic,patch);
      overrides.set(id,patch);
    }
    function clearThresholds(){
      for(const n of graph.nodes)if(overrides.has(n.id))nodes.get(n.id).logic={...n.logic};
      overrides.clear();
    }
    for(const id of nodes.keys()){inputs.set(id,[]);roles.set(id,[])}
    for(const {from,to,role} of graph.links) if(nodes.has(from)&&nodes.has(to)){inputs.get(to).push(from);roles.get(to).push(role)}
    // Which connected box supplies which setting. An On/Off signal into a chance box is its trigger.
    function wired(id){
      const op=nodes.get(id)?.logic.op, keys=op?slots(nodes.get(id).logic):[], out=Object.fromEntries(keys.map(k=>[k,null])), rest=[];
      if(makers.includes(op))out.go=null;
      if(!keys.length&&!makers.includes(op))return out;
      inputs.get(id).forEach((k,i)=>{
        if(op==='ranges'){
          const uses=(roles.get(id)[i]||'').split(',').filter(Boolean);
          if(!uses.length)rest.push(k);
          for(const r of uses)if(keys.includes(r)&&out[r]===null)out[r]=k;
          return;
        }
        const r=roles.get(id)[i], signal=type(nodes.get(k).logic.op)===bool;
        if(signal){if(out.go===null)out.go=k}
        else if(keys.includes(r)&&out[r]===null)out[r]=k;else rest.push(k);
      });
      for(const k of rest){const free=keys.find(x=>out[x]===null);if(free)out[free]=k}
      return out;
    }
    const setting=(id,key,from=wired(id))=>from[key]==null?nodes.get(id).logic[key]:number(from[key])??nodes.get(id).logic[key];
    const limitFrom=id=>{const w=['slider','number','random'].includes(nodes.get(id)?.logic.op)?wired(id):{};return {min:w.min??null,max:w.max??null}};
    function limits(id){const from=limitFrom(id);return {min:setting(id,'min',from),max:setting(id,'max',from)}}
    // A dropdown wired from another takes its rows and its selection from there. Only the numbers are its own.
    const bandText=(id,row)=>{
      const b=bands(nodes.get(id).logic).find(b=>b.id===row), w=wired(id), from=w['limit-'+row];
      return b?(b.test||'<')+' '+(from==null?format(b.limit,nodes.get(w.value)?.logic.unit):nodes.get(from).name):'otherwise';
    };
    // What a box supplies to a Ranges cell, or the number typed there.
    function supply(from,fixed){
      if(from==null)return fixed??0;
      const n=nodes.get(from), err=errors.get(from);
      if(err===waiting)throw Error(waiting);
      if(err)throw Error(n.name+' · '+err);
      const v=number(from);
      if(typeof v!=='number')throw Error(n.logic.op==='choice'?'“'+values.get(from)+'” has no value in '+n.name:'Needs number from '+n.name);
      return v;
    }
    function pickBand(id){
      const c=nodes.get(id).logic, w=wired(id), list=bands(c);
      if(w.value===null)throw Error('Connect a value');
      const v=supply(w.value), at=list.map(b=>supply(w['limit-'+b.id],b.limit));
      for(let i=1;i<at.length;i++)if(at[i]<at[i-1]){
        const say=j=>{const k=w['limit-'+list[j].id];return (k===null?'':nodes.get(k).name+' ')+format(at[j],nodes.get(w.value).logic.unit)};
        throw Error('Limits out of order · '+say(i-1)+' is above '+say(i));
      }
      return list.find((b,i)=>b.test==='≤'?v<=at[i]:v<at[i])?.id??'else';
    }
    const band=id=>{try{return nodes.get(id)?.logic.op==='ranges'?pickBand(id):null}catch{return null}};
    const wordOf=(id,row)=>{const c=nodes.get(id).logic;return String((row==='else'?c.otherText:bands(c).find(b=>b.id===row)?.text)??'').trim()};
    const word=id=>{const row=band(id);return row===null?'':wordOf(id,row)};
    // Only the row in use has to have a result. The others may still be waiting for theirs.
    function ranged(id){
      const c=nodes.get(id).logic, w=wired(id), used=Object.values(w), unit=k=>nodes.get(k)?.logic.unit;
      const mixed=(result,own)=>new Set([own,...Object.keys(w).filter(k=>k.startsWith('to-')===result).map(k=>unit(w[k]))].filter(Boolean)).size>1;
      if(inputs.get(id).some(k=>!used.includes(k)))throw Error('A connection is not used · choose its place in Details');
      if(mixed(false)||mixed(true,c.unit))throw Error('Different units · convert with Scale first');
      const row=pickBand(id);
      return supply(w['to-'+row],row==='else'?c.other:bands(c).find(b=>b.id===row).to);
    }
    const follows=id=>nodes.get(id)?.logic.op==='choice'?(inputs.get(id)||[]).find(k=>nodes.get(k)?.logic.op==='choice')??null:null;
    function rowsOf(id,seen=new Set()){
      const own=rows(nodes.get(id).logic), from=follows(id);
      if(from===null||seen.has(id))return own;
      seen.add(id);
      const lead=rowsOf(from,seen);
      return lead.map(({id:key,text})=>{
        const mine=own.find(r=>sameText(r.text,text))||own.find(r=>r.id===key&&!lead.some(x=>sameText(x.text,r.text)));
        return {id:key,text,...(mine&&'value' in mine?{value:mine.value}:{})};
      });
    }
    const row=id=>rowsOf(id).find(r=>r.text===values.get(id));
    const number=id=>nodes.get(id)?.logic.op==='choice'?row(id)?.value:values.get(id);
    const rowLabel=(id,r)=>{const c=nodes.get(id).logic;return !r?'—':r.text+(r.value===undefined||c.hideValues?'':' · '+format(r.value,c.unit))};
    // What to print for a box: a dropdown shows its text and its number.
    const show=id=>{const n=nodes.get(id);if(n.logic.op==='ranges'&&values.get(id)!=null&&word(id))return word(id)+' · '+format(values.get(id),n.logic.unit);return n.logic.op==='choice'&&values.get(id)!=null?rowLabel(id,row(id)):format(values.get(id),n.logic.unit)};
    const label=(id,v)=>nodes.get(id).logic.op==='choice'?rowLabel(id,findRow(rowsOf(id),v)):format(v,nodes.get(id).logic.unit);
    // The option a Text equals box looks for. Its id survives a rename.
    const matched=id=>{const c=nodes.get(id).logic,list=rowsOf(inputs.get(id)[0]);return list.find(r=>r.id===c.matchId)||list.find(r=>r.text===c.match)||(c.matchId?undefined:list.find(r=>r.id===c.match))};
    const sample=id=>{const n=nodes.get(id);return n.logic.op==='choice'?number(id)??null:values.get(id)};
    const values=new Map(), errors=new Map(), levels=new Map(), history=[], settings=new Map(), asked=new Set();
    const timers=graph.nodes.filter(n=>n.logic.op==='pulse').map(n=>n.id);
    // Each on and each off of a repeat timer is its own step of the whole diagram, at its own time.
    // So two dice on one timer land together, and every roll reaches the graph however fast they come.
    function tick(now) {
      const time=Math.max(0,now-start);
      for(const id of timers){const m=memory.get(id);if(!settings.get(id)){m.next=null;m.on=false}else m.next??=time}
      for(let left=4000;;){
        const next=Math.min(...timers.map(id=>memory.get(id).next??Infinity));
        if(!(next<=time))break;
        const slow=!left--;   // far behind, after the page was asleep: carry on from now
        for(const id of timers){
          const m=memory.get(id);if(m.next===null||m.next>next+1e-6)continue;
          const rate=setting(id,'rate');m.on=!m.on;m.next=(slow?time:next)+500/Math.min(1000,rate>0?rate:1);
        }
        pass(next,false);
        if(slow){for(const id of timers){const m=memory.get(id);if(m.next!==null&&m.next<=time)m.next=time+1}break}
      }
      pass(time,true);
    }
    function make(id,c,from) {
      const m=memory.get(id), signal=from.go==null?undefined:errors.has(from.go)?undefined:values.get(from.go);
      const go=asked.has(id)||(signal===true&&m.signal===false);
      m.signal=signal;
      const p={step:c.step,...(c.op==='dice'?pool(c):{})};
      for(const k of linkable[c.op]||[])p[k]=setting(id,k,from);
      if(c.op==='dice'&&!(p.sides>=2))throw Error('A dice needs at least 2 sides');
      if(c.op==='random'&&p.min>p.max)throw Error('Minimum '+format(p.min,c.unit)+' is above maximum '+format(p.max,c.unit));
      if(c.op==='normal'&&p.sd<0)throw Error('The standard deviation is below zero');
      if(go){if(c.op==='dice')m.rolled=Chance.roll(p,random);else m.value=Chance.draw(c.op,p,random);m.made=(m.made||0)+1}
      // What is added follows its source, so the dice on show and the number added always make the total.
      if(m.rolled)m.value=m.rolled.sum+(p.bonus??0);
      if(m.value===undefined)throw Error(waiting);
      return [m.value,go];
    }
    // What is known about a signal before any samples: its ends, its step and its true mean and spread.
    function shape(id,depth=0) {
      const n=nodes.get(id), c=n?.logic, src=inputs.get(id);
      if(!c||depth>12)return null;
      if(c.op==='dice'){const p=pool(c),add=setting(id,'bonus')??0;return {lo:p.keepN+add,hi:p.keepN*p.sides+add,step:1,base:add}}
      if(c.op==='random'){const l=limits(id);return {lo:l.min,hi:l.max,step:c.step||0,base:l.min}}
      if(c.op==='normal'){const mean=setting(id,'mean'),sd=setting(id,'sd');return {lo:mean-4*sd,hi:mean+4*sd,step:c.step||0,base:0,mean,sd}}
      if(!['add','sub','avg','round','scale','display','gauge',...graphs].includes(c.op))return null;
      const all=src.map(k=>shape(k,depth+1));
      if(!all.length||all.some(s=>!s))return null;
      const [a,b]=all;
      if(c.op==='display'||c.op==='gauge'||graphs.includes(c.op))return a;
      if(c.op==='round')return {lo:Math.round(a.lo),hi:Math.round(a.hi),step:1,base:0};
      if(c.op==='scale'){const e=[a.lo*c.factor+c.offset,a.hi*c.factor+c.offset];return {lo:Math.min(...e),hi:Math.max(...e),step:a.step*Math.abs(c.factor),base:a.base*c.factor+c.offset,...(a.sd===undefined?{}:{mean:a.mean*c.factor+c.offset,sd:a.sd*Math.abs(c.factor)})}}
      const k=c.op==='avg'?1/all.length:1, sum=key=>all.reduce((x,s)=>x+s[key],0)*k;
      const least=Math.min(...all.map(s=>s.step)), whole=least>0&&all.every(s=>Math.abs(s.step/least-Math.round(s.step/least))<1e-6);
      const out={step:whole?least*k:0,base:c.op==='sub'?a.base-b.base:sum('base')};
      if(all.every(s=>s.sd!==undefined)&&new Set(src).size===src.length&&src.every(x=>nodes.get(x).logic.op==='normal')){
        const mean=c.op==='sub'?a.mean-b.mean:sum('mean'), sd=Math.sqrt(all.reduce((x,s)=>x+s.sd*s.sd,0))*k;
        return {...out,mean,sd,lo:mean-4*sd,hi:mean+4*sd};
      }
      return c.op==='sub'?{...out,lo:a.lo-b.hi,hi:a.hi-b.lo}:{...out,lo:sum('lo'),hi:sum('hi')};
    }
    const chancy=(id,seen=new Set())=>!seen.has(id)&&!!seen.add(id)&&(makers.includes(nodes.get(id).logic.op)||inputs.get(id).some(k=>chancy(k,seen)));
    // A graph takes a sample when something new reaches it, even if the number is the same as before.
    function collect(id,fresh,time,final) {
      const m=memory.get(id), src=inputs.get(id), c=nodes.get(id).logic;
      if(errors.has(id))return;
      if(c.op==='histogram'){
        const key=JSON.stringify(shape(src[0]));
        if(!m.data||m.key!==key){Object.assign(m,Chance.fresh());m.key=key}   // different odds: start the graph again
        if(fresh.has(src[0]))Chance.add(m,values.get(src[0]));
        return;
      }
      m.each??=chancy(id);m.points??=src.map(()=>[]);
      if(!(src.some(k=>fresh.has(k))||(!m.each&&final&&!(time-m.at<100))))return;
      m.at=time;m.count=(m.count||0)+1;
      src.forEach((k,i)=>{const list=m.points[i];list.push([m.each?m.count:time/1000,values.get(k)]);if(list.length>(m.each?200:600))list.shift()});
    }
    // The makers whose new values change this one directly.
    const rollers=(id,seen=new Set(),out=new Set())=>{if(!seen.has(id)){seen.add(id);if(makers.includes(nodes.get(id).logic.op))out.add(id);else for(const k of inputs.get(id))rollers(k,seen,out)}return out};
    // Everything set by hand that changes how likely each row is. Triggers and clocks do not.
    function odds(id){
      const w=wired(id), seen=new Set(), out=[];
      const visit=k=>{
        if(k==null||seen.has(k))return;seen.add(k);
        const {op,test,limit}=nodes.get(k).logic;
        if(makers.includes(op)){const from=wired(k);for(const s of linkable[op])visit(from[s]);return}
        if(['button','pulse','elapsed'].includes(op))return;
        if(['threshold','compare'].includes(op))out.push(k,test,limit);
        if(controls.includes(op))out.push(k,values.get(k));
        inputs.get(k).forEach(visit);
      };
      for(const [key,k] of Object.entries(w))if(!key.startsWith('to-'))visit(k);
      return JSON.stringify(out);
    }
    const byChance=id=>{const v=nodes.get(id)?.logic.op==='ranges'?wired(id).value:null;return v!=null&&rollers(v).size>0}, counts=id=>byChance(id)&&!nodes.get(id).logic.hideShare;
    // One count per new value, kept for as long as the odds stay the same.
    function tally(id,fresh){
      if(!counts(id))return;
      const m=memory.get(id), key=odds(id);
      if(m.odds!==key){m.odds=key;m.tally=null}
      const from=wired(id).value, row=[...rollers(from)].some(k=>fresh.has(k))&&!errors.has(from)?band(id):null;
      if(row!==null){m.tally??={n:0,rows:{}};m.tally.n++;m.tally.rows[row]=(m.tally.rows[row]||0)+1}
    }
    // How often each row came up: {n, rows, dice}, or null when nothing here is left to chance.
    const share=id=>remote?remote.shares.get(id)||null:counts(id)?{n:0,rows:{},...memory.get(id).tally,dice:[...rollers(wired(id).value)].every(k=>nodes.get(k).logic.op==='dice')}:null;
    const faces=id=>remote?remote.faces.get(id)||null:memory.get(id)?.rolled||null;
    let remote=null;   // an audience window is sent what to show
    const made=id=>remote?remote.made.get(id)||0:memory.get(id)?.made||0;
    function chart(id) {
      if(remote)return remote.charts.get(id)||null;
      const n=nodes.get(id), c=n?.logic, m=memory.get(id), src=inputs.get(id);
      if(!graphs.includes(c?.op))return null;
      if(c.op==='histogram')return {...Chance.bars(m.data?m:Chance.fresh(),src.length?shape(src[0]):null,{bars:c.bars,curve:c.curve}),unit:nodes.get(src[0])?.logic.unit||''};
      return {kind:'line',each:m.each??chancy(id),unit:nodes.get(src[0])?.logic.unit||'',series:src.map((k,i)=>({name:nodes.get(k).name,points:(m.points?.[i]||[]).slice()}))};
    }
    function clear(id){const m=memory.get(id);if(!m)return;Object.assign(m,Chance.fresh());delete m.points;delete m.count;delete m.at;delete m.tally}
    const shared=()=>({probes:api.probes,faces:new Map([...nodes.keys()].filter(faces).map(id=>[id,faces(id)])),shares:new Map([...nodes.keys()].map(id=>[id,share(id)]).filter(([,s])=>s)),made:new Map([...nodes].filter(([,n])=>makers.includes(n.logic.op)).map(([id])=>[id,made(id)])),on:new Map(timers.map(id=>[id,settings.get(id)])),charts:new Map([...nodes].filter(([,n])=>graphs.includes(n.logic.op)).map(([id])=>[id,chart(id)]))});
    function pass(time,final) {
      const visiting=new Set(), fresh=new Set();
      values.clear();errors.clear();levels.clear();
      function read(id) {
        if(values.has(id))return values.get(id);
        if(visiting.has(id))throw Error('Circular connection');
        visiting.add(id);
        const n=nodes.get(id), c=n.logic, sources=inputs.get(id);
        let value;
        try {
          const [min,max,expected]=spec(c.op);
          if(sources.length<min||sources.length>max)throw Error('Expected '+min+(max===Infinity?' or more':max!==min?'–'+max:'')+' inputs');
          if(c.op==='ranges')sources.forEach(read);
          const args=c.op==='ranges'?[]:sources.map(k=>{
            const v=read(k), signal=expected==='maker'&&type(nodes.get(k).logic.op)===bool;
            if(errors.get(k)===waiting){if(signal)return undefined;throw Error(waiting)}
            if(errors.has(k))throw Error(nodes.get(k).name+' · '+errors.get(k));
            if(signal)return v;
            if(nodes.get(k).logic.op==='choice'){
              if(expected===str||expected==='choice')return v;
              if(expected!=='choice'){const x=number(k);if(x===undefined)throw Error('“'+v+'” has no value in '+nodes.get(k).name);return x}
            }
            if(expected===str&&nodes.get(k).logic.op==='ranges'){if(word(k)||c.op==='match')return word(k);const row=band(k);throw Error('No word for “'+(row===null?'?':bandText(k,row))+'” in '+nodes.get(k).name)}
            if(expected==='choice')throw Error('A dropdown can only follow another dropdown');
            if(expected==='tally'&&typeof v===bool)return Number(v);
            const want=['maker','tally'].includes(expected)?num:expected;
            if(typeof v!==want)throw Error('Needs '+want+' from '+nodes.get(k).name);
            return v;
          });
          levels.set(id,Math.max(0,...sources.map(k=>levels.get(k)+1)));
          if(['compare','add','sub','min','max','avg','percent'].includes(c.op)){
            const units=new Set(sources.map(k=>nodes.get(k).logic.unit).filter(Boolean));
            if(units.size>1)throw Error('Different units · convert with Scale first');
          }
          if(c.op==='choice')value=args.length?args[0]:findRow(rowsOf(id),settings.get(id))?.text??'';
          else if(makers.includes(c.op)){
            const from=wired(id), used=sources.filter(k=>type(nodes.get(k).logic.op)===bool), units=new Set([c.unit,...sources.map(k=>nodes.get(k).logic.unit)].filter(Boolean));
            if(used.length>1)throw Error('One trigger only · combine them with OR');
            if(sources.length-used.length>(linkable[c.op]?.length||0))throw Error('Too many inputs');
            if(units.size>1)throw Error('Different units · convert with Scale first');
            const [v,go]=make(id,c,from);value=v;if(go)fresh.add(id);
          }
          else if(c.op==='ranges')value=ranged(id);
          else if(c.op==='pulse'){value=!!memory.get(id).on}
          else if(args.length&&['slider','number'].includes(c.op)){
            const units=new Set([c.unit,...sources.map(k=>nodes.get(k).logic.unit)].filter(Boolean)), {min,max}=limits(id);
            if(units.size>1)throw Error('Different units · convert with Scale first');
            if(min>max)throw Error('Minimum '+format(min,c.unit)+' is above maximum '+format(max,c.unit));
            // The chosen setting is kept, so it returns when the limits allow it again.
            value=Math.min(max,Math.max(min,settings.get(id)));
          }
          else if(c.op==='match'&&nodes.get(sources[0]).logic.op==='choice')value=matched(id)?.id===row(sources[0])?.id&&!!matched(id);
          // A Ranges row is remembered by its place, so it can be renamed.
          else if(c.op==='match'&&c.matchId&&nodes.get(sources[0]).logic.op==='ranges'&&wordOf(sources[0],c.matchId))value=args[0]===wordOf(sources[0],c.matchId);
          else value=controls.includes(c.op)&&c.op!=='elapsed'?settings.get(id):calculate(c,args,memory.get(id),time);
          if(typeof value!==type(c.op)||(typeof value==='number'&&!Number.isFinite(value)))throw Error('Invalid value');
        } catch(e){errors.set(id,e.message.slice(0,200));value=undefined}
        visiting.delete(id);values.set(id,value);
        if(controls.includes(c.op)&&c.op!=='elapsed'){const m=memory.get(id);if('was' in m&&m.was!==value)fresh.add(id);m.was=value}
        else if(!makers.includes(c.op)&&sources.some(k=>fresh.has(k)))fresh.add(id);
        return value;
      }
      for(const id of nodes.keys())read(id);
      asked.clear();
      for(const [id,n] of nodes)if(graphs.includes(n.logic.op))collect(id,fresh,time,final);else if(n.logic.op==='ranges')tally(id,fresh);
      if(!final)return;
      const last=history.at(-1);
      if(!last||time-last.time>=100||[...values.keys()].some(k=>nodes.get(k).logic.op!=='elapsed'&&sample(k)!==last.data.get(k))){
        history.push({time,data:new Map([...values.keys()].map(k=>[k,sample(k)]))});
        if(history.length>300)history.shift();
      }
    }
    // A scenario is sparse: inputs and thresholds it leaves out keep the drawing defaults.
    function reset(now,defaults={},thresholds={}) {
      start=now;history.length=0;settings.clear();asked.clear();clearThresholds();
      for(const [id,patch] of Object.entries(thresholds||{})){
        const c=nodes.get(id)?.logic, next={};
        if(!c||!['threshold','compare'].includes(c.op))continue;
        if(['≥','>','≤','<','=','≠'].includes(patch?.test))next.test=patch.test;
        if(Number.isFinite(patch?.limit))next.limit=patch.limit;
        if(Object.keys(next).length)setThreshold(id,next);
      }
      for(const [id,n] of nodes){
        memory.set(id,{});
        const c=n.logic;
        if(controls.includes(c.op)&&c.op!=='elapsed'||c.op==='pulse'){
          const v=initial(c), supplied=defaults&&Object.hasOwn(defaults,id)?defaults[id]:v;
          let value=c.op!=='button'&&typeof supplied===typeof v?supplied:v;
          if(c.op==='choice')value=findRow(rows(c),value)?.id??v;
          if(c.op==='slider'||c.op==='number'){
            const linked=inputs.get(id).length>0;   // connected limits are applied as it runs
            if(!Number.isFinite(value)||!linked&&(value<c.min||value>c.max))value=v;
            const steps=(value-c.min)/c.step;
            if(!linked&&Math.abs(steps-Math.round(steps))>1e-7)value=v;
          }
          settings.set(id,value);
        }
      }
      // Everything settles once with timers off, so their first pulse is seen as a change.
      for(const id of timers)memory.get(id).next=settings.get(id)?0:null;
      pass(0,true);
    }
    function explain(id,seen=new Set()) {
      if(!nodes.has(id))return 'Missing decision';
      if(seen.has(id))return '';
      seen.add(id);
      const n=nodes.get(id), c=n.logic;
      const sources=inputs.get(id), unit=nodes.get(sources[0])?.logic.unit;
      let suffix='';
      if(c.op==='threshold'||c.op==='compare')suffix=' '+(c.test||'≥')+' '+(sources.length===2?nodes.get(sources[1]).name:format(c.limit,unit));
      if(['range','outside'].includes(c.op))suffix=' '+names[c.op]+' '+format(c.min,unit)+' – '+format(c.max,unit);
      if(['slider','number'].includes(c.op)&&sources.length){const l=limits(id);suffix=' ('+format(l.min,c.unit)+' – '+format(l.max,c.unit)+')'}
      if(c.op==='ranges'&&band(id))suffix=' ('+bandText(id,band(id))+')';
      if(Object.hasOwn(groups.Gates,c.op))suffix=' ('+names[c.op]+')';
      return [n.name+suffix+' · '+(errors.get(id)||show(id)),...inputs.get(id).map(k=>explain(k,seen))].filter(Boolean).join('\n');
    }
    reset(start);
    const api={probes:false,faces,share,byChance,word,wordOf,fire:id=>{if(makers.includes(nodes.get(id)?.logic.op))asked.add(id)},made,chart,clear,band,bandText,wired,setting,shared,alone:()=>{remote=null},receive:m=>{remote=m;api.probes=!!m.probes;for(const [id,v] of m.on)settings.set(id,v)},
      limits,limitFrom,rowsOf,row,number,follows,show,label,matched,graph,nodes,inputs,settings,values,errors,levels,history,tick,reset,explain,overrides,setThreshold,clearThresholds};
    return api;
  }
  return {pool,bands,makers,graphs,linkable,waiting,groups,names,units,controls,fit,gives,rows,findRow,sameText,type,spec,model,initial,format,create};
})();
