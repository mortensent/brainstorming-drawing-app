/* ------------------------------------------------------------------ shared MCU firmware Flash/RAM & build-growth parser */

function fmtBytes(b) {
  const neg = b < 0, v = Math.abs(Number(b) || 0);
  const s = v >= 1048576 ? (v / 1048576).toFixed(2) + ' MB' : v >= 1024 ? (v / 1024).toFixed(1) + ' KB' : Math.round(v) + ' B';
  return neg ? '−' + s : s;
}

/* Parse GNU linker .map, Zephyr rom_report.json / ram_report.json, or bloaty CSV/TSV into
   { totalFlash, totalRam, modules: [{ name, flash, ram }] }. */
function parseFirmwareMap(raw) {
  const text = String(raw || '').trim();
  if (!text) return { totalFlash: 0, totalRam: 0, modules: [] };

  /* 1. Zephyr rom_report.json / ram_report.json */
  if (text.startsWith('{')) {
    const obj = JSON.parse(text);
    const mods = new Map();
    const isRam = /ram/i.test(obj.name || '') || !!obj.ram;
    const addMod = (name, sz) => {
      const cur = mods.get(name) || { name, flash: 0, ram: 0 };
      if (isRam) cur.ram += sz; else cur.flash += sz;
      mods.set(name, cur);
    };
    const walk = (node, depth = 0) => {
      if (!node) return;
      if (depth === 1 && node.name && typeof node.size === 'number') { addMod(node.name, node.size); return; }
      for (const ch of node.children || []) walk(ch, depth + 1);
    };
    walk(obj.symbols || obj, 0);
    const modules = [...mods.values()].sort((a, b) => (b.flash + b.ram) - (a.flash + a.ram));
    return {
      totalFlash: modules.reduce((s, m) => s + m.flash, 0),
      totalRam: modules.reduce((s, m) => s + m.ram, 0),
      modules,
    };
  }

  /* 2. Bloaty CSV/TSV (compileunits/symbols,vmsize,filesize) */
  const lines = text.split(/\r?\n/);
  if (/^(compileunits|symbols|sections)[,\t]/i.test(lines[0])) {
    const sep = lines[0].includes('\t') ? '\t' : ',';
    const mods = new Map();
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(sep).map(x => x.trim().replace(/^"|"$/g, ''));
      if (cols.length < 3) continue;
      const name = cols[0] || 'other', vm = parseInt(cols[1], 10) || 0, file = parseInt(cols[2], 10) || 0;
      const cur = mods.get(name) || { name, flash: 0, ram: 0 };
      cur.flash += file;
      cur.ram += Math.max(0, vm - file);
      mods.set(name, cur);
    }
    const modules = [...mods.values()].sort((a, b) => (b.flash + b.ram) - (a.flash + a.ram));
    return {
      totalFlash: modules.reduce((s, m) => s + m.flash, 0),
      totalRam: modules.reduce((s, m) => s + m.ram, 0),
      modules,
    };
  }

  /* 3. GNU ld .map file */
  const mods = new Map();
  let curSec = '';
  const secRe = /^(\.(?:text|rodata|isr_vector|data|bss|noinit)[^\s]*)\s+0x[0-9a-f]+\s+0x([0-9a-f]+)\s+(.+)$/i;
  const secHeadRe = /^(\.(?:text|rodata|isr_vector|data|bss|noinit)[^\s]*)\s*$/i;
  const contRe = /^\s+0x[0-9a-f]+\s+0x([0-9a-f]+)\s+(.+)$/i;
  const addObj = (sec, size, objPath) => {
    if (!size) return;
    const clean = objPath.trim().replace(/^.*[/\\]/, '').replace(/\([^)]+\)$/, m => m);
    const mod = clean.includes('(') ? clean.slice(0, clean.indexOf('(')) : clean;
    const cur = mods.get(mod) || { name: mod, flash: 0, ram: 0 };
    if (/^\.(bss|noinit)/i.test(sec)) cur.ram += size;
    else if (/^\.data/i.test(sec)) { cur.flash += size; cur.ram += size; }
    else cur.flash += size;
    mods.set(mod, cur);
  };
  for (const line of lines) {
    let m = line.match(secRe);
    if (m) { curSec = m[1]; addObj(m[1], parseInt(m[2], 16), m[3]); continue; }
    m = line.match(secHeadRe);
    if (m) { curSec = m[1]; continue; }
    if (curSec) {
      m = line.match(contRe);
      if (m) { addObj(curSec, parseInt(m[1], 16), m[2]); curSec = ''; }
    }
  }
  const modules = [...mods.values()].sort((a, b) => (b.flash + b.ram) - (a.flash + a.ram));
  return {
    totalFlash: modules.reduce((s, m) => s + m.flash, 0),
    totalRam: modules.reduce((s, m) => s + m.ram, 0),
    modules,
  };
}

function fwPartitionSummary(cfg = {}) {
  const flashTotal = Math.max(1, Number(cfg.flashTotal) || 524288);
  const ramTotal = Math.max(1, Number(cfg.ramTotal) || 131072);
  const bootloader = Math.max(0, Number(cfg.bootloader) || 0);
  const slot0 = Math.max(0, Number(cfg.slot0) || 0);
  const slot1 = Math.max(0, Number(cfg.slot1) || 0);
  const nvs = Math.max(0, Number(cfg.nvs) || 0);
  const imageFlash = Math.max(0, Number(cfg.imageFlash) || 0);
  const imageRam = Math.max(0, Number(cfg.imageRam) || 0);
  const allocated = bootloader + slot0 + slot1 + nvs;
  const unallocated = Math.max(0, flashTotal - allocated);
  const slot0Free = slot0 ? slot0 - imageFlash : flashTotal - bootloader - nvs - imageFlash;
  const overflow = slot0Free < 0 || allocated > flashTotal || imageRam > ramTotal;
  return {
    flashTotal, ramTotal, bootloader, slot0, slot1, nvs, imageFlash, imageRam,
    allocated, unallocated, slot0Free,
    slot0Pct: slot0 ? (imageFlash / slot0) * 100 : (imageFlash / flashTotal) * 100,
    ramPct: (imageRam / ramTotal) * 100,
    overflow,
  };
}

function diffFirmwareBuilds(baseBuild, nextBuild) {
  const bm = new Map((baseBuild?.modules || []).map(m => [m.name, m]));
  const nm = new Map((nextBuild?.modules || []).map(m => [m.name, m]));
  const names = new Set([...bm.keys(), ...nm.keys()]);
  const deltas = [];
  for (const name of names) {
    const a = bm.get(name) || { flash: 0, ram: 0 }, b = nm.get(name) || { flash: 0, ram: 0 };
    const dFlash = b.flash - a.flash, dRam = b.ram - a.ram;
    if (dFlash || dRam) deltas.push({ name, flash: b.flash, ram: b.ram, dFlash, dRam });
  }
  deltas.sort((a, b) => Math.abs(b.dFlash) - Math.abs(a.dFlash) || Math.abs(b.dRam) - Math.abs(a.dRam));
  return {
    dFlash: (nextBuild?.totalFlash || 0) - (baseBuild?.totalFlash || 0),
    dRam: (nextBuild?.totalRam || 0) - (baseBuild?.totalRam || 0),
    deltas,
  };
}

function firmwareViewHTML(fw = {}, escFn = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))) {
  const s = fwPartitionSummary(fw);
  const pct = (v, tot) => Math.max(0, Math.min(100, (v / Math.max(1, tot)) * 100)).toFixed(1);
  const segs = [
    ['Bootloader', s.bootloader, '#6366f1'],
    ['Slot 0 (used)', Math.min(s.imageFlash, s.slot0 || s.flashTotal), '#059669'],
    ['Slot 0 (free)', Math.max(0, (s.slot0 || 0) - s.imageFlash), '#a7f3d0'],
    ['Slot 1 (OTA)', s.slot1, '#0284c7'],
    ['NVS / Config', s.nvs, '#d97706'],
    ['Unallocated', s.unallocated, '#94a3b8'],
  ].filter(x => x[1] > 0);
  const mods = (fw.modules || []).slice(0, 10);
  const maxMod = Math.max(1, ...mods.map(m => m.flash));
  const diff = fw.baseline ? diffFirmwareBuilds(fw.baseline, { totalFlash: s.imageFlash, totalRam: s.imageRam, modules: fw.modules || [] }) : null;
  const deltaMap = new Map((diff?.deltas || []).map(d => [d.name, d.dFlash]));
  return `<div class="fw-view">
    <div class="fw-kpis">
      <div class="fw-kpi"><span>Flash total</span><b>${fmtBytes(s.flashTotal)}</b></div>
      <div class="fw-kpi${s.slot0Free < 0 ? ' bad' : ''}"><span>Slot 0 image</span><b>${fmtBytes(s.imageFlash)} / ${fmtBytes(s.slot0 || s.flashTotal)} (${s.slot0Pct.toFixed(0)}%)</b></div>
      <div class="fw-kpi${s.imageRam > s.ramTotal ? ' bad' : ''}"><span>RAM used</span><b>${fmtBytes(s.imageRam)} / ${fmtBytes(s.ramTotal)} (${s.ramPct.toFixed(0)}%)</b></div>
      ${diff ? `<div class="fw-kpi${diff.dFlash > 0 ? ' warn' : ''}"><span>Flash growth</span><b>${diff.dFlash >= 0 ? '+' : ''}${fmtBytes(diff.dFlash)}</b></div>` : ''}
    </div>
    <div class="fw-sub">Flash partition map</div>
    <div class="fw-bar">${segs.map(([lbl, val, col]) => `<div class="fw-seg" style="width:${pct(val, s.flashTotal)}%;background:${col}" title="${escFn(lbl)}: ${fmtBytes(val)}"><span>${val / s.flashTotal > 0.08 ? escFn(lbl) : ''}</span></div>`).join('')}</div>
    <div class="fw-leg">${segs.map(([lbl, val, col]) => `<span><i style="background:${col}"></i>${escFn(lbl)}: ${fmtBytes(val)}</span>`).join('')}</div>
    ${mods.length ? `<div class="fw-sub" style="margin-top:12px">Compilation size breakdown (top modules)</div>
      <div class="fw-mods">${mods.map(m => {
        const d = deltaMap.get(m.name);
        return `<div class="fw-mod"><span class="fw-mn">${escFn(m.name)}</span><div class="fw-mb"><i style="width:${pct(m.flash, maxMod)}%"></i></div><span class="fw-mv">${fmtBytes(m.flash)}${d ? ` <em class="${d > 0 ? 'up' : 'dn'}">(${d > 0 ? '+' : ''}${fmtBytes(d)})</em>` : ''}</span></div>`;
      }).join('')}</div>` : ''}
  </div>`;
}
