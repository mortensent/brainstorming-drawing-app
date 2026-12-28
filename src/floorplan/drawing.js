const line=(x,y,X,Y,c='#6f8895',w=14)=>`<path d="M${x} ${y}L${X} ${Y}" stroke="${c}" stroke-width="${w}" fill="none"/>`;
const label=(x,y,t,size=155,c='#334f5d',angle=0)=>`<text transform="translate(${x} ${y}) rotate(${angle})" text-anchor="middle" dominant-baseline="central" fill="${c}" font-size="${size}" font-weight="600" pointer-events="none">${esc(t)}</text>`;
// Draw details in local coordinates so they rotate with the footprint.
function partDetails(type,w,h,stroke,angle){
 if(Math.min(w,h)<200)return '';
 const turn=angle%180!==0,W=turn?h:w,H=turn?w:h;
 const x=n=>n*W,y=n=>n*H;
 const rect=(a,b,c,d,r=18)=>`<rect x="${x(a)}" y="${y(b)}" width="${x(c)}" height="${y(d)}" rx="${r}" fill="white" fill-opacity=".42"/>`;
 const dot=(a,b,r)=>`<circle cx="${x(a)}" cy="${y(b)}" r="${r}" fill="${stroke}"/>`;
 const rule=(a,b,c,d)=>line(x(a),y(b),x(c),y(d),stroke,14);
 let detail='';
 switch(type){
  case 'Workbench': case 'Table':
   for(const a of [.06,.94])for(const b of [.12,.88])detail+=dot(a,b,26);
   if(type==='Workbench')detail+=rule(.02,.22,.98,.22)+rect(.12,.02,.16,.12);
   break;
  case 'Sofa':
   detail=rect(.02,.04,.96,.22,48)+rect(.02,.3,.09,.65,45)+rect(.89,.3,.09,.65,45);
   for(let k=0;k<3;k++)detail+=rect(.12+k*.255,.29,.245,.66,48);
   break;
  case 'Chair':detail=rect(.06,.06,.88,.18,30)+rect(.1,.29,.8,.63,50);break;
  case 'Bed':detail=rect(.05,.07,.2,.4,66)+rect(.05,.53,.2,.4,66)+rect(.3,.03,.67,.94,36)+rule(.4,.03,.4,.97);break;
  case 'Desk':detail=rect(.75,.08,.2,.84)+rule(.79,.8,.91,.8);break;
  case 'Cabinet':case 'Wardrobe':case 'Shelving':{
   const count=type==='Cabinet'?2:type==='Wardrobe'?3:4;
   for(let k=1;k<count;k++)detail+=rule(k/count,0,k/count,1);
   if(type!=='Shelving')for(let k=0;k<count;k++)detail+=rule((k+.35)/count,.84,(k+.65)/count,.84);
   break;
  }
  case 'Machine':detail=rect(.08,.09,.84,.82,65)+dot(.18,.22,35);break;
  case 'Table saw':detail=rule(.12,0,.12,1)+rule(.87,0,.87,1)+rect(.46,.2,.08,.6)+rule(.5,.28,.5,.72)+rect(.68,.02,.06,.96);break;
  case 'Drill press':detail=rect(.12,.4,.76,.47,36)+rect(.32,.08,.36,.58,80)+dot(.5,.53,38);break;
  case 'Lathe':detail=rect(.04,.15,.22,.7)+rect(.26,.3,.69,.4)+rect(.76,.19,.13,.62)+rule(.26,.5,.76,.5);break;
  case 'Tool trolley':detail=rect(.06,.09,.88,.82)+rule(.15,.76,.85,.76)+rule(.15,.24,.85,.24);break;
  case 'Air compressor':detail=rect(.02,.07,.96,.86,H*.43)+rect(.28,.22,.27,.56)+rect(.59,.32,.14,.36);break;
 }
 return `<g transform="translate(${w/2} ${h/2}) rotate(${angle}) translate(${-W/2} ${-H/2})" stroke="${stroke}" stroke-width="14" opacity=".65">${detail}</g>`;
}
function shape(i,bad,preview=false){
 const {x,y,w,h,type,name}=i,active=!preview&&selected===i.id;
 const stroke=bad?'#ce542f':active?'#008f81':'#496175', fill=bad?'#ffe5d3':active?'#b9eee2':type==='Workbench'?'#f4dfbf':'#dce6ec';
 const box=(x,y,w,h,f,c=stroke,r=30)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}" stroke="${c}" stroke-width="${active?30:17}"/>`;
 let body='';
 if(service(i)){
  const [abbr,color]=services[type];
  body=`<circle r="161" fill="${color}" stroke="${active?'#142f46':'white'}" stroke-width="30"/>`+label(0,0,abbr,abbr.length>1?120:165,'white');
 }else if(type==='Door'){
  return '<g data-id="'+i.id+'"><title>'+esc(name)+'</title>'+doorGraphic(i,stroke,active,bad)+'</g>';
 }else if(type==='Window'){
  body=box(0,-h*.5,w,h,'#dcf5ff','#4387a6',0)+line(0,0,w,0,'#4387a6');
  if(h>w)body=box(-w*.5,0,w,h,'#dcf5ff','#4387a6',0)+line(0,0,0,h,'#4387a6');
 }else if(type==='Wall')body=box(0,0,w,h,'#334d61',stroke,0);
 else{
  const vertical=h>w, length=Math.max(w,h),depth=Math.min(w,h);
  const title=(t,offset=0,size=150,color='#203d50')=>label(w/2+(vertical?offset:0),h/2+(vertical?0:offset),t,Math.min(size,length*1.46/Math.max(1,t.length),depth*.55),color,vertical?-90:0);
  if(type==='Walkway'){
   const c=bad?'#bd5229':'#38866e';
   body=`<rect width="${w}" height="${h}" stroke="${c}" stroke-dasharray="70 45" stroke-width="16" fill="${bad?'#ffdfce':'#ddf3e9'}" fill-opacity=".8"/>`+
    (preview?title('←     →',0,360,c):title(name+' · '+depth+' mm',0,150,c));
   if(length>4000&&!vertical)body+=label(300,h/2,'←',230,c)+label(w-300,h/2,'→',230,c);
  }else{
   body=box(0,0,w,h,fill);
   body+=partDetails(type,w,h,stroke,quarter(i));
   if(!preview)body+=title(name,active&&depth>600?-110:0);
   if(active&&depth>600)body+=title(w+' × '+h+' mm',115,132,'#066d62');
  }
 }
 if(active&&!service(i)){
  const [cx,cy]=pivot(i);
  body+=`<rect x="${cx-x-w/2-30}" y="${cy-y-h/2-30}" width="${w+60}" height="${h+60}" fill="none" stroke="#008c80" stroke-width="22" stroke-dasharray="55 35" pointer-events="none"/>`;
 }
 const [cx,cy]=pivot(i);
 return `<g data-id="${i.id}" transform="translate(${x} ${y}) rotate(${tilt(i)} ${cx-x} ${cy-y})"><title>${esc(name)}${i.locked?' · Locked':''}</title>${body}</g>`;
}
function rotationHandle(i){
 const [cx,cy]=pivot(i),scale=1/svg.getScreenCTM().a;
 const half=(quarter(i)%180?i.w:i.h)/2;
 const [dx,dy]=rotateXY(0,-1,i.angle);
 // Flip the handle to the opposite edge when the usual side is off-screen.
 const rect=svg.getBoundingClientRect();
 const end=half+36*scale;
 const pt=new DOMPoint(cx+dx*end,cy+dy*end).matrixTransform(svg.getScreenCTM());
 const offscreen=pt.x<rect.left+16||pt.x>rect.right-16||pt.y<rect.top+16||pt.y>rect.bottom-16;
 const sign=drag?.rotate?drag.sign:(offscreen?-1:1);
 const x=cx+dx*end*sign,y=cy+dy*end*sign;
 return line(cx+dx*half*sign,cy+dy*half*sign,x,y,'#087e74',2*scale)+
  `<g id="rotateHandle" data-side="${sign}" transform="translate(${x} ${y}) scale(${scale})" style="cursor:grab">
   <title>Drag to rotate · Snaps within 2° of 45° increments</title>
   <circle r="18" fill="transparent"/><circle r="12" fill="#087e74" stroke="white" stroke-width="2"/>
   <path d="M5 0a5 5 0 1 1-1.5-3.6M4-7v4H0" fill="none" stroke="white" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  </g>`;
}
function floorArt(){
 const {w,h}=room;
 if(!room.shape)return `<rect width="${w}" height="${h}" fill="white"/><rect width="${w}" height="${h}" fill="url(#grid)" stroke="#334d61" stroke-width="125"/>`;
 const area=floorBoxes().map(b=>`M${b.x} ${b.y}h${b.w}v${b.h}h${-b.w}Z`).join('');
 return `<path d="${area}" fill="white"/><path d="${area}" fill="url(#grid)"/><path d="${roomEdges().map(l=>`M${l.a}L${l.b}`).join('')}" fill="none" stroke="#334d61" stroke-width="125" stroke-linecap="square"/>`;
}
function draw(issues){
 const {w,h}=room, bad=new Set(issues.flatMap(([a,b])=>[a.id,b.id]));
 let content=`<defs><pattern id="grid" width="250" height="250" patternUnits="userSpaceOnUse"><path d="M250 0H0V250" stroke="#e3eaee" fill="none" stroke-width="10"/></pattern></defs>
 `+floorArt()+(mode==='shape'?'<g opacity=".4" pointer-events="none">':'');
 if(mode!=='shape')content+=line(0,-450,w,-450)+line(-450,0,-450,h);
 if(mode!=='shape')for(const x of [0,w])content+=line(x,-565,x,-245);
 if(mode!=='shape')for(const y of [0,h])content+=line(-565,y,-245,y);
 if(mode!=='shape')content+=label(w/2,-605,metres(w),170,'var(--beside)')+label(-625,h/2,metres(h),170,'var(--beside)',-90);
 if(room.cells)content+=roomDrawing()+wallDrawing();
 const rank=i=>service(i)?4:i.type==='Walkway'?0:i.type==='Door'?2:3;
 const seen=room.items.filter(i=>visible(i)&&!isWall(i)).sort((a,b)=>rank(a)-rank(b));
 content+=seen.filter(i=>!rank(i)).map(i=>shape(i,bad.has(i.id))).join('')+wallLayer(bad)+seen.filter(rank).map(i=>shape(i,bad.has(i.id))).join('');
 const chosen=current();
 if(mode==='move'&&chosen&&!chosen.locked&&!service(chosen)&&visible(chosen)&&!isWall(chosen)&&!lineUnder(chosen))content+=rotationHandle(chosen);
 if(mode==='move'&&isWall(chosen)&&visible(chosen))content+=wallHandles(chosen);
 if(mode==='wall')content+='<g id="wallTool" pointer-events="none">'+wallToolArt()+'</g>';
 if(mode==='shape')content+='</g>'+shapeArt();
 if(measure.length){
  for(const [x,y] of measure)content+=`<circle cx="${x}" cy="${y}" r="55" fill="#cc4b23"/>`;
  if(measure.length===2){
   const [[x,y],[u,v]]=measure;
   content+=line(x,y,u,v,'#cc4b23',28)+label((x+u)/2,(y+v)/2-140,Math.round(Math.hypot(u-x,v-y))+' mm',165,'#ac3915');
  }
 }
 svg.innerHTML=content;
}
const badge=k=>`<span class="badge" style="--color:${services[k][1]}">${services[k][0]}</span>`;
