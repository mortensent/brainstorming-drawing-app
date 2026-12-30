// Exercise the production pages with a touch viewport and a simulated document picker.
const {cmd,pin,tab}=require('./shell.cjs');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
  try {
    const page = await browser.newPage({ hasTouch: true, isMobile: true, viewport: { width: 1280, height: 800 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== 'https://localhost') return route.abort();
      return route.fulfill({ path: 'app' + url.pathname }).catch(()=>route.fulfill({status:404,body:''}));
    });
    await page.addInitScript(() => {
      window.chunks = [];
      window.Capacitor = {
        isNativePlatform: () => true,
        Plugins: { AppUpdates: {
          installed: async () => ({version:'1.16'}),
          check: async () => ({state:window.updateState || 'current',version:'1.17'})
        }, NotesPen: { setEnabled: async ({enabled, mode}) => { window.notesEnabled = enabled && mode !== 'editor'; window.nativePenMode = enabled ? mode || 'notes' : 'off'; } }, Documents: {
          create: async ({ name }) => { window.filename = name; },
          write: async ({ data }) => chunks.push(atob(data)),
          finish: async () => { window.finished = true; }
        } }
      };
    });
    await page.goto('https://localhost/index.html');
    await page.waitForSelector('[data-node]');
    const positions = await page.evaluate(() => {
      Linkboard.load({ id: 'pen', nodes: [
        { id: 'a', name: 'A', x: 0, y: 0 }, { id: 'b', name: 'B', x: 300, y: 0 }
      ], edges: [], tags: [] });
      const canvas = document.querySelector('#canvas');
      const node = document.querySelector('[data-node="a"]');
      const r = node.getBoundingClientRect();
      function send(type, pointerType, pointerId, dx, target = canvas) {
        target.dispatchEvent(new PointerEvent('pointer' + type, {
          pointerType, pointerId, clientX: r.x + r.width / 2 + dx, clientY: r.y + r.height / 2,
          buttons: type === 'up' ? 0 : 1, bubbles: true
        }));
      }
      const x = () => Linkboard.doc.nodes[0].x;
      // In pen mode the pen drags selected boxes: tap to select first.
      send('down', 'pen', 3, 0, node);
      send('up', 'pen', 3, 0);
      send('down', 'pen', 1, 0, document.querySelector('[data-node="a"]'));
      send('move', 'pen', 1, 40);
      const first = x();
      send('down', 'touch', 2, 90);
      send('move', 'touch', 2, 120);
      send('up', 'touch', 2, 120);
      const afterPalm = x();
      send('move', 'pen', 1, 160);
      send('up', 'pen', 1, 160);
      return [first, afterPalm, x()];
    });
    assert.ok(positions[0] > 0 && positions[0] === positions[1] && positions[2] > positions[1]);
    for (const [width, height] of [[1280,800], [800,1280], [360,800], [800,360]]) {
      await page.setViewportSize({ width, height });
      const [title, actions, dock] = await Promise.all(['#titlebar','#actions','#dock'].map(s => page.locator(s).boundingBox()));
      assert.ok(title.y + title.height <= actions.y || title.x + title.width <= actions.x);
      assert.ok(dock.x >= 0 && dock.x + dock.width <= width && dock.y > actions.y + actions.height);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await cmd(page,'ink-notes');
    const ink = page.locator('#ink-notes canvas');
    const bounds = await ink.boundingBox();
    const x = bounds.x + 35, y = bounds.y + 45;
    await page.touchscreen.tap(x, y);
    assert.equal(await page.evaluate(() => Linkboard.doc.inkNotes), undefined);
    const cdp = await page.context().newCDPSession(page);
    const pen = (type, dx, force) => cdp.send('Input.dispatchMouseEvent', {
      type, pointerType:'pen', button:'left', buttons:type === 'mouseReleased' ? 0 : 1,
      x:x+dx, y, force, clickCount:1
    });
    await pen('mousePressed', 0, .15);
    await pen('mouseMoved', 30, .45);
    await pen('mouseMoved', 60, .95);
    await pen('mouseReleased', 60, 0);
    const points = await page.evaluate(() => Linkboard.doc.inkNotes.strokes[0].points);
    assert.ok(points[0][2] < points.at(-1)[2]);
    const count = () => page.evaluate(() => Linkboard.doc.inkNotes.strokes.length);
    const barrel = (type, force) => cdp.send('Input.dispatchMouseEvent', {
      type, pointerType:'pen', button:'right', buttons:type === 'mouseReleased' ? 0 : 2,
      x:x+15, y, force, clickCount:1
    });
    await barrel('mousePressed', 0);
    await barrel('mouseReleased', 0);
    assert.equal(await count(), 1, 'hover button press must not erase');
    await barrel('mousePressed', .5);
    await barrel('mouseReleased', 0);
    assert.equal(await count(), 0);
    assert.ok(await page.locator('#ink-pen').evaluate(el => el.classList.contains('on')));
    await page.locator('#ink-undo').tap();
    const nativeButton = detail => page.evaluate(detail => {
      window.dispatchEvent(new CustomEvent('linkboard-pen-button', {detail}));
    }, detail);
    await nativeButton(true);
    assert.equal(await count(), 1);
    await pen('mousePressed', 15, .5);
    await pen('mouseReleased', 15, 0);
    await nativeButton(false);
    assert.equal(await count(), 0);
    await page.locator('#ink-undo').tap();
    // No DOM pointer events at all, as on WebViews that swallow button contacts.
    const contact = (phase, dy) => page.evaluate(({phase, x, y}) => {
      window.dispatchEvent(new CustomEvent('linkboard-erase-contact', {
        detail: {phase, x:x/innerWidth, y:y/innerHeight}
      }));
    }, {phase, x:x+30, y:y+dy});
    assert.equal(await page.evaluate(() => window.notesEnabled), true);
    await nativeButton(true);
    await contact('down', -30);
    assert.ok(await page.locator('.ink-ring').isVisible());
    await contact('move', 30);
    await contact('up', 30);
    assert.equal(await count(), 0, 'fast Android contact crossed the existing stroke');
    assert.ok(await page.locator('.ink-ring').isHidden());
    await page.locator('#ink-undo').tap();
    await contact('down', 0);
    await contact('cancel', 0);
    assert.equal(await count(), 1, 'cancelled contact restores strokes');
    await contact('down', 0);
    await contact('up', 0);
    assert.equal(await count(), 0, 'Android tap erases with no WebView events');
    await page.locator('#ink-undo').tap();
    await pen('mousePressed', 15, 0);
    await pen('mouseReleased', 15, 0);
    assert.equal(await count(), 0, 'contact with zero pressure still erases');
    await nativeButton(false);
    await page.locator('#ink-undo').tap();
    await pen('mousePressed', 90, .5);
    await nativeButton(true);
    await pen('mouseMoved', 15, .5);
    await nativeButton(false);
    await pen('mouseMoved', 120, .5);
    await pen('mouseReleased', 120, 0);
    assert.equal(await count(), 2);
    for (let i=0; i<3; i++) await page.locator('#ink-undo').tap();
    assert.equal(await count(), 1);
    console.log('PASS barrel erase, Android button fallback, mid-stroke changes and pen restoration');
    await page.locator('#ink-erase').tap();
    await pen('mousePressed', 15, .5);
    await pen('mouseReleased', 15, 0);
    assert.equal(await count(), 0);
    await page.locator('#ink-undo').tap();
    assert.equal(await count(), 1);
    await page.locator('#ink-redo').tap();
    assert.equal(await count(), 0);
    await page.locator('#ink-undo').tap();
    await page.locator("#ink-pen").tap();
    await page.locator('#ink-touch').check();
    await page.touchscreen.tap(x, y+40);
    assert.equal(await count(), 2);
    await page.setViewportSize({ width:844, height:390 });
    await page.waitForFunction(() => {
      const c = document.querySelector('#ink-notes canvas');
      return c.clientHeight <= c.parentElement.clientHeight + 1 && c.clientWidth < c.clientHeight;
    });
    await page.locator('#ink-png').tap();
    await page.waitForFunction(() => window.finished);
    assert.equal(await page.evaluate(() => chunks[0].slice(1,4)), 'PNG');
    await page.locator('#ink-done').tap();
    await page.waitForFunction(() => document.querySelector('#save-state').textContent === 'Saved');
    await page.waitForFunction(() => window.notesEnabled === false);
    await page.reload();
    await page.waitForSelector('[data-node]');
    assert.equal(await count(), 2);
    await cmd(page,'ink-notes');
    await page.locator('#ink-done').tap();
    await page.setViewportSize({ width:390, height:844 });
    console.log('PASS ink pressure, touch rejection, stroke eraser, undo/redo, rotation, PNG and persistence');
    await cmd(page,'draw-ink');
    const draw = async (x0,y0,x1,y1) => {
      for (const [type,x,y] of [['mousePressed',x0,y0],['mouseMoved',x1,y1],['mouseReleased',x1,y1]]) {
        await cdp.send('Input.dispatchMouseEvent', {type,x,y,pointerType:'pen',button:'left',
          buttons:type==='mouseReleased'?0:1, force:type==='mouseReleased'?0:.55, clickCount:1});
      }
    };
    await draw(110,380,200,380);
    const world = await page.evaluate(() => Linkboard.doc.diagramInk[0].points[0]);
    await draw(110,490,200,490);
    await page.waitForTimeout(50);
    assert.ok(await ink.evaluate(canvas => {
      const ctx = canvas.getContext('2d');
      return [380,490].every(y => ctx.getImageData(150*devicePixelRatio, y*devicePixelRatio,1,1).data[3] > 0);
    }), 'both strokes remain visible after pen-up');
    await page.locator('#ink-undo').tap();
    await page.locator('#ink-in').tap();
    await page.locator('#ink-pan').tap();
    await draw(160,330,180,340);
    await page.locator('#ink-done').tap();
    await page.waitForSelector('#diagram-ink path', {state:'attached'});
    const at = await page.evaluate(([x,y]) => {
      const point = new DOMPoint(x,y).matrixTransform(document.querySelector('#viewport').getScreenCTM());
      return [point.x, point.y];
    }, world);
    assert.ok(Math.abs(at[0]-104.5)<1 && Math.abs(at[1]-377.4)<1, 'diagram coordinates follow pan and zoom');
    await cmd(page,'draw-ink');
    await page.evaluate(() => {
      window.Capacitor.Plugins.Handwriting = {recognize:async ({strokes}) => {
        window.sentInk = strokes;
        return {text:'Sensor'};
      }};
    });
    await page.locator('#ink-text').tap();
    await draw(80,340,260,410);
    const textField = page.getByLabel('Recognised text');
    await textField.waitFor({timeout:2500});
    assert.equal(await textField.inputValue(), 'Sensor');
    assert.equal(await page.evaluate(() => sentInk.length), 1);
    await page.getByText('Cancel', {exact:true}).last().tap();
    assert.equal(await page.evaluate(() => Linkboard.doc.diagramInk.length), 1);
    await draw(80,340,260,410);
    await textField.fill('Sensor ADC');
    await page.getByText('Add diagram note').tap();
    await page.waitForSelector('#ink-notes',{state:'detached'});
    assert.deepEqual(await page.evaluate(() => [Linkboard.doc.nodes.at(-1).name, Linkboard.doc.diagramInk.length]),['Sensor ADC',0]);
    await page.locator('#dock [data-cmd="undo"]').tap();
    await page.waitForSelector('#diagram-ink path', {state:'attached'});
    assert.equal(await count(),2);
    console.log('PASS diagram ink, zoom, pan, recognition review with mock provider, cancellation, correction and undo');
    await page.locator('[data-cmd="menu-more"]').tap();
    await page.locator('#menu [data-menu="menu-share"]').tap();
    await page.locator('#menu').getByText("Data files").tap();
    await page.locator('#menu').getByText("Drawing file (JSON)").tap({ timeout: 3000 });
    await page.waitForFunction(() => window.finished);
    assert.equal(await page.evaluate(() => JSON.parse(chunks.join('')).nodes[0].name), 'A');
    assert.equal(await page.evaluate(() => JSON.parse(chunks.join('')).diagramInk.length), 1);
    await page.locator('[data-cmd="menu-more"]').tap();
    await page.locator('#menu [data-menu="menu-share"]').tap();
    await page.locator('#menu').getByText('Image or PDF').tap();
    const exported = await page.locator('#xprev img').evaluate(async img => (await fetch(img.src)).text());
    assert.match(exported, /id="diagram-ink"[^>]*><g stroke="#e3404c"><path/);
    await page.keyboard.press('Escape');
    await page.locator('#titlebar .logo').tap();
    await page.locator('#appsw [data-version]').filter({hasText:'Version 1.16'}).waitFor({timeout:3000});
    await page.evaluate(() => window.updateState = 'current');
    await page.locator('#appsw [data-update-check]').tap();
    await page.locator('#appsw [role=status]').filter({hasText:'up to date'}).waitFor({timeout:3000});
    await page.locator('#appsw [data-app="sidequest"]').tap();
    await page.waitForURL('**/sidequest/index.html');
    await page.waitForSelector('#titlebar .logo.apps');
    await page.locator('#titlebar .logo').tap();
    await page.locator('#appsw [data-version]').filter({hasText:'Version 1.16'}).waitFor({timeout:3000});
    await page.evaluate(() => window.updateState = 'error');
    await page.locator('#appsw [data-update-check]').tap();
    await page.locator('#appsw [role=status]').filter({hasText:'Tailscale'}).waitFor({timeout:3000});
    await page.locator('#appsw [data-app="floorplan"]').tap();
    await page.waitForURL('**/floorplan/index.html');
    await page.locator('#moreButton').tap();await page.locator('.more-list [data-for=fileMenu]').tap();
    await page.locator('#exportPlan').tap();
    await page.waitForFunction(() => window.finished);
    assert.equal(await page.evaluate(() => JSON.parse(chunks.join('')).schemaKind), 'floorplan');
    await page.keyboard.press('Escape');
    await page.locator('#titlebar .logo.apps').tap();
    await page.waitForSelector('#appsw.on');
    assert.deepEqual(await page.locator('#appsw a').evaluateAll(links => links.map(a => a.dataset.app)),
      ['linkboard', 'sidequest', 'floorplan', 'plotline', 'partlist', 'guidebook']);
    assert.equal(await page.locator('#appsw .cur').getAttribute('data-app'), 'floorplan');
    await page.locator('#appsw [data-version]').filter({hasText:'Version 1.16'}).waitFor({timeout:3000});
    await page.evaluate(() => window.updateState = 'ready');
    await page.locator('#appsw [data-update-check]').tap();
    await page.locator('#appsw [role=status]').filter({hasText:'1.17 is ready'}).waitFor({timeout:3000});
    await page.locator('#appsw [data-app="linkboard"]').tap();
    await page.waitForURL('https://localhost/index.html');
    await page.waitForSelector('#titlebar .logo.apps');
    assert.deepEqual(errors, []);
    console.log('PASS pen and palm, phone and tablet controls, Android export and app switching');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
