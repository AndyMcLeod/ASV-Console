// THE CHARTED DEPTH AT A POINT (moved here from ais_keepout.js 2026-12-03, so that the keep-out model's builder can read
// it too - keepouts.js stamps each floating buoy with the depth its watch circle is sized from, and ais_keepout.js
// imports keepouts.js, so the reader could not stay there). Read from the page's ENC features (GeoJSON geometry in
// lon/lat, role-tagged): the depth area or dredged area a point lies in, its DEEPER bound (DRVAL2, else DRVAL1) - more
// water means more cable and a wider circle, so the deeper bound errs wide. No imports: a leaf, so anything may read it.

/** A feature's lon/lat box, kept per feature. */
const FEAT_BB = new WeakMap();
export function featBB(f) {
  let bb = FEAT_BB.get(f);
  if (bb !== undefined) return bb;
  bb = null;
  const scan = (c) => {
    if (typeof c[0] === "number") {
      if (!bb) bb = { W: c[0], E: c[0], S: c[1], N: c[1] };
      else { bb.W = Math.min(bb.W, c[0]); bb.E = Math.max(bb.E, c[0]); bb.S = Math.min(bb.S, c[1]); bb.N = Math.max(bb.N, c[1]); }
    } else for (const x of c) scan(x);
  };
  const g = f && f.geometry;
  if (g && g.coordinates) scan(g.coordinates);
  FEAT_BB.set(f, bb);
  return bb;
}
/** Is (lon, lat) inside a GeoJSON polygon's rings (even-odd: the first ring is the outline, the rest its holes)? */
export function inPolygonLL(rings, lon, lat) {
  let c = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i], b = ring[j];
      if ((a[1] > lat) !== (b[1] > lat) && lon < (b[0] - a[0]) * (lat - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
    }
  }
  return c;
}
/**
 * The charted depth at (lat, lon): {deepM, shallowM} of the depth area or dredged area there (the deepest, where two
 * overlap), or null where no feature in `feats` covers the point.
 */
export function chartDepthAt(feats, lat, lon) {
  if (!feats || !feats.length || !Number.isFinite(+lat) || !Number.isFinite(+lon)) return null;
  let best = null;
  for (const f of feats) {
    if (!f || (f.role !== "depth_area" && f.role !== "dredged")) continue;
    const g = f.geometry;
    if (!g || (g.type !== "Polygon" && g.type !== "MultiPolygon")) continue;
    const d1 = f.props && f.props.DRVAL1 != null ? +f.props.DRVAL1 : null;
    const d2 = f.props && f.props.DRVAL2 != null ? +f.props.DRVAL2 : null;
    const deep = Number.isFinite(d2) && d2 != null ? d2 : (Number.isFinite(d1) && d1 != null ? d1 : null);
    if (deep == null) continue;
    const bb = featBB(f);
    if (!bb || lon < bb.W || lon > bb.E || lat < bb.S || lat > bb.N) continue;
    const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
    if (!polys.some((rings) => inPolygonLL(rings, +lon, +lat))) continue;
    if (!best || deep > best.deepM) best = { deepM: deep, shallowM: d1 != null && Number.isFinite(d1) ? d1 : deep };
  }
  return best;
}
