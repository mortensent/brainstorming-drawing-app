// Recognition works in page units. Use screen tolerances for small gaps at
// corners and endpoints, and relative distances for the outline itself.
const SmartGeometry = (() => {
  const dist = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
  const ends = p => [p[0],p.at(-1)];
  const length = p => p.slice(1).reduce((n,q,i) => n+dist(p[i],q),0);
  const center = b => [b.x+b.w/2,b.y+b.h/2];
  const inside = ([x,y],b,pad=0) => x>=b.x-pad && y>=b.y-pad && x<=b.x+b.w+pad && y<=b.y+b.h+pad;
  const contains = (outer,b,pad=0) => inside([b.x,b.y],outer,pad) && inside([b.x+b.w,b.y+b.h],outer,pad);
  function segment(p,a,b) {
    const dx=b[0]-a[0], dy=b[1]-a[1];
    const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1)));
    return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy);
  }
  function simplify(p,tol,depth=0) {
    let split=0, max=tol;
    if(depth<12) for(let i=1;i<p.length-1;i++) {
      const d=segment(p[i],p[0],p.at(-1));
      if(d>max) { max=d; split=i; }
    }
    return split ? [...simplify(p.slice(0,split+1),tol,depth+1).slice(0,-1),...simplify(p.slice(split),tol,depth+1)] : ends(p);
  }
  function outline(shape,b) {
    let corners;
    switch(shape) {
      case 'ellipse': corners=Array.from({length:40},(_,i)=>[.5+.5*Math.cos(i*Math.PI/20),.5+.5*Math.sin(i*Math.PI/20)]); break;
      case 'diamond': corners=[[.5,0],[1,.5],[.5,1],[0,.5]]; break;
      case 'triangle': corners=[[.5,0],[1,1],[0,1]]; break;
      case 'parallelogram': corners=[[.18,0],[1,0],[.82,1],[0,1]]; break;
      case 'pill': {
        const r=Math.min(b.w,b.h)/2, arc=(cx,cy,from)=>Array.from({length:9},(_,i)=>{
          const t=(from+i*22.5)*Math.PI/180;
          return [(cx+r*Math.cos(t))/b.w,(cy+r*Math.sin(t))/b.h];
        });
        corners=b.w>b.h?[...arc(b.w-r,r,-90),...arc(r,r,90)]:[...arc(r,r,180),...arc(r,b.h-r,0)];
        break;
      }
      case 'hexagon': corners=[[.2,0],[.8,0],[1,.5],[.8,1],[.2,1],[0,.5]]; break;
      case 'rounded': corners=[[.13,0],[.87,0],[.96,.04],[1,.13],[1,.87],[.96,.96],[.87,1],[.13,1],[.04,.96],[0,.87],[0,.13],[.04,.04]]; break;
      default: corners=[[0,0],[1,0],[1,1],[0,1]];
    }
    return [...corners,corners[0]].map(([x,y])=>[b.x+b.w*x,b.y+b.h*y]);
  }
  // People rarely stop exactly where they started. If the end of a stroke runs
  // on over its own beginning, keep one turn. The surplus has to follow the
  // outline, so letters such as e and 6 are not cut down to their loop.
  function oneTurn(points) {
    const total=length(points), raw=dist(...ends(points));
    const at=[0];
    for(let i=1;i<points.length;i++) at.push(at[i-1]+dist(points[i-1],points[i]));
    let cut=null, best=raw*.6;
    const consider=(i,j)=>{
      const d=dist(points[i],points[j]);
      if(d<best) { best=d; cut=[i,j]; }
    };
    for(let i=1;i<points.length-1;i++) {
      if(at[i]<total*.35) consider(i,points.length-1);
      if(at[i]>total*.65) consider(0,i);
    }
    if(!cut) return points;
    const kept=points.slice(cut[0],cut[1]+1), b=inkBounds([{points:kept.map(([x,y])=>[x,y,0])}]);
    const near=Math.min(b.w,b.h)*.25;
    const surplus=[...points.slice(0,cut[0]),...points.slice(cut[1]+1)];
    return surplus.every(p=>kept.some((q,i)=>i && segment(p,kept[i-1],q)<near)) ? kept : points;
  }
  function classify(points,scale,minimum=39) {
    if(points.length<4) return;
    points=oneTurn(points);
    // Ink thickness should not change the classification of sharp corners.
    const b=inkBounds([{points:points.map(([x,y])=>[x,y,0])}]), small=Math.min(b.w,b.h), large=Math.max(b.w,b.h);
    if(small*scale<Math.min(24,minimum) || large*scale<minimum) return;
    // Normalise aspect ratio and sample along edges, not by pen event count.
    const unit=points.map(([x,y])=>[(x-b.x)/b.w,(y-b.y)/b.h]);
    // A gap may be up to half a side. More than that is a U, a C or a wire.
    const open=dist(...ends(unit)), loose=open>.3 && dist(...ends(points))>13/scale;
    if(loose && open>.5) return;
    unit.push(unit[0]);
    const perimeter=length(unit);
    if(perimeter<2.4 || perimeter>5.7) return;
    const samples=[], step=perimeter/Math.ceil(perimeter*40);
    let next=0, along=0;
    for(let i=1;i<unit.length;i++) {
      const a=unit[i-1], z=unit[i], d=dist(a,z);
      for(;next<along+d;next+=step) samples.push([a[0]+(z[0]-a[0])*(next-along)/d,a[1]+(z[1]-a[1])*(next-along)/d]);
      along+=d;
    }
    const scores=['rect','rounded','ellipse','diamond','triangle','hexagon','parallelogram',...(large>small*1.6?['pill']:[])].map(shape=>{
      const path=outline(shape,{x:0,y:0,w:b.w,h:b.h}).map(([x,y])=>[x/b.w,y/b.h]);
      let sum=0;
      for(const p of samples) {
        let d=Infinity;
        for(let i=1;i<path.length;i++) d=Math.min(d,segment(p,path[i-1],path[i]));
        sum+=d*d;
      }
      const miss=Math.max(...path.map(q=>samples.reduce((d,p)=>Math.min(d,dist(q,p)),Infinity)));
      // A skewed box is far more often meant as a box than as a parallelogram.
      const rare=shape==='parallelogram' ? .015 : 0;
      return {shape,score:Math.sqrt(sum/samples.length)+.24*miss+rare};
    }).sort((a,b)=>a.score-b.score);
    if(scores[0].score>(loose?.11:.16)) return;
    if(['rect','rounded'].includes(scores[0].shape)) {
      // How far each corner stands out from the path just before and after it.
      // A right angle stands out by about .11 and an arc by about half that.
      const n=samples.length, reach=6;
      const sharp=[[0,0],[1,0],[1,1],[0,1]].map(c=>{
        const at=samples.reduce((m,p,i)=>dist(p,c)<dist(samples[m],c)?i:m,0);
        return segment(samples[at],samples[(at-reach+n)%n],samples[(at+reach)%n]);
      }).sort((a,b)=>a-b);
      scores[0].shape=(sharp[1]+sharp[2])/2>.075?'rect':'rounded';
    }
    // Nearly round means a circle.
    if(scores[0].shape==='ellipse' && small>large*.8) {
      const d=(small+large)/2;
      return {...scores[0],x:b.x+(b.w-d)/2,y:b.y+(b.h-d)/2,w:d,h:d};
    }
    return {...scores[0],...b};
  }
  // Continue p along q. Where two strokes run over each other, drop the overlap.
  function extend(p,q) {
    const raw=dist(p.at(-1),q[0]);
    let best=raw*.6, a=p.length, b=0;
    const P=length(p)*.3, Q=length(q)*.3;
    for(let i=p.length-2,run=0;i>0;i--) {
      run+=dist(p[i],p[i+1]); if(run>P) break;
      const d=dist(p[i],q[0]); if(d<best) {best=d; a=i+1; b=0;}
    }
    for(let i=1,run=0;i<q.length-1;i++) {
      run+=dist(q[i-1],q[i]); if(run>Q) break;
      const d=dist(q[i],p.at(-1)); if(d<best) {best=d; a=p.length; b=i;}
    }
    const cut=a<p.length || b>0;
    return {d:cut?best:raw,path:[...p.slice(0,a),...q.slice(b)]};
  }
  // Join separately drawn sides in either direction, with bounded search at
  // junctions so text and dense sketches cannot create unbounded recursion.
  // The result always includes the first stroke.
  function chain(first,sides,scale,reach,minimum) {
    let attempts=0;
    function join(p,parts) {
      if(++attempts>32) return null;
      if(parts.length>1 && dist(...ends(oneTurn(p)))<reach*1.25) {
        const shape=classify(p,scale,minimum);
        if(shape) return {shape,parts,path:p};
      }
      if(parts.length>=6) return null;
      const candidates=[];
      for(const i of sides) if(!parts.includes(i)) for(const q of [i.p,[...i.p].reverse()]) {
        const c=extend(p,q);
        if(c.d<reach) candidates.push({i,...c});
      }
      for(const c of candidates.sort((a,b)=>a.d-b.d).slice(0,3)) {
        const hit=join(c.path,parts.concat(c.i));
        if(hit) return hit;
      }
      return null;
    }
    return join(first.p,[first]);
  }
  // Pen mode: does the newest stroke close a shape with the ones before it?
  // People leave wider gaps at the corners of a large shape.
  function closeShape(strokes,scale) {
    const items=strokes.map(p=>({p})), b=inkBounds(strokes.map(p=>({points:p.map(([x,y])=>[x,y,0])})));
    const hit=chain(items.at(-1),items.slice(0,-1),scale,Math.max(24/scale,Math.min(60/scale,Math.hypot(b.w,b.h)*.12)),24);
    return hit && {path:hit.path,used:hit.parts.map(i=>i.p)};
  }
  function line(points,scale) {
    if(points.length<2) return;
    const total=length(points);
    if(total*scale<12) return;
    const path=simplify(points,Math.max(2/scale,total*.035));
    let longest=0, idx=0;
    for(let i=1;i<path.length;i++) {
      const d=dist(path[i-1],path[i]);
      if(d>longest) { longest=d; idx=i; }
    }
    if(longest*scale<12 || longest<total*.43) return;
    const a=path[idx-1], b=path[idx];
    // A head can be drawn in the same stroke as the shaft, including a retrace.
    const head=(extra,tip,tail)=>extra.length && extra.every(p=>dist(p,tip)<longest*.48 && dist(p,tail)<=longest+3/scale);
    const start=head(path.slice(0,idx-1),a,b), end=head(path.slice(idx+1),b,a);
    if(path.length>2 && !start && !end && dist(...ends(points))<total*.94) return;
    if(!start && !end) return {a:points[0],b:points.at(-1),len:dist(...ends(points))};
    return {a,b,len:longest,start:!!start,end:!!end};
  }
  // Hand-drawn wires wobble, bend at right angles, stop short of a box or run
  // into it, and often carry their arrowhead in the same stroke. Trim heads
  // first, then accept any path that is not a scribble.
  function connector(points,scale) {
    if(points.length<2) return;
    const total=length(points);
    if(total*scale<14) return;
    let path=simplify(points,Math.max(2.5/scale,total*.04));
    const R=Math.min(total*.35,45/scale);
    function head(q) {
      for(let k=1;k<q.length-1;k++) {
        const tip=q[k], rest=q.slice(k+1);
        if(!rest.every(p=>dist(p,tip)<=R) || Math.max(...rest.map(p=>dist(p,tip)))<7/scale) continue;
        const u=[tip[0]-q[k-1][0],tip[1]-q[k-1][1]], v=[rest[0][0]-tip[0],rest[0][1]-tip[1]];
        if((u[0]*v[0]+u[1]*v[1])/(Math.hypot(...u)*Math.hypot(...v)||1)>-.2) continue;
        return length(q.slice(0,k+1))>=total*.45 ? q.slice(0,k+1) : null;
      }
      return null;
    }
    const end=head(path);
    if(end) path=end;
    const start=head([...path].reverse());
    if(start) path=start.reverse();
    const a=path[0], b=path.at(-1), len=dist(a,b);
    if(len*scale<14 || length(path)>len*3 || path.length>8) return;
    const straight=path.every(p=>segment(p,a,b)<=Math.max(4/scale,len*.08));
    return {a,b,tailA:path[1],tailB:path.at(-2),len,path,start:!!start,end:!!end,straight};
  }
  const area=b=>b.w*b.h;
  const gap=([x,y],n)=>Math.hypot(Math.max(n.x-x,0,x-n.x-n.w),Math.max(n.y-y,0,y-n.y-n.h));
  // A wire end belongs to the box it touches, runs into or stops just short
  // of. A box near the point beats the container it sits in.
  function attach(p,targets,tol,unit) {
    const near=targets.filter(n=>gap(p,n)<tol);
    const pick=near.filter(c=>!near.some(o=>o!==c && contains(c,o) && area(o)<area(c) && gap(p,o)<40*unit));
    return pick.sort((a,b)=>gap(p,a)-gap(p,b) || area(a)-area(b))[0] || null;
  }
  function arrowHeads(l,items,used,unit) {
    const ink=[];
    function at(tip,tail) {
      const wings=[];
      const tx=tail[0]-tip[0], ty=tail[1]-tip[1], tl=Math.hypot(tx,ty)||1;
      const radius=Math.min(46*unit,l.len*.5);
      for(const i of items) {
        if(used.has(i) || i.p.length<2) continue;
        if(!i.p.every(p=>dist(p,tip)<=radius) || !i.p.some(p=>dist(p,tip)<16*unit)) continue;
        const signs=new Set();
        for(const p of i.p) {
          const dx=p[0]-tip[0],dy=p[1]-tip[1];
          const along=(dx*tx+dy*ty)/tl, across=(dx*ty-dy*tx)/tl;
          if(along>3*unit && Math.abs(across)>3*unit && Math.abs(across)<along*2.2) signs.add(Math.sign(across));
        }
        if(signs.size) wings.push({i,signs});
      }
      if(new Set(wings.flatMap(w=>[...w.signs])).size<2) return false;
      for(const {i} of wings) {used.add(i); ink.push(i.s);}
      return true;
    }
    const start=at(l.a,l.tailA||l.b)||l.start, end=at(l.b,l.tailB||l.a)||l.end;
    return {ink,arrow:start&&end?'both':start?'start':end?'end':'none'};
  }
  // Review fallback: the user says these strokes are a wire. Use the longest
  // as the shaft, nearby wings as heads and everything else as its label.
  function asLink(strokes,scale,targets) {
    const unit=1/scale;
    const items=strokes.map(s=>({s,p:s.points,box:inkBounds([s])}));
    let shaft=null;
    for(const i of items) {
      const c=connector(i.p,scale) || (i.p.length>1 && {a:i.p[0],b:i.p.at(-1),len:dist(...ends(i.p)),path:ends(i.p)});
      if(c && (!shaft || c.len>shaft.len)) shaft={...c,i};
    }
    if(!shaft || targets.length<2) return null;
    const used=new Set([shaft.i]);
    const heads=arrowHeads(shaft,items,used,unit);
    const from=attach(shaft.a,targets,Infinity,unit);
    const to=attach(shaft.b,targets.filter(n=>n!==from),Infinity,unit);
    return {...shaft,from,to,arrow:heads.arrow,ink:[shaft.i.s,...heads.ink],
      text:items.filter(i=>!used.has(i)).map(i=>i.s),name:'',enabled:true,manualLink:true};
  }
  // Live pen gestures on the diagram, in world units. Taps return nothing.
  function gesture(points,scale) {
    if(points.length<2) return null;
    const total=length(points), b=inkBounds([{points:points.map(([x,y])=>[x,y,0])}]);
    const D=Math.hypot(b.w,b.h)||1;
    if(total*scale<12) return null;
    const path=simplify(points,Math.max(3/scale,D*.05));
    const turn=i=>{
      const u=[path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]], v=[path[i+1][0]-path[i][0],path[i+1][1]-path[i][1]];
      return (u[0]*v[0]+u[1]*v[1])/(Math.hypot(...u)*Math.hypot(...v)||1);
    };
    let sharp=0;
    for(let i=1;i<path.length-1;i++) if(turn(i)<-.5) sharp++;
    if(sharp>=3 && total>D*2.5) return {kind:'scribble',box:b};
    if(total*scale>80 && total>Math.max(b.w,b.h)*1.85) {
      const poly=oneTurn(points), closed=dist(...ends(poly))<Math.max(25/scale,D*.2);
      if(closed && total>Math.max(b.w,b.h)*2.2 || classify(points,scale,24)) return {kind:'loop',poly,box:b};
    }
    if(path.length===3 && D*scale<90) {
      const arms=[dist(path[0],path[1]),dist(path[2],path[1])];
      const ratio=arms[0]/(arms[1]||1);
      // Inside angle under about 110 degrees. Callers fall back to the line.
      if(turn(1)<.34 && ratio>.4 && ratio<2.5 && Math.min(...arms)*scale>8) {
        const tip=path[1], open=[(path[0][0]+path[2][0])/2,(path[0][1]+path[2][1])/2];
        return {kind:'vee',tip,open,line:connector(points,scale)};
      }
    }
    const c=connector(points,scale);
    return c?{kind:'line',...c}:null;
  }
  const insidePoly=([x,y],poly)=>{
    let hit=false;
    for(let i=0,j=poly.length-1;i<poly.length;j=i++) {
      const [xi,yi]=poly[i],[xj,yj]=poly[j];
      if((yi>y)!==(yj>y) && x<(xj-xi)*(y-yi)/(yj-yi||1e-9)+xi) hit=!hit;
    }
    return hit;
  };
  function snapped(stroke,scale) {
    const p=stroke.points, shape=classify(p,scale), l=shape?null:line(p,scale);
    const path=shape?outline(shape.shape,shape):l && !l.start && !l.end && l.len*scale>35?[l.a,l.b]:null;
    if(!path) return null;
    const width=p.reduce((v,q)=>v+q[2],0)/p.length;
    return {color:stroke.color,points:path.map(([x,y])=>[x,y,width])};
  }
  function analyse(strokes,scale,existing=[]) {
    const unit=1/scale;
    const items=strokes.map(s=>({s,p:s.points,box:inkBounds([s])}));
    const used=new Set(), nodes=[], links=[];
    function addShape(shape,parts) {
      nodes.push({...shape,ink:parts.map(i=>i.s),text:[],name:'',enabled:true});
      parts.forEach(i=>used.add(i));
    }
    for(const i of items) {
      const shape=classify(i.p,scale);
      if(shape) addShape(shape,[i]);
    }
    const sides=items.filter(i=>!used.has(i) && dist(...ends(i.p))>21*unit);
    for(const first of sides) {
      if(used.has(first)) continue;
      const hit=chain(first,sides.filter(i=>!used.has(i)),scale,13*unit);
      if(hit) addShape(hit.shape,hit.parts);
    }
    nodes.sort((a,b)=>area(a)-area(b));
    for(const n of nodes) n.parent=nodes.find(o=>area(o)>area(n)*1.12 && contains(o,n,3*unit));
    const targets=[...nodes,...existing];
    const lines=items.filter(i=>!used.has(i)).map(i=>({...connector(i.p,scale),i})).filter(l=>l.len)
      .sort((a,b)=>b.len-a.len);
    for(const l of lines) {
      l.from=attach(l.a,targets,40*unit,unit); l.to=attach(l.b,targets,40*unit,unit);
      // One firm end lets the other reach further, for wires that stop short.
      if(l.from && !l.to && l.len>45*unit) l.to=attach(l.b,targets.filter(n=>n!==l.from),90*unit,unit);
      if(l.to && !l.from && l.len>45*unit) l.from=attach(l.a,targets.filter(n=>n!==l.to),90*unit,unit);
    }
    // A bus needs at least two distinct nodes on perpendicular branches.
    for(const l of lines) {
      if(used.has(l.i) || !l.straight || l.len<65*unit || l.start || l.end) continue;
      const H=Math.abs(l.a[0]-l.b[0])>Math.abs(l.a[1]-l.b[1]), k=H?0:1;
      if(Math.abs(l.a[1-k]-l.b[1-k])>l.len*.18) continue;
      const drops=new Map();
      for(const d of lines) {
        if(d===l || used.has(d.i) || !d.straight || Math.abs(d.a[k]-d.b[k])>d.len*.35) continue;
        for(const [p,n] of [[d.a,d.to],[d.b,d.from]]) {
          if(n && !inside(center(n),l.i.box) && segment(p,l.a,l.b)<12*unit &&
              Math.abs(center(n)[1-k]-p[1-k])>d.len*.6) drops.set(n,d.i);
        }
      }
      if(drops.size<2) continue;
      const parts=[l.i,...new Set(drops.values())];
      parts.forEach(i=>used.add(i));
      links.push({...l,targets:[...drops.keys()],bus:{axis:H?'h':'v',pos:(l.a[1-k]+l.b[1-k])/2,
        a:Math.min(l.a[k],l.b[k]),b:Math.max(l.a[k],l.b[k]),cap:'none'},
        ink:parts.map(i=>i.s),text:[],name:'',enabled:true,arrow:'none'});
    }
    for(const l of lines) {
      if(used.has(l.i) || !l.from || !l.to || l.from===l.to) continue;
      // Keep writing inside a component from connecting it to its parent.
      if(contains(l.from,l.to) || contains(l.to,l.from)) continue;
      used.add(l.i);
      const heads=arrowHeads(l,items,used,unit);
      links.push({...l,ink:[l.i.s,...heads.ink],text:[],name:'',enabled:true,arrow:heads.arrow});
    }
    // Long lines that reach a box but not a second one are offered unticked,
    // so they can be accepted in review instead of becoming text.
    if(targets.length>1) for(const l of lines) {
      if(used.has(l.i) || l.len<45*unit || !(l.straight||l.start||l.end)) continue;
      if(targets.some(n=>inside(l.a,n) && inside(l.b,n) && !targets.some(o=>o!==n && contains(n,o)))) continue;
      const a0=attach(l.a,targets,90*unit,unit), b0=attach(l.b,targets.filter(n=>n!==a0),90*unit,unit);
      if(!a0 && !b0) continue;
      const from=a0||attach(l.a,targets.filter(n=>n!==b0),Infinity,unit);
      const to=b0||attach(l.b,targets.filter(n=>n!==from),Infinity,unit);
      if(!from || !to) continue;
      if(contains(from,to) || contains(to,from)) continue;
      used.add(l.i);
      const heads=arrowHeads(l,items,used,unit);
      links.push({...l,from,to,ink:[l.i.s,...heads.ink],text:[],name:'',enabled:false,guess:true,arrow:heads.arrow});
    }
    // Group handwriting by the smallest containing outline or nearby wire.
    // Detached words become optional notes. Long unconnected lines stay ink.
    const words=[];
    for(const i of items) {
      if(used.has(i) || i.box.h>105*unit) continue;
      if(i.box.w>105*unit && (i.box.h<8*unit || length(i.p)<i.box.w*1.2)) continue;
      const pt=center(i.box), n=nodes.find(b=>contains(b,i.box,3*unit));
      let target=n, best=36*unit;
      for(const l of links) {
        if(n && !(inside(l.a,n,5*unit)&&inside(l.b,n,5*unit))) continue;
        const d=segment(pt,l.a,l.b);
        if(d<best) {target=l; best=d;}
      }
      if(!target) {
        if(Math.max(i.box.w,i.box.h)>65*unit && length(i.p)<dist(...ends(i.p))*1.06) continue;
        target=words.find(w=>Math.abs(center(w)[1]-pt[1])<22*unit && i.box.x<w.x+w.w+35*unit && i.box.x+i.box.w>w.x-35*unit);
        if(!target) {target={text:[],ink:[],shape:'note',name:'',enabled:false,word:true}; words.push(target);}
      }
      target.text.push(i.s);
      if(target.word) Object.assign(target,inkBounds(target.text));
    }
    return {nodes:[...nodes,...words],links,existing,strokes};
  }
  return {classify, closeShape, analyse, snapped, outline, center, asLink, gesture, connector, attach, insidePoly, segment};
})();
