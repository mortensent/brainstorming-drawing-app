// Runs inside the same sandbox in Linkboard and portable Side quest exports.
function revisionViewer(data) {
  const {images,diff} = data;
  const $ = s=>document.querySelector(s);
  const panes = [...document.querySelectorAll('section')];
  const colors = {added:'#008553',removed:'#d03645',changed:'#b56900',layout:'#2563eb'};
  const rows = diff.changes.map(c=>({...c,info:[...c.details,...(c.affected.length ? ['Connected to '+c.affected.join(', ')] : [])]}));
  for (const [key,title] of [['signals','Signal path'],['introduced','New check'],['resolved','Cleared check']]) {
    for (const msg of diff[key]) rows.push({kind:key,name:title,info:[msg]});
  }
  const items = new Map();
  const rects = images.map((img,i)=>{
    const host = panes[i];
    host.querySelector('b').textContent = img.name;
    const mount = host.querySelector('div');
    mount.innerHTML = img.svg;
    const svg = mount.firstElementChild;
    svg.lastElementChild.removeAttribute('transform');
    svg.querySelectorAll('[data-node],[data-edge],[data-pill]').forEach(g=>{
      const id = g.dataset.node || g.dataset.edge || g.dataset.pill;
      if (!items.has(id)) items.set(id,[]);
      items.get(id).push(g);
      g.addEventListener('click',()=>{
        const n = rows.findIndex(c=>c.id === id);
        if (n >= 0 && !moved) focus(n);
      });
    });
    return img.bounds;
  });
  const svgs = panes.map(p=>p.querySelector('svg'));
  let camera, drag, moved = false, selected = -1;
  function draw() {
    for (const svg of svgs) svg.setAttribute('viewBox',camera.join(' '));
  }
  function fit(rs=rects) {
    const x = Math.min(...rs.map(r=>r.x)), y = Math.min(...rs.map(r=>r.y));
    camera = [x,y,Math.max(...rs.map(r=>r.x+r.w))-x,Math.max(...rs.map(r=>r.y+r.h))-y];
    draw();
  }
  function focus(i) {
    selected = i;
    const boxes = (items.get(rows[i].id) || []).map(g=>{
      const r = g.getBBox(), t = g.transform.baseVal.consolidate()?.matrix;
      return {x:r.x+(t?.e || 0)-80,y:r.y+(t?.f || 0)-80,w:r.width+160,h:r.height+160};
    });
    if (boxes.length) fit(boxes);
    list();
    document.querySelector('.active')?.scrollIntoView({block:'nearest'});
  }
  function list() {
    const q = $('input[type=search]').value.toLowerCase(), layout = $('#layout').checked;
    const host = $('aside'); host.replaceChildren();
    let count = 0;
    for (const [,gs] of items) for (const g of gs) {
      g.style.opacity = '.45'; g.style.removeProperty('--change'); g.classList.remove('marked','chosen');
    }
    rows.forEach((r,i)=>{
      if (!layout && r.kind === 'layout') return;
      const info = layout && r.layout ? [...r.info,...r.layout] : r.info;
      if (![r.name,r.kind,...info].join(' ').toLowerCase().includes(q)) return;
      const color = colors[r.kind] || '#6251ab';
      for (const g of items.get(r.id) || []) {
        g.style.opacity = '1'; g.style.setProperty('--change',color);
        g.classList.add('marked'); g.classList.toggle('chosen',selected === i);
      }
      const button = document.createElement('button');
      button.style.borderLeftColor = color;
      button.classList.toggle('active',selected === i);
      const strong = document.createElement('strong');
      strong.textContent = r.name;
      const small = document.createElement('small');
      small.textContent = r.type ? (r.type === 'nodes' ? 'Box' : 'Connection')+' · '+r.kind : 'Analysis';
      small.style.color = color;
      button.append(small,strong);
      for (const detail of info) {
        const line = document.createElement('div'); line.textContent = detail; button.append(line);
      }
      button.onclick = ()=>focus(i); host.append(button); count++;
    });
    if (!count) host.textContent = rows.length ? 'No matching changes.' : 'No changes detected.';
  }
  for (const svg of svgs) {
    svg.onwheel = e=>{
      e.preventDefault();
      const p = new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
      const k = Math.exp(Math.sign(e.deltaY)*.2);
      const [x,y,w,h] = camera;
      if (w*k > 1 && w*k < 1e7) { camera = [p.x+(x-p.x)*k,p.y+(y-p.y)*k,w*k,h*k]; draw(); }
    };
    svg.onpointerdown = e=>{
      if (e.button !== 0) return;
      e.target.setPointerCapture(e.pointerId); moved = false;
      drag = {x:e.clientX,y:e.clientY,start:camera,k:svg.getScreenCTM().a};
    };
    svg.onpointermove = e=>{
      if (!drag) return;
      const dx=e.clientX-drag.x, dy=e.clientY-drag.y;
      if (Math.abs(dx)+Math.abs(dy)>3) moved=true;
      const [x,y,w,h]=drag.start;
      camera=[x-dx/drag.k,y-dy/drag.k,w,h]; draw();
    };
    svg.onpointerup = svg.onpointercancel = ()=>{ drag=null; };
  }
  $('input[type=search]').oninput = $('#layout').onchange = list;
  $('#overlay').onchange = e=> $('main').classList.toggle('overlay',e.target.checked);
  $('#fit').onclick = ()=>{ selected=-1; fit(); list(); };
  addEventListener('keydown',e=>{
    if (e.target.matches('input,button') || !['ArrowLeft','ArrowRight','Escape',' '].includes(e.key)) return;
    e.preventDefault(); parent.postMessage({type:'pcb-navigation',key:e.key},'*');
  });
  fit(); list();
}

function comparisonHTML(a,b,diff) {
  const data = JSON.stringify({images:[a,b].map(r=>({name:r.name,...r.image})),diff}).replace(/</g,'\\u003c');
  return `<!doctype html><style>
    *{box-sizing:border-box}body{margin:0;background:#f4f6fb;color:#19283a;font:14px system-ui;height:100vh;display:flex;flex-direction:column}
    header{display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding:9px;background:white;border-bottom:1px solid #dbe2eb}
    label{white-space:nowrap}button,input{font:inherit;padding:6px;border:1px solid #dce1ed;background:white;border-radius:6px}
    button{cursor:pointer}button:hover,.active{background:#e9edff}
    main{flex:1;min-height:0;display:flex;position:relative}
    section{flex:1;min-width:0;border-right:1px solid #d7ddeb;position:relative}
    section b{display:block;padding:9px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    section>div{position:absolute;inset:36px 0 0}
    section svg{width:100%;height:100%;touch-action:none;cursor:grab;user-select:none}
    .overlay section:first-child{position:absolute;inset:0 min(30%,320px) 0 0;opacity:.6}
    .overlay section:nth-child(2) b{text-align:right}
    .overlay section:nth-child(2)>div{opacity:.8}
    .overlay section b{max-width:50%}.overlay section:nth-child(2) b{margin-left:auto}
    aside{width:min(30%,320px);overflow:auto;padding:8px;background:white}
    aside button{border-left:4px solid;display:block;width:100%;text-align:left;margin-bottom:6px;padding:10px;overflow-wrap:anywhere}
    aside strong,small{display:block;margin-bottom:4px}aside div{font-size:13px;line-height:1.5}
    .marked{cursor:pointer}.chosen{filter:drop-shadow(0 0 5px var(--change))}
    .marked .body>*,.marked .line,.marked .pbg{stroke:var(--change)!important;stroke-width:3px!important}
    </style><header><button id="fit">Fit both</button><label><input id="overlay" type="checkbox"> Overlay</label>
    <label><input id="layout" type="checkbox" checked> Layout changes</label>
    <input type="search" aria-label="Search changes" placeholder="Search changes…"></header>
    <main><section><b></b><div></div></section><section><b></b><div></div></section><aside></aside></main>
    <script>(${revisionViewer.toString()})(${data})<`+'/script>';
}
