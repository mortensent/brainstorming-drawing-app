// Draws the app and file icons from the same pictures as the app switcher. Run after changing app/apps.json.
const fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const SIZES=[256,64,48,32,24,16];
(async()=>{
  const {apps}=JSON.parse(fs.readFileSync(path.join(__dirname,'../app/apps.json'))),b=await chromium.launch({executablePath:process.env.CHROME_PATH}),out=path.join(__dirname,'icons');fs.mkdirSync(out,{recursive:true});
  try{for(const a of apps){
    const p=await b.newPage(),draw=async n=>{await p.setViewportSize({width:n,height:n});await p.setContent(`<style>*{margin:0;box-sizing:border-box}html{background:none}body{width:${n}px;height:${n}px;padding:${n>32?n*.04:0}px}div{width:100%;height:100%;border-radius:22%;background:${a.bg};display:grid;place-items:center}svg{width:66%;height:66%}</style><div>${a.icon}</div>`);return p.screenshot({omitBackground:true})};
    if(a.id==='linkboard')fs.writeFileSync(path.join(out,'linkboard.png'),await draw(512));
    const pics=[];for(const n of SIZES)pics.push(await draw(n));const head=Buffer.alloc(6+16*pics.length);head.writeUInt16LE(1,2);head.writeUInt16LE(pics.length,4);let at=head.length;
    pics.forEach((x,i)=>{const o=6+16*i,n=SIZES[i]%256;head[o]=n;head[o+1]=n;head.writeUInt16LE(1,o+4);head.writeUInt16LE(32,o+6);head.writeUInt32LE(x.length,o+8);head.writeUInt32LE(at,o+12);at+=x.length});
    fs.writeFileSync(path.join(out,a.id+'.ico'),Buffer.concat([head,...pics]));await p.close();
  }}finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
