// static/js/targets.js - what an AIS contact is DOING relative to us.
//
// Andy, 2026-09-02: *"Add and recalculate CPA/TCPA as needed especially after a
// maneuver. ... These data will be used for advanced features when we implement sensor
// fusion and advanced target analysis."*
//
// CPA is the closest the two vessels will come; TCPA is how long until that happens. They
// are the two numbers every collision judgment is built on, and the console had neither.
// The contact is projected on its present course and speed. So is our boat (`cpa`) -
// unless she is being steered along a route, when she is walked along it (`cpaAlong`,
// 2026-10-10: Andy, "the ASV path should be known through the whole mission barring
// avoidance maneuvers").
//
// ⚠ "RECALCULATE AFTER A MANEUVER" IS NOT A FEATURE HERE - IT IS THE CONSEQUENCE OF
// THESE BEING PURE FUNCTIONS OF THE PRESENT KINEMATICS. There is no stored CPA to go
// stale and no event to miss: `cpa()` reads the positions and velocities it is handed at
// the moment it is called, so the answer follows a maneuver by EITHER vessel the instant
// the next position report lands. The alternative - computing once and updating on a
// detected "maneuver" - needs a maneuver detector, and a missed detection there is a
// stale CPA that reads as authoritative. This way the number cannot be older than the
// data it came from.
//
// ⚠ AND CPA IS A PREDICTION, NOT A MEASUREMENT. It assumes both vessels hold course and
// speed; it says nothing about what a ship under a pilot's hand is about to do. It is an
// input to a watch, never a substitute for one. The console reports it and does not steer
// on it - the RC transmitter is master, and nothing in this file commands anything.

import { planeFrame } from "./geodesy.js";

/** Knots to meters per second. */
export const KN_TO_MS = 0.514444;

/**
 * How slowly the two can be closing before a CPA is meaningless.
 *
 * Below this the relative velocity is dominated by report noise rather than by motion:
 * TCPA = -(R·V)/|V|² divides by |V|², so a near-zero relative speed produces enormous
 * times from millimeters of jitter. Two vessels drifting together at under this are not
 * "converging in four hours", they are sitting there, and the honest answer is to say so.
 */
export const MIN_REL_SPEED_MS = 0.05;      // ~0.1 kn

/**
 * Course-and-speed vector in meters per second, east/north.
 *
 * Course over GROUND, not heading: CPA is about where the hull is going, and a vessel
 * crabbing in a cross-set has a heading that points somewhere it is not traveling. Where
 * COG is absent the contact is not reporting a track and there is nothing to project -
 * that is a null, not a zero, because a zero would assert the vessel is stopped.
 */
export function velocityEN(sog, cog) {
  if (sog == null || cog == null) return null;
  const v = sog * KN_TO_MS, a = cog * Math.PI / 180;
  return { e: v * Math.sin(a), n: v * Math.cos(a) };
}

/**
 * Closest point of approach between `own` and `target`.
 *
 * Both are {lat, lon, sog, cog}. Returns null when either lacks a track. Otherwise:
 *
 *   { rangeM, bearingDeg, cpaM, tcpaS, closing, relSpeedMs }
 *
 * `tcpaS` is NEGATIVE when the closest approach is in the PAST - the vessels are already
 * opening - and `closing` says which case you are in. Reporting a past CPA as though it
 * were ahead is the one wrong answer that looks like a working alarm, so the sign is
 * carried rather than clamped.
 *
 * Computed in a LOCAL TANGENT PLANE anchored at own vessel (the estate's rule - chaining
 * "exact" geodesic steps fans out, a plane does not). Over the few miles a CPA matters
 * across, the plane is the right model and the geodesy is noise beside the AIS position
 * error.
 */
export function cpa(own, target) {
  if (!own || !target) return null;
  const vo = velocityEN(own.sog, own.cog), vt = velocityEN(target.sog, target.cog);
  if (!vo || !vt) return null;
  const frame = planeFrame({ lat: own.lat, lon: own.lon });
  const O = frame.toEN(own), T = frame.toEN(target);
  const R = { e: T.e - O.e, n: T.n - O.n };            // own -> target
  const V = { e: vt.e - vo.e, n: vt.n - vo.n };        // target's motion relative to us
  const rangeM = Math.hypot(R.e, R.n);
  const bearingDeg = (Math.atan2(R.e, R.n) * 180 / Math.PI + 360) % 360;
  const relSpeedMs = Math.hypot(V.e, V.n);
  if (relSpeedMs < MIN_REL_SPEED_MS) {
    // Holding station on each other. The range is the CPA, now and indefinitely; there
    // is no TIME at which it happens, and inventing one would be a fiction.
    return { rangeM, bearingDeg, cpaM: rangeM, tcpaS: null, closing: false, relSpeedMs };
  }
  const tcpaS = -(R.e * V.e + R.n * V.n) / (relSpeedMs * relSpeedMs);
  const cpaM = Math.hypot(R.e + V.e * tcpaS, R.n + V.n * tcpaS);
  return { rangeM, bearingDeg, cpaM, tcpaS, closing: tcpaS > 0, relSpeedMs };
}

/**
 * HER ROUTE AHEAD AS A CLOCK, for `cpaAlong` (Andy, 2026-10-10: "CPA/TCPA should be computed from current range on
 * the ASV planned route, projecting both vessels' speed and course. These values will change as AIS or other source of
 * contact information updates. But the ASV path should be known through the whole mission barring avoidance
 * maneuvers").
 *
 * `pts`: [{lat, lon}] - her position NOW first, then every waypoint still ahead of her; `legMs[k]`: her speed over the
 * ground from pts[k] to pts[k+1], m/s (the page's: the plan's speed for that leg and the set along it). Returns
 * {frame, pts: [{e, n, t}]} in a plane anchored at her, `t` seconds from now - or null when there is no route to
 * walk, or a leg with no speed to walk it at (the straight projection then stands in).
 */
/**
 * HER SPEED OVER THE GROUND ALONG A LEG, m/s, flown at `twMs` through the water in a set `drift` {e, n} m/s, the leg's
 * unit vector `u` {e, n}: she crabs to hold the line, so the cross-set costs along-track speed and the along-set adds to
 * it - never below `minMs`. ONE answer for the CPA's route clock and the mission's fuel (static/js/fuel.js), so the
 * two cannot disagree about how long a leg takes.
 */
export function legGroundMs(twMs, drift, u, minMs) {
  const d = drift || { e: 0, n: 0 };
  const along = d.e * u.e + d.n * u.n, across = d.e * u.n - d.n * u.e;
  return Math.max(minMs, Math.sqrt(Math.max(0, twMs * twMs - across * across)) + along);
}

export function routeTrack(pts, legMs) {
  if (!pts || pts.length < 2 || !legMs || legMs.length < pts.length - 1) return null;
  const frame = planeFrame({ lat: pts[0].lat, lon: pts[0].lon });
  const o = frame.toEN(pts[0]), out = [{ e: o.e, n: o.n, t: 0 }];
  for (let k = 1; k < pts.length; k++) {
    if (!(legMs[k - 1] > 0)) return null;
    const p = frame.toEN(pts[k]), q = out[out.length - 1], d = Math.hypot(p.e - q.e, p.n - q.n);
    if (d > 1e-6) out.push({ e: p.e, n: p.n, t: q.t + d / legMs[k - 1] });
  }
  return out.length >= 2 ? { frame, pts: out } : null;
}

/**
 * CLOSEST POINT OF APPROACH WITH HER ON HER ROUTE: the contact runs on its present course and speed, as in `cpa`, and
 * she runs along `track` (routeTrack) - every turn of the plan, at every leg's own speed - and HOLDS at its last
 * waypoint after it. Returns what `cpa` returns, and `along: true`:
 *
 *   { rangeM, bearingDeg, cpaM, tcpaS, closing, relSpeedMs, along }
 *
 * ⚠ THE CLOSEST OVER THE WHOLE MISSION, NOT THE FIRST. A route can close on a contact, open, and close again a survey
 * line later; the CPA is the least of them and the TCPA is when. Between two waypoints both move in straight lines,
 * so each leg's least distance is the closed form `cpa` uses, clamped to the leg.
 *
 * ⚠ NO PAST. Her route behind her is not walked, so "opening" means the range only grows from now: `cpaM` is the range
 * now, `tcpaS` 0 and `closing` false. (The straight projection's negative TCPA - a closest approach already past - has
 * no counterpart here.)
 */
export function cpaAlong(track, target) {
  if (!track || !track.pts || track.pts.length < 2 || !target) return null;
  const vt = velocityEN(target.sog, target.cog);
  if (!vt) return null;
  const P = track.pts, T = track.frame.toEN(target);
  const R0 = { e: T.e - P[0].e, n: T.n - P[0].n };
  const rangeM = Math.hypot(R0.e, R0.n);
  const bearingDeg = (Math.atan2(R0.e, R0.n) * 180 / Math.PI + 360) % 360;
  let best = { d: rangeM, t: 0, rel: 0 };
  // (the target relative to her from `t0` on, while she moves at `vo`: R(t0 + u) = R + (vt - vo) u, for u in [0, dt])
  const leg = (a, vo, dt) => {
    const R = { e: T.e + vt.e * a.t - a.e, n: T.n + vt.n * a.t - a.n }, V = { e: vt.e - vo.e, n: vt.n - vo.n };
    const v2 = V.e * V.e + V.n * V.n;
    const u = v2 > 1e-12 ? Math.max(0, Math.min(dt, -(R.e * V.e + R.n * V.n) / v2)) : 0;
    const d = Math.hypot(R.e + V.e * u, R.n + V.n * u);
    if (d < best.d - 1e-9) best = { d, t: a.t + u, rel: Math.sqrt(v2) };
  };
  for (let k = 0; k < P.length - 1; k++) {
    const a = P[k], b = P[k + 1], dt = b.t - a.t;
    if (dt > 0) leg(a, { e: (b.e - a.e) / dt, n: (b.n - a.n) / dt }, dt);
  }
  leg(P[P.length - 1], { e: 0, n: 0 }, Infinity);       // holding at her last waypoint
  return { rangeM, bearingDeg, cpaM: best.d, tcpaS: best.t, closing: best.t > 0, relSpeedMs: best.rel, along: true };
}

/**
 * The hull's on-chart footprint in meters, from whatever AIS gave us.
 *
 * AIS dimensions are referenced to the GNSS ANTENNA, not to the hull: A forward to the
 * bow, B aft to the stern, C to port, D to starboard. So the antenna - which is where the
 * reported lat/lon IS - sits at (C, A) within an (C+D) x (A+B) box, and on a 300 m ship
 * with the bridge aft that offset is most of the hull. Drawing the box centered on the
 * position would put a container ship's bow 100 m from where it really is.
 *
 * Returns null when nothing was broadcast, so the caller can fall back to a fixed glyph
 * rather than draw a vessel one meter long.
 */
export function hullBox(v) {
  const d = v && v.dim;
  const len = v && v.length, beam = v && v.beam;
  if (!len && !beam) return null;
  // A partial report still sizes the icon: a known length with an unknown beam is drawn
  // at a plausible 1:6 ratio rather than discarded, and vice versa.
  const L = len || (beam ? beam * 6 : 0);
  const B = beam || (len ? len / 6 : 0);
  if (!(L > 0 && B > 0)) return null;
  // Where the reported position sits inside that box. Without the parts, assume the
  // antenna is amidships - which is what a centered glyph has always silently assumed.
  const fwd = d && d.a ? d.a : L / 2;          // antenna -> bow
  const port = d && d.c ? d.c : B / 2;         // antenna -> port side
  return { lengthM: L, beamM: B, toBowM: fwd, toSternM: L - fwd,
           toPortM: port, toStbdM: B - port, exact: !!(len && beam) };
}
