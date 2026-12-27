/* ================================================================== export: PNG, PDF, SVG, print */
const EXPORT_VARS = () => [...COLORS.map(c => '--c-' + c), '--canvas', '--surface', '--ink', '--ink2', '--muted', '--faint', '--panel', '--line', '--line2', '--accent', '--accent-ink', '--field',
  '--st-todo', '--st-doing', '--st-done', '--st-blocked', '--node-shadow'];
/* Draws without a selection and at normal name sizes while `take` copies the result. */
function asExport(take) {
  const sel = view.sel; view.sel = new Set(); exporting = true; renderCanvas();
  try { return take(); } finally { view.sel = sel; exporting = false; renderCanvas(); }
}
function buildExport(o) {
  /* Draw the canvas without selection or editing aids, read the theme the export asks for, and
     wrap the drawing with a title block and a legend. */
  const savedSel = view.sel, holder = document.createElementNS('http://www.w3.org/2000/svg', 'g'); holder.innerHTML = asExport(() => layer.innerHTML);
  if (o.area !== 'selection' || !savedSel.size) holder.append($('#diagram-ink').cloneNode(true));
  holder.querySelectorAll('.handle,.rz,.rz-hit,.selbox,.selc,.cbtn-g,.hit,.wp,.wpadd,.segh,.jhit,.zone,.busplus,.busend,.zdraft,.temp,.dropbox,.guide,.guide-t' + (o.flags ? '' : ',.flag')).forEach(x => x.remove());
  const root = document.documentElement, prev = root.dataset.theme;
  if (o.theme !== 'current') root.dataset.theme = o.theme;
  const cs = getComputedStyle(root), vars = EXPORT_VARS().map(v => `${v}:${cs.getPropertyValue(v).trim()}`).join(';');
  const canvasColor = cs.getPropertyValue('--canvas').trim();
  if (o.theme !== 'current') { if (prev) root.dataset.theme = prev; else delete root.dataset.theme; }
  let B;
  const sel = [...view.sel].map(byId).filter(Boolean);
  if (o.area === 'view') { const r = stageRect(), a = toWorld(r.left, r.top), b = toWorld(r.right, r.bottom); B = { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y }; }
  else {
    const ns = (o.area === 'selection' && sel.length ? sel.flatMap(n => [n, ...descendants(n.id)]) : doc.nodes).filter(n => !isHidden(n)).map(box);
    if (o.area !== 'selection' || !sel.length) ns.push(...diagramInkBoxes());
    const pts = o.area === 'selection' && sel.length ? [] : [...lastRoutes.values()].flatMap(it => it.result?.paths?.flatMap(p => p.pts) || []);
    const xs = [...ns.flatMap(b => [b.x, b.x + b.w]), ...pts.map(p => p.x)], ys = [...ns.flatMap(b => [b.y, b.y + b.h]), ...pts.map(p => p.y)];
    if (!xs.length) { xs.push(0, 400); ys.push(0, 300); }
    B = { x: Math.min(...xs) - 36, y: Math.min(...ys) - 36, w: Math.max(...xs) - Math.min(...xs) + 72, h: Math.max(...ys) - Math.min(...ys) + 72 };
  }
  const head = o.title ? (doc.desc ? 74 : 54) : 0;
  const used = [...new Map(doc.edges.filter(e => e.tag && visibleConnection(e)).map(e => [e.tag, tagOf(e)])).values()].filter(Boolean);
  const perRow = Math.max(1, Math.floor(B.w / 170)), legH = o.legend && used.length ? 34 + Math.ceil(used.length / perRow) * 22 : 0;
  const W = Math.max(B.w, 360), H = B.h + head + legH;
  const css = [...document.styleSheets].flatMap(s => { try { return [...s.cssRules].map(r => r.cssText); } catch (_) { return []; } })
    .filter(t => /^(\.node|\.edge|\.pill|\.slash|\.elabel|\.siglbl|\.endlbl|\.f-|\.s-|\.t-|\.p[fst]-|\.st-|\.agg|\.container|\.icon|\.jdot|\.teedot|\.cap|\.flag|\.portline|\.pbar)/.test(t)).join('\n');
  const font = '"Inter","Segoe UI",Roboto,Helvetica,Arial,sans-serif', mono = '"JetBrains Mono",Menlo,Consolas,monospace';
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${r1(W)} ${r1(H)}" width="${r1(W)}" height="${r1(H)}">`;
  s += `<style>svg{${vars};--font:${font};--mono:${mono};font-family:${font}}${css}
    .xt{font:700 18px ${font};fill:var(--ink)}.xs{font:500 11.5px ${font};fill:var(--muted)}.xl{font:600 11px ${font};fill:var(--ink)}</style>`;
  s += `<defs>${$('#defs').innerHTML}</defs>`;
  if (!o.transparent) s += `<rect width="100%" height="100%" fill="${canvasColor}"/>`;
  if (o.title) { s += `<text x="24" y="34" class="xt">${esc(doc.title)}</text>`; s += `<text x="24" y="${doc.desc ? 54 : 50}" class="xs">${esc(doc.desc ? doc.desc.slice(0, 160) : '')}</text>`;
    s += `<text x="${r1(W - 24)}" y="34" text-anchor="end" class="xs">${esc(new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }))}</text>`;
    s += `<line x1="24" x2="${r1(W - 24)}" y1="${head - 8}" y2="${head - 8}" stroke="var(--line2)"/>`; }
  s += `<g transform="translate(${r1((W - B.w) / 2 - B.x)},${r1(head - B.y)})">${holder.innerHTML}</g>`;
  if (legH) { const y0 = head + B.h + 10; s += `<text x="24" y="${y0 + 8}" class="xs">LEGEND</text>`;
    used.forEach((t, i) => { const x = 24 + (i % perRow) * 170, y = y0 + 26 + Math.floor(i / perRow) * 22;
      s += `<line x1="${x}" y1="${y - 4}" x2="${x + 22}" y2="${y - 4}" stroke="var(--c-${t.color})" stroke-width="3" stroke-dasharray="${t.style === 'dashed' ? '6 4' : t.style === 'dotted' ? '1 4' : ''}" stroke-linecap="round"/><text x="${x + 30}" y="${y}" class="xl">${esc(t.name)}</text>`; }); }
  return { bounds:B, svg: s + '</svg>', w: W, h: H, bg: o.transparent ? null : canvasColor };
}
async function svgToCanvas(x, scale) {
  const img = new Image(), url = URL.createObjectURL(new Blob([x.svg], { type: 'image/svg+xml' }));
  await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('Could not draw the image')); img.src = url; });
  const c = document.createElement('canvas'); c.width = Math.round(x.w * scale); c.height = Math.round(x.h * scale);
  const g = c.getContext('2d'); if (x.bg) { g.fillStyle = x.bg; g.fillRect(0, 0, c.width, c.height); }
  g.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
  return c;
}
/* A PDF with the drawing as one high-resolution image, sized to the page asked for. */
function jpegPdf(jpeg, pxW, pxH, page) {
  const sizes = { a4: [841.89, 595.28], a3: [1190.55, 841.89], letter: [792, 612] };
  let pw, ph, iw, ih, ix, iy;
  if (page === 'fit') { pw = pxW * .75; ph = pxH * .75; iw = pw; ih = ph; ix = 0; iy = 0; }
  else { let [a, b] = sizes[page] || sizes.a4; if (pxH > pxW) [a, b] = [b, a]; pw = a; ph = b; const m = 28, k = Math.min((pw - 2 * m) / pxW, (ph - 2 * m) / pxH); iw = pxW * k; ih = pxH * k; ix = (pw - iw) / 2; iy = (ph - ih) / 2; }
  const enc = new TextEncoder(), parts = [], offs = []; let len = 0;
  const put = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
  const obj = (n, body) => { offs[n] = len; put(`${n} 0 obj\n`); body(); put('\nendobj\n'); };
  put('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  obj(1, () => put('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => put('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'));
  obj(3, () => put(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw.toFixed(2)} ${ph.toFixed(2)}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`));
  obj(4, () => { put(`<< /Type /XObject /Subtype /Image /Width ${pxW} /Height ${pxH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`); put(jpeg); put('\nendstream'); });
  const content = `q ${iw.toFixed(2)} 0 0 ${ih.toFixed(2)} ${ix.toFixed(2)} ${iy.toFixed(2)} cm /Im0 Do Q`;
  obj(5, () => put(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
  const xref = len;
  put(`xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map(n => String(offs[n]).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}
const exportOpts = { format: 'png', area: 'all', theme: 'light', title: true, legend: true, flags: false, scale: 2, transparent: false, page: 'a4' };
function openExport() {
  const o = exportOpts, hasSel = [...view.sel].some(byId);
  const opt = (k, v, l) => `<button data-xo="${k}" data-v="${v}" class="${String(o[k]) === String(v) ? 'on' : ''}">${l}</button>`;
  $('#dlg-title').textContent = 'Export';
  $('#dlg-body').innerHTML = `<div class="xgrid"><div>
    <div class="fld" style="margin-top:0"><span>Format</span><div class="seg">${opt('format', 'png', 'PNG')}${opt('format', 'pdf', 'PDF')}${opt('format', 'svg', 'SVG')}${opt('format', 'html', 'Interactive')}</div></div>
    ${o.format === 'html' ? `<p class="hint-sm">A single HTML file anyone can open: pan, zoom, hover for details and click the names on lines for signals. It can't be edited.</p>` : `
    <div class="fld"><span>Area</span><div class="seg">${opt('area', 'all', 'Whole diagram')}${hasSel ? opt('area', 'selection', 'Selection') : ''}${opt('area', 'view', 'Visible area')}</div></div>
    <div class="fld"><span>Colours</span><div class="seg">${opt('theme', 'light', 'Light')}${opt('theme', 'dark', 'Dark')}${opt('theme', 'current', 'As shown')}</div></div>
    ${o.format === 'png' ? `<div class="fld"><span>Resolution</span><div class="seg">${opt('scale', 1, '1×')}${opt('scale', 2, '2×')}${opt('scale', 3, '3×')}${opt('scale', 4, '4×')}</div></div>` : ''}
    ${o.format === 'pdf' ? `<div class="fld"><span>Page</span><div class="seg">${opt('page', 'a4', 'A4')}${opt('page', 'a3', 'A3')}${opt('page', 'letter', 'Letter')}${opt('page', 'fit', 'Fit drawing')}</div></div>` : ''}
    <label class="chk"><input type="checkbox" data-xc="title"${o.title ? ' checked' : ''}> Title, description and date</label>
    <label class="chk"><input type="checkbox" data-xc="legend"${o.legend ? ' checked' : ''}> Legend of connection types</label>
    <label class="chk"><input type="checkbox" data-xc="flags"${o.flags ? ' checked' : ''}> Check flags (! on problems)</label>
    ${o.format === 'png' ? `<label class="chk"><input type="checkbox" data-xc="transparent"${o.transparent ? ' checked' : ''}> Transparent background</label>` : ''}
    <p class="hint-sm">Signals show as they are on screen: turn on <b>Signals</b> first to export every conductor.</p>`}
    <div class="btns"><button class="btn primary" data-dlg-act="export-go">Download</button>${o.format === 'pdf' ? '<button class="btn" data-dlg-act="export-print" title="Opens the print dialog: choose Save as PDF for a vector PDF">Print… (vector)</button>' : ''}</div>
    </div><div class="xprev" id="xprev"></div></div>`;
  $('#dlg').className = 'wide'; if (!$('#dlg').open) $('#dlg').showModal();
  if (o.format !== 'html') { const x = buildExport(o); $('#xprev').innerHTML = `<img alt="Preview" src="${URL.createObjectURL(new Blob([x.svg], { type: 'image/svg+xml' }))}"><div class="hint-sm">${Math.round(x.w)} × ${Math.round(x.h)}${o.format === 'png' ? ` → ${Math.round(x.w * o.scale)} × ${Math.round(x.h * o.scale)} px` : ''}</div>`; }
}
async function runExport(print) {
  const o = exportOpts;
  if (o.format === 'html') { exportHTML('view'); return; }
  const x = buildExport(o);
  try {
    if (o.format === 'svg') downloadBlob(fileBase() + '.svg', new Blob([x.svg], { type: 'image/svg+xml' }));
    else if (o.format === 'png') { const c = await svgToCanvas(x, o.scale); c.toBlob(b => downloadBlob(fileBase() + '.png', b), 'image/png'); }
    else if (print) {
      const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
      const land = x.w >= x.h;
      f.srcdoc = `<!DOCTYPE html><html><head><title>${esc(doc.title)}</title><style>@page{size:${o.page === 'fit' ? 'auto' : o.page.toUpperCase()} ${land ? 'landscape' : 'portrait'};margin:10mm}html,body{margin:0}svg{width:100%;height:auto;max-height:100vh;display:block}</style></head><body>${x.svg}</body></html>`;
      document.body.appendChild(f);
      f.onload = () => { setTimeout(() => { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 2000); }, 200); };
    } else {
      const c = await svgToCanvas({ ...x, bg: x.bg || '#ffffff' }, 3);
      const jpeg = new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/jpeg', .92))).arrayBuffer());
      downloadBlob(fileBase() + '.pdf', jpegPdf(jpeg, c.width, c.height, o.page));
    }
    if (!print) toast(`${o.format.toUpperCase()} downloaded`);
  } catch (err) { toast('Export failed: ' + err.message); }
}
document.addEventListener('click', e => {
  const xo = e.target.closest('[data-xo]'); if (xo) { const k = xo.dataset.xo, v = xo.dataset.v; exportOpts[k] = k === 'scale' ? +v : v; openExport(); return; }
  const a = e.target.closest('[data-dlg-act]'); if (!a) return;
  const act = a.dataset.dlgAct;
  if (act === 'export-go') runExport(false);
  else if (act === 'export-print') runExport(true);
  else if (act === 'show') { $('#dlg').close(); focusOn(a.dataset.id); }
  else if (act === 'accept') { toggleAccept(a.dataset.host, a.dataset.key); openChecks(); }
  else if (act === 'sum-tab') { summaryTab = a.dataset.v; openSummary(); }
});
document.addEventListener('change', e => { const xc = e.target.closest('[data-xc]'); if (xc) { exportOpts[xc.dataset.xc] = xc.checked; openExport(); } });

