// Convert to Venn: colours mix where shapes overlap, and each overlap can have a name.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const SHOTS = process.env.SHOTS;
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
  try {
    const page = await browser.newPage({ hasTouch: true, viewport: { width: 1280, height: 860 } });
    page.setDefaultTimeout(5000);
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== 'https://localhost') return route.abort();
      return route.fulfill({ path: 'app' + url.pathname }).catch(() => route.fulfill({ status: 404, body: '' }));
    });
    await page.goto('https://localhost/index.html');
    await page.waitForSelector('[data-node]');
    const load = nodes => page.evaluate(nodes => Linkboard.load({ id: 'venn', nodes, edges: [], tags: [] }), nodes);
    const doc = () => page.evaluate(() => Linkboard.doc);
    const shot = name => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png` });
    const all = () => page.keyboard.press('Control+a');
    const convert = async () => { await all(); await page.locator('#sel-bar [data-bar=venn]').click(); };
    const asks = () => page.locator('.venn-name.ask').count();
    const names = () => page.locator('.venn-name:not(.ask)').evaluateAll(gs => gs.map(g => [...g.querySelectorAll('text')].map(t => t.textContent).join(' ')));
    const circle = (id, name, x, y, extra) => ({ id, name, shape: 'ellipse', color: 'blue', x, y, w: 260, h: 260, ...extra });

    // Three overlapping circles keep their places. The same colour three times cannot show a mix, so two change.
    await load([circle('a', 'Sensors', 0, 0), circle('b', 'Radio', 160, 0), circle('c', 'Power', 80, 140)]);
    await convert();
    let d = await doc();
    assert.deepEqual(d.nodes.map(n => [n.x, n.y]), [[0, 0], [160, 0], [80, 140]]);
    assert.equal(new Set(d.nodes.map(n => n.venn.id)).size, 1);
    assert.equal(new Set(d.nodes.map(n => n.color)).size, 3);
    assert.equal(d.nodes[0].color, 'blue');
    assert.equal(await asks(), 4, 'three pairs and the middle');

    // An empty overlap takes a name on one click.
    const say = async (key, text) => { await page.locator(`[data-venn-name$="|${key}"] .venn-hit`).click(); await page.fill('#float-input', text); await page.keyboard.press('Enter'); };
    await say('abc', 'Smart node'); await say('ab', 'Telemetry'); await say('ac', 'Wake-up'); await say('bc', 'Range');
    await shot('venn-named');
    assert.deepEqual((await names()).sort(), ['Range', 'Smart node', 'Telemetry', 'Wake-up']);
    await page.waitForTimeout(150); await shot('venn-three');
    // Each name sits in its own region: covered by exactly the shapes it names.
    const at = await page.evaluate(() => [...document.querySelectorAll('.venn-name')].map(g => { const r = g.querySelector('.venn-hit').getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
      return [g.dataset.vennName.split('|')[1], [...document.querySelectorAll('.node.venn')].filter(n => { const b = n.querySelector('.shape').getBoundingClientRect(); return Math.hypot(x - b.x - b.width / 2, y - b.y - b.height / 2) < b.width / 2; }).map(n => n.dataset.node).join('')]; }));
    for (const [key, over] of at) assert.equal(over, key);

    // Double-clicking anywhere in an overlap renames it; an empty name removes it. Undo restores.
    const p = await page.locator('[data-venn-name$="|abc"] .venn-hit').boundingBox();
    await page.keyboard.press('Escape');
    await page.mouse.dblclick(p.x + p.width / 2, p.y + p.height / 2);
    assert.equal(await page.inputValue('#float-input'), 'Smart node');
    await page.fill('#float-input', ''); await page.keyboard.press('Enter');
    assert.equal((await names()).length, 3);
    await page.locator('#dock [data-cmd=undo]').click();
    assert.equal((await names()).length, 4);

    // Names follow the shapes. A shape that covers another's middle does not take it in as a container.
    const box = id => page.locator(`[data-node="${id}"]`).evaluate(e => { const r = e.querySelector('.shape').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
    const a = await box('a');
    await page.mouse.click(a.x + a.w * .15, a.y + a.h * .4);
    await page.mouse.move(a.x + a.w * .15, a.y + a.h * .4); await page.mouse.down(); await page.mouse.move(a.x + a.w * .15 + 40, a.y + a.h * .4, { steps: 5 }); await page.mouse.up();
    d = await doc();
    assert.ok(d.nodes.find(n => n.id === 'a').x > 0, 'one shape moves by itself');
    assert.ok(d.nodes.every(n => !n.parent));
    assert.ok((await names()).includes('Telemetry'));

    // A copy is a diagram of its own, with its names.
    await all(); await page.keyboard.press('Control+d');
    d = await doc();
    assert.equal(d.nodes.length, 6);
    assert.equal(new Set(d.nodes.map(n => n.venn.id)).size, 2);
    assert.equal((await names()).length, 8);
    await page.locator('#dock [data-cmd=undo]').click();

    // Exports carry the names, and not the prompts.
    await all();
    await page.locator('[data-cmd=menu-share]').click();
    await page.locator('#menu [data-menu=export]').click();
    const svg = await page.locator('#xprev img').evaluate(async i => (await fetch(i.src)).text());
    assert.ok(svg.includes('Telemetry') && !svg.includes('venn-hit') && !svg.includes('＋'));
    if (SHOTS) await page.locator('#xprev').screenshot({ path: `${SHOTS}/venn-export.png` });
    await page.keyboard.press('Escape');

    // Shapes of other kinds that lie apart are brought together, big enough for names. One undo puts them back.
    const apart = [{ id: 'r', name: 'Hardware', shape: 'rounded', color: 'teal', x: 0, y: 0, w: 150, h: 60 }, { id: 'h', name: 'Firmware', shape: 'hexagon', color: 'amber', x: 400, y: 0, w: 150, h: 90 },
      { id: 'e', name: 'Test', shape: 'ellipse', color: 'pink', x: 200, y: 300, w: 150, h: 90 }, { id: 't', name: 'Docs', shape: 'triangle', color: 'violet', x: 700, y: 300, w: 200, h: 180 }];
    await load(apart); await convert();
    assert.ok(await asks() >= 4);
    d = await doc();
    assert.deepEqual(d.nodes.map(n => n.color), ['teal', 'amber', 'pink', 'violet'], 'chosen colours stay');
    assert.equal(d.nodes[2].w, d.nodes[2].h, 'an oval becomes a circle');
    await page.waitForTimeout(150); await shot('venn-mixed');
    await page.locator('#dock [data-cmd=undo]').click();
    assert.deepEqual((await doc()).nodes.map(n => [n.x, n.w]), apart.map(n => [n.x, n.w]));

    // Two shapes, then a third joins without losing the name. Separate ends it.
    await load([circle('a', 'One', 0, 0), circle('b', 'Two', 150, 0), circle('c', 'Three', 700, 0)]);
    await page.locator('[data-node="a"]').click({ position: { x: 30, y: 100 } });
    await page.locator('[data-node="b"]').click({ position: { x: 200, y: 100 }, modifiers: ['Shift'] });
    await page.locator('#sel-bar [data-bar=venn]').click();
    await say('ab', 'Both');
    await convert();
    d = await doc();
    assert.equal(new Set(d.nodes.map(n => n.venn.id)).size, 1);
    assert.deepEqual(d.nodes.slice(0, 2).map(n => n.x), [0, 150]);
    assert.equal(new Set(d.nodes.map(n => n.color)).size, 3, 'the third gets a colour of its own');
    assert.ok(d.nodes[2].x < 500, 'the third came over');
    assert.ok((await names()).includes('Both'));
    assert.equal(await page.locator('#sel-bar [data-bar=venn]').count(), 0);
    await shot('venn-joined');
    const c = await box('c');
    await page.mouse.click(c.x + c.w * .85, c.y + c.h * .5, { button: 'right' });
    await page.locator('#menu').getByText('Separate Venn').click();
    assert.ok((await doc()).nodes.every(n => !n.venn));
    assert.equal(await page.locator('.venn-name').count(), 0);

    // With the pen, a circle drawn over another's middle is a new circle, and a loop around a box still selects it.
    await load([circle('a', 'One', 0, 0), { id: 'far', name: 'far', x: 700, y: 500, w: 60, h: 40 }]);
    const o = await box('a');
    await page.evaluate(([x, y, r]) => { const pts = Array.from({ length: 49 }, (_, i) => [x + r * Math.cos(i * Math.PI / 24), y + r * Math.sin(i * Math.PI / 24)]), cv = document.querySelector('#canvas');
      const ev = (k, q, b) => new PointerEvent('pointer' + k, { pointerType: 'pen', pointerId: 11, clientX: q[0], clientY: q[1], buttons: b, button: k === 'move' ? -1 : 0, pressure: .5, bubbles: true, cancelable: true });
      document.elementFromPoint(...pts[0]).dispatchEvent(ev('down', pts[0], 1)); pts.slice(1).forEach(q => cv.dispatchEvent(ev('move', q, 1))); cv.dispatchEvent(ev('up', pts.at(-1), 0)); }, [o.x + o.w * .9, o.y + o.h / 2, o.w / 2]);
    await page.keyboard.press('Escape');
    d = await doc();
    assert.equal(d.nodes.length, 3); assert.equal(d.nodes[2].shape, 'ellipse');
    assert.deepEqual(errors, []);
    console.log('PASS Venn: colours, regions, names, copy, export, bringing shapes together, joining, separating, pen circles');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
