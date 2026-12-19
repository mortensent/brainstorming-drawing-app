# Side quest STEP viewer

Adapted from the design suite Releases viewer (apps/release/web). The viewer runs inside a slide iframe. The parent handles local blobs, the worker, model caching, presentation keys, projector mirroring and offline packaging. The same source files are loaded on demand and embedded only for STEP decks. Keep the list in stepModules in dependency order.

Third-party files from the Releases vendor directory:

- Three.js 0.186.1, including TrackballControls. See license.three.txt and https://github.com/mrdoob/three.js/tree/r186
- occt-import-js 0.0.23 and its OpenCascade WebAssembly binary. See license.occt-import-js.txt, license.occt.txt and https://github.com/kovacsv/occt-import-js

Use the Releases build of these libraries to keep the viewers in sync. Replace the JS and WASM pair together.
