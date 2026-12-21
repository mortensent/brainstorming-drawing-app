// On a phone the details panel becomes a bottom sheet. Selecting a box shows a
// bar of large buttons above the dock, and Properties opens the sheet. The
// drawing stays visible above the sheet, so changes show as they are made.
const Phone=(()=>{
  const query=matchMedia('(max-width:640px)');
  let hooks=null, bar=null;
  function init(options){
    hooks=options;
    const panel=options.panel;
    const head=document.createElement('div');
    head.className='sheet-bar';
    head.innerHTML='<b>Properties</b><button type="button" class="sheet-close" aria-label="Close properties">✕</button>';
    head.querySelector('button').onclick=()=>hooks.close();
    panel.prepend(head);
    // Swipe the bar down to close the sheet.
    let start=null;
    head.addEventListener('pointerdown',e=>{if(!e.target.closest('button'))start=e.clientY});
    head.addEventListener('pointerup',e=>{if(start!==null&&e.clientY-start>40)hooks.close();start=null});
    head.addEventListener('pointercancel',()=>start=null);
    bar=document.createElement('div');
    bar.id='sel-bar';bar.hidden=true;
    bar.setAttribute('role','toolbar');
    document.body.append(bar);
    for(const event of ['pointerdown','click','keydown'])bar.addEventListener(event,e=>e.stopPropagation());
    query.addEventListener('change',()=>{if(!query.matches)bar.hidden=true;else hooks.refresh?.()});
  }
  // `item` is {title, actions:[{label, fn, danger}]} or null to hide the bar.
  function select(item){
    if(!bar)return;
    if(!query.matches||!item){bar.hidden=true;return}
    bar.hidden=false;
    bar.innerHTML=`<span>${esc(item.title||'Box')}</span>`;
    for(const a of item.actions){
      const b=document.createElement('button');
      b.type='button';b.textContent=a.label;
      if(a.primary)b.className='primary';
      if(a.danger)b.className='danger';
      b.onclick=()=>a.fn();
      bar.append(b);
    }
  }
  function title(text){
    const b=hooks?.panel.querySelector('.sheet-bar b');
    if(b)b.textContent=text||'Properties';
  }
  return {get on(){return query.matches},init,select,title,open:()=>hooks?.open(),close:()=>hooks?.close()};
})();
