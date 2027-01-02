// tests/line_direction.js - the line direction of shortest total path through a bounded survey area, and the card's two
// switches: Auto or Manual for the spacing, Shortest or Manual for the direction (2026-12-18).
//
// Andy: "Boundary survey areas are often inconsistent shapes ... There is obviously a least length total path that may
// be discovered/calculated. Create a function that generates the shortest total path within the boundary after a punch
// out. Consider a button in the path planner to select this or go for manual selection." And: "Maintain the auto
// spacing function also, with manual selection as a choice."
//
// DRIVEN: static/js/linedirection.js directly, over lines laid by the page's own surveyPattern, areaPattern and
// clipToPoly; then the page's own dirShortestAsk, setDirShortest, setSpacingAuto, renderDirMode and the two typed-field
// handlers in a world of their own, with the real module, the real raster and the real pattern code under them. What
// the world stands in for is what the search only reads: the chart's features (a keep-out model given whole), the
// fetch, the clock and Punch Out.
//
//   node tests/line_direction.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//
// ASV_HTML and LINEDIRECTION_JS point this at SIDECAR copies for a mutation run. The sidecar of the module must sit in a
// copy of static/js, since it imports its neighbors.
//
// PROVEN BY MUTATION - 63 sidecar mutations RUN against this suite, 63 caught, none by a crash (and 6 more against
// tests/depth_spacing.js 25, which holds where the search is asked from):
//   THE MODULE (25): uncovered water charged at once its line -> 3, 24; the card's direction never kept, or kept within
//   10% -> 2, 2b; only the one start measured -> 4; a crossed channel not closed, a channel merely entered closed, its
//   cells not numbered -> 6, 24; the keep-outs not cutting a line -> 5, 20; a turn's length the straight join's, the
//   offset along the line not flown -> 7; a feature between two runs still given a turn, a hop straight through charted
//   water, the standoff counted as feature, a turn reaching 46 spacings -> 8; the hull's minimum line and the leads not
//   applied -> 9; the turn margin a whole spacing -> 7, 9, 10; a run covering a whole spacing each side -> 10; a hole's
//   water and a keep-out's counted as water to cover -> 11; a stale search carrying on, the page never handed back ->
//   12; the runs ordered and the coverage judged along a fixed bearing -> 1, 4; a run under a meter kept -> 5.
//   THE PAGE (38): searched with the switch at Manual -> 14; a direction typed, Manual pressed, a newer search or a
//   discarded pattern not ending a search -> 19, 19b; a typed direction not marked his -> 17; a box or a Plan B
//   searched, Shortest not disabled for a box -> 18; the model's features never used, the keep-outs built at chart datum
//   or without the hull's floor -> 15; the chart read no wider than the area, the lead left off it, a failed read ending
//   the search, the keep-outs not burned -> 20; channels read though unchecked, or never -> 24; the third point put
//   along the lines, the search at a spacing of its own or without the hull's minimum, the lines not the page's own at
//   each bearing -> 15, 16; a default spacing made his by the turn -> 23; the punch kept through a turn, or pressed again
//   for a search he did not press, with no punch on the card, or with nothing turned -> 15, 21; the refit and its one
//   more search -> 25; each half of the spacing's switch -> 22; a typed spacing not asking -> 23; the choice not kept ->
//   15, 19; pressing Shortest leaving a hand-set direction his -> 15.
// ⚠ ONE LINE WAS REMOVED RATHER THAN TESTED: Manual used to bump the search's sequence number as well as clearing the
// switch, and the mutant without the bump could not change a result - a running search asks the switch itself, and a
// newer search bumps the number on its own. The line said something the code did not need.
//
// NOTE: the page's script is <script type="module">, which runs STRICT; these functions are evaluated strict here.

function __crash(e) {
  console.log("  FAIL 0. the suite itself CRASHED before finishing - " +
              ((e && e.stack) ? e.stack.split("\n").slice(0, 4).join(" | ") : e));
  console.log("\n1 CHECK(S) FAILED (crashed before finishing)");
  process.exit(1);
}
process.on("uncaughtException", __crash);
process.on("unhandledRejection", __crash);
let __finished = false;
process.on("beforeExit", () => {
  if (__finished) return;
  console.log("  FAIL 0. the suite stopped before finishing - something waited on an answer it was never given");
  console.log("\n1 CHECK(S) FAILED (stopped before finishing)");
  process.exitCode = 1;
});

const fs = require("fs");
const path = require("path");
const ASV_HTML = process.env.ASV_HTML || path.join(__dirname, "..", "static", "asv.html");
const LINEDIRECTION_JS = process.env.LINEDIRECTION_JS || path.join(__dirname, "..", "static", "js", "linedirection.js");
const H = fs.readFileSync(ASV_HTML, "utf8").split("\r\n").join("\n");
const LD = require(LINEDIRECTION_JS);
const GD = require("../static/js/geodesy.js");
const GM = require("../static/js/geometry.js");
const CT = require("../static/js/core_turns.js");
const RS = require("../static/js/raster.js");
const UN = require("../static/js/units.js");
const KO = require("../static/js/keepouts.js");   // (the chart read's door, asv.html chartFeatures, reads through it)
const CORE_TURNS_SRC = fs.readFileSync(path.join(__dirname, "..", "static", "js", "core_turns.js"), "utf8");

let fails = 0, ran = 0;
function check(name, cond, detail) {
  ran++;
  let ok, note;
  try { ok = !!(typeof cond === "function" ? cond() : cond);
        note = typeof detail === "function" ? detail() : detail; }
  catch (e) { ok = false; note = "THREW: " + e.message; }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (note ? "   [" + note + "]" : ""));
  if (!ok) fails++;
}
function grab(name) {
  let start = H.indexOf("function " + name + "(");
  if (start < 0) throw new Error("test setup: function " + name + " not found (renamed?)");
  if (H.slice(start - 6, start) === "async ") start -= 6;
  let k = H.indexOf("{", start), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(start, k + 1);
}
function decl(name) {
  const m = H.match(new RegExp("const " + name + " = [^;]+;"));
  if (!m) throw new Error("test setup: const " + name + " not found");
  return m[0];
}
/** A handler the page assigns inline: `$("#id").onchange = ()=>{ ... };` - its arrow function's text. */
function handler(id) {
  const at = H.indexOf('$("#' + id + '").onchange = ');
  if (at < 0) throw new Error("test setup: the " + id + " handler not found");
  let k = H.indexOf("{", at), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(H.indexOf("()", at), k + 1);
}
const settle = async () => { for (let i = 0; i < 400; i++) await new Promise((r) => setImmediate(r)); };

console.log("The line direction of shortest total path:");

// ── A WORLD IN METERS: east and north of O ──
const O = { lat: 43.07, lon: -70.71 };
const FRAME = GD.planeFrame(O);
const ll = (e, n) => { const p = FRAME.fromEN(e, n); return { lat: p.lat, lon: p.lon }; };
const en = (p) => FRAME.toEN(p);
/** A run's length in the test's own plane. (The console's flat-earth distTo differs from it by a centimeter in 400 m.) */
const lenM = (run) => { const a = en(run[0]), b = en(run[1]); return Math.hypot(b.e - a.e, b.n - a.n); };
const near = (a, b, tol) => Math.abs(a - b) <= tol;
/** The smaller angle between two line bearings, degrees: a line at b and at b + 180 is one line. */
const lineAngle = (a, b) => Math.abs(((a - b) % 180 + 270) % 180 - 90);

// The page's own pattern code, for the lines at a direction.
// eslint-disable-next-line no-new-func
const PAGE = new Function("GD", "GM",
  "\"use strict\";\nconst {distTo, azTo, atDA, planeFrame, llEN} = GD, {ringGrid, segInt, pinp, lerpLL} = GM;\n"
  + decl("MAX_SURVEY_LINES") + decl("AREA_EDGE_M") + grab("surveyPattern") + grab("areaPattern") + grab("clipToPoly")
  + "\nreturn {surveyPattern, clipToPoly};")(GD, GM);
/** The lines the page draws in an area at a spacing: linesAt(bearing), and the anchors it laid them from. */
function areaLines(cornersEN, spacingM) {
  const ringEN = cornersEN.map(([e, n]) => ({ e, n })), ringLL = cornersEN.map(([e, n]) => ll(e, n));
  let S = 90, N = -90, W = 180, E = -180;
  ringLL.forEach((p) => { S = Math.min(S, p.lat); N = Math.max(N, p.lat); W = Math.min(W, p.lon); E = Math.max(E, p.lon); });
  const A = { lat: S, lon: W }, B = { lat: N, lon: E }, grid = GM.ringGrid(ringEN);
  const linesAt = (bearingDeg) => {
    const sp = PAGE.surveyPattern(A, B, GD.atDA(A, spacingM, bearingDeg + 90), 0, ringLL);
    if (!sp) return null;
    const lines = [];
    sp.lines.forEach((l) => PAGE.clipToPoly(l[0], l[1], ringEN, O, grid).forEach((q) => { if (lenM(q) >= 1) lines.push(q); }));
    return { lines, capped: sp.capped, direction: sp.direction };
  };
  return { ringEN, linesAt };
}
const search = (o) => LD.shortestDirection({ frame: FRAME, grid: null, minLineM: 10, turnRadiusM: 8, leadInM: 0, leadOutM: 0,
                                              bufferM: 5, standoffM: 5, ...o });
const SQUARE = [[0, 0], [400, 0], [400, 400], [0, 400]];
// A rectangle 1000 m by 300 m, its long side on 037 degrees.
const RECT37 = (() => { const t = 37 * Math.PI / 180, u = [Math.sin(t), Math.cos(t)], v = [Math.cos(t), -Math.sin(t)];
  return [[0, 0], [1000, 0], [1000, 300], [0, 300]].map(([a, c]) => [a * u[0] + c * v[0], a * u[1] + c * v[1]]); })();
// An area that is not convex: two basins joined by a narrow neck.
const DUMBBELL = [[0, 0], [400, 0], [400, 180], [800, 220], [800, 60], [1250, 100], [1200, 500], [820, 480], [800, 300],
                  [400, 260], [380, 420], [-30, 400]];
/** A grid over a box of the world, with `blockedAt(e, n)` burned into it. */
function gridOver(e0, n0, e1, n1, cellM, blockedAt) {
  const g = LD.chartGrid({ e0, n0, e1, n1 }, cellM);
  for (let r = 0; r < g.heightCells; r++) for (let c = 0; c < g.widthCells; c++) {
    if (blockedAt && blockedAt(g.originE + (c + 0.5) * g.cellM, g.originN + (r + 0.5) * g.cellM)) g.blocked[r * g.widthCells + c] = 1;
  }
  return g;
}

(async () => {
  // ── 1-3. THE SEARCH ──
  {
    const A = areaLines(RECT37, 50), samples = LD.coverSamples(A.ringEN, [], null);
    const r = await search({ linesAt: A.linesAt, samples, spacingM: 50, currentDeg: 0 });
    check("1. A RECTANGLE 1000 m BY 300 m ON 037: laid north-south it is 16 runs; the search turns the lines along its "
          + "long side (within 2 degrees of 037), 6 runs, a path over 10% shorter that covers more of the water - and "
          + "it has measured all 360 directions",
          () => r && r.current.bearingDeg === 0 && r.current.runCount === 16 && r.best.runCount === 6
                && lineAngle(r.best.bearingDeg, 37) <= 2 && r.best.pathM < r.current.pathM * 0.9
                && r.best.coverShare > r.current.coverShare && r.searched === 360 && r.best !== r.current,
          () => r && JSON.stringify({ was: [r.current.bearingDeg, Math.round(r.current.pathM), r.current.runCount, +r.current.coverShare.toFixed(3)],
                                      best: [r.best.bearingDeg, Math.round(r.best.pathM), r.best.runCount, +r.best.coverShare.toFixed(3)], n: r.searched }));

    // 2. the direction on the card stands unless another is shorter by more than KEEP_WITHIN_SHARE
    const kept = await search({ linesAt: A.linesAt, samples, spacingM: 50, currentDeg: r.best.bearingDeg });
    // a direction two degrees off the best: a little dearer, well inside half a percent? measured, then judged
    const off = await search({ linesAt: A.linesAt, samples, spacingM: 50, currentDeg: 90 });
    const share = (x) => (x.current.costM - x.best.costM) / x.current.costM;
    // one synthetic pair with a known gap either side of the share: the same lines at 0 and at 90, and at 90 one more
    const one = areaLines(SQUARE, 40), sqSamples = LD.coverSamples(one.ringEN, [], null);
    const base = one.linesAt(0);
    const pairSearch = async (extraM) => LD.shortestDirection({
      frame: FRAME, grid: null, samples: sqSamples, spacingM: 40, minLineM: 0, turnRadiusM: 8, bufferM: 5, standoffM: 5,
      stepDeg: 90, currentDeg: 0,
      // at 0 (the card's) the lines carry a lead-out's worth of extra path; at 90 they are another direction's entirely
      linesAt: (b) => (b === 0 ? base : one.linesAt(90)), leadOutM: 0, leadInM: 0, extraM });
    void pairSearch;
    check("2. THE DIRECTION ON THE CARD STANDS unless another costs less by more than " + (LD.KEEP_WITHIN_SHARE * 100)
          + "%: searched again from the direction it found, nothing turns (the answer IS the card's own measure); from "
          + "090, " + "which costs far more, it turns",
          () => kept && kept.best === kept.current && off && off.best !== off.current && share(off) > LD.KEEP_WITHIN_SHARE
                && LD.KEEP_WITHIN_SHARE === 0.005,
          () => JSON.stringify({ kept: kept && kept.best.bearingDeg, off: off && [off.current.bearingDeg, off.best.bearingDeg, +share(off).toFixed(4)] }));
  }
  {
    // 2b. the keep rule at its edge, on costs made by hand: two directions offered, the card's and one other
    const one = areaLines(SQUARE, 40), samples = LD.coverSamples(one.ringEN, [], null);
    const full = one.linesAt(0).lines;
    // the card's lines are the search's lines, each run on `extraM` past the area at one end: more path for no more
    // water, so its cost is the search's and 10 x extraM more
    const longer = (extraM) => full.map((l) => { const a = en(l[0]), b = en(l[1]), L = Math.hypot(b.e - a.e, b.n - a.n);
      const t = 1 + extraM / L; return [l[0], ll(a.e + (b.e - a.e) * t, a.n + (b.n - a.n) * t)]; });
    // (the card's own measure is asked at bearing 360 and the search's at 0 and 180: one bearing, two sets of lines)
    const run = (extraM) => LD.shortestDirection({ frame: FRAME, grid: null, samples, spacingM: 40, minLineM: 0, turnRadiusM: 8,
      leadInM: 0, leadOutM: 0, bufferM: 5, standoffM: 5, stepDeg: 180, currentDeg: 360,
      linesAt: (b) => ({ lines: b === 360 ? longer(extraM) : full, capped: false }) });
    const little = await run(1), much = await run(30);
    const gain = (x) => (x.current.costM - Math.min(x.current.costM, ...[x.best.costM])) / x.current.costM;
    check("2b. ... AT ITS EDGE: against lines 1 m longer than they need be (a cost 0.2% more) the card's direction is "
          + "kept; against lines 30 m longer (6% more) it is turned",
          () => little && little.best === little.current && much && much.best !== much.current
                && much.best.costM < much.current.costM * (1 - LD.KEEP_WITHIN_SHARE),
          () => JSON.stringify({ little: little && [Math.round(little.current.costM), Math.round(little.best.costM)],
                                 much: much && [Math.round(much.current.costM), Math.round(much.best.costM), +gain(much).toFixed(3)] }));
  }
  {
    // 3. covering less is not the way to win
    const one = areaLines(SQUARE, 40), samples = LD.coverSamples(one.ringEN, [], null);
    const all = one.linesAt(0).lines, half = all.slice(0, 5);
    const r = await LD.shortestDirection({ frame: FRAME, grid: null, samples, spacingM: 40, minLineM: 0, turnRadiusM: 8,
      leadInM: 0, leadOutM: 0, bufferM: 5, standoffM: 5, stepDeg: 90,
      linesAt: (b) => ({ lines: b === 0 ? all : half, capped: false }) });
    const waterM2 = samples.pointsEN.length / 2 * samples.areaM2;
    const halfPath = LD.pathEstimate(half, { frame: FRAME, directionDeg: 0, spacingM: 40, turnRadiusM: 8 });
    const halfShare = LD.coveredShare(halfPath.coverRuns, samples, FRAME, 0, 40);
    check("3. COVERING LESS IS NOT THE WAY TO WIN: offered every line of a square, or half of them for half the path, "
          + "the search takes every line - the half's path is under 55% of the whole's, and its cost is more, because the "
          + "water left out is charged at " + LD.UNCOVERED_LINE_FACTOR + " times the line it would take to cover it "
          + "(directionCostM(1000, 0.9, 50000, 20) is 1000 + 2 x 0.1 x 50000 / 20 = 1500)",
          () => r && r.best.runCount === 10 && r.best.bearingDeg === 0 && halfPath.pathM < r.best.pathM * 0.55
                && LD.directionCostM(halfPath.pathM, halfShare, waterM2, 40) > r.best.costM
                && LD.directionCostM(1000, 0.9, 50000, 20) === 1500 && LD.UNCOVERED_LINE_FACTOR === 2
                && LD.directionCostM(1000, 1.2, 50000, 20) === 1000,
          () => JSON.stringify({ best: r && [r.best.runCount, Math.round(r.best.pathM), Math.round(r.best.costM)],
                                 half: [Math.round(halfPath.pathM), +halfShare.toFixed(3), Math.round(LD.directionCostM(halfPath.pathM, halfShare, waterM2, 40))] }));
  }
  {
    // 4. both starts
    const A = areaLines(DUMBBELL, 50), samples = LD.coverSamples(A.ringEN, [], null);
    const o = { frame: FRAME, spacingM: 50, turnRadiusM: 8, minLineM: 10 };
    const runs = LD.chartRuns(A.linesAt(0).lines, FRAME, null);
    const from0 = LD.pathEstimate(runs, { ...o, directionDeg: 0 }), from180 = LD.pathEstimate(runs, { ...o, directionDeg: 180 });
    const same = (b) => { const p = A.linesAt(b).lines, q = A.linesAt(b + 180).lines;
      return p.length === q.length && p.every((l, i) => GD.distTo(l[0], q[i][0]) < 0.01 && GD.distTo(l[1], q[i][1]) < 0.01); };
    const r = await search({ linesAt: A.linesAt, samples, spacingM: 50, minLineM: 10, currentDeg: 0 });
    check("4. A BEARING AND ITS OPPOSITE ARE THE SAME LINES FLOWN FROM THE OTHER SIDE, and both are measured: the page "
          + "lays the same lines at 000 and 180, at 033 and 213, at 090 and 270; in an area of two basins and a neck the "
          + "path from the one side is not the path from the other; and the search's answer, no dearer than either, is one "
          + "flown from the far side (a bearing past 180)",
          () => same(0) && same(33) && same(90) && from0.runCount === from180.runCount
                && Math.abs(from0.pathM - from180.pathM) > 20 && r && r.searched === 360 && r.best.bearingDeg >= 180
                && r.best.costM <= Math.min(r.current.costM, LD.directionCostM(from180.pathM,
                     LD.coveredShare(from180.coverRuns, samples, FRAME, 180, 50), samples.pointsEN.length / 2 * samples.areaM2, 50)) + 1e-6,
          () => JSON.stringify({ from0: Math.round(from0.pathM), from180: Math.round(from180.pathM), best: r && [r.best.bearingDeg, Math.round(r.best.pathM)] }));
  }

  // ── 5-6. THE CHART'S CUT ──
  {
    // a shoal 100 m across in the middle of a 400 m square, on a 2 m grid
    const g = gridOver(-20, -20, 420, 420, 2, (e, n) => Math.hypot(e - 200, n - 200) < 50);
    const through = LD.chartRuns([[ll(0, 200), ll(400, 200)]], FRAME, g);
    const clearOf = LD.chartRuns([[ll(0, 60), ll(400, 60)]], FRAME, g);
    const gapM = through.length === 2 ? GD.distTo(through[0][1], through[1][0]) : NaN;
    const asIs = LD.chartRuns([[ll(0, 200), ll(400, 200)]], FRAME, null);
    const stub = LD.chartRuns([[ll(0, 60), ll(0.5, 60)]], FRAME, g);
    check("5. THE CHART CUTS A LINE where Punch Out would: a line through a 100 m shoal is two runs with a gap of 100 m "
          + "(to two cells of the 2 m grid), each pointing the way the line was handed in; a line clear of it is one run, "
          + "the line itself; with no chart the lines come back as they are; a line under a meter makes no run",
          () => through.length === 2 && near(gapM, 100, 4) && near(en(through[0][0]).e, 0, 0.01) && near(en(through[1][1]).e, 400, 0.01)
                && en(through[0][1]).e < en(through[1][0]).e
                && clearOf.length === 1 && near(lenM(clearOf[0]), 400, 0.01) && asIs.length === 1 && near(lenM(asIs[0]), 400, 0.01)
                && stub.length === 0,
          () => JSON.stringify({ runs: through.length, gapM: +gapM.toFixed(1), clear: clearOf.length, stub: stub.length }));
  }
  {
    // a channel 40 m wide running north-south through the square, charted as two adjoining outlines of 20 m
    const g = gridOver(-20, -20, 420, 420, 2, null);
    const bandA = [{ e: 180, n: -50 }, { e: 200, n: -50 }, { e: 200, n: 450 }, { e: 180, n: 450 }];
    const bandB = [{ e: 200, n: -50 }, { e: 220, n: -50 }, { e: 220, n: 450 }, { e: 200, n: 450 }];
    LD.stampChannels(g, [bandA, bandB]);
    const across = LD.chartRuns([[ll(0, 100), ll(400, 100)], [ll(0, 300), ll(400, 300)]], FRAME, g);
    const lost = across.length === 4 ? GD.distTo(across[0][1], across[1][0]) : NaN;
    // lines that stay inside the channel, one of them passing from the one outline into the other: nothing is closed
    const within = LD.chartRuns([[ll(190, 0), ll(190, 400)], [ll(185, 200), ll(215, 200)]], FRAME, g);
    // one line crossing closes the channel to every line: the line inside it is lost with it
    const mixed = LD.chartRuns([[ll(0, 100), ll(400, 100)], [ll(190, 0), ll(190, 400)]], FRAME, g);
    const none = gridOver(-20, -20, 420, 420, 2, null); LD.stampChannels(none, []);
    check("6. A CHANNEL A LINE CROSSES IS CUT OUT OF THE COVERAGE, as Punch Out's own rule has it: two lines across a "
          + "40 m channel are four runs with the 40 m missing from each; a survey that stays inside the channel closes "
          + "nothing, even where a line passes from one of its charted outlines into the next; one line crossing closes "
          + "it to every line, so the line inside it goes; and with no channel charted the grid carries none",
          () => across.length === 4 && near(lost, 40, 4) && within.length === 2 && near(lenM(within[0]), 400, 0.01)
                && near(lenM(within[1]), 30, 0.01) && mixed.length === 2 && mixed.every((r) => near(en(r[0]).n, 100, 0.01))
                && none.channelOf === null && g.channelOf[0] === 0,
          () => JSON.stringify({ across: across.length, lostM: +lost.toFixed(1), within: within.map((r) => +lenM(r).toFixed(1)), mixed: mixed.length }));
  }

  // ── 7-9. THE PATH ──
  {
    const o = { frame: FRAME, directionDeg: 0, spacingM: 40, turnRadiusM: 8 };
    const pair = [[ll(0, 0), ll(0, 300)], [ll(40, 300), ll(40, 0)]];
    const semi = LD.pathEstimate(pair, o);
    // the teardrop the hull's radius forces where half the spacing is under it, measured off core_turns.js itself
    const tight = [[ll(0, 0), ll(0, 300)], [ll(10, 300), ll(10, 0)]];
    const tear = LD.pathEstimate(tight, { ...o, spacingM: 10 });
    const shape = CT.teardropTurn({ e: 0, n: 0 }, { e: 10, n: 0 }, 0, 180, { toEN: (p) => p, fromEN: (e, n) => ({ e, n }) },
                                  { minR: 8, maxHalfM: Infinity });
    let tearM = 0, prev = { e: 0, n: 0 };
    for (const p of [...shape.pts, { e: 10, n: 0 }]) { tearM += Math.hypot(p.e - prev.e, p.n - prev.n); prev = p; }
    // two runs staggered along the line by 25 m: the offset is run out on the line, then the half circle
    const stag = LD.pathEstimate([[ll(0, 0), ll(0, 300)], [ll(40, 325), ll(40, 0)]], o);
    check("7. A REVERSAL IS THE TURN THE PUNCH TRIES FIRST: two 300 m runs 40 m apart give up 20 m at each end (the turn "
          + "margin, half the spacing) and are joined by a half circle of 20 m radius - 520 m of line and 62.8 m of turn; "
          + "at 10 m spacing and an 8 m hull radius the turn is the teardrop, its length core_turns.js's own ("
          + tearM.toFixed(1) + " m, over 4 times the straight join); runs staggered 25 m along the line fly that "
          + "25 m too",
          () => semi.runCount === 2 && semi.turnCount === 1 && semi.hopCount === 0 && near(semi.linesM, 520, 0.05)
                && near(semi.joinsM, Math.PI * 20, 0.6) && near(semi.pathM, semi.linesM + semi.joinsM, 1e-9)
                && shape.kind === "teardrop" && tearM > 40 && near(tear.joinsM, tearM, 0.05) && tear.turnCount === 1
                && near(stag.joinsM, semi.joinsM + 25, 0.05) && stag.turnCount === 1,
          () => JSON.stringify({ semi: [+semi.linesM.toFixed(1), +semi.joinsM.toFixed(2)], tear: +tear.joinsM.toFixed(2), stag: +stag.joinsM.toFixed(2) }));
  }
  {
    const o = { frame: FRAME, directionDeg: 0, spacingM: 20, turnRadiusM: 8, bufferM: 5, standoffM: 5 };
    // two runs 400 m apart: no turn reaches, so a straight hop from the first's end to the second's start
    const far = LD.pathEstimate([[ll(0, 0), ll(0, 300)], [ll(400, 300), ll(400, 0)]], o);
    // two runs 60 m apart (three spacings, inside a turn's reach) with a charted wall 40 m thick between them
    const wall = gridOver(-50, -50, 150, 350, 1, (e) => e >= 10 && e < 50);
    const walled = LD.pathEstimate([[ll(0, 0), ll(0, 300)], [ll(60, 300), ll(60, 0)]], { ...o, grid: wall });
    const open = LD.pathEstimate([[ll(0, 0), ll(0, 300)], [ll(60, 300), ll(60, 0)]], o);
    // the same pair with a wall 24 m thick: 14 m of feature once the 5 m standoff is off each side, under the 20 m (a
    // spacing) that makes two waters - so one water, and a turn
    const thin = gridOver(-50, -50, 150, 350, 1, (e) => e >= 18 && e < 42);
    const thinned = LD.pathEstimate([[ll(0, 0), ll(0, 300)], [ll(60, 300), ll(60, 0)]], { ...o, grid: thin });
    check("8. A HOP WHERE NO TURN REACHES, AND ROUND CHARTED WATER: runs 400 m apart are joined by the straight 400 m; "
          + "runs 60 m apart with open water between are a turn; with a charted wall 40 m thick between them they are two "
          + "waters and a hop, the 60 m and the half circle round the wall in place of its 40 m (60 + (pi/2 - 1) x 40 = "
          + "82.8 m); a wall 24 m thick is 14 m of feature once the standoff is taken off each side, under the spacing's 20 m, "
          + "and the turn stands",
          () => far.hopCount === 1 && far.turnCount === 0 && near(far.joinsM, 400, 0.05)
                && open.turnCount === 1 && open.hopCount === 0
                && walled.hopCount === 1 && walled.turnCount === 0 && near(walled.joinsM, 60 + (Math.PI / 2 - 1) * 40, 1.5)
                && thinned.turnCount === 1 && thinned.hopCount === 0,
          () => JSON.stringify({ far: +far.joinsM.toFixed(1), walled: +walled.joinsM.toFixed(1), open: [open.turnCount, +open.joinsM.toFixed(1)], thin: thinned.turnCount }));
  }
  {
    const o = { frame: FRAME, directionDeg: 0, spacingM: 20, turnRadiusM: 8 };
    const three = [[ll(0, 0), ll(0, 300)], [ll(20, 90), ll(20, 0)], [ll(40, 0), ll(40, 300)]];
    const hull80 = LD.pathEstimate(three, { ...o, minLineM: 80 }), hull60 = LD.pathEstimate(three, { ...o, minLineM: 60 });
    const led = LD.pathEstimate(three, { ...o, minLineM: 60, leadInM: 10, leadOutM: 15 });
    const lead0 = hull60.linesM;
    check("9. THE HULL'S MINIMUM LINE AND THE LEADS: a 90 m run is 70 m of coverage inside its turn margins, so a hull "
          + "that flies no line under 80 m drops it (2 runs) and one of 60 m keeps it (3 runs); a 10 m lead-in and a 15 m "
          + "lead-out add 25 m to each run flown and nothing to its coverage",
          () => hull80.runCount === 2 && hull60.runCount === 3 && near(hull60.linesM, 280 + 70 + 280, 0.05)
                && near(led.linesM, lead0 + 3 * 25, 0.05) && led.coverRuns.length === 3
                && near(lenM(led.coverRuns[1]), 70, 0.05) && near(lenM(hull60.coverRuns[0]), 280, 0.05),
          () => JSON.stringify({ hull80: hull80.runCount, hull60: [hull60.runCount, +hull60.linesM.toFixed(1)], led: +led.linesM.toFixed(1) }));
  }

  // ── 10-11. THE WATER COVERED ──
  {
    const one = areaLines(SQUARE, 40), samples = LD.coverSamples(one.ringEN, [], null);
    const est = LD.pathEstimate(one.linesAt(0).lines, { frame: FRAME, directionDeg: 0, spacingM: 40, turnRadiusM: 8 });
    const share = LD.coveredShare(est.coverRuns, samples, FRAME, 0, 40);
    const halfShare = LD.coveredShare(est.coverRuns.slice(0, 5), samples, FRAME, 0, 40);
    const wrongWay = LD.coveredShare(est.coverRuns, samples, FRAME, 90, 40);
    check("10. THE WATER A DIRECTION COVERS: ten lines 40 m apart in a 400 m square, the first on its edge, cover the "
          + "square's width less the last 20 m (95%) and its length less the turn margin at each end (90%): 85.5%, to a "
          + "point; half the runs cover half that; and the share is asked along the lines' own bearing (the same runs "
          + "judged as if they ran east-west cover far less)",
          () => est.runCount === 10 && near(share, 0.855, 0.01) && near(halfShare, share / 2, 0.02) && wrongWay < 0.3
                && LD.coveredShare([], { pointsEN: new Float64Array(0), areaM2: 1 }, FRAME, 0, 40) === 1,
          () => JSON.stringify({ share: +share.toFixed(4), half: +halfShare.toFixed(4), wrongWay: +wrongWay.toFixed(3) }));
  }
  {
    const ring = SQUARE.map(([e, n]) => ({ e, n }));
    const hole = [{ e: 100, n: 100 }, { e: 200, n: 100 }, { e: 200, n: 200 }, { e: 100, n: 200 }];
    const shoal = gridOver(-10, -10, 410, 410, 2, (e, n) => e > 300 && n > 300);
    const all = LD.coverSamples(ring, [], null), holed = LD.coverSamples(ring, [hole], null), shoaled = LD.coverSamples(ring, [hole], shoal);
    const water = (s) => s.pointsEN.length / 2 * s.areaM2;
    const big = LD.chartGrid({ e0: 0, n0: 0, e1: 20000, n1: 20000 }, 1);
    const small = LD.chartGrid({ e0: 0, n0: 0, e1: 100, n1: 50 }, 2);
    check("11. THE WATER TO BE COVERED is the area less its holes less the chart's keep-outs: a 400 m square is 160,000 "
          + "m2 at about " + LD.COVER_SAMPLE_TARGET + " points; a 100 m hole takes 10,000 m2 and a shoal over one corner "
          + "another 10,000 m2 (each to 2%). The chart's grid is the cell asked for, and coarser where the box would "
          + "take more than " + LD.CHART_GRID_MAX_CELLS + " cells",
          () => near(water(all), 160000, 1600) && near(all.pointsEN.length / 2, LD.COVER_SAMPLE_TARGET, 600)
                && near(water(all) - water(holed), 10000, 400) && near(water(holed) - water(shoaled), 10000, 400)
                && small.cellM === 2 && small.widthCells === 52 && small.heightCells === 27
                && big.cellM > 1 && big.widthCells * big.heightCells <= LD.CHART_GRID_MAX_CELLS * 1.01,
          () => JSON.stringify({ all: [all.pointsEN.length / 2, Math.round(water(all))], hole: Math.round(water(all) - water(holed)),
                                 shoal: Math.round(water(holed) - water(shoaled)), bigCell: +big.cellM.toFixed(2) }));
  }

  // ── 12. THE SEARCH HANDS THE PAGE BACK, AND ENDS WHEN TOLD ──
  {
    const A = areaLines(RECT37, 50), samples = LD.coverSamples(A.ringEN, [], null);
    let clock = 0, pauses = 0, lastProgress = null;
    const whole = await search({ linesAt: A.linesAt, samples, spacingM: 50, currentDeg: 0, sliceMs: 25, now: () => (clock += 10),
      pause: async () => { pauses++; }, progress: (done, total) => { lastProgress = [done, total]; } });
    let pauses2 = 0;
    const ended = await search({ linesAt: A.linesAt, samples, spacingM: 50, currentDeg: 0, sliceMs: 25, now: () => (clock += 10),
      pause: async () => { pauses2++; }, stale: () => pauses2 >= 3 });
    const empty = await search({ linesAt: () => ({ lines: [], capped: false }), samples, spacingM: 50, currentDeg: 0 });
    check("12. THE SEARCH HANDS THE PAGE BACK between slices of its work and says how far it is; told that it is stale "
          + "it ends there with no answer; and an area no direction makes a run in has no answer",
          () => whole && pauses >= 40 && lastProgress && lastProgress[1] === 180 && lastProgress[0] > 100
                && ended === null && pauses2 === 3 && empty === null,
          () => JSON.stringify({ pauses, lastProgress, pauses2, ended, empty }));
  }

  // ── 13. THE PUNCH'S JOINING RULE, RESTATED IN THE MODULE, IS STILL THE PUNCH'S ──
  {
    const po = grab("punchOut");
    check("13. THE JOINING RULE THE MODULE RESTATES IS THE PUNCH'S OWN: a reversal within 50 degrees of opposite, a turn "
          + "across a gap of 4 lines and 0.6 with 3 m of slack, no turn past a half-distance of 60 m, and a turn margin of "
          + "half the spacing but 2 m at least",
          () => LD.REVERSAL_WITHIN_DEG === 50 && /const antiParallel = Math\.abs\(\(\(hF-hE\+360\)%360\)-180\) < 50;/.test(po)
                && LD.TURN_GAP_SPACINGS === 4.6 && /const GAP_LINES = 4, gapSpan = GAP_LINES \+ 0\.6;/.test(po)
                && LD.TURN_GAP_SLACK_M === 3 && /acrossM < sp\.spacing\*gapSpan \+ 3 \+ leadSlack/.test(po)
                && /const turnMaxHalf = Math\.max\(MAX_HALF_M, sp\.spacing\*gapSpan\/2 \+ 2\);/.test(po)
                && LD.TURN_MAX_HALF_M === 60 && /export const MAX_HALF_M = 60;/.test(CORE_TURNS_SRC)
                && /const turnMargin = Math\.max\(2, sp\.spacing\*0\.5\);/.test(po)
                && /const twoWaters = landM > Math\.max\(2\*buffer, sp\.spacing\);/.test(po),
          "");
  }

  // ── THE PAGE: the two switches and the search's asking, in a world of their own ─────────────────────────────────
  // `w.model` is the keep-out model buildKeepouts hands back for whatever features it is given; fetch answers when
  // told to (`w.reply(i, body)` / `w.fail(i, err)`).
  const pageWorld = (o) => {
    const w = Object.assign({ fetches: [], pending: [], logs: [], readouts: 0, renders: 0, punches: 0, strips: 0, depthAsks: [],
                              stored: {}, yields: 0, builds: [], inks: 0, turnR: 8, bufM: 5, minLine: 10, lead: [0, 0], dr: { min: 0, max: 0 },
                              nogo: { ready: false, features: null, bbox: null, frame: null, buffer: 5, enf: { chan: true } },
                              boundary: [], holes: [], channels: [], shortestOn: false, bounded: true, patOnly: null,
                              model: () => ({ polys: [], lines: [], points: [], marks: [] }) }, o || {});
    w.reply = (i, body, status) => w.pending[i].res({ ok: (status || 200) < 400, status: status || 200, json: async () => body });
    w.fail = (i, err) => w.pending[i].rej(err);
    const el = (id) => ({ id, value: "", checked: true, textContent: "", disabled: false, style: {},
      on: false, classList: { contains() { return this.o.on; }, toggle(c, v) { this.o.on = !!v; }, o: null } });
    const els = {};
    ["#sp_sp_auto", "#sp_sp_manual", "#sp_dir_short", "#sp_dir_manual", "#sp_dirnote", "#sp_spacing", "#sp_dir",
     "#enf_land", "#enf_depth", "#enf_haz", "#enf_area", "#enf_wreck", "#enf_chan"].forEach((id) => {
      els[id] = el(id); els[id].classList.o = els[id]; });
    const src = [
      "\"use strict\";",
      "const {distTo, azTo, atDA, planeFrame, llEN, M_PER_DEG_LAT} = GD, {bboxContains, ringGrid, segInt, pinp, lerpLL} = GM;",
      "const {chartGrid, stampChannels, coverSamples, shortestDirection, KEEP_WITHIN_SHARE} = LD, {rasterKeepouts} = RS;",
      "let pat = w.pat, boundary = w.boundary, boundaryHoles = w.holes, patClip = w.patClip || null, patOnly = w.patOnly;",
      "let surveyBounded = w.bounded, boundaryClosed = true, areaGridMemo = null, areaHoleMemo = null;",
      "let depthSp = null, depthSpSeq = 0, depthSpAbort = null, spFit = null;",
      "const center = {lat: 43.07, lon: -70.71};",
      decl("ENC_MAX_SPAN_DEG"), decl("ENC_READ_MIN_MS"), decl("ENC_READ_TILE_DEG"), decl("MAX_SURVEY_LINES"), decl("AREA_EDGE_M"),
      decl("AREA_SLIVER_M"), decl("DIR_CHART_PAD_M"), decl("DIR_SHORTEST_KEY"),
      "const lsBool = (k, d) => (k in w.stored ? w.stored[k] : d), lsSet = (k, v) => { w.stored[k] = v; };",
      "let dirShortestOn = w.shortestOn, dirFind = null, dirFindSeq = 0, dirFindAbort = null;",
      "const nogo = w.nogo, V = {NOGO_MIN_DEPTH_M: 2, get MIN_SURVEY_LINE_M(){ return w.minLine; }}, depthRange = () => w.dr;",
      "const $ = (s) => w.els[s] || null;",
      "const fetch = (url, opts) => new Promise((res, rej) => { w.fetches.push(url); w.pending.push({res, rej, opts}); });",
      "const setTimeout = (fn, ms) => { (w.timers || (w.timers = [])).push(ms); return w.timers.length; }, clearTimeout = () => {};",
      "const performance = {now: () => (w.clock = (w.clock || 0) + (w.tick || 0))};",
      "const punchYield = async () => { w.yields++; if(w.onYield) w.onYield(w.yields); };",
      "const logClient = (k, d) => w.logs.push([k, d]);",
      "const updatePatReadout = () => { w.readouts++; renderDirMode(); }, render = () => { w.renders++; };",
      "const liveCut = () => ({bufM: w.bufM, waterM: 0.25});",
      "const buildKeepouts = (frame, enf, dr, feats, waterM) => { w.builds.push({enf, dr, n: feats.length, waterM}); return w.model(frame, feats); };",
      "const foldChartInk = () => { w.inks++; }, aisMooredClipKeepouts = () => ({polys: w.berthed ? w.berthed(...arguments) : []});",
      "const channelPolys = (frame) => w.channels.map((ring) => ({ring: ring.map((p) => frame.toEN(p))}));",
      "const minTurnRadiusM = () => w.turnR, makesWayKey = (k) => k, roleSpeed = () => '7';",
      "const leadInM = () => w.lead[0], leadOutM = () => w.lead[1];",
      "const punchOutPressed = () => { w.punches++; w.punchedAt = currentPattern().direction; }, tideStripRefresh = () => { w.strips++; };",
      "const depthSpacingAsk = (why) => { w.depthAsks.push(why); };",
      "const tileDirOnCard = () => w.tileDir || null;",   // the card's area a tile with a direction of its own: tests/survey_tiles.js
      "const fmtDist = UN.fmtDist;", grab("surveyPattern"), grab("areaPattern"), grab("clipToPoly"), grab("boundaryActive"), grab("currentPattern"),
      grab("planRef"), grab("patSourceAll"), grab("areaRingGrid"), grab("areaHoleGrids"), grab("encReadMs"), grab("encSpanRefusal"),
      grab("spacingIsDefault"), grab("spacingNowM"), grab("fitDefaultSpacing"),
      grab("dirShortestRefusal"), grab("dirIsShortest"), grab("dirSettingsKey"), grab("setDirShortest"), grab("setSpacingAuto"),
      "const {readableFeatures} = KO;", grab("chartFeatures"), grab("chartReplyWhy"),
      grab("dirShortestAsk"), grab("renderDirMode"),
      "const typedSpacing = " + handler("sp_spacing") + ";",
      "const typedDir = " + handler("sp_dir") + ";",
      "return {ask: dirShortestAsk, setShortest: setDirShortest, setAuto: setSpacingAuto, draw: renderDirMode, typedSpacing, typedDir,",
      "        isShortest: dirIsShortest, refusal: dirShortestRefusal, lines: () => patSourceAll(), pattern: () => currentPattern(),",
      "        st: () => ({pat, patClip, dirFind, dirShortestOn, depthSp, depthSpSeq, spFit}),",
      "        set: (o) => { if('pat' in o) pat = o.pat; if('patClip' in o) patClip = o.patClip; if('bounded' in o) surveyBounded = o.bounded;",
      "                      if('patOnly' in o) patOnly = o.patOnly; if('boundary' in o) boundary = o.boundary; if('depthSpAbort' in o) depthSpAbort = o.depthSpAbort;",
      "                      if('spFit' in o) spFit = o.spFit; }};",
    ].join("\n");
    w.els = els;
    // eslint-disable-next-line no-new-func
    w.api = new Function("w", "GD", "GM", "LD", "RS", "UN", "KO", src)(w, GD, GM, LD, RS, UN, KO);
    return w;
  };
  const areaLL = (cornersEN) => cornersEN.map(([e, n]) => ll(e, n));
  /** A pattern seeded as the page seeds an area's: A the box's south-west corner, B its north-east, C `spacing` due east. */
  const seeded = (cornersEN, spacingM, more) => {
    const b = areaLL(cornersEN);
    let S = 90, N = -90, W = 180, E = -180;
    b.forEach((p) => { S = Math.min(S, p.lat); N = Math.max(N, p.lat); W = Math.min(W, p.lon); E = Math.max(E, p.lon); });
    const A = { lat: S, lon: W };
    return Object.assign({ A, B: { lat: N, lon: E }, C: GD.atDA(A, spacingM, 90), align: 0, spAuto: true }, more || {});
  };
  const lit = (w, id) => (w.els[id].on ? "on" : "off") + (w.els[id].disabled ? "/disabled" : "");
  const note = (w) => w.els["#sp_dirnote"].textContent;
  /** A model that covers everything, so the search reads no chart of its own. */
  const covering = (features) => ({ ready: true, features: features || [{ role: "x" }], bbox: { W: -180, S: -90, E: 180, N: 90 },
                                    frame: FRAME, buffer: 5, enf: { chan: true } });

  // 14. the choice is off until made
  {
    const w = pageWorld({ boundary: areaLL(RECT37), pat: seeded(RECT37, 50), nogo: covering() });
    await w.api.ask("moved"); await settle();
    const s = w.api.st();
    w.api.draw();
    check("14. SHORTEST IS A CHOICE, OFF UNTIL IT IS MADE: asked with the switch at Manual, the search does nothing - no "
          + "chart built, the lines as they were, nothing recorded - and the card shows Auto spacing and Manual direction",
          () => w.builds.length === 0 && w.fetches.length === 0 && w.logs.length === 0 && s.dirFind === null
                && near(w.api.pattern().direction, 0, 1e-6) && lit(w, "#sp_dir_short") === "off" && lit(w, "#sp_dir_manual") === "on"
                && lit(w, "#sp_sp_auto") === "on" && lit(w, "#sp_sp_manual") === "off" && note(w) === "",
          () => JSON.stringify({ builds: w.builds.length, dir: w.api.pattern().direction }));
  }
  // 15. pressed
  let pressedNote = "";
  {
    const w = pageWorld({ boundary: areaLL(RECT37), pat: seeded(RECT37, 50), nogo: covering(), patClip: [[1]], tick: 10 });
    const before = w.api.pattern();
    w.api.setShortest(true);
    const searching = note(w), litSearching = lit(w, "#sp_dir_short");
    await settle();
    const s = w.api.st(), after = w.api.pattern(), log = w.logs.find((l) => l[0] === "line_direction");
    pressedNote = note(w);
    check("15. PRESSED, IT SEARCHES AND TURNS THE LINES: the pattern's third point is put at the same spacing along the "
          + "direction found (within 2 degrees of the rectangle's 037), a spacing that was the default is still the "
          + "default, the punch on the card is dropped and - his own press - Punch Out is pressed again at the new "
          + "direction, the choice is kept for next time, and the search is recorded",
          () => before.count === 17 && lineAngle(after.direction, 37) <= 2 && near(after.spacing, 50, 1e-3)
                && near(GD.distTo(s.pat.A, s.pat.C), 50, 1e-3) && s.pat.spAuto === true && s.pat.dirManual === false
                && s.patClip === null && w.punches === 1 && w.strips === 1 && lineAngle(w.punchedAt, 37) <= 2
                && w.stored.asv_survey_dir_shortest_v1 === true && litSearching === "on" && /searching the line directions/.test(searching)
                && lit(w, "#sp_dir_short") === "on" && lit(w, "#sp_dir_manual") === "off" && lit(w, "#sp_sp_auto") === "on"
                && log && log[1].why === "pressed" && near(log[1].deg, after.direction, 1e-3) && log[1].was_deg === 0 && log[1].chart === true
                && log[1].searched === 360 && log[1].runs === 6 && w.yields > 5 && w.fetches.length === 0 && w.inks === 1
                && w.builds.length === 1 && w.builds[0].waterM === 0.25 && w.builds[0].dr.min === 2,
          () => JSON.stringify({ dir: after.direction, log: log && log[1], punches: w.punches }));
  }
  // 16. the words, held by one exact list
  {
    const w = pageWorld({ boundary: areaLL(RECT37), pat: seeded(RECT37, 50), nogo: covering() });
    w.api.setShortest(true); await settle();
    const found = note(w);
    w.api.setShortest(true); await settle();            // again, from the direction found: nothing turns
    const kept = note(w);
    w.lead = [5, 0]; w.api.draw();
    const changed = note(w), changedColor = w.els["#sp_dirnote"].style.color;
    const none = pageWorld({ boundary: areaLL(RECT37), pat: seeded(RECT37, 50), nogo: covering(), minLine: 5000, shortestOn: true });
    await none.api.ask("moved"); await settle();
    // A TILE ON THE CARD (the operator, 2026-12-23: "The survey lines and the tile boundaries are NOT parallel"): the
    // same area and pattern as `found` above, which the search turns from 0 to 39 degrees
    const tileW = pageWorld({ boundary: areaLL(RECT37), pat: seeded(RECT37, 50), nogo: covering(), shortestOn: true, tileDir: { dir: 0, lat: 43 } });
    const tileWas = tileW.api.pattern().direction;
    await tileW.api.ask("file"); await settle();
    tileW.api.setShortest(true); await settle();        // ... and his own press of Shortest
    tileW.api.draw();
    const tileNote = note(tileW);
    tileW.api.st().pat.dirManual = true; tileW.api.draw();    // a Direction he typed on the tile: his, and the note says no more
    const typedNote = note(tileW);
    const freeW = pageWorld({ boundary: areaLL(RECT37), pat: seeded(RECT37, 50), nogo: covering(), shortestOn: true });
    await freeW.api.ask("file"); await settle();
    check("16t. A TILE'S LINES ARE NOT TURNED BY THE SEARCH: with a tile on the card, a load's ask and a press of Shortest "
          + "search nothing and leave the direction as it was laid, Shortest is unlit and cannot be pressed, and the note "
          + "says whose direction it is, until he sets a direction himself - where the same area that is no tile is turned",
          () => tileW.api.refusal() === "A tile's lines keep the direction its edges were cut at: Shortest does not turn them."
                && tileW.api.pattern().direction === tileWas && tileW.yields === 0 && !tileW.logs.length && !tileW.api.isShortest()
                && tileW.els["#sp_dir_short"].disabled === true && tileW.els["#sp_dir_short"].on === false
                && tileNote === "The tiling's direction: a tile's lines run along its edges, and Shortest does not turn them."
                && typedNote === ""
                && freeW.api.refusal() === null && Math.abs(freeW.api.pattern().direction - tileWas) > 10 && freeW.logs.length === 1,
          () => JSON.stringify({ refusal: tileW.api.refusal(), was: tileWas, now: tileW.api.pattern().direction, yields: tileW.yields,
                                 logs: tileW.logs.length, is: tileW.api.isShortest(), btn: [tileW.els["#sp_dir_short"].disabled, tileW.els["#sp_dir_short"].on], fy: freeW.yields,
                                 note: tileNote, typedNote, free: freeW.api.pattern().direction }));
    const refusals = [pageWorld({ bounded: false, pat: seeded(SQUARE, 40) }).api.refusal(),
                      pageWorld({ patOnly: [1, 2], pat: seeded(SQUARE, 40) }).api.refusal(),
                      pageWorld({ pat: seeded(SQUARE, 40) }).api.refusal()];
    const want = {
      found: "Shortest path: 39°, about 6.10 km of lines, turns and hops, covering 92% of the area's clear water. "
           + "At 0° it was about 7.25 km, covering 87%. Estimated ahead of Punch Out, which makes the plan.",
      kept: "Shortest path: 39°, about 6.10 km of lines, turns and hops, covering 92% of the area's clear water. "
          + "No other direction is shorter by more than 0.5%. Estimated ahead of Punch Out, which makes the plan.",
      changed: "Shortest path: 39°, about 6.10 km of lines, turns and hops, covering 92% of the area's clear water. "
             + "No other direction is shorter by more than 0.5%. Estimated ahead of Punch Out, which makes the plan. "
             + "A setting has changed since: press Shortest to search again.",
      none: "Shortest path: no direction makes a run in this area at this spacing. The direction is left as it is.",
      refusals: ["Shortest searches a bounded area's lines: a three-click box changes shape with its direction.",
                 "A Plan B flies its first plan's lines: their direction is not searched.", null],
    };
    const got = { found, kept, changed, none: note(none), refusals };
    check("16. WHAT THE CARD SAYS, word for word: the direction found with its path and its coverage and what it "
          + "replaced; that nothing is shorter when nothing is; that a setting has changed since (in amber); that no "
          + "direction makes a run; and why a box or a Plan B is not searched",
          () => JSON.stringify(got) === JSON.stringify(want) && changedColor === "var(--warn)"
                && none.els["#sp_dirnote"].style.color === "var(--warn)",
          () => JSON.stringify(got) === JSON.stringify(want) ? "" : JSON.stringify(got));
  }
  // 17. a direction set by hand is left alone; the next pattern follows the switch again
  {
    const w = pageWorld({ boundary: areaLL(RECT37), pat: seeded(RECT37, 50), nogo: covering(), shortestOn: true });
    w.els["#sp_dir"].value = "120"; w.api.typedDir(); await settle();
    const typed = w.api.pattern().direction, manual = w.api.st().pat.dirManual, litTyped = [lit(w, "#sp_dir_short"), lit(w, "#sp_dir_manual")];
    await w.api.ask("moved"); await settle();
    const left = w.api.pattern().direction, builds = w.builds.length;
    w.api.set({ pat: seeded(RECT37, 50) });             // the next pattern drawn: no mark on it
    await w.api.ask("area"); await settle();
    const next = w.api.pattern().direction;
    const drag = /if\(h === "C" && moved\) pat\.dirManual = true;/.test(H);
    const edit = /C: P\.C \? \{lat: P\.C\.lat, lon: P\.C\.lon\} : null, align: \(P\.align \| 0\),[\s\S]{0,200}?dirManual: true\};/.test(grab("editSurvey"));
    check("17. A DIRECTION THE OPERATOR SET IS HIS: typing Direction marks the pattern, shows Manual, and the next ask "
          + "searches nothing and leaves his 120; the switch itself still stands at Shortest, so the next pattern drawn "
          + "is searched again. Moving the third point by hand marks it the same way, and a survey loaded back for "
          + "editing comes back marked",
          () => near(typed, 120, 1e-3) && manual === true && litTyped[0] === "off" && litTyped[1] === "on" && near(left, 120, 1e-3)
                && builds === 0 && w.api.st().dirShortestOn === true && lineAngle(next, 37) <= 2 && drag && edit,
          () => JSON.stringify({ typed, left, builds, next, drag, edit }));
  }
  // 18. only a bounded area; not a Plan B
  {
    const box = pageWorld({ bounded: false, boundary: areaLL(RECT37), pat: seeded(RECT37, 50), nogo: covering(), shortestOn: true });
    await box.api.ask("moved"); await settle(); box.api.draw();
    const planB = pageWorld({ patOnly: [0, 2], boundary: areaLL(RECT37), pat: seeded(RECT37, 50), nogo: covering(), shortestOn: true });
    await planB.api.ask("moved"); await settle(); planB.api.draw();
    check("18. ONLY A BOUNDED AREA IS SEARCHED, AND NEVER A PLAN B: in Pattern, and for a Plan B, nothing is built and the "
          + "direction stays; the Shortest button is disabled and Manual is the one lit",
          () => box.builds.length === 0 && near(box.api.pattern().direction, 0, 1e-6) && lit(box, "#sp_dir_short") === "off/disabled"
                && lit(box, "#sp_dir_manual") === "on" && planB.builds.length === 0 && lit(planB, "#sp_dir_short") === "off/disabled"
                && box.api.isShortest() === false && planB.api.isShortest() === false,
          () => JSON.stringify({ box: [box.builds.length, lit(box, "#sp_dir_short")], planB: [planB.builds.length, lit(planB, "#sp_dir_short")] }));
  }
  // 19. Manual pressed while it searches
  {
    const w = pageWorld({ boundary: areaLL(RECT37), pat: seeded(RECT37, 50), nogo: covering(), tick: 30 });
    w.onYield = (n) => { if (n === 3) w.api.setShortest(false); };
    w.api.setShortest(true); await settle();
    const t = pageWorld({ boundary: areaLL(RECT37), pat: seeded(RECT37, 50), nogo: covering(), tick: 30 });
    t.onYield = (n) => { if (n === 3) { t.els["#sp_dir"].value = "120"; t.api.typedDir(); } };
    t.api.setShortest(true); await settle();
    check("19. MANUAL PRESSED WHILE IT SEARCHES ENDS THE SEARCH: the lines are not turned, nothing is recorded, the note "
          + "is cleared, the choice kept for next time is Manual. A DIRECTION TYPED WHILE IT SEARCHES ends it too: the "
          + "typed 120 stands and nothing is recorded, with the switch itself left at Shortest",
          () => w.yields === 3 && near(w.api.pattern().direction, 0, 1e-6) && w.logs.length === 0 && note(w) === ""
                && w.stored.asv_survey_dir_shortest_v1 === false && lit(w, "#sp_dir_manual") === "on" && w.punches === 0
                && t.yields === 3 && near(t.api.pattern().direction, 120, 1e-3) && t.logs.length === 0
                && t.stored.asv_survey_dir_shortest_v1 === true && lit(t, "#sp_dir_manual") === "on",
          () => JSON.stringify({ yields: w.yields, dir: w.api.pattern().direction, logs: w.logs.length,
                                 typed: [t.yields, t.api.pattern().direction, t.logs.length] }));
  }
  // 19b. a search overtaken, and a search whose pattern has gone
  {
    const two = pageWorld({ boundary: areaLL(RECT37), pat: seeded(RECT37, 50), nogo: covering(), shortestOn: true, tick: 30 });
    let asked = false;
    two.onYield = (n) => { if (n === 3 && !asked) { asked = true; two.api.ask("moved"); } };
    two.api.ask("area"); await settle();
    const twoLogs = two.logs.filter((l) => l[0] === "line_direction");
    const gone = pageWorld({ boundary: areaLL(RECT37), pat: seeded(RECT37, 50), nogo: covering(), shortestOn: true, tick: 30 });
    const fresh = seeded(RECT37, 25);
    gone.onYield = (n) => { if (n === 3) gone.api.set({ pat: fresh }); };
    gone.api.ask("area"); await settle();
    check("19b. ONE SEARCH ANSWERS: asked again while it searches, the older search ends and the newer one alone turns "
          + "the lines and is recorded (once, for the second ask); and a search whose pattern was discarded while it ran "
          + "- another drawn in its place - turns nothing of the new pattern and records nothing",
          () => twoLogs.length === 1 && twoLogs[0][1].why === "moved" && lineAngle(two.api.pattern().direction, 37) <= 2
                && gone.logs.length === 0 && near(gone.api.pattern().direction, 0, 1e-6) && near(gone.api.pattern().spacing, 25, 1e-3)
                && gone.api.st().pat === fresh,
          () => JSON.stringify({ two: twoLogs.map((l) => l[1].why), gone: [gone.logs.length, gone.api.pattern().direction, gone.api.pattern().spacing] }));
  }
  // 20. the chart
  {
    const padded = (w) => { const m = /bbox=([-\d.]+),([-\d.]+),([-\d.]+),([-\d.]+)&min_depth=([\d.]+)/.exec(w.fetches[0] || ""); return m && m.slice(1).map(Number); };
    // a shoal over the east half of the square: with it in the chart the search's water is the west half
    const shoalModel = (frame) => { const ring = [[200, -50], [450, -50], [450, 450], [200, 450]].map(([e, n]) => frame.toEN(ll(e, n)));
      return { polys: [{ ring, bb: { x0: Math.min(...ring.map((p) => p.e)), x1: Math.max(...ring.map((p) => p.e)),
                                      y0: Math.min(...ring.map((p) => p.n)), y1: Math.max(...ring.map((p) => p.n)) } }], lines: [], points: [], marks: [] }; };
    const own = pageWorld({ boundary: areaLL(SQUARE), pat: seeded(SQUARE, 40), shortestOn: true, model: shoalModel, dr: { min: 3.5, max: 0 }, lead: [30, 10] });
    own.api.ask("area"); await settle();
    const box = padded(own), b = areaLL(SQUARE);
    const padLat = (120 + 30) / GD.M_PER_DEG_LAT;
    own.reply(0, { features: [{ role: "depth_area" }, { role: "land" }] }); await settle();
    const ownLog = own.logs.find((l) => l[0] === "line_direction");
    const open = pageWorld({ boundary: areaLL(SQUARE), pat: seeded(SQUARE, 40), shortestOn: true, nogo: covering() });
    await open.api.ask("area"); await settle();
    const openLog = open.logs.find((l) => l[0] === "line_direction");
    const failed = pageWorld({ boundary: areaLL(SQUARE), pat: seeded(SQUARE, 40), shortestOn: true });
    failed.api.ask("area"); await settle(); failed.reply(0, {}, 503); await settle();
    const failedLog = failed.logs.find((l) => l[0] === "line_direction");
    const empty = pageWorld({ boundary: areaLL(SQUARE), pat: seeded(SQUARE, 40), shortestOn: true });
    empty.api.ask("area"); await settle(); empty.reply(0, { features: [] }); await settle();
    check("20. THE CHART IS THE MODEL'S WHERE IT COVERS THE WATER, ELSE AN EXTRACT READ FOR THIS ALONE: with no model "
          + "over the area it asks the console for the area's box and 120 m more each way with the longer lead (150 m), "
          + "at the punch's own depth floor, and builds its keep-outs at the punch's water level; a shoal over half the "
          + "square halves the path it finds; with a model covering the water it fetches nothing; a read that fails, or "
          + "brings nothing, is said in amber and the outline alone is searched",
          () => box && near(box[1], Math.min(...b.map((p) => p.lat)) - padLat, 2e-5) && near(box[3], Math.max(...b.map((p) => p.lat)) + padLat, 2e-5)
                && box[0] < Math.min(...b.map((p) => p.lon)) - padLat && box[4] === 3.5 && own.builds.length === 1
                && own.builds[0].n === 2 && own.builds[0].dr.min === 3.5 && own.builds[0].waterM === 0.25 && ownLog && ownLog[1].chart === true
                && open.fetches.length === 0 && openLog && ownLog[1].path_m < openLog[1].path_m * 0.6
                && failedLog && failedLog[1].chart === false && failedLog[1].chart_why === "the console answered 503"
                && note(failed).endsWith("THE CHART WAS NOT READ (the console answered 503): searched in the area's outline alone.")
                && failed.els["#sp_dirnote"].style.color === "var(--warn)" && failed.builds.length === 0
                && note(empty).endsWith("No chart features came back for the area: searched in its outline alone.")
                && Math.abs(failedLog[1].path_m - openLog[1].path_m) < 5,
          () => JSON.stringify({ box, builds: own.builds, own: ownLog && ownLog[1].path_m, open: openLog && openLog[1].path_m,
                                 failed: failedLog && [failedLog[1].chart, failedLog[1].chart_why] }));
  }
  // 21. the punch is pressed again only for his own press with a punch on the card
  {
    const auto = pageWorld({ boundary: areaLL(RECT37), pat: seeded(RECT37, 50), nogo: covering(), shortestOn: true, patClip: [[1]] });
    await auto.api.ask("moved"); await settle();
    const bare = pageWorld({ boundary: areaLL(RECT37), pat: seeded(RECT37, 50), nogo: covering() });
    bare.api.setShortest(true); await settle();
    const same = pageWorld({ boundary: areaLL(RECT37), pat: seeded(RECT37, 50, { C: GD.atDA(seeded(RECT37, 50).A, 50, 39 + 90) }),
                             nogo: covering(), patClip: [[1]] });
    same.api.setShortest(true); await settle();
    check("21. PUNCH OUT IS PRESSED AGAIN ONLY FOR HIS OWN PRESS, WITH A PUNCH ON THE CARD, WHEN THE LINES TURNED: a "
          + "search the page asked for itself turns the lines and presses nothing; his press with no punch on the card "
          + "presses nothing; and his press on lines already at the direction found leaves the punch on the card as it is",
          () => lineAngle(auto.api.pattern().direction, 37) <= 2 && auto.punches === 0 && auto.api.st().patClip === null
                && lineAngle(bare.api.pattern().direction, 37) <= 2 && bare.punches === 0
                && same.punches === 0 && same.api.st().patClip !== null && near(same.api.pattern().direction, 39, 1e-3),
          () => JSON.stringify({ auto: [auto.api.pattern().direction, auto.punches], bare: bare.punches, same: [same.punches, same.api.pattern().direction] }));
  }
  // 22. the spacing's switch
  {
    const w = pageWorld({ boundary: areaLL(RECT37), pat: seeded(RECT37, 50), nogo: covering(), shortestOn: true, patClip: [[1]] });
    let aborted = 0; w.api.set({ depthSpAbort: { abort: () => { aborted++; } } });
    const seq0 = w.api.st().depthSpSeq;
    w.api.setAuto(false);
    const kept1 = w.api.st().patClip !== null;          // the press itself drops no punch (the search it asks for may)
    await settle();
    const s1 = w.api.st(), manual = [lit(w, "#sp_sp_auto"), lit(w, "#sp_sp_manual")], his = s1.pat.spAuto === false;
    const dirAfterManual = w.api.pattern().direction, sp1 = w.api.pattern().spacing;
    w.api.setAuto(false); await settle();               // already his: nothing more
    const builds1 = w.builds.length;
    w.api.set({ patClip: [[1]] });                      // a punch made at his spacing
    w.api.setAuto(true);
    const dropped = w.api.st().patClip === null;        // the press itself drops it: other lines are coming
    await settle();
    const s2 = w.api.st(), auto = [lit(w, "#sp_sp_auto"), lit(w, "#sp_sp_manual")];
    w.api.setAuto(true); await settle();                // already the default: read again
    const none = pageWorld({ pat: { A: null, B: null, C: null, align: 0 } });
    none.api.setAuto(false); none.api.setAuto(true); none.api.draw();
    check("22. THE SPACING'S AUTO OR MANUAL: Manual makes the spacing that stands the operator's - the same 50 m, the "
          + "default's read under way ended, the punch on the card kept - and the direction is searched at it; Auto goes "
          + "back to the default, drops the punch and asks for the default's depth again, and pressed again reads it "
          + "again; with no pattern both buttons are disabled, Auto lit, and nothing is asked",
          () => his && near(sp1, 50, 1e-3) && aborted === 1 && s1.depthSpSeq === seq0 + 1 && kept1
                && manual[0] === "off" && manual[1] === "on" && lineAngle(dirAfterManual, 37) <= 2 && builds1 === 1
                && s2.pat.spAuto === true && dropped && auto[0] === "on" && auto[1] === "off"
                && JSON.stringify(w.depthAsks) === JSON.stringify(["auto", "auto"])
                && none.depthAsks.length === 0 && lit(none, "#sp_sp_auto") === "on/disabled" && lit(none, "#sp_sp_manual") === "off/disabled",
          () => JSON.stringify({ sp1, aborted, manual, auto, asks: w.depthAsks, builds1, dir: dirAfterManual }));
  }
  // 23. a typed spacing is searched at; a box with no third point
  {
    const w = pageWorld({ boundary: areaLL(RECT37), pat: seeded(RECT37, 50), nogo: covering(), shortestOn: true });
    w.els["#sp_spacing"].value = "25"; w.api.typedSpacing(); await settle();
    const log = w.logs.find((l) => l[0] === "line_direction"), p = w.api.pattern();
    const noC = pageWorld({ boundary: areaLL(RECT37), pat: seeded(RECT37, 50, { C: null, defSp: 50, spAuto: undefined }), nogo: covering(), shortestOn: true });
    await noC.api.ask("bounded"); await settle();
    const q = noC.api.pattern(), sq = noC.api.st();
    check("23. A TYPED SPACING IS THE OPERATOR'S AND THE DIRECTION IS SEARCHED AT IT: 25 m typed, the search runs at "
          + "25 m and the lines are turned at 25 m. A pattern with no third point (a box's two clicks, switched to "
          + "Bounded) is given one at its default spacing along the direction found, and the spacing stays the default",
          () => log && near(log[1].spacing, 25, 1e-6) && log[1].why === "spacing" && near(p.spacing, 25, 1e-3) && lineAngle(p.direction, 37) <= 2
                && w.api.st().pat.spAuto === false
                && sq.pat.C && near(q.spacing, 50, 1e-3) && lineAngle(q.direction, 37) <= 2 && sq.pat.spAuto === true,
          () => JSON.stringify({ log: log && [log[1].spacing, log[1].why], p: [p.spacing, p.direction], q: [q.spacing, q.direction] }));
  }
  // 24. the lines searched are the page's own, cut to the area and its holes; the channel rule reaches the search
  {
    const hole = [[100, 100], [300, 100], [300, 300], [100, 300]].map(([e, n]) => ll(e, n));
    const holed = pageWorld({ boundary: areaLL(SQUARE), holes: [hole], pat: seeded(SQUARE, 40), nogo: covering(), shortestOn: true });
    await holed.api.ask("area"); await settle();
    const plain = pageWorld({ boundary: areaLL(SQUARE), pat: seeded(SQUARE, 40), nogo: covering(), shortestOn: true });
    await plain.api.ask("area"); await settle();
    const hl = holed.logs.find((l) => l[0] === "line_direction"), pl = plain.logs.find((l) => l[0] === "line_direction");
    // An area 200 m wide and 600 m long, north-south, at 10 m spacing: its best lines run north-south. A channel 150 m
    // wide is charted east-west across its middle. North-south lines cross it and lose a quarter of their coverage;
    // east-west lines either lie inside it or never enter it, and lose none.
    const TALL = [[0, 0], [200, 0], [200, 600], [0, 600]];
    const chan = [[-100, 225], [300, 225], [300, 375], [-100, 375]].map(([e, n]) => ll(e, n));
    const chanW = pageWorld({ boundary: areaLL(TALL), pat: seeded(TALL, 10), nogo: covering(), shortestOn: true, channels: [chan] });
    await chanW.api.ask("area"); await settle();
    const cl = chanW.logs.find((l) => l[0] === "line_direction");
    const off = pageWorld({ boundary: areaLL(TALL), pat: seeded(TALL, 10), shortestOn: true, channels: [chan],
                            nogo: Object.assign(covering(), { enf: { chan: false } }) });
    await off.api.ask("area"); await settle();
    const ol = off.logs.find((l) => l[0] === "line_direction");
    check("24. THE LINES SEARCHED ARE THE PAGE'S OWN, AND THE CHANNEL RULE REACHES THE SEARCH: a 200 m hole in a 400 m "
          + "square takes its water out of every direction's lines (a path over 300 m shorter than the whole square's); "
          + "across an area 200 m by 600 m whose lines run north-south, a channel charted east-west turns the lines "
          + "along the channel (within 3 degrees of 090), where no line crosses it and none of its water is lost; with Shipping "
          + "channels unchecked the channel is not read and the lines stay within 3 degrees of north-south",
          () => hl && pl && hl[1].path_m < pl[1].path_m - 300
                && cl && lineAngle(chanW.api.pattern().direction, 90) <= 3 && cl[1].was_deg === 0 && cl[1].cover > 0.9
                && ol && lineAngle(off.api.pattern().direction, 0) <= 3 && ol[1].cover > 0.9,
          () => JSON.stringify({ holed: hl && hl[1].path_m, plain: pl && pl[1].path_m, chan: cl && [chanW.api.pattern().direction, cl[1].cover],
                                 off: ol && [off.api.pattern().direction, ol[1].cover] }));
  }
  // 25. a default spacing raised to fit the line count is fitted again after the turn, and searched once more
  {
    // 1000 m by 300 m on 037 at a default of 1.2 m: north-south the area is 841 m across the lines, which is 701 lines
    const w = pageWorld({ boundary: areaLL(RECT37), pat: seeded(RECT37, 1.2), nogo: covering(), shortestOn: true });
    const raisedTo = Math.ceil(w.api.pattern().width / 600 * 10) / 10;
    w.api.set({ pat: seeded(RECT37, raisedTo), spFit: { from: 1.2, to: raisedTo } });
    await w.api.ask("area"); await settle();
    const logs = w.logs.filter((l) => l[0] === "line_direction"), p = w.api.pattern();
    check("25. A DEFAULT SPACING RAISED TO FIT 600 LINES IS FITTED TO THE TURNED LINES, AND THE SEARCH MADE ONCE MORE "
          + "AT IT: north-south the rectangle is 841 m across and its 1.2 m default was raised to 1.5 m; turned along its "
          + "long side it is 300 m across, the default fits, the spacing goes back to 1.2 m and the direction is "
          + "searched again there - twice in all, never a third time",
          () => raisedTo === 1.5 && logs.length === 2 && near(logs[0][1].spacing, 1.5, 1e-3) && near(logs[1][1].spacing, 1.2, 1e-3)
                && near(p.spacing, 1.2, 1e-3) && lineAngle(p.direction, 37) <= 2 && !p.capped && w.api.st().pat.spAuto === true,
          () => JSON.stringify({ raisedTo, logs: logs.map((l) => [+l[1].spacing.toFixed(2), l[1].deg]), sp: p.spacing }));
  }
  // 26. where the page asks, and the card
  {
    const ask = grab("depthSpacingAsk"), fileSp = grab("fileSpacingApply"), upd = grab("updatePatReadout");
    const cardRow = (id) => new RegExp('<button class="ctl small" id="' + id + '" title="[^"]+&#10;More: Operations manual 9\\.2 Adjusting the pattern">').test(H);
    check("26. WHERE THE SEARCH IS ASKED, AND THE CARD: wherever the pattern's water is laid or moved (depthSpacingAsk) - "
          + "at once when the spacing is the operator's, and once the default's read has ended when it is not - and from "
          + "a file's own spacing; the card's readout draws the two switches; each of the four buttons is on the card "
          + "with its tip and its place in the manual, and is wired to its switch",
          () => /if\(!spacingIsDefault\(\)\)\{ dirShortestAsk\(why\); return; \}/.test(ask)
                && /if\(!ring\)\{ depthSp = null; renderDepthSpacing\(\); dirShortestAsk\(why\); return; \}/.test(ask)
                && /applied: depthSp\.applied, fail, unread\}\);\n  dirShortestAsk\(why\);/.test(ask)
                && /dirShortestAsk\("file"\);/.test(fileSp) && /renderDirMode\(\);/.test(upd)
                && ["sp_sp_auto", "sp_sp_manual", "sp_dir_short", "sp_dir_manual"].every(cardRow)
                && /<div class="phint" id="sp_dirnote" style="display:none"><\/div>/.test(H)
                && /\$\("#sp_sp_auto"\)\.onclick = \(\) => setSpacingAuto\(true\);/.test(H)
                && /\$\("#sp_sp_manual"\)\.onclick = \(\) => setSpacingAuto\(false\);/.test(H)
                && /\$\("#sp_dir_short"\)\.onclick = \(\) => setDirShortest\(true\);/.test(H)
                && /\$\("#sp_dir_manual"\)\.onclick = \(\) => setDirShortest\(false\);/.test(H)
                && /let dirShortestOn = lsBool\(DIR_SHORTEST_KEY, false\);/.test(H),
          "");
  }

  __finished = true;
  console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)" : "\nall checks passed (" + ran + ")");
  process.exit(fails ? 1 : 0);
})();
