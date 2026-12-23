// Scenarios are named, sparse sets of input values and threshold limits.
// Anything a scenario leaves out keeps the drawing's default.
const scenarioUid=()=>'sc'+Math.random().toString(36).slice(2,10);
function loadScenario(run,s){
  if(s&&!s.id)s.id=scenarioUid();
  run.reset(performance.now(),s?.values,s?.thresholds);
  run.scenario=s?.id??null;
}
// The inspector is rebuilt after every edit. Remember the open scenario per model.
const scenarioPick=new Map();
function scenarioFields(graph){
  const count=id=>graph.links.filter(l=>l.to===id).length, run=Decisions.create(graph);
  return {
    inputs:graph.nodes.filter(n=>(Decisions.controls.includes(n.logic.op)||n.logic.op==='pulse')&&!['elapsed','button'].includes(n.logic.op)&&run.follows(n.id)===null),
    limits:graph.nodes.filter(n=>isThreshold(n.logic,count(n.id)))
  };
}
function scenarioEditor({graph,write,defaultId=null,setDefault,defaultLabel='Load when presenting'}){
  const D=Decisions, run=D.create(graph), list=graph.scenarios||[], {inputs,limits}=scenarioFields(graph);
  for(const s of list)s.id??=scenarioUid();
  const unitOf=n=>n.logic.unit||'';
  const sourceUnit=n=>unitOf(graph.nodes.find(a=>a.id===graph.links.find(l=>l.to===n.id)?.from)||{logic:{}});
  let pick=scenarioPick.get(graph.id);
  if(!list.some(s=>s.id===pick))pick=list[0]?.id;
  const el=document.createElement('div');
  el.className='scenario-editor';
  const current=list.find(s=>s.id===pick);
  const option=(v,label,selected)=>`<option value="${esc(v)}" ${selected?'selected':''}>${esc(label)}</option>`;
  const fallback=n=>run.label(n.id,D.initial(n.logic));
  function inputField(n){
    const c=n.logic, v=current.values?.[n.id], set=v!==undefined, id=esc(n.id);
    let field;
    if(['switch','pulse'].includes(c.op))field=`<select data-val="${id}">${option('','Default · '+fallback(n),!set)}${option('off','Off',set&&!v)}${option('on','On',set&&v)}</select>`;
    else if(c.op==='choice')field=`<select data-val="${id}">${option('','Default · '+fallback(n),!set)}${rowOptions(run,n.id,set?D.findRow(run.rowsOf(n.id),v)?.id:null)}</select>`;
    else if(c.op==='text')field=`<input type="text" data-val="${id}" value="${set?esc(v):''}" placeholder="Default · ${esc(fallback(n))}">`;
    else field=`<span class="th-step"><button type="button" data-nudge="-1" aria-label="Decrease ${esc(n.name)}">−</button>
      <input type="number" inputmode="decimal" data-val="${id}" ${run.limitFrom(n.id).min===null?`min="${+c.min}"`:''} ${run.limitFrom(n.id).max===null?`max="${+c.max}"`:''} step="${run.inputs.get(n.id).length?'any':+c.step||'any'}" value="${set?+v:''}" placeholder="${esc(fallback(n))}">
      <button type="button" data-nudge="1" aria-label="Increase ${esc(n.name)}">+</button></span>`;
    return `<div class="sc-field${set?' set':''}"><span>${esc(n.name)}${unitOf(n)&&!['switch','pulse','choice','text'].includes(c.op)?' <small>'+esc(unitOf(n))+'</small>':''}</span>
      ${field}${set?`<button type="button" class="sc-clear" data-clear="${id}" title="Use the drawing default" aria-label="Use the default for ${esc(n.name)}">↺</button>`:''}</div>`;
  }
  function limitField(n){
    const t=current.thresholds?.[n.id]||{}, set=t.test!==undefined||t.limit!==undefined, id=esc(n.id);
    const ops=['≤','<','≥','>','=','≠'];
    return `<div class="sc-field sc-th${set?' set':''}"><span>${esc(n.name)}${sourceUnit(n)?' <small>'+esc(sourceUnit(n))+'</small>':''}</span>
      <span class="sc-limit"><select data-test="${id}" aria-label="${esc(n.name)} comparison">${option('','Default · '+(n.logic.test||'≥'),t.test===undefined)}${ops.map(o=>option(o,o,t.test===o)).join('')}</select>
      <input type="number" inputmode="decimal" step="any" data-limit="${id}" aria-label="${esc(n.name)} threshold" value="${t.limit??''}" placeholder="${esc(String(n.logic.limit??0))}"></span>
      ${set?`<button type="button" class="sc-clear" data-unlimit="${id}" title="Use the drawing threshold" aria-label="Use the default threshold for ${esc(n.name)}">↺</button>`:''}</div>`;
  }
  function compare(){
    const cell=(n,s,kind)=>{
      if(kind==='limit'){
        const t=s?.thresholds?.[n.id]||{}, set=t.test!==undefined||t.limit!==undefined;
        return `<td class="${set?'set':''}">${esc((t.test??n.logic.test??'≥')+' '+D.format(t.limit??n.logic.limit??0,sourceUnit(n)))}</td>`;
      }
      const v=s?.values?.[n.id], set=v!==undefined;
      return `<td class="${set?'set':''}">${esc(run.label(n.id,set?v:D.initial(n.logic)))}</td>`;
    };
    const row=(n,kind)=>`<tr><th>${esc(n.name)}</th>${cell(n,null,kind)}${list.map(s=>cell(n,s,kind)).join('')}</tr>`;
    return `<details class="sc-compare"><summary>Compare all scenarios</summary><div class="sc-table"><table>
      <thead><tr><th></th><th>Drawing</th>${list.map(s=>`<th>${esc(s.name)}</th>`).join('')}</tr></thead>
      <tbody>${inputs.map(n=>row(n,'value')).join('')}${limits.map(n=>row(n,'limit')).join('')}</tbody></table></div></details>`;
  }
  const chips=list.map(s=>`<button type="button" class="sc-chip${s.id===pick?' on':''}" data-pick="${esc(s.id)}" aria-pressed="${s.id===pick}">${s.id===defaultId?'▶ ':''}${esc(s.name)}</button>`).join('');
  el.innerHTML=`<h4>Scenarios <button type="button" class="sc-new" data-new>+ New</button></h4>
    ${list.length?`<div class="sc-chips">${chips}</div>`:`<p class="sc-hint">${inputs.length||limits.length?'Save named sets of input values and thresholds, then switch between them when presenting. A new scenario starts from the drawing defaults.':'Add sliders, switches or thresholds to create scenarios.'}</p>`}
    ${current?`<div class="sc-body">
      <label class="sc-name"><span>Name</span><input data-name value="${esc(current.name)}" maxlength="60"></label>
      ${setDefault?`<label class="sc-default"><input type="checkbox" data-default ${current.id===defaultId?'checked':''}> ${esc(defaultLabel)}</label>`:''}
      ${inputs.length?'<div class="sc-group">Inputs</div>'+inputs.map(inputField).join(''):''}
      ${limits.length?'<div class="sc-group">Thresholds <small>blank keeps the drawing value</small></div>'+limits.map(limitField).join(''):''}
      <small class="sc-alert" role="alert"></small>
      <div class="sc-actions"><button type="button" data-duplicate>Duplicate</button><button type="button" data-delete>Delete</button></div>
      ${list.length>1||inputs.length?compare():''}</div>`:''}`;
  const q=s=>el.querySelector(s), alert=q('.sc-alert');
  for(const event of ['input','change','focusin','click','keydown','pointerdown'])el.addEventListener(event,e=>e.stopPropagation());
  // Every edit writes a fresh list, so the host can keep its own undo history.
  function commit(change){
    const next=structuredClone(list), item=next.find(s=>s.id===pick);
    if(change(item,next)===false)return;
    for(const s of next){
      if(s.values&&!Object.keys(s.values).length)delete s.values;
      if(s.thresholds&&!Object.keys(s.thresholds).length)delete s.thresholds;
    }
    write(next);
  }
  function uniqueName(base){
    const used=new Set(list.map(s=>s.name));
    let name=base;
    for(let i=2;used.has(name);i++)name=base+' '+i;
    return name;
  }
  q('[data-new]').onclick=()=>{
    const id=scenarioUid();scenarioPick.set(graph.id,id);
    commit((_,next)=>{next.push({id,name:uniqueName('Scenario '+(list.length+1))})});
  };
  el.querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>{
    scenarioPick.set(graph.id,b.dataset.pick);
    el.replaceWith(scenarioEditor({graph,write,defaultId,setDefault,defaultLabel}));
  });
  if(!current)return el;
  q('[data-name]').onchange=e=>{
    const name=e.target.value.trim();
    if(!name){e.target.value=current.name;return}
    commit(item=>{item.name=name});
  };
  q('[data-name]').onkeydown=e=>{if(e.key==='Enter')e.target.blur()};
  if(setDefault)q('[data-default]').onchange=e=>setDefault(e.target.checked?current.id:null);
  q('[data-duplicate]').onclick=()=>{
    const id=scenarioUid();scenarioPick.set(graph.id,id);
    commit((item,next)=>{next.splice(next.indexOf(item)+1,0,{...structuredClone(item),id,name:uniqueName(item.name+' copy')})});
  };
  q('[data-delete]').onclick=()=>{
    if(!confirm('Delete the scenario “'+current.name+'”?'))return;
    const index=list.indexOf(current);
    scenarioPick.set(graph.id,list[index+1]?.id||list[index-1]?.id);
    if(current.id===defaultId)setDefault?.(null);
    commit((item,next)=>{next.splice(next.indexOf(item),1)});
  };
  function value(n,field){
    const c=n.logic;
    if(['switch','pulse'].includes(c.op))return field.value===''?undefined:field.value==='on';
    if(c.op==='choice'||c.op==='text')return field.value===''?undefined:field.value;
    if(field.value==='')return undefined;
    let v=field.valueAsNumber;
    if(!Number.isFinite(v)){alert.textContent='Enter a number for '+n.name+'.';return null}
    // A limit that comes from another box is applied when the scenario runs.
    const from=run.limitFrom(n.id);
    return D.fit(c.step,{min:from.min===null?c.min:undefined,max:from.max===null?c.max:undefined},v);
  }
  for(const field of el.querySelectorAll('[data-val]')){
    const n=inputs.find(a=>a.id===field.dataset.val);
    field.onchange=()=>{
      const v=value(n,field);
      if(v===null)return;
      commit(item=>{
        item.values??={};
        if(v===undefined)delete item.values[n.id];else item.values[n.id]=v;
      });
    };
    if(field.type==='number')field.onkeydown=e=>{if(e.key==='Enter')field.blur()};
  }
  el.querySelectorAll('[data-nudge]').forEach(b=>b.onclick=()=>{
    const field=b.parentElement.querySelector('[data-val]'), n=inputs.find(a=>a.id===field.dataset.val);
    const base=field.value===''?D.initial(n.logic):field.valueAsNumber;
    field.value=base+Number(b.dataset.nudge)*(n.logic.step>0?n.logic.step:1);
    field.onchange();
  });
  el.querySelectorAll('[data-clear]').forEach(b=>b.onclick=()=>commit(item=>{delete item.values?.[b.dataset.clear]}));
  el.querySelectorAll('[data-unlimit]').forEach(b=>b.onclick=()=>commit(item=>{delete item.thresholds?.[b.dataset.unlimit]}));
  function setLimit(id,patch){
    commit(item=>{
      const t={...item.thresholds?.[id],...patch};
      for(const k of Object.keys(t))if(t[k]===undefined)delete t[k];
      item.thresholds??={};
      if(Object.keys(t).length)item.thresholds[id]=t;else delete item.thresholds[id];
    });
  }
  el.querySelectorAll('[data-test]').forEach(s=>s.onchange=()=>setLimit(s.dataset.test,{test:s.value||undefined}));
  el.querySelectorAll('[data-limit]').forEach(f=>{
    f.onchange=()=>{
      if(f.value!==''&&!Number.isFinite(f.valueAsNumber)){alert.textContent='Enter a number for the threshold.';return}
      setLimit(f.dataset.limit,{limit:f.value===''?undefined:f.valueAsNumber});
    };
    f.onkeydown=e=>{if(e.key==='Enter')f.blur()};
  });
  return el;
}
