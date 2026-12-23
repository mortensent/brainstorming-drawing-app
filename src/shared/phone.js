// The Details card. On a phone it is a bottom sheet and the drawing stays
// visible above it. On larger screens it floats and can be pinned open.
const Phone=(()=>{
  const query=matchMedia('(max-width:640px)');
  let hooks=null;
  const pinned=()=>!query.matches&&!!hooks?.pinned?.();
  function init(options){
    hooks=options;
    const panel=options.panel,head=document.createElement('div');
    head.className='sheet-bar';
    head.innerHTML='<b>Details</b><button type="button" data-hints aria-pressed="false" title="Show tips" aria-label="Show tips">?</button>'+
      '<button type="button" data-pin aria-pressed="false" title="Keep Details open" aria-label="Keep Details open">Pin</button>'+
      '<button type="button" class="sheet-close" aria-label="Close details">✕</button>';
    head.querySelector('.sheet-close').onclick=()=>{if(pinned())hooks.pin(false);hooks.close();paint()};
    head.querySelector('[data-pin]').onclick=()=>{hooks.pin(!pinned());paint()};
    head.querySelector('[data-hints]').onclick=e=>e.currentTarget.setAttribute('aria-pressed',String(panel.classList.toggle('hints')));
    const paint=()=>head.querySelector('[data-pin]').setAttribute('aria-pressed',String(pinned()));
    paint();
    panel.prepend(head);
    // Swipe the bar down to close the sheet.
    let start=null;
    head.addEventListener('pointerdown',e=>{if(!e.target.closest('button'))start=e.clientY});
    head.addEventListener('pointerup',e=>{if(query.matches&&start!==null&&e.clientY-start>40)hooks.close();start=null});
    head.addEventListener('pointercancel',()=>start=null);
    query.addEventListener('change',()=>{if(query.matches)hooks.close();paint();hooks.refresh?.()});
  }
  function title(text){
    const b=hooks?.panel.querySelector('.sheet-bar b');
    if(b)b.textContent=text||'Details';
  }
  return {get on(){return query.matches},init,title,get pinned(){return pinned()},open:()=>hooks?.open(),close:()=>hooks?.close()};
})();
