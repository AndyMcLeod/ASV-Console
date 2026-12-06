// tests/wreck_clearance.js - charted point-hazard EXTENT regression test.
//
// The bug this exists to prevent, found on a live Go-To out of Lewes: the planned
// track ran straight over a charted wreck.
//
// The wreck was fetched, classified and enforced correctly. The failure was that
// `blocked()` gave EVERY point keep-out a radius of exactly the nogo buffer, so a
// wrecked ship, a mooring pile and a channel buoy were the same object to the router.
// At a 3 m buffer a charted wreck was a 3 m obstacle: a route only had to miss the
// charted position by 3 m to validate clear. The nogo buffer is a CLEARANCE MARGIN and
// was being asked to double as the OBJECT'S EXTENT; it cannot do both.
//
// The contract now:
//
//   * a hazard whose extent the chart does not give (wreck, hulk, obstruction, awash
//     rock) carries an intrinsic radius, and the buffer is added ON TOP as the margin
//   * a hazard with a charted sounding over it (VALSOU) that clears the floor in force
//     by the margin is PASSABLE, and a passable hazard is DROPPED FROM THE MODEL - not
//     merely collapsed to a point. Tide-corrected, the same way depth areas are.
//   * NO sounding means UNKNOWN, and unknown takes the full berth
//
// ⚠ "COLLAPSES BACK TO A POINT" WAS NOT ENOUGH, AND THAT IS THE 2026-09-09 CHANGE.
// Andy, with a survey line cut in two beside a charted rock: *"The avoidance maneuver
// circled in red for a rock on the chart is unnecessary."* The rock carried VALSOU 8.8 m
// and the hull draws 0.12 m, so the sounding test fired and hazExtent already returned 0 -
// but the feature stayed in the model, the operator's 3 m buffer made it a dot, the dot sat
// 0.2 m off a survey line, and clipLine split a 350.4 m line into 334.5 m plus an 8.0 m
// offcut. punchOut then serviced that offcut like any other line: 77 m of track across 16
// waypoints to collect 7.8 m of coverage. hazExtent's own docstring had said the vessel
// "can pass over it" since the rule was written; it could not, because a point in this
// model still carries the buffer. Checks 13-21 are that fix and its controls.
//   * genuinely point-sized objects (piles, buoys, beacons) are UNCHANGED - the fix
//     must not inflate every mark on the chart
//   * BOTH clearance paths honour it: the exact `legClear` check AND the A* occupancy
//     raster. If only the exact check knew, the search would plan through the wreck and
//     the leg would simply fail instead of routing around
//
//   node tests/wreck_clearance.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//
// PROVEN BY MUTATION (verified by mutation, not assumed): revert blocked() to a bare `buf` radius and
// 4, 5, 6 and 12 fail. Revert the raster to a single-cell stamp and 9 fails. Drop the
// VALSOU branch and 2 and 10 fail. Give every hazard class an extent and 1 and 8 fail.
// Remove the bufferFloor() clamp and 11 fails. Draw the raster's disc round its rounded center at a rounded radius
// again (the review of 2026-11-29) and 25 fails.
//
// NOTE: this suite evaluates page code SLOPPY - a direct eval, so the page's function declarations bind into this
// file. The page itself is <script type="module">, which runs STRICT: an assignment to an undeclared name passes
// here and throws in the page. tests/page_strict.js parses the page and its modules as strict modules; that runtime
// difference is not checked anywhere.

// --- crash guard: a throw outside a check() must still REPORT ------------------------
// check() turns a throw inside its own thunk into a failed check. Scenario SETUP is not
// inside one - building a world, eval-ing page code, awaiting a fetch - and a throw there
// would kill the process before a single FAIL line printed. "No FAIL lines" and "the
// process died" are indistinguishable to anything reading stdout, so a mutation that
// crashes this suite would score as SURVIVED. Report it instead, in the normal format.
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

// The vessel-derived parameter block moved to static/js/state.js (2026-08-09). The page
// functions eval'd below read V.NOGO_MIN_DEPTH_M / V.WRECK_RADIUS_M / ..., so the suite
// needs the SAME object the page mutates - and gets it, rather than a stub, so a check
// that leans on a vessel default is reading the real one.
const { V } = require("../static/js/state.js");


// Layer-0 helpers from the real modules (2026-08-09) rather than lifted out of the page.
const { fromEN, llEN, planeFrame } = require("../static/js/geodesy.js");
const { bbOf, dSeg, eachPath, eachPoint, eachRing, inBB, pinp } = require("../static/js/geometry.js");
const { sea } = require("../static/js/state.js");

// THE REAL MODULE, not its source text lifted out of the page. A renamed or
// deleted export now fails HERE, at load, instead of quietly resolving to a stale
// copy - and the checks below exercise the function that actually ships.
const { HAZ_UNKNOWN_EXTENT, WRECK_CLEAR_MARGIN_M, blocked, blockedInfo, bufferFloor, buildKeepouts, depthExcluded, hazExtent, hazPassable, legClear, markId, markSystems, nogoDR, nogoKind, snapClearLL, airNeedM, overheadBlocks } = require("../static/js/chart.js");

// THE REAL MODULE, not its source text lifted out of the page. A renamed or
// deleted export now fails HERE, at load, instead of quietly resolving to a stale
// copy - and the checks below exercise the function that actually ships.
const { dilateGrid, rasterKeepouts, routeAround, stampSeg } = require("../static/js/passage.js");
// ASV_HTML points this at a SIDECAR copy for a mutation run - without it a sweep writes
// its mutants to a file this suite never reads and scores every one as SURVIVED (audited
// 2026-09-21: 21 of the 53 suites reading this page had no override).
const H = fs.readFileSync(process.env.ASV_HTML
                || path.join(__dirname, "..", "static", "asv.html"), "utf8");

function grab(name) {
  const start = H.indexOf("function " + name + "(");
  if (start < 0) throw new Error("test setup: function " + name + " not found (renamed?)");
  let k = H.indexOf("{", start), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(start, k + 1);
}
// Pulls a module-level declaration VERBATIM (so the test uses the shipping value, not
// a copy that can drift) but rebinds it as `var`: in a sloppy direct eval only `var` and
// function declarations leak to the enclosing scope, and the assertions below need to
// read - and, for the configurable radius, temporarily set - these values.
function grabDecl(name) {
  for (const kw of ["const ", "let "]) {
    const i = H.indexOf(kw + name + " =");
    if (i >= 0) return "var " + H.slice(i + kw.length, H.indexOf(";", i) + 1);
  }
  throw new Error("test setup: declaration " + name + " not found (renamed?)");
}

const HELPERS = ["clipLine"];
const M_PER_DEG_LAT = 111320.0;

// Real declarations pulled verbatim so the test uses the SHIPPING tuning values rather
// than copies that can drift.
// eslint-disable-next-line no-eval
eval("const M_PER_DEG_LAT=" + M_PER_DEG_LAT + ";\n" +
     "V.NOGO_MIN_DEPTH_M = 2.3; V.NOGO_BUFFER_M = 5;\n" +
     // HAZ_UNKNOWN_EXTENT and WRECK_CLEAR_MARGIN_M are REQUIRED from chart.js above, so
     // this direct eval reaches the real values through the enclosing scope rather than a
     // second copy parsed back out of the source.
     "var enc={features:[],band:null,minDepth:null};\n" +
     HELPERS.map(grab).join("\n"));

// --- synthetic world ------------------------------------------------------- //
// A FRAME, not a bare point -- buildKeepouts converts through `frame.toEN` now. It still
// carries lat/lon, so ref.lat below and the llEN/fromEN calls are untouched.
const ref = planeFrame({ lat: 38.79, lon: -75.16 });           // the DriX's home water
const cosr = Math.cos(ref.lat * Math.PI / 180);
const enLL = (e, n) => ({ lat: ref.lat + n / M_PER_DEG_LAT, lon: ref.lon + e / (M_PER_DEG_LAT * cosr) });
const ENF = { land: true, depth: true, haz: true, area: false };
const DR = { min: 2.3, max: 0 };

// One charted point feature, in the shape the ENC extract produces.
function feat(cls, e, n, props) {
  const p = enLL(e, n);
  return { role: cls.endsWith("_area") ? "hazard_area" : "hazard_point", cls,
           props: props || {}, geometry: { type: "Point", coordinates: [p.lon, p.lat] } };
}
const ko = (feats) => buildKeepouts(ref, ENF, DR, feats);

// --- assertions ------------------------------------------------------------ //
let fails = 0;
function check(name, cond, detail) {
  console.log((cond ? "  ok   " : "  FAIL ") + name + (detail ? "   [" + detail + "]" : ""));
  if (!cond) fails++;
}
const near = (x, y, tol) => Math.abs(x - y) <= tol;

console.log("Charted point-hazard extent — a wreck is a POSITION, not a 3 m dot:");

// 1-3. EXTENT CLASSIFICATION.
{
  const wreck = feat("Wreck_point", 0, 0);
  const pile = feat("Pile_point", 0, 0);
  check("1. an unsurveyed wreck carries the configured radius, a pile carries none",
        hazExtent(wreck) === V.WRECK_RADIUS_M && hazExtent(pile) === 0,
        "wreck=" + hazExtent(wreck) + " m, pile=" + hazExtent(pile) + " m");
  // V.NOGO_MIN_DEPTH_M is 2.3 here (2.0 m draft + 0.3 UKC) and the clear margin is 1.0.
  check("2. a wreck with charted water over it (VALSOU 4.5) carries no extent",
        hazExtent(feat("Wreck_point", 0, 0, { VALSOU: 4.5 })) === 0,
        "no EXTENT is only half of it - check 13 is whether it is in the model at all");
  check("3. ... but a SHALLOW charted wreck (VALSOU 2.5) keeps the full berth",
        hazExtent(feat("Wreck_point", 0, 0, { VALSOU: 2.5 })) === V.WRECK_RADIUS_M,
        "2.5 m over it vs a 2.3 m floor + 1.0 margin");
}

// 1b. THE ASSUMED EXTENT IS 10 m, FOR ALL FOUR KINDS (Andy, 2026-10-09: "change nogo status for rocks to 10m radius
// from 50m radius" - asked whether rocks only, he chose all four). The page's default and the keep-out module's are
// ONE number in two files (chart.js passes the first, a caller with no options gets the second), so both are held
// here, and each kind is asked through the page's own hazExtent.
{
  const { DEFAULTS } = require("../static/js/keepouts.js");
  const kinds = [...HAZ_UNKNOWN_EXTENT].sort(), r = kinds.map((c) => hazExtent(feat(c, 0, 0)));
  check("1b. an unsounded rock, obstruction, wreck and hulk each assume 10 m, and both defaults say 10",
        V.WRECK_RADIUS_M === 10 && DEFAULTS.wreckRadiusM === 10 && kinds.length === 4
        && ["Hulk_point", "Obstruction_point", "Underwater_Awash_Rock_point", "Wreck_point"].every((c) => kinds.includes(c))
        && r.every((x) => x === 10),
        "V " + V.WRECK_RADIUS_M + ", DEFAULTS " + DEFAULTS.wreckRadiusM + "; " + kinds.map((c, i) => c + " " + r[i]).join(", "));
}

// 4-6. THE REPORTED BUG. A leg passing close to a charted wreck must be refused. At the
// old buffer-only radius every one of these validated CLEAR.
{
  const K = ko([feat("Wreck_point", 0, 0)]);
  const BUF = 3;
  check("4. a point 10 m from the wreck is blocked (was clear at a 3 m buffer)",
        blocked({ e: 10, n: 0 }, K, BUF) === true);
  // At the radius, not at numbers picked for one radius (40 and 80 m were written for 50 m; 10 m since 2026-10-09).
  const IN = V.WRECK_RADIUS_M + BUF - 2, OUT = V.WRECK_RADIUS_M + BUF + 2;
  check("5. a point 2 m inside extent + buffer is still inside the berth; 2 m outside it is clear",
        blocked({ e: IN, n: 0 }, K, BUF) === true && blocked({ e: OUT, n: 0 }, K, BUF) === false,
        "radius = extent " + V.WRECK_RADIUS_M + " + buffer " + BUF + ": " + IN + " m blocked, " + OUT + " m clear");
  // The headline: a straight leg threading 10 m past the wreck.
  const A = enLL(-300, 10), B = enLL(300, 10);
  check("6. A STRAIGHT LEG PASSING 10 m FROM THE WRECK IS REFUSED",
        legClear(A, B, ref, K, BUF) === false);
  const far = legClear(enLL(-300, 300), enLL(300, 300), ref, K, BUF);
  check("7. ... and a leg well clear of it still passes (the fix is not a blanket block)",
        far === true);
}

// 8. Genuinely point-sized objects are UNCHANGED - a pile keeps the plain buffer, so
// the console did not just make every charted mark enormous.
{
  const K = ko([feat("Pile_point", 0, 0)]);
  check("8. a pile is still buffer-sized only (2 m blocked, 10 m clear)",
        blocked({ e: 2, n: 0 }, K, 3) === true && blocked({ e: 10, n: 0 }, K, 3) === false);
}

// 9. THE A* RASTER must see the same disc. If only the exact check knew about the
// extent, the search would plan straight through the wreck and the leg would fail
// rather than route around it.
{
  const K = ko([feat("Wreck_point", 0, 0)]);
  const BUF = 3;
  const route = routeAround(enLL(-300, 0), enLL(300, 0), ref, K, BUF);
  let ok = !!route && route.length > 0, minD = Infinity;
  if (route) {
    const pts = [enLL(-300, 0), ...route, enLL(300, 0)];
    for (let i = 1; i < pts.length; i++) {          // sample each leg, not just vertices
      const a = llEN(pts[i-1].lat, pts[i-1].lon, ref), b = llEN(pts[i].lat, pts[i].lon, ref);
      const n = Math.max(1, Math.ceil(Math.hypot(b.e-a.e, b.n-a.n) / 2));
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        minD = Math.min(minD, Math.hypot(a.e + (b.e-a.e)*t, a.n + (b.n-a.n)*t));
      }
    }
    ok = ok && minD >= V.WRECK_RADIUS_M;
  }
  check("9. the A* search ROUTES AROUND the wreck rather than through it",
        ok, route ? ("closest approach " + minD.toFixed(1) + " m, want >= " + V.WRECK_RADIUS_M)
                  : "no route returned");
}

// 10. Tide correction. VALSOU is charted to datum; the live water level is added, the
// same way depth areas are corrected. A wreck marginal at datum clears on a high tide.
{
  const marginal = feat("Wreck_point", 0, 0, { VALSOU: 3.0 });   // floor 2.3 + margin 1.0 = 3.3
  const atDatum = hazExtent(marginal);
  sea.waterOffset = 1.16;                                            // the tide in the report
  const atTide = hazExtent(marginal);
  sea.waterOffset = 0;
  check("10. VALSOU is tide-corrected (blocked at datum, passable at +1.16 m)",
        atDatum === V.WRECK_RADIUS_M && atTide === 0,
        "datum=" + atDatum + " m, +1.16 m=" + atTide + " m");
}

// 11. THE SECOND HALF OF THE BUG. A persisted mission carried a 3 m buffer - a smaller
// boat's value - and silently applied it to a 2 m-draft vessel whose own file demands
// 5 m. The vessel's buffer is a floor the mission may raise but never undercut.
{
  check("11. the vessel's nogo buffer is a FLOOR a stale mission cannot undercut",
        bufferFloor(3) === 5 && bufferFloor(8) === 8 && bufferFloor(undefined) === 5,
        "vessel 5 m: mission 3 -> " + bufferFloor(3) + ", mission 8 -> " + bufferFloor(8) +
        ", none -> " + bufferFloor(undefined));
}

// 12. The radius is vessel-configurable (planning.wreck_radius_m), so a vessel that
// works a wreck-strewn area can widen it without a code change.
{
  const saved = V.WRECK_RADIUS_M;
  V.WRECK_RADIUS_M = 120;
  const K = ko([feat("Wreck_point", 0, 0)]);
  const wide = blocked({ e: 100, n: 0 }, K, 3) === true;
  V.WRECK_RADIUS_M = saved;
  const K2 = ko([feat("Wreck_point", 0, 0)]);
  check("12. the radius is vessel-configurable, and reverts with the setting",
        wide && blocked({ e: 100, n: 0 }, K2, 3) === false,
        "at 120 m: 100 m blocked; back at " + saved + " m: 100 m clear");
}


// ── 13-14. THE REPORTED CASE: PASSABLE MEANS OUT OF THE MODEL ─────────────────────────
// ⚠ DRIVEN THROUGH buildKeepouts AND THE PAGE'S OWN clipLine, because the whole defect was
// that a function returning the right number (hazExtent = 0) sat beside a model that kept
// the feature anyway. Asking hazExtent again would have agreed with the bug.
{
  const K = ko([feat("Wreck_point", 0, 0, { VALSOU: 4.5 })]);
  const over = legClear(enLL(-300, 0), enLL(300, 0), ref, K, 3);
  check("13. THE REPORTED CASE: a wreck the chart proves passable is not in the model at all",
        K.points.length === 0 && K.passed === 1
        && blocked({ e: 0, n: 0 }, K, 3) === false && over === true,
        K.points.length + " keep-out point(s), " + K.passed + " passed over; a leg straight " +
        "over it is " + (over ? "clear" : "REFUSED") + ". At extent 0 it was still a " +
        "buffer-sized dot, which is what cut the line");

  // The defect itself, in the units it was reported in: a 350 m survey line over the hazard.
  const A = enLL(-175, 0), B = enLL(175, 0);
  const runs = (K2) => clipLine(A, B, ref, K2, 3).map(s => Math.round(
      Math.hypot((s[1].lon - s[0].lon) * M_PER_DEG_LAT * cosr,
                 (s[1].lat - s[0].lat) * M_PER_DEG_LAT)));
  const whole = runs(ko([feat("Underwater_Awash_Rock_point", 0, 0, { VALSOU: 8.8 })]));
  const cut   = runs(ko([feat("Underwater_Awash_Rock_point", 0, 0, {})]));
  check("14. ... and THAT is what stops it cutting a survey line in two",
        whole.length === 1 && whole[0] >= 348
        && cut.length >= 1 && cut[0] < 300,
        "with a charted 8.8 m over it the 350 m line survives as " + JSON.stringify(whole) +
        " m; with NO sounding charted the same line clips to " + JSON.stringify(cut) + " m");
}

// ── 15-17. THE CONTROLS. Every one of these must still be a keep-out. ─────────────────
{
  const blind = feat("Wreck_point", 0, 0, {});
  const shallow = feat("Wreck_point", 0, 0, { VALSOU: 2.5 });   // floor 2.3 + margin 1.0 = 3.3
  const Kb = ko([blind]), Ks = ko([shallow]);
  check("15. CONTROL: no charted sounding is not a pass - unknown keeps the full berth",
        hazPassable(blind) === false && Kb.points.length === 1 && Kb.passed === 0
        && Kb.points[0].r === V.WRECK_RADIUS_M
        && legClear(enLL(-300, 0), enLL(300, 0), ref, Kb, 3) === false,
        "absent VALSOU is UNKNOWN, and the whole point of the assumed radius is that " +
        "unknown is the conservative case");
  check("16. CONTROL: a sounding that does NOT clear the floor is not a pass either",
        hazPassable(shallow) === false && Ks.points.length === 1 && Ks.passed === 0
        && Ks.points[0].r === V.WRECK_RADIUS_M,
        "2.5 m over it against a 2.3 m floor + a 1.0 m margin - it has to beat the floor " +
        "by the margin, so this is never decided at the water's edge");
  const pile = feat("Pile_point", 0, 0, { VALSOU: 99 });
  const Kp = ko([pile]);
  check("17. CONTROL: a pile is never passable, whatever sounding is charted on it",
        hazPassable(pile) === false && Kp.points.length === 1 && Kp.passed === 0
        && blocked({ e: 2, n: 0 }, Kp, 3) === true,
        "a pile, buoy, beacon or mooring point is an obstruction AT THE SURFACE - none of " +
        "them is in HAZ_UNKNOWN_EXTENT, so none of them ever reaches the sounding test");
}

// ── 18. THE RASTER SEES THE SAME MODEL ────────────────────────────────────────────────
// If only the exact check knew, the A* search would still swing round something the leg
// check allows - which is the mirror image of the fault check 9 exists for.
{
  const K = ko([feat("Wreck_point", 0, 0, { VALSOU: 4.5 })]);
  const route = routeAround(enLL(-300, 0), enLL(300, 0), ref, K, 3);
  let minD = Infinity;
  const pts = [enLL(-300, 0), ...(route || []), enLL(300, 0)];
  for (let i = 1; i < pts.length; i++) {
    const a = llEN(pts[i-1].lat, pts[i-1].lon, ref), b2 = llEN(pts[i].lat, pts[i].lon, ref);
    const n = Math.max(1, Math.ceil(Math.hypot(b2.e-a.e, b2.n-a.n) / 2));
    for (let k = 0; k <= n; k++) { const t = k / n;
      minD = Math.min(minD, Math.hypot(a.e + (b2.e-a.e)*t, a.n + (b2.n-a.n)*t)); }
  }
  check("18. the A* raster drops it too - the search does not swing round a passable hazard",
        minD < 5,
        "closest approach " + minD.toFixed(1) + " m; check 9 wants >= " +
        V.WRECK_RADIUS_M + " m for the UNSOUNDED wreck, and this wants the opposite");
}

// ── 19. TIDE, ON THE DROP AND NOT ONLY ON THE EXTENT ──────────────────────────────────
{
  const marginal = feat("Wreck_point", 0, 0, { VALSOU: 3.0 });   // floor 2.3 + 1.0 = 3.3
  const atDatum = ko([marginal]);
  sea.waterOffset = 1.16;
  const atTide = ko([marginal]);
  sea.waterOffset = 0;
  check("19. the DROP is tide-corrected, not just the extent",
        atDatum.points.length === 1 && atDatum.passed === 0
        && atTide.points.length === 0 && atTide.passed === 1,
        "at datum it is in the model; at +1.16 m it is not - and on a falling tide it " +
        "comes back, which is the direction that matters");
}

// ── 20-21. SAYING SO, AND AT WHICH FLOOR ──────────────────────────────────────────────
// ⚠ THE READOUT IS DRIVEN, NOT GREPPED. A model that removes something the chart draws has
// to account for it somewhere the operator can find, and `if(false)` in front of the
// sentence would leave every string a source check looks for exactly where it was.
{
  const RO = grab("nogoReadout");
  // eslint-disable-next-line no-eval
  eval(grab("bandWord"));               // the readout says the band through it (2026-11-04)
  // (`ready`: the row reads a model's zones only while it is in force - 2026-12-05, tests/nogo_readout.js 36b)
  const nogo = { band: "enc_harbour", busy: false, ready: true, ko: { passed: 3 } };
  const chartInk = { lines: [], areas: [], note: null };
  const nogoKindCounts = () => ({ land: 40, "a charted hazard": 7 });
  // eslint-disable-next-line no-eval
  const readout = eval("(" + RO + ")");
  const said = readout().title;
  nogo.ko.passed = 0;
  const silent = readout().title;
  check("20. the model accounts for what it dropped, where the operator can find it",
        /Passed over: 3 charted hazards/.test(said) && /clears 2\.3 m by 1 m/.test(said)
        && /chart carries a sounding/.test(said) && /live water level/.test(said)
        && /Still DRAWN on the chart/.test(said)
        // (the bubble is two sentences and a manual section now - tests/tip_brevity.js: the rule for a hazard with no
        // sounding is in the section it names)
        && /A hazard with no charted sounding is unknown/.test(fs.readFileSync(path.join(__dirname, "..", "tools", "build_ops_manual.js"), "utf8"))
        && !/Passed over/.test(silent),
        "with 3 dropped the Nogo row's tooltip says so, and says the AUTHORITY (the chart's " +
        "own sounding, tide-corrected) rather than only the arithmetic; with none it says " +
        "nothing at all rather than \"0 hazards\"");

  // ⚠ AND THE FLOOR IS THE EFFECTIVE ONE. Two floors used to reach one model build - the
  // depth areas filtered at the deeper of the hull's limit and the operator's Min depth,
  // the hazard rule at the hull's alone. A test that REMOVES a keep-out must never be
  // judged at a shallower floor than the water around it.
  const marginal = feat("Wreck_point", 0, 0, { VALSOU: 3.5 });   // hull 2.3 + 1.0 = 3.3
  const atHull = hazPassable(marginal);
  V.OPER_MIN_DEPTH_M = 4.0;                                      // operator asks 4 m -> 5.0
  const atOper = hazPassable(marginal);
  const K = buildKeepouts(ref, ENF, { min: 4.0, max: 0 }, [marginal]);
  delete V.OPER_MIN_DEPTH_M;
  check("21. the rule is judged at the EFFECTIVE floor, not the hull's alone",
        atHull === true && atOper === false && K.points.length === 1 && K.passed === 0,
        "3.5 m over it passes the hull's 2.3 m floor but not an operator asking for 4 m - " +
        "and the operator's number is the one the rest of the model was built at");
}

// ── 22-25. THE OVER-APPROXIMATION CONTRACT, AT THE EDGE OF THE SEARCH WINDOW ─────────
//
// This suite's own header already states the rule: "BOTH clearance paths honour it: the
// exact `legClear` check AND the A* occupancy raster. If only the exact check knew, the
// search would plan through the wreck and the leg would simply fail instead of routing
// around." routing.js states the other half verbatim - "over-approximates the keep-outs,
// so a raster-clear shortcut is genuinely clear" - and `legPath` acts on a raster-clear
// leg with NO re-check. So a cell the raster leaves FREE where `blocked()` refuses is a
// COMMANDED leg through a keep-out, and that is what the boundary rows were.
//
// The grid's own points span [x0, x0+(W-1)*cell] while the window cull ran to x0+W*cell,
// which opened two DISJOINT holes: a feature just outside was culled AND every sample of
// it rounded to -1, and one inside the window past the last row's centre rounded to H.
// Either way the dilation had nothing to grow. Measured on master, 100x100 at 3 m: 100
// free cells the exact test refuses, the closest 1.50 m from a dock at a 3 m buffer, and
// `legPath` shipped three commanded legs whose closest approach was 1.80 m.
{
  const BW = 100, BH = 100, bcell = 3, bx = 0, by = 0, buf = 3;
  const quay = (n) => {
    const pts = [{ e: -60, n }, { e: 400, n }];
    return { polys: [], lines: [{ pts, bb: bbOf(pts), kind: "a quay" }],
             points: [], marks: [], sys: [], chans: [] };
  };
  // ⚠ THIN, AND ENTIRELY BELOW THE FIRST ROW. A dock whose bbox still overlaps the window
  // is culled by NEITHER version of the gate, so it could only ever re-test the stamp.
  const dock = (n, half) => {
    const ring = [{ e: -60, n: n - half }, { e: 400, n: n - half },
                  { e: 400, n: n + half }, { e: -60, n: n + half }];
    return { polys: [{ ring, bb: bbOf(ring), kind: "a dock" }],
             lines: [], points: [], marks: [], sys: [], chans: [] };
  };
  const freeButBlocked = (ko) => {
    const g = new Uint8Array(BW * BH);
    rasterKeepouts(g, BW, BH, bx, by, bcell, ko, buf);
    let free = 0, worst = Infinity;
    for (let gy = 0; gy < BH; gy++) {
      for (let gx = 0; gx < BW; gx++) {
        const p = { e: bx + gx * bcell, n: by + gy * bcell };
        if (blocked(p, ko, buf) && !g[gy * BW + gx]) {
          free++;
          worst = Math.min(worst, Math.abs(p.n - (ko.lines[0] ? ko.lines[0].pts[0].n
                                                              : ko.polys[0].ring[0].n)));
        }
      }
    }
    return { free, worst: free ? +worst.toFixed(2) : null };
  };
  // a LINE and a POLYGON, because ko.lines and ko.polys are gated by two separate
  // statements a few lines apart - a fix applied to one of them is the half-fix that ships
  const lineOut = freeButBlocked(quay(-1.8));
  const lineTop = freeButBlocked(quay(298.5));
  const polyOut = freeButBlocked(dock(-3.0, 1));
  const mid = freeButBlocked(quay(150.0));
  check("22. a keep-out at the edge of the search window still paints the boundary row - " +
        "the raster may over-approximate and must never under-approximate",
        lineOut.free === 0 && polyOut.free === 0,
        "a quay 1.8 m below the first row left " + lineOut.free + " cell(s) that blocked() " +
        "refuses (closest " + lineOut.worst + " m at a 3 m buffer); a dock 3 m below it left " +
        polyOut.free + ". Both were culled before a sample was taken AND rounded to -1 - " +
        "two gates, and both had to move");
  check("22b. ... and so does one INSIDE the window, past the last row's centre",
        lineTop.free === 0,
        lineTop.free + " cell(s) free (closest " + lineTop.worst + " m). This one was " +
        "never culled: it was dropped a sample at a time, rounding to gy = H, and the " +
        "dilation had nothing to grow");
  check("22c. CONTROL: mid-window, where the raster was always right",
        mid.free === 0,
        mid.free + " free cells - if this moves, the fault is in the sweep, not at the edge");
  // THE ACCEPTANCE HALF. The clamp is per SAMPLE, not per feature: one that dragged distant
  // geometry onto the boundary would satisfy every line above and refuse the search water
  // it can plainly use. Asked of stampSeg directly, because the padded cull now stands in
  // FRONT of that test and shadows it - no keep-out model can reach it with geometry far
  // enough out to smear.
  const gFar = new Uint8Array(BW * BH);
  const farRing = [{ e: 5000, n: 5000 }, { e: 9000, n: 5000 },
                   { e: 9000, n: 9000 }, { e: 5000, n: 9000 }];
  rasterKeepouts(gFar, BW, BH, bx, by, bcell,
                 { polys: [{ ring: farRing, bb: bbOf(farRing), kind: "a landmass" }],
                   lines: [], points: [], marks: [], sys: [], chans: [] }, buf);
  const farCells = gFar.reduce((a, b) => a + b, 0);
  const gSeg = new Uint8Array(BW * BH), gCut = new Uint8Array(BW * BH);
  stampSeg(gSeg, BW, BH, bx, by, bcell, { e: 180, n: 150 }, { e: 9000, n: 320 }, 4);
  stampSeg(gCut, BW, BH, bx, by, bcell, { e: 180, n: 150 }, { e: 330, n: 153 }, 4);
  const farSeg = gSeg.reduce((a, b) => a + b, 0), nearSeg = gCut.reduce((a, b) => a + b, 0);
  // ⚠ 23b IS HERE BECAUSE TAKING OWNERSHIP OF A FILE TAKES OWNERSHIP OF ITS TESTS.
  // asv_core's suite catches "the dilation stops following the buffer" ("blocks MORE,
  // never less"), and that stopped guarding this copy the moment the ASV-OWNS header went
  // on it. Measured: with `rad` forced to 1, wreck_clearance, buoy_lane, track_edge,
  // hold_point, turn_channel and gate_endpoint were ALL still green. The raster is what
  // the A* search walks, so a dilation that does not reach the keep-clear margin lets it
  // plan inside the very buffer legClear will then refuse.
  const gNarrow = new Uint8Array(BW * BH), gWide = new Uint8Array(BW * BH);
  const mid2 = quay(150.0);
  rasterKeepouts(gNarrow, BW, BH, bx, by, bcell, mid2, 3);
  rasterKeepouts(gWide, BW, BH, bx, by, bcell, mid2, 30);
  const nCells = gNarrow.reduce((a, b) => a + b, 0), wCells = gWide.reduce((a, b) => a + b, 0);
  check("23b. a WIDER keep-clear buffer blocks strictly more cells - the dilation follows " +
        "the buffer, it is not a constant",
        wCells > nCells * 2,
        "3 m -> " + nCells + " cells, 30 m -> " + wCells + ". With the radius pinned at 1, " +
        "every ASV suite that touches the raster stayed green: this is the check asv_core " +
        "used to keep for us");
  check("23. ... and nothing distant is dragged onto the edge: a landmass 5 km out paints " +
        "nothing, and a segment running 9 km past the grid paints no more than one that " +
        "stops at its edge",
        farCells === 0 && farSeg <= nearSeg,
        "landmass " + farCells + " cells; segment far " + farSeg + " vs near " + nearSeg +
        " - without the per-sample bound the far half clamps onto cells up the edge the " +
        "segment never visits (measured on this fixture: 88)");
}

// 24-24h. THE SHIPWRECKS OPTION (Andy, 2026-09-30: "on the survey settings card add options to disregard shipwreck
// avoidance and shipping channel avoidance to the existing 4 options"). `wreck` off drops the charted wrecks - points
// AND areas - and counts what it dropped; it only ever NARROWS, so a wreck its own class has switched off is not
// counted and cannot be armed by it, a wreck a sounding proves passable is counted as passed, and every other hazard
// stays exactly where it was.
{
  const sq = (e0, n0, s) => {
    const r = [enLL(e0, n0), enLL(e0 + s, n0), enLL(e0 + s, n0 + s), enLL(e0, n0 + s)].map(p => [p.lon, p.lat]);
    r.push(r[0]);
    return r;
  };
  const wreckPt = feat("Wreck_point", 0, 0);
  const wreckAr = { role: "hazard_area", cls: "Wreck_area", props: {}, geometry: { type: "Polygon", coordinates: [sq(200, 0, 20)] } };
  const rock = feat("Underwater_Awash_Rock_point", 400, 0);
  const obsAr = { role: "hazard_area", cls: "Obstruction_area", props: {}, geometry: { type: "Polygon", coordinates: [sq(600, 0, 20)] } };
  const passWreck = feat("Wreck_point", 800, 0, { VALSOU: 9.0 });        // charted water over it that clears the floor
  const all = [wreckPt, wreckAr, rock, obsAr, passWreck];
  const on = buildKeepouts(ref, ENF, DR, all);                             // ENF has no `wreck` key: the default
  const off = buildKeepouts(ref, { ...ENF, wreck: false }, DR, all);
  const say = (m) => m.points.length + " point(s), " + m.polys.length + " poly(s), wrecksOff " + m.wrecksOff
                   + ", passed " + m.passed;
  check("24. by default - no `wreck` key at all - a charted wreck is enforced, its point and its area alike",
        on.points.length === 2 && on.polys.length === 2 && on.wrecksOff === 0 && on.passed === 1, say(on));
  const ptE = off.points.map(p => Math.round(p.e)), polyE = off.polys.map(p => Math.round(Math.min(...p.ring.map(q => q.e))));
  check("24b. Shipwrecks OFF drops the wreck point AND the wreck area, counts both, and leaves the rock and the "
        + "obstruction area exactly where they were",
        off.points.length === 1 && ptE[0] === 400 && off.polys.length === 1 && polyE[0] === 600 && off.wrecksOff === 2,
        say(off) + "; kept points at e=" + ptE.join(",") + ", polys from e=" + polyE.join(","));
  check("24c. ... and a wreck a charted sounding proves passable is counted as PASSED, not as disregarded",
        off.passed === 1 && on.passed === 1, "passed " + off.passed + " off, " + on.passed + " on");
  const hzOff = buildKeepouts(ref, { ...ENF, haz: false, wreck: false }, DR, [wreckPt]);
  const ldOff = buildKeepouts(ref, { ...ENF, land: false, wreck: false }, DR, [wreckAr]);
  const armed = buildKeepouts(ref, { ...ENF, haz: false, land: false, wreck: true }, DR, [wreckPt, wreckAr]);
  check("24d. it only NARROWS: a wreck its own class switched off is not counted as disregarded, and Shipwrecks "
        + "ON cannot arm one that Aids & hazards or Land / shore / docks switched off",
        hzOff.wrecksOff === 0 && hzOff.points.length === 0 && ldOff.wrecksOff === 0 && ldOff.polys.length === 0
        && armed.points.length === 0 && armed.polys.length === 0,
        "haz off: " + say(hzOff) + " | land off: " + say(ldOff) + " | both off, wreck on: " + say(armed));
  const legOn = legClear(enLL(-60, 10), enLL(60, 10), ref, on, 5), legOff = legClear(enLL(-60, 10), enLL(60, 10), ref, off, 5);
  check("24e. a leg the wreck refused is clear with Shipwrecks OFF - which is what disregarding it means",
        legOn === false && legOff === true, "on: " + legOn + ", off: " + legOff);
  let threw = null;
  try { buildKeepouts(ref, { ...ENF, wrecks: false }, DR, all); } catch (e) { threw = e.message; }
  check("24f. a MISSPELLED option is refused, not ignored - `wrecks: false` would otherwise leave every wreck armed "
        + "while the operator believed they were off",
        !!threw && /unknown enforcement key "wrecks"/.test(threw), "threw: " + threw);
  // 24g. THE PAGE OFFERS IT AND READS IT. On the card beside the four, checked - armed - on a fresh page; folded into
  // nogo.enf by applyNogoControls; a change rebuilds like the other four; a disregarded wreck AREA is not drawn as a
  // keep-out, and the layer's cache key names the toggle so the picture follows it.
  // the drawing is chartlayers.js's since 2026-10-17 (the page gathers its state: nogoDrawData)
  const CLS = fs.readFileSync(path.join(__dirname, "..", "static", "js", "chartlayers.js"), "utf8");
  const anc = grab("applyNogoControls"), lk = grab("nogoLayerKeyNow"), nd = grab("nogoDrawData");
  const dn = CLS.slice(CLS.indexOf("export function drawNogo("), CLS.indexOf("export function drawLawBands("));
  const ST = fs.readFileSync(path.join(__dirname, "..", "static", "js", "state.js"), "utf8");
  check("24g. the survey card offers Shipwrecks, armed by default on the card and in state.js, folded into nogo.enf, "
        + "rebuilding on change, and a disregarded wreck AREA is neither drawn as a keep-out nor cached past the toggle",
        /<input type="checkbox" id="enf_wreck" checked\/>Shipwrecks<\/label>/.test(H)
        && /NOGO_ENF = \{[^}]*wreck:true[^}]*\}/.test(ST)
        && /wreck:\$\("#enf_wreck"\)\.checked/.test(anc)
        && /\["#enf_land","#enf_depth","#enf_haz","#enf_area","#enf_wreck","#enf_chan"\]\.forEach/.test(H)
        && /if\(f\.cls==="Wreck_area" && enf\.wreck===false\) continue;/.test(dn) && /enf: \{\.\.\.\(nogo\.enf \|\| \{\}\)\}/.test(nd)
        && /enf\.wreck !== false/.test(lk),
        "the card's checkbox, state.js's NOGO_ENF, applyNogoControls, the change list, drawNogo and nogoLayerKeyNow");
  check("24h. ... and a punch made with it off SAYS how many charted wrecks it disregarded, because a plan run over a "
        + "wreck has to say why",
        grab("punchOut").includes("(ko.wrecksOff?`, Shipwrecks OFF: ${ko.wrecksOff} charted wreck(s) in the area are "
                                  + "not keep-outs`:``)"),
        "the punch summary in punchOut");
}

// 25. A ROW OF ROCKS CLOSER THAN TWO BUFFERS IS A WALL (the review of 2026-11-29: F1 of the adversarial review of its
// finding 1). The raster drew a rock's disc round its rounded center at a rounded radius, so its edge could lie past what
// the dilation's slack covers: rocks 24.5 m apart - 4.5 m between their 10 m extents, under the 6 m a way between two of
// them needs at a 3 m buffer - read open, and legPath, a survey hop, a Go-To and a drawn transit all went between two of
// them 0.58 m off one; the gate gave up and shipped the search's own route unchecked. Every leg of each, measured here
// against every rock's extent, keeps the buffer now - round the end of the row.
{
  const { legPath } = require("../static/js/routing.js");
  const { routePlan, planNogoRoute } = require("../static/js/passage.js");
  const { nogo } = require("../static/js/state.js");
  const GF = planeFrame({ lat: 42.0, lon: -70.0 });
  const LLc = (e, n) => { const q = GF.fromEN(e, n); return [q.lon, q.lat]; };
  const gll = (e, n) => { const q = GF.fromEN(e, n); return { lat: q.lat, lon: q.lon }; };
  const feats = [{ role: "depth_area", cls: "Depth_Area", props: { DRVAL1: 10, DRVAL2: 20 },
                   geometry: { type: "Polygon", coordinates: [[LLc(-3000, -3000), LLc(3000, -3000), LLc(3000, 3000), LLc(-3000, 3000), LLc(-3000, -3000)]] } }];
  for (let x = -700; x <= 700; x += 24.5) feats.push({ role: "hazard_point", cls: "Underwater_Awash_Rock_point", props: {},
                                                       geometry: { type: "Point", coordinates: LLc(x + 2.2, 0) } });
  const buf = 3, buf0 = V.NOGO_BUFFER_M, nogo0 = { ...nogo };
  V.NOGO_BUFFER_M = buf;
  const kr = buildKeepouts(GF, { land: true, depth: true, haz: true, area: false, wreck: true, chan: true }, { min: 4.0, max: 0 }, feats);
  Object.assign(nogo, { ready: true, frame: GF, ko: kr, buffer: buf, bbox: null, unread: null, ais: null, failed: null });
  const dPS = (p, a, b) => { const dx = b.e - a.e, dy = b.n - a.n, L2 = dx * dx + dy * dy;
    const t = L2 ? Math.max(0, Math.min(1, ((p.e - a.e) * dx + (p.n - a.n) * dy) / L2)) : 0;
    return Math.hypot(p.e - a.e - t * dx, p.n - a.n - t * dy); };
  const nearest = (route) => { if (!route) return null; const en = route.map((q) => GF.toEN(q)); let m = Infinity;
    for (let i = 1; i < en.length; i++) for (const q of kr.points) m = Math.min(m, dPS(q, en[i - 1], en[i]) - q.r);
    return m; };
  const A = gll(13.7, -150), B = gll(-8.9, 160);
  let got;
  try {
    const lp = legPath(A, B, GF, kr, buf), sv = routePlan(A, [{ ...A, sv: 1 }, { ...B, sv: 1 }], false, buf, undefined, {});
    const go = planNogoRoute(A, B, {}), dt = routePlan(A, [B], true, buf);
    got = { legPath: nearest(lp && [A, ...lp]), surveyHop: sv.unroutable.length ? null : nearest([A, ...sv.route]),
            goTo: go.route ? nearest([A, ...go.route]) : null, transit: dt.unroutable.length ? null : nearest([A, ...dt.route]),
            rocks: kr.points.length, extent: kr.points[0].r };
  } finally {
    V.NOGO_BUFFER_M = buf0;
    for (const k of Object.keys(nogo)) delete nogo[k];
    Object.assign(nogo, nogo0);
  }
  const vals = [got.legPath, got.surveyHop, got.goTo, got.transit];
  check("25. A ROW OF ROCKS 4.5 m APART IS A WALL AT A 3 m BUFFER: legPath, a survey hop, a Go-To and a drawn transit across it "
        + "each route, and every leg keeps the buffer off every rock's extent (was: between two of them, 0.58 m off one)",
        got.rocks === 58 && got.extent === 10 && vals.every((v) => v != null && v >= buf - 0.01),
        Object.entries(got).map(([k, v]) => k + " " + (v == null ? "refused" : +v.toFixed(2))).join(", "));
}

console.log(fails ? "\n" + fails + " CHECK(S) FAILED" : "\nall checks passed");
process.exit(fails ? 1 : 0);
