function busCaps(it, col, N, exp) {
  const { H, A, B } = it.bl, w = exp ? N * SP + 6 : 14;
  return [[A, -1, 'a'], [B, 1, 'b']].map(([P, sg, k]) => {
    const en = busEnd(it.e, k), cap = en.cap === 'device' ? (en.term ? 'term' : 'none') : en.cap, inner = en.cap === 'device' ? -sg : sg;
    if (cap === 'none' || cap === 'arrow') return '';
    if (cap === 'dot') return `<circle class="t-${col}" cx="${P.x}" cy="${P.y}" r="${exp ? w / 2 : 5}"/>`;
    /* a terminator inside a device sits on the line just before the device */
    const o = en.cap === 'device' ? (inner < 0 ? -12 : 4) : (sg < 0 ? -9 : 1);
    return H ? `<rect class="cap" x="${P.x + o}" y="${P.y - w / 2}" width="8" height="${w}" rx="2"><title>${en.cap === 'device' ? 'Terminated inside this device' : 'Terminated'}</title></rect>` : `<rect class="cap" x="${P.x - w / 2}" y="${P.y + o}" width="${w}" height="8" rx="2"/>`;
  }).join('');
}
