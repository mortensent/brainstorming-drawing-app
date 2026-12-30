/* ------------------------------------------------------------------ Venn diagrams on slides
   Made in Linkboard. A box keeps the same note of its diagram: venn: { id, key, names }. */
const vennBoxes = (dg, id) => dg.boxes.filter(b => b.venn?.id === id && b.shape !== 'group').map(b => ({ id: b.id, key: b.venn.key, x: +b.x, y: +b.y, w: +b.w, h: +b.h,
  shape: b.lbShape || ({ circle: 'ellipse', pill: 'pill', sticky: 'rect' })[b.shape] || 'rounded' }));
const vennOf = (dg, b) => { if (!b?.venn || b.shape === 'group') return null; const list = vennBoxes(dg, b.venn.id); return list.length > 1 ? list : null; };
const vennHolder = (dg, id, key) => dg.boxes.find(b => b.venn?.id === id && b.venn.key === key[0]);
const vennFit = (text, g, target) => fitFont(text, g.w * .92, g.room * 1.9, target);
/* Where a member's own name goes: the part no other shape covers. */
function vennLabel(dg, b, target) {
  const list = vennOf(dg, b); if (!list) return null;
  const g = vennRegionsOf(list).find(g => g.key === b.venn.key) || { x: b.x + b.w / 2, y: b.y + b.h / 2, w: b.w * .7, room: b.h / 3 }, f = vennFit(b.label, g, target);
  return { f, style: `left:${r1(g.x - b.x - g.w / 2)}px;top:${r1(g.y - b.y)}px;width:${r1(g.w)}px;font-size:${f.toFixed(1)}px` };
}
/* The overlap names. While one of its boxes is selected in the editor, an unnamed overlap shows ＋. */
function vennNamesHTML(dg, edit, target) {
  let h = '';
  for (const id of new Set(dg.boxes.map(b => b.venn?.id).filter(Boolean))) {
    const list = vennBoxes(dg, id); if (list.length < 2) continue;
    const asking = edit && list.some(b => st.edSel === 'b:' + b.id);
    for (const g of vennRegionsOf(list)) {
      if (g.key.length < 2) continue;
      const name = String(vennHolder(dg, id, g.key)?.venn.names?.[g.key] || ''); if (!name && !edit) continue;
      const ghost = g.members.some(m => dg.boxes.find(b => b.id === m.id)?.ghost), tall = Math.max(24, g.room * 1.9);
      h += `<div class="dvenn${name ? '' : asking ? ' ask' : ' none'}${ghost ? ' ghost' : ''}" data-mid="v:${esc(id)}|${g.key}" data-vn="${esc(id)}|${g.key}" data-of="${esc(g.members.map(m => m.id).join(' '))}" style="left:${r1(g.x - g.w / 2)}px;top:${r1(g.y - tall / 2)}px;width:${r1(g.w)}px;height:${r1(tall)}px;font-size:${vennFit(name || '+', g, target).toFixed(1)}px"><span>${name ? esc(name) : '＋'}</span></div>`;
    }
  }
  return h;
}
function editVennName(s, at) {
  const el = $(`#edbox [data-vn="${CSS.escape(at)}"]`), i = at.lastIndexOf('|'), id = at.slice(0, i), key = at.slice(i + 1), own = vennHolder(s.c.diagram, id, key); if (!el || !own) return;
  el.classList.remove('ask', 'none'); el.classList.add('naming');
  inlineEdit(el.firstElementChild, own.venn.names?.[key] || '', v => mutate(() => { const names = { ...own.venn.names, [key]: v }; if (!v) delete names[key]; own.venn = { ...own.venn, names }; }), { ph: 'Name' });
}
/* The overlap a double-tap landed on. */
function vennAt(dg, b, p) { const list = vennOf(dg, b), g = list && vennOverlapOf(list, p); return g ? b.venn.id + '|' + g.key : null; }
