const board = await mount({stage:$('.stage'), tools:$('.vt'), extra:() => $('[data-extra]'), data:payload});
const notifyParent = (type, data = {}) => parent.postMessage({type, ...data}, '*');
addEventListener('message', e => {
  if (e.source !== parent) return;
  if (e.data?.type === 'snapshot') notifyParent('pcb-view', {state:board.snapshot()});
  if (e.data?.type === 'restore') board.restore(e.data.state);
});
addEventListener('keydown', e => {
  if (e.defaultPrevented || e.target.matches('input,select,textarea') || e.ctrlKey || e.altKey || e.metaKey) return;
  if (['ArrowLeft','ArrowRight','Escape',' '].includes(e.key)) {
    e.preventDefault();
    notifyParent('pcb-navigation', {key:e.key});
  }
});
requestAnimationFrame(() => notifyParent('pcb-ready',{probes:true}));
addEventListener('message', e => {
  if (e.source === parent && e.data?.type === 'probe' && typeof e.data.key === 'string')
    board.focusChange(e.data.key,true);
});
addEventListener('click', () => requestAnimationFrame(() => {
  const {net,comp} = board.snapshot();
  notifyParent('pcb-picked',{key:comp ? 'part:'+comp : net ? 'net:'+net : ''});
}));
