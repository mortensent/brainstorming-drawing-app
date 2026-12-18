/* ------------------------------------------------------------------ pictures
   Add one with the toolbar, by pasting, or by dropping a file on the slide. It is scaled down to
   1600 px on its longest side and kept in the deck, so exported files carry it. */
const imgById = (s, id) => (s.c.images || []).find(x => x.id === id);
function readImageFile(f) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(f), im = new Image();
    im.onload = () => { const k = Math.min(1, 1600 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
      const g = c.getContext('2d'); g.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      /* keep transparency if the picture has any; otherwise a JPEG is far smaller */
      const d = g.getImageData(0, 0, c.width, c.height).data; let alpha = false; for (let i = 3; i < d.length; i += 16) if (d[i] < 250) { alpha = true; break; }
      res({ src: alpha ? webpOrPng(c) : c.toDataURL('image/jpeg', .86), w: c.width, h: c.height }); };
    im.onerror = () => { URL.revokeObjectURL(url); rej(new Error('not an image')); };
    im.src = url;
  });
}
const webpOrPng = c => { const w = c.toDataURL('image/webp', .9); return w.startsWith('data:image/webp') ? w : c.toDataURL('image/png'); };
async function addImageFile(f, at) {
  const s = S(st.sel); if (!s || !f) return;
  let r; try { r = await readImageFile(f); } catch (_) { toast('That file could not be read as a picture'); return; }
  const k = Math.min(1, 900 / r.w, 560 / r.h), w = Math.round(r.w * k), h = Math.round(r.h * k);
  const im = { id: uid('i'), src: r.src, x: Math.round(clamp((at?.x ?? W / 2) - w / 2, 0, W - w)), y: Math.round(clamp((at?.y ?? H / 2 + 60) - h / 2, 0, H - h)), w, h, tint: 'none', z: 'front' };
  mutate(() => { s.c.images = [...(s.c.images || []), im]; st.edSel = 'i:' + im.id; });
  toast(`Picture added (${Math.round(r.src.length / 1024)} KB). Double-click it to remove its background`);
}
function pickImage(replaceId) {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
  inp.onchange = async () => { const f = inp.files[0]; if (!f) return; if (!replaceId) return addImageFile(f);
    const s = S(st.sel), im = imgById(s, replaceId); let r; try { r = await readImageFile(f); } catch (_) { toast('That file could not be read as a picture'); return; }
    mutate(() => { im.src = r.src; delete im.orig; im.h = Math.round(im.w * r.h / r.w); }); };
  inp.click();
}
$('#scene').addEventListener('dragover', e => { if ([...(e.dataTransfer?.items || [])].some(i => i.kind === 'file')) { e.preventDefault(); } });
$('#scene').addEventListener('drop', e => { const f = [...(e.dataTransfer?.files || [])].find(x => x.type.startsWith('image/')); if (!f || VIEWER) return; e.preventDefault(); const r = $('#edbox')?.getBoundingClientRect(); addImageFile(f, r ? edPoint(e) : null); });

/* ---- removing a picture's background
   From the edges: the colour found most along the border, and anything like it that touches the
   border, becomes transparent (so a white logo on white keeps its inside). Everywhere: that colour
   goes wherever it is. Click the picture to choose the colour, or to clear another spot. Edges are
   softened and the old colour is taken out of them, so there is no fringe on a dark theme. */
const IT = { s: null, im: null, src: null, data: null, w: 0, h: 0, seeds: [], mode: 'edges', tol: 34, soft: 8, trim: true, bg: 'checks', out: null };
function cdist(d, i, c) { const r = d[i] - c[0], g = d[i + 1] - c[1], b = d[i + 2] - c[2]; return Math.sqrt((2 * r * r + 4 * g * g + 3 * b * b) / 9); }
function borderColour(d, w, h) {
  const m = new Map(); const add = i => { const k = (d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | (d[i + 2] >> 4); const e = m.get(k) || [0, 0, 0, 0]; e[0] += d[i]; e[1] += d[i + 1]; e[2] += d[i + 2]; e[3]++; m.set(k, e); };
  for (let x = 0; x < w; x++) { add(x * 4); add(((h - 1) * w + x) * 4); } for (let y = 0; y < h; y++) { add(y * w * 4); add((y * w + w - 1) * 4); }
  const [r, g, b, n] = [...m.values()].sort((a, b) => b[3] - a[3])[0]; return [r / n, g / n, b / n];
}
function openImageTool(s, im) {
  const src = im.orig || im.src, pic = new Image();
  pic.onload = () => {
    const c = document.createElement('canvas'); c.width = pic.naturalWidth; c.height = pic.naturalHeight; const g = c.getContext('2d'); g.drawImage(pic, 0, 0);
    Object.assign(IT, { s, im, src, w: c.width, h: c.height, data: g.getImageData(0, 0, c.width, c.height).data, seeds: [], out: null });
    IT.seeds = [{ c: borderColour(IT.data, IT.w, IT.h), border: true }];
    const el = $('#imgtool');
    el.innerHTML = `<div class="mbox"><h3>Remove the background</h3><div class="itwrap ${IT.bg}"><canvas id="itc"></canvas></div>
      <div class="ctl"><div class="fld" style="margin:0"><span>Take away</span>${segH('it-mode', IT.mode, [['edges', 'From the edges'], ['all', 'That colour everywhere']])}</div>
      <label>How close a colour counts <input type="range" id="it-tol" min="2" max="140" value="${IT.tol}"></label>
      <label>Soft edge <input type="range" id="it-soft" min="0" max="30" value="${IT.soft}"></label>
      <label class="chk" style="flex-direction:row;font-weight:500"><input type="checkbox" id="it-trim"${IT.trim ? ' checked' : ''}> Trim the empty space around it</label>
      <div class="fld" style="margin:0"><span>Check it against</span>${segH('it-bg', IT.bg, [['checks', 'Checks'], ['dark', 'Dark'], ['light', 'Light'], ['accent', 'Colour']])}</div>
      <p class="hint" style="margin:0">Click the picture to choose the colour to take away, or click another spot that should go too. <span id="it-n"></span></p>
      <div class="row"><button class="btn sm" data-act="it-reset">Start again</button><button class="btn sm" data-act="it-undo">Undo last click</button></div>
      <div class="row" style="margin-top:auto"><button class="btn sm" data-act="it-cancel">Cancel</button><button class="btn sm primary" data-act="it-apply">Use it</button>${im.orig ? '<button class="btn sm danger" data-act="it-restore">Back to the original</button>' : ''}</div></div></div>`;
    el.classList.add('on'); itRender();
    $('#itc').addEventListener('click', e => { const r = e.target.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * IT.w), y = Math.floor((e.clientY - r.top) / r.height * IT.h), i = (y * IT.w + x) * 4;
      if (IT.seeds.length === 1 && IT.seeds[0].border && !IT.clicked) IT.seeds = []; IT.clicked = true;
      IT.seeds.push({ c: [IT.data[i], IT.data[i + 1], IT.data[i + 2]], x, y }); itRender(); });
    $('#it-tol').addEventListener('input', e => { IT.tol = +e.target.value; itRender(); });
    $('#it-soft').addEventListener('input', e => { IT.soft = +e.target.value; itRender(); });
    $('#it-trim').addEventListener('change', e => { IT.trim = e.target.checked; itRender(); });
  };
  pic.src = src;
}
let itRaf = 0;
function itRender() { cancelAnimationFrame(itRaf); itRaf = requestAnimationFrame(itCompute); }
function itCompute() {
  const { w, h, data: d, seeds, tol, soft, mode } = IT, n = w * h, gone = new Uint8Array(n), ref = new Int16Array(n).fill(-1);
  if (mode === 'all') { for (let p = 0; p < n; p++) for (let k = 0; k < seeds.length; k++) if (cdist(d, p * 4, seeds[k].c) <= tol) { gone[p] = 1; ref[p] = k; break; } }
  else {
    const q = new Int32Array(n); let qh = 0, qt = 0;
    const push = (p, k) => { if (gone[p] || cdist(d, p * 4, seeds[k].c) > tol) return; gone[p] = 1; ref[p] = k; q[qt++] = p; };
    seeds.forEach((sd, k) => { if (sd.border) { for (let x = 0; x < w; x++) { push(x, k); push((h - 1) * w + x, k); } for (let y = 0; y < h; y++) { push(y * w, k); push(y * w + w - 1, k); } } else push(sd.y * w + sd.x, k); });
    while (qh < qt) { const p = q[qh++], k = ref[p], x = p % w; if (x > 0) push(p - 1, k); if (x < w - 1) push(p + 1, k); if (p >= w) push(p - w, k); if (p < n - w) push(p + w, k); }
  }
  const out = new Uint8ClampedArray(d), range = Math.max(1, soft * 3);
  for (let p = 0; p < n; p++) {
    if (gone[p]) { out[p * 4 + 3] = 0; continue; }
    if (!soft) continue;
    /* a kept pixel next to a removed one: partly transparent if its colour is near the removed one, with that colour taken out */
    const x = p % w; let k = -1;
    if (x > 0 && gone[p - 1]) k = ref[p - 1]; else if (x < w - 1 && gone[p + 1]) k = ref[p + 1]; else if (p >= w && gone[p - w]) k = ref[p - w]; else if (p < n - w && gone[p + w]) k = ref[p + w];
    if (k < 0) continue;
    const c = seeds[k].c, a = clamp((cdist(d, p * 4, c) - tol) / range, .08, 1); if (a >= 1) continue;
    for (let j = 0; j < 3; j++) out[p * 4 + j] = clamp((d[p * 4 + j] - (1 - a) * c[j]) / a, 0, 255);
    out[p * 4 + 3] = Math.round(d[p * 4 + 3] * a);
  }
  let x0 = 0, y0 = 0, x1 = w - 1, y1 = h - 1;
  if (IT.trim) { x0 = w; y0 = h; x1 = -1; y1 = -1; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (out[(y * w + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } if (x1 < x0) { x0 = y0 = 0; x1 = w - 1; y1 = h - 1; } }
  const full = document.createElement('canvas'); full.width = w; full.height = h; full.getContext('2d').putImageData(new ImageData(out, w, h), 0, 0);
  const cv = $('#itc'); if (!cv) return; cv.width = x1 - x0 + 1; cv.height = y1 - y0 + 1; cv.getContext('2d').drawImage(full, x0, y0, cv.width, cv.height, 0, 0, cv.width, cv.height);
  IT.out = { canvas: cv, x0, y0, cw: cv.width, ch: cv.height };
  let cleared = 0; for (let p = 0; p < n; p++) cleared += gone[p]; $('#it-n').textContent = `${Math.round(cleared / n * 100)}% taken away.`;
}
function imgRestore(im) {
  if (!im?.orig) return; const pic = new Image();
  pic.onload = () => { mutate(() => { im.src = im.orig; delete im.orig; im.h = Math.round(im.w * pic.naturalHeight / pic.naturalWidth); }); $('#imgtool').classList.remove('on'); toast('Back to the original picture'); };
  pic.src = im.orig;
}
function itApply() {
  const { s, im, out, w, h } = IT; if (!out) return;
  const src = webpOrPng(out.canvas);
  mutate(() => { if (!im.orig) im.orig = im.src; const kx = im.w / w, ky = im.h / h; im.x = Math.round(im.x + out.x0 * kx); im.y = Math.round(im.y + out.y0 * ky); im.w = Math.round(out.cw * kx); im.h = Math.round(out.ch * ky); im.src = src; });
  $('#imgtool').classList.remove('on'); toast(`Background removed (${Math.round(src.length / 1024)} KB)`);
}
$('#imgtool').addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (e.target.id === 'imgtool') { $('#imgtool').classList.remove('on'); return; } if (!b) return;
  const v = b.dataset.v;
  switch (b.dataset.act) {
    case 'it-mode': IT.mode = v; $$('#imgtool [data-act="it-mode"]').forEach(x => x.classList.toggle('on', x.dataset.v === v)); itRender(); break;
    case 'it-bg': IT.bg = v; $('#imgtool .itwrap').className = 'itwrap ' + v; $$('#imgtool [data-act="it-bg"]').forEach(x => x.classList.toggle('on', x.dataset.v === v)); break;
    case 'it-reset': IT.seeds = [{ c: borderColour(IT.data, IT.w, IT.h), border: true }]; IT.clicked = false; itRender(); break;
    case 'it-undo': if (IT.seeds.length > 1) IT.seeds.pop(); itRender(); break;
    case 'it-cancel': $('#imgtool').classList.remove('on'); break;
    case 'it-apply': itApply(); break;
    case 'it-restore': imgRestore(IT.im); break;
  }
});

