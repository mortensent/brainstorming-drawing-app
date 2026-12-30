// Wi-Fi to the tablet: what may be joined, the profile Windows is given, and lines both ways over a real socket.
const assert=require('node:assert/strict'),net=require('node:net'),os=require('node:os'),fs=require('node:fs');
const {WifiLane,good,profile,profileNow}=require('../wifi-lane.js'),wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const m={ssid:'AndroidShare_12',pass:'a<b&c"d12',sae:false,port:4001,addresses:['192.168.49.1'],key:'0123456789abcdef'};
  assert.ok(good(m));for(const x of [{ssid:''},{ssid:'x'.repeat(33)},{ssid:'a\nb'},{pass:'short'},{pass:'x'.repeat(64)},{port:0},{port:'80'},{key:'zz'},{addresses:'1.2.3.4'}])assert.ok(!good({...m,...x}),JSON.stringify(x));assert.ok(!good(null));
  const p=profile(m);assert.match(p,/<hex>416E64726F696453686172655F3132<\/hex>/);assert.match(p,/<keyMaterial>a&lt;b&amp;c&quot;d12<\/keyMaterial>/);assert.match(p,/>WPA2PSK</);assert.match(profile({...m,sae:true}),/>WPA3SAE</);
  assert.equal(profileNow('    SSID                   : Home\r\n    Profile                : Home Wi-Fi 5 \r\n    Signal : 90%'),'Home Wi-Fi 5');assert.equal(profileNow('    Profil                 : Büro: 2\r\n'),'Büro: 2');assert.equal(profileNow('nothing'),null);
  // the key goes first, long lines arrive whole, and the end is noticed
  const heard=[],told=[];let sock;const tab=net.createServer(s=>{sock=s;s.setEncoding('utf8').on('data',d=>heard.push(d)).on('error',()=>{})});await new Promise(r=>tab.listen(0,'127.0.0.1',r));const port=tab.address().port,here={...m,port,addresses:['203.0.113.9','127.0.0.1']};
  const lane=new WifiLane({dry:true,temp:os.tmpdir(),tell:x=>told.push(x)});assert.deepEqual(await lane.join(here),{ok:true});assert.equal(await lane.send('two\nlines'),false);assert.equal(await lane.send('é'.repeat(300000)),true);await wait(200);const all=heard.join('').split('\n');assert.equal(all[0],m.key);assert.equal(all[1].length,300000);
  const long='ü'.repeat(400000);sock.write(long.slice(0,1000));sock.write(long.slice(1000)+'\nshort\n');for(let i=0;i<60&&told.length<2;i++)await wait(50);assert.equal(told[0].text,long);assert.equal(told[1].text,'short');sock.destroy();for(let i=0;i<60&&told.length<3;i++)await wait(50);assert.deepEqual(told[2],{what:'lost'});assert.equal(await lane.send('x'),false);
  // stopped while it is still trying
  tab.close();const late=lane.join({...here,port:1});await wait(300);await lane.leave();assert.deepEqual(await late,{error:'Stopped'});
  if(process.platform!=='win32')assert.match((await new WifiLane({dry:false,temp:os.tmpdir(),tell(){}}).join(m)).error,/only works on Windows/);
  else{const real=new WifiLane({dry:false,temp:os.tmpdir(),tell(){}}),t=Date.now(),r=await Promise.race([real.join(m),wait(20000).then(()=>real.leave()).then(()=>({error:'left'}))]);console.log('without Wi-Fi:',r.error,Date.now()-t,'ms');assert.ok(r.error);assert.ok(!fs.readdirSync(os.tmpdir()).some(f=>f.startsWith('linkboard-wifi-')),'no password is left behind')}
  console.log('lane ok');
})().catch(e=>{console.error(e);process.exit(1)});
