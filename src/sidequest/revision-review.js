// Build ordinary editable scenes from frozen drawing versions. Do not set
// c.lb here: refreshing the live drawing must never overwrite a baseline.
function changeReviewDeck({a,b,diff},attachment) {
  const trim = (v,n=80) => {
    const s = String(v || '').replace(/\s+/g,' ').trim();
    return s.length > n ? s.slice(0,n-1)+'…' : s;
  };
  const path = trim(a.name,32)+' → '+trim(b.name,32);
  const title = b.doc.title || 'Design review';
  const {changes,signals,introduced,resolved} = diff;
  const count = kind => changes.filter(c=>c.kind===kind).length;
  const main = [];
  function add(k,t,c,tr) {
    if (main.length) main[main.length-1].next=k;
    main.push({k,t,c,tr,key:true});
  }
  function points(k,kicker,title,items,notes=items) {
    if (!items.length) return;
    const top = items.slice(0,4).map(s=>trim(s,70));
    if (items.length > 4) top.push((items.length-4)+' more in the interactive comparison');
    add(k,'bullets',{kicker,title,body:top.join('\n'),notes:notes.join('\n')});
  }
  add('intro','title',{kicker:'Engineering change review',title:trim(title,55),sub:path,notes:b.note});
  const number = (n,word) => n+' '+word+(n===1?'':'s');
  const summary = [
    `${count('added')} added · ${count('removed')} removed · ${count('changed')} modified`,
    number(count('layout'),'layout-only edit'),
    number(signals.length,'signal path change'),
    number(introduced.length,'new check')+' · '+resolved.length+' cleared'
  ];
  points('overview',path,'What changed?',summary);
  for (const [key,r] of [['before',a],['after',b]]) {
    if (!r.doc.nodes.length) continue;
    const diagram = lbToDiagram(r.doc,'diagram');
    add(key,'diagram',{title:trim(r.name,55),kicker:key==='before'?'Earlier design':'Later design',diagram,notes:r.note},
      key==='after' && a.doc.nodes.length ? 'morph' : 'fade');
  }
  const engineering = changes.filter(c=>c.kind!=='layout');
  const details = [...new Set(engineering.flatMap(c=>c.details.length ?
    c.details.map(s=>s.includes(' pin ') || s.startsWith('Name ') ? s : trim(c.name,28)+' · '+s) :
    [c.kind.charAt(0).toUpperCase()+c.kind.slice(1)+' · '+c.name]))];
  details.sort((x,y)=>Number(y.includes(' pin '))-Number(x.includes(' pin ')));
  points('interfaces','Design changes','Components and interfaces',details);
  points('paths','Connectivity','Signal paths to review',diff.signalSummary,signals);
  points('checks','Design checks','New and cleared findings',[
    ...introduced.map(x=>'New · '+x),...resolved.map(x=>'Cleared · '+x)]);
  add('hub','questions',{title:'What should we inspect?',kicker:'Design review',notes:'Choose a question. Advance to return here.'});
  const hub = main[main.length-1];
  hub.det = [['comparison','Compare both drawings']];
  const branches = [{k:'comparison',t:'document',c:{title:'Drawing comparison',kicker:path,doc:attachment,
    notes:'Select a change to focus both drawings. Scroll to zoom. Drag to pan.'}}];
  const neighbors = [...new Set(engineering.flatMap(c=>c.affected))];
  if (neighbors.length) {
    hub.det.push(['affected','Which parts connect to the changes?']);
    branches.push({k:'affected',t:'bullets',c:{title:'Connected components',kicker:'Potential impact · verify during review',
      body:neighbors.slice(0,5).map(n=>trim(n,60)).join('\n'),notes:neighbors.join('\n')}});
  }
  add('close','bullets',{title:'Review decisions',kicker:path,
    body:[introduced.length?'Assign owners for the new findings.':'Confirm the scope of the design checks.',
      signals.length?'Verify the changed signal paths on the bench.':'Confirm the proposed changes against the requirements.',
      'Record the decision and any follow-up tests.'].join('\n')});
  const d = build(trim(title,70)+' · '+path,'midnight',[...main,...branches]);
  autoLayoutDeck(d);
  return d;
}
async function receiveReview(id) {
  const job = await revisionOp('reviews','get',id);
  if (!job) throw Error('This review has already been imported or is unavailable in this browser.');
  if (job.type==='budget') {
    const slides=[{k:'start',t:'title',key:true,c:{title:job.title,kicker:job.metric,sub:job.total}}];
    for(const [title,items] of [[job.metric,job.lines],['Review findings',job.findings]]) {
      for(let j=0;j<items.length;j+=4) {
        const k='review'+slides.length, lines=items.slice(j,j+4);
        slides.at(-1).next=k;
        slides.push({k,t:'bullets',key:true,c:{title,kicker:job.title,body:lines.map(x=>x.length>94?x.slice(0,93)+'…':x).join('\n'),notes:lines.join('\n')}});
      }
    }
    const deck=build(job.title+' · '+job.metric,'midnight',slides);
    autoLayoutDeck(deck);
    if(!loadDeck(deck)) return;
  } else {
    const file = new Blob([job.html],{type:'text/html'});
    const fileId = await FILES.put(file);
    const d = changeReviewDeck(job,{name:'Drawing comparison.lbreview.html',fileId,size:file.size});
    if (!loadDeck(d)) return;
  }
  const url = new URL(location.href);
  url.searchParams.delete('review');
  history.replaceState(null,'',url);
  await revisionOp('reviews','delete',id);
  toast('Review saved to your presentations');
}
