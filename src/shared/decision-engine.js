// A drawing supplies the wiring. Only nodes with an explicit logic type participate.
// Time is supplied by the caller in monotonic milliseconds, including in tests.
const Decisions = (() => {
  const groups = {
    Controls: {switch:'Switch',button:'Momentary button',slider:'Slider',number:'Number',choice:'Dropdown',text:'Text',elapsed:'Elapsed time'},
    Gates: {and:'AND',or:'OR',not:'NOT',xor:'XOR',nand:'NAND',nor:'NOR',xnor:'XNOR'},
    Decisions: {threshold:'Threshold',compare:'Compare',range:'Inside range',outside:'Outside range',match:'Text equals',status:'Conditional text',select:'Choose number',lookup:'Lookup table',truth:'Truth table'},
    Maths: {add:'Sum',sub:'Subtract',mul:'Multiply',div:'Divide',min:'Minimum',max:'Maximum',avg:'Average',scale:'Scale + offset',percent:'Percentage',clamp:'Clamp',round:'Round'},
    Sequence: {latch:'Latch',onDelay:'On delay',offDelay:'Off delay',count:'Counter',rise:'Rising edge',fall:'Falling edge'},
    Outputs: {lamp:'Indicator',display:'Numeric display',gauge:'Gauge',warning:'Warning',label:'Text display'}
  };
  const names = Object.assign({}, ...Object.values(groups));
  const units = ['','s','ms','min','h','days','£','$','€','V','mV','A','mA','W','kW','Wh','kWh','°C','°F','K','rpm','Hz','bar','Pa','kg','mm','m','m/s','%'];
  const controls = Object.keys(groups.Controls);
  const bool = 'boolean', num = 'number', str = 'string';
  function type(op) {
    if (['choice','text','status','label'].includes(op)) return str;
    if (['slider','number','elapsed','count','display','gauge','select','lookup'].includes(op) || Object.hasOwn(groups.Maths,op)) return num;
    return bool;
  }
  function spec(op) {
    if (controls.includes(op)) return [0,0];
    if (['match','label'].includes(op)) return [1,1,str];
    if (op==='threshold') return [1,1,num];
    if (op==='compare') return [1,2,num];
    if (['sub','div','percent'].includes(op)) return [2,2,num];
    if (['add','mul','min','max','avg'].includes(op)) return [1,Infinity,num];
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
      .map(e=>({from:e.from,to:e.to}));
    return {id:d.id,nodes,links,scenarios:d.logicScenarios||[]};
  }
  const initial = c => c.op==='button'?false:c.op==='switch'?!!c.value:
    c.op==='choice'?(c.value||c.options?.[0]||''):c.op==='text'?String(c.value??''):Number(c.value??0);
  const format = (v,unit='') => v==null?'—':typeof v==='boolean'?(v?'On':'Off'):
    typeof v==='string'?v:/^[£$€]$/.test(unit)?unit+v.toFixed(2):Number(v.toFixed(5))+(unit?' '+unit:'');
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
      case 'lamp':case 'display':case 'gauge':case 'label':case 'warning':return a;
      default:throw Error('Unknown operation');
    }
  }
  function create(graph,start=0) {
    // Keep live property changes separate from saved defaults and deck exports.
    const nodes=new Map(graph.nodes.map(n=>[n.id,{...n,logic:{...n.logic}}])), inputs=new Map(), memory=new Map();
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
    for(const id of nodes.keys()) inputs.set(id,[]);
    for(const {from,to} of graph.links) if(nodes.has(from)&&nodes.has(to))inputs.get(to).push(from);
    const values=new Map(), errors=new Map(), levels=new Map(), history=[], settings=new Map();
    function tick(now) {
      const time=Math.max(0,now-start), visiting=new Set();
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
          const args=sources.map(k=>{
            const v=read(k);
            if(errors.has(k))throw Error(nodes.get(k).name+' · '+errors.get(k));
            if(typeof v!==expected)throw Error('Needs '+expected+' from '+nodes.get(k).name);
            return v;
          });
          levels.set(id,Math.max(0,...sources.map(k=>levels.get(k)+1)));
          if(['compare','add','sub','min','max','avg','percent'].includes(c.op)){
            const units=new Set(sources.map(k=>nodes.get(k).logic.unit).filter(Boolean));
            if(units.size>1)throw Error('Different units · convert with Scale first');
          }
          value=controls.includes(c.op)&&c.op!=='elapsed'?settings.get(id):calculate(c,args,memory.get(id),time);
          if(typeof value!==type(c.op)||(typeof value==='number'&&!Number.isFinite(value)))throw Error('Invalid value');
        } catch(e){errors.set(id,e.message.slice(0,200));value=undefined}
        visiting.delete(id);values.set(id,value);
        return value;
      }
      for(const id of nodes.keys())read(id);
      const last=history.at(-1);
      if(!last||time-last.time>=100||[...values].some(([k,v])=>nodes.get(k).logic.op!=='elapsed'&&v!==last.data.get(k))){
        history.push({time,data:new Map(values)});
        if(history.length>300)history.shift();
      }
    }
    // A scenario is sparse: inputs and thresholds it leaves out keep the drawing defaults.
    function reset(now,defaults={},thresholds={}) {
      start=now;history.length=0;settings.clear();clearThresholds();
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
        if(controls.includes(c.op)&&c.op!=='elapsed'){
          const v=initial(c), supplied=defaults&&Object.hasOwn(defaults,id)?defaults[id]:v;
          let value=c.op!=='button'&&typeof supplied===typeof v?supplied:v;
          if(c.op==='choice'&&!c.options?.includes(value))value=v;
          if(c.op==='slider'||c.op==='number'){
            if(value<c.min||value>c.max||!Number.isFinite(value))value=v;
            const steps=(value-c.min)/c.step;
            if(Math.abs(steps-Math.round(steps))>1e-7)value=v;
          }
          settings.set(id,value);
        }
      }
      tick(now);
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
      if(Object.hasOwn(groups.Gates,c.op))suffix=' ('+names[c.op]+')';
      return [n.name+suffix+' · '+(errors.get(id)||format(values.get(id),c.unit)),...inputs.get(id).map(k=>explain(k,seen))].filter(Boolean).join('\n');
    }
    reset(start);
    return {graph,nodes,inputs,settings,values,errors,levels,history,tick,reset,explain,overrides,setThreshold,clearThresholds};
  }
  return {groups,names,units,controls,type,spec,model,initial,format,create};
})();
