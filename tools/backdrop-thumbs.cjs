/* Makes the small pictures in the map backdrop picker by photographing the real thing.
   Run after changing a backdrop: CHROME_PATH=... node tools/backdrop-thumbs.cjs && python3 build.py */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), { chromium } = require('playwright');
(async () => {
  const html = fs.readFileSync(path.join(root, 'app/sidequest/index.html'), 'utf8'), at = html.lastIndexOf('})();');
  const body = html.slice(0, at) + ';window.__b={BGS,deck,st,renderMap,get bg(){return backdropArt()},motionHost,paintMotion};' + html.slice(at);
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH }), page = await browser.newPage({ viewport: { width: 1200, height: 800 } }), out = {};
  await page.route('**/*', r => r.request().url().startsWith('https://app.test/') ? r.fulfill({ contentType: 'text/html', body }) : r.abort());
  await page.goto('https://app.test/sidequest/?demo=intro'); await page.waitForSelector('[data-card]');
  await page.addStyleTag({ content: 'body *{visibility:hidden}#mcontent *,.rgs *{visibility:hidden!important}#map,#mworld,#mbg,#mbg .mapbg,#mbg .mapbg>*:not(.rgs),#mbg svg:not(.rgs) *{visibility:visible}' });
  for (const style of await page.evaluate(() => __b.BGS.map(b => b[0]).filter(v => v !== 'off'))) {
    const clip = await page.evaluate(style => {
      const { deck, st } = __b; deck.mapbg = style; __b.renderMap(); const { fx, G } = __b.bg, c = G.cards[0];
      /* look at whatever is most itself */
      const spot = { oldmap: () => [fx.ship[0], fx.ship[1] - 6], crops: () => { const r = [...fx.rings].sort((p, q) => q.r - p.r).find(r => r.ty === 1 || r.ty === 3) || fx.rings[0]; return [r.x, r.y]; }, blueprint: () => [fx.gears[0].x + 40, fx.gears[0].y], islands: () => [c.x + 330, c.y + 330], zen: () => [c.x + 150, c.y + 310], circuit: () => [c.x + 330, c.y + 215], metro: () => [c.x + 1130, c.y + 370], deep: () => [c.x + 180, c.y + 310], quest: () => [c.x + 1080, c.y + 300], nebula: () => [c.x + 900, c.y + 300], watercolour: () => [c.x + 600, c.y + 500] }[style]?.() || [c.x + 420, c.y + 330];
      const k = { oldmap: .85, islands: .34, metro: .34, contours: .4, watercolour: .2, nebula: .4, silk: .4, crops: .7, cells: .7 }[style] || .55; st.mt = { k, x: 600 - spot[0] * k, y: 400 - spot[1] * k }; document.querySelector('#mworld').style.transform = `translate(${st.mt.x}px,${st.mt.y}px) scale(${k})`; __b.paintMotion(__b.motionHost(), st.mt); return { x: 440, y: 338, width: 320, height: 124 };
    }, style);
    const png = await page.screenshot({ clip });
    out[style] = await page.evaluate(async u => { const im = new Image(); im.src = u; await im.decode(); const c = document.createElement('canvas'); c.width = 208; c.height = 80; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, 208, 80); return c.toDataURL('image/webp', .62); }, 'data:image/png;base64,' + png.toString('base64'));
  }
  fs.writeFileSync(path.join(root, 'src/sidequest/backdrop-thumbs.js'), '/* Made by tools/backdrop-thumbs.cjs. Do not edit by hand. */\nconst BG_THUMBS = {\n' + Object.entries(out).map(([k, v]) => `  ${k}: '${v}',`).join('\n') + '\n};\n');
  console.log(Object.keys(out).length + ' thumbnails, ' + Math.round(Object.values(out).join('').length / 1024) + ' KB'); await browser.close();
})();
