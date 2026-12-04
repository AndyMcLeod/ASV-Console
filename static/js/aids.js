// AIDS TO NAVIGATION BY ROLE (2026-12-03): phase 1 of "chart first, buoys by role".
//
// Andy: "A mid-channel marker (also called a safe water or fairway buoy) marks the center of a safe passage with
// navigable water all around it, whereas other buoys mark channel edges, hazards, rules, or tie-up spot. Most of your
// path planning is treating buoys as edge markers and you are mostly correct, but this should be considered." And:
// "buoys are dynamic in position but within a given watch circle they can be treated as position blobs rather than
// discrete fixed points" (phase 2: this file says which aids float; watchcircles.js draws their circles).
//
// WHAT WAS WRONG: the chart's safe-water, isolated-danger, cardinal, special-purpose and mooring points all arrived as
// one role, `hazard_point`, and the channel lanes read every one of them as the BANK - a wall the lane is laid off - so
// a safe-water buoy in a channel pushed her lane away from the very water it marks as safe. Here each aid is read for
// what it says (aidRole): a LATERAL mark is a channel's edge (and a JUNCTION mark - preferred channel - one whose hand
// depends on the branch); a SAFE-WATER mark is the middle of the passage, water all round it, kept close to port where
// a channel is about it (routing.js markPassRoute) and never a wall (markNotWall); an ISOLATED-DANGER or CARDINAL mark
// stands by a danger and stays the bank it was; a SPECIAL-PURPOSE mark carries a rule the planner does not read, so it
// is named on the Intent card (specialNear); a MOORING buoy is a tie-up spot (its swing circle: watchcircles.js, with
// the watch circles, from the charted depth at the buoy).
//
// FLOATING OR FIXED: a buoy (Buoy_*, a light float, a mooring buoy) floats on a chain and moves within its watch circle;
// a beacon (Beacon_*) stands on the rock or the shore it marks and does not.

/** The roles, as `role` reads on a keep-out point and an aid of ko.aids (a lateral mark, in ko.marks, keeps its own
 *  `junction` flag). */
export const AID_ROLES = Object.freeze(["lateral", "junction", "safe-water", "isolated-danger", "cardinal", "special",
                                        "mooring", "light-float"]);

const CLS_ROLE = Object.freeze({
  Buoy_Safe_Water_point: "safe-water", Beacon_Safe_Water_point: "safe-water",
  Buoy_Isolated_Danger_point: "isolated-danger", Beacon_Isolated_Danger_point: "isolated-danger",
  Buoy_Cardinal_point: "cardinal", Beacon_Cardinal_point: "cardinal",
  Buoy_Special_Purpose_General_point: "special", Beacon_Special_Purpose_General_point: "special",
  Light_Float_point: "light-float",
});

/** A mooring facility point is a MOORING BUOY where its CATMOR says so: 7 as a code, or "buoy" in its words (ENCDirect
 *  publishes some enumerations as codes and some as words - ais_keepout.js isBerth reads it the same two ways). */
function isMooringBuoy(f) {
  const c = f && f.props && f.props.CATMOR;
  if (c == null) return false;
  return String(c).split(/[,;]+/).some((x) => { const t = x.trim(); return /^\d+$/.test(t) ? +t === 7 : /buoy/i.test(t); });
}

/** What an aid to navigation says, from its chart class (and CATLAM / CATMOR): {role, floating}, or null for a feature
 *  that is no aid (a pile, a rock, a mooring dolphin). */
export function aidRole(f) {
  if (!f || !f.cls) return null;
  if (f.cls === "Buoy_Lateral_point" || f.cls === "Beacon_Lateral_point") {
    const cat = f.props && f.props.CATLAM;
    return { role: cat === 3 || cat === 4 ? "junction" : "lateral", floating: f.cls === "Buoy_Lateral_point" };
  }
  if (f.cls === "Mooring_Warping_Facility_point") return isMooringBuoy(f) ? { role: "mooring", floating: true } : null;
  const role = CLS_ROLE[f.cls];
  return role ? { role, floating: !f.cls.startsWith("Beacon_") } : null;
}

/** A MARK IS NOT A WALL (the lanes' INVARIANT 1): a lateral mark (kind 'a channel buoy') and a safe-water mark, which
 *  stands in the middle of the water it marks as safe, are never a bank a lane is laid off, nor a danger she is judged
 *  to pass too close. Each is still a keep-out: she does not hit it. */
export const markNotWall = (q) => !!q && (q.kind === "a channel buoy" || q.role === "safe-water");

/** How near her route a special-purpose mark is named on the Intent card, meters. A policy number: near enough that a
 *  rule it marks (a speed limit, a no-entry zone, a swim area) is likely to be hers; 2026-12-03. */
export const SPECIAL_NEAR_M = 200;

/** The special-purpose marks (ko.aids) within SPECIAL_NEAR_M of a route ([lat, lon] objects, her start first), nearest
 *  first: [{name, m}], `m` the nearest the route passes it. Their rules are not read: the operator is told to look. */
export function specialNear(routeLL, frame, aids, nearM = SPECIAL_NEAR_M) {
  const sp = (aids || []).filter((a) => a.role === "special");
  if (!sp.length || !routeLL || routeLL.length < 2 || !frame) return [];
  const E = routeLL.map((p) => frame.toEN(p));
  const out = [];
  for (const a of sp) {
    let d = Infinity;
    for (let i = 1; i < E.length; i++) {
      const p = E[i - 1], q = E[i], dx = q.e - p.e, dy = q.n - p.n, l2 = dx * dx + dy * dy;
      const t = l2 > 0 ? Math.max(0, Math.min(1, ((a.e - p.e) * dx + (a.n - p.n) * dy) / l2)) : 0;
      d = Math.min(d, Math.hypot(a.e - p.e - t * dx, a.n - p.n - t * dy));
    }
    if (d <= nearM) out.push({ name: a.name || "a special-purpose mark", m: d });
  }
  return out.sort((x, y) => x.m - y.m);
}
