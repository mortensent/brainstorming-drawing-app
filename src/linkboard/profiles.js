// Modes describe operating states. Each can still have min / typical / max values.
const operatingModes=['Sleep','Startup','Normal','Peak'];
function profileOwner(r) {
  if(r.secondary) return r.inputEdge.to===r.n.id && r.inputEdge.railInput || {};
  return r.inputEdge?.to===r.n.id && r.inputEdge.railInput || r.cfg;
}
function profileUnit(value) {
  return /W/.test(value)?'power':'current';
}
function profileSelectors(profile='Base',flow='off') {
  return `<select class="inp profile-select" aria-label="Operating profile">${['Base',...operatingModes].map(m=>
    `<option ${profile===m?'selected':''}>${m}</option>`).join('')}</select>
    <select class="inp flow-select" aria-label="Power line width">${Object.entries({off:'Uniform width',ma:'Width by current',watts:'Width by power'}).map(([k,name])=>
    `<option value="${k}" ${flow===k?'selected':''}>${name}</option>`).join('')}</select>`;
}
function renderRailControls() {
  const bar=$('#rail-controls');
  bar.hidden=!budgetBadges?.wires;
  if(bar.hidden) return;
  const b=view.budget;
  if(!bar.children.length) {
    bar.innerHTML=profileSelectors()+'<button class="btn sm" title="Open power rails"></button>';
    bar.onchange=e=>{
      view.budget[e.target.matches('.flow-select')?'flow':'profile']=e.target.value;
      render();
    };
    bar.querySelector('button').onclick=()=>openBudget('rails');
  }
  bar.querySelector('.profile-select').value=b.profile || 'Base';
  bar.querySelector('.flow-select').value=b.flow || 'off';
  bar.querySelector('button').textContent=conditions[b.i]+' · '+budgetBadges.get(null).label;
}
// Fixed scale keeps widths comparable across modes, even for very small standby loads.
function flowWidth(edges) {
  const key=view.budget?.flow;
  if(!budgetBadges?.wires || !['ma','watts'].includes(key)) return;
  let sum=0;
  for(const e of edges) {
    const wire=budgetBadges.wires.get(e.id);
    if(!wire || wire.label==='Check rail') return;
    sum+=wire[key];
  }
  return 1+Math.min(8,2*Math.log10(1+sum*(key==='ma'?1:100)));
}
function powerDialog(title,body,save) {
  const dlg=document.createElement('dialog');
  dlg.className='rail-form power-dialog';
  dlg.innerHTML=`<form><h3>${title}</h3>${body}<div class="rail-error" role="alert"></div>
    <div class="btns"><button class="btn" type="button">Cancel</button><button class="btn primary">Save</button></div></form>`;
  dlg.querySelector('.btns button[type=button]').onclick=()=>dlg.close();
  dlg.querySelector('form').onsubmit=e=>{
    e.preventDefault();
    const error=save(dlg);
    if(error) dlg.querySelector('.rail-error').textContent=error;
    else dlg.close();
  };
  dlg.onkeydown=e=>e.stopPropagation();
  dlg.onclose=()=>dlg.remove();
  document.body.append(dlg); dlg.showModal();
  return dlg;
}
function profilesDialog(i,refresh,device=null) {
  const rows=[...railAnalysis(i).rows.values()].filter(r=>(!device || device===r.n) && (r.role==='load' || r.cfg.estimate!=null));
  const label=r=>r.role==='load'?inputName(r):r.n.name+' · '+(r.cfg.estimateMode==='whole'?'Whole rail':'Unspecified');
  powerDialog('Operating profiles',`
    <p class="hint-sm">Blank uses Base. Enter 0 for off. Use mA by default, or type units such as 15 µA or 0.5 W. Rail estimates use current only. Ranges like 5 / 10 / 20 mA work here too.</p>
    <div class="rail-list"><table><thead><tr><th>Input or estimate</th><th>Base</th>${operatingModes.map(m=>'<th>'+m+'</th>').join('')}</tr></thead>
    <tbody>${rows.map(r=>{
      const base=r.role!=='load'?r.cfg.estimate:r.data?.power ?? r.data?.current;
      const suffix=r.role==='load' && r.data?.power!=null?' W':' mA';
      return `<tr><td>${esc(label(r))}<small>${esc(r.parent?.n.name || '')}</small></td><td>${esc(base ?? '—')}${base!=null && !/[AW]/.test(base)?suffix:''}</td>
      ${operatingModes.map(m=>`<td><input class="inp" aria-label="${esc(label(r))} ${m}" placeholder="Base" value="${esc(profileOwner(r).profiles?.[m] ?? '')}"></td>`).join('')}</tr>`;
    }).join('')}</tbody></table>${rows.length?'':'<p>Add devices or a rail estimate first.</p>'}</div>`,dlg=>{
    const updates=[];
    for(const [j,row] of [...dlg.querySelectorAll('tbody tr')].entries()) {
      const r=rows[j], values={};
      for(const [k,field] of [...row.querySelectorAll('input')].entries()) {
        const v=field.value.trim();
        if(!v) continue;
        const unit=r.role==='load'?profileUnit(v):'current';
        if(!Number.isFinite(quantity(unit,v,i))) {
          field.focus(); return 'Check '+field.getAttribute('aria-label')+' · enter '+(r.role==='load'?'current or power':'current')+'.';
        }
        values[operatingModes[k]]=v;
      }
      if(r.secondary && !r.inputEdge.railInput) {
        if(!Object.keys(values).length) continue;
        if(r.inputEdge.to!==r.n.id) return 'Use a dedicated connection for '+label(r)+'.';
        updates.push([r.inputEdge,values,true]);
      } else updates.push([profileOwner(r),values]);
    }
    mutate(()=>{
      for(const [target,values,extra] of updates) {
        const owner=extra?(target.railInput ||= {}):target;
        if(Object.keys(values).length) owner.profiles=values; else delete owner.profiles;
      }
    });
    refresh();
  });
}

// Sample each source once per mode. Its output already includes downstream losses.
function batterySamples(id,i) {
  return operatingModes.map(mode=>{
    const source=railAnalysis(i,mode).rows.get(id);
    const overload=[];
    function walk(r) {
      if(r.over) overload.push(r.n.name);
      for(const c of r.children) walk(c);
    }
    if(!source.issues.length) walk(source);
    return {mode,v:source.v,watts:source.issues.length?null:source.watts,overload};
  });
}
function batteryRuntime(samples,b) {
  const scale={Wh:1,Ah:samples[0].v,mAh:samples[0].v/1000}[b.unit];
  const wh=scale*b.capacity*b.usable/100;
  if(!(b.capacity>0 && b.usable>0 && b.usable<=100 && wh>0 && Number.isFinite(wh))) return {error:'Check capacity, usable percentage and source voltage.'};
  let duration=0, energy=0;
  const warnings=[];
  for(const s of samples) {
    const seconds=Number(b.seconds?.[s.mode] ?? 0);
    if(!Number.isFinite(seconds) || seconds<0) return {error:'Use non-negative cycle times.'};
    if(!seconds) continue;
    if(!Number.isFinite(s.watts)) return {error:s.mode+' · incomplete rail network'};
    duration+=seconds; energy+=s.watts*seconds;
    if(s.overload.length) warnings.push(s.mode+' · over capacity on '+s.overload.join(', '));
  }
  if(!duration) return {error:'Enter time in at least one mode.'};
  const average=energy/duration, hours=average>0?wh/average:null;
  const label=railFmt(wh,'Wh')+' usable · '+railFmt(average,'W')+' average · '+
    (hours==null?'No drain modelled':hours<1?railFmt(hours*60,'min'):railFmt(hours,'h')+(hours>=24?' ('+railFmt(hours/24,'days')+')':''));
  return {wh,average,hours,label,warnings};
}
function batteryDialog(sources,current,i,refresh) {
  let source=sources.find(s=>s===current) || sources[0], samples;
  const dlg=powerDialog('Battery runtime · '+conditions[i],`
    <div class="battery-fields">
    <label class="fld"><span>DC source</span><select name="source">${sources.map((s,j)=>`<option value="${j}">${esc(s.n.name)} · ${railFmt(s.v,'V')}</option>`).join('')}</select></label>
    <label class="fld"><span>Capacity</span><input name="capacity" type="number" min="0" step="any" required></label>
    <label class="fld"><span>Unit</span><select name="unit"><option>Wh</option><option>Ah</option><option>mAh</option></select></label>
    <label class="fld"><span>Usable %</span><input name="usable" type="number" min="0" max="100" step="any" required></label></div>
    <p class="hint-sm">Enter seconds per repeating cycle. Startup repeats each cycle. Use zero to skip a mode. Blank profile loads inherit Base.</p>
    <div class="rail-list"><table><thead><tr><th>Profile</th><th>Seconds</th><th>Source draw</th><th>Time share</th><th>Continuous runtime</th></tr></thead>
    <tbody>${operatingModes.map(m=>`<tr><td>${m}</td><td><input class="inp" aria-label="${m} seconds" name="${m}" type="number" min="0" step="any"></td><td></td><td></td><td></td></tr>`).join('')}</tbody></table></div>
    <div class="rail-heading"><b role="status"></b></div><div class="rail-error" data-warning></div>
    <p class="hint-sm">Estimate at nominal voltage, including converter losses. Adjust usable capacity for ageing, temperature and cut-off. Assumes a repeating average load.</p>
    <button type="button" class="btn sm" data-clear>Remove battery</button>`,()=>{
    const b=read(), result=batteryRuntime(samples,b);
    if(result.error) return result.error;
    mutate(()=>{source.cfg.battery=b;});
    refresh(source.n.id);
  });
  const fields=dlg.querySelector('form').elements;
  function read() {
    return {capacity:+fields.capacity.value,unit:fields.unit.value,usable:+fields.usable.value,
      seconds:Object.fromEntries(operatingModes.map(m=>[m,+fields[m].value]))};
  }
  function update() {
    const b=read(), result=batteryRuntime(samples,b);
    const total=Object.values(b.seconds).reduce((a,v)=>a+v,0);
    dlg.querySelectorAll('tbody tr').forEach((tr,j)=>{
      const s=samples[j];
      tr.cells[2].textContent=s.watts==null?'Check rail':railFmt(s.watts,'W')+(s.overload.length?' · OVER':'');
      tr.cells[3].textContent=total>0?(100*b.seconds[s.mode]/total).toFixed(1)+'%':'—';
      tr.cells[4].textContent=s.watts>0?railFmt(result.wh/s.watts,'h'):'—';
    });
    dlg.querySelector('[role=status]').textContent=result.label || result.error;
    dlg.querySelector('[data-warning]').textContent=result.warnings?.join(' · ') || '';
    dlg.querySelector('[role=alert]').textContent='';
  }
  function load() {
    source=sources[fields.source.selectedIndex];
    samples=batterySamples(source.n.id,i);
    const b=source.cfg.battery;
    fields.capacity.value=b?.capacity ?? ''; fields.unit.value=b?.unit || 'Wh'; fields.usable.value=b?.usable ?? 100;
    for(const m of operatingModes) fields[m].value=b?.seconds?.[m] ?? (m==='Normal'?60:0);
    dlg.querySelector('[data-clear]').hidden=!b;
    update();
  }
  fields.source.selectedIndex=sources.indexOf(source);
  dlg.oninput=e=>e.target===fields.source?load():update();
  dlg.querySelector('[data-clear]').onclick=()=>{
    mutate(()=>{delete source.cfg.battery;});
    dlg.close(); refresh(source.n.id);
  };
  load();
}
function batterySummary(n,i) {
  const result=batteryRuntime(batterySamples(n.id,i),n.rail.battery);
  return [n.name+' · Battery cycle',result.label || result.error,...(result.warnings || [])].join(' · ');
}
