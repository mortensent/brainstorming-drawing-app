// Freehand markup lives in diagram coordinates, independently of editable nodes.
function validInkStroke(s) {
  return typeof s?.color === 'string' && /^#[0-9a-f]{6}$/i.test(s.color) && Array.isArray(s.points) && s.points.length &&
    s.points.every(p => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite) && p[2] > 0);
}
function inkBounds(strokes) {
  let x = Infinity, y = Infinity, right = -Infinity, bottom = -Infinity;
  for (const s of strokes) for (const [a,b,width] of s.points) {
    x = Math.min(x, a-width/2); y = Math.min(y, b-width/2);
    right = Math.max(right, a+width/2); bottom = Math.max(bottom, b+width/2);
  }
  return {x, y, w:right-x, h:bottom-y};
}
function diagramStrokesSVG(strokes) {
  // Group consecutive equal-width segments to keep SVG exports compact.
  return strokes.map(({color,points}) => {
    let path = '', lastWidth;
    for (let i=0; i<points.length; i++) {
      const [x,y,w] = points[i], [px,py,pw] = points[i-1] || points[i];
      const width = Math.round((w+pw)*5)/10;
      if (width !== lastWidth) {
        if (path) path += '"/>';
        path += `<path stroke-width="${width}" d="M${px} ${py}`;
        lastWidth = width;
      }
      path += `L${x} ${y}`;
    }
    return `<g stroke="${color}">${path}"/></g>`;
  }).join('');
}
