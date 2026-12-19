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
function walkthroughDeck(job) {
  const trim = (v, n = 80) => {
    const s = String(v || '').replace(/\s+/g, ' ').trim();
    return s.length > n ? s.slice(0, n - 1) + '…' : s;
  };
  const d = job.doc, ns = d.nodes || [], es = d.edges || [], tags = d.tags || [];
  const byId = id => ns.find(n => n.id === id);
  const tagById = id => tags.find(t => t.id === id);
  const kidsOf = id => ns.filter(n => n.parent === id);
  const tree = id => {
    const out = new Set();
    const walk = x => { if (out.has(x)) return; out.add(x); for (const c of kidsOf(x)) walk(c.id); };
    walk(id); return out;
  };
  const root = job.rootId ? byId(job.rootId) : null;
  const scope = root ? tree(root.id) : new Set(ns.map(n => n.id));
  const scopeNodes = ns.filter(n => scope.has(n.id) && (!root || n.id !== root.id));
  const leaves = scopeNodes.filter(n => !kidsOf(n.id).length);
  const ends = e => [e.from, e.to, ...(e.taps || []).map(t => t.node)].filter(Boolean);
  const internalEdges = es.filter(e => { const x = ends(e); return x.length >= 2 && x.every(id => scope.has(id)); });
  const externalEdges = root ? es.filter(e => { const x = ends(e); return x.some(id => scope.has(id)) && x.some(id => !scope.has(id)); }) : [];
  const main = [], branches = [];
  const add = (k, t, c, tr = 'morph') => {
    if (main.length) main[main.length - 1].next = k;
    main.push({ k, t, c, tr, key: true });
  };
  const title = trim(job.title || d.title || 'Architecture walkthrough', 55);
  const subParts = [
    `${leaves.length || scopeNodes.length} component${(leaves.length || scopeNodes.length) === 1 ? '' : 's'}`,
    `${internalEdges.length} internal link${internalEdges.length === 1 ? '' : 's'}`,
  ];
  if (externalEdges.length) subParts.push(`${externalEdges.length} external interface${externalEdges.length === 1 ? '' : 's'}`);
  add('intro', 'title', {
    kicker: root ? 'Subsystem walkthrough' : 'Architecture walkthrough',
    title,
    sub: subParts.join(' · '),
    notes: root?.notes || d.desc || '',
  }, 'fade');

  // Slide 2: System context (whole diagram, highlighting the subsystem when scoped)
  if (root) {
    const ctxView = { mode: 'part', groups: [root.id], tags: [], nodes: [], rest: 'fade', frame: 'all' };
    add('context', 'diagram', {
      kicker: 'System context',
      title: 'Where ' + trim(root.name, 36) + ' sits',
      lb: d.id,
      lbView: ctxView,
      diagram: lbToDiagram(d, 'diagram', null, ctxView),
      notes: externalEdges.length
        ? 'External connections:\n' + externalEdges.map(e => {
            const t = tagById(e.tag);
            return '• ' + (t?.name || e.label || 'Connection') + ': ' + ends(e).map(id => byId(id)?.name || id).join(' ↔ ');
          }).join('\n')
        : 'Overview of the full system before focusing on ' + root.name + '.',
    }, 'fade');
  }

  // Slide 3: Focus view of the subsystem (or whole diagram)
  const focusView = root
    ? { mode: 'part', groups: [root.id], tags: [], nodes: [], rest: 'fade', frame: 'focus' }
    : { mode: 'all' };
  add('overview', 'diagram', {
    kicker: root ? 'Inside the subsystem' : 'System overview',
    title: root ? trim(root.name, 55) + ' · components' : title,
    lb: d.id,
    lbView: focusView,
    diagram: lbToDiagram(d, 'diagram', null, focusView),
    notes: leaves.map(n => '• ' + n.name + (n.notes ? ' — ' + n.notes : '')).join('\n'),
  }, root ? 'morph' : 'fade');

  // Progressive layers by tag category
  const byCat = new Map();
  for (const e of internalEdges) {
    const t = tagById(e.tag);
    const cat = t?.cat || 'Connections';
    if (!byCat.has(cat)) byCat.set(cat, { tagIds: new Set(), edges: [] });
    if (e.tag) byCat.get(cat).tagIds.add(e.tag);
    byCat.get(cat).edges.push(e);
  }
  const catOrder = ['Power', 'Communications', 'Signals', 'Mechanical', 'Fluid & Thermal', 'Project'];
  const cats = [...byCat.keys()].sort((a, b) => (catOrder.indexOf(a) + 1 || 99) - (catOrder.indexOf(b) + 1 || 99));
  let layerIdx = 0;
  for (const cat of cats) {
    const info = byCat.get(cat);
    const tagIds = [...info.tagIds];
    if (!tagIds.length) continue;
    const touched = [...new Set(info.edges.flatMap(ends).filter(id => scope.has(id)))];
    const lv = { mode: 'part', groups: [], tags: tagIds, nodes: touched, rest: 'fade', frame: 'focus' };
    add('layer' + (++layerIdx), 'diagram', {
      kicker: 'Layer ' + layerIdx + ' · ' + cat,
      title: cat + ' connections',
      lb: d.id,
      lbView: lv,
      diagram: lbToDiagram(d, 'diagram', null, lv),
      notes: info.edges.map(e => {
        const t = tagById(e.tag);
        const sigs = (t?.signals || []).map(s => s.name).join(', ');
        return '• ' + (t?.name || e.label || 'Link') + ': ' + ends(e).map(id => byId(id)?.name || id).join(' → ') + (sigs ? ' [' + sigs + ']' : '');
      }).join('\n'),
    }, 'morph');
  }

  // Event walkthrough slides (if requested or present on the diagram)
  const allEvents = Array.isArray(d.events) ? d.events : [];
  const chosenEvents = job.eventId
    ? allEvents.filter(ev => ev.id === job.eventId)
    : allEvents.filter(ev => ev.steps?.some(st => scope.has(st.node) || scope.has(st.toNode)));
  const primaryEv = chosenEvents[0];
  if (primaryEv?.steps?.length) {
    primaryEv.steps.forEach((st, i) => {
      const stepNodes = [st.node, st.toNode].filter(Boolean);
      const ed = es.find(e => e.id === st.edge);
      const stepTags = ed?.tag ? [ed.tag] : [];
      const evView = { mode: 'part', groups: [], tags: stepTags, nodes: stepNodes, rest: 'fade', frame: 'all' };
      add('ev' + (i + 1), 'diagram', {
        kicker: `Step ${i + 1} of ${primaryEv.steps.length} · ${primaryEv.name}`,
        title: trim((st.title || 'Event step') + (st.signal ? ' (' + st.signal + ')' : ''), 60),
        lb: d.id,
        lbView: evView,
        diagram: lbToDiagram(d, 'diagram', null, evView),
        notes: [st.kind ? '[' + st.kind.toUpperCase() + ']' : '', st.signal ? 'Signal: ' + st.signal : '', st.detail || ''].filter(Boolean).join('\n'),
      }, 'morph');
    });
  }

  // Summary / Interfaces slide
  const summaryLines = [];
  if (externalEdges.length) {
    summaryLines.push(...externalEdges.slice(0, 4).map(e => {
      const t = tagById(e.tag);
      return trim((t?.name || e.label || 'Interface') + ': ' + ends(e).map(id => byId(id)?.name || id).join(' ↔ '), 72);
    }));
  } else {
    summaryLines.push(...leaves.slice(0, 4).map(n => trim(n.name + (n.props?.[0] ? ' · ' + n.props[0].join(': ') : ''), 72)));
  }
  if (job.checks?.length) summaryLines.push(`${job.checks.length} open design check${job.checks.length === 1 ? '' : 's'} to review`);
  if (summaryLines.length) {
    add('summary', 'bullets', {
      kicker: root ? 'External interfaces & checks' : 'Key components & checks',
      title: 'Review checklist',
      body: summaryLines.join('\n'),
      notes: (job.checks || []).join('\n'),
    }, 'fade');
  }

  const deck = build(title + ' · Walkthrough', 'midnight', [...main, ...branches]);
  autoLayoutDeck(deck);
  return deck;
}
function questionsReviewDeck(job) {
  const trim = (v, n = 72) => { const s = String(v || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const d = job.doc, items = job.items || [];
  const main = [
    { k: 'intro', t: 'title', key: true, next: 'hub', c: { kicker: 'Design review', title: trim(job.title || d.title, 55), sub: `${items.length} open item${items.length === 1 ? '' : 's'} for discussion` } },
    { k: 'hub', t: 'questions', key: true, det: [], c: { kicker: 'Open items', title: 'Questions & decisions to resolve', notes: 'Select any item to inspect the relevant part of the diagram. Advance to return here.' } },
  ];
  const branches = [];
  items.forEach((it, i) => {
    const key = 'q' + (i + 1);
    main[1].det.push([key, trim(`${it.targetName}: ${it.text}`, 58)]);
    const focusNodes = it.targetType === 'node' ? [it.targetId] : (() => { const e = (d.edges || []).find(x => x.id === it.targetId); return e ? [e.from, e.to, ...(e.taps || []).map(t => t.node)].filter(Boolean) : []; })();
    const lv = focusNodes.length ? { mode: 'part', groups: [], tags: [], nodes: focusNodes, rest: 'fade', frame: 'all' } : { mode: 'all' };
    branches.push({ k: key, t: 'diagram', c: { kicker: `${it.kind.toUpperCase()} · ${it.targetName}`, title: trim(it.text, 64), lb: d.id, lbView: lv, diagram: lbToDiagram(d, 'diagram', null, lv), notes: `Raised by ${it.author || 'Reviewer'}\n${it.text}` } });
  });
  const deck = build(trim(job.title || d.title, 55) + ' · Open Questions', 'midnight', [...main, ...branches]);
  autoLayoutDeck(deck);
  return deck;
}
async function receiveReview(id) {
  const job = await revisionOp('reviews','get',id);
  if (!job) throw Error('This review has already been imported or is unavailable in this browser.');
  if (job.type==='walkthrough') {
    const deck = walkthroughDeck(job);
    if (!loadDeck(deck)) return;
  } else if (job.type==='questions') {
    const deck = questionsReviewDeck(job);
    if (!loadDeck(deck)) return;
  } else if (job.type==='budget') {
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
