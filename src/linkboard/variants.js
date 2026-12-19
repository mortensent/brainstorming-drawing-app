/* ------------------------------------------------------------------ alternative designs (variants)
   Switch between competing internal architectures for any container box without
   duplicating the whole drawing or losing external connections. */
function captureContainerState(root) {
  const desc = descendants(root.id);
  const ids = new Set(desc.map(n => n.id));
  const internalEdges = doc.edges.filter(e => {
    const ends = endNodes(e);
    return ends.length >= 2 && ends.every(id => ids.has(id));
  });
  return {
    nodes: structuredClone(desc),
    edges: structuredClone(internalEdges),
  };
}

function createVariant(containerId, name) {
  const root = byId(containerId);
  if (!root || !isContainer(root)) return;
  const label = (name || '').trim() || `Variant ${(root.variants?.length || 1) + 1}`;
  mutate(() => {
    if (!Array.isArray(root.variants) || !root.variants.length) {
      const baseId = uid('var');
      root.variants = [{ id: baseId, name: 'Baseline', ...captureContainerState(root) }];
      root.activeVariant = baseId;
    } else {
      const cur = root.variants.find(v => v.id === root.activeVariant);
      if (cur) Object.assign(cur, captureContainerState(root));
    }
    const nextId = uid('var');
    root.variants.push({ id: nextId, name: label, ...captureContainerState(root) });
    root.activeVariant = nextId;
  });
  toast(`Created variant “${label}” · edits inside ${root.name} now apply to this variant`);
}

function switchVariant(containerId, targetId) {
  const root = byId(containerId);
  if (!root || !Array.isArray(root.variants)) return;
  const target = root.variants.find(v => v.id === targetId);
  if (!target || root.activeVariant === targetId) return;
  if (view.exploded?.rootId === containerId) collapseExplode(true);
  mutate(() => {
    const cur = root.variants.find(v => v.id === root.activeVariant);
    if (cur) Object.assign(cur, captureContainerState(root));

    const oldDesc = descendants(root.id);
    const oldIds = new Set(oldDesc.map(n => n.id));
    const oldNames = new Map(oldDesc.map(n => [n.id, n.name]));

    // Remove current descendants and purely internal edges
    doc.nodes = doc.nodes.filter(n => !oldIds.has(n.id));
    doc.edges = doc.edges.filter(e => {
      const ends = endNodes(e);
      return !(ends.length >= 2 && ends.every(id => oldIds.has(id)));
    });

    // Restore target variant's descendants and internal edges
    const nextNodes = structuredClone(target.nodes);
    const nextEdges = structuredClone(target.edges);
    doc.nodes.push(...nextNodes);
    doc.edges.push(...nextEdges);

    // Rebind external edges that pointed to removed nodes by matching ID, then name, then container
    const nextById = new Set(nextNodes.map(n => n.id));
    const nextByName = new Map(nextNodes.map(n => [n.name.toLowerCase(), n.id]));
    const remap = id => {
      if (!oldIds.has(id)) return id;
      if (nextById.has(id)) return id;
      const nm = oldNames.get(id)?.toLowerCase();
      if (nm && nextByName.has(nm)) return nextByName.get(nm);
      return root.id;
    };
    for (const e of doc.edges) {
      if (e.from && oldIds.has(e.from)) { e.from = remap(e.from); e.path = null; }
      if (e.to && oldIds.has(e.to)) { e.to = remap(e.to); e.path = null; }
      for (const t of e.taps || []) if (oldIds.has(t.node)) { t.node = remap(t.node); e.path = null; }
    }
    root.activeVariant = target.id;
    forceFull = true;
  });
  toast(`Switched “${root.name}” to variant “${target.name}”`);
}

function deleteVariant(containerId, targetId) {
  const root = byId(containerId);
  if (!root || !Array.isArray(root.variants) || root.variants.length <= 1) return;
  const rest = root.variants.filter(v => v.id !== targetId);
  if (root.activeVariant === targetId) switchVariant(containerId, rest[0].id);
  mutate(() => { root.variants = root.variants.filter(v => v.id !== targetId); });
  toast('Variant removed');
}

function variantInspectorHTML(n) {
  if (!isContainer(n)) return '';
  const list = Array.isArray(n.variants) ? n.variants : [];
  return `<div class="sub-h">Alternative designs <small>${list.length ? list.length + ' variants' : 'none yet'}</small></div>
    ${list.length ? `<div class="row" style="margin-top:6px">
      <select data-var-pick="${n.id}" style="flex:1;min-width:0">${list.map(v => `<option value="${v.id}"${v.id === n.activeVariant ? ' selected' : ''}>${esc(v.name)}</option>`).join('')}</select>
      <button class="btn sm" data-act="var-new">+ Variant</button>
      ${list.length > 1 ? '<button class="btn sm danger" data-act="var-del" title="Remove active variant">✕</button>' : ''}
    </div>` : `<div class="btns" style="margin-top:6px"><button class="btn sm" data-act="var-new">+ Create alternative variant</button></div>`}
    <p class="hint-sm">Compare competing internals inside <b>${esc(n.name)}</b> without duplicating the diagram. External links stay attached.</p>`;
}
