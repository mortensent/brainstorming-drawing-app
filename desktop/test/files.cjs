// Reading and writing files: only what was chosen, never half written, never over somebody else's change.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {Files}=require('../files.js'),TMP=fs.mkdtempSync(path.join(os.tmpdir(),'files-')),at=n=>path.join(TMP,n);
(async()=>{
  try{
    let saved=0;const f=new Files([],()=>saved++),a=at('Pump – Ø5.linkboard');fs.writeFileSync(a,'\uFEFF{"a":1}');
    // nothing before it is chosen; never another kind of file
    assert.ok((await f.read(a)).error);assert.equal(await f.stat(a),null);assert.ok((await f.write(a,'x',null)).error);assert.equal(fs.readFileSync(a,'utf8'),'\uFEFF{"a":1}');
    for(const p of [at('x.txt'),at('x.linkboard.exe'),'x.linkboard',at('x.linkboard\0.txt'),at('linkboard'),null,5,{}]){assert.equal(f.grant(p),null,String(p));assert.ok((await f.read(p)).error)}
    assert.equal(f.grant(a),a);let r=await f.read(a);assert.equal(r.text,'{"a":1}');assert.equal(r.name,path.basename(a));assert.deepEqual(f.recent,[a]);assert.equal(saved,1);
    assert.equal(f.grant(path.join(TMP,'sub','..',path.basename(a))),a,'the same file by another way');if(process.platform==='win32')assert.ok(f.allowed(a.toUpperCase().replace('.LINKBOARD','.linkboard')));
    // saved, and the date alone is not a change
    let w=await f.write(a,'{"a":2}',r.stamp);assert.ok(w.stamp);assert.equal(fs.readFileSync(a,'utf8'),'{"a":2}');fs.utimesSync(a,new Date(),new Date(Date.now()+5000));assert.equal((await f.stat(a)).stamp,w.stamp);assert.equal((await f.write(a,'{"a":3}',w.stamp)).stamp!==w.stamp,true);
    // changed by something else, in the same second and of the same length
    const s=(await f.stat(a)).stamp;fs.writeFileSync(a,'{"a":9}');fs.utimesSync(a,new Date(),new Date(Date.now()+9000));assert.ok((await f.write(a,'{"a":4}',s)).changed);assert.equal(fs.readFileSync(a,'utf8'),'{"a":9}');assert.ok((await f.write(a,'{"a":4}',null)).stamp,'unless that is what was asked');
    // many at once end with the last one, and leave nothing behind
    await Promise.all(Array.from({length:12},(_,i)=>f.write(a,JSON.stringify({i,x:'y'.repeat(i*50000)}),null)));assert.equal(JSON.parse(fs.readFileSync(a,'utf8')).i,11);assert.deepEqual(fs.readdirSync(TMP),[path.basename(a)]);
    // gone, or its folder is
    const now=(await f.stat(a)).stamp;fs.rmSync(a);assert.equal(await f.stat(a),null);assert.ok((await f.write(a,'{}',now)).gone);assert.match((await f.read(a)).error,/not there any more/);assert.ok((await f.write(a,'{}',null)).stamp);
    const d=path.join(TMP,'usb','b.sidequest');fs.mkdirSync(path.dirname(d));f.grant(d);const ds=(await f.write(d,'{}',null)).stamp;fs.rmSync(path.dirname(d),{recursive:true});assert.match((await f.write(d,'{}',ds)).error,/cannot be reached/);
    // a file that may not be changed keeps what it had, and says so
    if(process.platform==='win32'||process.getuid?.()){const lock=process.platform==='win32'?a:TMP;fs.chmodSync(lock,0o444&~(lock===TMP?0:0)|(lock===TMP?0o111:0));const x=await f.write(a,'{"no":1}',null);fs.chmodSync(lock,0o755);assert.match(x.error||'',/does not allow/);assert.equal(fs.readFileSync(a,'utf8'),'{}');assert.deepEqual(fs.readdirSync(TMP),[path.basename(a)])}
    // the list of recent ones: what is still there, newest first, no repeats; what was in it may be opened next time
    const b=at('Two.plotline');f.grant(b);await f.write(b,'{}',null);await f.read(a);await f.read(b);assert.deepEqual((await f.list()).map(x=>[x.name,x.kind]),[['Two.plotline','plotline'],[path.basename(a),'drawing']]);
    const g=new Files([...f.recent,'C:\\nope.exe',7]);assert.equal((await g.read(b)).text,'{}');assert.equal((await g.list()).length,2);
    console.log('files ok');
  }finally{fs.rmSync(TMP,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exit(1)});
