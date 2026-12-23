/* ------------------------------------------------------------------ M6: Connector Pinout & Cable Harness Sheet + MCU Firmware UI */

function buildHarnessData() {
  const connectors = doc.nodes.filter(n => n.shape === 'connector' || (n.ports || []).length > 0 && /^J\d|^P\d|conn|plug|header/i.test(n.name));
  const wires = [];
  for (const e of doc.edges) {
    const t = tagOf(e), a = byId(e.from), b = byId(e.to);
    if (!a || !b) continue;
    const p = e.phys || {};
    const list = sigs(e);
    if (list.length) {
      for (const s of list) {
        const sp = e.sigPins?.[s.id] || {};
        wires.push({
          bundle: t?.name || e.label || 'Wire',
          fromBox: a.name, fromPin: sp.from || e.fromLabel || '',
          signal: s.name, dir: sigDir(t, s),
          toBox: b.name, toPin: sp.to || e.toLabel || '',
          cable: p.cable || '', gauge: p.gauge || '', length: p.length || '',
          connector: p.connector || '', shield: !!p.shield,
        });
      }
    } else if (e.phys || e.fromLabel || e.toLabel) {
      wires.push({
        bundle: t?.name || e.label || 'Connection',
        fromBox: a.name, fromPin: e.fromLabel || '',
        signal: e.label || t?.name || '—', dir: '',
        toBox: b.name, toPin: e.toLabel || '',
        cable: p.cable || '', gauge: p.gauge || '', length: p.length || '',
        connector: p.connector || '', shield: !!p.shield,
      });
    }
  }
  const connCards = connectors.map(c => {
    const pins = [];
    for (const w of wires) {
      if (w.fromBox === c.name) pins.push({ pin: w.fromPin || String(pins.length + 1), signal: w.signal, to: `${w.toBox}${w.toPin ? ' · ' + w.toPin : ''}`, gauge: w.gauge });
      if (w.toBox === c.name) pins.push({ pin: w.toPin || String(pins.length + 1), signal: w.signal, to: `${w.fromBox}${w.fromPin ? ' · ' + w.fromPin : ''}`, gauge: w.gauge });
    }
    return { id: c.id, name: c.name, part: nodePropVal(c, ['part', 'part number', 'mpn', 'connector']), pins };
  });
  return { connectors: connCards, wires };
}

function harnessHTML() {
  const { connectors, wires } = buildHarnessData();
  if (!connectors.length && !wires.length) {
    return '<p class="hint-sm" style="margin-top:0">Add Connector boxes, pin mappings (Connection → Pin mapping per signal), or physical cable properties to generate a pinout &amp; harness sheet.</p>';
  }
  return `<div class="btns" style="margin-top:0;margin-bottom:10px"><button class="btn sm primary" id="harn-exp-html">Export printable harness sheet (HTML)</button></div>
    ${connectors.length ? `<h4 style="margin:6px 0">Connector pinouts</h4><div class="harn-cards">${connectors.map(c => `<div class="harn-card">
      <div class="harn-ch"><b>${esc(c.name)}</b>${c.part ? `<span>${esc(c.part)}</span>` : ''}</div>
      ${c.pins.length ? `<table class="sum"><tr><th>Pin</th><th>Signal</th><th>Destination</th></tr>${c.pins.map(p => `<tr><td><code>${esc(p.pin)}</code></td><td><b>${esc(p.signal)}</b></td><td>${esc(p.to)}</td></tr>`).join('')}</table>` : '<p class="hint-sm" style="margin:4px 0">No mapped wires yet.</p>'}
    </div>`).join('')}</div>` : ''}
    ${wires.length ? `<h4 style="margin:14px 0 6px">Cable &amp; wire schedule (${wires.length})</h4>
      <table class="sum"><tr><th>Bundle</th><th>From</th><th>Signal</th><th>To</th><th>Cable / Gauge / Length</th><th>Connector</th></tr>
      ${wires.map(w => `<tr><td>${esc(w.bundle)}</td><td>${esc(w.fromBox)}${w.fromPin ? ` · <code>${esc(w.fromPin)}</code>` : ''}</td><td><b>${esc(w.signal)}</b></td><td>${esc(w.toBox)}${w.toPin ? ` · <code>${esc(w.toPin)}</code>` : ''}</td><td>${esc([w.cable, w.gauge, w.length, w.shield ? 'Shielded' : ''].filter(Boolean).join(' · ') || '—')}</td><td>${esc(w.connector || '—')}</td></tr>`).join('')}</table>` : ''}`;
}

function exportHarnessSheetHTML() {
  const body = harnessHTML().replace(/<div class="btns"[\s\S]*?<\/div>/, '');
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(doc.title)} — Connector & Harness Sheet</title><style>
    body{font:13.5px system-ui,sans-serif;margin:28px;color:#0f172a}h1{margin:0 0 16px;font-size:20px}
    .harn-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:14px;margin-bottom:20px}
    .harn-card{border:1px solid #cbd5e1;border-radius:8px;padding:10px}.harn-ch{display:flex;justify-content:space-between;margin-bottom:6px}
    table{width:100%;border-collapse:collapse;font-size:12.5px}th,td{border:1px solid #e2e8f0;padding:5px 8px;text-align:left}th{background:#f8fafc}
    code{font-family:monospace;background:#f1f5f9;padding:1px 4px;border-radius:4px}
  </style></head><body><h1>${esc(doc.title)} — Connector Pinouts &amp; Cable Harness Sheet</h1>${body}</body></html>`;
  download(fileBase() + '-harness.html', html, 'text/html');
  toast('Printable harness sheet downloaded');
}

/* Import a connector/harness preset JSON (ready for design suite cable builder integration). */
function importCableHarnessJSON(data) {
  const obj = typeof data === 'string' ? JSON.parse(data) : data;
  if (!obj || typeof obj !== 'object') throw new Error('Invalid harness JSON');
  mutate(() => {
    const created = new Map();
    for (const c of obj.connectors || []) {
      const n = {
        id: uid('n'), name: c.name || c.designator || 'Connector', shape: 'connector', color: 'teal',
        x: 120 + created.size * 240, y: 140, w: 150, h: 72,
        props: [...(c.partNumber ? [['Part', c.partNumber]] : []), ...(c.pins?.length ? [['Pins', String(c.pins.length)]] : [])],
        ports: [],
      };
      doc.nodes.push(n);
      created.set(c.id || c.name, n);
    }
    for (const h of obj.harnesses || []) {
      const a = created.get(h.from), b = created.get(h.to);
      if (!a || !b) continue;
      const t = { id: uid('t'), src: null, name: h.name || 'Harness', cat: 'Signals', color: 'teal', style: 'solid', arrow: 'none', signals: [], note: '' };
      const sigPins = {};
      for (const w of h.wires || []) {
        const sid = uid('s');
        t.signals.push({ id: sid, name: w.signal || w.color || `Pin ${w.fromPin}`, detail: w.color || '' });
        sigPins[sid] = { from: String(w.fromPin || ''), to: String(w.toPin || '') };
      }
      doc.tags.push(t);
      doc.edges.push({
        id: uid('e'), from: a.id, to: b.id, tag: t.id, style: 'solid', arrow: 'none', label: h.length || '',
        sigPins, phys: { cable: h.cable || '', length: h.length || '', gauge: h.gauge || '', connector: h.connector || '', shield: !!h.shield },
      });
    }
  });
  forceFull = true; render();
}

/* ---------- MCU Firmware Resource Dialog (per-node or diagram) ---------- */
function openFirmwareDialog(nodeId) {
  const n = byId(nodeId); if (!n) return;
  const fw = n.firmware || { flashTotal: 524288, ramTotal: 131072, bootloader: 32768, slot0: 229376, slot1: 229376, nvs: 32768, imageFlash: 148000, imageRam: 42000, modules: [] };
  const dlg = $('#dlg'), body = $('#dlg-body');
  $('#dlg-title').textContent = `MCU Firmware Resources · ${n.name}`;
  dlg.className = 'wide';
  const draw = () => {
    body.innerHTML = `${firmwareViewHTML(fw, esc)}
      <div class="row" style="margin-top:14px">
        <label class="fld" style="margin:0"><span>Total Flash (B)</span><input type="number" id="fw-ft" value="${fw.flashTotal}"></label>
        <label class="fld" style="margin:0"><span>Bootloader (B)</span><input type="number" id="fw-bl" value="${fw.bootloader}"></label>
        <label class="fld" style="margin:0"><span>Slot 0 (B)</span><input type="number" id="fw-s0" value="${fw.slot0}"></label>
        <label class="fld" style="margin:0"><span>Slot 1 (B)</span><input type="number" id="fw-s1" value="${fw.slot1}"></label>
        <label class="fld" style="margin:0"><span>NVS (B)</span><input type="number" id="fw-nvs" value="${fw.nvs}"></label>
      </div>
      <div class="row" style="margin-top:8px">
        <label class="fld" style="margin:0"><span>Total RAM (B)</span><input type="number" id="fw-rt" value="${fw.ramTotal}"></label>
        <label class="fld" style="margin:0"><span>Image Flash (B)</span><input type="number" id="fw-if" value="${fw.imageFlash}"></label>
        <label class="fld" style="margin:0"><span>Image RAM (B)</span><input type="number" id="fw-ir" value="${fw.imageRam}"></label>
      </div>
      <div class="btns" style="margin-top:10px">
        <button class="btn sm primary" id="fw-save">Save to box</button>
        <button class="btn sm" id="fw-import-btn">Import .map / rom_report.json / bloaty CSV…</button>
        <button class="btn sm" id="fw-base-btn">Set current as baseline for growth diff</button>
        <input type="file" id="fw-file" accept=".map,.json,.csv,.tsv,.txt" hidden>
      </div>`;
    $('#fw-save').onclick = () => {
      fw.flashTotal = +$('#fw-ft').value || 524288;
      fw.bootloader = +$('#fw-bl').value || 0;
      fw.slot0 = +$('#fw-s0').value || 0;
      fw.slot1 = +$('#fw-s1').value || 0;
      fw.nvs = +$('#fw-nvs').value || 0;
      fw.ramTotal = +$('#fw-rt').value || 131072;
      fw.imageFlash = +$('#fw-if').value || 0;
      fw.imageRam = +$('#fw-ir').value || 0;
      mutate(() => { n.firmware = JSON.parse(JSON.stringify(fw)); });
      toast('Firmware resource map saved');
      draw();
    };
    $('#fw-base-btn').onclick = () => {
      fw.baseline = { totalFlash: fw.imageFlash, totalRam: fw.imageRam, modules: JSON.parse(JSON.stringify(fw.modules || [])) };
      toast('Baseline saved — import a newer build to see growth deltas');
      draw();
    };
    $('#fw-import-btn').onclick = () => $('#fw-file').click();
    $('#fw-file').onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const parsed = parseFirmwareMap(await f.text());
        if (parsed.totalFlash) fw.imageFlash = parsed.totalFlash;
        if (parsed.totalRam) fw.imageRam = parsed.totalRam;
        fw.modules = parsed.modules;
        mutate(() => { n.firmware = JSON.parse(JSON.stringify(fw)); });
        toast(`Imported ${parsed.modules.length} modules (${fmtBytes(parsed.totalFlash)} flash)`);
        draw();
      } catch (err) { toast('Could not parse firmware report: ' + err.message); }
    };
  };
  draw();
  if (!dlg.open) dlg.showModal();
}
