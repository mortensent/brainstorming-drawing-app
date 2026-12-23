function partPreview(type,w,h){
 const pad=Math.max(type===doorTypes.sliding?160:100,w*.08,h*.08);
 const bounds=services[type]?'-270 -270 540 540':[-pad,-pad-(type==='Window'?h/2:0),w*(type===doorTypes.sliding?2:1)+2*pad,h+2*pad+(type===doorTypes.sliding?130:0)].join(' ');
 const part={...partSpec(type),name:partName(type),x:0,y:0,w,h,angle:0,id:'preview'};
 return `<svg viewBox="${bounds}" aria-hidden="true">${shape(part,false,true)}</svg>`;
}
function renderCatalogue(){
 const normalise=s=>s.toLowerCase().replace(/(\d)\s*[x×]\s*(?=\d)/g,'$1 ').replace(/(\d)\s*(mm|v)\b/g,'$1 $2');
 const terms=normalise($('query').value).trim().split(/\s+/);
 const cards=[];
 for(const [group,entries] of Object.entries(catalogue)){
  if(category!=='All'&&group!==category)continue;
  for(const [type,[w,h,description]] of Object.entries(entries)){
   const dims=type===doorTypes.sliding?w+' mm opening · '+w+' mm slide':type===doorTypes.garage?w+' mm opening · '+h+' mm travel':services[type]?defaultHeight+' mm above floor':w+' × '+h+' mm';
   const text=normalise([partName(type),group,dims,description].join(' '));
   if(!terms.every(t=>text.includes(t)))continue;
   cards.push(`<button data-part="${type}">${partPreview(type,w,h)}<strong>${partName(type)}</strong><span class="dims">${dims}</span><span class="desc">${description}</span></button>`);
  }
 }
 $('count').textContent=cards.length+(cards.length===1?' part':' parts');
 $('parts').innerHTML=cards.join('')||'<div class="empty"><h2>No matching parts</h2><button id="clearSearch">Clear filters</button></div>';
 $('parts').scrollTop=0;
 for(const b of $('categories').querySelectorAll('button'))b.setAttribute('aria-pressed',b.textContent===category);
}
function openCatalogue(){
 renderCatalogue();$('catalogue').showModal();$('query').focus();$('query').select();
}
$('categories').onclick=e=>{
 const b=e.target.closest('button');if(!b)return;
 category=b.textContent;renderCatalogue();
};
$('query').oninput=renderCatalogue;
$('parts').onclick=e=>{
 if(e.target.id==='clearSearch'){
  category='All';$('query').value='';renderCatalogue();$('query').focus();return;
 }
 const card=e.target.closest('[data-part]');if(!card)return;
 if(card.dataset.part==='Wall'){$('catalogue').close();return startWalls()}
 chosenPart=card.dataset.part;placementAngle=0;
 $('repeat').textContent='＋ '+partName(chosenPart);
 $('repeat').classList.add('ready');
 $('catalogue').close();setMode('place');svg.focus({preventScroll:true});
};
$('catalogue').onkeydown=e=>e.stopPropagation();
$('catClose').onclick=()=>$('catalogue').close();
$('browse').onclick=openCatalogue;
$('repeat').onclick=()=>{setMode('place');svg.focus({preventScroll:true})};
