// Values stay in the units entered. Convert only for calculations.
const quantities = {
  voltage:['Voltage','V',{V:1,mV:.001}],
  current:['Current','mA',{mA:1,A:1000,uA:.001,nA:.000001}],
  power:['Power','W',{W:1,mW:.001,uW:.000001,kW:1000}],
  mass:['Mass','g',{g:1,kg:1000,mg:.001}],
  cost:['Cost','£',{'£':1,GBP:1,p:.01}],
  rate:['Data','Mbps',{Mbps:1,kbps:.001,bps:.000001,Gbps:1000}]
};
const budgetKeys = Object.keys(quantities);
const conditions = ['Minimum','Typical','Maximum'];
const currencyUnits={GBP:['£',{'£':1,GBP:1,p:.01}],USD:['$',{'$':1,USD:1}],EUR:['€',{'€':1,EUR:1}],AUD:['A$',{'A$':1,AUD:1}],NZD:['NZ$',{'NZ$':1,NZD:1}]};
function unitSpec(k) {
  return k==='cost'?['Cost',...(currencyUnits[doc.currency] || currencyUnits.GBP)]:quantities[k];
}
function quantity(k,raw,i) {
  if (raw == null || !String(raw).trim()) return null;
  const [,unit,scale] = unitSpec(k);
  if(k==='voltage') raw=String(raw).replace(/(\d+)[vV](\d+)/g,'$1.$2V').replace(/v(dc)?\b/gi,'V');
  const parts = String(raw).replace(/[μµ]/g,'u').split('/').map(x=>{
    x=x.trim();
    if(k==='cost' && x.startsWith(unit)) x=x.slice(unit.length)+unit;
    return x.match(/^(\d*\.?\d+)\s*([a-zA-Z£€$]*)$/);
  });
  if (![1,3].includes(parts.length) || parts.some(p=>!p)) return NaN;
  const explicit=parts.map(p=>p[2]).filter(Boolean);
  if(new Set(explicit).size>1 && explicit.length!==parts.length) return NaN;
  const fallback=explicit[0] || unit;
  const values=parts.map(p=>+p[1]*scale[p[2] || fallback]);
  return values.some((v,j)=>!Number.isFinite(v) || v<values[j-1]) ? NaN : values[i] ?? values[0];
}
function budgetTotals(k,i,profile='Base') {
  const totals=new Map(), children=new Map();
  const network=['current','power','rails'].includes(k)?railAnalysis(i,profile):null;
  if(k==='rails') {
    for(const [id,r] of network.rows) totals.set(id,r);
    for(const r of network.rows.values()) if(r.inputs?.length>1) {
      const incomplete=r.inputs.some(x=>x.issues.length);
      const watts=r.inputs.reduce((sum,x)=>sum+x.own,0);
      totals.set(r.n.id,{...r,label:r.inputs.length+' inputs · '+(incomplete?'Check loads':railFmt(watts,'W')),status:incomplete?'partial':'ok'});
    }
    totals.wires=network.wires;
    const roots=[...totals.values()].filter(r=>r.role==='source');
    const bad=[...totals.values()].some(r=>r.issues.length);
    const total=roots.reduce((a,r)=>a+r.watts,0);
    totals.set(null,{label:bad || !roots.length?'Incomplete power network':railFmt(total,'W')+' input'});
    return totals;
  }
  for(const n of doc.nodes) {
    const p=n.parent || null;
    if(!children.has(p)) children.set(p,[]);
    children.get(p).push(n);
  }
  function visit(n) {
    const id=n?.id ?? null, group=children.get(id);
    let value=0, known=0, count=0, rails=new Set();
    if(group) {
      for(const child of group) {
        const t=visit(child);
        value+=t.value; known+=t.known; count+=t.count;
        for(const v of t.rails) rails.add(v);
      }
    } else if(n) {
      count=1;
      const read=key=>quantity(key,n.budget?.[key],i);
      let v=read(k);
      if(k==='power' && v===null && read('voltage')!=null && read('current')!=null)
        v=read('voltage')*read('current')/1000;
      const rail=network?.rows.get(n.id);
      if(rail) {
        if(rail.inputs?.length>1) {
          if(k==='current') for(const x of rail.inputs) rails.add(x.parent?.n.id ?? null);
          v=rail.inputs.some(x=>x.issues.length)?null:rail.inputs.reduce((sum,x)=>sum+(k==='power'?x.own:x.input),0);
        } else if(k==='power') v=rail.issues.length ? null : rail.own+(rail.reserve?rail.reserve*rail.v/1000:0);
        else {
          v=rail.issues.length ? null : rail.role==='source'?0:rail.input;
          if(v) rails.add(rail.parent?.n.id ?? null);
          if(rail.reserve && v!=null) { v+=rail.reserve; rails.add(n.id); }
        }
      }
      if(Number.isFinite(v)) { value=v; known=1; if(k==='current' && v && !rail) rails.add(read('voltage')); }
    }
    const limit=quantity(k,(n || doc).limits?.[k],i);
    const mixed=k==='current' && (rails.size>1 || (!!group && (rails.has(null) || rails.has(NaN))));
    const over=!mixed && known && Number.isFinite(limit) && value>limit+1e-12*Math.max(value,limit);
    const fmt=v=>+v.toPrecision(6)+' '+unitSpec(k)[1];
    const label=(mixed && !group?'Separate inputs':mixed?'Check rails':known?fmt(value):'—')+(Number.isFinite(limit)?' / '+fmt(limit):'')+
      (over?' · OVER':'')+(known && known<count?' · '+(count-known)+' missing':'');
    const t={value,count,known,rails,label,status:over?'over':mixed || known && known<count?'partial':'ok'};
    totals.set(id,t); return t;
  }
  visit(null); return totals;
}
let budgetBadges;
function budgetBadge(n,w,h) {
  const t=budgetBadges?.get(n.id);
  if(!t) return '';
  const width=t.label.length*6.6+14;
  return `<g pointer-events="none" transform="translate(${(w-width)/2},${h+3})"><rect width="${width}" height="18" rx="5" fill="${{over:'#bd3045',partial:'#925410',ok:'#12685e'}[t.status]}"/><text x="${width/2}" y="13" text-anchor="middle" style="font:11px monospace;fill:white">${esc(t.label)}</text></g>`;
}
function openBudget(start=view.budget?.k || 'power',condition=view.budget?.i ?? 1) {
  const dlg=$('#dlg'), body=$('#dlg-body');
  let k=start, i=condition, profile=view.budget?.profile || 'Base', flow=view.budget?.flow || 'off';
  const rows=[[null,0],...treeOrder()], fields=rows.map(([n])=>!n || isContainer(n)?'limits':'budget');
  $('#dlg-title').textContent='Engineering budgets';
  dlg.className='wide budgets';
  body.innerHTML=`<div class="btns"><select class="inp" id="metric"><option value="rails">Power rails</option>${budgetKeys.slice(1).map(key=>`<option value="${key}">${quantities[key][0]}</option>`).join('')}</select>
    <select class="inp" id="condition">${conditions.map(x=>`<option>${x}</option>`).join('')}</select>
    <select class="inp" id="currency" aria-label="Drawing currency">${Object.keys(currencyUnits).map(c=>`<option>${c}</option>`).join('')}</select>
    <button class="btn sm" id="budget-overlay"></button><button class="btn sm primary" id="budget-review">Create summary slides</button></div>
    ${k==='rails'?'<div class="rail-heading">'+profileSelectors(profile,flow)+'<button id="edit-profiles" class="btn sm">Edit profiles</button><small>Line width uses a fixed log scale</small></div>':''}
    <p class="hint-sm">Enter a value or min / typical / max, e.g. 5 / 10 / 25 mA. Paste spreadsheet cells into the grid. Group rows set limits. Blank power uses V × I. With assigned rail roles, power totals include device loads and conversion losses. Select Power rails for output demand. Enter 0 for no load.</p>
    <div class="budget-grid"><table><thead><tr><th>Component</th>${budgetKeys.map(key=>`<th>${unitSpec(key).slice(0,2).join(' · ')}</th>`).join('')}<th>Result</th></tr></thead><tbody></tbody></table></div>
    <p id="budget-status" role="status"></p>`;
  $('#currency').hidden=k==='rails';
  $('#currency').value=doc.currency || 'GBP';
  $('#currency').onchange=e=>{
    const currency=e.target.value, costs=[];
    for(const n of [doc,...doc.nodes]) for(const field of [n.limits,n.budget]) if(field?.cost!=null) costs.push(field);
    if(costs.length && !confirm('Relabel all costs as '+currency+' without exchange rate conversion?')) { e.target.value=doc.currency || 'GBP'; return; }
    mutate(()=>{
      for(const f of costs) f.cost=(String(f.cost).includes('/')?[0,1,2]:[1]).map(j=>quantity('cost',f.cost,j)).join(' / ');
      doc.currency=currency;
    });
    openBudget(k,i);
  };
  const grid=body.querySelector('tbody'), status=$('#budget-status');
  const active=()=>!(view.hidePower && ['rails','current','power'].includes(k)) && view.budget?.k===k && view.budget.i===i &&
    (k!=='rails' || (view.budget.profile || 'Base')===profile && (view.budget.flow || 'off')===flow);
  if(k==='rails') {
    $('#dlg .profile-select').onchange=e=>{profile=e.target.value; refresh();};
    $('#dlg .flow-select').onchange=e=>{flow=e.target.value; refresh();};
    $('#edit-profiles').onclick=()=>profilesDialog(i,refresh);
  }
  function refresh() {
    if(k==='rails') {
      $('#budget-overlay').textContent=active()?'Hide on canvas':'Show on canvas';
      body.querySelector('.hint-sm').hidden=true;
      grid.closest('.budget-grid').hidden=true;
      let host=body.querySelector('.rail-host');
      if(!host) { host=document.createElement('div'); host.className='rail-host'; body.append(host); }
      railPlanner(host,i,profile); return;
    }
    const totals=budgetTotals(k,i);
    $('#budget-overlay').textContent=active()?'Hide on canvas':'Show on canvas';
    rows.forEach(([n],r)=>{
      const t=totals.get(n?.id ?? null), cell=grid.rows[r].lastElementChild;
      cell.textContent=t.label; cell.className=t.status;
    });
  }
  const multi=new Set(doc.nodes.filter(n=>n.rail?.role==='load' && deviceFeeds(n).length>1));
  grid.innerHTML=rows.map(([n,d],r)=>`<tr class="${fields[r]}"><td style="padding-left:${d*14+6}px">${esc(n?n.name:'Drawing')}${multi.has(n)?' · first input':''}${fields[r]==='limits'?' · limit':''}</td>${budgetKeys.map((key,c)=>`<td>${!c && fields[r]==='limits'?'':`<input aria-label="${esc(n?.name || 'Drawing')} ${key}" data-r="${r}" data-c="${c}" value="${esc((n || doc)[fields[r]]?.[key] ?? '')}">`}</td>`).join('')}<td></td></tr>`).join('');
  function apply(batch) {
    const changes=[];
    for(const [r,c,v] of batch) {
      const input=grid.rows[r]?.cells[c+1]?.querySelector('input'), key=budgetKeys[c];
      if(!input && !v) continue;
      if(!input || Number.isNaN(quantity(key,v,i))) {
        status.textContent='No changes saved. Check row '+(r+1)+' · '+(key || 'outside grid')+'. Use ascending values and supported units.';
        if(input) input.value=(rows[r][0] || doc)[fields[r]]?.[key] ?? '';
        return;
      }
      changes.push({r,key,v,input});
    }
    mutate(()=>changes.forEach(({r,key,v,input})=>{
      const owner=rows[r][0] || doc, field=fields[r];
      if(v) (owner[field] ||= {})[key]=v;
      else if(owner[field]) { delete owner[field][key]; if(!Object.keys(owner[field]).length) delete owner[field]; }
      input.value=v;
    }));
    status.textContent='Updated drawing'; refresh();
  }
  grid.onchange=({target:t})=>apply([[+t.dataset.r,+t.dataset.c,t.value.trim()]]);
  grid.onpaste=e=>{
    const text=e.clipboardData.getData('text/plain').replace(/\r/g,'').replace(/\n$/,'');
    if(!/[\t\n]/.test(text)) return;
    e.preventDefault();
    apply(text.split('\n').flatMap((line,r)=>line.split('\t').map((v,c)=>[r+Number(e.target.dataset.r),c+Number(e.target.dataset.c),v.trim()])));
  };
  $('#metric').value=k; $('#condition').selectedIndex=i;
  $('#metric').onchange=$('#condition').onchange=()=>{ const next=$('#metric').value; i=$('#condition').selectedIndex; if(next!==k) openBudget(next,i); else refresh(); };
  $('#budget-overlay').onclick=()=>{ view.budget=active()?null:k==='rails'?{k,i,profile,flow}:{k,i}; if(['rails','current','power'].includes(k)) view.hidePower=false; render(); dlg.close(); };
  $('#budget-review').onclick=()=>budgetReview(k,i,k==='rails'?profile:'Base');
  refresh(); if(!dlg.open) dlg.showModal();
}
function budgetReview(k,i,profile) {
  const totals=budgetTotals(k,i,profile), id=uid('r');
  const lines=k==='rails'?[...railAnalysis(i,profile).rows.values()].map(r=>inputName(r)+(r.parent?' on '+r.parent.n.name:'')+' · '+r.label):[...treeOrder()].filter(([n])=>!n.parent || totals.get(n.id).status==='over').map(([n])=>n.name+' · '+totals.get(n.id).label);
  if(k==='rails') for(const n of doc.nodes) if(n.rail?.battery && totals.get(n.id)?.role==='source') lines.push(batterySummary(n,i));
  const findings=[...doc.nodes,...doc.edges].flatMap(n=>(n.evidence || []).map(a=>(n.name || n.label || tagOf(n)?.name || 'Connection')+' · '+a.summary));
  const win=presentationTarget();
  if(!win) return toast('Allow pop-ups to create slides');
  revisionOp('reviews','add',{id,type:'budget',title:doc.title,metric:(profile==='Base'?'':profile+' · ')+conditions[i]+' '+(k==='rails'?'Power rails':quantities[k][0]),total:totals.get(null).label,lines,findings})
    .then(()=>win.location.href=new URL(appPage('sidequest/') + '?review='+id,location.href).href)
    .catch(e=>{if (!nativeApp) win.close();toast(e.message);});
}

// Evidence blobs stay local. Revisions and undo retain immutable references.
function evidenceFile(method,arg) {
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('linkboard-evidence',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('files',{keyPath:'id'});
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{
      const db=req.result, tx=db.transaction('files',method==='get'?'readonly':'readwrite');
      const op=tx.objectStore('files')[method](arg);
      tx.oncomplete=()=>resolve(op.result);
      tx.onabort=()=>reject(tx.error);
      db.close();
    };
  });
}
function engineeringInspector(ids) {
  const n=ids.length===1 && (byId(ids[0]) || edgeById(ids[0]));
  if(!n) return '';
  const files=n.evidence || [];
  const group=byId(n.id) && isContainer(n), field=group?'limits':'budget';
  return `<div class="sec">${byId(n.id)?`<details><summary>${group?'Group limits':'Engineering values'}</summary>
      ${budgetKeys.filter(key=>!group || key!=='voltage').map(key=>`<label class="fld"><span>${quantities[key][0]}</span>
      <input data-quantity="${key}" placeholder="${unitSpec(key)[1]}" value="${esc(n[field]?.[key] ?? '')}" ${EDIT?'':'readonly'}></label>`).join('')}
      ${EDIT?'<button class="btn sm" data-budget>All budgets</button>':''}</details>`:''}
    <details><summary>Evidence · ${files.length}</summary>
    ${files.map((a,j)=>`<p>${esc(a.summary)}</p>${a.fileId?`<button class="btn sm" data-download="${j}">${esc(a.filename)}</button>`:''}
      ${EDIT?`<button class="btn sm" data-unlink="${j}">Remove</button>`:''}`).join('')}
    ${EDIT?`<label class="fld"><span>Finding for review slides</span><textarea id="finding" maxlength="240"></textarea></label>
    <input type="file" id="proof" style="max-width:100%"><p class="hint-sm">Optional file stays in this browser. Removing a reference keeps the file for older revisions.</p>
    <button class="btn sm" data-proof>Add finding</button>`:''}</details>
    ${EDIT?'<button class="btn sm" data-viewers>Viewer links</button><div class="hint-sm" id="linked-viewers"></div>':''}</div>`;
}
insp.addEventListener('change',({target:t})=>{
  const k=t.dataset.quantity, n=byId([...view.sel][0]);
  if(!EDIT || !n || !k) return;
  const field=isContainer(n)?'limits':'budget', v=t.value.trim();
  if(Number.isNaN(quantity(k,v,1))) {
    t.value=n[field]?.[k] ?? '';
    return toast('Use a value or min / typical / max in '+unitSpec(k)[1]);
  }
  mutate(()=>{
    if(v) (n[field] ||= {})[k]=v;
    else if(n[field]) { delete n[field][k]; if(!Object.keys(n[field]).length) delete n[field]; }
  },null,{fromInspector:true});
  for(const input of insp.querySelectorAll('[data-quantity]')) if(input.dataset.quantity===k) input.value=v;
  if(n.rail?.role==='load') {
    if(k==='power') renderInspector();
    else if(k==='current') {
      const inputs=insp.querySelector('.rail-inputs');
      if(inputs) inputs.outerHTML=inputControls(n);
    }
  }
});
insp.addEventListener('click',async e=>{
  const t=e.target.dataset, id=[...view.sel][0], n=byId(id) || edgeById(id);
  if(!n) return;
  try {
    if(t.download!=null) {
      const a=n.evidence[t.download], record=await evidenceFile('get',a.fileId);
      if(record) downloadBlob(a.filename,record.file);
      else toast('Attachment unavailable in this browser');
    }
    if(!EDIT) return;
    if(t.viewers!=null) linkedViewers(id,$('#linked-viewers'));
    if(t.budget!=null) {
      openBudget();
      const row=treeOrder().findIndex(([item])=>item===n)+1;
      $('#dlg-body tbody').rows[row]?.querySelector('input')?.focus();
    }
    if(t.unlink!=null) mutate(()=>n.evidence.splice(+t.unlink,1));
    if(t.proof!=null) {
      const summary=$('#finding').value.trim(), file=$('#proof').files[0];
      if(!summary) return toast('Enter a finding first');
      const a={summary,at:Date.now()};
      if(file) {
        a.filename=file.name; a.fileId=uid('file'); e.target.disabled=true;
        await evidenceFile('add',{id:a.fileId,file});
      }
      if(n===(byId(id) || edgeById(id))) mutate(()=>(n.evidence ||= []).push(a));
    }
  } catch(err) { e.target.disabled=false; toast(err.message); }
});

// Only inspect saved decks when the user asks for links on this item.
function linkedViewers(id,host) {
  host.replaceChildren();
  const library=JSON.parse(ls.get('sidequest.library') || '[]');
  for(const {id:deckId,title} of library) {
    const d=JSON.parse(ls.get('sidequest.deck.'+deckId) || 'null');
    for(const s of d?.scenes || []) if(s.c.lb===doc.id) for(const p of s.c.probes || []) {
      if((p.id!==id && !p.id.startsWith(id+'~')) || !d.scenes.some(x=>x.id===p.target)) continue;
      const a=document.createElement('a');
      a.className='btn sm'; a.textContent=title+' · '+p.name+' → '+p.label;
      a.target='_blank'; a.rel='noopener';
      a.href=appPage('sidequest/') + '?'+new URLSearchParams({presentation:deckId,scene:s.id,probe:p.key});
      host.append(a);
    }
  }
  if(!host.children.length) host.textContent='Use Link viewers on a linked diagram slide in Side quest.';
}

function evidenceRefs(d) {
  return [...d.nodes,...(d.edges || [])].flatMap(o=>o.evidence || []).filter(a=>a.fileId);
}
async function evidenceArchive() {
  const copy=JSON.parse(JSON.stringify(doc)), files=new Map();
  for(const a of evidenceRefs(copy)) {
    if(files.has(a.fileId)) continue;
    const record=await evidenceFile('get',a.fileId);
    if(!record) throw Error('Missing attachment: '+a.filename);
    const data=await new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result);
      reader.onerror=()=>reject(reader.error);
      reader.readAsDataURL(record.file);
    });
    files.set(a.fileId,data);
  }
  copy.evidenceFiles=Object.fromEntries(files);
  download(fileBase()+'.evidence.json',JSON.stringify(copy),'application/json');
}
async function restoreEvidence(d) {
  const files=d.evidenceFiles;
  if(!files) return;
  const refs=evidenceRefs(d), replacements=new Map();
  for(const a of refs) {
    if(replacements.has(a.fileId)) continue;
    const data=files[a.fileId];
    if(typeof data!=='string' || !/^data:[^,]*;base64,/.test(data)) throw Error('Missing or invalid evidence file');
    const bytes=Uint8Array.from(atob(data.slice(data.indexOf(',')+1)),c=>c.charCodeAt(0));
    replacements.set(a.fileId,{id:uid('file'),file:new Blob([bytes])});
  }
  for(const record of replacements.values()) await evidenceFile('add',record);
  for(const a of refs) a.fileId=replacements.get(a.fileId).id;
  delete d.evidenceFiles;
  d.id=uid('d');
}
