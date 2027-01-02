// tests/pause_resume.js - a paused survey leaves a HOLE, and the resume has to close it.
//
// Andy, 2026-09-09: "When a pause happens during survey the pause button should flash until
// pause button selected. Behavior of ASV is to then turn back to the point in the survey
// line where the button push happened, backtrack 12 boat lengths and continue the run at
// low speed or until user changes speed manually."
//
// A pause is not a freeze. The prop stops, the boat is set by wind and stream while it
// waits, and the coverage stops with it. Resuming from wherever it drifted to would butt
// two runs of coverage together at an angle with a gap between them - so the resume goes
// BACK down the line far enough that the boat is settled and the new coverage overlaps the
// old before it reaches the point the operator stopped it at. That is the lead-in's
// argument (tests/survey_lead.js) answered at a different moment.
//
//   node tests/pause_resume.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//
// PROVEN BY MUTATION - 19 mutations against a SIDECAR (ASV_HTML), all 19 killed, 2026-09-09:
//   the resume never backs up at all (the CONTROL)               -> 9, 10, 12
//   the mark is re-read on resume, so it returns the DRIFT       -> 3, 6, 10
//   a mark is kept when she was not on a coverage line           -> 4
//   the direction is assumed a->b rather than read off the route -> 6
//   the backtrack goes FORWARD, into water never surveyed        -> 5, 6, 7, 10, 12
//   the backtrack is not clamped to the line's ends              -> 7
//   twelve lengths becomes a bare 12 m (the hull dropped)        -> 8, 8b, 10, 12
//   ...or is taken from the BEAM rather than the length          -> 8, 10, 12
//   a hull with no length declared is given a made-up one        -> 8b
//   the amendment drops the unflown remainder                    -> 10
//   the drawn route is not updated to match                      -> 10
//   the way back is taken without asking the chart               -> 12
//   the governor re-asserts the role speed over the hold         -> 13
//   the hold is not released by a manual speed change            -> 14
//   the hold survives a stop, into the next run                  -> 15
//   Pause grays out while paused again                           -> 1
//   the flash loses its reduced-motion fallback                  -> 2
//   Start-while-paused skips the backtrack                       -> 16
//   the resume says nothing about what it did                    -> 12, 17
//
// ⚠ THE FIRST SWEEP LEFT THE CONTROL ALIVE, WHICH IS THE ONE THAT MATTERS. Checks 9-12
// grepped resumeRun's source, so switching the whole backtrack off (`const to = null`) left
// every string they look for in place and every one of them green: the feature was disabled
// and the suite said it was fine. They DRIVE the function now and read what it SENT. Two
// more went with it - a fixture where the boat only ever ran a->b could not tell a direction
// that was read from one that was assumed, and an unwrapped call to a mutated markPause
// threw and killed the run before any FAIL line printed.
//
// PROVEN BY MUTATION, 2026-12-06 (the planner follow-ups; Andy, 2026-12-06: "Fix the planner follow-ups") - 4 mutations
// RUN against this suite, each one change in a scratch clone of the tree with this suite run there as the hook runs it;
// 4 caught here, none by a throw alone:
//   * doUpload asks the split's end in the chart's model alone, not in passageKo's model of this Upload's read -> 1t8, 1t9
//   * doUpload asks a WAIT POINT again (and moves it) as if it were the survey's start -> 1t4, 1t10
//   * doUpload goes on past a refused end (no place to hold) instead of refusing, nothing sent -> 1t9
//   * the Upload's detour said as ENC obstacles again                                -> 1j2
//
// NOTE: this suite evaluates page code SLOPPY - a direct eval, so the page's function declarations bind into this
// file. The page itself is <script type="module">, which runs STRICT: an assignment to an undeclared name passes
// here and throws in the page. tests/page_strict.js parses the page and its modules as strict modules; that runtime
// difference is not checked anywhere.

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

// ASV_HTML points this at a SIDECAR copy for a mutation run — every read of the page goes
// through it. Three suites in three commits were found reading a fixed path and scoring
// every mutation as SURVIVED; this one is born with the override.
const ASV_HTML = process.env.ASV_HTML || path.join(__dirname, "..", "static", "asv.html");
const H = fs.readFileSync(ASV_HTML, "utf8").split("\r\n").join("\n");

// THE REAL MODULES, not source text lifted out of the page.
const { distTo, azTo, llEN, fromEN, planeFrame } = require("../static/js/geodesy.js");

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
function grabDecl(name) {
  const m = H.match(new RegExp("^(?:const|let|var)\\s+" + name + "\\s*=[^;]*;", "m"));
  if (!m) throw new Error("test setup: declaration " + name + " not found (renamed?)");
  return m[0];
}

// ---- the page's world, as the pause/resume path reads it ---------------------------- //
const V = { SPEED_KN: { low: 4.0, survey: 7.0, high: 14.0 },
            VESSEL: { hull: { loa_m: 7.71, beam_m: 2.4 } } };
var mission = { lines: [], waypoints: [], speeds: { transit: "high", turn: "low", survey: "survey" } };
var runLineIdx = -1, curTurn = -1, turnSeg = [], lastRunLine = -1, lineActual = [];
var lineSwing = -1;   // the line she is swinging onto (2026-09-25) - read by currentActivity every frame
var S = null, asv = null, runRoute = null, pauseMark = null, resumeSlow = false;
// The helm rung's claim on the throttle (escapeThrottle): speedGovernor stands down on it
// exactly as it does on `resumeSlow`, so the symbol must exist in this world or the
// governor is a bare ReferenceError. False here - no escape is commanded - so these checks
// are the evidence that an ordinary run still governs its own speed as it always did.
var escapeThrottle = false;
var clearance = { slowed: false };
var commandedSpeed = null;
// govRaiseHeld's two inputs (2026-11-02). The clearance guard's edge clock at 0 means the refusal-to-raise
// window is long expired, which is what every scenario in this suite is: nothing here drives an edge rung.
// tests/speed_zones.js 5h-5j own the window itself.
var guardEdgeAt = 0;
const EDGE_REASSESS_MS = 2000;
globalThis.window = globalThis;
function fmtDist(m) { return Math.round(m) + " m"; }
// The governor issues real commands. Recorded rather than stubbed to nothing, so the checks
// below can say WHAT was commanded instead of only that something was.
var sent = [];
// ⚠ THE SUCCESS FIXTURE USED TO BE A BARE {} - the one answer that has neither
// `ok` nor `error`, and therefore the one this suite could not tell from a failure.
// That is not a detail: it is WHY the page carried two failure-shaped tests for so
// long. The fixtures agreed with the bug, so every mutation of it survived here.
// cmd() answers {ok:true, state:{...}} on success and {ok:false, error, sent, refused}
// on every failure; a stub that answers anything else is testing a console that does
// not exist.
function cmd(p, b) { sent.push({ p, speed: b && b.speed });
                     return Promise.resolve({ ok: true, state: {} }); }

// The rest of the world resumeRun touches. Recorded where a check needs to read it back,
// inert where it does not — but never absent, because a missing global turns a mutation's
// red check into a dead run.
var planIntent = { why: [] }, notes = [];
function flashNote(m) { notes.push(m); }
// ⚠ AND showBanner, BECAUSE dropCornerSlow FENCES ITS OWN SAYING. Its three assignments
// come first and cannot throw; the flashNote and showBanner that follow sit in a try/catch, so
// that a page without a banner bar cannot take the edge rung's `.catch` down with it. In a
// world with no showBanner that fence swallows the whole announcement - the set would clear,
// the operator would be told nothing, and a check asserting the banner would fail for a
// reason that has nothing to do with the page.
var banners = [];
// The corner set, at MODULE scope so the fixtures can actually arm it - see the bundle below.
var cornerSlow = new Set(), cornerUnanswered = [], cornerSlowFor = -1, cornerPlanKey = "survey";
function showBanner(m) { banners.push(m); }
function updateMissionCard() {}
function render() {}
globalThis.fetch = () => Promise.resolve({ ok: true, status: 200,
                                           json: () => Promise.resolve({ ok: true }) });
// THE REAL keep-out check, not a stub: check 12 is about the console asking the chart, and
// a stub would make it a test of the stub. `nogo` is swapped between an empty model and a
// blocking one to drive both branches.
const { legClear, buildKeepouts } = require("../static/js/chart.js");
var nogo = { ready: true, frame: null, ko: { polys: [], lines: [], points: [], marks: [] }, buffer: 3 };
// the resume asks setMsNow() for the set now running (2026-09-26): the page's own groundVel
const { groundVel, guardStandoffM } = require("../static/js/guard.js");
// a speed ordered over the ground (2026-11-29): which keys are, and the speed through the water one is run at
const { sogHoldKn } = require("../static/js/sogorder.js");
const { slowLaw, speedStep } = require("../static/js/coast.js");
const { SPEED_RAMP_KN_S } = require("../static/js/turns.js");
// RESUME FROM HERE (2026-09-26): the chart's scale for the snap reach (IDENTIFY_PX = 14 px at zoom 15 and
// this latitude is ~49 m - wide enough that a click between the fixture's two lines, 60 m apart, has BOTH in
// reach, which is the only shape where "nearest" and "first in reach" differ; identify_layer 5b's lesson),
// and the router the way in is planned by - STUBBED AND STEERABLE, mirroring
// guard_resume.js's: the real planNogoRoute returns kr.route.slice(1) (the start EXCLUDED, the target
// LAST) and {degraded:true} with no model. `coverHook` lets a check change the world DURING the resume's
// awaits, which is the only way to drive its "still paused?" re-ask.
var center = { lat: 43.07, lon: -70.76 }, zoom = 15;
var pinNext = null, pinCalls = [], coverHook = null;
function holdOpts() { return {}; }
// THE SPLIT'S OWN END, ASKED AGAINST THE VESSELS NOT UNDER WAY (2026-12-06, the hand-over's P7; 1t8-1t10). passage.js's
// passageKo folds the AIS read a plan holds - `nogo.ais`, which planInsideChart sets to THIS command's read while it plans -
// into a copy of the chart; this world's hands back that read itself as the copy's `moored`, so a check can see which read
// the end was asked in. mooredHoldTarget is passage.js's own (tests/ais_keepout.js M13); here it answers what a check sets.
function passageKo(base) { return { ...(base || {}), moored: nogo.ais ? [nogo.ais] : [] }; }
var mooredAsked = [], mooredAnswer = null;
function mooredHoldTarget(to, opts, koV) {
  mooredAsked.push({ to: { lat: to.lat, lon: to.lon }, koV });
  return mooredAnswer ? mooredAnswer(to, koV) : null;
}
function heldOffWhy(h) { return "the point sits inside " + ((h && h.kind) || "a keep-out"); }
function takeDownBanner() {}
function ensureNogoCovers() { if (coverHook) coverHook(); return Promise.resolve(); }
// the held path and the contacts (2026-09-27): none in this world - the amend path is its subject
var aisKoDrawn = [], aisAvoid = null;
const { aisAvoidKeepouts, aisRoundKeepout, convexHull } = require("../static/js/ais_keepout.js");   // the way in keeps a ship-length round a contact
function guardHeldOffer() { return null; }
async function resumeHeldSurvey() { throw new Error("the held path is ais_avoid.js's subject"); }
function planNogoRoute(from, to, opts) {
  pinCalls.push({ from, to, opts });
  if (pinNext) return pinNext;
  if (!nogo.ready || !nogo.ko || !nogo.frame) return { route: [{ lat: to.lat, lon: to.lon }], direct: true, degraded: true };
  return { route: [{ lat: to.lat, lon: to.lon }], direct: true, routed: false };
}

// eslint-disable-next-line no-eval
eval([
  // ⚠ THE OPERATOR'S START CARRIES THE STAND-DOWN RELEASE (2026-11-02, HONOLULU) - resumeRun and
  // resumeFromHere are presses, so both send SUP_RELEASE. Lifted, never stubbed: see ais_avoid.js.
  grabDecl("SUP_RELEASE"),
  grab("govRaiseHeld"),   // the governor's refusal-to-raise, which the speed-zone release banner asks too (2026-11-02)
  grabDecl("RESUME_BACK_LENGTHS"),
  // markPause DELEGATES to lineMark, which the clearance guard's hold takes as well
  // (tests/guard_resume.js) - one implementation of "which line, how far along, which way",
  // because a second copy is a copy no mutation has ever been run against.
  grab("resumeBackM"), grab("alongLineM"), grab("indexedRoute"), grab("lineMark"), grab("markPause"),
  // the DRAWN-LINE numbering every "line N" now goes through (review #18) - the page's own, not a stub
  grab("lineSetKey"),
  grabDecl("LINE_PART_OFFSET_M"), grabDecl("_drawnLines"), grab("linePartContinues"), grab("drawnLines"),
  grab("lineNo"), grab("lineCount"), grab("linePartTxt"),
  grab("resumePointOn"), grab("backtrackClear"),
  // the speed in words (2026-10-09, whole knots): dropCornerSlow and the release note say a key through these
  grab("isStepKey"), grab("spdTxt"), grab("slowestSelectableKey"),
  grab("roleSpeed"), grab("roleSpeedMS"), grab("linePhase"), grab("currentActivity"),
  // sendSpeed is the one door a speed command reaches the wire by (2026-09-22).
  // ⚠ THE LAUNCH GRANT REACHES THE CLASSIFIER (R8). currentActivity() returns role "depart"
  // while a grant stands, so `grant` must exist here or speedRole() - which every governor
  // check in this file goes through - is a bare ReferenceError. Null in this world: no berth
  // is latched, so the classifier answers exactly as it always did, and these checks are the
  // evidence that the OPEN regime is unchanged.
  "let grant = null;",
  "let startSwing = null;",   // the swing onto her first leg from rest (2026-12-13): currentActivity reads its latch - none in this world
  grabDecl("SPEED_RESEND_MS"), grabDecl("speedWant"),
  grab("sendSpeed"), grab("commandSpeed"),
  grab("slowestMakingWayKey"), grab("slowKeyFor"), grab("setMsNow"), grab("makesWayKey"),   // the resume at the slowest speed that makes way (2026-09-26)
  grab("sogHull"), grab("isSogKey"), grab("sogLimitsKn"), grab("keyTwKn"), grab("keyTwMaxKn"), grab("keyFaster"), grab("restoreSpeed"),
  grab("patClipBufM"),                                                     // the standoff the upload routes its transits at (2026-09-26)
  // ... and since 2026-10-06 the Upload hands routePlan the TRANSIT standoff (the turn radius at the plan speed); this
  // world drives the resume's sequencing, not that number, so the coverage clip stands in for it here.
  // ⚠ A FUNCTION DECLARATION, NOT A const: this bundle is a direct eval, and a const declared inside one stays inside
  // it (the note at inkYield below) - doUpload is eval'd separately and reached a ReferenceError, 16 checks red.
  "function transitStandoffM(){ return patClipBufM(); }",
  // ... and since 2026-10-06 the resume's amend splices at the index the VESSEL spliced at (the real spliceAt, reading
  // the reply's count) and records where her leg begins (legStartsHere - the guard is not in this world, so a stub)
  grab("spliceAt"), "function legStartsHere(){}",
  // RESUME FROM HERE (2026-09-26): the snap, the leg search and the resume itself - the real ones, driven in 18-19k.
  grabDecl("IDENTIFY_PX"), grabDecl("LINE_MATCH_M"), grab("onLineM"), grab("lineOfLeg"),
  grab("resumeHereAt"), grab("legOfLine"), grab("alongAsRun"), grab("resumeFromHere"),
  grab("koWithAis"),                              // the contacts fold into the way in (2026-09-27)
  grab("sameContact"), grab("aisHerPoly"), grab("koRoundHer"), grab("tautRoundHer"),   // the tighter way round (2026-09-28)
  "const { blocked, clearanceM } = require('../static/js/keepouts.js');",
  // THE WAY IN IS PLANNED THROUGH planInsideChart (2026-10-03) - the page's own - with her and the contacts' model taken
  // again inside the plan. This world's model has no box and its router never runs past one, so it hands the plan
  // straight back; reading further and planning again is tests/chart_box.js's subject. tautRoundHer judges its routes
  // against the box with the real beyondChart.
  "const { beyondChart, beyondChartSay } = require('../static/js/passage.js');",
  "const { boxAround } = require('../static/js/inkreads.js');",
  grabDecl("CHART_WIDEN_ROUNDS"), grabDecl("CHART_WIDEN_PAD_M"), grabDecl("bbUnion"),
  // ... and the words a refusal is said in (1y drives the Upload's)
  grabDecl("STALL_TICK_MS"), grabDecl("ENC_MAX_SPAN_DEG"), grab("encSpanRefusal"), grab("sizeWhy"), grab("lateKeeps"), grab("unchartedTip"),
  "function aisKeepoutsNow(){ return aisKoDrawn; }",
  // the vessels along a passage (2026-10-07): no AIS proxy answers here, so the read takes nothing - tests/chart_box.js 10
  "async function readPassageAis(){}",
  // open water first's read of the water it searches (2026-10-14): tests/open_water.js's - none here
  "async function openWaterRead(){ return null; }",
  // a new mission's history (2026-10-14, newMission): tests/action_history.js and command_result.js 54 - none here
  "function newMission(){}",
  // THE ROUTE WORKER (2026-10-12) is not here: each search runs on this thread as it always did (tests/route_worker.js); and the
  // stop-class presses withdraw a plan in flight - the page's own (tests/route_worker.js 12-13)
  "async function planOffThread(job, here){ return here(); }", "let routeStopGen = 0, routeStopName = null;", grab("routeStopPressed"),
  // (a command's chart reads as one, 2026-11-16 - the read's bound: tests/unread_water.js 3c and nogo_readout.js 35 drive it)
  grab("commandReads"), grab("planInsideChart"),
  // review #14: the guard and the governor act only in the SUPERVISING tab; this world is that tab. A view-only one is tests/supervisor_page.js's subject.
  "const supervising = () => true;",
  // speedGovernor reads the JUNCTION corner set (2026-09-19, tests/corner_slow.js) and
  // resumeRun now DROPS it (2026-09-22): the amended tail begins at a rejoin point the
  // measurement never walked. dropCornerSlow reads all four, so the door comes across too.
  // ⚠⚠ THE FOUR ARE DECLARED OUT AT MODULE SCOPE, NOT IN THIS BUNDLE, AND THAT IS THE
  // WHOLE POINT. A `let` inside a direct eval lives in the eval's own scope and nothing
  // outside can reach it - so a fixture writing `cornerSlow = new Set([2,3])` out there in
  // sloppy mode creates a SECOND, unread global and the subject never sees it. Driven that
  // way, checks 12f-12h all read back their own untouched fixture: two of them failed, and
  // 12g PASSED, reporting "the set survived a refusal" about a set nothing had ever
  // referred to. guard_resume records the same trap about holdWant.
  grab("dropCornerSlow"),
  // took() is the page's ONE test for "did the command land?" - carried across rather
  // than restated, so a change to it is a change here.
  grab("took"), grab("speedRole"), grab("speedGovernor"), grab("resumeRun"),
  // THE LEAD (2026-10-03): speedGovernor asks leadSpeedKey every frame; with no slowdown block on V.VESSEL it answers null at once
  "let govLead = null;", grab("leadSpeedKey"), grab("leadFor"),
  "let zoneHeld = null, zoneRestore = null; const zoneCap = () => null, zoneTrack = () => {}, zoneOnlyGovern = () => null;",   // speed zones (2026-10-16): none in this world - tests/speed_zones.js drives them
  "function __backLengths(){ return RESUME_BACK_LENGTHS; }",
  "function __setPauseMark(m){ pauseMark = m; }",
  "function __resumeSlow(){ return resumeSlow; }",
  "function __setResumeSlow(v){ resumeSlow = v; }",
].join("\n"));

// ⚠ EVERY CALL INTO THE SUBJECT IS WRAPPED. A mutation that removes a guard makes the real
// function THROW, and an unguarded call here would kill the run before a single FAIL line
// printed — which the mutation runner scores as SURVIVED, strictly worse than the check not
// existing. Removing markPause's `!L` guard did exactly that.
function tryMark() { try { markPause(); return null; } catch (e) { return "RAISED " + e.message; } }

// A single 400 m line running due EAST, and a second running due WEST beside it, so the
// suite can drive a boat that is going the "wrong" way along a->b.
const ref = planeFrame({ lat: 43.07, lon: -70.76 });
const ll = (e, n) => fromEN(e, n, ref);
const LINE_E = { a: ll(0, 0), b: ll(400, 0) };          // a->b is east
const LINE_W = { a: ll(400, 60), b: ll(0, 60) };        // a->b is WEST
const along = (L, p) => alongLineM(L, p);

console.log("A paused survey leaves a hole, and the resume has to close it:");

// ── 1-2. THE BUTTON SAYS SO, AND KEEPS SAYING SO ───────────────────────────────────
// A held run is a boat sitting in the tide with a hole growing in its coverage. The one
// control that ends it flashes until somebody answers it, and it is the control that
// STARTED the pause — the operator should not have to know that Start was the way back.
{
  const cmdState = grab("applyCmdState");
  check("1. Pause stays live while paused, becomes RESUME, and flashes",
        () => /const held = run==="paused";/.test(cmdState)
              && /\$\("#b_pause"\)\.disabled = !\(run==="running" \|\| held\);/.test(cmdState)
              && /textContent = held \? "Resume" : "Pause"/.test(cmdState)
              && /classList\.toggle\("flash", held\)/.test(cmdState),
        "it used to gray out the moment it worked, leaving Start as the only way back");
  // ⚠ A FLASH IS A SAFETY READOUT, NOT DECORATION, so it has to be legible to somebody who
  // cannot take a blinking light. Reduced motion gets the same state as a steady amber.
  check("2. ... and the flash has a still fallback under prefers-reduced-motion",
        () => /@keyframes cbtnFlash/.test(H)
              && /prefers-reduced-motion: reduce[\s\S]{0,160}?\.cbtn\.flash\{animation:none/.test(H),
        "the state must survive the animation being switched off");
  // AN UPLOAD NEVER CHANGES WHAT THE BOAT IS DOING (review #3). The resume above pauses, uploads
  // and starts - which only works because a plan uploaded to a running link is STAGED - and the
  // operator's own Upload to a station-keeping boat needs Start to stay live for it.
  check("1b. Start stays live for a STAGED plan while the run reads running, and Upload is off while under way",
        () => /const underWay = run==="running" && !\(s\.status\|\|\{\}\)\.holding;/.test(cmdState)
              // ⚠ GAINED A FOURTH TERM 2026-09-19, and this is EXTENDED rather than loosened:
              // all four must be present or this reds. Upload is awaited before it POSTs now
              // (it measures where the hull goes at every corner first), so the button has to
              // be dead for that window - otherwise Start in the gap runs the PREVIOUS staged
              // plan while the operator believes the new one went up. See tests/corner_slow.js 21.
              && /\$\("#b_upload"\)\.disabled = !armed \|\| estop \|\| underWay \|\| uploadBusy;/.test(cmdState)
              // (2026-12-23: a way out staged by Upload - the passage to a plan that starts far from her - makes Start live
              //  with nothing uploaded; with none staged the gate is the one above, term for term. tests/far_survey.js 15
              //  runs it in each state.)
              && /\$\("#b_start"\)\.disabled = !armed \|\| estop \|\| \(!wayOut && \(!s\.plan_uploaded \|\| \(run==="running" && !s\.plan_staged\)\)\);/.test(cmdState),
        "without the staged clause Start is dead after a staged upload; without underWay Upload offers a click the server refuses");
  // 1b2 (the review of 2026-11-29): the Upload title was written only while a measure ran - `if(uploadBusy) ...title = ` -
  // and never cleared, so for the rest of the session it named a measure that was not running, and Upload from here on
  // the survey list quoted it as its refusal (tests/survey_table.js 27). The page's own statement, run in each state.
  const at = cmdState.indexOf('$("#b_upload").title = ');
  const stmt = at < 0 ? "" : cmdState.slice(at, cmdState.indexOf(";", at) + 1);
  const guarded = at >= 0 && /if\s*\([^)]*\)\s*$/.test(cmdState.slice(Math.max(0, at - 40), at));
  const titleIn = (st) => { const b = {}; new Function("$", "estop", "armed", "underWay", "uploadBusy", stmt)(
                              () => b, st.estop, st.armed, st.underWay, st.busy); return b.title; };
  const T1c = stmt ? { estop: titleIn({ estop: true, armed: true }), unarmed: titleIn({ armed: false }),
                       underWay: titleIn({ armed: true, underWay: true }), busy: titleIn({ armed: true, busy: true }),
                       open: titleIn({ armed: true }) } : {};
  check("1b2. ... and Upload's title says WHY on every pass, in the gate's own order - E-STOP, not armed, under way, "
        + "measuring - and once open, what it does; never a measure that is not running",
        () => !!stmt && !guarded && /E-STOP/.test(T1c.estop) && /ARM/.test(T1c.unarmed) && /under way/.test(T1c.underWay)
              && /Measuring/.test(T1c.busy) && /Start/.test(T1c.open)
              && [T1c.estop, T1c.unarmed, T1c.underWay, T1c.open].every((t) => !/Measuring/.test(t || "")),
        () => (guarded ? "written only under an if; " : "") + JSON.stringify(T1c));
}

// ── 3-4. THE MARK IS TAKEN AT THE PRESS ────────────────────────────────────────────
{
  mission = { lines: [LINE_E], waypoints: [LINE_E.a, LINE_E.b],
              speeds: { transit: "high", turn: "low", survey: "survey" } };
  S = { behavior: "survey", run: "running", status: {} };
  runLineIdx = 0; runRoute = [LINE_E.a, LINE_E.b]; window._wpIndex = 1;
  asv = ll(150, 0);
  const raised1 = tryMark();
  const atPress = pauseMark && { ...pauseMark };
  asv = ll(150, 25);                       // ...and now the tide has set her 25 m off
  check("3. the mark is the position at the PRESS, not wherever she drifted to",
        () => !!atPress && Math.abs(atPress.along - 150) < 0.5
              && distTo(atPress.at, ll(150, 0)) < 0.5,
        () => "marked " + atPress.along.toFixed(1) + " m along the line; the boat is now "
              + distTo({ lat: asv.lat, lon: asv.lon }, atPress.at).toFixed(0)
              + " m from that mark. Re-reading the position on resume would return the "
              + "DRIFT, and back the boat up from the wrong place");

  runLineIdx = -1; asv = ll(150, 0); const raised2 = tryMark();
  const offLine = pauseMark;
  runLineIdx = 0; S = { behavior: "goto", run: "running", status: {} };
  const raised3 = tryMark();
  const offSurvey = pauseMark;
  // ⚠ 4b. AND THERE IS NO MARK WHEN THIS PAGE DOES NOT HOLD THE ROUTE THE INDEX COUNTS
  // INTO. lineMark reads the DIRECTION along the line off the waypoint the boat is steering
  // for - its own comment says "getting this backwards would back the boat up into
  // UNsurveyed water" - and `_wpIndex` counts into the UPLOADED route, which a page loaded
  // mid-run does not hold. `mission.waypoints` is a different, shorter array whenever
  // ⚠ AT THIS SCOPE, not inside the upload block: a `const` declared in there is invisible
  // to the checks below, which is how a fixture ends up reading its own untouched default.
  var covered = null, routedAfterCover = null;
  // routePlan spliced a detour in, so the waypoint at that index is some other corner
  // entirely. Refusing the mark gives up the BACKTRACK, never the resume: check 12 already
  // holds that a resume without a mark still runs, from where she lies.
  runLineIdx = 0; S = { behavior: "survey", run: "running", status: {}, wp_total: 40 };
  runRoute = null;                              // reloaded: the drawn plan and nothing else
  mission.waypoints = [LINE_E.a, LINE_E.b];     // ...2 waypoints against her 40
  asv = ll(150, 0); window._wpIndex = 1;
  const raised4 = tryMark();
  const noRoute = pauseMark;
  S = { behavior: "survey", run: "running", status: {}, wp_total: 2 };   // degraded: ONE array
  const raised5 = tryMark();
  const degraded = pauseMark;
  check("4b. ... nor when the page does not hold the route the vessel's index counts into "
        + "- but a DEGRADED upload, where the drawn plan IS that route, still marks",
        () => noRoute === null && !raised4 && !!degraded && !raised5,
        () => "reload (2 drawn vs wp_total 40) -> " + (noRoute ? "MARKED" : "no mark")
            + "; degraded upload (2 vs 2) -> " + (degraded ? "marked" : "NO MARK")
            + ". The direction is read off the waypoint she is steering for, and on a "
            + "reloaded page that index names a corner of a different array");

  check("4. ... and there is NO mark when she was not on a coverage line",
        () => offLine === null && offSurvey === null && !raised2 && !raised3,
        "mid-turn, on the approach, or on a Go-To there is no line to back down, and "
        + "inventing one would drive the boat along a leg it was never running");
}

// ── 5-7. TWELVE BOAT LENGTHS BACK, THE WAY SHE CAME ────────────────────────────────
{
  const back = 12 * 7.71;                                   // this hull, 92.5 m
  // Running EAST (a->b), paused 150 m along: back down the line is WEST, to 57.5 m.
  const east = resumePointOn(LINE_E, { along: 150, fwd: 1 }, back);
  check("5. she rejoins the line twelve boat lengths BEHIND the pause point",
        () => Math.abs(along(LINE_E, east) - (150 - back)) < 0.5,
        () => "paused 150.0 m along, rejoins at " + along(LINE_E, east).toFixed(1)
              + " m — " + back.toFixed(1) + " m back over water she has already surveyed, "
              + "so the new coverage overlaps the old before it reaches the hole");

  // ⚠ AND THE DIRECTION IS READ OFF THE ROUTE, NOT ASSUMED. A plan edited in WPT mode need
  // not run a->b, and backing the WRONG way would drive her into water never surveyed and
  // lay the overlap on the far side of the gap.
  mission = { lines: [LINE_W], waypoints: [LINE_W.a, LINE_W.b],
              speeds: { transit: "high", turn: "low", survey: "survey" } };
  S = { behavior: "survey", run: "running", status: {} };
  runLineIdx = 0; runRoute = [LINE_W.a, LINE_W.b]; window._wpIndex = 1;
  asv = ll(250, 60);                                        // 150 m along a WEST-running line
  tryMark();
  const west = resumePointOn(LINE_W, pauseMark, back);
  const fwdW = pauseMark.fwd;

  // ⚠ AND THE CASE THAT ACTUALLY SEPARATES "READ" FROM "ASSUMED": a boat running b→a. On
  // LINE_W above she runs a→b and fwd is +1, which is also what an ASSUMED +1 gives — so
  // that fixture alone cannot tell the two apart, and a mutation hard-coding fwd = 1
  // survived it. Here the route runs her b→a, where the correct answer is −1.
  mission = { lines: [LINE_E], waypoints: [LINE_E.b, LINE_E.a],
              speeds: { transit: "high", turn: "low", survey: "survey" } };
  runLineIdx = 0; runRoute = [LINE_E.b, LINE_E.a]; window._wpIndex = 1;   // steering for a
  asv = ll(150, 0);
  tryMark();
  const fwdRev = pauseMark && pauseMark.fwd;
  const rev = resumePointOn(LINE_E, pauseMark, back);
  check("6. the way she came is read off the route, not assumed — including b→a",
        () => fwdW === 1 && Math.abs(along(LINE_W, west) - (150 - back)) < 0.5
              && fwdRev === -1 && Math.abs(along(LINE_E, rev) - (150 + back)) < 0.5,
        () => "a→b line: fwd " + fwdW + ", rejoins at " + along(LINE_W, west).toFixed(1)
              + " m of 150.0  |  the SAME line flown b→a: fwd " + fwdRev + ", rejoins at "
              + along(LINE_E, rev).toFixed(1) + " m — further ALONG in a-to-b terms, which "
              + "on the water is back the way she came. Assuming +1 sends her forward into "
              + "water never surveyed and lays the overlap on the far side of the hole");

  const early = resumePointOn(LINE_E, { along: 20, fwd: 1 }, back);
  check("7. ... and backing past the start of the run is clamped to the run",
        () => Math.abs(along(LINE_E, early)) < 0.01,
        () => "paused 20 m into the line, twelve lengths back is "
              + (20 - back).toFixed(1) + " m — off the end of it, where the water is the "
              + "turn she has just flown. Clamped to " + along(LINE_E, early).toFixed(2) + " m");
}

// ── 8. THE DISTANCE BELONGS TO THE HULL ────────────────────────────────────────────
{
  check("8. twelve BOAT LENGTHS, from the vessel profile, not a constant in the page",
        () => __backLengths() === 12 && Math.abs(resumeBackM() - 12 * 7.71) < 0.01
              && /V\.VESSEL && V\.VESSEL\.hull && V\.VESSEL\.hull\.loa_m/.test(grab("resumeBackM")),
        () => "12 x 7.71 m = " + resumeBackM().toFixed(1) + " m on this hull; the 1.9 m "
              + "launch would back up 22.8 m and the 4.21 m BEN 50.5 m. A bare 12 m would "
              + "be a fifth of the overlap on the big hull and ten times too much on the small");
  const savedV = V.VESSEL; V.VESSEL = null;
  const none = resumeBackM();
  V.VESSEL = savedV;
  check("8b. ... and a vessel with no length declared gets no backtrack, not a guess",
        () => none === 0,
        "0 m, so resumeRun skips the amendment entirely rather than backing up by a "
        + "made-up distance");
}

// ── 9-12. THE AMENDMENT, DRIVEN ────────────────────────────────────────────────────
// ⚠ DRIVEN, BECAUSE READING resumeRun's TEXT PROVED NOTHING. The first cut of these four
// grepped the function body, and a control mutation that made the backtrack unreachable
// (`const to = null`) left every one of those strings in place and every check green. The
// feature was switched off and the suite said it was fine. So: run the real thing, on a
// real line, and read what it SENT.
// ⚠ THE KEEP-OUT MODEL IS ASSIGNED TO THE MODULE BINDING, NOT TO globalThis. `var nogo` at
// the top of a CommonJS module is NOT a property of the global object, and the eval'd
// resumeRun closes over the module binding — so an override written to globalThis silently
// did nothing and check 12 ran against clear water while claiming to test a foul way back.
async function drive(ko) {
  mission = { lines: [LINE_E], waypoints: [LINE_E.a, LINE_E.b],
              speeds: { transit: "high", turn: "low", survey: "survey" } };
  S = { behavior: "survey", run: "paused", armed: true, estop: false, status: {} };
  runLineIdx = 0;
  runRoute = [LINE_E.a, LINE_E.b, ll(400, 60), ll(0, 60)];   // line 1, then the next line
  window._wpIndex = 1;                                        // steering for LINE_E.b
  asv = ll(150, 0);
  nogo = { ready: true, frame: ref, ko: ko || { polys: [], lines: [], points: [], marks: [] }, buffer: 3 };
  tryMark();
  sent = []; notes = []; planIntent = { why: [] }; __setResumeSlow(false);
  await resumeRun();
  const amend = sent.find(x => x.p === "/api/cmd/amend");
  return { sent, amend, route: globalThis.__lastRoute, notes };
}
// The recorder has to keep the amendment's ROUTE, which the plain cmd() stub drops.
function cmd(p, b) { sent.push({ p, speed: b && b.speed });
                     if (p === "/api/cmd/amend") globalThis.__lastRoute = b && b.route;
                     // 12c: a command the console must NOT assume worked (review #6)
                     if (p === globalThis.__failPath)
                       // ⚠ TWO SHAPES OF FAILURE, NOT ONE. cmd() answers {refused:true} when the
                       // VESSEL said no and {refused:false} when the reply never came back,
                       // and the page's rules differ between them - 12g against 12h. A stub
                       // with only the refused shape cannot tell those two checks apart.
                       return Promise.resolve(globalThis.__refuseAmend === false
                         ? { ok: false, error: "no answer", sent: true, refused: false }
                         : { ok: false, error: "simulated refusal", sent: true, refused: true });
                     return Promise.resolve({ ok: true, state: {} }); }

(async () => {
  const back = 12 * 7.71;
  const r = await drive();
  const paths = r.sent.map(x => x.p);
  check("9. the resume AMENDS the running plan rather than re-uploading it",
        () => paths.includes("/api/cmd/amend") && !paths.includes("/api/cmd/upload")
              && paths.includes("/api/cmd/start"),
        () => "sent " + JSON.stringify(paths) + " — an upload resets the waypoint index to "
              + "zero and would re-run the survey from line 1; an amendment keeps the flown "
              + "prefix and the run");

  const rte = r.route || [];
  check("10. ... with the new point first and the whole unflown remainder behind it",
        () => rte.length === 4 && Math.abs(along(LINE_E, rte[0]) - (150 - back)) < 0.5
              && distTo(rte[1], LINE_E.b) < 0.5 && runRoute.length === 5,
        () => "amended route is " + rte.length + " waypoints: rejoin at "
              + (rte[0] ? along(LINE_E, rte[0]).toFixed(1) : "--") + " m along, then the "
              + (rte.length - 1) + " she had left to fly. The drawn route went to "
              + runRoute.length + ", so the chart shows the track she is on");

  // ⚠ ORDER. amend_plan needs a RUNNING plan, and pause leaves _running true while stopping
  // the prop — so the remainder can be rewritten before anything moves. Releasing the run
  // first would give her a frame or more of the OLD plan: away toward the line end she was
  // heading for, from wherever the tide had put her.
  check("11. amend, then the speed, then start — she never makes way on the old plan",
        () => paths.indexOf("/api/cmd/amend") < paths.indexOf("/api/cmd/speed")
              && paths.indexOf("/api/cmd/speed") < paths.indexOf("/api/cmd/start")
              && r.sent.find(x => x.p === "/api/cmd/speed").speed === "low",
        () => JSON.stringify(paths) + ", the speed being '"
              + r.sent.find(x => x.p === "/api/cmd/speed").speed + "'");

  // A wall right across the water she would back through. Real keep-outs, real legClear.
  const ring = pts => [pts.map(([e, n]) => { const p = ll(e, n); return [p.lon, p.lat]; })];
  const wall = buildKeepouts(ref, { land: true, depth: true, haz: true, area: false },
    { min: 2, max: 0 },
    [{ role: "land", cls: "Land_Area", props: {}, geometry: { type: "Polygon",
       coordinates: ring([[80, -30], [110, -30], [110, 30], [80, 30], [80, -30]]) } }]);
  const foul = await drive(wall);
  const foulPaths = foul.sent.map(x => x.p);
  check("12. a foul way back gives up the BACKTRACK, and never the resume",
        () => !foulPaths.includes("/api/cmd/amend") && foulPaths.includes("/api/cmd/start")
              && foul.notes.join(" ").includes("WITHOUT the backtrack"),
        () => "with a keep-out across the way back she sent " + JSON.stringify(foulPaths)
              + " and said \"" + (foul.notes[0] || "") + "\" — the run resumes either way; "
              + "it is the backtrack that is given up");

  // ...and the hold is set whichever branch was taken.
  check("12b. ... and the low-speed hold is set either way",
        () => __resumeSlow() === true
              && foul.sent.some(x => x.p === "/api/cmd/speed" && x.speed === "low"),
        "a resume is cautious whether or not there was a line to back down");
  __setResumeSlow(false);

  // ── 12c-12e. EACH STEP HAS TO LAND BEFORE THE NEXT GOES (review #6) ──────────────────────
  // resumeRun awaited LOW and then sent Start whatever LOW had answered - so a refused or lost
  // speed command resumed at the old speed while the note said LOW, and resumeSlow kept the
  // governor from ever correcting it. And cmd() answered a network error with {}, which every
  // `r.error` check in the page read as success.
  //
  // PROVEN BY MUTATION, sidecar ASV_HTML, 3 mutations, 3 killed:
  //   resumeRun ignores a refused LOW                  -> 12c
  //   cmd() answers a network error with {} again      -> 12d
  //   cmd() drops ok:false on an HTTP refusal          -> 12e
  globalThis.__failPath = "/api/cmd/speed";
  const refusedLow = await drive();
  globalThis.__failPath = null;
  check("12c. a resume whose LOW is refused does NOT start, keeps no low-speed hold, and says so",
        () => !refusedLow.sent.some(x => x.p === "/api/cmd/start") && __resumeSlow() === false
              && /Resume stopped/.test(refusedLow.notes.join(" ")),
        () => "sent " + JSON.stringify(refusedLow.sent.map(x => x.p)) + "; note: "
              + (refusedLow.notes.find(n => /Resume/.test(n)) || "none"));
  __setResumeSlow(false);

  // -- 12f-12h. THE CORNER SET DIES WITH THE ROUTE IT INDEXED -----------------------------
  // The amended tail begins at a REJOIN POINT cornerSlowPlan never walked, and inserting it
  // changes the geometry of the corner either side of it. Every index in the set names a
  // corner of a plan the vessel is no longer flying, and speedGovernor is asked again on the
  // very next state frame - so the console would command LOW at a waypoint that has moved, or
  // stay at the survey speed through one that has not. The page's own rule, from the upload:
  // a slow command at the wrong waypoint is worse than none.
  //
  // ⚠ AND THE SAYING IS HALF THE BEHAVIOR. The operator was PROMISED corner slowing when
  // they uploaded. A plan whose backtrack lengthens it would fall silent on the length key by
  // itself, with nothing on screen - which is the same wrong outcome arrived at quietly.
  const armCorners = () => {
    cornerSlow = new Set([2, 3]); cornerUnanswered = [4];
    cornerSlowFor = 99; cornerPlanKey = "survey";
  };
  const cornersNow = () => ({ slow: cornerSlow.size, un: cornerUnanswered.length,
                              key: cornerSlowFor });

  armCorners();
  const okDrop = await drive();
  const afterOk = cornersNow();
  check("12f. an ACCEPTED resume drops the corner set with the route it indexed, and says so",
        () => afterOk.slow === 0 && afterOk.un === 0 && afterOk.key === -1
              && /CORNER SLOWING HAS LAPSED/.test(banners.join(" ")),
        () => "2 slowing + 1 unanswered before -> " + afterOk.slow + " + " + afterOk.un
            + ", key " + afterOk.key + "; banners: "
            + (banners.filter(b => /CORNER/.test(b)).length) + ". The rejoin point is a "
            + "corner the measurement never walked and it moves the two either side of it");

  // ⚠ THE ARM THAT MAKES THE OTHER TWO MEAN SOMETHING. A refusal establishes she is still
  // flying the plan the corners were measured on, so a console that drops the set here has
  // thrown away a live measurement for nothing - and an unconditional drop at the top of
  // resumeRun passes 12f and 12h identically.
  armCorners();
  banners = [];
  globalThis.__failPath = "/api/cmd/amend";
  globalThis.__refuseAmend = true;
  await drive();
  globalThis.__failPath = null; globalThis.__refuseAmend = false;
  const afterRefused = cornersNow();
  check("12g. ... and a REFUSED amendment keeps it - she is still flying the plan it measured",
        () => afterRefused.slow === 2 && afterRefused.un === 1 && afterRefused.key === 99
              && !/CORNER SLOWING HAS LAPSED/.test(banners.join(" ")),
        () => "after a refusal: " + afterRefused.slow + " slowing + " + afterRefused.un
            + " unanswered, key " + afterRefused.key + ", "
            + banners.filter(b => /CORNER/.test(b)).length + " lapse banner(s). The vessel "
            + "said no, so nothing about the route she is flying changed");
  __setResumeSlow(false);

  // A LOST reply establishes nothing - she may have taken the amendment.
  armCorners();
  banners = [];
  globalThis.__failPath = "/api/cmd/amend";
  globalThis.__refuseAmend = false;
  await drive();
  globalThis.__failPath = null;
  const afterLost = cornersNow();
  check("12h. ... and a LOST one drops it, because the console cannot say which route she is on",
        () => afterLost.slow === 0 && afterLost.un === 0 && afterLost.key === -1
              && /CORNER SLOWING HAS LAPSED/.test(banners.join(" ")),
        () => "after a lost reply: " + afterLost.slow + " slowing + " + afterLost.un
            + " unanswered, key " + afterLost.key + ". Same asymmetry the upload and the "
            + "edge rung both keep - `refused` is an answer, silence is not");
  __setResumeSlow(false);
  banners = [];

  {
    const fnotes = [];
    const flashNote = (m) => fnotes.push(m);
    // Since review #22 cmd records each command in the history and flashes its own refusal through showNote. The
    // history is tests/action_history.js's to prove; here it only has to exist, and the label is the page's own.
    const showNote = (m) => fnotes.push(m), recordAction = () => {};
    // review #14: cmd() asks whether this tab supervises. This world is the supervising tab; the view-only refusal
    // belongs to tests/supervisor_page.js.
    const supervising = () => true;
    const SUPERVISOR_ANY = ["/api/cmd/stop", "/api/cmd/pause", "/api/cmd/estop"];
    const CLIENT_ID = "test-tab";      // cmd() sends the tab's own name; without it every call reads as a throw
    // cmd() bounds its own fetch (2026-09-22). The VALUE is read off the page rather than
    // restated, so a change there is a change here - but it is DECLARED here, because a
    // `const` inside a direct eval stays in that eval's own scope and the cmd() below is
    // built by a different eval, which would not see it.
    const CMD_TIMEOUT_MS = +(/const CMD_TIMEOUT_MS = (\d+);/.exec(grabDecl("CMD_TIMEOUT_MS")) || [])[1];
    // eslint-disable-next-line no-eval
    const cmdLabel = eval("(" + grab("cmdLabel") + ")");
    let fetch = () => Promise.reject(new Error("socket hang up"));
    // eslint-disable-next-line no-eval
    const realCmd = eval("(" + grab("cmd") + ")");
    const offline = await realCmd("/api/cmd/speed", { speed: "low" });
    fetch = () => Promise.resolve({ ok: false, status: 500, json: () => Promise.resolve({ error: "Access is denied" }) });
    const refused = await realCmd("/api/cmd/speed", { speed: "low" });
    check("12d. cmd() answers a network error with an explicit failure, not an empty object",
          () => offline.ok === false && /network/.test(offline.error || ""),
          () => JSON.stringify(offline));
    check("12e. ... and an HTTP refusal carries ok:false with the server's own words",
          () => refused.ok === false && refused.error === "Access is denied",
          () => JSON.stringify(refused) + " notes " + JSON.stringify(fnotes));
  }

  // ── 1c-1g. UPLOAD WITHOUT THE CHART MODEL ASKS FIRST, AND SAYS SO AFTER (review #4) ─────
  // With the keep-out model not ready - still loading, never loaded, or no keep-outs read for
  // the area - Upload used to send the raw survey waypoints with no routed approach and no
  // detours, and no word to the operator, while the clearance guard (which reads the same
  // model) stood down. DRIVEN: the page's own doUpload and guiConfirm, the world stubbed.
  // Async, so it lives in the driven block rather than in finish().
  //
  // PROVEN BY MUTATION, sidecar ASV_HTML, 5 mutations, 5 killed:
  //   the no-fix refusal removed                        -> 1c
  //   the model-not-ready branch goes back to silent    -> 1d, 1e
  //   the question loses {always: true}                 -> 1d
  //   the banner removed                                -> 1e
  //   guiConfirm ignores `always` again                 -> 1g
  {
    const calls = [], unotes = [], banners = [];
    let S = { mode: "sim", run: "idle", status: {} }, asv = { lat: 43.07, lon: -70.71 };
    let mission = { waypoints: [{ lat: 43.08, lon: -70.71 }, { lat: 43.09, lon: -70.71 }] };
    let nogo = { ready: false, busy: false, band: null, note: "nogo not loaded" };
    let runRoute = null, planIntent = null, runUnsafe = [], answer = false, asked = null;
    // ⚠ AN ANSWER THIS FIXTURE CAN CHOOSE. doUpload reads its reply since 2026-09-22, so
    // "what the console said" is part of this world now. The three shapes are the three the
    // page distinguishes: taken, REFUSED in words, and a reply that was lost.
    let reply = null;   // null = taken
    const cmd = (p, b) => { calls.push({ p, b });
      if(reply === "refuse") return Promise.resolve(
        {ok: false, error: "the vessel is running a plan - Hold or Stop it first",
         sent: true, refused: true});
      if(reply === "lost") return Promise.resolve(
        {ok: false, error: "network error", sent: true, refused: false});
      // ⚠ A COMMAND GIVEN WHILE THIS ONE IS OUT. The clearance guard commands the boat at
      // 4 Hz throughout the round trip, and this upload followed a routing that can take
      // seconds - so a guard deviation or an escape landing inside the window is ordinary,
      // not exotic. It installs a picture, which is what setPlanIntent means.
      if(reply === "race"){ runRoute = [{lat: 9, lon: 9}]; setPlanIntent("escape"); }
      // (and the guard's routed re-approach to her hold, drawn as its own upkeep - guardOwn, counting nothing - under the
      // run's own kind: a Go-To's hold here, so a withdrawal that named the picture up would say "goto": 1n2)
      if(reply === "upkeep"){ runRoute = [{lat: 8, lon: 8}]; setPlanIntent("goto", null, runRoute, true); }
      return Promise.resolve({ ok: true, state: replyState }); };
    // (what the console answers with: {} - an idle boat, the plan taken at once - or a STAGED one, 1t7)
    let replyState = {};
    const flashNote = (m) => unotes.push(m), showBanner = (m) => banners.push(m);
    const violatedAll = [];                    // what Upload's refusal highlights (1z7)
    const render = () => {}, setViolations = (r) => { violatedAll.push(r); }, clearViolation = () => {};
    // doUpload measures where the HULL goes at every corner of the routed plan since
    // 2026-09-19 (tests/corner_slow.js), so the function's new dependencies have to exist
    // in this scope like the rest of its world. The REAL cornerSlowPlan is used rather
    // than a stub: on these two-point fixtures it returns an empty set before it touches
    // the frame or the keep-out model, so 1j's 'an ordinary upload is SILENT' still means
    // what it says instead of meaning 'the stub said nothing'.
    const { cornerSlowPlan } = require("../static/js/turns.js");
    const SPEED_ROLES = ["transit", "turn", "survey"];
    // ⚠ ONE vessel model, carrying what BOTH halves of this world read: the hull for
    // minTurnRadiusM and berthNeedM (the launch grant), and all three speed keys for
    // cornerSlowPlan (which walks the routed plan at the survey speed against the low one).
    // The merge that brought the grant in declared V TWICE - once from each side, in two
    // places neither side had touched - and the file stopped parsing. A clean textual merge
    // is not a working one.
    const V = { VESSEL: { hull: { loa_m: 1.9 } },
                SPEED_KN: { low: 1.5, survey: 3.0, high: 6.0 } };
    const roleSpeed = () => "survey";
    // The per-leg speed keys doUpload hands cornerSlowPlan (2026-09-24). Null for every leg
    // here: these are two-point fixtures with no committed lines, and null is the planKey
    // fallback - the real body is driven in tests/corner_slow.js 14c.
    const routeSpeedKeys = () => () => null;
    // ... asked once per leg through the page's own memoLegKeys (2026-11-06, the Upload freeze; corner_slow.js 14e)
    // eslint-disable-next-line no-eval
    const memoLegKeys = eval("(" + grab("memoLegKeys") + ")");
    let cornerSlow = new Set(), cornerUnanswered = [], cornerPlanKey = "survey";
    // doUpload disables the Upload button for as long as it is measuring corners and
    // restores it in a finally, so the world needs the command-state applier. Recorded
    // rather than stubbed away: the sequence is the property worth being able to see.
    let uploadBusy = false; const busySeq = [];
    const applyCmdState = () => busySeq.push(uploadBusy);
    let liveDisc = 12;                                   // (the water now round a point, this frame's contacts in it)
    const legReasons = () => [], kindsSummary = () => "", holdClearAt = () => liveDisc;
    // ⚠ THE GENERATION LIVES WHERE THE PAGE PUTS IT - inside setPlanIntent, which is
    // called at every site that installs a NEW commanded route and at neither that amends
    // one. doUpload fences its draw on it now ("the draw may not overtake a command given
    // since"), so a stub that bumped it elsewhere would test a different rule.
    let planGen = 0;
    // (and the far RTH's two counts - rthFence's - which an Upload TAKEN moves whether or not its picture is drawn: 1n2.
    // The counting itself is end_action 18b's, on the page's own.)
    // (and the press-time counts rthFence takes at the press, since the merge with 3974bff: cmdUnstamped, cmdPressedMax)
    // (and sentGen / sentKind, the pictures of something SENT: every one but a plan blocked here, drawn "unsent" - 1n3)
    let cmdGen = 0, escapeGen = 0, cmdKind = null, cmdUnstamped = 0, cmdPressedMax = 0, sentGen = 0, sentKind = null;
    // (this stub COUNTED NOTHING until 2026-11-16: it counts as the page does now - a copy of setPlanIntent's counting, which
    // passage_sail pins - because 1n3 asks what a draw is handed: a plan blocked here is drawn "unsent", and counts nothing.
    // `spiCalls`: what each draw was handed)
    const spiCalls = [];
    const setPlanIntent = (kind, plan, route, own, at) => { spiCalls.push({ kind, own, at }); planGen++;
      if (own !== "unsent") { sentGen++; sentKind = kind;
        if (!own) { if (kind === "escape") escapeGen++;
                    else { cmdGen++; cmdKind = kind; if (at == null) cmdUnstamped++; else cmdPressedMax = Math.max(cmdPressedMax, at); } } }
      planIntent = { kind, why: [] }; };
    // The page's ONE success test and its operator wording, carried across verbatim so a
    // change to either is a change HERE rather than in a copy that can drift.
    // eslint-disable-next-line no-eval
    const took = eval("(" + grab("took") + ")");
    // eslint-disable-next-line no-eval
    const notTookSay = eval("(" + grab("notTookSay") + ")");
    let detour = false;                  // 1h: routing adds a waypoint, so the ROUTE crosses the limit, not the plan
    // 1y: a route that runs past the water the chart was read over (`uncharted`, as routePlan returns one)
    let pastNext = null, violated = null;
    const setViolation = (r) => { violated = r || null; };
    // (1z7: handed a survey's chart - `ropts.svKo` - it refuses that survey's first leg on it, as routePlan does: in
    // `unroutable`, and its survey in `unroutableSv`; with none, it refuses nothing, as before)
    let routedOpts = null;
    const routePlan = (start, wps, kr, std, at, ropts) => (routedAfterCover = covered !== null, routedOpts = ropts || null, {
      route: wps.map((p) => ({ lat: p.lat, lon: p.lon })).concat(detour ? [{ lat: 43.085, lon: -70.70 }] : []),
      unroutable: ropts && ropts.svKo ? [[wps[0], wps[1]]] : [],
      ...(ropts && ropts.svKo ? { unroutableSv: [wps[1].sv] } : {}),
      degraded: !nogo.ready, uncharted: pastNext ? pastNext() : null, ...(insideNext || {}) });
    let insideNext = null;               // 1j3: what routePlan says of legs inside the standoff
    const guiConfirm = (title, msg, opts) => { asked = { title, msg, opts }; return Promise.resolve(answer); };
    // ⚠ RECORDS, DOES NOT SWALLOW (2026-09-22). doUpload now covers the water the plan will
    // use before it routes, the way every other commanded motion does. A stub that just
    // returned would be satisfied by a doUpload that covered the SURVEY alone - which is
    // precisely the defect, since the approach starts wherever the boat is lying. So the
    // points are kept and check 1p reads them.
    // ⚠⚠ AND IT RESOLVES ASYNCHRONOUSLY, ON PURPOSE. A stub that set `covered` before
    // returning made the AWAIT invisible: dropping `await` in doUpload leaves the scan pending
    // while routePlan runs against the un-extended model - the fix doing nothing at all - and
    // that mutation SURVIVED a sweep until this stub started resolving on a later tick.
    // `routedAfterCover` is what actually pins the ordering.
    const ensureNogoCovers = (pts) => Promise.resolve().then(() => {
      covered = (pts || []).map(p => ({lat: p.lat, lon: p.lon}));
      return true;
    });
    // ⚠ THE LAUNCH GRANT (2026-09-19). doUpload now certifies the departure before it sends
    // - see certifyDeparture and DEPARTURE_PARADIGM.md R5-R7. In THIS world no berth is ever
    // latched, so certifyDeparture returns {none:true} at its first line and the upload path is
    // unchanged; but the SYMBOL has to exist, or every check here fails with the upload throwing
    // into doUpload's own catch as "Upload failed", which reads as a routing bug and is not one.
    let grant = null, grantMemo = null;   // S is already declared in this world
    if(!S) S = { berth: null, status: {} };
    const groundVel = () => null, minTurnRadiusM = () => 1.03;
    const { corridorGate, corridorHalfM, grantClockMs, grantedFeatures, isBerth,
            berthNeedM } = require("../static/js/berth.js");
    const { snapCapM } = require("../static/js/hold.js");
    // eslint-disable-next-line no-eval
    const berthAt = eval("(" + grab("berthAt") + ")");
    // eslint-disable-next-line no-eval
    const certifyDeparture = eval("(" + grab("certifyDeparture") + ")");
    // eslint-disable-next-line no-eval
    const routeTooLong = eval("(" + grab("routeTooLong") + ")");
    // A PLAN FAR FROM HER IS REFUSED (2026-11-19, 1c2-1c4): the page's own uploadTooFar, at the page's own RTH_MAX_M
    const NOGO_RADIUS_M = Number(/^const NOGO_RADIUS_M = (\d+);/m.exec(H)[1]);
    // eslint-disable-next-line no-eval
    const RTH_MAX_M = eval(/^const RTH_MAX_M = ([^;]*);/m.exec(H)[1]);
    // eslint-disable-next-line no-eval
    const uploadTooFar = eval("(" + grab("uploadTooFar") + ")");
    // eslint-disable-next-line no-eval
    const stagedNote = eval("(" + grab("stagedNote") + ")");
    // THE TURN doUpload TAKES BETWEEN THE CHART READ AND THE ROUTING (2026-09-29, the routing freeze). The page's
    // `inkYield` is its message turn since 2026-11-14 (`const inkYield = punchYield`, a MessageChannel - which a Node
    // test would be held open by), so this world takes a turn of its own: one tick of the event loop, as that is.
    const inkYield = () => new Promise((r) => setImmediate(r)), punchYield = inkYield;   // (doUpload hands the walk punchYield)
    if (!/^const inkYield = punchYield;$/.test(grabDecl("inkYield"))) throw new Error("test setup: inkYield is not the message turn (changed?)");
    // EACH LATER SURVEY'S APPROACH IS A TRANSIT (2026-10-02): doUpload hands routePlan the page's own surveyEntries -
    // the real one; this world's plan has no survey tags, so it is empty and the routing below is unchanged.
    const { surveyEntries, waypointsFrom, surveyLabel, splitAtHold } = require("../static/js/surveys.js");
    // THE HOLD BEFORE A SURVEY (3b): the success path records the split it sent (none in these plans), and the held
    // survey's banner names it.
    let pendingHold = null; const setPendingHold = (v) => { pendingHold = v; };
    const surveyById = (id) => (mission.surveys || []).find((x) => x.id === id) || null;
    // (doUpload plans through planInsideChart since 2026-10-03 - the page's own, in this world's bundle above.)
    // eslint-disable-next-line no-eval
    // the Upload refuses a read that FAILED (2026-10-18): the planners' own refusal - passage.js's text - on this world's nogo
    const PSG = fs.readFileSync(path.join(path.dirname(require.resolve("../static/js/passage.js")), "passage.js"), "utf8");
    const chartFailedRefusal = eval("(" + PSG.slice(PSG.indexOf("function chartFailedRefusal("), PSG.indexOf("\nexport function holdTarget(")) + ")");
    var lockTransit = null; const lockEnd = () => {};   // an Upload ends a lock transit before it plans (2026-10-18): none here
    // UPLOAD'S TIDE CHECK (2026-11-07): what uploadTideRisk answers is this world's to choose (null: nothing to ask, as
    // every upload here before it); the read itself is driven in isolation at 1z3. Recorded, not swallowed: 1z reads
    // the waypoints it was handed and the log it left. It resolves on a LATER tick, as the stub above it does, so a
    // dropped `await` leaves `tide` a Promise - truthy - and 1z1's null case asks a question it must not.
    let tideRisk = null, tideAsked = null; const clientLog = [];
    const uploadTideRisk = (w) => Promise.resolve().then(() => { tideAsked = w; return tideRisk; });
    const logClient = (kind, o) => clientLog.push({ kind, o });
    const snotes = [], showNote = (m) => snotes.push(m);    // "reading the water..." while uploadTideRisk reads (2026-11-07)
    // eslint-disable-next-line no-eval
    const fmtLevel = eval("(" + grab("fmtLevel") + ")");
    // EACH SURVEY'S OWN LEGS AT THE WATER IT WAS CUT FOR (2026-11-08): the page's own surveyLegKos and the refusal's
    // reasons, on this world's chart - it has no frame, so every survey's chart is the chart itself (koAtLevel) and the
    // plan is routed as before. The routing at a survey's own water is driven in tests/route_worker.js 7d and
    // tests/auto_clear.js 16b-16g.
    // (1z7 puts its own answer in for surveyLegKos - `svLegs` - and for legReason - `reasonHook` - on a chart of its own)
    let svLegs = null, reasonHook = null;
    const sea = { waterOffset: 0 }, legReason = (a, b) => reasonHook ? reasonHook(a, b) : null;
    // eslint-disable-next-line no-eval
    const [surveyCutM, surveyRouteLevel, koAtLevel, surveyLegKosPage, atWaterLevel, planLegReasons, planLegLevelsSay, planShutIn] =
      ["surveyCutM", "surveyRouteLevel", "koAtLevel", "surveyLegKos", "atWaterLevel", "planLegReasons", "planLegLevelsSay", "planShutIn"]
        .map((f) => eval("(" + grab(f) + ")"));
    const surveyLegKos = (wps, card) => svLegs ? svLegs(wps, card) : surveyLegKosPage(wps, card);
    // Upload's refusal offers Unblock for a survey's own blocked legs (the page's own), and redraws the survey table
    let unblockDone = { of: null, sv: null }; const renderSurveyTable = () => {};
    // eslint-disable-next-line no-eval
    const _eqLL = eval("(" + /^const _eqLL=([^;]*);/m.exec(H)[1] + ")");
    // eslint-disable-next-line no-eval
    const surveysUploadBlocked = eval("(" + grab("surveysUploadBlocked") + ")");
    // WHERE SHE WAITS FOR A START (the survey window phase 4, 2026-11-20): waitPlan's own body - the level, the search -
    // is tests/survey_wait.js's; here its answer is this world's (null: no wait - every hold here before it) and how
    // often it was asked. The record, the part sent, the refusal's words, the home split and the banner are the PAGE's.
    let waitRisk = null, waitAsked = 0;
    const waitPlan = () => Promise.resolve().then(() => { waitAsked++; return waitRisk; });
    const waitFuelSay = () => "", waitHomeWater = () => Promise.resolve("");
    const holdRadiusM = () => 2, WAIT_REACH_M = 500;
    // (the page's own RTH_MAX_M is this world's already, above)
    const rthTooFar = (a, b) => { const m = distTo(a, b); return m > RTH_MAX_M ? { m } : null; };
    const chainableRun = () => true;
    let rthComing = true; const rthPending = () => rthComing;   // (the chain's own answer: tests/end_action.js)
    const fuelRth = { acted: true, alerted: true };             // (the low-fuel latch a release drops: tests/survey_wait.js 9)
    let pendingNext = null; const setPendingNext = (v) => { pendingNext = v; };
    // (her fastest with a set behind her - the page's own, on the page's setMsNow above - and the home wait's watch words)
    const WAIT_SET_FLOOR_MS = +H.match(/const WAIT_SET_FLOOR_MS = ([\d.]+);/)[1];
    // eslint-disable-next-line no-eval
    const WAIT_WATCHED_HOME = eval("(" + H.match(/const WAIT_WATCHED_HOME = ([^;]*);/)[1] + ")");
    // eslint-disable-next-line no-eval
    const [holdRecordTaken, holdRec, holdUploadedSay, waitPart, waitRefused, waitHomeSplit, waitHomeNothing, waitDisc, waitFastMS] =
      ["holdRecordTaken", "holdRec", "holdUploadedSay", "waitPart", "waitRefused", "waitHomeSplit", "waitHomeNothing", "waitDisc", "waitFastMS"]
        .map((f) => eval("(" + grab(f) + ")"));
    // eslint-disable-next-line no-eval
    const [surveyStartT, surgeWhen, clockHMS] = ["surveyStartT", "surgeWhen", "clockHMS"].map((f) => eval("(" + grab(f) + ")"));
    // THE WAY OUT TO A FAR PLAN IS A PASSAGE (2026-12-23, 1c5-1c10): doUpload's own branch. None of the three names is a
    // function in this world until 1c5 makes them one (doUpload asks `typeof`), so every Upload before it refuses a far
    // plan as it did. The passage itself - planned, staged, sailed, handed over - is tests/far_survey.js's.
    let uploadFarPassage, uploadByPassage, outboundDrop;
    // eslint-disable-next-line no-eval
    const doUpload = eval("(" + grab("doUpload") + ")");
    const up = async (setup) => { calls.length = 0; unotes.length = 0; banners.length = 0; asked = null;
                                  runRoute = null;
                                  // Every run starts from TAKEN unless its own setup says
                                  // otherwise: an answer leaking from the previous case is
                                  // how a check passes for the wrong reason.
                                  reply = null;
                                  // ⚠⚠ AND THE COVER RECORDER, for the same reason and found the
                                  // same way. These persisted across runs, so check 1p read a
                                  // value an EARLIER upload had written and the "cover is not
                                  // awaited" mutation SURVIVED twice - the check could not
                                  // fail, because what it asserted was already true before
                                  // the code under test ran.
                                  covered = null; routedAfterCover = null;
                                  setup(); await doUpload(); await Promise.resolve(); };

    await up(() => { asv = null; nogo = { ready: true, band: "enc_harbour" }; });
    check("1c. Upload with no position fix is refused in words, and nothing is sent",
          () => calls.length === 0 && /No position fix/.test(unotes.join(" ")), () => JSON.stringify(unotes));
    asv = { lat: 43.07, lon: -70.71 };
    // ── 1c2-1c4. A PLAN FAR FROM HER IS REFUSED BEFORE ANYTHING IS READ FOR IT (Andy, 2026-11-19: "refuse it with a
    // message"). On 2026-11-16 the Castine survey was still loaded at New Castle, and Upload's chart read over [her, ...the
    // plan] waited 20 minutes on one box spanning both ports. Past RTH_MAX_M from her to the first waypoint SENT, the page's
    // own uploadTooFar refuses in words: no tide read, no chart read, nothing posted. Paired with the acceptances: just
    // inside the distance, and an Upload from a near survey in a plan that starts far away.
    {
      const planWas = mission, far = 0.54, near = 0.44;          // degrees of latitude north of her: ~60 km, ~49 km
      const at = (dLat, sv) => ({ lat: asv.lat + dLat, lon: asv.lon, ...(sv ? { sv } : {}) });
      const mFar = distTo(asv, at(far)), mNear = distTo(asv, at(near));
      tideAsked = null; clientLog.length = 0;
      await up(() => { nogo = { ready: true, busy: false, band: "enc_harbour" }; answer = true;
                       mission = { waypoints: [at(far), at(far + 0.01)] }; });
      const farLog = clientLog.filter((e) => e.kind === "upload_far");
      check("1c2. a plan whose first waypoint is past RTH_MAX_M from her is REFUSED in words: nothing posted, and neither "
            + "the tide nor the chart read for it",
            () => mFar > RTH_MAX_M && calls.length === 0 && covered === null && tideAsked === null && asked === null
                  && /UPLOAD REFUSED/.test(banners.join(" ")) && banners.join(" ").includes(fmtDist(mFar))
                  && /Nothing was read or sent/.test(banners.join(" ")) && /Upload refused/.test(unotes.join(" "))
                  && farLog.length === 1 && farLog[0].o.wps === 2 && Math.abs(farLog[0].o.km - mFar / 1000) < 0.06,
            () => "dist " + mFar.toFixed(0) + " m, sent " + calls.length + ", covered " + JSON.stringify(covered)
                  + ", tide " + JSON.stringify(tideAsked) + ", banner: " + (banners[0] || "").slice(0, 90)
                  + ", log " + JSON.stringify(farLog));
      tideAsked = null; clientLog.length = 0;
      await up(() => { nogo = { ready: true, busy: false, band: "enc_harbour" }; answer = true;
                       mission = { waypoints: [at(near), at(near + 0.005)] }; });
      check("1c3. ... and one just inside it is routed and sent as before (the same plan, 11 km nearer)",
            () => mNear < RTH_MAX_M && calls.length === 1 && calls[0].p === "/api/cmd/upload" && covered !== null
                  && !/UPLOAD REFUSED/.test(banners.join(" ")) && !clientLog.some((e) => e.kind === "upload_far"),
            () => "dist " + mNear.toFixed(0) + " m, " + JSON.stringify(calls.map((c) => c.p)) + ", banner: "
                  + (banners[0] || "").slice(0, 90));
      tideAsked = null; clientLog.length = 0; calls.length = 0; unotes.length = 0; banners.length = 0; asked = null;
      runRoute = null; reply = null; covered = null; routedAfterCover = null;
      nogo = { ready: true, busy: false, band: "enc_harbour" }; answer = true;
      mission = { waypoints: [at(far, "S1"), at(far + 0.01, "S1"), at(0.01, "S2"), at(0.02, "S2")] };
      await doUpload({ fromSv: "S2" }); await Promise.resolve();
      check("1c4. ... and it is measured to the first waypoint SENT: an Upload from a survey beside her, in a plan that "
            + "starts past it, is sent",
            () => calls.length === 1 && !!calls[0].b && Array.isArray(calls[0].b.route)
                  && calls[0].b.route.some((p) => Math.abs(p.lat - at(0.02).lat) < 1e-9)
                  && !calls[0].b.route.some((p) => p.lat > asv.lat + 0.1) && !/UPLOAD REFUSED/.test(banners.join(" ")),
            () => JSON.stringify(calls.map((c) => ({ p: c.p, n: c.b && c.b.route && c.b.route.length })))
                  + ", banner: " + (banners[0] || "").slice(0, 90));
      // ── 1c5-1c10. PAST THE REACH, THE WAY OUT IS A PASSAGE (the operator, 2026-12-23: "the goto or transit or passage mode
      // should be selected for the ASV to achieve arrival at the survey area and RTH"). Where the page's uploadFarPassage
      // says the way there can be a passage, doUpload hands the part it would send to uploadByPassage and answers with its
      // answer: nothing posted, nothing read. Not a Continue's part, and not the upload at a passage's arrival (`auto`),
      // which also asks no question of nobody.
      const farAsked = [], byPassage = []; let drops = 0, farSays = (w) => ({ m: distTo(asv, w[0]) }), staged = true;
      uploadFarPassage = (w) => { farAsked.push(w.length); return farSays(w); };
      uploadByPassage = (w, f, sv) => Promise.resolve().then(() => { byPassage.push({ n: w.length, first: w[0], m: f.m, sv }); return staged; });
      outboundDrop = () => { drops++; };
      const run = async (plan, opts) => { tideAsked = null; clientLog.length = 0; calls.length = 0; unotes.length = 0; banners.length = 0;
        asked = null; runRoute = null; reply = null; covered = null; routedAfterCover = null; farAsked.length = 0; byPassage.length = 0;
        nogo = { ready: true, busy: false, band: "enc_harbour" }; answer = true; mission = plan;
        const r = await doUpload(opts); await Promise.resolve(); return r; };
      const farPlan = { waypoints: [at(far), at(far + 0.01)] };
      const d0 = drops, r5 = await run(farPlan);
      check("1c5. A PLAN THAT STARTS PAST THE REACH, the way there able to be a passage: handed to uploadByPassage - the part it "
            + "would send, the distance - and its answer is Upload's; NOTHING is posted, neither the tide nor the chart is read "
            + "for it, it is not refused, and the Upload before it is no longer staged (outboundDrop)",
            () => r5 === true && byPassage.length === 1 && byPassage[0].n === 2 && Math.abs(byPassage[0].first.lat - at(far).lat) < 1e-9
                  && Math.abs(byPassage[0].m - mFar) < 1 && byPassage[0].sv === null && calls.length === 0 && covered === null
                  && tideAsked === null && asked === null && !/UPLOAD REFUSED/.test(banners.join(" ")) && drops === d0 + 1,
            () => JSON.stringify(byPassage) + ", sent " + calls.length + ", drops " + (drops - d0));
      const twoPlan = { waypoints: [at(0.01, "S1"), at(0.02, "S1"), at(far, "S2"), at(far + 0.01, "S2")] };
      const r6 = await run(twoPlan, { fromSv: "S2" });
      check("1c6. ... measured to the first waypoint SENT and named by the survey it is uploaded from: Upload from a far survey, in "
            + "a plan that starts beside her, goes out by a passage to THAT survey's start",
            () => r6 === true && byPassage.length === 1 && byPassage[0].sv === "S2" && byPassage[0].n === 2
                  && Math.abs(byPassage[0].first.lat - at(far).lat) < 1e-9 && calls.length === 0,
            () => JSON.stringify(byPassage));
      staged = false;
      const r7 = await run(farPlan);
      staged = true; farSays = () => null;
      const r8 = await run(farPlan), b8 = banners.join(" "), asked8 = farAsked.length, by8 = byPassage.length;
      check("1c7. A PASSAGE NOT STAGED is Upload not done (false, nothing posted); and where NO passage can be planned (a battery "
            + "hull) the plan is REFUSED in words as before, nothing read or sent",
            () => r7 === false && r8 === undefined && asked8 === 1 && by8 === 0 && /UPLOAD REFUSED/.test(b8)
                  && /Nothing was read or sent/.test(b8) && calls.length === 0 && covered === null && tideAsked === null,
            () => "r7 " + r7 + ", r8 " + r8 + ", banner: " + b8.slice(0, 80));
      farSays = (w) => ({ m: distTo(asv, w[0]) });
      await run(farPlan, { release: "S9" });
      const relAsked = farAsked.length, relBanner = banners.join(" ");
      await run(farPlan, { auto: true });
      check("1c8. NOT A CONTINUE'S PART (`release`: she holds where it starts) and NOT THE UPLOAD AT A PASSAGE'S ARRIVAL (`auto`): "
            + "neither is asked for a passage - far, each is refused as before",
            () => relAsked === 0 && /UPLOAD REFUSED/.test(relBanner) && farAsked.length === 0 && byPassage.length === 0
                  && /UPLOAD REFUSED/.test(banners.join(" ")) && calls.length === 0,
            () => "release asked " + relAsked + ", auto asked " + farAsked.length);
      const nearPlan = { waypoints: [at(0.01, "S1"), at(0.02, "S1")], surveys: [{ id: "S1", no: 1, name: "near", water_m: 1.2 }] };
      farSays = () => null;                                      // (a plan beside her: the routed approach)
      tideRisk = { over: [{ s: nearPlan.surveys[0], low: 0.4, say: "+0.40 m" }], far: [] };
      const r9 = await run(nearPlan, { auto: true }), b9 = banners.join(" "), asked9 = asked, sent9 = calls.length;
      const log9 = clientLog.filter((e) => e.kind === "upload_tide");
      await run(nearPlan);
      const askedOp = asked;
      tideRisk = null;
      check("1c9. NOBODY IS ASKED AT A PASSAGE'S ARRIVAL: a survey cut for deeper water than it will be flown in is NOT sent by the "
            + "console's own upload - no question, nothing posted, said and recorded as not asked - where the operator's Upload "
            + "asks (1z-1z2: what a yes and a no then do)",
            () => r9 === undefined && asked9 === null && sent9 === 0 && /^⚠ NOT UPLOADED at the passage's arrival: /.test(b9)
                  && /nobody was asked/.test(b9) && log9.length === 1 && log9[0].o.asked === false && log9[0].o.answer === "auto"
                  && askedOp && /cut for deeper water/.test(askedOp.title),
            () => "auto: asked " + JSON.stringify(asked9) + ", sent " + sent9 + "; operator asked: " + JSON.stringify(askedOp && askedOp.title) + "; " + b9.slice(0, 80));
      tideAsked = null; clientLog.length = 0; calls.length = 0; unotes.length = 0; banners.length = 0; asked = null; runRoute = null;
      reply = null; covered = null; routedAfterCover = null; nogo = { ready: false, busy: true, band: null }; answer = true;
      mission = { waypoints: [at(0.01), at(0.02)] };
      const r10 = await doUpload({ auto: true }); await Promise.resolve();
      check("1c10. ... and with no chart model the console's own upload sends NOTHING unrouted: no question, nothing posted, said",
            () => r10 === undefined && asked === null && calls.length === 0
                  && /^⚠ NOT UPLOADED at the passage's arrival: the chart model is still loading/.test(banners.join(" ")),
            () => "asked " + JSON.stringify(asked) + ", sent " + calls.length + ", " + banners.join(" ").slice(0, 90));
      uploadFarPassage = uploadByPassage = outboundDrop = undefined;
      mission = planWas; tideAsked = null; clientLog.length = 0;
    }
    await up(() => { nogo = { ready: false, busy: true, band: null }; answer = false; });
    check("1d. with the chart model still loading, Upload ASKS - in the simulator too - and a no sends nothing",
          () => !!asked && !!asked.opts && asked.opts.always === true && /still loading/.test(asked.msg)
                && calls.length === 0,
          () => "asked=" + !!asked + " always=" + (asked && asked.opts && asked.opts.always) + " sent=" + calls.length);
    await up(() => { nogo = { ready: false, busy: false, band: null, note: "extract failed" }; answer = true; });
    check("1e. ... and a yes sends it UNROUTED, with a banner that stays up and says what was not checked",
          () => calls.length === 1 && calls[0].p === "/api/cmd/upload" && !(calls[0].b && calls[0].b.route)
                && /UNROUTED UPLOAD/.test(banners.join(" ")) && /not loaded/.test(banners.join(" ")),
          () => JSON.stringify(calls) + "  banner: " + (banners[0] || "").slice(0, 70));
    await up(() => { nogo = { ready: true, busy: false, band: "enc_harbour" }; answer = false; });
    check("1f. a loaded model routes as it always did - no question asked",
          () => asked === null && calls.length === 1 && !!calls[0].b && Array.isArray(calls[0].b.route),
          () => "asked=" + !!asked + " " + JSON.stringify(calls.map((c) => c.p)));

    // 1h-1j. A PLAN OVER THE CONSOLE'S WAYPOINT LIMIT IS NEVER SENT (review #9). The server kept the
    // first 1000 waypoints and dropped the rest with a 200; it refuses the whole route now and
    // publishes `route_max_wpts`, which doUpload checks before it draws or sends anything.
    // PROVEN BY MUTATION, sidecar ASV_HTML, 5 mutations, 5 killed:
    //   routeTooLong never blocks                          -> 1h, 1i
    //   the ROUTED check removed (the plan fits, its route does not) -> 1h
    //   the saved-plan check removed (the unrouted branch asks and sends) -> 1i
    //   the plan drawn as the run before the check         -> 1h
    //   a plan AT the limit blocked (< for <=)             -> 1h, 1j
    await up(() => { nogo = { ready: true, busy: false, band: "enc_harbour" }; S.route_max_wpts = 2; detour = true; });
    check("1h. a plan whose ROUTE is over the console's waypoint limit is not sent and not drawn as the run - "
          + "blocked in words, with both numbers",
          () => calls.length === 0 && runRoute === null && /UPLOAD BLOCKED/.test(banners.join(" "))
                && /3 waypoints/.test(banners.join(" ")) && /at most 2\b/.test(banners.join(" ")),
          () => "sent=" + calls.length + " runRoute=" + JSON.stringify(runRoute) + " banner: " + (banners[0] || "none"));
    await up(() => { nogo = { ready: false, busy: false, band: null, note: "extract failed" }; answer = true;
                     S.route_max_wpts = 1; detour = false; });
    check("1i. ... and the unrouted upload of a saved plan over it is blocked before it is even asked about",
          () => calls.length === 0 && asked === null && /UPLOAD BLOCKED/.test(banners.join(" ")),
          () => "sent=" + calls.length + " asked=" + !!asked + " banner: " + (banners[0] || "none"));
    await up(() => { nogo = { ready: true, busy: false, band: "enc_harbour" }; S.route_max_wpts = 2; detour = false; });
    check("1j. ... and a route AT the limit goes as it always did",
          () => calls.length === 1 && !!calls[0].b && Array.isArray(calls[0].b.route) && calls[0].b.route.length === 2
                && banners.length === 0,
          () => "sent=" + JSON.stringify(calls.map((c) => [c.p, c.b && c.b.route && c.b.route.length])));
    delete S.route_max_wpts;
    // 1j2 (2026-12-06, the planner follow-ups). A DETOUR IS "clear of keep-outs": the Upload's transit legs are laid round the
    // vessels not under way too (passage.js routePlan, passageKo), and its banner said "routed clear of ENC obstacles" of a
    // detour round a ship - no chart's obstacle. The routed upload with one waypoint added, sent, says it in those words.
    await up(() => { nogo = { ready: true, busy: false, band: "enc_harbour" }; detour = true; });
    detour = false;
    check("1j2. a routed Upload's detour is said as routed clear of KEEP-OUTS (the chart's, and the vessels not under way its "
          + "transit legs are laid round), never 'of ENC obstacles'",
          () => calls.length === 1 && banners.includes("Transits routed clear of keep-outs: 1 detour waypoint(s) added (incl. the approach to the survey).")
                && !banners.some((b) => /ENC obstacles/.test(b)),
          () => "sent=" + calls.length + " banners: " + JSON.stringify(banners));
    // 1j3 (2027-01-02, item 4 of the plan of 2027-01-01). LEGS INSIDE THE STANDOFF ARE SAID BY THEIR CAUSE. routePlan counts
    // a leg whose own route does not pass the gate's law (`unclearLegs`, and `unclearM`, the clearance not kept) beside one
    // the search found only at the buffer; the banner had one sentence for both, "no route at that clearance".
    const insideSaid = [];
    for (const o of [{ insideStandoff: 2, standoffM: 19.5, bufferM: 3 },
                     { insideStandoff: 3, standoffM: 19.5, bufferM: 3, unclear: 3, unclearLegs: 2, unclearM: 3 },   // (3 route legs, on 2 plan legs)
                     { insideStandoff: 1, standoffM: 19.5, bufferM: 3, unclear: 2, unclearLegs: 1, unclearM: 19.5 },
                     { insideStandoff: 1, standoffM: 19.5, bufferM: 3, unclear: 1, unclearLegs: 1, unclearM: 3 },
                     { insideStandoff: 1, standoffM: 3, bufferM: 3, unclear: 1, unclearLegs: 1, unclearM: 3 }]) {
      insideNext = o;
      await up(() => { nogo = { ready: true, busy: false, band: "enc_harbour" }; });
      insideNext = null;
      insideSaid.push({ sent: calls.length, banners: banners.slice() });
    }
    const UP0 = "Transits routed clear of keep-outs: 0 detour waypoint(s) added (incl. the approach to the survey). ⚠ ";
    const UP1 = " m transit standoff (", UP2 = ") — expect the guard to slow or hold her there.";
    check("1j3. an Upload's legs inside the standoff are said by their cause: found only at the buffer, 'no route at that "
          + "clearance', as before; on how many of them the planner's own route does not keep it (plan legs); that alone where it is "
          + "every one; and that it passes inside the buffer, with its size, where it does - also where the standoff is no "
          + "more than the buffer - each sent, with one banner",
          () => insideSaid.every((s) => s.sent === 1 && s.banners.length === 1)
                && insideSaid[0].banners[0] === UP0 + "2 transit leg(s) run inside the 19.5" + UP1 + "no route at that clearance" + UP2
                && insideSaid[1].banners[0] === UP0 + "3 transit leg(s) run inside the 19.5" + UP1 + "no route at that clearance; on 2 of them "
                                                + "the planner's own route does not keep it, and passes inside your 3.0 m keep-clear buffer" + UP2
                && insideSaid[2].banners[0] === UP0 + "1 transit leg(s) run inside the 19.5" + UP1 + "the planner's own route does not keep it" + UP2
                && insideSaid[3].banners[0] === UP0 + "1 transit leg(s) run inside the 19.5" + UP1 + "the planner's own route does not keep it, "
                                                + "and passes inside your 3.0 m keep-clear buffer" + UP2
                && insideSaid[4].banners[0] === UP0 + "1 transit leg(s) run inside the 3.0" + UP1 + "the planner's own route does not keep it, "
                                                + "and passes inside your 3.0 m keep-clear buffer" + UP2,
          () => JSON.stringify(insideSaid));
    // 1q-1r. UPLOAD FROM A SURVEY (sequenced surveys phase 3a, 2026-10-02): the survey table's "Upload from here" hands
    // doUpload {fromSv}, and the plan sent is that survey's waypoints and everything after them. ⚠ A survey with NO
    // waypoints must be refused before the empty-plan branch: an empty slice there is "upload an empty plan", which
    // CLEARS the plan aboard.
    const keptW = mission.waypoints;
    mission = { ...mission, surveys: [{ id: "S1", no: 1, name: "" }, { id: "S2", no: 2, name: "Ledge" }],
                waypoints: [{ lat: 43.08, lon: -70.71, sv: "S1" }, { lat: 43.081, lon: -70.71, sv: "S1" },
                            { lat: 43.09, lon: -70.70, sv: "S2" }, { lat: 43.091, lon: -70.70, sv: "S2" },
                            { lat: 43.095, lon: -70.70 }] };
    const upFrom = async (sv) => { calls.length = 0; unotes.length = 0; banners.length = 0; asked = null; runRoute = null;
                                   reply = null; covered = null; routedAfterCover = null;
                                   nogo = { ready: true, busy: false, band: "enc_harbour" }; answer = false;
                                   await doUpload({ fromSv: sv }); await Promise.resolve(); };
    await upFrom("S2");
    const sentFrom = calls.length === 1 && calls[0].b && calls[0].b.route ? calls[0].b.route.map((q) => q.lat) : null;
    check("1q. Upload from S2 sends S2's waypoints and everything after them - S1's are NOT sent - and says so",
          () => JSON.stringify(sentFrom) === JSON.stringify([43.09, 43.091, 43.095])
                && /UPLOADED FROM S2 Ledge/.test(banners.join(" ")) && /S1 is NOT in the plan sent/.test(banners.join(" ")),
          () => "sent " + JSON.stringify(sentFrom) + " | " + banners.join(" | ").slice(0, 160));
    await upFrom("S9");
    check("1r. ... and from a survey with no waypoints NOTHING is sent - never the empty plan, which would clear the "
          + "plan aboard - and the note says so",
          () => calls.length === 0 && /no waypoints in the plan - nothing was sent/.test(unotes.join(" ")),
          () => "sent=" + JSON.stringify(calls.map((c) => [c.p, c.b && c.b.route && c.b.route.length])) + " " + unotes.join(" | "));
    calls.length = 0; banners.length = 0; nogo = { ready: true, busy: false, band: "enc_harbour" }; answer = false;
    await doUpload({ type: "click", isTrusted: true, target: { id: "b_upload" } }); await Promise.resolve();
    check("1s. ... and the plain Upload button (its click event as the argument) still sends the WHOLE plan",
          () => calls.length === 1 && calls[0].b && calls[0].b.route && calls[0].b.route.length === 5,
          () => "sent=" + JSON.stringify(calls.map((c) => c.b && c.b.route && c.b.route.length)));
    // 1s2-1s5. ONE SORTIE AT A TIME (2026-12-21, static/js/surveytiles.js): a survey marked `sortie` - a tile of a large
    // area, sized to be flown from a full tank at HOME - ends the Upload before it. The page's own sortieSplit and
    // words, under this world's doUpload (lifted again, so that it sees them).
    {
      const { sortieSplit, sortieUploadedSay } = require("../static/js/surveytiles.js");
      // eslint-disable-next-line no-eval
      const doUploadS = eval("(" + grab("doUpload") + ")");
      const keptS = mission.surveys;
      const run = async (opts, setup) => { calls.length = 0; unotes.length = 0; banners.length = 0; asked = null; runRoute = null;
                                           reply = null; covered = null; routedAfterCover = null; clientLog.length = 0;
                                           nogo = { ready: true, busy: false, band: "enc_harbour" }; answer = false;
                                           if (setup) setup();
                                           await doUploadS(opts); await Promise.resolve(); };
      const lats = () => (calls.length === 1 && calls[0].b && calls[0].b.route ? calls[0].b.route.map((q) => q.lat) : null);
      mission.surveys = [{ id: "S1", no: 1, name: "" }, { id: "S2", no: 2, name: "Ledge", sortie: true }];
      S.completion = "rth";
      await run({ issuer: { src: "operator", why: "Upload" } });
      const s2 = lats(), b2 = banners.join(" | "), log2 = clientLog.filter((l) => l.kind === "upload_sortie").map((l) => l.o);
      check("1s2. ONE SORTIE AT A TIME: with S2 marked a NEW SORTIE the plain Upload sends S1's waypoints and nothing "
            + "after them - S2's and the free waypoint behind it are not aboard - and the banner says which survey waits, "
            + "what takes her home, and how the next is sent; the record names it",
            () => JSON.stringify(s2) === JSON.stringify([43.08, 43.081])
                  && banners.includes(sortieUploadedSay("S1", "S2 Ledge", 2, "rth"))
                  && log2.length === 1 && log2[0].next === "S2" && log2[0].wps === 2 && log2[0].left === 3,
            () => "sent " + JSON.stringify(s2) + " | " + b2.slice(0, 200) + " | " + JSON.stringify(log2));
      await run({ fromSv: "S2" });
      const s3 = lats();
      check("1s3. ... and Upload from on S2's own row sends S2 and what follows it: the survey a part STARTS with is the "
            + "sortie being sent, never cut off",
            () => JSON.stringify(s3) === JSON.stringify([43.09, 43.091, 43.095]) && !/NEW SORTIE/.test(banners.join(" ")),
            () => "sent " + JSON.stringify(s3) + " | " + banners.join(" | ").slice(0, 160));
      await run({ issuer: { src: "operator", why: "Upload" } }, () => { S.route_max_wpts = 3; S.completion = "loiter"; });
      const s4 = lats(), b4 = banners.join(" | ");
      check("1s4. THE WAYPOINT LIMIT IS COUNTED ON THE SORTIE SENT, not on the plan: a plan of 5 waypoints over a limit "
            + "of 3 goes as its first sortie of 2 - and with End of plan not RTH the banner warns that nothing brings "
            + "her home",
            () => JSON.stringify(s4) === JSON.stringify([43.08, 43.081]) && !/UPLOAD BLOCKED/.test(b4)
                  && banners.includes(sortieUploadedSay("S1", "S2 Ledge", 2, "loiter")) && /nothing brings her home/.test(b4),
            () => "sent " + JSON.stringify(s4) + " | " + b4.slice(0, 200));
      // with no chart model the console would fall back to the WHOLE saved plan: the sortie goes as its own waypoints
      delete S.route_max_wpts;
      calls.length = 0; unotes.length = 0; banners.length = 0; asked = null; runRoute = null; reply = null;
      nogo = { ready: false, busy: false, band: null, note: "extract failed" }; answer = true;
      await doUploadS({ issuer: { src: "operator", why: "Upload" } }); await Promise.resolve();
      const s6 = calls.length === 1 && calls[0].b && calls[0].b.route ? calls[0].b.route.map((q) => q.lat) : null, b6 = banners.join(" | ");
      check("1s6. AN UNROUTED UPLOAD OF A SORTIE sends the sortie's own waypoints - never the empty body that makes the "
            + "console fly the whole saved plan - and its banner says the sortie as well as what was not checked",
            () => JSON.stringify(s6) === JSON.stringify([43.08, 43.081]) && /UNROUTED UPLOAD/.test(b6)
                  && b6.endsWith(sortieUploadedSay("S1", "S2 Ledge", 2, "loiter")),
            () => "sent " + JSON.stringify(calls.map((c) => c.b)) + " | " + b6.slice(-200));
      S.route_max_wpts = 3;
      mission.surveys = [{ id: "S1", no: 1, name: "" }, { id: "S2", no: 2, name: "Ledge" }];
      await run({ issuer: { src: "operator", why: "Upload" } });
      const b5 = banners.join(" | ");
      check("1s5. ... and with no survey marked the same plan over the same limit is refused whole, as before, the "
            + "refusal naming the Survey tab's TILE",
            () => calls.length === 0 && /UPLOAD BLOCKED — this plan has 5 waypoints and the console takes at most 3\./.test(b5)
                  && /A large survey area is split by the Survey tab's TILE, on the Area row: tiles of one tank each, sent one sortie at a time\.$/.test(banners[0] || ""),
            () => "sent=" + calls.length + " | " + b5.slice(0, 300));
      delete S.route_max_wpts; delete S.completion; mission.surveys = keptS;
    }
    // 1s7-1s9. THE NEXT SURVEY NOT SURVEYED (the review of 2026-12-25, S5): in a plan flown one sortie at a time the
    // command bar's Upload starts at the first survey not surveyed - it sent the first tile, surveyed or not.
    {
      const { sortieSplit, sortieUploadedSay, sortieNext, sortieSkippedSay } = require("../static/js/surveytiles.js");
      let doneIds = [], partIds = [];
      const surveyProgress = (id) => (doneIds.includes(id) ? { done: 2, of: 2, any: true }
                                      : partIds.includes(id) ? { done: 1, of: 2, any: true } : { done: 0, of: 2, any: false });
      // eslint-disable-next-line no-eval
      const doUploadN = eval("(" + grab("doUpload") + ")");
      const keptS = mission.surveys;
      const run = async (opts, done) => { calls.length = 0; unotes.length = 0; banners.length = 0; asked = null; runRoute = null;
                                          reply = null; covered = null; routedAfterCover = null; clientLog.length = 0;
                                          nogo = { ready: true, busy: false, band: "enc_harbour" }; answer = false; doneIds = done;
                                          await doUploadN(opts); await Promise.resolve();
                                          return { lats: calls.length === 1 && calls[0].b && calls[0].b.route ? calls[0].b.route.map((q) => q.lat) : null,
                                                   notes: unotes.slice() }; };
      const OP = { issuer: { src: "operator", why: "Upload" } }, said = sortieSkippedSay("S2 Ledge", 1);
      mission.surveys = [{ id: "S1", no: 1, name: "", sortie: true }, { id: "S2", no: 2, name: "Ledge", sortie: true }];
      S.completion = "rth";
      const fresh = await run(OP, []), next = await run(OP, ["S1"]), both = await run(OP, ["S1", "S2"]);
      partIds = ["S1"]; const part = await run(OP, []); partIds = [];
      check("1s7. UPLOAD STARTS AT THE NEXT TILE NOT SURVEYED: with S1 surveyed the plain Upload sends S2 and what follows "
            + "it, and a note says which survey it starts at and why; with nothing surveyed, or everything, it sends the "
            + "first sortie as before and says nothing of it; a survey part surveyed is not passed by",
            () => JSON.stringify(fresh.lats) === JSON.stringify([43.08, 43.081]) && !fresh.notes.includes(said)
                  && JSON.stringify(next.lats) === JSON.stringify([43.09, 43.091, 43.095]) && next.notes.includes(said)
                  && JSON.stringify(both.lats) === JSON.stringify([43.08, 43.081]) && !both.notes.includes(said)
                  && JSON.stringify(part.lats) === JSON.stringify([43.08, 43.081]) && !part.notes.includes(said),
            () => JSON.stringify({ fresh, next, both, part }));
      const named = await run({ fromSv: "S1" }, ["S1"]), auto = await run(Object.assign({ auto: true }, OP), ["S1"]);
      const rel = await run(Object.assign({ release: "S2" }, OP), ["S1"]);
      check("1s8. ... AND ONLY THE COMMAND BAR'S: an Upload that names its survey sends that survey, surveyed or not, and "
            + "a passage's hand-over and a Continue start where they always did",
            () => [named, auto, rel].every((r) => JSON.stringify(r.lats) === JSON.stringify([43.08, 43.081]) && !r.notes.includes(said)),
            () => JSON.stringify({ named, auto, rel }));
      mission.surveys = [{ id: "S1", no: 1, name: "" }, { id: "S2", no: 2, name: "Ledge" }];
      const plain = await run(OP, ["S1"]);
      check("1s9. ... and a plan with no survey marked a sortie is sent whole, from its start, whatever is surveyed",
            () => JSON.stringify(plain.lats) === JSON.stringify([43.08, 43.081, 43.085, 43.09, 43.091, 43.095]) === false
                  ? plain.lats && plain.lats[0] === 43.08 && plain.lats.length === 5 && !plain.notes.includes(said) : true,
            () => JSON.stringify(plain));
      delete S.completion; mission.surveys = keptS;
    }
    // 1t-1x. THE HOLD BEFORE A SURVEY (3b, 2026-10-02 - Andy: she waits at the held survey's start until Continue).
    // S2 held: Upload sends the plan only as far as S2's FIRST waypoint and asks the vessel to LOITER there; the
    // page remembers the hold (Continue's cue). Continue is an upload FROM S2 with `release` naming that hold - the
    // rest, with no loiter (the plan's own End of plan applies) - and nothing pending after it.
    mission.surveys[1].hold = true;
    await up(() => { nogo = { ready: true, busy: false, band: "enc_harbour" }; answer = false; });
    const split = calls.length === 1 && calls[0].b ? calls[0].b : null;
    check("1t. Upload with S2 HELD sends the plan only as far as S2's first waypoint, asks the vessel to LOITER there, "
          + "remembers the hold, and says the rest is not aboard",
          () => split && JSON.stringify(split.route.map((q) => q.lat)) === JSON.stringify([43.08, 43.081, 43.09])
                && split.completion === "loiter" && pendingHold && pendingHold.sv === "S2"
                && /UPLOADED UP TO S2 Ledge'S START/.test(banners.join(" ")) && /NOT aboard yet/.test(banners.join(" ")),
          () => JSON.stringify(split && { route: split.route.map((q) => q.lat), completion: split.completion })
                + " pending=" + JSON.stringify(pendingHold));
    calls.length = 0; banners.length = 0;
    await doUpload({ fromSv: "S2", release: "S2" }); await Promise.resolve();
    const rest = calls.length === 1 && calls[0].b ? calls[0].b : null;
    check("1u. CONTINUE (an upload from S2 RELEASING its hold) sends S2 on with no loiter - the plan's own end - and "
          + "leaves nothing pending",
          () => rest && JSON.stringify(rest.route.map((q) => q.lat)) === JSON.stringify([43.09, 43.091, 43.095])
                && !("completion" in rest) && pendingHold === null,
          () => JSON.stringify(rest && { route: rest.route.map((q) => q.lat), completion: rest.completion }) + " pending=" + JSON.stringify(pendingHold));
    calls.length = 0;
    await doUpload({ fromSv: "S2" }); await Promise.resolve();
    check("1v. ... while Upload FROM S2 without the release still holds at S2's start - she goes there and waits",
          () => calls.length === 1 && calls[0].b.completion === "loiter" && calls[0].b.route.length === 1
                && calls[0].b.route[0].lat === 43.09,
          () => JSON.stringify(calls.map((c) => [c.b && c.b.route && c.b.route.length, c.b && c.b.completion])));
    // 1t2-1t9. THE WAIT AT A HOLD BEFORE A START (the survey window, 2026-11-19; phase 4, 2026-11-20). S2 held with a
    // start time: Upload asks where she waits (waitPlan). No point in reach is refused - NOTHING is sent, the banner
    // says so and why, the log carries it, no hold is pending. With no start the hold is the hold as it was: never asked.
    const waitedBefore = waitAsked;
    await up(() => { nogo = { ready: true, busy: false, band: "enc_harbour" }; answer = false; });
    const askedNoStart = waitAsked - waitedBefore;
    mission.surveys[1].settings = { start_t: Date.now() / 1000 + 4 * 3600 };
    const WAIT0 = { s: mission.surveys[1], p: { lat: 43.09, lon: -70.70 }, level: 0.2, say: "+0.20 m, the lowest predicted while she waits",
                    read: true, arrive: Date.now() / 1000 + 600, start: mission.surveys[1].settings.start_t };
    waitRisk = { ...WAIT0, refuse: "the target has under 20 m of clear water and nowhere within 500 m of it holds a boat clear", chans: 1 };
    clientLog.length = 0; pendingHold = null;
    await up(() => { nogo = { ready: true, busy: false, band: "enc_harbour" }; answer = false; });
    check("1t2. a HELD survey with a START: Upload asks where she waits, and with no water in reach that holds her "
          + "NOTHING is sent - the banner says so and why (the reach, the level it was judged at, what the search "
          + "found, that channels are kept out) and names the two ways on; the log carries it; no hold is pending",
          () => calls.length === 0
                && /Upload refused - NOTHING WAS SENT: no water within 500 m of S2 Ledge's start holds her while she waits for it/.test(banners.join(" "))
                && /\(judged at \+0\.20 m, the lowest predicted while she waits\): the target has under 20 m of clear water/.test(banners.join(" "))
                && /navigation channels are kept out of a wait/.test(banners.join(" "))
                && /Set its row's Wait to HOME, so she waits there; or Upload nearer its start/.test(banners.join(" "))
                && pendingHold === null
                && clientLog.some((l) => l.kind === "upload_wait" && l.o.refused === true && l.o.sv === "S2" && l.o.level_m === 0.2),
          () => "sent " + calls.length + "; " + banners.join(" | ").slice(0, 300));
    waitRisk = null;
    await up(() => { nogo = { ready: true, busy: false, band: "enc_harbour" }; answer = false; });
    check("1t3. ... with no wait to plan (she is there at its start), the split goes as before (loiter at S2's start); "
          + "and a hold with NO start never asks",
          () => calls.length === 1 && calls[0].b.completion === "loiter" && askedNoStart === 0 && waitAsked - waitedBefore === 2
                && calls[0].b.route[calls[0].b.route.length - 1].lat === 43.09
                && /UPLOADED UP TO S2 Ledge'S START/.test(banners.join(" ")),
          () => "sent " + calls.length + ", asked " + (waitAsked - waitedBefore) + " (no start: " + askedNoStart + ")");
    // (1t2r, 2026-11-23, the review of the river's channel at a wait: where a river's channel is all that would hold her,
    //  the refusal says so once and gives no advice to wait less - beside the Corps' channel the band is charted from 0 m)
    waitRisk = { ...WAIT0, chans: 1, riverOnly: true, refuse: "the only water within 500 m of it that would hold her is a river's "
                 + "navigation channel (the Corps' deepest depth area), kept out of a wait while Shipping channels is checked" };
    calls.length = 0;
    await up(() => { nogo = { ready: true, busy: false, band: "enc_harbour" }; answer = false; });
    const rb = banners.join(" ");
    check("1t2r. ... and where a RIVER'S CHANNEL is all that would hold her, the banner names it once and sends her HOME "
          + "only: no 'navigation channels are kept out' said again, no 'Upload nearer its start, so she waits less'",
          () => calls.length === 0 && /a river's navigation channel \(the Corps' deepest depth area\), kept out of a wait/.test(rb)
                && !/navigation channels are kept out of a wait/.test(rb) && !/so she waits less/.test(rb)
                && /Set its row's Wait to HOME, so she waits there\./.test(rb),
          () => "sent " + calls.length + "; " + rb.slice(0, 400));
    // 1t4. A WAIT POINT: the part ends THERE, not at the survey's start; the disc sent is the one it was found with; the
    // record holds where the part ended and the level; the banner says where and how it was found
    const W = { lat: 43.0893, lon: -70.7003 };
    waitRisk = { ...WAIT0, to: W, movedM: 84, kind: "water too tight to hold in", tier: "deep", holdClear: 37.5, need: 20 };
    pendingHold = null; liveDisc = 60;
    await up(() => { nogo = { ready: true, busy: false, band: "enc_harbour" }; answer = false; });
    liveDisc = 12;
    const wp = calls.length === 1 && calls[0].b ? calls[0].b : null, end = wp && wp.route[wp.route.length - 1];
    check("1t4. a WAIT POINT: Upload sends the plan as far as it - the survey's start is not in what is sent - asks the "
          + "vessel to LOITER there with the disc the point was found with, records where the part ended and the level "
          + "it was found at, and says where she waits, how it was found, and that a wait is watched",
          () => wp && wp.completion === "loiter" && wp.hold_clear_m === 37.5 && end.lat === W.lat && end.lon === W.lon
                && !wp.route.some((q) => q.lat === 43.09)
                && pendingHold && pendingHold.sv === "S2" && pendingHold.mode === "loiter" && pendingHold.p.lat === W.lat
                && pendingHold.level_m === 0.2 && pendingHold.ahead === true
                && /UPLOADED UP TO S2 Ledge'S WAIT POINT \(\d+ waypoints\), 84 m from its start \(water too tight to hold in at the wait's low\)/.test(banners.join(" "))
                && /Found at \+0\.20 m, the lowest predicted while she waits, in water with deep water first's margin over her floor, out of navigation channels/.test(banners.join(" "))
                && /A wait is watched only while a chart window supervises her/.test(banners.join(" ")),
          () => JSON.stringify(wp && { end, completion: wp.completion, disc: wp.hold_clear_m }) + " rec " + JSON.stringify(pendingHold)
                + " | " + banners.join(" | ").slice(0, 260));
    // 1t4b. ONE BANNER, ONE SLOT (the lab, 2026-11-20): an Upload FROM a survey that also splits at a hold says both -
    // the second replaced the first whole, and where she waits, the fuel's answer and "a wait is watched" were gone
    pendingHold = null; calls.length = 0; banners.length = 0;
    await doUpload({ fromSv: "S2" }); await Promise.resolve();
    const both = banners[banners.length - 1] || "";
    check("1t4b. an Upload FROM a survey that splits at a hold says BOTH in its last banner (the banner is one slot): what "
          + "was left out of the plan sent, and where she waits - the wait point, how it was found, that a wait is watched",
          () => calls.length === 1 && /^UPLOADED FROM S2 Ledge \(\d+ waypoints\) - S1 is NOT in the plan sent\. Start runs it from that survey's first line\. UPLOADED UP TO S2 Ledge'S WAIT POINT/.test(both)
                // (... and the disc sent is never wider than the water now gives with this frame's contacts: the review)
                && calls[0].b.hold_clear_m === 12 && calls[0].b.completion === "loiter"
                && /A wait is watched only while a chart window supervises her/.test(both),
          () => both.slice(0, 260));
    // 1t5-1t6. THE WAIT AT HOME: the part ends BEFORE the survey with NO loiter (a plan that ends: End of plan takes her
    // home); refused without End of plan RTH or a home; and with nothing before it NOTHING is posted at all
    mission.surveys[1].wait = "home";
    S.completion = "rth"; S.home = { lat: 43.07, lon: -70.71 }; S.home_source = null;
    pendingHold = null; waitRisk = null;
    const askedHome = waitAsked;
    await up(() => { nogo = { ready: true, busy: false, band: "enc_harbour" }; answer = false; });
    const hp = calls.length === 1 && calls[0].b ? calls[0].b : null;
    check("1t5. a survey that waits AT HOME: Upload sends the plan as far as the END OF WHAT COMES BEFORE it - its start "
          + "is not sent - with NO loiter (a plan that ends: End of plan RTH takes her home), asks for no wait point, "
          + "records the wait as at home, and says so with when to leave",
          () => hp && !("completion" in hp) && JSON.stringify(hp.route.map((q) => q.lat)) === JSON.stringify([43.08, 43.081])
                && waitAsked === askedHome && pendingHold && pendingHold.sv === "S2" && pendingHold.mode === "home" && !pendingHold.p
                && /UPLOADED UP TO THE END OF WHAT COMES BEFORE S2 Ledge \(2 waypoints\): S2 Ledge WAITS AT HOME for its start/.test(banners.join(" "))
                && /End of plan RTH takes her home from there\. Press Continue on its row when it is time to leave, about /.test(banners.join(" ")),
          () => JSON.stringify(hp && { route: hp.route.map((q) => q.lat), completion: hp.completion }) + " rec " + JSON.stringify(pendingHold)
                + " | " + banners.join(" | ").slice(0, 200) + " NOTES " + unotes.join(" / ").slice(0, 300));
    // 1t5b. (the review) a Wait set to HOME that is NOT in effect is said in the Upload's own banner - as a note alone it
    // was overwritten in the same task by the tide read's, before it was ever painted - and the home banner is told the
    // wait is watched
    const homeBanner = banners.join(" ");
    const st0 = mission.surveys[1].settings.start_t;
    mission.surveys[1].settings.start_t = Date.now() / 1000 + 90;      // she would be home no sooner than she must leave
    pendingHold = null;
    await up(() => { nogo = { ready: true, busy: false, band: "enc_harbour" }; answer = false; });
    const lateHome = banners.find((b) => /^UPLOADED UP TO S2 Ledge'S START/.test(b)) || "";
    mission.surveys[1].settings.start_t = st0;
    check("1t5b. a Wait set to HOME she cannot wait at - home no sooner than she must leave - sends her to loiter, and the "
          + "Upload's own banner says why; the wait at home's banner says a wait is watched only while a chart window "
          + "supervises her, in home's own terms",
          () => calls.length === 1 && calls[0].b && calls[0].b.completion === "loiter"
                && /\. ⚠ S2 Ledge's Wait is HOME, but she would be home no sooner than she must leave for its start .*: she waits near its start instead\.$/.test(lateHome)
                && /holding at home unwatched, the console pauses her, and a paused boat drifts - Stop her and make her fast/.test(homeBanner),
          () => lateHome.slice(-200) + " || " + homeBanner.slice(-160));
    S.completion = "loiter"; pendingHold = null;
    await up(() => { nogo = { ready: true, busy: false, band: "enc_harbour" }; answer = false; });
    const refusedEnd = calls.length === 0 && /is to wait AT HOME for its start, and End of plan is LOITER/.test(banners.join(" "))
                       && /Set End of plan to RTH, or set its row's Wait to LOITER/.test(banners.join(" ")) && pendingHold === null;
    S.completion = "rth"; S.home = null;
    await up(() => { nogo = { ready: true, busy: false, band: "enc_harbour" }; answer = false; });
    const refusedHome = calls.length === 0 && /no home is set/.test(banners.join(" "));
    S.home = { lat: 43.07, lon: -70.71 }; S.home_source = "roc-1";
    await up(() => { nogo = { ready: true, busy: false, band: "enc_harbour" }; answer = false; });
    const refusedRoc = calls.length === 0 && /home is a ROC's, which moves/.test(banners.join(" "));
    S.home_source = null;
    // ... and with NOTHING before it (Upload from S2): no post of any kind - a bare upload loads the WHOLE saved plan
    calls.length = 0; banners.length = 0; pendingHold = null;
    await doUpload({ fromSv: "S2" }); await Promise.resolve();
    check("1t6. a wait at home is REFUSED, nothing sent, without End of plan RTH (the console's own), a home, or with a "
          + "ROC's moving home - each said with its fix; and with nothing before the survey to send NOTHING IS POSTED "
          + "(a bare upload would load the whole saved plan): the wait is recorded and said",
          () => refusedEnd && refusedHome && refusedRoc && calls.length === 0
                && pendingHold && pendingHold.mode === "home" && pendingHold.sv === "S2" && pendingNext === null
                && /S2 Ledge WAITS AT HOME for its start .* there is nothing before it to send, so NOTHING WAS SENT/.test(banners.join(" ")),
          () => JSON.stringify({ refusedEnd, refusedHome, refusedRoc, posts: calls.length, rec: pendingHold }) + " | " + banners.join(" | ").slice(0, 200));
    // 1t6b. NOTHING SENT leaves a plan staged earlier as it is (its banked record too), and says it; and the return
    // it promises is the chain's own answer - with none coming it says to press RTH (the phase 4 review)
    const BANK = { rec: { sv: "S2", mode: "loiter" }, n: 9, seq: 3, after: 5 };
    calls.length = 0; banners.length = 0; pendingHold = null; pendingNext = BANK; S.plan_staged = true; rthComing = false;
    S.run = "running"; S.behavior = "survey"; S.status = { ...(S.status || {}), holding: true };
    await doUpload({ fromSv: "S2" }); await Promise.resolve();
    const none1 = banners.join(" "), bankKept = pendingNext === BANK;
    S.plan_staged = false; rthComing = true; banners.length = 0; pendingNext = null;
    await doUpload({ fromSv: "S2" }); await Promise.resolve();
    const none2 = banners.join(" ");
    check("1t6b. ... and NOTHING SENT leaves a plan staged earlier aboard with its own record banked - said: Start would "
          + "run that plan - and promises a return only when the End of plan chain is coming (its own answer); with none "
          + "coming it says to press RTH",
          () => calls.length === 0 && bankKept && /Press RTH to take her home if she is not there\./.test(none1)
                && /A plan uploaded earlier is still STAGED aboard: Start would run THAT plan, not this\./.test(none1)
                && !/End of plan RTH takes her home from it/.test(none1)
                && /She is holding on a plan that ended: End of plan RTH takes her home from it\./.test(none2) && !/STAGED aboard/.test(none2),
          () => JSON.stringify({ posts: calls.length, bank: pendingNext }) + " | " + none1.slice(-200) + " | " + none2.slice(-120));
    S.run = "idle"; S.status = { ...(S.status || {}), holding: false };
    delete mission.surveys[1].wait;
    // 1t7. THE RECORD NAMES THE RUN SHE IS ON: an upload the console answers STAGED (she is holding) does not rewrite it
    // - what it would have written is banked for the frame that shows that plan started (holdNextTick: survey_wait.js)
    const onRun = { sv: "S2", at: 5, mode: "loiter", p: { lat: 43.09, lon: -70.70 } };
    pendingHold = onRun; pendingNext = null;
    replyState = { plan_staged: true, run_seq: 7, server_t: 1000.5 };
    calls.length = 0;
    await doUpload({ fromSv: "S2", release: "S2" }); await Promise.resolve();
    const stagedRec = pendingHold, banked = pendingNext;
    replyState = {};
    await doUpload({ fromSv: "S2", release: "S2" }); await Promise.resolve();
    check("1t7. CONTINUE's upload answered STAGED leaves the hold's record as it is - she is still on the split's run, "
          + "and End of plan must not chain her home before Start - and banks what it would have written (none: the "
          + "rest has no hold) with the staged plan's length, the run she was on and the reply's time; answered NOT "
          + "staged it is written at once, as before",
          () => stagedRec === onRun && banked && banked.rec === null && banked.n === 3 && banked.seq === 7
                && banked.after === 1000.5 && banked.release === true && pendingHold === null && pendingNext === null,
          () => JSON.stringify({ staged: stagedRec, banked, after: pendingHold }));
    delete mission.surveys[1].settings;
    mission.surveys[1].hold = false;
    // 1t8-1t10 (2026-12-06, the hand-over's P7). THE SPLIT'S OWN END, WHERE SHE HOLDS UNTIL CONTINUE, ASKED AGAINST THE
    // VESSELS NOT UNDER WAY. A held survey with no start time loitered at its first waypoint, which nothing tested against
    // a ship berthed there since the punch. doUpload asks passage.js's mooredHoldTarget (tests/ais_keepout.js M13) INSIDE
    // its planning, in passageKo's model of THIS Upload's own read (READ8 - this world's passageKo hands back the read the
    // plan holds, planInsideChart's), and the answer here is the check's own - it answers only when asked in that read:
    //   held off a vessel: the part ends at the point held off (the survey's start is not sent), the record holds that
    //   point, and the banner and the Intent card say how far off and of what                                -> 1t8
    //   no place to hold: REFUSED, nothing sent, no hold pending, the banner names the vessel and the way on   -> 1t9
    //   a wait point (searched in that model already, waitPointAt) is not asked again, and is sent as found   -> 1t10
    // PROVEN BY MUTATION (2026-12-06): three changes to doUpload, each caught here (listed in this suite's header).
    const READ8 = { vessels: [{ mmsi: 338999000, name: "BERTHED" }], polledAt: Date.now() };
    const HELD8 = { lat: 43.0896, lon: -70.7004 }, BERTHED = "AIS: BERTHED (60 x 12 m, moored)";
    const readWas8 = readPassageAis;
    readPassageAis = async (pts, to) => { to.ais = READ8; };
    mission.surveys[1].hold = true; pendingHold = null; mooredAsked.length = 0;
    mooredAnswer = (to, koV) => (koV && (koV.moored || []).includes(READ8)
      ? { to: HELD8, heldOff: { from: { lat: to.lat, lon: to.lon }, m: 64, need: 20, kind: BERTHED, tight: false }, need: 20,
          holdClear: 30, vessel: BERTHED } : null);
    await up(() => { nogo = { ready: true, busy: false, band: "enc_harbour" }; answer = false; });
    const sp8 = calls.length === 1 && calls[0].b ? calls[0].b : null, end8 = sp8 && sp8.route[sp8.route.length - 1];
    const asked8 = mooredAsked.slice(), why8 = (planIntent && planIntent.why || []).map((w) => w.s).join(" | ");
    check("1t8. a HELD survey with no start, a vessel lying at its start: Upload asks that end in its own AIS read and sends "
          + "the part only as far as the point held off her - the survey's start is not sent - with the loiter; the record "
          + "holds that point; the banner and the Intent card say how far off and of what",
          () => sp8 && sp8.completion === "loiter" && end8.lat === HELD8.lat && end8.lon === HELD8.lon
                && !sp8.route.some((q) => q.lat === 43.09)
                && asked8.length >= 1 && asked8.every((a) => a.to.lat === 43.09 && a.koV.moored.includes(READ8))
                && pendingHold && pendingHold.sv === "S2" && pendingHold.mode === "loiter" && pendingHold.p.lat === HELD8.lat
                && banners.join(" ").includes("UPLOADED UP TO S2 Ledge'S START (" + sp8.route.length + " waypoints) - she will "
                                              + "HOLD (loiter) " + fmtDist(64) + " off it, clear of the vessel lying there ("
                                              + BERTHED + "), until you press Continue on its row.")
                && why8.includes("the run ends in a loiter at its start, held " + fmtDist(64) + " off a vessel lying there"),
          () => JSON.stringify(sp8 && { end: end8, completion: sp8.completion }) + " asked " + asked8.length
                + " rec " + JSON.stringify(pendingHold) + " | " + banners.join(" | ").slice(0, 260) + " | why: " + why8.slice(0, 200));
    mooredAnswer = (to, koV) => (koV && (koV.moored || []).includes(READ8)
      ? { error: "the target sits in " + BERTHED + " and nowhere within 150 m of it holds a boat clear",
          reason: { mode: "target", info: null, at: to }, vessel: BERTHED } : null);
    pendingHold = null; clientLog.length = 0;
    await up(() => { nogo = { ready: true, busy: false, band: "enc_harbour" }; answer = false; });
    check("1t9. ... and where there is no place to hold off her: REFUSED, nothing sent, no hold pending - the banner names "
          + "the vessel, why, and the two ways on",
          () => calls.length === 0 && pendingHold === null
                && banners.join(" ").includes("UPLOAD REFUSED - NOTHING WAS SENT: S2 Ledge's start, where she would hold "
                                              + "(loiter) until you press Continue, is no place to hold now - " + BERTHED
                                              + " lies there: the target sits in " + BERTHED + " and nowhere within 150 m")
                && /Upload again once she has moved, or Punch Out the survey again/.test(banners.join(" "))
                && /Upload refused/.test(unotes.join(" ")),
          () => "sent " + calls.length + ", rec " + JSON.stringify(pendingHold) + " | " + banners.join(" | ").slice(0, 300));
    // (the held answer, asked or not in the read: a wait point found must not be asked again, nor moved)
    mooredAnswer = (to) => ({ to: HELD8, heldOff: { from: { lat: to.lat, lon: to.lon }, m: 64, need: 20, kind: BERTHED, tight: false },
                              need: 20, holdClear: 30, vessel: BERTHED });
    mooredAsked.length = 0; pendingHold = null;
    mission.surveys[1].settings = { start_t: Date.now() / 1000 + 4 * 3600 };
    waitRisk = { ...WAIT0, s: mission.surveys[1], start: mission.surveys[1].settings.start_t, to: W, movedM: 84,
                 kind: "water too tight to hold in", tier: "deep", holdClear: 37.5, need: 20 };
    await up(() => { nogo = { ready: true, busy: false, band: "enc_harbour" }; answer = false; });
    const sp10 = calls.length === 1 && calls[0].b ? calls[0].b : null, end10 = sp10 && sp10.route[sp10.route.length - 1];
    check("1t10. ... while a WAIT POINT - searched in the vessels' model already (waitPointAt) - is not asked again: the "
          + "part ends at the wait point as found",
          () => sp10 && sp10.completion === "loiter" && end10.lat === W.lat && end10.lon === W.lon && mooredAsked.length === 0
                && /UPLOADED UP TO S2 Ledge'S WAIT POINT/.test(banners.join(" ")),
          () => JSON.stringify(sp10 && { end: end10, completion: sp10.completion }) + " asked " + mooredAsked.length);
    waitRisk = null; mooredAnswer = null; mooredAsked.length = 0; pendingHold = null; readPassageAis = readWas8;
    delete mission.surveys[1].settings;
    mission.surveys[1].hold = false;
    // 1w-1x. THE UNROUTED UPLOAD OF A PART (found writing 3b: 3a's Upload from had the hole too). With no route the
    // console flies the WHOLE saved plan, so a part of it is sent as its own waypoints; the whole plan still goes as
    // it always did (1e).
    calls.length = 0; banners.length = 0;
    nogo = { ready: false, busy: false, band: null, note: "extract failed" }; answer = true;
    await doUpload({ fromSv: "S2" }); await Promise.resolve();
    check("1w. an UNROUTED Upload from S2 sends S2's waypoints - never the empty body that makes the console fly the "
          + "whole saved plan",
          () => calls.length === 1 && calls[0].b && JSON.stringify(calls[0].b.route.map((q) => q.lat)) === JSON.stringify([43.09, 43.091, 43.095]),
          () => JSON.stringify(calls.map((c) => c.b)));
    mission.surveys[1].hold = true; calls.length = 0;
    await doUpload({ type: "click" }); await Promise.resolve();
    check("1x. ... and an unrouted upload SPLIT at a hold sends its part with the loiter",
          () => calls.length === 1 && calls[0].b && calls[0].b.completion === "loiter" && calls[0].b.route.length === 3,
          () => JSON.stringify(calls.map((c) => c.b)));
    mission.surveys[1].hold = false; nogo = { ready: true, busy: false, band: "enc_harbour" }; answer = false;
    mission = { ...mission, waypoints: keptW }; delete mission.surveys;
    // 1y. AN UPLOAD WHOSE ROUTE RUNS PAST THE CHART (2026-10-03, the chart box; the review found this refusal pinned by
    // TEXT only). routePlan answers `uncharted`, planInsideChart reads further - this world's read answers nothing, a
    // failed read - and the Upload must refuse: nothing posted, nothing drawn, the spot marked, the reason said.
    violated = null;
    pastNext = () => ({ at: { lat: 43.0905, lon: -70.70 }, outM: 429, edgeM: 100,
                        pts: [{ lat: 43.07, lon: -70.76 }, { lat: 43.0905, lon: -70.70 }] });
    await up(() => { nogo = { ready: true, busy: false, band: "enc_harbour" }; });
    const pastSaid = banners.join(" | ");
    pastNext = null;
    check("1y. an Upload whose route STILL runs past the chart after it read further is BLOCKED: nothing posted, "
          + "nothing drawn, the spot marked as uncharted, and the banner says why and what to do",
          () => calls.length === 0 && runRoute === null && violated && violated.mode === "uncharted" && violated.near === false
                && /UPLOAD BLOCKED: the route runs 429 m beyond the water the chart was read over - the chart could not be read over it \(no extract\) — the spot is highlighted on the chart\. Command it again once the chart can be read there\./.test(pastSaid),
          () => calls.length + " post(s); violation " + JSON.stringify(violated && { mode: violated.mode, near: violated.near })
                + "; banners: " + pastSaid);
    // 1z. UPLOAD'S TIDE CHECK (2026-11-07, Andy's S1: punched at +3.43 m near high water, flown down through +3.15 m,
    // where its line ends ran into the guard's buffer). A survey uploadTideRisk names - cut for deeper water than she
    // will fly it in - is ASKED about, in the simulator too ({always: true}); a no sends nothing, and says what to do; a
    // yes sends as before; nothing named asks nothing (1f, and 1z2 here).
    const S1T = { id: "S1", no: 1, name: "Ledge", water_m: 3.43 };
    const overT = { over: [{ s: S1T, low: 0.12, say: "+0.12 m, the lowest predicted along it over the next 9.6 h (Stn, 3 km off)" }] };
    clientLog.length = 0;
    await up(() => { nogo = { ready: true, busy: false, band: "enc_harbour" }; tideRisk = overT; answer = false; });
    const askT = asked, notesT = unotes.join(" | "), sentT = calls.length, logT = clientLog.slice(), handedT = tideAsked;
    check("1z. a survey cut for deeper water than it will be flown in is ASKED about ({always: true}), naming the level "
          + "it was cut at and the low it will meet; a no sends NOTHING, says what to do, and the log records it",
          () => askT && askT.opts && askT.opts.always === true && askT.title === "Upload — survey cut for deeper water"
                && /^S1 Ledge was cut at \+3\.43 m; the water along it before she finishes it goes as low as \+0\.12 m, the lowest predicted/.test(askT.msg)
                && /Punch Out and Update it to cut it at the water it will be flown in/.test(askT.msg)
                && sentT === 0 && /Upload: nothing was sent - S1 Ledge to be punched again\./.test(notesT)
                && logT.length === 1 && logT[0].kind === "upload_tide" && logT[0].o.asked === true && logT[0].o.answer === "cancel"
                && JSON.stringify(logT[0].o.surveys) === JSON.stringify([{ sv: "S1", water_m: 3.43, low_m: 0.12 }])
                && Array.isArray(handedT) && handedT.length === mission.waypoints.length,
          () => "asked " + JSON.stringify(askT && { t: askT.title, m: askT.msg.slice(0, 120), o: askT.opts }) + "; sent " + sentT
                + "; notes " + notesT + "; log " + JSON.stringify(logT) + "; handed " + JSON.stringify(handedT));
    clientLog.length = 0;
    await up(() => { nogo = { ready: true, busy: false, band: "enc_harbour" }; tideRisk = overT; answer = true; });
    check("1z1. ... and a YES uploads it as it is, routed as always - logged WITH the answer (review 2026-11-07)",
          () => !!asked && calls.length === 1 && calls[0].p === "/api/cmd/upload" && Array.isArray(calls[0].b.route)
                && clientLog.length === 1 && clientLog[0].kind === "upload_tide" && clientLog[0].o.answer === "upload",
          () => "asked " + !!asked + "; sent " + JSON.stringify(calls.map((c) => c.p)) + "; log " + JSON.stringify(clientLog));
    clientLog.length = 0;
    await up(() => { nogo = { ready: true, busy: false, band: "enc_harbour" }; tideRisk = null; answer = false; });
    check("1z2. ... and with nothing named it asks NOTHING and sends - the pair to 1z (an answer of false would refuse)",
          () => asked === null && calls.length === 1 && clientLog.length === 0,
          () => "asked " + JSON.stringify(asked) + "; sent " + calls.length + "; log " + JSON.stringify(clientLog));
    tideRisk = null;
    // 1z7. A SURVEY'S OWN LEG REFUSED AT THE WATER IT WAS CUT FOR (2026-11-08; the review: this branch was pinned by its
    // text alone). This world's chart has no frame, so the page's surveyLegKos answers no survey chart: one is put in -
    // S1's at -0.30 m. Upload hands it to routePlan (`ropts.svKo`), which refuses S1's leg on it; the reason is looked for
    // on S1's chart - the hook answers one only there, as a hop clear at the water now would - the banner names the level
    // and offers Unblock, and nothing is sent.
    {
      const LOWKO = { lowChart: true }, keptM = mission;
      svLegs = () => ({ svKo: { S1: LOWKO }, levels: { S1: -0.3 }, cuts: { S1: -0.3 }, base: nogo.ko });
      reasonHook = () => nogo.ko === LOWKO ? { mode: "leg", info: { kind: "Depth area 0.5 m" }, at: { lat: 43.0805, lon: -70.71 } } : null;
      mission = { ...mission, surveys: [{ id: "S1", no: 1, name: "Ledge", water_m: -0.3 }],
                  waypoints: [{ lat: 43.08, lon: -70.71, sv: "S1" }, { lat: 43.081, lon: -70.71, sv: "S1" }] };
      violatedAll.length = 0;
      await up(() => { nogo = { ready: true, busy: false, band: "enc_harbour" }; tideRisk = null; answer = false; });
      const said = banners.join(" | "), hl = violatedAll.slice(), handed = routedOpts;
      svLegs = null; reasonHook = null; mission = keptM;
      check("1z7. a survey's own leg refused on the chart at the water it was CUT for is BLOCKED: routePlan is handed that "
            + "survey's chart, the reason is the one found ON it (on the chart now there is none), the banner names the "
            + "level it was judged at and offers Unblock, and nothing is sent",
            () => calls.length === 0 && !!handed && !!handed.svKo && handed.svKo.S1 === LOWKO
                  && hl.length === 1 && hl[0].length === 1 && hl[0][0].info.kind === "Depth area 0.5 m"
                  && /UPLOAD BLOCKED/.test(said) && /S1 Ledge holds blocked legs between its own lines: Unblock on its row/.test(said)
                  && / S1 Ledge's legs are judged at -0\.30 m, the water it was cut for \(\+0\.00 m now\)\.$/.test(said),
            () => "sent " + calls.length + "; handed " + JSON.stringify(handed && Object.keys(handed.svKo || {}))
                  + "; highlighted " + JSON.stringify(hl) + "; banner: " + said);
    }
  // ── 1z3-1z6. uploadTideRisk ITSELF (2026-11-07): the page's own body, its read stubbed ─────────────────────────────
  {
    const reads = [];
    let lowFor = () => 0.1, km = 3;
    const W = new Function("distTo", "reads", "lowFor", "kmNow", "\"use strict\";\n"
      + "let mission = {surveys: []}, asv = {lat: 43.07, lon: -70.71}; const sea = {waterOffset: 1.0}; let water = null;\n"
      + "const roleSpeedMS = (r) => r === 'transit' ? 3.0864 : 1.5432; const fmtDist = (m) => Math.round(m) + ' m';\n"
      + ["WATER_ETA_SLACK", "WATER_WINDOW_PAD_S", "WATER_WINDOW_MAX_H", "TIDE_REBUILD_M", "UPLOAD_EARLY_S"]
          .map((n) => grabDecl(n)).join("\n") + "\n"
      // a survey's start time (2026-11-19): none here - its `early` is tests/survey_window.js 10's
      + grab("surveyStartT") + "\n" + grab("surgeWhen") + "\n" + grab("clockHMS") + "\n"
      + "const WATER_REMOTE_KM = " + require("fs").readFileSync(path.join(__dirname, "..", "static", "js", "chart.js"), "utf8")
          .match(/^export const WATER_REMOTE_KM = (\d+(?:\.\d+)?);/m)[1] + ";\n"   // chart.js's, which the page imports
      + "const waterAlongRead = async (line, t0, t1) => { reads.push({line: line.map(p => p.lat), h: (t1 - t0) / 3600,"
      + "  from: (t0 - Date.now() / 1000) / 3600});"
      // (lowFor may answer the points themselves: a read some of whose points no station reaches - 1z5b)
      + "  const v = lowFor(line); return v === null ? {note: 'no station', points: []} : Array.isArray(v) ? {points: v}"
      + "  : {points: [{low_m: v, km: kmNow(), kind: 'predicted', name: 'Stn'}]}; };\n"
      + grab("sectionLevel") + "\n" + grab("fmtLevel") + "\n" + grab("flightWindow") + "\n" + grab("uploadTideRisk") + "\n"
      // its own flight, turns at the turn speed (the third review, 2026-11-07): no coverage lines in this world, and the
      // turn speed is the survey speed here, so every leg counts as it is
      + "const lineOfLeg = () => null;\n" + grab("turnTimeFactor") + "\n" + grab("flightOwnM") + "\n"
      + "return { set mission(v){ mission = v; }, set asv(v){ asv = v; }, sea, uploadTideRisk, flightWindow };");
    const w = W(distTo, reads, (l) => lowFor(l), () => km);
    const wps = [{ lat: 43.08, lon: -70.71, sv: "S1" }, { lat: 43.081, lon: -70.71, sv: "S1" },
                 { lat: 43.09, lon: -70.70, sv: "S2" }, { lat: 43.091, lon: -70.70, sv: "S2" }, { lat: 43.095, lon: -70.70 }];
    w.mission = { surveys: [{ id: "S1", no: 1, water_m: 0.5 }, { id: "S2", no: 2, water_m: 0.15 }, { id: "S3", no: 3, water_m: 2 }] };
    const r1 = await w.uploadTideRisk(wps);
    check("1z3. uploadTideRisk reads each survey THIS Upload sends along its own waypoints (S3, not sent, is not read), "
          + "over the window she flies it in (flightWindow: S2, after S1, from later on), and names the one cut "
          + "TIDE_REBUILD_M or more above that low",
          () => reads.length === 2 && JSON.stringify(reads[0].line) === "[43.08,43.081]"
                && JSON.stringify(reads[1].line) === "[43.09,43.091]" && reads[1].from > reads[0].from + 0.05
                && reads[0].from >= 0 && reads[0].h > 1
                && r1 && r1.over.length === 1 && r1.over[0].s.id === "S1" && Math.abs(r1.over[0].low - 0.1) < 1e-9
                && /^\+0\.10 m, the lowest predicted along it/.test(r1.over[0].say),
          () => JSON.stringify(reads) + " -> " + JSON.stringify(r1 && r1.over.map((o) => [o.s.id, o.low, o.say])));
    reads.length = 0; w.sea.waterOffset = 0.2; lowFor = () => 5;
    const r2 = await w.uploadTideRisk(wps);
    check("1z4. ... the water NOW counts where it is lower than the prediction: a survey cut 0.3 m over it is named, "
          + "said as the water now",
          () => r2 && r2.over.length === 1 && r2.over[0].s.id === "S1" && Math.abs(r2.over[0].low - 0.2) < 1e-9
                && r2.over[0].say === "+0.20 m, the water now",
          () => JSON.stringify(r2 && r2.over.map((o) => [o.s.id, o.low, o.say])));
    reads.length = 0; w.sea.waterOffset = 1.0; lowFor = () => null; km = 3;
    const r3 = await w.uploadTideRisk(wps);
    km = 500; lowFor = () => -2;
    const r4 = await w.uploadTideRisk(wps);
    km = 3;
    check("1z5. ... and chart datum standing in for a read is no evidence against a cut level - no station answered, "
          + "or none within WATER_REMOTE_KM: judged by the water now alone (+1.00 m, over both cuts), nothing is asked",
          () => r3 === null && r4 === null && reads.length === 4,
          () => JSON.stringify([r3, r4, reads.length]));
    // ⚠ 1z5b-1z5d. THE REVIEW'S (2026-11-07): the water now still counts with no read; one unreached point does not
    // hide the read ones; a survey cut down to one waypoint in what is sent is not read
    w.sea.waterOffset = 0.2; lowFor = () => null;
    const r3b = await w.uploadTideRisk(wps);
    w.sea.waterOffset = 1.0;
    lowFor = (l) => l[0].lat === 43.08 ? [{ low_m: 0.12, km: 3, kind: "predicted", name: "Near" }, { low_m: 0.9, km: 500, kind: "predicted", name: "Far" }] : 5;
    const r3c = await w.uploadTideRisk(wps);
    reads.length = 0; lowFor = () => 0.1;
    const r3d = await w.uploadTideRisk([wps[0], wps[1], wps[2], wps[4]]);
    check("1z5b. ... but NO READ IS NOT NO QUESTION: nothing read and the water now +0.20 m, S1 cut at +0.50 m is named "
          + "at the water now, said so; a read with ONE point no station reaches still judges the points read (S1's "
          + "+0.12 m - chart datum stood in for the whole survey before); and a survey cut to one waypoint in what is "
          + "sent (S2, its remainder) is not read at all",
          () => r3b && r3b.over.length === 1 && r3b.over[0].s.id === "S1" && Math.abs(r3b.over[0].low - 0.2) < 1e-9
                && r3b.over[0].say === "+0.20 m, the water now (no prediction along it could be read)"
                && r3c && r3c.over.length === 1 && r3c.over[0].s.id === "S1" && Math.abs(r3c.over[0].low - 0.12) < 1e-9
                && /^\+0\.12 m, the lowest predicted along it .*\(Near, /.test(r3c.over[0].say)
                && reads.length === 1 && JSON.stringify(reads[0].line) === "[43.08,43.081]",
          () => JSON.stringify({ r3b: r3b && r3b.over.map((o) => [o.s.id, o.low, o.say]),
                                 r3c: r3c && r3c.over.map((o) => [o.s.id, o.low, o.say]), reads }));
    // 1z5c. the window in words: none for one that starts now; when it starts later; and the server's 24 h cap, said
    const fwNow = w.flightWindow(0, 1000), fwLater = w.flightWindow(20000, 1000), fwLong = w.flightWindow(0, 200000);
    check("1z5c. flightWindow says the window it reads: nothing extra for a flight that starts now ('over the next N h'), "
          + "'over its flight, X h from now to Y h' for one later in the plan, and the server's 24 h cap where it cuts one short",
          () => fwNow.when === null && fwNow.t0 - Date.now() / 1000 < 1
                && /^over its flight, 1\.8 h from now to \d+\.\d h$/.test(fwLater.when)
                && fwLong.hours === 24 && /^over its flight, from now to 24\.0 h \(its first 24 h: the predictions are read no further ahead\)$/.test(fwLong.when),
          () => JSON.stringify({ fwNow, fwLater, fwLong }));
    lowFor = () => 0.45;
    const r5 = await w.uploadTideRisk(wps);
    w.asv = null;
    const r6 = await w.uploadTideRisk(wps);
    w.asv = { lat: 43.07, lon: -70.71 }; lowFor = () => { throw new Error("boom"); };
    const r7 = await w.uploadTideRisk(wps);
    check("1z6. ... a cut level within TIDE_REBUILD_M of the low is not named; no position fix, or a read that THROWS, "
          + "asks nothing (never throws itself)",
          () => r5 === null && r6 === null && r7 === null,
          () => JSON.stringify([r5, r6, r7]));
  }
  // ⚠⚠ 1n. AND AN ACCEPTED UPLOAD MAY NOT OVERTAKE A COMMAND GIVEN SINCE. The vessel
  // took the plan, so the upload is real - but the operator or the guard has commanded her
  // somewhere in the meantime, and that command owns the picture. Drawing the survey over it
  // would put the chart back to a plan she is no longer flying, with the clearance ladder
  // projected along it.
  // ⚠ THE PAIR: 1k's accepted case is this same world WITHOUT the mid-flight command, and
  // it draws. Without that twin, "did not draw" here is indistinguishable from "never ran".
  await up(() => { nogo.ready = true; reply = "race"; });
  const raced = runRoute, racedSaid = banners.join(" | ");
  check("1n. ... and an upload the vessel TOOK does not redraw over a command given while it "
        + "was going out - it says the chart is not the plan aboard",
        () => raced !== null && raced.length === 1 && raced[0].lat === 9
              && /THE CHART IS NOT SHOWING THE UPLOADED PLAN/.test(racedSaid),
        () => "after the race the chart holds " + (raced ? raced.length + " wpt" : "null")
            + " (the command given since, not the upload), and the operator was "
            + (/THE CHART IS NOT SHOWING/.test(racedSaid) ? "told" : "TOLD NOTHING"));
  // ⚠⚠ 1n2. ... AND AN UPLOAD THE VESSEL TOOK IS STILL THIS CONSOLE'S COMMAND, DRAWN OR NOT (the second review of
  // 2026-11-16). The far RTH's fence (rthFence) counts the operator's commands by cmdGen, which only setPlanIntent moved -
  // and 1n's draw is skipped exactly when something drew meanwhile. The guard's routed re-approach to her hold draws as its
  // own upkeep, counting nothing, so an Upload answered after one moved no count at all, and the way home planning at a
  // plan's end - or waiting out its 15 s - was sent over the plan the operator had just staged. DRIVEN: the page's own
  // rthFence, taken as the end-of-plan chain takes it before the Upload and asked after, through both of doUpload's
  // not-drawn doors (routed; unrouted, the chart model not ready and the operator saying yes). THE PAIR: a REFUSED Upload
  // moves nothing and the fence stands.
  // PROVEN BY MUTATION, sidecar ASV_HTML (2026-11-16): the routed door's count removed -> 1n2; the unrouted door's -> 1n2; either door's
  // name (cmdKind) not written, and the fence naming the picture up again -> 1n2.
  {
    let routeStopGen = 0, routeStopName = null;
    // eslint-disable-next-line no-eval
    const rthFence = eval("(" + grab("rthFence") + ")");
    const S0 = S;
    S = { ...S0, run: "running", behavior: "survey", completion: "rth", boot_id: "b1",
          home: { lat: 43.07, lon: -70.71 }, home_source: "sim" };
    const across = async (setup) => {
      // (the last command counted is the Go-To that brought her to this hold: 1n's Upload wrote "survey", and a door that
      // wrote no name would pass on it)
      cmdKind = "goto";
      // (and the RTH button's and the low-fuel monitor's fence, a PRESS's, taken beside it: it asks whether a command was
      // pressed after it - cmdPressedMax - and reads no cmdGen. The merge of 2026-11-16 left the doors counting cmdGen alone,
      // so the press stood and the way home was sent over the Upload - the review of that merge)
      const fence = rthFence(true), press = rthFence(false), g0 = cmdGen;
      await up(setup);
      const f = fence(), p = press();
      return { by: f ? f.by : null, say: f ? f.say : null, pressBy: p ? p.by : null, pressSay: p ? p.say : null,
               moved: cmdGen - g0, drawn: runRoute ? runRoute.map((p) => p.lat) : null,
               said: /THE CHART IS NOT SHOWING THE UPLOADED/.test(banners.join(" ")), sent: calls.length };
    };
    const routed = await across(() => { nogo = { ready: true, busy: false, band: "enc_harbour" }; reply = "upkeep"; });
    const unrouted = await across(() => { nogo = { ready: false, busy: false, band: null, note: "extract failed" };
                                          answer = true; reply = "upkeep"; });
    const refused = await across(() => { nogo = { ready: true, busy: false, band: "enc_harbour" }; reply = "refuse"; });
    S = S0; nogo = { ready: true, busy: false, band: "enc_harbour" }; answer = false;
    // (and the withdrawal names the UPLOAD - "survey" - never the picture up, the re-approach's under the Go-To's kind: it
    // said "commanded her elsewhere (goto)" of an Upload, the third review of 2026-11-16 - cmdKind)
    const SAY = "this console commanded her elsewhere (survey)";
    check("1n2. ... and that Upload, taken but not drawn - the guard's routed re-approach drew meanwhile - is still this "
          + "console's command: a far RTH asked before it is withdrawn by it (\"another command\", naming the Upload, not the "
          + "picture up) - End of plan's chain and a PRESS alike (the button, the low-fuel monitor) - through the routed door and "
          + "the unrouted one; a REFUSED Upload moves nothing and the way home stands",
          () => routed.sent === 1 && routed.by === "another command" && routed.say === SAY && routed.moved === 1 && routed.said
                && JSON.stringify(routed.drawn) === "[8]" && routed.pressBy === "another command" && routed.pressSay === SAY
                && unrouted.sent === 1 && unrouted.by === "another command" && unrouted.say === SAY && unrouted.moved === 1 && unrouted.said
                && unrouted.pressBy === "another command" && unrouted.pressSay === SAY
                && refused.sent === 1 && refused.by === null && refused.moved === 0 && refused.pressBy === null,
          () => JSON.stringify({ routed, unrouted, refused }));

    // ⚠⚠ 1n3. A PLAN BLOCKED HERE IS NO COMMAND (2026-11-16, the merge review's residual 1). An Upload with a leg no detour
    // clears is refused before any post, and DRAWN - the blocked legs' highlight has no other source. Drawn as a command,
    // it was one: the count and its press time moved, so an RTH planning meanwhile was withdrawn as "another command" - the
    // low-fuel monitor's latch kept, End of plan's chain recorded as failed - by a plan this console had itself refused,
    // with her still on the plan she had. DRIVEN: 1z7's blocked Upload (a survey's own leg refused), through the page's own
    // doUpload, End of plan's fence and a press's taken before it: both stand, the draw is handed "unsent", and no count
    // moves but the picture's own (planGen). AND IT IS NOT A PICTURE SHE CAN BE PUT ON: a Start pressed after it runs the
    // OLD plan (Start is gated on the vessel's flag, which a blocked Upload does not clear), her behavior moves to survey,
    // and the press is withdrawn by that - read as this picture's own (the blocked plan is a survey too), it withdrew
    // nothing, and the RTH pressed before that Start was sent over the survey just started. THE PAIR: 1n2's Upload, TAKEN.
    // PROVEN BY MUTATION, sidecar ASV_HTML (2026-11-16): the blocked draw handed its press again, as a command -> 1n3.
    {
      const LOWKO = { lowChart: true }, keptM = mission;
      svLegs = () => ({ svKo: { S1: LOWKO }, levels: { S1: -0.3 }, cuts: { S1: -0.3 }, base: nogo.ko });
      reasonHook = () => nogo.ko === LOWKO ? { mode: "leg", info: { kind: "Depth area 0.5 m" }, at: { lat: 43.0805, lon: -70.71 } } : null;
      mission = { ...mission, surveys: [{ id: "S1", no: 1, name: "Ledge", water_m: -0.3 }],
                  waypoints: [{ lat: 43.08, lon: -70.71, sv: "S1" }, { lat: 43.081, lon: -70.71, sv: "S1" }] };
      // (she holds at a Go-To's end, End of plan RTH: the frame the chain fires on, and one a press is made from)
      S = { ...S0, run: "running", behavior: "goto", completion: "rth", boot_id: "b1",
            home: { lat: 43.07, lon: -70.71 }, home_source: "sim" };
      const counts = () => [planGen, cmdGen, escapeGen, cmdKind, cmdUnstamped, cmdPressedMax, sentGen, sentKind];
      const chain = rthFence(true), press = rthFence(false), c0 = counts();
      spiCalls.length = 0;
      await up(() => { nogo = { ready: true, busy: false, band: "enc_harbour" }; tideRisk = null; answer = false; reply = null; });
      const c1 = counts(), d = spiCalls.slice(), sentN = calls.length, blockedSaid = /UPLOAD BLOCKED/.test(banners.join(" | "));
      const stood = [chain(), press()];
      S = { ...S, behavior: "survey" };          // (Start, pressed after it: the OLD plan runs - her behavior moves, no count)
      const started = press();
      svLegs = null; reasonHook = null; mission = keptM;
      S = S0; nogo = { ready: true, busy: false, band: "enc_harbour" }; answer = false;
      check("1n3. A PLAN BLOCKED HERE IS NO COMMAND: an Upload refused for a leg with no clear detour is drawn \"unsent\" - nothing "
            + "posted, no count moved but the picture's own - and a way home planning meanwhile STANDS, End of plan's chain "
            + "and a press alike (the button, the low-fuel monitor); and a Start pressed after it (the old plan) is another "
            + "command to that press, never this picture's own",
            () => sentN === 0 && blockedSaid && d.length === 1 && d[0].kind === "survey" && d[0].own === "unsent"
                  && c1[0] === c0[0] + 1 && JSON.stringify(c1.slice(1)) === JSON.stringify(c0.slice(1))
                  && stood[0] === null && stood[1] === null
                  && !!started && started.by === "another command" && started.say === "she was commanded elsewhere (survey now)",
            () => JSON.stringify({ sent: sentN, blockedSaid, drew: d, before: c0, after: c1, stood, started }));
    }
  }

  // ⚠⚠ 1k-1m. NOTHING THE VESSEL DID NOT TAKE IS DRAWN. doUpload installed the route,
  // the Intent card and its generation SEVENTY LINES IN FRONT of a post it never read - the
  // claim-then-post shape the commanded-answer commits closed for Go-To, RTH and Transit, at
  // the one commanded motion they did not reach. Engine.upload refuses for six ordinary
  // reasons, two of them everyday operator mistakes: "ARM before uploading a plan" and "the
  // vessel is running a plan - Hold or Stop it first".
  //
  // ⚠ AND THIS IS THE WORST SITE ON THE PAGE FOR IT: guardTrack slices `runRoute` at the
  // VESSEL's own wp_index to project the whole clearance ladder, and markGuardHeld banks it
  // as the remainder a later resume really uploads. A drawn plan she is not flying is not a
  // cosmetic problem here.
  //
  // ⚠ THE PAIR IS THE CHECK. `runRoute === null` is also the fixture's own starting value -
  // `up()` nulls it before every run - so "correctly not drawn" and "nothing happened" are
  // the same observation on the refused case alone. The ACCEPTED case is what makes it
  // evidence, and it is the same world but for the answer.
  await up(() => { nogo.ready = true; reply = null; });
  // -- 1p. THE APPROACH IS PLANNED OVER WATER THE CHART WAS READ FOR ----------------------
  // ⚠⚠ THE ASYMMETRY IS THE FINDING. Go-To covers [boat, target], RTH covers [boat, home],
  // Transit covers [boat, ...transit] - every commanded motion covers the water it is about to
  // use, and every one of them puts the BOAT in the box. Upload covered nothing, and it is the
  // one that routes an approach from wherever the boat happens to be lying.
  //
  // It inherited the PUNCH's model, whose chart-ink scan box is encBbox(120 + lead) - the
  // survey's own water, which does not contain the boat. So the survey legs were planned
  // against the ENC *and* the structures read off the chart image, while the approach was
  // planned against the ENC alone; an unpublished pier between the boat and the survey was
  // invisible to it, and the clearance guard reads the same model, so it was blind there too.
  // Unscanned water reads as CLEAR, not as unknown - ensureNogoArea says so in those words -
  // so there was no banner, and there could not have been one: nothing knew it had not looked.
  //
  // The fixture's boat is at 43.07 and its two waypoints at 43.08 / 43.09, so "three points,
  // first one the boat" is the whole assertion. `covered` is null until doUpload calls out.
  check("1p. Upload covers the water the plan will USE - the boat AND every waypoint, not "
        + "just the survey",
        () => Array.isArray(covered) && covered.length === 3
              && Math.abs(covered[0].lat - 43.07) < 1e-9
              && Math.abs(covered[2].lat - 43.09) < 1e-9
              && routedAfterCover === true,
        () => "covered " + (covered ? covered.length : "null") + " point(s)"
            + (covered && covered.length
                ? " from " + covered[0].lat.toFixed(2) + " to "
                  + covered[covered.length - 1].lat.toFixed(2)
                  + "; first is " + (Math.abs(covered[0].lat - 43.07) < 1e-9
                      ? "THE BOAT" : "NOT the boat")
                : "")
            + "; routed AFTER the cover: " + routedAfterCover
            + ". The approach is the one leg that starts where the boat is, and it was the one "
            + "leg nothing had scanned the chart image for. The ordering half matters as much: "
            + "an un-awaited cover leaves routePlan running on the model it was trying to "
            + "extend, which is the fix present and doing nothing");

  const drew = runRoute, drewGen = planGen;
  await up(() => { nogo.ready = true; reply = "refuse"; });
  const refusedRoute = runRoute, refusedSaid = banners.join(" | "), refusedSent = calls.length;
  check("1k. an accepted Upload draws the routed plan; a REFUSED one draws nothing and says "
        + "so in the console's own words",
        () => drew !== null && drew.length >= 2 && drewGen > 0
              && refusedRoute === null && refusedSent === 1
              && /UPLOAD REFUSED/.test(refusedSaid)
              && /still on the plan she had/.test(refusedSaid),
        () => "accepted -> " + (drew ? drew.length + " wpt drawn" : "NOTHING")
            + "; refused -> " + (refusedRoute ? "DREW IT ANYWAY" : "nothing drawn")
            + ", posted " + refusedSent + ", said " + JSON.stringify(refusedSaid.slice(0, 90)));

  // 1l. AND A LOST REPLY IS NOT A REFUSAL. It may say nothing about the vessel at all, so it
  // names the readout that can settle it rather than asserting she is still on her old plan.
  await up(() => { nogo.ready = true; reply = "lost"; });
  const lostSaid = banners.join(" | ");
  check("1m. ... and a LOST reply says the console cannot tell, never that she refused",
        () => runRoute === null && /UPLOAD NOT ACKNOWLEDGED/.test(lostSaid)
              && /cannot tell whether she received it/.test(lostSaid)
              && !/NOTHING WAS UPLOADED/.test(lostSaid),
        () => JSON.stringify(lostSaid.slice(0, 140)));

  }
  {
    const els = { "#confirm": { style: {} }, "#confirmTtl": {}, "#confirmMsg": {}, "#confirmYes": {}, "#confirmNo": {} };
    const $ = (sel) => els[sel];
    let S = { mode: "sim" };
    // eslint-disable-next-line no-eval
    const guiConfirm = eval("(" + grab("guiConfirm") + ")");
    const plain = await guiConfirm("t", "m");
    const pending = guiConfirm("t", "m", { always: true });
    const shown = els["#confirm"].style.display === "flex";
    if (els["#confirmNo"].onclick) els["#confirmNo"].onclick();
    const said = await Promise.race([pending, new Promise((r) => setTimeout(() => r("never answered"), 500))]);
    check("1g. guiConfirm's `always` shows the dialog in the simulator, where it otherwise answers yes by itself",
          () => plain === true && shown && said === false,
          () => "plain=" + plain + " shown=" + shown + " answered=" + said);
  }
  // ── 18-19k. RESUME FROM HERE (Andy, 2026-09-26) ────────────────────────────────────
  // "'Resume from here' mode after pause. This is a right click option that appears on the drop down menu
  // only if the mission is in pause status. The user clicks on a survey line at a specific point and the
  // ASV moves in the direction of path planning once it transits/goto that point." DRIVEN, like 9-12: the
  // real snap, the real leg search and the real resume over the two-line fixture, and what they SENT.
  // (The row itself - shown only while paused, gated like the rest - is measure_tool.js 22.)
  {
    const ROUTE     = [LINE_E.a, LINE_E.b, LINE_W.a, LINE_W.b];   // line 1 east, a reversal, line 2 WEST (a->b)
    const ROUTE_REV = [LINE_E.a, LINE_E.b, LINE_W.b, LINE_W.a];   // the same lines, line 2 flown b->a (EAST)
    const logged = [];
    globalThis.fetch = (p, o) => { try { logged.push(JSON.parse(o.body)); } catch (e) { /* not a logevent */ }
                                   return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ ok: true }) }); };
    const world = (route, wpIndex, at) => {
      mission = { lines: [LINE_E, LINE_W], waypoints: route.slice(),
                  speeds: { transit: "high", turn: "low", survey: "survey" } };
      S = { behavior: "survey", run: "paused", armed: true, estop: false, status: {} };
      runLineIdx = -1; runRoute = route.slice(); window._wpIndex = wpIndex;
      asv = at; __setPauseMark({ line: 0, along: 150, fwd: 1, at: ll(150, 0), t: 0 });
      nogo = { ready: true, frame: ref, ko: { polys: [], lines: [], points: [], marks: [] }, buffer: 3 };
      sent = []; notes = []; banners = []; planIntent = { why: [] }; logged.length = 0;
      pinNext = null; pinCalls = []; coverHook = null; globalThis.__lastRoute = null; globalThis.__failPath = null;
      cornerSlow = new Set([2]); cornerSlowFor = 4; __setResumeSlow(false);
    };
    const wpAt = (i) => (globalThis.__lastRoute || [])[i];
    const near = (p, q) => !!p && !!q && distTo(p, q) < 0.5;
    const paths = () => sent.map(x => x.p);
    const speedSent = () => (sent.find(x => x.p === "/api/cmd/speed") || {}).speed;

    // 18. THE SNAP
    world(ROUTE, 1, ll(150, 25));
    const h1 = resumeHereAt(ll(250, 10));          // 10 m north of line 1, 250 m along it
    const h2 = resumeHereAt(ll(250, 200));         // 140 m from either line: out of reach
    const h3 = resumeHereAt(ll(250, 35));          // 35 m from line 1 and 25 m from line 2 (n=60), BOTH in reach: the NEARER wins, not the first
    const h4 = resumeHereAt(ll(-15, 5));           // beyond line 1's start, within reach: snaps to the start
    check("18. the click is snapped to the nearest committed line within the identify reach - the point ON the line goes, not the click",
          () => !!h1 && h1.line === 0 && Math.abs(h1.along - 250) < 0.5 && near(h1.to, ll(250, 0)) && Math.abs(h1.acrossM - 10) < 0.5
                && h2 === null
                && !!h3 && h3.line === 1 && Math.abs(along(LINE_W, h3.to) - 150) < 0.5      // line 2 starts at e=400: 250 is 150 along it
                && !!h4 && h4.line === 0 && h4.along < 0.01 && near(h4.to, LINE_E.a),
          () => "10 m off line 1 at 250 m: " + (h1 ? "L" + (h1.line + 1) + ", " + h1.along.toFixed(1) + " m along, " + h1.acrossM.toFixed(1) + " m off" : "null")
                + "; 140 m off both: " + (h2 ? "HIT" : "null") + "; 25 m off line 2 and 35 off line 1: " + (h3 ? "L" + (h3.line + 1) : "null")
                + "; 15 m beyond the start: " + (h4 ? h4.along.toFixed(1) + " m along" : "null"));

    // 18b. THE DIRECTION, OFF THE ROUTE
    const legE = legOfLine(ROUTE, 0, 1), legW = legOfLine(ROUTE, 1, 1), legRev = legOfLine(ROUTE_REV, 1, 1);
    const legFlown = legOfLine(ROUTE, 0, 3);                                        // steering for line 2's end: line 1 is behind her
    const legRem = legOfLine([ll(150, 0), LINE_E.b, LINE_W.a, LINE_W.b], 0, 1);     // a rejoin leg from 150 m along line 1 to its end
    const legNone = legOfLine([LINE_E.a, ll(400, 30), LINE_W.b], 1, 1);             // a route that runs neither end of line 2
    check("18b. ... and the direction is read off the ROUTE, never assumed: the same committed line reads +1 when the route runs it a->b and -1 when b->a; a REMAINDER of a line is that line; a line behind her answers its flown leg; a line the route does not run answers null",
          () => !!legE && legE.fwd === 1 && legE.j === 1 && !!legW && legW.fwd === 1 && legW.j === 3
                && !!legRev && legRev.fwd === -1 && legRev.j === 3 && near(legRev.end, LINE_W.a)
                && !!legRem && legRem.fwd === 1 && legRem.j === 1
                && !!legFlown && legFlown.j === 1 && legNone === null,
          () => "line 1: " + JSON.stringify(legE && { j: legE.j, fwd: legE.fwd }) + "; line 2 a->b: " + JSON.stringify(legW && { j: legW.j, fwd: legW.fwd })
                + "; line 2 b->a: " + JSON.stringify(legRev && { j: legRev.j, fwd: legRev.fwd }) + "; a remainder: " + JSON.stringify(legRem && { j: legRem.j, fwd: legRem.fwd })
                + "; flown: " + JSON.stringify(legFlown && { j: legFlown.j }) + "; not run: " + legNone);

    // 18c. A TIGHT PATTERN (2026-10-02): lines 4 m apart. The leg that runs line 4 is line 4's OWN, in the direction the
    // route runs it. The search took the FIRST leg joining line 4's two ends within LINE_MATCH_M - and line 3's leg, one
    // spacing over and run the other way, does that and comes first, so the resume ran line 4 BACKWARDS: the mistake 6
    // exists to keep out. The CONTROL is that old search, written out from the version it replaced and run on the same
    // route: it takes line 3's leg, which is what makes this fixture a test of the fix.
    {
      const SP = 4;
      const TL = Array.from({ length: 5 }, (_, k) => k % 2 ? { a: ll(400, SP * k), b: ll(0, SP * k) }
                                                         : { a: ll(0, SP * k), b: ll(400, SP * k) });
      const TR = TL.flatMap((L) => [L.a, L.b]);
      const keep = mission;
      mission = { lines: TL, waypoints: TR.slice(), speeds: { transit: "high", turn: "low", survey: "survey" } };
      const got = legOfLine(TR, 3, 1);
      const oldSearch = (rr, k, idx) => {
        const L = TL[k];
        const endOf = (j) => { const a = rr[j - 1], b = rr[j];
          if (distTo(a, L.a) <= 5 && distTo(b, L.b) <= 5) return 1;
          if (distTo(a, L.b) <= 5 && distTo(b, L.a) <= 5) return -1;
          return 0; };
        for (let j = 1; j < rr.length; j++) { const f = endOf(j); if (f && j >= idx) return { j, fwd: f }; }
        return null;
      };
      const old = oldSearch(TR, 3, 1);
      mission = keep;
      check("18c. on a TIGHT pattern - lines 4 m apart - the leg that runs line 4 is line 4's OWN, in the direction the route runs it; the CONTROL, the old first-match search on the same route, takes line 3's leg and would run line 4 backwards",
            () => !!got && got.j === 7 && got.fwd === 1 && near(got.end, TL[3].b) && !!old && old.j === 5 && old.fwd === -1,
            () => "now " + JSON.stringify(got && { j: got.j, fwd: got.fwd }) + "; the old search " + JSON.stringify(old));
    }

    // 19. THE RESUME, DRIVEN
    world(ROUTE, 1, ll(150, 25));                  // paused 25 m off line 1, steering for its end
    await resumeFromHere(ll(250, 10));             // the operator points 250 m along line 1
    const p19 = paths(), r19 = globalThis.__lastRoute || [];
    // ⚠ NO LOW LATCH, AND NO SPEED COMMAND AT ALL - the governor's throttle (the transit role on the way in, the
    // survey speed on the line), and resumeSlow left as the operator had it. The pause resume holds LOW because it
    // backs a drifted boat a few meters down her own line; this is a chosen re-entry, and on the live check the LOW
    // it first shipped with crawled at 0.85 kn over the ground against a 0.76 kn set, 7 minutes for 200 m.
    check("19. Resume from here AMENDS the paused plan - the chosen point first, the line's end next, the whole rest of the plan behind it - then Start, with NO speed command (the governor has the throttle); the drawn route follows; the mark is spent",
          () => p19.includes("/api/cmd/amend") && !p19.includes("/api/cmd/upload") && !p19.includes("/api/cmd/speed")
                && p19.indexOf("/api/cmd/amend") < p19.indexOf("/api/cmd/start")
                && r19.length === 4 && near(r19[0], ll(250, 0)) && near(r19[1], LINE_E.b) && near(r19[2], LINE_W.a) && near(r19[3], LINE_W.b)
                && runRoute.length === 5 && near(runRoute[0], LINE_E.a) && near(runRoute[1], ll(250, 0))
                && __resumeSlow() === false && pauseMark === null
                && pinCalls.length === 1 && near(pinCalls[0].to, ll(250, 0)) && near(pinCalls[0].from, ll(150, 25)),
          () => "sent " + JSON.stringify(p19) + " (speed '" + speedSent() + "'); the amendment is " + r19.length + " waypoints starting "
                + (r19[0] ? along(LINE_E, r19[0]).toFixed(1) + " m along line 1" : "nowhere") + "; the drawn route went to " + runRoute.length
                + "; the way in was asked for from " + (pinCalls[0] ? "the boat" : "nowhere") + "; mark " + JSON.stringify(pauseMark));
    __setResumeSlow(false);

    // 19b. THE DIRECTION IS THE ROUTE'S, on the line flown b->a
    world(ROUTE_REV, 1, ll(150, 25));
    await resumeFromHere(ll(250, 70));             // 10 m north of line 2, which this route runs EAST (b->a)
    check("19b. ... and she runs the line the way the PLAN runs it: on a line the route flies b->a the next waypoint is L.a, and the note measures from the end she starts at",
          () => (globalThis.__lastRoute || []).length === 2 && near(wpAt(0), ll(250, 60)) && near(wpAt(1), LINE_W.a) && !near(wpAt(1), LINE_W.b)
                && /250 m along it/.test(notes.join(" ")) && /line 2/.test(notes.join(" ")),
          () => "the amendment: " + JSON.stringify((globalThis.__lastRoute || []).map(p => [Math.round(along(LINE_W, p)), Math.round(distTo(p, LINE_W.a))]))
                + " [along line 2 from a, distance to a]; said " + JSON.stringify(notes.slice(-1)));
    __setResumeSlow(false);

    // 19c. A LINE AHEAD: what lay between is skipped
    world(ROUTE, 1, ll(150, 25));
    await resumeFromHere(ll(250, 70));             // line 2, while she was steering for line 1's end
    check("19c. a point on a line still AHEAD picks the plan up there - the rest of line 1 and the reversal are skipped, not flown first",
          () => (globalThis.__lastRoute || []).length === 2 && near(wpAt(0), ll(250, 60)) && near(wpAt(1), LINE_W.b)
                && runRoute.length === 3 && near(runRoute[0], LINE_E.a),
          () => "the amendment: " + (globalThis.__lastRoute || []).length + " waypoints, the drawn route " + runRoute.length);
    __setResumeSlow(false);

    // 19d. A LINE BEHIND: run again from the point
    world(ROUTE, 3, ll(50, 60));                   // steering for line 2's end: line 1 is flown
    await resumeFromHere(ll(250, 10));
    check("19d. a point on a line already FLOWN runs it again from there, then everything after it, with the flown prefix kept in the drawn route",
          () => (globalThis.__lastRoute || []).length === 4 && near(wpAt(0), ll(250, 0)) && near(wpAt(1), LINE_E.b) && near(wpAt(3), LINE_W.b)
                && runRoute.length === 7 && near(runRoute[2], LINE_W.a) && near(runRoute[3], ll(250, 0)),
          () => "the amendment: " + (globalThis.__lastRoute || []).length + " waypoints, the drawn route " + runRoute.length);
    __setResumeSlow(false);

    // 19e. THE WAY IN IS ROUTED, and its refusals refuse BEFORE anything is sent
    world(ROUTE, 1, ll(150, 25));
    pinNext = { route: [ll(180, 40), ll(220, 30), ll(250, 0)], routed: true };
    await resumeFromHere(ll(250, 10));
    const viaRoute = globalThis.__lastRoute || [], viaSent = paths(), viaNote = notes.join(" ");
    world(ROUTE, 1, ll(150, 25));
    pinNext = { error: "no clear route to the target " + '—' + " every path crosses a wharf", reason: {} };
    await resumeFromHere(ll(250, 10));
    const boxedSent = paths(), boxedSaid = banners.join(" "), boxedRun = S.run, boxedSlow = __resumeSlow();
    world(ROUTE, 1, ll(150, 25));
    pinNext = { route: [ll(240, 4)], heldOff: { kind: "a shoal", m: 4 }, holdClear: 4 };
    await resumeFromHere(ll(250, 10));
    const heldSent = paths(), heldSaid = banners.join(" ");
    world(ROUTE, 1, ll(150, 25));
    nogo = { ready: false, frame: null, ko: null, buffer: 3 };
    await resumeFromHere(ll(250, 10));
    const degRoute = globalThis.__lastRoute || [], degNote = notes.join(" ");
    check("19e. the way in is ROUTED by the planner Go-To flies: its detour goes in front of the point; no route at all, or a point the model holds off, refuses with nothing sent and her still paused; no model goes direct and says NOT certified",
          () => viaRoute.length === 6 && near(viaRoute[0], ll(180, 40)) && near(viaRoute[1], ll(220, 30)) && near(viaRoute[2], ll(250, 0)) && near(viaRoute[3], LINE_E.b)
                && viaSent.includes("/api/cmd/amend") && /via 2 waypoints/.test(viaNote)
                && boxedSent.length === 0 && /CANNOT RESUME FROM THERE/.test(boxedSaid) && /wharf/.test(boxedSaid) && boxedRun === "paused" && boxedSlow === false
                && heldSent.length === 0 && /CANNOT RESUME FROM THERE/.test(heldSaid) && /shoal/.test(heldSaid)
                && degRoute.length === 4 && near(degRoute[0], ll(250, 0)) && /NOT certified/.test(degNote),
          () => "routed: " + viaRoute.length + " waypoints, said " + JSON.stringify(viaNote.match(/via \d+ waypoints?/) || null)
                + "; boxed: sent " + JSON.stringify(boxedSent) + ", run " + boxedRun + ", " + JSON.stringify(boxedSaid.slice(0, 60))
                + "; held off: sent " + JSON.stringify(heldSent) + "; no model: " + degRoute.length + " waypoints, " + JSON.stringify(degNote.match(/NOT certified[^)]*\)/) || null));
    __setResumeSlow(false);

    // 19f. NO LONGER PAUSED WHEN THE ROUTING COMES BACK
    world(ROUTE, 1, ll(150, 25));
    coverHook = () => { S.run = "running"; };     // an escape, or a Resume in another tab, during the extract
    await resumeFromHere(ll(250, 10));
    check("19f. a run that stopped being paused while the way in was being routed gets NOTHING - the amend gate aboard admits a running plan, and this one would amend a plan she is no longer on",
          () => paths().length === 0 && /NOT RESUMED FROM THERE/.test(banners.join(" ")) && /no longer paused/.test(banners.join(" ")),
          () => "sent " + JSON.stringify(paths()) + "; " + JSON.stringify(banners.slice(-1)));

    // 19g. THE END OF THE LINE IS THE END
    world(ROUTE, 1, ll(150, 25));
    await resumeFromHere(ll(398, 3));              // 2 m short of line 1's end, 3 m off it
    check("19g. a point within LINE_MATCH_M of the end she runs toward IS that end: the end goes first, no leg of a couple of meters in front of it",
          () => (globalThis.__lastRoute || []).length === 3 && near(wpAt(0), LINE_E.b) && near(wpAt(1), LINE_W.a),
          () => "the amendment: " + JSON.stringify((globalThis.__lastRoute || []).map(p => Math.round(along(LINE_E, p)))) + " m along line 1");
    __setResumeSlow(false);

    // 19h. REFUSED KEEPS THE CORNER SET; LOST DROPS IT (resumeRun's asymmetry, 12g / 12h)
    world(ROUTE, 1, ll(150, 25));
    globalThis.__failPath = "/api/cmd/amend"; globalThis.__refuseAmend = true;
    await resumeFromHere(ll(250, 10));
    const refKept = cornerSlow.size, refSaid = banners.join(" "), refSent = paths(), refSlow = __resumeSlow();
    world(ROUTE, 1, ll(150, 25));
    globalThis.__failPath = "/api/cmd/amend"; globalThis.__refuseAmend = false;
    await resumeFromHere(ll(250, 10));
    const lostKept = cornerSlow.size, lostSaid = banners.join(" ");
    globalThis.__failPath = null; globalThis.__refuseAmend = true;
    check("19h. a REFUSED amendment keeps the corner set and says refused, with no Start behind it; a LOST one drops the set and says the console cannot tell",
          () => refKept === 1 && /REFUSED/.test(refSaid) && !refSent.includes("/api/cmd/start") && refSlow === false
                && lostKept === 0 && /MAY NOT HAVE LANDED/.test(lostSaid),
          () => "refused: set " + refKept + ", sent " + JSON.stringify(refSent) + "; lost: set " + lostKept + ", " + JSON.stringify(lostSaid.slice(0, 50)));

    // 19j. A LOW HOLD THE OPERATOR HAD SET STANDS - nothing here touches it either way
    world(ROUTE, 1, ll(150, 25)); __setResumeSlow(true);
    await resumeFromHere(ll(250, 10));
    check("19j. a LOW hold the operator had already set STANDS across this resume - it is their standing instruction, and the note says the speed follows once it is released",
          () => __resumeSlow() === true && paths().includes("/api/cmd/start") && !paths().includes("/api/cmd/speed")
                && /once your LOW hold is released/.test(notes.join(" ")),
          () => "resumeSlow " + __resumeSlow() + ", sent " + JSON.stringify(paths()) + ", said " + JSON.stringify(notes.slice(-1)));
    __setResumeSlow(false);

    // 19i. A LINE THE ROUTE DOES NOT RUN, A RUN THAT IS NOT PAUSED, AND A BOAT PAUSED ON A HOLD
    world([LINE_E.a, ll(400, 30), LINE_W.b], 1, ll(150, 25));   // the route aboard runs neither end of line 2
    await resumeFromHere(ll(250, 70));
    const notRunSent = paths(), notRunSaid = banners.join(" ");
    world(ROUTE, 1, ll(150, 25)); S.run = "running";
    await resumeFromHere(ll(250, 10));
    const runningSent = paths(), runningSaid = notes.join(" ");
    world(ROUTE, 1, ll(150, 25)); S.status = { holding: true };     // paused ON A HOLD: the plan aboard is the hold point
    await resumeFromHere(ll(250, 10));
    const holdSent = paths(), holdSaid = notes.join(" ");
    check("19i. a line the route aboard does not run is REFUSED in words rather than run a->b on a guess; a run that is not paused, and a boat paused ON A HOLD, are refused before the snap",
          () => notRunSent.length === 0 && /does not run line 2/.test(notRunSaid)
                && runningSent.length === 0 && /needs a PAUSED run/.test(runningSaid)
                && holdSent.length === 0 && pinCalls.length === 0 && /paused on a hold/.test(holdSaid) && /no survey banked/.test(holdSaid),
          () => "not in the route: sent " + JSON.stringify(notRunSent) + ", " + JSON.stringify(notRunSaid.slice(0, 70))
                + "; running: sent " + JSON.stringify(runningSent) + ", " + JSON.stringify(runningSaid.slice(0, 50))
                + "; holding: sent " + JSON.stringify(holdSent) + ", " + JSON.stringify(holdSaid.slice(0, 60)));

    // 19k. SAID AND LOGGED
    world(ROUTE, 1, ll(150, 25));
    await resumeFromHere(ll(250, 10));
    const ev = logged.find(e => e && e.kind === "resume");
    check("19k. what it did is said out loud, on the Intent card, and in the session log - as a resume, from a point, with the line, the distances and whose throttle it is",
          () => /Resumed from the point you chose on line 1 \(250 m along it\)/.test(notes.join(" "))
                && /transit speed and the line at the survey speed/.test(notes.join(" ")) && /set a slower speed if you want it slow/.test(notes.join(" "))   // no LOW on a whole-knot selector (2026-10-09)
                && planIntent.why.some(w => /RESUMED FROM A CHOSEN POINT/.test(w.s) && /governor has the throttle/.test(w.s))
                && !!ev && ev.data && ev.data.from_point === true && ev.data.line === 1 && ev.data.along_m === 250
                && ev.data.transit_m === Math.round(distTo(ll(150, 25), ll(250, 0))) && ev.data.via === 0 && ev.data.certified === true,
          () => "said " + JSON.stringify(notes.slice(-1)) + "; logged " + JSON.stringify(ev && ev.data));
    __setResumeSlow(false);

    // 19l. THE CONTACTS FOLD INTO THE WAY IN (2026-09-27)
    world(ROUTE, 1, ll(150, 25));
    aisKoDrawn = [{ ring: [{ e: 0, n: 0 }], bb: { minE: 0, maxE: 0, minN: 0, maxN: 0 }, kind: "AIS: TUG" }];
    await resumeFromHere(ll(250, 10));
    const askAis = pinCalls[0];
    aisKoDrawn = [];
    world(ROUTE, 1, ll(150, 25));
    await resumeFromHere(ll(250, 10));
    const askNone = pinCalls[0];
    check("19l. the way in is routed against the charted model PLUS the contacts of the frame (koWithAis) - a way in through a ship is never right - and against the charted model itself when there are none",
          () => !!askAis && !!askAis.opts && !!askAis.opts.ko && askAis.opts.ko !== nogo.ko && askAis.opts.ko.polys.length === 1 && askAis.opts.ko.polys[0].kind === "AIS: TUG"
                && !!askNone && !!askNone.opts && askNone.opts.ko === nogo.ko,
          () => "with a contact: " + JSON.stringify(askAis && askAis.opts && askAis.opts.ko && askAis.opts.ko.polys.map(p => p.kind))
                + "; without: " + (askNone && askNone.opts && askNone.opts.ko === nogo.ko ? "nogo.ko itself" : "something else"));
    __setResumeSlow(false);
    cornerSlow = new Set(); cornerSlowFor = -1;
  }
  finish();
})();

// ⚠ EVERYTHING BELOW RUNS AFTER THE DRIVEN BLOCK, WHICH IS ASYNC. A hoisted declaration,
// called from that block's tail — because on the first cut these checks and the summary ran
// synchronously while the driven ones were still pending, so the suite printed "all checks
// passed (14)" without 9 to 12 having happened at all. A verdict reached before the checks
// is not a verdict.
function finish(){
// ── 13-15. LOW UNTIL THE OPERATOR SAYS OTHERWISE ───────────────────────────────────
{
  mission = { lines: [LINE_E], waypoints: [LINE_E.a, LINE_E.b],
              speeds: { transit: "high", turn: "low", survey: "survey" } };
  S = { run: "running", armed: true, estop: false, behavior: "survey",
        status: { holding: false, drifting: false } };
  runLineIdx = 0; curTurn = -1; asv = ll(150, 0); clearance.slowed = false;
  commandedSpeed = null; resumeSlow = false;
  sent = [];
  const governed = speedGovernor();
  const sentFree = sent.filter(x => x.p === "/api/cmd/speed").map(x => x.speed);
  resumeSlow = true; commandedSpeed = null; sent = [];
  const held = speedGovernor();
  const sentHeld = sent.filter(x => x.p === "/api/cmd/speed").map(x => x.speed);
  check("13. the governor stands down while the post-pause hold is set",
        () => governed !== null && held === null && sentFree.length === 1 && sentHeld.length === 0,
        () => "ordinary frame → the governor commands '" + governed + "' and sends "
              + JSON.stringify(sentFree) + "; with the hold set → " + held + " and sends "
              + JSON.stringify(sentHeld) + ". Without this it would re-assert the role's "
              + "speed the frame after she rejoins her line, undoing the instruction in the "
              + "act of carrying it out");

  // "or until user changes speed manually" — the ONLY way it ends.
  const setRole = grab("setRoleSpeed");
  check("14. ... and a manual speed change is what releases it",
        () => /if\(resumeSlow\)\{ resumeSlow = false;/.test(setRole),
        "touching any of the three role selectors is the operator taking the speed back — "
        + "including selecting 'low' itself, which is them owning the choice");
  // ⚠ BOTH HOLDS, NOT JUST THE LOW ONE. The guard's escape claims the throttle UPWARD
  // (`escapeThrottle`) the same way a resume holds it DOWN, and a claim that outlives its own
  // run is the same defect in either direction - so a Stop and a fresh Start must release
  // both. Pinned on `resumeSlow` alone, this regex could not have noticed the second one
  // arriving beside it, which is the whole reason it is spelled out rather than loosened.
  // The #b_stop handler, sliced to the next handler, so the check can ask where its
  // clears sit relative to the gate rather than which line follows which.
  const BSTOP = H.slice(H.indexOf('$("#b_stop").onclick'),
                        H.indexOf('$("#b_rth").onclick'));
  check("15. ... and a stop or a fresh start carries NEITHER throttle hold into the next run",
        // ⚠ ANCHORED ON THE PROPERTY, NOT THE ORDER. This matched the four clears
        // IMMEDIATELY FOLLOWED BY the stop post; on 2026-09-22 they moved PAST the reply,
        // because a Stop the vessel refused must not wipe the plan she is still flying -
        // and `escapeThrottle` above all, since releasing the governor's gag mid-escape
        // is the opposite of what that rung commanded. What this check is about is that
        // BOTH throttle holds are dropped together on the stop path.
        // ⚠ EACH CLEAR IS CONDITIONAL NOW - `if(escapeThrottle === was.throttle)
        // escapeThrottle = false;` - so that an ACCEPTED Stop cannot erase a hold the guard
        // set during its own round trip, which would un-gag the governor mid-escape. The
        // property is unchanged: all four are dropped on the stop path, past the gate.
        // ⚠⚠ THE GATE MUST EXIST BEFORE ITS POSITION MEANS ANYTHING. `at > indexOf(...)`
        // passed for the revert it exists to catch, because a deleted gate makes indexOf
        // answer -1 and every real offset beats -1.
        () => BSTOP.indexOf("took(r)") >= 0
              && ["pauseMark", "resumeSlow", "escapeThrottle", "commandedSpeed"].every((k) => {
                const at = BSTOP.search(new RegExp(k + "\\s*=\\s*(null|false)"));
                return at >= 0 && at > BSTOP.indexOf("took(r)");
              })
              && /pauseMark = null; resumeSlow = false; escapeThrottle = false; commandedSpeed = null; speedWant = null;\s*\/\/ a FRESH run/.test(H),
        "the low-speed hold AND the escape's high-speed hold both belong to the run they were given about");
  resumeSlow = false;
}

// ── 16-17. RESUME IS RESUME, WHICHEVER CONTROL DOES IT ─────────────────────────────
{
  // (Start's carries `&& !fresh` since 2026-10-11: Continue starts a FRESH plan it has just uploaded over the paused
  // one, and that is the one Start that must not resume - tests/survey_break.js 6b pins that only Continue sets it.)
  const PAUSED_RESUME = /if\(S && S\.run === "paused"( && !fresh)?\) return resumeRun\(\);/g;
  check("16. Start while paused goes through the same resume, backtrack and all",
        () => /if\(S && S\.run === "paused"\) return resumeRun\(\);/.test(grab("resumeRun") ? H : H)
              && (H.match(PAUSED_RESUME) || []).length === 2,
        () => (H.match(PAUSED_RESUME) || []).length
              + " control(s) route a paused run through resumeRun — Start and Pause. Start "
              + "has always been enabled while paused, so leaving it on the plain command "
              + "would make the backtrack depend on which button the operator reached for");
  // NEVER SILENTLY: the operator is owed what actually happened, because "backed up 92 m"
  // and "resumed where she lay" are different surveys.
  const rr = grab("resumeRun");
  check("17. what the resume actually did is said out loud and logged",
        () => /flashNote\("Resumed at LOW/.test(rr) && /planIntent\.why\.push/.test(rr)
              && /kind:"resume"/.test(rr) && /backed_m:/.test(rr),
        "the banner, the Intent card's why-list, and the session log all carry it");
}

console.log(fails ? "\n" + fails + " CHECK(S) FAILED" : "\nall checks passed (" + ran + ")");
process.exit(fails ? 1 : 0);
}
