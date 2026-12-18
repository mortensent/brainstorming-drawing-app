function shapeSVG(shape, w, h) {
  const P = pts => `<polygon class="shape" points="${pts.map(p => p.map(r1).join(',')).join(' ')}"/>`;
  switch (shape) {
    case 'rect': return `<rect class="shape" width="${w}" height="${h}" rx="2"/>`;
    case 'pill': return `<rect class="shape" width="${w}" height="${h}" rx="${h / 2}"/>`;
    case 'ellipse': return `<ellipse class="shape" cx="${w / 2}" cy="${h / 2}" rx="${w / 2}" ry="${h / 2}"/>`;
    case 'diamond': return P([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]]);
    case 'hexagon': { const i = Math.min(w * 0.2, h * 0.5); return P([[i, 0], [w - i, 0], [w, h / 2], [w - i, h], [i, h], [0, h / 2]]); }
    case 'parallelogram': { const i = Math.min(w * 0.18, 22); return P([[i, 0], [w, 0], [w - i, h], [0, h]]); }
    case 'triangle': return P([[w / 2, 0], [w, h], [0, h]]);
    case 'cylinder': { const ry = Math.min(12, h * 0.16);
      return `<path class="shape" d="M0,${ry} L0,${h - ry} A${w / 2},${ry} 0 0 0 ${w},${h - ry} L${w},${ry} A${w / 2},${ry} 0 0 0 0,${ry}Z"/><ellipse class="shape" cx="${w / 2}" cy="${ry}" rx="${w / 2}" ry="${ry}"/>`; }
    case 'document': { const a = Math.min(10, h * 0.15);
      return `<path class="shape" d="M0,0 H${w} V${h - a} Q${w * 0.75},${h - a * 2.4} ${w / 2},${h - a} T0,${h - a} Z"/>`; }
    case 'note': { const f = Math.min(16, w * .2, h * .3);
      return `<path class="shape" d="M0,0 H${w - f} L${w},${f} V${h} H0Z"/><path class="pins" d="M${w - f},0 V${f} H${w}"/>`; }
    case 'chip': { const n = Math.max(2, Math.floor((h - 10) / 13)), g = (h - 10) / n; let d = '';
      for (let i = 0; i < n; i++) { const y = r1(5 + g * (i + .5)); d += `M-6,${y}H0M${w},${y}H${w + 6}`; }
      const m = Math.max(2, Math.floor((w - 10) / 16)), gx = (w - 10) / m;
      if (h >= 80) for (let i = 0; i < m; i++) { const x = r1(5 + gx * (i + .5)); d += `M${x},-6V0M${x},${h}V${h + 6}`; }
      return `<path class="pins" d="${d}"/><rect class="shape" width="${w}" height="${h}" rx="3"/><circle class="pins" cx="9" cy="9" r="2.5"/>`; }
    case 'connector': { const n = Math.max(2, Math.floor((h - 8) / 11)), g = (h - 8) / n; let d = '';
      for (let i = 0; i < n; i++) d += `<rect class="pins" x="5" y="${r1(4 + g * i + g / 2 - 3)}" width="6" height="6" rx="1"/>`;
      return `<rect class="shape" width="${w}" height="${h}" rx="2"/>${d}`; }
    case 'gear': { const T = Math.max(10, Math.round((w + h) / 18)), rx = w / 2, ry = h / 2, pts = [];
      for (let i = 0; i < T; i++) { const a0 = i / T * Math.PI * 2, st = Math.PI * 2 / T;
        for (const [f, r] of [[0, .84], [.2, 1], [.5, 1], [.7, .84]]) pts.push([rx + Math.cos(a0 + st * f) * rx * r, ry + Math.sin(a0 + st * f) * ry * r]); }
      return P(pts); }
    case 'person': return `<rect class="shape" width="${w}" height="${h}" rx="10"/><g class="icon" transform="translate(9,9)"><circle class="pins" cx="6" cy="4.5" r="3.2"/><path class="pins" d="M0,15 C0,9 12,9 12,15"/></g>`;
    case 'breakout': { const bw = w <= 24 ? w : Math.min(w, 16), x0 = (w - bw) / 2;
      const fan = w > 24 ? `<path class="pins" d="M0,${h / 2}H${x0}M${x0 + bw},${h * .25}H${w}M${x0 + bw},${h / 2}H${w}M${x0 + bw},${h * .75}H${w}"/>` : '';
      return `${fan}<rect class="shape" x="${r1(x0)}" width="${r1(bw)}" height="${h}" rx="3"/>`; }
    case 'rounded': default: return `<rect class="shape" width="${w}" height="${h}" rx="12"/>`;
  }
}
