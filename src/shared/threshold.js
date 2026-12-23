// A fixed, one-input comparison from an older drawing has the same properties.
// A comparator driven by input B must continue to use the connected signal.
function isThreshold(c,count){
  return c?.op==='threshold'||(c?.op==='compare'&&count<2);
}
function thresholdLabel(run,id){
  const c=run.nodes.get(id)?.logic, sources=run.inputs.get(id)||[];
  if(!isThreshold(c,sources.length))return '';
  return (c.test||'≥')+' '+Decisions.format(c.limit??0,run.nodes.get(sources[0])?.logic.unit);
}
function thresholdSummary(run,id){
  const label=thresholdLabel(run,id);
  if(!label)return '';
  const source=run.inputs.get(id)[0],input=run.nodes.get(source);
  const prefix=input?.logic.op==='add'&&!run.errors.has(source)?run.show(source)+' ':'Threshold ';
  return prefix+label+(run.errors.has(id)?'':run.values.get(id)?' · Pass':' · Fail');
}
function thresholdEditor(run,id,{scope,write,close}){
  const n=run.nodes.get(id), source=run.inputs.get(id)[0], input=run.nodes.get(source)?.logic;
  const unit=input?.unit||'', fmt=v=>Decisions.format(v,unit);
  const range=['slider','number'].includes(input?.op)?run.limits(source):input;
  const preset=input?.op==='choice'?run.rowsOf(source).map(r=>r.value).filter(Number.isFinite):[];
  const step=Number.isFinite(input?.step)&&input.step>0?input.step:1;
  const ops=[['≤','At most'],['<','Less than'],['≥','At least'],['>','Greater than'],['=','Equal to'],['≠','Not equal to']];
  const el=document.createElement('div');
  el.className='threshold-editor';
  el.innerHTML=`<div class="th-row"><strong>${close?'Live properties':'Box properties'}</strong>
    ${close?'<button type="button" data-dismiss aria-label="Close properties">×</button>':''}</div>
    <div class="th-row th-type">Box type <b>Threshold</b></div>
    <strong class="th-name">${esc(n.name)}</strong>
    <label>Pass when input is<select data-test>${ops.map(([op,label])=>`<option value="${esc(op)}">${esc(op)} ${label}</option>`).join('')}</select></label>
    <label>Threshold${unit?' ('+esc(unit)+')':''}
      <span class="th-step"><button type="button" data-down aria-label="Decrease threshold">−</button>
      <input type="number" aria-label="Threshold" required step="any" data-limit>
      <button type="button" data-up aria-label="Increase threshold">+</button></span></label>
    <input type="range" data-slider aria-label="Adjust threshold">
    <div class="th-row th-ticks"><span></span><span></span></div>
    <div class="th-row th-result"><strong></strong><b></b></div>
    <div class="th-margin"></div>
    <div class="th-row th-foot"><span>${esc(scope)}</span><button type="button" data-undo>Undo</button></div>`;
  const q=s=>el.querySelector(s), op=q('[data-test]'), limit=q('[data-limit]'), slider=q('[data-slider]');
  const undo=[];
  let gesture=null;
  const read=()=>({test:n.logic.test||'≥',limit:n.logic.limit??0});
  function bounds(value){
    const span=Math.max(step*10,Math.abs(value),1);
    const lo=Number.isFinite(range?.min)?range.min:Math.min(0,value-span,...preset);
    const hi=Number.isFinite(range?.max)?range.max:Math.max(0,value+span,...preset);
    slider.min=Math.min(lo,value);slider.max=Math.max(hi,value);
    slider.step=step;
    q('.th-ticks span').textContent=fmt(+slider.min);
    q('.th-ticks span:last-child').textContent=fmt(+slider.max);
  }
  let previous;
  function paint(){
    const {test,limit:value}=read(), v=run.number(source), error=source?run.errors.get(id):'Connect a numeric input to evaluate this threshold.';
    op.value=test;
    if(document.activeElement!==limit&&limit.valueAsNumber!==value)limit.value=value;
    if(!slider.min||value<+slider.min||value>+slider.max)bounds(value);
    if(slider.valueAsNumber!==value)slider.value=value;
    const pass=run.values.get(id);
    const signature=JSON.stringify([test,value,v,error,run.values.get(id),undo.length]);
    if(previous===signature)return;
    previous=signature;
    q('.th-result strong').textContent=error?'Check input':fmt(v)+' '+thresholdLabel(run,id);
    q('.th-result b').textContent=error?'—':pass?'Pass':'Fail';
    el.dataset.pass=String(!error&&pass);
    q('.th-margin').textContent=error||(v===value?'Exactly at threshold':fmt(Math.abs(v-value))+(v>value?' above':' below')+' threshold')+
      (n.logic.band>0&&['≤','≥','<','>'].includes(test)?' · Hysteresis '+fmt(n.logic.band):'');
    q('[data-undo]').disabled=!undo.length;
  }
  function apply(next,control){
    const prev=read();
    if(!Number.isFinite(next.limit)||(prev.test===next.test&&prev.limit===next.limit))return;
    const first=!control||gesture!==control;
    if(first&&control!=='undo')undo.push(prev);
    gesture=control;
    write(next,first);
    paint();
  }
  function set(value,control){apply({test:op.value,limit:value},control)}
  op.onchange=()=>set(read().limit);
  for(const control of [slider,limit]){
    control.oninput=()=>{if(control.validity.valid)set(control.valueAsNumber,control)};
    control.onchange=()=>{gesture=null};
  }
  limit.onblur=()=>{gesture=null;limit.value=read().limit};
  limit.onkeydown=e=>{if(e.key==='Enter')limit.blur()};
  for(const [sel,dir] of [['[data-down]',-1],['[data-up]',1]]){
    q(sel).onclick=()=>set(Number((read().limit+dir*step).toPrecision(14)));
  }
  q('[data-undo]').onclick=()=>{if(undo.length)apply(undo.pop(),'undo');gesture=null;paint()};
  if(close)q('[data-dismiss]').onclick=close;
  // Keep the surrounding inspector's generic field and shortcut handlers out.
  for(const event of ['focusin','input','change','click','keydown'])el.addEventListener(event,e=>{
    e.stopPropagation();
    if(event==='keydown'&&e.key==='Escape')close?.();
  });
  paint();
  return {el,paint};
}
