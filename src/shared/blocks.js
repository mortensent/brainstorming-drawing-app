// Shared palette and inspector for native diagram boxes in both editors.
function blockOptions(current='',prompt='Add block…'){
  return '<option value="">'+esc(prompt)+'</option>'+Object.entries(Decisions.groups).map(([title,ops])=>
    `<optgroup label="${title}">${Object.entries(ops).map(([key,label])=>
      `<option value="${key}" ${current===key?'selected':''}>${esc(label)}</option>`).join('')}</optgroup>`).join('');
}
function blockName(op,names){
  const base=Decisions.names[op],used=new Set(names);
  let label=base;
  for(let i=2;used.has(label);i++)label=base+' '+i;
  return label;
}
function blockConfig(op){
  const props={
    switch:{value:false},slider:{min:0,max:100,step:1,value:50},number:{min:0,max:100,step:1,value:0},
    choice:{options:['Low','High']},text:{value:'Standard'},elapsed:{unit:'s'},
    threshold:{test:'≤',limit:50,band:0},compare:{test:'≥',limit:0,band:0},
    range:{min:0,max:100},outside:{min:0,max:100},clamp:{min:0,max:100},gauge:{min:0,max:100},
    scale:{factor:1,offset:0},status:{yes:'Ready',no:'Blocked'},select:{yes:1,no:0},
    match:{match:'Standard'},warning:{message:'Review required'},percent:{unit:'%'},
    onDelay:{seconds:1},offDelay:{seconds:1},truth:{rows:[['0',false],['1',true]]},lookup:{rows:[['0',0],['1',100]]}
  };
  return {op,...props[op]};
}
// Keep wire anchors centred when switching to or from a compact operator.
function sizeSum(box,previous,next,slide=false){
  if((previous==='add')===(next==='add'))return;
  if(next==='add'){
    box.beforeSum={w:box.w,h:box.h};
    const side=slide?80:48;
    box.x+=(box.w-side)/2;box.y+=(box.h-side)/2;
    box.w=box.h=side;
  }else{
    const {w,h}=box.beforeSum||(slide?{w:250,h:112}:{w:190,h:74});
    box.x+=(box.w-w)/2;box.y+=(box.h-h)/2;
    box.w=w;box.h=h;
    delete box.beforeSum;
  }
}
function blockSummary(run,id){
  const n=run?.nodes.get(id);
  if(!n||n.logic.op==='add')return '';
  const rule=thresholdSummary(run,id);
  if(rule)return rule;
  const title=Decisions.names[n.logic.op];
  const result=run.errors.has(id)?'Check inputs':Decisions.format(run.values.get(id),n.logic.unit);
  return (title===n.name?'':title+' · ')+result;
}
function blockInspector({graph,id,scope,configure,rewire,rename,name}){
  const D=Decisions,run=D.create(graph),n=run.nodes.get(id),c=n?.logic,op=c?.op;
  const sources=run.inputs.get(id)||[], fixed=isThreshold(c,sources.length);
  const el=document.createElement('div');
  el.className='block-editor';
  const option=(key,label,v)=>`<option value="${esc(key)}" ${v===key?'selected':''}>${esc(label)}</option>`;
  el.innerHTML=`<label>Box type<select data-type>${blockOptions(fixed?'threshold':op,'Plain box')}</select></label>`;
  const q=sel=>el.querySelector(sel);
  q('[data-type]').onchange=e=>configure(e.target.value?blockConfig(e.target.value):null,true);
  for(const event of ['input','change','focusin','click','keydown'])el.addEventListener(event,e=>e.stopPropagation());
  if(!c)return el;
  const [min,max,kind]=D.spec(op);
  let html=`<label>Name<input data-block-name value="${esc(name)}" maxlength="90"></label>`;
  if(max){
    const count=Math.max(sources.length,min);
    const choices=graph.nodes.filter(a=>a.id!==id&&D.type(a.logic.op)===kind);
    const inputRow=i=>{
      const v=sources[i], label=['latch','count'].includes(op)&&i===1?'Reset':max===1?'Input':'Input '+(i+1);
      return `<label>${label}<select aria-label="${label}" data-source="${i}">${option('','Choose '+kind+' input…',v)}
        ${v&&!choices.some(a=>a.id===v)?option(v,'Incompatible · '+run.nodes.get(v)?.name,v):''}
        ${choices.map(a=>option(a.id,a.name,v)).join('')}</select></label>`;
    };
    for(let i=0;i<count;i++)html+=inputRow(i);
    if(count<max)html+=inputRow(count);
  }
  el.insertAdjacentHTML('beforeend',html);
  q('[data-block-name]').onchange=e=>{const value=e.target.value.trim();if(value)rename(value);else e.target.value=name};
  el.querySelectorAll('[data-source]').forEach(s=>s.onchange=()=>{
    const next=[...sources];next[+s.dataset.source]=s.value;rewire(next.filter(Boolean));
  });
  if(fixed){
    const editor=thresholdEditor(run,id,{scope,write:(patch,first)=>{
      configure({...n.logic,...patch},false,first);
      run.setThreshold(id,patch);run.tick(0);
    }});
    el.append(editor.el);
  }
  const field=(key,label,type='number')=>`<label>${label}<input data-prop="${key}" type="${type}" step="any" value="${esc(c[key]??0)}"></label>`;
  const select=(key,label,values)=>`<label>${label}<select data-prop="${key}">${values.map(v=>option(v,v||'Unitless',c[key])).join('')}</select></label>`;
  let more='';
  if(op==='switch')more+=`<label>Default<select data-prop="value">${option('off','Off',c.value?'on':'off')+option('on','On',c.value?'on':'off')}</select></label>`;
  if(['number','slider'].includes(op))more+=field('value','Value')+field('step','Increment');
  if(['slider','number','range','outside','clamp','gauge'].includes(op))more+=field('min','Minimum')+field('max','Maximum');
  if(D.type(op)==='number')more+=select('unit','Unit',op==='elapsed'?['s','ms','min','h','days']:D.units);
  if(op==='choice')more+=`<label>Options · first is default<input data-prop="options" value="${esc(c.options?.join(', '))}"></label>`;
  if(op==='text')more+=field('value','Default','text');
  if(op==='match')more+=field('match','Match text','text');
  if(op==='warning')more+=field('message','Warning','text');
  if(op==='compare'&&!fixed)more+=select('test','Comparison',['≥','>','≤','<','=','≠']);
  if(fixed||op==='compare')more+=field('band','Hysteresis');
  if(['select','status'].includes(op))for(const key of ['yes','no'])more+=field(key,key==='yes'?'When true':'When false',op==='select'?'number':'text');
  if(['onDelay','offDelay'].includes(op))more+=field('seconds','Delay in seconds');
  if(op==='scale')more+=field('factor','Multiply by')+field('offset','Then add');
  if(['truth','lookup'].includes(op))more+=`<label>Table · one input=result per line<textarea data-prop="rows">${esc(c.rows?.map(([k,v])=>k+'='+Number(v)).join('\n'))}</textarea></label>`;
  more+=`<label>Show only when<select data-prop="visible"><option value="">Always visible</option>${graph.nodes.filter(a=>a.id!==id&&D.type(a.logic.op)==='boolean').map(a=>option(a.id,a.name,c.visible)).join('')}</select></label>`;
  el.insertAdjacentHTML('beforeend',more+'<small role="alert"></small>');
  const alert=q('[role=alert]');
  if(!fixed)alert.textContent=run.errors.get(id)||blockSummary(run,id);
  for(const f of el.querySelectorAll('[data-prop]'))f.onchange=()=>{
    const key=f.dataset.prop;
    let value=f.type==='number'?f.valueAsNumber:f.value;
    if(f.type==='number'&&!Number.isFinite(value)){alert.textContent='Enter a number.';return}
    if(key==='value'&&op==='switch')value=value==='on';
    if(key==='options'){
      value=value.split(',').map(v=>v.trim()).filter(Boolean);
      if(!value.length){alert.textContent='Add an option.';return}
    }
    if(key==='rows'){
      const rows=[];
      for(const line of value.trim().split('\n')){
        const [k,v,...extra]=line.split('=').map(s=>s.trim());
        if(!k||!v||extra.length||!Number.isFinite(+v)||(op==='truth'?(!/^[01]+$/.test(k)||!/^[01]$/.test(v)):!Number.isFinite(+k))){
          alert.textContent='Use one input=result pair per line.';return;
        }
        rows.push([op==='truth'?k:String(+k),op==='truth'?v==='1':+v]);
      }
      value=rows;
    }
    const next={...c,[key]:value};
    if(next.min>=next.max||next.step<=0||next.band<0||next.seconds<0){alert.textContent='Check the limits and increment.';return}
    if(next.step){
      if(key==='value'&&(next.value<next.min||next.value>next.max)){alert.textContent='Value outside limits.';return}
      const steps=(Math.min(next.max,Math.max(next.min,next.value))-next.min)/next.step;
      const count=Math.min(Math.round(steps),Math.floor((next.max-next.min)/next.step+1e-8));
      next.value=Number((next.min+count*next.step).toPrecision(14));
    }
    if(fixed||f.tagName==='SELECT'){configure(next,true);return}
    // Keep the next field mounted when a click or Tab commits this edit.
    configure(next,false,true);
    Object.assign(c,next);
    if(next.step)q('[data-prop=value]').value=next.value;
    run.tick(0);
    alert.textContent=run.errors.get(id)||blockSummary(run,id);
  };
  return el;
}
const BLOCK_ICONS={switch:'◉',button:'●',slider:'↔',number:'#',choice:'▾',text:'T',elapsed:'◷',and:'∧',or:'∨',not:'¬',xor:'⊕',nand:'⊼',nor:'⊽',xnor:'⊙',threshold:'≤',compare:'≷',range:'↕',outside:'⇕',match:'=',status:'“ ”',select:'⑂',lookup:'▤',truth:'▦',add:'Σ',sub:'−',mul:'×',div:'÷',min:'↓',max:'↑',avg:'x̄',scale:'⤢',percent:'%',clamp:'][',round:'≈',latch:'⊓',onDelay:'⧖',offDelay:'⧗',count:'№',rise:'↗',fall:'↘',lamp:'☀',display:'8.8',gauge:'◔',warning:'⚠',label:'Aa'};
const COMMON_BLOCKS=['slider','switch','number','threshold','add','mul','and','or'];
// Common blocks first. A search or "All logic" shows the rest under headings.
function blockGrid(query='',current='',all=false,drag=false){
  const card=op=>`<button type="button" data-block="${op}" ${drag?'draggable="true"':''} class="${op===current?'on':''}"><b>${esc(BLOCK_ICONS[op]||'□')}</b>${esc(Decisions.names[op])}</button>`;
  if(!query&&!all)return `<h5 class="ins-h5">Inputs and logic</h5><div class="ui-grid">${COMMON_BLOCKS.map(card).join('')}<button type="button" data-all-blocks><b>…</b>All logic</button></div>`;
  return Object.entries(Decisions.groups).map(([title,ops])=>{
    const hits=Object.keys(ops).filter(op=>!query||(ops[op]+' '+title+' logic').toLowerCase().includes(query));
    return hits.length?`<h5 class="ins-h5">${title}</h5><div class="ui-grid">${hits.map(card).join('')}</div>`:'';
  }).join('');
}
// Box type is one choice, whether the box is a shape or a live block.
function boxTypePicker(at,{shapes,current,pickShape,pickBlock}){
  const el=document.createElement('div');let all=false;
  el.innerHTML='<input class="ui-search" placeholder="Search box types" aria-label="Search box types" autocomplete="off"><div></div>';
  const input=el.firstElementChild,list=el.lastElementChild;
  const paint=()=>{
    const q=input.value.trim().toLowerCase(),hits=shapes.filter(s=>!q||(s.label+' shape box').toLowerCase().includes(q));
    list.innerHTML=(hits.length?`<h5>Shapes</h5><div class="ui-grid">${hits.map(s=>`<button type="button" data-pick-shape="${esc(s.id)}" class="${s.id===current.shape&&!current.op?'on':''}">${s.icon}${esc(s.label)}</button>`).join('')}</div>`:'')+blockGrid(q,current.op,all)||'<p class="ui-none">Nothing matches.</p>';
  };
  input.oninput=paint;paint();
  el.onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.hasAttribute('data-all-blocks')){all=true;paint();return}
    UI.close();
    if(b.dataset.pickShape)pickShape(b.dataset.pickShape);else if(b.dataset.block)pickBlock(b.dataset.block);
  };
  return UI.open(at,el,{width:372,label:'Box type'});
}
// The one value people change most, edited beside or inside the box.
function quickValue(graph,id){
  const run=Decisions.create(graph),n=run.nodes.get(id);if(!n)return null;
  const c=n.logic,op=c.op,unit=run.nodes.get(run.inputs.get(id)[0])?.logic.unit||'';
  const fixed=isThreshold(c,run.inputs.get(id).length);
  const step=(d,label)=>`<button type="button" class="ui-step" data-step="${d}" aria-label="${label}">${d<0?'−':'＋'}</button>`;
  const result=()=>{
    if(run.errors.has(id))return `<span class="no" title="${esc(run.errors.get(id))}">Check input</span>`;
    return fixed?(run.values.get(id)?'<span class="ok">Pass</span>':'<span class="no">Fail</span>'):'';
  };
  let html='';
  if(fixed)html=`<select data-q="test" aria-label="Comparison">${['≤','<','≥','>','=','≠'].map(t=>`<option ${t===(c.test||'≥')?'selected':''}>${esc(t)}</option>`).join('')}</select>${step(-1,'Lower the limit')}<input data-q="limit" type="number" step="any" aria-label="Limit" value="${+c.limit||0}">${step(1,'Raise the limit')}${unit?'<small>'+esc(unit)+'</small>':''}<span data-result>${result()}</span>`;
  else if(op==='slider'||op==='number')html=`${step(-1,'Decrease')}<input data-q="value" type="number" step="any" aria-label="Value" value="${+c.value||0}">${step(1,'Increase')}${c.unit?'<small>'+esc(c.unit)+'</small>':''}`;
  else if(op==='switch')html=`<button type="button" data-q="toggle" aria-pressed="${!!c.value}">${c.value?'On':'Off'}</button>`;
  else if(op==='text')html=`<input data-q="value" type="text" aria-label="Value" value="${esc(c.value??'')}">`;
  else if(run.errors.has(id))html=`<span data-result>${result()}</span>`;
  return {html:html&&`<span class="ui-value">${html}</span>`,bind(root,write){
    const inc=fixed?(run.nodes.get(run.inputs.get(id)[0])?.logic.step||1):c.step||1;
    const set=patch=>{
      if('value' in patch&&typeof patch.value==='number'){
        let v=Math.min(c.max??Infinity,Math.max(c.min??-Infinity,patch.value));
        if(c.step>0)v=Number((c.min+Math.round((v-c.min)/c.step)*c.step).toPrecision(14));
        patch.value=Math.min(c.max??Infinity,v);
      }
      Object.assign(c,patch);write({...c});run.reset(0);
      const out=root.querySelector('[data-result]');if(out)out.innerHTML=result();
    };
    for(const f of root.querySelectorAll('[data-q]'))f[f.tagName==='BUTTON'?'onclick':'onchange']=()=>{
      const k=f.dataset.q;
      if(k==='toggle'){set({value:!c.value});return}
      const v=f.type==='number'?f.valueAsNumber:f.value;
      if(f.type==='number'&&!Number.isFinite(v)){f.value=c[k]??0;return}
      set({[k]:v});if(f.type==='number')f.value=c[k];
    };
    for(const f of root.querySelectorAll('input[data-q]'))f.onkeydown=e=>{if(e.key==='Enter')f.blur()};
    for(const b of root.querySelectorAll('[data-step]'))b.onclick=()=>{
      const k=fixed?'limit':'value',f=root.querySelector(`[data-q="${k}"]`);
      set({[k]:Number(((+c[k]||0)+b.dataset.step*inc).toPrecision(14))});f.value=c[k];
    };
  }};
}
