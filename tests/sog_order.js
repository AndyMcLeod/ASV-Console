// tests/sog_order.js - the page's half of a speed ordered OVER THE GROUND, held by the shaft RPM (2026-11-29).
//
// Andy: "The commanded speeds of ASV vessels are a simple simulation of their speed through water. For DriX in both
// configurations a shaft RPM is ordered to match a speed through water that compensates for environmental forcing of
// wind/wave/currents ... Generate an interface that allows the user to select speed over ground and allows the SRPM to
// change in order to achieve the ordered speed. This also works with BEN, but not the [small-class boat]. for [the small-class boat] stay with the
// existing paradigm for now."
//
// The console's half is tests/sog_order.py: the simulator holds the order by changing the shaft RPM. THIS is what the
// page must then get right, because everything it predicts about her was written for a speed commanded through the
// water with the stream added:
//   1-3   static/js/sogorder.js - the same arithmetic as the console's (ONE table with the .py, check 1), a leg ordered
//         over the ground (the Fuel planner's triangle), the shaft's curve;
//   4-5   which keys are over the ground (the operator's whole knots on a hull that says so, on a link that says so -
//         never a named speed, never the small-class boat), the speed THROUGH THE WATER a key is run at (keyTwKn, down
//         her COURSE) and the most it can be (keyTwMaxKn);
//   6     the make-way floor does not raise an order over the ground; a named speed and the small-class boat are
//         floored as before;
//   7     the guard's slow-down is judged THROUGH THE WATER, and which of two keys is the faster (keyFaster);
//   8     the guard's look-ahead walks an order over the ground round a turn (guard.js projectRoute, opts.sog); 8b the
//         page's own guardTrack, into the guard's own assess, hands it the order only on the vessel's word; 8c a boat
//         COMING DOWN to an order is never walked slower than she flies the cut (the simulator's own figures:
//         tests/sog_order.py 9b); 8d the speed a release puts back, in its own model;
//   9     the AIS route clock and the fuel take a leg ordered over the ground at the order, burning at what the shaft
//         made - the modules (9), the page's own fuelProjection, fuelHomeNeed and cpaTrack driven on such a hull
//         (9b-9d), the wait's fastest speed (9e) and the arrival's slow-down (9f);
//   10-11 the interface: the mission card's Shaft and Speed rows, the note under the selectors and the tooltips;
//   12    the wiring.
//
// THE REVIEW OF THE FIRST CUT (2026-11-29, before it was merged) is most of what is new here: the speed asked of the
// COURSE (1, 5); her low as the floor (1, 2, 4, 7); the walk of a boat coming down (8c); the link's own word (4); the
// arrival and the drift-in asked through the water (5, 9f); a role speed over the ground not given the set twice (9e);
// two keys compared in one model (7); sentences the frame can make true (10); a hull not ordered over the ground
// reading exactly as it did (11); and checks 8d, 9b-9d, 10b in place of text the first cut's check 12 only looked for.
//
//   node tests/sog_order.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//
// ASV_HTML and ASV_APP point this at SIDECAR copies for a mutation run, never the real page or modules.
//
// PROVEN BY MUTATION: see the mutant list this suite is run against (the technical manual's GUARDS row has the count).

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
const { V } = require(JS("state.js"));
const SO = require(JS("sogorder.js"));
const G = require(JS("guard.js"));
const F = require(JS("fuel.js"));
const { legGroundMs, KN_TO_MS, routeTrack } = require(JS("targets.js"));
const { slowLaw, speedStep } = require(JS("coast.js"));
const { SPEED_RAMP_KN_S } = require(JS("turns.js"));
const { planeFrame } = require(JS("geodesy.js"));
const { sogHoldKn, sogLeg, shaftRpmFor } = SO;
const { groundVel } = G;
const H = fs.readFileSync(process.env.ASV_HTML || path.join(APP, "static", "asv.html"), "utf8").split("\r\n").join("\n");

function grab(name) {
  const start = H.indexOf("function " + name + "(");
  if (start < 0) throw new Error("test setup: function " + name + " not found (renamed?)");
  let k = H.indexOf("{", start), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(start, k + 1);
}
function grabDecl(name) {
  for (const kw of ["const ", "let "]) {
    const i = H.indexOf(kw + name + " =");
    if (i >= 0) return H.slice(i, H.indexOf(";", i) + 1);
  }
  throw new Error("test setup: declaration " + name + " not found (renamed?)");
}

let fails = 0, ran = 0;
function check(name, cond, detail) {
  ran++;
  let ok = false, err = "";
  try { ok = (typeof cond === "function") ? !!cond() : !!cond; }
  catch (e) { ok = false; err = " THREW " + (e && e.message ? e.message : e); }
  if (typeof detail === "function") { try { detail = detail(); } catch (e) { detail = "detail threw " + e.message; } }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (detail ? "   [" + detail + "]" : "") + err);
  if (!ok) fails++;
}
const KN = 0.514444, near = (a, b, tol) => Math.abs(a - b) <= tol;

// the hull files as the console sends them: its whole knots derived and sent with the vessel (apply_vessel)
function vessel(id) {
  const v = JSON.parse(fs.readFileSync(path.join(APP, "vessels", id + ".json"), "utf8"));
  const lo = v.propulsion.speeds_kn.low, hi = v.propulsion.speeds_kn.high, steps = [];
  for (let n = Math.ceil(lo - 1e-9); n <= Math.floor(hi + 1e-9); n++) steps.push(n);
  v.propulsion.speed_steps_kn = steps;
  return v;
}
const HULLS = { em712: vessel("drix08_em712"), em2040: vessel("drix08"), ben: vessel("ben_cworker4"), small: vessel("zboat_1800hs") };

// ---- the page's world: what its speed functions read, stubbed where it is not the subject
function fakeSelect(title) {
  return { options: [], _v: "", textContent: "", title,
    set innerHTML(x) { this.options = []; this._v = ""; },
    appendChild(o) { this.options.push(o); if (this.options.length === 1) this._v = o.value; },
    get value() { return this._v; },
    set value(x) { this._v = this.options.some(o => o.value === String(x)) ? String(x) : ""; } };
}
const tipOf = (id) => { const m = new RegExp('<(?:select|input type="number") id="' + id + '"[^>]*? title="([^"]*)"').exec(H); if (!m) throw new Error("no " + id);
  // as the browser reads it: a bubble's manual line is &#10; in the markup (tests/tip_brevity.js)
  return m[1].replace(/&#10;/g, "\n").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&"); };
const MARKUP = { survey: tipOf("sp_spd_survey"), turn: tipOf("sp_spd_turn"), transit: tipOf("sp_spd_transit"),
                 card: tipOf("sv_spd_survey"), nowake: tipOf("sp_nowake") };       // card: the Survey card's Survey kn
const DOM = { "#sp_spd_transit": fakeSelect(MARKUP.transit), "#sp_spd_turn": fakeSelect(MARKUP.turn),
              "#sp_spd_survey": fakeSelect(MARKUP.survey), "#sv_spd_survey": fakeSelect(MARKUP.card), "#sp_spd_note": { textContent: "" },
              "#sp_nowake": { title: MARKUP.nowake },
              "#tr_time": { title: "" }, "#ps_time": { title: "" },
              "#mi_shaft_row": { style: { display: "none" } }, "#mi_shaft": { textContent: "--", className: "vv", title: "" } };
function $(id) { return DOM[id] || null; }
global.document = { createElement: () => ({ value: "", textContent: "" }) };
var mission = { speed: "survey", speeds: { transit: "7", turn: "4", survey: "7" } };
var S = { status: {} };
var ROLE = "transit";
function speedRole() { return ROLE; }

// eslint-disable-next-line no-eval
eval(grabDecl("SPEED_ROLES") + "\n" + grabDecl("SPEED_SELECTS") + "\n" + grabDecl("WAIT_SET_FLOOR_MS") + "\n"
  + ["isStepKey", "spdTxt", "roleSpeed", "roleSpeedMS", "sogHull", "isSogKey", "sogLimitsKn", "keyTwKn", "keyTwMaxKn",
     "keyFaster", "restoreSpeed", "keyLegRun", "slowestMakingWayKey", "slowKeyFor", "setMsNow", "makesWayKey", "hullTitle",
     "speedOrderTip", "shaftSay", "fillShaftRow", "speedRowText", "updateSpeedNote", "fillSpeedSelects", "waitFastMS",
     "arrivalSay"].map(grab).join("\n"));

function use(v) {
  V.VESSEL = v;
  V.SPEED_KN = Object.assign({}, v.propulsion.speeds_kn);
  V.SPEED_STEPS = v.propulsion.speed_steps_kn.slice();
  V.SPEED_STEPS.forEach((n) => { V.SPEED_KN[String(n)] = n; });
  V.MAX_TURN_RATE_DEG_S = v.maneuvering.max_turn_rate_deg_s;
}
/** Her report: her heading and course `hdg`, making way, and a set of `kn` toward `setDeg` (0 kn: slack). */
function report(hdg, kn, setDeg, extra) {
  S = { status: Object.assign({ heading_deg: hdg, cog_deg: hdg, sog_kn: 7, env_set_kn: kn, env_set_deg: kn > 0 ? setDeg : null }, extra || {}) };
}

console.log("A speed ordered over the ground - the page:");

// ── 1. THE ARITHMETIC, ONE TABLE WITH THE CONSOLE (tests/sog_order.py check 4 holds the same rows) ───────────────────
{
  const S1 = 1.0 * KN, S45 = Math.sin(45 * Math.PI / 180), r20 = 20 * Math.PI / 180;
  // [order kn, COURSE deg, drift east m/s, drift north m/s, floor kn, top kn] -> [kn through the water, state]
  const TABLE = [
    [[7, 0, 0, 0, 4, 10], [7, "holding"]],
    [[7, 0, 0, -S1, 4, 10], [8, "holding"]],
    [[7, 0, 0, S1, 4, 10], [6, "holding"]],
    [[7, 0, S1, 0, 4, 10], [Math.sqrt(50), "holding"]],
    [[7, 0, 0, -3.5 * KN, 4, 10], [10, "top"]],
    [[9, 0, 3 * KN, -3 * KN, 4, 10], [10, "top"]],
    [[4, 0, 0, 2 * KN, 4, 10], [4, "floor"]],
    [[4, 0, 0, 1.5 * KN, 2, 5.5], [2.5, "holding"]],
    [[2, 0, 0, 3 * KN, 2, 5.5], [2, "floor"]],
    [[2, 0, 2.5 * KN * Math.sin(r20), 2.5 * KN * Math.cos(r20), 2, 5.5], [2, "floor"]],
    [[3, 0, 4 * KN, 0, 2, 10], [5, "holding"]],
    [[2, 0, 0, 6 * KN, 2, 5.5], [2, "floor"]],
    [[3, 0, 3.6 * KN, 2 * KN, 2, 10], [4, "floor"]],
    [[3, 0, 5.4 * KN, 2.9 * KN, 2, 5.5], [5.5, "floor"]],
    [[7, 45, -S1 * S45, -S1 * S45, 4, 10], [8, "holding"]],
    [[6, 270, 1.5 * KN, 0, 4, 10], [7.5, "holding"]],
  ];
  const got = TABLE.map(([a]) => sogHoldKn(...a));
  // what the speed returned makes down the course: the order while it is held; at her top 10 - 3.5; at her floor 4 + 2
  const ground = [got[0].groundKn, got[4].groundKn, got[6].groundKn, got[8].groundKn, got[12].groundKn];
  check("1. THE SPEED THROUGH THE WATER THAT MAKES THE ORDER DOWN HER COURSE (sogorder.js sogHoldKn - the console's "
        + "sog_hold_kn, row for row with tests/sog_order.py): the order in slack water, the stream's knot more on her "
        + "nose and less astern, hypot(order, set) with it across her, her top (\"top\") where it wants more, her LOW "
        + "(\"floor\") where it wants less - and where the drift down her course is the order or more, where the first "
        + "cut took a hull to a stop - no slower than keeps the crab inside its stop, on any course; and what that "
        + "makes over the ground: the order held, 6.5 kn at her top against 3.5, 6.0 at her floor with 2 astern",
        () => got.every((g, i) => near(g.kn, TABLE[i][1][0], 1e-9) && g.state === TABLE[i][1][1])
              && ground[0] === 7 && near(ground[1], 6.5, 1e-9) && near(ground[2], 6.0, 1e-9) && near(ground[3], 5.0, 1e-9)
              && near(ground[4], 2 + Math.sqrt(16 - 3.6 * 3.6), 1e-9) && SO.SOG_CRAB_MAX_SIN === G.CRAB_MAX_SIN,
        () => got.map((g) => g.kn.toFixed(4) + " " + g.state).join("; ") + " | ground " + ground.map((x) => x.toFixed(3)).join(", "));
}

// ── 2. A LEG ORDERED OVER THE GROUND ─────────────────────────────────────────────────────────────────────────────────
{
  const east = { e: 1, n: 0 }, lim = [4, 10, 0.3];
  const calm = sogLeg(7, { e: 0, n: 0 }, east, ...lim), head = sogLeg(7, { e: -KN, n: 0 }, east, ...lim);
  const fair = sogLeg(7, { e: KN, n: 0 }, east, ...lim), cross = sogLeg(7, { e: 0, n: KN }, east, ...lim);
  const top = sogLeg(7, { e: -3.5 * KN, n: 0 }, east, ...lim), floor = sogLeg(4, { e: 2 * KN, n: 0 }, east, ...lim);
  const slowest = sogLeg(4, { e: -3.9 * KN, n: 0 }, east, 2, 4, 0.3);                // 0.1 kn made good: never under `minMs`
  const byCourse = sogHoldKn(7, 90, 0, KN, 4, 10);                                    // the leg's own course: one function
  check("2. A LEG ORDERED OVER THE GROUND (sogLeg - the Fuel planner's |Vg - Vc|, sogHoldKn down the leg's own course): "
        + "she covers it at the ORDER whatever the set along it - 7 kn in slack water, with a knot ahead (8.0 through the "
        + "water), astern (6.0) or abeam (sqrt 50); at her top she covers it at what her top makes (10 - 3.5 = 6.5 kn, "
        + "\"top\"), at her low at what that makes (4 + 2 = 6.0 kn, \"floor\") - never under the least speed asked",
        () => [calm, head, fair, cross].every((r) => near(r.groundMs, 7 * KN, 1e-12) && r.state === "holding")
              && near(calm.twKn, 7, 1e-12) && near(head.twKn, 8, 1e-9) && near(fair.twKn, 6, 1e-9) && near(cross.twKn, Math.sqrt(50), 1e-9)
              && near(byCourse.kn, cross.twKn, 1e-12)
              && top.state === "top" && top.twKn === 10 && near(top.groundMs, 6.5 * KN, 1e-9)
              && floor.state === "floor" && floor.twKn === 4 && near(floor.groundMs, 6.0 * KN, 1e-9)
              && slowest.state === "top" && slowest.groundMs === 0.3,
        () => [calm, head, fair, cross, top, floor, slowest].map((r) => r.twKn.toFixed(3) + "/" + (r.groundMs / KN).toFixed(3) + " " + r.state).join("; "));
}

// ── 3. THE SHAFT'S CURVE, AND WHICH HULLS ARE ORDERED OVER THE GROUND ────────────────────────────────────────────────
{
  const s = (k) => HULLS[k].propulsion.shaft;
  const r = { a: shaftRpmFor(8, s("em2040")), b: shaftRpmFor(11.5, s("em2040")), c: shaftRpmFor(7, s("em712")), d: shaftRpmFor(8, s("em712")),
              e: shaftRpmFor(10, s("em712")), f: shaftRpmFor(12, s("em712")), g: shaftRpmFor(0, s("em712")), h: shaftRpmFor(2, s("em712")),
              i: shaftRpmFor(5.5, s("ben")), j: shaftRpmFor(4, s("ben")), k: shaftRpmFor(3, s("small")), l: shaftRpmFor(NaN, s("em2040")),
              m: shaftRpmFor(4, s("em712")), n: shaftRpmFor(4, s("em2040")), o: shaftRpmFor(2, s("ben")) };
  const hullSays = (k) => { if (k) use(HULLS[k]); else V.VESSEL = null; return sogHull(); };
  check("3. THE SHAFT RPM OFF EACH HULL'S OWN CURVE (shaftRpmFor - the console's shaft_rpm_for): the EM2040 8 kn 2158 rpm "
        + "and her 11.5 kn top 3054; the EM712 7 kn 2235, 8 kn 2579 on the line to her top, 10 kn 3100; never over the "
        + "last point (12 kn) nor under the idle (no way on, 2 kn); BEN 5.5 kn 3200; no shaft, no RPM; and each hull's "
        + "slowest - her low - at an RPM of its own on her curve (1092, 1135, 1164), not at her idle. The three shaft "
        + "hulls' files order them over the ground and the small-class boat's does not (the page's sogHull)",
        () => near(r.a, 2158, 1) && near(r.b, 3054, 1) && near(r.c, 2235, 1) && near(r.d, 2579.4, 0.5) && r.e === 3100 && r.f === 3100
              && r.g === 1010 && r.h === 1010 && r.i === 3200 && near(r.j, 2327, 1.5) && r.k === null && r.l === 1010
              && near(r.m, 1092, 1) && near(r.n, 1135, 1) && near(r.o, 1164, 1)
              && hullSays("em712") && hullSays("em2040") && hullSays("ben") && !hullSays("small") && !hullSays(null),
        () => JSON.stringify(Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v == null ? v : +v.toFixed(1)]))));
}

// ── 4. WHICH KEYS ARE OVER THE GROUND ────────────────────────────────────────────────────────────────────────────────
{
  S = { status: {} };
  const ask = (h) => { use(HULLS[h]); return ["4", "7", "low", "survey", "high", "nope"].map((k) => isSogKey(k)).join(); };
  const got = { em712: ask("em712"), em2040: ask("em2040"), ben: ask("ben"), small: ask("small") };
  use(HULLS.em712); const lim = sogLimitsKn();
  use(HULLS.em2040); const lim40 = sogLimitsKn();
  use(HULLS.ben); const limBen = sogLimitsKn();
  // the link's own word: a frame from a vessel that holds orders says speed_order; one that says nothing holds none
  use(HULLS.em712);
  const link = {};
  S = { status: { time: 1700000000, lat_deg: 43, speed_key: "7" } }; link.silent = isSogKey("7");
  S = { status: { time: 1700000000, speed_key: "7", speed_order: "stw" } }; link.stw = isSogKey("7");
  S = { status: { time: 1700000000, speed_key: "7", speed_order: "sog" } }; link.sog = isSogKey("7");
  S = { status: {} }; link.noFrame = isSogKey("7");
  S = null; link.noState = isSogKey("7");
  S = { status: { time: 1700000000, speed_key: "7" } };
  const silentRun = keyLegRun("7", { e: -KN, n: 0 }, { e: 1, n: 0 }, 0.3), silentFloor = makesWayKey("4"), silentTw = keyTwKn("7");
  S = { status: {} };
  // the throttle's own step down, which the look-ahead walks her by: the cut in gear on the DriX, the ramp on BEN
  const st1 = { lag: null }, st2 = { lag: null };
  const stepOf = (l) => (typeof l.slow === "function" ? l.slow : () => NaN);      // (none given: the check fails, by name)
  const cut = [stepOf(lim)(10 * KN, 4 * KN, 0.5, st1), stepOf(lim)(10 * KN, 4 * KN, 2.0, st1), stepOf(lim)(10 * KN, 4 * KN, 2.0, st1)];
  const ramp = stepOf(limBen)(5 * KN, 2 * KN, 1.0, st2);
  check("4. ONLY THE OPERATOR'S WHOLE KNOTS ARE ORDERED OVER THE GROUND, on a hull that says so (isSogKey): \"4\" and "
        + "\"7\" on the DriX and BEN - never low, survey or high, the console's own speeds - and nothing on the "
        + "small-class boat; held within her LOW and her top (sogLimitsKn: the EM712 4 to 10, the EM2040 4 to 11.5, BEN "
        + "2 to 5.5 - never 0, never her idle), with her own throttle's step down (the DriX holds 10 kn through the "
        + "dead time and then decays in gear; BEN comes down 1.5 kn in a second) and her line-follower's look-ahead "
        + "(20 m, BEN 8). AND ON A LINK THAT SAYS SO: a frame "
        + "that carries no speed_order at all is a vessel that holds no order - the key is then through the water, "
        + "floored and reckoned as one - while \"stw\", \"sog\" and no frame yet go by the file",
        () => got.em712 === "true,true,false,false,false,false" && got.em2040 === got.em712 && got.ben === got.em712
              && got.small === "false,false,false,false,false,false"
              && lim.floorKn === 4 && lim.topKn === 10 && lim40.floorKn === 4 && lim40.topKn === 11.5
              && limBen.floorKn === 2 && limBen.topKn === 5.5 && lim.lookaheadM === 20 && limBen.lookaheadM === 8
              && link.silent === false && link.stw === true && link.sog === true && link.noFrame === true && link.noState === true
              && silentRun.state === null && near(silentRun.groundMs, 6 * KN, 1e-9) && silentTw === 7 && silentFloor === "4"
              && cut[0] === 10 * KN && cut[1] === 10 * KN && cut[2] < 10 * KN && cut[2] > 4 * KN
              && near(ramp, 3.5 * KN, 1e-9),
        () => JSON.stringify({ got, lim: [lim.floorKn, lim.topKn], limBen: [limBen.floorKn, limBen.topKn], link,
                               silent: [silentRun.state, +(silentRun.groundMs / KN).toFixed(2), silentTw],
                               cut: cut.map((x) => +(x / KN).toFixed(2)), ramp: +(ramp / KN).toFixed(2) }));
}

// ── 5. THE SPEED THROUGH THE WATER A KEY IS RUN AT ───────────────────────────────────────────────────────────────────
{
  use(HULLS.em712);
  report(0, 1, 180); const head = keyTwKn("7"), named = keyTwKn("low"), nokey = keyTwKn("nope");
  report(0, 1, 0); const fair = keyTwKn("7");
  report(0, 3.5, 180); const top = keyTwKn("7");
  report(0, 3, 0); const floor = keyTwKn("5");
  report(0, 0, null); const slack = keyTwKn("7");
  S = { status: { env_set_kn: 2, env_set_deg: 180 } }; const blind = keyTwKn("7");       // neither course nor heading
  S = { status: { cog_deg: 0, sog_kn: 5, env_set_kn: 2, env_set_deg: 180 } }; const byCog = keyTwKn("7");
  // THE COURSE, NOT THE HEADING: crabbed 30 degrees to port of a course of north, 1 kn on the nose OF THE COURSE
  S = { status: { heading_deg: 330, cog_deg: 0, sog_kn: 7, env_set_kn: 1, env_set_deg: 180 } }; const crabbed = keyTwKn("7");
  // ... and her heading where she has no way on (a course over the ground of a stopped boat is noise)
  S = { status: { heading_deg: 0, cog_deg: 137, sog_kn: 0.1, env_set_kn: 1, env_set_deg: 180 } }; const stopped = keyTwKn("7");
  // the most a key can have her through the water: the whole set dead ahead, up to her top
  report(90, 2, 0); const max7 = keyTwMaxKn("7"), maxLow = keyTwMaxKn("low");
  report(90, 3.5, 0); const maxTop = keyTwMaxKn("7");
  report(0, 0, null); const maxSlack = keyTwMaxKn("7");
  use(HULLS.small); report(0, 1, 180); const small = keyTwKn("4"), smallMax = keyTwMaxKn("4");
  check("5. THE SPEED THROUGH THE WATER A KEY IS RUN AT (keyTwKn), from her own report: an order over the ground at what "
        + "holds it down the COURSE she makes good in the set - 7 kn is 8.0 with a knot on her nose, 6.0 with it astern, "
        + "her 10 kn top against 3.5, her 4.0 kn low for 5 kn with 3 kn astern - asked of her course even when her bow "
        + "is crabbed 30 degrees off it, of her heading when she has no way on, and the order itself in slack water or "
        + "with neither reported; a named speed, and every key on the small-class boat, its own knots. AND THE MOST IT "
        + "CAN BE (keyTwMaxKn): the order and the whole set, whatever her course - 9 kn for 7 in a 2 kn set abeam - up to "
        + "her top",
        () => near(head, 8, 1e-9) && near(fair, 6, 1e-9) && top === 10 && floor === 4 && slack === 7 && blind === 7
              && near(byCog, 9, 1e-9) && near(crabbed, 8, 1e-9) && near(stopped, 8, 1e-9)
              && named === 4 && nokey === undefined && small === 4 && smallMax === 4
              && near(max7, 9, 1e-9) && maxLow === 4 && maxTop === 10 && maxSlack === 7,
        () => JSON.stringify({ head, fair, top, floor, slack, blind, byCog, crabbed, stopped, named, small, max7, maxLow, maxTop, maxSlack }));
}

// ── 6. THE MAKE-WAY FLOOR ────────────────────────────────────────────────────────────────────────────────────────────
{
  use(HULLS.em712); report(0, 3.6, 180);
  const sog4 = makesWayKey("4"), sog7 = makesWayKey("7"), low = makesWayKey("low");
  use(HULLS.small); report(0, 1.75, 180);
  const small2 = makesWayKey("2"), smallLow = makesWayKey("low");
  report(0, 0, null);
  const smallCalm = makesWayKey("2");
  check("6. AN ORDER OVER THE GROUND IS NOT RAISED TO \"MAKE WAY\" (makesWayKey): in a 3.6 kn stream the DriX's 4 kn turn "
        + "stays 4 kn - the shaft holds it - where the floor sent SURVEY, 7 kn through the water; a NAMED speed is still "
        + "floored there (low becomes survey), and the small-class boat keeps the rule of 2026-09-26 whole - 2 kn in a "
        + "1.75 kn set becomes survey, and nothing moves in slack water",
        () => sog4 === "4" && sog7 === "7" && low === "survey" && small2 === "survey" && smallLow === "survey" && smallCalm === "2",
        () => JSON.stringify({ sog4, sog7, low, small2, smallLow, smallCalm }));
}

// ── 7. THE GUARD'S SLOW-DOWN IS JUDGED THROUGH THE WATER ─────────────────────────────────────────────────────────────
{
  use(HULLS.em712);
  const ask = (hdg, kn, setDeg, run) => { report(hdg, kn, setDeg); return slowKeyFor(kn * KN, run); };
  const astern = ask(0, 3, 0, "5");        // she holds 5 kn at her 4.0 kn low through the water: low has nothing to take off
  const nose7 = ask(0, 1, 180, "7");       // 8.0 through the water: low takes 4 kn off
  const nose4 = ask(0, 2, 180, "4");       // 6.0 through the water: low still takes 2 kn off (its bare 4 kn said nothing to take)
  const slack4 = ask(0, 0, null, "4");     // 4.0 through the water: nothing to take off, as always
  const named = ask(0, 1, 180, "survey");  // a named speed: its own knots
  // A SET TOO STRONG FOR LOW (3.6 kn: low makes 0.4 kn against it): the slowest named speed that makes way is SURVEY, 7 kn
  // through the water on every later leg. Stemming it at 5 kn she is at 8.6 through the water, and survey "slows" her -
  // then carries her down the next leg at 10.6 kn over the ground where her own order has her at her low and 7.6.
  const strong = { em712_5: ask(0, 3.6, 180, "5"), em712_high: ask(0, 3.6, 180, "high") };
  use(HULLS.em2040);
  strong.em2040_5 = ask(0, 3.6, 180, "5");
  strong.em2040_11 = ask(0, 3.6, 180, "11");   // 11 kn less the whole set is 7.4: survey IS slower on every course
  use(HULLS.em712);
  // which of two keys is the FASTER: one kind by their knots, a named speed against an order through the water
  const fast = {};
  report(0, 2, 180); fast.nose = [keyFaster("4", "low"), keyFaster("low", "4"), keyFaster("7", "5"), keyFaster("survey", "low"), keyFaster("survey", "6")];
  report(0, 2, 0); fast.astern = [keyFaster("4", "low"), keyFaster("low", "4"), keyFaster("5", "low"), keyFaster("survey", "6")];
  report(0, 0, null); fast.slack = [keyFaster("4", "low"), keyFaster("5", "low"), keyFaster("low", "5")];
  use(HULLS.small);
  const small3 = ask(0, 0, null, "3"), small2 = ask(0, 1.2, 180, "2");
  report(0, 1.2, 180); fast.small = [keyFaster("4", "low"), keyFaster("2", "survey"), keyFaster("3", "survey")];
  check("7. THE SLOW RUNG TAKES OFF SPEED THROUGH THE WATER, OR NOTHING (slowKeyFor): holding 5 kn over the ground with "
        + "3 kn astern she is already at her 4.0 kn low through the water and low is NOT offered; with the stream on her "
        + "nose low is offered from 7 kn (8.0 through the water) and from 4 kn (6.0 - where the bare knots said there was "
        + "nothing to take off); in slack water 4 kn has nothing to take off; a named speed and the small-class boat are "
        + "judged at their own knots, as before. NOR A SPEED THAT IS FASTER ON ANOTHER COURSE: in a 3.6 kn set, too "
        + "strong for low, survey is not offered to a boat holding 5 kn - it would carry her down the next leg at 10.6 kn "
        + "over the ground for her own 7.6 - but is to one holding 11 kn, and to one at the named high, as it was. "
        + "AND WHICH OF TWO KEYS IS THE FASTER (keyFaster - the governor's refusal "
        + "to raise, a zone's cap): two of one kind by their knots, as it always was; a 4 kn order against a 4 kn low "
        + "through the water - the order the faster with 2 kn on her nose, neither with it astern or in slack water",
        () => astern === null && nose7 === "low" && nose4 === "low" && slack4 === null && named === "low"
              && small3 === "low" && small2 === null
              && strong.em712_5 === null && strong.em2040_5 === null && strong.em2040_11 === "survey" && strong.em712_high === "survey"
              && fast.nose.join() === "true,false,true,true,false" && fast.astern.join() === "false,false,false,true"
              && fast.slack.join() === "false,true,false" && fast.small.join() === "true,false,false",
        () => JSON.stringify({ astern, nose7, nose4, slack4, named, small3, small2, strong, fast }));
}

// ── 8. THE GUARD'S LOOK-AHEAD WALKS THE ORDER ROUND A TURN ───────────────────────────────────────────────────────────
{
  // up a line 120 m, across 60 m, and back down a parallel line; a charted hazard on the way back down, 420 m along it
  const route = [{ e: 0, n: 120 }, { e: 60, n: 120 }, { e: 60, n: -700 }];
  const HAZ = { polys: [], lines: [], points: [{ e: 60, n: -300, r: 20, kind: "a charted hazard" }], marks: [], sys: [], chans: [] };
  const BUF = 5, OPT = { horizonS: 400, stepS: 0.5, turnRateDegS: 20, approachM: 6 };
  use(HULLS.em712);
  const sog = Object.assign({ kn: 7 }, sogLimitsKn());
  const walk = (setN_kn, twKn, o) => G.projectRoute({ e: 0, n: 0 }, 0, twKn * KN, { e: 0, n: setN_kn * KN }, route, HAZ, BUF, Object.assign({}, OPT, o));
  // (a) the stream sets NORTH at 2 kn: up the line she holds 7 kn at 5.0 through the water; back down, into it, at 9.0
  const upS = walk(2, 5, { sog }), upP = walk(2, 5, {});
  // (b) the stream sets SOUTH at 2 kn: up the line at 9.0 through the water; back down, with it, at 5.0 - once she is down
  const dnS = walk(-2, 9, { sog }), dnP = walk(-2, 9, {});
  // ... and with no step down given she is never slowed at all: walked back down at the 9 kn she had, as it always was
  const dnNoSlow = walk(-2, 9, { sog: { kn: 7, floorKn: 4, topKn: 10 } });
  // the ground she covers to the hazard's buffered edge: 120 up + 60 across + 395 down (less the corners' cut): ~570 m at 7 kn
  const want = 570 / (7 * KN);
  // a cut in flight wins: the walk is down the cut, not at the order
  const cut = walk(2, 5, { sog, twAt: () => 2 * KN });
  const straight = [G.projectRoute({ e: 60, n: 100 }, 180, 9 * KN, { e: 0, n: 2 * KN }, [{ e: 60, n: -700 }], HAZ, BUF, Object.assign({}, OPT, { sog })),
                    G.projectRoute({ e: 60, n: 100 }, 180, 9 * KN, { e: 0, n: 2 * KN }, [{ e: 60, n: -700 }], HAZ, BUF, OPT)];
  check("8. THE LOOK-AHEAD WALKS AN ORDER OVER THE GROUND ROUND THE TURN (guard.js projectRoute, opts.sog): up a line and "
        + "back down the next in 2 kn of stream, told 7 kn, she reaches a hazard 570 m on in about 158 s either way - "
        + "coming up to 9 kn through the water at once when the turn puts the stream on her nose, coming DOWN from 9 to 5 "
        + "as her throttle takes her when it puts it astern, so never later than 158 s and only seconds sooner. Walked "
        + "at one speed through the water - as it was - the way back read 3 kn with the stream on her nose: the entry "
        + "more than 2 minutes LATE; and with no step down given she is not slowed at all (the old, early reading). On "
        + "one straight leg the two walks agree; a cut in flight (twAt) is walked down the cut",
        () => upS && dnS && near(upS.t, want, 8) && dnS.t <= want + 2 && dnS.t >= want - 12
              && upP && upP.t > upS.t + 120                       // stream on her nose coming back: the old walk was LATE
              && dnP && dnP.t < dnS.t - 20                        // stream astern coming back: the old walk was early
              && dnNoSlow && Math.abs(dnNoSlow.t - dnP.t) <= 1.5  // no step down: never slowed
              && straight[0] && straight[1] && Math.abs(straight[0].t - straight[1].t) <= 0.5
              && (cut === null || cut.t > upS.t + 100),
        () => JSON.stringify({ want: +want.toFixed(1), up: [upS && upS.t, upP && upP.t], down: [dnS && dnS.t, dnP && dnP.t],
                               noSlow: dnNoSlow && dnNoSlow.t, straight: straight.map((x) => x && x.t), cut: cut && cut.t }));
}
// 8b. ... AND THE PAGE HANDS IT THE ORDER ON THE VESSEL'S OWN WORD: the page's own guardTrack, lifted, into the guard's
// own assess. The same boat, the same route, the same stream and the same numbers in the frame - only `speed_order`
// differs - and the frame that says "stw" (a named speed, a hold's way back) must NOT be walked at an order.
const mkTrack = new Function("S", "runRoute", "nogo", "V", "mission", "isSogKey", "sogLimitsKn", "window",
  "let routeCmdsInFlight = 0, routeCmdSent = null, legStart = null;\n" + grab("routeAboard") + "\n" + grab("guardTrack") + "\nreturn guardTrack;");
const FR = planeFrame({ lat: 43.07, lon: -70.71 }), LL = (e, n) => FR.fromEN(e, n);
{
  const route = [LL(0, 120), LL(60, 120), LL(60, -700)];
  const HAZ = { polys: [], lines: [], points: [{ e: 60, n: -300, r: 20, kind: "a charted hazard" }], marks: [], sys: [], chans: [] };
  use(HULLS.em712);
  V.MAX_TURN_RATE_DEG_S = 20;
  const frame = (order, key) => ({ run: "running", wp_total: 3,
    status: { heading_deg: 0, cog_deg: 0, sog_kn: 7, env_set_kn: 2, env_set_deg: 0, speed_key: key, speed_order: order } });
  const ask = (order, key) => {
    const S2 = frame(order, key), st = S2.status;
    S = S2;                                                  // isSogKey reads the page's own S: the same frame
    const vel = groundVel(st.cog_deg, st.sog_kn), drift = groundVel(st.env_set_deg, st.env_set_kn), p = { e: 0, n: 0 };
    const trk = mkTrack(S2, route, { frame: FR }, V, { approach_radius_m: 6 }, isSogKey, sogLimitsKn, { _wpIndex: 0 })(p, vel, drift);
    const a = trk ? G.assess(p, vel, drift, HAZ, 5, Object.assign({}, trk, { horizonS: 400, edge: false })) : null;
    return { sog: trk && trk.sog, tw: trk && +(trk.twMs / KN).toFixed(2), t: a && a.tEntry };
  };
  const held = ask("sog", "7"), named = ask("stw", "low"), saidStw = ask("stw", "7"), noWord = ask(undefined, "7");
  S = { status: {} };
  check("8b. THE PAGE'S OWN guardTrack HANDS THE GUARD THE ORDER ONLY ON THE VESSEL'S WORD: one boat, 5.0 kn through the "
        + "water with 2 kn astern, about to turn back into it. The frame saying speed_order \"sog\" at key 7 is walked "
        + "at 7 kn over the ground (the hazard about 160 s on) - with her low, her top and her throttle's own step "
        + "down; a named speed, a frame saying \"stw\" (a spent drift-in's walking pace says it too), and a frame with "
        + "no word at all are walked at the speed through the water she has, as every boat was - no order in the walk",
        () => held.sog && held.sog.kn === 7 && held.sog.floorKn === 4 && held.sog.topKn === 10 && typeof held.sog.slow === "function"
              && held.tw === 5 && near(held.t, 160, 10)
              && named.sog === null && saidStw.sog === null && noWord.sog === null
              && [named, saidStw, noWord].every((x) => x.t > held.t + 120),
        () => JSON.stringify({ held: { sog: held.sog && [held.sog.kn, held.sog.floorKn, held.sog.topKn], tw: held.tw, t: held.t },
                               named: named.t, saidStw: saidStw.t, noWord: noWord.t }));
}
// 8c. A BOAT COMING DOWN TO AN ORDER IS NEVER WALKED SLOWER THAN SHE FLIES THE CUT. The simulator's own seconds to cover
// each distance from the first frame that reports the new key (tests/sog_order.py 9b holds the same figures); the
// page's own guardTrack and the guard's own assess on that frame, a hazard's buffered edge dead ahead at each.
{
  const CUTS = [["em2040", 11, { 40: 9.25, 55: 15.5, 70: 22.75, 85: 30.25, 100: 37.5 }],
                ["em712", 10, { 40: 11.75, 55: 19.0, 70: 26.25, 85: 33.5, 100: 40.75 }]];
  const rows = [];
  for (const [hull, from, sim] of CUTS) {
    use(HULLS[hull]);
    const S2 = { run: "running", wp_total: 1,
                 status: { heading_deg: 0, cog_deg: 0, sog_kn: from, env_set_kn: 0, env_set_deg: null, speed_key: "4", speed_order: "sog", sog_hold: "settling" } };
    S = S2;
    const st = S2.status, p = { e: 0, n: 0 }, vel = groundVel(st.cog_deg, st.sog_kn), drift = { e: 0, n: 0 };
    const trk = mkTrack(S2, [LL(0, 39000)], { frame: FR }, V, { approach_radius_m: 2 }, isSogKey, sogLimitsKn, { _wpIndex: 0 })(p, vel, drift);
    for (const D of Object.keys(sim).map(Number)) {
      const HAZ = { polys: [], lines: [], points: [{ e: 0, n: D + 25, r: 20, kind: "a charted hazard" }], marks: [], sys: [], chans: [] };
      const a = G.assess(p, vel, drift, HAZ, 5, Object.assign({}, trk, { horizonS: 60, edge: false }));
      // the first cut's walk, for the record of what this is: her at the ORDER from the first step
      const atOrder = G.projectRoute(p, 0, 4 * KN, drift, [{ e: 0, n: 39000 }], HAZ, 5, { horizonS: 60, turnRateDegS: V.MAX_TURN_RATE_DEG_S });
      rows.push({ hull, D, sim: sim[D], walk: a.tEntry, atOrder: atOrder && atOrder.t, tw: +(trk.twMs / KN).toFixed(1) });
    }
  }
  S = { status: {} };
  check("8c. A BOAT COMING DOWN TO AN ORDER IS NEVER WALKED SLOWER THAN SHE FLIES THE CUT (the review, 2026-11-29: told "
        + "4 kn from 11 the first cut's walk had her at 4 kn from its first step, and read a buffer edge 55 m ahead 27 s "
        + "off that the simulator reaches in 15.5). On the first frame after the order - 11 kn still on the EM2040, 10 on "
        + "the EM712 - the look-ahead reaches each edge from 40 to 100 m ahead NO LATER than the simulator does (half a "
        + "second's step allowed) and no more than 4 s sooner; a walk at the order reads every one of them later",
        () => rows.length === 10 && rows.every((r) => r.walk != null && r.walk <= r.sim + 0.5 && r.walk >= r.sim - 4
                                                  && (r.atOrder == null || r.atOrder > r.sim + 5)),
        () => rows.map((r) => r.hull + " " + r.D + " m: sim " + r.sim + " walk " + r.walk + " at-order " + r.atOrder).join("; "));
}
// 8e. A SQUARE CORNER TURNING DOWN-STREAM: she is not slowed while her bow swings through it. The simulator's own swing
// outside the return leg (tests/sog_order.py 9c holds the same figure) against what the look-ahead expects from the
// first leg: the EM2040 told 7 kn, up 150 m, across 40 m and back, 3.5 kn of stream setting 135.
{
  use(HULLS.em2040);
  const SIM_SWING_M = 10.1;
  const route = [{ e: 0, n: 150 }, { e: 40, n: 150 }, { e: 40, n: -500 }], r135 = 135 * Math.PI / 180;
  const drift = { e: 3.5 * KN * Math.sin(r135), n: 3.5 * KN * Math.cos(r135) }, lim = sogLimitsKn();
  const tw0 = sogHoldKn(7, 0, drift.e, drift.n, lim.floorKn, lim.topKn).kn;              // stemming it up the first leg
  // THE START IS ONE OF HER OWN FRAMES on the first leg, 35 s before her widest point in the simulator's run: half a
  // meter off the line, her bow crabbed 14.5 degrees into the set, 9.75 kn through the water. (From a tidy made-up
  // start the walk without the rule reads 10 to 11 m by where its steps fall, and a check of it was not rigorous.)
  const START = { p: { e: -0.49, n: 71.02 }, hdg: 345.5, tw: 9.754 * KN };
  const swing = (sog) => {                    // the farthest east of the return leg the walk goes: a wall's edge, bisected
    let lo = 30, hi = 80;
    for (let k = 0; k < 24; k++) {
      const X = (lo + hi) / 2;
      const HAZ = { polys: [], lines: [], points: [{ e: X + 2000, n: 135, r: 2000, kind: "a wall" }], marks: [], sys: [], chans: [] };
      const hit = G.projectRoute(START.p, START.hdg, START.tw, drift, route, HAZ, 0, { horizonS: 60, turnRateDegS: 20, approachM: 6, sog });
      if (hit) lo = X; else hi = X;
    }
    return lo - 40;
  };
  const now = swing(Object.assign({ kn: 7 }, lim)), noSlow = swing({ kn: 7, floorKn: lim.floorKn, topKn: lim.topKn }), old = swing(null);
  check("8e. THROUGH A SQUARE CORNER SHE IS CARRIED AT THE SPEED SHE HAS (guard.js SOG_SWING_DEG; the review, 2026-11-29): "
        + "the DriX told 7 kn comes up a leg at 9.8 kn through the water against 3.5 kn of stream, turns across it and "
        + "back down it, and the simulator - which speeds her up again out of the second corner - swings her "
        + SIM_SWING_M + " m outside the return leg. The look-ahead, from one of her own frames on the first leg, "
        + "expects no less - slowed through both corners it expected 8.2 m, and read a wall inside her true swing "
        + "12 s ahead for the rung's 20 - and no more than the walk that never slows her",
        () => near(tw0, 9.79, 0.02) && now >= SIM_SWING_M && now <= noSlow + 0.05 && noSlow <= 16 && Math.abs(old - noSlow) < 1
              && G.SOG_SWING_DEG === 15,
        () => JSON.stringify({ tw0: +tw0.toFixed(2), sim: SIM_SWING_M, walk: +now.toFixed(1), neverSlowed: +noSlow.toFixed(1), oneSpeed: +old.toFixed(1) }));
}
// 8f. OF TWO COURSES, THE GREATER: wide of her leg, the vessel's line-follower steers for a point ahead ON the leg, and
// that is the course her shaft is asked of. BEN told 3 kn, 30 m east of a leg running north, 2 kn setting east: the
// way back to the leg stems the set, and the look-ahead walks her at what that asks - not at what the far waypoint's
// bearing does.
{
  use(HULLS.ben);
  const lim = sogLimitsKn(), drift = { e: 2 * KN, n: 0 }, route = [{ e: 0, n: 1000 }];
  const HAZ = { polys: [], lines: [], points: [{ e: 30, n: 185, r: 20, kind: "a charted hazard" }], marks: [], sys: [], chans: [] };
  const viaWp = sogHoldKn(3, Math.atan2(-30, 900) * 180 / Math.PI, drift.e, drift.n, lim.floorKn, lim.topKn).kn;
  const viaLeg = sogHoldKn(3, Math.atan2(-30, lim.lookaheadM) * 180 / Math.PI, drift.e, drift.n, lim.floorKn, lim.topKn).kn;
  const walk = (sog) => G.projectRoute({ e: 30, n: 100 }, 0, viaWp * KN, drift, route, HAZ, 5,
                                       { horizonS: 120, turnRateDegS: 25, approachM: 3, prev: { e: 0, n: 0 }, sog });
  const both = walk(Object.assign({ kn: 3 }, lim)), wpOnly = walk(Object.assign({ kn: 3 }, lim, { lookaheadM: 0 }));
  check("8f. OF TWO COURSES THE LOOK-AHEAD ASKS THE GREATER (guard.js projectRoute, opts.sog.lookaheadM): BEN told 3 kn, "
        + "30 m off a leg north with 2 kn setting her further off it. The bearing to the far waypoint asks 3.6 kn "
        + "through the water; the bearing to the point her line-follower steers for, 8 m ahead on the leg, stems the "
        + "set and asks 5.0 - and she is walked at that, reaching a hazard 60 m on some seconds sooner than a walk by "
        + "the waypoint alone",
        () => near(viaWp, 3.66, 0.03) && near(viaLeg, 4.96, 0.03) && lim.lookaheadM === 8
              && both && wpOnly && both.t <= wpOnly.t - 3,
        () => JSON.stringify({ viaWp: +viaWp.toFixed(2), viaLeg: +viaLeg.toFixed(2), both: both && both.t, waypointOnly: wpOnly && wpOnly.t }));
}
// 8d. THE SPEED A RELEASE PUTS BACK, IN ITS OWN MODEL (restoreSpeed - the release's counterfactual asks the guard of it)
{
  use(HULLS.em712); mission.speeds = { transit: "7", turn: "4", survey: "7" }; ROLE = "transit";
  report(0, 2, 180); const nose = restoreSpeed();
  report(0, 2, 0); const astern = restoreSpeed();
  mission.speeds = { transit: "nope", turn: "4", survey: "7" }; mission.speed = "survey";
  report(0, 2, 180); const namedRole = restoreSpeed();                    // a role fallen back to a named speed
  mission.speeds = { transit: "7", turn: "4", survey: "7" };
  use(HULLS.small); mission.speeds = { transit: "4", turn: "2", survey: "3" };
  report(0, 1, 180); const small = restoreSpeed();
  mission.speeds = { transit: "7", turn: "4", survey: "7" };
  check("8d. THE SPEED A RELEASE OF THE GUARD'S SLOW-DOWN PUTS BACK IS ASKED IN ITS OWN MODEL (restoreSpeed): a 7 kn "
        + "transit ordered over the ground comes back as the 9 kn through the water that holds it with 2 kn on her "
        + "nose (5 kn with it astern) and is walked by its order - judged at its bare 7 kn she was released into 9; a "
        + "role at a named speed, and every speed on the small-class boat, come back at their own knots with no order "
        + "in the walk",
        () => nose.key === "7" && near(nose.ms, 9 * KN, 1e-9) && nose.sog && nose.sog.kn === 7 && nose.sog.floorKn === 4
              && nose.sog.topKn === 10 && typeof nose.sog.slow === "function"
              && near(astern.ms, 5 * KN, 1e-9) && astern.sog.kn === 7
              && namedRole.key === "survey" && near(namedRole.ms, 7 * KN, 1e-12) && namedRole.sog === null
              && small.key === "4" && near(small.ms, 4 * KN, 1e-12) && small.sog === null,
        () => JSON.stringify({ nose: [nose.key, +(nose.ms / KN).toFixed(2), nose.sog && nose.sog.kn], astern: +(astern.ms / KN).toFixed(2),
                               named: [namedRole.key, +(namedRole.ms / KN).toFixed(2), namedRole.sog], small: [small.key, +(small.ms / KN).toFixed(2), small.sog] }));
}

// ── 9. THE AIS ROUTE CLOCK AND THE FUEL ──────────────────────────────────────────────────────────────────────────────
const EAST = { e: 1, n: 0 }, HEAD_SET = { e: -KN, n: 0 }, FAIR_SET = { e: KN, n: 0 };
{
  use(HULLS.em712); S = { status: {} };
  const a = keyLegRun("7", HEAD_SET, EAST, 0.3), b = keyLegRun("low", HEAD_SET, EAST, 0.3), c = keyLegRun("7", { e: -3.5 * KN, n: 0 }, EAST, 0.3);
  const d = keyLegRun("4", { e: 2 * KN, n: 0 }, EAST, 0.3);                       // at her floor: 4.0 through the water, 6.0 made good
  use(HULLS.small);
  const z = keyLegRun("4", HEAD_SET, EAST, 0.3);
  use(HULLS.em712);
  const m = F.energyModel(HULLS.em712, 10), lim = sogLimitsKn();
  const leg = (sog, kn) => [{ a: { e: 0, n: 0 }, b: { e: 10000, n: 0 }, twKn: kn || 7, idx: 0, sog }];
  const P = (sog, drift, kn) => F.projectMission(m, leg(sog, kn), drift, null, null);
  const sHead = P(lim, HEAD_SET), sFair = P(lim, FAIR_SET), sCalm = P(lim, { e: 0, n: 0 }), wHead = P(null, HEAD_SET), sTop = P(lim, { e: -3.5 * KN, n: 0 });
  const sFloor = P(lim, { e: 2 * KN, n: 0 }, 4);
  const T7 = 10000 / (7 * KN);
  const home = F.homeEnergy(m, 5000, 7, HEAD_SET, EAST, lim), homeW = F.homeEnergy(m, 5000, 7, HEAD_SET, EAST);
  const homeTop = F.homeEnergy(m, 5000, 7, { e: -3.5 * KN, n: 0 }, EAST, lim);
  const way = [{ lat: 43, lon: -70 }, { lat: 43, lon: -69.9 }];
  const pathE = F.pathEnergy(m, way, 7, HEAD_SET, lim), pathW = F.pathEnergy(m, way, 7, HEAD_SET);
  const pathTop = F.pathEnergy(m, way, 7, { e: -3.5 * KN, n: 0 }, lim);
  check("9. A LEG ORDERED OVER THE GROUND IS WALKED AT THE ORDER AND BURNS AT WHAT THE SHAFT MADE (keyLegRun; fuel.js "
        + "legRun, projectMission, homeEnergy, pathEnergy): 10 km at 7 kn takes the same 2777 s with a knot ahead, astern "
        + "or none, and burns at 8, 6 and 7 kn's rates - the current moves the fuel, never the clock; at her top "
        + "(3.5 kn ahead) it takes its length over the 6.5 kn she makes, at 10 kn's rate; at her low (4 kn told, 2 kn "
        + "astern) over the 6 kn she makes, at 4 kn's. The way home the same, straight or along a passage. A leg "
        + "through the water - a named speed, the small-class boat, a leg with no `sog` - is as it was: the set changes "
        + "its time, and it burns at its own knots",
        () => near(a.groundMs, 7 * KN, 1e-12) && near(a.twKn, 8, 1e-9) && a.state === "holding"
              && near(b.groundMs, 3 * KN, 1e-9) && b.twKn === 4 && b.state === null
              && c.state === "top" && near(c.groundMs, 6.5 * KN, 1e-9)
              && d.state === "floor" && d.twKn === 4 && near(d.groundMs, 6 * KN, 1e-9)
              && near(z.groundMs, legGroundMs(4 * KN_TO_MS, HEAD_SET, EAST, 0.3), 1e-12) && z.twKn === 4 && z.state === null
              && [sHead, sFair, sCalm].every((r) => near(r.seconds, T7, 0.01))
              && near(sHead.used, m.rateAt(8) * T7 / 3600, 1e-9) && near(sFair.used, m.rateAt(6) * T7 / 3600, 1e-9)
              && near(sCalm.used, m.rateAt(7) * T7 / 3600, 1e-9) && sHead.used > sCalm.used && sCalm.used > sFair.used
              && near(wHead.seconds, 10000 / (6 * KN), 0.01) && near(wHead.used, m.rateAt(7) * wHead.seconds / 3600, 1e-9)
              && near(sTop.seconds, 10000 / (6.5 * KN), 0.01) && near(sTop.used, m.rateAt(10) * sTop.seconds / 3600, 1e-9)
              && near(sFloor.seconds, 10000 / (6 * KN), 0.01) && near(sFloor.used, m.rateAt(4) * sFloor.seconds / 3600, 1e-9)
              && near(home, m.rateAt(8) * (5000 / (7 * KN)) / 3600, 1e-9) && near(homeW, m.rateAt(7) * (5000 / (6 * KN)) / 3600, 1e-9)
              && near(homeTop, m.rateAt(10) * (5000 / (6.5 * KN)) / 3600, 1e-9)
              // along a passage: one stretch due east is exactly the straight way's arithmetic, its length canceling
              && near(pathE / pathW, (m.rateAt(8) / 7) / (m.rateAt(7) / 6), 1e-9)
              && near(pathTop / pathW, (m.rateAt(10) / 6.5) / (m.rateAt(7) / 6), 1e-9),
        () => JSON.stringify({ a, b, c, d, z, s: [sHead, sFair, sCalm, wHead, sTop, sFloor].map((r) => [+r.seconds.toFixed(1), +r.used.toFixed(4)]),
                               home: +home.toFixed(4), homeW: +homeW.toFixed(4), path: [+(pathE / pathW).toFixed(4), +(pathTop / pathW).toFixed(4)] }));
}
// 9b. THE PAGE'S OWN fuelProjection ON SUCH A HULL: the card's walk of the mission, with the real projectMission
{
  const decl = (re) => { const mm = H.match(re); if (!mm) throw new Error("not found: " + re); return mm[0]; };
  const here = { lat: 43.07, lon: -70.71 }, fr0 = planeFrame(here), end = fr0.fromEN(10000, 0);
  const proj = (hull, key, setKn, setDeg, frameExtra) => {
    use(HULLS[hull]);
    const model = F.energyModel(HULLS[hull], V.SPEED_KN.high);
    const st = Object.assign({ fuel_l: 100, env_set_kn: setKn, env_set_deg: setDeg }, frameExtra || {});
    S = { status: st };
    const mk = new Function("Date", "fuelModel", "asv", "indexedRoute", "window", "S", "energyLevel", "planeFrame", "groundVel",
      "runLegKeys", "V", "roleSpeed", "speedRole", "projectMission", "fuelWatchAt", "endAction", "fuelHomeNeed", "sogHull", "isSogKey", "sogLimitsKn",
      decl(/^const FUEL_PROJECT_MS = [^;]*;/m) + "\n" + decl(/^const FUEL_PROJECT_JUMP = [^;]*;/m) + "\n" + decl(/^let fuelProj = [^;]*;/m) + "\n"
      + grab("fuelProjection") + "\nreturn fuelProjection;");
    const P = mk({ now: () => 0 }, () => model, here, () => [end], { _wpIndex: 0 }, S, () => 100, planeFrame, groundVel,
      () => () => key, V, roleSpeed, speedRole, F.projectMission, () => null, () => "loiter", () => null, sogHull, isSogKey, sogLimitsKn)();
    return { s: P.seconds, used: P.used, legs: P.legs, model };
  };
  const og = proj("em712", "7", 1, 270), nm = proj("em712", "survey", 1, 270), sm = proj("small", "4", 1, 270);
  const silent = proj("em712", "7", 1, 270, { time: 1700000000 });               // a link that says nothing of speed_order
  S = { status: {} };
  const T = (kn) => 10000 / (kn * KN);
  check("9b. THE CARD'S FUEL FOR THE REST OF THE MISSION, on a hull ordered over the ground (the page's own "
        + "fuelProjection, the real projectMission): 10 km east at 7 kn against a knot of set takes 2777 s - the order's "
        + "time - and burns at 8 kn's rate; the same leg at the NAMED survey speed, 7 kn through the water, takes the "
        + "3240 s the set leaves it and burns at 7 kn's; the small-class boat's 4 kn takes its length over 3 kn; and on a "
        + "link that says nothing of speed_order the DriX's 7 kn is through the water too",
        () => og.legs === 1 && near(og.s, T(7), 1.5) && near(og.used, og.model.rateAt(8) * og.s / 3600, 1e-6)
              && near(nm.s, T(6), 1.5) && near(nm.used, nm.model.rateAt(7) * nm.s / 3600, 1e-6)
              && near(sm.s, T(3), 1.5) && near(sm.used, sm.model.rateAt(4) * sm.s / 3600, 1e-6)
              && near(silent.s, T(6), 1.5) && near(silent.used, silent.model.rateAt(7) * silent.s / 3600, 1e-6),
        () => JSON.stringify({ og: [+og.s.toFixed(1), +og.used.toFixed(4)], named: [+nm.s.toFixed(1), +nm.used.toFixed(4)],
                               small: [+sm.s.toFixed(1), +sm.used.toFixed(4)], silent: [+silent.s.toFixed(1), +silent.used.toFixed(4)] }));
}
// 9c. THE PAGE'S OWN fuelHomeNeed: the energy home at the transit speed - straight, and along a way home of stretches
{
  const her = { lat: 43.07, lon: -70.71 }, fr0 = planeFrame(her), HOME = fr0.fromEN(-5000, 0);     // home 5 km WEST: the set on her nose
  const need = (hull, transit, hd) => {
    use(HULLS[hull]);
    const model = F.energyModel(HULLS[hull], V.SPEED_KN.high);
    mission.speeds = { transit, turn: "4", survey: "7" };
    S = { status: { env_set_kn: 1, env_set_deg: 90 }, home: HOME };
    const mk = new Function("S", "V", "homeDistFrom", "roleSpeed", "isSogKey", "sogLimitsKn", "groundVel", "pathEnergy", "homeEnergy", "planeFrame",
      grab("fuelHomeNeed") + "\nreturn fuelHomeNeed;");
    const r = mk(S, V, () => hd, roleSpeed, isSogKey, sogLimitsKn, groundVel, F.pathEnergy, F.homeEnergy, planeFrame)(model, her);
    return { need: r.need, twKn: r.twKn, model };
  };
  const straight = { m: 5000, water: true }, along = { m: 5000, water: true, line: [her, HOME], along: "the passage" };
  const og = need("em712", "7", straight), ogLine = need("em712", "7", along), nm = need("em712", "nope", straight), sm = need("small", "4", straight);
  mission.speeds = { transit: "7", turn: "4", survey: "7" }; S = { status: {} };
  const want = (model, twKn, groundKn) => model.rateAt(twKn) * (5000 / (groundKn * KN)) / 3600;
  check("9c. THE FUEL HOME, on a hull ordered over the ground (the page's own fuelHomeNeed): 5 km home at a 7 kn transit "
        + "against a knot of set is 1389 s at 8 kn's rate - straight, and the same along a way home of stretches; a "
        + "transit role fallen back to a named speed is 7 kn through the water and takes the 6 kn the set leaves it; "
        + "the small-class boat's 4 kn takes 3",
        () => near(og.need, want(og.model, 8, 7), 1e-9) && og.twKn === 7 && near(ogLine.need, want(og.model, 8, 7), want(og.model, 8, 7) * 2e-3)
              && near(nm.need, want(nm.model, 7, 6), 1e-9) && near(sm.need, want(sm.model, 4, 3), 1e-9),
        () => JSON.stringify({ og: +og.need.toFixed(4), line: +ogLine.need.toFixed(4), want: +want(og.model, 8, 7).toFixed(4),
                               named: [+nm.need.toFixed(4), +want(nm.model, 7, 6).toFixed(4)], small: [+sm.need.toFixed(4), +want(sm.model, 4, 3).toFixed(4)] }));
}
// 9d. THE PAGE'S OWN cpaTrack: her route for a contact's CPA, each leg at the speed she will make over the ground
{
  const minMs = +(/const CPA_MIN_LEG_MS = ([\d.]+);/.exec(H) || [])[1];
  const mk = new Function("S", "asv", "nogo", "guardTrack", "groundVel", "runRoute", "runLegKeys", "V", "roleSpeed", "speedRole",
    "KN_TO_MS", "routeTrack", "legGroundMs", "sogHull", "isSogKey", "sogLimitsKn", "sogLeg",
    "let cpaTrackMemo = {key: null, route: null, val: null}; const CPA_MIN_LEG_MS = " + minMs + ";\n"
    + grab("keyLegRun") + "\n" + grab("cpaTrack") + "\nreturn cpaTrack;");
  const asv = LL(0, 0), route = [LL(0, 0), LL(1000, 0), LL(1000, 1000)];
  const run = (hull, keyOf) => {
    use(HULLS[hull]);
    S = { status: { sog_kn: 7, cog_deg: 90, env_set_kn: 1, env_set_deg: 270 } };          // a knot of set on her nose going east
    const tr = mk(S, asv, { frame: FR }, () => ({ idx: 1, ahead: route.slice(1) }), groundVel, route, () => keyOf, V, roleSpeed, speedRole,
                  KN_TO_MS, routeTrack, legGroundMs, sogHull, isSogKey, sogLimitsKn, sogLeg)();
    return tr ? tr.pts.map((q) => q.t) : null;
  };
  const og = run("em712", () => "7"), nm = run("em712", () => "survey"), sm = run("small", () => "4");
  S = { status: {} };
  const tE = (kn) => 1000 / (kn * KN), tN = (kn) => 1000 / (Math.sqrt(kn * kn - 1) * KN);   // east into the set; north, crabbed across it
  check("9d. HER ROUTE FOR A CONTACT'S CPA, on a hull ordered over the ground (the page's own cpaTrack): 1 km east "
        + "against a knot of set and 1 km north across it, told 7 kn, are each 278 s - the order, whatever the set; at "
        + "the NAMED survey speed (7 kn through the water) they are the 324 s and 281 s the set leaves them, and on the "
        + "small-class boat at 4 kn 648 s and 502 s, as every boat's were",
        () => og && near(og[1], tE(7), 0.5) && near(og[2] - og[1], tE(7), 0.5)
              && nm && near(nm[1], tE(6), 0.5) && near(nm[2] - nm[1], tN(7), 0.5)
              && sm && near(sm[1], tE(3), 0.5) && near(sm[2] - sm[1], tN(4), 0.5) && minMs > 0,
        () => JSON.stringify({ og: og && og.map((t) => +t.toFixed(1)), named: nm && nm.map((t) => +t.toFixed(1)), small: sm && sm.map((t) => +t.toFixed(1)) }));
}
// 9e. THE WAIT'S FASTEST SPEED, AND 9f. THE ARRIVAL
{
  use(HULLS.em712); mission.speeds = { transit: "9", turn: "4", survey: "7" };
  report(0, 0, null); const calm = waitFastMS();                                  // the set's floor, 1 m/s, stands in
  report(0, 3, 0); const strong = waitFastMS();
  mission.speeds = { transit: "4", turn: "4", survey: "4" };
  report(0, 3, 0); const slowRoles = waitFastMS();                                // at her low the set DOES carry her: 4 kn + 3
  mission.speeds = { transit: "nope", turn: "4", survey: "nope" };
  report(0, 0, null); const namedRoles = waitFastMS();                            // both roles the named survey: 7 kn + the set
  use(HULLS.small); mission.speeds = { transit: "4", turn: "2", survey: "3" };
  report(0, 0, null); const small = waitFastMS();
  // the arrival: a named speed (through the water) against the order she runs, asked through the water
  use(HULLS.em712); mission.speeds = { transit: "4", turn: "4", survey: "7" };
  const plan = { coast: null, degraded: false };
  report(0, 2, 180); const arrNose = arrivalSay("goto", plan);
  report(0, 0, null); const arrSlack = arrivalSay("goto", plan);
  mission.speeds = { transit: "7", turn: "4", survey: "7" };
  report(0, 0, null); const arr7 = arrivalSay("goto", plan);
  use(HULLS.small); mission.speeds = { transit: "4", turn: "2", survey: "3" };
  report(0, 0, null); const arrSmall = arrivalSay("goto", plan);
  mission.speeds = { transit: "7", turn: "4", survey: "7" }; S = { status: {} };
  check("9e. HER FASTEST OVER THE GROUND TOWARD A SURVEY SHE WAITS FOR (waitFastMS) does not add the set to a role speed "
        + "that is already over the ground: the DriX at a 9 kn transit is 9 kn - it was reckoned at 10.9, and the time to "
        + "leave came late - whatever the set, until the set carries her at her low (4 kn roles in 3 kn astern: 7 kn); a "
        + "role at a named speed, and the small-class boat, are their knots and the set, as they were. 9f. AN ARRIVAL "
        + "HAS SPEED TO TAKE OFF WHEN SHE IS FASTER THROUGH THE WATER THAN THE SPEED SHE ARRIVES AT (arrivalSay, as "
        + "leadFor's arrival asks it): a 4 kn transit with 2 kn of set is up to 6 kn through the water, so the slow-down "
        + "to her 4 kn low is said and led - by their bare knots there was none; in slack water there is none",
        () => near(calm, 9 * KN, 1e-9) && near(strong, 9 * KN, 1e-9) && near(slowRoles, 7 * KN, 1e-9)
              && near(namedRoles, 7 * KN + 1.0, 1e-9) && near(small, 4 * KN + 1.0, 1e-9)
              && /^slowing in gear to low \(4\.0 kn\) before the hold point/.test(arrNose || "") && arrSlack === null
              && /^slowing in gear to low \(4\.0 kn\)/.test(arr7 || "") && arrSmall === null,
        () => JSON.stringify({ calm: +(calm / KN).toFixed(2), strong: +(strong / KN).toFixed(2), slowRoles: +(slowRoles / KN).toFixed(2),
                               named: +(namedRoles / KN).toFixed(2), small: +(small / KN).toFixed(2), arrNose, arrSlack, arr7: arr7 && arr7.slice(0, 40), arrSmall }));
}

// 9g. THE GOVERNOR'S LEAD TO A NAMED LEG AHEAD (the page's own leadFor, the real leadWant): a leg at 4 kn over the
// ground followed by a LOW leg - a flagged corner, a slow-radius turn. LOW is through the water.
{
  const { leadWant } = require(JS("coast.js")), { SPEED_CMD_LATENCY_S } = require(JS("turns.js")), { distTo } = require(JS("geodesy.js"));
  const mk = new Function("V", "S", "asv", "mission", "indexedRoute", "distTo", "groundVel", "roleSpeed", "runLegKeys", "slowLaw",
    "leadWant", "SPEED_CMD_LATENCY_S", "isSogKey", "keyTwMaxKn", "keyTwKn",
    "let _legKeys = null, cornerSlow = new Set(), cornerSlowFor = -1;\n" + grab("leadFor") + "\nreturn leadFor;");
  const route = [LL(0, 100), LL(0, 300), LL(0, 500)];
  // she steers for route[0], `d` m short of it, told `want`; the leg after it (into route[1]) is flown at `next`
  const lead = (hull, want, next, d, setKn, setDeg) => {
    use(HULLS[hull]);
    const over = (V.SPEED_KN[want] || 0);                                   // her speed over the ground: the order, or what low makes
    S = { behavior: "survey", wp_index: 0, wp_total: 3,
          status: { cog_deg: 0, heading_deg: 0, sog_kn: over, env_set_kn: setKn, env_set_deg: setKn > 0 ? setDeg : null, speed_order: "sog" } };
    const r = mk(V, S, LL(0, 100 - d), { lines: [], waypoints: [] }, () => route, distTo, groundVel, roleSpeed,
                 () => (i) => (i === 1 ? next : want), slowLaw, leadWant, SPEED_CMD_LATENCY_S, isSogKey, keyTwMaxKn, keyTwKn)(want, null);
    return r ? r.key + "@" + r.idx : null;
  };
  const got = { nose30: lead("em2040", "4", "low", 30, 2, 180), nose90: lead("em2040", "4", "low", 90, 2, 180),
                slack30: lead("em2040", "4", "low", 30, 0, null),
                whole30: lead("em2040", "7", "4", 30, 2, 180), whole200: lead("em2040", "7", "4", 200, 2, 180),
                up30: lead("em2040", "4", "7", 30, 2, 180),
                named7: lead("em2040", "7", "low", 30, 0, null), ben: lead("ben", "2", "low", 5, 1.5, 180) };
  // THE ARRIVAL: a Go-To flown at 4 kn over the ground ends in a hold at the hold role's speed - her 4 kn low, through
  // the water. `d` m short of the last waypoint.
  const arrive = (d, setKn, setDeg) => {
    use(HULLS.em2040);
    S = { behavior: "goto", wp_index: 2, wp_total: 3,
          status: { cog_deg: 0, heading_deg: 0, sog_kn: 4, env_set_kn: setKn, env_set_deg: setKn > 0 ? setDeg : null, speed_order: "sog" } };
    const r = mk(V, S, LL(0, 500 - d), { lines: [], waypoints: [] }, () => route, distTo, groundVel, roleSpeed,
                 () => () => "4", slowLaw, leadWant, SPEED_CMD_LATENCY_S, isSogKey, keyTwMaxKn, keyTwKn)("4", null);
    return r ? r.key + (r.arrival ? " arrival" : "") : null;
  };
  got.arrNose30 = arrive(30, 2, 180); got.arrNose150 = arrive(150, 2, 180); got.arrSlack30 = arrive(30, 0, null);
  S = { status: {} };
  check("9g. THE LEAD TO A NAMED LEG AHEAD IS ASKED THROUGH THE WATER (leadFor; the review, 2026-11-29): the EM2040 at "
        + "4 kn over the ground with 2 kn on her nose is at 6 kn through the water, and a LOW leg 30 m ahead - 4 kn "
        + "through the water - is led, where \"4 is not less than 4\" led nothing and she reached the corner 2 kn "
        + "fast; from 90 m it is not yet, and in slack water there is nothing to take off. Two whole knots are led by "
        + "their knots, as before (7 kn into 4: from 30 m, not from 200), a faster leg ahead never, and a hull with no "
        + "measured slow-down is commanded at the leg, as it always was. THE ARRIVAL the same: a Go-To at 4 kn with 2 kn "
        + "on her nose is led down to her low 30 m from its end - not from 150 m - and in slack water has nothing to "
        + "take off",
        () => got.nose30 === "low@1" && got.nose90 === null && got.slack30 === null
              && got.whole30 === "4@1" && got.whole200 === null && got.up30 === null && got.named7 === "low@1" && got.ben === null
              && got.arrNose30 === "low arrival" && got.arrNose150 === null && got.arrSlack30 === null,
        () => JSON.stringify(got));
}

// ── 10. THE SHAFT ROW AND THE SPEED ROW ──────────────────────────────────────────────────────────────────────────────
{
  use(HULLS.em712);
  const way = { running: true, paused: false, estop: false, speed_target_kn: 7 };
  const fr = (o) => Object.assign({}, way, o);
  const hold = shaftSay(fr({ srpm: 2579, stw_kn: 8.0, sog_kn: 7.0, speed_key: "7", speed_order: "sog", sog_hold: "holding" }));
  const settling = shaftSay(fr({ srpm: 1010, stw_kn: 9.3, sog_kn: 9.3, speed_key: "4", speed_target_kn: 4, speed_order: "sog", sog_hold: "settling" }));
  const top = shaftSay(fr({ srpm: 3100, stw_kn: 10.0, sog_kn: 6.5, speed_key: "7", speed_order: "sog", sog_hold: "top" }));
  const floor = shaftSay(fr({ srpm: 1092, stw_kn: 4.0, sog_kn: 6.0, speed_key: "4", speed_target_kn: 4, speed_order: "sog", sog_hold: "floor" }));
  const named = shaftSay(fr({ srpm: 1092, stw_kn: 4.0, sog_kn: 3.0, speed_key: "low", speed_target_kn: 4, speed_order: "stw", sog_hold: null }));
  const drift = shaftSay(fr({ srpm: 1010, stw_kn: 5.2, sog_kn: 5.2, speed_key: "7", speed_order: "stw", sog_hold: null, drifting: true }));
  const idle = [shaftSay({ srpm: 1010, stw_kn: 0, sog_kn: 0, speed_key: "7", speed_target_kn: 7, speed_order: "stw", running: false }),
                shaftSay(fr({ srpm: 1010, stw_kn: 0, sog_kn: 2.0, speed_key: "7", speed_order: "stw", paused: true })),
                shaftSay(fr({ srpm: 1010, stw_kn: 0, sog_kn: 0, speed_key: "7", speed_order: "stw", estop: true }))];
  const none = [shaftSay({ sog_kn: 3.0, speed_key: "4" }), shaftSay({ srpm: null }), shaftSay(null), shaftSay({ srpm: NaN })];
  check("10. THE MISSION CARD'S SHAFT ROW (shaftSay), from the vessel's own frame, every sentence one the frame makes "
        + "true: the RPM ordered and her speed through the water - \"2,579 rpm · 8.0 kn through the water\" - its tip "
        + "saying she HOLDS 7 kn over the ground and that the fuel follows this row, only of a frame that says "
        + "\"holding\"; COMING TO the order of one still \"settling\" (the first cut said she held 4 kn at 9.3); AT HER "
        + "TOP and AT HER SLOWEST in the warning color with BOTH speeds (6.5 kn of 7 kn; 6.0 kn, 4 kn ordered) and what it "
        + "means for her - her low named, not an idle she is not at; a console speed's row saying it is through the "
        + "water; a drift-in said as one; no way asked - never started, paused, E-STOPPED - reading idle and no more; "
        + "and NO row for a frame with no shaft RPM (the small-class boat, a link that reports none)",
        () => hold.text === "2,579 rpm · 8.0 kn through the water" && hold.warn === false
              && /She holds 7 kn OVER THE GROUND/.test(hold.tip) && /the fuel follows this row/i.test(hold.tip)
              && settling.text === "1,010 rpm · 9.3 kn through the water" && settling.warn === false
              && /COMING TO what 4 kn over the ground asks of her \(9\.3 kn over the ground now\)/.test(settling.tip) && !/She holds/.test(settling.tip)
              && top.text === "3,100 rpm · AT HER TOP: 6.5 kn of 7 kn over ground" && top.warn === true && /LATE on this leg/.test(top.tip)
              && floor.text === "1,092 rpm · AT HER SLOWEST: 6.0 kn over ground, 4 kn ordered" && floor.warn === true
              && /FASTER over the ground/.test(floor.tip) && /a turn is wider/.test(floor.tip) && /her low speed \(4\.0 kn\)/.test(floor.tip)
              && !/idle/i.test(floor.text + floor.tip)
              && named.text === "1,092 rpm · 4.0 kn through the water" && named.warn === false
              && /through the water \(a console speed/.test(named.tip)
              && drift.text === "1,010 rpm · idle, drifting in · 5.2 kn through the water" && /DRIFTING IN: the prop is stopped/.test(drift.tip)
              && idle.every((x) => x.text === "1,010 rpm · idle" && x.warn === false && /NO WAY IS ASKED OF HER/.test(x.tip) && !/ORDERED, and/.test(x.tip))
              && none.every((x) => x === null),
        () => [hold, settling, top, floor, named, drift, idle[0]].map((x) => x && x.text).join(" | ") + " | " + JSON.stringify(none));
  // 10b. the two rows as the card writes them
  const row = DOM["#mi_shaft_row"], cell = DOM["#mi_shaft"];
  const shown = (st) => { fillShaftRow(st); return { d: row.style.display, t: cell.textContent, c: cell.className, tip: cell.title }; };
  const r1 = shown(fr({ srpm: 3100, stw_kn: 10.0, sog_kn: 6.5, speed_key: "7", speed_order: "sog", sog_hold: "top" }));
  const r2 = shown(fr({ srpm: 2579, stw_kn: 8.0, sog_kn: 7.0, speed_key: "7", speed_order: "sog", sog_hold: "holding" }));
  const r3 = shown({ sog_kn: 3.0, speed_key: "4" });
  const sp = {};
  S = { status: { time: 1, speed_order: "sog" } };
  sp.og = speedRowText({ speed_key: "7", speed_target_kn: 7, speed_order: "sog" });
  sp.stw = speedRowText({ speed_key: "7", speed_target_kn: 7, speed_order: "stw" });
  sp.named = speedRowText({ speed_key: "low", speed_target_kn: 4, speed_order: "stw" });
  sp.liar = speedRowText({ speed_key: "low", speed_target_kn: 4, speed_order: "sog" });      // a named speed is never "over ground"
  use(HULLS.small); S = { status: {} };
  sp.small = speedRowText({ speed_key: "4", speed_target_kn: 4 });
  sp.smallSog = speedRowText({ speed_key: "4", speed_target_kn: 4, speed_order: "sog" });    // nor any key on a hull not ordered so
  use(HULLS.em712);
  check("10b. THE CARD WRITES THEM (fillShaftRow, speedRowText): the Shaft row shown with its text, the warning color "
        + "and its tip at her top, the plain color when the order is held, and HIDDEN for a frame with no shaft RPM; the "
        + "Speed row \"7 kn over ground\" when the vessel says the speed she runs to is an order over the ground - and "
        + "\"7 kn\" when she says it is through the water, a named speed with its knots as it always read, and never "
        + "\"over ground\" on the small-class boat",
        () => r1.d === "" && r1.t === "3,100 rpm · AT HER TOP: 6.5 kn of 7 kn over ground" && r1.c === "vv warn" && /AT HER TOP SPEED/.test(r1.tip)
              && r2.d === "" && r2.c === "vv" && r2.t === "2,579 rpm · 8.0 kn through the water"
              && r3.d === "none"
              && sp.og === "7 kn over ground" && sp.stw === "7 kn" && sp.named === "low · 4.0 kn" && sp.liar === "low · 4.0 kn"
              && sp.small === "4 kn" && sp.smallSog === "4 kn",
        () => JSON.stringify({ r1: [r1.d, r1.t, r1.c], r2: [r2.d, r2.c], r3: r3.d, sp }));
}

// ── 11. THE SELECTORS SAY WHAT THEIR KNOTS ARE ───────────────────────────────────────────────────────────────────────
{
  S = { status: {} };
  const ids = ["#sp_spd_survey", "#sp_spd_turn", "#sp_spd_transit", "#sv_spd_survey"];
  const tips = () => ids.map((id) => DOM[id].title);
  const markup = [MARKUP.survey, MARKUP.turn, MARKUP.transit, MARKUP.card];
  const base = markup.map((t) => t.replace(/ Whole knots,[\s\S]*$/, ""));
  const snap = () => ({ tips: tips(), nw: DOM["#sp_nowake"].title, note: DOM["#sp_spd_note"].textContent, tr: DOM["#tr_time"].title, ps: DOM["#ps_time"].title });
  mission.speeds = { transit: "7", turn: "4", survey: "7" };
  use(HULLS.em712); fillSpeedSelects(); const og = snap();
  use(HULLS.small); fillSpeedSelects(); const tw = snap();
  use(HULLS.ben); fillSpeedSelects(); const ben = snap();
  use(HULLS.small); fillSpeedSelects(); const tw2 = snap();
  use(HULLS.em712); fillSpeedSelects(); const og2 = snap();
  // a role fallen back to a NAMED speed (a plan older than the knots): the note says that one is through the water
  mission.speeds = { transit: "nope", turn: "4", survey: "7" }; mission.speed = "survey";
  fillSpeedSelects(); const fallen = DOM["#sp_spd_note"].textContent;
  use(HULLS.small); mission.speeds = { transit: "nope", turn: "2", survey: "3" };
  fillSpeedSelects(); const fallenSmall = DOM["#sp_spd_note"].textContent;
  mission.speeds = { transit: "7", turn: "4", survey: "7" };
  const OG = "Whole knots, ORDERED OVER THE GROUND: the shaft RPM changes to hold them.\nMore: Operations manual 11.1 Run parameters";
  const words = (t) => t.replace(/\nMore: Operations manual [^\n]*$/, "");      // a bubble before its manual line
  const NW_OG = "ORDERED OVER THE GROUND on this hull: the shaft RPM changes to hold it.";
  check("11. THE SELECTORS AND THE NOTE UNDER THEM SAY WHAT THE KNOTS ARE ON THE HULL (fillSpeedSelects, updateSpeedNote): "
        + "on the DriX and BEN \"ORDERED OVER THE GROUND: the shaft RPM changes to hold them\", the No-wake speed the "
        + "same, and the note \"knots ordered over the ground; the shaft RPM changes to hold them against current and "
        + "wind\"; ON THE SMALL-CLASS BOAT EVERY TOOLTIP IS THE MARKUP'S OWN WORDS, character for character - the Turn "
        + "selector's shorter sentence too, which the first cut lengthened - before and after any number of switches; a "
        + "role fallen back to a named speed is said to be through the water where the knots are over the ground; the "
        + "Transit and Passage Time rows say which too",
        () => og.tips.every((t, i) => t === base[i] + " " + OG) && JSON.stringify(og2) === JSON.stringify(og)
              && ben.tips.every((t, i) => t === base[i] + " " + OG) && base.every((b) => b.length > 40 && !/COMMANDED/.test(b))
              && tw.tips.every((t, i) => t === markup[i]) && tw.nw === MARKUP.nowake && JSON.stringify(tw2) === JSON.stringify(tw)
              && words(markup[1]).endsWith("Whole knots, COMMANDED through the water.") && words(markup[0]).endsWith("make her speed over the ground differ.")
              && words(markup[3]).endsWith("current and wind change her speed over the ground.")
              && og.nw === MARKUP.nowake.replace("COMMANDED through the water.", NW_OG) && og.nw.includes(NW_OG)
              && !og.nw.includes("COMMANDED through the water") && MARKUP.nowake.includes("COMMANDED through the water.")
              && og.note === "knots ordered over the ground; the shaft RPM changes to hold them against current and wind"
              && /knots commanded through the water; current and wind change her speed over the ground$/.test(tw.note)
              && /knots ordered over the ground/.test(ben.note)
              && fallen === "transit at survey (7.0 kn through the water), not on its selector · knots ordered over the ground; the shaft RPM changes to hold them against current and wind"
              && /^transit at survey \(3\.0 kn\), not on its selector · knots commanded through the water/.test(fallenSmall)
              && /over the ground - the shaft RPM holds it against current and wind$/.test(words(og.tr)) && /over the ground$/.test(words(og.ps))
              && /through the water - current and wind change it$/.test(words(tw.tr)) && /through the water$/.test(words(tw.ps))
              && [og.tr, og.ps, tw.tr, tw.ps].every((t) => /\nMore: Operations manual 8\.(2 Transit|7 Passages)$/.test(t)),
        () => JSON.stringify({ og: og.note, tw: tw.note, fallen, fallenSmall, turnTw: tw.tips[1].slice(-60), nw: og.nw.slice(og.nw.indexOf("ORDERED"), og.nw.indexOf("ORDERED") + 75) }));
}

// ── 12. THE WIRING ───────────────────────────────────────────────────────────────────────────────────────────────────
{
  const gt = grab("guardTrack"), cg = grab("clearanceGuard"), ct = grab("cpaTrack"), fp = grab("fuelProjection"), fh = grab("fuelHomeNeed");
  const g = fs.readFileSync(JS("guard.js"), "utf8").split("\r\n").join("\n"), fu = fs.readFileSync(JS("fuel.js"), "utf8");
  const line = (re) => new RegExp("^" + re.source, "m");            // at a line's START: a commented-out line is not wiring
  const wiring = {
    imports: line(/import \{ sogHoldKn, sogLeg, shaftRpmFor \} from "\/static\/js\/sogorder\.js";/).test(H)
             && line(/import \{ sogHoldKn, SOG_KN_MS \} from "\.\/sogorder\.js";/).test(g) && line(/import \{ sogLeg \} from "\.\/sogorder\.js";/).test(fu),
    // the guard walks her by the order when the VESSEL says she holds one - her own report, never the selector
    trackSog: /const sog = \(st\.speed_order === "sog" && isSogKey\(st\.speed_key\)\) \? \{kn: V\.SPEED_KN\[st\.speed_key\], \.\.\.sogLimitsKn\(\)\} : null;/.test(gt)
              && /hdgDeg: st\.heading_deg, twMs, sog,/.test(gt),
    // the speed restored is asked in its own model, of everything the release asks; a slow-down to LOW has no order in its walk
    release: /const rs = restoreSpeed\(\), back = rs\.ms, sogBack = rs\.sog;/.test(cg)
             && /const velBack = restoreVel\(vel, drift, back\);/.test(cg)
             && /const reachBack = aisReachM\(slowMan, back, aisLowMs, setMs, undefined, SPEED_CMD_LATENCY_S\);/.test(cg)
             && /\{\.\.\.\(trk\|\|\{\}\), twMs: trk \? back : undefined, sog: trk \? sogBack : null, edge:false\}/.test(cg),
    lowWalks: (cg.match(/\{\.\.\.trk, sog: null, twMs: lowMs, edge: false, \.\.\.slowingOpts\(/g) || []).length === 2
              && !/\{\.\.\.trk, twMs: lowMs/.test(cg),
    slowRung: /\(keyTwKn\(speedWant\.key\) \|\| 0\) > \(V\.SPEED_KN\[runningKey\] \|\| 0\)/.test(cg)
              && /const below = !!\(making && !isSogKey\(runningKey\) &&/.test(cg),
    clock: /legMs\.push\(keyLegRun\(keys\(trk\.idx \+ k\) \|\| roleSpeed\(speedRole\(\)\), drift, u, CPA_MIN_LEG_MS\)\.groundMs\);/.test(ct)
           && !/legGroundMs\(/.test(ct) && /JSON\.stringify\(V\.SPEED_KN\), sogHull\(\)\]\.join\("\|"\)/.test(ct),
    fuel: /sog: isSogKey\(lk\) \? lim : null\}\);/.test(fp) && /const lim = sogHull\(\) \? sogLimitsKn\(\) : null;/.test(fp)
          && /pathEnergy\(model, hd\.line, twKn, drift, sog\)/.test(fh) && /homeEnergy\(model, hd\.m, twKn, drift, u, sog\)/.test(fh),
    // the arrival and the drift-in are asked through the water (keyTwMaxKn), and two keys in one model (keyFaster)
    arrival: /const lw = leadWant\(\(keyTwMaxKn\(want\) \|\| 0\) \* 0\.514444, v, j => \(j === 0 \? \{d, ms: arrMs\} : null\),/.test(grab("leadFor")),
    coast: /const passKn = keyTwMaxKn\(roleSpeed\("transit"\)\) \|\| 0;/.test(grab("solveCoastFor"))
           && /const vHigh = Math\.max\(passKn, st\.sog_kn \|\| 0, Number\.isFinite\(st\.stw_kn\) \? st\.stw_kn : 0\) \* KN;/.test(grab("solveCoastFor")),
    faster: /&& keyFaster\(want, commandedSpeed\)/.test(grab("govRaiseHeld"))
            && /const want = zc && zc\.key && keyFaster\(job, zc\.key\) \? zc\.key : job;/.test(grab("speedGovernor"))
            && /capping = toldKey === zc\.key && jobKey !== zc\.key && keyFaster\(jobKey, zc\.key\);/.test(grab("zoneTrack"))
            && /if\(zoneRestore == null && cur && keyFaster\(cur, zc\.key\)\) zoneRestore = cur;/.test(grab("zoneOnlyGovern")),
    row: /<div class="vrow" id="mi_shaft_row" style="display:none"><span class="vk">Shaft<\/span><span class="vv" id="mi_shaft">--<\/span><\/div>/.test(H)
         && line(/  fillShaftRow\(st\);/).test(H) && line(/      msp\.textContent = speedRowText\(st\);/).test(H),
    // guard.js: the order is asked of the step's COURSE (the waypoint's and the look-ahead point's, the greater), before
    // the crab; coming down she is stepped by `slow` only once her bow is on its aim; never under a cut
    guard: /const sog = \(!twAt && opts\.sog && opts\.sog\.kn > 0/.test(g)
           && /let want = sogHoldKn\(sog\.kn, brg \/ D2R, dr\.e, dr\.n, sog\.floorKn, sog\.topKn\)\.kn \* SOG_KN_MS;/.test(g)
           && /want = Math\.max\(want, sogHoldKn\(sog\.kn, crs \/ D2R, dr\.e, dr\.n, sog\.floorKn, sog\.topKn\)\.kn \* SOG_KN_MS\);/.test(g)
           && /if \(sog && sogSlow && sogWant < twHeld && Math\.abs\(\(\(\(\(aim - h\) % 360\) \+ 540\) % 360\) - 180\) <= SOG_SWING_DEG\)/.test(g)
           && !/sogHoldKn\(sog\.kn, h,/.test(g),
  };
  check("12. THE WIRING: the guard is handed the order she holds from the VESSEL'S OWN report (speed_order); the speed a "
        + "release restores goes, through restoreSpeed, to everything the release asks, and a slow-down to low has no "
        + "order in its walk; the slow rung compares speeds through the water; the AIS route clock and the fuel legs go "
        + "through keyLegRun and legRun; the arrival's lead and the drift-in's release are asked through the water, and "
        + "the governor's raise and a zone's cap of the faster of two keys; the mission card writes its Shaft row and "
        + "its Speed row from the frame; guard.js asks the order of the step's course and steps her down by her own "
        + "throttle; and the page, the guard and the fuel import sogorder.js - each read at a line's start, not in a "
        + "comment",
        () => Object.values(wiring).every(Boolean),
        () => Object.entries(wiring).filter(([, v]) => !v).map(([k]) => k).join(", ") || "all " + Object.keys(wiring).length + " in place");
}

console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)" : "\nall checks passed (" + ran + ")");
process.exit(fails ? 1 : 0);
