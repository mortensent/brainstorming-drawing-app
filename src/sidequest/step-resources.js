/* STEP resources are loaded only on demand. Portable decks carry their own
   copy in a separate script, never in imported deck JSON or localStorage. */
const stepModules = ['three.core.js','three.module.js','TrackballControls.js','free-turn.js','geom.js','features.js','modeldiff.js','ui.js','step.js'];
const stepFiles = [...stepModules,'viewer.css','occt-import-js.js','step-worker.js','occt-import-js.wasm','license.three.txt','license.occt.txt','license.occt-import-js.txt'];
let stepAssets, stepRuntime;
function getStepAssets() {
  if (!stepAssets) stepAssets = (async () => {
    const packed = $('#step-assets').textContent;
    if (packed) return JSON.parse(packed);
    return Object.fromEntries(await Promise.all(stepFiles.map(async name => {
      const r = await fetch((window.STEP_DIR || 'step/') + name);
      if (!r.ok) throw Error('Could not load ' + name);
      return [name, name.endsWith('.wasm') ? await blobToDataURL(await r.blob()) : await r.text()];
    })));
  })().catch(e => { stepAssets = null; throw e; });
  return stepAssets;
}
async function stepResources() {
  const a = await getStepAssets();
  if (stepRuntime) return stepRuntime;
  const js = source => URL.createObjectURL(new Blob([source], {type:'text/javascript'}));
  // Resolve the small, fixed module graph to blob URLs, including on file://.
  const urls = {};
  for (const name of stepModules) {
    urls[name] = js(a[name].replace(/from '(three|\.\/[^']+\.js)'/g, (_, dep) => {
      const path = dep === 'three' ? 'three.module.js' : dep.slice(2);
      if (!urls[path]) throw Error('Missing STEP dependency ' + path);
      return "from '" + urls[path] + "'";
    }));
  }
  return stepRuntime = { module: urls['step.js'], css: a['viewer.css'],
    worker: js(a['occt-import-js.js'] + '\n' + a['step-worker.js']), wasm: dataURLToBlob(a['occt-import-js.wasm']) };
}
const stepModels = new Map();
function readStep(file, fine) {
  const key = file.id + ':' + fine;
  if (stepModels.has(key)) return stepModels.get(key);
  const job = (async () => {
    const res = await stepResources();
    const [buffer, wasm] = await Promise.all([file.blob.arrayBuffer(), res.wasm.arrayBuffer()]);
    const w = new Worker(res.worker);
    try {
      return await new Promise((resolve, reject) => {
        w.onmessage = e => e.data.error ? reject(Error(e.data.error)) : resolve(e.data);
        w.onerror = e => reject(Error(e.message || 'The STEP reader stopped.'));
        w.postMessage({buffer, wasm, fine, ext:'step'}, [buffer, wasm]);
      });
    } finally { w.terminate(); }
  })();
  stepModels.set(key, job);
  job.catch(() => stepModels.delete(key));
  if (stepModels.size > 3) stepModels.delete(stepModels.keys().next().value);
  return job;
}
/* A second device reads the models itself, so it starts on the ones that are close before they are asked for. */
let stepAhead = Promise.resolve();
function readAhead(s) {
  if (!s) return; const n1 = nextScene(s), near = [s, n1, n1 && nextScene(n1), ...s.detours.map(d => S(d.to))].filter(Boolean), docs = near.flatMap(x => [x.template === 'document' && !x.c.doc?.useLink && DOCKIND(x.c.doc?.name || '') === 'step' && x.c.doc, x.template === 'bom' && deck.boms?.[x.c.bom?.id]?.model]).filter(g => g?.fileId).slice(0, 3);
  for (const g of docs) stepAhead = stepAhead.then(async () => { const blob = await FILES.get(g.fileId); if (blob) await readStep({ id: g.fileId, name: g.name, blob }, false); }).catch(() => {});
}
/* ---- the same view of a model on two devices: where the camera is, and what is switched on */
const CAMS = new Map(), camKey = frame => { const s = frame.closest('#pbox > .slide'); return s ? s.dataset.sid + '/' + frame.dataset.file : null; };
function sendCam(frame) { const k = frame.stepViewer?.mirrored && camKey(frame); if (!k || AUDIENCE || !TWIN.on || !TWIN.lead) return; bc.postMessage({ t: 'cam', k, s: frame.stepViewer.mirrored() }); }
function receiveCam(m) { CAMS.set(m.k, m.s); for (const f of pbox?.querySelectorAll('iframe.step-view') || []) if (f.stepViewer && camKey(f) === m.k) f.stepViewer.follow(m.s); }
// Mirror the actual WebGL frame and its labels to the projector, including
// snaps, section cuts and measurements, without a second CAD computation.
function mirrorStep(frame, source) {
  const dst = frame.contentDocument;
  const canvas = dst.createElement('canvas'), ctx = canvas.getContext('2d');
  function paint() {
    if (!frame.isConnected || !source.isConnected) { source.removeEventListener('stepdraw', paint); return; }
    const src = source.contentDocument;
    const original = src?.querySelector('canvas');
    if (!original) return;
    if (canvas.width !== original.width || canvas.height !== original.height) {
      canvas.width = original.width; canvas.height = original.height;
    }
    canvas.style.cssText = original.style.cssText;
    ctx.drawImage(original, 0, 0);
    const section = dst.querySelector('section');
    section.replaceChildren(canvas, ...Array.from(src.querySelector('section').children).filter(n => n !== original).map(n => dst.importNode(n,true)));
    for (const tag of ['header','aside']) dst.querySelector(tag).replaceWith(dst.importNode(src.querySelector(tag),true));
  }
  source.addEventListener('stepdraw', paint);
  source.addEventListener('stepfailed', () => { dst.querySelector('section').textContent = 'Unable to preview this STEP file.'; }, {once:true});
  frame.contentWindow.addEventListener('pagehide', () => source.removeEventListener('stepdraw', paint));
  source.stepViewer?.render();
}
async function mountStep(frame, g, url) {
  const fail = error => {
    if (!frame.isConnected) return;
    const box = document.createElement('div');
    box.className = 'dvfile';
    box.innerHTML = '<b>STEP preview unavailable</b><p></p><a class="dvopen">Download model</a>';
    box.querySelector('p').textContent = String(error.message || error).slice(0,250);
    frame.dispatchEvent(new Event('stepfailed'));
    Object.assign(box.querySelector('a'), {href:url, download:g.name});
    frame.replaceWith(box);
  };
  try {
    const res = await stepResources();
    if (!frame.isConnected) return;
    frame.onload = async () => {
      frame.onload = null;
      const win = frame.contentWindow, doc = frame.contentDocument;
      try {
        if (AUDIENCE && session && window.opener) {
          let source;
          try {
            const sid = frame.closest('[data-sid]').dataset.sid;
            source = Array.from(window.opener.document.querySelectorAll('#pbox iframe.step-view'))
              .find(f => f.dataset.file === g.fileId && f.closest('[data-sid]').dataset.sid === sid);
          } catch { /* Some browsers isolate local-file windows. Render independently. */ }
          if (source) {
            mirrorStep(frame, source); return;
          }
        }
        const file = {id:g.fileId, name:g.name, blob:await FILES.get(g.fileId)};
        const cmpBlob = g.compareFileId ? await FILES.get(g.compareFileId) : null;
        const compare = cmpBlob ? {file:{id:g.compareFileId, name:g.compareName || 'Earlier.step', blob:cmpBlob}, rev:{label:(g.compareName || 'Earlier').replace(/\.(step|stp)$/i,'')}} : null;
        if (!frame.isConnected) return;
        win.stepOptions = { file, compare, readModel:readStep, stage:doc.querySelector('section'), tools:doc.querySelector('header'),
          extra:() => doc.querySelector('aside'),
          onPick:body=>frame.onBody ? frame.onBody(body) : matchReverse(frame.closest('.dv'),body==null?'':'body:'+body), onDraw:() => { frame.dispatchEvent(new Event('stepdraw')); sendCam(frame); } };
        win.stepReady = viewer => {
          if (!viewer) return;
          frame.stepViewer = viewer;
          const tools = doc.querySelector('header'), parts = doc.querySelector('aside');
          const toggle = doc.createElement('button'); toggle.textContent = 'Parts';
          toggle.onclick = () => toggle.classList.toggle('on', !(parts.hidden = !parts.hidden));
          const download = doc.createElement('a'); download.href = url; download.download = g.name; download.textContent = 'Download';
          tools.append(toggle, download);
          win.addEventListener('pagehide', () => viewer.destroy(), {once:true});
          win.addEventListener('keydown', e => {
            if (!PR.on || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
            if (e.target.matches('select,input') && e.key !== 'Escape') return;
            if (e.key === 'Enter' && e.target.matches('button,a')) return;
            const key = new KeyboardEvent('keydown', {key:e.key, cancelable:true});
            document.dispatchEvent(key);
            if (key.defaultPrevented) e.preventDefault();
          });
          for (const ev of ['pointerdown', 'wheel', 'keydown']) win.addEventListener(ev, () => TWIN.touch(), true);
          if (frame.onReady) frame.onReady(viewer); else restoreView(frame);
          if (TWIN.on && !TWIN.lead && CAMS.has(camKey(frame))) viewer.follow(CAMS.get(camKey(frame)));
          viewer.render();
        };
        win.stepFailed = fail;
        const script = doc.createElement('script');
        script.type = 'module';
        script.textContent = 'import("' + res.module + '").then(m => m.mount(window.stepOptions)).then(window.stepReady).catch(window.stepFailed)';
        doc.body.appendChild(script);
      } catch (e) { fail(e); }
    };
    frame.srcdoc = '<!doctype html><meta charset="utf-8"><style>' + res.css + '</style><header></header><main><section><div class="loading">Preparing STEP model…</div></section><aside hidden></aside></main>';
  } catch (e) { fail(e); }
}

