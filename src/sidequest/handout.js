/* The figures on a handout are the ones the talk ended with. */
const handoutHTML = (run, opt) => withValues(run.values, () => handoutPage(run, opt));
function handoutPage(run, opt = {}) {
  reA(); const k = 560 / W;
  const visits = run.visits.filter(v => S(v.id)), order = [], firstAt = new Map(), spent = runTotals(run);
  visits.forEach(v => { if (!firstAt.has(v.id)) { firstAt.set(v.id, order.length); order.push(v.id); } });
  const seen = new Set(order), total = run.visits.reduce((t, v) => t + v.ms, 0) / 1000;
  const fig = (s, extra = '') => { const sl = makeSlide(s, { num: slideNum(s), at: s.id }); sl.style.transform = `scale(${k})`; sl.style.transformOrigin = '0 0';
    const q = A.quest.get(s.id), n = opt.notes === false ? '' : fillText(s.c.notes || '').trim();
    return `<figure class="hf"><div class="hs">${sl.outerHTML}</div><figcaption><div class="hk">${esc(slideNum(s))}${q ? ` · <span style="color:${q.color}">${esc(kindName(q))}: ${esc(q.name)}</span>` : ''}${extra}</div><h3>${esc(sceneName(s))}</h3>${n ? `<div class="hn">${esc(n)}</div>` : ''}</figcaption></figure>`; };
  /* the map: every scene where it sits, the route drawn through the ones that were shown */
  const xs = deck.scenes.map(s => s.x), ys = deck.scenes.map(s => s.y), x0 = Math.min(...xs) - 40, y0 = Math.min(...ys) - 40, x1 = Math.max(...xs) + CW + 40, y1 = Math.max(...ys) + CH + 40;
  const c = s => [s.x + CW / 2, s.y + CH / 2], edges = deck.scenes.flatMap(a => [a.next, ...pathsOut(a).map(d => d.to)].filter(Boolean).map(S).filter(Boolean).map(b => `<line x1="${c(a)[0]}" y1="${c(a)[1]}" x2="${c(b)[0]}" y2="${c(b)[1]}" stroke="#cbd5e1" stroke-width="5"/>`)).join('');
  const pts = visits.map(v => c(S(v.id)).join(',')).join(' ');
  const cards = deck.scenes.map(s => { const on = seen.has(s.id), q = A.quest.get(s.id), col = q?.color || '#6366f1';
    return `<g><rect x="${s.x}" y="${s.y}" width="${CW}" height="${CH}" rx="16" fill="${on ? col : '#fff'}" fill-opacity="${on ? .14 : 1}" stroke="${on ? col : '#cbd5e1'}" stroke-width="${on ? 5 : 3}" ${on ? '' : 'stroke-dasharray="10 8"'}/><text x="${s.x + 16}" y="${s.y + 34}" font-size="26" font-weight="700" fill="${on ? '#0f172a' : '#94a3b8'}">${esc(slideNum(s))}</text><text x="${s.x + 16}" y="${s.y + CH - 20}" font-size="24" font-weight="${on ? 600 : 400}" fill="${on ? '#334155' : '#94a3b8'}">${esc((n => n.length > 17 ? n.slice(0, 16) + '…' : n)(sceneName(s)))}</text>${on && !run.whole ? `<circle cx="${s.x + CW - 26}" cy="${s.y + 26}" r="17" fill="#0f172a"/><text x="${s.x + CW - 26}" y="${s.y + 33}" font-size="18" font-weight="700" fill="#fff" text-anchor="middle">${firstAt.get(s.id) + 1}</text>` : ''}</g>`; }).join('');
  const map = `<svg class="hmap" viewBox="${x0} ${y0} ${x1 - x0} ${y1 - y0}">${edges}${run.whole ? '' : `<polyline points="${pts}" fill="none" stroke="#f59e0b" stroke-width="9" stroke-linejoin="round" stroke-linecap="round" opacity=".85"/>`}${cards}</svg>`;
  /* the talk, in order; coming back to a slide (a questions hub, say) is noted, not repeated */
  const talk = order.map((id, i) => { const s = S(id), back = visits.filter(v => v.id === id).length - 1, t = spent.get(id);
    return fig(s, `${!run.whole && t ? ` · ${fmtM(t / 1000)}` : ''}${back > 0 ? ` · came back ${back === 1 ? 'once' : back + ' times'}` : ''}`); }).join('');
  const untaken = questsOnce().filter(q => !q.steps.some(x => seen.has(x.id)));
  const skipped = A.T.filter(s => !seen.has(s.id) && !s.hidden);
  const when = new Date(run.at).toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' });
  const css = document.querySelector('style').textContent;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(deck.title)} · handout</title><style>${css}
html,body{height:auto!important;overflow:auto!important;background:#eef0f4!important;color:#0f172a!important}
.hdoc{max-width:1240px;margin:0 auto;padding:28px 32px 60px;font:15px/1.5 var(--font)}
.htool{position:sticky;top:0;z-index:5;display:flex;gap:8px;align-items:center;padding:10px 0;background:#eef0f4}
.htool button{border:0;border-radius:9px;padding:8px 14px;font:600 13px var(--font);background:#fff;color:#0f172a;box-shadow:0 0 0 1px #d5dae3;cursor:pointer}.htool button.p{background:#4f46e5;color:#fff;box-shadow:none}
.htool span{color:#64748b;font-size:12.5px;margin-left:6px}
h1{font-size:34px;margin:18px 0 4px;letter-spacing:-.02em}.hsub{color:#475569;margin:0 0 20px}
h2{font-size:20px;margin:34px 0 12px;padding-top:10px;border-top:2px solid #dbe0e8}
h2 small{font-weight:500;color:#64748b;font-size:14px;margin-left:8px}
.hmap{width:100%;max-height:420px;background:#fff;border-radius:14px;box-shadow:0 0 0 1px #dbe0e8}
.hgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(440px,1fr));gap:22px}
.hf{margin:0;background:#fff;border-radius:14px;overflow:hidden;box-shadow:0 0 0 1px #dbe0e8;break-inside:avoid;page-break-inside:avoid}
.hs{position:relative;overflow:hidden;width:100%;aspect-ratio:${W}/${H}}.hs .slide{position:absolute;left:0;top:0}
figcaption{padding:10px 16px 14px}.hk{font:600 12px var(--mono);color:#64748b}figcaption h3{margin:2px 0 0;font-size:16px}
.hn{margin-top:8px;padding:8px 10px;border-left:3px solid #c7d2fe;background:#f5f7ff;white-space:pre-wrap;font-size:13.5px;color:#334155}
body.nonotes .hn{display:none}
.hq{margin:20px 0 8px;font-size:15px}.hq i{display:inline-block;width:11px;height:11px;border-radius:50%;margin-right:7px;vertical-align:-1px}
@media print{.htool{display:none}body{background:#fff!important}.hdoc{padding:0}.hf{box-shadow:0 0 0 1px #ccc}h2{break-after:avoid}.hgrid{grid-template-columns:1fr 1fr;gap:14px}}
</style></head><body${opt.notes === false ? ' class="nonotes"' : ''}><div class="hdoc">
<div class="htool"><button class="p" onclick="print()">Print or save as PDF</button>${opt.notes === false ? '' : `<button class="notes-toggle" onclick="this.textContent=document.body.classList.toggle('nonotes')?'Include speaker notes':'Exclude speaker notes'">Exclude speaker notes</button>`}<button onclick="var copy=document.documentElement.cloneNode(true);if(document.body.classList.contains('nonotes')){copy.querySelectorAll('.hn,.notes-toggle').forEach(function(n){n.remove()})}var a=document.createElement('a');a.href=window.URL.createObjectURL(new Blob(['<!DOCTYPE html>'+copy.outerHTML],{type:'text/html'}));a.download=${esc(JSON.stringify(fileBase() + '-handout.html'))};a.click()">Download this page</button><span>${run.whole ? 'Every slide on the main path, with the side quests after it.' : 'The slides in the order they were shown; the side quests not taken are at the end.'}</span></div>
<h1>${esc(deck.title)}</h1><p class="hsub">${run.whole ? `The main path: ${A.T.length} slides, about ${fmtM(trunkTime())}` : `${run.rehearse ? 'Rehearsed' : 'Given'} ${esc(when)} · ${fmtM(total)} · ${order.length} slides`}${untaken.length ? ` · ${untaken.length} side quest${untaken.length === 1 ? '' : 's'} ${run.whole ? 'to explore' : 'not taken'}` : ''}</p>
<h2>${run.whole ? 'The map' : 'The route we took'}</h2>${map}
<h2>${run.whole ? 'The talk' : 'The talk as given'} <small>${order.length} slides</small></h2><div class="hgrid">${talk}</div>
${untaken.length ? `<h2>${run.whole ? 'Side quests' : 'Appendix: side quests we didn’t take'} <small>${untaken.reduce((t, q) => t + q.steps.length, 0)} slides</small></h2>${untaken.map(q => `<h3 class="hq"><i style="background:${q.color}"></i>${esc(q.name)} <small style="color:#64748b;font-weight:500">· ${esc(kindName(q))} from ${esc(slideNum(q.from))} ${esc(sceneName(q.from))}</small></h3><div class="hgrid">${q.steps.map(s => fig(s)).join('')}</div>`).join('')}` : ''}
${!run.whole && skipped.length ? `<h2>Also in the deck <small>main-path slides not shown</small></h2><div class="hgrid">${skipped.map(s => fig(s)).join('')}</div>` : ''}
</div>${'<'}script>function fit(){document.querySelectorAll('.hs').forEach(function(h){h.firstElementChild.style.transform='scale('+h.clientWidth/${W}+')'})}addEventListener('resize',fit);addEventListener('beforeprint',fit);matchMedia('print').addEventListener('change',fit);fit()${'<'}/script></body></html>`;
}

