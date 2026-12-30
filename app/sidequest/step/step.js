/* STEP, IGES and BREP models: read off-thread with OpenCascade, shown with
   three.js. Orbit, standard views, the parts tree, section planes, x-ray;
   and one Measure tool: the cursor lights up and snaps to hole and arc
   centres, corners, edge middles, edges and faces (lib/features.js finds
   them); one pick reads a diameter, radius, length or area, two picks give
   the shortest distance and its X, Y and Z parts (lib/geom.js measure).
   All in millimetres, in the file's own axes. */
import * as THREE from 'three';
import { freeTurn } from './free-turn.js';

import { html, setHtml, esc, el } from './ui.js';
import { classifyFace, measure } from './geom.js';
import { extractFeatures, nearestOnPolyline, holeAt, edgeCrossings, matchEdge } from './features.js';
import { bodyDiff, sizeChange } from './modeldiff.js';

const fmt = (v, d = 2) => (Math.abs(v) >= 1000 ? v.toFixed(1) : v.toFixed(d));

export async function mount({ stage, tools, file, extra, readModel, compare, onDraw, onPick }) {
  const isGlb = /\.(glb|gltf)$/i.test(file.name);
  const reader = isGlb ? 'the glTF reader' : 'OpenCascade';
  stage.style.overflow = 'hidden';
  stage.style.background = '#3a4652';
  const t0 = performance.now();
  const timer = setInterval(() => {
    const l = stage.querySelector('.loading');
    if (l) l.textContent = `Reading ${file.name} with ${reader}… ${((performance.now() - t0) / 1000).toFixed(0)} s (large assemblies take a while)`;
  }, 1000);
  stage.innerHTML = `<div class="loading">Reading ${esc(file.name)} with ${reader}…</div>`;
  let model, prev = null;
  try { [model, prev] = await Promise.all([readModel(file, false), compare ? readModel(compare.file, false) : null]); } finally { clearInterval(timer); }
  if (!stage.isConnected || !window.frameElement) return;
  if (!model.meshes.length) throw new Error('No solid geometry found in this file.');
  stage.innerHTML = '';
  const readSecs = (performance.now() - t0) / 1000;

  /* --- scene --- */
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, stencil: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.localClippingEnabled = true;
  stage.appendChild(renderer.domElement);
  renderer.domElement.style.display = 'block';
  const overlay = el('<div style="position:absolute;inset:0;pointer-events:none;overflow:hidden"></div>');
  stage.appendChild(overlay);
  const out = el('<div class="measure-out hidden"></div>');
  stage.appendChild(out);
  stage.appendChild(el('<div class="axes-hint">Drag to turn · right-drag to move · wheel to zoom · double-click to centre</div>'));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x3a4652);
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 1e7);
  scene.add(new THREE.HemisphereLight(0xf6f9fc, 0x444a55, 1.55));
  const sun = new THREE.DirectionalLight(0xfffcf5, 1.75);
  camera.add(sun); sun.position.set(0.4, 1, 0.6);
  const rim = new THREE.DirectionalLight(0x9ec8f2, 0.6);
  camera.add(rim); rim.position.set(-0.7, -0.4, -0.5);
  scene.add(camera);
  if (model.zUp) camera.up.set(0, 0, 1);   // a robot builder export: Z up, as in the builder
  let scheduleRender = () => {};
  const controls = freeTurn(camera, renderer.domElement, () => scheduleRender());

  const clip = new THREE.Plane(new THREE.Vector3(1, 0, 0), 1e9);
  const group = new THREE.Group();
  scene.add(group);
  const meshes = [];
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x1a2027, transparent: true, opacity: 0.55, clippingPlanes: [clip] });
  const build = (mdl, grp, list) => mdl.meshes.forEach((m, i) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(m.position.buffer), 3));
    if (m.normal) g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(m.normal.buffer), 3)); else g.computeVertexNormals();
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(m.index.buffer), 1));
    g.computeBoundingBox(); g.computeBoundingSphere();
    const col = m.color ? new THREE.Color(m.color[0], m.color[1], m.color[2]) : new THREE.Color(0xb7c0c8);
    const mat = new THREE.MeshStandardMaterial({ color: col, metalness: 0.15, roughness: 0.65, side: THREE.DoubleSide, clippingPlanes: [clip],
      polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    const mesh = new THREE.Mesh(g, mat);
    mesh.userData = { i, name: m.name || `Body ${i + 1}`, faces: m.faces, baseColor: col.clone() };
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(g, 28), edgeMat);
    edges.raycast = () => {};
    mesh.add(edges);
    mesh.userData.edges = edges;
    grp.add(mesh);
    list.push(mesh);
  });
  build(model, group, meshes);
  /* The earlier revision, when comparing: its own group, shown beside this
     one, under it as a red ghost, or alone. Measures work on whichever is shown:
     side by side, on the pane under the cursor; as a ghost, on both revisions. */
  const oldGroup = new THREE.Group(), oldMeshes = [];
  let cmpMode = prev ? 'side' : 'new';
  // A ghost sits a little behind the solid model, so where the two revisions
  // share a surface the solid one wins; only material that stands clear shows.
  const ghost = col => new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide, clippingPlanes: [clip],
    polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 8 });
  const ghostMat = ghost(0xff4d4d), addMat = ghost(0x3fd17a);
  const ghostEdge = new THREE.LineBasicMaterial({ color: 0xff6b6b, transparent: true, opacity: 0.9, clippingPlanes: [clip] });
  const addEdge = new THREE.LineBasicMaterial({ color: 0x5be39a, transparent: true, opacity: 0.9, clippingPlanes: [clip] });
  if (prev) {
    build(prev, oldGroup, oldMeshes);
    [...oldMeshes, ...meshes].forEach(m => { m.userData.solid = m.material; });
    scene.add(oldGroup);
  }
  /* "overlay": this revision solid, the earlier one a red ghost (material taken away).
     "added": the earlier revision solid, this one a green ghost (material added). */
  const setGhost = () => {
    const paint = (list, on, mat, edge) => list.forEach(m => { m.material = on ? mat : m.userData.solid; m.userData.edges.material = on ? edge : edgeMat; m.userData.edges.visible = !on && edgesOn; m.renderOrder = on ? 2 : 0; });
    paint(oldMeshes, cmpMode === 'overlay', ghostMat, ghostEdge);
    paint(meshes, cmpMode === 'added', addMat, addEdge);
  };
  const oldSet = new Set(oldMeshes);
  let pane = 'new';   // side by side: the pane the cursor is in ('old' is the left)
  const pool = () => cmpMode === 'side' ? (pane === 'old' ? oldMeshes : meshes)
    : cmpMode === 'old' ? oldMeshes : (cmpMode === 'overlay' || cmpMode === 'added') ? [...meshes, ...oldMeshes] : meshes;
  const isGhost = m => m.material === ghostMat || m.material === addMat;
  const box = new THREE.Box3().setFromObject(group);
  const size = box.getSize(new THREE.Vector3());
  const prevSize = prev ? new THREE.Box3().setFromObject(oldGroup).getSize(new THREE.Vector3()) : null;
  if (prev) box.union(new THREE.Box3().setFromObject(oldGroup));
  const center = box.getCenter(new THREE.Vector3());
  const radius = Math.max(size.length() / 2, 1);
  camera.near = radius / 1000; camera.far = radius * 100; camera.updateProjectionMatrix();

  /* The part of the canvas a pane is drawn in: a half when side by side. */
  let viewW = 1, viewH = 1, renderRaf = 0;
  const vp = (p = pane) => {
    const w = viewW, h = viewH, half = Math.floor(w / 2);
    if (cmpMode !== 'side') return { x: 0, w, h };
    return p === 'old' ? { x: 0, w: half, h } : { x: half, w: w - half, h };
  };
  const paneAt = e => {
    if (cmpMode !== 'side') return 'new';
    const r = renderer.domElement.getBoundingClientRect();
    return e.clientX - r.left < Math.floor(r.width / 2) ? 'old' : 'new';
  };
  const sideLabels = el(`<div class="hidden" style="position:absolute;inset:0;pointer-events:none">
    <div style="position:absolute;left:50%;top:0;bottom:0;border-left:2px solid #1a2027"></div>
    <div class="cmp-lab" style="left:10px">Rev ${esc(compare?.rev.label || '')}${compare?.rev.state === 'draft' ? ' (draft)' : ''}</div>
    <div class="cmp-lab" style="left:calc(50% + 10px)">This revision</div></div>`);
  stage.appendChild(sideLabels);
  const draw = () => {
    const W = viewW, H = viewH;
    sideLabels.classList.toggle('hidden', cmpMode !== 'side');
    if (cmpMode !== 'side') {
      marks.children.forEach(o => { o.visible = true; });
      group.visible = cmpMode !== 'old';
      oldGroup.visible = ['old', 'overlay', 'added'].includes(cmpMode);
      renderer.render(scene, camera);
      return;
    }
    const half = Math.floor(W / 2);
    renderer.setScissorTest(true);
    // A mark tagged with a pane (a pick, its match) shows only there; a measure line shows on both.
    const panePass = pn => marks.children.forEach(o => { o.visible = !o.userData.pane || o.userData.pane === pn; });
    group.visible = false; oldGroup.visible = true; panePass('old');
    renderer.setScissor(0, 0, half, H); renderer.setViewport(0, 0, half, H); renderer.render(scene, camera);
    group.visible = true; oldGroup.visible = false; panePass('new');
    renderer.setScissor(half, 0, W - half, H); renderer.setViewport(half, 0, W - half, H); renderer.render(scene, camera);
    renderer.setScissorTest(false); renderer.setViewport(0, 0, W, H);
  };
  const render = () => { if (renderRaf) { cancelAnimationFrame(renderRaf); renderRaf = 0; } draw(); drawAxes(); placeLabels(); if (hoverT) { hoverT = null; hoverLayer.innerHTML = ''; hover.clear(); } onDraw(); };
  scheduleRender = () => { if (!renderRaf) renderRaf = requestAnimationFrame(() => { renderRaf = 0; render(); }); };
  const resize = () => {
    const w = Math.max(1, stage.clientWidth), h = Math.max(1, stage.clientHeight);
    viewW = w; viewH = h;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px';
    controls.handleResize();
    camera.aspect = (cmpMode === 'side' ? w - Math.floor(w / 2) : w) / Math.max(h, 1); camera.updateProjectionMatrix(); render();
  };
  const ro = new ResizeObserver(resize); ro.observe(stage);

  const view = (dir, up = [0, 1, 0]) => {
    const b = new THREE.Box3();
    // Both revisions frame together, so a change in size shows.
    [...meshes, ...oldMeshes].filter(m => m.visible).forEach(m => b.union(new THREE.Box3().setFromObject(m)));
    const c = b.isEmpty() ? center : b.getCenter(new THREE.Vector3());
    const r = b.isEmpty() ? radius : Math.max(b.getSize(new THREE.Vector3()).length() / 2, 1);
    const vf = THREE.MathUtils.degToRad(camera.fov / 2), hf = Math.atan(Math.tan(vf) * camera.aspect);
    const d = r / Math.sin(Math.min(vf, hf)) * 1.05;
    camera.up.set(...up);
    camera.position.copy(c).add(new THREE.Vector3(...dir).normalize().multiplyScalar(d));
    controls.target.copy(c); camera.lookAt(c); controls.update(); render();
  };
  const Z = [0, 0, 1];
  const VIEWS = model.zUp
    ? { iso: [[1, -1.2, 0.8], Z], front: [[0, -1, 0], Z], back: [[0, 1, 0], Z], top: [[0, 0, 1], [0, 1, 0]], bottom: [[0, 0, -1], [0, -1, 0]], right: [[1, 0, 0], Z], left: [[-1, 0, 0], Z] }
    : { iso: [[1, 0.8, 1.2]], front: [[0, 0, 1]], back: [[0, 0, -1]], top: [[0, 1, 0], [0, 0, -1]], bottom: [[0, -1, 0], [0, 0, 1]], right: [[1, 0, 0]], left: [[-1, 0, 0]] };

  /* --- picking --- */
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  // Every hit under the cursor, nearest first, in the pane the cursor is in.
  const pickAll = e => {
    pane = paneAt(e);
    const r = renderer.domElement.getBoundingClientRect(), v = vp();
    const x = e.clientX - r.left - v.x;
    ndc.set((x / v.w) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.intersectObjects(pool().filter(m => m.visible), false).filter(h => !sectionOn || clip.distanceToPoint(h.point) >= 0);
  };
  const pick = e => pickAll(e)[0] || null;
  const toScreen = (v, p = pane) => { const s = v.clone().project(camera); const q = vp(p); return [q.x + (s.x + 1) / 2 * q.w, (1 - s.y) / 2 * q.h, s.z]; };

  /* --- what the cursor is on: features of each body, worked out once --- */
  const featuresOf = mesh => {
    if (!mesh.userData.feat) {
      const g = mesh.geometry;
      mesh.userData.feat = extractFeatures(g.attributes.position.array, g.index.array, mesh.userData.faces || []);
    }
    return mesh.userData.feat;
  };
  const faceIdOf = (mesh, tri) => {
    const faces = mesh.userData.faces || [];
    let lo = 0, hi = faces.length - 1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (tri < faces[m].first) hi = m - 1; else if (tri > faces[m].last) lo = m + 1; else return m; }
    return faces.length ? -1 : 0;
  };
  const infoCache = new WeakMap();
  const faceInfo = (mesh, fid) => {
    let c = infoCache.get(mesh); if (!c) infoCache.set(mesh, (c = new Map()));
    if (!c.has(fid)) { const f = (mesh.userData.faces || [])[fid]; c.set(fid, f ? faceOf({ object: mesh, faceIndex: f.first }) : null); }
    return c.get(fid);
  };
  const V = a => new THREE.Vector3(a[0], a[1], a[2]);
  const cap = s => s[0].toUpperCase() + s.slice(1);
  const SNAP_PX = 12, EDGE_PX = 8;
  const RANK = { centre: 0, corner: 1, crossing: 1, midpoint: 2 };

  /* The thing under the cursor: a snap point (hole or arc centre, corner, edge
     middle), else an edge, else a face. Shift picks the exact point. */
  let lastMesh = null;
  function target(e) {
    const r = renderer.domElement.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    const hits = pickAll(e), h = hits[0] || null;
    // The bodies to snap on: each one hit, up to the first solid surface (a
    // ghost in front of it, or the solid itself), so both revisions snap.
    const margin = radius * 0.02, cands = [];
    for (const x of hits) {
      if (cands.some(c => c.mesh === x.object)) continue;
      cands.push({ mesh: x.object, hit: x, reach: x.distance + margin, fid: faceIdOf(x.object, x.faceIndex) });
      if (!isGhost(x.object) || cands.length >= 4) break;
    }
    if (!cands.length && lastMesh && lastMesh.visible && pool().includes(lastMesh)) cands.push({ mesh: lastMesh, hit: null, reach: Infinity, fid: -1 });
    if (!cands.length && meshes.length === 1 && meshes[0].visible) cands.push({ mesh: meshes[0], hit: null, reach: Infinity, fid: -1 });
    if (!cands.length) return null;
    if (h) lastMesh = h.object;
    if (h && e.shiftKey) return { kind: 'point', p: h.point.toArray(), mesh: h.object, fid: cands[0].fid };
    const camPos = camera.position;
    let best = null;
    const consider = (s, c, edge) => {
      const [sx, sy, sz] = toScreen(V(s.p));
      if (sz > 1) return;
      const d = Math.hypot(sx - mx, sy - my);
      if (d > SNAP_PX) return;
      const cd = camPos.distanceTo(V(s.p));
      if (cd > c.reach) return;                                    // behind the surface under the cursor
      if (sectionOn && clip.distanceToPoint(V(s.p)) < 0) return;
      // Overlapping on screen (a hole's two ends): the nearer one.
      if (!best || RANK[s.kind] < RANK[best.s.kind] || (RANK[s.kind] === RANK[best.s.kind] && (Math.abs(d - best.d) < 2 ? cd < best.cd : d < best.d))) best = { s, d, cd, c, edge };
    };
    for (const c of cands) { const feat = featuresOf(c.mesh); for (const s of feat.snaps) consider(s, c, feat.edges[s.edge]); }
    // The edges of each face under the cursor that pass near it.
    const near = [];
    for (const c of cands) {
      if (!c.hit) continue;
      const feat = featuresOf(c.mesh);
      for (const id of feat.faceEdges[c.fid] || []) {
        const E = feat.edges[id];
        const sp = E.points.map(p => toScreen(V(p)));
        let ed = Infinity;
        for (let i = 1; i < sp.length; i++) {
          const [ax, ay] = sp[i - 1], [bx, by] = sp[i];
          const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
          const t = L2 ? Math.max(0, Math.min(1, ((mx - ax) * dx + (my - ay) * dy) / L2)) : 0;
          ed = Math.min(ed, Math.hypot(ax + dx * t - mx, ay + dy * t - my));
        }
        if (ed < SNAP_PX) near.push({ E, ed, c });
      }
    }
    // Where an edge of one body meets an edge of another: a corner of the change.
    for (let i = 0; i < near.length; i++) for (let j = i + 1; j < near.length; j++) {
      if (near[i].c.mesh === near[j].c.mesh) continue;
      const far = near[i].c.reach > near[j].c.reach ? near[i].c : near[j].c;
      for (const p of edgeCrossings(near[i].E.points, near[j].E.points, Math.max(radius * 2e-3, 1e-4))) consider({ kind: 'crossing', p }, far, null);
    }
    if (best) return { kind: best.s.kind, p: best.s.p, edge: best.edge, mesh: best.c.mesh, fid: best.c.fid };
    if (!h) return null;
    const e1 = near.filter(n => n.ed < EDGE_PX).sort((x, y) => x.ed - y.ed)[0];
    if (e1) return { kind: 'edge', edge: e1.E, p: nearestOnPolyline(e1.E.points, (e1.c.hit || h).point.toArray()).p, mesh: e1.c.mesh, fid: e1.c.fid };
    const fid = cands[0].fid;
    return { kind: 'face', p: h.point.toArray(), mesh: h.object, fid, info: faceInfo(h.object, fid) };
  }

  /* A target becomes a pick: a name, a one-line readout, and a shape to measure. */
  const faceNormals = mesh => f => {
    const r = (mesh.userData.faces || [])[f]; if (!r) return [];
    const pos = mesh.geometry.attributes.position, nor = mesh.geometry.attributes.normal, idx = mesh.geometry.index, out = [], seen = new Set();
    for (let t = r.first; t <= r.last; t++) for (let k = 0; k < 3; k++) {
      const v = idx.getX(3 * t + k); if (seen.has(v)) continue; seen.add(v);
      out.push([[pos.getX(v), pos.getY(v), pos.getZ(v)], [nor.getX(v), nor.getY(v), nor.getZ(v)]]);
    }
    return out;
  };
  // A pick on the earlier revision says so, as a measure can run between the two.
  function toPick(t) {
    const pk = pickOf(t);
    if (oldSet.has(t.mesh)) { const tag = ` (rev ${compare?.rev.label || 'earlier'})`; pk.name += tag; if (pk.edgeName) pk.edgeName += tag; }
    if (pk.edge && pk.edge.type === 'line' && !pk.short) pk.short = `${fmt(pk.edge.length)} mm`;   // a straight edge reads its length
    return pk;
  }
  /* Side by side: the same edge or hole in the other revision, at its own size. */
  const sizeOf = e => (e.type === 'line' ? `${fmt(e.length)} mm` : e.type === 'circle' ? `Ø ${fmt(2 * e.radius)}` : `R ${fmt(e.radius)}`);
  const sizeNum = e => (e.type === 'line' ? e.length : e.radius);
  function matchOf(pk) {
    if (cmpMode !== 'side' || !prev || !pk.edge) return null;
    const others = oldSet.has(pk.mesh) ? meshes : oldMeshes;
    const same = others.filter(m => m.userData.name && m.userData.name === pk.mesh.userData.name);
    const tol = Math.max(radius * 0.05, 0.5);
    for (const list of same.length ? [same, others] : [others]) {
      let best = null;
      for (const m of list) {
        const o = matchEdge(pk.edge, featuresOf(m).edges, tol);
        if (o && (!best || Math.abs(sizeNum(o) - sizeNum(pk.edge)) < Math.abs(sizeNum(best.e) - sizeNum(pk.edge)))) best = { e: o, mesh: m };
      }
      if (best) return best;
    }
    return null;
  }
  function pickOf(t) {
    const e = t.edge;
    if ((t.kind === 'centre' || t.kind === 'edge') && e && (e.type === 'circle' || e.type === 'arc')) {
      const full = e.type === 'circle';
      const size = full ? `Ø ${fmt(2 * e.radius)}` : `R ${fmt(e.radius)}`;
      let read = `Radius <b>R ${fmt(e.radius)} mm</b>`, what = 'radius';
      if (full) {
        e.hole = e.hole || holeAt(featuresOf(t.mesh), e, faceNormals(t.mesh));
        const H = e.hole;
        what = H.kind;
        const others = H.diameters.filter(d => Math.abs(d - 2 * e.radius) > 0.005).map(d => `Ø ${fmt(d)}`);
        read = `${cap(what)} <b>${size} mm</b>${others.length ? ` · also ${others.join(', ')} on the same axis` : ''}${H.depth > 0.01 ? ` · ${what === 'boss' ? 'height' : 'depth'} ${fmt(H.depth)} mm` : ''}`;
      }
      return { name: `${what} centre`, edgeName: full ? `${what} edge` : 'arc', read,
        shape: { shape: 'point', p: e.center, r: e.radius, normal: e.normal }, at: e.center, edge: e, mesh: t.mesh, short: size };
    }
    if (t.kind === 'crossing') return { name: 'edge crossing', read: `Where the edges of the two revisions meet: X ${fmt(t.p[0])} · Y ${fmt(t.p[1])} · Z ${fmt(t.p[2])}`, shape: { shape: 'point', p: t.p }, at: t.p, edge: null, mesh: t.mesh };
    if (t.kind === 'corner' || t.kind === 'midpoint' || t.kind === 'point' || (t.kind === 'edge' && e.type === 'curve')) {
      const nm = t.kind === 'edge' ? 'point on edge' : t.kind === 'midpoint' ? 'edge middle' : t.kind;
      return { name: nm, read: `${nm[0].toUpperCase() + nm.slice(1)} at X ${fmt(t.p[0])} · Y ${fmt(t.p[1])} · Z ${fmt(t.p[2])}`, shape: { shape: 'point', p: t.p }, at: t.p, edge: t.kind === 'midpoint' ? e : null, mesh: t.mesh };
    }
    if (t.kind === 'edge') return { name: 'edge', read: `Straight edge, <b>${fmt(e.length)} mm</b> long`, shape: { shape: 'line', p: e.a, dir: e.dir }, at: mul3(add3(e.a, e.b), 0.5), edge: e, mesh: t.mesh };
    const f = t.info, i = f && f.info;
    if (i && i.type === 'cylinder') {
      const read = i.full ? `${i.hole ? 'Hole' : 'Cylinder'} <b>Ø ${fmt(i.diameter)} mm</b>, length ${fmt(i.length)} mm` : `Corner radius <b>R ${fmt(i.radius)} mm</b>`;
      return { name: 'axis', read, shape: { shape: 'line', p: i.center, dir: i.axis, r: i.radius }, at: i.center, face: f, mesh: t.mesh, short: i.full ? `Ø ${fmt(i.diameter)}` : `R ${fmt(i.radius)}` };
    }
    if (i && i.type === 'plane') return { name: 'face', read: `Flat face, area ${fmt(f.area, 1)} mm²`, shape: { shape: 'plane', p: t.p, normal: i.normal }, at: t.p, face: f, mesh: t.mesh };
    return { name: 'point', read: `Point at X ${fmt(t.p[0])} · Y ${fmt(t.p[1])} · Z ${fmt(t.p[2])}`, shape: { shape: 'point', p: t.p }, at: t.p, face: f, mesh: t.mesh };
  }
  const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

  function faceOf(hit) {
    const mesh = hit.object, faces = mesh.userData.faces || [];
    const tri = hit.faceIndex;
    const f = faces.find(x => tri >= x.first && tri <= x.last);
    const first = f ? f.first : tri, last = f ? f.last : tri;
    const pos = mesh.geometry.attributes.position, nor = mesh.geometry.attributes.normal, idx = mesh.geometry.index;
    const seen = new Set(), points = [], normals = [], tris = [];
    for (let t = first; t <= last; t++) for (let k = 0; k < 3; k++) {
      const vi = idx.getX(t * 3 + k);
      tris.push(vi);
      if (seen.has(vi)) continue;
      seen.add(vi);
      points.push([pos.getX(vi), pos.getY(vi), pos.getZ(vi)]);
      normals.push(new THREE.Vector3(nor.getX(vi), nor.getY(vi), nor.getZ(vi)).normalize().toArray());
    }
    return { mesh, key: `${mesh.userData.i}:${first}`, info: classifyFace(points, normals), tris, area: areaOf(pos, tris) };
  }
  const areaOf = (pos, tris) => {
    let a = 0; const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
    for (let i = 0; i < tris.length; i += 3) { A.fromBufferAttribute(pos, tris[i]); B.fromBufferAttribute(pos, tris[i + 1]); C.fromBufferAttribute(pos, tris[i + 2]); a += B.sub(A).cross(C.sub(A)).length() / 2; }
    return a;
  };

  /* --- marks: highlights, lines, labels --- */
  const marks = new THREE.Group(); scene.add(marks);
  const hover = new THREE.Group(); scene.add(hover);
  const hoverLayer = el('<div style="position:absolute;inset:0;pointer-events:none"></div>');
  overlay.appendChild(hoverLayer);
  const labels = [];
  const hiMat = new THREE.MeshBasicMaterial({ color: 0xf0b44c, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthTest: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const hoverFaceMat = hiMat.clone(); hoverFaceMat.color.set(0x68b5dc); hoverFaceMat.opacity = 0.35;
  const lineMat = new THREE.LineBasicMaterial({ color: 0xffd24c, depthTest: false });
  const edgeHiMat = new THREE.LineBasicMaterial({ color: 0x5fd0ff, depthTest: false });
  const pickedEdgeMat = new THREE.LineBasicMaterial({ color: 0xffd24c, depthTest: false });
  const legMat = c => new THREE.LineDashedMaterial({ color: c, depthTest: false, dashSize: 1, gapSize: 0.6 });
  const legMats = [legMat(0xe5534b), legMat(0x57ab5a), legMat(0x539bf5)];
  const dotGeo = new THREE.SphereGeometry(1, 12, 8);
  const dotMat = new THREE.MeshBasicMaterial({ color: 0xffd24c, depthTest: false });
  const highlight = (face, mat, grp = marks) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', face.mesh.geometry.attributes.position);
    g.setIndex(face.tris);
    const m = new THREE.Mesh(g, mat); m.renderOrder = 2; grp.add(m); return m;
  };
  const polyline = (pts, mat, grp) => { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts.map(V)), mat); l.renderOrder = 4; grp.add(l); return l; };
  const dot = p => { const m = new THREE.Mesh(dotGeo, dotMat); m.position.copy(p); m.scale.setScalar(radius * 0.006); m.renderOrder = 3; marks.add(m); return m; };
  const line = (a, b, mat = lineMat) => { const g = new THREE.BufferGeometry().setFromPoints([a, b]); const l = new THREE.Line(g, mat); l.renderOrder = 3; if (mat.isLineDashedMaterial) l.computeLineDistances(); marks.add(l); return l; };
  const label = (p, text, cls = '', pn = pane) => { const d = el(`<div class="label3d ${cls}"></div>`); d.textContent = text; overlay.appendChild(d); labels.push({ p: p.clone(), d, pane: pn }); placeLabels(); };
  // Marks drawn by fn() belong to one pane when side by side.
  const inPane = (pn, fn) => { const n = marks.children.length; fn(); if (cmpMode === 'side') marks.children.slice(n).forEach(o => { o.userData.pane = pn; }); };
  const paneOf = mesh => (oldSet.has(mesh) ? 'old' : 'new');
  function placeLabels() {
    for (const L of labels) { const [x, y, z] = toScreen(L.p, L.pane); L.d.style.left = x + 'px'; L.d.style.top = y + 'px'; L.d.style.display = z > 1 ? 'none' : ''; }
  }
  const results = [];
  const clearDrawn = () => { marks.clear(); labels.forEach(l => l.d.remove()); labels.length = 0; };
  const clearMarks = () => { clearDrawn(); results.length = 0; pending = null; last = null; out.classList.add('hidden'); drawPanel(); render(); };

  /* Hover: light up what a click would pick, and show the snap points of the face under the cursor. */
  let hoverT = null, hoverRaf = 0, hoverEvt = null;
  const marker = (p, cls, title = '') => { const [x, y, z] = toScreen(V(p)); if (z > 1) return ''; return `<div class="snap ${cls}" style="left:${x}px;top:${y}px">${title ? `<span>${esc(title)}</span>` : ''}</div>`; };
  function drawHover() {
    hover.clear();
    let h = '';
    const t = hoverT;
    if (t && tool === 'measure') {
      const feat = featuresOf(t.mesh);
      const ids = new Set(feat.faceEdges[t.fid] || []);
      if (t.edge) ids.add(t.edge.id);
      for (const id of ids) {
        const E = feat.edges[id];
        if (E.type === 'circle' || E.type === 'arc') h += marker(E.center, 'centre');
        else if (E.type === 'line') h += marker(mul3(add3(E.a, E.b), 0.5), 'mid');
        for (const w of [E.points[0], E.points[E.points.length - 1]]) if (!E.closed) h += marker(w, 'corner');
      }
      const pk = toPick(t);
      if (t.edge && (t.kind !== 'corner')) polyline(t.edge.points, edgeHiMat, hover);
      if (t.kind === 'face' && t.info) highlight(t.info, hoverFaceMat, hover);
      const tag = t.kind === 'face' ? '' : (pk.short ? `${pk.name[0].toUpperCase() + pk.name.slice(1)} ${pk.short}` : pk.name[0].toUpperCase() + pk.name.slice(1));
      h += marker(t.kind === 'edge' && pk.shape.shape === 'point' && t.edge.type !== 'curve' ? pk.at : t.p, 'target', tag);
      if (t.kind === 'edge' && (t.edge.type === 'circle' || t.edge.type === 'arc')) h += marker(t.edge.center, 'centre on');
    }
    hoverLayer.innerHTML = h;
    draw(); drawAxes(); onDraw();
  }
  renderer.domElement.addEventListener('pointermove', e => {
    if (tool !== 'measure' || e.buttons) return;
    hoverEvt = e;
    if (hoverRaf) return;
    hoverRaf = requestAnimationFrame(() => { hoverRaf = 0; hoverT = target(hoverEvt); drawHover(); });
  });
  renderer.domElement.addEventListener('pointerleave', () => { hoverT = null; if (tool === 'measure') drawHover(); });

  /* --- tools --- */
  let tool = 'orbit', pending = null, last = null, mode = 'centre', sectionOn = false, sectionAxis = 0, xray = false, edgesOn = true;
  const say = h => { out.innerHTML = h; out.classList.toggle('hidden', !h); wireModes(); };
  const HINT = 'Point at a hole, edge, corner or face; it lights up and snaps. Click two for the distance. Shift: the exact point. Esc: start again.';
  function drawPick(pk, second, withLabel) {
    if (pk.edge) polyline(pk.edge.points, pickedEdgeMat, marks);
    else if (pk.face) highlight(pk.face, second ? hoverFaceMat : hiMat);
    dot(V(pk.at));
    if (pk.short && withLabel) label(V(pk.at), pk.short);
  }
  function showMeasure() {
    const { a, b } = last;
    clearDrawn();
    inPane(paneOf(a.mesh), () => drawPick(a, false)); inPane(paneOf(b.mesh), () => drawPick(b, true));
    const m = measure(a.shape, b.shape, mode);
    if (m.kind === 'angle') {
      label(V(b.at), `${fmt(m.value, 1)}°`);
      say(`<b>Angle ${fmt(m.value, 1)}°</b> ${m.text}<div class="small muted">${cap(a.name)} and ${b.name}</div>`);
      results.push({ text: `${fmt(m.value, 1)}°`, sub: `${cap(a.name)} and ${b.name}` });
      drawPanel(); render(); return;
    }
    const from = V(m.from), to = V(m.to);
    line(from, to); dot(from); dot(to);
    label(from.clone().add(to).multiplyScalar(0.5), `${fmt(m.value)} mm`);
    // X, then Y, then Z legs, dashed in the axis colours.
    const p1 = new THREE.Vector3(to.x, from.y, from.z), p2 = new THREE.Vector3(to.x, to.y, from.z);
    const small = Math.max(m.value * 0.002, 1e-4);
    [[from, p1], [p1, p2], [p2, to]].forEach(([u, v], i) => {
      if (u.distanceTo(v) < small) return;
      const l = line(u, v, legMats[i]); l.material.dashSize = radius * 0.02; l.material.gapSize = radius * 0.012; l.computeLineDistances();
    });
    const nameA = mode !== 'centre' && a.edgeName && a.shape.r ? a.edgeName : a.name, nameB = mode !== 'centre' && b.edgeName && b.shape.r ? b.edgeName : b.name;
    const what = `${cap(nameA)} to ${nameB}`;
    const modes = m.modes ? `<div class="modes">${[['centre', 'Centre'], ['min', 'Min'], ['max', 'Max']].map(([k, t]) => `<button data-mode="${k}" class="${mode === k ? 'on' : ''}">${t}</button>`).join('')}</div>` : '';
    say(`<div class="small muted">${esc(what)}</div><table class="xyz">
      <tr><td class="ax-x">X</td><td>${fmt(m.delta[0])} mm</td></tr><tr><td class="ax-y">Y</td><td>${fmt(m.delta[1])} mm</td></tr><tr><td class="ax-z">Z</td><td>${fmt(m.delta[2])} mm</td></tr>
      <tr class="tot"><td>Distance</td><td><b>${fmt(m.value)} mm</b></td></tr></table>${modes}`);
    const entry = { text: `${fmt(m.value)} mm`, sub: `${esc(what)} · X ${fmt(m.delta[0])} · Y ${fmt(m.delta[1])} · Z ${fmt(m.delta[2])}` };
    if (last.result) results[results.indexOf(last.result)] = entry; else results.push(entry);
    last.result = entry;
    drawPanel(); render();
  }
  function wireModes() {
    out.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { mode = b.dataset.mode; if (last) showMeasure(); });
  }
  let selectedBody=null;
  /* Lights some bodies and lets the rest fade, for a parts list beside the model. Nothing lit brings all of them back. */
  const faintEdge = edgeMat.clone(); faintEdge.opacity = .1;
  function light(list, { zoom = false, fade = true } = {}) {
    const on = new Set((list || []).map(i => meshes[i]).filter(Boolean));
    for (const m of meshes) { const t = m.material, dim = fade && on.size > 0 && !on.has(m), thin = dim || xray; t.emissive?.setHex(on.has(m) ? 0x0f8878 : 0); t.transparent = thin; t.opacity = dim ? .12 : xray ? .35 : 1; t.depthWrite = !thin; t.needsUpdate = true; m.userData.edges.material = dim ? faintEdge : edgeMat; if (on.has(m)) m.visible = true; }
    if (zoom && on.size) zoomTo(on); render();
  }
  function zoomTo(parts) {
    const b = new THREE.Box3(); for (const p of parts) b.expandByObject(p); const c = b.getCenter(new THREE.Vector3()), size = b.getSize(new THREE.Vector3()), dir = camera.position.clone().sub(controls.target).normalize(), half = THREE.MathUtils.degToRad(camera.fov / 2), angle = Math.min(half, Math.atan(Math.tan(half) * camera.aspect));
    camera.position.copy(c).addScaledVector(dir, Math.max(.1, size.length()) * .85 / Math.sin(angle)); controls.target.copy(c); camera.lookAt(c); controls.update();
  }
  function focusBody(index,zoom=true) {
    const selected=new Set((Array.isArray(index)?index:[index]).filter(Number.isInteger).map(i=>meshes[i]).filter(Boolean));
    for(const mesh of meshes) mesh.material.emissive?.setHex(selected.has(mesh)?0x0f8878:0);
    selectedBody=selected.size?index:null;
    if(selected.size) {
      const m=selected.values().next().value;
      const b=new THREE.Box3();
      for(const part of selected) { part.visible=true; b.expandByObject(part); }
      const c=b.getCenter(new THREE.Vector3()), size=b.getSize(new THREE.Vector3());
      if(zoom) {
        const dir=camera.position.clone().sub(controls.target).normalize();
        const half=THREE.MathUtils.degToRad(camera.fov/2);
        const angle=Math.min(half,Math.atan(Math.tan(half)*camera.aspect));
        camera.position.copy(c).addScaledVector(dir,Math.max(.1,size.length())*.7/Math.sin(angle));
        controls.target.copy(c); camera.lookAt(c); controls.update();
      }
      say(selected.size>1?selected.size+' bodies selected':'<b>'+esc(m.userData.name)+'</b> · Body '+(m.userData.i+1));
    }
    onPick?.(selectedBody); render();
  }
  function onClick(e) {
    if (tool === 'orbit') {
      const h = pick(e);
      if (!h) { say(''); focusBody(null); return; }
      const m = h.object;
      focusBody(meshes.indexOf(m),false);
      const b = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3());
      say(`<b>${esc(m.userData.name)}</b><br>Box ${fmt(b.x, 1)} × ${fmt(b.y, 1)} × ${fmt(b.z, 1)} mm`);
      render();
      return;
    }
    const t = target(e);
    if (t) measureAt(t);
  }
  function measureAt(t) {
    const pk = toPick(t); pk.from = t;
    if (!pending) {
      clearDrawn(); last = null; mode = 'centre';
      pending = pk;
      const pn = paneOf(pk.mesh), other = pn === 'old' ? 'new' : 'old';
      inPane(pn, () => drawPick(pk, false, false));
      if (pk.short) label(V(pk.at), pk.short, '', pn);
      const mt = matchOf(pk);
      let also = '';
      if (mt) {
        const differs = Math.abs(sizeNum(mt.e) - sizeNum(pk.edge)) > 0.005;
        inPane(other, () => polyline(mt.e.points, pickedEdgeMat, marks));
        const at = mt.e.type === 'line' ? mul3(add3(mt.e.a, mt.e.b), 0.5) : mt.e.center;
        label(V(at), sizeOf(mt.e), differs ? 'diff' : '', other);
        const which = other === 'old' ? `rev ${compare.rev.label}` : 'this revision';
        also = `<div class="small">In ${esc(which)}: <b>${sizeOf(mt.e)}</b>${differs ? ' (different)' : ' (the same)'}</div>`;
      } else if (cmpMode === 'side' && pk.edge) also = '<div class="small muted">No matching edge in the other revision.</div>';
      results.push({ text: pk.read.replace(/<[^>]+>/g, ''), sub: esc(t.mesh.userData.name) });
      say(`${pk.read}${also}<div class="small muted">Click a second item for the distance, or Esc.</div>`);
      drawPanel(); render(); return;
    }
    results.pop();   // the first pick's line becomes the measurement
    last = { a: pending, b: pk };
    pending = null;
    showMeasure();
  }
  /* Esc, one step at a time (user, 7 December 2026): clear the measure shown;
     then leave Measure; then leave the compare (this revision only); then the
     viewer closes as before. Caught before the viewer's own Esc. */
  const onKey = e => {
    if (e.key !== 'Escape' || !renderer.domElement.isConnected) return;
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (tool === 'measure' && (pending || last || labels.length || marks.children.length)) {
      stop(); pending = null; last = null; clearDrawn(); say(HINT); render(); return;
    }
    if (tool === 'measure') { stop(); tools.querySelector('[data-t="orbit"]').click(); return; }
    if (prev && cmpMode !== 'new') { stop(); tools.querySelector('[data-cm="new"]').click(); }
  };
  window.addEventListener('keydown', onKey, true);
  let down = null;
  renderer.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', e => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 4 && e.button === 0) onClick(e); down = null; });
  renderer.domElement.addEventListener('dblclick', e => { const h = pick(e); if (h) { controls.target.copy(h.point); controls.update(); render(); } });

  /* --- the X, Y, Z triad in the top right corner --- */
  const axScene = new THREE.Scene(), axCam = new THREE.OrthographicCamera(-1.5, 1.5, 1.5, -1.5, 0.1, 10);
  const axColors = [0xe5534b, 0x57ab5a, 0x539bf5];
  [[1, 0, 0], [0, 1, 0], [0, 0, 1]].forEach((d, i) => axScene.add(new THREE.ArrowHelper(new THREE.Vector3(...d), new THREE.Vector3(), 1, axColors[i], 0.28, 0.16)));
  const axLabels = ['X', 'Y', 'Z'].map((t, i) => { const d = el(`<div class="axlab ax-${t.toLowerCase()}">${t}</div>`); overlay.appendChild(d); return d; });
  const AX = 84;
  function drawAxes() {
    const w = renderer.domElement.clientWidth, h = renderer.domElement.clientHeight;
    axCam.position.copy(camera.position).sub(controls.target).normalize().multiplyScalar(4);
    axCam.up.copy(camera.up); axCam.lookAt(0, 0, 0);
    renderer.autoClear = false; renderer.clearDepth();
    renderer.setScissorTest(true); renderer.setScissor(w - AX - 8, h - AX - 8, AX, AX); renderer.setViewport(w - AX - 8, h - AX - 8, AX, AX);
    renderer.render(axScene, axCam);
    renderer.setScissorTest(false); renderer.setViewport(0, 0, w, h); renderer.autoClear = true;
    [[1, 0, 0], [0, 1, 0], [0, 0, 1]].forEach((d, i) => {
      const p = new THREE.Vector3(...d).multiplyScalar(1.3).project(axCam);
      axLabels[i].style.left = (w - AX - 8 + (p.x + 1) / 2 * AX) + 'px';
      axLabels[i].style.top = (8 + (1 - p.y) / 2 * AX) + 'px';
    });
  }

  const setSection = () => {
    const axes = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
    const s = tools.querySelector('[data-sec]');
    if (!sectionOn) { clip.constant = 1e9; clip.normal.set(1, 0, 0); }
    else {
      const lo = box.min.getComponent(sectionAxis), hi = box.max.getComponent(sectionAxis);
      const at = lo + (hi - lo) * (+s.value / 1000);
      const flip = tools.querySelector('[data-flip]').checked ? -1 : 1;
      clip.normal.copy(axes[sectionAxis]).multiplyScalar(-flip);
      clip.constant = at * flip;
    }
    render();
  };

  /* Exploded assembly: group meshes by their parent assembly node so multi-body
     components move together along a radial vector from the model's centre. */
  const buildExplodeDirs = (mdl, list) => {
    const dirs = list.map(() => new THREE.Vector3());
    if (list.length < 2) return dirs;
    const total = new THREE.Box3();
    list.forEach(m => total.expandByObject(m));
    const mid = total.getCenter(new THREE.Vector3());
    const rad = Math.max(1, total.getSize(new THREE.Vector3()).length() * 0.5);
    const groups = [];
    const collect = node => {
      if (!node) return;
      if (node.meshes?.length) groups.push(node.meshes);
      (node.children || []).forEach(collect);
    };
    collect(mdl.root);
    const buckets = groups.length > 1 ? groups : list.map((_, i) => [i]);
    buckets.forEach((idxs, bi) => {
      const gb = new THREE.Box3();
      idxs.forEach(i => { if (list[i]) gb.expandByObject(list[i]); });
      const gc = gb.getCenter(new THREE.Vector3());
      const v = gc.sub(mid);
      if (v.length() < rad * 0.02) {
        const ang = (bi / Math.max(1, buckets.length)) * Math.PI * 2;
        v.set(Math.cos(ang) * rad * 0.35, Math.sin(ang) * rad * 0.35, rad * 0.45);
      }
      idxs.forEach(i => { if (dirs[i]) dirs[i].copy(v); });
    });
    return dirs;
  };
  const explodeDirs = buildExplodeDirs(model, meshes);
  const oldExplodeDirs = prev ? buildExplodeDirs(prev, oldMeshes) : [];
  let explodeAmt = 0;
  const setExplode = amt => {
    explodeAmt = Math.max(0, Math.min(1, +amt || 0));
    meshes.forEach((m, i) => m.position.copy(explodeDirs[i]).multiplyScalar(explodeAmt * 0.85));
    oldMeshes.forEach((m, i) => m.position.copy(oldExplodeDirs[i]).multiplyScalar(explodeAmt * 0.85));
    const sl = tools.querySelector('[data-explode]');
    if (sl && Math.abs(+sl.value - explodeAmt * 100) > 0.5) sl.value = Math.round(explodeAmt * 100);
    render();
  };

  setHtml(tools, html`
    ${prev ? html`<span class="small">Rev ${compare.rev.label}:</span>
      <button data-cm="side" class="on" title="The earlier revision on the left, this one on the right; they turn together">Side by side</button>
      <button data-cm="overlay" title="This revision solid, rev ${compare.rev.label} as a red ghost: red standing clear is material taken away">Taken away</button>
      <button data-cm="added" title="Rev ${compare.rev.label} solid, this revision as a green ghost: green standing clear is material added">Added</button>
      <button data-cm="old">Rev ${compare.rev.label} only</button><button data-cm="new">This only</button><span class="sep"></span>` : ''}
    <button data-t="orbit" class="on" title="Turn the model; click a part to name it">Select</button>
    <button data-t="measure" title="Point at a hole, edge, corner or face; click two for the distance and its X, Y, Z parts">Measure</button>
    <button data-clear>Clear</button><span class="sep"></span>
    ${Object.keys(VIEWS).map(k => html`<button data-v="${k}" class="small">${k[0].toUpperCase() + k.slice(1)}</button>`)}
    <span class="sep"></span><label class="small"><input type="checkbox" data-edges checked> Edges</label>
    <label class="small"><input type="checkbox" data-xray> X-ray</label>
    ${meshes.length > 1 ? html`<span class="sep"></span><label class="small" title="Spread assembly parts radially outward">Explode <input type="range" data-explode min="0" max="100" value="0" style="width:86px;vertical-align:middle"></label>` : ''}
    <span class="sep"></span><label class="small"><input type="checkbox" data-secon> Section</label>
    <select data-axis class="small"><option value="0">X</option><option value="1">Y</option><option value="2">Z</option></select>
    <input type="range" data-sec min="0" max="1000" value="500" style="width:110px"><label class="small"><input type="checkbox" data-flip> Flip</label>
    <span class="sep"></span><button data-fine class="small${isGlb ? ' hidden' : ''}" title="Read the file again with finer triangles: rounder holes, better measures">Finer mesh</button>
    <button data-shot class="small" title="Save the view as a PNG">PNG</button>`);
  tools.querySelectorAll('[data-t]').forEach(b => b.onclick = () => {
    tool = b.dataset.t; pending = null; hoverT = null; hoverLayer.innerHTML = ''; hover.clear();
    tools.querySelectorAll('[data-t]').forEach(x => x.classList.toggle('on', x === b));
    renderer.domElement.style.cursor = tool === 'measure' ? 'crosshair' : '';
    say(tool === 'measure' ? HINT : ''); render();
  });
  tools.querySelector('[data-clear]').onclick = clearMarks;
  tools.querySelectorAll('[data-cm]').forEach(b => b.onclick = () => {
    cmpMode = b.dataset.cm;
    tools.querySelectorAll('[data-cm]').forEach(x => x.classList.toggle('on', x === b));
    setGhost();
    lastMesh = null; pending = null; last = null; hoverT = null; hoverLayer.innerHTML = ''; hover.clear(); clearDrawn();
    say(tool === 'measure' ? HINT : '');
    resize();
  });
  tools.querySelectorAll('[data-v]').forEach(b => b.onclick = () => view(...VIEWS[b.dataset.v]));
  tools.querySelector('[data-edges]').onchange = e => { edgesOn = e.target.checked; [...meshes, ...oldMeshes].forEach(m => { m.userData.edges.visible = edgesOn; }); if (prev) setGhost(); render(); };
  tools.querySelector('[data-xray]').onchange = e => { xray = e.target.checked; [...meshes, ...oldMeshes].map(o => ({ material: o.userData.solid || o.material })).forEach(m => { m.material.transparent = xray; m.material.opacity = xray ? 0.35 : 1; m.material.depthWrite = !xray; m.material.needsUpdate = true; }); render(); };
  tools.querySelector('[data-explode]')?.addEventListener('input', e => setExplode(+e.target.value / 100));
  tools.querySelector('[data-secon]').onchange = e => { sectionOn = e.target.checked; setSection(); };
  tools.querySelector('[data-axis]').onchange = e => { sectionAxis = +e.target.value; setSection(); };
  tools.querySelector('[data-sec]').oninput = () => { if (sectionOn) setSection(); };
  tools.querySelector('[data-flip]').onchange = () => setSection();
  tools.querySelector('[data-shot]').onclick = () => { render(); const a = document.createElement('a'); a.href = renderer.domElement.toDataURL('image/png'); a.download = file.name.replace(/\.[^.]+$/, '') + '.png'; a.click(); };
  tools.querySelector('[data-fine]').onclick = async e => {
    e.target.disabled = true; e.target.textContent = 'Reading finer…';
    try {
      const fine = await readModel(file, true);
      fine.meshes.forEach((m, i) => {
        const mesh = meshes[i]; if (!mesh) return;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(m.position.buffer), 3));
        if (m.normal) g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(m.normal.buffer), 3)); else g.computeVertexNormals();
        g.setIndex(new THREE.BufferAttribute(new Uint32Array(m.index.buffer), 1));
        mesh.geometry.dispose(); mesh.geometry = g; mesh.userData.faces = m.faces; mesh.userData.feat = null; infoCache.delete(mesh);
        mesh.remove(mesh.userData.edges); mesh.userData.edges.geometry.dispose();
        const edges = new THREE.LineSegments(new THREE.EdgesGeometry(g, 28), edgeMat); edges.raycast = () => {}; edges.visible = edgesOn;
        mesh.add(edges); mesh.userData.edges = edges;
      });
      if (prev) setGhost(); e.target.textContent = 'Finer mesh ✓'; clearMarks();
    } catch (err) { e.target.textContent = 'Finer mesh'; e.target.disabled = false; say(esc(err.message)); }
  };

  /* --- the side panel: size, parts, measurements --- */
  const tris = model.meshes.reduce((a, m) => a + m.index.length / 3, 0);
  function treeHtml(node, depth = 0) {
    const kids = (node.children || []).map(c => treeHtml(c, depth + 1)).join('');
    const own = (node.meshes || []).map(i => `<li><label><input type="checkbox" data-mesh="${i}" ${meshes[i]?.visible ? 'checked' : ''}> ${esc(meshes[i]?.userData.name || 'body')}</label> <button data-focus-body="${i}">Focus</button></li>`).join('');
    if (!kids && !own) return '';
    const name = node.name || (depth === 0 ? 'Model' : 'Assembly');
    return `<li><label><input type="checkbox" data-node checked> <b>${esc(name)}</b></label><ul class="tree3d">${kids}${own}</ul></li>`;
  }
  /* What changed from the earlier revision: overall size, then bodies (lib/modeldiff.js). */
  const bodies = list => list.map(m => { const s = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3()); return { name: m.userData.name, size: [s.x, s.y, s.z], tris: m.geometry.index.count / 3 }; });
  const diff = prev ? bodyDiff(bodies(oldMeshes), bodies(meshes)) : null;
  const xyz = a => a.map(v => fmt(v, 1)).join(' × ');
  const signed = d => d.map((v, i) => Math.abs(v) > 0.01 ? `${'XYZ'[i]} ${v > 0 ? '+' : ''}${fmt(v, 2)}` : '').filter(Boolean).join(' · ');
  function changesHtml() {
    const sc = sizeChange([prevSize.x, prevSize.y, prevSize.z], [size.x, size.y, size.z]);
    const row = (cls, t, sub) => `<div class="file"><span class="pill ${cls}">${t}</span><div class="name">${sub}</div></div>`;
    const lines = [
      ...diff.added.map(b => row('p-ok', 'Added', `${esc(b.name)}<small>${xyz(b.size)} mm</small>`)),
      ...diff.removed.map(b => row('p-red', 'Removed', `${esc(b.name)}<small>${xyz(b.size)} mm</small>`)),
      ...diff.changed.map(c => row('p-pending', 'Changed', `${esc(c.name)}<small>${signed(c.moved) || 'same box size; the shape differs'}</small>`)),
    ];
    return `<h3>Changes from rev ${esc(compare.rev.label)}</h3>
      <div class="small">Overall ${sc.any ? `was ${xyz([prevSize.x, prevSize.y, prevSize.z])} mm: <b>${signed(sc.d)}</b>` : 'size the same'}</div>
      ${lines.join('') || `<div class="small muted">Every body matches in size${diff.same ? ` (${diff.same})` : ''}. Use "Taken away" and "Added" to look for changes inside the box.</div>`}
      ${lines.length && diff.same ? `<div class="small muted">${diff.same} other bod${diff.same === 1 ? 'y' : 'ies'} unchanged in size.</div>` : ''}
      <p class="small muted">Bodies pair by name. "Taken away" shows rev ${esc(compare.rev.label)} as a red ghost over this revision; "Added" shows this revision as a green ghost over rev ${esc(compare.rev.label)}. Colour standing clear is the change.</p>`;
  }
  function drawPanel() {
    const slot = extra();
    if (!slot) return;
    slot.innerHTML = `<h3>Model</h3><div class="small">Overall ${fmt(size.x, 1)} × ${fmt(size.y, 1)} × ${fmt(size.z, 1)} mm<br>
      <span class="muted">${meshes.length} bodies · ${Math.round(tris).toLocaleString()} triangles · read in ${readSecs.toFixed(1)} s</span></div>
      ${prev ? changesHtml() : ''}
      ${results.length ? `<h3>Measurements</h3>${results.map(r => `<div class="file"><div class="name"><b>${esc(r.text)}</b><small>${r.sub}</small></div></div>`).join('')}` : ''}
      <h3>Parts</h3><ul class="tree3d" style="padding-left:0">${treeHtml(model.root || { children: [], meshes: meshes.map((_, i) => i) })}</ul>
      <p class="small muted">${isGlb ? `GLB: triangles only, faces found by angle; measures are as exact as the file's triangles (a generated hole reads a little under size). ${esc(model.note || '')}` : 'Tessellated for viewing: measures are accurate to the mesh. Use "Finer mesh" for small holes.'}</p>`;
    slot.querySelectorAll('[data-focus-body]').forEach(b=>b.onclick=()=>{
      focusBody(+b.dataset.focusBody); drawPanel();
    });
    slot.querySelectorAll('[data-mesh]').forEach(c => c.onchange = () => { meshes[+c.dataset.mesh].visible = c.checked; render(); });
    slot.querySelectorAll('[data-node]').forEach(c => c.onchange = () => {
      c.closest('li').querySelectorAll('[data-mesh]').forEach(x => { x.checked = c.checked; meshes[+x.dataset.mesh].visible = c.checked; });
      c.closest('li').querySelectorAll('[data-node]').forEach(x => { x.checked = c.checked; });
      render();
    });
  }
  resize();
  view(...VIEWS.iso);
  drawPanel();
  /* The changes to review: the overall size, then each body added, removed or changed. */
  const changes = () => {
    const out = [], seen = new Map();
    const key = n => { const k = seen.get(n) || 0; seen.set(n, k + 1); return `body:${n}${k ? '#' + k : ''}`; };
    const sc = sizeChange([prevSize.x, prevSize.y, prevSize.z], [size.x, size.y, size.z]);
    if (sc.any) out.push({ key: 'size', kind: 'changed', label: 'Overall size', detail: `was ${xyz([prevSize.x, prevSize.y, prevSize.z])} mm: ${signed(sc.d)}` });
    diff.added.forEach(b => out.push({ key: key(b.name), kind: 'added', label: b.name, detail: `${xyz(b.size)} mm` }));
    diff.removed.forEach(b => out.push({ key: key(b.name), kind: 'removed', label: b.name, detail: `${xyz(b.size)} mm` }));
    diff.changed.forEach(c => out.push({ key: key(c.name), kind: 'changed', label: c.name, detail: signed(c.moved) || 'same box size; the shape differs' }));
    if (!out.length) out.push({ key: 'model', kind: 'changed', label: 'The model as a whole', detail: 'Every body matches in size: look with "Taken away" and "Added".' });
    return out;
  };
  /* Everything a second screen needs to show the same: some numbers, not a picture. A measurement is what was picked,
     by number, and is worked out again there. */
  const round = a => a.map(n => +n.toPrecision(7));
  const pickOut = pk => { const t = pk?.from, old = t && oldSet.has(t.mesh); return t ? { k: t.kind, p: round(t.p), e: t.edge?.id ?? null, m: (old ? oldMeshes : meshes).indexOf(t.mesh), o: old, f: t.fid } : null; };
  const pickIn = q => { const mesh = (q.o ? oldMeshes : meshes)[q.m]; if (!mesh) return null; const edge = q.e === null ? undefined : featuresOf(mesh).edges[q.e]; return { kind: q.k, p: q.p, edge, mesh, fid: q.f, ...(q.k === 'face' && { info: faceInfo(mesh, q.f) }) }; };
  const boxes = () => ['edges', 'xray', 'secon', 'flip'].map(k => tools.querySelector(`[data-${k}]`).checked);
  const mirrored = () => ({
    c: [camera.position, camera.up, controls.target].map(x => round(x.toArray())), e: +explodeAmt.toFixed(3), b: selectedBody, cm: cmpMode, x: boxes(), s: [sectionAxis, +tools.querySelector('[data-sec]').value],
    h: meshes.flatMap((m, i) => m.visible ? [] : [i]), t: tool, q: last ? [pickOut(last.a), pickOut(last.b)] : pending ? [pickOut(pending)] : [], w: mode,
  });
  function follow(s) {
    const was = mirrored(), same = k => JSON.stringify(was[k]) === JSON.stringify(s[k]), set = (k, value, prop, ev) => { const n = tools.querySelector(`[data-${k}]`); if (n && n[prop] !== value) { n[prop] = value; n.dispatchEvent(new Event(ev)); } };
    if (!same('cm')) tools.querySelector(`[data-cm="${s.cm}"]`)?.click();
    if (!same('t') && s.t !== tool) tools.querySelector(`[data-t="${s.t}"]`)?.click();
    ['edges', 'xray', 'secon', 'flip'].forEach((k, i) => set(k, s.x[i], 'checked', 'change')); set('axis', String(s.s[0]), 'value', 'change'); set('sec', String(s.s[1]), 'value', 'input');
    if (!same('e')) setExplode(s.e);
    if (!same('b') && JSON.stringify(s.b) !== JSON.stringify(selectedBody)) focusBody(s.b, false);
    if (!same('h')) { const gone = new Set(s.h); meshes.forEach((m, i) => { m.visible = !gone.has(i); }); drawPanel(); }
    if (!same('q') || !same('w')) {
      clearDrawn(); pending = last = null; results.length = 0; if (s.t === 'measure') say(HINT); else if (!s.q.length) drawPanel();
      const picks = s.q.map(q => q && pickIn(q)); if (picks.length && picks.every(Boolean)) { for (const t of picks) measureAt(t); if (last && mode !== s.w) { mode = s.w; showMeasure(); } }
    }
    camera.position.fromArray(s.c[0]); camera.up.fromArray(s.c[1]); controls.target.fromArray(s.c[2]); camera.lookAt(controls.target); controls.update(); render();
  }
  return {
    mirrored, follow,
    render,
    focusBody, light, view: name => view(...VIEWS[name] || VIEWS.iso), explode: v => setExplode(v), picture: () => { render(); return renderer.domElement; },
    snapshot: () => ({body:selectedBody,explode:explodeAmt,position:camera.position.toArray(), up:camera.up.toArray(), target:controls.target.toArray()}),
    restore(state) {
      if (![state?.position, state?.up, state?.target].every(a => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite))) return;
      if (Number.isFinite(state.explode)) setExplode(state.explode);
      focusBody(state.body,false);
      camera.position.fromArray(state.position);
      camera.up.fromArray(state.up);
      controls.target.fromArray(state.target);
      camera.lookAt(controls.target);
      controls.update();
      render();
    },
    changes: prev ? changes : undefined,
    destroy: () => {
      ro.disconnect(); controls.dispose(); window.removeEventListener('keydown', onKey, true); cancelAnimationFrame(hoverRaf); cancelAnimationFrame(renderRaf);
      meshes.forEach(m => { m.geometry.dispose(); (m.userData.solid || m.material).dispose(); m.userData.edges.geometry.dispose(); });
      oldMeshes.forEach(m => { m.geometry.dispose(); m.userData.solid.dispose(); m.userData.edges.geometry.dispose(); });
      [ghostMat, ghostEdge, addMat, addEdge, faintEdge].forEach(x => x.dispose());
      renderer.dispose(); renderer.forceContextLoss?.();
    },
  };
}
