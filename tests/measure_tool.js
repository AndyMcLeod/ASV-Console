// tests/measure_tool.js - the chart MEASUREMENT TOOL and the right-click menu that arms it.
//
// WHY THIS EXISTS. Andy asked for a ruler on the chart: right-click -> Measure, click a
// point, move, click again, with the distance running ALONG the line. Three things about
// that are easy to get wrong in ways that look fine on screen, and each has bitten this
// console before under a different name:
//
//   * THE VALUE, NOT THE LABEL. The AIS range control shipped a field labelled nm holding
//     a km number - wrong by 1.852, with a plausible figure on screen. So check 2 asserts
//     1852 m reads "1.00 nm", not "1.85 nm", and that the pill moves it BOTH ways.
//   * THE RECIPROCAL. The survey card derived a line's direction and got its reciprocal
//     back (typed 327, card read 147). A bearing is only right if reversing the endpoints
//     moves it by 180 - check 4 measures exactly that.
//   * PAINTED UNDER SOMETHING. The pattern move grip was drawn, live and invisible, because
//     the boat marker painted over it. Check 22 pins drawMeasure() after the boat in
//     render().
//
// And one that is new here: a right-click fires mousedown AND mouseup, so the gesture that
// opens the menu would ALSO have run the chart's mode chain - anchoring a measurement, or
// (latent long before this feature) dropping a waypoint. Check 12 holds that guard.
//
//   node tests/measure_tool.js      # exit 0 = pass, 1 = fail   (stdlib Node, no deps)
//
// PROVEN BY MUTATION (each mutation run, results in HANDOFF_ARCHIVE.md, "THE MEASURING TOOL + THE CHART CONTEXT MENU"):
//   * measLabel hand-rolls (m/1000).toFixed(2)+" km"      -> 1,2 fail
//   * bearing taken b->a (the reciprocal)                 -> 4 fails
//   * bearing printed unpadded (String(deg))              -> 5 fails
//   * the upside-down flip dropped                        -> 6 fails
//   * MEAS_LABEL_MIN_PX floor dropped (label always)      -> 7 fails
//   * second click replaces instead of completing         -> 9,10 fail
//   * the measure branch moved ABOVE the `moved > 5` pan   -> 11 fails
//     guard
//   * mousedown's `e.button !== 0` guard removed          -> 12 fails
//   * cmGate re-derives the arm rule from S.armed         -> 14,15 fail
//   * a disabled row acts anyway (the .off check dropped) -> 16 fails
//   * a row reads the LIVE pointer instead of menuLL      -> 17 fails
//   * the viewport clamp dropped                          -> 18 fails
//   * setMode stops dropping the pending leg              -> 21 fails
//   * drawMeasure moved above the boat in render()        -> 22 fails
// PROVEN BY MUTATION, 2026-12-05 (Set Home says what a return would do: 7 page mutants on scratch copies through ASV_HTML,
// 7 of 7 caught): tight water passed in silence again, a home held off said as refused, a refusal passed in silence, the
// held-off distance not said, a bad home not set at all -> 15b6; the hold test asked without the return's own options
// -> 15b2, 15b6; the not-checked warning lost -> 15b4
// PROVEN BY MUTATION, 2026-12-06 (Set Home's test counts the vessels not under way round the point - Andy: "Make Set
// Home's test count moored vessels" - and, with the two planner gaps fixed the same day - Andy: "Yes fix both" - counts
// them at any distance): 26 mutants, each ONE change on a scratch clone of the tree with the clone's own suites run
// there, 26 of 26 caught. In the page's doSetHome (17):
//   the vessels never read (the chart's model alone, as before)       -> 15b7, 15b7b, 15b7c, 15b7d, 15b7e, 15b7f
//   the read written into the plan's own read (nogo.ais)              -> 15b7, 15b7b, 15b7e
//   the model laid round the plan's read, not this test's             -> 15b7, 15b7b, 15b7d, 15b7e, 15b7f
//   the hold-point test asked in the chart's model alone              -> 15b2, 15b7, 15b7b, 15b7d, 15b7e, 15b7f
//   the vessels' model handed without the return's own options        -> 15b2, 15b7
//   a newer Set Home given while the vessels are read not honored     -> 15b7c
//   the vessels read AFTER the Home is sent                           -> 15b7, 15b7b, 15b7c, 15b7d, 15b7e
//   the model's presence decided BEFORE the vessels are read          -> 15b7c, 15b7d
//   the vessels read for a point the chart was not read over          -> 15b7c
//   the vessels read with no model loaded                             -> 15b7c
//   the vessels read somewhere other than the chosen point            -> 15b7, 15b7b, 15b7c, 15b7e
//   the read laid round whatever its age                              -> 15b7b
//   the generation check after the CHART read removed                 -> 15b5
//     (the review of Set Home's change: the check after the vessels' read masked it while 15b5's stand-in answered
//     a withdrawn read as read - it answers false now)
//   the model's presence decided before the point is sent             -> 15b7d
//   the model built before the point is sent                          -> 15b7d
//   the reach rule back (past RTH_MAX_M, the chart's model alone)     -> 15b7e
//   the vessels counted only where she has a fix                      -> 15b7e
// in passage.js passageKo (3; tests/ais_keepout.js M10 catches each of them too):
//   it ignores the read it is handed (always the plan's)              -> 15b7, 15b7b, 15b7d, 15b7e, 15b7f
//   handed null, it falls back to the plan's read                     -> 15b7b
//   handed nothing, it lays round no read (the plans' default gone)   -> 15b7, 15b7f
// and where a route's END is tested (6; every suite that caught each, as the run found):
//   passageHoldTarget lays no vessels (the chart's model alone)       -> 15b7f; ais_keepout.js M11; route_worker.js 3c
//   passageHoldTarget drops the caller's options with the model       -> ais_keepout.js M11
//   the route worker's holdRoute asks the chart's model alone         -> 15b7f; route_worker.js 3c
//   the page's section closure (sailSend) asks the chart alone        -> 15b7f; passage_sail.js 14e
//   the page's transit closure (doTransit) asks the chart alone       -> 15b7f; hold_point.js 9b; chart_box.js 6c
//   the page no longer imports passageHoldTarget                      -> 15b7f
//
// PROVEN BY MUTATION, 2026-12-06 (the fixes of the b664da5 review's findings A-M, and of their own review; Andy,
// 2026-12-06: "Yes, fix them") - 4 mutations RUN against this suite, each one change in a scratch clone of the tree
// with this suite run there as the hook runs it; 4 caught here, none by a throw alone:
//   * the condition dropped (b664da5's sentence back)               -> 15b6, 15b7, 15b7d, 15b7e, 15b8
//   * the refusal said softly                                       -> 15b6, 15b7, 15b7d, 15b7e, 15b8
//   * the condition made about the point, not the water             -> 15b6, 15b7, 15b7d, 15b7e, 15b8
//   * Set Home plans a route from her fix (a search on this thread) -> 15b8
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

// LAYER-0 HELPERS COME FROM THE REAL MODULES, not from asv.html's source text.
// These moved out of the page on 2026-08-09. Requiring them means a renamed or
// deleted export fails HERE, loudly, instead of silently reverting to a stale copy;
// and the checks below exercise the shipped function rather than an eval of its text.
// Top-level so the suite's DIRECT eval() of page functions still resolves them.
const { azTo, distTo } = require("../static/js/geodesy.js");
const { fmtDist, setDistUnit } = require("../static/js/units.js");

// ASV_HTML points this at a SIDECAR copy for a mutation run - without it a sweep writes
// its mutants to a file this suite never reads and scores every one as SURVIVED (audited
// 2026-09-21: 21 of the 53 suites reading this page had no override).
const H = fs.readFileSync(process.env.ASV_HTML
                || path.join(__dirname, "..", "static", "asv.html"), "utf8");

let fails = 0, ran = 0;
// Every condition is a thunk and a THROW is a failed check, never a dead process - a
// harness that cannot survive the fault it tests for cannot report it.
function check(name, cond, detail) {
  ran++;
  let ok, note;
  try { ok = !!cond(); note = typeof detail === "function" ? detail() : detail; }
  catch (e) { ok = false; note = "THREW: " + e.message; }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (note ? "   [" + note + "]" : ""));
  if (!ok) fails++;
}

// Scenario setup that runs OUTSIDE a thunk (so a failure note can report the state the
// check actually saw) must still survive the fault it is testing for: a mutation that makes
// openChartMenu throw would otherwise kill the process before a single FAIL line printed,
// and the runner would score that as SURVIVED. attempt() turns the throw into data.
function attempt(fn) {
  try { return { ok: true, value: fn() }; }
  catch (e) { return { ok: false, err: e.message }; }
}

function grab(name) {
  const start = H.indexOf("function " + name + "(");
  if (start < 0) throw new Error("test setup: function " + name + " not found (renamed?)");
  let k = H.indexOf("{", start), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(start, k + 1);
}
// The gesture lives in an anonymous listener, not a named function, so grab its BODY and
// run the real shipped code rather than a paraphrase of it. Testing a paraphrase is how a
// clamp stayed green while its only caller lost it.
function grabListener(target, type) {
  const needle = target + '.addEventListener("' + type + '"';
  const start = H.indexOf(needle);
  if (start < 0) throw new Error("test setup: no " + target + " " + type + " listener (renamed?)");
  const open = H.indexOf("{", H.indexOf("=>", start));
  let k = open, depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(open, k + 1);
}

console.log("Measurement tool — a ruler on the chart, and the menu that arms it:");

// ---- the readout that flows along the line ----------------------------------------- //
// Real geodesy + the real formatter: measLabel is only correct if the console's own
// distance and azimuth functions are the ones behind it.
var M_PER_DEG_LAT = 111320;   // distUnit now lives in units.js (setDistUnit)
// eslint-disable-next-line no-eval
eval(grab("measLabel"));

const MEAS_SRC = grab("measLabel");
check("1  distance goes through fmtDist, so a measurement follows the UNITS pill",
  () => /fmtDist\s*\(\s*distTo\s*\(/.test(MEAS_SRC) && !/\/\s*1000/.test(MEAS_SRC),
  () => MEAS_SRC.replace(/\s+/g, " ").slice(0, 96));

// 1852 m due east of the origin. The VALUE is what is asserted, in both units - a field
// merely LABELLED nm passes a label check while showing kilometres.
const A = { lat: 40.0, lon: -75.0 };
const eastM = (m) => ({ lat: A.lat, lon: A.lon + m / (M_PER_DEG_LAT * Math.cos(A.lat * Math.PI / 180)) });
check("2  the nm VALUE converts both ways (1852 m = 1.00 nm, 1.85 km)", () => {
  setDistUnit("nm"); const nm = measLabel({ a: A, b: eastM(1852) });
  setDistUnit("km"); const km = measLabel({ a: A, b: eastM(1852) });
  return /^1\.00 nm/.test(nm) && /^1\.85 km/.test(km);
}, () => { setDistUnit("nm"); const n = measLabel({ a: A, b: eastM(1852) }); setDistUnit("km"); return n + " / " + measLabel({ a: A, b: eastM(1852) }); });

check("3  a short leg still reads in metres (the standing units rule)", () => {
  setDistUnit("nm"); const s = measLabel({ a: A, b: eastM(240) }); setDistUnit("km");
  return /^240 m/.test(s);
}, () => { setDistUnit("nm"); const s = measLabel({ a: A, b: eastM(240) }); setDistUnit("km"); return s; });

// A bearing is only right if reversing the endpoints moves it by 180.
check("4  the bearing is the TRUE azimuth a->b, not its reciprocal", () => {
  const north = { lat: A.lat + 0.02, lon: A.lon };
  const fwd = measLabel({ a: A, b: north }), rev = measLabel({ a: north, b: A });
  return /· 000°$/.test(fwd) && /· 180°$/.test(rev);
}, () => measLabel({ a: A, b: { lat: A.lat + 0.02, lon: A.lon } }) + " / " +
        measLabel({ a: { lat: A.lat + 0.02, lon: A.lon }, b: A }));

check("5  the bearing is zero-padded to three digits, as a chart reads one", () => {
  const p = { lat: A.lat + 0.01, lon: A.lon }, q = { lat: A.lat, lon: A.lon + 0.0002 };
  return /· 0\d\d°$/.test(measLabel({ a: A, b: p })) && /· 0\d\d°$/.test(measLabel({ a: A, b: q }));
}, () => measLabel({ a: A, b: { lat: A.lat + 0.01, lon: A.lon } }));

// ---- the label as DRAWN: never upside-down, never on a leg too short to carry it ---- //
// A canvas stub that records what actually reached the context. The rotation is the whole
// point of "flows along the line", and it is invisible to any source-shape check.
function fakeCtx() {
  const c = {
    _rot: [], _text: [], _stack: 0,
    save() { c._stack++; }, restore() { c._stack--; },
    beginPath() {}, moveTo() {}, lineTo() {}, arc() {}, stroke() {}, fill() {},
    setLineDash() {}, translate() {},
    // A monospace approximation that answers for the CURRENT font, like the real one.
    // A fake returning a constant width would let the fit test pass while the threshold
    // ignored the font entirely - which is the whole thing check 7 now exists to catch.
    measureText(t) {
      const px = parseFloat((/(\d+(?:\.\d+)?)px/.exec(c.font) || [0, 10])[1]);
      return { width: String(t).length * px * 0.6 };
    },
    rotate(a) { c._rot.push(a); },
    strokeText(t) { c._text.push(t); }, fillText(t) { c._text.push(t); },
    font: "", textAlign: "", lineWidth: 0, strokeStyle: "", fillStyle: "",
  };
  return c;
}
var ctx = fakeCtx();
var MEAS_COL, MEAS_FONT_PX, MEAS_FONT, MEAS_LABEL_GAP, MEAS_HALO_PX, MEAS_LABEL_PAD_PX;
// `const` inside eval() is scoped to the eval, so it would never reach these vars -
// strip the keyword and let each become a plain assignment. Taken from the page rather
// than restated here, so a retuned font is measured, never assumed.
for (const name of ["MEAS_COL", "MEAS_FONT_PX", "MEAS_FONT", "MEAS_LABEL_GAP",
                    "MEAS_HALO_PX", "MEAS_LABEL_PAD_PX"]) {
  const m = H.match(new RegExp("const " + name + " = .*?;"));
  if (!m) throw new Error("test setup: const " + name + " not found (renamed?)");
  // eslint-disable-next-line no-eval
  eval(m[0].replace(/^const /, ""));
}
eval(grab("drawMeasureLeg")); eval(grab("drawMeasure"));

// "Upside-down" is a question about the EFFECTIVE rotation, so normalise into (-180,180]
// first: a +105° leg flips to 285°, which is -75° and reads perfectly well.
const norm = a => Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
let worstRot = 0;
check("6  the label never prints upside-down (|rotation| <= 90° all round the compass)", () => {
  for (let deg = 0; deg < 360; deg += 15) {
    ctx = fakeCtx();
    const r = deg * Math.PI / 180, L = 200;
    drawMeasureLeg({ x: 0, y: 0 }, { x: Math.cos(r) * L, y: Math.sin(r) * L }, "1.00 km · 090°", false);
    if (!ctx._rot.length) return false;
    worstRot = Math.max(worstRot, norm(ctx._rot[0]));
  }
  return worstRot <= Math.PI / 2 + 1e-9;
}, () => "worst " + (worstRot * 180 / Math.PI).toFixed(1) + "°, sampled every 15°");

// The floor is MEASURED from the text, so the test measures it the same way rather than
// naming a number the font can invalidate.
const fitProbe = "1.24 km · 047°";
const fitWidth = fitProbe.length * MEAS_FONT_PX * 0.6;
check("7  a leg too short to carry the label draws none; a long enough one does", () => {
  ctx = fakeCtx();
  drawMeasureLeg({ x: 0, y: 0 }, { x: fitWidth + MEAS_LABEL_PAD_PX - 4, y: 0 }, fitProbe, false);
  const shortHas = ctx._text.length > 0;
  ctx = fakeCtx();
  drawMeasureLeg({ x: 0, y: 0 }, { x: fitWidth + MEAS_LABEL_PAD_PX + 4, y: 0 }, fitProbe, false);
  return !shortHas && ctx._text.length > 0;
}, () => "fits at >" + Math.round(fitWidth + MEAS_LABEL_PAD_PX) + " px for " + fitProbe.length + " chars");

// THE INVARIANT THE WHOLE CONSTANT BLOCK EXISTS FOR. One number sets the reading's size and
// the gap and halo follow it. Restating any of them as a pixel literal is how the ENV rose
// came apart (327ce0c): the one value that scaled was fine, everything beside it was not.
const LEG_SRC = grab("drawMeasureLeg");
const DERIVED_DECLS = ["MEAS_FONT", "MEAS_LABEL_GAP", "MEAS_HALO_PX"]
  .map(n => (H.match(new RegExp("const " + n + " = .*?;")) || [""])[0]);
check("7b the label's size, gap and halo all derive from ONE constant",
  () => DERIVED_DECLS.every(d => d.includes("MEAS_FONT_PX"))
    && !/\b\d+px\b/.test(LEG_SRC)                    // no font size restated in the drawing
    && LEG_SRC.includes("MEAS_HALO_PX") && LEG_SRC.includes("MEAS_LABEL_GAP"),
  () => DERIVED_DECLS.map(d => d.replace(/\s+/g, " ")).join(" | ").slice(0, 96));

// Andy asked for the numbers to read LARGER. Pin the requirement, not the number: the
// chart's ordinary markers (L#, W#, T#) are read out of render() rather than restated.
const CHART_LABEL_PX = parseFloat((grab("render").match(/ctx\.font = "(\d+)px/) || [0, 10])[1]);
check("7c the reading is LARGER than the chart's ordinary labels",
  () => MEAS_FONT_PX > CHART_LABEL_PX,
  () => MEAS_FONT_PX + " px vs the chart's " + CHART_LABEL_PX + " px markers");

check("8  the label is haloed, so it reads over tiles, ENC fill and depth figures", () => {
  ctx = fakeCtx();
  drawMeasureLeg({ x: 0, y: 0 }, { x: 200, y: 0 }, "1.00 km · 090°", false);
  return ctx._text.length >= 2 && ctx._text[0] === ctx._text[1];   // strokeText then fillText
}, () => "text draws: " + ctx._text.length);

// ---- THE GESTURE, driven through the real mouseup handler --------------------------- //
// Screen -> world is stubbed to an identity-ish map so a click at (x,y) is (y/1000, x/1000):
// deterministic, and it keeps the test about the GESTURE rather than about Mercator.
const MOUSEUP = grabListener("window", "mouseup");
function gesture() {
  const G = {
    mode: "measure", measures: [], measPend: null,
    dragging: true, downAt: null, renders: 0,
    patDrag: null, patMoveLast: null, boundDrag: null, searchDrag: false, wpDrag: null,
    // The chart's wind rose is movable too, and mouseup checks its drag before the
    // measure branch. NOT a stub of convenience: a measure gesture genuinely never has a
    // rose drag in flight, so null is the true state and the branch is correctly skipped.
    roseDrag: null,
    mission: { lines: [], waypoints: [] },
  };
  const env = {
    get mode() { return G.mode; },
    zoom: 15,
    mapEl: { classList: { add() {}, remove() {} }, getBoundingClientRect: () => ({ left: 0, top: 0 }) },
    originPx: () => ({ x: 0, y: 0 }),
    worldToLatLon: (x, y) => ({ lat: y / 1000, lon: x / 1000 }),
    render: () => { G.renders++; },
    saveMission: () => {}, updatePatReadout: () => {},
    updateSearchPanel: () => {}, updateTransitPanel: () => {}, deleteWaypoint: () => {},
    deleteLineByIndex: () => {}, surveyLineAtPx: () => -1, closeBoundary: () => {},
    doGoTo: () => {}, doSpawn: () => {}, setMode: () => {}, rocPost: () => {},
    showPanel: () => {}, worldPx: () => ({ x: 0, y: 0 }), $: () => ({ style: {}, classList: { add() {} } }),
    boundary: [], boundaryClosed: false, transit: [], search: {}, pat: {},
    patClip: null, rocPlaceKind: null,
  };
  // eslint-disable-next-line no-new-func
  const run = new Function("G", "E",
    "with(E){ with(G){ return function(e)" + MOUSEUP + "; } }")(G, env);
  G.click = (x, y, moved) => {
    G.dragging = true; G.downAt = { x: x - (moved || 0), y: y };
    run({ clientX: x, clientY: y, shiftKey: false, button: 0 });
  };
  return G;
}

// Each scenario is built OUTSIDE its thunk so the failure note reports the state the check
// actually saw, not a freshly-rebuilt empty one — and inside attempt(), so a mutation that
// makes the shipped handler throw is still REPORTED rather than killing the run.
const g9 = attempt(() => { const G = gesture(); G.click(100, 200, 0); return G; });
check("9  the first click ANCHORS: a pending leg, nothing completed yet",
  () => g9.ok && g9.value.measPend && g9.value.measPend.a.lon === 0.1
     && g9.value.measPend.a.lat === 0.2 && g9.value.measures.length === 0,
  () => g9.ok ? "pend " + JSON.stringify(g9.value.measPend) + " done " + g9.value.measures.length
              : "THREW: " + g9.err);

const g10 = attempt(() => { const G = gesture(); G.click(100, 200, 0); G.click(400, 600, 0); return G; });
check("10 the second click COMPLETES it, at the two clicked points",
  () => g10.ok && g10.value.measures.length === 1 && !g10.value.measPend
    && g10.value.measures[0].a.lon === 0.1 && g10.value.measures[0].a.lat === 0.2
    && g10.value.measures[0].b.lon === 0.4 && g10.value.measures[0].b.lat === 0.6,
  () => g10.ok ? JSON.stringify(g10.value.measures) : "THREW: " + g10.err);

const g11 = attempt(() => {
  const G = gesture();
  G.click(100, 200, 0); G.click(400, 600, 0);
  G.click(500, 100, 0); G.click(900, 300, 0);
  return G;
});
check("11 the tool stays armed: two more clicks lay down a SECOND leg",
  () => g11.ok && g11.value.measures.length === 2 && !g11.value.measPend
     && g11.value.measures[0].b.lon === 0.4,
  () => g11.ok ? "legs " + g11.value.measures.length + " " +
                 JSON.stringify(g11.value.measures.map(m => m.b)) : "THREW: " + g11.err);

// The pan guard is the whole reason the gesture needs no state machine: a press-drag is a
// pan in EVERY mode, so it must never be read as a measurement.
const g12 = attempt(() => {
  const G = gesture(); G.click(100, 200, 40);
  const cleanAfterDrag = !G.measPend && G.measures.length === 0;
  G.click(100, 200, 0); G.click(400, 600, 40);         // anchored, then dragged to pan
  return { G, cleanAfterDrag };
});
check("12 a pan-drag neither anchors nor completes (the `moved > 5` guard still leads)",
  () => g12.ok && g12.value.cleanAfterDrag && !!g12.value.G.measPend
     && g12.value.G.measures.length === 0,
  () => g12.ok ? "drag-only anchored? " + !g12.value.cleanAfterDrag +
                 " · completed by a drag? " + (g12.value.G.measures.length > 0) : "THREW: " + g12.err);

// A right-click fires mousedown AND mouseup. Without this guard the menu gesture also runs
// the mode chain - the shipped latent version of that dropped a waypoint in WPT mode.
const MOUSEDOWN = grabListener("mapEl", "mousedown");
check("13 only the PRIMARY button commands the chart (right-click can't measure)", () => {
  const firstStmt = MOUSEDOWN.replace(/\/\/[^\n]*\n/g, "").replace(/\s+/g, " ").trim();
  return /^\{\s*if\s*\(\s*e\.button\s*!==\s*0\s*\)\s*return\s*;/.test(firstStmt);
}, () => MOUSEDOWN.replace(/\/\/[^\n]*\n/g, "").replace(/\s+/g, " ").trim().slice(0, 70));

const MOUSEMOVE = grabListener("window", "mousemove");
// Match to end of LINE, not to the first `}` — the assignment's own object literal closes
// a brace, so a `[^}]*` scan reads only half the statement and can never see the guard.
const BAND = (MOUSEMOVE.match(/^.*if\(measPend\)\{.*$/m) || [""])[0];
// ⚠ renderSoon(), NOT render(), since 2026-09-22: every draw request on the POINTER path is
// coalesced to one per animation frame, because this handler was asking for a full redraw per
// mousemove and each one cost 63.7 ms with a plan loaded. The property this check exists for is
// unchanged and is the reason the rename is safe to accept here - the measurement leg must ask
// for a draw ONLY when no pan is live (the pan branch below asks for its own), and it must not
// `return`, or an armed measure tool would freeze the chart under a drag.
check("14 the leg follows the pointer, and does not swallow a live pan",
  () => /measPend\.b\s*=/.test(BAND) && /if\(!dragging\)\s*renderSoon\(\)/.test(BAND) && !/return/.test(BAND),
  () => BAND.trim() || "<absent>");

// ---- THE MENU: gates derived, not re-derived ---------------------------------------- //
function El(o) {
  o = o || {};
  const set = new Set(o.cls || []);
  const el = {
    tagName: "DIV", disabled: !!o.disabled, textContent: "", onclick: null,
    style: { display: "none", left: "", top: "" },
    offsetWidth: o.w || 210, offsetHeight: o.h || 190,
    _kid: o.kid || null,
    classList: {
      toggle(c, on) { if (on === undefined) on = !set.has(c); on ? set.add(c) : set.delete(c); return on; },
      contains(c) { return set.has(c); }, add(c) { set.add(c); }, remove(c) { set.delete(c); },
    },
    querySelector() { return el._kid; },
    contains(n) { return n === el; },
  };
  return el;
}
// A LIVE, CONNECTED, ARMED SIMULATOR — every gate open. Each scenario below turns exactly
// one thing off, so a row that stops following its predicate is unambiguous.
const STATE_OK = { armed: true, estop: false, mode: "sim", link: "sim" };
function menu(opts) {
  opts = opts || {};
  const D = {};
  const mk = (id, o) => (D[id] = El(o));
  ["#cmPos", "#cmMeasureLbl", "#cmMeasureK", "#cmClearK"].forEach(id => mk(id));
  mk("#cmClear", { kid: D["#cmClearK"] });
  mk("#cmGoto", { kid: mk("#cmGotoK") });
  mk("#cmResume", { kid: mk("#cmResumeK") });   // RESUME FROM HERE (2026-09-26): shown only while paused
  mk("#cmHome", { kid: mk("#cmHomeK") });
  mk("#cmSpawn", { kid: mk("#cmSpawnK") });
  // ROUTE ROUND HER and the TEST CONTACTS (2026-09-27): the rows the menu gates on every open
  mk("#cmAvoid", { kid: mk("#cmAvoidK") }); mk("#cmAvoidLbl");
  mk("#cmAisTest", { kid: mk("#cmAisTestK") });
  mk("#cmAisClear", { kid: mk("#cmAisClearK") });
  mk("#cmMeasure", { kid: D["#cmMeasureK"] });
  mk("#cmCopy", { kid: mk("#cmCopyK") });
  const G = {
    cmenuEl: El({ w: 210, h: 190 }), menuLL: null, acted: [],
    // RESUME FROM HERE (2026-09-26): what gateResumeHere reads besides the state - a fix, the vessel's
    // waypoint index, and its two lookups (the snap and the leg search), STEERED by a check rather than
    // computed; the real ones are pause_resume.js 18-19k's subject.
    asv: { lat: 40, lon: -75 }, window: { _wpIndex: 0 }, hitNext: null, legNext: null, heldNext: null,
    S: Object.assign({}, STATE_OK, opts.state || {}),
    mode: opts.mode || "pan", measures: opts.measures || [], measPend: opts.measPend || null,
    innerWidth: opts.vw || 1200, innerHeight: opts.vh || 800,
    $: (id) => D[id] || El(),
    fmtLL: (a, b) => a.toFixed(5) + " / " + b.toFixed(5),
    setMode: (m) => { G.mode = (G.mode === m) ? "pan" : m; },
    flashNote: () => {}, render: () => {}, clearMeasures: () => { G.measures = []; },
    doGoTo: (ll) => G.acted.push(["goto", ll]), doSpawn: (ll) => G.acted.push(["spawn", ll]),
    copyPosition: (ll) => G.acted.push(["copy", ll]),
    cmd: (path, body) => G.acted.push(["cmd", path, body]),
    D,
  };
  // The REAL gate predicates run here, against a fake server state - not a paraphrase of
  // them. That is the whole point: if canCommand() changes, this test changes with it.
  // eslint-disable-next-line no-new-func
  new Function("G", "with(G){" +
    // review #14: the gate predicates also ask whether this tab is the supervising one. This world is that tab -
    // what a view-only tab offers is tests/supervisor_page.js's subject.
    "const supervising = () => true;" +
    // the fuel rehearsal row (2026-10-11) reads the fuel monitor's latest; this world has none
    "let fuelNow = null;" +
    // the Divert row (2026-10-12) is shown only while a passage is sailed; this world sails none
    "const mission = {passage: null};" +
    grab("linkConnected") + grab("canCommand") + grab("canSpawn") + grab("canSetHome") +
    grab("chartMenuOpen") + grab("closeChartMenu") + grab("cmGate") + grab("openChartMenu") + grab("cmRow") +
    // RESUME FROM HERE (2026-09-26): openChartMenu shows, hides and gates the row through gateResumeHere
    "const resumeHereAt = () => G.hitNext; const legOfLine = () => G.legNext; const indexedRoute = () => [];" +
    "const lineNo = (k) => k + 1; const fmtDist = (m) => Math.round(m) + ' m';" +
    "const guardHeldOffer = () => G.heldNext || null;" +      // a survey the guard holds and can hand back (2026-09-27)
    // ROUTE ROUND HER (2026-09-27): openChartMenu shows and gates the row over a contact through gateAvoidRow,
    // STUBBED here - the real one reads the AIS model and is tests/ais_avoid.js 17-17g's subject.
    "function gateAvoidRow(){}" +
    grab("alongAsRun") + grab("gateResumeHere") +
    "G.openChartMenu=openChartMenu; G.closeChartMenu=closeChartMenu;" +
    "G.chartMenuOpen=chartMenuOpen; G.cmRow=cmRow; G.cmGate=cmGate;" +
    // Run a SHIPPED source line inside this scope. A direct eval() here sees the local
    // chain (cmRow, cmd, doGoTo...), so a row's real registration can be executed rather
    // than paraphrased - which is the only way a check on a registration means anything.
    "G.runShipped = function(src){ return eval(src); }; }")(G);
  return G;
}
const rowOff = (G, id) => G.D[id].classList.contains("off");

// The point of the named predicates: the rule exists ONCE, and the menu asks it. Each
// scenario disables exactly one gate and only its own row may react.
const g15 = attempt(() => {
  const open = (o) => { const G = menu(o); G.openChartMenu(10, 10, { lat: 40, lon: -75 }); return G; };
  return {
    all:    open({}),                                     // armed sim, link up
    unarmed:open({ state: { armed: false } }),
    stopped:open({ state: { estop: true } }),
    real:   open({ state: { mode: "real", link: "vcu" } }),
    down:   open({ state: { mode: null, link: "idle" } }),
  };
});
check("15 each command row is gated by the console's OWN predicate, one rule per gate", () => {
  if (!g15.ok) return false;
  const v = g15.value;
  return !rowOff(v.all, "#cmGoto") && !rowOff(v.all, "#cmHome") && !rowOff(v.all, "#cmSpawn")
    && rowOff(v.unarmed, "#cmGoto") && !rowOff(v.unarmed, "#cmHome")   // arming is not a link
    && rowOff(v.stopped, "#cmGoto")                                     // E-STOP closes motion
    && rowOff(v.real, "#cmSpawn") && !rowOff(v.real, "#cmGoto")         // sim-only is sim-only
    && rowOff(v.down, "#cmHome") && rowOff(v.down, "#cmSpawn");         // no link, no home
}, () => g15.ok ? "canCommand / canSpawn / canSetHome drive the rows" : "THREW: " + g15.err);
// TEST CONTACTS (2026-09-27): a moored hull the simulator serves as AIS traffic - sim-only, like Spawn, and
// gated by the same predicate rather than a copy of it.
check("15c the test-contact rows (Place a test contact here / Clear test contacts) are sim-only, gated like Spawn by canSpawn", () => {
  if (!g15.ok) return false;
  const v = g15.value;
  return !rowOff(v.all, "#cmAisTest") && !rowOff(v.all, "#cmAisClear")
    && rowOff(v.real, "#cmAisTest") && rowOff(v.real, "#cmAisClear")
    && v.real.D["#cmAisTestK"].textContent === "sim only";
}, () => g15.ok ? "sim: live; real: off, 'sim only'" : "THREW: " + g15.err);

// SET HOME USES THE CLICKED POINT (the operator's call, 2026-08-08 - this asserted the
// exact opposite for one commit, while the server still discarded a supplied position).
// The row must send the point the MENU was opened over, and the label must say "here", so
// the wording and the behaviour cannot drift apart. Because RTH drives to HOME, the client
// also has to CHECK the point against the keep-out model before it is accepted quietly -
// that is check 15b2, and it is the half that keeps a home on land from being silent.
//
// Runs the SHIPPED registration, not a stand-in. The first version of this check
// re-registered the row with a handler the test wrote itself and then asserted that
// handler behaved - it passed happily with the real row mutated. A check on a registration
// has to execute the registration.
const HOME_REG = (H.match(/^\s*cmRow\("#cmHome",[\s\S]*?\);\s*$/m) || [""])[0];
const g15b = attempt(() => {
  const G = menu({});
  if (!/cmRow\("#cmHome"/.test(HOME_REG)) throw new Error("cmHome registration not found (renamed?)");
  G.doSetHome = (ll) => G.acted.push(["sethome", ll]);
  G.runShipped(HOME_REG);
  G.openChartMenu(10, 10, { lat: 38.75, lon: -74.25 });
  G.D["#cmHome"].onclick();
  return G;
});
check("15b Set Home acts at the CLICKED POINT, and the row says so",
  () => g15b.ok && g15b.value.acted.length === 1
    && g15b.value.acted[0][0] === "sethome"
    && g15b.value.acted[0][1].lat === 38.75 && g15b.value.acted[0][1].lon === -74.25
    && /<span>Set Home here<\/span>/.test(H),                  // label and behaviour agree
  () => g15b.ok ? JSON.stringify(g15b.value.acted) : "THREW: " + g15b.err);

// RTH DRIVES TO HOME. A home on land, inside a charted structure, or in water this hull
// cannot hold in is not where a return ends: the return's planner takes HOME as a hold point
// (passage.js holdTarget) and holds her OFF it, at the nearest clear water within
// max(150 m, 20 x the buffer) - refusing only a home with no such water inside that reach.
// (Corrected 2026-12-05: this said the return "gets refused LATER - mid-mission", the rule
// before the hold point.) doSetHome must therefore (a) widen the keep-out extract to cover
// the point, or a home outside the modeled box tests "clear" because nothing is loaded near
// it and silence reads as approval, (b) put the point to the return's OWN hold-point test, so
// the warning says what a return would do (15b6), and (c) WARN rather than refuse, because
// the operator asked for the point they picked and this console's rule is that a refusal is
// a result, not a veto to work around.
const SETHOME_SRC = grab("doSetHome");
check("15b2 ... and the chosen point is CHECKED against the keep-out model, then warned about",
  () => /ensureNogoCovers\(/.test(SETHOME_SRC)          // extract widened before testing
    // the return's own test, with the return's own options, in the model a return is planned in (2026-12-06: the
    // chart's, and the vessels not under way that this test reads round the point - run in 15b7)
    && /holdTarget\(\{lat: ll\.lat, lon: ll\.lon\}, koH === nogo\.ko \? holdOpts\(\) : \{\.\.\.holdOpts\(\), ko: koH\}\)/.test(SETHOME_SRC)
    && !/blockedInfo\(/.test(SETHOME_SRC)                // ... and not the narrower one it replaced
    && /nogo\.ready/.test(SETHOME_SRC)                   // an unloaded model is not "clear"
    && /showBanner\(/.test(SETHOME_SRC)                  // and the operator is told
    && !/return\s*;\s*}\s*$/.test(SETHOME_SRC.replace(/\s+/g, " ")),  // warns, never refuses
  () => SETHOME_SRC.replace(/\s+/g, " ").slice(0, 90));

// A COMMAND THAT NEVER LANDED MUST NOT REPORT SUCCESS. cmd() returns {} on a network error
// (having already flashed it), so a `if (r.error) return` guard falls straight through and
// announces "Home set" for a command the server never saw. Test for the POSITIVE signal -
// the server answers {ok:true} and nothing else does. Same family as the extract widening
// two checks up: in both, the absence of bad news was being read as good news.
// ⚠ ANCHORED ON THE NAMED TEST, NOT ON A SPELLING OF IT. This pinned the literal
// `if(!(r && r.ok)) return;` - one of the FOUR textual forms the page carried for the
// same question, two of which were wrong on an answer with neither field. Naming the
// test (took(), 2026-09-22) is what stops a new call site copying the wrong neighbor,
// and a check pinned to one spelling would have made that repair look like a regression.
check("15b3 ... and it confirms Home only on the server's OWN ok, never on silence",
  () => /if\(!took\(r\)\)\s*return;/.test(SETHOME_SRC)
    && SETHOME_SRC.indexOf("took(r)") < SETHOME_SRC.indexOf("Home set at the chosen point"),
  () => (SETHOME_SRC.match(/if\(![^\n]*\)\s*return;/) || ["<no success guard>"])[0]);

// A HOME THE CHART COULD NOT BE READ OVER IS SAID AS NOT CHECKED (2026-11-16, the read's bound). A read given up - no answer
// in time, the network, the console's 5xx - or refused for its size now KEEPS the model of the water already read
// (refreshNogo), so `nogo.ready` stands while the point lies outside it: tested against that model it reads clear against
// nothing. Run on the SHIPPED doSetHome (async - `grab` leaves the keyword, so it is put back): the read's own cause named,
// "not checked"; read and clear, plainly set. ⚠ doSetHome AWAITS, and check() is synchronous - a promise handed to it would
// read as a pass - so the scenario is run here and checked at the END of the suite, once it has settled (15b4, below).
// (one world: its own setHomeGen, the read stubbed by W.cover, every post recorded)
// (the reach of a boxed return: the page's own two lines, for the page's own rthTooFar - which doSetHome no longer asks
//  (2026-12-06, the rule gone): kept so that 15b7e's scenarios sit either side of it, and a page that asks it again runs)
const NOGO_RADIUS_LINE = (H.match(/^const NOGO_RADIUS_M = \d+;/m) || ["<no NOGO_RADIUS_M>"])[0];
const RTH_MAX_LINE = (H.match(/^const RTH_MAX_M = [^;\r\n]+;/m) || ["<no RTH_MAX_M>"])[0];
const setHomeWorld = (W) =>
  // eslint-disable-next-line no-new-func
  new Function("W", "distTo", "const showBanner = (t) => W.said.push(t), render = () => {}, took = (r) => !!(r && r.ok);\n"
    + "let setHomeGen = 0;\n"
    + "const ensureNogoCovers = async (pts, pad, ask) => W.cover(pts, pad, ask);\n"
    // (`W.sending`: what happens while the point is sent - a model that goes, a new extract that lands: 15b7d)
    + "const cmd = async (u, b) => { W.posts.push(b); if(W.sending) await W.sending(); return {ok: true}; }, nogo = W.nogo || {ready: true, frame: null, ko: null, buffer: 3};\n"
    // the return's hold-point test (2026-12-05): "nothing wrong with the point" here; the REAL one, over a real model, in 15b6
    + "const holdTarget = W.holdTarget || ((to) => ({to, heldOff: null})), holdOpts = W.holdOpts || (() => ({holdR: 2, setMs: 0}));\n"
    // the vessels round the point (2026-12-06): no feed answers here and the model is the chart's own, unless a world
    // says otherwise - the REAL passageKo over a read with a ship in it, in 15b7
    + "const readPassageAis = async (pts, to) => { if(W.ais) await W.ais(pts, to); }, passageKo = W.passageKo || ((base) => base);\n"
    // the boat's fix and the reach of a boxed return (2026-12-06): the page's own rthTooFar over its own RTH_MAX_M. No
    // fix unless a world gives one (W.asv). `S.home` - where Home WAS - is here so that a reach judged from it, as
    // doRTH judges the Home it returns to, would answer wrongly in 15b7e and not by a throw (doSetHome judges no reach
    // since 2026-12-06: a page that judged one again runs here, and 15b7e fails it).
    + "const asv = W.asv || null, S = {home: W.home || null};\n"
    + NOGO_RADIUS_LINE + "\n" + RTH_MAX_LINE + "\n" + grab("rthTooFar") + "\n"
    + "const fmtDist = W.fmtDist;\n" + grab("heldOffWhy") + "\nasync " + SETHOME_SRC + "\nreturn doSetHome;")(W, distTo);
const run15b4 = async (covered, failed) => {
  const W = { said: [], posts: [], cover: async (pts, pad, ask) => { if (ask && failed) ask.failed = failed; return covered; } };
  await setHomeWorld(W)({ lat: 38.75, lon: -74.25 });
  return W.said[W.said.length - 1] || "";
};
// 15b5. A NEWER SET HOME WITHDRAWS AN OLDER ONE STILL READING (the 2026-11-16 review, finding 3): the older read, now bounded
// in hours rather than never, would otherwise land and post ITS point over the newer Home. Its read is told it is withdrawn
// (the record's poll, which ends a read waited on within a second), and it posts nothing.
const run15b5 = async () => {
  let release = null; const held = new Promise((r) => { release = r; }); const seen = [];
  // (The stand-in answers a WITHDRAWN read as the page's does: not read - refreshNogo returns at `gone` and
  //  ensureNogoCovers answers false. Answering true, it sent the withdrawn Set Home on into the read of the vessels,
  //  whose own generation check then held it back in place of the one after the chart read - which is the only one a
  //  withdrawn read meets on the page. The review of 2026-12-06.)
  const W = { said: [], posts: [], cover: async (pts, pad, ask) => {
    if (pts[0].lat === 1) { await held; const gone = ask.read.gone(); seen.push(gone, ask.read.withdrawn && ask.read.withdrawn.by); return !gone; }
    return true; } };
  const doSetHome = setHomeWorld(W);
  const first = doSetHome({ lat: 1, lon: 1 });
  await new Promise((r) => setTimeout(r, 0));
  await doSetHome({ lat: 2, lon: 2 });
  release(); await first;
  return { posts: W.posts.map((p) => p.lat), gone: seen, set: W.said.filter((t) => /^Home set/.test(t)).length, last: W.said[W.said.length - 1] };
};
// 15b6. SET HOME SAYS WHAT A RETURN WOULD DO WITH THE POINT (2026-12-05; Andy, asked: "Warn for tight water too"). It asked
// only whether the point lay INSIDE a keep-out at the buffer, and then said "may be REFUSED" - of a home the return in fact
// holds her off - and said nothing of a home in clear water too tight to hold in, which the return also moves. Now it asks
// the return's own hold-point test. Run on the SHIPPED doSetHome with the REAL holdTarget (static/js/passage.js) over a real
// keep-out model: a pier lying east-west, its near face at n = 30 m; and land on every side for the refusal.
const run15b6 = async () => {
  const { planeFrame } = require("../static/js/geodesy.js");
  const { bbOf } = require("../static/js/geometry.js");
  const ST = require("../static/js/state.js"), P = require("../static/js/passage.js");
  const frame = planeFrame({ lat: 44.9, lon: -66.98 });
  const model = (r, kind) => ({ polys: [{ ring: r, bb: bbOf(r), kind }], lines: [], points: [], marks: [], sys: [], chans: [] });
  const PIER = model([{ e: -400, n: 30 }, { e: 400, n: 30 }, { e: 400, n: 330 }, { e: -400, n: 330 }], "a dock / pier");
  const LAND = model([{ e: -400, n: -400 }, { e: 400, n: -400 }, { e: 400, n: 400 }, { e: -400, n: 400 }], "land");
  const OPTS = { holdR: 2, setMs: 0 };
  const was = { ready: ST.nogo.ready, frame: ST.nogo.frame, ko: ST.nogo.ko, buffer: ST.nogo.buffer, bbox: ST.nogo.bbox, failed: ST.nogo.failed };
  const at = async (ko, e, n) => {
    Object.assign(ST.nogo, { ready: true, frame, ko, buffer: 5, bbox: null, failed: null });
    const W = { said: [], posts: [], asked: [], cover: async () => true, nogo: ST.nogo, fmtDist, holdOpts: () => OPTS,
                holdTarget: (to, o) => { const ht = P.holdTarget(to, o); W.asked.push({ own: o === OPTS, ht }); return ht; } };
    await setHomeWorld(W)(frame.fromEN(e, n));
    const ht = W.asked.length === 1 ? W.asked[0].ht : {};
    return { said: W.said[W.said.length - 1] || "", posted: W.posts.length, own: W.asked.length === 1 && W.asked[0].own,
             m: ht.heldOff ? ht.heldOff.m : null, tight: ht.heldOff ? ht.heldOff.tight : null, need: ht.heldOff ? ht.heldOff.need : null };
  };
  try {
    return { onPier: await at(PIER, 0, 50),       // 20 m inside the pier
             tight: await at(PIER, 0, 24),        // clear of the pier by 6 m - outside the 5 m buffer - with no room to hold
             open: await at(PIER, 0, -100),       // open water
             boxed: await at(LAND, 0, 0) };       // land for 400 m every way: past the 150 m the test searches
  } finally { Object.assign(ST.nogo, was); }
};
// 15b7. ... IN THE MODEL A RETURN IS PLANNED IN: THE VESSELS NOT UNDER WAY ROUND THE POINT ARE COUNTED (2026-12-06; Andy:
// "Make Set Home's test count moored vessels"). A return is planned in passageKo's model - the chart's, and the vessels
// not under way in the AIS read its plan takes - so it holds her off a HOME beside a ship moored there, or refuses it;
// Set Home asked the chart alone and said nothing of her. Run on the SHIPPED doSetHome with the REAL holdTarget and
// passageKo (static/js/passage.js) in open water - nothing charted - beside a 132 m ship stopped at the origin, bow east
// (her clear water 66 m round her), HOME 20 m off her side. The read is this world's stand-in for readPassageAis (the
// page's own read, into a holder of its own: tests/chart_box.js 10b; passageKo handed a read: tests/ais_keepout.js M10).
const run15b7 = async () => {
  const { planeFrame } = require("../static/js/geodesy.js");
  const ST = require("../static/js/state.js"), P = require("../static/js/passage.js"), K = require("../static/js/keepouts.js");
  const frame = planeFrame({ lat: 43.07, lon: -70.76 }), at = (e, n) => frame.fromEN(e, n);
  const box = { W: at(-4000, -4000).lon, S: at(-4000, -4000).lat, E: at(4000, 4000).lon, N: at(4000, 4000).lat };
  const OPEN = { polys: [], lines: [], points: [], marks: [], sys: K.markSystems([]), chans: [], restricted: [] };
  const OPTS = { holdR: 2, setMs: 0 }, HOME = at(0, 31);
  // HER FIX: 0.9 km from the point unless a scenario says otherwise - where the return's own plan below starts from.
  // REACH: the page's own RTH_MAX_M, past which the way home is a passage where one can be had - the vessels counted
  // either side of it since 2026-12-06 (15b7e; what a passage section does with the point: 15b7f).
  // eslint-disable-next-line no-new-func
  const BOAT = at(-700, 600), REACH = new Function(NOGO_RADIUS_LINE + "\n" + RTH_MAX_LINE + "\nreturn RTH_MAX_M;")();
  // a NEW EXTRACT, as one lands: another model object, in a frame re-centered 1.4 km off (15b7d)
  const OPEN2 = { ...OPEN, polys: [], tag: "second" }, frame2 = planeFrame({ lat: 43.08, lon: -70.75 });
  const ship = (o = {}) => ({ mmsi: 374033000, name: "TESTSHIP", lat: at(0, 0).lat, lon: at(0, 0).lon, sog: 0, cog: null,
                              heading: 90, length: 132, age: 0, ...o });
  const read = (...vs) => ({ vessels: vs, polledAt: Date.now() });
  const water = (o = {}) => Object.assign(ST.nogo, { ready: true, frame, ko: OPEN, buffer: 3, bbox: box, failed: null, ais: null, ...o });
  const was = { ready: ST.nogo.ready, frame: ST.nogo.frame, ko: ST.nogo.ko, buffer: ST.nogo.buffer, bbox: ST.nogo.bbox,
                failed: ST.nogo.failed, ais: ST.nogo.ais, unread: ST.nogo.unread };
  const seaWas = { laneUsed: ST.sea.laneUsed, lanePartial: ST.sea.lanePartial };   // (the route job writes them: 15b7f)
  // One Set Home at HOME. `answer(to)` is what the read of the vessels does with the holder it is handed (none: the feed
  // does not answer, and the holder is left as it was given); `o.plans` is the read a plan being laid holds in nogo.ais.
  const go = async (answer, o = {}) => {
    const PLANS = o.plans || null;
    water({ ready: o.ready !== false, ais: PLANS });
    const W = { said: [], posts: [], asked: [], reads: [], nogo: ST.nogo, fmtDist, holdOpts: () => OPTS, passageKo: P.passageKo,
                cover: async () => o.covered !== false, sending: o.sending, asv: "boat" in o ? o.boat : BOAT, home: o.home,
                ais: async (pts, to) => { W.reads.push({ pts, own: !!to && to !== ST.nogo, posts: W.posts.length }); if (answer) await answer(to); },
                holdTarget: (to, opts) => { const ht = P.holdTarget(to, opts); W.asked.push({ opts, ht }); return ht; } };
    await setHomeWorld(W)(HOME);
    const a = W.asked.length === 1 ? W.asked[0] : null, ht = a ? a.ht : {}, rd = W.reads.length === 1 ? W.reads[0] : null;
    return { said: W.said[W.said.length - 1] || "", posted: W.posts.length, asked: W.asked.length, reads: W.reads.length,
             // the one read: at the chosen point alone, into a holder that is not the plan's, before the Home is sent
             read: !!rd && rd.pts.length === 1 && rd.pts[0].lat === HOME.lat && rd.pts[0].lon === HOME.lon && rd.own && rd.posts === 0,
             own: !!a && a.opts === OPTS,                           // the return's own options, in the chart's own model
             moored: a && a.opts.ko && a.opts.ko.moored ? a.opts.ko.moored.length : 0,
             tag: a && a.opts.ko ? a.opts.ko.tag || null : null,   // which chart model the vessels were laid into
             holdR: a ? a.opts.holdR : null, setMs: a ? a.opts.setMs : null,
             m: ht.heldOff ? ht.heldOff.m : null, kind: ht.heldOff ? ht.heldOff.kind : null,
             plans: ST.nogo.ais === PLANS,                          // the plan's read: neither emptied nor replaced
             chart: ST.nogo.ko === OPEN && OPEN.polys.length === 0 && !("moored" in OPEN) };
  };
  // A NEWER Set Home given while the older one's vessels are read: the older is withdrawn, as one still reading the chart
  // is (15b5) - nothing is sent for it, and it says nothing.
  const newer = async () => {
    water();
    let release = null; const wait = new Promise((r) => { release = r; });
    const W = { said: [], posts: [], reads: 0, nogo: ST.nogo, fmtDist, holdOpts: () => OPTS, passageKo: P.passageKo,
                holdTarget: P.holdTarget, cover: async () => true, asv: BOAT,
                ais: async (pts, to) => { W.reads++; if (pts[0].lat === HOME.lat) { await wait; to.ais = read(ship()); } } };
    const doSetHome = setHomeWorld(W);
    const first = doSetHome(HOME);
    await new Promise((r) => setTimeout(r, 0));                   // the older one waits on its read of the vessels
    const sent = W.posts.length, reading = W.reads;
    await doSetHome(at(0, 500));                                  // the newer one, in open water, start to finish
    release(); await first;
    return { sent, reading, posts: W.posts.map((p) => Math.round(frame.toEN(p).n)), reads: W.reads,
             set: W.said.filter((t) => /^Home set/.test(t)).length, last: W.said[W.said.length - 1] };
  };
  // WHAT A PASSAGE SECTION DOES WITH THE SAME POINT BESIDE THE SAME SHIP (15b7f) - the far return's last section, and a
  // drawn transit's end. The route worker's own job (static/js/route_job.js routeReply) on `holdRoute`, the search
  // sailSend and doTransit hand it: where she will hold, then routePlan to it - with the plan's read of the vessels sent
  // as the page sends it, and with none. And the same job on `nogo`, the boxed plan's search, for the two side by side.
  // (Last of the scenarios: the job writes nogo and the sea flags as a worker's own state; the `finally` puts them back.)
  const passageSection = () => {
    const RJ = require("../static/js/route_job.js");
    const job = (op, args, ais) => RJ.routeReply({ id: 1, op, args, ko: { id: 1, n: RJ.koCount(OPEN) }, models: [{ id: 1, ko: OPEN }],
      keep: [], state: { V: { ...ST.V }, nogo: { ready: true, buffer: 3, bbox: box, unread: null, ais },
                         frameRef: frame.ref, laneUsed: false, lanePartial: false } });
    const en = (ll) => { const p = frame.toEN(ll); return [Math.round(p.e), Math.round(p.n)]; };
    const SEC = { target: HOME, holdOpts: OPTS, start: BOAT, via: [], keepRightAll: true, standoffM: 20, ropts: { openWater: "all" } };
    const sec = job("holdRoute", SEC, read(ship())), bare = job("holdRoute", SEC, null);
    const bx = job("nogo", { from: BOAT, to: HOME, opts: { ...OPTS, standoffM: 20 } }, read(ship()));
    const ht = sec.ok && sec.out ? sec.out.ht : null, pl = sec.ok && sec.out ? sec.out.plan : null;
    const hb = bare.ok && bare.out ? bare.out.ht : null, bo = bx.ok ? bx.out : null;
    return { ok: !!(sec.ok && bare.ok && bx.ok),
             error: [sec, bare, bx].filter((r) => !r.ok).map((r) => String(r.error).slice(0, 200)).join("; ") || null,
             heldOff: ht ? ht.heldOff : "no answer", to: ht && ht.to ? en(ht.to) : null,
             end: pl && pl.route && pl.route.length ? en(pl.route[pl.route.length - 1]) : null,
             unroutable: pl && pl.unroutable ? pl.unroutable.length : null,
             bareHeld: hb ? hb.heldOff : "no answer", bareTo: hb && hb.to ? en(hb.to) : null,
             boxedM: bo && bo.heldOff ? bo.heldOff.m : null, boxedKind: bo && bo.heldOff ? bo.heldOff.kind : null,
             boxedEnd: bo && bo.route && bo.route.length ? en(bo.route[bo.route.length - 1]) : null };
  };
  try {
    const moored = await go((to) => { to.ais = read(ship()); }, { plans: read() });   // (the plan's read holds no vessel)
    // what a RETURN planned at that moment does with the same point: its plan's own read holds the same ship
    water({ ais: read(ship()) });
    const rt = P.planNogoRoute(BOAT, HOME, { ...OPTS, standoffM: 20 });
    const plan = { error: rt.error || null, m: rt.heldOff ? rt.heldOff.m : null, kind: rt.heldOff ? rt.heldOff.kind : null };
    return { moored, plan,
             silent: await go(null, { plans: read(ship()) }),      // the feed does not answer - while a plan's read holds her
             // a read too old to trust is no read, by passageKo's own rule (the page's is seconds old: the command's own
             // timeout is inside the 40 s a read is good for - so this is the rule kept, not a case the page meets)
             stale: await go((to) => { to.ais = { vessels: [ship()], polledAt: Date.now() - 60000 }; }),
             underway: await go((to) => { to.ais = read(ship({ sog: 6, cog: 90 })); }),
             big: await go((to) => { to.ais = read(ship({ length: 400 })); }),          // 400 m: no clear water within 150 m
             uncovered: await go((to) => { to.ais = read(ship()); }, { covered: false }),
             notReady: await go((to) => { to.ais = read(ship()); }, { ready: false }),
             went: await go((to) => { ST.nogo.ready = false; to.ais = read(ship()); }),  // the model went while they were read
             // ... and while the point was SENT: gone, and a new extract landed
             sentGone: await go((to) => { to.ais = read(ship()); }, { sending: () => { ST.nogo.ready = false; } }),
             sentMoved: await go((to) => { to.ais = read(ship()); },
                                 { sending: () => { ST.nogo.ko = OPEN2; ST.nogo.frame = frame2; } }),
             // EITHER SIDE OF A BOXED RETURN'S REACH (15b7e), the page's own RTH_MAX_M by 2 %: the ship is counted on
             // both - past it the way home is a passage, whose last section holds her off as a boxed return does (15b7f)
             // - and with no fix; where Home was is nothing to this point
             inReach: await go((to) => { to.ais = read(ship()); }, { boat: at(0, 31 - 0.98 * REACH), home: at(0, 3 * REACH) }),
             far: await go((to) => { to.ais = read(ship()); }, { boat: at(0, 31 - 1.02 * REACH), home: at(0, 1031 - 1.02 * REACH) }),
             noFix: await go((to) => { to.ais = read(ship()); }, { boat: null }),
             reach: REACH,
             newer: await newer(),
             passage: passageSection() };
  } finally { Object.assign(ST.nogo, was); Object.assign(ST.sea, seaWas); }
};
// 15b8. ... AND IT SAYS THE HOLD, NOT A ROUTE (the review of b664da5, safety-lens #3). "The nearest clear water" is the
// nearest to the POINT: on an island's quay above a lagoon no entrance joins to the sea, it is the lagoon - water a
// return from the sea finds no route to, and refuses ("no clear route to the target"). Set Home does not look for that
// route (a refusal runs the planner's whole ladder: 18 to 20 s measured on this water), so it says the hold with that
// condition, never that she comes back. Run on the SHIPPED doSetHome with the REAL holdTarget and passageKo; the return's
// own plan is run from INSIDE the lagoon (found in milliseconds, ending at the same point). The lagoon's ring is closed by
// construction; the refusal from the sea is not run here, for its cost.
const run15b8 = async () => {
  const { planeFrame } = require("../static/js/geodesy.js");
  const { bbOf } = require("../static/js/geometry.js");
  const ST = require("../static/js/state.js"), P = require("../static/js/passage.js"), K = require("../static/js/keepouts.js");
  const frame = planeFrame({ lat: 43.07, lon: -70.76 }), at = (e, n) => frame.fromEN(e, n);
  const rect = (e0, n0, e1, n1, kind) => { const ring = [{ e: e0, n: n0 }, { e: e1, n: n0 }, { e: e1, n: n1 }, { e: e0, n: n1 }];
    return { ring, bb: bbOf(ring), kind }; };
  // an island 600 m across; the lagoon e -100..100, n 100..300, closed on every side - a lock's gates to the south
  const ISLAND = { polys: [rect(-300, 0, 300, 100, "a lock"), rect(-300, 100, -100, 300, "land"), rect(100, 100, 300, 300, "land"),
                           rect(-300, 300, 300, 600, "land")],
                   lines: [], points: [], marks: [], sys: K.markSystems([]), chans: [], restricted: [] };
  const box = { W: at(-3000, -3000).lon, S: at(-3000, -3000).lat, E: at(3000, 3000).lon, N: at(3000, 3000).lat };
  const OPTS = { holdR: 2, setMs: 0 }, HOME = at(0, 320), SEA = at(0, -500);   // 20 m up the quay; her fix in the sea
  const was = { ready: ST.nogo.ready, frame: ST.nogo.frame, ko: ST.nogo.ko, buffer: ST.nogo.buffer, bbox: ST.nogo.bbox,
                failed: ST.nogo.failed, ais: ST.nogo.ais, unread: ST.nogo.unread };
  try {
    Object.assign(ST.nogo, { ready: true, frame, ko: ISLAND, buffer: 3, bbox: box, failed: null, ais: null, unread: null });
    const W = { said: [], posts: [], asked: [], nogo: ST.nogo, fmtDist, holdOpts: () => OPTS, passageKo: P.passageKo, asv: SEA,
                cover: async () => true, holdTarget: (to, o) => { const ht = P.holdTarget(to, o); W.asked.push(ht); return ht; } };
    await setHomeWorld(W)(HOME);
    const ht = W.asked.length === 1 ? W.asked[0] : {}, to = ht.to ? frame.toEN(ht.to) : null;
    const inside = P.planNogoRoute(at(0, 150), HOME, { ...OPTS, standoffM: 20 });
    const end = inside.route && inside.route.length ? frame.toEN(inside.route[inside.route.length - 1]) : null;
    return { said: W.said[W.said.length - 1] || "", posted: W.posts.length, asked: W.asked.length,
             m: ht.heldOff ? ht.heldOff.m : null, kind: ht.heldOff ? ht.heldOff.kind : null,
             to: to ? [Math.round(to.e), Math.round(to.n)] : null,
             lagoon: !!to && to.e > -100 && to.e < 100 && to.n > 100 && to.n < 300,
             inside: { error: inside.error || null, m: inside.heldOff ? inside.heldOff.m : null,
                       end: end ? [Math.round(end.e), Math.round(end.n)] : null } };
  } finally { Object.assign(ST.nogo, was); }
};

// Andy moved all three off the command bar. A button left behind is a SECOND path to a
// vessel command, gated by whatever that button happens to still say.
const CMDBAR = H.slice(H.indexOf('<div class="cmdbar'), H.indexOf('</div>', H.indexOf('id="b_estop"')));
check("15c Go-To, Spawn and Set Home are gone from the command bar",
  () => !/id="b_goto"/.test(H) && !/id="b_spawn"/.test(H) && !/id="b_home"/.test(H)
    && /id="b_estop"/.test(CMDBAR) && /id="b_rth"/.test(CMDBAR),   // ... the rest still there
  () => ["b_goto", "b_spawn", "b_home"].filter(b => H.includes('id="' + b + '"')).join(",") || "all three removed");

// Their MODES were reachable only from those buttons, and a click there COMMANDED. Dead mode branches are how a
// console grows a second way to do something that nobody can reach and nobody deletes. 2026-10-13 brought a "goto"
// mode back as the Path planning card's Go-To tab - reachable, and one that only PLACES the point (setGotoTarget): the
// command is the card's Go, and the chart menu's row. So: no spawn mode at all, and the goto click commands nothing.
const GOTO_BRANCH = (H.match(/\} else if\(mode === "goto"\)\{[\s\S]*?\} else if\(mode === "measure"\)/) || [""])[0];
check("15d ... the spawn placement mode went with them, and the Go-To tab's mode only PLACES the point",
  () => !/setMode\("spawn"\)/.test(H) && !/mode\s*===\s*"spawn"/.test(H)
    && /setGotoTarget\(ll\);/.test(GOTO_BRANCH) && !/doGoTo|routeCmd|postJSON|fetch\(/.test(GOTO_BRANCH)
    && /S\.behavior\s*===\s*"goto"/.test(H),      // the SERVER's behaviour name is not a mode
  () => GOTO_BRANCH ? "goto click: " + GOTO_BRANCH.replace(/\s+/g, " ").slice(0, 140) : "no goto click branch found");

const MENU_SRC = H.slice(H.indexOf("// --- the chart context menu ---"), H.indexOf("// --- the Path planning card ---"));
check("16 ... and the menu section contains no second copy of either rule", () =>
  MENU_SRC.length > 500 && !/S\.armed|\.estop|mode\s*===?\s*["']sim["']|s\.mode/.test(MENU_SRC),
  () => (MENU_SRC.match(/S\.armed|\.estop|mode\s*===?\s*["']sim["']|s\.mode/) || ["clean"])[0]);

const g17 = attempt(() => {
  const G = menu({ state: { armed: false } });        // disarmed: Go-To must be inert
  G.cmRow("#cmGoto", (ll) => G.doGoTo(ll));
  G.openChartMenu(10, 10, { lat: 40, lon: -75 });
  G.D["#cmGoto"].onclick();
  return G;
});
check("17 a disabled row is INERT — clicking it issues no command",
  () => g17.ok && g17.value.acted.length === 0,
  () => g17.ok ? "commands issued: " + JSON.stringify(g17.value.acted) : "THREW: " + g17.err);

const g18 = attempt(() => {
  const G = menu({});
  G.cmRow("#cmGoto", (ll) => G.doGoTo(ll));
  G.openChartMenu(10, 10, { lat: 38.75, lon: -74.25 });
  G.D["#cmGoto"].onclick();
  return G;
});
check("18 an enabled row acts at the MENU'S point, not wherever the pointer ended up",
  () => g18.ok && g18.value.acted.length === 1 && g18.value.acted[0][0] === "goto"
    && g18.value.acted[0][1].lat === 38.75 && g18.value.acted[0][1].lon === -74.25
    && g18.value.menuLL === null,                  // ... and the menu let its point go
  () => g18.ok ? JSON.stringify(g18.value.acted) + " menuLL=" + JSON.stringify(g18.value.menuLL)
               : "THREW: " + g18.err);

const g19 = attempt(() => {
  const G = menu({ vw: 1200, vh: 800 });
  G.openChartMenu(1180, 780, { lat: 40, lon: -75 });
  return G;
});
check("19 the menu clamps into the viewport, flipping at the right/bottom edges", () => {
  if (!g19.ok) return false;
  const el = g19.value.cmenuEl, x = parseFloat(el.style.left), y = parseFloat(el.style.top);
  return x >= 0 && y >= 0 && x + el.offsetWidth <= 1200 && y + el.offsetHeight <= 800;
}, () => g19.ok ? g19.value.cmenuEl.style.left + "," + g19.value.cmenuEl.style.top : "THREW: " + g19.err);

const g20 = attempt(() => {
  const off = menu({ mode: "pan" }); off.openChartMenu(10, 10, { lat: 40, lon: -75 });
  const on = menu({ mode: "measure" }); on.openChartMenu(10, 10, { lat: 40, lon: -75 });
  return { off: off.D["#cmMeasureLbl"].textContent, on: on.D["#cmMeasureLbl"].textContent };
});
check("20 the Measure row reads the LIVE mode, so it is both arm and disarm",
  () => g20.ok && /^Measure/.test(g20.value.off) && /^Stop/.test(g20.value.on),
  () => g20.ok ? g20.value.off + " / " + g20.value.on : "THREW: " + g20.err);

// Derived from the HTML, so a row added tomorrow is covered the day it is added - the same
// rule the pre-commit hook now follows for tests/.
// ── 21b-21d. RESUME FROM HERE IS A ROW OF A PAUSED RUN (2026-09-26) ────────────────────
// Andy: "a right click option that appears on the drop down menu only if the mission is in pause status".
// Every other row is gated and stays visible; this one is SHOWN only while paused, and then gated like
// the rest - live only when the click is on a survey line the route aboard runs, with the key naming the
// line and how far along it the point is, measured from the end she STARTS at.
{
  const hit = { line: 2, to: { lat: 40, lon: -75 }, along: 220, len: 400, acrossM: 3 };
  const legFwd = { j: 3, end: {}, fwd: 1 }, legRev = { j: 3, end: {}, fwd: -1 };
  const on = (state, hitNext, legNext, asv) => {
    const G = menu({ state }); G.hitNext = hitNext; G.legNext = legNext;
    if (asv !== undefined) G.asv = asv;
    G.openChartMenu(10, 10, { lat: 40, lon: -75 }); return G;
  };
  const shown = (G) => G.D["#cmResume"].style.display !== "none";
  const key = (G) => G.D["#cmResumeK"].textContent;
  const running = on({ run: "running" }, hit, legFwd), idle = on({}, hit, legFwd);
  const paused = on({ run: "paused" }, hit, legFwd), offLine = on({ run: "paused" }, null, null);
  const notRun = on({ run: "paused" }, hit, null), unarmed = on({ run: "paused", armed: false }, hit, legFwd);
  const noFix = on({ run: "paused" }, hit, legFwd, null), rev = on({ run: "paused" }, hit, legRev);
  const held = on({ run: "paused", status: { holding: true } }, hit, legFwd);   // paused ON A HOLD: the plan aboard is the hold point
  check("21b Resume from here is SHOWN only while the run is paused - hidden, not grayed, for a running or an idle boat",
        () => !shown(running) && !shown(idle) && shown(paused) && shown(offLine),
        () => "running: " + shown(running) + ", idle: " + shown(idle) + ", paused: " + shown(paused) + ", paused off a line: " + shown(offLine));
  check("21c ... and while paused it is gated like every other row, the reason beside it: live on a line the route runs, with the line and the distance along it in the key",
        () => !rowOff(paused, "#cmResume") && key(paused) === "220 m along L3"
              && rowOff(offLine, "#cmResume") && key(offLine) === "click a survey line"
              && rowOff(notRun, "#cmResume") && key(notRun) === "not in the plan aboard"
              && rowOff(unarmed, "#cmResume") && key(unarmed) === "arm first"
              && rowOff(noFix, "#cmResume") && key(noFix) === "no fix"
              && rowOff(held, "#cmResume") && key(held) === "holding - resume from the bar",
        () => "on a line: '" + key(paused) + "'; off a line: '" + key(offLine) + "'; not in the route: '" + key(notRun)
              + "'; unarmed: '" + key(unarmed) + "'; no fix: '" + key(noFix) + "'; paused on a hold: '" + key(held) + "'");
  check("21d ... measured from the end she STARTS at: a line the route runs b->a reads 180 m along, not 220",
        () => !rowOff(rev, "#cmResume") && key(rev) === "180 m along L3",
        () => "'" + key(rev) + "'");
  // A SURVEY THE GUARD HOLDS counts as paused for this row (2026-09-27): it is the operator's answer to a
  // contact parked on the line, and the boat reads running / hold / holding the whole time.
  const heldOn = (state, hitNext, legNext) => { const G = menu({ state }); G.hitNext = hitNext; G.legNext = legNext;
    G.heldNext = { route: [], idx: 0 }; G.openChartMenu(10, 10, { lat: 40, lon: -75 }); return G; };
  const heldRun = heldOn({ run: "running", status: { holding: true } }, hit, legFwd);
  check("21e. ... and a survey the guard HOLDS and can hand back counts as paused: the row is shown and live while she is station-keeping under the guard's hold, the run reading running",
        () => shown(heldRun) && !rowOff(heldRun, "#cmResume") && key(heldRun) === "220 m along L3",
        () => "shown " + shown(heldRun) + ", off " + rowOff(heldRun, "#cmResume") + ", key '" + key(heldRun) + "'");
}
const ROW_IDS = [...H.matchAll(/<div class="cmi" id="(cm\w+)"/g)].map(m => m[1]);
check("21 every row in the menu markup has a handler wired", () => ROW_IDS.length >= 5 &&
  ROW_IDS.every(id => H.includes('cmRow("#' + id + '"')),
  () => ROW_IDS.filter(id => !H.includes('cmRow("#' + id + '"')).join(",") || ROW_IDS.length + " rows");

// ---- lifecycle + separation --------------------------------------------------------- //
check("22 leaving the tool drops the half-drawn leg but KEEPS completed measurements", () => {
  const S = grab("setMode");
  return /if\(mode !== "measure"\) measPend = null;/.test(S) && !/measures\s*=\s*\[\]/.test(S);
}, () => (grab("setMode").match(/measPend = null;/) || ["<absent>"])[0]);

const KEYDOWN = grabListener("window", "keydown");
check("23 Escape peels one layer at a time: menu, then pending, then drawn, then the tool", () => {
  const order = ["chartMenuOpen()", "measPend", "measures.length", 'mode === "measure"'];
  let at = -1;
  return order.every(t => { const i = KEYDOWN.indexOf(t); const ok = i > at; at = i; return ok; })
    && /INPUT\|SELECT\|TEXTAREA/.test(KEYDOWN);   // ... and Esc still belongs to a focused field
}, () => KEYDOWN.replace(/\/\/[^\n]*\n/g, "").replace(/\s+/g, " ").slice(0, 100));

// A ruler is an ANNOTATION. If `measures` ever reached the mission store or the wire it
// would become something the boat could be asked to drive.
const rx = s => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
check("24 a measurement never reaches the mission, the plan, or the boat", () => {
  // every statement anywhere in the page that mentions `measures` / `measPend`, checked
  // against the outbound paths - the store, the wire, and localStorage
  const stmts = H.split("\n").filter(l => /\bmeas(ures|Pend)\b/.test(l) && !/^\s*\/\//.test(l));
  const leaks = ["saveMission", "upload_plan", "uploadPlan", "/api/", "lsSet(", "cmd(", "mission."];
  const bad = stmts.filter(l => leaks.some(fn => new RegExp(rx(fn)).test(l)));
  return stmts.length >= 6 && bad.length === 0;
}, () => { const stmts = H.split("\n").filter(l => /\bmeas(ures|Pend)\b/.test(l) && !/^\s*\/\//.test(l));
  const leaks = ["saveMission", "upload_plan", "uploadPlan", "/api/", "lsSet(", "cmd(", "mission."];
  const bad = stmts.filter(l => leaks.some(fn => new RegExp(rx(fn)).test(l)));
  return bad.length ? bad[0].trim().slice(0, 70) : stmts.length + " sites, all local"; });

check("25 drawMeasure is painted AFTER the boat, so nothing can cover the operator's ruler", () => {
  const R = grab("render");
  const boat = R.lastIndexOf("if(asv){"), meas = R.indexOf("drawMeasure(toScreen)");
  return boat > 0 && meas > boat;
}, () => { const R = grab("render"); return "boat@" + R.lastIndexOf("if(asv){") + " meas@" + R.indexOf("drawMeasure(toScreen)"); });

// `let` is not hoisted: read before its declaration executes it is a ReferenceError, not
// undefined - and render() runs from the state poll before the interaction section does.
check("26 measures/measPend are declared before render(), never in its temporal dead zone", () => {
  const decl = H.indexOf("let measures = []");
  return decl > 0 && decl < H.indexOf("function render(") && decl < H.indexOf("function drawMeasure(");
}, () => "decl@" + H.indexOf("let measures = []") + " render@" + H.indexOf("function render("));

check("27 the menu is hidden in the CONTROLS window — it acts on a chart it cannot show", () =>
  /body\.ui-controls #chartMenu\{display:none!important;\}/.test(H.replace(/"\+\s*\n?\s*(\/\/[^\n]*\n\s*)*"/g, "")),
  "bridged-window rule");

// ⚠ THE ONE CHECK THAT AWAITS (15b4, 2026-11-16) is made here, after every synchronous one, once the shipped doSetHome has
// settled - and a suite whose await never settles does not exit 0: node would run out of work and exit cleanly, unsummarized.
let finished = false;
process.on("exit", (code) => {
  if (finished || code !== 0) return;
  console.log("  FAIL 0. the suite EXITED EARLY without reaching its summary - an await that never settled, after " + ran + " check(s)");
  process.exitCode = 1;
});
(async () => {
  let r15b4 = null, e15b4 = null;
  try { r15b4 = await Promise.all([run15b4(false, "the console gave no answer it could use to the chart read (unanswered in 30 min)"),
                                   run15b4(false, null), run15b4(true, null)]); }
  catch (e) { e15b4 = e.message; }
  check("15b4 ... and a point the chart could NOT be read over is said as NOT CHECKED, by the read's own cause - not as set "
        + "plainly against a model that does not reach it",
    () => !!r15b4 && /^Home set at the chosen point, but the chart could not be read over it \(the console gave no answer it could use to the chart read \(unanswered in 30 min\)\), so it was not checked — Return-to-Home may be REFUSED/.test(r15b4[0])
      && /but the chart could not be read over it \(it was not read there\), so it was not checked/.test(r15b4[1])
      && r15b4[2] === "Home set at the chosen point.",
    () => r15b4 ? JSON.stringify(r15b4) : "THREW: " + e15b4);
  let r15b5 = null, e15b5 = null;
  try { r15b5 = await Promise.race([run15b5(), new Promise((r, j) => setTimeout(() => j(new Error("never settled (5 s)")), 5000))]); }
  catch (e) { e15b5 = e.message; }
  check("15b5 ... and a NEWER Set Home withdraws an older one still reading: its read is told so (by the newer Set Home), it "
        + "posts nothing, and only the newer Home is set and said",
    () => !!r15b5 && JSON.stringify(r15b5.posts) === "[2]" && r15b5.gone[0] === true && r15b5.gone[1] === "a newer Set Home"
      && r15b5.set === 1 && r15b5.last === "Home set at the chosen point.",
    () => r15b5 ? JSON.stringify(r15b5) : "THREW: " + e15b5);
  let r15b6 = null, e15b6 = null;
  try { r15b6 = await run15b6(); } catch (e) { e15b6 = e.message; }
  const BACK = "or right-click over the vessel to put Home back on the boat.";
  const held = (r, why) => !!r && r.m > 0 && r.said === "Home set at the chosen point, but the point " + why
    + " — a Return-to-Home now would hold her " + fmtDist(r.m) + " off it, at the nearest clear water, if it finds a route to "
    + "that water: Set Home does not look for one, and a return that finds none is REFUSED. Pick open water to bring "
    + "her back to the point itself, " + BACK;
  check("15b6 ... and it says what the return's hold-point test makes of the point (its options the "
        + "return's own): a home on a pier, held off N m at the nearest clear water; one in clear water too tight to hold in "
        + "- which the old test passed in silence - held off too; one with no clear water in reach, REFUSED; open water, "
        + "plainly set - and every one of them IS set",
    () => !!r15b6 && held(r15b6.onPier, "sits in a dock / pier") && r15b6.onPier.tight === false
      && r15b6.tight.tight === true && held(r15b6.tight, "had under " + fmtDist(r15b6.tight.need) + " of clear water - too tight to hold in this set")
      && r15b6.boxed.said === "Home set at the chosen point, but the point sits in land and nowhere within 150 m of it holds a "
                              + "boat clear — a Return-to-Home now would be REFUSED. Pick open water, " + BACK
      && r15b6.open.said === "Home set at the chosen point." && r15b6.open.m === null
      && [r15b6.onPier, r15b6.tight, r15b6.boxed, r15b6.open].every((r) => r.posted === 1 && r.own === true),
    () => r15b6 ? JSON.stringify(r15b6) : "THREW: " + e15b6);
  let r15b7 = null, e15b7 = null;
  try { r15b7 = await Promise.race([run15b7(), new Promise((r, j) => setTimeout(() => j(new Error("never settled (60 s)")), 60000))]); }
  catch (e) { e15b7 = e.message; }
  const notChecked = (why) => "Home set at the chosen point, but " + why + ", so it was not checked — Return-to-Home may be "
    + "REFUSED from here. Pick open water, " + BACK;
  check("15b7 ... in the model a RETURN is planned in - the chart's AND THE VESSELS NOT UNDER WAY round the point, read as a "
        + "return's plan reads them: a home 20 m off the side of a ship stopped there is held off as the return's own plan "
        + "holds her off it (the same distance, for the same cause), where the chart alone said nothing; the read is the "
        + "test's own - one, at the point, before the Home is sent - and the read a plan holds, and the chart's model, are "
        + "left as they were",
    () => !!r15b7 && held(r15b7.moored, "sits in AIS: TESTSHIP (132 x 22 m, stopped)") && r15b7.moored.m >= 46
      && r15b7.moored.read && r15b7.moored.posted === 1 && r15b7.moored.asked === 1
      && r15b7.moored.moored === 1 && r15b7.moored.holdR === 2 && r15b7.moored.setMs === 0 && r15b7.moored.own === false
      && r15b7.moored.plans && r15b7.moored.chart
      && r15b7.plan.error === null && r15b7.plan.m === r15b7.moored.m && r15b7.plan.kind === r15b7.moored.kind,
    () => r15b7 ? JSON.stringify({ moored: r15b7.moored, plan: r15b7.plan }) : "THREW: " + e15b7);
  check("15b7b ... and only what a return planned at that moment would have: a feed that does not answer leaves the chart's "
        + "model alone - the return's own options, whatever read a plan is holding - and so does a read too old to trust; "
        + "the same ship UNDER WAY is not counted (she is the guard's); a ship that leaves no clear water in reach, REFUSED "
        + "- and every one of them IS set",
    () => !!r15b7 && r15b7.silent.said === "Home set at the chosen point." && r15b7.silent.own && r15b7.silent.read && r15b7.silent.plans
      && r15b7.stale.said === "Home set at the chosen point." && r15b7.stale.own && r15b7.stale.read
      && r15b7.underway.said === "Home set at the chosen point." && r15b7.underway.own && r15b7.underway.read
      && r15b7.big.said === "Home set at the chosen point, but the point sits in AIS: TESTSHIP (400 x 67 m, stopped) and nowhere "
                            + "within 150 m of it holds a boat clear — a Return-to-Home now would be REFUSED. Pick open water, " + BACK
      && r15b7.big.read
      && [r15b7.silent, r15b7.stale, r15b7.underway, r15b7.big].every((r) => r.posted === 1 && r.asked === 1 && r.chart),
    () => r15b7 ? JSON.stringify({ silent: r15b7.silent, stale: r15b7.stale, underway: r15b7.underway, big: r15b7.big })
                : "THREW: " + e15b7);
  check("15b7c ... and the vessels are read only for a point that will be tested - not for one the chart could not be read "
        + "over, nor with no model loaded, each said as NOT CHECKED as before; a model that WENT while they were read is "
        + "said so too, never tested as clear; and a NEWER Set Home given while they are read withdraws this one as it "
        + "does one still reading the chart - nothing is sent for it, and only the newer Home is set and said",
    () => !!r15b7 && r15b7.uncovered.reads === 0 && r15b7.uncovered.asked === 0 && r15b7.uncovered.posted === 1
      && r15b7.uncovered.said === notChecked("the chart could not be read over it (it was not read there)")
      && r15b7.notReady.reads === 0 && r15b7.notReady.asked === 0 && r15b7.notReady.posted === 1
      && r15b7.notReady.said === notChecked("the keep-out model is not loaded")
      && r15b7.went.reads === 1 && r15b7.went.asked === 0 && r15b7.went.posted === 1
      && r15b7.went.said === notChecked("the keep-out model is not loaded")
      && r15b7.newer.sent === 0 && r15b7.newer.reading === 1 && JSON.stringify(r15b7.newer.posts) === "[500]"
      && r15b7.newer.reads === 2 && r15b7.newer.set === 1 && r15b7.newer.last === "Home set at the chosen point.",
    () => r15b7 ? JSON.stringify({ uncovered: r15b7.uncovered, notReady: r15b7.notReady, went: r15b7.went, newer: r15b7.newer })
                : "THREW: " + e15b7);
  check("15b7d ... and the model is asked with EVERY wait behind it, the sending of the point too: one that went while the "
        + "point was sent is said as NOT CHECKED, and where a new extract landed meanwhile the point is tested in THAT "
        + "model, the vessels laid into it in its own frame - held off the ship still",
    () => !!r15b7 && r15b7.sentGone.reads === 1 && r15b7.sentGone.asked === 0 && r15b7.sentGone.posted === 1
      && r15b7.sentGone.said === notChecked("the keep-out model is not loaded")
      && held(r15b7.sentMoved, "sits in AIS: TESTSHIP (132 x 22 m, stopped)") && r15b7.sentMoved.m >= 46
      && r15b7.sentMoved.moored === 1 && r15b7.sentMoved.tag === "second" && r15b7.sentMoved.posted === 1,
    () => r15b7 ? JSON.stringify({ sentGone: r15b7.sentGone, sentMoved: r15b7.sentMoved }) : "THREW: " + e15b7);
  check("15b7e ... AT ANY DISTANCE FROM HER (2026-12-06; Andy: \"Yes fix both\" - the rule that read the vessels only "
        + "within a boxed return's reach went once a passage's last section counted them, 15b7f): just inside RTH_MAX_M, "
        + "just past it, and with no fix, the ship is read and counted - held off as from 0.9 km",
    () => !!r15b7 && r15b7.reach > 10000
      && [r15b7.inReach, r15b7.far, r15b7.noFix].every((s) => held(s, "sits in AIS: TESTSHIP (132 x 22 m, stopped)")
        && s.m === r15b7.moored.m && s.read && s.moored === 1 && s.posted === 1),
    () => r15b7 ? JSON.stringify({ reach: r15b7.reach, inReach: r15b7.inReach, far: r15b7.far, noFix: r15b7.noFix })
                : "THREW: " + e15b7);
  // 15b7f. WHAT THE WAY HOME FROM PAST THAT REACH DOES WITH THE POINT. It is a passage, and its last section's hold point
  // was tested in the chart's model alone - so until 2026-12-06 Set Home counted the vessels only within the reach, where
  // the return was the boxed one. A passage section's end is now tested in the model its route is laid in (passage.js
  // passageHoldTarget), and the rule went (15b7e). Held here both ways it is asked: the route worker's own job, run; and
  // the page's own closures - sailSend's (a section) and doTransit's (a drawn transit's end) - which are the same call on
  // this thread, read (they cannot be run without the page's whole passage state) - and the page's import of it.
  const SAIL_HOLD = /const o = holdOpts\(\), via = line\.slice\(0, -1\), std = transitStandoffM\(\), koLv = koAtLevel\(lv\.m\);/.test(H)
    && /planOffThread\(\{op: "holdRoute", ko: koLv, args: \{target: c\.to, holdOpts: o, /.test(H)
    && /\n\s+ht = passageHoldTarget\(c\.to, o\);/.test(H) && /\n\s+ht = passageHoldTarget\(tgt, o\);/.test(H)
    && !/\n\s+ht = holdTarget\((c\.to|tgt), o\);/.test(H)
    // ... and the page imports it (the review, 2026-12-06: the closures run on this thread when the worker cannot, and
    //  the suites that run them declare their own - a page that lost the import would throw only there)
    && /\nimport \{[^}]*\bpassageHoldTarget\b[^}]*\} from "\/static\/js\/passage\.js";/.test(H);
  check("15b7f ... AND THE WAY HOME FROM PAST IT HOLDS HER OFF THE SAME SHIP: a PASSAGE SECTION'S end - the far return's - is "
        + "tested in the model its route is laid in. The route worker's own job (route_job.js holdRoute), handed the same "
        + "point and the same ship in the plan's read, holds her off it as the boxed plan from the same job does - the same "
        + "point, the same distance, the same cause - and its route ends where she will hold; with no read it leaves the "
        + "point where it is; and the page's own closures (sailSend, doTransit) ask the same, from its own import",
    () => !!r15b7 && r15b7.passage.ok && !!r15b7.passage.heldOff && r15b7.passage.heldOff.m === r15b7.moored.m
      && r15b7.passage.heldOff.kind === r15b7.moored.kind && r15b7.passage.boxedM === r15b7.moored.m
      && r15b7.passage.boxedKind === r15b7.moored.kind
      && JSON.stringify(r15b7.passage.to) === JSON.stringify(r15b7.passage.boxedEnd)
      && JSON.stringify(r15b7.passage.end) === JSON.stringify(r15b7.passage.to) && r15b7.passage.unroutable === 0
      && r15b7.passage.bareHeld === null && JSON.stringify(r15b7.passage.bareTo) === "[0,31]" && SAIL_HOLD,
    () => r15b7 ? JSON.stringify(r15b7.passage) + "; the page's own closures " + (SAIL_HOLD ? "as read" : "NOT as read")
                : "THREW: " + e15b7);
  let r15b8 = null, e15b8 = null;
  try { r15b8 = await run15b8(); } catch (e) { e15b8 = e.message; }
  check("15b8 ... and it says the HOLD, not a route: the nearest clear water is the nearest to the POINT, and on an island's "
        + "quay above a closed lagoon it is the lagoon, where a return from the sea finds no route and is REFUSED. Set Home "
        + "does not look for that route, so the held-off banner says the hold stands only if a return finds a route to "
        + "that water, and that one finding none is refused - never that she comes back; the hold is the return's own "
        + "(planned from inside the lagoon, the route ends at the same point); Set Home plans no route; and the Home IS set",
    () => !!r15b8 && held(r15b8, "sits in land") && r15b8.lagoon && r15b8.posted === 1 && r15b8.asked === 1
      && r15b8.inside.error === null && r15b8.inside.m === r15b8.m && JSON.stringify(r15b8.inside.end) === JSON.stringify(r15b8.to)
      && !/\b(planNogoRoute|legPath|planOffThread|planInsideChart|routePlan)\s*\(/.test(SETHOME_SRC.replace(/\/\/[^\n]*/g, "")),
    () => r15b8 ? JSON.stringify(r15b8) : "THREW: " + e15b8);
  finished = true;
  console.log("\n" + (fails ? "FAILED " + fails + " of " + ran : "PASSED all " + ran + " checks"));
  process.exit(fails ? 1 : 0);
})();
