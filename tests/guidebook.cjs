// Guidebook: Markdown in and out without loss, writing and arranging boxes, reading with side quests, and keeping guides.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {chromium}=require('playwright');
const HTML=fs.readFileSync('app/guidebook/index.html','utf8').replace(/\}\)\(\);\s*<\/script>\s*<\/body>/,()=>`window.hooks={Text,Guide,GuideExample,Gallery,openNew,saveNow,setMode,mode,openGuide,st,Views,past,undo,redo,get doc(){return doc},get ticks(){return ticks}};})();</script></body>`);
const TMP=fs.mkdtempSync(path.join(os.tmpdir(),'guidebook-')),only=process.env.PART,parts={};
const start=async(browser,o={})=>{
  const ctx=await browser.newContext({viewport:{width:1500,height:950},acceptDownloads:true,...o}),errors=[];ctx.setDefaultTimeout(9000);ctx.on('page',p=>p.on('pageerror',e=>{errors.push(e.message);console.error(e)}));
  await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!=='https://app.test')return r.abort();if(u.pathname==='/guidebook/')return r.fulfill({contentType:'text/html',body:HTML});return r.fulfill({path:'app'+(u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname)}).catch(()=>r.abort())});
  const p=await ctx.newPage();await p.goto('https://app.test/guidebook/');
  const on={ctx,p,errors,doc:(q=p)=>q.evaluate(()=>JSON.parse(JSON.stringify(hooks.doc))),box:t=>p.locator(`.box:has(h3:text-is("${t}"))`),item:t=>p.click(`#menu .mi:has-text("${t}")`),shot:async n=>{if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/guidebook-'+n+'.png'})},
    text:async(md,title='Test')=>{await p.evaluate(([md,t])=>hooks.openNew(hooks.Guide.read(md,t)),[md,title])},order:()=>p.evaluate(()=>hooks.doc.list.map(i=>(hooks.doc.secs[i].up?'>':'')+hooks.doc.secs[i].t).join())};
  return on;
};

/* ---- Markdown: what is written back means the same, and writing it back again changes nothing */
const HARD=[
  '1. Undo the bolts\n2. Pull:\n   - straight down\n   - never sideways\n     1. deeper\n3. Done','- a\n  - b\n    - c\n- d','- [x] done before\n- [ ] not yet\n  - a detail','3. third\n4. fourth',
  '1. Run this\n\n   ```sh\n   ls -la | grep "x"\n   ```\n\n2. Then this\n\n   > [!WARNING]\n   > Hot','```js\nif (a < b) { /* ### not a heading */ }\n\n- not a list\n```','````\n```\ninner\n```\n````',
  '> [!CAUTION]\n> Careful\n>\n> - one\n> - two','> Just a quote','> [!NOTE]\n> **Bold** note','| a | b |\n| :-- | --: |\n| 1 \\| 2 | `x\\|y` |','<details><summary>More **here**</summary>\n\nInside\n\n<details><summary>Deeper</summary>\n\nText\n\n</details>\n\n</details>',
  '![Photo](https://example.com/a_b_(1).png "The wheel")','![Diagram](img/wiring diagram.png)','![Diagram](img/wiring.png)','[a file](docs/x_y.md) and [site](https://e.org/a_b_c?x=1&y=2) and <https://e.org/x>','`a*b` and ``a`b`` and `C:\\dir`',
  '**bold *both* bold** and *it* and ~~gone~~ and ***all***','snake_case_name and 5 \\* 3 and \\_not\\_ and \\[x\\]','\\# not a heading','\\- not a list','1\\. not a step','\\> not a quote','line one<br>line two','### Heading `code`\n\n#### Lower\n\ntext','<!-- keep me -->\n\ntext','---\n\nafter a rule','A < B & C > D "q"','\\<details> as text',
];
parts.text=async b=>{
  const {p,ctx,errors}=await start(b);
  const bad=await p.evaluate(all=>{const back=m=>{const d=document.createElement('div');d.innerHTML=hooks.Text.html(m,true);return hooks.Text.md(d)},page=m=>hooks.Text.html(m,false);return all.map(m=>{const x=back(m),y=back(x);return page(x)===page(m)&&x===y?null:{m,x,y,a:page(m),b:page(x)}}).filter(Boolean)},HARD);
  for(const x of bad)console.error(x);assert.equal(bad.length,0,'every piece of Markdown survives being edited');
  const same=await p.evaluate(all=>{const back=m=>{const d=document.createElement('div');d.innerHTML=hooks.Text.html(m,true);return hooks.Text.md(d)};return all.filter(m=>back(m)!==m)},HARD.filter(m=>!/Just|wiring diagram|^```js/.test(m)));
  assert.equal(same.length,2,'only spacing and quoting may differ: '+JSON.stringify(same));
  const html=await p.evaluate(()=>hooks.Text.html('[x](javascript:alert(1)) <script>alert(1)</script> <img src=x onerror=alert(1)> ![p](javascript:1) [q](https://a.b/"onmouseover="x) ![d](data:text/html;base64,xx)\n\n```"><b>\nx\n```'));
  assert.doesNotMatch(html,/<script|onerror=alert\(1\)>\s*<| href="javascript| src="javascript| src="data:text|<b>/);assert.equal(await p.evaluate(h=>{const d=document.createElement('template');d.innerHTML=h;return [...d.content.querySelectorAll('*')].flatMap(e=>[...e.attributes]).filter(a=>/^on/.test(a.name)).length},html),0);

  /* a whole guide */
  const r=await p.evaluate(()=>{const {Guide,GuideExample}=hooks,d=GuideExample(),a=Guide.write(d),e=Guide.read(a),c=Guide.write(e);return{same:a===c,a,n:[d.list.length,e.list.length],kinds:e.list.map(i=>e.secs[i].kind[0]+(e.secs[i].up?'q':'s')).join()===d.list.map(i=>d.secs[i].kind[0]+(d.secs[i].up?'q':'s')).join(),links:(a.match(/\]\(#[^)]+\)/g)||[]),dead:e.list.flatMap(i=>[...e.secs[i].md.matchAll(/\]\(#([^)]+)\)/g)].map(m=>m[1])).filter(k=>!e.secs[k])}});
  assert.ok(r.same);assert.deepEqual(r.n,[16,16]);assert.ok(r.kinds);assert.ok(r.links.includes('](#what-the-status-light-means)'),'links point at headings');assert.deepEqual(r.dead,[]);
  const read=(t)=>p.evaluate(t=>{const d=hooks.Guide.read(t,'File name');return d&&{title:d.title,front:d.front,boxes:d.list.map(i=>[(d.secs[i].up?'>':'')+d.secs[i].t,d.secs[i].g,d.secs[i].md])}},t);
  assert.deepEqual(await read('---\ntitle: x\n---\n\nMy guide\n===\n\nHello [there][1].\n\nFirst\n-----\n\n*In short*\n\ntext\n\n#### Small\n\n### Side `x`\n\n```\n## not a box\n```\n\n<details>\n<summary>S</summary>\n\n## inside\n\n</details>\n\n[1]: https://e.org/a\n'),
    {title:'My guide',front:'---\ntitle: x\n---',boxes:[['Introduction','','Hello [there](https://e.org/a).'],['First','In short','text\n\n### Small'],['>Side x','','```\n## not a box\n```\n\n<details>\n<summary>S</summary>\n\n### inside\n\n</details>']]});
  assert.deepEqual((await read('# A\n\n# B\n\n## C\n\n### D\n\n# E')).boxes.map(x=>x[0]),['B','>C','E']);assert.deepEqual((await read('just text')).boxes,[['Introduction','','just text']]);assert.equal(await read('  \n'),null);
  assert.deepEqual((await read('## constructor\n\n## __proto__\n\n## constructor')).boxes.map(x=>x[0]),['constructor','proto','constructor'],'odd names');
  assert.ok(await p.evaluate(()=>{const {Guide}=hooks,t='# T\n\n## A\n\n<details><summary>s</summary>\n\n#### In\n\n</details>\n\n#### Low\n\n##### Lower\n',a=Guide.write(Guide.read(t));return a===t&&Guide.write(Guide.read(a))===t}),'headings keep their level');
  /* a file from the mock-up */
  assert.deepEqual((await read('# M\n\n## One\n<!-- id: first; part: body; Operator: open -->\n\n*Gist*\n\nSee [two](#second-one)\n\n### Two\n<!-- id: second-one; side quest: instead; part: body -->\n\nx\n\n<!-- questions and tasks, used by the guide app\n{"flow":{}}\n-->\n')).boxes,[['One','Gist','See [two](#two)'],['>Two','','x']]);
  /* damaged guides are refused */
  for(const d of [null,[],{},{list:['a'],secs:{}},{list:[1],secs:{}},{list:['a','a'],secs:{a:{t:'x'}}},{schemaKind:'deck',list:[],secs:{}},{schemaVersion:9,list:[],secs:{}},{list:['x"y'],secs:{'x"y':{}}}])assert.equal(await p.evaluate(d=>{try{hooks.Guide.check(d);return 'taken'}catch(e){return 'no'}},d),'no',JSON.stringify(d));
  assert.deepEqual(errors,[]);await ctx.close();
};

/* ---- the map: writing in boxes and putting them in order */
parts.map=async b=>{
  const {p,ctx,errors,doc,box,item,shot,order}=await start(b);const type=t=>p.keyboard.type(t),key=k=>p.keyboard.press(k);
  await shot('gallery-first');await p.click('#gal-new');await shot('new');
  await type('Unpack');await key('Enter');await type('What is in the box');await key('Enter');await type('1. Open the lid');await key('Enter');await type('Lift it out');await key('Tab');await key('Enter');await type('by the handles');await key('Enter');await key('Enter');
  let d=await doc();assert.equal(d.secs[d.list[0]].t,'Unpack');assert.equal(d.secs[d.list[0]].g,'What is in the box');assert.match(d.secs[d.list[0]].md,/^1\. Open the lid\n   1\. Lift it out\n   2\. by the handles/);
  await p.waitForFunction(()=>document.querySelector('.paper h2')?.textContent==='Unpack'&&document.querySelectorAll('.paper ol ol li').length>=2);
  await p.click('.done');await box('Unpack').hover();await box('Unpack').locator('[data-add=next]').click();await key('Escape');assert.equal((await doc()).list.length,1,'an empty box goes away');
  await p.click('.ghost');await type('Connect');await key('Enter');await key('Enter');
  await type('/war');await p.waitForSelector('.slash');await key('Enter');await type('Mains voltage');await key('Enter');await key('Enter');await type('- [ ] Cover is on');await key('Enter');await type('Lamp is **green** now');await key('Enter');await key('Enter');await type('/tab');await key('Enter');await type('Lamp');await key('Tab');await type('Means');await key('Tab');await type('a|b');
  await shot('writing');await key('Escape');d=await doc();const c=Object.values(d.secs).find(s=>s.t==='Connect').md;
  assert.match(c,/^> \[!WARNING\]\n> Mains voltage\n\n/);assert.match(c,/- \[ \] Cover is on\n- \[ \] Lamp is \*\*green\*\* now/);assert.match(c,/\| Lamp \| Means \|\n\| --- \| --- \|\n\| a\\\|b \|/);

  /* side quests, by button, by drag and from the menu */
  await box('Connect').hover();await box('Connect').locator('[data-add=quest]').click();await type('No light?');await key('Escape');assert.equal(await order(),'Unpack,Connect,>No light?');
  await p.click('.ghost');await type('Pack away');await key('Escape');const mid=async t=>{const r=await box(t).boundingBox();return[r.x+90,r.y+20]};
  await p.waitForTimeout(300);let [x,y]=await mid('Pack away'),[tx,ty]=await mid('Unpack');await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+30,y-20,{steps:3});await p.mouse.move(tx+320,ty+20,{steps:8});await p.waitForSelector('.dropline.q:not([hidden])');await shot('dragging');await p.mouse.up();
  assert.equal(await order(),'Unpack,>Pack away,Connect,>No light?');await p.click('#undo');assert.equal(await order(),'Unpack,Connect,>No light?,Pack away');await key('Control+Shift+z');assert.equal(await order(),'Unpack,>Pack away,Connect,>No light?');
  await box('Pack away').click({button:'right'});await item('Move to the main path');assert.equal(await order(),'Unpack,Pack away,Connect,>No light?');await box('Connect').click({button:'right'});await item('Move up');assert.equal(await order(),'Unpack,Connect,>No light?,Pack away');
  await box('No light?').click({button:'right'});await item('Use instead of this step');assert.ok(await p.isVisible('.swap'));await p.click('.swap button:has-text("No light?")');
  await box('Connect').click();await key('Delete');assert.equal(await order(),'Unpack,Pack away');await p.click('#toast button:has-text("Undo")');assert.equal(await order(),'Unpack,Connect,>No light?,Pack away');
  /* a box opened while another is being written in, and one left empty on the way */
  await p.click('.ghost');await box('Unpack').dblclick();assert.equal(await order(),'Unpack,Connect,>No light?,Pack away');assert.equal(await p.locator('.ed').count(),1);
  /* a link to a box, one to the web, and undo inside the text */
  await p.click('.ed-b');await key('Control+End');await key('Enter');await type('See ');await p.click('.ed-bar [data-in=link]');await item('Connect');await type(' or ');await p.click('.ed-bar [data-in=link]');await item('A web page');await p.fill('#float-input','www.example.org/a_b');await key('Enter');
  d=await doc();assert.match(Object.values(d.secs)[0].md,/See \[Connect\]\(#[\w-]+\) or <https:\/\/www\.example\.org\/a_b>/);await p.waitForTimeout(1300);await type(' wrong');await key('Control+z');assert.doesNotMatch(Object.values((await doc()).secs)[0].md,/wrong/);await key('Control+y');assert.match(Object.values((await doc()).secs)[0].md,/wrong/);await key('Escape');
  await p.click('.paper a:has-text("Connect")');await p.waitForFunction(()=>{const h=[...document.querySelectorAll('.paper h2')].find(h=>h.textContent==='Connect').getBoundingClientRect();return h.top>90&&h.bottom<innerHeight});
  /* pasted Markdown turns into the real thing */
  await box('Pack away').dblclick();await p.click('.ed-b');await p.evaluate(()=>{const t=new DataTransfer();t.setData('text/plain','Intro\n\n- one\n- two\n\n```\ncode\n```');document.activeElement.dispatchEvent(new ClipboardEvent('paste',{clipboardData:t,bubbles:true,cancelable:true}))});assert.equal(Object.values((await doc()).secs).find(s=>s.t==='Pack away').md,'Intro\n\n- one\n- two\n\n```\ncode\n```');await key('Escape');
  /* everything is still there after a reload */
  await p.fill('#title','My bench');await key('Enter');await p.waitForTimeout(700);const was=await doc();await p.reload();const now=await doc();assert.equal(now.title,'My bench');assert.deepEqual(now.secs,was.secs);assert.deepEqual(now.list,was.list);
  assert.deepEqual(errors,[]);await ctx.close();
};
/* ---- the page, ticks, several guides, files */
parts.read=async b=>{
  const {p,ctx,errors,doc,item,shot}=await start(b);await p.click('.g-card[data-id=ex-crawler] .g-pic');await p.waitForSelector('.box');await p.waitForTimeout(350);await shot('both');
  await p.click('.qh:has-text("Battery care")');assert.ok(await p.isVisible('.qb:has-text("four hours")'));assert.match(await p.textContent('.route p'),/with 1 side quest/);await p.click('.qb .back');assert.equal(await p.locator('.qb').count(),0);
  await p.click('.swap button:has-text("First time")');assert.ok(await p.isVisible('.view :text("grey handles")'));await p.click('.swap button:has-text("Short")');
  await p.check('.paper input >> nth=1');await p.click('.paper a:has-text("status light")').catch(()=>{});await p.click('.view details summary');assert.ok(await p.isVisible('.view details[open]'));
  await p.click('#views [data-view=read]');await p.waitForTimeout(300);await shot('page');assert.equal(await p.locator('.board').count(),0);await p.waitForTimeout(400);await p.reload();assert.ok(await p.isChecked('.paper input >> nth=1'),'ticks are kept');assert.equal(await p.locator('.board').count(),0,'and how it was looked at');
  await p.click('#file');await item('Clear all ticks');assert.ok(!await p.isChecked('.paper input >> nth=1'));
  await p.click('#views [data-view=create]');await p.waitForTimeout(300);await shot('map');
  assert.equal(await p.evaluate(()=>{hooks.Views.create.update('all');return document.getAnimations().length}),0,'nothing moves when nothing changed');
  /* the text: changed, taken back, downloaded, opened as another guide */
  await p.click('#text');await shot('markdown');let t=await p.inputValue('#mdt');const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#mdsave')]);assert.equal(dl.suggestedFilename(),'Inspection crawler field guide.md');assert.equal(fs.readFileSync(await dl.path(),'utf8'),t);
  await p.fill('#mdt','# Short\n\n## Only\n\nx');await p.click('#mduse');let d=await doc();assert.equal(d.title,'Short');assert.equal(d.list.length,1);await p.click('#toast button:has-text("Undo")');assert.equal((await doc()).list.length,16);
  await p.click('#text');await p.fill('#mdt','');await p.click('#mdnew');assert.ok(await p.isVisible('#mdd #toast.show'),'the message shows over the dialog');await p.fill('#mdt','# Two\n\n## A\n\n![p](https://e.org/p.png)\n\n[f](a.pdf)');await p.click('#mdnew');assert.equal((await doc()).title,'Two');
  await p.click('#views [data-view=both]');await p.click('.paper a.gone');await p.waitForFunction(()=>/a\.pdf/.test(document.querySelector('#toast').textContent));
  const f=path.join(TMP,'pump_manual.md');fs.writeFileSync(f,'## Start\n\n1. Go\n\n### If it leaks\n\nTighten it');await p.click('#all');const [c]=await Promise.all([p.waitForEvent('filechooser'),p.click('#gal-open')]);await c.setFiles(f);await p.waitForFunction(()=>hooks.doc.title==='pump manual');
  await p.click('#all');assert.equal(await p.locator('.g-cards >> nth=0 >> .g-card').count(),3);await shot('gallery');await p.fill('#gal-find','leaks');assert.equal(await p.locator('.g-card').count(),1);await p.click('.g-hit');assert.equal((await doc()).title,'pump manual');
  await p.click('#file');await item('Delete this guide');assert.ok(await p.isVisible('#gallery'));await p.click('#toast button:has-text("Bring it back")');assert.equal(await p.evaluate(()=>hooks.Guide.list().length),3);await p.click('.g-name:has-text("Two")');
  await p.keyboard.press('Control+k');await p.keyboard.type('pump');await p.keyboard.press('Enter');await p.waitForFunction(()=>hooks.doc.title==='pump manual');
  /* the same guide in another tab */
  const q=await ctx.newPage();await q.goto('https://app.test/guidebook/');assert.equal((await doc(q)).title,'pump manual');await p.fill('#title','Pump');await p.keyboard.press('Enter');await q.waitForFunction(()=>hooks.doc.title==='Pump');
  /* storage that is full says so and loses nothing */
  await p.evaluate(()=>{Storage.prototype.setItem=()=>{throw new DOMException('full','QuotaExceededError')}});await p.fill('#title','Too much');await p.keyboard.press('Enter');await p.waitForSelector('#save-alert:has-text("Not saved")');
  /* the switcher has it */
  assert.deepEqual(errors,[]);await ctx.close();
};
parts.phone=async b=>{
  const {p,ctx,errors,doc,shot,item}=await start(b,{viewport:{width:390,height:800},hasTouch:true,isMobile:true});await shot('phone-gallery');await p.tap('.g-card[data-id=ex-crawler] .g-pic');await p.waitForSelector('.paper');assert.equal(await p.locator('.board').count(),0,'a phone starts with the page');await shot('phone-page');
  await p.tap('.qh >> nth=0');await p.tap('#views [data-view=create]');await p.waitForTimeout(300);await shot('phone-map');await p.tap('.box >> nth=1');await p.tap('.box >> nth=1');await p.waitForSelector('.ed');await p.waitForTimeout(400);await shot('phone-writing');
  await p.tap('.done');await p.tap('#more');await item('Guide ›');await shot('phone-menu');await p.keyboard.press('Escape');assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.tap('#more');await item('All guides');await p.tap('#gal-new');await p.keyboard.type('Quick note');await p.waitForTimeout(300);await shot('phone-new');assert.ok(await p.evaluate(()=>appBack()));assert.ok(await p.evaluate(()=>appBack()));assert.equal((await doc()).secs[(await doc()).list[0]].t,'Quick note');
  assert.deepEqual(errors,[]);await ctx.close();
};
parts.dark=async b=>{const {p,ctx,errors,shot}=await start(b,{colorScheme:'dark'});await p.click('.g-card[data-id=ex-crawler] .g-pic');await p.waitForSelector('.box');await p.dblclick('.box >> nth=0');await p.waitForTimeout(400);await shot('dark');assert.deepEqual(errors,[]);await ctx.close()};
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});let failed=0;
  try{await Promise.all(Object.entries(parts).filter(([n])=>!only||only===n).map(async([n,f])=>{try{await f(browser);console.log('ok',n)}catch(e){failed++;console.error('FAILED',n,e)}}))}finally{await browser.close();fs.rmSync(TMP,{recursive:true,force:true})}
  process.exit(failed?1:0);
})();
