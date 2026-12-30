# Side quest STEP viewer

Adapted from the design suite Releases viewer (apps/release/web). The viewer runs inside a slide iframe. The parent handles local blobs, the worker, model caching, presentation keys, projector mirroring and offline packaging. The same source files are loaded on demand and embedded only for STEP decks. Keep the list in stepModules in dependency order.

Added here, and not in Releases: `stepTree` in step-worker.js reads how parts are nested from the file itself, for sub-assemblies the reader hands over as loose bodies. `light`, `explode` and `picture` on the viewer let Partlist and Side quest light parts, move the explode slider and take a still picture. `mirrored` and `follow` give and take the camera and what is switched on, for a second device that shows the same model.

Third-party files from the Releases vendor directory:

- Three.js 0.186.1, including TrackballControls. See license.three.txt and https://github.com/mrdoob/three.js/tree/r186
- occt-import-js 0.0.23 and its OpenCascade WebAssembly binary. See license.occt-import-js.txt, license.occt.txt and https://github.com/kovacsv/occt-import-js

Use the Releases build of these libraries to keep the viewers in sync. Replace the JS and WASM pair together.
