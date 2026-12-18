// tests/turn_refusal.js - Add to plan is refused while the punch holds a reversal with NO FLYABLE TURN (2026-09-16).
//
// THE GAP: when every rung of turnWithRetry refused a reversal (the lead give-way included), punchOut drew the pair red
// and bannered it - and nothing else. commitPattern's resetPattern cleared the red, the committed plan kept a straight
// leg between the two line ends, and Upload's routePlan found that leg clear and sent it: a 180 at zero radius beside
// the feature that had refused the turn, the wharf class tests/clearance_guard.js exists for. It happened on Andy's own
// console the evening it was found - a 74-line Honolulu plan (10 m spacing, no lead) went up twice with 17 of its 18
// refused reversals sent as single straight legs.
//
// ANDY'S CALL, 2026-09-16, asked to choose between refusing Add to plan and carrying the red into the plan to refuse
// Upload: REFUSE ADD TO PLAN - the pattern is still live there, so every remedy is one re-punch away, whereas a committed
// red pair cannot be fixed short of CLR PLAN. A RED HOP (no route found between runs) does NOT refuse: Upload routes every
// hop again with legPath and refuses the upload itself if that fails too.
// (So it stood that day. Since the sequenced surveys of 2026-10-02 a committed survey is rebuilt where it stands: ✎ on
//  its row, Punch Out, then Update S# - corrected here 2026-12-06. And see 21-21e: that Update waits for the punch.)
//
// AND A PUNCH THE PAGE THROWS AWAY ITSELF (checks 14-14e), found on the live check of this very change: every change
// of the water level - a station update, a few centimeters - drops the punch, and that used to be all it did. One tide
// update and one click on the chart later, the refusal had lifted and Add to plan committed the pattern UN-punched:
// 23 lines through the piers with no turns at all. The drop is recorded (patDropped) and refused like the rest.
//
// AND THE TRIM RUNG (checks 15-15d, Andy 2026-09-24): when every rung and the lead give-way still refuse a reversal
// for a keep-out, punchOut pulls both line ends back at the turn end a meter at a time until a turn flies (patTrim,
// TRIM_MAX_M). The refusal world's pier therefore reaches 100 m into the runs now - past the cap - so checks 1-4 still
// refuse; the old 10 m-overreach pier is FINGER_NEAR, the rung's acceptance case. 15b asks the punch's own ladder one
// meter longer than what shipped and expects the refusal back: 1 m steps, first that flies, nothing more.
//
// DRIVEN: the page's own punchOut, punchRefusal, commitPattern, resetPattern and updatePatReadout, over the console's
// real modules (geodesy, units, state, turns, passage, chart) and a keep-out model the REAL chart.js buildKeepouts makes
// from an ENC-shaped dock feature - so the refusal comes from the real turn ladder, not from a fixture that says so.
// Stubbed: the DOM (a fake element per selector), the ENC fetch (the features are handed in), the chart-ink fold (no
// chart image here), and the banner / note / save sinks, which record what they were given.
//
// THE WORLD: five 200 m survey lines 10 m apart, running north-south, the small-class boat's own numbers (3 kn, 60 deg/s, so a
// 2.1 m turn radius), a 3 m buffer. A FINGER PIER sits between runs 3 and 4 at the north end, reaching 15 m down past
// their ends - so the turn from run 3 to run 4 has no water on any side, outboard or inboard, at either radius, while
// every other turn is clear. Moved 100 m east, the same pattern punches clean (the acceptance case).
//
//   node tests/turn_refusal.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//
// ASV_HTML points this at a SIDECAR copy for a mutation run - every read of the page goes through it.
//
// PROVEN BY MUTATION - 40 sidecar mutations of the page were RUN across this suite and the five beside it (identify_layer,
// clearance_guard, survey_order, strike_run, min_depth_floor). 34 aim at what this suite drives: 33 caught, none by a
// crash, 1 inert. The check numbers are the ones that went red here:
//   commitPattern ignores the refusal -> 4, 8, 9, 14      asked BEFORE the pending re-punch settles -> 9
//   a refusal never disables the button -> 3, 14          the note under the button never shown -> 3
//   the tooltip never carries the refusal -> 3            a refused reversal not recorded -> 1-4, 9-11, 13
//   ... recorded as a hop -> 1-4, 9, 11, 13               its blocker not recorded -> 1, 2
//   the red list not rebuilt on each punch -> 6           patJoined never cleared at the start of a punch -> 8
//   patJoined set before the pair loop -> 8               an unfinished punch not refused -> 8
//   not keyed on the live punch -> 10, 14-14e             red hops counted as refusals -> 7
//   a red hop's blocker not recorded -> 7, 7b             the hop banner back to "would cross the obstacle" -> 7b
//   the lead offered as a fix -> 2, 11                    the low TURN speed offered whenever not low -> 2, 12
//   ... offered when already low -> 12                    a wider spacing offered on every plan -> 2, 12
//   the channel standoff never offered -> 12              the causes lose the keep-out's name -> 2
//   the red banner drops the refusal -> 13                the summary line says "Add to plan." while refused -> 13
//   Add to plan refuses EVERY punch -> 5, 6b, 7, 10, 14b-14e (and survey_order 7)
//   THE TIDE (14-14e): the drop not recorded -> 14, 14b, 14c, 14e     no readout when it happens -> 14
//   new runs do not clear it -> 14b      Reset does not clear it -> 14c      punchRefusal ignores it -> 14, 14b, 14c, 14e
//   a drop recorded with no punch on the chart -> 14d     a no-chart re-punch leaves it behind -> 14e
//   the drag hint still offering Add to plan while the drop refuses it -> 14
// INERT, AND SAID SO: resetPattern leaving patRed / patJoined behind survives - every reader keys on patClip, which
// the same reset nulls, and the next punch rebuilds both. The clearing stays as hygiene, not as coverage.
// AND THE EMPTY PUNCH (20-20f, 2026-10-01): 11 more mutations RUN against a clone, graded here and on survey_order -
// 10 caught, 1 inert:
//   an empty punch not refused -> 20, 20b, 20c, 20d, 20f     the summary still ends "Add to plan." -> 20, 20c
//   an empty punch "clear of keep-outs" -> 20                an empty punch still quotes a survey time -> 20
//   the funnel never recorded -> 20, 20c, 20d, 20f           the chart always blamed -> 20c, 20d, 20f
//   the strikes not named -> 20d     the hull's minimum not named -> 20c     the slivers not named -> 20f
//   no fix offered for strikes -> 20d
// INERT, the same way: resetPattern leaving patFunnel behind - punchRefusal reads it only for a live, empty patClip.
// ⚠ TWO CHECKS PASSED FOR THE WRONG REASON ON THE FIRST SWEEP, BOTH READING STATE LATE: 13 read the whole banner log
// after check 4's refused commit had posted the same text (the punch's banner could be dropped and 13 stayed green),
// and it read the hint after other commits had reset it. Both are captured straight after the punch now. And 8's first
// cut failed its FIRST punch - a world where patJoined starts false cannot tell "cleared on every punch" from "never
// set", so it punches clean first.
// AND THE EDIT OF A SURVEY THAT WAS PUNCHED (21-21e; Andy, asked 2026-12-05: "Refuse if it was punched"): Update S# is
// refused until Punch Out has run on the edit - only for a survey that was punched; one added un-punched is still the
// operator's to update as drawn. PROVEN BY MUTATION, 2026-12-06: 14 sidecar mutations of the page RUN against this
// suite, 14 caught, none by a crash (9 of them also RUN against tests/survey_table.js 8e-8g: 9 caught):
//   the edit not refused, as it was -> 21, 21b, 21c           every un-punched edit refused -> 21d
//   the punched flag read backwards -> 21, 21b, 21c, 21d      any punched survey in the plan refuses every pattern -> 21d
//   read off the card's survey, not the edit -> 21, 21b, 21c  a thrown-away punch said in the edit's words -> 21e
//   the note still "Not added to the plan" -> 21              commitPattern does not ask -> 21, 21b, 21c (and 4, 8, 9, 14, 20)
//   the button stays live -> 21, 21c, 21e (and 3, 14, 20)     the way on dropped from the words -> 21
//   the hint still offers the Update -> 21 (and 14)           the tooltip without the reason -> 21 (and 3, 20)
//   the note under the button never shown -> 21, 21c, 21e     the survey's number dropped from the words -> 21, 21c
//
// PROVEN BY MUTATION, 2026-12-06 (the fixes of the b664da5 review's findings A-M, and of their own review; Andy,
// 2026-12-06: "Yes, fix them") - 14 mutations RUN against this suite, each one change in a scratch clone of the tree
// with this suite run there as the hook runs it; 14 caught here, none by a throw alone:
//   * the no-chart words dropped (the refusal as before) -> 21f, 21g, 21h
//   * the refusal lifted after a no-chart punch          -> 21f, 21g, 21h
//   * a punch with no coverage not recorded              -> 21f, 21h
//   * a punch whose read failed not recorded             -> 21g
//   * not cleared as a punch starts                      -> 21g
//   * not cleared by Reset                               -> 21h
//   * any edit refused after a no-chart punch            -> 21h
//   * the edit not asked for                             -> 14e, the suite's own crash after it (FAIL 0)
//   * the press noted as 'Not added to the plan'         -> 21f
//   * Reset not named                                    -> 21f, 21g
//   * the punch's cause not named                        -> 21f, 21g
//   * the tooltip still says Punch Out first             -> 21f, 21h
//   * the way on still 'Punch Out, then Update'          -> 21f
//   * the no-chart refusal says nothing of the size      -> 21f
//
// PROVEN BY MUTATION, 2026-12-06 (the follow-ups the A-M fixes left; Andy, 2026-12-06: "Fix the follow-ups") - 6
// mutations RUN against this suite, each one change in a scratch clone of the tree with this suite run there as the
// hook runs it; 6 caught here, none by a throw alone:
//   * the no-chart words said wherever the drawing lies   -> 21i
//   * the place's key ignores the corners                 -> 21i
//   * the place's key to the kilometer                    -> 21i
//   * no key taken at a punch with no chart               -> 21f, 21h, 21i
//   * no key taken at a read that failed                  -> 21g
//   * the refusal asks the finding, not where it was made -> 21i
//
// NOTE: the page's script is <script type="module">, which runs STRICT; these functions are evaluated strict here.

function __crash(e) {
  console.log("  FAIL 0. the suite itself CRASHED before finishing - " +
              ((e && e.stack) ? e.stack.split("\n").slice(0, 3).join(" | ") : e));
  console.log("\n1 CHECK(S) FAILED (crashed before finishing)");
  process.exit(1);
}
process.on("uncaughtException", __crash);
process.on("unhandledRejection", __crash);
// ⚠ A HANG MUST REPORT TOO: an await on a promise nothing resolves empties the event loop and Node exits 0 in silence,
// which a mutation runner reading stdout scores as SURVIVED (tests/plan_save.js, 2026-09-14).
let __finished = false;
process.on("beforeExit", () => {
  if (__finished) return;
  console.log("  FAIL 0. the suite stopped before finishing - something waited on an answer it was never given");
  console.log("\n1 CHECK(S) FAILED (stopped before finishing)");
  process.exitCode = 1;
});

const fs = require("fs");
const path = require("path");
const G = require("../static/js/geodesy.js");
const U = require("../static/js/units.js");
const S = require("../static/js/state.js");
const T = require("../static/js/turns.js");
const GEOM = require("../static/js/geometry.js");
// The run-time guard, for `guardStandoffM` - the planner/guard seam reads the GUARD's own
// constants, so this suite must hand punchOut the real module rather than a stand-in.
const GU = require("../static/js/guard.js");
const PS = require("../static/js/passage.js");
const C = require("../static/js/chart.js");

const ASV_HTML = process.env.ASV_HTML || path.join(__dirname, "..", "static", "asv.html");
const H = fs.readFileSync(ASV_HTML, "utf8").split("\r\n").join("\n");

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
function decl(re) {
  const m = H.match(re);
  if (!m) throw new Error("test setup: declaration " + re + " not found (renamed?)");
  return m[0];
}
// A throw in scenario SETUP is not inside a check, and a crash is not a catch: run setup through this and let the
// checks read the value (or the error) it hands back.
async function safely(fn) { try { return {v: await fn()}; } catch (e) { return {err: e}; } }

// ── the world ────────────────────────────────────────────────────────────────────────────────────────────────────
const O = { lat: 21.3, lon: -157.87 };
const FRAME = G.planeFrame(O);
const at = (x, y) => FRAME.fromEN(x, y);
const xy = (p) => { const q = FRAME.toEN(p); return Math.round(q.e) + "," + Math.round(q.n); };
// A dock polygon exactly as the ENC extract hands one over: lon/lat rings, a role, no properties needed.
function dock(x0, x1, y0, y1) {
  const ring = [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]].map(([x, y]) => { const p = at(x, y); return [p.lon, p.lat]; });
  return { role: "dock", cls: "PONTON", props: {}, geometry: { type: "Polygon", coordinates: [ring] } };
}
const FINGER = () => dock(24.5, 25.5, 100, 240);       // between runs 3 and 4, 100 m down past their north ends: past TRIM_MAX_M
const FINGER_NEAR = () => dock(24.5, 25.5, 185, 240);  // the same pier 10 m into the run ends - what the trim rung fixes
const FAR = () => dock(124.5, 125.5, 185, 240);         // the same pier, 100 m east of the pattern

const PAGE_FUNCS = ["punchOut", "lateKeeps", "currentPattern", "surveyPattern", "patSourceLines", "boundaryActive", "clipLine",
  "patStrikeKey", "strikeKeyChart", "punchSpeedSig", "activeStruck", "keptRuns", "distToRunM", "isStruckRun", "runMid", "extendLead", "runWithLeads", "patCoverSeg", "patCoverMid",
  "patIdentSeg", "trimEnd", "judgeJoin",
  // patClipBufM IS THE PLANNER/GUARD SEAM (2026-09-19) and punchOut calls it twice - for the
  // clip standoff and from patClipKey. Missing from this list it is a bare ReferenceError
  // inside the punch, which surfaces as "0 runs, 0 turns built" rather than as a crash -
  // and it caught patClipKey the same way the day the strike/clip split landed.
  "patClipBufM", "patClipKey",
  "bandWord",                                           // the #sp_hint band word (2026-11-04) - same trap as patClipBufM
  "makesWayKey", "slowestMakingWayKey", "setMsNow",     // the speed a turn is flown at (2026-09-26)
  "sogHull", "isSogKey",                                // which keys are ordered over the ground (2026-11-29): makesWayKey asks
  "patLeadTotal", "leadMetres", "leadInM", "leadOutM", "easeLsM", "roleSpeed", "roleSpeedMS", "depthRange",
  "kindsSummary", "emptyPunchRefusal", "isStepKey", "spdTxt", "spdAtTxt", "slowestSelectableKey", "punchRefusal", "patNoChartHere", "patPlaceKey", "punchUnfinishedSay", "commitPattern", "areaOnCard", "resetPattern", "updatePatReadout", "flushRepunch", "punchNow",
  "dropStruckFromPunch", "strikeSelectedRun", "scheduleRepunch", "applyWaterOffset",
  "patternWaypoints",                                    // commitPattern's lines and waypoints (2026-11-06)
  "patUnpunchedRuns",                                    // ... an un-punched pattern's runs (2026-11-28: an area's cell by cell)
  // the level a punch is cut at (2026-11-07): punchOut's liveCut reads punchWaterM, its summary punchLevelSay - the
  // patClipBufM trap again (missing, every punch here was "0 runs, 0 turns built"). The read itself is auto_clear 5b-5f's.
  "liveCut", "punchWaterM", "punchLevelSay", "fmtLevel",
  // ... and the start it is cut for (the survey window, 2026-11-19: none here - tests/survey_window.js's subject)
  "punchStartT", "cutWaits", "punchStartSay", "commitWaitsForStart", "surveyStartT", "surgeWhen", "clockHMS",
  // ... and the window's selection (phase 2: none here either - tests/survey_select.js's subject)
  "windowSelects", "punchHighNow", "deferPastDuration", "deferSay", "deferredFit", "deferredCutSay",
  // ... and Plan B's drawing (phase 3: none here, so every line of the drawing)
  "patSourceAll", "patOnlyIdx", "patSourceIdx"];
const PAGE_DECLS = [/^let areaList = null, [^;]*;/m, /^const NO_LEAD = [^;]*;/m, /^const LEAD_GIVE = [^;]*;/m, /^const MAX_SURVEY_LINES = [^;]*;/m,
  /^const DEFER_TIME_MAX = [^;]*;/m,
  /^const LEAD_MAX_M = [^;]*;/m, /^const REPUNCH_DELAY_MS = [^;]*;/m, /^const TIDE_REBUILD_M = [^;]*;/m, /^const TRIM_MAX_M = [^;]*;/m, /^const JUDGE_RUN_M = [^;]*;/m, /^const SPEED_ROLES = [^;]*;/m,
  /^const PUNCH_SLICE = [^;]*;/m];

function makeWorld(opts) {
  const o = opts || {};
  // A fake element per selector: what the page writes is what a check reads back.
  const els = {};
  const fakeEl = (id) => ({ id, textContent: "", value: "", disabled: false, title: "", style: {}, children: [],
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    appendChild(c) { this.children.push(c); return c; }, focus() {} });
  const $ = (s) => els[s] || (els[s] = fakeEl(s));
  const document = { activeElement: null, createElement: (t) => fakeEl(t), createTextNode: (t) => ({ textContent: t }) };
  const log = { banners: [], notes: [], saves: 0, violations: [] };
  const turnWithRetry = o.turnWithRetry ? o.turnWithRetry(T.turnWithRetry) : T.turnWithRetry;
  const joinBreaches = o.joinBreaches ? o.joinBreaches(T.joinBreaches) : T.joinBreaches;
  // eslint-disable-next-line no-new-func
  const W = new Function("G", "U", "S", "T", "PS", "C", "GU", "GEOM", "$", "document", "log", "turnWithRetry", "joinBreaches", "CO",
    "\"use strict\";\n"
    + "const {azTo, distTo, atDA, llEN, fromEN, toEN} = G; const {fmtDist, fmtDur} = U; const {V, nogo, sea} = S;\n"
    + "const {MAX_HALF_M, SKEW_LIMIT_DEG, minTurnRadiusM, shortenSeg, SPEED_CMD_LATENCY_S, easeOffered} = T;\n"
    // ⚠ THE REVERSAL GATE MEASURES THE CROSSING (2026-09-23), so the punch calls
    // acrossTrackM. This suite RUNS punchOut, and without the symbol the call was a bare
    // ReferenceError that punchOut's OWN catch swallowed - reported as "5 runs, 0 turns
    // built", a wrong ANSWER rather than a crash. `no turns` has to be read as `something
    // threw` until proved otherwise.
    + "const {acrossTrackM} = GEOM;\n"
    // judgeJoin reads a hull's in-gear slow-down (2026-10-03) - only when V.VESSEL carries one (17c)
    + "const {slowLaw, slowLeadM} = CO;\n"
    + "const {channelLaneRoute, channelSpanKeepouts, channelTurnKeepouts, junctionKnot, pruneJunctionKnots,"
    + " regionOrder, routeAround} = PS;\n"
    + "const {blocked, buildKeepouts, firstBlockAlong, legReasons, effectiveWaterOffset} = C;\n"
    // punchNow's punch pauses between joins (PUNCH_SLICE): one turn of the loop, as the page's own (auto_clear 51-52)
    + "const punchYield = () => new Promise((r) => setImmediate(r));\n"
    + PAGE_DECLS.map(decl).join("\n") + "\n"
    + "let pat = {A:null, B:null, C:null, align:0}, patDrag = null, patMoveLast = null, patClip = null, patLead = [], patTrim = [];\n"
    + "let patUnsafe = [], patRed = [], patJoined = false, patDropped = null, patFunnel = null, patRoutes = [], patTransits = [];\n"
    + "let patNoChart = null, patNoChartKey = null;\n"
    + "let turnSlowAt = {};\n"
    + "let patStruck = [], patStruckKey = null, patSel = null, patClipMemo = null, patRepunchT = null;\n"
    + "let punchInFlight = null, punchBusy = false, encShow = false, boundary = [], boundaryHoles = [], spFit = null, boundaryClosed = false;\n"
    + "let surveyBounded = false;\n"            // the Survey tab's switch (2026-10-16): no area here either way
    + "let planKind = null, asv = null;\n"
    + "const mission = {lines: [], waypoints: [], approach_radius_m: 1, speeds: {}, speed: 'survey'};\n"
    // (log.area: a read over the survey that did not land - 14f; its `ask` is refreshNogo's, handed back with why)
    + "const applyNogoControls = () => {}; const ensureNogoArea = async (ask) => (log.area ? log.area(ask) : true); const render = () => {};\n"
    + "const foldChartInk = () => {};             // no chart image in this world\n"
    // ⚠ AND THE CHART-READ STATE IT LEAVES BEHIND. patStrikeKey names the READ - its key
    // and its line/area counts - since 2026-09-22, so without this the key is a bare
    // ReferenceError inside the punch, which this world reports as "0 runs, 0 turns built"
    // rather than as a crash. Exactly the trap the note above patClipBufM records, and it
    // caught this the same day. Empty is the truthful value here: nothing is scanned.
    + "const chartInk = {key: null, lines: [], areas: [], detached: [], note: null, z: null, ms: 0, busy: false};\n"
    // The REAL guard bodies, not stubs: patClipBufM derives the clip standoff from the
    // guard's own constants, and a suite substituting its own would be testing a seam that
    // is closed only inside the test.
    + "const groundVel = GU.groundVel, guardStandoffM = GU.guardStandoffM;\n"
    + "const GUARD_HELM_S = GU.HELM_S;\n"
    + "const showBanner = (t) => log.banners.push(t); const flashNote = (t) => log.notes.push(t);\n"
    + "const setViolations = (r) => log.violations.push(r); const clearViolation = () => {};\n"
    + "const saveMission = () => { log.saves++; }; const recalcCommittedForSpeed = () => {};\n"
    + "const committedPatternInfo = () => null; const restoreStruckRuns = () => false;\n"
    // The survey table (sequenced surveys phase 2, 2026-10-02) is tests/survey_table.js's subject: inert here, and with
    // no survey being edited every Add to plan is the ordinary new survey this suite has always committed.
    + "let editingSv = null, cardSv = null; const renderSurveyTable = () => {}; const cardSurveyId = () => null;\n"
    // phase 3a: punchOut reads the Backwards flag (forwards here, as every punch in this suite has been)
    + "let patReverse = false; const runBackwards = (o) => o.slice().reverse().map(s => [s[1], s[0]]);\n"
    + "const surveySettingsNow = () => null; const replaceSurvey = () => {}; const surveyById = () => null;\n"
    + "const surveyLabel = () => '';\n"
    // THE BLOCKER CLEARING (2026-11-06) is tests/auto_clear.js's subject. Inert here: no hold is ever taken, so punchNow
    // cuts every punch at the live standoff and level as it always has, and no red hop is put to Upload's router - so a
    // red hop is left to Upload, exactly as check 7 has always asserted.
    + "const refreshPunchHold = () => null, punchCutNow = () => null, judgeRedHops = async () => {};\n"
    + "const heldCutAfterRead = () => null, releasePunchHold = () => {}, endClearing = () => {};\n"
    + "const stopClearingFor = () => {}, noteSurveyUpdated = () => {};\n"
    + "const renderClearRow = () => {};\n"
    // the survey window (2026-11-19): no start or duration on the card, and its tide strip inert
    + "let patStartT = null, patDurH = null, tideStrip = null; const renderTideStrip = () => {};\n"
    + "let depthSp = null, depthSpSeq = 0; const renderDepthSpacing = () => {}, renderDirMode = () => {};\n"   // the default spacing's note: tests/depth_spacing.js; the direction's: tests/line_direction.js
    + "let patDefer = null, patDeferTime = null, patDeferMemo = null;\n"
    + "let patOnly = null, patOutlineM = null, patPlanBName = ''; const showPlanBNote = () => {}; let patOutlineLowM = null, patOnlySig = null, patPlanBSay = ''; const planBDrawingCheck = () => false;\n"
    // no prediction read in this world (2026-11-07): every punch is cut at the water now, as it always was here
    + "let punchLevel = null; const refreshPunchLevel = async () => punchLevel, settlePunchLevel = async () => {};\n"
    + "const punchFlightOutgrewRead = async () => false, PUNCH_FLIGHT_REREAD = 2;   // the route re-read: auto_clear\n"
    + "const rebuildNogo = () => { nogo.builtOffset = sea.waterOffset; };   // the model's own rebuild is not under test\n"
    + PAGE_FUNCS.map(grab).join("\n")
    // The ladder exactly as punchOut asks it, over the model punchOut builds (a dock has no channel and no chart ink,
    // so koTurn is `ko`). turnMaxHalf is punchOut's own expression with GAP_LINES = 4.
    + "\nfunction askTurn(E, F, hE, hF){ const sp = currentPattern(); const dr = depthRange();"
    + " const ko = buildKeepouts(nogo.frame, nogo.enf, {min: Math.max(V.NOGO_MIN_DEPTH_M, dr.min), max: 0}, nogo.features);"
    + " const half = Math.max(MAX_HALF_M, sp.spacing*4.6/2 + 2);"
    + " return turnWithRetry(E, F, hE, hF, nogo.frame, ko, nogo.buffer, minTurnRadiusM(roleSpeed('turn')), half,"
    + " minTurnRadiusM('low'), easeLsM(), {spdKey: roleSpeed('turn'), approachM: 1}); }"
    // the moored-contact clip (2026-11-04): no contact ever stands in this world, so the punch clips
    // round an empty sea - stubbed shape-for-shape (a missing symbol here is the '0 runs, 0 turns'
    // swallow this file's own notes record); the clip's behavior is min_depth_floor 17c's
    + "\nfunction aisMooredClipKeepouts(){ return {polys: [], stale: false, note: null}; }"
    + "\nfunction aisClipSig(){ return \"\"; }"
    // The same ladder judged as punchOut judges it - onto E, across the join, off F, with the upload's walk.
    + "\nfunction askJoin(runK, runK1){ const dr = depthRange();"
    + " const ko = buildKeepouts(nogo.frame, nogo.enf, {min: Math.max(V.NOGO_MIN_DEPTH_M, dr.min), max: 0}, nogo.features);"
    + " const fly = {spdKey: roleSpeed('turn'), approachM: 1};"
    + " const t = askTurn(runK[1], runK1[0], azTo(runK[0], runK[1]), azTo(runK1[0], runK1[1]));"
    + " return judgeJoin(runK, runK1, t, nogo.frame, ko, nogo.buffer, fly); }"
    + "\nfunction model(){ const dr = depthRange();"
    + " return buildKeepouts(nogo.frame, nogo.enf, {min: Math.max(V.NOGO_MIN_DEPTH_M, dr.min), max: 0}, nogo.features); }"
    + "\nreturn { $, log, mission, punchOut, punchRefusal, commitPattern, updatePatReadout, resetPattern,"
    + " strikeSelectedRun, flushRepunch, patCoverMid, patCoverSeg, askTurn, askJoin, model,"
    + " get: () => ({pat, patClip, patRed, patJoined, patDropped, patTransits, patUnsafe, patRepunchT, patLead, patTrim, turnSlowAt}),"
    + " water: (m) => applyWaterOffset({ok: true, offset_m: m, stations: [{dist_km: 2}]}),"
    + " setPat: (A, B, Cc) => { pat = {A, B, C: Cc, align: 0}; },"
    + " select: (m) => { patSel = m; },"
    + " clearClip: () => { patClip = null; },"
    // the survey ✎ has loaded (21-21e): the page's own editingSv, which editSurvey sets and resetPattern clears
    + " setEdit: (id) => { editingSv = id; }, edit: () => editingSv,"
    + " setRed: (r, joined) => { patRed = r; patJoined = joined; },"
    + " pending: () => { patRepunchT = setTimeout(() => {}, 0); } };")(
    G, U, S, T, PS, C, GU, GEOM, $, document, log, turnWithRetry, joinBreaches, require("../static/js/coast.js"));
  // The vessel and the chart, as the page holds them.
  S.V.SPEED_KN = { low: 1.5, survey: 3.0, high: 6.0 };
  S.V.MAX_TURN_RATE_DEG_S = o.turnRate || 60;
  S.V.MIN_SURVEY_LINE_M = 0;
  S.V.NOGO_MIN_DEPTH_M = 1.0;
  Object.assign(S.nogo, { frame: FRAME, buffer: 3, enf: { land: true, depth: true, haz: true, area: false },
                          features: o.features || [FINGER()], band: "enc_harbor", note: "", ready: false });
  if (o.lead) { W.mission.lead_mode = "m"; W.mission.lead_in = o.lead; W.mission.lead_out = o.lead; }
  if (o.turnKey) W.mission.speeds = { turn: o.turnKey };
  W.setPat(at(0, 0), at(45, 200), at(10, 0));      // five lines, x = 0 .. 40
  return W;
}
// The remedies alone: the CAUSES may name the TURN speed (a turn the boat cannot track at it) without offering it.
const fixesOf = (r) => (r && r.text.includes("To fix: ")) ? r.text.split("To fix: ")[1].split(". Right-click")[0] : "none";
const turnsIn = (w) => w.get().patTransits.filter((t) => t && t.length).length;
const redOf = (list) => list.map((r) => (r.turn ? "TURN " : "HOP ") + r.run + "-" + (r.run + 1)
                                    + " " + r.why + (r.by ? " (" + r.by + ")" : "")).join("; ") || "none";
const redList = (w) => redOf(w.get().patRed);

(async () => {
  console.log("Add to plan and a reversal with no flyable turn:");

  // ── 1-4. THE REFUSAL, FROM A REAL PUNCH ──────────────────────────────────────────────────────────────────────────
  const red = makeWorld();
  const p1 = await safely(() => red.punchOut());
  const r1 = red.get();
  // What the PUNCH posted, before anything else can: check 4's commit posts the same refusal text, and a check that
  // read the whole log afterwards would be passed by the commit (mutation M20 walked through exactly that).
  const punchBanners = red.log.banners.slice(), punchHint = red.$("#sp_hint").textContent;
  check("1. a real punch past a finger pier: the turn from run 3 to run 4 is refused on every rung and recorded as a RED "
        + "REVERSAL with what refused it - and the other three turns are built",
        () => !p1.err && r1.patJoined && r1.patClip.length === 5 && r1.patRed.length === 1
              && r1.patRed[0].turn === true && r1.patRed[0].run === 3 && r1.patRed[0].why === "nogo"
              && r1.patRed[0].by === "a dock / pier" && turnsIn(red) === 3 && r1.patUnsafe.length === 1,
        () => (p1.err ? "punch threw: " + p1.err.message + "; " : "") + (r1.patClip || []).length + " runs, "
              + turnsIn(red) + " turns built; red: " + redList(red));

  const ref1 = red.punchRefusal();
  check("2. punchRefusal refuses it, names the pair and the pier, and offers only what can work: pull the line ends "
        + "back or strike a run - not the lead (tried at zero already), not the TURN speed or a wider spacing (a 10 m "
        + "pattern against a 2.1 m radius was never short of either)",
        () => ref1 && /^ADD TO PLAN REFUSED — 1 reversal\(s\) have NO FLYABLE TURN/.test(ref1.text)
              && /runs 3–4\)/.test(ref1.text) && /a dock \/ pier/.test(ref1.text)
              && /draw the box so those lines end short of what refused the turn/.test(ref1.text)
              && /strike off one of the two runs/.test(ref1.text)
              && !/lead/i.test(ref1.text) && !/TURN speed/.test(ref1.text) && !/widen/i.test(ref1.text)
              && ref1.short === "1 reversal(s) with no flyable turn (red)",
        () => ref1 ? ref1.text : "NOT REFUSED");

  red.updatePatReadout();
  const add = red.$("#sp_add"), note = red.$("#sp_refuse");
  check("3. the button is disabled with the reason as its tooltip, and the note under it carries the whole refusal "
        + "(that note is in the panel the controls window mirrors)",
        () => add.disabled === true && /^Refused: 1 reversal\(s\) with no flyable turn/.test(add.title)
              && note.textContent === (ref1 && ref1.text) && note.style.display === "",
        () => "disabled=" + add.disabled + "; title '" + add.title + "'; note shown=" + (note.style.display === ""));

  const c1 = await safely(() => red.commitPattern());
  const after1 = red.get();
  check("4. Add to plan over that punch changes NOTHING: no line, no waypoint, no save - the banner says why, a note "
        + "says it was not added, and the pattern is still there to fix",
        () => !c1.err && red.mission.lines.length === 0 && red.mission.waypoints.length === 0 && red.log.saves === 0
              && red.log.banners.includes(ref1.text) && red.log.notes.some((n) => /^Not added to the plan — 1 reversal/.test(n))
              && after1.pat.A && after1.patClip && after1.patClip.length === 5,
        () => (c1.err ? "commit threw: " + c1.err.message + "; " : "") + red.mission.lines.length + " lines, "
              + red.mission.waypoints.length + " waypoints, " + red.log.saves + " saves; notes: "
              + (red.log.notes.join(" | ") || "none"));

  // ── 5. THE ACCEPTANCE CASE ───────────────────────────────────────────────────────────────────────────────────────
  const clear = makeWorld({ features: [FAR()] });
  await safely(() => clear.punchOut());
  clear.updatePatReadout();
  const okRef = clear.punchRefusal();
  const clearAdd = { disabled: clear.$("#sp_add").disabled, title: clear.$("#sp_add").title,
                     note: clear.$("#sp_refuse").style.display, hint: clear.$("#sp_hint").textContent };
  const c5 = await safely(() => clear.commitPattern());
  const turnPts = clear.mission.waypoints.filter((p) => p.turn).length;
  check("5. the same pattern with the pier 100 m away: nothing red, the button enabled with its plain tooltip, and Add "
        + "to plan commits all five runs with their four turns",
        () => okRef === null && clearAdd.disabled === false
              && /^Add the pattern to the plan/.test(clearAdd.title) && clearAdd.note === "none"
              && !c5.err && clear.mission.lines.length === 5 && turnPts > 0 && clear.log.saves === 1,
        () => "refusal " + (okRef ? okRef.short : "none") + "; " + clear.mission.lines.length + " lines, "
              + clear.mission.waypoints.length + " waypoints (" + turnPts + " turn points)");

  // ── 6. A REMEDY THE REFUSAL OFFERS, AND THE RE-PUNCH THAT LIFTS IT ────────────────────────────────────────────────
  // Striking run 3 re-phases the serpentine: run 2 now turns onto run 4 at the SOUTH end, and run 4 onto run 5 at the
  // north end, clear of the finger. (Striking run 4 would not do: run 3 would reverse onto run 5 across the same pier.)
  const fix = makeWorld();
  await safely(() => fix.punchOut());
  fix.select({ ...fix.patCoverMid(2), length: 190 });
  const struck = fix.strikeSelectedRun();
  const f6 = await safely(() => fix.flushRepunch());
  const g6 = fix.get();
  check("6. striking one of the two runs and re-punching clears the red - the refusal is rebuilt from scratch on every "
        + "punch, so a fixed pair stops refusing - and Add to plan then commits the four runs left",
        () => struck && !f6.err && g6.patClip.length === 4 && g6.patRed.length === 0 && fix.punchRefusal() === null
              && (fix.updatePatReadout(), fix.$("#sp_add").disabled === false),
        () => (f6.err ? "re-punch threw: " + f6.err.message + "; " : "") + (g6.patClip || []).length
              + " runs after the strike; red: " + redList(fix));
  const c6 = await safely(() => fix.commitPattern());
  check("6b. ... and the commit goes through",
        () => !c6.err && fix.mission.lines.length === 4 && fix.mission.waypoints.some((p) => p.turn),
        () => fix.mission.lines.length + " lines committed");

  // ── 7. A RED HOP DOES NOT REFUSE ────────────────────────────────────────────────────────────────────────────────
  // Two cells split by a 6 km-wide block of land: the hop between them has no straight leg and no detour inside the
  // punch's search window. Upload's legPath searches wider, and refuses the upload itself if it cannot route it.
  const hop = makeWorld({ features: [{ role: "land", props: {}, geometry: { type: "Polygon", coordinates: [
    [[-3000, 1000], [3000, 1000], [3000, 2000], [-3000, 2000], [-3000, 1000]].map(([x, y]) => { const p = at(x, y); return [p.lon, p.lat]; })] } }] });
  hop.setPat(at(0, 0), at(45, 3000), at(10, 0));
  const p7 = await safely(() => hop.punchOut());
  const h7 = hop.get();
  hop.updatePatReadout();
  const enabled7 = hop.$("#sp_add").disabled === false;
  const c7 = await safely(() => hop.commitPattern());
  check("7. a punch whose only red is a HOP between two cells is NOT refused: it is recorded as a hop, the button stays "
        + "enabled, and Add to plan commits (Upload routes that hop again)",
        () => !p7.err && h7.patRed.length === 1 && h7.patRed[0].turn === false && h7.patRed[0].by === "land"
              && enabled7 && !c7.err && hop.mission.lines.length === 10,
        () => (p7.err ? "punch threw: " + p7.err.message + "; " : "") + (h7.patClip || []).length + " runs; red: "
              + redOf(h7.patRed) + "; button enabled: " + enabled7 + "; committed " + hop.mission.lines.length + " lines");
  // (2026-11-06: the words now say the hop is put to Upload's own router, and what each answer does - tests/auto_clear.js
  //  drives the asking; a punch run directly, as here, is never asked, and passes as before.)
  check("7b. ... and the punch's own banner says what happens to the hop, instead of the old claim that the boat "
        + "would cross the obstacle",
        () => hop.log.banners.some((b) => /1 hop\(s\) between runs are blocked by land with no detour found here/.test(b)
                                          && /Each is put to Upload's own router now/.test(b)
                                          && /one it cannot route either keeps the pattern out of the plan/.test(b)
                                          && !/would cross/.test(b)),
        () => hop.log.banners.slice(-1)[0] || "no banner");

  // ── 8. A PUNCH THAT STOPS PART-WAY ──────────────────────────────────────────────────────────────────────────────
  // ⚠ AFTER A GOOD ONE. A world whose FIRST punch fails starts with patJoined false anyway, so it cannot tell "cleared
  // at the start of every punch" from "never set": the clean punch first is what makes the failure mean something.
  let calls = 0, failAt = -1;
  const half = makeWorld({ features: [FAR()],
    turnWithRetry: (real) => (...a) => { if (++calls === failAt) throw new Error("a turn that could not be built"); return real(...a); } });
  await safely(() => half.punchOut());
  const joinedFirst = half.get().patJoined, refFirst = half.punchRefusal();
  failAt = calls + 2;                                // the second turn of the NEXT punch throws
  await safely(() => half.punchOut());
  const ref8 = half.punchRefusal();
  const c8 = await safely(() => half.commitPattern());
  check("8. a clean punch, then one that throws half way through the joins: the second is refused as unfinished - on a "
        + "pattern with nothing red - and commits nothing",
        () => joinedFirst === true && refFirst === null && half.get().patJoined === false && half.get().patClip
              && ref8 && /stopped part-way/.test(ref8.text) && !c8.err && half.mission.waypoints.length === 0,
        () => "first punch joined=" + joinedFirst + "; second: " + (ref8 ? ref8.short : "NOT REFUSED") + ", "
              + half.get().patTransits.length + " of 4 joins built; " + half.mission.waypoints.length + " waypoints");
  failAt = -1;                                       // the next punch finishes
  await safely(() => half.punchOut());
  check("8b. ... and the next punch that finishes lifts it",
        () => half.get().patJoined === true && half.punchRefusal() === null,
        () => "joined=" + half.get().patJoined);

  // ── 9. ASKED AFTER THE PENDING RE-PUNCH, NOT BEFORE ───────────────────────────────────────────────────────────────
  // The button's state belongs to the LAST punch. With a re-punch pending, the plan Add to plan commits is the one that
  // re-punch produces - and here that one has the pier in it.
  const late = makeWorld({ features: [FAR()] });
  await safely(() => late.punchOut());
  late.updatePatReadout();
  const enabledBefore = late.$("#sp_add").disabled === false;
  S.nogo.features = [FINGER()];                     // the chart changed; a re-punch is due
  late.pending();
  const c9 = await safely(() => late.commitPattern());
  check("9. with the button enabled and a re-punch pending, Add to plan runs the re-punch FIRST, finds the red reversal "
        + "it produces, and commits nothing",
        () => enabledBefore && !c9.err && late.get().patRed.length === 1 && late.mission.waypoints.length === 0
              && late.log.notes.some((n) => /^Not added/.test(n)),
        () => "enabled before: " + enabledBefore + "; red after the flush: " + redList(late) + "; "
              + late.mission.waypoints.length + " waypoints");

  // ── 10. KEYED ON THE LIVE PUNCH ─────────────────────────────────────────────────────────────────────────────────
  const moved = makeWorld();
  await safely(() => moved.punchOut());
  const hadRed = moved.get().patRed.length, hint10 = moved.$("#sp_hint").textContent;
  moved.clearClip();                                 // what every corner move, setting change and chart change does
  const stillHeld = moved.get().patRed.length, ref10 = moved.punchRefusal();   // before the commit resets them
  const c10 = await safely(() => moved.commitPattern());
  check("10. once the punch is gone (a corner moved), a stale red list refuses nothing: the un-punched pattern commits "
        + "its five drawn lines as it always has",
        () => hadRed === 1 && stillHeld === 1 && ref10 === null
              && !c10.err && moved.mission.lines.length === 5 && !moved.mission.waypoints.some((p) => p.turn),
        () => "red before " + hadRed + ", still held " + stillHeld + ", refusal " + (ref10 ? ref10.short : "none") + "; committed "
              + moved.mission.lines.length + " lines; punch said: " + hint10.slice(0, 80));

  // ── 11. A LEAD NEVER GETS OFFERED ───────────────────────────────────────────────────────────────────────────────
  const lead = makeWorld({ lead: 20 });
  await safely(() => lead.punchOut());
  const ref11 = lead.punchRefusal();
  check("11. with a 20 m lead-in and lead-out the same pair is still refused (the give-way ladder tried it at zero) - "
        + "and the refusal does not tell the operator to shorten the lead",
        () => lead.get().patRed.length === 1 && lead.get().patRed[0].run === 3 && ref11 && !/lead/i.test(ref11.text),
        () => "red: " + redList(lead) + (ref11 ? "; mentions a lead: " + /lead/i.test(ref11.text) : "; NOT REFUSED"));

  // ── 12. THE CONDITIONAL REMEDIES ────────────────────────────────────────────────────────────────────────────────
  // Driven through punchRefusal's own arithmetic on the vessel model, with the red list as a punch would leave it.
  const track = makeWorld({ features: [FAR()] });
  await safely(() => track.punchOut());
  track.setRed([{ run: 2, turn: true, why: "track", by: null }], true);
  const t12 = track.punchRefusal();
  const slowTrack = makeWorld({ features: [FAR()], turnKey: "low" });
  await safely(() => slowTrack.punchOut());
  slowTrack.setRed([{ run: 2, turn: true, why: "track", by: null }], true);
  const s12 = slowTrack.punchRefusal();
  const tight = makeWorld({ features: [FAR()], turnRate: 5 });     // 24.7 m radius at 3 kn: every turn a teardrop
  await safely(() => tight.punchOut());
  tight.setRed([{ run: 2, turn: true, why: "nogo", by: "a dock / pier" }], true);
  const w12 = tight.punchRefusal();
  const chan = makeWorld({ features: [FAR()] });
  await safely(() => chan.punchOut());
  chan.setRed([{ run: 2, turn: true, why: "nogo", by: "a navigation channel" }], true);
  const n12 = chan.punchRefusal();
  check("12. a turn the boat could not TRACK offers the low TURN speed (unless it is already low); a teardrop plan "
        + "offers the spacing a semicircle needs; a turn a navigation channel refused offers the standoff - and none "
        + "of them is offered where it cannot help",
        () => t12 && /set the TURN speed to low/.test(fixesOf(t12)) && /1 where a loop fits on paper but the boat/.test(t12.text)
              && !/widen/.test(fixesOf(t12))
              && s12 && !/TURN speed/.test(fixesOf(s12))
              && w12 && /widen the spacing to 50 m/.test(fixesOf(w12)) && !/TURN speed/.test(fixesOf(w12))
              && n12 && /end the lines about 6 m short of the navigation channel/.test(fixesOf(n12))
              && !/navigation channel/.test(fixesOf(t12)),
        () => "track: " + fixesOf(t12) + " | low already: " + fixesOf(s12) + " | teardrop: " + fixesOf(w12)
              + " | channel: " + fixesOf(n12));

  // ── 13. THE PUNCH'S OWN WORDS ───────────────────────────────────────────────────────────────────────────────────
  const hint = punchHint;
  check("13. the red punch's banner IS the refusal, and its summary line counts the refused reversal apart and says "
        + "the pattern is not ready - never 'Add to plan.'",
        () => punchBanners.length === 1 && punchBanners[0].startsWith(ref1.text)
              && /, 1 reversal\(s\) with NO flyable turn \(red\)/.test(hint)
              && /NOT READY for the plan — the note under Add to plan says why\.$/.test(hint) && !/\. Add to plan\.$/.test(hint)
              && /\. Add to plan\.$/.test(clearAdd.hint),
        () => hint.slice(0, 40) + " ... " + hint.slice(-90));

  // ── 14. A PUNCH THE TIDE THROWS AWAY ─────────────────────────────────────────────────────────────────────────────
  // applyWaterOffset drops the punch when the level moves (since 2026-11-07: when the move rebuilds the guard's chart, or
  // the water falls TIDE_REBUILD_M under the level it was cut at - a station update moves it a few centimeters) - and until
  // 2026-09-16 it did only that: the next readout lifted the refusal and Add to plan committed the pattern UN-punched.
  // Found on the live check, where one tide update and one chart click turned a punch refused for 15 reversals into a
  // committed plan of 23 unclipped lines with no turns at all.
  S.sea.waterOffset = 0; S.nogo.builtOffset = 0;
  const tide = makeWorld({ features: [FAR()] });
  await safely(() => tide.punchOut());
  const cleanBefore = tide.punchRefusal() === null && tide.get().patClip !== null;
  tide.water(0.34);
  const g14 = tide.get(), ref14 = tide.punchRefusal();
  const btn14 = { disabled: tide.$("#sp_add").disabled, note: tide.$("#sp_refuse").textContent,
                  hint: tide.$("#sp_hint").textContent };
  const c14 = await safely(() => tide.commitPattern());
  check("14. a CLEAN punch the tide throws away (a station update, +0.34 m) is not swapped for the un-punched pattern: "
        + "the button and the note say so the moment it happens, and Add to plan commits nothing",
        // (2026-11-07) a rise drops it only because it rebuilds the guard's chart (0.34 m from the level it was built at);
        // a rise that does not is kept (auto_clear 5e, 45c), so the words say which it was
        () => cleanBefore && g14.patClip === null
              && /^the water level moved \(\+0\.00 m to \+0\.34 m\) and the guard's chart was rebuilt at it$/.test(g14.patDropped)
              && ref14 && /UN-punched/.test(ref14.text) && /Punch Out again\.$/.test(ref14.text)
              && btn14.disabled === true && btn14.note === ref14.text
              && /or Punch Out again\.$/.test(btn14.hint) && !/Add to plan/.test(btn14.hint)
              && !c14.err && tide.mission.lines.length === 0 && tide.mission.waypoints.length === 0,
        () => "dropped: " + g14.patDropped + "; button disabled " + btn14.disabled + "; hint '"
              + btn14.hint.slice(-40) + "'; " + tide.mission.lines.length + " lines committed");
  await safely(() => tide.punchOut());
  const back = tide.get();
  tide.water(0.34);                                  // the same level again: nothing moved, nothing is dropped
  const kept = tide.get().patClip !== null;
  tide.clearClip();                                  // then the operator moves a corner
  const c14b = await safely(() => tide.commitPattern());
  check("14b. ... Punch Out again clears it, a reading at the same level drops nothing, and after an operator's own "
        + "change the un-punched pattern is theirs to add, as it always was",
        () => back.patClip && back.patDropped === null && kept && !c14b.err && tide.mission.lines.length === 5
              && !tide.mission.waypoints.some((p) => p.turn),
        () => "after the re-punch dropped=" + back.patDropped + "; same-level reading kept the punch: " + kept
              + "; committed " + tide.mission.lines.length + " lines");
  const rst = makeWorld({ features: [FAR()] });
  await safely(() => rst.punchOut());
  rst.water(0.5);
  const refR = rst.punchRefusal();
  rst.resetPattern();
  rst.setPat(at(0, 0), at(45, 200), at(10, 0));      // a new pattern, never punched
  const c14c = await safely(() => rst.commitPattern());
  check("14c. ... and Reset clears it too: a new pattern drawn after it is not refused for the old one's punch",
        () => refR && /\(\+0\.34 m to \+0\.50 m\)/.test(refR.text) && rst.get().patDropped === null
              && !c14c.err && rst.mission.lines.length === 5,
        () => "refused before the reset: " + (refR ? refR.short : "no") + "; committed after it: "
              + rst.mission.lines.length + " lines");
  const never = makeWorld({ features: [FAR()] });   // a pattern nobody punched
  never.water(0.62);
  const neverDropped = never.get().patDropped;
  const c14d = await safely(() => never.commitPattern());
  check("14d. a tide update with NO punch on the chart records nothing - there were no runs to throw away - and the "
        + "un-punched pattern still commits",
        () => neverDropped === null && !c14d.err && never.mission.lines.length === 5,
        () => "dropped=" + neverDropped + "; committed " + never.mission.lines.length + " lines");
  const bare = makeWorld({ features: [FAR()] });
  await safely(() => bare.punchOut());
  bare.water(0.45);                                  // a FALL under the +0.62 m it was cut at (a rise of 0.08 m keeps it now)
  const refBare = bare.punchRefusal();
  S.nogo.features = [];                              // the re-punch finds no chart at all
  await safely(() => bare.punchOut());
  const bareBanner = bare.log.banners.slice(-1)[0] || "";
  const c14e = await safely(() => bare.commitPattern());
  S.nogo.features = [FAR()];
  check("14e. ... and a re-punch that finds NO chart is that punch's own answer: its banner says the lines were not "
        + "trimmed, and the refusal the tide left behind is gone",
        () => refBare && /found no ENC coverage/.test(bareBanner) && bare.get().patDropped === null
              && !c14e.err && bare.mission.lines.length === 5,
        () => "refused after the tide: " + !!refBare + "; banner: " + bareBanner.slice(0, 60) + "; committed "
              + bare.mission.lines.length + " lines");
  // 14f (2026-11-16, the chart read's bound). A READ OVER THE SURVEY THAT DID NOT LAND - given up for no answer, or refused
  // for its size - keeps the model of the water already read (refreshNogo), whose note is about OTHER water: the punch says
  // the read's own cause, trims nothing, and a read given up is asked for again by punching again.
  const gave = makeWorld({ features: [FAR()] });
  gave.log.area = (ask) => { ask.failed = "the console gave no answer it could use to the chart read (unanswered in 30 min)"; ask.late = true; return false; };
  await safely(() => gave.punchOut());
  const gaveB = gave.log.banners.slice(-1)[0] || "", gaveH = gave.$("#sp_hint").textContent;
  const big = makeWorld({ features: [FAR()] });
  big.log.area = (ask) => { ask.failed = "it would take 120 tiles"; ask.late = false; return false; };
  await safely(() => big.punchOut());
  const bigB = big.log.banners.slice(-1)[0] || "";
  // ... and a read given up for a cause the console does NOT go on reading through (the network: nothing reached it) says
  // only to punch again - the "goes on reading" is a timeout's alone (lateKeeps; the 2026-11-16 review, finding 4)
  const net = makeWorld({ features: [FAR()] });
  net.log.area = (ask) => { ask.failed = "the console gave no answer it could use to the chart read (the console could not be reached)"; ask.late = true; return false; };
  await safely(() => net.punchOut());
  const netB = net.log.banners.slice(-1)[0] || "";
  check("14f. a punch whose read over the survey did NOT LAND (given up, or too big) says the read's own cause, trims "
        + "nothing - not 'no ENC coverage' with the kept model's note - and a given-up read is asked for by punching again "
        + "(the console reading on only where the read timed out)",
        () => /^Punch Out: the chart could not be read over the survey \(the console gave no answer it could use to the chart read \(unanswered in 30 min\)\) — survey lines were NOT trimmed\. Punch Out again to ask for it again - the console goes on reading it meanwhile, and keeps what it reads\.$/.test(gaveB)
              && gave.get().patClip === null       // (the hint is the readout's again by the end, as on every path that trims nothing)
              && /^Punch Out: the chart could not be read over the survey \(it would take 120 tiles\) — survey lines were NOT trimmed\.$/.test(bigB)
              && /^Punch Out: the chart could not be read over the survey \(.*could not be reached\)\) — survey lines were NOT trimmed\. Punch Out again to ask for it again\.$/.test(netB),
        () => JSON.stringify({ gave: gaveB, hint: gaveH, clip: gave.get().patClip, big: bigB, net: netB }));
  S.sea.waterOffset = 0;

  // ── 15. THE TRIM RUNG (Andy, 2026-09-24): "incrementally shorten each line on the threat side by 1 m until the
  // failure disappears". The pier that used to be checks 1-4's refusal reaches 10 m down past the north ends of runs 3
  // and 4. Pulling both ends back frees the turn water; the rung does it a meter at a time and keeps the FIRST step that
  // flies. So the check re-asks the ladder ONE METER LONGER than what shipped, through the punch's own model, and expects
  // a refusal there - the trim is minimal, not merely sufficient - and asks it AT what shipped as the control.
  // makeWorld writes the SHARED S.nogo (features included), so each world is punched before the next is made - two
  // made together would both punch against whichever pier was set last.
  const clean = makeWorld({ features: [FAR()] });
  await safely(() => clean.punchOut());
  const r15c = clean.get();
  const near = makeWorld({ features: [FINGER_NEAR()] });
  const p15 = await safely(() => near.punchOut());
  const r15 = near.get();
  const hint15 = near.$("#sp_hint").textContent;   // the punch's own summary - updatePatReadout rewrites it
  near.updatePatReadout();
  const ref15 = near.punchRefusal();
  const northOf = (seg) => Math.max(FRAME.toEN(seg[0]).n, FRAME.toEN(seg[1]).n);
  const southOf = (seg) => Math.min(FRAME.toEN(seg[0]).n, FRAME.toEN(seg[1]).n);
  const trim = (k) => (r15.patTrim && r15.patTrim[k]) || { in: 0, out: 0 };
  const s15 = trim(2).out;
  const same = (a, b) => Math.abs(a - b) < 0.05;
  const untouched = [0, 1, 4].every((k) => r15.patClip && r15c.patClip && same(northOf(r15.patClip[k]), northOf(r15c.patClip[k]))
                                          && same(southOf(r15.patClip[k]), southOf(r15c.patClip[k])) && !trim(k).in && !trim(k).out);
  const hE15 = r15.patClip ? G.azTo(r15.patClip[2][0], r15.patClip[2][1]) : 0;
  const hF15 = r15.patClip ? G.azTo(r15.patClip[3][0], r15.patClip[3][1]) : 0;
  // Through askJoin - the ladder AND the walk that judges it (judgeJoin) - because the judge can be what
  // moved the trim the last meter, and a ladder-only re-ask would then fly a pair the punch refused.
  const run3L = r15.patClip ? [r15.patClip[2][0], G.atDA(r15.patClip[2][1], 1, hE15)] : null;
  const run4L = r15.patClip ? [G.atDA(r15.patClip[3][0], 1, G.azTo(r15.patClip[3][1], r15.patClip[3][0])), r15.patClip[3][1]] : null;
  const askShipped = r15.patClip ? near.askJoin(r15.patClip[2], r15.patClip[3]) : {};
  const askLonger = run3L ? near.askJoin(run3L, run4L) : {};
  check("15. a pier 10 m into the north ends of runs 3 and 4: the turn is refused on every rung, then both ends are pulled "
        + "back a meter at a time until it flies - equal trims at the turn end only, the south ends and the other runs "
        + "untouched, nothing red, four turns, Add to plan enabled, and the punch summary names it",
        () => !p15.err && ref15 === null && r15.patRed.length === 0 && turnsIn(near) === 4 && r15.patClip.length === 5
              && s15 >= 1 && trim(3).in === s15 && trim(2).in === 0 && trim(3).out === 0 && untouched
              && Math.abs(northOf(r15.patClip[2]) - (northOf(r15c.patClip[2]) - s15)) < 0.3
              && Math.abs(northOf(r15.patClip[3]) - (northOf(r15c.patClip[3]) - s15)) < 0.3
              && same(southOf(r15.patClip[2]), southOf(r15c.patClip[2])) && same(southOf(r15.patClip[3]), southOf(r15c.patClip[3]))
              && near.$("#sp_add").disabled === false
              && hint15.includes("1 reversal(s) had line ends pulled back (up to " + s15 + " m) to fit the turn water"),
        () => (p15.err ? "punch threw: " + p15.err.message + "; " : "") + "trims run3=" + JSON.stringify(trim(2)) + " run4="
              + JSON.stringify(trim(3)) + "; north ends " + (r15.patClip ? northOf(r15.patClip[2]).toFixed(1) + "/" + northOf(r15.patClip[3]).toFixed(1) : "-")
              + " vs clean " + (r15c.patClip ? northOf(r15c.patClip[2]).toFixed(1) : "-") + "; red: " + redList(near)
              + "; refusal " + (ref15 ? ref15.short : "none") + "; hint: " + hint15.slice(0, 160));
  check("15b. ... and the trim is MINIMAL: the same ladder, through the punch's own model, refuses the pair one meter "
        + "longer than what shipped, and flies it at what shipped (the control)",
        () => !!askShipped.pts && !askLonger.pts,
        () => "at shipped: " + (askShipped.pts ? askShipped.kind : "REFUSED " + askShipped.why) + "; one meter longer: "
              + (askLonger.pts ? "FLIES (" + askLonger.kind + ")" : "refused " + askLonger.why));
  // The refusal world (checks 1-4) is the same pier reaching 100 m into the runs: past TRIM_MAX_M, so the rung gives up
  // and the pair stays red - and it gives NOTHING when it gives up, or the plan would lose coverage for no turn.
  check("15c. past the cap the pair is still refused (checks 1-4) and NO end was pulled back for it",
        () => r1.patRed.length === 1 && r1.patTrim && r1.patTrim.length === 5 && r1.patTrim.every((T) => !T.in && !T.out),
        () => "trims: " + JSON.stringify(r1.patTrim));
  // ── 16. WHAT THE PUNCH PRESENTS, THE UPLOAD ACCEPTS (2026-09-24). The route this punch would commit - runs
  // and joins in order, the join points flagged `turn` as commitPattern flags them - walked by the upload's own
  // cornerSlowPlan over the punch's model at the speeds the run commands (this world's roles all resolve to
  // survey, 3 kn): no corner unanswered, none even to slow. Before judgeJoin the ladder alone certified the
  // joins and the upload's walk then flagged six of Andy's as breaching "EVEN AT THE LOW SPEED".
  const walk16 = [];
  r15.patClip.forEach((seg, k) => { walk16.push(seg[0], seg[1]);
    (r15.patTransits[k] || []).forEach((p) => walk16.push({ lat: p.lat, lon: p.lon, turn: true })); });
  const keyAt16 = () => "survey";                 // every role resolves to survey in this world (3 kn)
  const cs16 = await T.cornerSlowPlan(walk16, FRAME, near.model(), 3, "high", "low", { approachM: 1 }, keyAt16);
  check("16. the route this punch presents, walked by the upload's own cornerSlowPlan at the commanded speeds: "
        + "no corner unanswered and none to slow",
        () => walk16.length >= 12 && cs16.unanswered.length === 0 && cs16.slow.length === 0,
        () => walk16.length + " route points; slow=[" + cs16.slow + "] unanswered=[" + cs16.unanswered + "]");

  // ── 15d. A STRIKE STILL FINDS A TRIMMED RUN. The strike list holds CLIP midpoints (keptRuns), so the midpoint that
  // names run 3 must not move when its north end is pulled back - while the LINES card's coverage (patCoverSeg) must.
  const id3 = near.patCoverMid(2), cov3 = near.patCoverSeg(2);
  const idN = FRAME.toEN(id3).n, covN = northOf(cov3);
  near.select({ ...id3, length: 190 });
  const struck15 = near.strikeSelectedRun();
  const f15 = await safely(() => near.flushRepunch());
  const g15 = near.get();
  check("15d. run 3's identity midpoint stays the CLIP's (y 100) while its coverage ends short - and striking it by that "
        + "midpoint applies on the re-punch: four runs left, nothing red",
        () => Math.abs(idN - 100) < 0.6 && Math.abs(covN - (195 - s15)) < 0.3
              && struck15 && !f15.err && g15.patClip.length === 4 && g15.patRed.length === 0,
        () => "identity y=" + idN.toFixed(1) + ", coverage north y=" + covN.toFixed(1) + " (trim " + s15 + "); "
              + (f15.err ? "re-punch threw: " + f15.err.message + "; " : "") + (g15.patClip || []).length + " runs after the strike; red: "
              + redList(near));

  // ── 17. THE JUDGE IS WIRED, AND ITS LOW RETRY IS THE UPLOAD'S (2026-09-24). The real walk agrees with the
  // ladder in every world this suite has - which is what 16 says and is the point - so the WIRING is pinned with
  // a stand-in walk handed to the world: one that refuses any join flown faster than low and accepts it at low.
  // Every join must then ship marked `slow` (the run commands low there), nothing red, and the walk must have been
  // asked with the upload's own corner window - the plan's fastest speed (high, 6 kn here), never the turn speed.
  const lowMs17 = 1.5 * 0.514444, seen17 = { caps: [], calls: 0, lateSeen: false };
  const stub17 = () => (local, ref, ko, buf, msAt, fly, cap) => {
    seen17.calls++; seen17.caps.push(cap);
    // the leg into the first join vertex (2): at the turn speed it refuses; the late-low profile is what
    // pass 2 flies, so a retry that is low from the leg's first meter must NOT pass (traveled 0 -> still turn ms)
    const atStart = msAt(2, 0, 0), later = msAt(2, 50, 0);
    if (atStart > lowMs17 + 0.01 && later <= lowMs17 + 0.01) seen17.lateSeen = true;
    return (later > lowMs17 + 0.01) ? [2] : [];
  };
  const w17 = makeWorld({ features: [FAR()], joinBreaches: stub17 });
  w17.mission.speeds = { transit: "high" };   // the fastest role is HIGH (6 kn): the corner window the upload sizes by
  const p17 = await safely(() => w17.punchOut());
  const r17 = w17.get();
  check("17. every join the ladder built goes through the judge: refused at the turn speed and accepted at low by "
        + "the stand-in, all four ship marked slow, nothing red - and the judge asked with the plan's fastest speed "
        + "as the corner window, and flew the retry late",
        () => !p17.err && r17.patRed.length === 0 && turnsIn(w17) === 4
              && [0, 1, 2, 3].every((k) => r17.turnSlowAt[k] === true) && seen17.calls >= 8
              && seen17.caps.every((c) => Math.abs(c - 6.0 * 0.514444) < 1e-6) && seen17.lateSeen,
        () => (p17.err ? "punch threw: " + p17.err.message + "; " : "") + "slowAt=" + JSON.stringify(r17.turnSlowAt)
              + " red=" + r17.patRed.length + " calls=" + seen17.calls + " caps=" + [...new Set(seen17.caps.map((c) => c.toFixed(3)))]
              + " late=" + seen17.lateSeen);
  // 17b. A JOIN THE WALK REFUSES AT LOW TOO is refused as `track`, the trim rung gets its turn (and cannot
  // help - the stand-in refuses whatever the ends are), and the pair is red with the trim given back.
  const w17b = makeWorld({ features: [FAR()], joinBreaches: () => () => [2] });
  const p17b = await safely(() => w17b.punchOut());
  const r17b = w17b.get();
  const ref17b = w17b.punchRefusal();
  check("17b. a join the walk refuses at low as well is red as `track`, named as the hull entering the buffer "
        + "along the loop, and no end was pulled back for it",
        () => !p17b.err && r17b.patRed.length === 4 && r17b.patRed.every((r) => r.turn && r.why === "track")
              && !!ref17b && /flown along it at the TURN speed, enters the buffer/.test(ref17b.text)
              && r17b.patTrim.every((T) => !T.in && !T.out),
        () => (p17b.err ? "punch threw: " + p17b.err.message + "; " : "") + "red: " + redList(w17b)
              + "; trims " + JSON.stringify(r17b.patTrim) + "; refusal " + (ref17b ? ref17b.short : "none"));

  // ── 17c. A HULL THAT SLOWS IN GEAR IS JUDGED ONTO THE JOIN FROM WHERE THE LEAD BEGINS (2026-10-03). The governor
  // commands a slower join's speed where her in-gear cut must begin (leadSpeedKey), so judgeJoin walks the run-in from
  // that far up the line - 30 m plus her in-gear run from survey to LOW, 42.7 m on the DriX - hands the walk the join's
  // plan targets so it flies the same lead, and flies the LOW retry as LOW from the lead rather than withheld at the
  // start of each join leg (in gear each withholding ended the cut and restarted the dead time). A stand-in turn and
  // walk record what the judge asked; the small hull, with no law, is the control: 30 m, no targets, withheld.
  {
    const askOf = async (withLaw) => {
      const seen = { backs: [], legMs: [], withheld: [], targets: [] };
      const KNs = 0.514444;
      const w = makeWorld({ features: [FAR()],
        turnWithRetry: () => (E, Fp) => ({ kind: "arc", pts: [G.atDA(E, 6, 90), G.atDA(Fp, 6, 90)] }),
        joinBreaches: () => (local, ref, ko, buf, msAt, fly, cap, legMs) => {
          seen.backs.push(G.distTo(local[0], local[1]));
          seen.legMs.push(typeof legMs === "function");
          seen.withheld.push(msAt(2, 0, 0) !== msAt(2, 50, 0));
          seen.targets.push(msAt(2, 50, 0));
          return (msAt(2, 50, 0) > S.V.SPEED_KN.low * KNs + 0.01) ? [2] : [];     // refuse at the turn speed: the retry runs
        } });
      w.mission.speeds = { transit: "high", turn: "survey", survey: "survey" };
      const vSaved = S.V.VESSEL, kSaved = S.V.SPEED_KN;
      try {
        if (withLaw) {
          const drixM = JSON.parse(require("fs").readFileSync(require("path").join(__dirname, "..", "vessels", "drix08.json"), "utf8")).maneuvering;
          S.V.VESSEL = { ...vSaved, maneuvering: { ...(vSaved && vSaved.maneuvering), slowdown: drixM.slowdown } };
          S.V.SPEED_KN = { low: 4, survey: 7, high: 14 };
        }
        const pr = await safely(() => w.punchOut());
        const g = w.get();
        return { seen, err: pr.err, red: g.patRed.length, slowAt: Object.keys(g.turnSlowAt).filter((k) => g.turnSlowAt[k]).length,
                 low: S.V.SPEED_KN.low * KNs, turn: S.V.SPEED_KN.survey * KNs };
      } finally { S.V.VESSEL = vSaved; S.V.SPEED_KN = kSaved; }
    };
    const law = await askOf(true), none = await askOf(false);
    const drixLaw = require("../static/js/coast.js").slowLaw(JSON.parse(require("fs").readFileSync(
      require("path").join(__dirname, "..", "vessels", "drix08.json"), "utf8")).maneuvering.slowdown);
    const leadM = require("../static/js/coast.js").slowLeadM(7 * 0.514444, 4 * 0.514444, drixLaw);
    const all = (a, f) => a.length > 0 && a.every(f);
    check("17c. a hull that slows IN GEAR is judged onto every join from where the governor's LEAD begins - 30 m plus "
          + "her in-gear run to LOW (" + leadM.toFixed(1) + " m on the DriX) - with the join's plan targets handed to the "
          + "walk and the LOW retry flown from the lead, not withheld per leg; the hull with no law is judged as before",
          () => !law.err && !none.err && all(law.seen.backs, (d) => Math.abs(d - (30 + leadM)) < 0.05)
                // the RETRY ran, at LOW (the stand-in refuses the turn speed), and every join shipped slow - nothing red
                && law.seen.targets.some((t) => Math.abs(t - 4 * 0.514444) < 1e-9)
                && law.seen.targets.some((t) => Math.abs(t - 7 * 0.514444) < 1e-9)
                && law.red === 0 && law.slowAt === 4
                && all(law.seen.legMs, (x) => x) && all(law.seen.withheld, (x) => !x)
                && all(none.seen.backs, (d) => Math.abs(d - 30) < 0.05) && all(none.seen.legMs, (x) => !x)
                && none.seen.withheld.some((x) => x),
          () => (law.err ? "punch threw: " + law.err.message + "; " : "") + "in gear: run-in "
                + [...new Set(law.seen.backs.map((d) => d.toFixed(2)))] + " m, targets " + [...new Set(law.seen.legMs)]
                + ", withheld " + [...new Set(law.seen.withheld)] + " (" + law.seen.backs.length + " asks); no law: run-in "
                + [...new Set(none.seen.backs.map((d) => d.toFixed(2)))] + " m, targets " + [...new Set(none.seen.legMs)]
                + ", withheld " + [...new Set(none.seen.withheld)]);
  }

  // ── 18. THE FAR END GIVES FIRST (2026-09-24, over a red pair at Salamander Point). A dock across run 3 at
  // y 160 ends it 38 m short of run 4's north end - a stagger INSIDE the reversal gate (past ~50 m the pair is
  // a hop, an older class) - and a dock across its south end makes run 3 94 m long, so its own cap (a third,
  // 31 m) is BELOW the stagger. A third dock beyond run 4's north end leaves no water past run 4 for a loop:
  // every loop between the staggered ends turns around beyond F, in dock B, refused. Equal trims cannot fix it
  // (18b re-asks the punch's own ladder-and-judge at every equal trim up to run 3's cap and gets the refusal
  // back every time). The rung pulls run 4's start back the stagger first - the stub run 3 never had - and the
  // pair flies with run 3 giving little or nothing.
  const DOCK_A = () => dock(19, 21, 160, 200), DOCK_S = () => dock(19, 21, -40, 60), DOCK_B = () => dock(25, 35, 200, 240);
  const w18 = makeWorld({ features: [DOCK_A(), DOCK_S(), DOCK_B()] });
  const p18 = await safely(() => w18.punchOut());
  const r18 = w18.get();
  const hint18 = w18.$("#sp_hint").textContent;
  const t18 = (k) => (r18.patTrim && r18.patTrim[k]) || { in: 0, out: 0 };
  const stag18 = r18.patClip ? Math.abs(FRAME.toEN(r18.patClip[3][0]).n - FRAME.toEN(r18.patClip[2][1]).n) : -1;
  let equalFlies = null, cap3 = -1;
  if (r18.patClip && r18.patClip.length === 5) {
    cap3 = Math.floor((G.distTo(r18.patClip[2][0], r18.patClip[2][1]) + t18(2).out + t18(2).in) / 3);
    // the CONTROL: equal trims, through the punch's own ladder and judge, from the untrimmed ends
    const e3 = [r18.patClip[2][0], G.atDA(r18.patClip[2][1], t18(2).out, G.azTo(r18.patClip[2][0], r18.patClip[2][1]))];
    const s4 = [G.atDA(r18.patClip[3][0], t18(3).in, G.azTo(r18.patClip[3][1], r18.patClip[3][0])), r18.patClip[3][1]];
    for (let s = 0; s <= cap3 && equalFlies === null; s++) {
      const a = [e3[0], G.atDA(e3[1], s, G.azTo(e3[1], e3[0]))], b = [G.atDA(s4[0], s, G.azTo(s4[0], s4[1])), s4[1]];
      if (w18.askJoin(a, b).pts) equalFlies = s;
    }
  }
  check("18. a pair whose far end reaches 38 m past a 94 m run, with no water beyond it: run 4's start gives the "
        + "stagger first (more than run 3's whole cap), run 3 little or nothing - the pair flies, no red turn, "
        + "and the hint says so",
        () => !p18.err && r18.patClip.length === 5 && !r18.patRed.some((r) => r.turn)
              && !!(r18.patTransits[2] && r18.patTransits[2].length)
              && t18(3).in >= 32 && t18(2).out <= 12 && (t18(3).in - t18(2).out) >= 30 && (t18(3).in - t18(2).out) <= 39
              && cap3 >= 25 && cap3 < 38 && Math.abs(stag18) < 6
              && /had line ends pulled back \(up to \d+ m\)/.test(hint18),
        () => (p18.err ? "punch threw: " + p18.err.message + "; " : "") + "trims run3=" + JSON.stringify(t18(2)) + " run4="
              + JSON.stringify(t18(3)) + "; ends now level within " + stag18.toFixed(2) + " m; red: " + redList(w18)
              + "; hint: " + hint18.slice(0, 120));
  check("18b. ... and equal trims alone could not have: the punch's own ladder and judge refuse every equal trim from "
        + "0 up to run 3's own cap (the control for the far-end-first rule)",
        () => equalFlies === null && cap3 >= 25,
        () => (equalFlies === null ? "refused at every equal trim 0-" + cap3 + " m" : "FLEW at an equal trim of " + equalFlies + " m")
              + " (run 3's cap " + cap3 + ")");

  // ── 19. TWO WATERS ARE NOT A REVERSAL (Andy, 2026-09-25: "No flyable turn should not cross land or nogo") ─────────────────
  // A wall 30 m thick across all four lines, 40 m up: each line is clipped into a south run (0..37 m) and a north
  // run (73..100 m). Region order runs the south cell as a serpentine - run 4 exits heading SOUTH at the box edge -
  // and enters the north cell at line 1's north run heading NORTH: anti-parallel, 30 m across, 79 m apart, inside
  // the ladder's span, with 30 m of wall on the join between them. That is the shape of the red join drawn straight
  // across Fort Point on his console: every loop the ladder could build crossed the land, and the pair went red.
  // Now more than a spacing's worth of feature ON the join makes the pair a region hop, routed round the wall's end.
  // Checks 1-4 are the control: a meter of finger pier on the join is not two waters, and that pair stays refused.
  const WALL = () => dock(-10, 50, 40, 70);
  const two = makeWorld({ features: [WALL()] });
  two.setPat(at(0, 0), at(35, 100), at(10, 0));            // four lines x = 0 .. 30, 100 m long
  const p19 = await safely(() => two.punchOut());
  const r19 = two.get();
  const runs19 = (r19.patClip || []).length;
  const c19 = r19.patClip || [];
  const joinM = (c19[3] && c19[4]) ? G.distTo(c19[3][1], c19[4][0]) : null;
  const hop19 = r19.patTransits[3] || [];
  const span19 = 2 * Math.max(T.MAX_HALF_M, 10 * 4.6 / 2 + 2);
  check("19. a wall across the pattern: the south serpentine's last run reverses onto the north cell across 30 m of "
        + "land - a pair the reversal gate admits (anti-parallel, a few spacings across, inside the ladder's span) - and "
        + "it is joined by a ROUTED TRANSIT round the wall, not refused as a red reversal; Add to plan is not refused",
        () => !p19.err && r19.patJoined && runs19 === 8 && joinM != null && joinM <= span19
              && hop19.length >= 1 && !r19.patRed.some((r) => r.turn) && two.punchRefusal() === null
              && /1 pair\(s\) of runs on different waters/.test(two.$("#sp_hint").textContent),
        () => (p19.err ? "punch threw: " + p19.err.message + "; " : "") + runs19 + " runs; join 4→5 "
              + (joinM == null ? "?" : joinM.toFixed(0) + " m against a " + span19.toFixed(0) + " m span")
              + "; transit of " + hop19.length + " via point(s); red: " + redList(two) + "; refusal "
              + (two.punchRefusal() ? two.punchRefusal().short : "none") + "; hint: "
              + two.$("#sp_hint").textContent.slice(0, 200));
  check("19b. ... and the transit round the wall never crosses it: every leg of the route is clear of the keep-out at "
        + "the buffer",
        () => { if (!c19[3] || !c19[4] || !hop19.length) return false;
                const ko = two.model(); const pts = [c19[3][1], ...hop19, c19[4][0]];
                for (let i = 1; i < pts.length; i++) if (!C.legClear(pts[i - 1], pts[i], FRAME, ko, 3)) return false;
                return true; },
        () => hop19.length + " via point(s): " + hop19.map(xy).join(" > "));

  // ── 20. A PUNCH THAT LEAVES NOTHING IS NOT "ADD TO PLAN" ──────────────────────────────────────────────────────────
  // Andy, 2026-10-01: "fix the empty punch saying Add to plan". An empty patClip is an ARRAY, so it is truthy:
  // punchRefusal passed it (no red reversal), the summary ended "clear of keep-outs ... Add to plan.", and
  // commitPattern committed NOTHING - and still set the plan to a survey, threw the drawn pattern away and saved. Each
  // stage that can take the last run is driven through the page's own punch, and each refusal must name THAT stage and
  // offer only the fixes that answer it.
  const empty20 = async (w) => {
    const p = await safely(() => w.punchOut());
    w.updatePatReadout();
    const ref = w.punchRefusal(), hint = w.$("#sp_hint").textContent;
    const add = { disabled: w.$("#sp_add").disabled, title: w.$("#sp_add").title, note: w.$("#sp_refuse").textContent };
    const c = await safely(() => w.commitPattern());
    return { p, ref, hint, add, c, g: w.get(), w };
  };
  const e20 = await empty20(makeWorld({ features: [dock(-20, 70, -20, 220)] }));
  check("20. a box drawn wholly over a dock leaves NO run: the punch says nothing is left to survey - not 'clear of "
        + "keep-outs', not 'Add to plan' - and the button is refused, naming the chart as what took the lines",
        () => !e20.p.err && e20.g.patClip && e20.g.patClip.length === 0
              && /NOTHING LEFT TO SURVEY/.test(e20.hint) && !/Add to plan\.$/.test(e20.hint)
              && !/clear of keep-outs/.test(e20.hint) && !/Survey ~/.test(e20.hint)
              && e20.ref && e20.ref.short === "the punch left no survey line"
              && /the chart left nothing of the 5 line\(s\) drawn/.test(e20.ref.text)
              && /draw the box over water this vessel can survey/.test(e20.ref.text)
              && !/struck|minimum/.test(e20.ref.text)
              && e20.add.disabled === true && /^Refused: the punch left no survey line/.test(e20.add.title)
              && e20.add.note === e20.ref.text,
        () => (e20.p.err ? "punch threw: " + e20.p.err.message + "; " : "") + "hint: …" + e20.hint.slice(-110)
              + " | refusal: " + (e20.ref ? e20.ref.text : "NONE"));
  check("20b. ... and Add to plan over it changes NOTHING - no line, no save, the pattern still there to move - where "
        + "it used to commit nothing and throw the pattern away",
        () => !e20.c.err && e20.w.mission.lines.length === 0 && e20.w.log.saves === 0 && !!e20.g.pat.A
              && e20.w.log.notes.some((n) => /^Not added to the plan — the punch left no survey line/.test(n)),
        () => e20.w.mission.lines.length + " lines, " + e20.w.log.saves + " saves; notes: "
              + (e20.w.log.notes.join(" | ") || "none"));
  const hull20 = makeWorld({ features: [FAR()] });
  S.V.MIN_SURVEY_LINE_M = 500;                  // longer than any of the five 200 m lines
  const e20c = await empty20(hull20);
  S.V.MIN_SURVEY_LINE_M = 0;
  check("20c. every run under the HULL'S minimum survey line: refused naming that, with longer lines as the fix - "
        + "not the chart, not a strike",
        () => e20c.g.patClip.length === 0 && e20c.ref
              && /5 run\(s\) under this vessel's 500 m minimum survey line/.test(e20c.ref.text)
              && /draw lines long enough to keep 500 m of coverage each/.test(e20c.ref.text)
              && !/the chart left nothing|struck|over water/.test(e20c.ref.text)
              && /NOTHING LEFT TO SURVEY/.test(e20c.hint),
        () => e20c.ref ? e20c.ref.text : "NONE");
  // every run struck off by hand, one at a time, each strike re-punched as the page does it
  const w20d = makeWorld({ features: [FAR()] });
  await safely(() => w20d.punchOut());
  for (let k = 0; k < 5 && w20d.get().patClip.length; k++) {
    w20d.select({ ...w20d.patCoverMid(0), length: 190 });
    w20d.strikeSelectedRun();
    await safely(() => w20d.flushRepunch());
  }
  const r20d = w20d.punchRefusal();
  check("20d. every run struck off by hand: refused naming the strikes, and the fix is to put them back",
        () => w20d.get().patClip && w20d.get().patClip.length === 0 && r20d
              && /5 run\(s\) struck off by hand/.test(r20d.text) && /put the struck runs back/.test(r20d.text)
              && !/the chart left nothing|minimum/.test(r20d.text),
        () => (w20d.get().patClip || []).length + " runs left; " + (r20d ? r20d.text : "NOT REFUSED"));
  // A SLIVER IS ALL BUT UNREACHABLE: clipLine keeps only pieces spanning a whole ~2 m sample step, so a piece under a
  // meter needs a line a meter or two long. Five 1.5 m lines, a dock whose buffered edge crosses them at 1 m: each clip
  // leaves 0.75 m, the filter after the turn margins drops it - the chart's doing, named as the chart's.
  const w20f = makeWorld({ features: [dock(-20, 70, 4, 220)] });
  w20f.setPat(at(0, 0), at(45, 1.5), at(10, 0));
  const e20f = await empty20(w20f);
  check("20f. every run the chart cut to a SLIVER under a meter: refused naming that, with the box over water as the "
        + "fix",
        () => e20f.g.patClip && e20f.g.patClip.length === 0 && e20f.ref
              && /5 run\(s\) the chart cut to slivers under a meter/.test(e20f.ref.text)
              && /draw the box over water this vessel can survey/.test(e20f.ref.text)
              && !/struck|minimum|the chart left nothing/.test(e20f.ref.text),
        () => (e20f.g.patClip || []).length + " runs; " + (e20f.ref ? e20f.ref.text : "NOT REFUSED"));
  // THE ACCEPTANCE PAIR: a punch that keeps its runs still reads as it always did.
  const w20e = makeWorld({ features: [FAR()] });
  await safely(() => w20e.punchOut());
  const h20e = w20e.$("#sp_hint").textContent;
  check("20e. ... while a punch that KEEPS its runs is not refused and still ends 'Add to plan.'",
        () => w20e.get().patClip.length === 5 && w20e.punchRefusal() === null
              && /Add to plan\.$/.test(h20e) && !/NOTHING LEFT/.test(h20e),
        () => "…" + h20e.slice(-120));

  // ── 21-21e. THE EDIT OF A SURVEY THAT WAS PUNCHED IS NOT UPDATED UN-PUNCHED (Andy, asked 2026-12-05: "Refuse if it
  // was punched") ──────────────────────────────────────────────────────────────────────────────────────────────────
  // ✎ on a survey's row loads its drawing back with NO punch on it (editSurvey), and its note says "Punch Out, then
  // Update S#" - but the button was live from the first frame, and one press replaced the survey's clipped runs and
  // built turns with its lines as drawn: through anything in the way, with no turns between them. Refused now until
  // Punch Out has run on the edit, the reason on the button and under it - ONLY for a survey that was punched: one
  // added un-punched is still the operator's to update as drawn. The edit here is the page's own `editingSv` and the
  // survey's record, as commitPattern reads them; what the PLAN holds after the press - over the real editSurvey and
  // the real replaceSurvey - is tests/survey_table.js 8e-8g.
  const PLAN21 = () => [{ id: "S1", no: 1, name: "", punched: true }, { id: "S2", no: 2, name: "", punched: false }];
  const card = (w) => ({ disabled: w.$("#sp_add").disabled, title: w.$("#sp_add").title, face: w.$("#sp_add").textContent,
                         note: w.$("#sp_refuse").textContent, shown: w.$("#sp_refuse").style.display !== "none",
                         hint: w.$("#sp_hint").textContent });
  const ed = makeWorld({ features: [FAR()] });
  ed.mission.surveys = PLAN21();
  ed.setEdit("S1");                                  // ✎ S1: its drawing on the card (makeWorld's), no punch on it
  ed.updatePatReadout();
  const ref21 = ed.punchRefusal(), btn21 = card(ed), saves21 = ed.log.saves;
  const c21 = await safely(() => ed.commitPattern());   // a press that got through all the same
  check("21. THE EDIT OF A SURVEY THAT WAS PUNCHED, not punched itself: Update S1 is gray, the reason is its tooltip "
        + "and the note under it, the hint offers Punch Out and not the Update - and a press commits nothing, and says "
        + "it was not UPDATED",
        () => ref21 && /^UPDATE S1 REFUSED — S1 was punched, and this edit of it has not been\./.test(ref21.text)
              && /UN-punched/.test(ref21.text) && /Punch Out, then Update S1\.$/.test(ref21.text)
              && btn21.disabled === true && btn21.face === "Update S1"
              && btn21.title.indexOf("Refused: S1 was punched and this edit of it is not - Punch Out first — ") === 0
              && btn21.note === ref21.text && btn21.shown
              && /or Punch Out again\.$/.test(btn21.hint) && !/Update S1/.test(btn21.hint)
              && !c21.err && ed.mission.lines.length === 0 && ed.mission.waypoints.length === 0
              && ed.log.saves === saves21 && ed.edit() === "S1" && ed.log.banners.includes(ref21.text)
              && ed.log.notes.some((n) => /^Not updated — S1 was punched/.test(n))
              && !ed.log.notes.some((n) => /^Not added to the plan/.test(n)),
        () => "refusal: " + (ref21 ? ref21.short : "NONE") + "; button disabled " + btn21.disabled + " '" + btn21.face
              + "'; hint '…" + btn21.hint.slice(-36) + "'; committed " + ed.mission.lines.length + " lines; notes: "
              + (ed.log.notes.slice(-1)[0] || "none").slice(0, 70));
  await safely(() => ed.punchOut());                 // Punch Out on the edit
  const ref21b = ed.punchRefusal(), btn21b = card(ed), g21b = ed.get();
  check("21b. ... Punch Out on the edit lifts it: the button is live again, still Update S1, and its tooltip says what "
        + "it replaces",
        () => g21b.patClip && g21b.patClip.length === 5 && ref21b === null && btn21b.disabled === false
              && btn21b.face === "Update S1" && /^Replace S1 with this pattern/.test(btn21b.title)
              && !btn21b.shown && btn21b.note === "",
        () => (g21b.patClip || []).length + " runs; refusal: " + (ref21b ? ref21b.short : "none") + "; button disabled "
              + btn21b.disabled + " '" + btn21b.face + "'; tip: " + btn21b.title.slice(0, 40));
  ed.clearClip(); ed.updatePatReadout();             // a corner moved: what every change that makes different runs does
  const ref21c = ed.punchRefusal(), btn21c = card(ed);
  check("21c. ... and a change that makes different runs (a corner moved) asks for Punch Out again before the Update",
        () => ref21c && /^UPDATE S1 REFUSED/.test(ref21c.text) && btn21c.disabled === true && btn21c.note === ref21c.text
              && btn21c.shown,
        () => "refusal: " + (ref21c ? ref21c.short : "NONE") + "; button disabled " + btn21c.disabled);
  // THE CONTROLS: only the edit of a survey that WAS punched.
  const un = makeWorld({ features: [FAR()] });
  un.mission.surveys = PLAN21();
  un.setEdit("S2"); un.updatePatReadout();           // S2 was ADDED un-punched
  const refUn = un.punchRefusal(), btnUn = card(un);
  un.setEdit("S9"); un.updatePatReadout();           // an edit whose survey has left the plan: it commits as a new one
  const refGone = un.punchRefusal(), btnGone = card(un);
  un.setEdit(null); un.updatePatReadout();           // no edit at all: a new pattern, beside a punched survey in the plan
  const refNew = un.punchRefusal(), btnNew = card(un);
  const c21d = await safely(() => un.commitPattern());
  check("21d. CONTROLS - only the edit of a survey that WAS punched: the edit of one added un-punched is live (Update "
        + "S2, as drawn), so is an edit whose survey has left the plan, and so is a new pattern beside a punched survey "
        + "- which commits its five drawn lines as it always has",
        () => refUn === null && btnUn.disabled === false && btnUn.face === "Update S2" && !btnUn.shown
              && /\/ Update S2\.$/.test(btnUn.hint)
              && refGone === null && btnGone.disabled === false && btnGone.face === "Add to plan"
              && refNew === null && btnNew.disabled === false && btnNew.face === "Add to plan"
              && /\/ Add to plan\.$/.test(btnNew.hint)
              && !c21d.err && un.mission.lines.length === 5 && un.mission.surveys.length === 3,
        () => "S2's edit: " + (refUn ? refUn.short : "live") + " '" + btnUn.face + "'; a survey gone: "
              + (refGone ? refGone.short : "live") + " '" + btnGone.face + "'; a new pattern: "
              + (refNew ? refNew.short : "live") + ", committed " + un.mission.lines.length + " lines");
  // A PUNCH OF THE EDIT THE PAGE THREW AWAY says why it went - the water moved - which the edit's own words would hide.
  const w21 = S.sea.waterOffset, b21 = S.nogo.builtOffset;
  S.sea.waterOffset = 0; S.nogo.builtOffset = 0;
  const thrown = makeWorld({ features: [FAR()] });
  thrown.mission.surveys = PLAN21();
  thrown.setEdit("S1");
  await safely(() => thrown.punchOut());
  const clean21e = thrown.punchRefusal() === null && thrown.get().patClip !== null;
  thrown.water(0.34);                                // the tide throws the punch away, as in 14
  const ref21e = thrown.punchRefusal(), btn21e = card(thrown), g21e = thrown.get();
  S.sea.waterOffset = w21; S.nogo.builtOffset = b21;
  check("21e. ... and a punch of the edit that the page THREW AWAY keeps its own words - why it went, the water moved - "
        + "and is refused all the same",
        () => clean21e && g21e.patClip === null && ref21e && /thrown away when the water level moved/.test(ref21e.text)
              && !/^UPDATE S1 REFUSED/.test(ref21e.text) && /Punch Out again\.$/.test(ref21e.text)
              && btn21e.disabled === true && btn21e.note === ref21e.text,
        () => "clean before: " + clean21e + "; dropped: " + g21e.patDropped + "; refusal: "
              + (ref21e ? ref21e.text.slice(0, 60) : "NONE"));

  // ── 21f-21h. ... AND A PUNCH OF THE EDIT THAT HAD NO CHART (the 2026-12-06 review): no ENC there, the chart source not
  // reached, a read that failed. That punch trims nothing, and a punch that did not finish leaves a survey as it was (as
  // Punch all's does), so Update S# stays refused - but the refusal used to say "Punch Out first" to a punch that had just
  // run, and every further Punch Out gave the same banner and the same words. Now it says what that punch found and the
  // ways on that can work: punch where and when the chart can be read, or Reset, which keeps the survey as it is.
  const nc = makeWorld({ features: [FAR()] });
  nc.mission.surveys = PLAN21();
  nc.setEdit("S1"); nc.updatePatReadout();
  const fNc = S.nogo.features, nNc = S.nogo.note;
  S.nogo.features = []; S.nogo.note = "no ENC coverage here";      // the console answered: no chart at any scale here
  await safely(() => nc.punchOut());
  const banner21f = nc.log.banners.slice(-1)[0] || "";
  const ref21f = nc.punchRefusal(), btn21f = card(nc), saves21f = nc.log.saves;
  const c21f = await safely(() => nc.commitPattern());
  await safely(() => nc.punchOut());                                 // and Punch Out again: the same answer, the same words
  const ref21f2 = nc.punchRefusal();
  S.nogo.features = fNc; S.nogo.note = nNc;
  check("21f. THE EDIT OF A PUNCHED SURVEY, PUNCHED WHERE THERE IS NO CHART: Update S1 stays gray and a press commits "
        + "nothing - but the reason says what that punch found and the ways on that can work (punch where the chart can "
        + "be read, or Reset), never 'Punch Out first' to a punch that has just run",
        () => /^Punch Out found no ENC coverage here/.test(banner21f)
              && ref21f && ref21f.text === "UPDATE S1 REFUSED — S1 was punched, and Punch Out could not punch this edit "
                 + "of it: no chart came back for it (no ENC coverage here). Updating now would replace its runs and "
                 + "turns with the pattern UN-punched - its lines as drawn, through anything in the way, with no turns "
                 + "between them. Punch Out again once the chart can be read there, with the pattern over charted water "
                 + "(and smaller, if the read was refused for its size) - or Reset, which keeps S1 as it is."
              && btn21f.disabled === true && btn21f.face === "Update S1" && btn21f.note === ref21f.text && btn21f.shown
              && btn21f.title.indexOf("Refused: S1 was punched and Punch Out had no chart to punch this edit against — ") === 0
              && !/Punch Out first|Punch Out, then Update/.test(btn21f.title + btn21f.note)
              && !c21f.err && nc.mission.lines.length === 0 && nc.log.saves === saves21f && nc.edit() === "S1"
              && nc.log.notes.some((n) => /^Not updated — S1 was punched and Punch Out had no chart to punch this edit against\.$/.test(n))
              && ref21f2 && ref21f2.text === ref21f.text,
        () => "banner: " + banner21f.slice(0, 50) + "; refusal: " + (ref21f ? ref21f.text.slice(0, 140) : "NONE")
              + "; button disabled " + btn21f.disabled + "; tip: " + btn21f.title.slice(0, 80) + "; committed "
              + nc.mission.lines.length + " lines; note: " + (nc.log.notes.slice(-1)[0] || "none").slice(0, 80));
  // A READ OVER THE SURVEY THAT FAILED: its cause in the note - then a read that lands lifts the refusal, and a corner
  // moved after THAT punch asks for Punch Out again in the plain words (no stale "no chart" from the punch before it).
  const fr = makeWorld({ features: [FAR()] });
  fr.mission.surveys = PLAN21();
  fr.setEdit("S1");
  fr.log.area = (ask) => { ask.failed = "the console gave no answer it could use to the chart read (unanswered in 30 min)"; ask.late = true; return false; };
  await safely(() => fr.punchOut());
  const ref21g = fr.punchRefusal(), btn21g = card(fr);
  fr.log.area = null;                                                 // the chart can be read now
  await safely(() => fr.punchOut());
  const ref21g2 = fr.punchRefusal(), btn21g2 = card(fr), clip21g = (fr.get().patClip || []).length;
  fr.clearClip(); fr.updatePatReadout();                              // a corner moved after the punch that found the chart
  const ref21g3 = fr.punchRefusal();
  check("21g. ... a read over the edit that FAILED is named by its cause and refused the same way; the punch that then "
        + "reads the chart lifts it, and a corner moved after that punch asks 'Punch Out first' again - not the "
        + "earlier punch's 'no chart'",
        () => ref21g && ref21g.text.indexOf("UPDATE S1 REFUSED — S1 was punched, and Punch Out could not punch this edit "
                 + "of it: the chart could not be read over it (the console gave no answer it could use to the "
                 + "chart read (unanswered in 30 min)). Updating now") === 0
              && /or Reset, which keeps S1 as it is\.$/.test(ref21g.text) && btn21g.disabled === true
              && clip21g === 5 && ref21g2 === null && btn21g2.disabled === false
              && ref21g3 && ref21g3.short === "S1 was punched and this edit of it is not - Punch Out first"
              && /Punch Out, then Update S1\.$/.test(ref21g3.text),
        () => "failed read: " + (ref21g ? ref21g.text.slice(0, 160) : "NONE") + "; after a read that landed: "
              + clip21g + " runs, refusal " + (ref21g2 ? ref21g2.short : "none") + "; after a corner moved: "
              + (ref21g3 ? ref21g3.short : "NONE"));
  // THE CONTROLS: only the edit of a survey that WAS punched, and only until the edit is put down.
  const ctl = makeWorld({ features: [FAR()] });
  ctl.mission.surveys = PLAN21();
  const fCtl = S.nogo.features;
  S.nogo.features = [];
  ctl.setEdit("S2");                                                  // the edit of a survey added UN-punched
  await safely(() => ctl.punchOut());
  const refS2 = ctl.punchRefusal(), btnS2 = card(ctl);
  ctl.setEdit(null); ctl.updatePatReadout();                          // no edit at all: a new pattern
  const refNew21h = ctl.punchRefusal(), btnNew21h = card(ctl);
  ctl.setEdit("S1"); ctl.updatePatReadout();
  const refS1 = ctl.punchRefusal();
  ctl.resetPattern();                                                 // Reset - and ✎ S1 again (editSurvey resets first)
  ctl.setPat(at(0, 0), at(45, 200), at(10, 0)); ctl.setEdit("S1"); ctl.updatePatReadout();
  const refAgain = ctl.punchRefusal();
  S.nogo.features = fCtl;
  check("21h. CONTROLS - after the same no-chart punch the edit of a survey added un-punched is live (Update S2, as "
        + "drawn) and so is a new pattern (Add to plan); the edit of the punched one is refused in the punch's words, "
        + "and after Reset and ✎ again it is the plain 'Punch Out first' - nothing carried to the next edit",
        () => refS2 === null && btnS2.disabled === false && btnS2.face === "Update S2"
              && refNew21h === null && btnNew21h.disabled === false && btnNew21h.face === "Add to plan"
              && refS1 && refS1.short === "S1 was punched and Punch Out had no chart to punch this edit against"
              && refAgain && refAgain.short === "S1 was punched and this edit of it is not - Punch Out first",
        () => "S2's edit: " + (refS2 ? refS2.short : "live") + "; a new pattern: " + (refNew21h ? refNew21h.short : "live")
              + "; S1's edit: " + (refS1 ? refS1.short : "live") + "; after Reset and ✎: " + (refAgain ? refAgain.short : "live"));

  // ── 21i. ... AND THE PUNCH'S "NO CHART" IS SAID ONLY OF THE DRAWING IT WAS MADE ON (the 2026-12-06 follow-ups). Kept
  // until the next punch or Reset, it went on refusing Update S1 in that punch's words after a corner was dragged
  // elsewhere - a drawing the punch never saw. It is said while the drawing lies where the punch was made (its corners,
  // alignment and boundary: patPlaceKey); the same corners drawn again keep it, as anything else that changes does.
  const mv = makeWorld({ features: [FAR()] });
  mv.mission.surveys = PLAN21();
  mv.setEdit("S1"); mv.updatePatReadout();
  const fMv = S.nogo.features, nMv = S.nogo.note;
  S.nogo.features = []; S.nogo.note = "no ENC coverage here";
  await safely(() => mv.punchOut());
  S.nogo.features = fMv; S.nogo.note = nMv;
  const NC21 = "S1 was punched and Punch Out had no chart to punch this edit against";
  const PLAIN21 = "S1 was punched and this edit of it is not - Punch Out first";
  const ref21iAt = mv.punchRefusal();
  mv.setPat(at(0, 0), at(45, 200), at(10, 0)); mv.updatePatReadout();     // the same corners, drawn again
  const ref21iSame = mv.punchRefusal();
  mv.setPat(at(0, 30), at(45, 230), at(10, 30)); mv.updatePatReadout();   // dragged 30 m north
  const ref21iMoved = mv.punchRefusal(), btn21iMoved = card(mv);
  mv.setPat(at(0, 0), at(45, 200), at(10, 0)); mv.updatePatReadout();     // and back where it punched
  const ref21iBack = mv.punchRefusal();
  check("21i. ... and the punch's 'no chart' is said of the drawing it was made on: the same corners drawn again keep "
        + "it; dragged elsewhere the edit asks for Punch Out in the plain words, on the button too; back where it "
        + "punched, that punch's finding stands again",
        () => ref21iAt && ref21iAt.short === NC21 && ref21iSame && ref21iSame.short === NC21
              && ref21iMoved && ref21iMoved.short === PLAIN21 && btn21iMoved.disabled === true
              && btn21iMoved.note === ref21iMoved.text && !/no chart/.test(btn21iMoved.title + btn21iMoved.note)
              && ref21iBack && ref21iBack.short === NC21,
        () => "at the punch: " + (ref21iAt ? ref21iAt.short : "live") + "; drawn again: "
              + (ref21iSame ? ref21iSame.short : "live") + "; moved: " + (ref21iMoved ? ref21iMoved.short : "live")
              + " (button: " + btn21iMoved.title.slice(0, 70) + ") ; back: " + (ref21iBack ? ref21iBack.short : "live"));

  __finished = true;
  console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)" : "\nall checks passed (" + ran + ")");
  process.exit(fails ? 1 : 0);
})();
