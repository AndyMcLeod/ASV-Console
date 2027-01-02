// LOCAL TRACKS (2026-12-03): the way a passage takes past one particular feature, in one direction, where the general
// rules cannot see the channel's shape.
//
// Andy, after his RTH down the Piscataqua from Adams Point: "the ASV cleaved VERY close to Henderson Point on the left
// side of the channel ALMOST to the shoreline. It should have arced through the turn on the right side as it does
// throughout the rest of the mission." And: "It may be that every harbor/channel/river/etc will require a specific
// non-standard awareness of a particular feature so that the general behavior we seek is followed."
//
// WHY NO LANE COULD (replayed on his chart, 2026-12-03): the bend at Henderson Point is so sharp that the straight line
// from green 11 to green 9 - the reach's own starboard edge, to a lane built from the marks - runs along Henderson
// Point's shore, and red 10 stands on the point itself. So the marks' pass ran from green 11 straight at the point (her
// search's own route stood 34 m off its shore; that pass, 9 m), and the buoyed reach's lane, laid right of the reach's
// middle (two thirds of the way from red 10 to green 9), still rode the inside of the bend. The water is the other way:
// the deep channel swings wide to the southwest. A track drawn on that water is what the rules cannot derive.
//
// A TRACK IS TAKEN ONLY WHERE IT IS HER WAY, AND ONLY CLEAR (localTrackPass): her planned route must pass within
// CATCH_M of the track's first point and, after it, of its last - so in the track's direction - and keep within
// CORRIDOR_M of the track between them (the same stretch of water, not another channel to the same place). The stretch
// between is replaced by the track; the route before and after it is not touched. The spliced route is taken only if
// every 2 m of the new stretch is clear of the keep-out model at the clearance the route was planned at, no join turns
// her more than MAX_TURN_DEG, it leaves no lateral mark on its wrong hand (nor an offshore mark inside its berth) that
// the route kept, and it lies inside the water the chart was read over. Otherwise the route stands as planned and the
// plan says the track was not taken, and why (trackWhy).
//   ⚠ AND EACH LEG OF THE NEW STRETCH IS ASKED WHOLE (2027-01-02, item 54 of the plan of 2027-01-01). A track is laid
// after the lane gate, so nothing asked its legs but the points 2 m apart, and between two of them a leg can pass a
// pile up to 0.17 m inside a 3 m buffer. Each leg is asked as the gate asks a leg (keepouts.js legClear), so a
// track that is taken adds no leg the gate would not pass.
import { blocked, flowLegClear, legClear } from "./keepouts.js";

export const LOCAL_TRACK = Object.freeze({
  CATCH_M: 60,        // her route passes within this of the track's first point, and (after it) of its last
  CORRIDOR_M: 300,    // ... and keeps within this of the track between them
  JOIN_M: 15,         // a route vertex nearer than this to the track's end is dropped: the join runs from the one before
  MAX_TURN_DEG: 45,   // no join (onto the track, off it) turns her more than this
  STEP_M: 2,          // the new stretch is asked of the keep-out model every STEP_M
});

/** The tracks, each in the direction she sails it: `pts` from where she joins it to where she leaves it.
 *  ⚠ A TRACK IS CHECKED AGAINST THE CHART EVERY TIME IT IS TAKEN (above), but it is drawn by hand: draw it in the deep
 *  water, right of the channel's middle for its direction, and replay a plan through it before it ships. */
export const LOCAL_TRACKS = Object.freeze([
  {
    // Piscataqua River, seaward past Henderson Point (Seavey Island): from just past green 11 ("South Beacon Shoal"),
    // through the outside of the bend, to just past green 9 ("Goat Island Ledge"), left 26 m to starboard. Red 10
    // (Henderson Point Light) is left 194 m to port. Drawn from his line of 2026-12-03 on the chart and checked on his
    // chart that day: every point 56 m or more from the keep-out model but for green 9, none inside the guard's 14.7 m
    // standoff, its sharpest turn 40 degrees. Upriver she keeps right on the Henderson Point side, as the lanes lay it,
    // and he was content with that way: no track.
    id: "henderson-point-seaward",
    name: "Henderson Point, seaward",
    said: "through the outside of the bend at Henderson Point, right of the channel's middle",
    pts: Object.freeze([
      { lat: 43.07775, lon: -70.74223 }, { lat: 43.07654, lon: -70.74100 }, { lat: 43.07576, lon: -70.74036 },
      { lat: 43.07498, lon: -70.73982 }, { lat: 43.07380, lon: -70.73896 }, { lat: 43.07310, lon: -70.73800 },
      { lat: 43.07300, lon: -70.73629 }, { lat: 43.07325, lon: -70.73480 }, { lat: 43.07345, lon: -70.73270 },
    ]),
  },
]);

const cumOf = (E) => { const c = [0]; for (let i = 1; i < E.length; i++) c.push(c[i - 1] + Math.hypot(E[i].e - E[i - 1].e, E[i].n - E[i - 1].n)); return c; };
const segFoot = (p, a, b) => {
  const dx = b.e - a.e, dy = b.n - a.n, l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((p.e - a.e) * dx + (p.n - a.n) * dy) / l2)) : 0;
  return { t, d: Math.hypot(p.e - a.e - t * dx, p.n - a.n - t * dy), len: Math.sqrt(l2) };
};
const distPoly = (p, P) => { let d = Infinity; for (let i = 1; i < P.length; i++) d = Math.min(d, segFoot(p, P[i - 1], P[i]).d); return d; };
/** Where along route `E` (cumulative `c`) it passes nearest `p`, beyond `minS`: {s, d}, or null beyond CATCH_M. */
function nearestAlong(E, c, p, minS) {
  let best = null;
  for (let i = 1; i < E.length; i++) {
    const f = segFoot(p, E[i - 1], E[i]), s = c[i - 1] + f.t * f.len;
    if (s <= minS) continue;
    if (!best || f.d < best.d) best = { s, d: f.d };
  }
  return best && best.d <= LOCAL_TRACK.CATCH_M ? best : null;
}
const heading = (a, b) => Math.atan2(b.e - a.e, b.n - a.n);
const turnDeg = (a, b, c) => Math.abs(((heading(b, c) - heading(a, b)) * 180 / Math.PI + 540) % 360 - 180);

/** One track against one route. null where it is not her way; {why} where it is and is not taken; else {route}. */
function spliceTrack(routeLL, frame, ko, clr, tk, verdicts, beyond) {
  if (!tk || !tk.pts || tk.pts.length < 2) return null;
  const E = routeLL.map((p) => frame.toEN(p)), c = cumOf(E), T = tk.pts.map((p) => frame.toEN(p));
  const a = nearestAlong(E, c, T[0], -1);
  if (!a) return null;
  const b = nearestAlong(E, c, T[T.length - 1], a.s);
  if (!b) return null;
  for (let i = 0; i < E.length; i++) if (c[i] > a.s && c[i] < b.s && distPoly(E[i], T) > LOCAL_TRACK.CORRIDOR_M) return null;
  const J = LOCAL_TRACK.JOIN_M;
  const before = [], after = [];
  for (let i = 0; i < E.length; i++) {
    if (c[i] < a.s && (i === 0 || Math.hypot(E[i].e - T[0].e, E[i].n - T[0].n) >= J)) before.push(i);
    else if (c[i] > b.s && (i === E.length - 1 || Math.hypot(E[i].e - T[T.length - 1].e, E[i].n - T[T.length - 1].n) >= J)) after.push(i);
  }
  // (she starts or ends on it: not her way past the feature, and nothing before or after to join from)
  if (!before.length || !after.length || before[before.length - 1] !== before.length - 1) return null;
  const route = [...before.map((i) => routeLL[i]), ...tk.pts.map((p) => ({ lat: p.lat, lon: p.lon })), ...after.map((i) => routeLL[i])];
  // the joins: the turns onto the track and off it, each at the vertices either side of the join
  const NE = route.map((p) => frame.toEN(p)), j0 = before.length, j1 = before.length + T.length - 1;
  for (const v of [j0 - 1, j0, j1, j1 + 1]) {
    if (v <= 0 || v >= NE.length - 1) continue;
    if (turnDeg(NE[v - 1], NE[v], NE[v + 1]) > LOCAL_TRACK.MAX_TURN_DEG) return { why: "turn" };
  }
  // every STEP_M of the new stretch, from the vertex she leaves her route at to the one she rejoins it at
  for (let v = j0; v <= j1 + 1; v++) {
    const p = NE[v - 1], q = NE[v], n = Math.max(1, Math.ceil(Math.hypot(q.e - p.e, q.n - p.n) / LOCAL_TRACK.STEP_M));
    for (let k = 0; k <= n; k++) if (blocked({ e: p.e + (q.e - p.e) * k / n, n: p.n + (q.n - p.n) * k / n }, ko, clr)) return { why: "blocked" };
    // (and, in a passage that holds a traffic lane's flow, each leg of it with the flow - keepouts.js flowLegClear; the
    //  review, 2026-12-04: a track spliced in was asked its keep-outs alone)
    if (ko && ko.flow && !flowLegClear(p, q, ko.flow)) return { why: "lane" };
    // (... and the leg whole, as the lane gate asks a leg: see the note at the top. After the flow, which it asks too:
    //  a leg against a lane's flow is refused for the lane, as it was)
    if (!legClear(route[v - 1], route[v], frame, ko, clr)) return { why: "blocked" };
  }
  if (verdicts) {
    const was = verdicts(routeLL), now = verdicts(route);
    for (let i = 0; i < Math.min(was.length, now.length); i++) {
      if (was[i].proper && !now[i].proper) return { why: "mark" };
      if (!was[i].inside && now[i].inside) return { why: "berth" };
    }
  }
  if (beyond && beyond(route) && !beyond(routeLL)) return { why: "unread" };
  return { route };
}

/** Every track `tracks` (LOCAL_TRACKS by default) that is her way, spliced into `routeLL` ([lat, lon] objects, her
 *  start first) - `clr` the clearance the route was planned at, `verdicts(route)` the marks' verdicts on a route (routing.js
 *  markVerdicts, the route's own marks), `beyond(route)` true where a route runs past the water the chart was read over.
 *  Returns {route, taken: [{id, name, said}], refused: [{id, name, why}]}. */
export function localTrackPass(routeLL, frame, ko, clr, tracks = LOCAL_TRACKS, verdicts = null, beyond = null) {
  const out = { route: routeLL, taken: [], refused: [] };
  if (!routeLL || routeLL.length < 2) return out;
  let R = routeLL;
  for (const tk of tracks || []) {
    const got = spliceTrack(R, frame, ko, clr, tk, verdicts, beyond);
    if (!got) continue;
    if (got.why) { out.refused.push({ id: tk.id, name: tk.name, why: got.why }); continue; }
    R = got.route;
    out.taken.push({ id: tk.id, name: tk.name, said: tk.said || "" });
  }
  out.route = R;
  return out;
}

const TRACK_NOT = {
  turn: "joining it would turn her more than " + LOCAL_TRACK.MAX_TURN_DEG + " degrees",
  blocked: "it is not clear of the chart's keep-outs at the clearance this route was planned at",
  mark: "it would leave a lateral mark on its wrong hand",
  berth: "it would pass an offshore mark inside its berth",
  unread: "it runs over water the chart was not read over",
  lane: "it would run in a traffic lane against its flow",
};
/** The Intent card's lines for a plan's local tracks (plan.tracks): one taken is the lane's, one not taken a warning -
 *  she sails the route as planned there, which is the way the track was drawn to replace. */
export function trackWhy(tr) {
  const out = [];
  for (const t of (tr && tr.taken) || []) out.push({ t: "lane", s: "local track (" + t.name + "): " + (t.said || "taken") });
  for (const r of (tr && tr.refused) || [])
    out.push({ t: "warn", s: "local track (" + r.name + ") NOT taken - " + (TRACK_NOT[r.why] || r.why) + "; she sails the route as planned there" });
  return out;
}
