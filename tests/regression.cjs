// Run directly with Playwright installed. Only the test browser receives
// the test hooks, never a generated page or exported file.
const {cmd,drag,pin,tab}=require('./shell.cjs');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');

async function main() {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH || undefined});
  try {
    const ctx = await browser.newContext({viewport:{width:1600,height:960}});
    await pin(ctx);
    ctx.setDefaultTimeout(10000);
    const errors = [];
    ctx.on('page', page => page.on('pageerror', err => errors.push(err.message)));
    const origin = 'http://app.test';
    await ctx.route(origin + '/**', route => {
      const path = new URL(route.request().url()).pathname;
      if (!['/','/sidequest/'].includes(path)) return route.fulfill({status:404});
      const hooks = path === '/' ? 'view,render,userParts,saveNow,runChecks,i2cAddress,railAnalysis,batteryRuntime,budgetTotals,evidenceArchive,quantity,computeNets,orderLanes,resultSegs,crossCount,box,byId,parseRelease,analyseRelease,relBoxFacts,relLabel,relReadFiles,SAMPLE_RELEASE,bomCSV,netlistCSV,buildNetlist,effectiveSignals,effectiveProto,drillInto,drillUp,autoLayout,toggleMinimap,openJumpPalette,executeJump,collectJumpItems,tidySelection,addAnnotation,addAnnotationReply,parseKiCadNetlist,parseMermaid,computePartFormula,compareAltiumReleases,buildTraceabilityMatrix,swimlanesHTML,renderMarkdown,collabBroadcastDoc,parseFirmwareMap,fwPartitionSummary,diffFirmwareBuilds,buildHarnessData,harnessHTML,importCableHarnessJSON' :
        'build,PR,st,render,S,synthCAN,decodeCAN,levelAt,canPayloadDecoder,blankDeck,companyTemplate,pbDecode,pbSplit,parseProto,pzScore,expertIssues,runTakes,runTotals,openDeck,changed,flushDeck,LIB,FILES,writeExport,session,wholeDeckRun,openHandout,traceGraph,walkSignal,lbToDiagram,diagramHTML,recoverCopies,loadDeck,showAssets,DOCKIND,openRadialKeys,goNext,setWipePos,parseSlcanFrame,encodeMqttConnect,encodeMqttSubscribe,decodeMqttPublish,decodeLiveCanPayload';
      const html = readFileSync('app' + path + 'index.html','utf8');
      const body = html.replace(/\}\)\(\);\s*<\/script>\s*<\/body>/, 'window.testHooks={' + hooks + '};})();</script></body>');
      return route.fulfill({contentType:'text/html',body});
    });
    await ctx.route(/^https:\/\/fonts\./, route => route.abort()); // a slow font server must not hold up a page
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
    await wiring.locator('[data-node]').filter({hasText:'Controller'}).last().click();await tab(wiring,'Electrical');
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
    await viewer.locator('#overlay').press('Space');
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
    await cmd(rev,'revisions');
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
    await cmd(rev,'revisions');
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
      await page.locator('[data-node]').filter({hasText:'Controller'}).last().click();await tab(page,'Notes');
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
      await copy.locator('[data-node]').filter({hasText:'Controller'}).last().click();await tab(copy,'Notes');
      await copy.locator('summary').filter({hasText:'Evidence'}).click();
      const restored=copy.waitForEvent('download');
      await copy.click('[data-download]');
      assert.equal(readFileSync(await (await restored).path()).toString(),'secret bytes');
      await copy.close();
      await cmd(page,'budget');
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
      await tab(review,'Diagram');await review.click('[data-link-viewers]');
      const dialog=review.locator('.probe-dialog');
      await dialog.locator('#source').selectOption({label:'Controller'});
      await dialog.locator('#focus').selectOption({label:'SDA'});
      await dialog.locator('button.primary').click();
      await dialog.locator('#target').selectOption({label:'Messages'});
      await dialog.locator('#focus').selectOption({index:1});
      await dialog.locator('button.primary').click();
      await dialog.locator('form button').click();
      assert.equal(await review.evaluate(()=>{testHooks.flushDeck();return SideQuest.deck.scenes[0].c.probes.length}),2);
      await tab(page,'Notes');await page.click('[data-viewers]');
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
      await p.locator('#menu button').filter({hasText:'Signals, power and notes'}).click();
      await p.locator('#menu button').filter({hasText:'Power rail'}).click();
      await p.locator('#menu button').filter({hasText:'5 V regulator'}).click();
      assert.deepEqual(await feed('device'),[ids.five]);
      await tab(p,'Electrical');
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
      await cmd(p,'power-visibility');
      assert.equal(await buses.count(),0);
      assert.equal(await p.locator('#canvas .edge').count(),3);
      assert.match(await p.locator('#canvas').textContent(),/I2C/);
      assert.deepEqual(await stats(),before);
      await cmd(p,'power-visibility');
      await cmd(p,'menu-route');
      await p.locator('#menu button').filter({hasText:'Shared power buses'}).click();
      assert.equal(await buses.count(),0);
      assert.equal(await p.locator('#canvas .edge').count(),before.edges);
      await p.click('[data-cmd=undo]');
      assert.equal(await buses.count(),3);
      await p.locator('#canvas [data-node]').filter({hasText:'Sensors'}).click();await tab(p,'Electrical');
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
      await cmd(p,'budget');
      await p.selectOption('#metric','rails');
      await p.click('[data-plan=pick-2]');
      assert.match(await p.locator('.rail-host').innerText(),/Sensors · Analogue/);
      await p.click('[data-plan=pick-3]');
      assert.match(await p.locator('.rail-host').innerText(),/Sensors · Logic/);
      await p.click('#dlg [data-cmd=close-dlg]');
      await p.locator('#canvas [data-node]').filter({hasText:'Sensors'}).click();await tab(p,'Electrical');
      await p.locator('[data-input-edge]').filter({hasText:'Logic'}).click();
      await p.click('.rail-form [data-remove]');
      assert.deepEqual((await stats()).input,[40,10]);
      await cmd(p,'budget');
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
      await p.click('[data-cmd=insert]');await p.click('[data-cmd=menu-parts]');await p.click('#menu [data-menu=parts-export]');
      const file=await (await download).path();
      await p.goto(origin+'/?example=power');
      await p.waitForFunction(()=>window.Linkboard?.doc?.nodes.length===9);
      await p.click('[data-cmd=insert]');
      await p.setInputFiles('#parts-in',{name:'parts.json',mimeType:'application/json',buffer:readFileSync(file)});
      const pair=p.locator('#part-list .part-item').filter({hasText:'Control pair'});
      await pair.nth(1).click();   // placed at once in a free spot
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
      await p.click('[data-cmd=insert]');await p.click('[data-part=system-can]');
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
      await tab(p,'Electrical');
      await p.selectOption('[data-iface-pick="node"]', 'if-jstgh-i2c');
      assert.ok(await p.evaluate(id => Linkboard.doc.nodes.find(n => n.id === id).ports.some(pt => pt.ifaceId === 'if-jstgh-i2c'), ids.mcu));
      await p.evaluate(eid => { testHooks.view.sel = new Set([eid]); testHooks.render(); }, ids.edge);
      await tab(p,'Signals');
      await p.selectOption('[data-iface-pick="edge"]', 'if-jstgh-i2c');
      assert.equal(await p.evaluate(eid => Linkboard.doc.edges.find(e => e.id === eid).pinMap.length, ids.edge), 8);

      // 2. Alternative designs (variants) on Drive Module
      await p.click(`[data-node="${ids.drv}"] .tab`);
      p.once('dialog', d => d.accept('Low-cost GaN'));
      await tab(p,'Basics');await p.click('[data-act="var-new"]');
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
      await tab(p,'Notes');
      await p.fill('#ann-text', 'Confirm 48V isolation clearance on Drive Module');
      await p.click('[data-act="ann-add"]');
      assert.equal(await p.locator('.ann-pin').count(), 1);
      await cmd(p,'annotations');
      const [qsq] = await Promise.all([p.waitForEvent('popup'), p.click('[data-annd="slides"]')]);
      await qsq.waitForFunction(() => window.SideQuest?.deck?.title.includes('Open Questions'));
      assert.ok(await qsq.evaluate(() => SideQuest.deck.scenes.some(s => s.template === 'questions' && s.detours.length === 1)));

      // 4. Side quest reusable review templates (PDR + Save current as template)
      await qsq.click('[data-cmd="menu-file"]'); await qsq.locator('#menu .mi', { hasText: 'Open or create' }).click();
      await qsq.click('[data-ltpl="tpl-pdr"]');
      await qsq.waitForFunction(() => window.SideQuest?.deck?.title === 'Preliminary Design Review');
      assert.equal(await qsq.evaluate(() => SideQuest.deck.scenes.length), 8);
      await qsq.click('[data-cmd="menu-file"]'); await qsq.locator('#menu .mi', { hasText: 'Open or create' }).click();
      qsq.once('dialog', d => d.accept('My Team PDR'));
      await qsq.click('[data-lsavetpl]');
      assert.ok((await qsq.textContent('#library')).includes('My Team PDR'));
      await qsq.close();
      await p.close();
      console.log('PASS interface definitions, subsystem variants, review annotations and Side quest templates');
    }
    {
      // Breakouts, nets, signal directions, signals left out, label placement and lane order.
      const p = await ctx.newPage();
      await p.goto(origin);
      const N = (id, name, x, y, w = 140, h = 60, extra = {}) => ({ id, name, shape: 'rounded', color: 'slate', x, y, w, h, ...extra });
      const sensor = { id: 'tS', src: 'com-sensor', name: 'Sensor Connection', cat: 'Communications', color: 'teal', style: 'solid', arrow: 'both',
        signals: [{ id: 's5', name: '5V' }, { id: 'sg', name: 'GND' }, { id: 'srx', name: 'RX' }, { id: 'stx', name: 'TX' }] };
      const p5 = { id: 'tP', src: 'pwr-5v', name: '5V Power', cat: 'Power', color: 'red', style: 'solid', arrow: 'end', signals: [{ id: 'p5', name: '+5V' }, { id: 'pg', name: 'GND' }] };
      const uart = { id: 'tU', src: 'com-uart', name: 'UART', cat: 'Communications', color: 'sky', style: 'solid', arrow: 'both', signals: [{ id: 'utx', name: 'TX' }, { id: 'urx', name: 'RX' }] };
      await p.evaluate(d => Linkboard.load(d), { id: 'bo1', title: 'Breakout', tags: [sensor, p5, uart],
        nodes: [N('sen', 'Sensor', 40, 200), N('pwr', 'Power rail', 700, 80), N('mcu', 'MCU', 700, 320)],
        edges: [{ id: 'e1', from: 'sen', to: 'mcu', tag: 'tS', expanded: true, style: 'solid', arrow: 'both' }] });

      // Right-click the bundle: Add breakout here splits it into two connections through a breakout box.
      const mid = await p.evaluate(() => { const r = document.querySelector('[data-edge="e1"] .hit').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      const hitAt = await p.evaluate(({ x, y }) => { for (let dx = -60; dx <= 60; dx += 4) for (let dy = -60; dy <= 60; dy += 2) { const el = document.elementFromPoint(x + dx, y + dy); if (el?.closest('[data-edge="e1"]') && el.classList.contains('hit')) return { x: x + dx, y: y + dy }; } return null; }, mid);
      assert.ok(hitAt, 'found the bundle under the pointer');
      await p.mouse.click(hitAt.x, hitAt.y, { button: 'right' });
      await p.locator('#menu .mi', { hasText: 'Add breakout here' }).click();
      const split = await p.evaluate(() => { const d = Linkboard.doc, bo = d.nodes.find(n => n.shape === 'breakout');
        return { bo: bo.id, edges: d.edges.map(e => [e.from, e.to, e.tag]) }; });
      assert.deepEqual(split.edges, [['sen', split.bo, 'tS'], [split.bo, 'mcu', 'tS']]);
      // Split the parts off: power to the rail, data to the MCU. Conductors join by name through the breakout.
      await p.evaluate(bo => { const d = structuredClone(Linkboard.doc);
        d.edges[1].tag = 'tU'; d.edges.push({ id: 'e3', from: bo, to: 'pwr', tag: 'tP', expanded: true, style: 'solid', arrow: 'end' }); Linkboard.load(d); }, split.bo);
      const nets = await p.evaluate(() => testHooks.computeNets().nets.map(n => [n.name, n.rows.length].join(':')).sort());
      assert.deepEqual(nets, ['5V:2', 'GND:2', 'RX:2', 'TX:2']);
      assert.deepEqual(await p.evaluate(() => testHooks.runChecks().all.map(x => x.msg)), []);
      // Labels name each end: the MCU's end of the sensor's TX wire is RX, and the arrows show the flow.
      const lbl = await p.evaluate(() => [...document.querySelectorAll('[data-edge] .siglbl')].map(t => t.textContent));
      assert.ok(lbl.includes('RX→') && lbl.includes('TX←'), lbl.join(' '));

      // Double-click the breakout for its wiring; stop RX there and the check says so.
      const boBox = await p.locator(`[data-node="${split.bo}"] .shape`).boundingBox();
      await p.mouse.dblclick(boBox.x + boBox.width / 2, boBox.y + boBox.height / 2);
      await p.waitForSelector('#bo-pop:not([hidden])');
      assert.equal(await p.locator('#bo-pop .bo-r').count(), 8);
      const rxSel = p.locator('#bo-pop .bo-r').filter({ has: p.locator('.bo-s', { hasText: /^RX$/ }) }).first().locator('select');
      await rxSel.selectOption('none');
      assert.ok(await p.evaluate(() => testHooks.runChecks().all.some(x => /RX from Sensor Connection stops at Breakout/.test(x.msg))));
      assert.ok((await p.textContent('#bo-pop')).includes('stops here'));
      await rxSel.selectOption('auto');
      assert.deepEqual(await p.evaluate(() => testHooks.runChecks().all.map(x => x.msg)), []);
      await p.keyboard.press('Escape');
      assert.ok(await p.locator('#bo-pop').isHidden());

      // Click a signal's name to highlight its net, double-click to name it.
      await p.locator('[data-edge="e1"] .siglbl', { hasText: '5V' }).click();
      await p.waitForSelector('#net-bar:not([hidden])');
      assert.ok((await p.textContent('#net-bar')).includes('5V'));
      assert.equal(await p.evaluate(() => [...testHooks.view.traced.links.keys()].sort().join()), ['e1', 'e3'].join());
      await p.locator('#net-bar [data-net-act="rename"]').click();
      await p.fill('#float-input', 'VSENSE');
      await p.keyboard.press('Enter');
      assert.deepEqual(await p.evaluate(() => Linkboard.doc.edges.map(e => e.netNames ? Object.values(e.netNames)[0] : '').filter(Boolean)), ['VSENSE', 'VSENSE']);
      assert.ok((await p.textContent('#net-bar')).includes('VSENSE'));
      await p.keyboard.press('Escape');
      assert.ok(await p.locator('#net-bar').isHidden());

      // A breakout pin that joins 5V to GND shorts two rails.
      await p.evaluate(bo => { const d = structuredClone(Linkboard.doc); d.edges.forEach(e => delete e.netNames);
        d.edges[0].pinMap = [{ node: bo, port: '', signalId: 's5', pinId: 'j1' }]; d.edges[2].pinMap = [{ node: bo, port: '', signalId: 'pg', pinId: 'j1' }]; Linkboard.load(d); }, split.bo);
      assert.ok(await p.evaluate(() => testHooks.runChecks().all.some(x => x.sev === 'error' && /5V and GND are joined/.test(x.msg))));

      // TX wired to TX through a breakout: two outputs on one net, and nothing drives RX.
      await p.evaluate(() => Linkboard.load({ id: 'tx', title: 'TX', tags: [{ id: 'tU', src: 'com-uart', name: 'UART', cat: 'Communications', color: 'sky', signals: [{ id: 'utx', name: 'TX' }, { id: 'urx', name: 'RX' }] }],
        nodes: [{ id: 'a', name: 'MCU', x: 0, y: 0, w: 120, h: 60 }, { id: 'b', name: 'BO', shape: 'breakout', x: 300, y: 0, w: 16, h: 60 }, { id: 'c', name: 'GPS', x: 600, y: 0, w: 120, h: 60 }],
        edges: [{ id: 'e1', from: 'a', to: 'b', tag: 'tU' }, { id: 'e2', from: 'c', to: 'b', tag: 'tU' }] }));
      const tx = await p.evaluate(() => testHooks.runChecks().all.map(x => x.msg));
      assert.ok(tx.some(m => /Net TX is driven from 2 places \(MCU, GPS\)/.test(m)) && tx.some(m => /Nothing drives net RX/.test(m)), tx.join('\n'));
      // Reversing the GPS connection wires its TX to the MCU's RX: clean.
      await p.evaluate(() => { const d = structuredClone(Linkboard.doc); Object.assign(d.edges[1], { from: 'b', to: 'c' }); Linkboard.load(d); });
      assert.deepEqual(await p.evaluate(() => testHooks.runChecks().all.map(x => x.msg)), []);

      // Signals left out: the whole connection (right-click > Signals carried), or one box on a bus.
      await p.evaluate(() => Linkboard.load({ id: 'i2c', title: 'I2C', tags: [{ id: 'tI', src: 'com-i2c', name: 'I2C', cat: 'Communications', color: 'blue', signals: [{ id: 'c', name: 'SCL' }, { id: 'd', name: 'SDA' }, { id: 'i', name: 'INT' }] }],
        nodes: [{ id: 'm', name: 'MCU', x: 0, y: 200, w: 140, h: 60 }, { id: 's1', name: 'IMU', x: 420, y: 40, w: 140, h: 60 }, { id: 's2', name: 'EEPROM', x: 420, y: 360, w: 140, h: 60 }],
        edges: [{ id: 'e1', from: 'm', to: 's1', taps: [{ node: 's2' }], tag: 'tI', expanded: true, route: 'ortho' }] }));
      const lanes = () => p.evaluate(() => document.querySelectorAll('[data-edge="e1"] path.line').length);
      const all = await lanes();
      await p.evaluate(() => { const d = structuredClone(Linkboard.doc); d.edges[0].omit = [{ signalId: 'i', node: 's2' }]; Linkboard.load(d); });
      assert.equal(await lanes(), all - 1, 'the EEPROM branch has no INT lane');
      assert.deepEqual(await p.evaluate(() => [...testHooks.computeNets().graph.rows.values()].find(r => r.signal.name === 'INT').ends.map(x => x.node).sort()), ['m', 's1']);
      await p.evaluate(() => { testHooks.view.sel = new Set(['e1']); testHooks.render(); });
      const line = await p.locator('[data-edge="e1"] .hit').first().boundingBox();
      const spot = await p.evaluate(({ x, y, w, h }) => { for (let i = 0; i < 400; i++) { const px = x + Math.random() * w, py = y + Math.random() * h, el = document.elementFromPoint(px, py); if (el?.closest('[data-edge="e1"]') && el.classList.contains('hit')) return { px, py }; } return null; }, { x: line.x, y: line.y, w: line.width, h: line.height });
      await p.mouse.click(spot.px, spot.py, { button: 'right' });
      await p.locator('#menu .mi', { hasText: 'Signals carried' }).click();
      await p.locator('#menu .mi', { hasText: 'INT' }).click();
      assert.deepEqual(await p.evaluate(() => Linkboard.doc.edges[0].omit.filter(o => !o.node).map(o => o.signalId)), ['i']);
      await p.locator('#menu .mi', { hasText: '☐  INT' }).waitFor(); // the list stays open and shows INT unticked
      await p.keyboard.press('Escape');
      assert.ok(!(await p.evaluate(() => [...document.querySelectorAll('[data-edge="e1"] .siglbl')].some(t => t.textContent.includes('INT')))));
      await p.evaluate(() => { testHooks.view.sel = new Set(); testHooks.render(); });

      // A tag pill whose usual spot is covered by a box moves to a clear spot on its route.
      await p.evaluate(() => Linkboard.load({ id: 'lbl', title: 'Labels', tags: [{ id: 'tU', src: 'com-uart', name: 'UART', cat: 'Communications', color: 'sky', signals: [{ id: 'utx', name: 'TX' }, { id: 'urx', name: 'RX' }] }],
        nodes: [{ id: 'a', name: 'A', x: 0, y: 0, w: 100, h: 40 }, { id: 'b', name: 'B', x: 600, y: 0, w: 100, h: 40 }, { id: 'c', name: 'Cover', x: 280, y: -50, w: 140, h: 40 }],
        edges: [{ id: 'e1', from: 'a', to: 'b', tag: 'tU', expanded: true }] }));
      const clash = await p.evaluate(() => {
        const ctm = document.querySelector('#viewport').getScreenCTM(), boxes = Linkboard.doc.nodes.map(n => testHooks.box(n));
        const world = el => { const r = el.getBoundingClientRect(); return { x: (r.left - ctm.e) / ctm.a, y: (r.top - ctm.f) / ctm.d, w: r.width / ctm.a, h: r.height / ctm.d }; };
        const hit = (r, o) => r.x < o.x + o.w && r.x + r.w > o.x && r.y < o.y + o.h && r.y + r.h > o.y;
        const labels = [...document.querySelectorAll('.pill .pbg, .siglbl')].map(world);
        return labels.flatMap(l => boxes.filter(b => hit(l, b))).length + labels.filter((l, i) => labels.some((m, j) => j > i && hit(l, m))).length;
      });
      assert.equal(clash, 0, 'no label covers a box or another label');

      // Two connections that swap lanes inside a corridor are put back in order: 2 crossings become 0.
      const order = await p.evaluate(() => {
        const N = (id, x, y) => ({ id, name: id, x, y, w: 40, h: 40 });
        Linkboard.load({ id: 'ln', title: 'Lanes', nodes: [N('a', 0, 0), N('b', 0, 180), N('t1', 380, 300), N('t2', 280, 300)], edges: [], tags: [] });
        const P = (...xs) => xs.map(([x, y]) => ({ x, y })), { orderLanes, resultSegs, crossCount, box, byId } = testHooks;
        const mk = (id, f, t, pts) => ({ kind: 'edge', style: 'ortho', id, width: 0, ends: [{ nid: f }, { nid: t }], result: { paths: [{ pts, ea: 0, eb: 1 }], dots: [] } });
        const items = [mk('r1', 'a', 't1', P([40, 20], [56, 20], [56, 100], [400, 100], [400, 300])), mk('r2', 'b', 't2', P([40, 200], [60, 200], [60, 90], [300, 90], [300, 300]))];
        const cross = () => crossCount(resultSegs(items[0].result, 0, 1), resultSegs(items[1].result, 0, 2));
        const vis = ['a', 'b', 't1', 't2'].map(byId), before = cross();
        orderLanes(items, vis, new Map(vis.map(n => [n.id, box(n)])));
        return { before, after: cross(), lanes: items.map(it => it.result.paths[0].pts[2].y) };
      });
      assert.deepEqual(order, { before: 2, after: 0, lanes: [90, 100] });
      await p.close();
      console.log('PASS breakouts, nets, directions, signals left out, label placement and lane order');
    }
    {
      // Dragging from the palette, clicking to place several, and single-wire signals on boxes.
      const p = await ctx.newPage();
      await p.goto(origin);
      await p.evaluate(() => Linkboard.load({ id: 'dnd', title: 'Drag', tags: [],
        nodes: [{ id: 'mcu', name: 'MCU', shape: 'chip', x: 0, y: 0, w: 200, h: 110, ports: [{ id: 'gpio', name: 'GPIO', type: 'sig-gpio' }, { id: 'i2c', name: 'I2C', type: 'com-i2c' }] },
                { id: 'imu', name: 'IMU', x: 420, y: 20, w: 150, h: 70 }],
        edges: [{ id: 'e1', from: 'mcu', to: 'imu', tag: null }] }));
      const count = () => p.evaluate(() => Linkboard.doc.nodes.length);
      const stage = await p.locator('#canvas').boundingBox(), spot = (dx, dy) => ({ x: stage.x + stage.width / 2 + dx, y: stage.y + stage.height / 2 + dy });
      // A shape dragged onto the drawing lands where it is dropped; the tool goes back to select.
      await p.click('[data-cmd=insert]');
      const at = spot(-150, 260);
      await drag(p, '[data-shape="hexagon"]', at.x, at.y);
      assert.equal(await count(), 3);
      const placed = await p.evaluate(({ x, y }) => { const n = Linkboard.doc.nodes.at(-1), r = document.querySelector(`[data-node="${n.id}"] .shape`).getBoundingClientRect();
        return { shape: n.shape, near: Math.hypot(r.left + r.width / 2 - x, r.top + r.height / 2 - y) < 20, tool: testHooks.view.tool }; }, at);
      assert.deepEqual(placed, { shape: 'hexagon', near: true, tool: 'select' });
      await p.keyboard.press('Escape');
      // Clicking a shape places it in a free spot, selected and ready to name.
      for (let i = 0; i < 2; i++) { await p.click('[data-cmd=insert]'); await p.click('[data-shape="rect"]'); await p.keyboard.press('Enter'); }
      assert.equal(await count(), 5);
      assert.ok(await p.evaluate(() => { const n = Linkboard.doc.nodes, z = n.at(-1); return n.slice(0, -1).every(b => b.x >= z.x + z.w || z.x >= b.x + b.w || b.y >= z.y + z.h || z.y >= b.y + b.h); }), 'no overlap');
      await p.keyboard.press('Escape');
      assert.equal(await p.evaluate(() => testHooks.view.tool), 'select');
      // A part dragged from the library brings its ports.
      await p.click('[data-cmd=insert]');
      const q = spot(250, 260);
      await drag(p, '[data-part="mcu-generic"]', q.x, q.y);
      assert.ok(await p.evaluate(() => Linkboard.doc.nodes.at(-1).ports.some(x => x.type === 'sig-gpio')));
      await p.keyboard.press('Escape');
      // A tag dragged onto a connection applies to it.
      await cmd(p,'types');
      await p.locator('details[data-cat="Communications"]').evaluate(d => { d.open = true; });
      const hit = await p.evaluate(() => { const r = document.querySelector('[data-edge="e1"] .hit').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      const st2 = await p.locator('#canvas').boundingBox();
      await drag(p, '#tag-groups [data-tpl="com-i2c"]', hit.x, hit.y);
      assert.equal(await p.evaluate(() => testHooks.view.sel.size && Linkboard.doc.tags.find(t => t.id === Linkboard.doc.edges[0].tag)?.src), 'com-i2c');
      await p.keyboard.press('Escape');

      // Signals: make IMU_INT, drag it onto the IMU (it drives it), click-assign it to the MCU (it takes the GPIO).
      await cmd(p,'types');await p.click('[data-ltab="signals"]');
      await p.fill('#sig-new-name', 'IMU INT');
      await p.press('#sig-new-name', 'Enter');
      assert.equal(await p.evaluate(() => Linkboard.doc.signals.map(s => s.name).join()), 'IMU_INT');
      await p.keyboard.press('Escape'); // unpick (adding picked it, ready to click boxes)
      assert.equal(await p.evaluate(() => testHooks.view.armSig || null), null, 'Esc unpicks the signal as it closes the panel');
      await cmd(p,'types');await p.click('[data-ltab="signals"]');
      const imu = await p.locator('[data-node="imu"] .shape').boundingBox(), st3 = await p.locator('#canvas').boundingBox();
      await drag(p, '#sig-list [data-sigdef]', imu.x + imu.width / 2, imu.y + 20);
      assert.deepEqual(await p.evaluate(() => Linkboard.doc.nodes.find(n => n.id === 'imu').sigs.map(a => a.role)), ['out']);
      assert.ok(await p.evaluate(() => testHooks.runChecks().all.some(x => /IMU_INT is only on IMU/.test(x.msg))));
      await cmd(p,'types');await p.click('[data-ltab="signals"]');
      await p.click('#sig-list [data-sigdef]');
      const mcu = await p.locator('[data-node="mcu"] .shape').boundingBox();
      await p.mouse.click(mcu.x + mcu.width / 2, mcu.y + 30);
      assert.deepEqual(await p.evaluate(() => Linkboard.doc.nodes.find(n => n.id === 'mcu').sigs.map(a => [a.role, a.port])), [['in', 'gpio']]);
      assert.ok(!(await p.evaluate(() => testHooks.runChecks().all.some(x => /IMU_INT/.test(x.msg)))));
      await p.keyboard.press('Escape');
      assert.equal(await p.locator('[data-sigflag]').count(), 2);
      assert.ok((await p.textContent('[data-sigflag^="mcu|"]')).includes('IMU_INT · GPIO'));
      // Double-click a flag to set the pin; click it to light up every box on the signal.
      const flag = await p.locator('[data-sigflag^="mcu|"] rect').boundingBox();
      await p.mouse.dblclick(flag.x + flag.width / 2, flag.y + flag.height / 2);
      await p.fill('#float-input', 'PA3'); await p.keyboard.press('Enter');
      assert.equal(await p.evaluate(() => Linkboard.doc.nodes.find(n => n.id === 'mcu').sigs[0].pin), 'PA3');
      await p.mouse.click(flag.x + flag.width / 2, flag.y + flag.height / 2);
      assert.ok(await p.evaluate(() => !!testHooks.view.focusSig && document.querySelectorAll('.node.dim').length === Linkboard.doc.nodes.length - 2));
      // Right-click the flag: make the MCU drive it too, and the check flags two outputs.
      await p.mouse.click(flag.x + flag.width / 2, flag.y + flag.height / 2, { button: 'right' });
      await p.locator('#menu .mi', { hasText: 'Drives it' }).click();
      assert.ok(await p.evaluate(() => testHooks.runChecks().all.some(x => /IMU_INT is driven by (MCU and IMU|IMU and MCU)/.test(x.msg))));
      // Copying the IMU takes its signal along, so it can be pasted into another drawing.
      await p.evaluate(() => { testHooks.view.sel = new Set(['imu']); });
      const sigCopy = await p.evaluate(() => { document.execCommand('copy'); return JSON.parse(localStorage.getItem('linkboard.clip')).signals.map(s => s.name); });
      assert.deepEqual(sigCopy, ['IMU_INT']);
      await p.close();
      console.log('PASS palette drag and drop, repeated placing, signals on boxes, GPIO ports and signal checks');
    }
    {
      // Board overview from an Altium release: the same board as a WireList, a Protel netlist with a
      // BOM, and a release zip; support parts folded into their chips; rails and busy signals as flags.
      const p = await ctx.newPage();
      await p.goto(origin);
      const fx = n => readFileSync('tests/fixtures/' + n, n.endsWith('.zip') ? null : 'utf8');
      const protel = fx('motor-controller.NET'), bom = fx('motor-controller-BOM.csv'), zip = [...fx('motor-controller-release.zip')], ipcZip = [...fx('motor-controller-ipc-release.zip')];
      const model = await p.evaluate(async ({ protel, bom, zip, ipcZip }) => {
        const { parseRelease, analyseRelease, relBoxFacts, relLabel, relReadFiles, SAMPLE_RELEASE } = testHooks;
        const sum = (files, o) => { const m = analyseRelease(parseRelease(files, o));
          return { boxes: m.blocks.map(b => `${b.ref} ${relLabel(m, b)}`).join(' | '), facts: Object.fromEntries(m.blocks.map(b => [b.ref, relBoxFacts(m, b).map(f => (f[0] ? f[0] + ' ' : '') + f[1])])),
            rails: [...m.rails.values()].map(r => `${r.name}<${r.src}`).join(' '), lines: m.railLines.map(l => `${l.from}>${l.to}`).join(' '),
            flags: m.flags.map(f => f.name + ':' + f.roles.map(r => r.join('=')).join(',')).join(' '), groups: m.lines.map(l => `${l.name}:${l.hub}>${l.refs.filter(r => r !== l.hub)}`).join(' '),
            counts: m.counts, parts: m.parts };
        };
        const files = await relReadFiles([new File([new Uint8Array(zip)], 'release.zip')]);
        // The release as the Releases program packs it: IPC-2581 per assembly, an .xlsx BOM, a part not fitted.
        const ipcFiles = await relReadFiles([new File([new Uint8Array(ipcZip)], 'ipc-release.zip')]), ipcSrc = parseRelease(ipcFiles);
        const led = analyseRelease(parseRelease(ipcFiles, { board: 1 }));
        return { wire: sum(SAMPLE_RELEASE), protel: sum([{ name: 'a.NET', text: protel }, { name: 'bom.csv', text: bom }]), zipped: sum(files), zipNames: files.map(f => f.name),
          ipc: sum(ipcFiles), ipcInfo: { boards: ipcSrc.boards, dnp: ipcSrc.dnp, used: ipcSrc.used, led: led.blocks.map(b => b.ref).join(), ledRails: [...led.rails.keys()].join() } };
      }, { protel, bom, zip, ipcZip });
      assert.deepEqual(model.zipNames, ['motor-controller.NET', 'motor-controller-BOM.csv']);
      assert.deepEqual(model.ipcInfo, { boards: ['ASM-MOTOR/Rev_A/IPC/motor-controller.cvg', 'ASM-LED/Rev_B/IPC/led.cvg'], dnp: ['R99'],
        used: ['ASM-MOTOR/Rev_A/IPC/motor-controller.cvg (IPC-2581)', 'ASM-MOTOR/Rev_A/BOM/Bill of Materials-MOTOR.xlsx (BOM, 85 parts, 1 not fitted)'], led: 'J1', ledRails: '5V' });
      for (const m of [model.wire, model.protel, model.zipped, model.ipc]) {
        assert.equal(m.parts, 84);
        assert.equal(m.boxes, 'J1 24 V in | U1 eFuse | U2 Buck 24 → 5 V | U3 LDO 5 → 3.3 V | U4 MCU | U5 CAN transceiver | J2 CAN | U6 IMU | U7 Memory | U8 Motor driver | J4 MOT | J3 Debug | U9 Supervisor');
        assert.equal(m.rails, '24V<J1 24V_P<U1 5V<U2 3V3<U3');
        assert.equal(m.lines, 'J1>U1 U1>U2 U2>U3');
        assert.ok(m.flags.startsWith('24V_P:U1=out,U8=in 5V:U2=out,U5=in 3V3:U3=out,U4=in'));
        assert.match(m.flags, / NRST:/);
        assert.equal(m.groups, 'PGOOD:U4>U1 CAN controller IO:U4>U5 I2C1:U4>U6,U7 IMU_INT:U4>U6 PWM:U4>U8 SWD:U4>J3 CAN:U5>J2 MOT:U8>J4');
        assert.deepEqual(m.facts.U1.slice(0, 4), ['TPS26600', 'Runs at 9.06–32.4 V', 'Current limit set by R15 30.1 kΩ', 'Soft start set by C20 22 nF']);
        assert.ok(m.facts.U2.includes('Output 5 V'));
        assert.ok(m.facts.U4.includes('Crystal 8 MHz') && m.facts.U4.includes('Measures 24V_P ÷ 11'));
        assert.ok(m.facts.J2.includes('Terminated 2 × 60.4 Ω split') && m.facts.J2.some(f => /^Protected ESD on CAN/.test(f)));
        assert.ok(m.facts.J1.some(f => /^Protected TVS on 24V, reverse polarity/.test(f)));
        assert.equal(m.counts.decoupling, 22); assert.equal(m.counts.tp, 14); assert.equal(m.counts.divider, 7);
      }
      // The pin types in the WireList say who drives NRST; the Protel netlist has none, so the MCU does.
      assert.match(model.wire.flags, /NRST:U4=both,U8=in,J3=in,U9=out/);
      assert.match(model.protel.flags, /NRST:U4=out,U8=in,J3=in,U9=in/);
      assert.equal(model.ipc.flags, model.protel.flags);

      // Build it from the New menu, with the example release.
      await cmd(p,'menu-new');
      await p.locator('#menu .mi', { hasText: 'From an example' }).click(); await p.locator('#menu .mi', { hasText: 'Board overview' }).click();
      await p.waitForSelector('#dlg.release .rel-nums');
      assert.equal(await p.textContent('#dlg.release .rel-nums'), '84parts→13boxes3rails as flags1signal as flags11lines');
      await p.fill('#rel-fanout', '3'); await p.dispatchEvent('#rel-fanout', 'change');
      assert.match(await p.textContent('#dlg.release .rel-nums'), /3signals as flags/);   // NRST, and I2C now that three boxes is enough
      await p.fill('#rel-fanout', '4'); await p.dispatchEvent('#rel-fanout', 'change');
      await p.click('[data-rel="new"]');
      await p.waitForFunction(() => Linkboard.doc.release && document.querySelectorAll('.railflag').length === 11);
      const built = await p.evaluate(() => ({ checks: testHooks.runChecks().all.map(x => x.msg), src: document.querySelectorAll('.railflag.src').length,
        facts: [...document.querySelectorAll('.node .fact')].length, bus: Linkboard.doc.edges.filter(e => e.taps?.length).length }));
      assert.deepEqual(built, { checks: [], src: 3, facts: built.facts, bus: 1 });
      assert.ok(built.facts > 20);
      // Double-click U1: the parts folded into it, and the sums behind its operating range.
      const id = n => p.evaluate(r => Linkboard.doc.nodes.find(n => n.ref === r).id, n);
      const u1 = await p.locator(`[data-node="${await id('U1')}"] .body`).boundingBox();
      await p.mouse.dblclick(u1.x + u1.width / 2, u1.y + u1.height / 2);
      await p.waitForSelector('#relbox-vref');
      assert.match(await p.textContent('#dlg-body'), /UVLO 9\.06 V = 1\.2 V × 486 kΩ \/ 64\.4 kΩ/);
      assert.match(await p.textContent('#dlg-body'), /R12 422k \(divider on OVP and UVLO\)/);
      await p.fill('#relbox-vref', '1.25'); await p.dispatchEvent('#relbox-vref', 'change');
      assert.ok(await p.evaluate(r => Linkboard.doc.nodes.find(n => n.ref === r).facts.some(f => f[1] === '9.44–33.8 V'), 'U1'));
      await p.keyboard.press('Escape');
      // Right-click the CAN bus line: show it as flags; right-click a flag: draw it as lines again.
      const canEdge = await p.evaluate(() => Linkboard.doc.edges.find(e => Linkboard.doc.tags.find(t => t.id === e.tag)?.name === 'CAN').id);
      const ce = await p.locator(`[data-edge="${canEdge}"] .hit`).first().boundingBox();
      await p.mouse.click(ce.x + ce.width / 2, ce.y + ce.height / 2, { button: 'right' });
      await p.locator('#menu .mi', { hasText: 'Show as flags' }).click();
      assert.deepEqual(await p.evaluate(() => [Linkboard.doc.edges.length, Linkboard.doc.release.netMode, Linkboard.doc.signals.filter(s => /^CAN[HL]$/.test(s.name)).length]), [10, { CANH: 'flag', CANL: 'flag' }, 2]);
      const fl = await p.locator(`[data-sigflag^="${await id('J2')}|"] rect`).first().boundingBox();
      await p.mouse.click(fl.x + fl.width / 2, fl.y + fl.height / 2, { button: 'right' });
      await p.locator('#menu .mi', { hasText: 'Draw as lines instead' }).click();
      assert.equal(await p.evaluate(() => Linkboard.doc.release.netMode.CANH), 'line');
      // The 3V3 rail drawn as lines: one from U3 to each box that runs from it.
      const r3 = await p.locator(`[data-sigflag^="${await id('U3')}|"] rect`).first().boundingBox();
      await p.mouse.click(r3.x + r3.width / 2, r3.y + r3.height / 2, { button: 'right' });
      await p.locator('#menu .mi', { hasText: 'Draw as lines instead' }).click();
      assert.equal(await p.evaluate(() => Linkboard.doc.edges.filter(e => e.label === '3V3' || Object.values(e.netNames || {}).includes('3V3')).length), 6);
      // Import the release again into this drawing: positions and the choices stay.
      await p.evaluate(() => { const n = Linkboard.doc.nodes.find(n => n.ref === 'U4'); n.x += 40; testHooks.render(); });
      const before = await p.evaluate(() => Linkboard.doc.nodes.find(n => n.ref === 'U4').x);
      const empty = await p.evaluate(() => { const r = document.querySelector('#canvas').getBoundingClientRect();
        for (let y = r.top + 120; y < r.bottom - 120; y += 23) for (let x = r.left + 340; x < r.right - 340; x += 29) {
          const el = document.elementFromPoint(x, y); if (el && el.closest('#canvas') && !el.closest('[data-node],[data-edge],[data-pill],[data-agg],[data-sigflag]')) return { x, y }; } });
      await p.mouse.click(empty.x, empty.y, { button: 'right' });
      await p.locator('#menu .mi', { hasText: 'Release' }).click();
      await p.locator('#menu .mi', { hasText: 'Import a newer release' }).click();
      await p.setInputFiles('#rel-in', ['tests/fixtures/motor-controller-release.zip']);
      await p.waitForSelector('[data-rel="update"]');
      await p.click('[data-rel="update"]');
      const after = await p.evaluate(() => ({ x: Linkboard.doc.nodes.find(n => n.ref === 'U4').x, n: Linkboard.doc.nodes.length,
        can: Linkboard.doc.edges.filter(e => Linkboard.doc.tags.find(t => t.id === e.tag)?.name === 'CANH').length + ':' + Linkboard.doc.signals.some(s => s.name === 'CANL'), rail: Linkboard.doc.edges.filter(e => Object.values(e.netNames || {}).includes('3V3')).length,
        flags3v3: Linkboard.doc.signals.some(s => s.name === '3V3') }));
      assert.deepEqual(after, { x: before, n: 13, can: '1:true', rail: 6, flags3v3: false });   // CANH went back to a line, CANL stayed a flag
      await p.close();
      console.log('PASS board overview from an Altium release: folding, rails and signals as flags, flags and lines, re-import');
    }
    {
      // Side quest: editing shortcuts, the live audience window, CAN and CAN FD with a proto payload, density, the document slide and the company look.
      const p = await ctx.newPage();
      await p.goto(origin + '/sidequest/');
      const pb = 'syntax = "proto3";\nmessage MotorStatus {\n  enum State { IDLE = 0; RUN = 1; FAULT = 2; }\n  uint32 rpm = 1;\n  sint32 current_ma = 2;\n  float temp_c = 3;\n  State state = 4;\n}';
      await p.evaluate(pb => {
        const { build, openDeck } = testHooks;
        const d = build('CAN review', 'clean', [
          { k: 'a', t: 'bullets', key: true, next: 'b', c: { title: 'Points', body: 'One\nTwo\nThree' } },
          { k: 'b', t: 'document', next: 'c', c: { title: 'Schematic', doc: {} } },
          { k: 'c', t: 'signal', c: { title: 'Motor status', signal: { proto: 'can', rate: '500k / 2M', text: '0x210: 01 00\nfd brs 0x18FF50E5: 0D 08 DC 0B 10 DF 12 1D 00 00 26 42 20 01', pbSchema: pb, pbType: 'MotorStatus', pbMap: '0x18FF50E5 = MotorStatus' } } }]);
        openDeck(d, { save: false });
      }, pb);
      const sel = () => p.evaluate(() => testHooks.S(testHooks.st.sel)?.c.title);
      // Shortcuts while editing: M map, S scene, arrows along the path, ? the list.
      await p.evaluate(() => { const { st, render } = testHooks; st.sel = SideQuest.deck.scenes[0].id; st.view = 'scene'; render(); });
      await p.keyboard.press('m'); assert.equal(await p.evaluate(() => testHooks.st.view), 'map');
      await p.keyboard.press('ArrowRight'); assert.equal(await sel(), 'Schematic');
      await p.keyboard.press('ArrowRight'); assert.equal(await sel(), 'Motor status');
      await p.keyboard.press('ArrowLeft'); assert.equal(await sel(), 'Schematic');
      await p.keyboard.press('s'); assert.equal(await p.evaluate(() => testHooks.st.view), 'scene');
      await p.keyboard.press('?'); assert.ok(await p.locator('#keyhelp[open]').isVisible());
      await p.keyboard.press('Escape'); assert.ok(!(await p.locator('#keyhelp[open]').count()));
      // The document slide gives the document nearly the whole slide.
      assert.ok(await p.evaluate(() => document.querySelector('#edbox .slide.docfull .dv-document').offsetWidth >= 1500 && document.querySelector('#edbox .slide.docfull .dv-document').offsetHeight >= 760));
      // CAN: frames typed as bytes go on the wire and decode back field by field, CRC and stuff count included.
      const can = await p.evaluate(() => {
        const { synthCAN, decodeCAN, levelAt, canPayloadDecoder } = testHooks, g = SideQuest.deck.scenes[2].c.signal;
        const d = synthCAN('0x123: 11 22 33\n0x18FF0001: 01 02\nfd brs 0x7FF: ' + Array(64).fill('FF').join(' ') + '\n' + g.text, '500k / 2M');
        const ann = decodeCAN(t => levelAt(d.chans[1], t), d.T, d.dec.arb, d.dec.data, canPayloadDecoder(g));
        return { pair: !!d.chans[0].pts2, ids: ann.filter(a => a.kind === 'id' && a.text).map(a => a.text), crcs: ann.filter(a => a.kind === 'crc').map(a => /matches/.test(a.detail)),
          sc: ann.filter(a => a.kind === 'stuffc').every(a => /matches/.test(a.detail)), msgs: ann.filter(a => a.row === 2).map(a => a.text + ' ' + a.detail), lens: ann.filter(a => a.kind === 'len').map(a => a.text) };
      });
      assert.deepEqual(can, { pair: true, ids: ['ID 0x123', 'ID 0x18FF0001', 'ID 0x7FF', 'ID 0x210', 'ID 0x18FF50E5'], crcs: [true, true, true, true, true], sc: true,
        msgs: ['MotorStatus rpm: 1500 · current_ma: -1200 · temp_c: 41.5 · state: RUN'], lens: ['len 13'] });
      // The slide shows CAN_H and CAN_L in one lane and the decoded message in a row of its own.
      await p.keyboard.press('ArrowRight');
      await p.waitForFunction(() => document.querySelector('#edbox .dv-signal .dvsvg'));
      assert.ok(await p.evaluate(() => [...document.querySelectorAll('#edbox .dvch')].map(t => t.textContent).join('|').includes('CAN_H / CAN_L|Bus (RX)|CAN|PROTO')));
      // Density, and the company look: logo, brand colour, footer, saved as the template for new decks.
      await p.evaluate(() => { const s = SideQuest.deck.scenes[0]; s.c.density = 'dense'; SideQuest.deck.brand = { logo: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', accent: '#C2410C', footer: 'Example Co' }; testHooks.st.sel = s.id; testHooks.render(); });
      const look = await p.evaluate(() => { const el = document.querySelector('#edbox .slide'); return [el.classList.contains('dens-dense'), !!el.querySelector('.blogo img'), el.querySelector('.bfoot')?.textContent, el.style.getPropertyValue('--s-accent')]; });
      assert.deepEqual(look, [true, true, 'Example Co', '#C2410C']);
      await p.click('[data-cmd="theme-menu"]'); await p.click('[data-brand]');
      await p.locator('#menu .mi', { hasText: 'Save as company template' }).click();
      assert.equal(await p.evaluate(() => { const d = testHooks.blankDeck(); return [d.theme, d.brand.footer].join(); }), 'clean,Example Co');
      // The audience window while editing: it shows the selected slide and follows the selection.
      const [aud] = await Promise.all([p.waitForEvent('popup'), p.keyboard.press('w')]);
      await aud.waitForFunction(() => window.SideQuest?.deck?.title === 'CAN review' && document.querySelector('#pbox .slide'));
      await p.evaluate(() => { testHooks.st.sel = SideQuest.deck.scenes[1].id; testHooks.render(); });
      await aud.waitForFunction(() => document.querySelector('#pbox > .slide')?.classList.contains('docfull'));
      await aud.close(); await p.close();
      console.log('PASS editing shortcuts, live audience window, CAN and CAN FD with proto payloads, density, document slide and company look');
    }
    {
      // M1: BOM CSV, Netlist CSV/JSON, visible edge ports, per-signal pin mapping, physical/protocol props, tag inheritance & logic-voltage checks.
      const m1 = await ctx.newPage();
      await m1.goto(origin);
      const res = await m1.evaluate(() => {
        const { bomCSV, netlistCSV, buildNetlist, effectiveSignals, effectiveProto, runChecks, render } = testHooks;
        const d = {
          id: 'm1-test', title: 'M1 Board', showPorts: true,
          nodes: [
            { id: 'mcu', name: 'MCU', shape: 'chip', color: 'blue', x: 100, y: 120, w: 160, h: 90,
              props: [['Part', 'STM32G431'], ['Description', 'Main controller']],
              budget: { cost: { typ: 4.5 }, mass: { typ: 2 } },
              ports: [{ id: 'p_uart', name: 'UART1', type: 'com-uart', dir: 'bidir', logicV: '3.3' }] },
            { id: 'sen1', name: 'Sensor A', shape: 'rounded', color: 'green', x: 420, y: 100, w: 150, h: 70,
              props: [['Part', 'SENS-100']], budget: { cost: { typ: 2.0 }, mass: { typ: 1.5 } },
              ports: [{ id: 'p_rx', name: 'UART', type: 'com-uart', dir: 'bidir', logicV: '5' }] },
            { id: 'sen2', name: 'Sensor B', shape: 'rounded', color: 'green', x: 420, y: 220, w: 150, h: 70,
              props: [['Part', 'SENS-100']], budget: { cost: { typ: 2.0 }, mass: { typ: 1.5 } },
              ports: [{ id: 'p_rx', name: 'UART', type: 'com-uart', dir: 'bidir', logicV: '3.3' }] },
          ],
          tags: [
            { id: 't_uart', src: 'com-uart', name: 'UART', cat: 'Communications', color: 'blue', style: 'solid', arrow: 'both',
              proto: { speed: '115200', voltage: '3.3' },
              signals: [{ id: 's_tx', name: 'TX', detail: 'Transmit', dir: 'out' }, { id: 's_rx', name: 'RX', detail: 'Receive', dir: 'in' }] },
            { id: 't_sens', src: null, extends: 't_uart', name: 'Sensor Link', cat: 'Communications', color: 'teal', style: 'solid', arrow: 'both',
              signals: [{ id: 's_5v', name: '5V', detail: 'Supply', dir: 'power' }] },
          ],
          edges: [
            { id: 'e1', from: 'mcu', to: 'sen1', fromPort: 'p_uart', toPort: 'p_rx', tag: 't_sens',
              sigPins: { s_tx: { from: 'PA9', to: 'pin 2' } },
              phys: { cable: 'Twisted pair', length: '0.5 m', gauge: '24 AWG', shield: true } },
            { id: 'e2', from: 'mcu', to: 'sen2', fromPort: 'p_uart', toPort: 'p_rx', tag: 't_uart' },
          ],
          signals: [{ id: 'sig1', name: 'FAULT_N', color: 'red' }],
        };
        d.nodes[0].sigs = [{ signal: 'sig1', role: 'in', pin: 'PB0' }];
        d.nodes[1].sigs = [{ signal: 'sig1', role: 'out', pin: 'INT' }];
        Linkboard.load(d);
        render();
        const bom = bomCSV();
        const nlCsv = netlistCSV();
        const nlJson = buildNetlist();
        const inh = effectiveSignals(Linkboard.doc.tags[1]).map(s => s.name);
        const proto = effectiveProto(Linkboard.doc.tags[1]);
        const chks = runChecks();
        const logicErrs = chks.all.filter(p => p.key.startsWith('logicv:') || p.key.startsWith('tagv:')).length;
        const portPins = document.querySelectorAll('.portpin[data-port-node]').length;
        return { bom, nlCsv, nlCount: nlJson.nets.length, inh, proto, logicErrs, portPins };
      });
      assert.ok(res.bom.includes('2,"Sensor A, Sensor B",SENS-100') && res.bom.includes('STM32G431'));
      assert.ok(res.nlCsv.includes('PA9') && res.nlCsv.includes('pin 2') && res.nlCsv.includes('Twisted pair') && res.nlCsv.includes('FAULT_N'));
      assert.ok(res.nlCount >= 4);
      assert.deepEqual(res.inh, ['TX', 'RX', '5V']);
      assert.equal(res.proto.speed, '115200');
      assert.ok(res.logicErrs >= 1);
      assert.equal(res.portPins, 3);
      await m1.close();
      console.log('PASS M1 BOM/netlist exports, visible edge ports, pin mapping, tag inheritance and logic-voltage checks');
    }
    {
      // M2: minimap, global search/jump-to, layer filters, container drill-down, auto-resize and layered auto-layout.
      const m2 = await ctx.newPage();
      await m2.goto(origin);
      const res = await m2.evaluate(() => {
        const { drillInto, drillUp, autoLayout, toggleMinimap, collectJumpItems, executeJump, openJumpPalette, view, render, box, byId } = testHooks;
        Linkboard.load({
          id: 'm2-test', title: 'M2 Scale',
          nodes: [
            { id: 'c1', name: 'Power Stage', shape: 'rounded', color: 'red', x: 80, y: 80, w: 320, h: 200, autoResize: true },
            { id: 'n1', name: 'Buck', shape: 'chip', color: 'amber', x: 110, y: 130, w: 120, h: 60, parent: 'c1' },
            { id: 'n2', name: 'Gate Driver', shape: 'chip', color: 'amber', x: 260, y: 130, w: 120, h: 60, parent: 'c1' },
            { id: 'ext', name: 'Host MCU', shape: 'chip', color: 'blue', x: 520, y: 130, w: 130, h: 60 },
            { id: 'iso', name: 'Unrelated Box', shape: 'rounded', color: 'slate', x: 520, y: 300, w: 130, h: 60 },
          ],
          tags: [{ id: 't1', src: 'com-spi', name: 'SPI', cat: 'Communications', color: 'blue', signals: [{ id: 's1', name: 'SCK' }] }],
          edges: [
            { id: 'e1', from: 'n1', to: 'n2', tag: 't1' },
            { id: 'e2', from: 'n2', to: 'ext', tag: 't1' },
          ],
        });
        toggleMinimap();
        const mmVisible = !document.querySelector('#minimap').hidden && document.querySelectorAll('#minimap .mm-n').length === 5;
        openJumpPalette();
        const jin = document.querySelector('#jump-in');
        jin.value = 'Gate Driver';
        jin.dispatchEvent(new Event('input', { bubbles: true }));
        const hits = collectJumpItems('Gate Driver').filter(x => x.act === 'node');
        executeJump(0);
        const jumpedSel = view.sel.has('n2');
        drillInto('c1');
        const drilledNodes = [...document.querySelectorAll('#layer g.node')].map(g => g.dataset.node);
        const hasBoundary = document.querySelector('#layer g.node[data-node="ext"]')?.classList.contains('boundary-ext');
        const hidUnrelated = !drilledNodes.includes('iso');
        const crumbShown = !document.querySelector('#drill-bar').hidden;
        drillUp();
        const backTop = view.drillId === null && document.querySelectorAll('#layer g.node').length === 5;
        /* Auto-resize grows container when child moves right */
        byId('n2').x = 600;
        render();
        const grew = box(byId('c1')).x + box(byId('c1')).w >= 720;
        /* Layered auto-layout separates layers cleanly without overlapping */
        autoLayout(null, 'LR');
        const laidOut = byId('c1').x < byId('ext').x;
        return { mmVisible, hits: hits.length, jumpedSel, hasBoundary, hidUnrelated, crumbShown, backTop, grew, laidOut };
      });
      assert.deepEqual(res, { mmVisible: true, hits: 1, jumpedSel: true, hasBoundary: true, hidUnrelated: true, crumbShown: true, backTop: true, grew: true, laidOut: true });
      await m2.close();
      console.log('PASS M2 minimap, jump search, container drill-down, auto-resize and layered auto-layout');
    }
    {
      // M3, M4 & M5: threaded review replies, KiCad/Mermaid importers, Altium §7b, collab sync, PM swimlanes/traceability, Markdown, icons/risk, gear check.
      const t1 = await ctx.newPage();
      await t1.goto(origin);
      const m345 = await t1.evaluate(() => {
        const { addAnnotation, addAnnotationReply, parseKiCadNetlist, parseMermaid, computePartFormula, compareAltiumReleases, buildTraceabilityMatrix, swimlanesHTML, renderMarkdown, runChecks, render } = testHooks;
        const kicad = parseKiCadNetlist(`(export (version D)
          (components (comp (ref U1) (value STM32)) (comp (ref U2) (value IMU)) (comp (ref J1) (value CONN)))
          (nets (net (code 1) (name /SDA) (node (ref U1) (pin 1)) (node (ref U2) (pin 2)))
                (net (code 2) (name /SCL) (node (ref U1) (pin 2)) (node (ref U2) (pin 3)))
                (net (code 3) (name GND) (node (ref U1) (pin 3)) (node (ref U2) (pin 4)) (node (ref J1) (pin 1)))))`);
        const mmd = parseMermaid(`flowchart LR\n  subgraph Pwr[Power Stage]\n    A[24V In] --> B(Buck 5V)\n  end\n  B -->|5V| C[MCU]`);
        const ilim = computePartFormula('TPS26600', 'ilim', 10000);
        const relDiff = compareAltiumReleases({ parts: [{ ref: 'U1', value: 'A' }, { ref: 'R1', value: '10k' }], nets: [{ name: 'N1' }] }, { parts: [{ ref: 'U1', value: 'B' }, { ref: 'U2', value: 'C' }], nets: [{ name: 'N1' }, { name: 'N2' }] });
        Linkboard.load({
          id: 'm345-sync', title: 'M345 Board',
          nodes: [
            { id: 'r1', name: 'REQ-01 Safety', shape: 'document', color: 'blue', x: 80, y: 100, w: 150, h: 60, owner: 'Alice', hours: 8, status: 'done', icon: '⚡', risk: 'low', notes: '**Bold** and `code`' },
            { id: 'b1', name: 'Motor Driver', shape: 'chip', color: 'green', x: 320, y: 100, w: 150, h: 60, owner: 'Bob', hours: 12, status: 'doing', risk: 'high' },
            { id: 't1', name: 'Bench Test', shape: 'rounded', color: 'teal', x: 560, y: 100, w: 150, h: 60, owner: 'Alice', hours: 4, status: 'done' },
          ],
          tags: [
            { id: 'td', src: 'pm-delivers', name: 'Delivers', cat: 'Project', color: 'blue', signals: [] },
            { id: 'tv', src: 'pm-verifies', name: 'Verifies', cat: 'Project', color: 'green', signals: [] },
            { id: 'tm', src: 'mec-gear', name: 'Gearbox', cat: 'Mechanical', color: 'amber', proto: { gearRatio: 'bad-ratio' }, signals: [] },
          ],
          edges: [
            { id: 'e1', from: 'r1', to: 'b1', tag: 'td' },
            { id: 'e2', from: 'b1', to: 't1', tag: 'tv' },
            { id: 'e3', from: 'b1', to: 't1', tag: 'tm' },
          ],
        });
        addAnnotation('node', 'b1', 'question', 'Check thermal limit?');
        const aid = Linkboard.doc.annotations[0].id;
        addAnnotationReply(aid, 'Verified at 65C');
        render();
        const trace = buildTraceabilityMatrix();
        const swim = swimlanesHTML();
        const md = renderMarkdown('**Bold** and `code`');
        const gearErr = runChecks().all.some(p => p.key === 'gear:e3');
        const hasIconRisk = !!document.querySelector('#layer .nicon') && !!document.querySelector('#layer .nrisk');
        return {
          kicadNodes: kicad.nodes.length, kicadEdges: kicad.edges.length, kicadSigs: kicad.signals.length,
          mmdNodes: mmd.doc.nodes.length, mmdNested: mmd.doc.nodes.filter(n => n.parent).length,
          ilim, relDiff, replies: Linkboard.doc.annotations[0].replies.length,
          traceVerified: trace[0]?.verified, swimHasAlice: swim.includes('Alice'), mdHasStrong: md.includes('<strong>Bold</strong>'), gearErr, hasIconRisk,
        };
      });
      assert.deepEqual(m345, {
        kicadNodes: 3, kicadEdges: 1, kicadSigs: 1,
        mmdNodes: 4, mmdNested: 2,
        ilim: '1.20 A', relDiff: { addedParts: ['U2'], removedParts: ['R1'], changedParts: ['U1'], addedNets: ['N2'], removedNets: [] },
        replies: 1, traceVerified: true, swimHasAlice: true, mdHasStrong: true, gearErr: true, hasIconRisk: true,
      });
      // Two-tab live BroadcastChannel collab sync
      const t2 = await ctx.newPage();
      await t2.goto(origin);
      await t2.evaluate(() => Linkboard.load({ id: 'm345-sync', title: 'M345 Board', nodes: [{ id: 'r1', name: 'REQ-01 Safety', x: 80, y: 100, w: 150, h: 60 }], edges: [], tags: [] }));
      await t1.evaluate(() => { Linkboard.doc.title = 'Synced Title'; testHooks.collabBroadcastDoc(); });
      await t2.waitForFunction(() => Linkboard.doc.title === 'Synced Title');
      await t2.close(); await t1.close();
      // Side quest M4: video kind, progressive builds & radial key-point menu
      const sq4 = await ctx.newPage();
      await sq4.goto(origin + '/sidequest/');
      const sqRes = await sq4.evaluate(() => {
        const { DOCKIND, loadDeck, openRadialKeys, goNext, PR } = testHooks;
        loadDeck({
          id: 'sq-m4', title: 'M4 Deck', start: 's1',
          scenes: [
            { id: 's1', x: 0, y: 0, key: true, template: 'bullets', next: 's2', c: { title: 'Step Reveal', body: 'One\nTwo\nThree', builds: true } },
            { id: 's2', x: 300, y: 0, key: true, template: 'title', c: { title: 'Finish' } },
          ],
        });
        SideQuest.present('s1');
        const step0 = PR.buildStep;
        goNext();
        const step1 = PR.buildStep;
        const stillS1 = PR.id === 's1';
        openRadialKeys();
        const radialCount = document.querySelectorAll('#pchoose .rkp-btn').length;
        return { vidKind: DOCKIND('bench-capture.mp4'), step0, step1, stillS1, radialCount };
      });
      assert.deepEqual(sqRes, { vidKind: 'video', step0: 0, step1: 1, stillS1: true, radialCount: 2 });
      await sq4.close();
      console.log('PASS M3-M5 threaded review, KiCad/Mermaid import, Altium §7b, collab sync, PM views, visuals and Side quest builds/video/radial');
    }
    {
      // M6: MCU firmware Flash/RAM & growth breakdown, Connector harness sheet, Side quest Before/After wipe, CANable slcan & MQTT-Protobuf.
      const lb6 = await ctx.newPage();
      await lb6.goto(origin);
      const r6 = await lb6.evaluate(() => {
        const { parseFirmwareMap, fwPartitionSummary, diffFirmwareBuilds, importCableHarnessJSON, buildHarnessData, harnessHTML } = testHooks;
        const mapTxt = `.text.main 0x08008000 0x2000 build/app.o\n.rodata.tls 0x0800a000 0x4000 libmbedtls.a(ssl.o)\n.bss.buf 0x20000000 0x1000 build/app.o`;
        const b1 = parseFirmwareMap(mapTxt);
        const b2 = parseFirmwareMap(JSON.stringify({ name: 'rom', symbols: { children: [{ name: 'app.o', size: 12000 }, { name: 'libmbedtls.a', size: 22000 }] } }));
        const bCsv = parseFirmwareMap('compileunits,vmsize,filesize\ncan.c,4096,3072\n');
        const diff = diffFirmwareBuilds(b1, b2);
        const part = fwPartitionSummary({ flashTotal: 524288, ramTotal: 131072, bootloader: 32768, slot0: 229376, slot1: 229376, nvs: 32768, imageFlash: 250000, imageRam: 40000 });
        Linkboard.load({ id: 'h6', title: 'Harness', nodes: [], edges: [], tags: [] });
        importCableHarnessJSON({
          connectors: [{ id: 'j1', name: 'J1 Main', partNumber: 'JST-GH-4' }, { id: 'j2', name: 'J2 Sensor', partNumber: 'JST-GH-4' }],
          harnesses: [{ name: 'Sensor Cable', from: 'j1', to: 'j2', cable: 'Twisted', gauge: '24 AWG', length: '0.8 m', shield: true,
            wires: [{ signal: '5V', fromPin: 1, toPin: 1 }, { signal: 'GND', fromPin: 2, toPin: 2 }] }],
        });
        const hd = buildHarnessData();
        const hh = harnessHTML();
        return {
          b1Flash: b1.totalFlash, b1Ram: b1.totalRam, b2Mods: b2.modules.length, csvFlash: bCsv.totalFlash,
          dFlash: diff.dFlash, topDelta: diff.deltas[0]?.name, overflow: part.overflow,
          conns: hd.connectors.length, wires: hd.wires.length, hasPinTable: hh.includes('JST-GH-4') && hh.includes('24 AWG'),
        };
      });
      assert.deepEqual(r6, {
        b1Flash: 0x6000, b1Ram: 0x1000, b2Mods: 2, csvFlash: 3072,
        dFlash: 34000 - 0x6000, topDelta: 'libmbedtls.a', overflow: true,
        conns: 2, wires: 2, hasPinTable: true,
      });
      await lb6.close();

      const sq6 = await ctx.newPage();
      await sq6.goto(origin + '/sidequest/');
      const s6 = await sq6.evaluate(() => {
        const { loadDeck, setWipePos, parseSlcanFrame, encodeMqttConnect, encodeMqttSubscribe, decodeMqttPublish, decodeLiveCanPayload } = testHooks;
        const px = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
        loadDeck({
          id: 'sq-m6', title: 'M6 Review', start: 'w1',
          scenes: [
            { id: 'w1', x: 0, y: 0, template: 'wipe', next: 'f1', c: { title: 'Thermal Compare', wipe: { before: px, after: px, beforeLabel: 'Rev A', afterLabel: 'Rev B', pos: 0.5 } } },
            { id: 'f1', x: 300, y: 0, template: 'firmware', c: { title: 'MCU Flash Budget' } },
          ],
        });
        SideQuest.present('w1');
        const wrap = document.querySelector('#pbox .wipe-wrap');
        setWipePos(wrap, 0.75, false);
        const clip = wrap.querySelector('.wipe-after').style.clipPath;
        SideQuest.present('f1');
        const fwBars = document.querySelectorAll('#pbox .fw-seg').length;
        const slClassic = parseSlcanFrame('t1233112233');
        const slFd = parseSlcanFrame('B18FF50E580102030405060708');
        const connPkt = encodeMqttConnect('test');
        const subPkt = encodeMqttSubscribe('can/rx', 7);
        // Construct a QoS-0 MQTT PUBLISH packet: topic "can/0x123", payload [0x01, 0x02]
        const topicBytes = [...new TextEncoder().encode('can/0x123')];
        const pubRaw = new Uint8Array([0x30, 2 + topicBytes.length + 2, 0, topicBytes.length, ...topicBytes, 0x01, 0x02]);
        const pubDec = decodeMqttPublish(pubRaw);
        const liveProto = decodeLiveCanPayload({ pbSchema: 'message Ping { uint32 val = 1; }', pbType: 'Ping', pbLen: 'prefix' }, { id: 0x123, fd: true, data: [2, 8, 42, 0] });
        return {
          clip, fwBars,
          slClassic: slClassic.textLine, slFd: slFd.textLine,
          connHdr: connPkt[0], subHdr: subPkt[0],
          pubTopic: pubDec.topic, pubLen: pubDec.payload.length,
          liveProtoText: liveProto?.text,
        };
      });
      assert.deepEqual(s6, {
        clip: 'inset(0px 0px 0px 75%)', fwBars: 5,
        slClassic: '0x123: 11 22 33', slFd: 'fd brs 0x18FF50E5: 01 02 03 04 05 06 07 08',
        connHdr: 0x10, subHdr: 0x82,
        pubTopic: 'can/0x123', pubLen: 2,
        liveProtoText: 'Ping',
      });
      await sq6.close();
      console.log('PASS M6 MCU firmware map/growth diff, connector harness sheet, Before/After wipe and CANable slcan / MQTT-Protobuf');
    }
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
}
main().catch(e => { console.error(e); process.exitCode=1; });
