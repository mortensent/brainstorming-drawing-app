/* ------------------------------------------------------------------ left palette */
function shapeIcon(shape, w = 32, h = 22) { return `<svg viewBox="-5 -4 ${w + 10} ${h + 8}" class="f-${view.newColor}"><g class="node">${shapeSVG(shape, w, h)}</g></svg>`; }
function renderPalette() {
  if (!EDIT) return;
  const tab = view.ltab || 'shapes';
  document.querySelectorAll('[data-ltab]').forEach(b => b.classList.toggle('on', b.dataset.ltab === tab));
  document.querySelectorAll('.lpane').forEach(p => p.classList.toggle('on', p.dataset.pane === tab));
  renderParts();
  renderSignalPane();
  $('#shape-grid').innerHTML = SHAPES.map(([s, l]) => `<button class="shape-btn${view.tool === 'box' && !view.newPart && view.newShape === s ? ' on' : ''}" draggable="true" data-shape="${s}" title="${l}: drag onto the drawing, or click to place several">${shapeIcon(s)}</button>`).join('');
  $('#color-row').innerHTML = COLORS.map(c => `<button class="sw-btn${view.newColor === c ? ' on' : ''}" data-color="${c}" title="${c}" style="background:var(--c-${c})"></button>`).join('');
  const at = $('#active-tag');
  at.className = 'active-tag' + (view.activeTag ? ' set' : '');
  at.innerHTML = view.activeTag ? `New connections: <b>${esc(activeTagName())}</b><button data-cmd="clear-active" title="Clear">✕</button>` : 'Pick a tag to use for new connections, or to apply to the selected connection.';
  const q = view.search.trim().toLowerCase();
  const match = t => !q || t.name.toLowerCase().includes(q) || (t.cat || '').toLowerCase().includes(q) || t.signals.some(s => s.name.toLowerCase().includes(q));
  const item = (t, kind) => {
    const on = view.activeTag && view.activeTag.kind === kind && view.activeTag.id === t.id;
    const dash = t.style === 'dashed' ? '5 3' : t.style === 'dotted' ? '1 3' : '';
    return `<button class="tag-item${on ? ' on' : ''}" draggable="true" data-${kind}="${t.id}" title="Drag onto a connection, or click to use for new connections"><span class="dot" style="background:var(--c-${t.color})"></span><span><span class="nm">${esc(t.name)}</span><span class="sg">${esc(t.signals.map(s => s.name).join(' · '))}</span></span><svg class="ln" width="22" height="8"><line x1="1" y1="4" x2="${t.arrow === 'none' ? 21 : 17}" y2="4" stroke="var(--c-${t.color})" stroke-width="2" stroke-dasharray="${dash}"/>${t.arrow !== 'none' ? `<path d="M16,0.5 L22,4 L16,7.5z" fill="var(--c-${t.color})"/>` : ''}${t.arrow === 'both' ? `<path d="M6,0.5 L0,4 L6,7.5z" fill="var(--c-${t.color})"/>` : ''}</svg></button>`;
  };
  let h = '';
  const mine = doc.tags.filter(match);
  if (mine.length || !q) h += `<details class="cat" open data-cat="__doc"><summary>In this diagram <span class="n">${doc.tags.length}</span></summary><div class="tag-list">${mine.map(t => item(t, 'tag')).join('') || '<p class="hint-sm" style="padding:0 6px">Tags you use appear here.</p>'}</div></details>`;
  for (const g of PALETTE) {
    const its = g.items.map(i => TPL.get(i[0])).filter(match);
    if (!its.length) continue;
    const open = q ? ' open' : (openCats.has(g.cat) ? ' open' : '');
    h += `<details class="cat"${open} data-cat="${esc(g.cat)}"><summary>${esc(g.cat)} <span class="n">${its.length}</span></summary><div class="tag-list">${its.map(t => item(t, 'tpl')).join('')}</div></details>`;
  }
  $('#tag-groups').innerHTML = h;
}
const openCats = new Set(['Power', 'Communications']);

