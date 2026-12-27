/* ------------------------------------------------------------------ writes a STEP file (AP214)
   Plates, blocks, cylinders and tubes put together as an assembly: enough for the example, and for
   the tests to have a real file to read. A part is { name, color: [r, g, b], solids: [{ box: [x, y, z,
   w, d, h] } | { poly: [[x, y], …], z, h } | { cyl: [x, y, r], z, h }, …, holes: [[x, y, r], …] }] }.
   An assembly is { name, of: [{ use: key, at: [x, y, z], z: axis, x: axis }] }. */
function makeStep(title, parts, top) {
  const L = [], put = t => { L.push(`#${L.length + 1}=${t};`); return '#' + L.length; }, f = v => { const t = (+v.toFixed(6)).toString(); return /[.e]/.test(t) ? t : t + '.'; }, xyz = a => `(${a.map(f).join(',')})`, list = a => `(${a.join(',')})`, txt = t => `'${String(t).replace(/'/g, "''")}'`;
  const pt = a => put(`CARTESIAN_POINT('',${xyz(a)})`), dir = a => put(`DIRECTION('',${xyz(a)})`), axis = (o, z = [0, 0, 1], x = [1, 0, 0]) => put(`AXIS2_PLACEMENT_3D('',${pt(o)},${dir(z)},${dir(x)})`), vert = a => put(`VERTEX_POINT('',${pt(a)})`), edge = (a, b, c) => put(`EDGE_CURVE('',${a},${b},${c},.T.)`), or = (e, s) => put(`ORIENTED_EDGE('',*,*,${e},${s ? '.T.' : '.F.'})`), loop = a => put(`EDGE_LOOP('',${list(a)})`), face = (outer, inner, surf, same = true) => put(`ADVANCED_FACE('',${list([put(`FACE_OUTER_BOUND('',${outer},.T.)`), ...inner.map(l => put(`FACE_BOUND('',${l},.T.)`))])},${surf},${same ? '.T.' : '.F.'})`);
  const line = (p, q) => { const d = q.map((v, i) => v - p[i]), n = Math.hypot(...d); return put(`LINE('',${pt(p)},${put(`VECTOR('',${dir(d.map(v => v / n))},1.)`)})`); };
  const app = put("APPLICATION_CONTEXT('automotive design')"); put(`APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,${app})`); const pc = put(`PRODUCT_CONTEXT('',${app},'mechanical')`), pdc = put(`PRODUCT_DEFINITION_CONTEXT('part definition',${app},'design')`), mm = put('(LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.MILLI.,.METRE.))'), rad = put('(NAMED_UNIT(*) PLANE_ANGLE_UNIT() SI_UNIT($,.RADIAN.))'), sr = put('(NAMED_UNIT(*) SI_UNIT($,.STERADIAN.) SOLID_ANGLE_UNIT())'), un = put(`UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-04),${mm},'distance_accuracy_value','')`), ctx = put(`(GEOMETRIC_REPRESENTATION_CONTEXT(3) GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((${un})) GLOBAL_UNIT_ASSIGNED_CONTEXT((${mm},${rad},${sr})) REPRESENTATION_CONTEXT('',''))`), styled = [];
  /* a circle at height z, starting at angle 0 */
  const ring = (x, y, r, z) => { const v = vert([x + r, y, z]); return { v, e: edge(v, v, put(`CIRCLE('',${axis([x, y, z])},${f(r)})`)) }; };
  const wall = (x, y, r, a, b, z0, z1, hole) => { const seam = edge(a.v, b.v, line([x + r, y, z0], [x + r, y, z1])), surf = put(`CYLINDRICAL_SURFACE('',${axis([x, y, z0])},${f(r)})`); return hole ? face(loop([or(seam, 1), or(b.e, 1), or(seam, 0), or(a.e, 0)]), [], surf, false) : face(loop([or(a.e, 1), or(seam, 1), or(b.e, 0), or(seam, 0)]), [], surf); };
  function solid(s) {
    const z0 = s.box ? s.box[2] : s.z || 0, z1 = z0 + (s.box ? s.box[5] : s.h), P = s.box ? [[s.box[0], s.box[1]], [s.box[0] + s.box[3], s.box[1]], [s.box[0] + s.box[3], s.box[1] + s.box[4]], [s.box[0], s.box[1] + s.box[4]]] : s.poly, F = []; let low, high;
    if (s.cyl) { const [x, y, r] = s.cyl, a = ring(x, y, r, z0), b = ring(x, y, r, z1); low = loop([or(a.e, 0)]); high = loop([or(b.e, 1)]); F.push(wall(x, y, r, a, b, z0, z1)); }
    else {
      const n = P.length, lo = P.map(p => vert([...p, z0])), hi = P.map(p => vert([...p, z1])), next = i => (i + 1) % n, eb = P.map((p, i) => edge(lo[i], lo[next(i)], line([...p, z0], [...P[next(i)], z0]))), et = P.map((p, i) => edge(hi[i], hi[next(i)], line([...p, z1], [...P[next(i)], z1]))), ev = P.map((p, i) => edge(lo[i], hi[i], line([...p, z0], [...p, z1])));
      P.forEach((p, i) => { const q = P[next(i)], d = [q[0] - p[0], q[1] - p[1]], k = Math.hypot(...d); F.push(face(loop([or(eb[i], 1), or(ev[next(i)], 1), or(et[i], 0), or(ev[i], 0)]), [], put(`PLANE('',${axis([...p, z0], [d[1] / k, -d[0] / k, 0], [d[0] / k, d[1] / k, 0])})`))); }); low = loop([...eb].reverse().map(e => or(e, 0))); high = loop(et.map(e => or(e, 1)));
    }
    const inLow = [], inHigh = []; for (const [x, y, r] of s.holes || []) { const a = ring(x, y, r, z0), b = ring(x, y, r, z1); inLow.push(loop([or(a.e, 1)])); inHigh.push(loop([or(b.e, 0)])); F.push(wall(x, y, r, a, b, z0, z1, true)); }
    F.push(face(low, inLow, put(`PLANE('',${axis([0, 0, z0], [0, 0, -1])})`)), face(high, inHigh, put(`PLANE('',${axis([0, 0, z1])})`))); return put(`MANIFOLD_SOLID_BREP('',${put(`CLOSED_SHELL('',${list(F)})`)})`);
  }
  const made = {}, product = name => { const p = put(`PRODUCT(${txt(name)},${txt(name)},'',(${pc}))`); put(`PRODUCT_RELATED_PRODUCT_CATEGORY('part',$,(${p}))`); const pd = put(`PRODUCT_DEFINITION('design','',${put(`PRODUCT_DEFINITION_FORMATION('','',${p})`)},${pdc})`); return { pd, pds: put(`PRODUCT_DEFINITION_SHAPE('','',${pd})`) }; };
  function make(key) {
    if (made[key]) return made[key]; const q = parts[key], p = product(q.name), o = axis([0, 0, 0]); let rep;
    if (q.solids) { const B = q.solids.map(solid), c = put(`COLOUR_RGB('',${(q.color || [.6, .65, .7]).map(f).join(',')})`), psa = put(`PRESENTATION_STYLE_ASSIGNMENT((${put(`SURFACE_STYLE_USAGE(.BOTH.,${put(`SURFACE_SIDE_STYLE('',(${put(`SURFACE_STYLE_FILL_AREA(${put(`FILL_AREA_STYLE('',(${put(`FILL_AREA_STYLE_COLOUR('',${c})`)}))`)})`)}))`)})`)}))`); for (const b of B) styled.push(put(`STYLED_ITEM('color',(${psa}),${b})`)); rep = put(`ADVANCED_BREP_SHAPE_REPRESENTATION('',${list([o, ...B])},${ctx})`); put(`SHAPE_DEFINITION_REPRESENTATION(${p.pds},${rep})`); }
    else {
      const kids = q.of.map(c => ({ c, m: make(c.use), at: axis(c.at || [0, 0, 0], c.z, c.x) })); rep = put(`SHAPE_REPRESENTATION('',${list([o, ...kids.map(k => k.at)])},${ctx})`); put(`SHAPE_DEFINITION_REPRESENTATION(${p.pds},${rep})`);
      kids.forEach(({ m, at }, i) => { const n = put(`NEXT_ASSEMBLY_USAGE_OCCURRENCE('${i + 1}','','',${p.pd},${m.pd},$)`), s = put(`PRODUCT_DEFINITION_SHAPE('Placement','',${n})`), t = put(`ITEM_DEFINED_TRANSFORMATION('','',${m.o},${at})`), r = put(`(REPRESENTATION_RELATIONSHIP('','',${m.rep},${rep}) REPRESENTATION_RELATIONSHIP_WITH_TRANSFORMATION(${t}) SHAPE_REPRESENTATION_RELATIONSHIP())`); put(`CONTEXT_DEPENDENT_SHAPE_REPRESENTATION(${r},${s})`); });
    }
    return made[key] = { ...p, o, rep };
  }
  make(top); put(`MECHANICAL_DESIGN_GEOMETRIC_PRESENTATION_REPRESENTATION('',${list(styled)},${ctx})`);
  return `ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('${title.replace(/'/g, '')}'),'2;1');\nFILE_NAME('${title.replace(/'/g, '')}.step','2026-01-01T00:00:00',(''),(''),'Partlist','','');\nFILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));\nENDSEC;\nDATA;\n${L.join('\n')}\nENDSEC;\nEND-ISO-10303-21;\n`;
}
