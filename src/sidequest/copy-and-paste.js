/* ------------------------------------------------------------------ copy and paste
   A copy is JSON text on the system clipboard, so it reaches other tabs, other files and Linkboard.
   It is also kept here for the menus, which cannot read the clipboard over plain http.
   A copied box keeps its id when pasted into another scene, so the two scenes morph. */
let clipMem = null;
const clone = x => JSON.parse(JSON.stringify(x));
const typingNow = () => { const a = document.activeElement; return !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable); };
const textSelected = () => { const g = getSelection(); return !!g && !g.isCollapsed && String(g).trim() !== ''; };
function copyBlockModel(dg,boxes){
  if(!dg.logic)return {};
  const ids=new Set(boxes.map(b=>b.id));
  const nodes=dg.logic.nodes.filter(n=>ids.has(n.id));
  if(!nodes.length)return {};
  return {logic:clone({...dg.logic,nodes,links:dg.logic.links.filter(l=>ids.has(l.from)&&ids.has(l.to))})};
}
function copyPayload() {
  const s = S(st.sel); if (!s) return null;
  if (st.view === 'scene' && st.edSel === 'dg' && s.c.diagram.boxes.length) return { sidequest: 1, kind: 'boxes', ...copyBlockModel(s.c.diagram,s.c.diagram.boxes), boxes: clone(s.c.diagram.boxes), links: clone(s.c.diagram.links) };
  if (st.view === 'scene' && st.edSel?.startsWith('b:')) {
    const b = s.c.diagram.boxes.find(x => 'b:' + x.id === st.edSel); if (!b) return null;
    const inside = b.shape === 'group' ? s.c.diagram.boxes.filter(x => x !== b && x.x >= b.x && x.y >= b.y && x.x + x.w <= b.x + b.w && x.y + x.h <= b.y + b.h) : [];
    const ids = new Set([b, ...inside].map(x => x.id));
    return { sidequest: 1, kind: 'boxes', ...copyBlockModel(s.c.diagram,[b,...inside]), boxes: clone([b, ...inside]), links: clone(s.c.diagram.links.filter(l => ids.has(l.from) && ids.has(l.to))) };
  }
  const pl = st.view === 'scene' && plotSel(s); if (pl) return { sidequest: 1, kind: 'plots', plots: [clone(pl)], data: dataFor([pl]) };
  const it = itemSel(s); if (it) return { sidequest: 1, kind: 'items', items: [clone(it)], ...ITEMS[it.kind].pack?.(s, it) };
  return { sidequest: 1, kind: 'scenes', scenes: [clone(s)], ...(plotsOf(s).length && { data: dataFor(plotsOf(s)) }), ...packKinds(s) };
}
/* From a menu there is no copy event, so one is raised: over plain http that is the only way
   to reach the system clipboard, and it keeps Ctrl+V and the menu in step. */
let forcedCopy = null;
function toSystemClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) { navigator.clipboard.writeText(text).catch(() => {}); return; }
  forcedCopy = text; try { document.execCommand('copy'); } catch (_) {} forcedCopy = null;
}
function copyNow(cut, viaEvent) {
  const c = copyPayload(); if (!c) return null;
  const text = JSON.stringify(c); clipMem = text; ls.set('sidequest.clip', text);
  if (!viaEvent) toSystemClipboard(text);
  const what = c.kind === 'boxes' ? (c.boxes.length > 1 ? `${c.boxes.length} boxes` : 'box') : c.kind === 'plots' ? 'the plot' : c.kind === 'items' ? 'the ' + ITEMS[c.items[0].kind].name.toLowerCase() : 'scene';
  if (cut && !VIEWER) { if (c.kind !== 'scenes') deleteEdSel(); else deleteScene(st.sel); toast('Cut ' + (st.edSel === 'dg' ? 'the diagram' : what)); }
  else toast('Copied ' + what + (c.kind !== 'scenes' ? ': paste into another slide and it morphs between them' : ''));
  return text;
}
async function readClip() {
  if (navigator.clipboard?.readText && window.isSecureContext) { try { const t = await navigator.clipboard.readText(); if (t) return t; } catch (_) {} }
  return clipMem || ls.get('sidequest.clip') || ls.get('linkboard.clip') || '';
}
const pasteFromMenu = () => readClip().then(t => { if (!pasteText(t)) toast('Nothing to paste: copy a slide or a box first'); });
function pasteText(text) {
  if (VIEWER || !text) return false;
  let c = null; try { c = JSON.parse(text); } catch (_) {}
  const s = S(st.sel) || A.T[A.T.length - 1]; if (!s) return false;
  const inEd = st.view === 'scene';
  if (c?.sidequest) cleanKinds(c);
  if (c?.sidequest && c.kind === 'scenes' && c.scenes?.length) { unpackKinds(c); pasteScenes(c.scenes, s, c.data); return true; }
  if (c?.sidequest && c.kind === 'plots' && c.plots?.length) { inEd ? pastePlots(c, s) : pasteScenes([{ ...blankScene('chart', { title: plotName(c.plots[0]), plots: c.plots }) }], s, c.data); return true; }
  if (c?.sidequest && c.kind === 'items' && c.items?.length) { pasteItems(c, s); return true; }
  if (c?.sidequest && c.kind === 'boxes' && c.boxes?.length) { inEd ? pasteBoxes(c, s) : pasteAsScene(c, s, c.boxes[0].label); return true; }
  if (c?.linkboard && c.nodes?.length) { const dg = lbToDiagram(c, inEd ? s.template : 'diagram'); inEd ? pasteBoxes(dg, s, true) : pasteAsScene(dg, s, 'From Linkboard'); return true; }
  if (c && typeof c === 'object') return false;
  if (inEd && kindOf(s)?.paste && /[\t;,].*\n/.test(text) && kindOf(s).paste(s, PlotData.parseCsv(String(text)))) return true;
  const cells = cellsIn(String(text)); if (cells) { if (inEd) addPlot([cells], s); else addPlot([cells], S(st.sel) || s); return true; }
  const L = String(text).split(/\r?\n/).map(x => x.trim()).filter(Boolean); if (!L.length) return false;
  if (inEd) { const n = Math.min(L.length, 12), cols = Math.min(4, n); pasteBoxes({ boxes: L.slice(0, n).map((t, i) => ({ id: uid('b'), label: t.slice(0, 60), shape: 'rounded', color: Object.keys(PAL)[(i + 8) % 12], x: 800 - cols * 150 + (i % cols) * 300 + 30, y: 300 + Math.floor(i / cols) * 170, w: 240, h: 110 })), links: [] }, s, true); }
  else pasteScenes([blankScene('bullets', { title: L[0].slice(0, 90), body: L.slice(1).join('\n') })], s);
  return true;
}
function pasteScenes(list, after, data) {
  mutate(() => { let at = after; for (const x of list) { const one = normalize({ scenes: [clone(x)], data: clone(data || {}) }), n = one.scenes[0]; moveData(plotsOf(n), mergeData(one.data)); n.id = uid('s'); n.detours = []; delete n.route; n.key = false; insertAfter(at, n); at = n; } });
  toast(list.length > 1 ? `Pasted ${list.length} scenes` : 'Pasted the slide after “' + sceneName(after) + '”');
}
function pasteAsScene(dg, after, title) {
  mutate(() => { const n = blankScene('diagram', { title: title || 'Pasted', diagram: { ...(dg.logic?{logic:{...clone(dg.logic),id:uid("model")}}:{}), boxes: clone(dg.boxes), links: clone(dg.links || []) } }); insertAfter(after, n); });
  toast('Pasted as a new diagram slide');
}
function pasteBoxes(c, s, placed) {
  const dg = s.c.diagram, have = new Set(dg.boxes.map(b => b.id)), idm = new Map(); let first = null;
  mutate(() => {
    if (!['diagram', 'diagram-notes'].includes(s.template)) s.template = 'diagram';
    const venns = new Map(dg.boxes.filter(b => b.venn).map(b => [b.venn.id, uid('v')]));   // a pasted Venn stays apart from the one it was copied from
    const clash = c.boxes.some(b => have.has(b.id)), off = clash && !placed ? 40 : 0;
    for (const b0 of c.boxes) { const b = clone(b0); b.id = have.has(b.id) ? uid('b') : b.id; idm.set(b0.id, b.id); if (b.venn && venns.has(b.venn.id)) b.venn.id = venns.get(b.venn.id); b.x = clamp(b.x + off, 0, W - b.w); b.y = clamp(b.y + off, 0, H - b.h); dg.boxes.push(b); first = first || b; }
    const nets = new Map();
    for (const l of c.links || []) if (idm.has(l.from) && idm.has(l.to)) {
      const copy = {...clone(l), id:uid('l'), from:idm.get(l.from), to:idm.get(l.to)};
      if (l.net) {
        if (!nets.has(l.net)) nets.set(l.net,uid('net'));
        copy.net = nets.get(l.net);
      }
      if (l.pinMap) copy.pinMap = l.pinMap.filter(m=>idm.has(m.node)).map(m=>({...m,node:idm.get(m.node)}));
      dg.links.push(copy);
    }
    if(c.logic?.nodes?.length){
      const graph=slideModel(s);
      for(const orig of c.logic.nodes){
        if(!idm.has(orig.id))continue;
        const n=clone(orig);n.id=idm.get(orig.id);
        if(n.logic.visible)n.logic.visible=idm.get(n.logic.visible)||n.logic.visible;
        if(!graph.nodes.some(a=>a.id===n.id))graph.nodes.push(n);
      }
      for(const l of c.logic.links)if(idm.has(l.from)&&idm.has(l.to))graph.links.push({...l,from:idm.get(l.from),to:idm.get(l.to)});
      syncBlockModel(s,true);
    }
    st.edSel = first ? 'b:' + first.id : null;
  });
  const prev = sceneBefore(s), morph = prev && c.boxes.some(b => idm.get(b.id) === b.id && prev.c.diagram.boxes.some(x => x.id === b.id));
  toast(`Pasted ${c.boxes.length} box${c.boxes.length > 1 ? 'es' : ''}${morph ? ' · it morphs from the slide before' : ''}`);
}
function dupBox() { const c = copyPayload(); if (c?.kind === 'boxes') pasteBoxes(c, S(st.sel)); }
document.addEventListener('copy', e => {
  if (forcedCopy) { e.clipboardData.setData('text/plain', forcedCopy); e.preventDefault(); return; }
  if (PR.on || typingNow() || textSelected() || !S(st.sel)) return;
  const t = copyNow(false, true); if (!t) return; e.clipboardData.setData('text/plain', t); e.preventDefault();
});
document.addEventListener('cut', e => {
  if (PR.on || VIEWER || typingNow() || textSelected() || !S(st.sel)) return;
  const t = copyNow(true, true); if (!t) return; e.clipboardData.setData('text/plain', t); e.preventDefault();
});
document.addEventListener('paste', e => {
  if (PR.on || VIEWER || typingNow()) return;
  const f = [...(e.clipboardData?.files || [])].find(x => x.type.startsWith('image/'));
  if (f && st.view === 'scene') { e.preventDefault(); addImageFile(f); return; }
  const files = [...(e.clipboardData?.files || [])].filter(x => PlotData.canRead(x.name)); if (files.length && S(st.sel)) { e.preventDefault(); readBooks(files).then(b => b.length && addPlot(b)); return; }
  if (pasteText(e.clipboardData?.getData('text/plain') || clipMem || '')) e.preventDefault();
});

