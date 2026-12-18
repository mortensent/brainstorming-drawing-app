/* ------------------------------------------------------------------ revision time machine
   Interactive timeline scrubber and animated design-evolution playback across named
   revisions and the working draft. */
function mountTimeMachine(container, timeline, { onComparePair, onClose }) {
  let idx = 0, playing = false, speed = 1600, timer = null;
  const stop = () => { if (timer) { clearTimeout(timer); timer = null; } playing = false; };

  container.innerHTML = `<div class="tm-wrap">
    <div class="tm-head">
      <div class="tm-ctrl">
        <button class="btn sm" data-tm="prev" title="Previous revision">◀</button>
        <button class="btn sm primary" data-tm="play">▶ Play history</button>
        <button class="btn sm" data-tm="next" title="Next revision">▶</button>
        <select class="inp tm-speed" aria-label="Playback speed"><option value="1600">1× speed</option><option value="850">2× speed</option><option value="2600">0.6× slow</option></select>
      </div>
      <div class="tm-meta"></div>
      <div class="tm-ctrl">
        <button class="btn sm" data-tm="diff" title="Open side-by-side comparison with previous revision">Compare step</button>
        <button class="btn sm" data-tm="exit">Back to compare</button>
      </div>
    </div>
    <div class="tm-stage"><img class="tm-img" alt="Revision preview"></div>
    <div class="tm-scrub">
      <input type="range" class="tm-range" min="0" max="${Math.max(0, timeline.length - 1)}" value="0" aria-label="Revision timeline">
      <div class="tm-ticks">${timeline.map((r, i) => `<button class="tm-tick" data-tmi="${i}" title="${esc(r.name)}"><span class="tm-dot${r.released ? ' rel' : ''}"></span><span>${esc(r.name)}</span></button>`).join('')}</div>
    </div>
    <div class="tm-delta"></div>
  </div>`;

  const img = container.querySelector('.tm-img');
  const range = container.querySelector('.tm-range');
  const meta = container.querySelector('.tm-meta');
  const delta = container.querySelector('.tm-delta');
  const playBtn = container.querySelector('[data-tm="play"]');
  const prevBtn = container.querySelector('[data-tm="prev"]');
  const nextBtn = container.querySelector('[data-tm="next"]');
  const diffBtn = container.querySelector('[data-tm="diff"]');
  const speedSel = container.querySelector('.tm-speed');
  const ticks = [...container.querySelectorAll('.tm-tick')];

  function renderStep() {
    const cur = timeline[idx], prev = idx > 0 ? timeline[idx - 1] : null;
    range.value = String(idx);
    playBtn.textContent = playing ? '⏸ Pause' : '▶ Play history';
    prevBtn.disabled = idx === 0;
    nextBtn.disabled = idx >= timeline.length - 1;
    diffBtn.disabled = !prev;
    ticks.forEach((b, i) => {
      b.classList.toggle('on', i === idx);
      b.classList.toggle('done', i < idx);
    });
    img.classList.remove('tm-fade');
    void img.offsetWidth;
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(cur.image.svg);
    img.classList.add('tm-fade');
    const stamp = cur.at ? new Date(cur.at).toLocaleString() : 'Live';
    meta.innerHTML = `<strong>${esc(cur.name)}</strong>${cur.released ? ' <span class="tm-rel">Released</span>' : ''} · <span>${esc([cur.author, stamp].filter(Boolean).join(' · '))}</span>`;

    if (!prev) {
      delta.innerHTML = `<div class="tm-badges"><span class="tm-b base">Baseline · ${cur.doc.nodes.length} boxes · ${cur.doc.edges.length} connections</span></div>${cur.note ? `<p class="hint-sm">${esc(cur.note)}</p>` : ''}`;
    } else {
      const diff = revisionDiff(prev, cur);
      const cnt = k => diff.changes.filter(x => x.kind === k).length;
      const eng = diff.changes.filter(x => x.kind !== 'layout');
      const items = eng.slice(0, 5).map(c => `<li><b>${esc(c.kind)}</b> · ${esc(c.name)}${c.details?.[0] ? ' — ' + esc(c.details[0]) : ''}</li>`).join('');
      delta.innerHTML = `<div class="tm-badges">
          ${cnt('added') ? `<span class="tm-b add">+${cnt('added')} added</span>` : ''}
          ${cnt('removed') ? `<span class="tm-b rem">−${cnt('removed')} removed</span>` : ''}
          ${cnt('changed') ? `<span class="tm-b chg">~${cnt('changed')} modified</span>` : ''}
          ${cnt('layout') ? `<span class="tm-b lay">↔${cnt('layout')} layout</span>` : ''}
          ${!diff.changes.length ? '<span class="tm-b base">No changes from previous</span>' : ''}
        </div>
        ${cur.note ? `<p class="hint-sm" style="margin:4px 0">${esc(cur.note)}</p>` : ''}
        ${items ? `<ul class="tm-list">${items}${eng.length > 5 ? `<li>+${eng.length - 5} more changes…</li>` : ''}</ul>` : ''}`;
    }
  }

  function tick() {
    if (!playing) return;
    timer = setTimeout(() => {
      if (!playing) return;
      if (idx + 1 < timeline.length) {
        idx++;
        renderStep();
        tick();
      } else {
        stop();
        renderStep();
      }
    }, speed);
  }

  playBtn.onclick = () => {
    if (playing) { stop(); renderStep(); }
    else {
      if (idx >= timeline.length - 1) idx = 0;
      playing = true;
      renderStep();
      tick();
    }
  };
  prevBtn.onclick = () => { stop(); idx = Math.max(0, idx - 1); renderStep(); };
  nextBtn.onclick = () => { stop(); idx = Math.min(timeline.length - 1, idx + 1); renderStep(); };
  range.oninput = () => { stop(); idx = +range.value; renderStep(); };
  speedSel.onchange = () => { speed = +speedSel.value; };
  ticks.forEach(b => b.onclick = () => { stop(); idx = +b.dataset.tmi; renderStep(); });
  diffBtn.onclick = () => { stop(); if (idx > 0) onComparePair(timeline[idx - 1].id, timeline[idx].id); };
  container.querySelector('[data-tm="exit"]').onclick = () => { stop(); onClose(); };

  renderStep();
  return stop;
}
