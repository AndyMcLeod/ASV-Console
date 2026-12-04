// WATCH CIRCLES (2026-12-03): phase 2 of "chart first, buoys by role".
//
// Andy: "buoys are dynamic in position but within a given watch circle they can be treated as position blobs rather than
// discrete fixed points." And, of the plan put to him: "Set watch circle to 2x depth" - the DIAMETER ("oops 1.
// diameter"): a floating buoy may lie anywhere within the charted depth of its charted position.
//
// WHAT THIS DOES: a passage is planned in a COPY of the keep-out model (circleKo) in which every floating buoy that
// carries a charted depth (keepouts.js stamps `depthM` on it as the chart is read: the depth area's deeper bound) is a
// circle of that radius - capped as the AIS rules cap a mooring's depth - and she passes outside it, on its proper hand
// (routing.js markPassRoute reads the circle's radius, `circleR`, for the buoys she is brought to or given a berth). A
// MOORING buoy's circle is a moored craft's swing: its watch circle, the mooring line and the craft. A BEACON stands on
// its rock and stays a point; so does a buoy whose depth the chart does not give (counted, and said).
//
// ⚠ WHERE A CIRCLE CLOSES WATER SHE COULD USE, IT IS A POINT AGAIN (his plan: "where circles close a narrow channel,
// today's pass distance applies"). The gap a pass needs is G = 2 x MARK_PASS_M - her pass distance off a buoy on each
// side.
//   - A GATE - a buoy of each hand, port and starboard - whose circles leave less than G between them where their points
//     left G or more: both points again.
//   - A LATERAL BUOY (or a junction buoy) whose circle leaves less than G in ANY passage past it, to the shore or a
//     danger, where its point left G or more: a point again. Any, not the widest: a lateral mark marks one edge of a
//     channel, and which side of it the channel lies is the direction of buoyage's to say (markPassRoute), not the
//     water's - the water between it and the bank may be the very channel it marks. (Its passages: each local least
//     of the rays, below, and each keep-out point near it - a beacon across a gate, which the rays can pass between.)
//   - ANY OTHER BUOY whose circle leaves less than G in EVERY passage past it, to the shore or a danger, where its point
//     left G or more in one. A passage past it is a nearest approach of the shore or a danger (16 rays from the buoy:
//     each local least of their hits), and the WIDEST is the one she uses. Where open water lies on one side of it (more
//     than half the rays find nothing within the circle and a gap) it closes nothing: she goes round. (⚠ Judged along
//     lines through the buoy, a slanted line meets the banks far off: a 30 m slot read as 39 m either side; judged in
//     half-planes, a diagonal's halves both hold the near bank.)
//   (⚠ THE REVIEW, 2026-12-03. Every buoy was judged the third way, and a pair of any two: a red buoy 80 m off the bank
// in 35 m of water, open water behind it, kept its circle, the channel between it and the bank was closed at a 25 m
// standoff, and the plan went round the outside of six reds - each on her WRONG hand; and two buoys of one hand along
// her route, or two special-purpose buoys in open water, were waived as a pair - 279 of 400 buoys of a staggered river at
// a 14.7 m standoff. And whatever the waiver misses, the circles never move her to a buoy's other side:
// passage.js legCircled.)
//   - And a circle her START or her END lies within reach of - its radius and a gap, or CIRCLE_NEAR_M - is a point again
//     on that passage (circleEnds): she leaves or comes to the buoys about her berth as today. (A mooring field round her
//     berth closed the last leg of an RTH, and every circle along the route was given up with it.)
// A mooring's swing circle is never given up for the water - a moored craft is there whatever the water - and where
// swing circles close her way the leg is planned as today and said (passage.js).
//
// Not the guard's model, not the punch's, not a survey's own legs, not a maneuver: the circles are a passage planner's
// margin, not a wall the boat is held off.

import { clearanceM } from "./keepouts.js";
import { MARK_PASS_M, markName } from "./routing.js";
import { AIS_MOORING_LINE_M, AIS_WATCH_DEPTH_CAP_M } from "./ais_keepout.js";

/** A watch circle's radius per meter of charted depth: his "2x depth" is the diameter. */
export const WATCH_R_PER_DEPTH = 1;
/** The deepest water a circle is sized from, meters (as the AIS rules' mooring: AIS_WATCH_DEPTH_CAP_M). */
export const WATCH_DEPTH_CAP_M = AIS_WATCH_DEPTH_CAP_M;
/** A craft lying to a mooring buoy, meters - a policy number (2026-12-03): a mooring's swing circle is the buoy's watch
 *  circle, the mooring line (AIS_MOORING_LINE_M) and this. */
export const MOORING_CRAFT_M = 12;
/** How near her route a buoy is counted on the Intent card, meters. */
export const CIRCLE_NEAR_M = 200;
const RAYS = 16, HIT_M = 0.5, STEP_CAP_M = 100;

/** A floating buoy's circle radius from its charted depth (`depthM`), meters; null with no depth. */
export function watchRadiusM(a) {
  if (!a || !Number.isFinite(a.depthM)) return null;
  const R = WATCH_R_PER_DEPTH * Math.max(0, Math.min(WATCH_DEPTH_CAP_M, a.depthM));
  return a.role === "mooring" ? R + AIS_MOORING_LINE_M + MOORING_CRAFT_M : R;
}

/** A buoy's key: its charted position, exactly as the model holds it (a mark, its keep-out point and an aid of the same
 *  buoy share it - keepouts.js reads each once). routing.js markCircleR reads `circleR` by the same key. */
export const circleKey = (q) => q.e + "," + q.n;

/** How far along the ray from `o` in direction (ux, uy) the first keep-out of `kf` lies, at margin 0 - Infinity if none
 *  within `reach` (sphere-traced: each step the clearance there). */
function firstHit(o, ux, uy, kf, reach) {
  let t = 0;
  for (let i = 0; i < 400 && t <= reach; i++) {
    const c = clearanceM({ e: o.e + ux * t, n: o.n + uy * t }, kf, Math.min(STEP_CAP_M, reach - t + 1));
    if (c < HIT_M) return t;
    t += c;
  }
  return Infinity;
}

const CACHE = new WeakMap();

/**
 * The keep-out model `ko` with its floating buoys as circles: a copy whose `points` hold each circled buoy at its circle
 * (`r` the circle's radius), with `circleR` (a Map of key -> radius, for markPassRoute) and `circles` ({items: every buoy
 * with a charted depth - {e, n, r, R, name, role, waived}, noDepth: every floating buoy without one - {e, n, name}}).
 * Cached per model and pass distance (G).
 */
export function circleKo(ko, buf, standoffM) {
  if (!ko) return ko;
  const D = MARK_PASS_M(buf, standoffM), G = 2 * D;
  let byG = CACHE.get(ko);
  if (!byG) { byG = new Map(); CACHE.set(ko, byG); }
  if (byG.has(G)) return byG.get(G);
  const items = new Map(), noDepth = new Map();
  const take = (q, name, role, r, side) => {
    const k = circleKey(q);
    if (!Number.isFinite(q.depthM)) { if (!noDepth.has(k)) noDepth.set(k, { e: q.e, n: q.n, name }); else if (name && !noDepth.get(k).name) noDepth.get(k).name = name; return; }
    let it = items.get(k);
    if (!it) { it = { e: q.e, n: q.n, depthM: q.depthM, r: 0, role: null, name: null, side: 0 }; items.set(k, it); }
    if (r != null) it.r = Math.max(it.r, r);
    if (role && !it.role) it.role = role;
    if (name && !it.name) it.name = name;
    if (side && !it.side) it.side = side;                    // (a lateral mark's hand: < 0 port, > 0 starboard)
  };
  // The buoys IN PLAY: each that is a keep-out point (the hazard toggle on), and each lateral or safe-water buoy, which the
  // marks stage passes whether or not it is one. (An isolated-danger buoy with hazards off is nothing she is held off.)
  const ptKeys = new Set();
  for (const p of ko.points || []) {
    ptKeys.add(circleKey(p));
    if (Number.isFinite(p.depthM)) take(p, null, p.role || null, p.r || 0);
  }
  for (const m of ko.marks || []) {
    if (m.fixed) continue;
    const nm = markName(m);
    take(m, nm === "another mark" ? null : nm, "lateral", null, m.side || 0);
  }
  for (const a of ko.aids || []) if (a.floating && (a.role === "safe-water" || ptKeys.has(circleKey(a)))) take(a, a.name || null, a.role, null);
  for (const k of [...noDepth.keys()]) if (items.has(k)) noDepth.delete(k);
  const list = [...items.values()];
  for (const it of list) { it.R = Math.max(it.r, watchRadiusM(it)); it.waived = false; }
  const circled = list.filter((it) => it.R > it.r);
  if (!circled.length) {
    const out = { ...ko, circles: { items: list, noDepth: [...noDepth.values()], G } };
    byG.set(G, out);
    return out;
  }
  // ⚠ THE WAIVER (above): a gate, then a buoy and what is not a buoy.
  const swing = (it) => it.role === "mooring";
  const lateral = (it) => !!it.side || it.role === "lateral" || it.role === "junction";
  for (let i = 0; i < circled.length; i++) {
    for (let j = i + 1; j < circled.length; j++) {
      const a = circled[i], b = circled[j];
      if (!(a.side * b.side < 0)) continue;                  // (a gate: one of each hand)
      const d = Math.hypot(a.e - b.e, a.n - b.n);
      if (d - a.R - b.R < G && G <= d - a.r - b.r) {
        if (!swing(a)) a.waived = "another buoy";
        if (!swing(b)) b.waived = "another buoy";
      }
    }
  }
  const keys = new Set(circled.map(circleKey));
  const kf = { polys: ko.polys || [], lines: ko.lines || [], points: (ko.points || []).filter((p) => !keys.has(circleKey(p))) };
  for (const it of circled) {
    if (it.waived || swing(it)) continue;
    const reach = it.R + G, t = [];
    for (let k = 0; k < RAYS; k++) {
      const a = 2 * Math.PI * k / RAYS;
      t.push(firstHit(it, Math.sin(a), Math.cos(a), kf, reach));
    }
    // (a LATERAL buoy: every passage past it its point left open - each local least of the rays, and each keep-out
    //  point within reach, which the rays can pass between: a beacon across a gate - and its circle closes none)
    if (lateral(it)) {
      const pass = [];
      for (let k = 0; k < RAYS; k++) {
        const a = t[(k + RAYS - 1) % RAYS], b = t[k], c = t[(k + 1) % RAYS];
        if (Number.isFinite(b) && b <= a && b <= c) pass.push(b);
      }
      for (const p of kf.points) {
        const L = Math.hypot(p.e - it.e, p.n - it.n) - (p.r || 0);
        if (L <= reach) pass.push(L);
      }
      if (pass.some((L) => L - it.R < G && G <= L - it.r)) it.waived = "the shore or a danger";
      continue;
    }
    // (open water on one side: the longest run of rays that find nothing, round the circle)
    let run = 0, open = 0;
    for (let k = 0; k < 2 * RAYS; k++) { if (t[k % RAYS] === Infinity) open = Math.max(open, ++run); else run = 0; }
    if (Math.min(open, RAYS) > RAYS / 2) continue;
    // (the widest passage past it: the greatest of the rays' local leasts)
    let far = -Infinity;
    for (let k = 0; k < RAYS; k++) {
      const a = t[(k + RAYS - 1) % RAYS], b = t[k], c = t[(k + 1) % RAYS];
      if (Number.isFinite(b) && b <= a && b <= c) far = Math.max(far, b);
    }
    if (far - it.R < G && G <= far - it.r) it.waived = "the shore or a danger";
  }
  const circleR = new Map();
  for (const it of circled) if (!it.waived) circleR.set(circleKey(it), it.R);
  const points = (ko.points || []).map((p) => {
    const R = circleR.get(circleKey(p));
    return R > (p.r || 0) ? { ...p, r: R, circle: true, orig: p } : p;
  });
  const out = { ...ko, points, circleR, circles: { items: list, noDepth: [...noDepth.values()], G } };
  byG.set(G, out);
  return out;
}

/**
 * `koC` (circleKo's) with every circle her start or her end - `ends`, EN - lies within reach of a point again: within its
 * radius and a gap (G), or CIRCLE_NEAR_M, whichever is the more (the waiver, above: "her start or end"). A copy, or
 * `koC` itself where no circle is so near. (Not cached: a plan's own ends.)
 */
export function circleEnds(koC, ends) {
  const C = koC && koC.circles;
  if (!C || !koC.circleR || !koC.circleR.size || !ends || !ends.length) return koC;
  const near = (it) => ends.some((q) => q && Math.hypot(q.e - it.e, q.n - it.n) <= Math.max(CIRCLE_NEAR_M, it.R + C.G));
  const offK = new Set(C.items.filter((it) => !it.waived && koC.circleR.has(circleKey(it)) && near(it)).map(circleKey));
  if (!offK.size) return koC;
  const circleR = new Map([...koC.circleR].filter(([k]) => !offK.has(k)));
  const items = C.items.map((it) => (offK.has(circleKey(it)) ? { ...it, waived: "her start or end" } : it));
  const points = (koC.points || []).map((p) => (p.circle && p.orig && offK.has(circleKey(p)) ? p.orig : p));
  return { ...koC, points, circleR, circles: { ...C, items } };
}

/**
 * What a plan says of the watch circles: {nearM, kept (the circled buoys within CIRCLE_NEAR_M of the routes she was
 * planned on with circles, that those routes pass outside of), inside (... that they pass inside of: held off by nothing
 * - with the hazards off, a buoy no stage governs is no keep-out at all), waived ([{name, m, why}] the buoys there passed
 * as points, nearest first), noDepth (the floating buoys there with no charted depth), closed (the legs planned with
 * every buoy a point: no way outside the circles was found)}, or null with nothing to say. `routes`: each a [lat, lon]
 * polyline planned on the circled model `koC`, AS IT SHIPS; `near`: each polyline planned on the plain model (the closed
 * legs), for the buoys without a depth; `closed`: how many legs.
 *   (KEPT IS MEASURED, NOT ASSUMED - the review, 2026-12-03: "passed outside their watch circle" was said of six reds
 * passed 15 m off inside circles of 20 m, with the hazards off.)
 */
export function circlesSaid(routes, near, frame, koC, closed = 0, side = 0) {
  const C = koC && koC.circles;
  if (!C || !frame) return closed ? { nearM: CIRCLE_NEAR_M, kept: 0, inside: 0, waived: [], noDepth: 0, closed, side } : null;
  const polys = (routes || []).filter((r) => r && r.length > 1).map((r) => r.map((p) => frame.toEN(p)));
  const all = polys.concat((near || []).filter((r) => r && r.length > 1).map((r) => r.map((p) => frame.toEN(p))));
  const dist = (q, P) => {
    let d = Infinity;
    for (const E of P) {
      for (let i = 1; i < E.length; i++) {
        const a = E[i - 1], b = E[i], dx = b.e - a.e, dy = b.n - a.n, l2 = dx * dx + dy * dy;
        const t = l2 > 0 ? Math.max(0, Math.min(1, ((q.e - a.e) * dx + (q.n - a.n) * dy) / l2)) : 0;
        d = Math.min(d, Math.hypot(q.e - a.e - t * dx, q.n - a.n - t * dy));
      }
    }
    return d;
  };
  let kept = 0, inside = 0;
  const waived = [];
  for (const it of C.items) {
    if (!(it.R > it.r)) continue;
    const m = dist(it, polys);
    if (!(m <= CIRCLE_NEAR_M)) continue;
    if (it.waived) waived.push({ name: it.name || (it.role === "lateral" ? "a lateral buoy" : "a buoy"), m, why: it.waived });
    else if (m >= it.R - 0.5) kept++;
    else inside++;
  }
  waived.sort((x, y) => x.m - y.m);
  // (the buoys with no charted depth are said where the chart gives a depth under any buoy in play: a world with no depth
  //  areas at all - a test's - has no circles anywhere, and the line would stand on every plan)
  const noDepth = C.items.length ? C.noDepth.filter((q) => dist(q, all) <= CIRCLE_NEAR_M).length : 0;
  return kept || inside || waived.length || noDepth || closed ? { nearM: CIRCLE_NEAR_M, kept, inside, waived, noDepth, closed, side } : null;
}

/**
 * BUOYS DRIFT IN THE SIMULATOR (2026-12-04, sim_buoys.py): the model's floating buoys as the simulator is given them
 * (POST /api/sim/buoys) - [{lat, lon, r, name}], each buoy once: every lateral buoy (not a beacon) and every floating aid,
 * at its charted position. `r` is the buoy's OWN watch circle (watchRadiusM's, without a mooring's line and craft: the
 * simulator moves the buoy, and models no craft lying to it), 0 where the chart gives no depth - it stays where it is
 * charted; `name` its mark's name or the chart's, or null. Built from `ko.marks` and `ko.aids`, which keepouts.js lists
 * whatever the hazard toggle says: the buoys are in the water whether or not she is held off them.
 */
export function simBuoyList(ko, frame) {
  if (!ko || !frame) return [];
  const by = new Map();
  const take = (q, name) => {
    const k = circleKey(q), r = watchRadiusM({ depthM: q.depthM }) || 0;
    const had = by.get(k);
    if (had) { if (!had.name && name) had.name = name; had.r = Math.max(had.r, Math.round(r * 10) / 10); return; }
    const g = frame.fromEN(q.e, q.n);
    by.set(k, { lat: +g.lat.toFixed(7), lon: +g.lon.toFixed(7), r: Math.round(r * 10) / 10, name: name || null });
  };
  for (const m of ko.marks || []) {
    if (m.fixed) continue;
    const nm = markName(m);
    take(m, nm === "another mark" ? null : nm);
  }
  for (const a of ko.aids || []) if (a.floating) take(a, a.name || null);
  return [...by.values()];
}
