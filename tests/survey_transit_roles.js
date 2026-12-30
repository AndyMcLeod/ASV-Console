// tests/survey_transit_roles.js - a coverage line is not a transit, and the hop to the next
// coverage region is not a turn.
//
// Andy, 2026-09-05:
//
//   "The lines within a survey (survey pattern) are not transit lines. They should be
//    defined as survey lines and accept survey speed inputs. Lines from home to the first
//    survey line waypoint and from the last survey waypoint to home or the next survey are
//    transit lines and accept transit speed inputs."
//
// Three of those four cases already held. MEASURED over a real two-region survey at Lewes -
// a live console, the real governor, the commanded key read back off /api/state:
//
//     approach home -> L1     high    (transit)   correct
//     LINE 1..5               survey              correct
//     reversals in-region     low     (turn)      correct
//     HOP region A -> B       low     (turn)      >>> 304.2 s of it, and WRONG
//     RTH -> home             high    (transit)   correct
//
// 618 m flown at the TURN speed, 4.0 kn, on a leg he names outright as a transit. At the
// transit speed the same hop is 84.9 s: 219 seconds of survey endurance spent going
// nowhere, per hop, on every multi-region plan this console has ever run.
//
// ⚠⚠ AND tests/speed_modes.js CHECK 2b ALREADY CLAIMED THIS, BY NAME: "anywhere else -
// approach, REGION HOP, Go-To, RTH - it is TRANSIT". It passed throughout, because it set
// `runLineIdx = -1, curTurn = -1` by hand and asked currentActivity() what that meant.
// currentActivity() answered correctly. The fault was that accumLineTime COULD NOT PRODUCE
// THAT STATE: `curTurn` was cleared only when a line was ENTERED, so the first frame near a
// line end opened a turn that then survived the whole hop. The classifier was never wrong;
// the state handed to it was. A check that hand-builds its subject's input can only test
// half a mechanism, and this suite is the other half - it drives the REAL accumLineTime,
// tick by tick, along a real two-region plan, and reads the role out of the real
// currentActivity() at every step.
//
//   node tests/survey_transit_roles.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//
// THE RULE, and it is decided from the PLAN rather than from where the boat happens to be:
// a gap between consecutive lines is a REVERSAL when it is within four times the plan's own
// median end-to-start gap, and a TRANSIT otherwise. Four times, so that a gap where a line
// was struck or dropped - two or three times the spacing - is still flown as the reversal it
// is, while a hop to another region, which is many times it, is not.
//
//   ⚠ NOT turnZoneM()'s scale, which measures a-to-a. Consecutive lines of a boustrophedon
//   alternate direction, so their `a` ends are at OPPOSITE ends of the pattern and that
//   number is ~the LINE LENGTH. Fine for "am I maneuvering near a line end", which is all
//   turnZoneM is asked; useless for "is this gap a reversal". Check 8 pins the difference.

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
const HTML = process.env.ASV_HTML || path.join(__dirname, "..", "static", "asv.html");
const H = fs.readFileSync(HTML, "utf8");
// llEN and fmtDist join the list for check 15: linePhase measures the boat's along-track
// position with the real geodesy, and the lead-in detail quotes the distance still to run.
// worldPx and distPtSegPx join it for check 19: the tip's hit test is in chart pixels, and it is the page's own.
const { toEN, llEN, distTo, azTo, alignDeg, M_PER_DEG_LAT, worldPx, distPtSegPx } = require("../static/js/geodesy.js");
// The page's own formatters (check 19 reads the tip's whole sentence): under a kilometer fmtDist is whole meters, as
// the stand-in this suite had was, so the lead-in detail of check 15 reads as it did.
const { fmtDist, fmtETA, fmtDur } = require("../static/js/units.js");

let fails = 0, ran = 0;
function check(name, cond, detail) {
  ran++;
  let ok, note;
  try { ok = !!cond(); note = typeof detail === "function" ? detail() : detail; }
  catch (e) { ok = false; note = "THREW: " + e.message; }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (note ? "   [" + note + "]" : ""));
  if (!ok) fails++;
}
function grab(name) {
  const start = H.indexOf("function " + name + "(");
  if (start < 0) throw new Error("anchor gone: function " + name + " (renamed?)");
  let k = H.indexOf("{", start), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(start, k + 1);
}
function grabDecl(name) {
  for (const kw of ["const ", "let "]) {
    const i = H.indexOf(kw + name + " =");
    if (i >= 0) return H.slice(i, H.indexOf(";", i) + 1);
  }
  throw new Error("anchor gone: declaration " + name);
}

// --- the page's world, as accumLineTime reads it ---------------------------- //
// EVERYTHING under test is the page's own source. The geodesy comes from the module the
// page imports, not from a restatement here: a suite that recomputes its subject's
// distances is a reference reading the subject's numbers back to it.
const V = { SPEED_KN: { low: 4.0, survey: 7.0, high: 14.0 } };
var mission, runRoute = null, asv = null, S = null;
var runLineIdx = -1, turnSeg = [], curTurn = -1, lastRunLine = -1;
var lineSwing = -1;   // the line she is swinging onto (2026-09-25) - written by accumLineTime, read by currentActivity
var lineActual = [], lineClock = null, lineStatsKey = null;
var clearance = { slowed: false }, commandedSpeedSent = [];
function cmd(p, b) { commandedSpeedSent.push(b && b.speed); }
// The chart, as the tip reads it (check 19): zoom 16 with its origin at the world's own, so a pointer's place is the
// page's own projection of a point (worldPx); nothing is being dragged; and the tip's element is the one thing written.
var zoom = 16, dragging = false, patDrag = null, boundDrag = null, searchDrag = false, roseDrag = false;
var tipEl = { style: {}, textContent: "" };
var mapEl = { getBoundingClientRect: () => ({ left: 0, top: 0 }) };
function $(sel) { if (sel !== "#lineTip") throw new Error("test setup: no element " + sel); return tipEl; }
function originPx() { return { x: 0, y: 0 }; }
globalThis.window = globalThis;
globalThis.performance = globalThis.performance || { now: () => Date.now() };

eval([
  grabDecl("LINE_MATCH_M"), grabDecl("_legLine"), grabDecl("SPEED_ROLES"),
  grab("lineSetKey"), grab("syncLineStats"), grab("turnZoneM"), grab("nearestEndpointM"),
  // the DRAWN-LINE numbering "line N of M" now goes through (review #18) - the page's own, not a stub
  grabDecl("LINE_PART_OFFSET_M"), grabDecl("_drawnLines"), grab("linePartContinues"), grab("drawnLines"),
  grab("lineNo"), grab("lineCount"), grab("linePartTxt"),
  grab("reversalScaleM"), grab("isReversalGap"),
  // a long leg between two lines is a transit (2026-12-22): the rule, its constant, and the per-leg table that must agree
  grabDecl("LONG_CONNECTOR_M"), grab("turnLegLong"), grab("legIsLine"), grab("routeSpeedKeys"),
  "function __longM(){ return LONG_CONNECTOR_M; }",
  grab("indexedRoute"), grab("currentLegLine"), grab("lineOfLeg"), grab("onLineM"), grab("accumLineTime"),
  // linePhase splits a committed line into lead-in / coverage / lead-out; currentActivity
  // asks it before reporting coverage. The fixtures here carry no lead, so every line is
  // all coverage and the answer is the one it always was — which is the point: adding the
  // feature must not move a single role on a plan that does not use it.
  grab("alongLineM"), grab("linePhase"),
// R8: currentActivity() returns role "depart" while a launch grant stands, so the symbol
// must exist in this world too. Null here - no berth is latched - so the classifier answers
// exactly as it always did, which is what makes these checks evidence that the OPEN regime
// is unchanged (DEPARTURE_PARADIGM.md R8; tests/berth_grant.js is where a grant stands).
  "let grant = null;",
  "let startSwing = null;",   // the swing onto her first leg from rest (2026-12-13): currentActivity reads its latch - none in this world
  grab("currentActivity"), grab("speedRole"), grab("roleSpeed"), grab("roleSpeedMS"),
  grab("committedRoleLengths"),
  // the tip on the line or the transit she is on (check 19): the page's own, with its hit tests and its kept answer
  grab("cardRoute"), grabDecl("_transitEnd"), grab("transitStretch"), grab("transitRemainM"), grab("transitAtPx"),
  grab("tipSpan"), grab("transitTipText"), grab("lineEndEta"), grab("surveyLineAtPx"), grab("updateLineTip"),
  // A `const` declared inside a direct eval stays in the EVAL's scope; only the function
  // declarations bind out here. This is how check 15e reads the page's OWN tolerance
  // instead of restating 5 in this file, where it could drift from what ships.
  "function __matchM(){ return LINE_MATCH_M; }",
  "function __zone(){ return turnZoneM(); }",
  "function __scale(){ return reversalScaleM(); }",
].join("\n"));

// --- a real two-region plan, in meters off a local origin -------------------- //
const LAT0 = 38.8000, LON0 = -75.1300;
const MLON = M_PER_DEG_LAT * Math.cos(LAT0 * Math.PI / 180);
const P = (dn, de) => ({ lat: LAT0 + dn / M_PER_DEG_LAT, lon: LON0 + de / MLON });
// 150 m lines, 60 m spacing, three in region A and two in region B 600 m north.
const LINES = [
  [P(0, 0),    P(0, 150)],
  [P(60, 150), P(60, 0)],
  [P(120, 0),  P(120, 150)],
  [P(720, 0),  P(720, 150)],
  [P(780, 150),P(780, 0)],
];
function plan(over) {
  mission = {
    lines: LINES.map(([a, b]) => ({ a, b })),
    waypoints: LINES.flatMap(([a, b]) => [a, b]),
    arrival_radius_m: 8, speed: "survey",
    speeds: { transit: "high", turn: "low", survey: "survey" },
    ...(over || {}),
  };
  runRoute = null; window._wpIndex = 0;
  runLineIdx = -1; turnSeg = []; curTurn = -1; lastRunLine = -1;
  lineActual = []; lineClock = null; lineStatsKey = null;
  S = { run: "running", armed: true, estop: false, behavior: "survey",
        status: { holding: false, sog_kn: 6, cog_deg: 0 } };
}

// Fly the boat to a point and tick the REAL accumLineTime, then read the REAL role.
// `wp` is the waypoint index the vessel reports - the same input currentLegLine() gets.
function tick(dn, de, cogDeg, wp) {
  asv = { ...P(dn, de), hdg: cogDeg };
  S.status.cog_deg = cogDeg; S.status.sog_kn = 6;
  window._wpIndex = wp;
  lineClock = performance.now() / 1000 - 0.25;      // a quarter-second frame, like the sim
  accumLineTime();
  return speedRole();
}
// Walk a straight path and report every role seen along it, in order.
function fly(from, to, wp, steps) {
  const seen = [];
  const cog = (Math.atan2(to[1] - from[1], to[0] - from[0]) * 180 / Math.PI + 360) % 360;
  for (let i = 0; i <= (steps || 12); i++) {
    const t = i / (steps || 12);
    const r = tick(from[0] + t * (to[0] - from[0]), from[1] + t * (to[1] - from[1]), cog, wp);
    if (!seen.length || seen[seen.length - 1] !== r) seen.push(r);
  }
  return seen;
}

console.log("Survey lines are survey, the hop to the next region is a transit:");

// --- 1. the shape the fix rests on ----------------------------------------- //
plan();
check("1. the plan's reversal scale is the SPACING, not the line length",
      () => Math.abs(__scale() - 60) < 1,
      () => "reversal scale " + __scale().toFixed(1) + " m (lines are 150 m, spacing 60 m)");

check("2. a gap between neighbouring lines is a REVERSAL",
      () => isReversalGap(0) && isReversalGap(1) && isReversalGap(3),
      () => "gaps 0,1,3 = " + [0,1,3].map(k=>distTo(LINES[k][1], LINES[k+1][0]).toFixed(0)+" m").join(", "));

check("3. THE REPORT: the gap to the next coverage REGION is not",
      () => !isReversalGap(2),
      () => "gap 2 = " + distTo(LINES[2][1], LINES[3][0]).toFixed(0) + " m");

check("4. ... and the LAST line has no next line, so nothing after it is a reversal",
      () => !isReversalGap(4) && !isReversalGap(9),
      "the maneuver after the final line is the RTH, or a loiter");

// --- 5-7. the roles the boat actually gets, driving the REAL accumLineTime -- //
// Region A: line 1 (wp 1), reversal to line 2, line 2 (wp 3), reversal, line 3 (wp 5).
plan();
const onL1 = fly([0, 5], [0, 145], 1);
check("5. on a coverage line the role is SURVEY",
      () => onL1.length === 1 && onL1[0] === "survey",
      () => "roles seen along line 1: " + onL1.join(" -> "));

const rev12 = fly([5, 152], [55, 152], 2);       // the swing from line 1's end onto line 2
check("6. in a reversal between neighbouring lines it is TURN",
      () => rev12.every(r => r === "turn"),
      () => "roles seen in the reversal: " + rev12.join(" -> "));

fly([60, 145], [60, 5], 3);                       // run line 2 so lastRunLine is real
fly([65, 0], [115, 0], 4);                        // reversal onto line 3
const onL3 = fly([120, 5], [120, 145], 5);
check("6b. ... and the next line is SURVEY again, so the turn actually closed",
      () => onL3.length === 1 && onL3[0] === "survey",
      () => "roles seen along line 3: " + onL3.join(" -> "));

// The hop: line 3's end (120,150) to line 4's start (720,0), 613 m.
const hop = fly([130, 148], [710, 5], 6, 40);
check("7. THE REPORT: the hop to the next coverage region is TRANSIT the whole way",
      () => hop.length === 1 && hop[0] === "transit",
      () => "roles seen across the 618 m hop: " + hop.join(" -> "));

check("7b. ... and it is the TRANSIT SPEED that gets commanded, not the turn speed",
      () => roleSpeed(speedRole()) === "high" && V.SPEED_KN[roleSpeed(speedRole())] === 14.0,
      () => "commanded " + roleSpeed(speedRole()) + " = "
            + V.SPEED_KN[roleSpeed(speedRole())].toFixed(1) + " kn"
            + " (the fault flew it at " + V.SPEED_KN.low.toFixed(1) + ")");

const onL4 = fly([720, 5], [720, 145], 7);
check("7c. ... and region B's first line is SURVEY, so the hop did not eat it",
      () => onL4.length === 1 && onL4[0] === "survey",
      () => "roles seen along line 4: " + onL4.join(" -> "));

const rev45 = fly([725, 150], [775, 150], 8);
check("7d. ... and the reversal INSIDE region B is a turn like any other",
      () => rev45.every(r => r === "turn"),
      () => "roles seen: " + rev45.join(" -> "));

// --- 6c. the OTHER half: a turn that is never finished must not stick ------- //
// The gap test stops a region hop from ever OPENING a turn, so it alone left the sticky
// `curTurn` untested - the mutation that restores it SURVIVED the first cut of this suite.
// It is a real state: a reversal opens, and then the boat does not reach the next line
// because a routed detour, a commanded deviation or a set carries it wide. Without the
// close branch the role stays TURN for as long as that lasts, however far it goes.
{
  plan();
  fly([0, 5], [0, 145], 1);                       // run line 1, so lastRunLine is real
  const inRev = tick(5, 152, 0, 2);
  const wide  = fly([5, 152], [400, 600], 2, 20); // carried well clear of every endpoint
  check("6c. a reversal the boat never completes does not stay a TURN for ever",
        () => inRev === "turn" && wide[wide.length - 1] === "transit",
        () => "opened as " + inRev + ", then " + wide.join(" -> ") + " as it went wide");
}

// --- 6d. ON a line is not RUNNING it: the chart highlight ------------------- //
// Andy, 2026-09-07: "Do not highlight survey lines in the active survey pattern when merely
// crossing said line in a transit or turn or some such. Only highlight the line when actually
// running said line." The chart used to stroke whichever line was NEAREST, so crossing one in
// a reversal or on the hop to the next region lit it as though it were being surveyed. It
// strokes `runLineIdx` now - the same value the LINES table, the line-end hover tip and the
// per-line timings read - so this is the check that holds the highlight as well as the clock.
//
// The boat is put EXACTLY on line 2, aligned with it, and only the route leg is varied. That
// is the whole distinction: geometry says "on the line", the leg says whether it is being run.
{
  plan();
  fly([0, 5], [0, 145], 1);                       // run line 1 first, so a reversal is possible
  const L2mid = [60, 75];                         // dead center of line 2, which runs 150 -> 0 m east
  const onL2Leg  = (tick(L2mid[0], L2mid[1], 270, 3), runLineIdx);   // wp 3 IS line 2's own leg
  const crossing = (tick(L2mid[0], L2mid[1], 270, 6), runLineIdx);   // wp 6 is the region HOP
  check("6d. THE REPORT: sitting ON a line while running a different leg highlights nothing",
        () => onL2Leg === 1 && crossing === -1,
        () => "same position and heading, dead center of line 2 - on its own leg runLineIdx="
              + onL2Leg + ", merely crossing it runLineIdx=" + crossing
              + " (-1 = no line highlighted)");

  check("6e. ...and the chart stroke reads that value, with no nearest-line notion left",
        () => /act = \(i===runLineIdx\)/.test(H) && !/function updateActiveLine\(/.test(H),
        "one answer to 'which line is being run' - timings, table, tip and stroke all read it");
}

// --- 8. the two scales are not the same number ----------------------------- //
plan();
check("8. turnZoneM's scale is NOT the reversal scale, and must not be used as one",
      () => __zone() > 2 * __scale(),
      () => "turn zone " + __zone().toFixed(0) + " m vs reversal scale " + __scale().toFixed(0)
            + " m — a-to-a on a boustrophedon is the LINE LENGTH");

// --- 9. a struck line widens a gap without making it a transit ------------- //
{
  // ⚠ FIVE lines, not three. With three the gaps are [60, 120] and the median IS 120 - the
  // widened gap becomes its own yardstick, so the check passed at ANY multiplier and the
  // "1x instead of 4x" mutation survived it. Five lines with one struck leave the median at
  // the true spacing, which is what makes this a test of the multiplier.
  const L = [LINES[0], LINES[1], [P(180, 0), P(180, 150)],      // ← the line at 120 is struck
             [P(240, 150), P(240, 0)], [P(300, 0), P(300, 150)]];
  plan({ lines: L.map(([a,b])=>({a,b})), waypoints: L.flatMap(([a,b])=>[a,b]) });
  check("9. a gap where a line was struck is still a REVERSAL, not a transit",
        () => Math.abs(__scale() - 60) < 1 && isReversalGap(1),
        () => "gap " + distTo(L[1][1], L[2][0]).toFixed(0) + " m over a "
              + __scale().toFixed(0) + " m median - the card already names these "
              + '"reversal(s) swing across a gap where a line is missing"');
}

// --- 10-12. the estimate is billed by the same rule ------------------------ //
plan();
{
  const R = committedRoleLengths();
  check("10. the committed plan totals BY ROLE, not all at the survey speed",
        () => R && Math.abs(R.survey - 750) < 2,
        () => R ? "survey " + R.survey.toFixed(0) + " m, turn " + R.turn.toFixed(0)
                  + " m, transit " + R.transit.toFixed(0) + " m" : "null");

  check("11. ... the region hop lands in TRANSIT, where the boat will fly it",
        () => R && Math.abs(R.transit - 618) < 3 && R.transit > 0,
        () => R ? "transit " + R.transit.toFixed(0) + " m (the 618 m hop)" : "null");

  check("11b. ... and the three reversals in TURN",
        () => R && Math.abs(R.turn - 180) < 3,
        () => R ? "turn " + R.turn.toFixed(0) + " m (3 x 60 m)" : "null");

  check("11c. ... and the three totals account for the whole chain",
        () => { const wps = mission.waypoints; let all = 0;
                for (let i = 1; i < wps.length; i++) all += distTo(wps[i-1], wps[i]);
                return Math.abs((R.survey + R.turn + R.transit) - all) < 1; },
        () => "roles sum vs chain length");

  // The number the operator reads. Billed at one speed it was 1543/3.60 = 429 s.
  const sec = R.survey/roleSpeedMS("survey") + R.turn/roleSpeedMS("turn")
            + R.transit/roleSpeedMS("transit");
  check("12. ... so the estimate the operator reads changes, and toward the truth",
        () => sec < 400 && sec > 340,
        () => "by role " + sec.toFixed(0) + " s vs " + (1543/roleSpeedMS("survey")).toFixed(0)
              + " s billed wholly at the survey speed");
}

// --- 13. a plan this walk does not recognize falls back, it does not zero --- //
{
  plan({ waypoints: [P(0,0), P(0,150), P(999,999)] });     // not the shape commitPattern builds
  check("13. an unrecognized waypoint chain returns null, never a silent zero",
        () => committedRoleLengths() === null,
        "a zero would read as 'no survey' on the card; null makes the caller fall back");
  // BOTH refusals, because there are two and asserting one let a mutation change the other
  // and stay green - found by exactly that mutation.
  plan({ lines: [], waypoints: [] });
  const empty = committedRoleLengths();
  plan({ lines: mission.lines, waypoints: [P(0,0)] });
  check("13b. ... and so does a plan with no lines, or too few waypoints to have a leg",
        () => empty === null && committedRoleLengths() === null,
        () => "no lines -> " + JSON.stringify(empty) + ", one waypoint -> "
              + JSON.stringify(committedRoleLengths()));
}

// --- 14. the Lines card times its two TRANSIT rows at the transit speed ----- //
{
  // (?!label) skips the DEFINITION - it was counted as a third row, which is a check
  // reporting on its own subject's signature rather than on its call sites.
  const rows = (H.match(/transitRowHtml\((?!label)[^)]*\)/g) || []);
  check("14. both Lines-card transit rows are timed at the TRANSIT speed",
        () => rows.length === 2 && rows.every(r => /trSpd/.test(r)) &&
              /const trSpd\s*=\s*roleSpeedMS\("transit"\)/.test(H),
        () => rows.length + " row(s): " + rows.map(r=>r.slice(0,46)).join(" | ")
              + " — they are the two legs Andy names, and they used estSpd (survey)");
}

// --- 15. A LEAD-CARRYING LINE IS STILL A LINE, AND ITS SPEED NEVER CHANGES -- //
// The lead extension (tests/survey_lead.js) makes the RUN longer than the COVERAGE, and
// the two things that must survive it are exactly the two this suite is about:
//
//   * currentLegLine matches a leg on BOTH endpoints within LINE_MATCH_M. The committed
//     endpoints are the EXTENDED ones, and the waypoints pushed beside them are the same
//     points, so the match should be untouched — but "should be" is how the region hop got
//     flown at the turn speed for 304 s, so it is driven here rather than argued.
//   * the SPEED must not change at the coverage boundary. The whole purpose of a lead is
//     to arrive at the first usable ping already settled at the survey speed; a governor
//     that changed speed on entering the coverage would undo the feature at the exact
//     moment it is meant to be paying off.
{
  const LEAD_IN = 30, LEAD_OUT = 20;
  // The waypoints are COPIES of the endpoints, the way commitPattern writes them — not the
  // same objects. Sharing identity would make distTo exactly zero and leave check 15d
  // unable to feel any error at all, which is how it first passed against a mutated
  // LINE_MATCH_M of a ten-thousandth of a meter.
  const cp = p => ({ lat: p.lat, lon: p.lon });
  plan({
    lines: LINES.map(([a, b]) => ({ a: cp(a), b: cp(b), lead_in_m: LEAD_IN, lead_out_m: LEAD_OUT })),
    waypoints: LINES.flatMap(([a, b]) => [cp(a), cp(b)]),
  });
  // Fly line 1 end to end (150 m, wp index 1 = the leg a→b), reading the ACTIVITY.
  const phases = [], roles = [];
  for (let i = 0; i <= 30; i++) {
    const de = (150 * i) / 30;
    tick(0, de, 90, 1);
    const a = currentActivity();
    if (!phases.length || phases[phases.length - 1].act !== a.activity)
      phases.push({ act: a.activity, at: Math.round(de), surveying: a.surveying });
    if (!roles.length || roles[roles.length - 1] !== a.role) roles.push(a.role);
  }
  check("15. flying a lead-carrying line reports lead-in, then coverage, then lead-out",
        () => phases.length === 3 && phases[0].act === "lead-in"
              && phases[1].act === "surveying" && phases[2].act === "lead-out",
        () => phases.map(p => p.act + "@" + p.at + "m").join(" → ")
              + " on a 150 m run with a " + LEAD_IN + " m lead-in and a " + LEAD_OUT
              + " m lead-out — driven through accumLineTime and currentLegLine, not asserted");
  check("15b. ... and only the middle stretch is acquiring coverage",
        () => phases[0].surveying === false && phases[1].surveying === true
              && phases[2].surveying === false,
        () => phases.map(p => p.act + ":" + p.surveying).join(" ")
              + " — `surveying` is the flag that titles the readout \"acquiring coverage\"");
  check("15c. ... and the SPEED ROLE never changes across either boundary",
        () => roles.length === 1 && roles[0] === "survey",
        () => roles.length + " role(s) over the whole run: " + roles.join(" → ")
              + ". A change here would have the boat settling onto one speed and "
              + "surveying at another, which is the fault the lead exists to prevent");

  // ...and the line is still FOUND. A lead moves both committed endpoints outboard, and
  // currentLegLine matches on both of them.
  const found = LINES.map((_, k) => { window._wpIndex = 2 * k + 1; _legLine = { key: "", line: -1 };
                                      return currentLegLine(); });
  check("15d. every lead-carrying line is still matched by its own route leg",
        () => found.every((v, k) => v === k),
        () => "legs 1,3,5,7,9 → lines " + found.map(v => v + 1).join(", ")
              + " (all " + LINES.length + " found; -1 anywhere means the boat would fly "
              + "that line reported as an approach transit)");

  // ⚠ AND WHAT 15d IS ACTUALLY GUARDING AGAINST, shown rather than described. If a commit
  // wrote the COVERAGE ends as waypoints while the line kept its RUN ends — the obvious
  // way to get this wrong, since the coverage is what the operator drew — the endpoints
  // would be a lead apart and NOTHING would match. That is a whole survey flown and
  // reported as an approach transit, at the transit speed, with no error anywhere.
  const covWps = LINES.flatMap(([a, b]) => {
    const len = distTo(a, b);
    const at = (p, q, t) => ({ lat: p.lat + (q.lat - p.lat) * t, lon: p.lon + (q.lon - p.lon) * t });
    return [at(a, b, LEAD_IN / len), at(a, b, 1 - LEAD_OUT / len)];
  });
  const err = distTo(covWps[0], LINES[0][0]);
  mission.waypoints = covWps;
  const foundCov = LINES.map((_, k) => { window._wpIndex = 2 * k + 1; _legLine = { key: "", line: -1 };
                                         return currentLegLine(); });
  check("15e. ... and coverage ends written as waypoints would match NOTHING",
        () => foundCov.every(v => v === -1) && err > __matchM(),
        () => "coverage-end waypoints sit " + err.toFixed(0) + " m from the committed line "
              + "ends against a " + __matchM() + " m tolerance → lines "
              + foundCov.join(", ") + ". This is why the RUN ends are what is committed.");
  mission.waypoints = LINES.flatMap(([a, b]) => [cp(a), cp(b)]);

  // ⚠ A REMAINDER OF A LINE IS THAT LINE (2026-09-25). A resume - after a pause, a guard hold or the
  // AIS return - rejoins part-way down the line, so the running leg begins ON the line and ends at its
  // end. Neither endpoint pair matched, the leg read as a turn "between lines", and the rest of the
  // coverage was flown at the TURN speed (measured live: 300 m of a line at 4.0 kn after an AIS return).
  {
    const [a0, b0] = LINES[2];
    const at = (p, q, t) => ({ lat: p.lat + (q.lat - p.lat) * t, lon: p.lon + (q.lon - p.lon) * t });
    const rejoin = at(a0, b0, 0.4);                        // 60 m down a 150 m line
    const wps = LINES.flatMap(([a, b]) => [cp(a), cp(b)]);
    // ⚠ EACH CALL GETS A ROUTE OF ITS OWN LENGTH. currentLegLine memoizes on (index, route length,
    // line count) in a binding the eval owns, so three calls at index 5 over ten waypoints would read
    // the first one's answer back - which is how the two CONTROLS below first "matched".
    const pad = (n) => Array.from({ length: n }, () => wps[9]);
    mission.waypoints = [wps[0], wps[1], wps[2], wps[3], rejoin, cp(b0), ...wps.slice(6), ...pad(1)];
    window._wpIndex = 5; _legLine = { key: "", line: -1 };
    const found = currentLegLine();
    check("15f. a leg that begins part-way down a line and ends at its end - a RESUMED remainder - is that line",
          () => found === 2,
          () => "rejoin 60 m down line 3, leg 5 → line " + (found + 1)
              + " (-1 would fly the rest of the coverage as a turn, at the turn speed)");
    // the CONTROLS: beside the line is not on it (the lines here run east-west, so beside is NORTH),
    // and a turn's tangent vertex 8 m short of the RUN line's start - outside the 5 m endpoint match, and
    // outside the remainder rule's along-track window - is not a remainder either
    const Lr = mission.lines[2], lenR = distTo(Lr.a, Lr.b);
    const beside = { lat: rejoin.lat + 12 / M_PER_DEG_LAT, lon: rejoin.lon };
    mission.waypoints = [wps[0], wps[1], wps[2], wps[3], beside, cp(b0), ...wps.slice(6), ...pad(2)];
    _legLine = { key: "", line: -1 };
    const off = currentLegLine();
    mission.waypoints = [wps[0], wps[1], wps[2], wps[3], at(Lr.a, Lr.b, -8 / lenR), cp(b0), ...wps.slice(6), ...pad(3)];
    _legLine = { key: "", line: -1 };
    const tangent = currentLegLine();
    check("15g. ... and a leg that begins 12 m BESIDE the line, or 8 m short of its start (a turn's last vertex), is not",
          () => off === -1 && tangent === -1,
          () => "beside → " + off + ", 8 m short → " + tangent);
    mission.waypoints = LINES.flatMap(([a, b]) => [cp(a), cp(b)]);

    // ⚠ AND THE SWING ONTO IT IS A TURN. At the rejoin point she arrives heading the WRONG WAY (the run-in
    // came back down the line) and reverses onto it: her leg is the line by sequence, the hull is not
    // aligned, and until this those frames read "between coverage regions" - the governor commanded the
    // TRANSIT speed into a 180 (13.7 kn, measured live). Driven through the real accumLineTime.
    mission.waypoints = [wps[0], wps[1], wps[2], wps[3], rejoin, cp(b0), ...wps.slice(6), ...pad(4)];
    _legLine = { key: "", line: -1 }; lastRunLine = 2; curTurn = -1; turnSeg = [];
    const dn2 = Math.round((a0.lat - LAT0) * M_PER_DEG_LAT);   // the line's own northing (LINES[2] is the 120 m line)
    const az = azTo(a0, b0);
    const swing = tick(dn2, 60, (az + 90) % 360, 5);        // at the rejoin point, swinging round across the line
    const swingAct = currentActivity().detail;
    const onIt = tick(dn2, 62, az, 5);                       // two meters on, aligned
    check("15h. arriving at the rejoin point across the line, the swing onto it is a TURN (turn speed), and once aligned it is the line",
          () => swing === "turn" && /turning onto line 3/.test(swingAct) && onIt === "survey",
          () => "swinging: " + swing + " (" + swingAct + "); aligned: " + onIt
              + " - a 'transit' while swinging is the governor commanding the fastest speed into a reversal");
    mission.waypoints = LINES.flatMap(([a, b]) => [cp(a), cp(b)]);
  }
}

// --- 16-16d. TWO SURVEYS, EACH JUDGED BY ITS OWN LINES (sequenced surveys, phase 1, 2026-10-02) ------------------- //
// Add to plan makes each committed pattern a survey, and every line carries its survey's id (`sv`). Two things read
// it, both here: a gap BETWEEN two surveys is never a reversal ("from the last survey waypoint to home OR THE NEXT
// SURVEY are transit lines"), and each survey's reversals are judged by its OWN spacing. One median over the whole
// plan let the survey with more gaps set the scale for the other: S1 here is ten lines 5 m apart, S2 five lines 50 m
// apart - the plan's median gap is 5 m, its threshold 40 m, and every one of S2's 50 m reversals read as a hop to
// another region and was flown at the TRANSIT speed on a turn built at the turn radius. EACH CASE IS RUN BOTH WAYS:
// untagged - the plan judged as one, which is exactly how it was judged before - is the CONTROL, and shows the fault
// the fixture is built to provoke.
//
// ⚠ 8 m AND 80 m HERE, NOT 5 m AND 50 m. The first cut used 5 m, and the boat running line 10 was credited with line 9:
// currentLegLine matches a leg to a line's two ends within LINE_MATCH_M (5 m), so on a pattern spaced 5 m or less the
// line BEFORE, run the other way, matches too - and it is first in the list. A real limit of the line matching (noted,
// not changed here), and a fixture that tripped it would be testing it instead of this.
{
  // S1's lines are 30 m, S2's 300 m: the turn ZONE (turnZoneM, ~ the line length) differs by ten too, so 16b's wide
  // swing - 60 m off S2's line ends - is inside S2's zone and outside S1's.
  const S1L = Array.from({ length: 10 }, (_, k) => k % 2 ? [P(8 * k, 30), P(8 * k, 0)] : [P(8 * k, 0), P(8 * k, 30)]);
  const two = (tagged, s2north) => {
    const s2 = s2north == null ? 600 : s2north;
    const S2L = Array.from({ length: 5 }, (_, k) => k % 2 ? [P(s2 + 80 * k, 300), P(s2 + 80 * k, 0)]
                                                         : [P(s2 + 80 * k, 0), P(s2 + 80 * k, 300)]);
    const all = [...S1L.map((l) => [l, "S1"]), ...S2L.map((l) => [l, "S2"])];
    const tag = (sv) => (tagged ? { sv } : {});
    plan({ lines: all.map(([[a, b], sv]) => ({ a, b, ...tag(sv) })),
           waypoints: all.flatMap(([[a, b], sv]) => [{ ...a, ...tag(sv) }, { ...b, ...tag(sv) }]),
           arrival_radius_m: 2 });
  };
  two(true);
  const tagged = { s1: reversalScaleM(0), s2: reversalScaleM(10), gaps: [10, 11, 12, 13].map((k) => isReversalGap(k)),
                   s1gaps: [0, 4, 8].map((k) => isReversalGap(k)), across: isReversalGap(9) };
  two(false);
  const untagged = { scale: reversalScaleM(10), gaps: [10, 11, 12, 13].map((k) => isReversalGap(k)) };
  check("16. each survey's reversal scale is its OWN spacing - S1's 8 m, S2's 80 m - so S2's reversals are reversals; "
        + "the CONTROL, the same plan untagged, has one 8 m scale and reads every one of them as a hop",
        () => Math.abs(tagged.s1 - 8) < 0.5 && Math.abs(tagged.s2 - 80) < 0.5 && tagged.gaps.every(Boolean)
              && tagged.s1gaps.every(Boolean) && !tagged.across
              && Math.abs(untagged.scale - 8) < 0.5 && untagged.gaps.every((g) => !g),
        () => "tagged: S1 " + tagged.s1.toFixed(1) + " m, S2 " + tagged.s2.toFixed(1) + " m, S2 gaps " + tagged.gaps
              + " | untagged: scale " + untagged.scale.toFixed(1) + " m, S2 gaps " + untagged.gaps);

  // Fly it: run S2's first line (wp 21), then the reversal onto its second (wp 22), swung WIDE - 60 m off the line
  // ends at its apex, inside S2's turn zone (~280 m) and outside S1's (~28 m), so a zone taken from the wrong survey
  // closes the turn half way round.
  const roleAt = (taggedPlan) => {
    two(taggedPlan);
    fly([600, 5], [600, 295], 21);
    const seen = [...fly([605, 302], [640, 345], 22), ...fly([640, 345], [675, 302], 22)];
    return { seen, key: roleSpeed(speedRole()) };
  };
  const t = roleAt(true), u = roleAt(false);
  check("16b. FLOWN: through S2's reversal - swung 60 m wide - the role is TURN the whole way and the turn speed is "
        + "commanded; the CONTROL flies the same reversal at the TRANSIT speed - the fault, measured on the real "
        + "accumLineTime",
        () => t.seen.every((r) => r === "turn") && t.key === "low" && u.seen.includes("transit") && u.key === "high",
        () => "tagged: " + t.seen.join(" -> ") + " at " + t.key + " (" + V.SPEED_KN[t.key] + " kn) | untagged: "
              + u.seen.join(" -> ") + " at " + u.key + " (" + V.SPEED_KN[u.key] + " kn)");

  // Two surveys side by side: S2's first line 30 m on from S1's last, inside the 40 m floor.
  two(true, 102);
  const sideTagged = isReversalGap(9);
  fly([72, 25], [72, 5], 19);                       // S1's last line (wp 19), so lastRunLine is real
  const sideSeen = fly([77, -3], [97, -3], 20);     // the leg to S2's first line
  two(false, 102);
  const sideUntagged = isReversalGap(9);
  check("16c. the gap BETWEEN two surveys is a TRANSIT however close they lie - drawn side by side, 30 m apart, the leg "
        + "from one to the next is flown as a transit; the CONTROL reads it as a reversal",
        () => !sideTagged && sideSeen.every((r) => r === "transit") && sideUntagged,
        () => "tagged: reversal=" + sideTagged + ", flown " + sideSeen.join(" -> ") + " | untagged: reversal="
              + sideUntagged);

  // One survey, tagged, is the plan it always was.
  plan();
  const before = { scale: reversalScaleM(), zone: turnZoneM(), gaps: [0, 1, 2, 3, 4].map((k) => isReversalGap(k)) };
  plan({ lines: LINES.map(([a, b]) => ({ a, b, sv: "S1" })), waypoints: LINES.flatMap(([a, b]) => [
    { ...a, sv: "S1" }, { ...b, sv: "S1" }]) });
  const after = { scale: reversalScaleM(), zone: turnZoneM(), gaps: [0, 1, 2, 3, 4].map((k) => isReversalGap(k)) };
  check("16d. a plan that is ONE survey - every plan before this, loaded as S1 - is judged exactly as before: the same "
        + "scale, the same turn zone, the same answer for every gap",
        () => JSON.stringify(before) === JSON.stringify(after),
        () => JSON.stringify(after));
}

// --- 17-17d. TIGHT PATTERNS: THE LINE A LEG RUNS IS THE NEAREST MATCH, NOT THE FIRST (2026-10-02) ----------------- //
// currentLegLine took the FIRST line whose two ends lay within LINE_MATCH_M (5 m) of the leg's, either way round - so on
// a pattern spaced 5 m or less the line BEFORE, run the other way, matched too and came first: at 4 m every line after
// the first was credited to the one before it. lineOfLeg - the one rule currentLegLine and legOfLine now share - takes
// the nearest. Each case runs the OLD rule on the same plan as its CONTROL, written out here from the version it
// replaced, so the fixture is shown to provoke the fault. Every plan here has its own number of lines: currentLegLine's
// memo is keyed by the waypoint index and the two list lengths, and a `let` inside this suite's eval cannot be reset
// from out here.
{
  const oldRule = (a, b) => {
    for (let k = 0; k < mission.lines.length; k++) { const L = mission.lines[k];
      if ((distTo(a, L.a) <= 5 && distTo(b, L.b) <= 5) || (distTo(a, L.b) <= 5 && distTo(b, L.a) <= 5)) return k; }
    for (let k = 0; k < mission.lines.length; k++) { const L = mission.lines[k];
      if ((distTo(b, L.b) <= 5 || distTo(b, L.a) <= 5) && onLineM(L, a)) return k; }
    return -1;
  };
  const tight = (sp, n) => {
    const L = Array.from({ length: n }, (_, k) => k % 2 ? [P(sp * k, 150), P(sp * k, 0)] : [P(sp * k, 0), P(sp * k, 150)]);
    plan({ lines: L.map(([a, b]) => ({ a, b })), waypoints: L.flatMap(([a, b]) => [{ ...a }, { ...b }]),
           arrival_radius_m: 2 });
    return L;
  };
  const named = (sp, n) => {
    tight(sp, n);
    const now = [], old = [];
    for (let k = 0; k < 6; k++) {
      window._wpIndex = 2 * k + 1;
      now.push(currentLegLine());
      old.push(oldRule(mission.waypoints[2 * k], mission.waypoints[2 * k + 1]));
    }
    return { now: now.join(","), old: old.join(",") };
  };
  const n4 = named(4, 6), n5 = named(5, 7), n55 = named(5.5, 8), n8 = named(8, 9);
  check("17. on a TIGHT pattern every line's leg names that line - at 4 m and 5 m spacing as at 5.5 m and 8 m; the "
        + "CONTROL, the old first-match rule on the same plans, credits each line at 4 m to the one before it",
        () => [n4, n5, n55, n8].every((x) => x.now === "0,1,2,3,4,5") && n4.old === "0,0,1,2,3,4"
              && n5.old !== "0,1,2,3,4,5" && n55.old === "0,1,2,3,4,5" && n8.old === "0,1,2,3,4,5",
        () => "4 m: " + n4.now + " (old " + n4.old + "); 5 m: " + n5.now + " (old " + n5.old + "); 5.5 m: " + n55.now
              + "; 8 m: " + n8.now);

  // FLOWN: line 4 of a 4 m pattern (k = 3, run west, waypoint 7) on the real accumLineTime.
  tight(4, 10);
  fly([12, 145], [12, 5], 7);
  const clocked = lineActual.map((t, k) => (t > 0 ? k : -1)).filter((k) => k >= 0).join(",");
  const act = currentActivity().detail;
  check("17b. FLOWN on a 4 m pattern: running line 4 clocks line 4 on the Lines card and the activity says line 4 of 10 "
        + "(the leg 17's control names as line 3)",
        () => clocked === "3" && /line 4 of 10/.test(act),
        () => "clocked line(s) " + clocked + "; activity '" + act + "'");

  // A REMAINDER on a tight pattern: a resumed leg from 60 m along line 4 to its end.
  tight(4, 11);
  const Lr = mission.lines, rejoin = P(12, 60);
  mission.waypoints = [...mission.waypoints.slice(0, 6), rejoin, { ...Lr[3].b }, ...mission.waypoints.slice(8)];
  window._wpIndex = 7;
  const rem = currentLegLine(), remOld = oldRule(rejoin, Lr[3].b);
  check("17c. a RESUMED leg on a 4 m pattern - from 60 m along line 4 to its end - is line 4; the CONTROL credits it to "
        + "line 3, whose end lies a spacing off and which the rejoin point is 'on' too",
        () => rem === 3 && remOld === 2,
        () => "now line index " + rem + "; the old rule " + remOld);

  // THE PLAN-TIME WALK: a turn whose last point lies 1.8 m from the next line's start - where the core's own generator
  // puts it at every spacing - must not stop the walk. Lines 20 m apart, each reversal four turn points.
  const L20 = Array.from({ length: 6 }, (_, k) => k % 2 ? [P(20 * k, 150), P(20 * k, 0)] : [P(20 * k, 0), P(20 * k, 150)]);
  const chain = [];
  L20.forEach(([a, b], k) => {
    chain.push({ ...a }, { ...b });
    if (k < 5) {
      const y = 20 * k, e = k % 2 ? 0 : 150, s = k % 2 ? -1 : 1;
      [[4, 6], [10, 10], [16, 6], [19, 1.5]].forEach(([dn, de]) => chain.push({ ...P(y + dn, e + s * de), turn: true }));
    }
  });
  plan({ lines: L20.map(([a, b]) => ({ a, b })), waypoints: chain, arrival_radius_m: 2 });
  const R17 = committedRoleLengths();
  const oldWalk = () => {
    const wps = mission.waypoints, L = mission.lines;
    let at = 0;
    for (let k = 0; k < L.length; k++) {
      let ia = -1;
      for (let i = at; i < wps.length; i++) if (distTo(wps[i], L[k].a) <= 5) { ia = i; break; }
      if (ia < 0 || ia + 1 >= wps.length || distTo(wps[ia + 1], L[k].b) > 5) return null;
      at = ia + 2;
    }
    return "walked";
  };
  check("17d. the plan-time walk takes a line's two ends as a PAIR, so a turn point 1.8 m from the next line's start does "
        + "not stop it: the card's survey, turn and transit totals come back (900 m of survey, the five reversals as turns); "
        + "the CONTROL, the old first-point walk, gives up on the same chain",
        () => R17 && Math.abs(R17.survey - 900) < 1 && R17.turn > 0 && R17.transit === 0 && oldWalk() === null,
        () => (R17 ? "survey " + R17.survey.toFixed(0) + ", turn " + R17.turn.toFixed(0) + ", transit "
                     + R17.transit.toFixed(0) : "null") + "; the old walk: " + oldWalk());
}


// --- 18-18h. A LONG LEG BETWEEN TWO LINES IS A TRANSIT, NOT PART OF THE TURN (2026-12-22) ------------------------- //
// Item 17 of the corrective plan of 2026-12-21. The operator: "All transits run at full throttle. Even the longer (not
// turn) transits between lines within a survey pattern." A gap within four median gaps is a reversal and all of it was
// flown at the turn speed. Where two neighbors end at different extents the reversal is two short arcs and one long
// straight (the page's racetrack turn); a drawing added without a punch joins the ends with one straight leg. The
// leg longer than LONG_CONNECTOR_M is flown as a transit; the arcs stay the turn's, and so does the record.
{
  // 411 m spacing, 3 km lines. Line 2 starts 1,400 m further east than line 1 ends: the gap is 1,459 m, under four
  // times the 411 m median, so it is a reversal. Its turn: a short arc, a straight `longM` long, and a wider arc in.
  const reversal = (longM) => {
    const L = [[P(0, 0), P(0, 3000)], [P(411, 3000 + longM), P(411, 0)], [P(822, 0), P(822, 3000)],
               [P(1233, 3000), P(1233, 0)], [P(1644, 0), P(1644, 3000)]];
    const x = 3036 + longM;
    const turn = [P(36, 3036), P(36, x), P(100, x + 64), P(250, x + 84), P(380, x + 14)].map((p) => ({ ...p, turn: true }));
    return { L, turn, chain: [L[0][0], L[0][1], ...turn, L[1][0], L[1][1], ...L.slice(2).flatMap(([a, b]) => [a, b])] };
  };
  // fly line 1, the reversal leg by leg, and onto line 2; the role seen on each leg, in order
  const flown = (over, longM) => {
    const g = reversal(longM == null ? 1400 : longM);
    plan({ lines: g.L.map(([a, b], k) => ({ a, b, ...(over && k === 0 ? over : {}) })), waypoints: g.chain });
    const en = (p) => [(p.lat - LAT0) * M_PER_DEG_LAT, (p.lon - LON0) * MLON];
    const legs = [];
    for (let wp = 1; wp <= 8; wp++) {
      const seen = fly(en(g.chain[wp - 1]), en(g.chain[wp]), wp, 16);
      legs.push(seen.join("/"));
    }
    return { legs, g, turns: JSON.parse(JSON.stringify(turnSeg)) };
  };
  const a = flown();
  // the activity's own words while she is half way along the long leg
  const mid = (() => {
    const g = reversal(1400);
    plan({ lines: g.L.map(([p, q]) => ({ a: p, b: q })), waypoints: g.chain });
    fly([0, 0], [0, 3000], 1, 16); tick(18, 3018, 45, 2);
    const role = tick(36, 3736, 90, 3);
    return { role, act: currentActivity() };
  })();
  check("18. A LONG LEG OF A REVERSAL IS FLOWN AS A TRANSIT: the gap is still a reversal (1,459 m against four times the "
        + "411 m median), the line is the survey's, the short arc out of it the turn's, the 1,400 m straight a TRANSIT, "
        + "the arc into the next line the turn's again, and the next line the survey's",
        () => isReversalGap(0) && Math.abs(__scale() - 411) < 2 && __longM() === 1000
              && a.legs[0] === "survey" && a.legs[1] === "turn" && a.legs[2] === "transit"
              && a.legs.slice(3, 7).every((r) => r === "turn") && /survey$/.test(a.legs[7]),
        () => "legs 1-8: " + a.legs.join(" | "));
  check("18b. ... AND IT IS STILL ONE TURN IN THE RECORD: one turn record for the gap, from line 1 into line 2, its "
        + "seconds the whole way across - no second record opened by the long leg, and the activity says where she is",
        () => a.turns.length === 1 && a.turns[0].from === 0 && a.turns[0].to === 1 && a.turns[0].sec > 15
              && mid.role === "transit" && mid.act.role === "transit" && mid.act.activity === "transiting"
              && mid.act.surveying === false && mid.act.detail === "on a long leg between lines (off line 1)",
        () => a.turns.length + " turn record(s) " + JSON.stringify(a.turns) + "; mid-leg: " + mid.act.detail);
  const short = flown(null, 990), edge = flown(null, 1000);
  check("18c. A LEG OF 1 km OR LESS STAYS THE TURN'S: the same reversal with a 990 m straight, and one of exactly "
        + "1,000 m, are flown at the turn role throughout",
        () => short.legs.slice(1, 7).every((r) => r === "turn") && edge.legs.slice(1, 7).every((r) => r === "turn")
              && !short.turns.some((t) => "long" in t) && !edge.turns.some((t) => "long" in t),
        () => "990 m: " + short.legs.slice(1, 7).join(" | ") + "; 1,000 m: " + edge.legs.slice(1, 7).join(" | "));
  const slow = flown({ slow_turn_out: true });
  check("18d. NEVER ON A REVERSAL THAT ONLY FITTED AT THE SLOW RADIUS: with slow_turn_out on the line before it, the "
        + "1,400 m leg is the turn's, so the governor's LOW stands the whole way across",
        () => slow.legs.slice(1, 7).every((r) => r === "turn"),
        () => "legs 2-7: " + slow.legs.slice(1, 7).join(" | "));
  // The rule reads the route leg her waypoint index counts into. Where this page cannot name that leg it must answer
  // "not long": the governor stands down on such a page, and "cannot say" must never read as the faster speed.
  const cannot = (() => {
    const g = reversal(1400);
    plan({ lines: g.L.map(([p, q]) => ({ a: p, b: q })), waypoints: g.chain });
    window._wpIndex = 3; const onIt = turnLegLong(0);
    window._wpIndex = 0; const before = turnLegLong(0);
    window._wpIndex = g.chain.length; const past = turnLegLong(0);
    window._wpIndex = 3; S.wp_total = 999; const noRoute = turnLegLong(0), route = indexedRoute();
    return { onIt, before, past, noRoute, route };
  })();
  check("18e. WHERE THE PAGE CANNOT NAME HER LEG THE RULE ANSWERS \"NOT LONG\": true on the 1,400 m leg; false before "
        + "the first waypoint, past the last, and with a route this page does not hold (indexedRoute null)",
        () => cannot.onIt === true && cannot.before === false && cannot.past === false && cannot.noRoute === false
              && cannot.route === null,
        () => "on the leg " + cannot.onIt + "; before " + cannot.before + "; past " + cannot.past + "; no route " + cannot.noRoute);
  // a drawing added without a punch: no turn points, the two ends joined by one straight leg of 1,459 m
  const bare = (() => {
    const g = reversal(1400);
    plan({ lines: g.L.map(([p, q]) => ({ a: p, b: q })), waypoints: g.L.flatMap(([p, q]) => [p, q]) });
    const on = fly([0, 0], [0, 3000], 1, 16), across = fly([0, 3000], [411, 4400], 2, 16);
    return { on: on.join("/"), across: across.join("/"), rev: isReversalGap(0) };
  })();
  check("18f. A DRAWING ADDED WITHOUT A PUNCH: the two line ends 1,459 m apart are joined by one straight leg, the gap "
        + "is a reversal, and the leg is flown as a transit",
        () => bare.rev && bare.on === "survey" && bare.across === "transit",
        () => "line 1: " + bare.on + "; the leg across: " + bare.across);
  // THE PER-LEG TABLE (routeSpeedKeys): what the governor's lead, the guard's look-ahead, the fuel walk and Upload's
  // corner walk read. It must name the speed she is flown at.
  const keys = (over, longM) => {
    const g = reversal(longM == null ? 1400 : longM);
    plan({ lines: g.L.map(([p, q], k) => ({ a: p, b: q, ...(over && k === 0 ? over : {}) })), waypoints: g.chain });
    const keyAt = routeSpeedKeys(mission.waypoints);
    return [1, 2, 3, 4, 5, 6, 7, 8].map((i) => keyAt(i));
  };
  const k1400 = keys(), k990 = keys(null, 990), kSlow = keys({ slow_turn_out: true });
  check("18g. THE PER-LEG TABLE AGREES: the line at the survey speed, the arcs at the turn speed, the 1,400 m leg at "
        + "the TRANSIT speed; a 990 m leg at the turn speed; and every leg of a slow-radius reversal at LOW",
        () => k1400.join() === "survey,low,high,low,low,low,low,survey" && k990.join() === "survey,low,low,low,low,low,low,survey"
              && kSlow.slice(1, 7).every((k) => k === "low"),
        () => "1,400 m: " + k1400.join(",") + "; 990 m: " + k990.join(",") + "; slow: " + kSlow.join(","));
  const R1400 = (() => { const g = reversal(1400);
    plan({ lines: g.L.map(([p, q]) => ({ a: p, b: q })), waypoints: g.chain }); return committedRoleLengths(); })();
  const Rslow = (() => { const g = reversal(1400);
    plan({ lines: g.L.map(([p, q], k) => ({ a: p, b: q, ...(k === 0 ? { slow_turn_out: true } : {}) })), waypoints: g.chain });
    return committedRoleLengths(); })();
  check("18h. THE ESTIMATE BILLS IT AS IT IS FLOWN: the 1,400 m leg is in the plan's TRANSIT meters and out of its turn "
        + "meters; on a slow-radius reversal it stays in the turn's; the three totals still account for the whole chain",
        () => R1400 && Rslow && Math.abs(R1400.transit - 1400) < 1 && Math.abs((Rslow.turn - R1400.turn) - 1400) < 1
              && Math.abs(Rslow.transit) < 1 && Math.abs(R1400.survey - 16400) < 5
              && Math.abs((R1400.survey + R1400.turn + R1400.transit) - (Rslow.survey + Rslow.turn + Rslow.transit)) < 1,
        () => R1400 ? "transit " + R1400.transit.toFixed(0) + " m, turn " + R1400.turn.toFixed(0) + " m, survey "
                      + R1400.survey.toFixed(0) + " m; slow-radius: transit " + Rslow.transit.toFixed(0) + " m, turn "
                      + Rslow.turn.toFixed(0) + " m" : "null");
}


// --- 19-19j. THE TIP ON THE TRANSIT SHE IS ON (2026-12-29) -------------------------------------------------------- //
// The operator: "The survey line feature where the line duration is displayed when the cursor is hovering on the line
// should be expanded to transit lines." The pointer over the line she is running shows the time and distance to that
// line's end; over the transit she is on it now shows them to the transit's end. A Go-To, a Return-to-Home and a
// Transit are one transit to the route's last waypoint. In a survey the transit is the approach, a hop or a long leg
// between two lines, and it ends where the next line begins.
// DRIVEN: the page's own updateLineTip, with its hit tests (surveyLineAtPx, transitAtPx) in the page's own projection,
// in the states the page's own accumLineTime and currentActivity produce as the boat is flown along the plan. The one
// stand-in is the chart's origin, put at the world's own, so a pointer's place is worldPx of the point it is over.
{
  const px = (dn, de) => { const p = P(dn, de); return worldPx(p.lat, p.lon, zoom); };
  // the tip's words with the pointer over a place on the chart, (dx, dy) pixels off it
  const tipAt = (dn, de, dx, dy) => {
    const p = px(dn, de);
    tipEl.textContent = ""; tipEl.style = {};
    updateLineTip({ clientX: p.x + (dx || 0), clientY: p.y + (dy || 0) });
    return tipEl.style.display === "block" ? tipEl.textContent : "(hidden)";
  };
  // The route aboard for this suite's two-region plan: an approach of two legs (eastward 300 m south of line 1, then
  // north to its start), the three lines of region A, a hop of two legs to region B, and its two lines. Waypoint 2 is
  // line 1's start and waypoint 9 is line 4's.
  const A0 = P(-300, -400), A1 = P(-300, 0), H1 = P(400, 320);
  const routed = () => [A0, A1, ...LINES.slice(0, 3).flatMap(([a, b]) => [a, b]), H1, ...LINES.slice(3).flatMap(([a, b]) => [a, b])];
  const survey = () => { plan(); runRoute = routed(); S.wp_total = runRoute.length; };

  // 19. the approach: 200 m short of the corner, then 300 m north to line 1's start
  survey();
  const roleApp = tick(-300, -200, 90, 1);
  const app = { own: tipAt(-300, -100), next: tipAt(-150, 0), near: tipAt(-300, -100, 0, 6), off: tipAt(-300, -100, 0, 12),
                astern: tipAt(-300, -300), line: tipAt(0, 75), act: currentActivity().detail };
  S.status.sog_kn = 0; const appStopped = tipAt(-300, -100);
  S.status.sog_kn = 0.2; const appCreeping = tipAt(-300, -100);
  // round the corner, on the leg that ends at line 1's start - asked of a route nothing has been asked of yet, so the
  // end is walked from this leg and not read from what the asks above kept
  survey();
  const roleLast = tick(-150, 0, 0, 2), appLast = tipAt(-100, 0);
  check("19. ON THE APPROACH THE TIP SAYS THE TIME AND THE DISTANCE TO THE LINE IT LEADS TO: 200 m to the corner and 300 m "
        + "on to line 1's start is 500 m, 2m 42s at her 6.0 kn; the pointer over either leg of it reads the same, and "
        + "within 6 px of the leg; 12 px off it, astern of her, or on line 1 beyond the transit's end, nothing; and on "
        + "its last leg, 150 m short of the line, it still ends at line 1",
        () => roleApp === "transit" && app.act === "approach to the survey area"
              && app.own === "transit to line 1 · ~2m 42s · 500 m @ 6.0 kn" && app.next === app.own && app.near === app.own
              && app.off === "(hidden)" && app.astern === "(hidden)" && app.line === "(hidden)"
              && roleLast === "transit" && appLast === "transit to line 1 · ~49s · 150 m @ 6.0 kn",
        () => "role " + roleApp + " (" + app.act + "); on her leg: '" + app.own + "'; on the next leg: '" + app.next
              + "'; 6 px off: '" + app.near + "'; 12 px off: " + app.off + "; astern: " + app.astern + "; on line 1: " + app.line
              + "; on the last leg: '" + appLast + "'");
  check("19b. STOPPED, OR NOT MAKING WAY, THE TIME IS AT THE PLAN'S TRANSIT SPEED AND THE TIP SAYS SO: 500 m at the "
        + "14 kn transit speed is 1m 09s (the survey speed's 7 kn would read 2m 19s)",
        () => appStopped === "transit to line 1 · ~1m 09s · 500 m (plan spd)" && appCreeping === appStopped,
        () => "stopped: '" + appStopped + "'; at 0.2 kn: '" + appCreeping + "'");

  // 19c. on a line the tip is the line's, and the transits of the route still to come say nothing
  survey(); fly([0, 5], [0, 70], 3);
  const roleLine = tick(0, 75, 90, 3);
  const onLine = { own: tipAt(0, 110), hop: tipAt(560, 160), approach: tipAt(-150, 0) };
  // 19d. ... and in the reversal off its end, nothing: the pointer on the very leg she is steering
  const roleTurn = tick(30, 152, 0, 4);
  const inTurn = tipAt(45, 151);
  check("19c. ON A LINE THE TIP IS THE LINE'S OWN, as it was: 75 m to line 1's end at 6.0 kn; and the hop still to "
        + "come, and the approach behind her, say nothing",
        () => roleLine === "survey" && onLine.own === "line 1 end · ~24s · 75 m @ 6.0 kn"
              && onLine.hop === "(hidden)" && onLine.approach === "(hidden)",
        () => "role " + roleLine + "; on line 1: '" + onLine.own + "'; on the hop: " + onLine.hop + "; on the approach: " + onLine.approach);
  check("19d. A REVERSAL IS A TURN, NOT A TRANSIT: the pointer on the leg she is steering between line 1 and line 2 "
        + "shows nothing",
        () => roleTurn === "turn" && inTurn === "(hidden)",
        () => "role " + roleTurn + "; on her leg: " + inTurn);

  // 19e. the hop to region B: off line 3's end, half way to the hop's corner, then on to line 4's start
  survey(); fly([120, 5], [120, 145], 7);
  const roleHop = tick(260, 235, 31, 8);
  const hop = { own: tipAt(330, 277.5), next: tipAt(560, 160), line4: tipAt(720, 75), line3: tipAt(120, 75),
                act: currentActivity().detail };
  check("19e. ON A HOP BETWEEN REGIONS THE TIP NAMES THE LINE THE HOP LEADS TO: 164 m to the hop's corner and 453 m on "
        + "to line 4's start, 3m 20s at 6.0 kn; on line 4 itself, and on line 3 astern, nothing",
        () => roleHop === "transit" && hop.act === "between coverage regions"
              && hop.own === "transit to line 4 · ~3m 20s · 616 m @ 6.0 kn" && hop.next === hop.own
              && hop.line4 === "(hidden)" && hop.line3 === "(hidden)",
        () => "role " + roleHop + " (" + hop.act + "); on her leg: '" + hop.own + "'; on the next: '" + hop.next
              + "'; on line 4: " + hop.line4 + "; on line 3: " + hop.line3);

  // 19f. the long leg of a reversal (check 18's plan: 3 km lines 411 m apart, line 2 starting 1,400 m further east
  // than line 1 ends): half way along the 1,400 m straight, then the arc into line 2
  const long = (() => {
    const L = [[P(0, 0), P(0, 3000)], [P(411, 4400), P(411, 0)], [P(822, 0), P(822, 3000)],
               [P(1233, 3000), P(1233, 0)], [P(1644, 0), P(1644, 3000)]];
    const turn = [P(36, 3036), P(36, 4436), P(100, 4500), P(250, 4520), P(380, 4450)].map((p) => ({ ...p, turn: true }));
    const chain = [L[0][0], L[0][1], ...turn, L[1][0], L[1][1], ...L.slice(2).flatMap(([a, b]) => [a, b])];
    plan({ lines: L.map(([a, b]) => ({ a, b })), waypoints: chain });
    fly([0, 0], [0, 3000], 1, 16); tick(18, 3018, 45, 2);
    const role = tick(36, 3736, 90, 3);
    const leg = tipAt(36, 4000), arc = tipAt(175, 4510), line2 = tipAt(411, 3000);
    const roleArc = tick(68, 4468, 45, 4);
    return { role, leg, arc, line2, roleArc, inArc: tipAt(84, 4484) };
  })();
  check("19f. ON A LONG LEG BETWEEN TWO LINES THE TIP RUNS TO THE NEXT LINE'S START: 700 m of the straight left and "
        + "448 m of arc beyond it, 1.15 km and 6m 12s at 6.0 kn, the pointer on the straight or on the arc ahead; and "
        + "once she is in that arc, a turn, nothing",
        () => long.role === "transit" && long.leg === "transit to line 2 · ~6m 12s · 1.15 km @ 6.0 kn" && long.arc === long.leg
              && long.line2 === "(hidden)" && long.roleArc === "turn" && long.inArc === "(hidden)",
        () => "role " + long.role + "; on the straight: '" + long.leg + "'; on the arc ahead: '" + long.arc
              + "'; on line 2: " + long.line2 + "; then in the arc, role " + long.roleArc + ": " + long.inArc);

  // 19g. the end of the transit is kept while the route, the lines and the transit are the same, and no longer
  const kept = (() => {
    const o = {};
    survey(); tick(-300, -200, 90, 1); o.first = tipAt(-300, -100);
    mission.lines = mission.lines.slice(1);                       // line 1 struck: the old line 2 is the next ahead
    o.struck = tipAt(-300, -100);
    survey(); tick(-300, -200, 90, 1); tipAt(-300, -100);
    runRoute = [A0, A1, P(-300, 100), ...routed().slice(2, 12)];   // another route of the same length, a corner more
    o.rerouted = tipAt(-300, -100);
    survey(); tick(-300, -200, 90, 1); tipAt(-300, -100);
    runRoute.splice(2, 0, P(-300, 100)); S.wp_total = runRoute.length;   // the same array, a corner spliced into it
    o.spliced = tipAt(-300, -100);
    survey(); tick(-300, -200, 90, 1); o.approach = tipAt(-300, -100);   // one route and one plan from here on
    fly([120, 5], [120, 145], 7); tick(260, 235, 31, 8); o.hop = tipAt(560, 160);
    tick(-300, -200, 90, 1); o.again = tipAt(-300, -100);                 // her waypoint index back before the kept span
    return o;
  })();
  check("19g. THE KEPT END FOLLOWS THE PLAN, THE ROUTE AND HER PROGRESS: with line 1 struck the approach runs on to the "
        + "next line (710 m); on another route of the same length, and on the same array with a corner spliced in, it "
        + "is measured through the new corner (616 m); and from the approach to the hop and back, each names its own line",
        () => kept.first === "transit to line 1 · ~2m 42s · 500 m @ 6.0 kn"
              && kept.struck === "transit to line 1 · ~3m 50s · 710 m @ 6.0 kn"
              && kept.rerouted === "transit to line 1 · ~3m 20s · 616 m @ 6.0 kn" && kept.spliced === kept.rerouted
              && kept.approach === kept.first && kept.hop === "transit to line 4 · ~3m 20s · 616 m @ 6.0 kn"
              && kept.again === kept.first,
        () => "first '" + kept.first + "'; line 1 struck '" + kept.struck + "'; another route '" + kept.rerouted
              + "'; spliced '" + kept.spliced + "'; approach '" + kept.approach + "', hop '" + kept.hop + "', approach again '" + kept.again + "'");

  // 19h. a Go-To, a Return-to-Home and a Transit: 600 m east to the corner, then 600 m north to the end
  const W = [P(0, -2500), P(0, -1400), P(600, -1400)];
  const sent = (beh) => { plan(); S.behavior = beh; runRoute = W.slice(); S.wp_total = W.length; tick(0, -2000, 90, 1); };
  sent("goto");
  const go = { own: tipAt(0, -1700), last: tipAt(300, -1400), near: tipAt(300, -1400, 6, 0), off: tipAt(300, -1400, 12, 0),
               astern: tipAt(0, -2250), role: speedRole() };
  S.status.sog_kn = 0; const goStopped = tipAt(300, -1400);
  sent("rth"); const home = tipAt(300, -1400);
  sent("transit"); const drawn = tipAt(300, -1400);
  check("19h. A GO-TO, A RETURN-TO-HOME AND A TRANSIT ARE ONE TRANSIT TO THE ROUTE'S END: 600 m to the corner and 600 m "
        + "on is 1.20 km, 6m 29s at 6.0 kn, from either leg and within 6 px; the return says it ends at home; 12 px off, "
        + "or astern of her, nothing; and stopped it is the plan's transit speed's 2m 47s",
        () => go.role === "transit" && go.own === "transit end · ~6m 29s · 1.20 km @ 6.0 kn" && go.last === go.own
              && go.near === go.own && go.off === "(hidden)" && go.astern === "(hidden)"
              && goStopped === "transit end · ~2m 47s · 1.20 km (plan spd)"
              && home === "transit end, home · ~6m 29s · 1.20 km @ 6.0 kn" && drawn === go.own,
        () => "Go-To: '" + go.own + "' / last leg '" + go.last + "' / 6 px '" + go.near + "' / 12 px " + go.off + " / astern "
              + go.astern + "; stopped '" + goStopped + "'; RTH '" + home + "'; Transit '" + drawn + "'");

  // 19i. a transit of an hour or more reads in hours and minutes; one waypoint is a route
  const one = (km) => { plan(); S.behavior = "goto"; runRoute = [P(0, km * 1000)]; S.wp_total = 1; tick(0, 0, 90, 0);
                        return tipAt(0, km * 500); };
  const under = one(10), over = one(40);
  check("19i. A LONG TRANSIT READS IN HOURS AND MINUTES: 10 km at 6.0 kn is 54m 00s, as a line's time is written, and "
        + "40 km is 3 h 36 min; and a route of one waypoint, which she steers for from the start, is a transit",
        () => under === "transit end · ~54m 00s · 10.00 km @ 6.0 kn" && over === "transit end · ~3 h 36 min · 40.00 km @ 6.0 kn",
        () => "10 km: '" + under + "'; 40 km: '" + over + "'");

  // 19j. where it says nothing
  const quiet = (() => {
    const o = {}, at = () => tipAt(300, -1400);
    sent("goto"); S.wp_total = W.length + 1; o.staged = at();          // the vessel counts into another route
    sent("goto"); S.status.holding = true; o.holding = at();            // arrived, station-keeping
    sent("goto"); S.run = "paused"; o.paused = at();
    sent("goto"); window._wpIndex = W.length; o.past = at();            // her index past the route's end
    sent("goto"); dragging = true; o.dragging = at(); dragging = false; // the chart being panned
    sent("goto"); asv = null; o.noFix = at();
    for (const beh of ["hold", "search", "escape"]) { sent(beh); o[beh] = at(); }
    // ... and her index past the end of a SURVEY's route, where the walk to the next line would have no leg to read
    survey(); tick(-300, -200, 90, runRoute.length);
    try { o.pastSurvey = tipAt(-300, -100); } catch (e) { o.pastSurvey = "THREW: " + e.message; }
    sent("goto"); o.control = at();                                     // and the same pointer on a Go-To under way
    return o;
  })();
  check("19j. IT SAYS NOTHING WHERE THERE IS NO TRANSIT TO SPEAK OF: a route the vessel is not counting into (a staged "
        + "plan), arrived and holding, paused, her index past the route's end (a Go-To's and a survey's), the chart "
        + "being dragged, no fix, and a hold, a search pattern and an escape - with the same pointer speaking on a "
        + "Go-To under way",
        () => ["staged", "holding", "paused", "past", "dragging", "noFix", "hold", "search", "escape", "pastSurvey"].every((k) => quiet[k] === "(hidden)")
              && quiet.control === "transit end · ~6m 29s · 1.20 km @ 6.0 kn",
        () => Object.keys(quiet).map((k) => k + ": " + quiet[k]).join("; "));
}

console.log("\n" + (fails ? fails + " CHECK(S) FAILED" : "all " + ran + " checks passed"));
process.exit(fails ? 1 : 0);

// PROVEN BY MUTATION - run against a SIDECAR copy of static/asv.html, never the real file, with
// `git diff` checked clean after each. Numbers are the checks that actually went red.
//
//   restore the sticky curTurn (drop the close branch)     -> 6c
//   drop isReversalGap from accumLineTime's turn test      -> 7, 7b   (THE REPORTED DEFECT)
//   make isReversalGap always true                         -> 3, 7, 7b, 11, 11b, 12
//   make isReversalGap always false                        -> 2, 6, 6c, 7d, 9, 11, 11b, 12
//   reversalScaleM measures a-to-a (turnZoneM's scale)     -> 1, 3, 7, 7b, 8, 9, 11, 11b, 12
//   1x the reversal scale instead of 4x                    -> 9
//   committedRoleLengths bills every gap as survey         -> 10, 11, 11b, 12
//   committedRoleLengths zeros instead of null, empty plan -> 13b
//   committedRoleLengths zeros instead of null, bad chain  -> 13
//   the Lines card's transit rows back to estSpd (survey)  -> 14
//
// 10 mutations, 10 killed, none survived and none crashed the suite.
//
// ⚠ THREE OF THEM SURVIVED THE FIRST CUT, AND EACH ONE WAS A HOLE WORTH THE RUN:
//
//   * "restore the sticky curTurn" survived, WHICH IS THE REPORTED DEFECT. The gap test
//     stops a region hop from ever opening a turn, so with it in place the close branch is
//     never reached along that path - the suite was testing one of the two halves of the
//     fix and scoring it as both. Check 6c drives the other: a reversal that opens and is
//     then carried wide without reaching a line.
//   * "1x instead of 4x" survived because check 9's first fixture had THREE lines, so the
//     gaps were [60, 120] and the median was 120 - the widened gap was its own yardstick
//     and the check passed at every multiplier. Five lines keep the median at the true
//     spacing, which is what makes it a test of the multiplier at all.
//   * "zeros instead of null" survived because committedRoleLengths refuses in TWO places
//     and check 13 only ever reached one of them. Both are asserted now, and the runner
//     carries a mutation for each.

// AND NINETEEN MORE for 18-18h (2026-12-22, a long leg between two lines is a transit), each a one-change sidecar copy:
//   turnLegLong never true                                  -> 18, 18b, 18e, 18f
//   turnLegLong always true                                 -> 6, 6c, 7d, 16b, 18, 18c
//   >= with 15 m of slack instead of >                      -> 18c
//   LONG_CONNECTOR_M 500 / 2000                             -> 18, 18c, 18g / 18, 18b, 18e, 18f, 18g, 18h
//   slow_turn_out not read by the rule                      -> 18d
//   true where her waypoint index names no leg              -> 18e
//   the leg before hers measured                            -> 18, 18b, 18c, 18e
//   accumLineTime never sets the flag / never clears it     -> 18, 18b, 18f / 18
//   the flag written on every turn record                   -> 18c
//   currentActivity ignores the flag / answers role "turn"  -> 18, 18b, 18f
//   routeSpeedKeys keys the leg as the turn / every turn leg as a transit / reads slow last -> 18g
//   committedRoleLengths bills the leg as the turn / as survey / on a slow-radius reversal  -> 18h
// 19 of 19 killed. (A twentieth, a second record opened for the long leg, crashed the suite and is not counted.)

// AND FORTY-SIX MORE for 19-19j (2026-12-29, the tip on the transit she is on), each a one-change sidecar copy:
//   no tip on a transit (the page before this)              -> 19, 19b, 19e, 19f, 19g, 19h, 19i, 19j
//   her speed read from nowhere / never used                -> 19, 19c, 19e-19j / 19, 19e-19j
//   holding not read / a run that is not running counts     -> 19j
//   the route this page drew, not the one her index counts into; her index past the end not refused -> 19j
//   a Go-To / a Return-to-Home / a drawn Transit is not a transit -> 19h, 19i, 19j / 19h / 19h
//   a Go-To ends a waypoint early                           -> 19h, 19j
//   every behavior asked of the classifier                  -> 19j
//   a turn taken for a transit                              -> 19d, 19f
//   the end kept across a change of the lines / another route / a splice / an index before or past its span -> 19g
//   the walk runs on through the first line / stops at the first leg / keeps the end a waypoint on -> 19, 19b, 19e, 19f, 19g
//   the walk starts a leg late                              -> 19
//   the line found is not kept; line 1 not named; the segment's index for the line's number -> 19, 19b, 19g (and 19e, 19f)
//   the distance only to her waypoint / a leg too many / from the waypoint before / the straight line -> 19, 19b, 19e-19h
//   the part astern hit-tested / from the waypoint ahead / the last leg left out / every leg ahead -> 19, 19e, 19h, 19i
//   a reach of 15 px / of 4 px / no hit test                -> 19, 19h (and 19e, 19f)
//   the plan's survey speed / its turn speed                -> 19b, 19h
//   home not said / said of a Go-To                         -> 19h (and 19i, 19j)
//   the distance in bare meters                             -> 19f, 19h, 19i, 19j
//   the time always in minutes and seconds / hours from 50 minutes -> 19i
//   "plan spd" said while she makes way                     -> 19, 19b, 19e-19j
//   the line's own tip lost / the transit asked in its place -> 19c
// 46 of 46 killed. ("The walk starts a leg late" survived the first cut: the asks before it had kept the end, so the
// walk was never made from the approach's last leg. Check 19 asks there of a route nothing has been asked of.)
// NOT COUNTED, each unable to change a result alone: the two tests for a fix (updateLineTip's and transitStretch's
// cover each other), and a walk begun one leg early (her own leg is never a line while she is on a transit).
