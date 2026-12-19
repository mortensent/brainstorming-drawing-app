/* ------------------------------------------------------------------ M4: KiCad netlist & Mermaid importers + Altium §7b helpers */

/* ---------- KiCad S-expression netlist (.net) parser ---------- */
function parseSExpr(src) {
  const tokens = [];
  let i = 0, n = src.length;
  while (i < n) {
    const ch = src[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === '(' || ch === ')') { tokens.push(ch); i++; continue; }
    if (ch === '"') {
      let s = ''; i++;
      while (i < n && src[i] !== '"') {
        if (src[i] === '\\' && i + 1 < n) { s += src[i + 1]; i += 2; }
        else { s += src[i++]; }
      }
      i++; tokens.push(s); continue;
    }
    let s = '';
    while (i < n && !/[\s()]/.test(src[i])) s += src[i++];
    tokens.push(s);
  }
  let pos = 0;
  function read() {
    if (pos >= tokens.length) return null;
    const t = tokens[pos++];
    if (t !== '(') return t;
    const list = [];
    while (pos < tokens.length && tokens[pos] !== ')') list.push(read());
    pos++;
    return list;
  }
  return read();
}
function sexprFind(list, key) { return Array.isArray(list) ? list.find(x => Array.isArray(x) && x[0] === key) : null; }
function sexprAll(list, key) { return Array.isArray(list) ? list.filter(x => Array.isArray(x) && x[0] === key) : []; }

function parseKiCadNetlist(text) {
  const root = parseSExpr(String(text || ''));
  if (!Array.isArray(root) || root[0] !== 'export') throw new Error('Not a KiCad S-expression netlist (expected "(export ...)").');
  const compsNode = sexprFind(root, 'components');
  const netsNode = sexprFind(root, 'nets');
  const nodes = [], byRef = new Map();
  for (const c of sexprAll(compsNode, 'comp')) {
    const ref = sexprFind(c, 'ref')?.[1] || '';
    const val = sexprFind(c, 'value')?.[1] || '';
    const fp = sexprFind(c, 'footprint')?.[1] || '';
    if (!ref) continue;
    const isIC = /^(U|IC)/i.test(ref), isConn = /^(J|P|CN)/i.test(ref);
    const node = {
      id: uid('n'), name: val ? `${ref} · ${val}` : ref,
      shape: isIC ? 'chip' : isConn ? 'connector' : 'rounded',
      color: isIC ? 'blue' : isConn ? 'teal' : 'slate',
      x: 100 + (nodes.length % 5) * 200, y: 100 + Math.floor(nodes.length / 5) * 120,
      w: 150, h: 64,
      props: [['Ref', ref], ...(val ? [['Part', val]] : []), ...(fp ? [['Footprint', fp]] : [])],
      ports: [],
    };
    nodes.push(node);
    byRef.set(ref, node);
  }
  const tags = [], tagByName = new Map();
  const ensureTag = (name, sigNames) => {
    let t = tagByName.get(name);
    if (!t) {
      const src = /i2c|sda|scl/i.test(name) ? 'com-i2c' : /spi|mosi|miso|sck/i.test(name) ? 'com-spi' : /uart|tx|rx/i.test(name) ? 'com-uart' : /can/i.test(name) ? 'com-can' : /gnd|vcc|3v3|5v|12v|24v/i.test(name) ? 'pwr-5v' : null;
      const tpl = src && TPL.get(src);
      t = { id: uid('t'), src, name, cat: tpl?.cat || 'Signals', color: tpl?.color || 'blue', style: 'solid', arrow: 'none', signals: [], note: '' };
      tags.push(t); tagByName.set(name, t);
    }
    for (const sn of sigNames) if (!t.signals.some(s => s.name === sn)) t.signals.push({ id: uid('s'), name: sn, detail: '' });
    return t;
  };
  const pairNets = new Map();
  const singleSignals = [];
  for (const net of sexprAll(netsNode, 'net')) {
    const rawName = sexprFind(net, 'name')?.[1] || '';
    const name = rawName.replace(/^\/+/, '');
    if (!name || /^unconnected-/i.test(name)) continue;
    const refs = [...new Set(sexprAll(net, 'node').map(nd => sexprFind(nd, 'ref')?.[1]).filter(r => byRef.has(r)))];
    if (refs.length < 2) continue;
    if (refs.length === 2) {
      const k = refs[0] < refs[1] ? refs[0] + '|' + refs[1] : refs[1] + '|' + refs[0];
      if (!pairNets.has(k)) pairNets.set(k, { a: refs[0], b: refs[1], nets: [] });
      pairNets.get(k).nets.push(name);
    } else {
      const sig = { id: uid('sg'), name, color: /gnd|3v3|5v|12v|24v|vcc|vdd/i.test(name) ? 'red' : 'amber' };
      singleSignals.push(sig);
      for (const r of refs) {
        const nd = byRef.get(r);
        (nd.sigs ||= []).push({ signal: sig.id, role: 'bidir', pin: '' });
      }
    }
  }
  const edges = [];
  for (const { a, b, nets } of pairNets.values()) {
    const label = nets.length === 1 ? nets[0] : (nets.some(n => /sda|scl/i.test(n)) ? 'I2C' : nets.some(n => /mosi|miso|sck/i.test(n)) ? 'SPI' : nets.some(n => /tx|rx/i.test(n)) ? 'UART' : nets.some(n => /can/i.test(n)) ? 'CAN' : `${nets.length} nets`);
    const t = ensureTag(label, nets);
    edges.push({ id: uid('e'), from: byRef.get(a).id, to: byRef.get(b).id, tag: t.id, style: 'solid', arrow: 'none', label: '' });
  }
  return { id: uid('d'), title: 'KiCad Netlist Import', desc: `Imported ${nodes.length} components from KiCad netlist.`, nodes, edges, tags, signals: singleSignals };
}

/* ---------- Mermaid flowchart / graph importer ---------- */
function parseMermaid(text) {
  const lines = String(text || '').split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('%%'));
  let dir = 'LR';
  const nodes = [], edges = [], tags = [];
  const byKey = new Map();
  const stack = [];
  const parseNodeToken = raw => {
    const s = raw.trim();
    const m = s.match(/^([A-Za-z0-9_-]+)\s*(?:\(\(([^)]+)\)\)|\[\(([^)]+)\)\]|\{\{([^}]+)\}\}|\{([^}]+)\}|\(([^)]+)\)|\[([^\]]+)\])?$/);
    if (!m) return null;
    const key = m[1];
    let shape = 'rounded', label = key;
    if (m[2]) { shape = 'ellipse'; label = m[2]; }
    else if (m[3]) { shape = 'cylinder'; label = m[3]; }
    else if (m[4]) { shape = 'hexagon'; label = m[4]; }
    else if (m[5]) { shape = 'diamond'; label = m[5]; }
    else if (m[6]) { shape = 'pill'; label = m[6]; }
    else if (m[7]) { shape = 'rect'; label = m[7]; }
    label = label.replace(/^["']|["']$/g, '').trim();
    let nd = byKey.get(key);
    if (!nd) {
      nd = { id: uid('n'), name: label, shape, color: 'blue', x: 100, y: 100, w: Math.max(130, Math.min(240, label.length * 8 + 44)), h: 58, parent: stack.at(-1) || null, ports: [], props: [] };
      nodes.push(nd); byKey.set(key, nd);
    } else if (label !== key) {
      nd.name = label; nd.shape = shape;
    }
    return nd;
  };
  for (const line of lines) {
    const hdr = line.match(/^(?:graph|flowchart)\s+(LR|RL|TD|TB|BT)\b/i);
    if (hdr) { dir = /TD|TB|BT/i.test(hdr[1]) ? 'TB' : 'LR'; continue; }
    const sg = line.match(/^subgraph\s+([A-Za-z0-9_-]+)(?:\s*\[([^\]]+)\])?(?:\s+(.+))?$/i);
    if (sg) {
      const key = sg[1], label = (sg[2] || sg[3] || key).replace(/^["']|["']$/g, '').trim();
      const cont = { id: uid('n'), name: label, shape: 'rounded', color: 'slate', x: 80, y: 80, w: 280, h: 180, parent: stack.at(-1) || null, ports: [], props: [] };
      nodes.push(cont); byKey.set(key, cont); stack.push(cont.id); continue;
    }
    if (/^end$/i.test(line)) { stack.pop(); continue; }
    const em = line.match(/^(.+?)\s*(<-->|-->|-\.->|==>|---|--)\s*(?:\|([^|]+)\|\s*)?(.+)$/);
    if (em) {
      const a = parseNodeToken(em[1]), b = parseNodeToken(em[4]);
      if (a && b) {
        const op = em[2], lbl = (em[3] || '').trim();
        edges.push({ id: uid('e'), from: a.id, to: b.id, tag: null, style: op === '-.->' ? 'dashed' : 'solid', arrow: op === '<-->' ? 'both' : op.includes('>') ? 'end' : 'none', label: lbl });
      }
      continue;
    }
    parseNodeToken(line);
  }
  if (!nodes.length) throw new Error('No nodes found in Mermaid diagram.');
  return { doc: { id: uid('d'), title: 'Mermaid Import', desc: `Imported ${nodes.length} boxes from Mermaid.`, nodes, edges, tags }, dir };
}

function openImportDialog() {
  const dlg = $('#dlg'), body = $('#dlg-body');
  $('#dlg-title').textContent = 'Import KiCad netlist or Mermaid';
  dlg.className = 'wide';
  body.innerHTML = `<p class="hint-sm" style="margin-top:0">Paste a KiCad S-expression netlist (<code>.net</code>) or a Mermaid flowchart (<code>graph LR</code> / <code>flowchart TD</code>), or choose a file.</p>
    <div class="btns" style="margin-top:0;margin-bottom:8px"><button class="btn sm" id="imp-file-btn">Choose file…</button><input type="file" id="imp-file" accept=".net,.mmd,.md,.txt" hidden></div>
    <textarea id="imp-text" style="width:100%;height:220px;font:12px var(--mono);padding:8px;border:1px solid var(--line2);border-radius:8px;background:var(--surface);color:var(--ink)" placeholder="graph LR&#10;  MCU[STM32] -->|SPI| IMU[ICM-42688]&#10;  MCU -->|CAN| DRV[Motor Driver]"></textarea>
    <div class="btns"><button class="btn sm primary" id="imp-go">Import &amp; auto-layout</button></div>`;
  $('#imp-file-btn').onclick = () => $('#imp-file').click();
  $('#imp-file').onchange = async e => { const f = e.target.files[0]; if (f) $('#imp-text').value = await f.text(); };
  $('#imp-go').onclick = async () => {
    const raw = $('#imp-text').value.trim();
    if (!raw) { toast('Paste a KiCad netlist or Mermaid diagram first'); return; }
    try {
      let imported, dir = 'LR';
      if (/^\(export\b/.test(raw)) imported = parseKiCadNetlist(raw);
      else { const r = parseMermaid(raw); imported = r.doc; dir = r.dir; }
      dlg.close();
      if (await newDoc(imported)) autoLayout(null, dir);
    } catch (err) { toast('Import failed: ' + err.message); }
  };
  if (!dlg.open) dlg.showModal();
}

/* ---------- Altium §7b follow-ups: part formula table & release-to-release change summary ---------- */
const ALTIUM_PART_FORMULAS = [
  { match: /TPS2660/i, ilim: r => r > 0 ? `${(12000 / r).toFixed(2)} A` : null, ss: c => c > 0 ? `${(c * 24 / 2e-6 * 1e3).toFixed(1)} ms` : null },
  { match: /TPS1663/i, ilim: r => r > 0 ? `${(12000 / r).toFixed(2)} A` : null, ss: c => c > 0 ? `${(c * 24 / 2e-6 * 1e3).toFixed(1)} ms` : null },
  { match: /LM5069/i, ilim: r => r > 0 ? `${(0.055 / r).toFixed(2)} A` : null },
  { match: /TPS5430/i, fsw: r => r > 0 ? `${(100e6 / r / 1e3).toFixed(0)} kHz` : null },
];
function computePartFormula(partNumber, kind, valueSi) {
  const row = ALTIUM_PART_FORMULAS.find(f => f.match.test(String(partNumber || '')));
  if (!row || !row[kind]) return null;
  return row[kind](valueSi);
}
function compareAltiumReleases(oldRel, newRel) {
  const oldParts = new Map((oldRel?.parts || []).map(p => [p.ref, p]));
  const newParts = new Map((newRel?.parts || []).map(p => [p.ref, p]));
  const addedParts = [], removedParts = [], changedParts = [];
  for (const [ref, p] of newParts) {
    if (!oldParts.has(ref)) addedParts.push(ref);
    else if ((oldParts.get(ref).value || '') !== (p.value || '') || (oldParts.get(ref).mpn || '') !== (p.mpn || '')) changedParts.push(ref);
  }
  for (const ref of oldParts.keys()) if (!newParts.has(ref)) removedParts.push(ref);
  const oldNets = new Set((oldRel?.nets || []).map(n => n.name));
  const newNets = new Set((newRel?.nets || []).map(n => n.name));
  const addedNets = [...newNets].filter(n => !oldNets.has(n));
  const removedNets = [...oldNets].filter(n => !newNets.has(n));
  return { addedParts, removedParts, changedParts, addedNets, removedNets };
}
