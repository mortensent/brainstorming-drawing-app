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
// A linked copy starts with the same options and no numbers.
const linkedChoice=c=>({op:'choice',options:Decisions.rows(c).map(({id,text})=>({id,text}))});
const numberedName=(name,names)=>{const base=name.replace(/ \d+$/,''),used=new Set(names);let i=2;while(used.has(base+' '+i))i++;return base+' '+i};
const rowId=()=>'o'+Math.random().toString(36).slice(2,9);
function blockConfig(op){
  const props={
    switch:{value:false},slider:{min:0,max:100,step:1,value:50},number:{min:0,max:100,step:1,value:0},
    choice:{options:['Low','High'].map(text=>({id:rowId(),text}))},text:{value:'Standard'},elapsed:{unit:'s'},
    threshold:{test:'≤',limit:50,band:0},compare:{test:'≥',limit:0,band:0},
    range:{min:0,max:100},outside:{min:0,max:100},clamp:{min:0,max:100},gauge:{min:0,max:100},
    scale:{factor:1,offset:0},status:{yes:'Ready',no:'Blocked'},select:{yes:1,no:0},ranges:{bands:[{id:rowId(),test:'<',limit:50,to:0}],other:1},
    match:{match:'Standard'},warning:{message:'Review required'},percent:{unit:'%'},
    dice:{sides:6},random:{min:0,max:100,step:1},normal:{mean:50,sd:10,step:.1},pulse:{rate:5,value:false},histogram:{},plot:{},
    onDelay:{seconds:1},offDelay:{seconds:1},truth:{rows:[['0',false],['1',true]]},lookup:{rows:[['0',0],['1',100]]}
  };
  return {op,...props[op]};
}
// Boxes with a size of their own: in a drawing, then on a slide.
const BOX_SIZES={add:[48,48,80,80],dice:[130,150,190,220],random:[190,120,270,170],normal:[190,120,270,170],pulse:[190,110,250,145],histogram:[360,230,580,350],plot:[360,230,580,350],ranges:[240,122,370,215]};
// Keep wire anchors centred when switching to or from one of those.
function sizeSum(box,previous,next,slide=false){
  const size=op=>(BOX_SIZES[op]||[]).slice(slide?2:0,slide?4:2);
  if(String(size(previous))===String(size(next)))return;
  if(BOX_SIZES[next]){
    if(!BOX_SIZES[previous])box.beforeSum={w:box.w,h:box.h};
    const [w,h]=size(next);
    box.x+=(box.w-w)/2;box.y+=(box.h-h)/2;
    box.w=w;box.h=h;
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
  if(rule)return run.errors.get(id)===Decisions.waiting?rule+' · '+Decisions.waiting:rule;
  if(hasFace(n.logic.op)&&(!run.errors.has(id)||run.errors.get(id)===Decisions.waiting))return chanceSummary(run,id);
  // Until there is a value, say what the box does.
  if(run.errors.get(id)===Decisions.waiting)return n.logic.op==='ranges'?Decisions.waiting:inputRule(run,id)||(Decisions.names[n.logic.op]===n.name?Decisions.waiting:Decisions.names[n.logic.op]);
  if(n.logic.op==='ranges')return run.errors.has(id)?'Check inputs':run.bandText(id,run.band(id))+' → '+run.show(id);
  const does=inputRule(run,id);
  if(does)return does+(run.errors.has(id)?' · Check inputs':({sub:' = ',div:' = ',select:' · now '}[n.logic.op]||' · ')+run.show(id));
  const title=Decisions.names[n.logic.op];
  const result=run.errors.has(id)?'Check inputs':run.show(id);
  return (title===n.name?'':title+' · ')+result;
}
// A dropdown's options: text, number, default, remove. A follower only sets its numbers.
function optionTable(run,id){
  const list=run.rowsOf(id),c=run.nodes.get(id).logic,from=run.follows(id),pick=Decisions.initial(c);
  const cell=(k,r,v,extra)=>`<input data-opt="${k}" value="${esc(v)}" ${extra} aria-label="${k==='text'?'Text':'Value'}${k==='value'?' for '+esc(r.text):''}">`;
  return `<div class="opt-table${from===null?'':' linked'}">
    ${from===null?'':`<p>Options and selection come from <b>${esc(run.nodes.get(from).name)}</b>. Set this box’s own values here.</p>`}
    <div class="opt-row opt-head"><span>${from===null?'Start':''}</span><span>Text</span><span>Value${c.unit?' ('+esc(c.unit)+')':''}</span><span></span></div>
    ${list.map(r=>`<div class="opt-row" data-row="${esc(r.id)}">${from===null?`<input type="radio" name="opt-${esc(id)}" data-opt="default" ${r.id===pick?'checked':''} aria-label="Start with ${esc(r.text)}">`:'<i></i>'}
      ${from===null?cell('text',r,r.text,'maxlength="90"'):`<span>${esc(r.text)}</span>`}${cell('value',r,r.value??'','type="number" step="any" placeholder="None"')}
      ${from===null&&list.length>1?`<button type="button" data-opt="remove" aria-label="Remove ${esc(r.text)}" title="Remove">×</button>`:'<i></i>'}</div>`).join('')}
    <div class="opt-foot">${from===null?'<button type="button" data-opt-add>＋ Add option</button>':''}<button type="button" data-opt-link title="Adds a dropdown that mirrors this selection and has its own values">＋ Linked dropdown</button></div></div>`;
}
// Where an option is relied on, for the warning before it goes.
function optionUses(graph,run,id,r){
  const family=new Set([id]);
  for(let size=0;size!==family.size;){size=family.size;for(const n of graph.nodes)if(family.has(run.follows(n.id)))family.add(n.id)}
  return [...(graph.scenarios||[]).filter(s=>{const v=s.values?.[id];return v!==undefined&&Decisions.findRow(run.rowsOf(id),v)?.id===r.id}).map(s=>'scenario “'+s.name+'”'),
    ...graph.nodes.filter(n=>n.logic.op==='match'&&family.has(run.inputs.get(n.id)[0])&&run.matched(n.id)?.id===r.id).map(n=>'“'+n.name+'”')];
}
function bindOptions(el,{graph,run,id,c,configure,linkCopy,alert}){
  let list=run.rowsOf(id);
  const table=el.querySelector('.opt-table');
  const focusRow=(key,cell)=>requestAnimationFrame(()=>{const f=document.querySelector(`.opt-table [data-row="${CSS.escape(key)}"] [data-opt=${cell}]`);f?.focus();f?.select?.()});
  const add=()=>{let i=list.length+1;while(list.some(r=>Decisions.sameText(r.text,'Option '+i)))i++;const r={id:rowId(),text:'Option '+i};configure({...c,options:[...list,r]},true);focusRow(r.id,'text')};
  table.querySelector('[data-opt-add]')?.addEventListener('click',add);
  const link=table.querySelector('[data-opt-link]');
  if(linkCopy)link.onclick=()=>linkCopy(run.follows(id)??id);else link.remove();
  el.querySelector('[data-show-values]').onchange=e=>{const next={...c};if(e.target.checked)delete next.hideValues;else next.hideValues=true;configure(next,true)};
  for(const line of table.querySelectorAll('[data-row]')){
    const key=line.dataset.row, at=()=>list.find(r=>r.id===key);
    const write=patch=>{
      list=list.map(r=>{if(r.id!==key)return r;const n={...r,...patch};if(n.value===undefined)delete n.value;return n});
      // Keep the next cell mounted when a click or Tab commits this one.
      configure({...c,options:list},false,true);c.options=list;run.nodes.get(id).logic.options=list;run.tick(0);
      alert.textContent=run.errors.get(id)||blockSummary(run,id);
    };
    for(const f of line.querySelectorAll('input:not([type=radio])')){
      f.onchange=()=>{
        if(f.dataset.opt==='value'){
          if(f.validity.badInput){alert.textContent='Enter a number, or leave it blank.';return}
          write({value:f.value===''?undefined:f.valueAsNumber});return;
        }
        const text=f.value.trim();
        if(!text||list.some(r=>r.id!==key&&Decisions.sameText(r.text,text))){
          alert.textContent=text?'“'+text+'” is already an option.':'An option needs text.';f.value=at().text;return;
        }
        f.value=text;write({text});
      };
      f.onkeydown=e=>{
        if(e.key!=='Enter')return;
        e.preventDefault();const next=line.nextElementSibling?.querySelector?.(`[data-opt=${f.dataset.opt}]`);
        f.blur();if(next){next.focus();next.select()}else if(run.follows(id)===null)add();
      };
    }
    const radio=line.querySelector('[data-opt=default]');
    if(radio)radio.onchange=()=>configure({...c,options:list,value:key},true);
    const remove=line.querySelector('[data-opt=remove]');
    if(remove)remove.onclick=()=>{
      const uses=optionUses(graph,run,id,at());
      if(uses.length&&!confirm('“'+at().text+'” is used by '+uses.join(', ')+'. Remove it anyway?'))return;
      const next={...c,options:list.filter(r=>r.id!==key)};
      if(Decisions.initial(c)===key)delete next.value;
      configure(next,true);
    };
  }
}
function blockInspector({graph,id,scope,configure,rewire,rename,name,linkCopy,companion,source}){
  const D=Decisions,run=D.create(graph),n=run.nodes.get(id),c=n?.logic,op=c?.op,fresh=source?'<option value="+">＋ New box…</option>':'';
  // ＋ New box… opens its form under the row that asked for it.
  const addNew=(f,back,set)=>{
    f.value=back??'';el.querySelector('.source-form')?.remove();
    const form=newSourceForm({names:graph.nodes.map(a=>a.name),...set,close:()=>{form.remove();f.focus()},create:(logic,name)=>source({logic,name,wires:set.wires})});
    f.closest('label').after(form);form.querySelector('[data-new=name]').focus({preventScroll:true});form.scrollIntoView({block:'nearest'});
  };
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
  if(max&&op!=='ranges'&&!D.makers.includes(op)&&!Object.hasOwn(D.linkable,op)){
    const count=Math.max(sources.length,min);
    const choices=graph.nodes.filter(a=>a.id!==id&&D.gives(a.logic.op,kind));
    const inputRow=i=>{
      const v=sources[i], label=op==='choice'?'Follows':['latch','count'].includes(op)&&i===1?'Reset':max===1?'Input':'Input '+(i+1);
      return `<label>${label}<select aria-label="${label}" data-source="${i}">${option('',op==='choice'?'Nothing':'Choose '+(kind==='tally'?'number or On/Off':kind)+' input…',v)}
        ${v&&!choices.some(a=>a.id===v)?option(v,'Incompatible · '+run.nodes.get(v)?.name,v):''}
        ${choices.map(a=>option(a.id,a.name,v)).join('')}${SOURCE_KINDS[kind]?fresh:''}</select></label>`;
    };
    for(let i=0;i<count;i++)html+=inputRow(i);
    if(count<max&&(op!=='choice'||(!count&&choices.length)))html+=inputRow(count);
  }
  el.insertAdjacentHTML('beforeend',html);
  q('[data-block-name]').onchange=e=>{const value=e.target.value.trim();if(value)rename(value);else e.target.value=name};
  el.querySelectorAll('[data-source]').forEach(s=>s.onchange=()=>{
    const i=+s.dataset.source, wires=from=>{const next=[...sources];next[i]=from;return {ids:next.filter(Boolean)}};
    if(s.value!=='+'){rewire(wires(s.value).ids);return}
    addNew(s,sources[i],{kinds:SOURCE_KINDS[kind],unit:sources.map(k=>run.nodes.get(k).logic.unit).find(Boolean)||(D.type(op)==='number'&&!['scale','count','percent'].includes(op)?c.unit:'')||'',
      start:sources[i]===undefined?undefined:run.number(sources[i]),wires});
  });
  if(fixed){
    const editor=thresholdEditor(run,id,{scope,write:(patch,first)=>{
      configure({...n.logic,...patch},false,first);
      run.setThreshold(id,patch);run.tick(0);
    }});
    el.append(editor.el);
  }
  if(op==='ranges')el.append(rangesEditor({graph,run,id,c,configure,rewire,create:source,alert:()=>q('[role=alert]')}));
  const field=(key,label,type='number')=>`<label>${label}<input data-prop="${key}" type="${type}" step="any" value="${esc(c[key]??0)}"></label>`;
  const select=(key,label,values)=>`<label>${label}<select data-prop="${key}">${values.map(v=>option(v,v||'Unitless',c[key])).join('')}</select></label>`;
  let more='';
  if(op==='switch')more+=`<label>Default<select data-prop="value">${option('off','Off',c.value?'on':'off')+option('on','On',c.value?'on':'off')}</select></label>`;
  if(['number','slider'].includes(op))more+=field('value','Value')+field('step','Increment');
  const lim=['slider','number'].includes(op)?run.limitFrom(id):null;
  const wired=D.linkable[op]||D.makers.includes(op)?run.wired(id):null, maker=D.makers.includes(op);
  // A limit is a fixed number, or comes from another box.
  const limitRow=(key,label)=>{
    const from=wired[key], others=Object.entries(wired).filter(([k])=>k!==key).map(([,v])=>v);
    const boxes=graph.nodes.filter(a=>a.id!==id&&(a.id===from||!others.includes(a.id)&&D.gives(a.logic.op,'number')));
    if(!boxes.length&&!source)return field(key,label);
    const now=from===null?undefined:run.number(from);
    return `<label>${label}<span class="limit-row"><select data-limit-from="${key}" aria-label="${label} comes from">${option('','Fixed',from??'')}${boxes.map(a=>option(a.id,a.name,from)).join('')}${fresh}</select>${from===null?`<input data-prop="${key}" type="number" step="any" aria-label="${label}" value="${esc(c[key]??0)}">`:`<output>${now===undefined?'—':esc(D.format(now,c.unit))}</output>`}</span></label>`;
  };
  if(lim||op==='random')more+=limitRow('min','Minimum')+limitRow('max','Maximum');
  if(op==='dice'){
    const usual=[4,6,8,10,12,20],{count}=D.pool(c);
    more+=`<label>Number of dice<input data-prop="count" type="number" min="1" max="20" step="1" value="${count}"></label>`;
    more+=`<label>Sides<span class="limit-row"><select data-sides aria-label="Kind of dice">${usual.map(s=>option(s,'D'+s,c.sides)).join('')}${option('','Other',usual.includes(c.sides)?0:'')}</select><input data-prop="sides" type="number" min="2" step="1" aria-label="Number of sides" value="${+c.sides}"></span></label>`;
    if(count>1)more+=`<label>Which count<span class="limit-row"><select data-keep aria-label="Which dice count">${option('all','All of them',c.keep||'all')}${option('high','The highest',c.keep)}${option('low','The lowest',c.keep)}</select>${D.pool(c).keep==='all'?'':`<input data-prop="keepN" type="number" min="1" max="${count}" step="1" aria-label="How many dice count" value="${D.pool(c).keepN}">`}</span></label>`;
    more+=limitRow('bonus','Then add');
  }
  if(op==='normal')more+=limitRow('mean','Mean')+limitRow('sd','Standard deviation');
  if(op==='random'||op==='normal')more+=field('step','Round to steps of')+'<p class="face-note">0 leaves the number unrounded.</p>';
  if(op==='pulse')more+=limitRow('rate','Times per second')+`<label>Starts<select data-prop="value">${option('off','Stopped',c.value?'on':'off')+option('on','Running',c.value?'on':'off')}</select></label>`;
  if(maker){
    const signals=graph.nodes.filter(a=>a.id!==id&&D.type(a.logic.op)==='boolean');
    if(signals.length||source)more+=`<label>Also triggered by<select data-limit-from="go" aria-label="Also triggered by">${option('','Nothing, only a click',wired.go??'')}${signals.map(a=>option(a.id,a.name,wired.go)).join('')}${fresh}</select></label>`;
  }
  if(op==='histogram')more+=`<label>Bars<input data-prop="bars" type="number" min="2" max="100" step="1" value="${c.bars??''}" placeholder="Automatic"></label><label>Bell curve<select data-curve>${option('','For normal distributions',c.curve===undefined?'':'x')+option('on','Always',c.curve===true?'on':'')+option('off','Never',c.curve===false?'off':'')}</select></label>`;
  if(['range','outside','clamp','gauge'].includes(op))more+=field('min','Minimum')+field('max','Maximum');
  if(op==='choice')more+=optionTable(run,id)+`<label>Show values to the audience<input type="checkbox" data-show-values ${c.hideValues?'':'checked'}></label>`;
  if(D.type(op)==='number'&&op!=='dice'&&!D.graphs.includes(op)||op==='choice')more+=select('unit','Unit',op==='elapsed'?['s','ms','min','h','days']:D.units);
  if(op==='text')more+=field('value','Default','text');
  if(op==='match'){
    // Fed by a dropdown, choose one of its options. The choice survives a rename.
    if(run.nodes.get(sources[0])?.logic.op==='choice'){
      const hit=run.matched(id);
      more+=`<label>Match option<select data-match>${hit?'':`<option value="">${esc(c.match?'“'+c.match+'” is not an option':'Choose…')}</option>`}${run.rowsOf(sources[0]).map(r=>option(r.id,r.text,hit?.id)).join('')}</select></label>`;
    }else if(run.nodes.get(sources[0])?.logic.op==='ranges'){
      const src=sources[0],words=[...D.bands(run.nodes.get(src).logic).map(b=>b.id),'else'].map(k=>[k,run.wordOf(src,k)]).filter(([,t],i,a)=>t&&a.findIndex(x=>x[1]===t)===i),hit=c.matchId&&run.wordOf(src,c.matchId)||c.match;
      more+=`<label>Match word<select data-match-word>${words.some(([,t])=>t===hit)?'':`<option value="">${esc(words.length?'Choose…':'Give the ranges words first')}</option>`}${words.map(([k,t])=>`<option value="${esc(k)}" ${t===hit?'selected':''}>${esc(t)}</option>`).join('')}</select></label>`;
    }else more+=field('match','Match text','text');
  }
  if(op==='warning')more+=field('message','Warning','text');
  if(op==='compare'&&!fixed)more+=select('test','Comparison',['≥','>','≤','<','=','≠']);
  if(fixed||op==='compare')more+=field('band','Hysteresis');
  if(['select','status'].includes(op))for(const key of ['yes','no'])more+=field(key,key==='yes'?'When true':'When false',op==='select'?'number':'text');
  if(['onDelay','offDelay'].includes(op))more+=field('seconds','Delay in seconds');
  if(op==='scale')more+=field('factor','Multiply by')+field('offset','Then add');
  if(['truth','lookup'].includes(op))more+=`<label>Table · one input=result per line<textarea data-prop="rows">${esc(c.rows?.map(([k,v])=>k+'='+Number(v)).join('\n'))}</textarea></label>`;
  if(companion){
    const adds=[...(maker&&!wired.go?[['pulse','＋ Repeat timer','Adds a timer that triggers this box']]:[]),...(D.type(op)==='number'&&!D.graphs.includes(op)?[['histogram','＋ Bar graph','Counts how often each value comes up'],['plot','＋ Line graph','Shows the values in order']]:[])];
    if(adds.length)more+=`<div class="opt-foot face-adds">${adds.map(([k,l,t])=>`<button type="button" data-companion="${k}" title="${t}">${l}</button>`).join('')}</div>`;
  }
  more+=`<label>Show only when<select data-prop="visible"><option value="">Always visible</option>${graph.nodes.filter(a=>a.id!==id&&D.type(a.logic.op)==='boolean').map(a=>option(a.id,a.name,c.visible)).join('')}</select></label>`;
  el.insertAdjacentHTML('beforeend',more+'<small role="alert"></small>');
  const alert=q('[role=alert]');
  if(op==='choice')bindOptions(el,{graph,run,id,c,configure,linkCopy,alert});
  for(const s of el.querySelectorAll('[data-limit-from]'))s.onchange=()=>{
    const key=s.dataset.limitFrom, wires=from=>{const next={...wired,[key]:from||null}, roles=[...(lim?['min','max']:Object.keys(next))].filter(k=>next[k]!==null);return {ids:roles.map(k=>next[k]),roles}};
    if(s.value!=='+'){const {ids,roles}=wires(s.value);rewire(ids,roles);return}
    addNew(s,wired[key],key==='go'?{kinds:['button','switch','pulse'],wires}:{kinds:SOURCE_KINDS.number,unit:c.unit||'',start:wired[key]===null?c[key]??0:run.number(wired[key]),
      name:{min:'Minimum',max:'Maximum',mean:'Mean',sd:'Standard deviation',rate:'Times per second',bonus:'Bonus'}[key],wires});
  };
  if(q('[data-sides]'))q('[data-sides]').onchange=e=>{if(e.target.value)configure({...c,sides:+e.target.value},true);else{const f=q('[data-prop=sides]');f.focus();f.select()}};
  if(q('[data-keep]'))q('[data-keep]').onchange=e=>configure({...c,keep:e.target.value,keepN:c.keepN||1},true);
  if(q('[data-curve]'))q('[data-curve]').onchange=e=>{const next={...c};delete next.curve;if(e.target.value)next.curve=e.target.value==='on';configure(next,true)};
  el.querySelectorAll('[data-companion]').forEach(b=>b.onclick=()=>companion(b.dataset.companion,b.dataset.companion==='pulse'));
  if(q('[data-match]'))q('[data-match]').onchange=e=>{const r=run.rowsOf(sources[0]).find(r=>r.id===e.target.value);if(r)configure({...c,match:r.text,matchId:r.id},true)};
  if(q('[data-match-word]'))q('[data-match-word]').onchange=e=>{if(e.target.value)configure({...c,match:run.wordOf(sources[0],e.target.value),matchId:e.target.value},true)};
  if(!fixed)alert.textContent=run.errors.get(id)||blockSummary(run,id);
  for(const f of el.querySelectorAll('[data-prop]'))f.onchange=()=>{
    const key=f.dataset.prop;
    let value=f.type==='number'?f.valueAsNumber:f.value;
    if(key==='bars'&&f.value==='')value=undefined;
    else if(f.type==='number'&&!Number.isFinite(value)){alert.textContent='Enter a number.';return}
    if(key==='sides'&&!(Number.isInteger(value)&&value>=2&&value<=1000)){alert.textContent='Use a whole number of sides from 2 to 1000.';return}
    if(key==='count'&&!(Number.isInteger(value)&&value>=1&&value<=20)){alert.textContent='Use 1 to 20 dice.';return}
    if(key==='keepN'&&!(Number.isInteger(value)&&value>=1&&value<=D.pool(c).count)){alert.textContent='Use 1 to '+D.pool(c).count+'.';return}
    if(key==='bars'&&value!==undefined&&!(Number.isInteger(value)&&value>=2&&value<=100)){alert.textContent='Use 2 to 100 bars, or leave it blank.';return}
    if(key==='rate'&&!(value>0&&value<=1000)){alert.textContent='Use a rate above 0, up to 1000 per second.';return}
    if(key==='sd'&&value<0){alert.textContent='The standard deviation cannot be below zero.';return}
    if(key==='value'&&['switch','pulse'].includes(op))value=value==='on';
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
    const next={...c,[key]:value};if(key==='match')delete next.matchId;
    const live=lim?{min:lim.min===null?next.min:run.limits(id).min,max:lim.max===null?next.max:run.limits(id).max}:next;
    const limited=wired&&((wired.min??null)!==null||(wired.max??null)!==null);
    if(!limited&&next.min>=next.max||(maker?next.step<0:next.step<=0)||next.band<0||next.seconds<0){alert.textContent='Check the limits and increment.';return}
    if(next.step&&!maker){
      if(key==='value'&&(next.value<live.min||next.value>live.max)){alert.textContent='Value outside limits.';return}
      if(lim&&(lim.min??lim.max)!==null){if(key==='value')next.value=D.fit(next.step,live,next.value)}
      else{
        const steps=(Math.min(next.max,Math.max(next.min,next.value))-next.min)/next.step;
        const count=Math.min(Math.round(steps),Math.floor((next.max-next.min)/next.step+1e-8));
        next.value=Number((next.min+count*next.step).toPrecision(14));
      }
    }
    if(fixed||key==='count'||f.tagName==='SELECT'){configure(next,true);return}
    // Keep the next field mounted when a click or Tab commits this edit.
    configure(next,false,true);
    Object.assign(c,next);
    if(next.step&&!maker)q('[data-prop=value]').value=next.value;
    run.tick(0);
    alert.textContent=run.errors.get(id)||blockSummary(run,id);
  };
  return el;
}
const BLOCK_ICONS={switch:'◉',button:'●',slider:'↔',number:'#',choice:'▾',text:'T',elapsed:'◷',and:'∧',or:'∨',not:'¬',xor:'⊕',nand:'⊼',nor:'⊽',xnor:'⊙',threshold:'≤',compare:'≷',range:'↕',outside:'⇕',match:'=',status:'“ ”',select:'⑂',lookup:'▤',ranges:'☰',dice:'⚄',random:'?',normal:'∩',pulse:'⟳',histogram:'▥',plot:'∿',truth:'▦',add:'Σ',sub:'−',mul:'×',div:'÷',min:'↓',max:'↑',avg:'x̄',scale:'⤢',percent:'%',clamp:'][',round:'≈',latch:'⊓',onDelay:'⧖',offDelay:'⧗',count:'№',rise:'↗',fall:'↘',lamp:'☀',display:'8.8',gauge:'◔',warning:'⚠',label:'Aa'};
const COMMON_BLOCKS=['slider','switch','number','threshold','ranges','add','mul','and','or','dice','histogram'];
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
function boxTypePicker(at,{shapes,current,recent,remember,pickShape,pickBlock}){
  const el=document.createElement('div');
  el.innerHTML='<input class="ui-search" placeholder="Search box types" aria-label="Search box types" autocomplete="off"><div></div>';
  const input=el.firstElementChild,list=el.lastElementChild;
  const paint=()=>{
    const q=input.value.trim().toLowerCase(),hits=shapes.filter(s=>!q||(s.label+' shape box').toLowerCase().includes(q));
    list.innerHTML=(hits.length?`<h5>Shapes</h5><div class="ui-grid">${hits.map(s=>`<button type="button" data-pick-shape="${esc(s.id)}" class="${s.id===current.shape&&!current.op?'on':''}">${s.icon}${esc(s.label)}</button>`).join('')}</div>`:'')+blockGrid(q,current.op,true)||'<p class="ui-none">Nothing matches.</p>';
  };
  input.oninput=paint;paint();
  el.onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    UI.close();
    const id=b.dataset.pickShape||b.dataset.block;if(id)remember?.([id,...(recent||'').split(',').filter(x=>x&&x!==id)].slice(0,8).join());
    if(b.dataset.pickShape)pickShape(id);else if(id)pickBlock(id);
  };
  return UI.open(at,el,{width:372,label:'Box type'});
}
// The quick way to change a box: likely shapes and common logic in two rows beside the bar.
// Pointing at a shape shows it on the box. "All types" opens the full list with its search.
const LIKELY_SHAPES=['rect','rounded','chip','connector','cylinder','diamond','box','pill','ellipse','note'],LIKELY_LOGIC=['slider','switch','number','threshold','ranges','and','or','add'];
function boxTypeStrip(at,opts){
  const {shapes,current,recent,preview,remember,pickShape,pickBlock}=opts,used=(recent||'').split(',').filter(Boolean);
  const row=(first,list,known)=>[...new Set([first,...list].filter(x=>x&&known(x)))].slice(0,7);
  const shown=row(current.op?'':current.shape,[...used,...LIKELY_SHAPES,...shapes.map(s=>s.id)],id=>shapes.some(s=>s.id===id)),logic=row(current.op,[...used,...LIKELY_LOGIC],op=>Object.hasOwn(Decisions.names,op));
  const el=document.createElement('div');el.className='type-strip';
  // The order stays put; only what is in the row depends on recent choices.
  const order=(list,all)=>list.sort((a,b)=>(all.indexOf(a)+1||99)-(all.indexOf(b)+1||99));
  el.innerHTML=`<div role="group" aria-label="Shapes">${order(shown,LIKELY_SHAPES).map(id=>shapes.find(s=>s.id===id)).map(s=>`<button type="button" data-pick-shape="${esc(s.id)}" class="${s.id===current.shape&&!current.op?'on':''}">${s.icon}<span>${esc(s.label)}</span></button>`).join('')}</div>
    <div role="group" aria-label="Logic">${order(logic,LIKELY_LOGIC).map(op=>`<button type="button" data-block="${op}" class="${op===current.op?'on':''}"><b>${esc(BLOCK_ICONS[op]||'□')}</b><span>${esc(Decisions.names[op])}</span></button>`).join('')}</div>
    <button type="button" class="type-all" data-all-types>All types <i>›</i></button>`;
  let showing=null;const show=s=>{if(preview&&s!==showing)preview(showing=s)};
  el.onpointerover=e=>{if(e.pointerType!=='touch')show(e.target.closest('[data-pick-shape]')?.dataset.pickShape||null)};
  el.onpointerleave=()=>show(null);
  el.onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    UI.close();
    if(b.hasAttribute('data-all-types')){boxTypePicker(at,opts);return}
    const id=b.dataset.pickShape||b.dataset.block;remember?.([id,...used.filter(x=>x!==id)].slice(0,8).join());
    if(b.dataset.pickShape)pickShape(id);else pickBlock(id);
  };
  const p=UI.open(at,el,{cls:'type-pop',label:'Box type',onclose:()=>show(null)});
  // Keep off the box: go on the far side of the bar.
  const bar=document.querySelector('#sel-bar:not([hidden])');
  if(p&&bar&&bar.contains(at)&&!matchMedia('(max-width:640px)').matches)UI.beside(bar.getBoundingClientRect(),opts.box?.());
  return p;
}
// The one value people change most, edited beside or inside the box.
function quickValue(graph,id){
  const run=Decisions.create(graph),n=run.nodes.get(id);if(!n)return null;
  const c=n.logic,op=c.op,unit=run.nodes.get(run.inputs.get(id)[0])?.logic.unit||'';
  const fixed=isThreshold(c,run.inputs.get(id).length);
  const step=(d,label)=>`<button type="button" class="ui-step" data-step="${d}" aria-label="${label}">${d<0?'−':'＋'}</button>`;
  const result=()=>{
    if(run.errors.get(id)===Decisions.waiting)return '';
    if(run.errors.has(id))return `<span class="no" title="${esc(run.errors.get(id))}">Check input</span>`;
    return fixed?(run.values.get(id)?'<span class="ok">Pass</span>':'<span class="no">Fail</span>'):'';
  };
  let html='';
  if(fixed)html=`<select data-q="test" aria-label="Comparison">${['≤','<','≥','>','=','≠'].map(t=>`<option ${t===(c.test||'≥')?'selected':''}>${esc(t)}</option>`).join('')}</select>${step(-1,'Lower the limit')}<input data-q="limit" type="number" step="any" aria-label="Limit" value="${+c.limit||0}">${step(1,'Raise the limit')}${unit?'<small>'+esc(unit)+'</small>':''}<span data-result>${result()}</span>`;
  else if(op==='slider'||op==='number')html=`${step(-1,'Decrease')}<input data-q="value" type="number" step="any" aria-label="Value" value="${run.values.get(id)??(+c.value||0)}">${step(1,'Increase')}${c.unit?'<small>'+esc(c.unit)+'</small>':''}`;
  else if(op==='switch')html=`<button type="button" data-q="toggle" aria-pressed="${!!c.value}">${c.value?'On':'Off'}</button>`;
  else if(op==='text')html=`<input data-q="value" type="text" aria-label="Value" value="${esc(c.value??'')}">`;
  else if(op==='choice'&&!run.errors.has(id))html=run.follows(id)===null?`<select data-q="value" aria-label="Selected option">${rowOptions(run,id,run.row(id)?.id)}</select>`:`<small>Follows ${esc(run.nodes.get(run.follows(id)).name)}</small>`;
  else if(op==='dice')html=`<input data-q="count" type="number" min="1" max="20" step="1" aria-label="Number of dice" value="${Decisions.pool(c).count}"><small>×</small><select data-q="sides" aria-label="Kind of dice">${[...new Set([4,6,8,10,12,20,+c.sides])].map(s=>`<option value="${s}" ${s===+c.sides?'selected':''}>D${s}</option>`).join('')}</select>`;
  else if(op==='normal'&&run.wired(id).mean===null&&run.wired(id).sd===null)html=`<small>Mean</small><input data-q="mean" type="number" step="any" aria-label="Mean" value="${+c.mean}"><small>SD</small><input data-q="sd" type="number" min="0" step="any" aria-label="Standard deviation" value="${+c.sd}">`;
  else if(op==='random'&&run.wired(id).min===null&&run.wired(id).max===null)html=`<input data-q="min" type="number" step="any" aria-label="Minimum" value="${+c.min}"><small>to</small><input data-q="max" type="number" step="any" aria-label="Maximum" value="${+c.max}">`;
  else if(op==='pulse'&&run.wired(id).rate===null)html=`<input data-q="rate" type="number" min="0.01" max="1000" step="any" aria-label="Times per second" value="${+c.rate}"><small>per second</small>`;
  else if(hasFace(op)&&(!run.errors.has(id)||run.errors.get(id)===Decisions.waiting))html='';
  else if(run.errors.get(id)===Decisions.waiting)html=`<small>${Decisions.waiting}</small>`;
  else if(run.errors.has(id))html=`<span data-result>${result()}</span>`;
  return {html:html&&`<span class="ui-value">${html}</span>`,bind(root,write){
    const inc=fixed?(run.nodes.get(run.inputs.get(id)[0])?.logic.step||1):c.step||1;
    const set=patch=>{
      if('value' in patch&&typeof patch.value==='number'){
        patch.value=Decisions.fit(c.step,run.limits(id),patch.value);
      }
      Object.assign(c,patch);write({...c});run.reset(0);
      const out=root.querySelector('[data-result]');if(out)out.innerHTML=result();
    };
    for(const f of root.querySelectorAll('[data-q]'))f[f.tagName==='BUTTON'?'onclick':'onchange']=()=>{
      const k=f.dataset.q;
      if(k==='toggle'){set({value:!c.value});return}
      const v=k==='sides'?+f.value:f.type==='number'?f.valueAsNumber:f.value;
      const bad=k==='sd'&&v<0||k==='count'&&!(Number.isInteger(v)&&v>=1&&v<=20)||k==='rate'&&!(v>0&&v<=1000)||k==='min'&&v>=c.max||k==='max'&&v<=c.min;
      if(bad||f.type==='number'&&!Number.isFinite(v)){f.value=k==='count'?Decisions.pool(c).count:c[k]??0;return}
      set({[k]:v});if(f.type==='number')f.value=c[k];
    };
    for(const f of root.querySelectorAll('input[data-q]'))f.onkeydown=e=>{if(e.key==='Enter')f.blur()};
    for(const b of root.querySelectorAll('[data-step]'))b.onclick=()=>{
      const k=fixed?'limit':'value',f=root.querySelector(`[data-q="${k}"]`);
      set({[k]:Number(((+(k==='value'?run.values.get(id)??c[k]:c[k])||0)+b.dataset.step*inc).toPrecision(14))});f.value=c[k];
    };
  }};
}
