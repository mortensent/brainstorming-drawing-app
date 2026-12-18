/* ================================================================== routing settings */
const ROUTE_DEFAULTS = { corner: 10, lane: 10, lead: 16, bend: 40 };
let appliedRoute = '';
function applyRouteOpts() {
  const o = { ...ROUTE_DEFAULTS, ...(doc.routeOpts || {}) };
  CORNER = +o.corner; LANE = +o.lane; STUB = +o.lead; BEND = +o.bend;
  const sig = JSON.stringify(o);
  if (appliedRoute && sig !== appliedRoute) forceFull = true;
  appliedRoute = sig;
}

