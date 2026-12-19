/* Free turning for the release register's 3D views (user, 10 December 2026: "The 3D views in other parts of the
   program should be free turning there too"). TrackballControls (vendored, three r186): over the top and underneath,
   with no stop at the poles. The views draw on change; while the pointer holds the view it is stepped each frame. */
import { TrackballControls } from './TrackballControls.js';

export function freeTurn(camera, dom, onChange) {
  const c = new TrackballControls(camera, dom);
  c.rotateSpeed = 2.2; c.zoomSpeed = 1.6; c.panSpeed = 0.9; c.staticMoving = true;
  let loop = 0, held = false;
  const tick = () => { loop = 0; c.update(); if (held) loop = requestAnimationFrame(tick); };
  c.addEventListener('start', () => { held = true; if (!loop) loop = requestAnimationFrame(tick); });
  c.addEventListener('end', () => { held = false; c.update(); });
  c.addEventListener('change', onChange);
  return c;
}
