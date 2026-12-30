/* ------------------------------------------------------------------ outlines and the regions of a Venn diagram
   Used by Linkboard and by the slides in Side quest, so both put a name in the same place. */
function shapeOutline(shape,b) {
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
const insidePolygon=([x,y],poly)=>{
  let hit=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++) {
    const [xi,yi]=poly[i],[xj,yj]=poly[j];
    if((yi>y)!==(yj>y) && x<(xj-xi)*(y-yi)/(yj-yi||1e-9)+xi) hit=!hit;
  }
  return hit;
};
/* Whether a point is on a shape: { shape, x, y, w, h }. */
function shapeCover(b) {
  if (b.shape === 'ellipse' || b.shape === 'gear') return ([x, y]) => ((x - b.x) / b.w * 2 - 1) ** 2 + ((y - b.y) / b.h * 2 - 1) ** 2 <= 1;
  const poly = shapeOutline(['diamond', 'triangle', 'hexagon', 'parallelogram', 'pill', 'rounded'].includes(b.shape) ? b.shape : 'rect', b);
  return p => insidePolygon(p, poly);
}
/* Every region of a diagram: which members cover it, the roomiest point in it and how wide it is there.
   Members are { id, key, shape, x, y, w, h }. Found on a grid, so any mix of shapes works, and kept
   until something moves. */
const vennCache = new Map();
function vennRegionsOf(members) {
  const sig = members.map(b => [b.id, b.key, b.shape, b.x, b.y, b.w, b.h].join()).join('|'), kept = vennCache.get(sig); if (kept) return kept;
  const x0 = Math.min(...members.map(b => b.x)), y0 = Math.min(...members.map(b => b.y));
  const W = Math.max(...members.map(b => b.x + b.w)) - x0, H = Math.max(...members.map(b => b.y + b.h)) - y0;
  const step = Math.max(W, H) / 72, cols = Math.ceil(W / step) + 2, rows = Math.ceil(H / step) + 2, at = (c, r) => [x0 + (c - .5) * step, y0 + (r - .5) * step];
  const covers = members.map(shapeCover), mask = new Uint16Array(cols * rows), room = new Float32Array(cols * rows);
  for (let r = 1; r < rows - 1; r++) for (let c = 1; c < cols - 1; c++) { const p = at(c, r); let m = 0; covers.forEach((f, i) => { if (f(p)) m |= 1 << i; }); mask[r * cols + c] = m; }
  // Distance to the nearest other region, in two sweeps.
  const near = (i, j, d) => { room[i] = Math.min(room[i], mask[j] === mask[i] ? room[j] + d : d / 2); };
  for (let r = 1; r < rows - 1; r++) for (let c = 1; c < cols - 1; c++) { const i = r * cols + c; room[i] = 1e6; near(i, i - 1, 1); near(i, i - cols, 1); near(i, i - cols - 1, 1.41); near(i, i - cols + 1, 1.41); }
  for (let r = rows - 2; r > 0; r--) for (let c = cols - 2; c > 0; c--) { const i = r * cols + c; near(i, i + 1, 1); near(i, i + cols, 1); near(i, i + cols + 1, 1.41); near(i, i + cols - 1, 1.41); }
  const cells = new Map();
  mask.forEach((m, i) => { if (m) (cells.get(m) || cells.set(m, []).get(m)).push(i); });
  const regions = [...cells].map(([m, list]) => {
    const most = list.reduce((v, i) => Math.max(v, room[i]), 0), best = list.filter(i => room[i] > most - .8);
    const mid = best.reduce((s, i) => [s[0] + i % cols / best.length, s[1] + Math.floor(i / cols) / best.length], [0, 0]);
    const off = i => Math.hypot(i % cols - mid[0], Math.floor(i / cols) - mid[1]), i = best.reduce((a, b) => off(b) < off(a) ? b : a);
    let l = i, r = i; while (mask[l - 1] === m) l--; while (mask[r + 1] === m) r++;
    const [x, y] = at(i % cols, Math.floor(i / cols)), inside = members.filter((_, k) => m >> k & 1);
    return { key: inside.map(b => b.key).sort().join(''), members: inside, x, y, w: (Math.min(i - l, r - i) + .5) * 2 * step, room: most * step };
  }).filter(g => g.room > 4);
  if (vennCache.size > 60) vennCache.clear();
  vennCache.set(sig, regions);
  return regions;
}
/* The overlap under a point, or nothing where fewer than two shapes meet. */
function vennOverlapOf(members, p) {
  const key = members.filter(b => shapeCover(b)([p.x, p.y])).map(b => b.key).sort().join('');
  return key.length > 1 ? vennRegionsOf(members).find(g => g.key === key) : null;
}
