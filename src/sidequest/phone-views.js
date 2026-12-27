/* ------------------------------------------------------------------ on an upright phone
   The slide is wide and the screen is tall, so the space under it is put to use: the other slides and
   the notes while editing, the notes and what comes next while presenting. */
const smallThumb = s => `<span class="th"><span>${thumbHTML(s, '', '')}</span></span>`;
function filmStrip() {
  let el = $('#film'); if (el?.contains(document.activeElement) && document.activeElement.matches('textarea')) return;
  const s = st.view === 'scene' && !PR.on && !VIEWER && UPRIGHT.matches ? slideOf() : null; if (!s) { el?.remove(); return; }
  const above = $($('#scenechips').hidden ? '#edhost' : '#scenechips').getBoundingClientRect(), order = [];
  const add = x => { if (order.includes(x)) return; order.push(x); questsFrom(x).forEach(q => q.steps.forEach(add)); };
  A.T.forEach(add); deck.scenes.forEach(add);
  const html = `<div class="reel">${order.map(x => `<div role="button" tabindex="0" data-go="${x.id}" class="${x === s ? 'on' : ''}${A.quest.has(x.id) ? ' q' : ''}"${x === s ? ' aria-current="true"' : ''} style="--qc:${A.quest.get(x.id)?.color || 'transparent'}">${smallThumb(x)}<b>${slideNum(x)}</b> ${esc(sceneName(x))}</div>`).join('')}<div role="button" tabindex="0" class="new" data-cmd="add-after">＋<span>Slide</span></div></div>
    <label>Speaker notes<textarea placeholder="Only you see these">${esc(s.c.notes || '')}</textarea></label>`;
  if (!el) { el = document.createElement('div'); el.id = 'film'; $('#app').append(el); el.addEventListener('change', e => { const to = S(el.dataset.of), v = e.target.value; if (to) mutate(() => { to.c.notes = v; }); }); }
  el.style.top = above.bottom + 14 + 'px'; el.dataset.of = s.id;
  if (el._html === html) return;
  const fresh = !el._html, from = el.querySelector('.reel')?.scrollLeft || 0; el._html = html; el.innerHTML = html;
  const reel = el.querySelector('.reel'), on = el.querySelector('.on'); reel.scrollLeft = from;
  reel.scrollTo({ left: on.offsetLeft - (reel.clientWidth - on.offsetWidth) / 2, behavior: fresh ? 'auto' : 'smooth' });
}
/* Presenting: the notes and the next slide sit under the slide. Notes can be hidden, for when the
   phone itself is shown to somebody. */
const deskNotes = () => ls.get('sidequest.desknotes') !== '0';
function phoneDesk() {
  let el = $('#desk'); const s = S(PR.id), on = PR.on && UPRIGHT.matches && !AUDIENCE && s && !presentEl.classList.contains('stacked');
  presentEl.classList.toggle('desked', !!on); if (!on) { el?.remove(); return; }
  if (!el) {
    el = document.createElement('div'); el.id = 'desk'; presentEl.append(el);
    for (const ev of ['pointerdown', 'pointerup', 'click', 'touchstart', 'touchend']) el.addEventListener(ev, e => e.stopPropagation());
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-to],header button'); if (!b) return;
      if (b.dataset.to !== undefined) b.dataset.to === 'next' ? goNext() : goDetour(+b.dataset.to);
      else { ls.set('sidequest.desknotes', deskNotes() ? '0' : '1'); phoneDesk(); }
    });
  }
  const next = nextScene(s), notes = fillText(s.c.notes || ''), key = [s.id, next?.id, notes, deskNotes(), s.detours.length].join('|'); if (el.dataset.of === key) return; el.dataset.of = key;
  const card = (to, t, kind, cls = '') => `<div role="button" tabindex="0" data-to="${to}" class="${cls}">${smallThumb(t)}<span><small>${kind}</small>${esc(sceneName(t))}</span></div>`;
  el.innerHTML = `<header>${deskNotes() ? 'Notes' : 'Notes hidden'}<button type="button">${deskNotes() ? 'Hide' : 'Show'}</button></header><div class="notes">${deskNotes() ? notes ? esc(notes) : '<i>No notes for this slide</i>' : ''}</div>
    ${next ? card('next', next, 'Next') : ''}${s.detours.map((d, i) => S(d.to) ? card(i, S(d.to), 'Side quest', 'q') : '').join('')}`;
}
