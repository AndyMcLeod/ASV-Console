// static/js/sogorder.js - a speed ordered OVER THE GROUND, held by the shaft RPM.
//
// Andy, 2026-11-29: "The commanded speeds of ASV vessels are a simple simulation of their speed through water. For DriX
// in both configurations a shaft RPM is ordered to match a speed through water that compensates for environmental
// forcing of wind/wave/currents ... Generate an interface that allows the user to select speed over ground and allows
// the SRPM to change in order to achieve the ordered speed. This also works with BEN, but not the [small-class boat]. for [the small-class boat]
// stay with the existing paradigm for now."
//
// WHAT IT IS. On a hull whose file says `propulsion.speed_order: "sog"` (and gives its `propulsion.shaft`: the shaft RPM
// against her speed through the water), the OPERATOR'S speeds - the whole knots of the three selectors, a speed zone's,
// the No-wake speed - are what she is to make OVER THE GROUND. The vessel changes her shaft RPM to hold them: her speed
// through the water is the ground velocity ordered LESS the water's own (the stream, and the leeway the wind and the
// waves make), and the RPM is that speed read off her curve. It replaces, on those hulls, his rule of 2026-10-09
// ("commanded speed that environmental forcing will affect"), which every other hull keeps.
//
// THE CHAIN IS THE FUEL PLANNER'S (its engine: required SOG -> the speed through the water -> the RPM -> the fuel):
// THE CLOCK FOLLOWS THE ORDER AND THE FUEL FOLLOWS THE SHAFT - a leg takes its length over the speed ordered, and burns
// at the speed through the water it took to hold it. A stream on her nose costs fuel, not time.
//
// ⚠ THE CONSOLE'S OWN SPEEDS STAY THROUGH THE WATER ON EVERY HULL: the guard's LOW, an escape's HIGH, the hold's slowest
// that makes way. Everything that reasons about them reasons about a speed through the water.
//
// ⚠ WHAT SHE CANNOT HOLD, SHE SAYS (`state`): "top" - the stream on her nose wants more than her top speed: she runs at
// the top and makes LESS than ordered; "floor" - the stream astern wants less than the slowest she is run (her LOW):
// she runs at that and makes MORE. Only "holding" is the order made good.
//
// ⚠ SHE IS NEVER RUN SLOWER THAN HER LOW (the review of the first cut, 2026-11-29). The floor was her idle in gear, and
// nothing at all on a hull with no measured slow-down: BEN, told 2 kn with 2 kn astern, was taken to no way on,
// beam-on to her track; and on the DriX it sat under the guard's own slow-down, so with the stream astern "slowing" her
// to low sped her up. At her low and no slower she keeps the way she steers by, and a slow-down to low is never faster
// than the order it replaces.
//
// ⚠ THE SPEED IS ASKED OF THE COURSE, NEVER OF THE HEADING (the same review). Asked of the heading, the speed depended
// on the crab and the crab on the speed, a step apart - a loop that never settled once the crab passed 45 degrees.
//
// THE SAME ARITHMETIC AS asv_console.py (sog_hold_kn, shaft_rpm_for, sog_floor_kn): the simulator holds the order with
// it, and the page's guard, its fuel and its AIS clock predict her with it - tests/sog_order.py and tests/sog_order.js
// pin both to one table. Pure: no DOM, no page state, no imports.

/** Knots to meters per second (targets.js's figure, restated so this module reads alone). */
export const SOG_KN_MS = 0.514444;
/** The line-follower's crab stops at this sine - 64 degrees (asv_console.py SOG_CRAB_MAX_SIN and its tick's clamp;
 *  guard.js CRAB_MAX_SIN). Slower than the set across her over this, and she is carried off her line. */
export const SOG_CRAB_MAX_SIN = 0.9;

/**
 * THE SPEED THROUGH THE WATER THAT MAKES `orderKn` OVER THE GROUND DOWN `courseDeg`, in the drift she is set by (m/s
 * east and north - the stream and the leeway together): {kn, state, groundKn}. The Fuel planner's triangle - what she
 * makes through the water is the ground velocity wanted less the water's own,
 *     s = hypot(order - a, x),    a the drift along the course (+ with her), x the drift across it,
 * and the bow that goes with it is the follower's own crab (sin = x / s).
 * Held to what her file gives her. Her top: she makes LESS than ordered ("top"). The least she is run - `floorKn` (her
 * low), or what keeps the crab inside its stop (x / SOG_CRAB_MAX_SIN) - and she makes MORE ("floor"); that is also the
 * answer when the drift down her course is the order or more, which no speed with her bow forward of the beam takes
 * off. `groundKn` is what the speed returned makes down the course: the order while "holding".
 */
export function sogHoldKn(orderKn, courseDeg, driftE, driftN, floorKn, topKn){
  const cb = courseDeg * Math.PI / 180, dE = driftE || 0, dN = driftN || 0;
  const along = (dE * Math.sin(cb) + dN * Math.cos(cb)) / SOG_KN_MS;
  const cross = (dE * Math.cos(cb) - dN * Math.sin(cb)) / SOG_KN_MS;
  const fwd = orderKn - along;                             // what she must make through the water down the course
  const need = fwd > 0 ? Math.hypot(fwd, cross) : 0;
  const least = Math.max(floorKn, Math.abs(cross) / SOG_CRAB_MAX_SIN);
  if(need > topKn) return {kn: topKn, state: "top", groundKn: along + Math.sqrt(Math.max(0, topKn * topKn - cross * cross))};
  if(need < least){
    const kn = Math.min(least, topKn);
    return {kn, state: "floor", groundKn: along + Math.sqrt(Math.max(0, kn * kn - cross * cross))};
  }
  return {kn: need, state: "holding", groundKn: orderKn};
}

/**
 * A LEG ordered over the ground at `orderKn`, its unit vector `u` {e, n}, in the set `drift` {e, n} m/s: what it takes
 * and what it makes - {twKn, groundMs, state}. sogHoldKn down the leg's own course: covered at the order while the
 * shaft can hold it, else at what her top or her floor makes along it; never under `minMs`.
 */
export function sogLeg(orderKn, drift, u, floorKn, topKn, minMs){
  const d = drift || {e: 0, n: 0};
  const r = sogHoldKn(orderKn, Math.atan2(u.e, u.n) * 180 / Math.PI, d.e, d.n, floorKn, topKn);
  return {twKn: r.kn, groundMs: Math.max(minMs || 0, r.groundKn * SOG_KN_MS), state: r.state};
}

/**
 * The shaft RPM for `kn` through the water on the hull's own curve - `shaft.points`, [rpm, kn] pairs joined by straight
 * lines, the first stretch carried on down to her idle - never under her idle RPM nor over her last point's. Null
 * with no shaft.
 */
export function shaftRpmFor(kn, shaft){
  const pts = shaft && shaft.points, idle = shaft && +shaft.rpm_idle;
  if(!Array.isArray(pts) || pts.length < 2 || !(idle > 0)) return null;
  if(!Number.isFinite(kn) || kn <= 0) return idle;
  if(kn >= pts[pts.length - 1][1]) return pts[pts.length - 1][0];
  let seg = [pts[0], pts[1]];
  for(let i = 0; i + 1 < pts.length; i++){                 // the stretch `kn` falls on - the first, for one below them all
    seg = [pts[i], pts[i + 1]];
    if(kn <= pts[i + 1][1]) break;
  }
  const [[r0, k0], [r1, k1]] = seg;
  return Math.max(idle, r0 + (kn - k0) * (r1 - r0) / (k1 - k0));
}
