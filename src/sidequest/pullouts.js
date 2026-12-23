/* Public supporting information, stored with the scene and included in portable decks. */
function pulloutSettings(s) {
  return `<div class="sec"><h4>Pull-out information</h4><div class="btns">
    ${(s.c.pullouts || []).map((p,i)=>`<button class="btn sm" data-pull-edit="${i}">${esc(p.title)}</button>`).join('')}
    <button class="btn sm" data-pull-edit="-1">＋ Add pull-out</button></div></div>`;
}
function pulloutPosition(s,p) {
  const b = s.c.diagram?.boxes.find(b => b.id === p.box);
  return [clamp(b ? b.x + b.w : Number(p.x)||W/2,26,W-26), clamp(b ? b.y : Number(p.y)||H/2,26,H-26)];
}
insp.addEventListener('click', e => {
  const btn = e.target.closest('[data-pull-edit]');
  if (!btn) return;
  const s = S(st.sel), i = +btn.dataset.pullEdit;
  const p = {...(s.c.pullouts?.[i] || {x:W*.8,y:H*.24,box:st.edSel?.startsWith('b:') ? st.edSel.slice(2) : ''})};
  const d = meetingDialog(`<header><b>Pull-out information</b><button data-dismiss>×</button></header>
    <form><input autofocus required name="title" placeholder="Title" value="${esc(p.title)}">
    <p>Click the preview to place the information button, or attach it to a box.</p>
    <div class="pinPreview"><div></div><i>i</i></div>
    <select name="anchor" aria-label="Anchor"><option value="">Fixed position</option>${(s.c.diagram?.boxes||[]).map(b=>`<option value="${esc(b.id)}">${esc(b.label)}</option>`).join('')}</select>
    <textarea name="body" placeholder="Supporting information">${esc(p.body)}</textarea>
    <details ${p.data||p.image||p.url||p.to?'open':''}><summary>Table, chart, picture, link or side quest</summary>
    <select name="format"><option value="table">Table</option><option value="line">Line chart</option><option value="bar">Bar chart</option></select>
    <textarea name="data" placeholder="Paste spreadsheet rows or comma-separated data">${esc(p.data)}</textarea>
    <input type="file" accept="image/*" aria-label="Add picture"><button type="button" class="removeImage" ${p.image?'':'hidden'}>Remove picture</button>
    <input type="url" name="url" pattern="https?://.+" placeholder="https://…" value="${esc(p.url)}">
    <select name="to" aria-label="Side quest"><option value="">No side quest</option>${s.detours.map(a=>`<option value="${esc(a.to)}">${esc(a.label || sceneName(S(a.to)))}</option>`).join('')}</select></details>
    <footer><button type="button" class="del" ${i<0?'hidden':''}>Delete</button><button class="saveEntry">Save pull-out</button></footer></form>`);
  const f = $('form',d), fields = f.elements, preview = $('.pinPreview',d);
  const slide = makeSlide(s);
  $('.pinPreview div',d).append(slide);
  slide.style.transformOrigin = '0 0';
  slide.style.transform = 'scale(' + preview.clientWidth/W + ')';
  fields.anchor.value = p.box || ''; fields.format.value = p.format || 'table'; fields.to.value = p.to || '';
  const place = () => {
    const [x,y] = pulloutPosition(s,p);
    Object.assign($('i',preview).style,{left:x/W*100+'%',top:y/H*100+'%'});
  };
  place();
  fields.anchor.onchange = () => { p.box = fields.anchor.value; place(); };
  preview.onclick = ev => {
    const r = preview.getBoundingClientRect();
    p.x = W*(ev.clientX-r.left)/r.width; p.y = H*(ev.clientY-r.top)/r.height;
    fields.anchor.value = p.box = ''; place();
  };
  const file = $('input[type=file]',d);
  file.onchange = async () => {
    if (!file.files.length) return;
    $('.saveEntry',d).disabled = true;
    try { p.image = (await readImageFile(file.files[0])).src; $('.removeImage',d).hidden = false; }
    catch { file.setCustomValidity('Choose a readable picture'); file.reportValidity(); }
    finally { $('.saveEntry',d).disabled = false; }
  };
  file.onclick = () => file.setCustomValidity('');
  $('.removeImage',d).onclick = ev => { delete p.image; file.value = ''; ev.target.hidden = true; };
  $('.del',d).onclick = () => { mutate(()=>s.c.pullouts.splice(i,1)); d.close(); };
  f.onsubmit = ev => {
    ev.preventDefault();
    for (const k of ['title','body','data','format','url','to']) p[k] = fields.namedItem(k).value.trim();
    mutate(()=>{ const a = s.c.pullouts ||= []; a[i<0?a.length:i] = p; });
    d.close();
  };
});
function addPulloutPins(el,s) {
  (s.c.pullouts || []).forEach((p,i) => {
    const [x,y] = pulloutPosition(s,p), b = document.createElement('button');
    b.className = 'infoPin'; b.textContent = 'i'; b.title = p.title; b.setAttribute('aria-label',p.title);
    b.style.left = x+'px'; b.style.top = y+'px';
    b.onclick = e => {
      e.stopPropagation();
      if (AUDIENCE || PR.busy) return;
      live.pin = live.pin === i ? null : i;
      live.expanded = false; live.scroll = [0,0];
      showPullout(); sendLive();
    };
    el.append(b);
  });
}
function showPullout() {
  $('#pulloutCard')?.remove();
  const s = S(PR.id), p = s?.c.pullouts?.[live.pin];
  if (!p || live.pin == null) return;
  const card = document.createElement('aside');
  card.id = 'pulloutCard';
  card.classList.toggle('expanded',!!live.expanded);
  card.style[pulloutPosition(s,p)[0] > W/2 ? 'left' : 'right'] = '3%';
  const branch = s.detours.findIndex(a => a.to === p.to && S(a.to));
  let data = '';
  if (p.data) {
    if (['line','bar'].includes(p.format)) data = chartInner({id:'pullout',c:{chart:{data:p.data,type:p.format}}});
    else data = '<table>'+p.data.split(/\r?\n/).map(row=>'<tr>'+row.split(/[\t,]/).map(cell=>'<td>'+esc(cell)+'</td>').join('')+'</tr>').join('')+'</table>';
  }
  card.innerHTML = `<header><b>${esc(p.title)}</b><button class="expand">${live.expanded?'Shrink':'Expand'}</button><button class="close" aria-label="Close information">×</button></header>
    <div style="white-space:pre-wrap">${esc(p.body)}</div>${data}
    ${/^data:image\/(png|webp|jpeg);base64,/.test(p.image)?`<img src="${esc(p.image)}" alt="">`:''}
    ${/^https?:\/\//i.test(p.url)?`<a target="_blank" rel="noopener noreferrer" href="${esc(p.url)}">Open link ↗</a>`:''}
    ${branch>=0?`<button class="follow">→ ${esc(s.detours[branch].label || sceneName(S(p.to)))}</button>`:''}`;
  card.onclick = e => e.stopPropagation();
  $('.expand',card).onclick = () => {
    if (AUDIENCE) return;
    live.expanded = !live.expanded; live.scroll = [0,0]; showPullout(); sendLive();
  };
  $('.close',card).onclick = () => { if (!AUDIENCE) resetLive(); };
  if (branch>=0) $('.follow',card).onclick = () => { if (!AUDIENCE) goDetour(branch); };
  player.append(card);
  if (!AUDIENCE) card.onscroll = () => {
    live.scroll = [card.scrollLeft/Math.max(1,card.scrollWidth-card.clientWidth),
      card.scrollTop/Math.max(1,card.scrollHeight-card.clientHeight)];
    bc?.postMessage({t:'live',scrollOnly:live.scroll});
  };
  restorePulloutScroll();
  const image = $('img',card);
  if (image) image.onload = restorePulloutScroll;
}

function restorePulloutScroll() {
  const card = $('#pulloutCard');
  if (!card || !live.scroll) return;
  card.scrollLeft = live.scroll[0] * (card.scrollWidth - card.clientWidth);
  card.scrollTop = live.scroll[1] * (card.scrollHeight - card.clientHeight);
}
