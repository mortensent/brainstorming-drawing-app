// The Ranges box: a table read from the top, where the first row that fits gives the result.
// One drawing serves the editors, the live view and exports. Each input lands on the row it
// supplies and that cell names its source, so a still picture is enough to read the logic.
const RANGE_ROW={title:1.2,value:1.15,foot:.2};
const rangeUnits=(c,title=true)=>(title?RANGE_ROW.title:.1)+RANGE_ROW.value+Decisions.bands(c).length+1+RANGE_ROW.foot;
// Height of a slot from the top of the box. A result comes in just under its row's limit.
function rangeSlotY(c,key,h,title=true){
  const u=h/rangeUnits(c,title), top=title?RANGE_ROW.title:.1;
  if(key==='value')return (top+RANGE_ROW.value/2)*u;
  const list=Decisions.bands(c), i=key==='to-else'?list.length:list.findIndex(b=>key.endsWith('-'+b.id));
  return (top+RANGE_ROW.value+i+(key.startsWith('to-')?.84:.5))*u;
}
// Where a wire should meet a box, or null when any side will do.
function inputSlotY(run,from,to,h){
  const c=run?.nodes.get(to)?.logic;
  if(c?.op!=='ranges')return null;
  const w=run.wired(to), key=Object.keys(w).find(k=>w[k]===from);
  return key?rangeSlotY(c,key,h):null;
}
// The slot under a point, both given as fractions of the box. The first wire is always the value.
function rangeSlotAt(run,id,fx,fy){
  const c=run.nodes.get(id).logic, list=Decisions.bands(c), row=Math.floor(fy*rangeUnits(c)-RANGE_ROW.title-RANGE_ROW.value);
  if(run.wired(id).value===null||row<0)return 'value';
  return row>=list.length?'to-else':(fx<.5?'limit-':'to-')+list[row].id;
}
// A box used in several cells has one wire, which carries all their names.
function groupWires(map){
  const ids=[], roles=[];
  for(const [key,from] of Object.entries(map)){
    if(from==null)continue;
    const i=ids.indexOf(from);
    if(i<0){ids.push(from);roles.push(key)}else roles[i]+=','+key;
  }
  return {ids,roles};
}
function dropOnRange(graph,from,to,fx,fy){
  const run=Decisions.create(graph), a=run.nodes.get(from), b=run.nodes.get(to);
  if(b?.logic.op!=='ranges'||!a||!Decisions.gives(a.logic.op,'number'))return null;
  const key=rangeSlotAt(run,to,fx,fy), row=key==='to-else'?'otherwise':run.bandText(to,key.replace(/^(limit|to)-/,''));
  return {...groupWires({...run.wired(to),[key]:from}),note:a.name+(key==='value'?' is the value to check':key.startsWith('limit')?' sets the limit':' is the result for “'+row+'”')};
}
// A box keeps its row height when ranges are added, and widens for its second dice.
function growBox(box,before,after){
  if(before?.op==='dice'&&after?.op==='dice'){
    const [a,b]=[before,after].map(c=>Decisions.pool(c).count>1), w=Math.round(b?box.w*1.6:box.w/1.6);
    if(a!==b&&(b?box.w<box.h*1.2:box.w>box.h*1.2)){box.x=Math.round(box.x+(box.w-w)/2);box.w=w}
  }
  if(before?.op==='ranges'&&after?.op==='ranges')box.h=Math.round(box.h*rangeUnits(after)/rangeUnits(before));
}
// Real widths at 100 px, so names are only shortened when they truly do not fit.
const textWidth=(()=>{let pen;const seen=new Map();return t=>{
  if(!seen.has(t)){
    if(!pen){pen=document.createElement('canvas').getContext('2d');pen.font='700 100px '+(getComputedStyle(document.documentElement).getPropertyValue('--font')||'sans-serif')}
    if(seen.size>500)seen.clear();
    seen.set(t,pen.measureText(t).width/100);
  }
  return seen.get(t);
}})();
function rangesSVG(run,id,w,h,{colour='#818cf8',ink='var(--ink)',title=true,live=false}={}){
  const D=Decisions, n=run.nodes.get(id), c=n.logic, from=run.wired(id), list=D.bands(c), active=run.band(id);
  const u=h/rangeUnits(c,title);
  let fs=Math.min(u*.52,w/13);
  const pad=Math.max(fs*.8,w*.045), top=(title?RANGE_ROW.title:.1)*u;
  const unit=run.nodes.get(from.value)?.logic.unit||'', err=run.errors.get(id), bad=err&&err!==D.waiting;
  const wide=(t,k=1)=>textWidth(String(t))*fs*k, f=v=>v.toFixed(1);
  const cut=(t,room)=>{if(wide(t)<=room*1.01)return t;const a=[...t];while(a.length>1&&wide(a.join('')+'…')>room)a.pop();return a.join('').trimEnd()+'…'};
  const cell=(key,fixed,unit)=>{
    const k=from[key];
    if(k==null)return {text:D.format(fixed,unit)};
    const now=run.errors.has(k)?undefined:run.number(k);
    return {name:run.nodes.get(k).name,now:now===undefined?'':D.format(now,run.nodes.get(k).logic.unit)};
  };
  const share=live?run.share(id):null, seen=share?.n?share:null;
  const pct=row=>{const v=100*(seen.rows[row]||0)/seen.n;return v>0&&v<1?'<1%':Math.round(v)+'%'}, column=()=>seen?wide('100%',.85)+fs*.7:0;
  const total=seen?seen.n.toLocaleString('en-GB')+' '+(seen.dice?'roll':'sample')+(seen.n===1?'':'s'):'';
  const size=(x,now=true)=>x.word?wide(x.word)+fs*.45+size({...x,word:'',...(x.name?{}:{text:'· '+x.text})},now):x.name?wide(x.name)+fs*.8+(now&&x.now?wide(x.now,.85)+fs*.4:0):wide(x.text);
  // A named source is a filled tag, a typed number is plain.
  const put=(x,at,y,room,now,bold)=>{
    const text=(t,x0,size,extra)=>`<text x="${f(x0)}" y="${f(y)}" dominant-baseline="central" style="font-size:${f(size)}px;fill:${ink};${extra}">${esc(t)}</text>`;
    if(x.word){
      const {word,...rest}=x, plain=x.name?rest:{text:'· '+x.text}, label=cut(word,Math.max(room-size(plain,now)-fs*.45,Math.min(room*.4,wide(word)))), next=at+wide(label)+fs*.45;
      return text(label,at,fs,`font-weight:${bold?750:600}`)+`<g opacity=".72">${put(plain,next,y,at+room-next,now,false)}</g>`;
    }
    if(!x.name)return text(cut(x.text,room),at,fs,`font-weight:${bold?750:600}`);
    const spare=now&&x.now?wide(x.now,.85)+fs*.4:0, label=cut(x.name,room-spare-fs*.8), tag=wide(label)+fs*.8;
    return `<rect x="${f(at)}" y="${f(y-fs*.72)}" width="${f(tag)}" height="${f(fs*1.44)}" rx="${f(fs*.36)}" style="fill:${colour};opacity:.24"/>`+
      `<text x="${f(at+tag/2)}" y="${f(y)}" dominant-baseline="central" text-anchor="middle" style="font-size:${f(fs)}px;font-weight:${bold?750:600};fill:${ink}"><title>${esc(x.name)}</title>${esc(label)}</text>`+
      (spare?text(x.now,at+tag+fs*.4,fs*.85,'opacity:.7;font-weight:500'):'');
  };
  const rows=[...list.map(b=>({id:b.id,test:b.test||'<',limit:cell('limit-'+b.id,b.limit,unit),to:{word:run.wordOf(id,b.id),...cell('to-'+b.id,b.to,c.unit)}})),{id:'else',to:{word:run.wordOf(id,'else'),...cell('to-else',c.other,c.unit)}}];
  const need=now=>[Math.max(...rows.map(r=>r.limit?fs*1.15+size(r.limit,now):wide('otherwise'))),Math.max(...rows.map(r=>size(r.to,now)))];
  // Short of room: smaller type first, then leave out the current values, and only then shorten names.
  let now=true,[left,right]=need(true);
  const full=fs, over=()=>left+right+fs*2.2+column()-(w-2*pad), shrink=()=>{const k=(w-2*pad)/(left+right+fs*2.2+column());fs=Math.max(full*.6,fs*Math.min(1,k));[left,right]=need(now)};
  if(over()>0){if(over()>w*.15){now=false;[left,right]=need(false)}shrink();if(over()>1&&now){now=false;fs=full;[left,right]=need(false);shrink()}}
  const sym=fs*1.15, arrow=fs*2.2, room=w-2*pad-arrow-column();
  if(left+right>room){const k=room/(left+right);left*=k;right*=k}
  const x1=pad+left+(room-left-right)/2, x2=x1+arrow;
  let s=title?`<text x="${f(pad)}" y="${f(top*.56)}" dominant-baseline="central" style="font-size:${f(Math.min(full*1.08,u*.6))}px;font-weight:700;fill:${ink}">${esc(cut(n.name,(w-2*pad-(live?u:0))*fs/Math.min(full*1.08,u*.6)))}</text>`:'';
  const vy=top+RANGE_ROW.value*u/2, word=(t,x,y,extra='')=>`<text x="${f(x)}" y="${f(y)}" dominant-baseline="central" style="font-size:${f(fs*.85)}px;fill:${ink};opacity:.7;font-weight:500;${extra}">${esc(t)}</text>`;
  if(bad)s+=`<text x="${f(pad)}" y="${f(vy)}" dominant-baseline="central" style="font-size:${f(Math.min(fs*.9,(w-2*pad)/([...err].length+2)/.55))}px;font-weight:650;fill:#e08a1e"><title>${esc(err)}</title>⚠ ${esc(err)}</text>`;
  else{const at=pad+wide('Value',.85)+fs*.6;const note=wide(total,.78);s+=word('Value',pad,vy)+put(cell('value',0,''),at,vy,w-pad-at-(note?note+fs*.5:0),true,false)+(note?word(total,w-pad-note,vy,`font-size:${f(fs*.78)}px`):'')}
  rows.forEach((r,i)=>{
    const y0=top+(RANGE_ROW.value+i)*u, y=y0+u/2, on=r.id===active;
    if(on)s+=`<rect x="${f(pad*.4)}" y="${f(y0+u*.04)}" width="${f(w-pad*.8)}" height="${f(u*.92)}" rx="${f(u*.2)}" style="fill:${colour};opacity:.3"/>`;
    else if(i===0||rows[i-1].id!==active)s+=`<path d="M${f(pad*.6)} ${f(y0)}H${f(w-pad*.6)}" style="stroke:${ink};opacity:.15" fill="none"/>`;
    // Carries a result from the edge to its cell, under the condition.
    if(r.to.name&&title)s+=`<path d="M0 ${f(y0+u*.84)}H${f(x2+fs*.4)}" fill="none" style="stroke:${colour};opacity:.75" stroke-width="${f(Math.max(1,fs*.09))}"/>`;
    s+=r.limit?`<text x="${f(pad)}" y="${f(y)}" dominant-baseline="central" style="font-size:${f(fs*1.05)}px;font-weight:650;fill:${ink}">${esc(r.test)}</text>`+put(r.limit,pad+sym,y,left-sym,now,false):word('otherwise',pad,y,`font-size:${f(fs)}px;opacity:.85`);
    s+=`<path d="M${f(x1+fs*.45)} ${f(y)}H${f(x2-fs*.5)}m${f(-fs*.32)} ${f(-fs*.28)}l${f(fs*.32)} ${f(fs*.28)}l${f(-fs*.32)} ${f(fs*.28)}" fill="none" stroke-linecap="round" stroke-linejoin="round" style="stroke:${ink};opacity:${on?.9:.5}" stroke-width="${f(fs*.11)}"/>`+put(r.to,x2,y,right,now,true)+(seen?word(pct(r.id),w-pad,y,'text-anchor:end;font-weight:650;opacity:.85'):'');
  });
  return `<g style="font-family:var(--font)">${s}</g>`;
}
// In words, for screen readers and tooltips.
const rangesText=(run,id)=>{const c=run.nodes.get(id).logic,w=run.wired(id),of=(k,v,u)=>w[k]==null?Decisions.format(v,u):run.nodes.get(w[k]).name;
  const say=(row,v)=>{const t=run.wordOf(id,row);return t?t+' ('+v+')':v};
  return run.nodes.get(id).name+': '+(w.value==null?'no value':run.nodes.get(w.value).name)+'. '+Decisions.bands(c).map(b=>run.bandText(id,b.id)+' gives '+say(b.id,of('to-'+b.id,b.to,c.unit))).join(', ')+', otherwise '+say('else',of('to-else',c.other,c.unit))};
// The live table. It is drawn again only when something in it changes.
function rangesFace(run,id,{w,h,colour,title=true,change,readonly=false}){
  const el=document.createElement('div'), pic=document.createElement('div'), again=document.createElement('button');let was='';
  el.className='ranges-face';el.append(pic,again);
  again.type='button';again.className='share-clear';again.textContent='↺';again.title='Count again from zero';again.setAttribute('aria-label','Count again from zero');
  again.onclick=()=>{if(readonly)return;run.clear(id);change?.()};
  const paint=()=>{again.hidden=readonly||!run.share(id)?.n;const html=rangesSVG(run,id,w,h,{colour,title,live:true});if(html===was)return;was=html;pic.innerHTML=`<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(rangesText(run,id))}">${html}</svg>`};
  return {el,paint,dispose(){}};
}
// What an operator does with its named inputs, where order matters.
function inputRule(run,id){
  const n=run?.nodes.get(id), c=n?.logic, src=run?.inputs.get(id)||[], cut=t=>[...t].length>18?[...t].slice(0,17).join('')+'…':t;
  const name=i=>src[i]?cut(run.nodes.get(src[i]).name):'?';
  if(c?.op==='compare'&&src.length===2)return name(0)+' '+(c.test||'≥')+' '+name(1);
  if(['sub','div'].includes(c?.op))return name(0)+(c.op==='sub'?' − ':' ÷ ')+name(1);
  if(c?.op==='percent')return name(0)+' as % of '+name(1);
  if(c?.op==='select')return 'On → '+Decisions.format(c.yes,c.unit)+', Off → '+Decisions.format(c.no,c.unit);
  return '';
}
// Places for a new box that supplies another: beside it. For a Ranges box, level with its row and in
// row order with the other sources so their wires do not cross. `boxes` maps ids to rectangles.
function sourceSpots(run,id,key,boxes,size,gap){
  const to=boxes.get(id), c=run.nodes.get(id).logic, table=c.op==='ranges', want=table?rangeSlotY(c,key,to.h):to.h/2;
  let top=-Infinity, bottom=Infinity, x=to.x-size.w-gap;
  for(const from of new Set(table?Object.values(run.wired(id)):run.inputs.get(id))){
    const b=boxes.get(from), y=from&&(table?inputSlotY(run,from,id,to.h):want);
    if(!b||b.x+b.w>to.x-30)continue;
    if(b.x+size.w<=to.x-40)x=Math.min(x,b.x);
    if(y<want)top=Math.max(top,b.y+b.h);else if(y>want)bottom=Math.min(bottom,b.y);
  }
  const mid=to.y+want-size.h/2, spots=[];
  for(let i=-60;i<=60;i++)spots.push([x,Math.round(mid+i*15)]);
  const cost=([,y])=>Math.abs(y-mid)+(y<top||y+size.h>bottom?2000:0)+(!table&&y<mid?1:0);
  // With no room in that column, under or over the box it supplies.
  return [...spots.sort((a,b)=>cost(a)-cost(b)),[to.x,to.y+to.h+40],[to.x,to.y-size.h-40]];
}
// ＋ New box…: a kind, a name and its starting values, opened under the row that asked for it.
const NEW_SOURCES={slider:['min','max','step','value'],number:['min','max','step','value'],dice:['sides','count','bonus'],random:['min','max','step'],normal:['mean','sd','step'],
  switch:['on'],button:[],pulse:['rate'],text:['text'],choice:[]};
// What can supply each kind of input.
const SOURCE_KINDS={number:['slider','number','dice','random','normal'],tally:['slider','number','dice','random','normal','switch'],boolean:['switch','button','pulse'],string:['text','choice']};
function newSourceForm({kinds,name,names,unit='',start,create,close}){
  const D=Decisions, labels={min:'Minimum',max:'Maximum',step:'Steps of',value:'Starts at',sides:'Sides',count:'Number of dice',bonus:'Then add',mean:'Mean',sd:'Standard deviation',rate:'Times per second',on:'Starts',text:'Starts with'};
  const el=document.createElement('div'), kept={}, unique=t=>names.includes(t)?numberedName(t,names):t;
  let op=kinds[0], title=name?unique(name):'', chosen=unit;
  const short={random:'Random',normal:'Normal',button:'Button',pulse:'Timer'}, hasUnit=()=>D.type(op)==='number'&&op!=='dice';
  el.className='source-form';el.setAttribute('role','group');el.setAttribute('aria-label','New box');
  // The limits widen to take in the number the new box replaces.
  const defaults=()=>{const p={...blockConfig(op)};
    if(op==='dice')Object.assign(p,{count:1,bonus:0});
    if(op==='switch')p.on=false;
    if(op==='text')p.text=p.value;
    if(['slider','number'].includes(op)&&Number.isFinite(start)){p.value=start;while(p.max<start)p.max*=10;if(start<0)p.min=start*2;if(!Number.isInteger(start))p.step=Number((10**-Math.min(6,(String(start).split('.')[1]||'').length||1)).toFixed(6))}
    return p};
  const input=(k,v)=>k==='on'?`<select data-new="on"><option value="">Off</option><option value="1" ${v?'selected':''}>On</option></select>`:k==='text'?`<input data-new="text" maxlength="90" value="${esc(v)}">`:`<input data-new="${k}" type="number" step="any" value="${esc(v)}">`;
  const paint=()=>{
    const p=kept[op]??=defaults();
    el.innerHTML=`<div class="source-kinds" role="radiogroup" aria-label="Kind of box">${kinds.map(k=>`<button type="button" role="radio" data-kind="${k}" aria-checked="${k===op}"><b>${esc(BLOCK_ICONS[k])}</b>${esc(short[k]||D.names[k])}</button>`).join('')}</div>
      <label class="wide">Name<input data-new="name" maxlength="90" value="${esc(title)}" placeholder="${esc(blockName(op,names))}"></label>
      ${NEW_SOURCES[op].map(k=>`<label>${labels[k]}${input(k,p[k])}</label>`).join('')}
      ${hasUnit()?`<label>Unit<select data-new="unit">${D.units.map(u=>`<option value="${esc(u)}" ${u===chosen?'selected':''}>${esc(u||'Unitless')}</option>`).join('')}</select></label>`:''}
      <small role="alert"></small><div class="source-do"><button type="button" data-cancel>Cancel</button><button type="button" data-create>Create</button></div>`;
    if(op==='dice')el.querySelector('[data-new=sides]').insertAdjacentHTML('afterend',`<span class="source-dice">${[4,6,8,10,12,20].map(v=>`<button type="button" data-sides="${v}" aria-pressed="${v===p.sides}">D${v}</button>`).join('')}</span>`);
  };
  const field=k=>el.querySelector(`[data-new="${k}"]`);
  const keep=()=>{title=field('name').value;if(field('unit'))chosen=field('unit').value;for(const k of NEW_SOURCES[op])kept[op][k]=k==='on'?!!field(k).value:k==='text'?field(k).value:field(k).valueAsNumber};
  const go=()=>{
    keep();
    const {on,text,...p}=kept[op], say=(t,k)=>{el.querySelector('[role=alert]').textContent=t;field(k).focus()}, whole=(v,lo,hi)=>Number.isInteger(v)&&v>=lo&&v<=hi;
    const empty=NEW_SOURCES[op].find(k=>!['on','text'].includes(k)&&!Number.isFinite(p[k]));
    if(empty)return say('Enter a number for '+labels[empty].toLowerCase()+'.',empty);
    if(op==='dice'&&!whole(p.sides,2,1000))return say('Use a whole number of sides from 2 to 1000.','sides');
    if(op==='dice'&&!whole(p.count,1,20))return say('Use 1 to 20 dice.','count');
    if(op==='pulse'&&!(p.rate>0&&p.rate<=1000))return say('Use a rate above 0, up to 1000 per second.','rate');
    if('min' in p&&p.min>=p.max)return say('The maximum must be above the minimum.','max');
    if(op==='normal'&&p.sd<0)return say('The standard deviation cannot be below zero.','sd');
    if('step' in p&&(p.step<0||p.step===0&&'value' in p))return say('Steps must be above zero.','step');
    if(['slider','number'].includes(op)){
      if(p.value<p.min||p.value>p.max)return say('The start must be between the minimum and maximum.','value');
      p.value=D.fit(p.step,p,p.value);
    }
    if(op==='switch')p.value=on;
    if(op==='text')p.value=text;
    if(op==='dice'){if(p.count===1)delete p.count;if(!p.bonus)delete p.bonus}
    create({op,...p,...(hasUnit()&&chosen?{unit:chosen}:{})},unique(title.trim()||blockName(op,names)));
  };
  el.onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.kind){keep();op=b.dataset.kind;paint();el.querySelector(`[data-kind=${op}]`).focus()}
    else if(b.dataset.sides){field('sides').value=b.dataset.sides;for(const x of el.querySelectorAll('[data-sides]'))x.setAttribute('aria-pressed',String(x===b))}
    else if(b.hasAttribute('data-cancel'))close();else go();
  };
  el.onkeydown=e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT'){e.preventDefault();go()}else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close()}};
  paint();return el;
}
function rangesEditor({graph,run,id,c,configure,rewire,create,alert}){
  const D=Decisions, w=run.wired(id), el=document.createElement('div');
  const boxes=graph.nodes.filter(a=>a.id!==id&&D.gives(a.logic.op,'number'));
  const fresh=create?'<option value="+">＋ New box…</option>':'';
  const slot=(key,fixed,label,unit)=>{
    const from=w[key], now=from==null?undefined:run.number(from);
    return `<span class="limit-row">${create||boxes.length||from!=null?`<select data-slot="${key}" aria-label="${label} comes from"><option value="">Fixed</option>${boxes.map(a=>`<option value="${esc(a.id)}" ${a.id===from?'selected':''}>${esc(a.name)}</option>`).join('')}${fresh}</select>`:''}${from==null?`<input data-fixed="${key}" type="number" step="any" aria-label="${label}" value="${esc(fixed??0)}">`:`<output>${now===undefined?'—':esc(D.format(now,unit))}</output>`}</span>`;
  };
  const list=D.bands(c), unit=run.nodes.get(w.value)?.logic.unit||'';
  const gives=(row,text,to,label)=>`<div><i>gives</i><input data-word="${esc(row)}" maxlength="40" placeholder="Word" title="Optional. Shown as the result, and given to boxes that take text" aria-label="Word for ${label}" value="${esc(text??'')}">${slot('to-'+row,to,label==='otherwise'?'Result otherwise':'Result '+label.slice(6),c.unit)}</div>`;
  el.className='ranges-edit';
  el.innerHTML=`<label>Value to check<select data-slot="value" aria-label="Value to check"><option value="">Choose a number…</option>${boxes.map(a=>`<option value="${esc(a.id)}" ${a.id===w.value?'selected':''}>${esc(a.name)}</option>`).join('')}${fresh}</select></label>
    ${list.map((b,i)=>`<div class="ranges-row" data-band="${esc(b.id)}"><div><select data-test aria-label="Limit ${i+1} is"><option value="<" ${b.test!=='≤'?'selected':''}>&lt; Below</option><option value="≤" ${b.test==='≤'?'selected':''}>≤ Up to</option></select>${slot('limit-'+b.id,b.limit,'Limit '+(i+1),unit)}${list.length>1?`<button type="button" data-drop aria-label="Remove range ${i+1}" title="Remove">×</button>`:''}</div>
      ${gives(b.id,b.text,b.to,'range '+(i+1))}</div>`).join('')}
    <div class="ranges-row"><div><b>Otherwise</b></div>${gives('else',c.otherText,c.other,'otherwise')}</div>
    ${run.byChance(id)?`<label class="ranges-share">Show how often each comes up<input type="checkbox" data-share ${c.hideShare?'':'checked'}></label>`:''}
    <div class="opt-foot"><button type="button" data-add-band>＋ Add range</button></div>`;
  const send=(map,logic)=>{const {ids,roles}=groupWires(map);rewire(ids,roles,logic)};
  for(const f of el.querySelectorAll('[data-slot]'))f.onchange=()=>{
    const key=f.dataset.slot;
    if(f.value!=='+'){send({...w,[key]:f.value||null});return}
    f.value=w[key]??'';el.querySelector('.source-form')?.remove();
    const row=key.replace(/^(limit|to)-/,''), i=list.findIndex(b=>b.id===row), kind=key==='value'?'value':key.startsWith('limit-')?'limit':'to';
    const typed=kind==='value'?undefined:kind==='limit'?list[i].limit:row==='else'?c.other:list[i].to;
    const form=newSourceForm({kinds:SOURCE_KINDS.number,name:kind==='value'?'':kind==='limit'?(list.length>1?'Limit '+(i+1):'Limit'):row==='else'?'Other result':'Result '+(i+1),names:graph.nodes.map(n=>n.name),
      unit:kind==='to'?c.unit||'':unit||graph.nodes.find(n=>Object.entries(w).some(([k,v])=>v===n.id&&k.startsWith('limit-')))?.logic.unit||'',
      start:w[key]==null?typed:run.number(w[key]),close:()=>{form.remove();f.focus()},
      create:(logic,name)=>create({logic,name,key,wires:from=>groupWires({...w,[key]:from})})});
    (f.closest('.ranges-row>div')||f.closest('label')).after(form);
    form.querySelector('[data-new=name]').focus({preventScroll:true});form.scrollIntoView({block:'nearest'});
  };
  for(const f of el.querySelectorAll('[data-fixed]')){
    f.onchange=()=>{
      if(!Number.isFinite(f.valueAsNumber)){alert().textContent='Enter a number.';return}
      const key=f.dataset.fixed, v=f.valueAsNumber;
      const next=key==='to-else'?{...c,other:v}:{...c,bands:D.bands(c).map(b=>key==='limit-'+b.id?{...b,limit:v}:key==='to-'+b.id?{...b,to:v}:b)};
      // Keep the next field mounted when a click or Tab commits this one.
      configure(next,false,true);Object.assign(c,next);run.tick(0);
      alert().textContent=run.errors.get(id)||blockSummary(run,id);
    };
    f.onkeydown=e=>{if(e.key==='Enter')f.blur()};
  }
  for(const f of el.querySelectorAll('[data-word]')){
    f.onchange=()=>{
      const key=f.dataset.word, text=f.value.trim()||undefined;
      const next=key==='else'?{...c,otherText:text}:{...c,bands:D.bands(c).map(b=>b.id===key?{...b,text}:b)};
      f.value=text||'';configure(next,false,true);Object.assign(c,next);run.tick(0);
      alert().textContent=run.errors.get(id)||blockSummary(run,id);
    };
    f.onkeydown=e=>{if(e.key==='Enter')f.blur()};
  }
  if(el.querySelector('[data-share]'))el.querySelector('[data-share]').onchange=e=>{const next={...c};if(e.target.checked)delete next.hideShare;else next.hideShare=true;configure(next,true)};
  for(const row of el.querySelectorAll('[data-band]')){
    const key=row.dataset.band;
    row.querySelector('[data-test]').onchange=e=>configure({...c,bands:D.bands(c).map(b=>b.id===key?{...b,test:e.target.value}:b)},true);
    const drop=row.querySelector('[data-drop]');
    if(drop)drop.onclick=()=>send({...w,['limit-'+key]:null,['to-'+key]:null},{...c,bands:D.bands(c).filter(b=>b.id!==key)});
  }
  el.querySelector('[data-add-band]').onclick=()=>{
    const all=D.bands(c), at=b=>w['limit-'+b.id]==null?b.limit:run.number(w['limit-'+b.id])??b.limit, last=all.at(-1), gap=all.length>1?at(last)-at(all.at(-2)):0;
    const b={id:rowId(),test:last.test||'<',limit:Number((at(last)+(gap>0?gap:10)).toPrecision(12)),to:c.other};
    configure({...c,bands:[...all,b]},true);
    requestAnimationFrame(()=>{const f=document.querySelector(`.ranges-edit [data-fixed="limit-${b.id}"]`);f?.focus();f?.select()});
  };
  return el;
}
