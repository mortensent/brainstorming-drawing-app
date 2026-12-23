/* ------------------------------------------------------------------ the width of the slide list
   Drag the edge between the list and the slide. A wider list has larger pictures and deeper
   indents; from STRIP_WIDE on, each detail path sits beside the slides it replaces. Every other
   slide always fills the width. */
const STRIP_MIN = 150, STRIP_USUAL = 172, STRIP_WIDE = 330, stripMax = () => Math.max(STRIP_USUAL, Math.min(640, innerWidth * .5));
let stripW = +ls.get('sidequest.stripw') || STRIP_USUAL, stripRaf = 0;
const isStripWide = () => $('#app').classList.contains('strip-wide');
function sizeStrip() {
  const w = Math.round(clamp(stripW, STRIP_MIN, stripMax())), app = $('#app'), wide = w >= STRIP_WIDE, el = $('#stripsize');
  app.style.setProperty('--strip', w + 'px'); app.style.setProperty('--ind', Math.round(clamp(16 + (Math.min(w, STRIP_WIDE) - STRIP_USUAL) * .2, 16, 44)) + 'px'); app.classList.toggle('strip-wide', wide);
  for (const [k, v] of [['valuemin', STRIP_MIN], ['valuemax', Math.round(stripMax())], ['valuenow', w]]) el.setAttribute('aria-' + k, v);
  return w;
}
/* The slide is only rescaled, not redrawn, so a document or model on it keeps its place. */
function setStripWidth(w) {
  stripW = clamp(w, STRIP_MIN, stripMax()); const was = isStripWide(); sizeStrip();
  if (was !== isStripWide()) { renderOutline(); $('#outline .sel')?.scrollIntoView({ block: 'nearest' }); }
  cancelAnimationFrame(stripRaf); stripRaf = requestAnimationFrame(() => {
    const host = $('#edhost'), box = $('#edbox'); if (st.view !== 'scene' || !box) return;
    const r = host.parentElement.getBoundingClientRect(); edK = fitStage(host, box, r.width - 20, r.height - 20); applyEdT(); placeAroundSlide(); renderBar();
  });
}
addEventListener('resize', () => { const was = isStripWide(); sizeStrip(); if (was !== isStripWide()) renderOutline(); });
const keepStripWidth = () => ls.set('sidequest.stripw', String(Math.round(stripW)));
/* The side with fewer slides gets larger ones, so both columns end at about the same height. What
   is still left over in the shorter one says what the choice is. */
function forkSplit(main, alt) {
  const tall = (n, w) => n * (w * 2.1 + 34); let share = 50, gap = Infinity;
  for (let p = 34; p <= 66; p++) { const g = Math.abs(tall(main, p) - tall(alt, 100 - p)); if (g < gap) { gap = g; share = p; } }
  return { share, short: gap < 75 ? '' : tall(main, share) < tall(alt, 100 - share) ? 'main' : 'alt' };
}
const forkNote = f => f.paths.map(q => `<p class="fnote"><b>${esc(q.name)}</b> shows ${q.steps.length} slide${q.steps.length > 1 ? 's' : ''} instead of ${f.n === 1 ? 'slide ' + slideNum(q.skipped[0]) : `slides ${slideNum(q.skipped[0])}–${slideNum(q.skipped[f.n - 1])}`}. It ${questCost(q).add < 0 ? 'saves' : 'adds'} ${fmtM(Math.abs(questCost(q).add))}${q.rejoin ? ` and comes back at ${slideNum(q.rejoin)} · ${esc(sceneName(q.rejoin))}` : ' and ends the talk'}.</p>`).join('');
/* Detail paths that can sit beside what they replace: main-path index of the start → the paths and
   how many slides they replace. Where stretches overlap, the later one stays in the list as before. */
function stripForks() {
  const out = new Map(); if (!isStripWide()) return out;
  let free = 0;
  A.T.forEach((s, i) => {
    if (i < free) return;
    const alts = questsFrom(s).filter(q => !q.nested && q.kind === 'alt' && q.skipped.length); if (!alts.length) return;
    const n = Math.max(...alts.map(q => q.skipped.length)), paths = alts.filter(q => q.skipped.length === n);
    const rows = q => q.steps.filter(x => A.quest.get(x.id).steps === q.steps).length, sum = (l, f) => l.reduce((t, x) => t + f(x), 0);
    out.set(i, { from: s, n, paths, ...forkSplit(n + sum(A.T.slice(i + 1, i + 1 + n), x => sum(questsFrom(x), rows)), sum(paths, rows)) }); free = i + n;
  });
  return out;
}
{
  const el = $('#stripsize'); let d = null;
  el.addEventListener('pointerdown', e => { if (e.button !== 0) return; e.preventDefault(); el.setPointerCapture(e.pointerId); d = { x: e.clientX, w: sizeStrip() }; document.body.classList.add('strip-sizing'); });
  el.addEventListener('pointermove', e => { if (d) setStripWidth(d.w + e.clientX - d.x); });
  const end = () => { if (!d) return; d = null; document.body.classList.remove('strip-sizing'); keepStripWidth(); };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('dblclick', () => { setStripWidth(STRIP_USUAL); keepStripWidth(); });
  el.addEventListener('keydown', e => { const v = { ArrowLeft: -20, ArrowRight: 20 }[e.key]; if (!v) return; e.preventDefault(); e.stopPropagation(); setStripWidth(sizeStrip() + v); keepStripWidth(); });
}
