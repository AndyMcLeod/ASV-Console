// tests/gate_endpoint.js - the lane gate's endpoint exemption is about the ENDPOINT.
//
// `gateLegClear` is the law over the Rule 9 lane: no route leaves the lane pipeline without
// passing the same `legClear` the obstacle search obeyed. It carries one deliberate
// exemption - a block within 2·buf of the route's own start or goal is tolerated, because a
// vessel moored inside the buffer must still be led out and an arrival can end at a dock.
//
// ⚠⚠ AND FOR ONE RELEASE THAT EXEMPTION ASKED THE WRONG QUESTION. It tested only whether the
// BLOCK was near an endpoint, which says nothing at all about whether that endpoint is
// anywhere it should not be. Measured at New Castle across 475 Go-To routes from one spawn:
//
//     legPath (the obstacle search) shipped a fouling leg in   0 of 475
//     ONE shipped route passed                            0.47 m from a charted pier
//     ... with the operator's buffer set to                   3 m
//
// The chain was `narrowChannelLane` moving it 3.45 → 2.63 m, `smoothTrack` taking it to
// 0.47 m (it tests whether the moved VERTEX is blocked and never the legs to and from it),
// and then this gate waving it through because the block sat 5.8 m from the goal against a
// 6 m radius. NEITHER ENDPOINT WAS IN THE BUFFER: the destination had 3.45 m of clear water
// round it. Re-measured after the fix, that route ships at 3.45 m - `legPath`'s own figure -
// with the lane intact and one splice.
//
//   node tests/gate_endpoint.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//
// ⚠ THE MOORED-BOAT HALF IS TESTED IN tests/buoy_lane.js 18, and it must stay green: those
// endpoints ARE inside the buffer, which is the whole reason they need leading out of. This
// suite is the other half - the one nothing asked about.
//
// ⚠⚠ AND THE EXEMPTION COVERS THE BLOCKED WATER SHE IS LED OUT OF, NOT THE LEG THAT LEADS HER
// (2026-10-04, 7-11). It was "the FIRST block along the leg is near the blocked endpoint", and
// from a berth inside the buffer the first block along ANY leg out of it is the berth itself:
// the whole leg was waved through, and a review found the chart's lane bending the first leg
// out of a berth past a pile 1.7 m off with a 3 m buffer - and through a 6 x 6 m dolphin. The
// exempt water is now the blocked run contiguous with the endpoint, never nearer what blocks
// it than the endpoint is (less buf/4).
//
// PROVEN BY MUTATION - mutations RUN against a sidecar copy of routing.js:
//   the exemption drops the endpoint test again (the reported 0.47 m)  -> 2
//   the exemption is dropped entirely (a moored boat is re-routed)     -> 3, 8
//   startIn / goalIn are computed at 2·buf instead of the buffer       -> 2
//   legCrosses dropped from clearButEnds / the gate's exemption       -> 13
//   smoothTrack tests the moved vertex alone again                   -> 14
//   the snap takes a free cell across the line again                 -> 16
//   clearButEnds / the gate's exemption each alone                   -> 17 / 18
//   the smoothing pass tests the vertex alone again                  -> 19
//   legClear asked at the buffer, not hypot(buf, h/2)                 -> 20
//   the string-pull trusts the raster alone again / round dilation  -> 21, 22
//   the gate stops re-checking altogether                              -> 1, 2, 7, 8b
//   the leading run is not asked for (the whole leg from a berth)      -> 7
//   the run is capped at 2·buf from the berth                          -> 8
//   the run may close on what blocks it (no "never nearer")            -> 8b
//   a patch is taken whatever its length (round the land)             -> 9
//   legPath ships a snapped endpoint's leg unasked (through a spit)   -> 10
//   the standoff's re-gate asks "never nearer" of the margin, not the floor -> 11, 12
//   the planner's re-gate (keepStandoff) gives the gate no floor (round the goal) -> 12
//   the raster's snap takes a CLEAR endpoint's cell with its leg unasked again (2026-11-29) -> 23
//   the plane's longitude taken at face value across the 180th meridian again (2026-11-29) -> 24
//   the snap or legPath's `ends` asks an endpoint inside the buffer at END_CLEAR_M alone again (2026-11-29) -> 25
//   snapClearLL steps by a buffer that is not finite again (it never returns) (2026-11-29)  -> 26
//   ... or guards the buffer and not the reach it derives (a finite buffer overflowing buf * 20) (2026-11-30) -> 26b
//   (2026-12-11, the review of 2026-11-29's 58 and 59; against sidecar copies of keepouts.js and routing.js:)
//   legClear's stretch not bisected, or bisected only to the old 0.1 m points            -> 25b, 25c
//   a piece's middle asked at hypot(r, a quarter of its length), or the stretch after the sample alone -> 25b, 25c
//   the gate's run asked at its samples again, with no floor                             -> 25d
//   the gate's run asked with no floor, or the run out of the start (into the goal) not asked -> 25d
//   a start touching the pier never led out by the gate                                  -> 4
//   (2027-01-02, a fallback that ships is asked and counted; against sidecar copies of routing.js and passage.js.
//    Run again the same day on the gate as item 54 of the plan of 2027-01-01 left it, where a gate given a floor asks
//    a run as the floor's own gate does and gateUnclear is one ask. Each is named by the check that holds it now:)
//   the ask lists nothing, or the leg before                                               -> 25e, 28
//   a fallback that ships is counted 0, or its clearance not said, or counted with no floor  -> 28e
//   the fallback not asked at the splice cap / for want of a patch / for a patch too long  -> 28e
//   gateUnclear does not look at a floor                                                    -> 28c
//   what is not kept never the floor, or the floor wherever a leg lacks the standoff        -> 28c
//   what is not kept always the floor; a leg that lacks the gate's own clearance not said   -> 28
//   the lane pipeline asks the route before its prune, or nothing, or hands nothing on     -> 28g
//   the standoff's re-gate likewise, or asks with no floor                                  -> 28f
//   a Go-To's plan hands on no count or no clearance; a route given up not inside the standoff -> 28m
//   a Go-To's plan says the standoff for its buffer                                         -> 28h
//   a plan's legs not counted; a leg whose route is given up not inside the standoff         -> 28n
//   a leg found at the buffer whose route is given up counted twice                         -> 28n
//   a plan's count its last leg's, or counted by their routes' legs                         -> 28o
//   a plan says the greatest clearance not kept, or its first such leg's, or its last's      -> 28o
//   every transit leg counted; a plan says the standoff for its buffer                      -> 28i
//   (2027-01-02, item 54: only what blocks the endpoint is let off. tests/berth_way_out.js holds that work, and its
//    foot lists the mutants. Four of them are caught here:)
//   the floor's list of legs is kept after a splice                                         -> 25e
//   the route with a local track in it is not asked again, or at the buffer, or with no floor -> 28p

function __crash(e) {
  console.log("  FAIL 0. the suite itself CRASHED before finishing - " +
              ((e && e.stack) ? e.stack.split("\n").slice(0, 3).join(" | ") : e));
  console.log("\n1 CHECK(S) FAILED (crashed before finishing)");
  process.exit(1);
}
process.on("uncaughtException", __crash);
process.on("unhandledRejection", __crash);

const { planeFrame } = require("../static/js/geodesy.js");
const { bbOf } = require("../static/js/geometry.js");
const { legClear, blocked } = require("../static/js/keepouts.js");
const { gateLegClear } = require("../static/js/routing.js");

let fails = 0, ran = 0;
function check(name, cond, detail) {
  ran++;
  let ok;
  try { ok = !!(typeof cond === "function" ? cond() : cond); }
  catch (e) { ok = false; detail = "THREW: " + e.message; }
  let d = detail;
  if (typeof d === "function") { try { d = d(); } catch (e) { d = "(detail threw: " + e.message + ")"; } }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (d ? "   [" + d + "]" : ""));
  if (!ok) fails++;
}

const REF = { lat: 43.0722, lon: -70.7110 };
const F = planeFrame(REF);
const LL = (e, n) => F.fromEN(e, n);
const BUF = 3;

// A pier lying east-west across the route's path, its faces at n = 40 and n = 46.
const ring = [{ e: -60, n: 40 }, { e: 60, n: 40 }, { e: 60, n: 46 }, { e: -60, n: 46 }];
const PIER = { polys: [{ ring, bb: bbOf(ring), kind: "a dock / pier" }],
               lines: [], points: [], marks: [], sys: [], chans: [] };

// A route that runs north straight THROUGH the pier. `fallback` is only reached when the
// patch fails, so it is the same route here.
const routeTo = (nGoal) => [LL(0, 0), LL(0, 20), LL(0, nGoal)];
const fouls = (r) => {
  let n = 0;
  for (let i = 1; i < r.length; i++) if (!legClear(r[i - 1], r[i], F, PIER, BUF)) n++;
  return n;
};

console.log("The lane gate's endpoint exemption is about the ENDPOINT:");

check("1. the baseline: a leg that crosses a pier is spliced, and the shipped route is clear",
      () => {
        const route = routeTo(120);                 // goal 74 m clear of the far face
        const g = gateLegClear(route, route, F, PIER, BUF);
        return fouls(route) > 0 && g.splices >= 1 && !g.abandoned && fouls(g.route) === 0;
      },
      () => { const route = routeTo(120); const g = gateLegClear(route, route, F, PIER, BUF);
              return "in " + fouls(route) + " foul leg(s) -> out " + fouls(g.route)
                     + ", " + g.splices + " splice(s)"; });

// ⚠ THE EXEMPTION READS `firstBlockAlong`, SO THE BLOCK HAS TO BE NEAR THE GOAL - which on
// a long approach it never is, because the FIRST block is near the leg's start. The real
// case had a short final leg grazing a pier just before arriving, and that is what this
// world is: a pile 2 m to starboard of a route running north, with the goal a few meters
// past it. The first version of these two checks used the head-on pier above, where the
// first block sits 11-14 m from the goal - so the exemption could not fire either way and
// neither check could tell the fix from the fault.
const PILE = { polys: [], lines: [],
               points: [{ e: 2, n: 100, r: 0, kind: "a pile" }],
               marks: [], sys: [], chans: [] };
const grazeTo = (nGoal) => [LL(0, 60), LL(0, 90), LL(0, nGoal)];
const foulsP = (r) => { let n = 0;
  for (let i = 1; i < r.length; i++) if (!legClear(r[i - 1], r[i], F, PILE, BUF)) n++;
  return n; };

check("2. ⚠ THE REPORTED FAULT: a goal in CLEAR WATER is not exempt, however near the block " +
      "happens to fall to it",
      () => {
        // goal 3.6 m from the pile - outside the 3 m buffer, so clear water - and the block
        // begins 5.2 m short of it, inside the exemption's 6 m radius. The old test waived
        // exactly this, and shipped a leg passing 2 m off the pile.
        const goal = LL(0, 103), route = grazeTo(103);
        const g = gateLegClear(route, route, F, PILE, BUF);
        return !blocked(F.toEN(goal), PILE, BUF)      // the goal really is in clear water
            && foulsP(route) > 0                       // ... and the route really did foul
            && foulsP(g.route) === 0;                  // ... and the gate patched it
      },
      () => { const route = grazeTo(103);
              const g = gateLegClear(route, route, F, PILE, BUF);
              return "in " + foulsP(route) + " foul leg(s) -> out " + foulsP(g.route)
                     + ", " + g.splices + " splice(s)"; });

check("3. ... but a goal INSIDE the buffer still is — an arrival can end at a dock, and " +
      "that leg must ship unchanged rather than detour round the berth",
      () => {
        const goal = LL(0, 101), route = grazeTo(101);   // 2.2 m from the pile: in the buffer
        const g = gateLegClear(route, route, F, PILE, BUF);
        return blocked(F.toEN(goal), PILE, BUF)
            && g.splices === 0 && g.route.length === route.length;
      },
      () => { const route = grazeTo(101);
              const g = gateLegClear(route, route, F, PILE, BUF);
              return g.splices + " splice(s), " + g.route.length + " of "
                     + route.length + " waypoints"; });

check("4. and the same holds at the START — a boat moored inside the buffer is led out, one " +
      "in clear water is not given a free pass",
      () => {
        // start INSIDE: from n = 44 (inside the pier itself) running north out of it.
        const inRoute = [LL(0, 44), LL(0, 60), LL(0, 120)];
        const gin = gateLegClear(inRoute, inRoute, F, PIER, BUF);
        // start CLEAR: from n = 120 running SOUTH through the pier to clear water beyond.
        const outRoute = [LL(0, 120), LL(0, 100), LL(0, 20)];
        const gout = gateLegClear(outRoute, outRoute, F, PIER, BUF);
        return blocked(F.toEN(inRoute[0]), PIER, BUF) && gin.splices === 0
            && !blocked(F.toEN(outRoute[0]), PIER, BUF) && fouls(gout.route) === 0;
      },
      () => { const inRoute = [LL(0, 44), LL(0, 60), LL(0, 120)];
              const outRoute = [LL(0, 120), LL(0, 100), LL(0, 20)];
              return "moored start " + gateLegClear(inRoute, inRoute, F, PIER, BUF).splices
                     + " splice(s); clear start "
                     + fouls(gateLegClear(outRoute, outRoute, F, PIER, BUF).route)
                     + " foul leg(s) out"; });

check("5. the endpoint question is asked at the BUFFER, not at the exemption's own radius — " +
      "a goal 4 m off a pier with a 3 m buffer is clear water, not a berth",
      () => {
        const src = require("fs").readFileSync(
          require("path").join(__dirname, "..", "static", "js", "routing.js"), "utf8");
        return /const startIn = blocked\(frame\.toEN\(start\), ko, buf\);/.test(src)
            && /const goalIn = blocked\(frame\.toEN\(goal\), ko, buf\);/.test(src);
      },
      "asking at 2·buf would call a 4 m clearance a berth and waive it all over again");

// A berth 2 m off the pier's north face (inside the 3 m buffer), led out north; a pile 1.5 m
// to starboard of that leg 27 m out.
const BERTH = { polys: PIER.polys, lines: [], points: [{ e: 1.5, n: 75, r: 0, kind: "a pile" }],
                marks: [], sys: [], chans: [] };
const offPile = (r) => {
  const p = { e: 1.5, n: 75 };
  let m = Infinity;
  for (let i = 1; i < r.length; i++) {
    const a = F.toEN(r[i - 1]), b = F.toEN(r[i]), dx = b.e - a.e, dy = b.n - a.n, l2 = dx * dx + dy * dy || 1;
    const u = Math.max(0, Math.min(1, ((p.e - a.e) * dx + (p.n - a.n) * dy) / l2));
    m = Math.min(m, Math.hypot(p.e - a.e - u * dx, p.n - a.n - u * dy));
  }
  return m;
};

check("7. ⚠ A LEG OUT OF A BERTH IS ASKED PAST THE BERTH: the blocked water she is led out of is " +
      "exempt, and a pile further along that leg is not - it is spliced round, at the buffer",
      () => {
        const route = [LL(0, 48), LL(0, 160)];
        const g = gateLegClear(route, route, F, BERTH, BUF);
        return blocked(F.toEN(route[0]), BERTH, BUF) && offPile(route) < BUF
            && g.splices >= 1 && !g.abandoned && offPile(g.route) >= BUF - 0.01;
      },
      () => { const route = [LL(0, 48), LL(0, 160)]; const g = gateLegClear(route, route, F, BERTH, BUF);
              return "the pile " + offPile(route).toFixed(2) + " m off the leg in -> " + offPile(g.route).toFixed(2)
                     + " m off the route out, " + g.splices + " splice(s)"; });

check("8. ... and that water is all of it she lies in, however far: led out ALONG the pier 2 m off its " +
      "face - no nearer than her berth - for 40 m, the route ships unspliced (capped at 2·buf from the " +
      "berth, a real Go-To leaving land's standoff at 51 m was spliced into a 110 degree turn)",
      () => {
        const route = [LL(-50, 48), LL(-10, 48), LL(30, 80), LL(30, 160)];
        const g = gateLegClear(route, route, F, PIER, BUF);
        return blocked(F.toEN(route[0]), PIER, BUF) && !legClear(route[0], route[1], F, PIER, BUF)
            && g.splices === 0 && g.route.length === route.length;
      },
      () => { const route = [LL(-50, 48), LL(-10, 48), LL(30, 80), LL(30, 160)];
              const g = gateLegClear(route, route, F, PIER, BUF);
              return g.splices + " splice(s), " + g.route.length + " of " + route.length + " waypoints"; });

check("8b. ... but not along it CLOSER IN: a leg from the berth (2.5 m off the face) that closes to 0.8 m " +
      "off it is spliced",
      () => {
        const route = [LL(-50, 48.5), LL(-10, 46.8), LL(30, 80), LL(30, 160)];
        const g = gateLegClear(route, route, F, PIER, BUF);
        return blocked(F.toEN(route[0]), PIER, BUF) && g.splices >= 1 && !g.abandoned;
      },
      () => { const route = [LL(-50, 48.5), LL(-10, 46.8), LL(30, 80), LL(30, 160)];
              const g = gateLegClear(route, route, F, PIER, BUF);
              return g.splices + " splice(s)" + (g.abandoned ? ", ABANDONED" : ""); });

// A wall 3 km long with a 10 m slot 100 m west of the lane: the search's own route goes through the slot (clear at the
// buffer), the lane's leg crosses the wall beside it, and the router's fine grid closes the slot - its patch goes round
// the wall's end, 3,084 m for a 520 m leg.
const SLOT = (() => {
  const rect = (e0, n0, e1, n1) => [{ e: e0, n: n0 }, { e: e1, n: n0 }, { e: e1, n: n1 }, { e: e0, n: n1 }];
  const rings = [rect(-1500, 500, -105, 510), rect(-95, 500, 1500, 510)];
  return { polys: rings.map((r) => ({ ring: r, bb: bbOf(r), kind: "land" })), lines: [], points: [], marks: [], sys: [], chans: [] };
})();
const lenOf = (r) => { let L = 0; for (let i = 1; i < r.length; i++) L += F.distTo(r[i - 1], r[i]); return L; };

check("9. ⚠ A PATCH IS BOUNDED BY THE WAY THE SEARCH ITSELF WENT: where the router's patch goes round the land, " +
      "the search's own way between the same points is spliced instead, and every leg is clear",
      () => {
        const search = [LL(-30, 0), LL(-100, 400), LL(-100, 620), LL(30, 1000)];
        const route = [LL(-30, 0), LL(0, 480), LL(30, 1000)];
        const g = gateLegClear(route, search, F, SLOT, BUF);
        let clear = true;
        for (let i = 1; i < g.route.length; i++) if (!legClear(g.route[i - 1], g.route[i], F, SLOT, BUF)) clear = false;
        return search.every((p, i) => !i || legClear(search[i - 1], p, F, SLOT, BUF)) && !g.abandoned
            && g.splices === 1 && clear && lenOf(g.route) < 1.5 * lenOf(search);
      },
      () => { const search = [LL(-30, 0), LL(-100, 400), LL(-100, 620), LL(30, 1000)];
              const g = gateLegClear([LL(-30, 0), LL(0, 480), LL(30, 1000)], search, F, SLOT, BUF);
              return "shipped " + lenOf(g.route).toFixed(0) + " m (the search's route " + lenOf(search).toFixed(0)
                     + " m), " + g.splices + " splice(s)" + (g.abandoned ? ", ABANDONED" : ""); });

// A goal 9.8 m south of a spit of land, in an inlet 30 m wide: at a 19.5 m margin every cell near it is blocked, and the
// router snapped the goal to the nearest free cell - north of the spit - and ran the last leg straight across it.
const { legPath } = require("../static/js/routing.js");
const SPIT = (() => {
  const rect = (e0, n0, e1, n1) => [{ e: e0, n: n0 }, { e: e1, n: n0 }, { e: e1, n: n1 }, { e: e0, n: n1 }];
  const rings = [rect(-400, 0, 400, 10), rect(-400, -400, -15, 0), rect(15, -400, 400, 0)];
  return { polys: rings.map((r) => ({ ring: r, bb: bbOf(r), kind: "land" })), lines: [], points: [], marks: [], sys: [], chans: [] };
})();
const throughLand = (A, leg) => {
  if (!leg) return 0;
  const full = [A, ...leg];
  let n = 0;
  for (let i = 1; i < full.length; i++) if (!legClear(full[i - 1], full[i], F, SPIT, 0.05)) n++;
  return n;
};

check("10. ⚠ A LEG INTO A GOAL INSIDE THE MARGIN RUNS THROUGH NO KEEP-OUT: behind a spit, the router's snapped goal is " +
      "refused at a 19.5 m margin, and found at the buffer",
      () => {
        const A = LL(600, 200), B = LL(0, -9.8);
        const at19 = legPath(A, B, F, SPIT, 19.5), at3 = legPath(A, B, F, SPIT, 3);
        return throughLand(A, at19) === 0 && at3 && throughLand(A, at3) === 0;
      },
      () => { const A = LL(600, 200), B = LL(0, -9.8);
              const at19 = legPath(A, B, F, SPIT, 19.5), at3 = legPath(A, B, F, SPIT, 3);
              return "at 19.5 m " + (at19 ? at19.length + " pts, " + throughLand(A, at19) + " leg(s) through land" : "refused")
                     + "; at the buffer " + (at3 ? at3.length + " pts, " + throughLand(A, at3) + " through land" : "refused"); });

// A start 10 m off a pier's face, inside a 19.5 m standoff; her first leg comes in to 5 m of the pier, then away.
const NEAR = [LL(0, 56), LL(40, 51), LL(80, 160)];   // the pier's north face at n = 46

check("11. ... and in the standoff's re-gate (a floor below its margin) the water she is led out of may come as near as " +
      "the buffer: that leg is not spliced; with no floor it is (no nearer than the start less a quarter of the margin)",
      () => {
        const withFloor = gateLegClear(NEAR, NEAR, F, PIER, 19.5, { floor: BUF }), bare = gateLegClear(NEAR, NEAR, F, PIER, 19.5);
        return blocked(F.toEN(NEAR[0]), PIER, 19.5) && legClear(NEAR[0], NEAR[1], F, PIER, BUF)
            && withFloor.splices === 0 && bare.splices >= 1;
      },
      () => { const withFloor = gateLegClear(NEAR, NEAR, F, PIER, 19.5, { floor: BUF }), bare = gateLegClear(NEAR, NEAR, F, PIER, 19.5);
              return "with the buffer as its floor " + withFloor.splices + " splice(s); with none " + bare.splices; });

// A Go-To in a set (a 19.5 m standoff) to a goal 19-20 m off an obstruction 20 m beyond it, from 1.5 km out: the
// search's way comes in past the obstruction, and the planner's re-gate at the standoff (keepStandoff) must take the
// goal's own water as it is - no nearer the obstruction than the buffer - not go round the goal to come at it from the
// far side. (With no floor given the gate, it went round: 90 degrees, 10 m past the goal; with the floor ignored, 73.)
{
  const { planNogoRoute } = require("../static/js/passage.js"), { nogo } = require("../static/js/state.js");
  const pt = (e, n, r) => ({ polys: [], lines: [], points: [{ e, n, r, kind: "an obstruction" }], marks: [], sys: [], chans: [] });
  const sharpNear = (t, near) => {
    let worst = 0;
    for (let i = 1; i < t.length - 1; i++) {
      const a = t[i - 1], b = t[i], c = t[i + 1];
      if (Math.hypot(b.e, b.n) > near) continue;
      let d = Math.abs(Math.atan2(c.e - b.e, c.n - b.n) - Math.atan2(b.e - a.e, b.n - a.n)) * 180 / Math.PI;
      if (d > 180) d = 360 - d;
      worst = Math.max(worst, d);
    }
    return worst;
  };
  const saved = { ready: nogo.ready, frame: nogo.frame, ko: nogo.ko, buffer: nogo.buffer };
  const res = [];
  try {
    for (const [o, s] of [[[20, 0, 1], [1500, 0]], [[20, 0, 1], [1500, 60]], [[22, 1.3, 2.9], [1500, 30]]]) {
      const ko = pt(o[0], o[1], o[2]);
      Object.assign(nogo, { ready: true, frame: F, ko, buffer: BUF });
      const A = LL(s[0], s[1]), r = planNogoRoute(A, LL(0, 0), { standoffM: 19.5, ko });
      const pts = r.route ? [A, ...r.route] : [];
      const t = pts.map((p) => F.toEN(p));
      res.push({ err: r.error, sharp: sharpNear(t, 60), past: Math.min(...t.map((p) => p.e)),
                 foul: pts.slice(1).filter((p, i) => !legClear(pts[i], p, F, ko, BUF)).length });
    }
  } finally { Object.assign(nogo, saved); }
  check("12. ⚠ A GOAL INSIDE THE STANDOFF, approached past what puts it there: the route comes straight in - no turn of 45 "
        + "degrees or more within 60 m of it, never past it to come at it from the far side - and no leg nearer anything "
        + "than the buffer",
        res.every((q) => !q.err && q.sharp < 45 && q.past > -1 && q.foul === 0),
        res.map((q) => q.err ? "REFUSED " + q.err : "sharpest " + q.sharp.toFixed(0) + " deg, least e " + q.past.toFixed(1)
                        + " m, " + q.foul + " leg(s) inside the buffer").join(" | "));
}

check("6. ⚠ AND THIS FILE IS ASV'S NOW — re-vendoring it from asv_core would delete the fix",
      () => {
        const src = require("fs").readFileSync(
          require("path").join(__dirname, "..", "static", "js", "routing.js"), "utf8");
        return /ASV OWNS THIS FILE NOW/.test(src) && /DO NOT RE-VENDOR IT/.test(src)
            && src.indexOf("ASV OWNS THIS FILE NOW") < src.indexOf("VENDORED FROM asv_core");
      },
      "the same note keepouts.js and core_turns.js already carry; a --check reporting DRIFT " +
      "over there is correct");

// ── A LEG ACROSS A CHARTED LINE (the 2026-10-16 review, finding 1) ───────────────────────────────────────────────────
// A pier drawn as a LINE (dock_line, shore_line) is zero-width: the raster stamps it one cell wide, so the free cell
// nearest a start 0.8 m off it could lie on its far side; the ends' exemption asked legClear at 0.05 m with a 2 m step,
// which cannot see a line between two samples; the gate's start exemption asked "no nearer than the start is", which a
// crossing never is; and smoothTrack tested the moved vertex, not the legs it made. Three starts in four shipped a
// route straight across the pier. Now legCrosses (keepouts.js), geometric, is asked at all four.
{
  const { channelLaneRoute, smoothTrack, routeAround } = require("../static/js/routing.js");
  const { legCrosses, legCrossesEN } = require("../static/js/keepouts.js");
  const FR = planeFrame({ lat: 43.07, lon: -70.71 });
  const LL = (e, n) => FR.fromEN(e, n);
  const crosses = (route, xe, n0, n1) => {
    const en = route.map((p) => FR.toEN(p));
    for (let i = 1; i < en.length; i++) {
      const a = en[i - 1], b = en[i];
      if ((a.e - xe) * (b.e - xe) < 0) { const t = (xe - a.e) / (b.e - a.e), n = a.n + (b.n - a.n) * t; if (n >= n0 && n <= n1) return i; }
    }
    return 0;
  };
  const dockKo = (n0, n1) => { const pts = [{ e: 0, n: n0 }, { e: 0, n: n1 }];
    return { polys: [], lines: [{ pts, bb: bbOf(pts), kind: "a dock / pier" }], points: [], marks: [], sys: [], chans: [], restricted: [] }; };
  const cases = [[1.0, 0, -40, 0, -30, 30], [1.0, 3, -60, -5, -40, 40], [0.8, 10, -45, 12, -25, 25], [1.2, -4, -50, 2, -30, 30]];
  const got = cases.map(([ae, an, be, bn, n0, n1]) => {
    const ko = dockKo(n0, n1), A = LL(ae, an), B = LL(be, bn);
    const lp = legPath(A, B, FR, ko, 3);
    if (!lp) return { lp: null };
    const r1 = [A, ...lp], shipped = channelLaneRoute(r1, FR, ko, 3, { lane: false }).route;
    return { lpX: crosses(r1, 0, n0, n1), shipX: crosses(shipped, 0, n0, n1), ends: FR.distTo(shipped[shipped.length - 1], B) < 0.5,
             startIn: blocked(FR.toEN(A), ko, 3), n: shipped.length };
  });
  check("13. ⚠ A START 0.8-1.2 m OFF A PIER DRAWN AS A LINE (inside the 3 m buffer), the goal west of it: legPath rounds the "
        + "pier's end and so does the shipped route, in all four geometries; each ends at the goal",
        got.every((g) => g.lp !== null && g.startIn && g.lpX === 0 && g.shipX === 0 && g.ends),
        JSON.stringify(got));
  // the smoothing alone: a correct five-point detour round the line must not become a leg across it
  const ko3 = dockKo(-25, 25);
  const detour = [[0.8, 10], [5.2, 6.2], [5.2, 30.2], [-6.8, 30.2], [-45, 12]].map(([e, n]) => LL(e, n));
  const sm = smoothTrack(detour, FR, ko3, 3);
  check("14. smoothTrack keeps a detour round the pier a detour: the smoothed route crosses the line nowhere, and the legs it "
        + "made are clear at the buffer (its moved points are no longer tested alone)",
        crosses(sm, 0, -25, 25) === 0 && sm.slice(1, -1).every((p, i) => legClear(sm[i], p, FR, ko3, 3) || blocked(FR.toEN(sm[i]), ko3, 3)),
        JSON.stringify(sm.map((p) => { const q = FR.toEN(p); return [+q.e.toFixed(1), +q.n.toFixed(1)]; })));
  // legCrosses itself
  const sq = [{ e: 10, n: -10 }, { e: 30, n: -10 }, { e: 30, n: 10 }, { e: 10, n: 10 }];
  const koP = { polys: [{ ring: sq, bb: bbOf(sq), kind: "land" }], lines: ko3.lines, points: [{ e: 60, n: 0, r: 4 }], marks: [] };
  const u = {
    line: legCrossesEN({ e: 1, n: 0 }, { e: -5, n: 0 }, koP),                 // across the dock line
    along: legCrossesEN({ e: 0, n: -40 }, { e: 0, n: 40 }, koP),              // exactly along it: a run, not a crossing
    past: legCrossesEN({ e: 1, n: 30 }, { e: -5, n: 30 }, koP),               // past its end
    through: legCrossesEN({ e: 5, n: 0 }, { e: 35, n: 0 }, koP),              // through the square: in and out
    out: legCrossesEN({ e: 20, n: 0 }, { e: 40, n: 0 }, koP),                 // from inside the square: led out
    into: legCrossesEN({ e: 40, n: 0 }, { e: 20, n: 0 }, koP),                // into it: led in (an arrival at a dock)
    corner: legCrossesEN({ e: 5, n: 15 }, { e: 35, n: -15 }, koP),            // through two edges by way of a vertex
    pointThru: legCrossesEN({ e: 50, n: 0 }, { e: 70, n: 0 }, koP),           // through a point hazard's extent
    pointOut: legCrossesEN({ e: 61, n: 0 }, { e: 80, n: 0 }, koP),            // out of it
    pointBy: legCrossesEN({ e: 50, n: 5 }, { e: 70, n: 5 }, koP),             // 5 m off a 4 m extent
    ll: legCrosses(LL(1, 0), LL(-5, 0), FR, koP),
  };
  check("15. legCrosses: across a line yes, along it no, past its end no; through a polygon yes, out of it or into it no "
        + "(the one exit or entry is the way out of the water the endpoint lies in), through a vertex yes; through a point "
        + "hazard's extent yes, out of it no, 5 m off a 4 m extent no; the lat/lon form agrees",
        u.line && !u.along && !u.past && u.through && !u.out && !u.into && u.corner && u.pointThru && !u.pointOut && !u.pointBy && u.ll,
        JSON.stringify(u));
  // the snap: with free cells on both sides of the line, the start's cell is on HER side
  // (the geometry whose first free cell in scan order lay across the line: a start 1 m east of it, abeam its middle)
  const ko0 = dockKo(-30, 30);
  const viaS = routeAround(LL(1, 0), LL(-40, 0), FR, ko0, 3);
  const firstE = viaS && viaS.length ? FR.toEN(viaS[0]).e : null;
  check("16. the raster's start snap takes a free cell on her side of the line (the first via point east of it), not the "
        + "first free cell in scan order on the far side",
        viaS && viaS.length > 0 && firstE > 0 && crosses([LL(1, 0), ...viaS, LL(-40, 0)], 0, -30, 30) === 0,
        JSON.stringify(viaS && viaS.map((p) => { const q = FR.toEN(p); return [+q.e.toFixed(1), +q.n.toFixed(1)]; })));
  // each layer on its own, since each backs the others up
  const { clearButEnds, END_CLEAR_M } = require("../static/js/routing.js");
  check("17. clearButEnds: a leg out of a berth 0.8 m east of the line to clear water west of it is refused - the crossing is "
        + "asked, not only the 0.05 m samples 2 m apart; a leg out of the berth away from the line is allowed",
        clearButEnds(LL(0.8, 10), LL(-10, 12), FR, ko3, END_CLEAR_M, true, false) === false
          && clearButEnds(LL(0.8, 10), LL(12, 12), FR, ko3, END_CLEAR_M, true, false) === true);
  const g18 = gateLegClear([LL(0.8, 10), LL(-45, 12)], detour, FR, ko3, 3);
  check("18. the gate's start exemption does not wave a leg across the line through: a two-point route from the berth straight "
        + "across is spliced (the search's detour), and the shipped route crosses nowhere",
        g18.splices >= 1 && !g18.abandoned && crosses(g18.route, 0, -25, 25) === 0,
        JSON.stringify({ splices: g18.splices, abandoned: g18.abandoned, route: g18.route.map((p) => { const q = FR.toEN(p); return [+q.e.toFixed(1), +q.n.toFixed(1)]; }) }));
  // the smoothing PASS (the resampler keeps the search's vertices here, its chords crossing): the corner vertex at (5, 30)
  // would round to (-17.5, 2.5), and the leg to it crosses a line running from -70 to 25
  const koL = dockKo(-70, 25);
  const sm19 = smoothTrack([[5, -80], [5, 30], [-85, 30]].map(([e, n]) => LL(e, n)), FR, koL, 3);
  check("19. the smoothing pass leaves a vertex where rounding it would make a leg across the line: the smoothed route crosses "
        + "nowhere (the moved vertex alone, 17 m off the line, is clear - the leg to it is what crosses)",
        crosses(sm19, 0, -70, 25) === 0,
        JSON.stringify(sm19.map((p) => { const q = FR.toEN(p); return [+q.e.toFixed(1), +q.n.toFixed(1)]; })));
  // finding 3: the clearance legClear reads between two samples
  const r20 = (buf, d) => { const pt = { polys: [], lines: [], points: [{ e: 0, n: d, r: 0 }], marks: [] };
    // the hazard midway between two samples: a 20 m leg at buf 5 is sampled every 2.5 m, so put it at e = 1.25
    const step = Math.max(2, buf / 2); pt.points[0].e = step / 2;
    return legClear(LL(0, 0), LL(20, 0), FR, pt, buf); };
  check("20. legClear reads the clearance between its samples exactly: a point hazard midway between two samples, 4.9 m off a "
        + "20 m leg, is refused at a 5 m buffer (it passed at 4.845 m), 9.8 m off at 10 m (passed at 9.685), 2.9 m at 3 m "
        + "(passed at 2.84) - and 5.1, 10.1 and 3.1 m off are allowed",
        !r20(5, 4.9) && !r20(10, 9.8) && !r20(3, 2.9) && r20(5, 5.1) && r20(10, 10.1) && r20(3, 3.1),
        JSON.stringify([r20(5, 4.9), r20(10, 9.8), r20(3, 2.9), r20(5, 5.1), r20(10, 10.1), r20(3, 3.1)]));
}

// ── NO ROUTED LEG UNDER THE BUFFER (the 2026-10-16 review, finding 2) ─────────────────────────────────────────────────
// routeAround's string-pull tested a shortcut against the raster alone, once per cell, each sample rounded to the grid:
// with the buffer between one and one and a half cells a shortcut passed ~0.9 cell from a feature (2.149 m of 3 m,
// reproduced below), and the gate spliced its own patches unasked. Now a shortcut is confirmed with legClear, the
// dilation is a whole cell more than the buffer, and a patch is asked like any leg.
{
  const { routeAround, channelLaneRoute } = require("../static/js/routing.js");
  const K = require("../static/js/keepouts.js");
  const FR = planeFrame({ lat: 43.07, lon: -70.71 });
  const LL = (e, n) => FR.fromEN(e, n);
  const sq = (pts) => ({ ring: pts.map(([e, n]) => ({ e, n })), bb: bbOf(pts.map(([e, n]) => ({ e, n }))), kind: "a rock" });
  const koOf = (points, polys) => ({ polys: polys.map(sq), lines: [], points: points.map(([e, n, r]) => ({ e, n, r })), marks: [], sys: [], chans: [], restricted: [] });
  // the least clearance along a route's legs whose ENDS are clear (a leg out of a blocked start is the exemption's), at 0.25 m
  const minClear = (route, ko, buf) => {
    let m = Infinity;
    for (let i = 1; i < route.length; i++) {
      const a = FR.toEN(route[i - 1]), b = FR.toEN(route[i]);
      if (K.blocked(a, ko, buf) || K.blocked(b, ko, buf)) continue;
      const n = Math.max(1, Math.ceil(Math.hypot(b.e - a.e, b.n - a.n) / 0.25));
      for (let k = 0; k <= n; k++) { const t = k / n; m = Math.min(m, K.clearanceM({ e: a.e + (b.e - a.e) * t, n: a.n + (b.n - a.n) * t }, ko, 100)); }
    }
    return m;
  };
  const ko21 = koOf([[10.1, 106.51, 0], [-18.93, -122.25, 10], [140.04, 61.14, 10], [53.16, -58.23, 10]], [[[60.7, -27.5], [99.7, 14.2], [53.8, 57.1], [14.8, 15.4]]]);
  const A21 = LL(-339.78778, 34.12468), B21 = LL(333.71086, 28.24948);
  const via = routeAround(A21, B21, FR, ko21, 3), r21 = via ? [A21, ...via, B21] : null;
  const lp21 = legPath(A21, B21, FR, ko21, 3), rr21 = lp21 ? [A21, ...lp21] : null;
  check("21. ⚠ THE REPRODUCED WORLD: routeAround's string-pull shipped a leg 2.149 m from a 10 m rock with a 3 m buffer; its "
        + "route and legPath's now keep the buffer on every leg (to a centimeter)",
        r21 && rr21 && minClear(r21, ko21, 3) >= 3 - 0.01 && minClear(rr21, ko21, 3) >= 3 - 0.01,
        JSON.stringify({ via: via && minClear(r21, ko21, 3).toFixed(3), legPath: rr21 && minClear(rr21, ko21, 3).toFixed(3) }));
  // a seeded fuzz: random rocks and one tilted block between A and B, 300-800 m apart, at a 3 m and a 5 m buffer, through
  // legPath and through the whole pipeline (the gate's patches included)
  let seed = 20261016;
  const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const worst = { legPath: Infinity, shipped: Infinity, routed: 0, refused: 0, ex: null };
  for (let w = 0; w < 160; w++) {
    const buf = w % 2 ? 5 : 3, span = 300 + rnd() * 500;
    const pts = []; for (let k = 0; k < 5; k++) pts.push([rnd() * span - span / 2, rnd() * 300 - 150, k === 0 ? 0 : 10]);
    const c = { e: rnd() * 200 - 100, n: rnd() * 100 - 50 }, th = rnd() * Math.PI, L2 = 20, W2 = 40;
    const rot = (e, n) => [c.e + e * Math.cos(th) - n * Math.sin(th), c.n + e * Math.sin(th) + n * Math.cos(th)];
    const ko = koOf(pts, [[rot(-L2, -W2), rot(L2, -W2), rot(L2, W2), rot(-L2, W2)]]);
    const A = LL(-span / 2, rnd() * 60 - 30), B = LL(span / 2, rnd() * 60 - 30);
    if (K.blocked(FR.toEN(A), ko, buf) || K.blocked(FR.toEN(B), ko, buf)) continue;
    const lp = legPath(A, B, FR, ko, buf);
    if (!lp) { worst.refused++; continue; }
    worst.routed++;
    const m1 = minClear([A, ...lp], ko, buf), m2 = minClear(channelLaneRoute([A, ...lp], FR, ko, buf, { lane: false }).route, ko, buf);
    if (m1 - buf < worst.legPath - (worst.ex ? worst.ex.buf : 0) || m1 < buf - 0.01) worst.ex = { w, buf, m1: +m1.toFixed(3), m2: +m2.toFixed(3) };
    worst.legPath = Math.min(worst.legPath, m1 - buf); worst.shipped = Math.min(worst.shipped, m2 - buf);
  }
  check("22. ⚠ A SEEDED FUZZ, 160 worlds at 3 and 5 m: every routed leg with clear ends keeps the buffer, out of legPath and "
        + "out of the whole pipeline (before the fix: 19 of 614 routeAround legs and 12 of 446 shipped routes under it)",
        worst.routed >= 100 && worst.legPath >= -0.01 && worst.shipped >= -0.01,
        JSON.stringify({ routed: worst.routed, refused: worst.refused, underByLegPath: +worst.legPath.toFixed(3), underByShipped: +worst.shipped.toFixed(3), ex: worst.ex }));
}

// ── A CLEAR ENDPOINT'S LEG TO ITS CELL (the review of 2026-11-29, finding 1) ─────────────────────────────────────────────
// The raster over-approximates, so the cell a CLEAR endpoint falls in can be blocked: the free cell taken in its place
// lay cells off, and the leg between them was asked nothing - routeAroundSeg's split points (cleared by snapClearLL) met
// it, and a survey hop's leg shipped 2.81 m off land at a 10 m buffer. Here a start in a 25-28 m gap between two islands,
// 12.5-14 m off each (clear at 10 m) - its cell blocked by the dilation: before the fix the first leg ran out of the gap
// diagonally, 0.16-1.43 m past an island's corner, in 8 of the 18 below.
{
  const { routeAround } = require("../static/js/routing.js");
  const K = require("../static/js/keepouts.js");
  const FR = planeFrame({ lat: 43.07, lon: -70.71 });
  const box = (e0, n0, e1, n1) => { const r = [{ e: e0, n: n0 }, { e: e1, n: n0 }, { e: e1, n: n1 }, { e: e0, n: n1 }]; return { ring: r, bb: bbOf(r), kind: "land" }; };
  // a leg's clearance, exactly (legClear bisected to a centimeter)
  const legM = (a, b, ko) => { let lo = 0, hi = 30; for (let k = 0; k < 12; k++) { const m = (lo + hi) / 2; if (K.legClear(a, b, FR, ko, m)) lo = m; else hi = m; } return lo; };
  const buf = 10, got = [];
  for (const half of [12.5, 13, 14]) for (const de of [0, 1.3, 2.6]) for (const be of [-300, -500]) {
    const ko = { polys: [box(-20, -60, 20, -half), box(-20, half, 20, 60)], lines: [], points: [], marks: [], sys: [], chans: [] };
    const A = FR.fromEN(de, 0), B = FR.fromEN(be, 0);
    const via = routeAround(A, B, FR, ko, buf), lp = legPath(A, B, FR, ko, buf);
    const worst = (r) => r ? Math.min(...r.slice(1).map((p, i) => legM(r[i], p, ko))) : null;
    got.push({ half, de, be, clear: !K.blocked(FR.toEN(A), ko, buf), ra: worst(via && [A, ...via, B]), lp: worst(lp && [A, ...lp]) });
  }
  // ... and a start INSIDE the buffer (8 m off each island) is still led out, as tests/buoy_lane.js 18 asks of a berth
  const koIn = { polys: [box(-20, -60, 20, -8), box(-20, 8, 20, 60)], lines: [], points: [], marks: [], sys: [], chans: [] };
  const lpIn = legPath(FR.fromEN(0, 0), FR.fromEN(-300, 0), FR, koIn, buf);
  check("23. ⚠ A START CLEAR AT THE BUFFER WHOSE CELL THE RASTER BLOCKS is joined to the search by a leg clear at the buffer: "
        + "in a gap 12.5-14 m off two islands at a 10 m buffer, every leg of routeAround and of legPath keeps 10 m (before the "
        + "fix: routeAround's first leg 0.16-1.43 m off an island's corner); a start inside the buffer there is still led out",
        got.every((g) => g.clear && g.ra != null && g.ra >= buf - 0.01 && g.lp != null && g.lp >= buf - 0.01) && !!lpIn,
        () => got.map((g) => g.half + "/" + g.de + "/" + g.be + ":" + (g.ra == null ? "-" : g.ra.toFixed(2)) + "," + (g.lp == null ? "-" : g.lp.toFixed(2))).join(" ")
              + " | inside: " + (lpIn ? lpIn.length + " points" : "refused"));
}

// ── ACROSS THE 180TH MERIDIAN (the review of 2026-11-29, finding R3) ─────────────────────────────────────────────────────
// The plane took `p.lon - ref.lon` at face value: a goal 1.4 km east of a frame at 179.99 E, at 179.99 W, lay 24 671 km
// west, and a Go-To searched round the globe (325 s, 1.6 GB). Now the difference is taken the short way - only when it
// passes 180, so every other position is the same bits as before.
{
  const G = require("../static/js/geodesy.js");
  const FR = planeFrame({ lat: 52, lon: 179.99 });
  const east = FR.toEN({ lat: 52, lon: -179.99 }), back = FR.fromEN(east.e, east.n);
  const t0 = Date.now(), lp = legPath({ lat: 52, lon: 179.99 }, { lat: 52, lon: -179.99 }, FR,
                                      { polys: [], lines: [], points: [], marks: [], sys: [], chans: [] }, 5), ms = Date.now() - t0;
  // the same bits as the plain expression wherever the difference is inside 180 (a spread of frames and points)
  const M = 111320, plain = (p, r) => ({ e: (p.lon - r.lon) * M * Math.cos(r.lat * Math.PI / 180), n: (p.lat - r.lat) * M });
  let same = 0, asked = 0;
  for (const r of [{ lat: 43.07, lon: -70.71 }, { lat: 28.4, lon: -80.6 }, { lat: -33.9, lon: 151.2 }, { lat: 64.1, lon: -21.9 }])
    for (let k = 0; k < 50; k++) {
      const p = { lat: r.lat + Math.sin(k) * 0.3, lon: r.lon + Math.cos(k * 1.7) * 0.4 }, a = G.toEN(p, r), b = plain(p, r);
      const f = G.fromEN(a.e, a.n, r), fl = { lat: r.lat + a.n / M, lon: r.lon + a.e / (M * Math.cos(r.lat * Math.PI / 180)) };
      asked++; if (a.e === b.e && a.n === b.n && f.lat === fl.lat && f.lon === fl.lon && G.llEN(p.lat, p.lon, r).e === b.e) same++;
    }
  check("24. ⚠ ACROSS THE 180TH MERIDIAN the plane takes the short way: a goal at 179.99 W from a frame at 179.99 E lies "
        + "1.37 km EAST and comes back at 179.99 W; a leg to it is routed in a second, ending there; everywhere else toEN, "
        + "llEN and fromEN give the same bits as before",
        Math.abs(east.e - 1370.7) < 0.5 && Math.abs(back.lon + 179.99) < 1e-9 && lp && ms < 1000
          && FR.distTo(lp[lp.length - 1], { lat: 52, lon: -179.99 }) < 1 && same === asked,
        () => JSON.stringify({ e: +east.e.toFixed(1), backLon: back.lon, lp: lp ? lp.length : null, ms, same, asked }));
}

// ── AN ENDPOINT INSIDE THE BUFFER IS LED OUT NO NEARER WHAT BLOCKS IT THAN IT IS (the review of 2026-11-29: F2 of the
// adversarial review of its finding 1) ─────────────────────────────────────────────────────────────────────────────────
// The raster's snap asked the leg out of an endpoint inside the buffer only to cross no edge, and legPath's `ends` asked
// it at END_CLEAR_M (0.05 m): the ring walked from its south-west corner, and the leg from an endpoint 1.8 m off the end
// of a pier drawn as a line ran round the end 0.07 m off it at a 5 m buffer - and a survey hop ships it with no gate.
// Both ask endClearEN now: no nearer than the endpoint is, less a quarter of the buffer - the radius the gate asks of its
// run out of a blocked start, floored at END_CLEAR_M. Here, endpoints off the pier's end where that rule stands above
// its floor, every leg into and out of them from points 300 m off, measured here segment to segment; before the fix 46
// of these 1,104 legs came nearer (the review's own count, over legs of its own: 80 of 1,350), and none was refused.
// (At the floor, open: the review's finding 58.)
{
  const { endClearEN } = require("../static/js/routing.js");
  const FR = planeFrame({ lat: 43.07, lon: -70.71 });
  const P0 = { e: -30, n: 0 }, P1 = { e: 0, n: 0 }, pts = [P0, P1];
  const ko = { polys: [], lines: [{ pts, bb: bbOf(pts), kind: "a dock / pier" }], points: [], marks: [], sys: [], chans: [], restricted: [] };
  const dPS = (p, a, b) => { const dx = b.e - a.e, dy = b.n - a.n, L2 = dx * dx + dy * dy;
    const t = L2 ? Math.max(0, Math.min(1, ((p.e - a.e) * dx + (p.n - a.n) * dy) / L2)) : 0;
    return Math.hypot(p.e - a.e - t * dx, p.n - a.n - t * dy); };
  const side = (o, a, b) => (a.e - o.e) * (b.n - o.n) - (a.n - o.n) * (b.e - o.e);
  const offPier = (a, b) => ((side(P0, P1, a) > 0) !== (side(P0, P1, b) > 0) && (side(a, b, P0) > 0) !== (side(a, b, P1) > 0)) ? 0
    : Math.min(dPS(a, P0, P1), dPS(b, P0, P1), dPS(P0, a, b), dPS(P1, a, b));
  const buf = 5, far = [FR.fromEN(0, -300), FR.fromEN(0, 300), FR.fromEN(300, 0), FR.fromEN(-300, -300)];
  let asked = 0, near = 0, refused = 0, worst = null;
  for (let e = -1; e <= 4; e += 0.5) for (let n = -3.5; n <= 3.5; n += 0.5) {
    const c0 = offPier({ e, n }, { e, n }), lim = c0 - buf / 4;
    if (!(c0 < buf) || !(lim > 0.15)) continue;                     // inside the buffer, the rule above its floor
    const B = FR.fromEN(e, n);
    for (const A of far) {
      for (const [r, leg] of [[legPath(A, B, FR, ko, buf), (q) => [q.length > 1 ? q[q.length - 2] : A, B]],
                              [legPath(B, A, FR, ko, buf), (q) => [B, q[0]]]]) {
        asked++;
        if (!r) { refused++; continue; }
        const [a, b] = leg(r).map((q) => FR.toEN(q)), m = offPier(a, b);
        if (m < lim - 0.02) { near++; if (!worst || m < worst.m) worst = { m, c0, e, n }; }
      }
    }
  }
  check("25. ⚠ AN ENDPOINT INSIDE THE BUFFER IS LED OUT NO NEARER THE PIER THAN IT IS, less a quarter of the buffer: "
        + "endpoints off the end of a pier drawn as a line at a 5 m buffer, every leg into and out of them keeps that (was: "
        + "round the pier's end as near as 0.07 m from an endpoint 1.8 m off) and none is refused",
        asked > 100 && near === 0 && refused === 0
          && typeof endClearEN === "function" && Math.abs(endClearEN({ e: 1.2, n: 1.6 }, ko, buf) - (2 - buf / 4)) < 0.01,
        () => asked + " legs, " + near + " nearer than allowed" + (worst ? " (worst " + worst.m.toFixed(3) + " m from an endpoint "
              + worst.c0.toFixed(2) + " m off, at " + worst.e + "," + worst.n + ")" : "") + ", " + refused + " refused");
}

// ── AT THE FLOOR, AND AFTER THE SMOOTHING (the review of 2026-11-29, its 58 and 59; step 5 of the outstanding list,
// 2026-12-11) ───────────────────────────────────────────────────────────────────────────────────────────────────────────
// 58: legClear asked the stretch near what it saw at points LEG_FINE_M (0.1 m) apart, so a leg asked to keep END_CLEAR_M
// (0.05 m) could pass nearer between two of them - the leg out of a berth 0.2 m off a pier's end came 0.019 m off it (20
// of 3,680 such end legs). 59: the gate asked the run out of a blocked start at its samples alone, a sixth of the buffer
// apart, and with no floor, so a first leg legPath led out and the smoothing moved shipped 0.8 mm off the pier (24 of
// 1,576 Go-To first legs nearer than the rule). The stretch is bisected now, to LEG_SLACK_M; the gate asks each run
// whole, at its endpoint's endClearEN, as legPath's `ends` do.
{
  const { endClearEN, END_CLEAR_M, channelLaneRoute } = require("../static/js/routing.js");
  const { legClearEN, LEG_SLACK_M } = require("../static/js/keepouts.js");
  const FR = planeFrame({ lat: 43.07, lon: -70.71 });
  const P0 = { e: -30, n: 0 }, P1 = { e: 0, n: 0 }, pts = [P0, P1];
  const ko = { polys: [], lines: [{ pts, bb: bbOf(pts), kind: "a dock / pier" }], points: [], marks: [], sys: [], chans: [], restricted: [] };
  const dPS = (p, a, b) => { const dx = b.e - a.e, dy = b.n - a.n, L2 = dx * dx + dy * dy;
    const t = L2 ? Math.max(0, Math.min(1, ((p.e - a.e) * dx + (p.n - a.n) * dy) / L2)) : 0;
    return Math.hypot(p.e - a.e - t * dx, p.n - a.n - t * dy); };
  const side = (o, a, b) => (a.e - o.e) * (b.n - o.n) - (a.n - o.n) * (b.e - o.e);
  const offPier = (a, b) => ((side(P0, P1, a) > 0) !== (side(P0, P1, b) > 0) && (side(a, b, P0) > 0) !== (side(a, b, P1) > 0)) ? 0
    : Math.min(dPS(a, P0, P1), dPS(b, P0, P1), dPS(P0, a, b), dPS(P1, a, b));
  const TOL = 5e-4;                                               // (the measure's own rounding, well under a millimeter)

  // 25b. legPath's end legs into and out of endpoints where the rule is at (or near) its floor, at 5 m and 3 m
  let asked = 0, under = 0, refused = 0, worst = null;
  for (const buf of [5, 3]) {
    const far = [FR.fromEN(0, -300), FR.fromEN(0, 300), FR.fromEN(300, 0), FR.fromEN(-300, -300), FR.fromEN(250, 170)];
    for (let e = -1; e <= 1.01; e += 0.2) for (let n = -1.2; n <= 1.21; n += 0.2) {
      const c0 = offPier({ e, n }, { e, n }), lim = Math.max(END_CLEAR_M, c0 - buf / 4);
      if (!(c0 > 0.08) || !(c0 - buf / 4 <= END_CLEAR_M + 0.2)) continue;
      const B = FR.fromEN(e, n);
      for (const A of far) {
        for (const [r, leg] of [[legPath(A, B, FR, ko, buf), (q) => [q.length > 1 ? q[q.length - 2] : A, B]],
                                [legPath(B, A, FR, ko, buf), (q) => [B, q[0]]]]) {
          asked++;
          if (!r) { refused++; continue; }
          const [a, b] = leg(r).map((q) => FR.toEN(q)), m = offPier(a, b);
          if (m < lim - TOL) { under++; if (!worst || m < worst.m) worst = { m, c0, e, n, buf }; }
        }
      }
    }
  }
  check("25b. ⚠ AT THE FLOOR: every leg legPath makes into or out of an endpoint 0.1 to 1.45 m off the end of a pier drawn "
        + "as a line, at 5 m and 3 m buffers, keeps its rule - no nearer than the endpoint less a quarter of the buffer, "
        + "never under END_CLEAR_M (0.05 m) - and none is refused (was: 0.019 m off from a berth 0.2 m off, between two "
        + "of legClear's points 0.1 m apart)",
        asked > 500 && under === 0 && refused === 0,
        () => asked + " legs, " + under + " nearer than their rule" + (worst ? " (worst " + worst.m.toFixed(4) + " m from an endpoint "
              + worst.c0.toFixed(2) + " m off at " + worst.e.toFixed(1) + "," + worst.n.toFixed(1) + ", buffer " + worst.buf + ")" : "")
              + ", " + refused + " refused");

  // 25c. the leg check itself, at the floor's radius and at a buffer: the nearest approach between two of the old points
  const legAt = (d, r) => legClearEN({ e: d, n: -5.05 }, { e: d, n: 4.95 }, ko, r);   // passing the pier's end (0,0) d off
  const at005 = [0.02, 0.0498, 0.0502, 0.06].map((d) => legAt(d, 0.05));
  const at3 = [2.9997, 3.0003].map((d) => legAt(d, 3));
  check("25c. THE LEG CHECK IS EXACT TO LEG_SLACK_M (0.1 mm) AT ANY RADIUS: asked to keep 0.05 m, a leg passing the pier's "
        + "end 0.02 m or 0.0498 m off is refused and one 0.0502 m or 0.06 m off is clear; asked to keep 3 m, 2.9997 m "
        + "refused, 3.0003 m clear (was: 0.02 m off passed 0.05 m - its nearest point between two of the 0.1 m points)",
        LEG_SLACK_M === 1e-4 && JSON.stringify(at005) === "[false,false,true,true]" && JSON.stringify(at3) === "[false,true]",
        () => "at 0.05 m " + JSON.stringify(at005) + "; at 3 m " + JSON.stringify(at3));

  // 25d. a Go-To's end legs through the lane pipeline: the smoothing, then the gate, which asks the run again
  const buf = 3;
  let gAsked = 0, gUnder = 0, gRefused = 0, gWorst = null;
  for (let e = -3; e <= 0.01; e += 0.3) for (let n = -1.5; n <= 1.51; n += 0.25) {
    const c0 = offPier({ e, n }, { e, n });
    if (!(c0 > 0.08) || !(c0 < buf)) continue;
    const lim = Math.max(END_CLEAR_M, c0 - buf / 4), S = FR.fromEN(e, n);
    for (let k = 0; k < 4; k++) {
      const a = (k * 45 + 10) * Math.PI / 180, d = 300 + 20 * k, G = FR.fromEN(e + d * Math.sin(a), n + d * Math.cos(a));
      for (const [from, to, end] of [[S, G, (rt) => [rt[0], rt[1]]], [G, S, (rt) => [rt[rt.length - 2], rt[rt.length - 1]]]]) {
        gAsked++;
        const lp = legPath(from, to, FR, ko, buf), kr = lp && channelLaneRoute([{ lat: from.lat, lon: from.lon }, ...lp], FR, ko, buf);
        const rt = kr && kr.route;
        if (!rt || rt.length < 2) { gRefused++; continue; }
        const m = offPier(...end(rt).map((q) => FR.toEN(q)));
        if (m < lim - TOL) { gUnder++; if (!gWorst || m < gWorst.m) gWorst = { m, c0, e, n, k, first: from === S }; }
      }
    }
  }
  check("25d. ⚠ AFTER THE SMOOTHING: a Go-To's first leg out of a start inside a 3 m buffer near a pier, and its last leg "
        + "into such a goal, keep the rule through the lane pipeline - the gate asks the run out of a blocked endpoint "
        + "whole, at its endpoint's endClearEN - and none is refused (was: the smoothing moved a first leg legPath had "
        + "led out, and the gate, asking the run at points half a meter apart with no floor, shipped it 0.8 mm off)",
        gAsked > 500 && gUnder === 0 && gRefused === 0,
        () => gAsked + " end legs, " + gUnder + " nearer than their rule" + (gWorst ? " (worst " + gWorst.m.toFixed(4) + " m, the "
              + (gWorst.first ? "first" : "last") + " leg, an endpoint " + gWorst.c0.toFixed(2) + " m off at " + gWorst.e.toFixed(1)
              + "," + gWorst.n.toFixed(2) + ")" : "") + ", " + gRefused + " refused");
}

// 25e. ... AND A GATE GIVEN A FLOOR ASKS A START INSIDE IT AS THE FLOOR'S OWN GATE DOES (2027-01-02, item 54 of the plan of
// 2027-01-01; the standoff's re-gate, keepStandoff: the buffer as its floor). Such a gate asked the run out of a start to
// be clear at the floor with nothing let off, so a start INSIDE the floor had no leg it could pass: it spliced the run,
// then the patch, to its cap, and gave the route up. Every departure from a berth inside the buffer, in a set, shipped
// the search's own route for it. A start clear at the floor is asked what it was.
check("25e. ... AND A GATE GIVEN A FLOOR ASKS A START INSIDE IT AS THE FLOOR'S OWN GATE DOES: in the standoff's re-gate (a "
      + "19.5 m margin, the 3 m buffer its floor) a start 1 m off the pier's face or inside the pier is led out unspliced, "
      + "as the buffer's gate leads it and as with no floor (was: spliced to the cap, and the route given up); a first leg "
      + "along the face that closes on it to 0.1 m is spliced once and kept, as the buffer's gate splices it, and with "
      + "no floor it is not spliced; and a start 4 m off ships unchanged with the floor",
      () => {
        const g = (n0, o, m = 19.5) => gateLegClear([LL(0, n0), LL(5, 60), LL(0, 120)], [LL(0, n0), LL(-30, 70), LL(0, 120)], F, PIER, m, o);
        const along = (o, m = 19.5) => gateLegClear([LL(0, 47), LL(30, 46.1), LL(30, 120), LL(0, 320)],
                                                    [LL(0, 47), LL(-30, 70), LL(0, 320)], F, PIER, m, o);
        const kept = (x) => !x.abandoned && x.splices === 0, once = (x) => !x.abandoned && x.splices === 1;
        return blocked(F.toEN(LL(0, 47)), PIER, BUF) && kept(g(47, { floor: BUF })) && kept(g(44, { floor: BUF }))
            && kept(g(47, {})) && kept(g(44, {})) && kept(g(47, {}, BUF)) && kept(g(44, {}, BUF))
            && once(along({ floor: BUF })) && once(along({}, BUF)) && kept(along({}))
            && !blocked(F.toEN(LL(0, 50)), PIER, BUF) && kept(g(50, { floor: BUF }));
      },
      () => { const g = (n0, o, m = 19.5) => gateLegClear([LL(0, n0), LL(5, 60), LL(0, 120)], [LL(0, n0), LL(-30, 70), LL(0, 120)], F, PIER, m, o);
              const along = (o, m = 19.5) => gateLegClear([LL(0, 47), LL(30, 46.1), LL(30, 120), LL(0, 320)],
                                                          [LL(0, 47), LL(-30, 70), LL(0, 320)], F, PIER, m, o);
              const one = (x) => (x.abandoned ? "GIVEN UP after " : "") + x.splices;
              return "splices with the floor: 1 m off " + one(g(47, { floor: BUF })) + ", inside " + one(g(44, { floor: BUF }))
                     + ", 4 m off " + one(g(50, { floor: BUF })) + "; with none: " + one(g(47, {})) + ", " + one(g(44, {}))
                     + "; the buffer's gate: " + one(g(47, {}, BUF)) + ", " + one(g(44, {}, BUF)) + " | along the face: with the floor "
                     + one(along({ floor: BUF })) + ", the buffer's gate " + one(along({}, BUF)) + ", with no floor " + one(along({})); });

// ── A BUFFER OF INFINITY (the review of 2026-11-29: F3 of the adversarial review) ────────────────────────────────────────
// snapClearLL stepped by the buffer, so at Infinity the step never advanced: the loop - and routeAroundSeg, which asks it
// - never returned. Asked in a child process with a deadline, so the old code fails this check rather than hanging it.
{
  const { spawnSync } = require("child_process");
  const js = require("path").join(__dirname, "..", "static", "js");
  const src = "const path=require('path');const J=(f)=>path.join(" + JSON.stringify(js) + ",f);"
    + "const {planeFrame}=require(J('geodesy.js'));const {bbOf}=require(J('geometry.js'));const R=require(J('routing.js'));"
    + "const FR=planeFrame({lat:43.07,lon:-70.71});const ring=[{e:-20,n:-20},{e:20,n:-20},{e:20,n:20},{e:-20,n:20}];"
    + "const ko={polys:[{ring,bb:bbOf(ring),kind:'land'}],lines:[],points:[],marks:[],sys:[],chans:[],restricted:[]};"
    + "const a=R.snapClearLL(FR.fromEN(10,0),FR,ko,Infinity,1,0);"
    + "const b=R.routeAroundSeg(FR.fromEN(30,0),FR.fromEN(-30,0),FR,ko,Infinity);"
    + "const c=R.snapClearLL(FR.fromEN(10,0),FR,ko,5,1,0);"
    + "console.log(JSON.stringify({a,b,c:!!c}));";
  const t0 = Date.now(), r = spawnSync(process.execPath, ["-e", src], { timeout: 10000, encoding: "utf8" }), ms = Date.now() - t0;
  let got = null;
  try { got = JSON.parse((r.stdout || "").trim()); } catch (e) { got = null; }
  check("26. A BUFFER OF INFINITY: snapClearLL answers null at once, and routeAroundSeg, which asks it, returns (was: neither "
        + "ever did); at a finite buffer the snap still finds the clear water",
        !!got && got.a === null && (got.b === null || Array.isArray(got.b)) && got.c === true,
        () => (got ? JSON.stringify(got) + " in " + ms + " ms" : "no answer in " + ms + " ms" + (r.error ? " (" + r.error.code + ")" : "")
              + ((r.stderr || "").trim() ? " | " + r.stderr.trim().split("\n")[0].slice(0, 120) : "")));
}

// ── ... AND A FINITE BUFFER WHOSE REACH OVERFLOWS (the check of the review's own prose, 2026-11-30) ──────────────────────
// 26's guard asked the buffer alone. Its reach, buf * 20, overflows to Infinity past about 9e306 m, and a snap whose
// every step stayed blocked ran on (with no direction: no answer in 8 s on 1f63658). The point a buffer's length off
// that it handed back here, longitude 1.2e302, was its first step's, not the overflow's: a huge buffer under 9e306 m
// can still get a point off the globe, a buffer or more out (1e8 m, in this geometry: its first step, at longitude 799,
// is blocked, and its second, two buffers east, at longitude 2,029, is handed back), open with the planner at a huge
// buffer. Asked in a child process, as 26.
{
  const { spawnSync } = require("child_process");
  const js = require("path").join(__dirname, "..", "static", "js");
  const src = "const path=require('path');const J=(f)=>path.join(" + JSON.stringify(js) + ",f);"
    + "const {planeFrame}=require(J('geodesy.js'));const {bbOf}=require(J('geometry.js'));const R=require(J('routing.js'));"
    + "const FR=planeFrame({lat:43.07,lon:-70.71});const ring=[{e:-20,n:-20},{e:20,n:-20},{e:20,n:20},{e:-20,n:20}];"
    + "const ko={polys:[{ring,bb:bbOf(ring),kind:'land'}],lines:[],points:[],marks:[],sys:[],chans:[],restricted:[]};"
    + "const a=R.snapClearLL(FR.fromEN(10,0),FR,ko,1e307,1,0);const b=R.snapClearLL(FR.fromEN(10,0),FR,ko,9e306,1,0);"
    + "const c=R.snapClearLL(FR.fromEN(10,0),FR,ko,5,1,0);"
    + "console.log(JSON.stringify({a,b,c:!!c}));";
  const t0 = Date.now(), r = spawnSync(process.execPath, ["-e", src], { timeout: 10000, encoding: "utf8" }), ms = Date.now() - t0;
  let got = null;
  try { got = JSON.parse((r.stdout || "").trim()); } catch (e) { got = null; }
  check("26b. ... AND A FINITE BUFFER WHOSE REACH OVERFLOWS (1e307 m, 9e306 m: buf * 20 is Infinity): snapClearLL answers "
        + "null (was: a point a buffer's length off, at longitude 1.2e302); at 5 m it still finds the clear water",
        !!got && got.a === null && got.b === null && got.c === true,
        () => (got ? JSON.stringify(got) + " in " + ms + " ms" : "no answer in " + ms + " ms" + (r.error ? " (" + r.error.code + ")" : "")
              + ((r.stderr || "").trim() ? " | " + r.stderr.trim().split("\n")[0].slice(0, 120) : "")));
}

// ── ... AND ONE CALL UP (the review of 2026-11-29, finding 60: the second review of 1's repair) ─────────────────────────
// snapClearRadial stepped its rings by the buffer out to snapCapM(buf), so at Infinity both were Infinity and the ring
// never grew: holdTarget, and planNogoRoute - a Go-To, an RTH - before it ever reached legPath, never returned. Asked in a
// child process with a deadline, as 26. An 80 m square of land; IN is 1 m off its north face, FAR 160 m off its south.
{
  const { spawnSync } = require("child_process");
  const js = require("path").join(__dirname, "..", "static", "js");
  const src = "const path=require('path');const J=(f)=>path.join(" + JSON.stringify(js) + ",f);"
    + "const {V,nogo,sea}=require(J('state.js'));const {planeFrame}=require(J('geodesy.js'));"
    + "const {buildKeepouts,buildMargin}=require(J('chart.js'));const P=require(J('passage.js'));const H=require(J('hold.js'));"
    + "Object.assign(V,{NOGO_MIN_DEPTH_M:3.15,OPER_MIN_DEPTH_M:4.0,AIR_DRAFT_M:2.85,OVERHEAD_CLEARANCE_M:1.0});"
    + "const GF=planeFrame({lat:42,lon:-70});const LL=(e,n)=>{const q=GF.fromEN(e,n);return [q.lon,q.lat];};"
    + "const g=(e,n)=>{const q=GF.fromEN(e,n);return {lat:q.lat,lon:q.lon};};"
    + "const box=(e0,n0,e1,n1)=>[[LL(e0,n0),LL(e1,n0),LL(e1,n1),LL(e0,n1),LL(e0,n0)]];"
    + "sea.waterOffset=0;const ENF={land:true,depth:true,haz:true,area:false,wreck:true,chan:true};"
    + "const feats=[{role:'depth_area',cls:'Depth_Area',props:{DRVAL1:10,DRVAL2:20},"
    + "geometry:{type:'Polygon',coordinates:box(-3000,-3000,3000,3000)}},"
    + "{role:'land',cls:'Land_Area',props:{},geometry:{type:'Polygon',coordinates:box(-40,-40,40,40)}}];"
    + "const ko=buildKeepouts(GF,ENF,{min:4,max:0},feats);ko.margin=buildMargin(GF,ENF,{min:4,max:0},feats,undefined,ko);"
    + "const a0=GF.fromEN(-2800,-2800),b0=GF.fromEN(2800,2800);"
    + "Object.assign(nogo,{ready:true,frame:GF,ko,buffer:Infinity,bbox:{W:a0.lon,S:a0.lat,E:b0.lon,N:b0.lat},"
    + "unread:null,ais:null,failed:null});"
    + "const IN=g(0,41),FAR=g(0,-200);"
    + "const a=H.snapClearRadial(GF.toEN(IN),ko,Infinity);const b=P.holdTarget(FAR,{});const c=P.planNogoRoute(IN,FAR,{});"
    + "const d=H.snapClearRadial(GF.toEN(IN),ko,3);"
    + "console.log(JSON.stringify({a,b:(b&&b.error)||null,c:(c&&c.error)||null,d:d?d.moved:null}));";
  const t0 = Date.now(), r = spawnSync(process.execPath, ["-e", src], { timeout: 10000, encoding: "utf8" }), ms = Date.now() - t0;
  let got = null;
  try { got = JSON.parse((r.stdout || "").trim().split("\n").pop()); } catch (e) { got = null; }
  check("27. ... AND ONE CALL UP: at a buffer of Infinity snapClearRadial answers null at once, and holdTarget and a Go-To's "
        + "planNogoRoute are refused naming a buffer that is not a number (was: none of them ever returned); at a finite "
        + "buffer the snap still moves a point 1 m off the land out to water that holds",
        !!got && got.a === null && /not a number/.test(got.b || "") && /not a number/.test(got.c || "") && got.d > 0,
        () => (got ? JSON.stringify(got) + " in " + ms + " ms" : "no answer in " + ms + " ms" + (r.error ? " (" + r.error.code + ")" : "")
              + ((r.stderr || "").trim() ? " | " + r.stderr.trim().split("\n")[0].slice(0, 120) : "")));
}

// ── A FALLBACK THAT SHIPS IS ASKED TOO, AND COUNTED (2027-01-02: the belt left under finding 2 of the review of 2026-11-29) ──
// The gate handed its fallback back as it came: "router-clear by construction". gateUnclear asks a route's legs under the
// gate's law and mends nothing. The gate says of a fallback it ships how many legs do not pass (`unclear`) and the
// clearance they do not keep (`unclearM`); the lane pipeline and the standoff's re-gate say it of the route they ship;
// planNogoRoute and routePlan count such a leg as one inside the standoff.
// ⚠ AND A BERTH INSIDE THE BUFFER IS LED OUT BY THE LAW (item 54 of the plan of 2027-01-01): 25e, 28d, 28h-28l say what
// ships from one now, and tests/berth_way_out.js holds the law itself. What the planners say of a route no gate can
// mend is held through a seam, 28m-28p.
{
  const R = require("../static/js/routing.js");
  const P = require("../static/js/passage.js"), { nogo } = require("../static/js/state.js");
  // (a name the old code does not have, so it is called inside a check: each check then fails by its own name.
  //  `ask`: the legs listed; `lacks`: the clearance they do not keep)
  const ask = (...a) => R.gateUnclear(...a).legs, lacks = (...a) => R.gateUnclear(...a).m;
  const STD = 19.5;
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const landRect = (e0, n0, e1, n1) => { const r = [{ e: e0, n: n0 }, { e: e1, n: n0 }, { e: e1, n: n1 }, { e: e0, n: n1 }];
                                         return { ring: r, bb: bbOf(r), kind: "land" }; };
  // the pier of checks 1-8, and a pile beside the way north out of a berth on its north face
  const withPile = (e, n) => ({ ...PIER, points: [{ e, n, r: 0, kind: "a pile" }] });
  const OUT = [LL(0, 47), LL(0, 120), LL(0, 320)];       // from a berth 1 m off the face, straight out
  const ALONG = [LL(0, 47), LL(30, 46.1), LL(30, 120), LL(0, 320)];   // ... along the face first, closing to 0.1 m

  check("28. the ask with no floor is the gate's own law, leg for leg: a clear route lists nothing, a leg through the "
        + "pier and a leg 2 m off its end are listed and a leg 3.5 m off is not - a route is listed exactly where the "
        + "gate splices it, and what the legs listed do not keep is the gate's clearance",
        () => {
          const routes = [[LL(0, 60), LL(0, 120), LL(30, 200)], routeTo(120), [LL(62, 0), LL(62, 100)], [LL(63.5, 0), LL(63.5, 100)]];
          const got = routes.map((r) => ask(r, F, PIER, BUF));
          return same(got, [[], [2], [1], []])
              && same(routes.map((r) => lacks(r, F, PIER, BUF)), [null, BUF, BUF, null])
              && routes.every((r, k) => (gateLegClear(r, r, F, PIER, BUF).splices > 0) === (got[k].length > 0));
        },
        () => JSON.stringify([[LL(0, 60), LL(0, 120), LL(30, 200)], routeTo(120), [LL(62, 0), LL(62, 100)], [LL(63.5, 0), LL(63.5, 100)]]
                             .map((r) => ({ listed: ask(r, F, PIER, BUF), lacks: lacks(r, F, PIER, BUF),
                                            splices: gateLegClear(r, r, F, PIER, BUF).splices }))));

  check("28b. ... her run out of a berth inside the buffer included: led straight out it lists nothing; along the pier's "
        + "face, closing on it to 0.1 m, the leg that closes and the leg that leaves from there are listed",
        () => blocked(F.toEN(OUT[0]), PIER, BUF) && same(ask(OUT, F, PIER, BUF), []) && same(ask(ALONG, F, PIER, BUF), [1, 2]),
        () => "straight out " + JSON.stringify(ask(OUT, F, PIER, BUF)) + ", along the face " + JSON.stringify(ask(ALONG, F, PIER, BUF)));

  check("28c. WITH A FLOOR, AN END OUTSIDE IT is asked as the gate asks it: from 10 m off the pier in a 19.5 m standoff a "
        + "first leg that comes in to 5 m lists nothing with the buffer as the floor (check 11's leg) and is listed with "
        + "none; one that comes in to 2 m is listed, with the leg that leaves from there, and what they do not keep is "
        + "THE BUFFER; a corner 14 m off the pier between two ends in clear water lists both its legs, and what they do "
        + "not keep is THE STANDOFF - at the buffer it lists neither; and INTO a goal 10 m off the pier it is the same, "
        + "the two routes run the other way: nothing listed in to 5 m, both legs in to 2 m",
        () => {
          const in2 = [LL(0, 56), LL(40, 48), LL(80, 160)], mid = [LL(-100, 200), LL(0, 60), LL(100, 200)];
          const back = (r) => r.slice().reverse();
          return same(ask(NEAR, F, PIER, STD, { floor: BUF }), []) && lacks(NEAR, F, PIER, STD, { floor: BUF }) === null
              && same(ask(back(NEAR), F, PIER, STD, { floor: BUF }), []) && lacks(back(NEAR), F, PIER, STD, { floor: BUF }) === null
              && ask(back(NEAR), F, PIER, STD).length > 0
              && same(ask(back(in2), F, PIER, STD, { floor: BUF }), [1, 2]) && lacks(back(in2), F, PIER, STD, { floor: BUF }) === BUF
              && ask(NEAR, F, PIER, STD).length > 0 && lacks(NEAR, F, PIER, STD) === STD
              && gateLegClear(NEAR, NEAR, F, PIER, STD, { floor: BUF }).splices === 0
              && same(ask(in2, F, PIER, STD, { floor: BUF }), [1, 2]) && lacks(in2, F, PIER, STD, { floor: BUF }) === BUF
              && same(ask(mid, F, PIER, STD, { floor: BUF }), [1, 2]) && lacks(mid, F, PIER, STD, { floor: BUF }) === STD
              && same(ask(mid, F, PIER, BUF), []);
        },
        () => { const in2 = [LL(0, 56), LL(40, 48), LL(80, 160)], mid = [LL(-100, 200), LL(0, 60), LL(100, 200)];
                const one = (r, o) => JSON.stringify(ask(r, F, PIER, STD, o)) + " lacking " + lacks(r, F, PIER, STD, o);
                const back = (r) => r.slice().reverse();
                return "in to 5 m " + one(NEAR, { floor: BUF }) + " (no floor " + one(NEAR) + "), in to 2 m " + one(in2, { floor: BUF })
                       + ", the corner " + one(mid, { floor: BUF }) + " (at the buffer " + JSON.stringify(ask(mid, F, PIER, BUF)) + ")"
                       + "; into the goal: in to 5 m " + one(back(NEAR), { floor: BUF }) + " (no floor " + one(back(NEAR))
                       + "), in to 2 m " + one(back(in2), { floor: BUF }); });

  // (the least distance from any of `piles` ([e, n] each) to the polyline `pts`, by plain geometry)
  const offOf = (piles, pts) => { const t = pts.map((p) => F.toEN(p)); let m = Infinity;
    for (const [e, n] of piles) for (let i = 1; i < t.length; i++) {
      const a = t[i - 1], b = t[i], dx = b.e - a.e, dy = b.n - a.n, l2 = dx * dx + dy * dy;
      const u = l2 > 0 ? Math.max(0, Math.min(1, ((e - a.e) * dx + (n - a.n) * dy) / l2)) : 0;
      m = Math.min(m, Math.hypot(e - a.e - u * dx, n - a.n - u * dy)); }
    return m; };
  // (a route is as far off as the law asks, to the leg test's own slack and the frame's there and back)
  const TOL = 1e-3;

  check("28d. ⚠ WITH A FLOOR, AN END INSIDE IT (item 54 of the plan of 2027-01-01): the gate leads her out as the floor's own "
        + "gate does, and KEEPS the route (was: no law a leg out of it could pass, and the route given up). The ask is the "
        + "buffer's own - straight out of a berth 1 m off the pier lists nothing, past a pile 3.5 m off the leg nothing, "
        + "past a pile 1.5 m off it that leg, lacking the buffer, and along the face closing to 0.1 m both legs - and a leg "
        + "it lists the gate MENDS: past the pile it is spliced once, and the route kept is 3 m or more off the pile",
        () => {
          const g = gateLegClear(OUT, OUT, F, PIER, STD, { floor: BUF });
          const m = gateLegClear(OUT, OUT, F, withPile(1.5, 60), STD, { floor: BUF });
          return !g.abandoned && g.splices === 0 && g.unclear === 0 && same(ask(OUT, F, PIER, STD, { floor: BUF }), [])
              && same(ask(OUT, F, withPile(3.5, 60), STD, { floor: BUF }), [])
              && same(ask(OUT, F, withPile(1.5, 60), STD, { floor: BUF }), [1]) && lacks(OUT, F, withPile(1.5, 60), STD, { floor: BUF }) === BUF
              && same(ask(ALONG, F, PIER, STD, { floor: BUF }), [1, 2]) && lacks(ALONG, F, PIER, STD, { floor: BUF }) === BUF
              && !m.abandoned && m.splices === 1 && m.unclear === 0 && offOf([[1.5, 60]], m.route) >= BUF - TOL
              && same(ask(m.route, F, withPile(1.5, 60), STD, { floor: BUF }), []);
        },
        () => { const g = gateLegClear(OUT, OUT, F, PIER, STD, { floor: BUF }), m = gateLegClear(OUT, OUT, F, withPile(1.5, 60), STD, { floor: BUF });
                return "the gate " + (g.abandoned ? "GAVE IT UP after " + g.splices : "kept it, " + g.splices + " splices")
              + "; straight out " + JSON.stringify(ask(OUT, F, PIER, STD, { floor: BUF })) + ", a pile 3.5 m off "
              + JSON.stringify(ask(OUT, F, withPile(3.5, 60), STD, { floor: BUF })) + ", 1.5 m off "
              + JSON.stringify(ask(OUT, F, withPile(1.5, 60), STD, { floor: BUF })) + " lacking "
              + lacks(OUT, F, withPile(1.5, 60), STD, { floor: BUF }) + ", along the face "
              + JSON.stringify(ask(ALONG, F, PIER, STD, { floor: BUF })) + " | past the pile: " + (m.abandoned ? "GIVEN UP after " : "kept, splices ")
              + m.splices + ", unclear " + m.unclear + ", " + offOf([[1.5, 60]], m.route).toFixed(2) + " m off the pile"; });

  // The slot of check 9: the route's second leg runs through the land, and the patch round the land is too long to take.
  const THRU = [LL(-30, 0), LL(0, 480), LL(30, 1000)], SEARCH = [LL(-30, 0), LL(-100, 400), LL(-100, 620), LL(30, 1000)];
  // From the berth, the search's own way.
  const OWN = [LL(0, 47), LL(-29, 76), LL(0, 184), LL(0, 320)];

  // A pond with no way in or out: the leg out of it runs through its wall, and legPath finds no patch at all.
  const POND = { polys: [landRect(-60, 400, 60, 410), landRect(-60, 510, 60, 520), landRect(-60, 400, -50, 520), landRect(50, 400, 60, 520)],
                 lines: [], points: [], marks: [], sys: [], chans: [] };
  const DRY = [LL(0, 460), LL(0, 300)];

  // ⚠ THE WORLDS THE GATE STILL GIVES A ROUTE UP IN. Since item 54 a berth inside the buffer is not one: the gate leads
  // her out of it, with a floor or with none (25e, 28d), so the cases below that were berths are a wall and a row of piles.
  // THE WALL: 4 km of land with a 20 m gap in it. A leg through the gap cannot be clear at a 19.5 m standoff and no patch
  // at the standoff exists, so the standoff's re-gate gives such a route up, whatever her ends are.
  const WALL = { polys: [landRect(-2000, 0, -10, 20), landRect(10, 0, 2000, 20)], lines: [], points: [], marks: [], sys: [], chans: [] };
  const wallPile = (...ps) => ({ ...WALL, points: ps.map(([e, n]) => ({ e, n, r: 0, kind: "a pile" })) });
  const GAP = [LL(0, -200), LL(0, 220)];
  // ... a fallback with a corner 10 m off a pile beside her way to the gap (a prune at the standoff cuts it) ...
  const BY_PILE = [LL(0, -200), LL(0, -150), LL(40, -110), LL(0, -70), LL(0, 220)], THE_PILE = [50, -110];
  // ... and one with a corner no prune can cut: in from the west to the gap's south mouth, 14.1 m off the wall's corner.
  const HOOK = [LL(-300, -200), LL(0, -10), LL(0, 220)];
  // THE SPLICE CAP: `nBad` legs each 1 m off a pile, a clear leg either side of each, so each is patched on its own; a
  // fallback clear of them all, and one with a corner 1 m off the first pile.
  const capWorld = (nBad) => {
    const route = [], ps = [];
    for (let k = 0; k <= 2 * nBad; k++) route.push(LL(100 * k, 0));
    for (let k = 0; k < nBad; k++) ps.push({ e: 100 * (2 * k + 1) + 50, n: 1, r: 0, kind: "a pile" });
    const end = route[route.length - 1];
    return { route, ko: { polys: [], lines: [], points: ps, marks: [], sys: [], chans: [] },
             clean: [route[0], LL(0, -60), LL(200 * nBad, -60), end],
             dirty: [route[0], LL(0, -60), LL(150, 0), LL(300, -60), LL(200 * nBad, -60), end] };
  };

  check("28e. ⚠ THE GATE SAYS IT OF A FALLBACK IT SHIPS, whichever way it gave the route up: a patch too long to take (a "
        + "leg through the land), `unclear` is 1 and `unclearM` the buffer; no patch at all (a leg out of a pond with no "
        + "way out), the same; at its splice cap (21 legs each 1 m off a pile - 20 are all patched), 0 and null for a "
        + "fallback clear of them and 2 and the buffer for one with a corner 1 m off a pile; spliced with the search's own "
        + "way, or kept, they are 0 and null; and in the standoff's re-gate, through a gap narrower than two standoffs, 1 "
        + "and THE STANDOFF, 3 and the standoff for a fallback with a corner 10 m off a pile, and 1 and THE BUFFER for a "
        + "leg 2 m off a pile",
        () => {
          const a = gateLegClear(THRU, THRU, F, SLOT, BUF), b = gateLegClear(THRU, SEARCH, F, SLOT, BUF);
          const f = gateLegClear(DRY, DRY, F, POND, BUF), kept = gateLegClear(SEARCH, SEARCH, F, SLOT, BUF);
          const c20 = capWorld(20), c21 = capWorld(21);
          const all = gateLegClear(c20.route, c20.clean, F, c20.ko, BUF);
          const c = gateLegClear(c21.route, c21.clean, F, c21.ko, BUF), d = gateLegClear(c21.route, c21.dirty, F, c21.ko, BUF);
          const gap = gateLegClear(GAP, GAP, F, WALL, STD, { floor: BUF }), gapB = gateLegClear(GAP, GAP, F, WALL, BUF);
          const by = gateLegClear(GAP, BY_PILE, F, wallPile(THE_PILE), STD, { floor: BUF });
          const pile = gateLegClear(GAP, GAP, F, wallPile([2, -100]), STD, { floor: BUF });
          return a.abandoned && a.unclear === 1 && a.unclearM === BUF
              && f.abandoned && f.splices === 1 && f.unclear === 1 && f.unclearM === BUF
              && !b.abandoned && b.unclear === 0 && b.unclearM === null && !kept.abandoned && kept.unclear === 0 && kept.unclearM === null
              && !all.abandoned && all.splices === 20 && all.unclear === 0
              && c.abandoned && c.splices === 21 && c.unclear === 0 && c.unclearM === null && d.abandoned && d.unclear === 2 && d.unclearM === BUF
              && gap.abandoned && gap.unclear === 1 && gap.unclearM === STD && !gapB.abandoned && gapB.splices === 0
              && by.abandoned && by.unclear === 3 && by.unclearM === STD && pile.abandoned && pile.unclear === 1 && pile.unclearM === BUF;
        },
        () => { const a = gateLegClear(THRU, THRU, F, SLOT, BUF), b = gateLegClear(THRU, SEARCH, F, SLOT, BUF), f = gateLegClear(DRY, DRY, F, POND, BUF);
                const c20 = capWorld(20), c21 = capWorld(21);
                const one = (g) => (g.abandoned ? "given up after " + g.splices + ", unclear " : "kept after " + g.splices + ", unclear ") + g.unclear + " lacking " + g.unclearM;
                return "through the land: " + one(a) + " | out of the pond: " + one(f) + " | the search's way: " + one(b)
                       + " | 20 piles: " + one(gateLegClear(c20.route, c20.clean, F, c20.ko, BUF))
                       + " | 21 piles, a clear fallback: " + one(gateLegClear(c21.route, c21.clean, F, c21.ko, BUF))
                       + " | 21 piles, a corner by one: " + one(gateLegClear(c21.route, c21.dirty, F, c21.ko, BUF))
                       + " | the gap: " + one(gateLegClear(GAP, GAP, F, WALL, STD, { floor: BUF }))
                       + " | the gap, a corner by a pile: " + one(gateLegClear(GAP, BY_PILE, F, wallPile(THE_PILE), STD, { floor: BUF }))
                       + " | the gap, a pile 2 m off: " + one(gateLegClear(GAP, GAP, F, wallPile([2, -100]), STD, { floor: BUF })); });

  // The standoff's re-gate, as planNogoRoute calls it: the lane's route at the buffer, the search's route its fallback.
  const reGate = (route, fallback, ko) => {
    const was = nogo.buffer;
    nogo.buffer = BUF;
    try { return P.keepStandoff({ route, keep: [], lane: false, how: {}, marks: [], stubs: false }, fallback, F, ko, STD); }
    finally { nogo.buffer = was; }
  };

  check("28f. ⚠ WHAT SHIPS IS WHAT IS ASKED: the standoff's re-gate prunes the fallback it is handed back, and says `unclear` "
        + "of the route that ships - 1 lacking the standoff where the prune cut the corner the gate had counted (3), 2 "
        + "lacking the standoff where it could not, 1 lacking THE BUFFER for a leg 2 m off a pile, and 0 in clear water; "
        + "and out of a berth 1 m off the pier it keeps her route, with nothing to say",
        () => {
          const cut = reGate(GAP, BY_PILE, wallPile(THE_PILE)), hook = reGate(HOOK, HOOK, WALL);
          const pile = reGate(GAP, GAP, wallPile([2, -100])), clear = reGate([LL(300, -200), LL(300, -100)], [LL(300, -200), LL(300, -100)], WALL);
          const own = reGate(OWN, OWN, PIER);
          const has = (r, e, n) => r.some((p) => { const q = F.toEN(p); return Math.hypot(q.e - e, q.n - n) < 0.5; });
          return cut.unclear === 1 && cut.unclearM === STD && !has(cut.route, 40, -110)
              && same(ask(cut.route, F, wallPile(THE_PILE), STD, { floor: BUF }), [cut.route.length - 1])
              && hook.unclear === 2 && hook.unclearM === STD && has(hook.route, 0, -10)
              && pile.unclear === 1 && pile.unclearM === BUF && clear.unclear === 0 && clear.unclearM === null
              && own.unclear === 0 && own.unclearM === null && own.route.length === OWN.length;
        },
        () => { const cut = reGate(GAP, BY_PILE, wallPile(THE_PILE)), hook = reGate(HOOK, HOOK, WALL);
                const pile = reGate(GAP, GAP, wallPile([2, -100])), own = reGate(OWN, OWN, PIER);
                const one = (k) => "unclear " + k.unclear + " lacking " + k.unclearM + " over " + k.route.length + " points";
                return "the corner by a pile: " + one(cut) + " | the hook: " + one(hook) + " | the pile 2 m off: " + one(pile)
                       + " | her own way out of the berth: " + one(own); });

  // (a corner north of the slot's wall whose first leg runs through the land: the gate cannot patch it, and the prune
  //  cuts the corner - the slot is clear down its middle)
  const CUT = [LL(-100, 400), LL(40, 560), LL(-100, 700)];

  check("28g. ... and the lane pipeline says it of the route it ships at the buffer: handed a path through the land that "
        + "its gate cannot patch, `unclear` is 1, lacking the buffer; handed the search's own way, 0 and null; and handed "
        + "a corner through the land that its prune cuts, 0 and null too, where the gate had counted 1 - what ships is "
        + "what is asked",
        () => { const a = R.channelLaneRoute(THRU, F, SLOT, BUF, { lane: false }), b = R.channelLaneRoute(SEARCH, F, SLOT, BUF, { lane: false });
                const c = R.channelLaneRoute(CUT, F, SLOT, BUF, { lane: false });
                return a.unclear === 1 && a.unclearM === BUF && b.unclear === 0 && b.unclearM === null
                    && gateLegClear(CUT, CUT, F, SLOT, BUF).unclear === 1 && c.route.length === 2 && c.unclear === 0 && c.unclearM === null; },
        () => { const a = R.channelLaneRoute(THRU, F, SLOT, BUF, { lane: false }), b = R.channelLaneRoute(SEARCH, F, SLOT, BUF, { lane: false });
                const c = R.channelLaneRoute(CUT, F, SLOT, BUF, { lane: false });
                return "through the land " + a.unclear + " lacking " + a.unclearM + ", the search's way " + b.unclear + " lacking " + b.unclearM
                       + ", the corner: the gate " + gateLegClear(CUT, CUT, F, SLOT, BUF).unclear + ", shipped " + c.unclear + " lacking " + c.unclearM
                       + " over " + c.route.length + " points"; });

  // ⚠ THE PLANNERS, ON THE CASE THAT WAS NOT MADE UP (item 54 of the plan of 2027-01-01). A berth 1 m off the pier, and
  // 14 m north of it a row of piles 6 m apart, with one gap of 4 m: no way through it at a 3 m buffer. In calm water she
  // was led round the row's end. In a set the search led her out of the berth by a leg asked no nearer than END_CLEAR_M,
  // the standoff's re-gate gave every route from inside the buffer up, and the search's own shipped: through the row,
  // 0.71 m off a pile. The search's leg out now keeps the gate's law, and the re-gate leads her out as the buffer's does.
  const ROW_PILES = [-26, -20, -14, -8, -2, 2, 8, 14, 20, 26].map((e) => [e, 60]);
  const withPiles = (piles) => ({ ...PIER, points: piles.map(([e, n]) => ({ e, n, r: 0, kind: "a pile" })) });
  const ROW = withPiles(ROW_PILES);
  const planned = (ko, f) => {
    const was = { ready: nogo.ready, frame: nogo.frame, ko: nogo.ko, buffer: nogo.buffer };
    Object.assign(nogo, { ready: true, frame: F, ko, buffer: BUF });
    try { return f(); } finally { Object.assign(nogo, was); }
  };
  const BERTH = LL(0, 47), OFF = LL(0, 320), ON = LL(300, 600);
  const goTo = (ko, std) => planned(ko, () => P.planNogoRoute(BERTH, OFF, std ? { standoffM: std, ko } : { ko }));
  // (what a plan says: `std` and `buf` are the clearances it was laid at, the standoff and the keep-clear buffer)
  const said = (r) => (r.error ? { error: r.error }
                               : { inside: r.insideStandoff, unclear: r.unclear, legs: r.unclearLegs, m: r.unclearM, std: r.standoffM, buf: r.bufferM });
  // (a Go-To that says nothing, and a plan that counts nothing)
  const quiet = (std) => ({ inside: false, unclear: 0, m: null, std, buf: BUF });
  const none = (std) => ({ inside: 0, unclear: 0, legs: 0, m: null, std, buf: BUF });
  const offRoute = (piles, from, r) => (r.error ? -1 : offOf(piles, [from, ...r.route]));

  check("28h. ⚠ A GO-TO OUT OF A BERTH INSIDE THE BUFFER, IN A SET, KEEPS THE BUFFER OFF A ROW OF PILES: the route that "
        + "ships in a 19.5 m standoff is 3 m or more off every pile, as in calm water, and the plan says nothing (was: "
        + "through the row, 0.71 m off a pile with a 3 m buffer set, and said). Off the pier alone her own berth is not news",
        () => {
          const set = goTo(ROW, STD), calm = goTo(ROW, 0), alone = goTo(PIER, STD);
          return offRoute(ROW_PILES, BERTH, set) >= BUF - TOL && offRoute(ROW_PILES, BERTH, calm) >= BUF - TOL
              && same(said(set), quiet(STD)) && same(said(calm), quiet(BUF)) && same(said(alone), quiet(STD));
        },
        () => { const set = goTo(ROW, STD), calm = goTo(ROW, 0), alone = goTo(PIER, STD);
                return "in a set " + JSON.stringify(said(set)) + " " + offRoute(ROW_PILES, BERTH, set).toFixed(2) + " m off a pile | calm "
                       + JSON.stringify(said(calm)) + " " + offRoute(ROW_PILES, BERTH, calm).toFixed(2) + " m | the pier alone " + JSON.stringify(said(alone)); });

  check("28i. ... AND A PLAN'S TRANSIT LEGS THE SAME (routePlan): a transit out of that berth in a set, with a second leg in "
        + "open water after it, and as the approach to a survey line, counts nothing and says nothing (was: 1 leg inside "
        + "the standoff, lacking the buffer), its first leg 3 m or more off every pile. In calm water and off the pier alone "
        + "the same - out of that berth, into it from open water, or out and back in",
        () => {
          const t = (ko, wps, all, std) => planned(ko, () => P.routePlan(BERTH, wps, all, std));
          return same(said(t(ROW, [OFF], true, STD)), none(STD)) && offRoute(ROW_PILES, BERTH, t(ROW, [OFF], true, STD)) >= BUF - TOL
              && same(said(t(ROW, [OFF, ON], true, STD)), none(STD)) && same(said(t(ROW, [OFF, ON], false, STD)), none(STD))
              && same(said(t(ROW, [OFF], true, BUF)), none(BUF)) && same(said(t(PIER, [OFF, ON], true, STD)), none(STD))
              && same(said(planned(PIER, () => P.routePlan(OFF, [BERTH], true, STD))), none(STD))
              && same(said(t(PIER, [OFF, BERTH], true, STD)), none(STD));
        },
        () => { const t = (ko, wps, all, std) => planned(ko, () => P.routePlan(BERTH, wps, all, std));
                const s = (r) => JSON.stringify(said(r));
                return "a transit " + s(t(ROW, [OFF], true, STD)) + " " + offRoute(ROW_PILES, BERTH, t(ROW, [OFF], true, STD)).toFixed(2)
                       + " m off a pile | two legs " + s(t(ROW, [OFF, ON], true, STD)) + " | an approach "
                       + s(t(ROW, [OFF, ON], false, STD)) + " | calm " + s(t(ROW, [OFF], true, BUF)) + " | the pier alone " + s(t(PIER, [OFF, ON], true, STD))
                       + " | into the berth " + s(planned(PIER, () => P.routePlan(OFF, [BERTH], true, STD)))
                       + " | out and back in " + s(t(PIER, [OFF, BERTH], true, STD)); });

  // ── THREE MORE BERTHS AMONG PILES, each a world where the router itself once shipped a leg the plan had to own up to ─────
  // ⚠ These worlds were found by trying many, and they pin what the router does today among a few piles. A change to the
  //   search may lead her another way in one of them: what each check asks is only that the route that ships keeps the
  //   clearance it names and that the plan says nothing.

  // A berth 2.9 m off the pier and three piles: in a set her way out passed 16.3 m off one of them, beyond her own water.
  const J_PILES = [[34, 59], [-16, 87], [-68, 90]], J_BERTH = LL(-31, 48.9), J_GOAL = LL(52, 320);
  const jGo = (std) => planned(withPiles(J_PILES), () => P.planNogoRoute(J_BERTH, J_GOAL, std ? { standoffM: std, ko: withPiles(J_PILES) } : { ko: withPiles(J_PILES) }));

  check("28j. A GO-TO OUT OF A BERTH 2.9 m OFF THE PIER, IN A SET, PAST A PILE BEYOND HER OWN WATER: the route that ships "
        + "keeps THE STANDOFF off every pile and the plan says nothing (was: 16.3 m off one in a 19.5 m standoff, and "
        + "said). In calm water the same berth says nothing",
        () => {
          const set = jGo(STD), calm = jGo(0);
          return offRoute(J_PILES, J_BERTH, set) >= STD - TOL && same(said(set), quiet(STD))
              && offRoute(J_PILES, J_BERTH, calm) >= BUF - TOL && same(said(calm), quiet(BUF));
        },
        () => { const set = jGo(STD), calm = jGo(0);
                return "in a set " + JSON.stringify(said(set)) + " " + offRoute(J_PILES, J_BERTH, set).toFixed(2) + " m off a pile"
                       + " | calm " + JSON.stringify(said(calm)) + " " + offRoute(J_PILES, J_BERTH, calm).toFixed(2) + " m"; });

  // Two berths at one pier and four piles. Out of the east berth her way passed 2.3 m off a pile; into the west one,
  // 13.1 m off another; and out of the west one the search found a way only at the buffer.
  const K_PILES = [[19, 62], [-29, 103], [-61, 71], [53, 54]], K_EAST = LL(48, 46.5), K_WEST = LL(-21, 46.5), K_OFF = LL(-41, 320);
  const kPlan = (from, wps) => planned(withPiles(K_PILES), () => P.routePlan(from, wps, true, STD));

  check("28k. ⚠ TWO BERTHS AT ONE PIER AMONG FOUR PILES, IN A SET: out of the east berth her way is 3 m or more off every "
        + "pile (was 2.3 m off one, and said), and a plan out of it, into the west one, out again and into the east one "
        + "has no leg that does not pass the gate's law; so has a transit from a berth behind the row of piles to another "
        + "20 m along the pier (was: out through the row and in through it again, 2 legs of its route counted)",
        () => {
          const clean = (r) => !r.error && r.unclear === 0 && r.unclearLegs === 0 && r.unclearM === null;
          const row = planned(ROW, () => P.routePlan(LL(-10, 47), [LL(10, 47)], true, STD));
          return offRoute(K_PILES, K_EAST, kPlan(K_EAST, [K_OFF])) >= BUF - TOL
              && [[K_EAST, [K_OFF]], [K_OFF, [K_WEST]], [K_EAST, [K_OFF, K_WEST]], [K_OFF, [K_WEST, K_OFF]], [K_OFF, [K_WEST, K_OFF, K_EAST]]]
                   .every(([from, wps]) => clean(kPlan(from, wps)))
              && clean(row) && offRoute(ROW_PILES, LL(-10, 47), row) >= BUF - TOL;
        },
        () => { const s = (r) => JSON.stringify(said(r)), row = planned(ROW, () => P.routePlan(LL(-10, 47), [LL(10, 47)], true, STD));
                return "out " + s(kPlan(K_EAST, [K_OFF])) + " " + offRoute(K_PILES, K_EAST, kPlan(K_EAST, [K_OFF])).toFixed(2) + " m off a pile | in "
                       + s(kPlan(K_OFF, [K_WEST])) + " | out and in " + s(kPlan(K_EAST, [K_OFF, K_WEST])) + " | in and out again "
                       + s(kPlan(K_OFF, [K_WEST, K_OFF])) + " | ... and into the east berth " + s(kPlan(K_OFF, [K_WEST, K_OFF, K_EAST]))
                       + " | berth to berth behind the row " + s(row) + " " + offRoute(ROW_PILES, LL(-10, 47), row).toFixed(2) + " m off a pile"; });

  // A berth 2 m off the pier among five piles. The buffer's own gate patched her way out until its splice cap gave the
  // route up, and the search's own shipped, 2.72 m off a pile. Then the same berth in a basin whose only way out is 20 m
  // wide: narrower than two standoffs, so in a set the search finds her way only at the buffer.
  const L_PILES = [[-26, 53.1], [-20.5, 66.3], [-18.6, 52.2], [-35.9, 77], [-45.2, 76.9]], L_BERTH = LL(-21.1, 48), L_GOAL = LL(163, 320);
  const L_OPEN = withPiles(L_PILES);
  const L_BASIN = { ...L_OPEN, polys: [...PIER.polys, landRect(-210, 30, 210, 40), landRect(-210, 30, -200, 160), landRect(200, 30, 210, 160),
                                       landRect(-210, 150, 23, 160), landRect(43, 150, 210, 160)] };
  const lGo = (ko, std) => planned(ko, () => P.planNogoRoute(L_BERTH, L_GOAL, std ? { standoffM: std, ko } : { ko }));
  const lPlan = (ko, std) => planned(ko, () => P.routePlan(L_BERTH, [L_GOAL], true, std));

  check("28l. ⚠ A BERTH AMONG FIVE PILES, WHERE THE STANDOFF IS NO MORE THAN THE BUFFER: the route that ships is 3 m or more "
        + "off every pile and the plan says nothing, a Go-To and a transit alike (was: the buffer's own gate gave her way "
        + "out up at its splice cap, and the search's own shipped 2.72 m off a pile, said). In a basin whose only way out "
        + "is narrower than two standoffs, in a set, the search finds that way only at the buffer: 1 leg inside the "
        + "standoff, its route 3 m or more off every pile, and no leg of it unclear",
        () => {
          const calm = lGo(L_OPEN, 0), set = lGo(L_BASIN, STD), bare = planned({ ...L_BASIN, points: [] }, () => P.routePlan(L_BERTH, [L_GOAL], true, STD));
          const found = (std) => ({ inside: 1, unclear: 0, legs: 0, m: null, std, buf: BUF });
          return offRoute(L_PILES, L_BERTH, calm) >= BUF - TOL && same(said(calm), quiet(BUF))
              && same(said(lPlan(L_OPEN, BUF)), none(BUF)) && offRoute(L_PILES, L_BERTH, lPlan(L_OPEN, BUF)) >= BUF - TOL
              // (the basin alone: found only at the buffer, and its own route keeps it)
              && same(said(bare), found(STD))
              && same(said(set), { inside: true, unclear: 0, m: null, std: STD, buf: BUF }) && offRoute(L_PILES, L_BERTH, set) >= BUF - TOL
              && same(said(lPlan(L_BASIN, STD)), found(STD)) && offRoute(L_PILES, L_BERTH, lPlan(L_BASIN, STD)) >= BUF - TOL;
        },
        () => { const calm = lGo(L_OPEN, 0), set = lGo(L_BASIN, STD);
                return "calm " + JSON.stringify(said(calm)) + " " + offRoute(L_PILES, L_BERTH, calm).toFixed(2) + " m off a pile"
                       + " | a transit " + JSON.stringify(said(lPlan(L_OPEN, BUF))) + " | the basin alone "
                       + JSON.stringify(said(planned({ ...L_BASIN, points: [] }, () => P.routePlan(L_BERTH, [L_GOAL], true, STD))))
                       + " | the basin, a Go-To " + JSON.stringify(said(set)) + " " + offRoute(L_PILES, L_BERTH, set).toFixed(2)
                       + " m | the basin, a transit " + JSON.stringify(said(lPlan(L_BASIN, STD))); });

  // ── WHAT A PLAN SAYS OF A ROUTE NO GATE CAN MEND (the belt, through a seam) ───────────────────────────────────────────────
  // Since item 54 the search's own route passes the gate's law at its ends, so no world the search itself plans in is
  // known to ship a leg that does not. The count is kept all the same, and held here through a seam: `opts.search`
  // (planNogoRoute) and `ropts.search` (routePlan) stand in for the search, so a route no gate can mend is made to ship.
  // THE WALL of 28e. A leg straight through it 300 m east of the gap: the gate's patch through the gap is too long to
  // take. A leg through the gap: no patch at the standoff exists.
  const straight = (a, b) => [{ lat: b.lat, lon: b.lon }];
  const onlyAtBuffer = (a, b, ref, ko, r) => (r > BUF + 0.05 ? null : [{ lat: b.lat, lon: b.lon }]);
  const W_S = LL(300, -200), W_N = LL(300, 220), G_S = LL(0, -200), G_N = LL(0, 220);
  const seamGo = (from, to, std, search, more) => said(planned(WALL, () => P.planNogoRoute(from, to,
    { ko: WALL, search, ...(std ? { standoffM: std } : {}), ...(more || {}) })));
  const seamPlan = (ko, from, wps, std, search, all) => said(planned(ko, () => P.routePlan(from, wps, all !== false, std, null, { search })));
  const go1 = (m, std) => ({ inside: true, unclear: 1, m, std, buf: BUF });
  const k = (inside, unclear, legs, m, std = STD) => ({ inside, unclear, legs, m, std, buf: BUF });

  check("28m. ⚠ A GO-TO WHOSE ROUTE NO GATE CAN MEND SAYS SO (planNogoRoute, the search stood in for): a leg through the "
        + "wall ships, and the plan says inside the standoff, 1 leg, lacking THE BUFFER - in a set, for a maneuver, and in "
        + "calm water, where the standoff is no more than the buffer; a leg through the gap in a set, 1 leg lacking THE "
        + "STANDOFF; the same leg found only at the buffer is inside the standoff with nothing unclear; found only at the "
        + "buffer AND through the wall, inside once, 1 leg lacking the buffer; and through the gap in calm water, nothing",
        () => same(seamGo(W_S, W_N, STD, straight), go1(BUF, STD)) && same(seamGo(W_S, W_N, STD, straight, { maneuver: true }), go1(BUF, STD))
           && same(seamGo(W_S, W_N, 0, straight), go1(BUF, BUF))
           && same(seamGo(G_S, G_N, STD, straight), go1(STD, STD))
           && same(seamGo(G_S, G_N, STD, onlyAtBuffer), { inside: true, unclear: 0, m: null, std: STD, buf: BUF })
           && same(seamGo(W_S, W_N, STD, onlyAtBuffer), go1(BUF, STD))
           && same(seamGo(G_S, G_N, 0, straight), quiet(BUF)),
        () => "the wall, in a set " + JSON.stringify(seamGo(W_S, W_N, STD, straight)) + " | a maneuver "
              + JSON.stringify(seamGo(W_S, W_N, STD, straight, { maneuver: true })) + " | calm " + JSON.stringify(seamGo(W_S, W_N, 0, straight))
              + " | the gap, in a set " + JSON.stringify(seamGo(G_S, G_N, STD, straight)) + " | found only at the buffer "
              + JSON.stringify(seamGo(G_S, G_N, STD, onlyAtBuffer)) + " | ... and through the wall " + JSON.stringify(seamGo(W_S, W_N, STD, onlyAtBuffer))
              + " | the gap, calm " + JSON.stringify(seamGo(G_S, G_N, 0, straight)));

  check("28n. ... AND A PLAN'S TRANSIT LEGS THE SAME (routePlan): a transit through the wall in a set counts the leg inside "
        + "the standoff ONCE, says it is 1 leg on 1 of the plan's legs, lacking the buffer - with a second leg in open "
        + "water after it, still 1; the approach to a survey line the same; in calm water the same; through the gap, "
        + "lacking the standoff; and a leg found only at the buffer whose route is then given up is inside ONCE, never 2",
        () => same(seamPlan(WALL, W_S, [W_N], STD, straight), k(1, 1, 1, BUF))
           && same(seamPlan(WALL, W_S, [W_N, LL(900, 220)], STD, straight), k(1, 1, 1, BUF))
           && same(seamPlan(WALL, W_S, [W_N, LL(900, 220)], STD, straight, false), k(1, 1, 1, BUF))
           && same(seamPlan(WALL, W_S, [W_N], BUF, straight), k(1, 1, 1, BUF, BUF))
           && same(seamPlan(WALL, G_S, [G_N], STD, straight), k(1, 1, 1, STD))
           && same(seamPlan(WALL, W_S, [W_N], STD, onlyAtBuffer), k(1, 1, 1, BUF))
           && same(seamPlan(WALL, G_S, [G_N], STD, onlyAtBuffer), k(1, 0, 0, null)),
        () => "a transit " + JSON.stringify(seamPlan(WALL, W_S, [W_N], STD, straight)) + " | two legs "
              + JSON.stringify(seamPlan(WALL, W_S, [W_N, LL(900, 220)], STD, straight)) + " | an approach "
              + JSON.stringify(seamPlan(WALL, W_S, [W_N, LL(900, 220)], STD, straight, false)) + " | calm "
              + JSON.stringify(seamPlan(WALL, W_S, [W_N], BUF, straight)) + " | the gap " + JSON.stringify(seamPlan(WALL, G_S, [G_N], STD, straight))
              + " | the wall, found only at the buffer " + JSON.stringify(seamPlan(WALL, W_S, [W_N], STD, onlyAtBuffer))
              + " | the gap, found only at the buffer " + JSON.stringify(seamPlan(WALL, G_S, [G_N], STD, onlyAtBuffer)));

  // (the wall with a second piece of land south of it, between her and the target: a route out across the wall, along
  //  its far side and back across has two legs no gate can mend, and no prune can cut the corners between them)
  const WALL_T = { ...WALL, polys: [...WALL.polys, landRect(440, -2000, 460, 0)] };
  const overAndBack = (a, b) => [LL(300, 120), LL(600, 120), { lat: b.lat, lon: b.lon }];
  // (the gap's leg found only at the buffer, every other leg straight)
  const gapAtBuffer = (a, b, ref, ko, r) => (Math.abs(F.toEN(a).e) < 1 && Math.abs(F.toEN(b).e) < 1 ? onlyAtBuffer(a, b, ref, ko, r) : straight(a, b));

  check("28o. ⚠ A PLAN OF SEVERAL LEGS SAYS THE LEAST CLEARANCE NOT KEPT, AND COUNTS EACH LEG ONCE (routePlan): a leg through "
        + "the wall (lacking the buffer) and a leg through the gap (lacking the standoff) make 2 legs inside the standoff, "
        + "2 of them the planner's own, and THE BUFFER is what is said - also where the leg lacking the standoff comes "
        + "first; two legs through the gap, lacking the standoff; a leg the search found only at the buffer and a leg "
        + "through the wall make 2 inside, 1 of them the planner's own; and ONE plan leg whose route crosses the wall "
        + "twice (out, along its far side, and back) is 1 leg inside the standoff, on 1 plan leg, with 2 legs of its "
        + "route counted",
        () => same(seamPlan(WALL, W_S, [W_N, G_N, G_S], STD, straight), k(2, 2, 2, BUF))
           && same(seamPlan(WALL, G_S, [G_N, W_N, W_S], STD, straight), k(2, 2, 2, BUF))
           && same(seamPlan(WALL, G_S, [G_N, G_S], STD, straight), k(2, 2, 2, STD))
           && same(seamPlan(WALL, G_S, [G_N, W_N, W_S], STD, gapAtBuffer), k(2, 1, 1, BUF))
           && same(seamPlan(WALL_T, W_S, [LL(600, -200)], STD, overAndBack), k(1, 2, 1, BUF)),
        () => "the wall then the gap " + JSON.stringify(seamPlan(WALL, W_S, [W_N, G_N, G_S], STD, straight)) + " | the gap then the wall "
              + JSON.stringify(seamPlan(WALL, G_S, [G_N, W_N, W_S], STD, straight)) + " | the gap twice "
              + JSON.stringify(seamPlan(WALL, G_S, [G_N, G_S], STD, straight)) + " | the gap at the buffer, then the wall "
              + JSON.stringify(seamPlan(WALL, G_S, [G_N, W_N, W_S], STD, gapAtBuffer)) + " | over the wall and back "
              + JSON.stringify(seamPlan(WALL_T, W_S, [LL(600, -200)], STD, overAndBack)));

  // ── A LOCAL TRACK LAID AFTER THE LANE PASS (item 54 of the plan of 2027-01-01) ──────────────────────────────────────────
  // A wall with a 60 m gap 260 m east of her line, and a track through the gap. The seam's route crosses the wall by a
  // short leg the gate cannot patch; the track replaces that stretch. A second wall with no gap is crossed by another
  // short leg that no track replaces.
  const T_ONE = { polys: [landRect(-2000, 0, 230, 20), landRect(290, 0, 2000, 20)], lines: [], points: [], marks: [], sys: [], chans: [] };
  const T_TWO = { ...T_ONE, polys: [...T_ONE.polys, landRect(-2000, 900, 2000, 920)] };
  // ... and a pile 10 m off her last leg, beyond the second wall: clear at the buffer, inside a 19.5 m standoff.
  const T_THREE = { ...T_TWO, points: [{ e: 210, n: 1100, r: 0, kind: "a pile" }] };
  const T_S = LL(-200, -600), T_G1 = LL(200, 600), T_G2 = LL(200, 1200);
  const T_TRACK = { id: "gap", name: "the gap", said: "through the gap",
                    pts: [LL(-150, -480), LL(180, -160), LL(260, -40), LL(260, 60), LL(180, 180), LL(150, 480)] };
  const overOne = () => [LL(0, -50), LL(0, 70), T_G1].map((p) => ({ lat: p.lat, lon: p.lon }));
  const overTwo = () => [LL(0, -50), LL(0, 70), LL(200, 600), LL(200, 850), LL(200, 980), T_G2].map((p) => ({ lat: p.lat, lon: p.lon }));
  const trackGo = (ko, to, search, std, tracks) => planned(ko, () => P.planNogoRoute(T_S, to,
    { ko, search, localTracks: tracks, ...(std ? { standoffM: std } : {}) }));
  const onTrack = (r) => !r.error && !!r.tracks && r.tracks.taken.length === 1 && T_TRACK.pts.every((t) => r.route.some((p) => F.distTo(p, t) < 0.5));
  const tSaid = (r) => (r.error ? { error: r.error } : { inside: r.insideStandoff, unclear: r.unclear, m: r.unclearM });

  check("28p. ⚠ THE ROUTE WITH A LOCAL TRACK IN IT IS ASKED AGAIN: the track is laid after the lane pass, and a leg it "
        + "replaced is no longer counted. Over one wall the route without the track has 1 leg lacking the buffer; with "
        + "the track through the gap it has none, and the plan says nothing. Over two walls it has 2 without the track "
        + "and 1 with it, still lacking THE BUFFER in a set (was: the count of the route before the track, 2). IT IS "
        + "ASKED AT THE CLEARANCE THE ROUTE WAS FOUND AT: with a pile 10 m off her last leg, in a set the route with the "
        + "track has 2 legs that do not pass, and in calm water 1",
        () => same(tSaid(trackGo(T_THREE, T_G2, overTwo, STD, [])), { inside: true, unclear: 3, m: BUF })
           && onTrack(trackGo(T_THREE, T_G2, overTwo, STD, [T_TRACK]))
           && same(tSaid(trackGo(T_THREE, T_G2, overTwo, STD, [T_TRACK])), { inside: true, unclear: 2, m: BUF })
           && same(tSaid(trackGo(T_THREE, T_G2, overTwo, 0, [T_TRACK])), { inside: true, unclear: 1, m: BUF })
           && [0, STD].every((std) =>
          same(tSaid(trackGo(T_ONE, T_G1, overOne, std, [])), { inside: true, unclear: 1, m: BUF })
          && onTrack(trackGo(T_ONE, T_G1, overOne, std, [T_TRACK]))
          && same(tSaid(trackGo(T_ONE, T_G1, overOne, std, [T_TRACK])), { inside: false, unclear: 0, m: null })
          && same(tSaid(trackGo(T_TWO, T_G2, overTwo, std, [])), { inside: true, unclear: 2, m: BUF })
          && onTrack(trackGo(T_TWO, T_G2, overTwo, std, [T_TRACK]))
          && same(tSaid(trackGo(T_TWO, T_G2, overTwo, std, [T_TRACK])), { inside: true, unclear: 1, m: BUF })),
        () => [0, STD].map((std) => (std ? "in a set: " : "calm: ") + "one wall " + JSON.stringify(tSaid(trackGo(T_ONE, T_G1, overOne, std, [])))
              + ", with the track " + JSON.stringify(tSaid(trackGo(T_ONE, T_G1, overOne, std, [T_TRACK])))
              + (onTrack(trackGo(T_ONE, T_G1, overOne, std, [T_TRACK])) ? " (taken)" : " (NOT taken)")
              + "; two walls " + JSON.stringify(tSaid(trackGo(T_TWO, T_G2, overTwo, std, [])))
              + ", with the track " + JSON.stringify(tSaid(trackGo(T_TWO, T_G2, overTwo, std, [T_TRACK])))).join(" || ")
              + " || the pile, in a set: " + JSON.stringify(tSaid(trackGo(T_THREE, T_G2, overTwo, STD, []))) + ", with the track "
              + JSON.stringify(tSaid(trackGo(T_THREE, T_G2, overTwo, STD, [T_TRACK]))) + ", and calm "
              + JSON.stringify(tSaid(trackGo(T_THREE, T_G2, overTwo, 0, [T_TRACK]))));
}

console.log("");
console.log(fails ? (fails + " CHECK(S) FAILED of " + ran) : ("all " + ran + " checks pass"));
process.exit(fails ? 1 : 0);
