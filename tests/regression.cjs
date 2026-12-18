// Run directly with Playwright installed. Only the test browser receives
// the test hooks, never a generated page or exported file.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');

async function main() {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH || undefined});
  try {
    const ctx = await browser.newContext({viewport:{width:1600,height:960}});
    ctx.setDefaultTimeout(10000);
    const errors = [];
    ctx.on('page', page => page.on('pageerror', err => errors.push(err.message)));
    const origin = 'http://app.test';
    await ctx.route(origin + '/**', route => {
      const path = new URL(route.request().url()).pathname;
      if (!['/','/sidequest/'].includes(path)) return route.fulfill({status:404});
      const hooks = path === '/' ? 'view,render,userParts,saveNow,runChecks,i2cAddress,railAnalysis,batteryRuntime,budgetTotals,evidenceArchive,quantity' :
        'build,PR,pbDecode,pbSplit,parseProto,pzScore,expertIssues,runTakes,runTotals,openDeck,changed,flushDeck,LIB,FILES,writeExport,session,wholeDeckRun,openHandout,traceGraph,walkSignal,lbToDiagram,diagramHTML,recoverCopies,loadDeck,showAssets';
      const html = readFileSync('app' + path + 'index.html','utf8');
      const body = html.replace(/\}\)\(\);\s*<\/script>\s*<\/body>/, 'window.testHooks={' + hooks + '};})();</script></body>');
      return route.fulfill({contentType:'text/html',body});
    });
    const lb = await ctx.newPage();
    await lb.goto(origin);
    const saved = await lb.evaluate(async () => {
      const { saveNow,i2cAddress,runChecks } = testHooks;
      await saveNow();
      const raw = Storage.prototype.setItem;
      Storage.prototype.setItem = function(k,v) {
        if (k === 'linkboard.index') throw Error('Quota full');
        raw.call(this,k,v);
      };
      const doc = Linkboard.doc, k = 'linkboard.doc.'+doc.id, before = localStorage.getItem(k);
      doc.title = 'new version';
      const ok = await saveNow(), status = document.querySelector('#save-state').textContent;
      const rollback = localStorage.getItem(k) === before;
      Storage.prototype.setItem = raw;
      const retry = await saveNow();
      const nodes = ['0x048','72'].map((addr,i) => ({id:'n'+i,name:'sensor'+i,x:i*300,y:0,ports:[{id:'p',type:'com-i2c',addr}]}));
      Linkboard.load({id:'test',nodes,edges:[{id:'l',from:'n0',to:'n1',fromPort:'p',toPort:'p',tag:'t'}],tags:[{id:'t',src:'com-i2c',name:'I2C'}]});
      return [ok,status,rollback,retry,runChecks().errors,['0x48','72','7:0x048','10:72','7:128','1024'].map(i2cAddress)];
    });
    assert.deepEqual(saved,[false,'Not saved',true,true,1,['7:72','7:72','7:72','10:72',null,null]]);
    console.log('PASS failed writes, rollback, retry and address checks');
    await ctx.route('http://other.test/**',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Host</title>'}));
    for (const trusted of [true,false]) {
      const parent = await ctx.newPage();
      await parent.goto(trusted ? origin : 'http://other.test/');
      const got = await parent.evaluate(async origin => {
        const frame = document.createElement('iframe');
        frame.src=origin+'/?mode=view';
        const loaded = new Promise(resolve => frame.onload=resolve);
        document.body.append(frame); await loaded;
        const reply = new Promise(resolve=>{
          window.addEventListener('message',e=>{
            if(e.source===frame.contentWindow && e.origin===origin && e.data.type==='doc') resolve(e.data.doc.id);
          });
          setTimeout(()=>resolve(null),500);
        });
        const send = m=>frame.contentWindow.postMessage({source:'linkboard-host',...m},origin);
        send({type:'load',doc:{id:'accepted',nodes:[],tags:[],edges:[]}});
        send({type:'load',doc:{id:'invalid',nodes:[{id:'loop',parent:'loop'}],tags:[],edges:[]}});
        send({type:'get',requestId:1});
        return reply;
      },origin);
      assert.equal(got,trusted?'accepted':null);
      await parent.close();
    }
    console.log('PASS trusted embedding, malformed drawings and unrelated origins');
    const p = await ctx.newPage(); await p.goto(origin+'/sidequest/');
    const results = await p.evaluate(() => {
      const {pbDecode,parseProto,pbSplit} = testHooks;
      const schema = parseProto('message Test { repeated fixed32 values = 1; string label = 2; repeated sfixed64 offset = 3; }');
      const decode = b => pbDecode(Uint8Array.from(b),schema.resolve('Test',''),schema)[0].value;
      const fails = fn => { try { fn(); return false; } catch { return true; } };
      return [decode([10,8,1,0,0,0,2,0,0,0]),decode([26,8,...Array(8).fill(255)]),
        fails(()=>decode([18,5,65])),fails(()=>decode([10,2,1,2,18,1,65])),
        fails(()=>pbSplit(Uint8Array.of(3,1),null,'delimited')),fails(()=>pbSplit(null,'0x121','hex'))];
    });
    assert.deepEqual(results,['[1, 2]','[-1]',true,true,true,true]);
    console.log('PASS packed numbers and truncated protobuf data');
    const deck = {id:'first',title:'Test',start:'a',scenes:[{id:'a',x:0,y:0,template:'questions',c:{title:'Hub',notes:'PrivateXYZ'},next:'b'},{id:'b',x:300,y:0,template:'title',c:{title:'End'}}]};
    const timing = await p.evaluate(d => {
      const t = testHooks;
      t.loadDeck(d);
      SideQuest.deck.title = 'Edited'; t.changed();
      t.loadDeck({...d,id:'second'});
      const run={visits:[{id:'a',ms:12000,qa:2000},{id:'a',ms:7000},{id:'a',ms:5000}]};
      const takes = t.runTakes(run);
      return [t.LIB.load('first').title, t.LIB.load('second').schemaVersion,takes.get('a'),takes.returns.get('a'),t.runTotals(run).get('a'),
        SideQuest.handoutHTML(t.wholeDeckRun(),{notes:false}).includes('PrivateXYZ'),t.openDeck({...d,schemaVersion:99}),SideQuest.deck.id];
    },deck);
    assert.deepEqual(timing,['Edited',1,10000,[7000,5000],24000,false,false,'second']);
    const popup = p.waitForEvent('popup');
    await p.evaluate(()=>testHooks.openHandout(testHooks.wholeDeckRun()));
    const h = await popup;
    await h.locator('.notes-toggle').click();
    const dl = h.waitForEvent('download'); await h.getByText('Download this page').click();
    assert.ok(!readFileSync(await (await dl).path(),'utf8').includes('PrivateXYZ')); await h.close();
    console.log('PASS deck switching, schema guard, timing and downloaded handout privacy');
    const puzzle = await p.evaluate(() => {
      const {traceGraph,walkSignal,lbToDiagram,diagramHTML,pzScore,expertIssues} = testHooks;
      const nodes = ['a','b'].map((id,i) => ({id,x:i*260,y:0,w:100,h:80,name:id,shape:'chip',ports:[{id:'p',name:'Power',type:i?'pwr-3v3':'pwr-5v',dir:i?'in':'out'}]}));
      const edge = {id:'e',tag:'t',from:'a',to:'b',fromPort:'p',toPort:'p',arrow:'end'};
      const doc = {nodes,edges:[edge,{...edge,id:'e2',tag:'u',arrow:'both'}],tags:[{id:'t',src:'pwr-5v',name:'Power'},{id:'u',src:'com-uart',name:'UART'}]};
      const s = {level:'expert',c:{diagram:lbToDiagram(doc,'diagram')}};
      const w = {a:'a',b:'b',pa:'p',pb:'p',kind:'Power',direction:'end'};
      const score = wires => pzScore(s,{wires}).right;
      const report = [score([w,w]),score([{...w,pa:''}]),score([{...w,a:'b',b:'a'}]),expertIssues(s,{wires:[w]}).some(x=>x.key.startsWith('volt:'))];
      s.level='engineering'; report.push(score([{...w,pa:''},{...w,kind:'UART',direction:'both'}]));
      doc.edges = [{...edge,route:'bus',bus:{axis:'h',pos:170,cap:'term'}}];
      const html = diagramHTML(lbToDiagram(doc,'diagram'),false);
      return [...report,html.includes('native-shape'),html.match(/class="cap"/g)?.length];
    });
    assert.deepEqual(puzzle,[1,0,0,true,2,true,2]);
    console.log('PASS parallel links, direction, port grading, voltage rules and bus geometry');
    const missing = await p.evaluate(async () => {
      const s = SideQuest.deck.scenes[0];
      s.c.doc = {name:'absent.step',fileId:'missing'};
      await testHooks.writeExport('view');
      delete s.c.doc;
      return document.querySelector('#toast').textContent;
    });
    assert.match(missing,/absent.step/);
    const json = p.waitForEvent('download');
    await p.evaluate(async () => {
      const t=testHooks;
      const id=await t.FILES.put(new Blob(['hello'],{type:'text/plain'}));
      SideQuest.deck.scenes[0].c.doc={name:'file.txt',fileId:id};t.changed();t.flushDeck();
      await t.writeExport('json');
    });
    const data = JSON.parse(readFileSync(await (await json).path(),'utf8'));
    assert.equal(Object.values(data._files)[0],'data:text/plain;base64,aGVsbG8=');
    await p.evaluate(()=>testHooks.showAssets());
    await p.getByText(/file.txt ·/).waitFor();
    await p.getByRole('button',{name:'Close',exact:true}).last().click();
    await p.evaluate(()=>testHooks.recoverCopies('deck',testHooks.loadDeck));
    await p.locator('dialog button').filter({hasText:'Open as copy'}).first().click();
    assert.match(await p.evaluate(()=>SideQuest.deck.title),/recovered/);
    const q = await ctx.newPage(); await q.goto(origin+'/sidequest/');
    assert.notEqual(await p.evaluate(()=>testHooks.session),await q.evaluate(()=>testHooks.session));
    console.log('PASS portable attachments, storage inventory, recovery and separate presenter sessions');
    const dialogPage = await ctx.newPage();
    await dialogPage.goto(origin+'/sidequest/');
    await dialogPage.evaluate(() => {
      const boxes = ['a','b'].map((id,i) => ({id,label:id,x:300+600*i,y:400,w:200,h:90}));
      const links = [{id:'e',from:'a',to:'b',label:'Power',arrow:true},{id:'f',from:'a',to:'b',label:'Data',arrow:false}];
      testHooks.loadDeck({id:'grading',title:'Puzzle',start:'g',scenes:[{id:'g',x:0,y:0,template:'diagram',puzzle:true,level:'engineering',c:{title:'Connect',diagram:{boxes,links}}}]});
      SideQuest.present('g');
    });
    const connect = async (kind,dir) => {
      await dialogPage.locator('#pbox [data-bid=a]').dragTo(dialogPage.locator('#pbox [data-bid=b]'));
      await dialogPage.selectOption('dialog [name=kind]',kind);
      await dialogPage.selectOption('dialog [name=direction]',dir);
      await dialogPage.getByText('Add wire',{exact:true}).click();
    };
    await connect('Power','end');
    await connect('Data','none');
    await dialogPage.click('[data-pz=check]');
    await dialogPage.locator('.pzbar.done').waitFor();
    assert.equal(await dialogPage.locator('#pbox .pzw.right').count(),2);
    console.log('PASS two separate wires between the same boxes in the live puzzle');
    await dialogPage.keyboard.press('p');
    const audienceEvent = dialogPage.waitForEvent('popup');
    await dialogPage.click('[data-pcmd=audience]');
    const audience = await audienceEvent;
    await audience.waitForFunction(()=>window.SideQuest?.deck?.id === 'grading');
    await q.evaluate(()=>{ testHooks.loadDeck({id:'different',title:'Other',start:'other',scenes:[{id:'other',template:'title',x:0,y:0,c:{title:'Other'}}]});SideQuest.present('other'); });
    await audience.waitForTimeout(250);
    assert.equal(await audience.evaluate(()=>SideQuest.deck.id),'grading');
    await audience.close();
    await dialogPage.close();
    console.log('PASS audience remains on its presenter when another deck starts');
    const wiring = await ctx.newPage();
    await wiring.goto(origin+'/?example=trace');
    const trace = wiring.locator('.trace-panel');
    await trace.waitFor();
    assert.equal(await trace.locator('[data-trace-next]').count(),2);
    assert.deepEqual(await wiring.locator('text.siglbl.traced').allTextContents(),['SDA','SDA']);
    const original = await wiring.evaluate(()=>Linkboard.doc);
    await trace.locator('[data-trace-next]').first().click();
    assert.deepEqual(await wiring.evaluate(()=>Linkboard.doc),original);
    assert.match(await trace.innerText(),/5 boxes/);
    const pins = trace.getByLabel('Pin on J2',{exact:true});
    for (let i=0;i<2;i++) {
      await pins.nth(i).fill('5');
      await pins.nth(i).press('Tab');
    }
    assert.equal(await trace.locator('[data-trace-back]').count(),0);
    await wiring.evaluate(()=>testHooks.saveNow());
    await wiring.reload();
    await wiring.locator('[data-node]').filter({hasText:'Controller'}).last().click();
    await trace.locator('[data-trace]').filter({hasText:'SDA'}).first().click();
    assert.match(await trace.innerText(),/5 boxes/);
    const tracedDrawing = await wiring.evaluate(()=>Linkboard.doc);
    await wiring.keyboard.press('Escape');
    assert.equal(await wiring.locator('text.siglbl.traced').count(),0);
    await wiring.close();

    const talk = await ctx.newPage();
    await talk.goto(origin+'/sidequest/?demo=lecture&slide=3');
    const paths = await talk.evaluate(d => {
      const {traceGraph,walkSignal,lbToDiagram} = testHooks;
      const links = lbToDiagram(d,'diagram').links;
      const run = list => {
        const graph = traceGraph(list,l=>l.signals);
        const key = [...graph.rows.values()].find(r=>r.signal.name === 'SDA').key;
        const path = walkSignal(graph,key);
        return [path.nodes.size,path.options.size];
      };
      const a = run(links);
      links[1].ghost = true;
      const b = run(links);
      const edge = (id,from,to,port='P') => ({id,from,to,fromPort:port,toPort:port,signals:[{name:'SDA'},{name:'SCL'}]});
      const c = run([edge('1','A','B'),edge('2','B','C'),edge('3','C','A'),edge('4','B','D','Q'),edge('5','X','Y')]);
      return [a,b,c];
    },tracedDrawing);
    assert.deepEqual(paths,[[5,1],[2,0],[3,1]]);
    console.log('PASS independent lanes, pin mappings, preview, persistence, filtered diagrams and cycles');
    await talk.locator('[data-cmd=present-start]').first().click({modifiers:['Shift']});
    await talk.keyboard.press('i');
    await talk.click('#pbox [data-bid=ecu]');
    await talk.click('[data-follow]');
    assert.equal(await talk.locator('#pbox .dbox.hl').count(),2);
    await talk.click('[data-reveal-path]');
    assert.equal(await talk.locator('#pbox .dbox.hl').count(),6);
    await talk.keyboard.press('p');
    const tracePopup = talk.waitForEvent('popup');
    await talk.click('[data-pcmd=audience]');
    const screen = await tracePopup;
    await screen.locator('#pbox .trace-source').waitFor();
    assert.equal(await screen.locator('#pbox .dbox.hl').count(),6);
    await talk.click('[data-clear-path]');
    await screen.locator('#pbox .trace-source').waitFor({state:'detached'});
    assert.equal(await talk.locator('#pbox .dbox.hl').count(),0);
    await screen.close();
    await talk.close();
    console.log('PASS CAN trace, endpoint reveal, late audience and reset');
    {
    const rev = await ctx.newPage();
    await rev.goto(origin+'/?example=revisions');
    const viewer = rev.frameLocator('.rev-compare iframe');
    await viewer.locator('aside button').first().waitFor();
    const search = viewer.locator('[type=search]');
    await search.fill('pin 3 → 5');
    assert.equal(await viewer.locator('aside button').count(),2);
    await search.fill('');
    await viewer.locator('#layout').press('Space');
    assert.doesNotMatch(await viewer.locator('aside').innerText(),/Position 1030/);
    await viewer.getByText('Overlay',{exact:true}).click();
    await viewer.locator('main.overlay').waitFor();
    await viewer.locator('aside button').first().click();
    const cameras = await viewer.locator('section svg').evaluateAll(els=>els.map(el=>el.getAttribute('viewBox')));
    assert.equal(cameras[0],cameras[1]);
    const reviewEvent = rev.waitForEvent('popup');
    await rev.click('[data-review]');
    const review = await reviewEvent;
    await review.waitForFunction(()=>window.SideQuest?.deck?.title.includes('Rev A → Rev B'));
    const deck = await review.evaluate(()=>SideQuest.deck);
    const hub = deck.scenes.find(s=>s.template==='questions');
    const comparison = deck.scenes.find(s=>s.template==='document');
    assert.equal(comparison.next,hub.id);
    assert.equal(deck.scenes.filter(s=>s.template==='diagram').length,2);
    assert.match(deck.scenes.find(s=>s.c.title==='Signal paths to review').c.body,/Humidity sensor/);
    await review.evaluate(id=>SideQuest.present(id),comparison.id);
    await review.frameLocator('#pbox iframe').getByText('Fit both').waitFor();
    await review.close();
    await rev.click('[data-cmd=close-dlg]');
    await rev.reload();
    await rev.click('[data-cmd=revisions]');
    await rev.fill('[name=revision]','Bench baseline');
    await rev.fill('[name=author]','Reviewer');
    await rev.click('.rev-form button');
    await rev.getByText('Saved Bench baseline',{exact:true}).waitFor();
    assert.equal(await rev.locator('.rev-history article').count(),3);
    await rev.locator('[data-release]').first().click();
    await rev.locator('.rev-history').getByText('Bench baseline · released',{exact:true}).last().waitFor();
    rev.on('dialog',d=>d.accept(d.type()==='prompt'?'Fixture branch':undefined));
    await rev.locator('[data-restore]').last().click();
    await rev.locator('#dlg').waitFor({state:'hidden'});
    assert.ok(await rev.evaluate(()=>Linkboard.doc.nodes.some(n=>n.name==='Test socket')));
    await rev.click('[data-cmd=revisions]');
    await rev.locator('.rev-history').getByText('Before restoring Rev A',{exact:true}).last().waitFor();
    await rev.locator('[data-branch]').first().click();
    await rev.locator('#dlg').waitFor({state:'hidden'});
    await rev.reload();
    await rev.waitForFunction(()=>window.Linkboard?.doc?.title==='Fixture branch');
    assert.ok(await rev.evaluate(()=>Linkboard.doc.nodes.some(n=>n.name==='Humidity sensor')));
    await rev.close();
    console.log('PASS revisions, comparison, release labels, protected restore, branch and editable change review');
    }
    {
      const page=await ctx.newPage();
      await page.goto(origin+'/?example=budget');
      const result=page.locator('.budget-grid tbody tr').first();
      assert.match(await result.innerText(),/0.099165 W/);
      await page.selectOption('#condition','Maximum');
      assert.match(await result.innerText(),/0.284295 W .*OVER/);
      const paste=text=>page.locator('[data-r="2"][data-c="0"]').evaluate((el,v)=>{
        const clipboardData=new DataTransfer();
        clipboardData.setData('text/plain',v);
        el.dispatchEvent(new ClipboardEvent('paste',{clipboardData,bubbles:true,cancelable:true}));
      },text);
      await paste('5 V\tbad');
      assert.match(await result.innerText(),/0.284295 W/);
      await paste('5000 mV\t0.01 A');
      assert.match(await result.innerText(),/0.070295 W/);
      await page.selectOption('#metric','current');
      assert.match(await result.innerText(),/Check rails/);
      await page.selectOption('#metric','power');
      await page.click('#budget-overlay');
      await page.locator('[data-node]').filter({hasText:'Controller'}).last().click();
      await page.locator('summary').filter({hasText:'Evidence'}).click();
      await page.fill('#finding','Verify trace margin');
      await page.setInputFiles('#proof',{name:'private.bin',mimeType:'application/octet-stream',buffer:Buffer.from('secret bytes')});
      await page.click('[data-proof]');
      await page.waitForFunction(()=>Linkboard.doc.nodes.some(n=>n.evidence?.length));
      await page.locator('summary').filter({hasText:'Evidence'}).click();
      const file=page.waitForEvent('download');
      await page.click('[data-download]');
      assert.equal(readFileSync(await (await file).path()).toString(),'secret bytes');
      const archive=page.waitForEvent('download');
      await page.evaluate(()=>testHooks.evidenceArchive());
      const copy=await ctx.newPage();
      await copy.goto(origin+'/');
      await copy.setInputFiles('#file-in',{name:'copy.evidence.json',mimeType:'application/json',buffer:readFileSync(await (await archive).path())});
      await copy.waitForFunction(id=>Linkboard.doc?.id!==id && Linkboard.doc?.nodes.some(n=>n.evidence?.length),await page.evaluate(()=>Linkboard.doc.id));
      assert.notEqual(await copy.evaluate(()=>Linkboard.doc.id),await page.evaluate(()=>Linkboard.doc.id));
      await copy.locator('[data-node]').filter({hasText:'Controller'}).last().click();
      await copy.locator('summary').filter({hasText:'Evidence'}).click();
      const restored=copy.waitForEvent('download');
      await copy.click('[data-download]');
      assert.equal(readFileSync(await (await restored).path()).toString(),'secret bytes');
      await copy.close();
      await page.click('[data-cmd=budget]');
      page.once('dialog',d=>d.accept());
      await page.selectOption('#currency','EUR');
      assert.equal(await page.evaluate(()=>testHooks.quantity('cost','€4',1)),4);
      assert.equal(await page.evaluate(()=>Linkboard.doc.nodes.find(n=>n.name==='J1').budget.cost),'0.6');
      const popup=page.waitForEvent('popup');
      await page.click('#budget-review');
      const review=await popup;
      await review.waitForFunction(()=>window.SideQuest?.deck?.scenes.some(s=>s.c.body?.includes('Verify trace margin')));
      assert.doesNotMatch(await review.evaluate(()=>JSON.stringify(SideQuest.deck)),/private.bin|secret bytes/);
      await page.click('#budget-overlay');
      const drawing=await page.evaluate(()=>{testHooks.saveNow();return Linkboard.doc});
      await review.evaluate(d=>{
        const {build,lbToDiagram,loadDeck}=testHooks;
        const deck=build('Probe test','midnight',[
          {k:'map',t:'diagram',next:'logic',c:{lb:d.id,title:'Wiring',diagram:lbToDiagram(d,'diagram')}},
          {k:'logic',t:'signal',next:'messages',c:{title:'Capture'}},
          {k:'messages',t:'proto',c:{title:'Messages'}}]);
        loadDeck(deck);
      },drawing);
      const scene=await review.evaluate(()=>SideQuest.deck.start);
      await review.goto(origin+'/sidequest/?scene='+scene);
      await review.click('[data-link-viewers]');
      const dialog=review.locator('.probe-dialog');
      await dialog.locator('#source').selectOption({label:'Controller'});
      await dialog.locator('#focus').selectOption({label:'SDA'});
      await dialog.locator('button.primary').click();
      await dialog.locator('#target').selectOption({label:'Messages'});
      await dialog.locator('#focus').selectOption({index:1});
      await dialog.locator('button.primary').click();
      await dialog.locator('form button').click();
      assert.equal(await review.evaluate(()=>{testHooks.flushDeck();return SideQuest.deck.scenes[0].c.probes.length}),2);
      await page.click('[data-viewers]');
      const link=page.locator('#linked-viewers a').first();
      const jump=page.waitForEvent('popup');
      await link.click();
      const viewer=await jump;
      await viewer.locator('#pbox > .slide .dv.live rect[opacity=".19"]').waitFor();
      await viewer.waitForFunction(()=>!testHooks.PR.busy);
      await viewer.selectOption('#pbox .probe-back','0');
      await viewer.locator('#pbox .itip.locked [data-probe="1"]').click();
      await viewer.locator('#pbox > .slide .pbrow.on').first().waitFor();
      await viewer.close(); await review.close(); await page.close();
      console.log('PASS budgets, atomic paste, evidence privacy and linked capture / protobuf navigation');
    }
    {
      const rail=await ctx.newPage();
      await rail.goto(origin+'/?example=rails');
      const root=rail.locator('.rail-demand').first();
      assert.match(await root.innerText(),/35.948 mA/);
      assert.match(await rail.locator('.rail-heading [role=status]').innerText(),/0.43137 W/);
      await rail.selectOption('#condition','Maximum');
      assert.match(await root.innerText(),/179.74 mA .*OVER/);
      assert.match(await rail.locator('.rail-heading [role=status]').innerText(),/2.1569 W/);
      await rail.click('#budget-overlay');
      assert.match(await rail.locator('#canvas').textContent(),/12 V · 179.74 mA/);
      const stats=await rail.evaluate(()=>{
        const d=Linkboard.doc, [s,a,b,c]=d.nodes;
        const root=()=>testHooks.railAnalysis(1).rows.get(s.id);
        const watts=testHooks.budgetTotals('power',1).get(null).value;
        b.rail={role:'linear',iq:'1 mA'};
        const linear=root().output;
        const extra={...c,id:'other',budget:{current:'100'},rail:{role:'load'}};
        d.nodes.push(extra);
        d.edges[2].taps=[{node:'other'}];
        const branch=root().output;
        extra.budget={};
        const missing=root().issues;
        extra.budget={current:'20 mA'};
        d.edges[2].taps=[];
        const second={...s,id:'second',budget:{voltage:'12 V'}};
        d.nodes.push(second);
        d.edges.push({...d.edges[0],id:'independent',from:second.id,to:extra.id});
        const separate=testHooks.railAnalysis(1).rows;
        if(separate.get(second.id).output!==20 || Math.abs(separate.get(s.id).output-linear)>1e-8) throw Error('Independent supplies combined');
        d.edges[0].from=b.id;
        const cycle=testHooks.railAnalysis(1).rows.get(a.id).issues;
        return {watts,linear,branch,missing,cycle};
      });
      assert.ok(Math.abs(stats.watts-.33/.9/.85)<1e-9);
      assert.ok(Math.abs(stats.linear-101*5/12/.85)<1e-9);
      assert.ok(Math.abs(stats.branch-201*5/12/.85)<1e-9);
      assert.ok(stats.missing.length && stats.cycle.length);
      await rail.close();
      console.log('PASS cascaded switching and linear regulators, branched loads, overloads, missing inputs and cycles');
    }
    {
      const page=await ctx.newPage();
      await page.goto(origin+'/?example=distribution');
      const submit=async (action,values)=>{
        await page.click('[data-plan="'+action+'"]');
        for(const [key,v] of Object.entries(values)) {
          const f=page.locator('.rail-form [name="'+key+'"]');
          if(key==='mode' || key==='kind') await f.selectOption(v);
          else await f.fill(v);
        }
        await page.click('.rail-form [type=submit]');
        await page.locator('.rail-form').waitFor({state:'detached'});
      };
      const demand=()=>page.locator('.rail-demand').allTextContents();
      assert.match((await demand())[1],/213.43 mA .*250 mA/);
      await page.click('[data-plan="pick-3"]');
      assert.match(await page.locator('.rail-est').innerText(),/40 mA/);
      await submit('device',{item:'Extra sensor',amount:'10'});
      assert.match(await page.locator('.rail-est').innerText(),/30 mA/);
      assert.equal((await demand())[3],'150 mA');
      await submit('estimate',{mode:'extra',amount:'100'});
      assert.equal((await demand())[3],'220 mA');
      await submit('estimate',{mode:'whole',amount:'100'});
      assert.equal((await demand())[3],'120 mA');
      assert.match(await page.locator('.rail-est').innerText(),/exceeds/);
      await page.click('[data-plan=clear]');
      await submit('source',{item:'Aux',voltage:'48VDC'});
      await submit('regulator',{item:'Logic',voltage:'3V3',max:'250',eff:'90'});
      await submit('estimate',{amount:'90'});
      assert.match((await demand()).at(-1),/90 mA .*250 mA/);
      await submit('device',{item:'CAN',amount:'75'});
      assert.match((await demand()).at(-1),/90 mA .*250 mA/);
      const result=await page.evaluate(()=>{
        const rows=[...testHooks.railAnalysis(2).rows.values()];
        return {issues:rows.flatMap(r=>r.issues),power:testHooks.budgetTotals('power',2).get(null).value,
          watts:rows.filter(r=>r.role==='source').reduce((a,r)=>a+r.watts,0)};
      });
      assert.deepEqual(result.issues,[]);
      assert.ok(Math.abs(result.power-result.watts)<1e-8);
      await page.close();
      console.log('PASS supply-first editing, whole-rail and additional estimates, independent feeds and power totals');
    }
    {
      const p=await ctx.newPage();
      await p.goto(origin+'/?example=distribution');
      await p.click('#dlg [data-cmd=close-dlg]');
      const ids=await p.evaluate(()=>{
        const d=Linkboard.doc, [source,buck,five,three,speaker,can,led]=d.nodes;
        const shared=d.edges.find(e=>e.to===can.id);
        shared.taps=[{node:led.id}];
        d.edges=d.edges.filter(e=>e.to!==led.id);
        const device={...speaker,id:'device',name:'New load',x:40,y:360,rail:null,budget:{}};
        d.nodes.push(device);
        Linkboard.load(d);
        return {five:five.id,three:three.id,buck:buck.id,speaker:speaker.id,can:can.id,led:led.id,shared:shared.id};
      });
      const box=id=>p.locator('#canvas [data-node="'+id+'"]');
      const rail=p.locator('#insp [data-box-rail]');
      const feed=id=>p.evaluate(id=>Linkboard.doc.edges.filter(e=>e.to===id || e.taps?.some(t=>t.node===id)).map(e=>e.from),id);
      await box('device').click({button:'right'});
      await p.locator('#menu button').filter({hasText:'Power rail'}).click();
      await p.locator('#menu button').filter({hasText:'5 V regulator'}).click();
      assert.deepEqual(await feed('device'),[ids.five]);
      await p.fill('[data-load-entry]','25');
      await p.keyboard.press('Tab');
      assert.equal(await p.evaluate(id=>testHooks.railAnalysis(2).rows.get(id).output,ids.five),270);
      await rail.selectOption(ids.buck);
      assert.deepEqual(await feed('device'),[ids.buck]);
      await p.click('[data-cmd=undo]');
      assert.deepEqual(await feed('device'),[ids.five]);
      await rail.selectOption('disconnect');
      assert.deepEqual(await feed('device'),[]);
      await box(ids.can).click({position:{x:30,y:10}});
      await rail.selectOption(ids.three);
      assert.deepEqual(await feed(ids.can),[ids.three]);
      assert.deepEqual(await feed(ids.led),[ids.five]);
      assert.equal(await p.evaluate(id=>Linkboard.doc.edges.find(e=>e.id===id).to,ids.shared),ids.led);
      await box(ids.buck).click();
      assert.equal(await rail.locator('option[value="'+ids.three+'"]').count(),0);
      await box('device').click();
      await rail.selectOption('source');
      await p.fill('.rail-form [name=voltage]','24 V');
      await p.click('.rail-form [type=submit]');
      await box(ids.speaker).click();
      await rail.selectOption('device');
      assert.deepEqual(await feed(ids.speaker),['device']);
      await p.evaluate(()=>testHooks.saveNow());
      await p.reload();
      await box(ids.speaker).click();
      assert.equal(await rail.inputValue(),'device');
      await box(ids.led).click({modifiers:['Shift'],position:{x:28,y:12}});
      await rail.selectOption(ids.five);
      assert.deepEqual(await feed(ids.speaker),[ids.five]);
      assert.deepEqual(await feed(ids.led),[ids.five]);
      await p.click('[data-cmd=undo]');
      assert.deepEqual(await feed(ids.speaker),['device']);
      assert.deepEqual(await feed(ids.led),[ids.five]);
      await p.close();
      console.log('PASS box rail menu, load entry, undo, shared branch moves, cycle prevention and persistence');
    }
    {
      const p=await ctx.newPage();
      await p.goto(origin+'/?example=power');
      const buses=p.locator('#canvas .pill[data-agg]');
      await buses.first().waitFor();
      const stats=()=>p.evaluate(()=>{
        const d=Linkboard.doc, n=d.nodes.find(x=>x.name==='Sensors');
        const a=testHooks.railAnalysis(2);
        const five=d.nodes.find(x=>x.name==='5 V regulator');
        return {boxes:d.nodes.length,edges:d.edges.length,
          feeds:d.edges.filter(e=>e.to===n.id && e.planner).length,
          input:a.rows.get(n.id).inputs.map(r=>r.input),
          power:testHooks.budgetTotals('power',2).get(n.id).value,
          total:testHooks.budgetTotals('power',2).get(null).value,
          five:a.rows.get(five.id).output};
      });
      const before=await stats();
      assert.equal(before.boxes,9);
      assert.equal(before.feeds,2);
      assert.deepEqual(before.input,[30,25]);
      assert.ok(Math.abs(before.power-.224)<1e-8 && Math.abs(before.total-3)<1e-8);
      assert.equal(await buses.count(),3);
      await buses.filter({hasText:'270 mA'}).click();
      await p.locator('#menu button').filter({hasText:'Sensors'}).click();
      await p.locator('#canvas .edge.sel').waitFor();
      await p.click('[data-cmd=power-visibility]');
      assert.equal(await buses.count(),0);
      assert.equal(await p.locator('#canvas .edge').count(),3);
      assert.match(await p.locator('#canvas').textContent(),/I2C/);
      assert.deepEqual(await stats(),before);
      await p.click('[data-cmd=power-visibility]');
      await p.click('[data-cmd=menu-route]');
      await p.locator('#menu button').filter({hasText:'Shared power buses'}).click();
      assert.equal(await buses.count(),0);
      assert.equal(await p.locator('#canvas .edge').count(),before.edges);
      await p.click('[data-cmd=undo]');
      assert.equal(await buses.count(),3);
      await p.locator('#canvas [data-node]').filter({hasText:'Sensors'}).click();
      await p.locator('[data-input-edge]').filter({hasText:'Analogue'}).click();
      await p.fill('.rail-form [name=amount]','40 mA');
      await p.click('.rail-form .primary');
      assert.equal((await stats()).five,285);
      await p.click('[data-input-edge=""]');
      await p.fill('.rail-form [name=label]','Reference');
      await p.selectOption('[name=parentRail]',{index:1});
      await p.selectOption('.rail-form [name=unit]','power');
      await p.fill('.rail-form [name=amount]','120 mW');
      await p.click('.rail-form .primary');
      assert.deepEqual((await stats()).input,[30,40,10]);
      await p.evaluate(()=>testHooks.saveNow());
      await p.reload();
      await p.waitForFunction(()=>window.Linkboard?.doc?.nodes.length===9);
      assert.deepEqual((await stats()).input,[30,40,10]);
      await p.click('[data-cmd=budget]');
      await p.selectOption('#metric','rails');
      await p.click('[data-plan=pick-2]');
      assert.match(await p.locator('.rail-host').innerText(),/Sensors · Analogue/);
      await p.click('[data-plan=pick-3]');
      assert.match(await p.locator('.rail-host').innerText(),/Sensors · Logic/);
      await p.click('#dlg [data-cmd=close-dlg]');
      await p.locator('#canvas [data-node]').filter({hasText:'Sensors'}).click();
      await p.locator('[data-input-edge]').filter({hasText:'Logic'}).click();
      await p.click('.rail-form [data-remove]');
      assert.deepEqual((await stats()).input,[40,10]);
      await p.click('[data-cmd=budget]');
      await p.selectOption('#metric','rails');
      await p.click('[data-plan=pick-3]');
      await p.click('[data-plan=input]');
      await p.selectOption('.rail-form [name=deviceId]',{label:'Sensors'});
      await p.fill('.rail-form [name=amount]','11 mA');
      await p.click('.rail-form .primary');
      assert.deepEqual((await stats()).input,[40,10,11]);
      assert.equal((await stats()).boxes,9);
      await p.close();
      console.log('PASS shared rail routing, power visibility, branch picking, per-input load edits, persistence and removal');
    }
    {
      const p=await ctx.newPage();
      await p.goto(origin+'/?example=runtime');
      const bar=p.locator('#rail-controls');
      await bar.waitFor();
      const width=()=>p.locator('#canvas .edge .line').evaluateAll(lines=>lines.map(l=>+l.getAttribute('stroke-width')));
      const mode=bar.locator('.profile-select');
      await mode.selectOption('Peak');
      assert.match(await bar.innerText(),/3 W input/);
      const peak=await width();
      await mode.selectOption('Sleep');
      const sleep=await width();
      assert.ok(peak.some((v,i)=>v>sleep[i]));
      await mode.selectOption('Peak');
      await bar.locator('.flow-select').selectOption('ma');
      assert.notDeepEqual(await width(),peak);
      await mode.selectOption('Normal');
      const inputs=()=>p.evaluate(()=>[0,1,2].map(i=>{
        const s=Linkboard.doc.nodes.at(-1);
        return testHooks.railAnalysis(i,'Normal').rows.get(s.id).inputs.map(r=>r.input);
      }));
      assert.deepEqual(await inputs(),[[15,5],[15,10],[15,15]]);
      await bar.locator('button').click();
      await p.click('[data-plan=battery]');
      const dialog=p.locator('.power-dialog[open]');
      const result=dialog.locator('[role=status]');
      assert.match(await result.innerText(),/81.6 Wh usable · 0.19052 W average · 428.31 h/);
      await dialog.locator('[name=unit]').selectOption('mAh');
      await dialog.locator('[name=capacity]').fill('2000');
      for(const m of ['Sleep','Startup','Normal','Peak']) await dialog.locator('[name='+m+']').fill('0');
      assert.match(await result.innerText(),/at least one mode/);
      await dialog.locator('[name=Peak]').fill('60');
      assert.match(await result.innerText(),/3 W average · 27.2 h/);
      await dialog.locator('[name=unit]').selectOption('Wh');
      await dialog.locator('[name=capacity]').fill('30');
      assert.match(await result.innerText(),/8.5 h/);
      await dialog.locator('.primary').click();
      await p.click('#edit-profiles');
      const analog=dialog.getByLabel('Sensors · Analogue Normal');
      await analog.fill('-10');
      await dialog.locator('.primary').click();
      assert.match(await dialog.locator('[role=alert]').innerText(),/Check Sensors/);
      await analog.fill('50 mW');
      await dialog.getByLabel('Sensors · Logic Normal').fill('');
      await dialog.locator('.primary').click();
      assert.deepEqual(await inputs(),[[30,10],[30,10],[30,10]]);
      await p.evaluate(()=>testHooks.saveNow());
      await p.reload();
      await p.waitForFunction(()=>window.Linkboard?.doc?.nodes.length===9);
      assert.deepEqual(await inputs(),[[30,10],[30,10],[30,10]]);
      assert.equal(await p.evaluate(()=>Linkboard.doc.nodes[0].rail.battery.capacity),30);
      const checks=await p.evaluate(()=>{
        const b={unit:'Wh',capacity:10,usable:100,seconds:{Normal:1}};
        const calc=watts=>testHooks.batteryRuntime([{mode:'Normal',watts,v:5,overload:['Buck']}],b);
        return [calc(0).hours,calc(null).error,calc(1).warnings[0]];
      });
      assert.equal(checks[0],null);
      assert.match(checks[1],/incomplete/);
      assert.match(checks[2],/over capacity on Buck/);
      await p.close();
      console.log('PASS profile flow widths, per-input overrides, battery cycle, units, warnings and persistence');
    }
    {
      const p=await ctx.newPage();
      await p.goto(origin+'/?example=trace');
      await p.waitForFunction(()=>window.Linkboard?.doc?.nodes.length===8);
      const select=names=>p.evaluate(names=>{
        testHooks.view.trace=null;
        testHooks.view.sel=new Set(Linkboard.doc.nodes.filter(n=>names.includes(n.name)).map(n=>n.id));
        testHooks.render();
      },names);
      const save=async name=>{
        await p.click('[data-act=system-save]');
        const dlg=p.locator('dialog[open]');
        await dlg.locator('[name=title]').fill(name);
        await dlg.locator('.primary').click();
      };
      await select(['Sensor module']);
      await p.click('[data-act=system-save]');
      assert.match(await p.locator('dialog[open]').innerText(),/Reconnect after placement \(2\)/);
      await p.click('dialog[open] .primary');
      await select(['Controller','J1']);
      await save('Control pair');
      const parts=await p.evaluate(()=>testHooks.userParts().filter(p=>p.system));
      const pod=parts.find(x=>x.name==='Sensor module').system;
      assert.equal(pod.edges.length,1);
      assert.equal(pod.nodes.length,4);
      assert.equal(pod.nodes.find(n=>n.name==='Test socket').ports[0].type,'com-i2c');
      assert.ok([pod.edges[0].from,pod.edges[0].to].every(id=>pod.nodes.some(n=>n.id===id)));
      const download=p.waitForEvent('download');
      await p.click('[data-cmd=parts-export]');
      const file=await (await download).path();
      await p.goto(origin+'/?example=power');
      await p.waitForFunction(()=>window.Linkboard?.doc?.nodes.length===9);
      await p.click('[data-ltab=parts]');
      await p.setInputFiles('#parts-in',{name:'parts.json',mimeType:'application/json',buffer:readFileSync(file)});
      const pair=p.locator('#part-list .part-item').filter({hasText:'Control pair'});
      await pair.nth(1).click();
      await p.mouse.click(720,175);
      const stats=()=>p.evaluate(()=>{
        const d=Linkboard.doc, root=d.nodes.find(n=>n.name==='Control pair');
        const children=d.nodes.filter(n=>n.parent===root?.id), link=d.edges.find(e=>children.some(n=>n.id===e.from));
        return [d.nodes.length,children.length,link?.pinMap?.length,link?.pinMap?.every(m=>m.node===link.to && d.tags.find(t=>t.id===link.tag).signals.some(s=>s.id===m.signalId))];
      });
      assert.deepEqual(await stats(),[12,2,2,true]);
      await p.keyboard.press('Control+z');
      assert.equal((await stats())[0],9);
      await p.keyboard.press('Control+y');
      await select(['Control pair']);
      assert.deepEqual(await stats(),[12,2,2,true]);
      await p.click('[data-act=system-save]');
      await p.check('dialog[open] [name=replace]');
      await p.fill('dialog[open] [name=title]','Control pair v2');
      await p.click('dialog[open] .primary');
      assert.equal((await stats())[1],2);
      await p.click('[data-part=system-can]');
      await p.mouse.click(940,650);
      assert.equal(await p.evaluate(()=>Linkboard.doc.nodes.filter(n=>n.systemId==='system-can').length),1);
      await p.close();
      console.log('PASS nested subsystems, split bus, library round trip, remapped pins, undo and independent copies');
    }
    {
      // Exploded architecture view, Follow the event, and automatic Side quest presentation generation.
      const p=await ctx.newPage();
      await p.goto(origin+'/?example=events');
      await p.waitForSelector('#event-bar:not([hidden])');
      // 1. Follow the event playback and stepping
      assert.ok((await p.textContent('#event-bar')).includes('Operator presses Start Button'));
      assert.equal(await p.locator('.ev-packet').count(),1);
      await p.click('#event-bar [data-ev=next]');
      assert.ok((await p.textContent('#event-bar')).includes('STM32 debounces'));
      await p.selectOption('#event-bar .ev-pick','ev-fault');
      assert.ok((await p.textContent('#event-bar')).includes('Motor phase current spikes'));
      await p.keyboard.press('Escape');
      assert.equal(await p.locator('#event-bar:not([hidden])').count(),0);

      // 2. Exploded architecture view (works even on a collapsed container without mutating doc)
      const beforeCoords=await p.evaluate(()=>{
        const d=Linkboard.doc, drv=d.nodes.find(n=>n.name==='Drive Module');
        return {id:drv.id,kids:d.nodes.filter(n=>n.parent===drv.id).map(n=>[n.id,n.x,n.y])};
      });
      await p.click(`[data-collapse="${beforeCoords.id}"]`);
      await p.click(`[data-node="${beforeCoords.id}"]`);
      await p.click('[data-act="explode-view"]');
      await p.waitForSelector('#explode-bar:not([hidden])');
      await p.waitForTimeout(320);
      const explodedState=await p.evaluate(id=>{
        const d=Linkboard.doc, kids=d.nodes.filter(n=>n.parent===id);
        return {
          visCount:kids.filter(n=>document.querySelector(`[data-node="${n.id}"]`)).length,
          ghosts:document.querySelectorAll('.explode-ghost').length,
          tethers:document.querySelectorAll('.explode-tether').length,
          coords:kids.map(n=>[n.id,n.x,n.y]),
        };
      },beforeCoords.id);
      assert.equal(explodedState.visCount,4);
      assert.equal(explodedState.ghosts,1);
      assert.equal(explodedState.tethers,4);
      assert.deepEqual(explodedState.coords,beforeCoords.kids);
      await p.keyboard.press('Escape');
      await p.waitForTimeout(320);
      assert.equal(await p.locator('#explode-bar:not([hidden])').count(),0);

      // 3. Automatic presentation generation from Drive Module into Side quest
      await p.click(`[data-node="${beforeCoords.id}"]`);
      const [sq]=await Promise.all([p.waitForEvent('popup'),p.click('[data-act="system-present"]')]);
      await sq.waitForFunction(()=>window.SideQuest?.deck?.title.includes('Drive Module'));
      const deck=await sq.evaluate(()=>SideQuest.deck);
      assert.ok(deck.scenes.length>=10,'Expected progressive walkthrough deck, got '+deck.scenes.length);
      assert.ok(deck.scenes.some(s=>s.c.kicker==='System context'));
      assert.ok(deck.scenes.some(s=>s.c.kicker==='Inside the subsystem'));
      assert.ok(deck.scenes.some(s=>s.c.kicker?.startsWith('Step 1 of')));
      await sq.close();
      await p.close();
      console.log('PASS exploded architecture view, follow-the-event playback and automatic subsystem presentation');
    }
    {
      // Phase 6 Revision time machine + Phase 8 Analogue/mixed-signal waveforms & STEP compare packing.
      const rev = await ctx.newPage();
      await rev.goto(origin + '/?example=revisions');
      await rev.waitForSelector('[data-timemachine]');
      await rev.click('[data-timemachine]');
      await rev.waitForSelector('.tm-wrap');
      assert.equal(await rev.locator('.tm-tick').count(), 3);
      assert.ok((await rev.textContent('.tm-delta')).includes('Baseline'));
      await rev.click('[data-tm="next"]');
      const deltaTxt = await rev.textContent('.tm-delta');
      assert.ok(deltaTxt.includes('added') && deltaTxt.includes('modified'));
      await rev.click('[data-tm="diff"]');
      await rev.waitForSelector('.rev-compare iframe');
      await rev.close();

      const sq = await ctx.newPage();
      await sq.goto(origin + '/sidequest/');
      const analogOk = await sq.evaluate(async () => {
        const { build, openDeck, FILES } = testHooks;
        const csv = 'Time,SDA,V_3V3 (V)\n0,1,0.0\n0.0005,0,1.65\n0.001,1,3.32\n0.0015,1,3.28\n';
        const fid = await FILES.put(new Blob([csv], { type: 'text/csv' }));
        const d = build('Waveforms', 'midnight', [
          { k: 'a1', t: 'signal', key: true, next: 'a2', c: { title: 'Analogue synth', signal: { source: 'bytes', proto: 'analog', rate: '500k', text: 'V_3V3 (V): ramp 0..3.3 + ripple 0.08 8kHz\nI_LOAD (A): pulse 0.1..1.4 1.5kHz' } } },
          { k: 'a2', t: 'signal', key: true, c: { title: 'Mixed CSV', signal: { source: 'capture', fileId: fid, name: 'mixed.csv' } } },
        ]);
        d.scenes[0].x = 80; d.scenes[0].y = 120;
        d.scenes[1].x = 460; d.scenes[1].y = 120;
        openDeck(d);
        return true;
      });
      assert.equal(analogOk, true);
      await sq.click('[data-card] >> nth=0', { clickCount: 2 });
      await sq.waitForSelector('#edbox .dvsvg .dvan');
      assert.equal(await sq.locator('#edbox .dvsvg .dvan').count(), 2);
      assert.ok((await sq.locator('#edbox .dvsvg').textContent()).includes('V_3V3'));
      await sq.click('[data-view="map"]');
      await sq.click('[data-card] >> nth=1', { clickCount: 2 });
      await sq.waitForSelector('#edbox .dvsvg .dvan');
      assert.equal(await sq.locator('#edbox .dvsvg .dvan').count(), 1);
      assert.ok((await sq.locator('#edbox .dvsvg').textContent()).includes('SDA'));
      await sq.close();
      console.log('PASS revision time machine, analogue synthesis and mixed-signal CSV waveforms');
    }
    {
      // Interface definitions, Alternative designs (variants), Review annotations -> Side quest, and Side quest review templates.
      const p = await ctx.newPage();
      await p.goto(origin + '/?example=events');
      await p.waitForSelector('#event-bar:not([hidden])');
      await p.keyboard.press('Escape');

      // 1. Interface definitions on a box and a connection
      const ids = await p.evaluate(() => {
        const d = Linkboard.doc;
        return {
          drv: d.nodes.find(n => n.name === 'Drive Module').id,
          mcu: d.nodes.find(n => n.name === 'STM32 MCU').id,
          edge: d.edges[0].id,
        };
      });
      await p.click(`[data-node="${ids.mcu}"]`);
      await p.selectOption('[data-iface-pick="node"]', 'if-jstgh-i2c');
      assert.ok(await p.evaluate(id => Linkboard.doc.nodes.find(n => n.id === id).ports.some(pt => pt.ifaceId === 'if-jstgh-i2c'), ids.mcu));
      await p.evaluate(eid => { testHooks.view.sel = new Set([eid]); testHooks.render(); }, ids.edge);
      await p.selectOption('[data-iface-pick="edge"]', 'if-jstgh-i2c');
      assert.equal(await p.evaluate(eid => Linkboard.doc.edges.find(e => e.id === eid).pinMap.length, ids.edge), 8);

      // 2. Alternative designs (variants) on Drive Module
      await p.click(`[data-node="${ids.drv}"] .tab`);
      p.once('dialog', d => d.accept('Low-cost GaN'));
      await p.click('[data-act="var-new"]');
      await p.evaluate(id => {
        const motor = Linkboard.doc.nodes.find(n => n.parent === id && n.name === 'BLDC Motor');
        motor.name = 'PMSM Motor';
        testHooks.render();
      }, ids.drv);
      const baseVarId = await p.evaluate(id => Linkboard.doc.nodes.find(n => n.id === id).variants[0].id, ids.drv);
      await p.selectOption(`[data-var-pick="${ids.drv}"]`, baseVarId);
      assert.ok(await p.evaluate(id => Linkboard.doc.nodes.some(n => n.parent === id && n.name === 'BLDC Motor'), ids.drv));
      const altVarId = await p.evaluate(id => Linkboard.doc.nodes.find(n => n.id === id).variants[1].id, ids.drv);
      await p.selectOption(`[data-var-pick="${ids.drv}"]`, altVarId);
      assert.ok(await p.evaluate(id => Linkboard.doc.nodes.some(n => n.parent === id && n.name === 'PMSM Motor'), ids.drv));

      // 3. Design review annotations + export open questions to Side quest
      await p.fill('#ann-text', 'Confirm 48V isolation clearance on Drive Module');
      await p.click('[data-act="ann-add"]');
      assert.equal(await p.locator('.ann-pin').count(), 1);
      await p.click('[data-cmd="annotations"]');
      const [qsq] = await Promise.all([p.waitForEvent('popup'), p.click('[data-annd="slides"]')]);
      await qsq.waitForFunction(() => window.SideQuest?.deck?.title.includes('Open Questions'));
      assert.ok(await qsq.evaluate(() => SideQuest.deck.scenes.some(s => s.template === 'questions' && s.detours.length === 1)));

      // 4. Side quest reusable review templates (PDR + Save current as template)
      await qsq.click('[data-cmd="library"]');
      await qsq.click('[data-ltpl="tpl-pdr"]');
      await qsq.waitForFunction(() => window.SideQuest?.deck?.title === 'Preliminary Design Review');
      assert.equal(await qsq.evaluate(() => SideQuest.deck.scenes.length), 8);
      await qsq.click('[data-cmd="library"]');
      qsq.once('dialog', d => d.accept('My Team PDR'));
      await qsq.click('[data-lsavetpl]');
      assert.ok((await qsq.textContent('#library')).includes('My Team PDR'));
      await qsq.close();
      await p.close();
      console.log('PASS interface definitions, subsystem variants, review annotations and Side quest templates');
    }
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
}
main().catch(e => { console.error(e); process.exitCode=1; });
