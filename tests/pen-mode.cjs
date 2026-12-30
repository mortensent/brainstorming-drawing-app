// Pen mode in the diagram editor, handwritten review notes and presentation ink.
// Pen events are synthesised the way Chromium and the Android side-button route deliver them.
const {cmd,pin,tab}=require('./shell.cjs');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
  try {
    const page = await browser.newPage({ hasTouch: true, isMobile: true, viewport: { width: 1280, height: 800 } });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== 'https://localhost') return route.abort();
      return route.fulfill({ path: 'app' + url.pathname }).catch(()=>route.fulfill({status:404,body:''}));
    });
    await page.addInitScript(() => {
      window.Capacitor = { isNativePlatform: () => true, Plugins: {
        NotesPen: { setEnabled: async ({ enabled, mode }) => { window.nativePenMode = enabled ? mode || 'notes' : 'off'; } } } };
      window.stroke = (pts, { buttons = 1, type = 'pen', id = 11, target } = {}) => {
        const canvas = target || document.querySelector('#canvas');
        const ev = (kind, [x, y], b) => new PointerEvent('pointer' + kind, { pointerType: type, pointerId: id, clientX: x, clientY: y,
          buttons: b, button: kind === 'move' ? -1 : buttons & 2 ? 2 : 0, pressure: .5, bubbles: true, cancelable: true });
        (target || document.elementFromPoint(...pts[0])).dispatchEvent(ev('down', pts[0], buttons));
        for (const p of pts.slice(1)) canvas.dispatchEvent(ev('move', p, buttons));
        canvas.dispatchEvent(ev('up', pts.at(-1), 0));
      };
      window.box = id => { const r = document.querySelector(`[data-node="${id}"]`).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; };
      window.line = (a, b, n = 16, wob = 2) => Array.from({ length: n + 1 }, (_, i) => [a[0] + (b[0] - a[0]) * i / n + Math.sin(i * 1.7) * wob, a[1] + (b[1] - a[1]) * i / n + Math.cos(i * 2.3) * wob]);
    });
    await page.goto('https://localhost/index.html');
    await page.waitForSelector('[data-node]');
    const fresh = (edges = []) => page.evaluate(edges => {
      Linkboard.load({ id: 'pen', nodes: [
        { id: 'a', name: 'MCU', x: 0, y: 0, w: 150, h: 60 }, { id: 'b', name: 'GPS', x: 400, y: 0, w: 150, h: 60 }
      ], edges, tags: [] });
    }, edges);
    const doc = () => page.evaluate(() => Linkboard.doc);
    const selected = () => page.evaluate(() => [...document.querySelectorAll('[data-node].sel')].map(n => n.dataset.node).sort());
    const menuOpen = () => page.evaluate(() => getComputedStyle(document.querySelector('#menu')).display !== 'none' ? document.querySelector('#menu').textContent : '');
    const closeMenu = () => page.keyboard.press('Escape');

    // The first pen contact turns pen mode on and hands side-button contacts to the editor.
    await fresh();
    assert.equal(await page.getAttribute('[data-cmd=menu-pen]', 'aria-pressed'), 'false');
    await page.evaluate(() => { const a = box('a'); stroke([[a.cx, a.y + a.h + 120]]); });
    assert.equal(await page.getAttribute('[data-cmd=menu-pen]', 'aria-pressed'), 'true');
    await page.waitForFunction(() => window.nativePenMode === 'editor');

    // A wobbly line from box to box wires them, undirected. An in-stroke head sets direction.
    await page.evaluate(() => { const a = box('a'), b = box('b'); stroke(line([a.x + a.w + 6, a.cy], [b.x - 8, b.cy])); });
    let d = await doc();
    assert.equal(d.edges.length, 1);
    assert.deepEqual([d.edges[0].from, d.edges[0].to, d.edges[0].arrow], ['a', 'b', 'none']);
    // A line can start inside an unselected box: it wires instead of dragging the box.
    await fresh();
    await page.evaluate(() => { const a = box('a'), b = box('b'); stroke(line([a.cx, a.cy], [b.cx - 20, b.cy])); });
    d = await doc();
    assert.equal(d.edges.length, 1, 'wire from inside a box');
    assert.deepEqual([d.edges[0].from, d.edges[0].to, d.nodes[0].x], ['a', 'b', 0]);
    // Selected boxes still drag with the pen.
    await page.evaluate(() => { const a = box('a'); stroke([[a.cx, a.cy]]); });
    assert.deepEqual(await selected(), ['a']);
    await page.evaluate(() => { const a = box('a'); stroke(line([a.cx, a.cy], [a.cx, a.cy + 120], 8, 0)); });
    d = await doc();
    assert.ok(d.nodes[0].y > 60, 'selected box moved');
    assert.equal(d.edges.length, 1);
    await fresh();
    await page.evaluate(() => { const a = box('a'), b = box('b'), e = b.x - 4;
      stroke([[a.x + a.w + 20, a.cy], ...line([a.x + a.w + 20, a.cy], [e, b.cy]).slice(1), [e - 14, b.cy - 11], [e, b.cy], [e - 14, b.cy + 11]]); });
    d = await doc();
    assert.deepEqual([d.edges[0].from, d.edges[0].to, d.edges[0].arrow], ['a', 'b', 'end']);
    await fresh();
    await page.evaluate(() => { const a = box('a'), b = box('b'), s = a.x + a.w + 4;
      stroke([[s + 14, a.cy - 11], [s, a.cy], [s + 14, a.cy + 11], [s, a.cy], ...line([s, a.cy], [b.x - 20, b.cy]).slice(1)]); });
    d = await doc();
    assert.deepEqual([d.edges[0].from, d.edges[0].to, d.edges[0].arrow], ['b', 'a', 'end'], 'head drawn at the start');

    // A V at the end of an existing wire adds the arrow there.
    await fresh([{ id: 'e1', from: 'a', to: 'b', arrow: 'none', style: 'solid', tag: null, label: '', note: '' }]);
    await page.evaluate(() => { const b = box('b'); stroke([[b.x - 16, b.cy - 14], [b.x - 2, b.cy], [b.x - 16, b.cy + 14]]); });
    assert.equal((await doc()).edges[0].arrow, 'end');
    await page.evaluate(() => { const a = box('a'); stroke([[a.x + a.w + 16, a.cy - 14], [a.x + a.w + 2, a.cy], [a.x + a.w + 16, a.cy + 14]]); });
    assert.equal((await doc()).edges[0].arrow, 'both');

    // Scribbles delete what they cover: from beside a box, or starting on it. Undo restores.
    await page.evaluate(() => { const b = box('b'), pts = [[b.x - 30, b.y + 6]];
      for (let i = 0; i < 8; i++) pts.push([i % 2 ? b.x - 10 : b.x + b.w - 10, b.y + 8 + i * 6]); stroke(pts); });
    d = await doc();
    assert.deepEqual(d.nodes.map(n => n.id), ['a']);
    assert.equal(d.edges.length, 0);
    await page.locator('#dock [data-cmd=undo]').click();
    assert.equal((await doc()).nodes.length, 2);
    const ax = (await doc()).nodes[0].x;
    await page.evaluate(() => { const a = box('a'), pts = [[a.x + 20, a.y + 10]];
      for (let i = 0; i < 8; i++) pts.push([i % 2 ? a.x + 20 : a.x + a.w - 20, a.y + 10 + i * 5]); stroke(pts); });
    assert.deepEqual((await doc()).nodes.map(n => n.id), ['b'], 'scribble starting on the box');
    await page.locator('#dock [data-cmd=undo]').click();
    d = await doc();
    assert.equal(d.nodes.length, 2);
    assert.equal(d.nodes.find(n => n.id === 'a').x, ax, 'one undo restores the box where it was');

    // A loop selects what it surrounds. A closed shape on empty canvas adds a box that size.
    await page.evaluate(() => { const a = box('a'), c = [a.cx, a.cy];
      stroke(Array.from({ length: 33 }, (_, i) => [c[0] + (a.w * .7) * Math.cos(i * Math.PI / 16), c[1] + (a.h * 1.1) * Math.sin(i * Math.PI / 16)])); });
    assert.deepEqual(await selected(), ['a']);
    const k = await page.evaluate(() => (box('b').x - box('a').x) / 400);
    await page.evaluate(() => { const a = box('a'), x = a.x, y = a.y + a.h + 90; stroke([[x, y], [x + 220, y + 2], [x + 221, y + 110], [x + 2, y + 108], [x + 3, y + 4]]); });
    await page.keyboard.press('Escape');
    d = await doc();
    assert.equal(d.nodes.length, 3);
    const made = d.nodes[2];
    assert.equal(made.shape, 'rect');
    assert.ok(Math.abs(made.w - 220 / k) < 25 && Math.abs(made.h - 108 / k) < 25, `drawn size ${made.w}x${made.h} k=${k}`);

    // Circles are drawn with ends that miss or overlap. Both add a round box; a small one counts too.
    for (const [turn, size] of [[.88, 60], [1.2, 60], [1.05, 16]]) {
      await fresh();
      await page.evaluate(([turn, size]) => { const a = box('a'), n = 40;
        stroke(Array.from({ length: n + 1 }, (_, i) => { const t = i / n * turn * 2 * Math.PI, r = size * (1 + .06 * Math.sin(t * .7));
          return [a.cx + 60 + r * Math.cos(t), a.y + a.h + 130 + r * .95 * Math.sin(t)]; })); }, [turn, size]);
      await page.keyboard.press('Escape');
      d = await doc();
      assert.equal(d.nodes.length, 3, `circle drawn ${turn} of the way round`);
      assert.equal(d.nodes[2].shape, 'ellipse');
      assert.equal(d.nodes[2].w, d.nodes[2].h, 'a nearly round shape is a circle');
    }

    // A shape can take several strokes. They stay visible while waiting and go away if nothing closes them.
    await fresh();
    const at = await page.evaluate(() => { const a = box('a'); return [a.cx, a.y + a.h + 100]; });
    // One call for all strokes: a slow machine must not use up the wait. Returns boxes and waiting strokes after each.
    const draw = (...lines) => page.evaluate(([at, lines]) => lines.map(([p, q]) => {
      stroke(line([at[0] + p[0], at[1] + p[1]], [at[0] + q[0], at[1] + q[1]]));
      return [Linkboard.doc.nodes.length, document.querySelectorAll('#pen-ink polyline').length];
    }), [at, lines]);
    assert.deepEqual(await draw([[0, 0], [160, 5]], [[155, 104], [5, 98]], [[-4, 2], [3, 105]], [[163, -6], [157, 110]]), [[2, 1], [2, 2], [2, 3], [3, 0]]);
    await page.keyboard.press('Escape');
    d = await doc();
    assert.deepEqual([d.nodes.length, d.nodes[2]?.shape, d.edges.length], [3, 'rect', 0], 'box drawn in four strokes');
    await page.locator('#dock [data-cmd=undo]').click();
    assert.equal((await doc()).nodes.length, 2, 'one undo removes it');
    assert.deepEqual(await draw([[0, 0], [160, 5]]), [[2, 1]]);
    await page.waitForFunction(() => !document.querySelector('#pen-ink polyline'));
    assert.equal((await doc()).nodes.length, 2);

    // Side button: a tap opens the menu (browser and Android routes), a drag lassoes.
    await fresh();
    await page.evaluate(() => { const a = box('a'); stroke([[a.cx, a.cy]], { buttons: 2 }); });
    assert.match(await menuOpen(), /Handwritten review note/);
    await closeMenu();
    await page.evaluate(() => { const b = box('b');
      for (const phase of ['down', 'up']) dispatchEvent(new CustomEvent('linkboard-barrel-contact', { detail: { phase, x: b.cx / innerWidth, y: b.cy / innerHeight } })); });
    assert.match(await menuOpen(), /Handwritten review note/);
    assert.deepEqual(await selected(), ['b']);
    await closeMenu();
    await page.evaluate(() => { const a = box('a'), b = box('b');
      stroke([[a.x - 30, a.y - 30], [b.x + b.w + 30, b.y - 30], [b.x + b.w + 30, b.y + b.h + 30], [a.x - 30, a.y + a.h + 30], [a.x - 28, a.y - 26]], { buttons: 2 }); });
    assert.deepEqual(await selected(), ['a', 'b']);
    assert.equal(await menuOpen(), '');

    // Side-button drag on a selected box moves it at quarter speed.
    await page.evaluate(() => { const a = box('a'); stroke([[a.cx, a.cy]]); });
    const before = (await doc()).nodes[0].x;
    await page.evaluate(() => { const a = box('a'); stroke(line([a.cx, a.cy], [a.cx + 240, a.cy], 12, 0), { buttons: 2 }); });
    const moved = (await doc()).nodes[0].x - before;
    assert.ok(moved > 0 && Math.abs(moved - 60 / k) <= 12, `fine move ${moved}`);

    // A selected box resizes from any corner with the pen; the opposite corner stays put.
    // The hit area is generous: start 10 px outside the visible handle.
    await page.evaluate(() => { const a = box('a'); stroke([[a.cx, a.cy]]); });
    assert.equal(await page.locator('[data-node="a"] .rz').count(), 4);
    const r0 = (await doc()).nodes[0];
    const kz = await page.evaluate(() => { const [a, b] = Linkboard.doc.nodes; return (box('b').x - box('a').x) / (b.x - a.x); });
    await page.evaluate(() => { const h = document.querySelector('[data-node="a"] .rz-se').getBoundingClientRect(), x = h.x + h.width / 2 + 10, y = h.y + h.height / 2 + 8;
      stroke(line([x, y], [x + 120, y + 60], 8, 0)); });
    let r1 = (await doc()).nodes[0];
    assert.deepEqual([r1.x, r1.y], [r0.x, r0.y]);
    assert.ok(Math.abs(r1.w - r0.w - 120 / kz) <= 12 && Math.abs(r1.h - r0.h - 60 / kz) <= 12, `se resize ${r0.w}x${r0.h} -> ${r1.w}x${r1.h}`);
    await page.evaluate(() => { const h = document.querySelector('[data-node="a"] .rz-nw').getBoundingClientRect(), x = h.x + h.width / 2, y = h.y + h.height / 2;
      stroke(line([x, y], [x + 60, y + 30], 8, 0)); });
    const r2 = (await doc()).nodes[0];
    assert.ok(r2.w < r1.w && r2.h < r1.h, 'nw resize shrinks');
    assert.ok(Math.abs(r2.x + r2.w - (r1.x + r1.w)) <= 1 && Math.abs(r2.y + r2.h - (r1.y + r1.h)) <= 1, 'bottom-right corner stays put');
    await page.locator('#dock [data-cmd=undo]').click();
    await page.locator('#dock [data-cmd=undo]').click();
    assert.equal((await doc()).nodes[0].w, r0.w);

    // In pen mode a finger drag on a box pans instead of moving it.
    await page.waitForTimeout(900);   // palm rejection ignores touches just after the pen
    const screen0 = await page.evaluate(() => box('a').x), world0 = (await doc()).nodes[0].x;
    await page.evaluate(() => { const a = box('a'); stroke(line([a.cx, a.cy], [a.cx + 150, a.cy + 40], 8, 0), { type: 'touch', id: 21 }); });
    assert.equal((await doc()).nodes[0].x, world0);
    const panned = await page.evaluate(() => box('a').x) - screen0;
    assert.ok(panned > 100 && panned <= 152, 'panned ' + panned);

    // Handwritten review note from the side-button menu.
    await page.waitForTimeout(900);
    await page.evaluate(() => { const a = box('a'); stroke([[a.cx, a.cy]], { buttons: 2 }); });
    await page.locator('#menu').getByText('Handwritten review note…').click();
    await page.waitForSelector('.ann-pad[open]');
    await page.locator('.ann-pad select').selectOption('risk');
    await page.evaluate(() => { const c = document.querySelector('.ann-pad canvas'), r = c.getBoundingClientRect();
      stroke(line([r.x + 30, r.y + 40], [r.x + 160, r.y + 80], 10, 4), { target: c, id: 31 });
      stroke(line([r.x + 60, r.y + 100], [r.x + 200, r.y + 60], 10, 4), { target: c, id: 32 }); });
    await page.locator('.ann-pad [type=submit]').click();
    await page.waitForSelector('.ann-pad', { state: 'detached' });
    d = await doc();
    assert.equal(d.annotations.length, 1);
    assert.deepEqual([d.annotations[0].targetId, d.annotations[0].kind, d.annotations[0].text], ['a', 'risk', 'Handwritten note']);
    assert.equal(d.annotations[0].ink.strokes.length, 2);
    assert.ok(d.annotations[0].ink.strokes.every(s => s.points.length > 5));
    await page.evaluate(() => { const a = box('a'); stroke([[a.cx, a.cy]]); });
    await page.locator('#sel-bar [data-bar=details]').click();await tab(page,'Notes');
    await page.waitForSelector('#insp .ann-ink');
    await page.locator('.sheet-close').click();

    // Turning pen mode off: the pen pans like a finger and draws no gestures.
    await cmd(page,'pen-mode');
    await page.waitForFunction(() => window.nativePenMode === 'off');
    await page.evaluate(() => { const a = box('a'), b = box('b'); stroke(line([a.x + a.w + 6, a.cy], [b.x - 8, b.cy])); });
    assert.equal((await doc()).edges.length, 0);
    await page.reload();
    await page.waitForSelector('[data-node]');
    await page.evaluate(() => { const a = box(document.querySelector('[data-node]').dataset.node); stroke([[a.cx, a.y + a.h + 150]]); });
    assert.equal(await page.getAttribute('[data-cmd=menu-pen]', 'aria-pressed'), 'false', 'off stays off');
    console.log('PASS pen mode: wires, arrows, V arrows, scribble delete, lasso, shapes, side-button menu/lasso/fine move, corner resize, finger pan, handwritten review notes');

    // Presenting: pen ink fades without moving on; a pen tap still moves on.
    const sq = await browser.newPage({ hasTouch: true, viewport: { width: 1280, height: 800 } });
    sq.on('pageerror', e => errors.push(e.message));
    await sq.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== 'https://localhost') return route.abort();
      return route.fulfill({ path: 'app' + url.pathname + (url.pathname.endsWith('/') ? 'index.html' : '') }).catch(()=>route.fulfill({status:404,body:''}));
    });
    await sq.addInitScript(() => {
      window.pen = (pts, id = 41) => {
        const ev = (k, [x, y], b) => new PointerEvent('pointer' + k, { pointerType: 'pen', pointerId: id, clientX: x, clientY: y, buttons: b, button: k === 'move' ? -1 : 0, pressure: .6, bubbles: true, cancelable: true });
        const t = document.elementFromPoint(...pts[0]);
        t.dispatchEvent(ev('down', pts[0], 1));
        for (const p of pts.slice(1)) document.elementFromPoint(...p).dispatchEvent(ev('move', p, 1));
        const end = document.elementFromPoint(...pts.at(-1));
        end.dispatchEvent(ev('up', pts.at(-1), 0));
        end.dispatchEvent(new MouseEvent('click', { clientX: pts.at(-1)[0], clientY: pts.at(-1)[1], bubbles: true }));
      };
    });
    await sq.goto('https://localhost/sidequest/');
    await sq.locator('[data-cmd=present-start]').click();
    await sq.waitForSelector('#present.on #player .slide');
    await sq.waitForTimeout(800);
    const slide = () => sq.evaluate(() => document.querySelector('#player').textContent);
    const first = await slide();
    await sq.evaluate(() => pen(Array.from({ length: 20 }, (_, i) => [500 + i * 12, 380 + Math.sin(i / 2) * 30])));
    await sq.waitForTimeout(700);
    assert.equal(await slide(), first, 'ink does not move on');
    assert.ok(await sq.evaluate(() => { const c = document.querySelector('#pink'), x = c.getContext('2d');
      const d = x.getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i]) return true; return false; }), 'ink is drawn');
    await sq.waitForTimeout(3300);
    assert.ok(await sq.evaluate(() => { const c = document.querySelector('#pink'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      for (let i = 3; i < d.length; i += 4) if (d[i]) return false; return true; }), 'ink fades');
    await sq.evaluate(() => pen([[640, 400]]));
    await sq.waitForFunction(f => document.querySelector('#player').textContent !== f, first);
    console.log('PASS presenting: pen ink fades without advancing, pen tap advances');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
