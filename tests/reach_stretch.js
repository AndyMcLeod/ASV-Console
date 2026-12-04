// tests/reach_stretch.js - ONE STRETCH AT FAULT COSTS HER THAT STRETCH ALONE (2026-12-04; phase 3 of "chart first, buoys
// by role", the plan Andy approved on 2026-12-03: judge each stretch, not the whole route).
//
// routing.js channelLaneRoute judges the keep-right lane - a buoyed reach, a river's channel, a natural channel - on the
// route that ships against the route without it, and until now a fault anywhere on it cost her the lane for the WHOLE
// route: replayed, his Go-To of 2026-12-03 down the Piscataqua lost keep-right in every buoyed reach on it for one turn.
// Now, where the judge says where the fault is, the lane is laid again without the stretch nearest it (buoyedReachLane
// `noReach`, within REACH_FAULT_M of the water that stretch moves her through, its ease in and out included) and judged
// again, REACH_DROP_ROUNDS times; the first laying the judge passes ships, the stretches left out named on the Intent card
// (`how.reachCut`) and the lane PARTIAL. Where none passes, the lane is not kept, as before. passage.js keepStandoff asks
// the same once (`relay`) where its re-gate at the standoff leaves a mark wrong.
//
// THE WORLD: natural_channel 15's - two rivers in line (A: n -3600..-1500, B: n -100..2000, 400 m wide, a basin 800 m
// wide between), her route up e -100 and bending to starboard past a breakwater out from the east beyond B's end - with
// three marks down EACH river, so each is a buoyed reach. In some placements of the breakwater what the smoothing and the
// gate make of the bend is a route the judge refuses: a turn the lane's own, or a graze.
//
//   node tests/reach_stretch.js      # exit 0 = pass, 1 = fail   (stdlib Node)

// --- crash guard: a throw outside a check() must still REPORT ------------------------
function __crash(e) {
  console.log("  FAIL 0. the suite itself CRASHED before finishing - " +
              ((e && e.stack) ? e.stack.split("\n").slice(0, 3).join(" | ") : e));
  console.log("\n1 CHECK(S) FAILED (crashed before finishing)");
  process.exit(1);
}
process.on("uncaughtException", __crash);
process.on("unhandledRejection", __crash);

const fs = require("fs");
const path = require("path");
const APP = process.env.ASV_APP || path.join(__dirname, "..");
const JS = (f) => path.join(APP, "static", "js", f);
const { planeFrame } = require(JS("geodesy.js"));
const { bbOf } = require(JS("geometry.js"));
const K = require(JS("keepouts.js"));
const R = require(JS("routing.js"));
const P = require(JS("passage.js"));
const H = fs.readFileSync(process.env.ASV_HTML || path.join(APP, "static", "asv.html"), "utf8").split("\r\n").join("\n");

let fails = 0, ran = 0;
function check(name, cond, detail) {
  ran++;
  let ok, note;
  try { ok = !!cond(); } catch (e) { ok = false; note = "threw " + (e && e.message); }
  let d = "";
  try { d = detail ? detail() : ""; } catch (e) { d = "detail threw " + (e && e.message); }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (d || note ? "   [" + [d, note].filter(Boolean).join("; ") + "]" : ""));
  if (!ok) fails++;
}
const grab = (name) => {
  const st = H.indexOf("function " + name + "(");
  if (st < 0) throw new Error("function " + name + " not found in the page (renamed?)");
  let k = H.indexOf("{", H.indexOf(")", st)), dp = 0;
  for (;;) { const c = H[k]; if (c === "{") dp++; else if (c === "}") { dp--; if (!dp) break; } k++; }
  return H.slice(st, k + 1);
};
const f1 = (x) => (x == null ? "null" : x.toFixed(1));
const near = (x, want, tol = 0.6) => x != null && Math.abs(x - want) <= tol;

const F = planeFrame({ lat: 43.07, lon: -70.71 }), ll = (e, n) => F.fromEN(e, n), BUF = 3;
const rect = (e0, n0, e1, n1) => [{ e: e0, n: n0 }, { e: e1, n: n0 }, { e: e1, n: n1 }, { e: e0, n: n1 }];
const land = (ring, kind) => ({ ring, bb: bbOf(ring), kind: kind || "land" });
const mark = (e, n, side, num, sys, fixed) => (fixed ? { e, n, side, num, sys, fixed: true } : { e, n, side, num, sys });
const RED = 1, GREEN = -1;
const model = (o) => ({ polys: o.polys || [], lines: o.lines || [], points: o.points || [], marks: o.marks || [], sys: K.markSystems(o.marks || []),
                        chans: o.chans || [], restricted: o.restricted || [] });
const lane = (w, base, opts) => { const r = R.channelLaneRoute(base.map((p) => ll(p.e, p.n)), F, w, BUF, opts || {});
  r.track = r.route.map((p) => F.toEN(p)); return r; };
const eAtN = (t, nq) => { for (let i = 1; i < t.length; i++) { const a = t[i - 1], b = t[i];
  if ((a.n - nq) * (b.n - nq) <= 0 && a.n !== b.n) return a.e + (b.e - a.e) * (nq - a.n) / (b.n - a.n); } return null; };
const es = (r, ns) => ns.map((n) => f1(eAtN(r.track, n))).join(", ");
const howOf = (r) => ["pairs", "charted", "narrow", "reach", "natural", "gaps"].filter((f) => r.how && r.how[f]).join("+") || "-";
const cutOf = (r) => JSON.stringify(((r.how && r.how.reachCut) || []).map((c) => ({ ...F.toEN(c), why: c.why, name: c.name }))
  .map((c) => ({ e: Math.round(c.e), n: Math.round(c.n), why: c.why, name: c.name })));

const WALL_RIVERS = [land(rect(-900, -3600, -200, -1500)), land(rect(200, -3600, 900, -1500)), land(rect(-900, -1500, -400, -100)), land(rect(400, -1500, 900, -100)),
                     land(rect(-900, -100, -200, 2000)), land(rect(200, -100, 900, 2000))];
const MK_A = [mark(-150, -3050, GREEN, 1, "able rock"), mark(190, -2550, RED, 2, "baker light", true), mark(-150, -2050, GREEN, 3, "cast ledge")];
const MK_B = [mark(-150, 300, GREEN, 5, "dog ledge"), mark(190, 800, RED, 6, "east light", true), mark(-150, 1300, GREEN, 7, "fox rock")];
const MK = [...MK_A, ...MK_B];
// the breakwater out from the east, its end `off` m from her route, which bends `deg` to starboard round it beyond n0
const baseOf = (off, deg, n0) => { const th = deg * Math.PI / 180, L = 3000, nb = n0 + 12 + off;
  return [{ e: -100, n: -5000 }, { e: -100, n: nb }, { e: -100 + L * Math.sin(th), n: nb + L * Math.cos(th) }]; };
const worldOf = (off, n0, marks) => model({ polys: WALL_RIVERS.concat([land(rect(-100 + off, n0, 900, n0 + 12), "a breakwater")]), marks: marks || MK });
const wallCase = (off, deg, n0, marks) => lane(worldOf(off, n0, marks), baseOf(off, deg, n0));
// river A's reach laned (82.5: three quarters across to starboard), river B's; her own route is e -100
const A_ON = (r) => near(eAtN(r.track, -2800), 82.5) && near(eAtN(r.track, -2500), 82.5);
const B_ON = (r) => near(eAtN(r.track, 550), 82.5) && near(eAtN(r.track, 1050), 82.5);
const B_OFF = (r) => near(eAtN(r.track, 550), -100) && near(eAtN(r.track, 1050), -100);
const A_OFF = (r) => near(eAtN(r.track, -2800), -100) && near(eAtN(r.track, -2500), -100);
const ST = [-2800, -2500, -800, 550, 1050];

// ── 1. the turn past B's end costs B's reach, not A's ───────────────────────────────────────────────────────────────
{
  const turn = wallCase(10, 43, 2450), graze = wallCase(10, 38, 2550), fine = wallCase(8, 38, 2450);
  const c = (turn.how && turn.how.reachCut) || [];
  check("1. ONE STRETCH AT FAULT COSTS HER THAT STRETCH ALONE: where the lane of both reaches is refused for a turn at the bend "
        + "past river B's end - a turn the lane's own - the lane ships with river A's reach laned and river B her route as "
        + "planned; the lane is PARTIAL and says so (how.gaps), and the stretch left out is named: one, a turn, found at the bend",
        () => A_ON(turn) && B_OFF(turn) && turn.lane && turn.partial && !!turn.how.reach && !!turn.how.gaps
              && c.length === 1 && c[0].why === "turn" && c[0].name === null && F.toEN(c[0]).n > 2000,
        () => es(turn, ST) + " (" + howOf(turn) + ", partial " + turn.partial + ", cut " + cutOf(turn) + ")");
  check("1b. ... A GRAZE THE SAME: where the judge refuses both reaches for a graze at the bend, A's reach ships and B is "
        + "her route as planned",
        () => A_ON(graze) && B_OFF(graze) && !!graze.how.reach && (graze.how.reachCut || []).length === 1 && graze.how.reachCut[0].why === "graze",
        () => es(graze, ST) + " (" + howOf(graze) + ", cut " + cutOf(graze) + ")");
  check("1c. ... and a placement the judge has no quarrel with ships BOTH reaches and names no stretch (the control: the "
        + "fixtures above fail for what they are, not for the breakwater being there)",
        () => A_ON(fine) && B_ON(fine) && !!fine.how.reach && !fine.partial && (fine.how.reachCut || []).length === 0,
        () => es(fine, ST) + " (" + howOf(fine) + ", partial " + fine.partial + ", cut " + cutOf(fine) + ")");
}

// ── 2. buoyedReachLane `noReach`: which stretch a fault takes ────────────────────────────────────────────────────────
{
  const off = 10, deg = 43, n0 = 2450, w = worldOf(off, n0), base = baseOf(off, deg, n0).map((p) => ll(p.e, p.n));
  const passed = R.markPassRoute(base, F, w, BUF, {});
  const reach = (noReach) => { const x = R.buoyedReachLane(passed.path, F, w, BUF, { marks: passed.marks, noReach }); x.track = x.path.map((p) => F.toEN(p)); return x; };
  const st = (x) => (A_ON(x) ? "A" : "-") + (B_ON(x) ? "B" : "-");
  const none = reach(), inB = reach([{ e: 82, n: 800 }]), inA = reach([{ e: 82, n: -2550 }]);
  // the bend's own fault, 1,160 m past B's last cross-section (n 1300) - and within its ease out (B's offset 182.5 m,
  // eased off at LANE_SLEW: some 520 m)
  const bend = reach([{ e: -96, n: 2462 }]);
  check("2. A FAULT TAKES THE STRETCH NEAREST IT (buoyedReachLane `noReach`): a fault in river B leaves A laid and B not, one "
        + "in A the reverse, none leaves both; `cut` counts each",
        () => st(none) === "AB" && none.cut === 0 && st(inB) === "A-" && inB.cut === 1 && st(inA) === "-B" && inA.cut === 1
              && B_OFF(inB) && A_OFF(inA),
        () => "none " + st(none) + "/" + none.cut + "; in B " + st(inB) + "/" + inB.cut + "; in A " + st(inA) + "/" + inA.cut);
  check("2b. ... MEASURED FROM THE WATER THE STRETCH MOVES HER THROUGH, its ease in and out included: the turn at the bend, "
        + "1,160 m past B's last cross-section and within its ease out and REACH_FAULT_M, takes B (measured from the "
        + "cross-sections alone it was no stretch's, and the turn cost her both reaches)",
        () => st(bend) === "A-" && bend.cut === 1 && Math.hypot(-96 - -100, 2462 - 1300) > R.REACH_FAULT_M,
        () => "the bend's fault: " + st(bend) + "/" + bend.cut);
  // (her path is e -100: a fault 990 m abeam of B's middle is within REACH_FAULT_M of B, 1010 m is not - nor of A, 3 km off)
  const at990 = reach([{ e: -1090, n: 800 }]), at1010 = reach([{ e: -1110, n: 800 }]);
  check("2c. ... WITHIN REACH_FAULT_M (1000 m) and no further: a fault 990 m abeam of river B takes it, one 1010 m abeam "
        + "takes nothing",
        () => R.REACH_FAULT_M === 1000 && st(at990) === "A-" && at990.cut === 1 && st(at1010) === "AB" && at1010.cut === 0,
        () => "990 m: " + st(at990) + "/" + at990.cut + "; 1010 m: " + st(at1010) + "/" + at1010.cut);
  const twice = reach([{ e: 82, n: 800 }, { e: 82, n: 800 }]), each = reach([{ e: 82, n: 800 }, { e: 82, n: -2550 }]);
  check("2d. ... EACH FAULT IN TURN TAKES THE NEAREST STILL LAID: the same fault twice takes B and then nothing (A is 3 km "
        + "from it); a fault in each takes both, and no lane is left",
        () => st(twice) === "A-" && twice.cut === 1 && each.cut === 2 && each.used === false,
        () => "twice " + st(twice) + "/" + twice.cut + "; one in each " + st(each) + "/" + each.cut + " used " + each.used);
  // (a fault in the basin between them, at n -800: some 580 m from B's ease in and 730 m from A's ease out - within reach
  // of both)
  const between1 = reach([{ e: -100, n: -800 }]), between2 = reach([{ e: -100, n: -800 }, { e: -100, n: -800 }]);
  check("2e. ... AND NOT ONE ALREADY GONE: a fault between the two reaches, within reach of both, takes the nearer (B, by its "
        + "ease in) and, said again, THE OTHER - and no lane is left",
        () => st(between1) === "A-" && between1.cut === 1 && between2.cut === 2 && between2.used === false,
        () => "once " + st(between1) + "/" + between1.cut + "; twice " + st(between2) + "/" + between2.cut + " used " + between2.used);
}

// ── 3. where no stretch is to blame, the lane is not kept, as before ────────────────────────────────────────────────
{
  const stuck = wallCase(10, 38, 2250), old = lane(worldOf(10, 2250), baseOf(10, 38, 2250), { marks: false });
  check("3. WHERE LEAVING THE STRETCH OUT DOES NOT ANSWER THE FAULT, THE LANE AS IT WAS: at a placement where the bend still "
        + "grazes with B left out and A alone laid (4 km from it), no further stretch is near the fault and the lane is not "
        + "kept - neither reach laned, no reach claimed, and no stretch said to be cut from a lane that does not ship",
        () => A_OFF(stuck) && B_OFF(stuck) && !stuck.how.reach && (stuck.how.reachCut || []).length === 0
              // (and no relay is offered of a lane that does not ship: passage.js keepStandoff would ship it unasked)
              && stuck.relay(F.toEN(ll(190, 800)), "standoff", "east light 6") === null,
        () => es(stuck, ST) + " (" + howOf(stuck) + ", cut " + cutOf(stuck) + "; old " + howOf(old) + "; relay "
              + (stuck.relay(F.toEN(ll(190, 800)), "standoff", "east light 6") === null ? "null" : "offered") + ")");
}

// ── 4. the standoff's relay (passage.js keepStandoff) ───────────────────────────────────────────────────────────────
{
  const fine = wallCase(8, 38, 2450);
  const rB = fine.relay ? fine.relay({ e: 190, n: 800 }, "standoff", "east light 6") : null;
  if (rB) rB.track = rB.route.map((p) => F.toEN(p));
  const far = fine.relay ? fine.relay({ e: -100, n: 6000 }, "standoff", null) : "no relay";
  check("4. WHERE THE RE-GATE AT THE STANDOFF LEAVES A MARK WRONG (`relay`, passage.js keepStandoff): the lane laid again "
        + "without the stretch nearest that mark - river B's - and judged: A's reach ships, B is her route as planned, and "
        + "the stretch is named for the mark (\"standoff\"); a mark no stretch is near gives nothing (null), and keepStandoff "
        + "ships the route without the lane, as before",
        () => rB && A_ON(rB) && B_OFF(rB) && !!rB.how.reach && rB.how.reachCut.length === 1 && rB.how.reachCut[0].why === "standoff"
              && rB.how.reachCut[0].name === "east light 6" && rB.withoutReach && far === null,
        () => (rB ? es(rB, ST) + " (" + howOf(rB) + ", cut " + cutOf(rB) + ")" : "relay gave " + rB) + "; far: " + far);
}

// ── 5. what the Intent card says ────────────────────────────────────────────────────────────────────────────────────
{
  const at = ll(-96, 2462), L = (q) => Math.abs(q.lat).toFixed(4) + " N " + Math.abs(q.lon).toFixed(4) + " W";
  const one = P.reachCutWhy({ reachCut: [{ ...at, why: "turn", name: null }] });
  const two = P.reachCutWhy({ reachCut: [{ ...at, why: "wrong", name: "dog ledge 5" }, { ...at, why: "standoff", name: null }] });
  const kinds = ["crossed", "graze", "abandoned"].map((why) => P.reachCutWhy({ reachCut: [{ ...at, why, name: null }] })[0].s);
  check("5. reachCutWhy SAYS EACH STRETCH LEFT OUT, a warning: how many, that her route as planned runs there, and for each "
        + "where its fault was found and what the lane would have done - the mark by name where the fault was a mark; "
        + "nothing where none was left out",
        () => one.length === 1 && one[0].t === "warn"
              && one[0].s === "keep-right lane left out over 1 stretch, her route as planned there - near " + L(at) + ": it would have turned her more sharply than her route without it"
              && two[0].s === "keep-right lane left out over 2 stretches, her route as planned there - near " + L(at) + ": it would have left dog ledge 5 on its wrong hand; near " + L(at) + ": re-gated at the standoff, it left a lateral mark on its wrong hand"
              && kinds[0].endsWith("it would have taken her to the other side of a mark") && kinds[1].endsWith("it would have passed a hazard nearer than its berth")
              && kinds[2].endsWith("the route with it was the worse")
              && P.reachCutWhy({ reachCut: [] }).length === 0 && P.reachCutWhy(null).length === 0,
        () => one[0].s + " || " + two[0].s + " || " + kinds.join(" || "));
  // (a transit's legs may each leave out the stretch at one mark: said alike - the same place, the same fault - said once)
  const far = ll(-96, 1462);
  const same = P.reachCutWhy({ reachCut: [{ ...at, why: "turn", name: null }, { ...far, why: "turn", name: null }, { ...at, why: "turn", name: null },
                                         { ...at, why: "wrong", name: "dog ledge 5" }] });
  check("5c. ... and STRETCHES SAID ALIKE ARE SAID ONCE, with their count - the same place and the same fault; another place, "
        + "or another fault at the same place, its own",
        () => same.length === 1 && same[0].s === "keep-right lane left out over 4 stretches, her route as planned there - near " + L(at)
                + " (2 stretches): it would have turned her more sharply than her route without it; near " + L(far)
                + ": it would have turned her more sharply than her route without it; near " + L(at) + ": it would have left dog ledge 5 on its wrong hand",
        () => same.map((w) => w.s).join(" || "));
  // the card itself (setPlanIntent, run with the page's other names stubbed)
  const intent = grab("setPlanIntent");
  const cardOf = (plan) => {
    const real = { fmtDist: (m) => Math.round(m) + " m", arrivalSay: () => null, channelWhy: () => [], trackWhy: () => [], offshoreWhy: () => [],
                   openWaterWhy: () => [], deepWhy: () => [], reachCutWhy: P.reachCutWhy, chartHandWhy: P.chartHandWhy };
    const sb = new Proxy(real, { has: () => true, get: (t, k) => (k === Symbol.unscopables ? undefined : k in t ? t[k] : k in globalThis ? globalThis[k] : 0),
                                 set: (t, k, v) => { t[k] = v; return true; } });
    // eslint-disable-next-line no-new-func
    const f = new Function("sb", "with (sb) { " + intent + "\nreturn setPlanIntent; }")(sb);
    return f("goto", { routed: true, ...plan }, [{ lat: 0, lon: 0 }], "unsent").why.filter((x) => x.t === "warn").map((x) => x.s);
  };
  const hw = (o) => ({ pairs: false, charted: false, narrow: false, reach: true, natural: false, gaps: true, marks: { kept: 3, wrong: 0, stbd: 1, port: 2 }, ...o });
  const card = cardOf({ lane: true, partial: true, how: hw({ reachCut: [{ ...at, why: "turn", name: null }] }) });
  const none = cardOf({ lane: true, partial: false, how: hw({ gaps: false, reachCut: [] }) });
  check("5b. THE INTENT CARD (setPlanIntent itself, run): \"keeping right, but PARTIAL\" names a stretch the keep-right lane "
        + "was left out of among its causes, and the stretch's own warning follows; with none left out, neither",
        () => card.includes("keeping right, but PARTIAL - some of this route is not laned (a second channel, a stretch handed back to the router, or a stretch the keep-right lane was left out of)")
              && card.includes(one[0].s) && !none.some((s) => /left out/.test(s)),
        () => card.join(" | ") + " || none: " + (none.join(" | ") || "(nothing)"));
}

console.log(fails ? "\n" + fails + " CHECK(S) FAILED of " + ran : "\nall " + ran + " checks passed");
process.exit(fails ? 1 : 0);
