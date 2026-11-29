// static/js/depthspacing.js - a survey pattern's DEFAULT line spacing: 3 x the shallowest charted depth in its water.
//
// Andy, 2026-11-28: "Default line spacing for survey patterns should be 3x shallowest depth in the survey area/boundary
// box. Then the user can modify as necessary."
//
// WHAT "SHALLOWEST" IS (asked; he chose the shallowest sounding or contour): the shallowest SOUNDING or DEPTH CONTOUR
// charted inside the area - the depth a chart reader would quote. A depth band's lower limit (DRVAL1) counts only where
// the area holds no sounding and no contour: offshore a band's floor can be half the depth the soundings read (a 91 m
// band floor under 140 m soundings), which would double the lines. Charted depth, at chart datum - no tide - and only
// the water the survey covers: a depth under the punch's floor (the hull's, or the survey's Min depth where that is
// deeper) or past its Max depth lies in water Punch Out removes, and is not counted. A band reaching across the floor
// counts at the floor: its shallowest water the survey keeps is there.
//
// "INSIDE": a sounding whose point is inside the area; a contour with a corner inside it or a piece crossing its edge; a
// band with a corner inside, an edge crossing, or the whole area inside it (its holes subtract). The area is the closed
// boundary when there is one, else the pattern's own box - the page decides which (depthSpacingRing).
//
// Pure: no DOM, no page state. The page's depthSpacingAsk hands it the chart's features (the keep-out model's when that
// covers the area, else an extract of the area's own) and acts on the answer. tests/depth_spacing.js
import { llEN } from "./geodesy.js";
import { ringGrid, eachRing, eachPath, eachPoint, pinp } from "./geometry.js";

/** The line spacing per meter of the shallowest depth. */
export const SPACING_PER_DEPTH = 3;

/** The default line spacing for a shallowest depth `depthM`, meters to 0.1 m - or null for no depth. */
export function depthSpacingM(depthM){
  return Number.isFinite(depthM) && depthM > 0 ? Math.round(SPACING_PER_DEPTH * depthM * 10) / 10 : null;
}

/** A finite number from a chart attribute (served as a number; an older tile's text read too), else null. */
function num(v){
  if(v == null || v === "" || typeof v === "boolean") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** Do segments a-b and c-d ({e, n}) meet? Touching counts; two collinear ones meet only where they overlap. */
function segsMeet(a, b, c, d){
  const o = (p, q, r) => (q.e - p.e) * (r.n - p.n) - (q.n - p.n) * (r.e - p.e);
  const d1 = o(c, d, a), d2 = o(c, d, b), d3 = o(a, b, c), d4 = o(a, b, d);
  if(d1 * d2 > 0 || d3 * d4 > 0) return false;
  if(d1 === 0 && d2 === 0 && d3 === 0 && d4 === 0)
    return Math.max(Math.min(a.e, b.e), Math.min(c.e, d.e)) <= Math.min(Math.max(a.e, b.e), Math.max(c.e, d.e))
        && Math.max(Math.min(a.n, b.n), Math.min(c.n, d.n)) <= Math.min(Math.max(a.n, b.n), Math.max(c.n, d.n));
  return true;
}

/** The lon/lat box of a GeoJSON geometry's every coordinate: {W, S, E, N}, inverted for none. */
function geomBox(g){
  const B = {W: Infinity, S: Infinity, E: -Infinity, N: -Infinity};
  const one = (c) => { if(c[0] < B.W) B.W = c[0]; if(c[0] > B.E) B.E = c[0]; if(c[1] < B.S) B.S = c[1]; if(c[1] > B.N) B.N = c[1]; };
  eachPoint(g, one); eachPath(g, (cs) => cs.forEach(one)); eachRing(g, (cs) => cs.forEach(one));
  return B;
}

/**
 * The shallowest charted depth in the survey's water, or null where the chart gives none there.
 *   features - the chart's features ({role, props, geometry}, GeoJSON [lon, lat]; a sounding's depth is its point's
 *              third coordinate, else its VALSOU)
 *   ring     - the area, [{lat, lon}] (3 corners or more; closing corner optional)
 *   dr       - the punch's depth window, {min, max} meters (max 0 = none)
 * Returns {depth, kind: "sounding" | "contour" | "band", lat, lon} - where it was found (a band: the area's first corner
 * when the area lies wholly inside it).
 */
export function shoalestCharted(features, ring, dr){
  if(!Array.isArray(ring) || ring.length < 3) return null;
  const floor = Math.max(0, num(dr && dr.min) || 0), max = Math.max(0, num(dr && dr.max) || 0);
  const counts = (v) => v != null && v >= floor && !(max > 0 && v > max);
  let S = Infinity, N = -Infinity, W = Infinity, E = -Infinity;
  for(const p of ring){
    if(!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) return null;
    if(p.lat < S) S = p.lat; if(p.lat > N) N = p.lat; if(p.lon < W) W = p.lon; if(p.lon > E) E = p.lon;
  }
  const ref = {lat: (S + N) / 2, lon: (W + E) / 2};
  const R = ring.map((p) => llEN(p.lat, p.lon, ref));
  const grid = ringGrid(R);
  const inArea = (c) => c[1] >= S && c[1] <= N && c[0] >= W && c[0] <= E
                        && (grid ? grid.inside(llEN(c[1], c[0], ref)) : pinp(llEN(c[1], c[0], ref), R));
  const crossesEdge = (a, b) => {
    let hit = false;
    const test = (i, j) => { if(!hit && segsMeet(a, b, R[j], R[i])) hit = true; };
    if(grid) grid.edgesNear(a, b, test);
    else for(let i = 0, j = R.length - 1; i < R.length; j = i++) test(i, j);
    return hit;
  };
  const nearArea = (g) => { const B = geomBox(g); return !(B.E < W || B.W > E || B.N < S || B.S > N); };
  /** The first coordinate of `cs` inside the area, or one end of a piece crossing its edge - else null. */
  const touchAlong = (cs) => {
    let prev = null;
    for(const c of cs){
      if(inArea(c)) return c;
      const q = llEN(c[1], c[0], ref);
      if(prev && crossesEdge(prev, q)) return c;
      prev = q;
    }
    return null;
  };

  let best = null;
  const take = (depth, kind, c) => { if(!best || depth < best.depth) best = {depth, kind, lat: c[1], lon: c[0]}; };
  const bands = [];
  for(const f of features || []){
    const role = f && f.role, p = (f && f.props) || {};
    if(role === "sounding"){
      eachPoint(f.geometry, (c) => {
        const v = num(c[2]) != null ? num(c[2]) : num(p.VALSOU);
        if(!counts(v) || (best && v >= best.depth)) return;
        if(inArea(c)) take(v, "sounding", c);
      });
    } else if(role === "depth_contour"){
      const v = num(p.VALDCO);
      if(!counts(v) || (best && v >= best.depth) || !nearArea(f.geometry)) continue;
      let at = null;
      eachPath(f.geometry, (cs) => { if(!at) at = touchAlong(cs); });
      if(at) take(v, "contour", at);
    } else if(role === "depth_area" || role === "dredged") bands.push(f);
  }
  if(best) return best;

  // NO SOUNDING OR CONTOUR IN THE AREA: the shallowest depth band touching it, by its lower limit - shallowest first,
  // so the first that touches is the answer.
  const cand = [];
  for(const f of bands){
    const p = f.props || {}, d1 = num(p.DRVAL1), d2 = num(p.DRVAL2);
    const lo = d1 != null ? d1 : d2, hi = d2 != null ? d2 : d1;
    if(lo == null || hi < floor || (max > 0 && lo > max)) continue;     // all of it removed by the punch
    cand.push({f, v: Math.max(lo, floor)});
  }
  cand.sort((a, b) => a.v - b.v);
  const q0 = R[0];
  for(const {f, v} of cand){
    if(!nearArea(f.geometry)) continue;
    let at = null;
    eachRing(f.geometry, (cs) => { if(!at) at = touchAlong(cs); });
    if(at) return {depth: v, kind: "band", lat: at[1], lon: at[0]};
    // no corner inside and no edge crossing: it touches only if the whole area lies inside it (its holes subtract)
    let inBand = false;
    eachRing(f.geometry, (cs) => {
      const P = cs.map((c) => llEN(c[1], c[0], ref));
      if(P.length > 2 && pinp(q0, P)) inBand = !inBand;
    });
    if(inBand) return {depth: v, kind: "band", lat: ring[0].lat, lon: ring[0].lon};
  }
  return null;
}
