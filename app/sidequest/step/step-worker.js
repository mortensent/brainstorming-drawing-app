/* Reads a STEP, IGES or BREP file off the page's thread, with OpenCascade
   (occt-import-js). Replies with meshes in millimetres. */
onmessage = async ev => {
  try {
    const occt = await occtimportjs({ wasmBinary: ev.data.wasm });
    const { buffer, ext, fine } = ev.data;
    const params = { linearUnit: 'millimeter', linearDeflectionType: 'bounding_box_ratio', linearDeflection: fine ? 0.0004 : 0.001, angularDeflection: fine ? 0.25 : 0.5 };
    const bytes = new Uint8Array(buffer);
    const r = ext === 'iges' || ext === 'igs' ? occt.ReadIgesFile(bytes, params) : ext === 'brep' ? occt.ReadBrepFile(bytes, params) : occt.ReadStepFile(bytes, params);
    if (!r || !r.success) { postMessage({ error: 'OpenCascade could not read this file.' }); return; }
    const transfer = [];
    const meshes = r.meshes.map(m => {
      const pos = new Float32Array(m.attributes.position.array);
      const nor = m.attributes.normal ? new Float32Array(m.attributes.normal.array) : null;
      const idx = new Uint32Array(m.index.array);
      transfer.push(pos.buffer, idx.buffer);
      if (nor) transfer.push(nor.buffer);
      return { name: m.name, color: m.color, faces: m.brep_faces || [], position: pos, normal: nor, index: idx };
    });
    postMessage({ meshes, root: r.root }, transfer);
  } catch (e) {
    postMessage({ error: String(e && e.message || e) });
  }
};
